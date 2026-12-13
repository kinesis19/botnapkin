import { addItems } from '../actions';
import { tr } from '../i18n';
import { uid, type Pt } from '../model/types';
import { currentView, useStore } from '../store';

const MAX_EDGE = 1600;
const MAX_BYTES = 300 * 1024;

const cache = new Map<string, HTMLImageElement>();
let loaded = () => {};
export const onImageLoad = (fn: () => void) => {
  loaded = fn;
};

export const mimeOf = (name: string) => {
  const ext = name.slice(name.lastIndexOf('.') + 1);
  return ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
};

export const assetBlob = (name: string, data: Uint8Array) => new Blob([data as Uint8Array<ArrayBuffer>], { type: mimeOf(name) });

function element(name: string): HTMLImageElement | null {
  let img = cache.get(name);
  if (img) return img;
  const data = useStore.getState().project.assets[name];
  if (!data) return null;
  img = new Image();
  img.onload = () => loaded();
  img.src = URL.createObjectURL(assetBlob(name, data));
  cache.set(name, img);
  return img;
}

export function imageFor(name: string): HTMLImageElement | null {
  const img = element(name);
  return img?.complete && img.naturalWidth ? img : null;
}

export const imageUrl = (name: string) => element(name)?.src ?? '';
export const decodeImage = async (name: string) => {
  await element(name)?.decode().catch(() => {});
};

/** 긴 변 1600px 이하 WebP 로 다시 압축합니다 (300KB 를 넘으면 품질과 크기를 더 줄임) */
export async function compressImage(file: Blob): Promise<{ name: string; data: Uint8Array; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  let scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  let quality = 0.82;
  let out: Blob;
  let w = 0;
  let h = 0;
  for (let i = 0; ; i++) {
    w = Math.max(1, Math.round(bmp.width * scale));
    h = Math.max(1, Math.round(bmp.height * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
    out = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(tr().imageFailed))), 'image/webp', quality));
    if (out.size <= MAX_BYTES || i >= 4) break;
    if (quality > 0.65) quality -= 0.12;
    else scale *= 0.8;
  }
  bmp.close();
  const data = new Uint8Array(await out.arrayBuffer());
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const hex = [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
  // WebP 로 만들 수 없는 브라우저는 PNG 를 돌려줍니다
  const ext = out.type === 'image/webp' ? 'webp' : 'png';
  return { name: `${hex}.${ext}`, data, w, h };
}

/** 이미지를 레퍼런스에 추가하고, 위치를 주면 보드에도 놓습니다 */
export async function addImageFile(file: File | Blob, at?: Pt) {
  const s = useStore.getState();
  try {
    const { name, data, w, h } = await compressImage(file);
    const title = file instanceof File ? file.name.replace(/\.[^.]+$/, '') : tr().pastedImage;
    const refs = useStore.getState().project.refs;
    if (!refs.some((r) => r.img === name)) s.setRefs([...refs, { id: uid(), title, img: name }], [name, data]);
    if (at) placeImage(name, w, h, at);
  } catch {
    s.say(tr().imageUnreadable);
  }
}

export function placeImage(name: string, w: number, h: number, at?: Pt) {
  const s = useStore.getState();
  const v = currentView(s);
  const center: Pt = at ?? [(300 - v.x) / v.k, (220 - v.y) / v.k];
  const k = Math.min(1, 400 / Math.max(w, h));
  addItems([{ id: uid(), t: 'image', a: name, x: Math.round(center[0]), y: Math.round(center[1]), w: Math.round(w * k), h: Math.round(h * k) }]);
}
