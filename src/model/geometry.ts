import { isBox, type Item, type Pt } from './types';

export const DEG = Math.PI / 180;
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const round1 = (n: number) => Math.round(n * 10) / 10;
export const normDeg = (d: number) => {
  const n = ((((d + 180) % 360) + 360) % 360) - 180;
  return n === -180 ? 180 : round1(n);
};

export function rotatePt(p: Pt, c: Pt, deg = 0): Pt {
  if (!deg) return [p[0], p[1]];
  const s = Math.sin(deg * DEG);
  const co = Math.cos(deg * DEG);
  const dx = p[0] - c[0];
  const dy = p[1] - c[1];
  return [c[0] + dx * co - dy * s, c[1] + dx * s + dy * co];
}

export function segDist(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** Ramer–Douglas–Peucker 점 줄이기 */
export function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts.slice();
  const a = pts[0];
  const b = pts[pts.length - 1];
  let max = 0;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], a, b);
    if (d > max) {
      max = d;
      idx = i;
    }
  }
  if (max <= eps) return [a, b];
  return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
}

export const textSize = (s: string, size: number) => {
  // 캔버스 없이도 쓸 수 있는 근사값: 한글 등 전각은 1em, 나머지는 0.58em
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 0x2e7f ? size : size * 0.58;
  return { w: Math.max(w, size * 0.5), h: size * 1.25 };
};

export function boxCorners(x: number, y: number, w: number, h: number, r = 0): Pt[] {
  const c: Pt = [x, y];
  const pts: Pt[] = [
    [x - w / 2, y - h / 2],
    [x + w / 2, y - h / 2],
    [x + w / 2, y + h / 2],
    [x - w / 2, y + h / 2],
  ];
  return pts.map((p) => rotatePt(p, c, r));
}

export function outlinePoints(it: Item): Pt[] {
  if (isBox(it)) return boxCorners(it.x, it.y, it.w, it.h, it.r);
  switch (it.t) {
    case 'line':
      return [
        [it.p[0], it.p[1]],
        [it.p[2], it.p[3]],
      ];
    case 'pen':
      return it.pts;
    case 'text': {
      const { w, h } = textSize(it.s, it.size);
      return boxCorners(it.x + w / 2, it.y + h / 2, w, h, 0).map((p) => rotatePt(p, [it.x, it.y], it.r ?? 0));
    }
    case 'pin':
      return [[it.x, it.y]];
  }
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function bounds(items: Item[]): Bounds | null {
  let b: Bounds | null = null;
  for (const it of items) {
    for (const [x, y] of outlinePoints(it)) {
      b ??= { x0: x, y0: y, x1: x, y1: y };
      b.x0 = Math.min(b.x0, x);
      b.y0 = Math.min(b.y0, y);
      b.x1 = Math.max(b.x1, x);
      b.y1 = Math.max(b.y1, y);
    }
  }
  return b;
}

/** 월드 좌표를 상자 도형의 지역 좌표로 */
export function toLocal(p: Pt, x: number, y: number, r = 0): Pt {
  const q = rotatePt(p, [x, y], -r);
  return [q[0] - x, q[1] - y];
}

/** 외곽선까지의 거리와, 안쪽을 눌렀는지 여부 */
function probe(it: Item, p: Pt): { edge: number; inside: boolean; area: number } {
  const none = { edge: Infinity, inside: false, area: Infinity };
  if (it.t === 'pin') return { edge: Math.max(0, dist(p, [it.x, it.y]) - 4), inside: false, area: 0 };
  if (it.t === 'line') return { ...none, edge: segDist(p, [it.p[0], it.p[1]], [it.p[2], it.p[3]]) };
  if (it.t === 'pen') {
    let d = Infinity;
    for (let i = 1; i < it.pts.length; i++) d = Math.min(d, segDist(p, it.pts[i - 1], it.pts[i]));
    return { ...none, edge: d };
  }
  const pts = outlinePoints(it);
  let edge = Infinity;
  for (let i = 0; i < 4; i++) edge = Math.min(edge, segDist(p, pts[i], pts[(i + 1) % 4]));
  let inside: boolean;
  let area: number;
  if (it.t === 'text') {
    const { w, h } = textSize(it.s, it.size);
    const [lx, ly] = toLocal(p, it.x, it.y, it.r);
    inside = lx >= 0 && ly >= 0 && lx <= w && ly <= h;
    area = 0;
    return { edge: inside ? 0 : edge, inside, area };
  }
  const [lx, ly] = toLocal(p, it.x, it.y, it.r);
  if (it.t === 'ellipse' || (it.t === 'part' && it.k === 'wheel')) {
    const k = Math.hypot(lx / (it.w / 2 || 1), ly / (it.h / 2 || 1));
    inside = k <= 1;
    edge = Math.abs(k - 1) * (Math.min(it.w, it.h) / 2);
  } else {
    inside = Math.abs(lx) <= it.w / 2 && Math.abs(ly) <= it.h / 2;
  }
  area = it.w * it.h;
  return { edge, inside, area };
}

/**
 * 점 p 에 있는 도형들을 우선순위대로 돌려줍니다.
 * 1) 핀  2) 외곽선을 누른 것(위에 그린 것 먼저)  3) 안쪽을 누른 것(작은 것 먼저)
 */
export function hitAll(items: Item[], p: Pt, tol: number): Item[] {
  const pins: Item[] = [];
  const edges: Item[] = [];
  const inner: { it: Item; area: number; z: number }[] = [];
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    const h = probe(it, p);
    if (h.edge <= tol) (it.t === 'pin' ? pins : edges).push(it);
    else if (h.inside) inner.push({ it, area: h.area, z: i });
  }
  inner.sort((a, b) => a.area - b.area || b.z - a.z);
  return [...pins, ...edges, ...inner.map((e) => e.it)];
}

/** 위치 이동 */
export function translate(it: Item, dx: number, dy: number): Item {
  switch (it.t) {
    case 'line':
      return { ...it, p: [round1(it.p[0] + dx), round1(it.p[1] + dy), round1(it.p[2] + dx), round1(it.p[3] + dy)] };
    case 'pen':
      return { ...it, pts: it.pts.map(([x, y]) => [round1(x + dx), round1(y + dy)] as Pt) };
    default:
      return { ...it, x: round1(it.x + dx), y: round1(it.y + dy) };
  }
}

/** 점 c 를 중심으로 회전 */
export function rotateItem(it: Item, c: Pt, deg: number): Item {
  const rp = (x: number, y: number): Pt => {
    const q = rotatePt([x, y], c, deg);
    return [round1(q[0]), round1(q[1])];
  };
  switch (it.t) {
    case 'line':
      return { ...it, p: [...rp(it.p[0], it.p[1]), ...rp(it.p[2], it.p[3])] };
    case 'pen':
      return { ...it, pts: it.pts.map(([x, y]) => rp(x, y)) };
    case 'pin': {
      const [x, y] = rp(it.x, it.y);
      return { ...it, x, y };
    }
    default: {
      const [x, y] = rp(it.x, it.y);
      return { ...it, x, y, r: normDeg((it.r ?? 0) + deg) || undefined };
    }
  }
}

/** 세로축 x=axis 에 대해 좌우 반전 */
export function mirrorItem(it: Item, axis: number): Item {
  const mx = (x: number) => round1(2 * axis - x);
  switch (it.t) {
    case 'line':
      return { ...it, p: [mx(it.p[0]), it.p[1], mx(it.p[2]), it.p[3]] };
    case 'pen':
      return { ...it, pts: it.pts.map(([x, y]) => [mx(x), y] as Pt) };
    case 'pin':
      return { ...it, x: mx(it.x) };
    case 'text': {
      // 글자는 뒤집지 않고 위치만 반대편으로
      const { w } = textSize(it.s, it.size);
      return { ...it, x: round1(mx(it.x) - w), r: normDeg(-(it.r ?? 0)) || undefined };
    }
    case 'part':
    case 'image':
      return { ...it, x: mx(it.x), r: normDeg(-(it.r ?? 0)) || undefined, f: !it.f || undefined };
    default:
      return { ...it, x: mx(it.x), r: normDeg(-(it.r ?? 0)) || undefined };
  }
}
