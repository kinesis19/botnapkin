import { DEG, dist, normDeg, rotatePt, round1, segDist, simplify } from './geometry';
import type { Pt } from './types';

export type Shape =
  | { t: 'line'; p: [number, number, number, number] }
  | { t: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number; r?: number };

/** 각도가 step 의 배수에 tol 안으로 가까우면 붙입니다 */
export function snapAngle(deg: number, step: number, tol: number) {
  const s = Math.round(deg / step) * step;
  return Math.abs(s - deg) <= tol ? s : deg;
}

/** 시작점을 고정하고 길이를 유지한 채 15° 단위 각도에 붙입니다 */
export function snapLine(a: Pt, b: Pt, step = 15, tol = 4): Pt {
  const len = dist(a, b);
  const deg = Math.atan2(b[1] - a[1], b[0] - a[0]) / DEG;
  const s = snapAngle(deg, step, tol);
  if (s === deg) return b;
  return [round1(a[0] + len * Math.cos(s * DEG)), round1(a[1] + len * Math.sin(s * DEG))];
}

function pathLength(pts: Pt[]) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]);
  return l;
}

/** 일정한 간격으로 다시 찍어, 마우스 속도에 따른 쏠림을 없앱니다 */
function resample(pts: Pt[], n: number): Pt[] {
  const step = pathLength(pts) / (n - 1);
  const out: Pt[] = [pts[0]];
  let acc = 0;
  let prev = pts[0];
  for (let i = 1; i < pts.length && out.length < n; i++) {
    let d = dist(prev, pts[i]);
    while (acc + d >= step && d > 0 && out.length < n) {
      const t = (step - acc) / d;
      prev = [prev[0] + (pts[i][0] - prev[0]) * t, prev[1] + (pts[i][1] - prev[1]) * t];
      out.push(prev);
      d = dist(prev, pts[i]);
      acc = 0;
    }
    acc += d;
    prev = pts[i];
  }
  return out;
}

/** 넓이가 가장 작은 외접 사각형(2° 간격 탐색) */
function minBox(pts: Pt[]) {
  let best = { a: 0, x: 0, y: 0, w: 0, h: 0, area: Infinity };
  for (let a = -44; a <= 46; a += 2) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) {
      const [x, y] = rotatePt(p, [0, 0], -a);
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    const area = (x1 - x0) * (y1 - y0);
    if (area < best.area) best = { a, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, area };
  }
  const c = rotatePt([best.x, best.y], [0, 0], best.a);
  return { a: best.a, x: c[0], y: c[1], w: best.w, h: best.h };
}

/** 손으로 그린 획이 선·사각형·원 중 무엇에 가까운지 판단합니다. 아니면 null */
export function recognize(raw: Pt[]): Shape | null {
  if (raw.length < 3) return null;
  const len = pathLength(raw);
  // 작은 획은 손글씨일 가능성이 높아 그대로 둡니다
  if (len < 30) return null;
  const a = raw[0];
  const b = raw[raw.length - 1];
  const chord = dist(a, b);

  if (chord > len * 0.85) {
    const dev = Math.max(...raw.map((p) => segDist(p, a, b)));
    if (dev <= Math.max(5, chord * 0.06)) {
      const e = snapLine(a, b, 15, 5);
      return { t: 'line', p: [round1(a[0]), round1(a[1]), round1(e[0]), round1(e[1])] };
    }
    return null;
  }

  if (chord > len * 0.2) return null; // 닫히지 않은 곡선

  const pts = resample(raw, 80);
  const box = minBox(pts);
  const { w, h } = box;
  const size = Math.min(w, h);
  if (size < 24) return null;

  const local = pts.map((p) => {
    const q = rotatePt(p, [box.x, box.y], -box.a);
    return [q[0] - box.x, q[1] - box.y] as Pt;
  });
  let eRect = 0;
  let eEll = 0;
  for (const [x, y] of local) {
    eRect += Math.min(Math.abs(Math.abs(x) - w / 2), Math.abs(Math.abs(y) - h / 2));
    const k = Math.hypot(x / (w / 2), y / (h / 2));
    eEll += Math.abs(k - 1) * (size / 2);
  }
  eRect /= local.length * size;
  eEll /= local.length * size;
  if (Math.min(eRect, eEll) > 0.075) return null;

  // 삼각형처럼 꼭짓점이 모자란 모양은 사각형으로 바꾸지 않습니다
  const isRect = eRect < eEll;
  if (isRect) {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const reached = corners.every(([sx, sy]) =>
      local.some((p) => dist(p, [(sx * w) / 2, (sy * h) / 2]) < Math.max(10, size * 0.3)),
    );
    if (!reached) return null;
  }

  let r = snapAngle(box.a, 90, 7);
  let W = w;
  let H = h;
  if (!isRect && Math.abs(w - h) < Math.max(w, h) * 0.15) {
    W = H = (w + h) / 2; // 원
    r = 0;
  } else {
    if (isRect && Math.abs(w - h) < Math.max(w, h) * 0.1) W = H = (w + h) / 2;
    r = snapAngle(r, 15, 4);
    // 90° 는 가로세로를 바꿔 0° 로
    if (Math.abs(r) === 90) {
      [W, H] = [H, W];
      r = 0;
    }
  }
  return {
    t: isRect ? 'rect' : 'ellipse',
    x: round1(box.x),
    y: round1(box.y),
    w: round1(W),
    h: round1(H),
    ...(normDeg(r) ? { r: normDeg(r) } : {}),
  };
}

export const smoothStroke = (pts: Pt[], eps: number): Pt[] =>
  simplify(pts, eps).map(([x, y]) => [Math.round(x), Math.round(y)]);
