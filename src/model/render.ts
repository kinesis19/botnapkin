import { textSize } from './geometry';
import { PARTS } from './parts';
import type { Item, Pt } from './types';

export const INK = '#1e293b';
export const FONT = 'A2z, system-ui, -apple-system, "Segoe UI", "Malgun Gothic", "Noto Sans KR", sans-serif';
export const STROKE = 2.5;

interface Place {
  x: number;
  y: number;
  r: number;
  f: boolean;
}

export type Prim =
  | { kind: 'path'; d: string; color: string; width: number; fill?: string; at?: Place }
  | { kind: 'text'; s: string; x: number; y: number; size: number; color: string; center: boolean; at?: Place }
  | { kind: 'image'; a: string; w: number; h: number; at: Place };

const n = (v: number) => Math.round(v * 10) / 10;

export function penPath(pts: Pt[]) {
  if (pts.length < 2) return '';
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    const next = pts[i + 1];
    const [px, py] = pts[i - 1];
    // 촘촘한 곡선 구간만 부드럽게 잇고, 꺾인 모서리는 그대로 둡니다
    if (next && Math.hypot(x - px, y - py) < 24 && Math.hypot(next[0] - x, next[1] - y) < 24) {
      d += `Q${n(x)} ${n(y)} ${n((x + next[0]) / 2)} ${n((y + next[1]) / 2)}`;
    } else d += `L${n(x)} ${n(y)}`;
  }
  return d;
}

function arrowHead([x1, y1, x2, y2]: [number, number, number, number]) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const L = 14;
  const p = (da: number) => `${n(x2 - L * Math.cos(a + da))} ${n(y2 - L * Math.sin(a + da))}`;
  return `M${p(0.45)}L${n(x2)} ${n(y2)}L${p(-0.45)}`;
}

export function prims(it: Item): Prim[] {
  const color = it.c ?? INK;
  const path = (d: string, at?: Place, extra?: { width?: number; fill?: string; color?: string }): Prim => ({
    kind: 'path',
    d,
    color: extra?.color ?? color,
    width: extra?.width ?? STROKE,
    fill: extra?.fill,
    at,
  });
  switch (it.t) {
    case 'line': {
      const d = `M${it.p[0]} ${it.p[1]}L${it.p[2]} ${it.p[3]}`;
      return [path(it.arrow ? d + arrowHead(it.p) : d)];
    }
    case 'pen':
      return [path(penPath(it.pts))];
    case 'pin': {
      const circle = (r: number) => `M${n(it.x - r)} ${n(it.y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
      return [path(circle(7), undefined, { color: '#dc2626', fill: '#ffffff' }), path(circle(2), undefined, { color: '#dc2626', fill: '#dc2626' })];
    }
    case 'text': {
      const at: Place = { x: it.x, y: it.y, r: it.r ?? 0, f: false };
      return [{ kind: 'text', s: it.s, x: 0, y: textSize(it.s, it.size).h / 2, size: it.size, color, center: false, at }];
    }
  }
  const at: Place = { x: it.x, y: it.y, r: it.r ?? 0, f: 'f' in it && !!it.f };
  const { w, h } = it;
  if (it.t === 'image') return [{ kind: 'image', a: it.a, w, h, at }];
  if (it.t === 'rect') return [path(`M${n(-w / 2)} ${n(-h / 2)}h${n(w)}v${n(h)}h${n(-w)}Z`, at)];
  if (it.t === 'ellipse') {
    return [path(`M${n(-w / 2)} 0a${n(w / 2)} ${n(h / 2)} 0 1 0 ${n(w)} 0a${n(w / 2)} ${n(h / 2)} 0 1 0 ${n(-w)} 0Z`, at)];
  }
  const def = PARTS[it.k];
  const out = [path(def.path(w, h), at)];
  const label = it.s || def.tag;
  if (label) {
    const upright: Place = { ...at, f: false, r: Math.abs(at.r) > 90 ? at.r + 180 : at.r };
    const size = Math.max(9, Math.min(16, h * 0.3));
    out.push({ kind: 'text', s: label, x: 0, y: 0, size, color, center: true, at: upright });
  }
  return out;
}

export type ImageLookup = (name: string) => CanvasImageSource | null;

export function paint(ctx: CanvasRenderingContext2D, it: Item, image: ImageLookup, minWidth = 0) {
  for (const p of prims(it)) {
    ctx.save();
    if (p.at) {
      ctx.translate(p.at.x, p.at.y);
      ctx.rotate((p.at.r * Math.PI) / 180);
      if (p.at.f) ctx.scale(-1, 1);
    }
    if (p.kind === 'path') {
      const path = new Path2D(p.d);
      if (p.fill) {
        ctx.fillStyle = p.fill;
        ctx.fill(path);
      }
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(p.width, minWidth);
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke(path);
    } else if (p.kind === 'text') {
      ctx.fillStyle = p.color;
      ctx.font = `${p.size}px ${FONT}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = p.center ? 'center' : 'left';
      ctx.fillText(p.s, p.x, p.y);
    } else {
      const img = image(p.a);
      if (img) ctx.drawImage(img, -p.w / 2, -p.h / 2, p.w, p.h);
      else ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.restore();
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toSvg(items: Item[], dataUrl: (name: string) => string, area: { x: number; y: number; w: number; h: number }) {
  const body = items
    .flatMap(prims)
    .map((p) => {
      const t = p.at ? ` transform="translate(${n(p.at.x)} ${n(p.at.y)}) rotate(${n(p.at.r)})${p.at.f ? ' scale(-1 1)' : ''}"` : '';
      if (p.kind === 'path') {
        return `<path d="${p.d}" fill="${p.fill ?? 'none'}" stroke="${p.color}" stroke-width="${p.width}"${t}/>`;
      }
      if (p.kind === 'text') {
        const anchor = p.center ? ' text-anchor="middle"' : '';
        return `<text x="${n(p.x)}" y="${n(p.y)}" font-size="${n(p.size)}" fill="${p.color}" dominant-baseline="central"${anchor}${t}>${esc(p.s)}</text>`;
      }
      return `<image x="${n(-p.w / 2)}" y="${n(-p.h / 2)}" width="${n(p.w)}" height="${n(p.h)}" preserveAspectRatio="none" href="${dataUrl(p.a)}"${t}/>`;
    })
    .join('\n');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(area.w)}" height="${n(area.h)}" viewBox="${n(area.x)} ${n(area.y)} ${n(area.w)} ${n(area.h)}" ` +
    `font-family='${FONT}' stroke-linecap="round" stroke-linejoin="round">\n` +
    `<rect x="${n(area.x)}" y="${n(area.y)}" width="${n(area.w)}" height="${n(area.h)}" fill="#ffffff"/>\n${body}\n</svg>\n`
  );
}
