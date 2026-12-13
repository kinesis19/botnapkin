import { tr } from '../i18n';
import { bounds } from '../model/geometry';
import { fromFiles, pack, toFiles, unpack, type FileMap } from '../model/format';
import { paint, toSvg } from '../model/render';
import type { Project } from '../model/types';
import { currentBoard, newProject, useStore } from '../store';
import { assetBlob, decodeImage, imageFor, mimeOf } from './images';
import { idbGet, idbSet } from './idb';

/** 마지막으로 저장한 곳. 새로 고쳐도 이어서 저장할 수 있도록 기억합니다. */
export interface Target {
  kind: 'file' | 'folder';
  handle: FileSystemFileHandle | FileSystemDirectoryHandle;
  /** 폴더에서 마지막으로 읽거나 쓴 내용 (밖에서 바뀌었는지 확인용) */
  synced?: FileMap;
}

let target: Target | null = null;
let savedProject: Project | null = null;
let listeners: (() => void)[] = [];

export const getTarget = () => target;
export const isDirty = () => {
  const p = useStore.getState().project;
  const empty = p.boards.every((b) => !b.items.length && !b.memo) && !p.refs.length;
  return p !== savedProject && !(savedProject === null && empty);
};
export const onTarget = (fn: () => void) => {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
};
function setTarget(t: Target | null) {
  target = t;
  listeners.forEach((l) => l());
  void idbSet('target', t).catch(() => {});
}
function markSaved(p: Project) {
  savedProject = p;
  listeners.forEach((l) => l());
  scheduleAutosave();
}

const say = (m: string) => useStore.getState().say(m);
const cancelled = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
const fail = (e: unknown) => {
  if (!cancelled(e)) say(e instanceof Error ? e.message : String(e));
};
const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'robot';
const fileTypes = () => [{ description: tr().fileType, accept: { 'application/zip': ['.botnapkin'] } }];

export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

const discardOk = () => !isDirty() || confirm(tr().discard);

function adopt(p: Project, t: Target | null) {
  useStore.getState().load(p);
  setTarget(t);
  markSaved(useStore.getState().project);
}

export function newFile() {
  if (!discardOk()) return;
  useStore.getState().load(newProject());
  setTarget(null);
  savedProject = null;
}

/* ---------- 단일 파일 ---------- */

function pickWithInput(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.botnapkin,.zip';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export async function loadBlob(file: Blob, handle?: FileSystemFileHandle) {
  try {
    const p = unpack(new Uint8Array(await file.arrayBuffer()));
    adopt(p, handle ? { kind: 'file', handle } : null);
    say(tr().opened(p.name));
  } catch (e) {
    fail(e);
  }
}

export async function openFile() {
  if (!discardOk()) return;
  try {
    if (window.showOpenFilePicker) {
      const [handle] = await window.showOpenFilePicker({ types: fileTypes() });
      await loadBlob(await handle.getFile(), handle);
    } else {
      const f = await pickWithInput();
      if (f) await loadBlob(f);
    }
  } catch (e) {
    fail(e);
  }
}

async function writeFile(handle: FileSystemFileHandle, data: Uint8Array) {
  const w = await handle.createWritable();
  await w.write(data as Uint8Array<ArrayBuffer>);
  await w.close();
}

async function allowed(handle: FileSystemHandle) {
  const o = { mode: 'readwrite' } as const;
  if (!handle.queryPermission || (await handle.queryPermission(o)) === 'granted') return true;
  return (await handle.requestPermission!(o)) === 'granted';
}

export async function save(asNew = false) {
  const p = useStore.getState().project;
  try {
    if (target && !asNew) {
      if (!(await allowed(target.handle))) return say(tr().noPermission);
      if (target.kind === 'folder') return await saveFolder(target);
      await writeFile(target.handle as FileSystemFileHandle, pack(p));
    } else if (window.showSaveFilePicker) {
      const handle = await window.showSaveFilePicker({ suggestedName: `${safeName(p.name)}.botnapkin`, types: fileTypes() });
      await writeFile(handle, pack(p));
      setTarget({ kind: 'file', handle });
    } else {
      download(`${safeName(p.name)}.botnapkin`, new Blob([pack(p) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
    }
    markSaved(p);
    say(tr().saved);
  } catch (e) {
    fail(e);
  }
}

/* ---------- 폴더 모드 ---------- */

const MANAGED = ['boards', 'notes', 'assets'];

async function readOne(dir: FileSystemDirectoryHandle, path: string): Promise<Uint8Array | null> {
  const parts = path.split('/');
  try {
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
    const f = await (await dir.getFileHandle(parts[parts.length - 1])).getFile();
    return new Uint8Array(await f.arrayBuffer());
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotFoundError') return null;
    throw e;
  }
}

async function parentDir(dir: FileSystemDirectoryHandle, path: string) {
  const parts = path.split('/');
  for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
  return [dir, parts[parts.length - 1]] as const;
}

async function readProjectFolder(dir: FileSystemDirectoryHandle): Promise<FileMap | null> {
  const head = await readOne(dir, 'project.json');
  if (!head) return null;
  const files: FileMap = { 'project.json': head };
  const refs = await readOne(dir, 'refs.json');
  if (refs) files['refs.json'] = refs;
  for (const name of MANAGED) {
    let sub: FileSystemDirectoryHandle;
    try {
      sub = await dir.getDirectoryHandle(name);
    } catch {
      continue;
    }
    for await (const [file, h] of sub as unknown as AsyncIterable<[string, FileSystemHandle]>) {
      if (h.kind !== 'file') continue;
      files[`${name}/${file}`] = new Uint8Array(await (await (h as FileSystemFileHandle).getFile()).arrayBuffer());
    }
  }
  return files;
}

const same = (a: Uint8Array | null | undefined, b: Uint8Array | null | undefined) => {
  if (!a || !b) return !a && !b;
  // git 이 Windows 에서 줄바꿈을 CRLF 로 바꿔도 같은 내용으로 봅니다
  const strip = (x: Uint8Array) => x.filter((c) => c !== 13);
  const [x, y] = [strip(a), strip(b)];
  return x.length === y.length && x.every((v, i) => v === y[i]);
};

async function saveFolder(t: Target) {
  const dir = t.handle as FileSystemDirectoryHandle;
  const p = useStore.getState().project;
  const files = toFiles(p);
  const synced = t.synced ?? {};
  const changed: string[] = [];
  const conflicts: string[] = [];
  for (const [path, data] of Object.entries(files)) {
    const disk = await readOne(dir, path);
    if (same(disk, data)) continue;
    changed.push(path);
    if (disk && !same(disk, synced[path])) conflicts.push(path);
  }
  if (conflicts.length && !confirm(tr().conflicts(conflicts.join('\n')))) return;
  for (const path of changed) {
    const [sub, name] = await parentDir(dir, path);
    await writeFile(await sub.getFileHandle(name, { create: true }), files[path]);
  }
  // 앱이 읽거나 쓴 적이 있고 이제 쓰지 않는 파일만 지웁니다
  for (const path of Object.keys(synced)) {
    if (path in files || !MANAGED.includes(path.split('/')[0])) continue;
    const [sub, name] = await parentDir(dir, path);
    await sub.removeEntry(name).catch(() => {});
  }
  setTarget({ ...t, synced: files });
  markSaved(p);
  say(changed.length ? tr().savedFiles(changed.length) : tr().noChanges);
}

export async function openFolder() {
  if (!window.showDirectoryPicker) {
    return say(tr().noFolderSupport);
  }
  try {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    const files = await readProjectFolder(handle);
    if (!files) {
      if (!confirm(tr().confirmNewFolder(handle.name))) return;
      const t: Target = { kind: 'folder', handle, synced: {} };
      setTarget(t);
      return await saveFolder(t);
    }
    if (!discardOk()) return;
    const p = fromFiles(files);
    adopt(p, { kind: 'folder', handle, synced: files });
    say(tr().openedFolder(handle.name));
  } catch (e) {
    fail(e);
  }
}

/* ---------- 자동 저장 ---------- */

let timer: ReturnType<typeof setTimeout> | undefined;
let ready = false;
let warned = false;

function autosave() {
  clearTimeout(timer);
  timer = undefined;
  const p = useStore.getState().project;
  void idbSet('autosave', { files: toFiles(p), dirty: isDirty() }).catch(() => {
    if (!warned) say(tr().autosaveFailed);
    warned = true;
  });
}

function scheduleAutosave() {
  if (!ready) return;
  clearTimeout(timer);
  timer = setTimeout(autosave, 250);
}

/** 앱 시작 시 한 번: 자동 저장본을 되살리고 이후 변경을 저장합니다 */
export async function restore() {
  try {
    const saved = await idbGet<{ files: FileMap; dirty: boolean }>('autosave');
    if (saved) {
      useStore.getState().load(fromFiles(saved.files));
      savedProject = saved.dirty ? null : useStore.getState().project;
      target = (await idbGet<Target>('target')) ?? null;
      listeners.forEach((l) => l());
    }
  } catch (e) {
    fail(e);
  }
  ready = true;
  useStore.subscribe((s, prev) => {
    if (s.project !== prev.project) scheduleAutosave();
  });
  // 아직 저장 전인 변경이 있으면 바로 저장하고, 창이 닫히기 전에 한 번 묻습니다
  window.addEventListener('beforeunload', (e) => {
    if (!timer) return;
    autosave();
    e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => document.hidden && timer && autosave());
}

/* ---------- 내보내기 ---------- */

async function exportArea() {
  const board = currentBoard(useStore.getState());
  const b = bounds(board.items);
  if (!b) {
    say(tr().nothingToExport);
    return null;
  }
  for (const it of board.items) if (it.t === 'image') await decodeImage(it.a);
  await document.fonts.load('16px A2z').catch(() => {});
  const pad = 30;
  return { board, area: { x: b.x0 - pad, y: b.y0 - pad, w: b.x1 - b.x0 + pad * 2, h: b.y1 - b.y0 + pad * 2 } };
}

const exportName = (board: string, ext: string) => `${safeName(useStore.getState().project.name)} ${safeName(board)}.${ext}`;

export async function exportPng() {
  const e = await exportArea();
  if (!e) return;
  const { area, board } = e;
  const scale = Math.min(2, 4096 / Math.max(area.w, area.h));
  const c = document.createElement('canvas');
  c.width = Math.ceil(area.w * scale);
  c.height = Math.ceil(area.h * scale);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(scale, scale);
  ctx.translate(-area.x, -area.y);
  for (const it of board.items) paint(ctx, it, imageFor);
  c.toBlob((blob) => blob && download(exportName(board.name, 'png'), blob), 'image/png');
}

export async function exportSvg() {
  const e = await exportArea();
  if (!e) return;
  const assets = useStore.getState().project.assets;
  const urls = new Map<string, string>();
  for (const it of e.board.items) {
    if (it.t !== 'image' || urls.has(it.a) || !assets[it.a]) continue;
    const url = await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.readAsDataURL(assetBlob(it.a, assets[it.a]));
    });
    urls.set(it.a, url);
  }
  const svg = toSvg(e.board.items, (name) => urls.get(name) ?? `data:${mimeOf(name)};base64,`, e.area);
  download(exportName(e.board.name, 'svg'), new Blob([svg], { type: 'image/svg+xml' }));
}

export const downloadCopy = () => {
  const p = useStore.getState().project;
  download(`${safeName(p.name)}.botnapkin`, new Blob([pack(p) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
};
