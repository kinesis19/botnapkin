import { rotateItem, translate } from './geometry';
import type { Item, PinItem, Pt } from './types';

const pinsOf = (items: Item[]) => items.filter((i): i is PinItem => i.t === 'pin');

/** 그룹이면 그룹 전체, 아니면 자기 자신 */
export function unitOf(items: Item[], id: string): string[] {
  const it = items.find((i) => i.id === id);
  if (!it) return [];
  return it.g ? items.filter((i) => i.g === it.g).map((i) => i.id) : [id];
}

export const expandGroups = (items: Item[], ids: Iterable<string>) => {
  const out = new Set<string>();
  for (const id of ids) for (const u of unitOf(items, id)) out.add(u);
  return out;
};

/** ids 와 거기에 핀으로 매달린 모든 자식(과 그 핀) */
export function subtree(items: Item[], ids: Iterable<string>): Set<string> {
  const out = expandGroups(items, ids);
  const pins = pinsOf(items);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of pins) {
      if (p.a && out.has(p.a) && !out.has(p.b)) {
        for (const u of unitOf(items, p.b)) out.add(u);
        grew = true;
      }
    }
  }
  for (const p of pins) if (out.has(p.b)) out.add(p.id);
  return out;
}

/** 선택한 것을 자식으로 매달고 있는 핀. 선택이 그 핀의 부모까지 포함하면 돌리지 않습니다. */
export function drivingPin(items: Item[], ids: Set<string>): PinItem | null {
  for (const p of pinsOf(items)) {
    if (ids.has(p.b) && !(p.a && ids.has(p.a))) return p;
  }
  return null;
}

export function moveSet(items: Item[], ids: Set<string>, dx: number, dy: number): Item[] {
  return items.map((it) => (ids.has(it.id) ? translate(it, dx, dy) : it));
}

export function rotateSet(items: Item[], ids: Set<string>, c: Pt, deg: number): Item[] {
  return items.map((it) => (ids.has(it.id) ? rotateItem(it, c, deg) : it));
}

/**
 * 점에 있는 도형(위에서부터)으로 핀을 만듭니다.
 * 맨 위 도형이 돌아가는 쪽(b), 그 아래의 다른 도형이 기준(a)입니다.
 */
export function pinFor(items: Item[], stack: Item[], at: Pt, id: string): PinItem | null {
  const solid = stack.filter((i) => i.t !== 'pin' && i.t !== 'text');
  if (!solid.length) return null;
  const order = new Map(items.map((i, z) => [i.id, z]));
  const top = [...solid].sort((x, y) => order.get(y.id)! - order.get(x.id)!);
  const b = top[0];
  const bUnit = new Set(unitOf(items, b.id));
  const a = top.find((i) => !bUnit.has(i.id)) ?? null;
  // 순환 방지: 기준이 이미 돌아가는 쪽에 매달려 있으면 뒤집습니다.
  const cyclic = a && subtree(items, [b.id]).has(a.id);
  const [pa, pb] = cyclic ? [b.id, a!.id] : [a?.id ?? null, b.id];
  return { t: 'pin', id, x: at[0], y: at[1], a: pa, b: pb! };
}

/** 지워진 부품을 가리키는 핀을 정리합니다 */
export function prunePins(items: Item[]): Item[] {
  const ids = new Set(items.map((i) => i.id));
  return items.filter((i) => i.t !== 'pin' || (ids.has(i.b) && (!i.a || ids.has(i.a))));
}

/** 새 id 를 주어 복제 (핀·그룹 연결 유지) */
export function cloneItems(src: Item[], newId: () => string): Item[] {
  const ids = new Map(src.map((i) => [i.id, newId()]));
  const groups = new Map<string, string>();
  return src.flatMap((i): Item[] => {
    const c = { ...i, id: ids.get(i.id)! } as Item;
    if (i.g) {
      if (!groups.has(i.g)) groups.set(i.g, newId());
      c.g = groups.get(i.g);
    }
    if (c.t === 'pin') {
      const b = ids.get(c.b);
      if (!b) return [];
      c.b = b;
      c.a = c.a ? (ids.get(c.a) ?? c.a) : null;
    }
    return [c];
  });
}
