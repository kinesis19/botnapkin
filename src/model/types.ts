export type Pt = [number, number];

interface Base {
  id: string;
  /** 그룹 id */
  g?: string;
  /** 선 색 (없으면 기본 먹색) */
  c?: string;
}

export interface LineItem extends Base {
  t: 'line';
  p: [number, number, number, number];
  arrow?: boolean;
}

/** x, y 는 중심, r 은 도(degree) */
interface BoxBase extends Base {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
}

export interface RectItem extends BoxBase {
  t: 'rect';
}
export interface EllipseItem extends BoxBase {
  t: 'ellipse';
}

export const PART_KINDS = ['wheel', 'track', 'flipper', 'link', 'motor', 'battery', 'board', 'sensor'] as const;
export type PartKind = (typeof PART_KINDS)[number];

export interface PartItem extends BoxBase {
  t: 'part';
  k: PartKind;
  /** 좌우 반전 */
  f?: boolean;
  /** 이름표 */
  s?: string;
}

export interface ImageItem extends BoxBase {
  t: 'image';
  /** assets 파일 이름 */
  a: string;
  f?: boolean;
}

export interface TextItem extends Base {
  t: 'text';
  x: number;
  y: number;
  s: string;
  size: number;
  r?: number;
}

export interface PenItem extends Base {
  t: 'pen';
  pts: Pt[];
}

/** 핀 관절. a=기준 부품(null 이면 바닥), b=돌아가는 부품 */
export interface PinItem extends Base {
  t: 'pin';
  x: number;
  y: number;
  a: string | null;
  b: string;
}

export type BoxItem = RectItem | EllipseItem | PartItem | ImageItem;
export type Item = LineItem | BoxItem | TextItem | PenItem | PinItem;

export interface Board {
  id: string;
  name: string;
  items: Item[];
  memo: string;
}

export interface Ref {
  id: string;
  title: string;
  url?: string;
  tags?: string;
  note?: string;
  /** assets 파일 이름 */
  img?: string;
}

export interface Project {
  name: string;
  boards: Board[];
  refs: Ref[];
  /** 파일 이름(<해시>.<확장자>) → 내용 */
  assets: Record<string, Uint8Array>;
}

export const isBox = (it: Item): it is BoxItem =>
  it.t === 'rect' || it.t === 'ellipse' || it.t === 'part' || it.t === 'image';

export const uid = () => Math.random().toString(36).slice(2, 9);
