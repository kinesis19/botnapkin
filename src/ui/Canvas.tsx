import { useEffect, useRef, useState } from 'react';
import { addItems, remove, withMirror } from '../actions';
import { tr } from '../i18n';
import { addImageFile, imageFor, onImageLoad } from '../io/images';
import {
  DEG, dist, hitAll, outlinePoints, rotatePt, rotateItem, round1, textSize, toLocal,
} from '../model/geometry';
import { drivingPin, expandGroups, moveSet, pinFor, rotateSet, subtree } from '../model/joints';
import { PARTS } from '../model/parts';
import { recognize, smoothStroke, snapAngle, snapLine } from '../model/recognize';
import { FONT, paint } from '../model/render';
import { GRID, snapPoint } from '../model/snap';
import { isBox, PART_KINDS, uid, type Item, type PartKind, type Pt } from '../model/types';
import { currentBoard, currentView, useStore } from '../store';

type Mods = { alt: boolean; shift: boolean };

type Drag =
  | { mode: 'pan'; from: Pt; view: { x: number; y: number; k: number } }
  | { mode: 'pen'; pts: Pt[] }
  | { mode: 'shape'; start: Pt; end: Pt; typed: string }
  | { mode: 'part'; start: Pt; end: Pt }
  | { mode: 'erase'; ids: Set<string> }
  | { mode: 'marquee'; start: Pt; end: Pt; keep: string[] }
  | { mode: 'move'; start: Pt; ids: Set<string>; next: Item[] | null }
  | { mode: 'joint'; pivot: Pt; from: number; ids: Set<string>; deg: number; next: Item[] | null }
  | { mode: 'rotate'; center: Pt; from: number; ids: Set<string>; deg: number; next: Item[] | null }
  | { mode: 'resize'; id: string; fixed: Pt; next: Item[] | null }
  | { mode: 'endpoint'; id: string; index: 0 | 1; next: Item[] | null }
  | { mode: 'axis' };

const angleOf = (c: Pt, p: Pt) => Math.atan2(p[1] - c[1], p[0] - c[0]) / DEG;
const ACCENT = '#2563eb';
export const DRAG_TYPE = 'application/x-botnapkin-part';

/** 선택한 도형 하나의 크기·회전 손잡이 (월드 좌표) */
function handlesOf(it: Item, k: number): { kind: 'corner' | 'rotate' | 'end'; p: Pt; i: number }[] {
  if (it.t === 'line') {
    return [0, 1].map((i) => ({ kind: 'end' as const, p: [it.p[i * 2], it.p[i * 2 + 1]] as Pt, i }));
  }
  if (!isBox(it)) return [];
  const c = outlinePoints(it);
  const top = rotatePt([it.x, it.y - it.h / 2 - 24 / k], [it.x, it.y], it.r);
  return [...c.map((p, i) => ({ kind: 'corner' as const, p, i })), { kind: 'rotate' as const, p: top, i: 0 }];
}

export function Canvas() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const hover = useRef<{ p: Pt; snapped: boolean } | null>(null);
  const space = useRef(false);
  const frame = useRef(0);
  const [editing, setEditing] = useState<{ id: string | null; x: number; y: number; value: string; size: number; label: boolean } | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const tool = useStore((s) => s.tool);
  const view = useStore(currentView);
  const boardId = useStore((s) => s.boardId);

  const redraw = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(draw);
  };

  const world = (e: { clientX: number; clientY: number }): Pt => {
    const r = canvas.current!.getBoundingClientRect();
    const v = currentView(useStore.getState());
    return [(e.clientX - r.left - v.x) / v.k, (e.clientY - r.top - v.y) / v.k];
  };

  const snap = (p: Pt, mods: Mods, exclude?: Set<string>) => {
    if (mods.alt) return { p, hit: false };
    const s = useStore.getState();
    const items = currentBoard(s).items;
    return snapPoint(p, {
      items: exclude ? items.filter((i) => !exclude.has(i.id)) : items,
      tol: 10 / currentView(s).k,
      grid: s.gridSnap,
      axis: s.mirror,
    });
  };

  /* ---------- 지금 그리는 도형 ---------- */

  const shapeItem = (start: Pt, end: Pt): Item | null => {
    const s = useStore.getState();
    const c = s.color;
    if (s.tool === 'line' || s.tool === 'arrow') {
      if (dist(start, end) < 3) return null;
      return { id: uid(), t: 'line', p: [round1(start[0]), round1(start[1]), round1(end[0]), round1(end[1])], arrow: s.tool === 'arrow' || undefined, c };
    }
    const w = Math.abs(end[0] - start[0]);
    const h = Math.abs(end[1] - start[1]);
    if (w < 3 || h < 3) return null;
    return {
      id: uid(), t: s.tool === 'ellipse' ? 'ellipse' : 'rect',
      x: round1((start[0] + end[0]) / 2), y: round1((start[1] + end[1]) / 2), w: round1(w), h: round1(h), c,
    };
  };

  const partItem = (k: PartKind, start: Pt, end: Pt): Item => {
    const def = PARTS[k];
    const c = useStore.getState().color;
    let w = Math.abs(end[0] - start[0]);
    let h = Math.abs(end[1] - start[1]);
    const k2 = currentView(useStore.getState()).k;
    // 클릭만 하면 기본 크기, 끌면 끈 크기
    if (Math.max(w, h) * k2 < 12) return { id: uid(), t: 'part', k, x: round1(start[0]), y: round1(start[1]), w: def.w, h: def.h, c };
    if (k === 'wheel' || k === 'motor') w = h = Math.max(w, h);
    w = Math.max(w, 12);
    h = Math.max(h, 8);
    const sx = end[0] < start[0] ? -1 : 1;
    const sy = end[1] < start[1] ? -1 : 1;
    return { id: uid(), t: 'part', k, x: round1(start[0] + (sx * w) / 2), y: round1(start[1] + (sy * h) / 2), w: round1(w), h: round1(h), c };
  };

  /* ---------- 그리기 ---------- */

  function draw() {
    const el = canvas.current;
    if (!el) return;
    const s = useStore.getState();
    const v = currentView(s);
    const dpr = window.devicePixelRatio || 1;
    const W = el.clientWidth;
    const H = el.clientHeight;
    if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
      el.width = Math.round(W * dpr);
      el.height = Math.round(H * dpr);
    }
    const ctx = el.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // 격자
    let step = GRID;
    while (step * v.k < 12) step *= 5;
    for (let i = Math.floor(-v.x / v.k / step); i * step * v.k + v.x < W; i++) {
      ctx.fillStyle = i % 5 === 0 ? '#e2e8f0' : '#f1f5f9';
      ctx.fillRect(Math.round(i * step * v.k + v.x), 0, 1, H);
    }
    for (let i = Math.floor(-v.y / v.k / step); i * step * v.k + v.y < H; i++) {
      ctx.fillStyle = i % 5 === 0 ? '#e2e8f0' : '#f1f5f9';
      ctx.fillRect(0, Math.round(i * step * v.k + v.y), W, 1);
    }

    ctx.translate(v.x, v.y);
    ctx.scale(v.k, v.k);
    const px = 1 / v.k;

    if (s.mirror !== null) {
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([8 * px, 6 * px]);
      ctx.beginPath();
      ctx.moveTo(s.mirror, -v.y / v.k);
      ctx.lineTo(s.mirror, (H - v.y) / v.k);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(s.mirror - 7 * px, -v.y / v.k + 6 * px, 14 * px, 14 * px);
    }

    const d = drag.current;
    let items = currentBoard(s).items;
    if (d && 'next' in d && d.next) items = d.next;
    const min = 1.2 * px;
    const skip = editingRef.current?.label ? null : editingRef.current?.id;
    for (const it of items) {
      if (it.id === skip) continue;
      ctx.globalAlpha = d?.mode === 'erase' && d.ids.has(it.id) ? 0.2 : 1;
      paint(ctx, it, imageFor, min);
    }
    ctx.globalAlpha = 1;

    const label = (text: string, at: Pt) => {
      ctx.font = `${12 * px}px ${FONT}`;
      const w = ctx.measureText(text).width + 12 * px;
      ctx.fillStyle = ACCENT;
      ctx.fillRect(at[0] + 12 * px, at[1] - 28 * px, w, 20 * px);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, at[0] + 18 * px, at[1] - 18 * px);
    };

    // 미리보기
    if (d?.mode === 'pen') {
      paint(ctx, { id: '_', t: 'pen', pts: d.pts, c: s.color }, imageFor, min);
    }
    if (d?.mode === 'shape') {
      const it = shapeItem(d.start, d.end);
      if (it) for (const g of withMirror([it])) paint(ctx, g, imageFor, min);
      const len = Math.round(dist(d.start, d.end));
      if (s.tool === 'line' || s.tool === 'arrow') {
        const deg = Math.round(-angleOf(d.start, d.end));
        label(d.typed ? tr().drawing(d.typed) : `${len} mm · ${deg}°`, d.end);
      } else label(`${Math.round(Math.abs(d.end[0] - d.start[0]))} × ${Math.round(Math.abs(d.end[1] - d.start[1]))} mm`, d.end);
    }
    if (d?.mode === 'part') {
      const it = partItem(s.stamp, d.start, d.end);
      for (const g of withMirror([it])) paint(ctx, g, imageFor, min);
      if (isBox(it)) label(`${Math.round(it.w)} × ${Math.round(it.h)} mm`, d.end);
    } else if (!d && s.tool === 'part' && hover.current) {
      ctx.globalAlpha = 0.35;
      paint(ctx, partItem(s.stamp, hover.current.p, hover.current.p), imageFor, min);
      ctx.globalAlpha = 1;
    }
    if (d?.mode === 'joint' || d?.mode === 'rotate') {
      const c = d.mode === 'joint' ? d.pivot : d.center;
      label(`${Math.round(-d.deg)}°`, hover.current?.p ?? c);
    }
    if (d?.mode === 'marquee') {
      ctx.fillStyle = 'rgba(37,99,235,0.08)';
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = px;
      ctx.fillRect(d.start[0], d.start[1], d.end[0] - d.start[0], d.end[1] - d.start[1]);
      ctx.strokeRect(d.start[0], d.start[1], d.end[0] - d.start[0], d.end[1] - d.start[1]);
    }

    // 선택 표시
    const sel = items.filter((i) => s.selection.includes(i.id));
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5 * px;
    for (const it of sel) {
      const pts = outlinePoints(it);
      ctx.beginPath();
      if (it.t === 'pin') ctx.arc(it.x, it.y, 11 * px, 0, 7);
      else {
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        if (isBox(it) || it.t === 'text') ctx.closePath();
      }
      ctx.setLineDash([5 * px, 4 * px]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (sel.length === 1 && s.tool === 'select') {
      for (const h of handlesOf(sel[0], v.k)) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        if (h.kind === 'corner') ctx.rect(h.p[0] - 4.5 * px, h.p[1] - 4.5 * px, 9 * px, 9 * px);
        else ctx.arc(h.p[0], h.p[1], 5 * px, 0, 7);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (hover.current?.snapped && s.tool !== 'select') {
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2 * px;
      ctx.beginPath();
      ctx.arc(hover.current.p[0], hover.current.p[1], 7 * px, 0, 7);
      ctx.stroke();
    }
  }

  /* ---------- 마우스 ---------- */

  const down = (e: React.PointerEvent) => {
    if (editingRef.current) return; // 입력창의 blur 가 먼저 저장합니다
    const s = useStore.getState();
    const v = currentView(s);
    const items = currentBoard(s).items;
    const raw = world(e);
    const mods = { alt: e.altKey, shift: e.shiftKey };
    canvas.current!.setPointerCapture(e.pointerId);

    if (e.button === 1 || e.button === 2 || space.current || s.tool === 'pan') {
      drag.current = { mode: 'pan', from: [e.clientX, e.clientY], view: v };
      return;
    }
    if (e.button !== 0) return;

    if (s.mirror !== null && Math.abs(raw[0] - s.mirror) < 10 / v.k && raw[1] * v.k + v.y < 28) {
      drag.current = { mode: 'axis' };
      return;
    }

    switch (s.tool) {
      case 'pen':
        drag.current = { mode: 'pen', pts: [raw] };
        break;
      case 'line':
      case 'arrow':
      case 'rect':
      case 'ellipse': {
        const p = snap(raw, mods).p;
        drag.current = { mode: 'shape', start: p, end: p, typed: '' };
        break;
      }
      case 'part': {
        const p = snap(raw, mods).p;
        drag.current = { mode: 'part', start: p, end: p };
        break;
      }
      case 'erase':
        drag.current = { mode: 'erase', ids: new Set(hitAll(items, raw, 7 / v.k).slice(0, 1).map((i) => i.id)) };
        break;
      case 'text': {
        e.preventDefault();
        const p = snap(raw, mods).p;
        setEditing({ id: null, x: p[0], y: p[1] - 10, value: '', size: 16, label: false });
        break;
      }
      case 'pin': {
        const p = snap(raw, mods).p;
        const pinAt = (at: Pt, list: Item[]) => pinFor(list, hitAll(list, at, 8 / v.k), at, uid());
        const first = pinAt(p, items);
        if (!first) {
          s.say(tr().needPart);
          break;
        }
        const added: Item[] = [first];
        if (s.mirror !== null && Math.abs(p[0] - s.mirror) > 1) {
          const second = pinAt([2 * s.mirror - p[0], p[1]], items);
          if (second) added.push(second);
        }
        s.commit([...items, ...added]);
        break;
      }
      case 'select': {
        const sel = items.filter((i) => s.selection.includes(i.id));
        if (sel.length === 1) {
          const it = sel[0];
          const h = handlesOf(it, v.k).find((h) => dist(h.p, raw) <= 9 / v.k);
          if (h?.kind === 'end') {
            drag.current = { mode: 'endpoint', id: it.id, index: h.i as 0 | 1, next: null };
            break;
          }
          if (h?.kind === 'corner' && isBox(it)) {
            drag.current = { mode: 'resize', id: it.id, fixed: outlinePoints(it)[(h.i + 2) % 4], next: null };
            break;
          }
          if (h?.kind === 'rotate' && isBox(it)) {
            const c: Pt = [it.x, it.y];
            drag.current = { mode: 'rotate', center: c, from: angleOf(c, raw), ids: new Set([it.id]), deg: 0, next: null };
            break;
          }
        }
        const hit = hitAll(items, raw, 7 / v.k)[0];
        if (!hit) {
          const keep = mods.shift ? s.selection : [];
          s.select(keep);
          drag.current = { mode: 'marquee', start: raw, end: raw, keep };
          break;
        }
        const unit = expandGroups(items, [hit.id]);
        let next: string[];
        if (mods.shift) {
          next = s.selection.includes(hit.id) ? s.selection.filter((i) => !unit.has(i)) : [...s.selection, ...unit];
        } else next = s.selection.includes(hit.id) ? s.selection : [...unit];
        s.select(next);
        if (!next.includes(hit.id)) break;
        const chosen = new Set(next);
        const pin = mods.alt ? null : drivingPin(items, chosen);
        const ids = subtree(items, chosen);
        drag.current = pin
          ? { mode: 'joint', pivot: [pin.x, pin.y], from: angleOf([pin.x, pin.y], raw), ids, deg: 0, next: null }
          : { mode: 'move', start: raw, ids, next: null };
        break;
      }
    }
    redraw();
  };

  const move = (e: React.PointerEvent) => {
    const s = useStore.getState();
    const raw = world(e);
    const mods = { alt: e.altKey, shift: e.shiftKey };
    const d = drag.current;
    const items = currentBoard(s).items;
    const drawing = ['line', 'arrow', 'rect', 'ellipse', 'part', 'pin'].includes(s.tool);
    const sn = drawing ? snap(raw, mods) : { p: raw, hit: false };
    hover.current = { p: sn.p, snapped: sn.hit };

    if (d) {
      switch (d.mode) {
        case 'pan':
          s.setView({ ...d.view, x: d.view.x + e.clientX - d.from[0], y: d.view.y + e.clientY - d.from[1] });
          break;
        case 'pen': {
          const list = e.nativeEvent.getCoalescedEvents?.() ?? [];
          for (const ev of list.length ? list : [e.nativeEvent]) d.pts.push(world(ev));
          break;
        }
        case 'shape': {
          let end = sn.p;
          if (s.tool === 'line' || s.tool === 'arrow') {
            if (!sn.hit && !mods.alt) end = snapLine(d.start, end, 15, mods.shift ? 8 : 3);
          } else if (mods.shift) {
            const m = Math.max(Math.abs(end[0] - d.start[0]), Math.abs(end[1] - d.start[1]));
            end = [d.start[0] + m * Math.sign(end[0] - d.start[0] || 1), d.start[1] + m * Math.sign(end[1] - d.start[1] || 1)];
          }
          d.end = end;
          break;
        }
        case 'part':
          d.end = sn.p;
          break;
        case 'erase':
          for (const it of hitAll(items, raw, 7 / currentView(s).k).slice(0, 1)) d.ids.add(it.id);
          break;
        case 'marquee': {
          d.end = raw;
          const [x0, x1] = [Math.min(d.start[0], raw[0]), Math.max(d.start[0], raw[0])];
          const [y0, y1] = [Math.min(d.start[1], raw[1]), Math.max(d.start[1], raw[1])];
          const inside = items.filter((i) => outlinePoints(i).every(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1));
          s.select([...new Set([...d.keep, ...expandGroups(items, inside.map((i) => i.id))])]);
          break;
        }
        case 'move': {
          let dx = raw[0] - d.start[0];
          let dy = raw[1] - d.start[1];
          if (Math.hypot(dx, dy) * currentView(s).k < 3 && !d.next) break;
          if (s.gridSnap && !mods.alt) {
            // 움직이는 도형의 첫 기준점이 다른 점이나 격자에 붙도록
            const lead = items.find((i) => d.ids.has(i.id) && i.t !== 'pin');
            if (lead) {
              const base: Pt = lead.t === 'line' ? [lead.p[0], lead.p[1]] : lead.t === 'pen' ? lead.pts[0] : [lead.x, lead.y];
              const t = snap([base[0] + dx, base[1] + dy], mods, d.ids).p;
              dx = t[0] - base[0];
              dy = t[1] - base[1];
            }
          }
          d.next = moveSet(items, d.ids, dx, dy);
          break;
        }
        case 'joint':
        case 'rotate': {
          const c = d.mode === 'joint' ? d.pivot : d.center;
          let deg = angleOf(c, raw) - d.from;
          deg = ((deg + 540) % 360) - 180;
          if (mods.shift) deg = Math.round(deg / 15) * 15;
          else if (d.mode === 'rotate') {
            const it = items.find((i) => d.ids.has(i.id));
            const r = (it && 'r' in it && it.r) || 0;
            deg = snapAngle(r + deg, 15, 3) - r;
          }
          d.deg = deg;
          hover.current = { p: raw, snapped: false };
          d.next = d.mode === 'joint' ? rotateSet(items, d.ids, c, deg) : items.map((i) => (d.ids.has(i.id) ? rotateItem(i, c, deg) : i));
          break;
        }
        case 'resize':
          d.next = items.map((it) => {
            if (it.id !== d.id || !isBox(it)) return it;
            const p = snap(raw, mods, new Set([it.id])).p;
            const [lx, ly] = toLocal(p, d.fixed[0], d.fixed[1], it.r);
            let w = Math.max(8, Math.abs(lx));
            let h = Math.max(8, Math.abs(ly));
            const square = it.t === 'part' && (it.k === 'wheel' || it.k === 'motor');
            if (square) w = h = Math.max(w, h);
            else if (mods.shift || it.t === 'image') {
              const k = Math.max(w / it.w, h / it.h);
              w = it.w * k;
              h = it.h * k;
            }
            const center = rotatePt([d.fixed[0] + ((lx < 0 ? -1 : 1) * w) / 2, d.fixed[1] + ((ly < 0 ? -1 : 1) * h) / 2], d.fixed, it.r);
            return { ...it, x: round1(center[0]), y: round1(center[1]), w: round1(w), h: round1(h) };
          });
          break;
        case 'endpoint':
          d.next = items.map((it) => {
            if (it.id !== d.id || it.t !== 'line') return it;
            const other: Pt = d.index ? [it.p[0], it.p[1]] : [it.p[2], it.p[3]];
            const sp = snap(raw, mods, new Set([it.id]));
            const p = sp.hit || mods.alt ? sp.p : snapLine(other, sp.p, 15, mods.shift ? 8 : 3);
            const q: [number, number] = [round1(p[0]), round1(p[1])];
            return { ...it, p: d.index ? [it.p[0], it.p[1], ...q] : [...q, it.p[2], it.p[3]] };
          });
          break;
        case 'axis':
          s.set({ mirror: s.gridSnap && !mods.alt ? Math.round(raw[0] / GRID) * GRID : Math.round(raw[0]) });
          break;
      }
    }
    redraw();
  };

  const finishPen = (pts: Pt[]) => {
    const s = useStore.getState();
    const k = currentView(s).k;
    const stroke = smoothStroke(pts, 1 / k);
    const tiny = stroke.every((p) => dist(p, stroke[0]) * k < 3);
    if (tiny) return;
    const items = currentBoard(s).items;
    const raw: Item = { id: uid(), t: 'pen', pts: stroke, c: s.color };
    // 원본 획을 먼저 저장해 두면, 실행 취소 한 번으로 보정 전 모양이 돌아옵니다
    s.commit([...items, ...withMirror([raw])]);
    if (!s.correct) return;
    // 화면 기준 크기로 판단해야 확대 정도와 상관없이 같게 동작합니다
    const shape = recognize(pts.map(([x, y]) => [x * k, y * k] as Pt));
    if (!shape) return;
    const opts = { items, tol: 10 / k, grid: s.gridSnap, axis: s.mirror };
    let fixed: Item;
    if (shape.t === 'line') {
      const a = snapPoint([shape.p[0] / k, shape.p[1] / k], opts).p;
      let b = snapPoint([shape.p[2] / k, shape.p[3] / k], opts).p;
      b = snapPoint(snapLine(a, b, 15, 3), { ...opts, grid: false }).p;
      fixed = { id: raw.id, t: 'line', p: [round1(a[0]), round1(a[1]), round1(b[0]), round1(b[1])], c: s.color };
    } else {
      let x = shape.x / k;
      let y = shape.y / k;
      let w = shape.w / k;
      let h = shape.h / k;
      if (s.gridSnap && w === h) {
        // 원·정사각형은 비율을 지키려고 중심과 크기를 따로 맞춥니다
        const near = (v: number, step: number) => {
          const g = Math.round(v / step) * step;
          return Math.abs(g - v) <= 7 / k ? g : v;
        };
        [x, y, w] = [near(x, GRID), near(y, GRID), near(w, GRID / 2)];
        h = w;
      } else if (s.gridSnap && !shape.r) {
        const near = (v: number) => {
          const g = Math.round(v / GRID) * GRID;
          return Math.abs(g - v) <= 7 / k ? g : v;
        };
        const [x0, x1] = [near(x - w / 2), near(x + w / 2)];
        const [y0, y1] = [near(y - h / 2), near(y + h / 2)];
        if (x1 > x0 && y1 > y0) [x, y, w, h] = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0];
      }
      fixed = { id: raw.id, t: shape.t, x: round1(x), y: round1(y), w: round1(w), h: round1(h), r: shape.r, c: s.color };
    }
    useStore.getState().commit([...items, ...withMirror([fixed])]);
  };

  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const s = useStore.getState();
    switch (d.mode) {
      case 'pen':
        finishPen(d.pts);
        break;
      case 'shape': {
        const it = shapeItem(d.start, d.end);
        if (it) addItems([it]);
        break;
      }
      case 'part':
        addItems([partItem(s.stamp, d.start, d.end)]);
        break;
      case 'erase':
        if (d.ids.size) remove(d.ids);
        break;
      case 'move':
      case 'joint':
      case 'rotate':
      case 'resize':
      case 'endpoint':
        if (d.next) s.commit(d.next);
        break;
    }
    redraw();
  };

  const commitText = () => {
    const ed = editingRef.current;
    if (!ed) return;
    editingRef.current = null;
    setEditing(null);
    const s = useStore.getState();
    const items = currentBoard(s).items;
    const value = ed.value.trim();
    if (ed.label) {
      s.commit(items.map((i) => (i.id === ed.id && i.t === 'part' ? { ...i, s: value || undefined } : i)));
    } else if (ed.id) {
      const old = items.find((i) => i.id === ed.id);
      if (!value) remove([ed.id]);
      else if (old?.t === 'text' && old.s !== value) s.commit(items.map((i) => (i.id === ed.id ? { ...old, s: value } : i)));
    } else if (value) {
      addItems([{ id: uid(), t: 'text', x: round1(ed.x), y: round1(ed.y), s: value, size: ed.size, c: s.color }]);
    }
  };

  const dblclick = (e: React.MouseEvent) => {
    const s = useStore.getState();
    if (s.tool !== 'select') return;
    const p = world(e);
    const it = hitAll(currentBoard(s).items, p, 7 / currentView(s).k)[0];
    if (!it) setEditing({ id: null, x: p[0], y: p[1] - 10, value: '', size: 16, label: false });
    else if (it.t === 'text') setEditing({ id: it.id, x: it.x, y: it.y, value: it.s, size: it.size, label: false });
    else if (it.t === 'part') setEditing({ id: it.id, x: it.x - 40, y: it.y - 10, value: it.s ?? '', size: 14, label: true });
  };

  /* ---------- 연결 ---------- */

  useEffect(() => {
    const el = canvas.current!;
    const box = wrap.current!;
    const initView = () => {
      const s = useStore.getState();
      if (!s.views[s.boardId] && el.clientWidth) s.setView({ x: el.clientWidth / 2, y: el.clientHeight / 2, k: 1 });
    };
    const ro = new ResizeObserver(() => {
      initView();
      redraw();
    });
    ro.observe(box);
    const unsub = useStore.subscribe(() => {
      initView();
      redraw();
    });
    onImageLoad(redraw);
    // 캔버스 글자는 폰트가 늦게 도착하면 다시 그려야 합니다
    document.fonts.addEventListener('loadingdone', redraw);
    void document.fonts.load('16px A2z').catch(() => {});

    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = useStore.getState();
      const v = currentView(s);
      if (!e.ctrlKey && Math.abs(e.deltaX) > 0) {
        s.setView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
        return;
      }
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const dy = Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode === 1 ? 20 : 1)));
      const k = Math.max(0.1, Math.min(8, v.k * Math.exp(-dy * (e.ctrlKey ? 0.008 : 0.0025))));
      s.setView({ k, x: mx - ((mx - v.x) / v.k) * k, y: my - ((my - v.y) / v.k) * k });
    };
    el.addEventListener('wheel', wheel, { passive: false });

    const typing = (t: EventTarget | null) => t instanceof HTMLElement && t.matches('input, textarea, select');
    const keydown = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        space.current = true;
        el.style.cursor = 'grab';
      }
      const d = drag.current;
      if (e.key === 'Escape' && d) {
        drag.current = null;
        redraw();
        e.stopImmediatePropagation();
      }
      // 선을 끄는 동안 숫자를 치고 Enter → 그 길이로
      if (d?.mode === 'shape' && ['line', 'arrow'].includes(useStore.getState().tool)) {
        if (/^[0-9.]$/.test(e.key)) d.typed += e.key;
        else if (e.key === 'Backspace') d.typed = d.typed.slice(0, -1);
        else if (e.key === 'Enter' && Number(d.typed) > 0) {
          const a = angleOf(d.start, d.end) * DEG;
          const L = Number(d.typed);
          d.end = [d.start[0] + L * Math.cos(a), d.start[1] + L * Math.sin(a)];
          up();
        } else return;
        e.preventDefault();
        e.stopImmediatePropagation();
        redraw();
      }
    };
    const keyup = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        space.current = false;
        el.style.cursor = '';
      }
    };
    window.addEventListener('keydown', keydown, true);
    window.addEventListener('keyup', keyup);
    return () => {
      ro.disconnect();
      unsub();
      el.removeEventListener('wheel', wheel);
      document.fonts.removeEventListener('loadingdone', redraw);
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup);
    };
    // 핸들러는 항상 스토어에서 최신 상태를 읽으므로 한 번만 연결합니다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(redraw, [tool, boardId, editing?.id]);

  const drop = (e: React.DragEvent) => {
    e.preventDefault();
    const p = world(e);
    const kind = e.dataTransfer.getData(DRAG_TYPE) as PartKind;
    if (PART_KINDS.includes(kind)) addItems([partItem(kind, p, p)]);
    for (const file of e.dataTransfer.files) if (file.type.startsWith('image/')) void addImageFile(file, p);
  };

  return (
    <div className="canvas-wrap" ref={wrap} onDragOver={(e) => e.preventDefault()} onDrop={drop}>
      <canvas
        ref={canvas}
        className={`tool-${tool}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={() => {
          hover.current = null;
          redraw();
        }}
        onDoubleClick={dblclick}
        onContextMenu={(e) => e.preventDefault()}
      />
      {editing && (
        <input
          className="text-input"
          autoFocus
          value={editing.value}
          placeholder={editing.label ? tr().labelPlaceholder : tr().textPlaceholder}
          style={{
            left: editing.x * view.k + view.x,
            top: editing.y * view.k + view.y,
            fontSize: editing.size * view.k,
            width: textSize(editing.value || tr().textPlaceholder, editing.size).w * view.k + 40,
          }}
          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return; // 한글 조합 중
            if (e.key === 'Enter') commitText();
            if (e.key === 'Escape') {
              editingRef.current = null;
              setEditing(null);
            }
          }}
        />
      )}
    </div>
  );
}
