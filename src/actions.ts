import { bounds, mirrorItem, translate } from './model/geometry';
import { cloneItems, expandGroups, prunePins, subtree } from './model/joints';
import { uid, type Item } from './model/types';
import { currentBoard, useStore } from './store';

const st = () => useStore.getState();
const items = () => currentBoard(st()).items;
const selected = () => {
  const ids = new Set(st().selection);
  return items().filter((i) => ids.has(i.id));
};

/** 대칭 그리기가 켜져 있으면 반대편에도 만듭니다 */
export function withMirror(added: Item[]): Item[] {
  const axis = st().mirror;
  if (axis === null) return added;
  const twins = cloneItems(added, uid).map((i) => mirrorItem(i, axis));
  const b = bounds(added);
  const centered = b && Math.abs((b.x0 + b.x1) / 2 - axis) < 1;
  return centered ? added : [...added, ...twins];
}

export function addItems(added: Item[]) {
  st().commit([...items(), ...withMirror(added)]);
}

export function remove(ids: Iterable<string> = st().selection) {
  const drop = expandGroups(items(), ids);
  if (!drop.size) return;
  st().commit(prunePins(items().filter((i) => !drop.has(i.id))));
  st().select([]);
}

let clipboard: Item[] = [];

/** 선택과, 선택한 부품끼리를 잇는 핀 */
function selectionWithPins() {
  const ids = expandGroups(items(), st().selection);
  return items().filter((i) => ids.has(i.id) || (i.t === 'pin' && ids.has(i.b) && (!i.a || ids.has(i.a))));
}

export const copy = () => {
  const s = selectionWithPins();
  if (s.length) clipboard = s;
  return s.length > 0;
};

function insertCopies(src: Item[], dx: number, dy: number) {
  const copies = cloneItems(src, uid).map((i) => translate(i, dx, dy));
  if (!copies.length) return;
  st().commit([...items(), ...copies]);
  st().setTool('select');
  st().select(copies.map((i) => i.id));
}

export const paste = () => {
  insertCopies(clipboard, 20, 20);
  clipboard = clipboard.map((i) => translate(i, 20, 20));
};
export const duplicate = () => insertCopies(selectionWithPins(), 20, 20);

export function group() {
  const ids = expandGroups(items(), st().selection);
  if (ids.size < 2) return;
  const g = uid();
  st().commit(items().map((i) => (ids.has(i.id) && i.t !== 'pin' ? { ...i, g } : i)));
}

export function ungroup() {
  const ids = expandGroups(items(), st().selection);
  st().commit(items().map((i) => (ids.has(i.id) && i.g ? { ...i, g: undefined } : i)));
}

/** 선택을 제자리에서 좌우 반전 */
export function flip() {
  const ids = subtree(items(), st().selection);
  const b = bounds(items().filter((i) => ids.has(i.id)));
  if (!b) return;
  const axis = (b.x0 + b.x1) / 2;
  st().commit(items().map((i) => (ids.has(i.id) ? mirrorItem(i, axis) : i)));
}

/** 대칭축(없으면 선택의 오른쪽 끝) 반대편에 복제 */
export function mirrorCopy() {
  const src = selectionWithPins();
  const b = bounds(src);
  if (!b) return;
  const axis = st().mirror ?? b.x1 + 20;
  insertCopies(src.map((i) => mirrorItem(i, axis)), 0, 0);
}

export function restack(to: 'front' | 'back') {
  const ids = expandGroups(items(), st().selection);
  const inSel = items().filter((i) => ids.has(i.id));
  const rest = items().filter((i) => !ids.has(i.id));
  if (inSel.length) st().commit(to === 'front' ? [...rest, ...inSel] : [...inSel, ...rest]);
}

export const selectAll = () => {
  st().setTool('select');
  st().select(items().map((i) => i.id));
};

export function update(id: string, patch: Record<string, unknown>) {
  st().commit(items().map((i) => (i.id === id ? ({ ...i, ...patch } as Item) : i)));
}

export function setColor(color: string | undefined) {
  st().set({ color });
  const ids = new Set(st().selection);
  if (ids.size) st().commit(items().map((i) => (ids.has(i.id) && i.t !== 'pin' ? { ...i, c: color } : i)));
}

export function swapPin(id: string) {
  const pin = items().find((i) => i.id === id);
  if (pin?.t === 'pin' && pin.a) update(id, { a: pin.b, b: pin.a });
}

export const selectionItems = selected;

export function fitView(width: number, height: number) {
  const b = bounds(items());
  if (!b) return st().setView({ x: width / 2, y: height / 2, k: 1 });
  const k = Math.min(2, Math.min(width / (b.x1 - b.x0 + 120), height / (b.y1 - b.y0 + 120)));
  st().setView({ k, x: width / 2 - ((b.x0 + b.x1) / 2) * k, y: height / 2 - ((b.y0 + b.y1) / 2) * k });
}
