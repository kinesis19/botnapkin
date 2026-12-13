import { strFromU8, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fromFiles, pack, toFiles, unpack } from '../src/model/format';
import { mirrorItem, rotatePt } from '../src/model/geometry';
import { cloneItems, drivingPin, pinFor, prunePins, rotateSet, subtree } from '../src/model/joints';
import { recognize } from '../src/model/recognize';
import type { Item, Project, Pt } from '../src/model/types';

/** 손으로 그린 것처럼 흔들리는 경로 */
function wobble(corners: Pt[], amp = 2): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = [corners[i - 1], corners[i]];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
    for (let j = 0; j < n; j++) {
      const t = j / n;
      out.push([a[0] + (b[0] - a[0]) * t + Math.sin(out.length) * amp, a[1] + (b[1] - a[1]) * t + Math.cos(out.length * 1.7) * amp]);
    }
  }
  out.push(corners[corners.length - 1]);
  return out;
}
const circle = (rx: number, ry: number): Pt[] =>
  Array.from({ length: 60 }, (_, i) => {
    const a = (i / 59) * Math.PI * 2;
    return [200 + rx * Math.cos(a) + Math.sin(i) * 2, 200 + ry * Math.sin(a) + Math.cos(i) * 2];
  });

describe('모양 보정', () => {
  it('거의 수평인 획은 수평선이 된다', () => {
    const s = recognize(wobble([[10, 100], [310, 106]]));
    expect(s?.t).toBe('line');
    if (s?.t === 'line') expect(s.p[1]).toBe(s.p[3]);
  });
  it('사각형', () => {
    const s = recognize(wobble([[100, 100], [400, 103], [398, 200], [102, 198], [101, 104]]));
    expect(s?.t).toBe('rect');
    if (s?.t === 'rect') {
      expect(Math.abs(s.w - 300)).toBeLessThan(12);
      expect(Math.abs(s.h - 98)).toBeLessThan(12);
      expect(s.r).toBeUndefined();
    }
  });
  it('기울어진 사각형은 각도를 유지한다', () => {
    const c: Pt[] = [[100, 100], [300, 100], [300, 180], [100, 180], [100, 100]];
    const s = recognize(wobble(c.map((p) => rotatePt(p, [200, 140], 30))));
    expect(s?.t).toBe('rect');
    if (s?.t === 'rect') expect(Math.abs(s.r! - 30)).toBeLessThan(5);
  });
  it('원과 타원', () => {
    const c = recognize(circle(80, 76));
    expect(c?.t).toBe('ellipse');
    if (c?.t === 'ellipse') expect(c.w).toBe(c.h);
    expect(recognize(circle(120, 50))?.t).toBe('ellipse');
  });
  it('삼각형과 열린 곡선은 그대로 둔다', () => {
    expect(recognize(wobble([[100, 300], [200, 120], [300, 300], [100, 300]]))).toBeNull();
    expect(recognize(wobble([[0, 0], [100, 100], [200, 0]]))).toBeNull();
  });
});

const track: Item = { id: 'tr', t: 'part', k: 'track', x: 0, y: 0, w: 400, h: 110 };
const flip: Item = { id: 'fl', t: 'part', k: 'flipper', x: 250, y: 0, w: 220, h: 90 };
const wheel: Item = { id: 'wh', t: 'part', k: 'wheel', x: 330, y: 0, w: 40, h: 40 };

describe('핀 관절', () => {
  const p1 = pinFor([track, flip], [flip, track], [160, 0], 'p1')!;
  const p2 = pinFor([track, flip, wheel], [wheel, flip], [330, 0], 'p2')!;
  const items: Item[] = [track, flip, wheel, p1, p2];

  it('위에 있는 것이 돌아간다', () => {
    expect([p1.a, p1.b]).toEqual(['tr', 'fl']);
    expect([p2.a, p2.b]).toEqual(['fl', 'wh']);
  });
  it('플리퍼를 돌리면 매달린 바퀴도 같이 돈다', () => {
    const ids = subtree(items, ['fl']);
    expect([...ids].sort()).toEqual(['fl', 'p1', 'p2', 'wh']);
    const next = rotateSet(items, ids, [p1.x, p1.y], -90);
    const w = next.find((i) => i.id === 'wh')!;
    expect(w.t === 'part' && [w.x, w.y]).toEqual([160, -170]);
    expect(next[0]).toEqual(track);
  });
  it('기준까지 함께 선택하면 회전이 아니라 이동', () => {
    expect(drivingPin(items, new Set(['fl']))?.id).toBe('p1');
    expect(drivingPin(items, new Set(['tr', 'fl']))).toBeNull();
  });
  it('지운 부품의 핀은 사라지고, 복제하면 연결이 따라온다', () => {
    expect(prunePins(items.filter((i) => i.id !== 'fl')).map((i) => i.id)).toEqual(['tr', 'wh']);
    let n = 0;
    const copy = cloneItems(items, () => `n${n++}`);
    const pin = copy[3];
    expect(pin.t === 'pin' && [pin.a, pin.b]).toEqual(['n0', 'n1']);
  });
  it('좌우 반전을 두 번 하면 원래대로', () => {
    expect(mirrorItem(mirrorItem(flip, 50), 50)).toEqual(flip);
  });
});

const sample: Project = {
  name: '테스트 로봇',
  boards: [
    {
      id: 'b1',
      name: '안 A',
      memo: '# 메모\n플리퍼 길이 확인',
      items: [
        track,
        flip,
        { id: 'l', t: 'line', p: [0, 0, 100, 0], arrow: true },
        { id: 'tx', t: 'text', x: 1, y: 2, s: '글자', size: 16, c: '#dc2626' },
        { id: 'pn', t: 'pen', pts: [[0, 0], [10, 5], [12, 30]] },
        { id: 'im', t: 'image', a: 'abc123.webp', x: 0, y: 0, w: 10, h: 10 },
        { id: 'p', t: 'pin', x: 160, y: 0, a: 'tr', b: 'fl' },
        { id: 'p0', t: 'pin', x: 0, y: 0, a: null, b: 'tr' },
      ],
    },
  ],
  refs: [{ id: 'r1', title: '참고', url: 'https://example.com', tags: 'flipper' }],
  assets: { 'abc123.webp': new Uint8Array([1, 2, 3]), 'unused.webp': new Uint8Array([9]) },
};

describe('파일 형식', () => {
  it('압축 파일 왕복', () => {
    const back = unpack(pack(sample));
    expect(back.boards).toEqual(sample.boards);
    expect(back.refs).toEqual(sample.refs);
    expect(Object.keys(back.assets)).toEqual(['abc123.webp']);
  });
  it('객체 하나가 한 줄이고, 획은 차이 값으로 저장', () => {
    const text = strFromU8(toFiles(sample)['boards/b1.json']);
    expect(text.split('\n').length).toBe(sample.boards[0].items.length + 3);
    expect(text).toContain('{"id":"pn","t":"pen","x":0,"y":0,"d":[10,5,2,25]}');
  });
  it('같은 내용은 같은 바이트', () => {
    expect(pack(sample)).toEqual(pack(structuredClone(sample)));
  });
  it('경로를 벗어나는 보드 id 와 잘못된 값은 거부', () => {
    const files = toFiles(sample);
    files['project.json'] = strToU8('{"format":"botnapkin","version":1,"name":"x","boards":["../../x"]}');
    expect(() => fromFiles(files)).toThrow(/project.json/);
    const bad = toFiles(sample);
    bad['boards/b1.json'] = strToU8('{"id":"b1","name":"a","items":[{"id":"x","t":"rect","x":"1"}]}');
    expect(() => fromFiles(bad)).toThrow(/boards\/b1.json/);
  });
});

describe('손글씨 크기의 획', () => {
  it('작은 네모는 도형으로 바꾸지 않는다', () => {
    expect(recognize(wobble([[0, 0], [18, 0], [18, 18], [0, 18], [0, 0]], 0.5))).toBeNull();
  });
});
