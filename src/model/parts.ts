import type { PartKind } from './types';

export interface PartDef {
  w: number;
  h: number;
  /** 지역 좌표(중심 원점)의 SVG path */
  path: (w: number, h: number) => string;
  /** 핀·선이 붙는 점 */
  anchors: (w: number, h: number) => [number, number][];
  /** 도형 안에 쓰는 짧은 글자 */
  tag?: string;
}

const n = (v: number) => Math.round(v * 10) / 10;
const ellipse = (cx: number, cy: number, rx: number, ry = rx) =>
  `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(rx * 2)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-rx * 2)} 0Z`;
const rect = (x: number, y: number, w: number, h: number, r = 0) => {
  r = Math.min(r, w / 2, h / 2);
  if (r <= 0) return `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
  return (
    `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(r)}v${n(h - 2 * r)}` +
    `a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(r)}h${n(-(w - 2 * r))}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(-r)}` +
    `v${n(-(h - 2 * r))}a${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(-r)}Z`
  );
};

/** 양 끝 원(반지름 r1, r2)을 접선으로 이은 모양 */
function taper(x1: number, r1: number, x2: number, r2: number) {
  const d = x2 - x1;
  if (d <= Math.abs(r1 - r2)) return ellipse((x1 + x2) / 2, 0, Math.max(r1, r2));
  const co = (r1 - r2) / d;
  const si = Math.sqrt(1 - co * co);
  const large1 = co >= 0 ? 1 : 0;
  const large2 = co >= 0 ? 0 : 1;
  return (
    `M${n(x1 + r1 * co)} ${n(-r1 * si)}L${n(x2 + r2 * co)} ${n(-r2 * si)}` +
    `A${n(r2)} ${n(r2)} 0 ${large2} 1 ${n(x2 + r2 * co)} ${n(r2 * si)}` +
    `L${n(x1 + r1 * co)} ${n(r1 * si)}A${n(r1)} ${n(r1)} 0 ${large1} 1 ${n(x1 + r1 * co)} ${n(-r1 * si)}Z`
  );
}

const ends = (w: number, h: number): [number, number] => {
  const x = Math.max(0, w / 2 - h / 2);
  return [-x, x];
};

export const PARTS: Record<PartKind, PartDef> = {
  wheel: {
    w: 100,
    h: 100,
    path: (w, h) =>
      ellipse(0, 0, w / 2, h / 2) + ellipse(0, 0, w * 0.34, h * 0.34) + ellipse(0, 0, w * 0.07, h * 0.07) +
      `M0 ${n(-h * 0.34)}V${n(-h * 0.07)}`,
    anchors: () => [[0, 0]],
  },
  track: {
    w: 400,
    h: 110,
    path: (w, h) => {
      const [a, b] = ends(w, h);
      const r = h * 0.34;
      return rect(-w / 2, -h / 2, w, h, h / 2) + ellipse(a, 0, r) + ellipse(b, 0, r) + ellipse(a, 0, r * 0.2) + ellipse(b, 0, r * 0.2);
    },
    anchors: (w, h) => ends(w, h).map((x) => [x, 0]),
  },
  flipper: {
    w: 220,
    h: 90,
    path: (w, h) => {
      const r1 = h / 2;
      const r2 = h * 0.28;
      const x1 = -w / 2 + r1;
      const x2 = w / 2 - r2;
      return taper(x1, r1, x2, r2) + ellipse(x1, 0, r1 * 0.45) + ellipse(x2, 0, r2 * 0.45);
    },
    anchors: (w, h) => [
      [-w / 2 + h / 2, 0],
      [w / 2 - h * 0.28, 0],
    ],
  },
  link: {
    w: 220,
    h: 40,
    path: (w, h) => {
      const [a, b] = ends(w, h);
      return rect(-w / 2, -h / 2, w, h, h / 2) + ellipse(a, 0, h * 0.22) + ellipse(b, 0, h * 0.22);
    },
    anchors: (w, h) => ends(w, h).map((x) => [x, 0]),
  },
  motor: {
    w: 60,
    h: 60,
    path: (w, h) => rect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.18) + ellipse(0, 0, Math.min(w, h) * 0.32) + ellipse(0, 0, Math.min(w, h) * 0.08),
    anchors: () => [[0, 0]],
  },
  battery: {
    w: 150,
    h: 60,
    tag: 'BAT',
    path: (w, h) => rect(-w / 2, -h / 2, w - 8, h, 4) + rect(w / 2 - 8, -h * 0.2, 8, h * 0.4),
    anchors: () => [[0, 0]],
  },
  board: {
    w: 100,
    h: 70,
    tag: 'PCB',
    path: (w, h) => {
      const m = Math.min(w, h) * 0.12;
      let d = rect(-w / 2, -h / 2, w, h, 4);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) d += ellipse(sx * (w / 2 - m), sy * (h / 2 - m), m * 0.4);
      return d;
    },
    anchors: () => [[0, 0]],
  },
  sensor: {
    w: 50,
    h: 36,
    path: (w, h) => {
      const x = w * 0.1;
      let d = rect(-w / 2, -h / 2, w * 0.6, h, 4);
      for (const r of [h * 0.28, h * 0.52]) {
        d += `M${n(x + r * 0.7)} ${n(-r * 0.7)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r * 0.7)} ${n(r * 0.7)}`;
      }
      return d;
    },
    anchors: () => [[0, 0]],
  },
};
