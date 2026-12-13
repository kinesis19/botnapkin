import { boxCorners, dist, rotatePt } from './geometry';
import { PARTS } from './parts';
import type { Item, Pt } from './types';

export const GRID = 20;

/** 선·핀이 달라붙는 점 */
export function anchorsOf(it: Item): Pt[] {
  switch (it.t) {
    case 'line': {
      const [x1, y1, x2, y2] = it.p;
      return [[x1, y1], [x2, y2], [(x1 + x2) / 2, (y1 + y2) / 2]];
    }
    case 'rect': {
      const c = boxCorners(it.x, it.y, it.w, it.h, it.r);
      const mids = c.map((p, i) => [(p[0] + c[(i + 1) % 4][0]) / 2, (p[1] + c[(i + 1) % 4][1]) / 2] as Pt);
      return [[it.x, it.y], ...c, ...mids];
    }
    case 'ellipse': {
      const pts: Pt[] = [[it.x - it.w / 2, it.y], [it.x + it.w / 2, it.y], [it.x, it.y - it.h / 2], [it.x, it.y + it.h / 2]];
      return [[it.x, it.y], ...pts.map((p) => rotatePt(p, [it.x, it.y], it.r))];
    }
    case 'part': {
      const local = PARTS[it.k].anchors(it.w, it.h);
      const pts = local.map(([x, y]) => rotatePt([it.x + (it.f ? -x : x), it.y + y], [it.x, it.y], it.r));
      return [[it.x, it.y], ...pts];
    }
    case 'pen':
      return [it.pts[0], it.pts[it.pts.length - 1]];
    case 'pin':
      return [[it.x, it.y]];
    default:
      return [];
  }
}

export interface SnapOptions {
  items: Item[];
  /** 달라붙는 거리(월드 단위) */
  tol: number;
  grid: boolean;
  axis: number | null;
}

/** 도형의 점 → 대칭축 → 격자 순으로 붙입니다. hit 은 도형의 점에 붙었는지 여부 */
export function snapPoint(p: Pt, o: SnapOptions): { p: Pt; hit: boolean } {
  let best: Pt | null = null;
  let bd = o.tol;
  for (const it of o.items) {
    for (const a of anchorsOf(it)) {
      const d = dist(p, a);
      if (d <= bd) {
        bd = d;
        best = a;
      }
    }
  }
  if (best) return { p: [best[0], best[1]], hit: true };
  let [x, y] = p;
  if (o.grid) {
    const gx = Math.round(x / GRID) * GRID;
    const gy = Math.round(y / GRID) * GRID;
    if (Math.abs(gx - x) <= o.tol * 0.7) x = gx;
    if (Math.abs(gy - y) <= o.tol * 0.7) y = gy;
  }
  if (o.axis !== null && Math.abs(x - o.axis) <= o.tol) x = o.axis;
  return { p: [x, y], hit: false };
}
