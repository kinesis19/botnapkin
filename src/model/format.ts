/**
 * botnapkin 파일 형식 v1
 *
 *   project.json        프로젝트 이름과 보드 순서
 *   boards/<id>.json    도형·부품·관절 (객체 하나가 한 줄)
 *   notes/<id>.md       보드 메모
 *   refs.json           레퍼런스
 *   assets/<해시>.<ext>  이미지
 *
 * .botnapkin 파일은 위 폴더를 그대로 zip 으로 묶은 것입니다.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import * as z from 'zod/mini';
import { tr } from '../i18n';
import { PART_KINDS, type Board, type Item, type Project, type Pt, type Ref } from './types';

export type FileMap = Record<string, Uint8Array>;

export const FORMAT_VERSION = 1;
const ID = z.string().check(z.regex(/^[A-Za-z0-9_-]{1,40}$/));
export const ASSET_NAME = /^[a-z0-9]{1,64}\.(webp|png|jpg|gif)$/;
const ASSET = z.string().check(z.regex(ASSET_NAME));

const num = z.number();
const opt = z.optional;
const base = { id: ID, g: opt(ID), c: opt(z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/))) };
const box = { x: num, y: num, w: num, h: num, r: opt(num) };

export const ItemSchema = z.discriminatedUnion('t', [
  z.object({ ...base, t: z.literal('line'), p: z.tuple([num, num, num, num]), arrow: opt(z.boolean()) }),
  z.object({ ...base, t: z.literal('rect'), ...box }),
  z.object({ ...base, t: z.literal('ellipse'), ...box }),
  z.object({ ...base, t: z.literal('part'), k: z.enum(PART_KINDS), ...box, f: opt(z.boolean()), s: opt(z.string()) }),
  z.object({ ...base, t: z.literal('image'), a: ASSET, ...box, f: opt(z.boolean()) }),
  z.object({ ...base, t: z.literal('text'), x: num, y: num, s: z.string(), size: num, r: opt(num) }),
  z.object({ ...base, t: z.literal('pen'), x: num, y: num, d: z.array(num) }),
  z.object({ ...base, t: z.literal('pin'), x: num, y: num, a: z.nullable(ID), b: ID }),
]);

export const ProjectSchema = z.object({
  format: z.literal('botnapkin'),
  version: num,
  name: z.string(),
  boards: z.array(ID),
});

export const BoardSchema = z.object({ id: ID, name: z.string(), items: z.array(ItemSchema) });

export const RefsSchema = z.array(
  z.object({ id: ID, title: z.string(), url: opt(z.string()), tags: opt(z.string()), note: opt(z.string()), img: opt(ASSET) }),
);

/** 파일에 쓰는 키 순서. 순서를 고정해야 git 비교가 깔끔합니다. */
const KEYS = ['id', 't', 'k', 'a', 'b', 'x', 'y', 'w', 'h', 'r', 'f', 'p', 'd', 's', 'size', 'arrow', 'c', 'g'] as const;

function ordered(o: object, keys: readonly string[]) {
  const src = o as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const v = src[k];
    if (v !== undefined && v !== false && v !== '') out[k] = v;
    else if (k === 's' && src.t === 'text') out[k] = v;
  }
  return out;
}

function encodeItem(it: Item) {
  if (it.t !== 'pen') return ordered(it, KEYS);
  // 획: 첫 점 + 이전 점과의 정수 차이
  const [x, y] = [Math.round(it.pts[0][0]), Math.round(it.pts[0][1])];
  const d: number[] = [];
  let [px, py] = [x, y];
  for (const [qx, qy] of it.pts.slice(1)) {
    const [rx, ry] = [Math.round(qx), Math.round(qy)];
    d.push(rx - px, ry - py);
    [px, py] = [rx, ry];
  }
  const { pts: _pts, ...rest } = it;
  return ordered({ ...rest, x, y, d }, KEYS);
}

function decodeItem(raw: z.infer<typeof ItemSchema>): Item {
  if (raw.t !== 'pen') return raw as Item;
  const { x, y, d, ...rest } = raw;
  const pts: Pt[] = [[x, y]];
  let [px, py] = [x, y];
  for (let i = 0; i + 1 < d.length; i += 2) {
    px += d[i];
    py += d[i + 1];
    pts.push([px, py]);
  }
  return { ...rest, pts };
}

const lines = (arr: unknown[]) => (arr.length ? `[\n${arr.map((a) => JSON.stringify(a)).join(',\n')}\n]` : '[]');

export function encodeBoard(b: Board) {
  return `{"id":${JSON.stringify(b.id)},"name":${JSON.stringify(b.name)},"items":${lines(b.items.map(encodeItem))}}\n`;
}

export function toFiles(p: Project): FileMap {
  const files: FileMap = {};
  files['project.json'] = strToU8(
    JSON.stringify({ format: 'botnapkin', version: FORMAT_VERSION, name: p.name, boards: p.boards.map((b) => b.id) }, null, 2) + '\n',
  );
  for (const b of p.boards) {
    files[`boards/${b.id}.json`] = strToU8(encodeBoard(b));
    if (b.memo) files[`notes/${b.id}.md`] = strToU8(b.memo);
  }
  const refs: Ref[] = p.refs;
  files['refs.json'] = strToU8(lines(refs.map((r) => ordered(r, ['id', 'title', 'url', 'tags', 'note', 'img']))) + '\n');
  // 어디에서도 쓰지 않는 이미지는 저장하지 않습니다
  const used = new Set<string>();
  for (const r of p.refs) if (r.img) used.add(r.img);
  for (const b of p.boards) for (const it of b.items) if (it.t === 'image') used.add(it.a);
  for (const name of [...used].sort()) if (p.assets[name]) files[`assets/${name}`] = p.assets[name];
  return files;
}

function json(files: FileMap, path: string): unknown {
  const data = files[path];
  if (!data) throw new Error(tr().missingFile(path));
  try {
    return JSON.parse(strFromU8(data));
  } catch {
    throw new Error(tr().brokenJson(path));
  }
}

function check<S extends z.ZodMiniType>(schema: S, value: unknown, path: string): z.infer<S> {
  const r = z.safeParse(schema, value);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new Error(tr().badData(path, `${issue.path.join('.')} ${issue.message}`));
  }
  return r.data;
}

export function fromFiles(files: FileMap): Project {
  const head = check(ProjectSchema, json(files, 'project.json'), 'project.json');
  if (head.version > FORMAT_VERSION) throw new Error(tr().newerFile);
  const boards = head.boards.map((id) => {
    const path = `boards/${id}.json`;
    const raw = check(BoardSchema, json(files, path), path);
    const memo = files[`notes/${id}.md`];
    return { id, name: raw.name, items: raw.items.map(decodeItem), memo: memo ? strFromU8(memo) : '' };
  });
  if (!boards.length) boards.push({ id: 'board1', name: tr().boardName('A'), items: [], memo: '' });
  const refs = files['refs.json'] ? check(RefsSchema, json(files, 'refs.json'), 'refs.json') : [];
  const assets: FileMap = {};
  for (const [path, data] of Object.entries(files)) {
    const name = path.startsWith('assets/') ? path.slice(7) : '';
    if (ASSET_NAME.test(name)) assets[name] = data;
  }
  return { name: head.name, boards, refs, assets };
}

export function pack(p: Project): Uint8Array {
  const input: Zippable = {};
  // 이미지는 이미 압축돼 있으므로 다시 압축하지 않습니다. 시각을 고정해 같은 내용이면 같은 파일이 나옵니다.
  for (const [path, data] of Object.entries(toFiles(p))) {
    input[path] = [data, { level: path.startsWith('assets/') ? 0 : 9, mtime: new Date(2020, 0, 1) }];
  }
  return zipSync(input);
}

export const unpack = (data: Uint8Array): Project => fromFiles(unzipSync(data));
