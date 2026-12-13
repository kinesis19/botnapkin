import * as act from './actions';
import { tr } from './i18n';
import { loadBlob, openFile, save } from './io/files';
import { addImageFile } from './io/images';
import { moveSet, subtree } from './model/joints';
import { PART_KINDS, uid, type Pt } from './model/types';
import { currentBoard, currentView, useStore, type Tool } from './store';

export const TOOL_KEYS: Record<string, Tool> = {
  KeyV: 'select',
  KeyP: 'pen',
  KeyL: 'line',
  KeyA: 'arrow',
  KeyR: 'rect',
  KeyO: 'ellipse',
  KeyT: 'text',
  KeyJ: 'pin',
  KeyE: 'erase',
  KeyH: 'pan',
};

const CLIP = 'botnapkin:items';
const typing = (t: EventTarget | null) => t instanceof HTMLElement && t.matches('input, textarea, select');

export const canvasSize = () => {
  const el = document.querySelector('canvas');
  return [el?.clientWidth ?? 800, el?.clientHeight ?? 600] as const;
};

export function toggleMirror() {
  const s = useStore.getState();
  if (s.mirror !== null) return s.set({ mirror: null });
  const v = currentView(s);
  s.set({ mirror: Math.round((canvasSize()[0] / 2 - v.x) / v.k / 20) * 20 });
  s.say(tr().mirrorOn);
}

/** 단축키는 e.code 로 읽어 한글 입력 상태에서도 동작합니다 */
export function installShortcuts(toggleHelp: () => void) {
  const keydown = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.code === 'KeyS') {
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      void save(e.shiftKey);
      return;
    }
    if (typing(e.target)) return;
    const s = useStore.getState();
    const done = () => e.preventDefault();
    if (mod) {
      if (e.code === 'KeyZ') return done(), e.shiftKey ? s.redo() : s.undo();
      if (e.code === 'KeyY') return done(), s.redo();
      if (e.code === 'KeyD') return done(), act.duplicate();
      if (e.code === 'KeyG') return done(), e.shiftKey ? act.ungroup() : act.group();
      if (e.code === 'KeyA') return done(), act.selectAll();
      if (e.code === 'KeyO') return done(), void openFile();
      return;
    }
    if (e.altKey) return;
    if (TOOL_KEYS[e.code]) return done(), s.setTool(TOOL_KEYS[e.code]);
    const digit = /^(Digit|Numpad)([1-8])$/.exec(e.code);
    if (digit) return done(), s.setTool('part', PART_KINDS[Number(digit[2]) - 1]);
    switch (e.code) {
      case 'KeyS':
        s.set({ correct: !s.correct });
        return s.say(tr().correctToggled(!s.correct));
      case 'KeyG':
        s.set({ gridSnap: !s.gridSnap });
        return s.say(tr().gridToggled(!s.gridSnap));
      case 'KeyM':
        return toggleMirror();
      case 'KeyF':
        return act.fitView(...canvasSize());
      case 'Slash':
        return done(), toggleHelp();
      case 'BracketRight':
        return act.restack('front');
      case 'BracketLeft':
        return act.restack('back');
      case 'Delete':
      case 'Backspace':
        return done(), act.remove();
      case 'Escape':
        return s.selection.length ? s.select([]) : s.setTool('select');
    }
    const arrow: Record<string, Pt> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrow[e.code] && s.selection.length) {
      done();
      const n = e.shiftKey ? 20 : 1;
      const items = currentBoard(s).items;
      s.commit(moveSet(items, subtree(items, s.selection), arrow[e.code][0] * n, arrow[e.code][1] * n));
    }
  };

  const copy = (e: ClipboardEvent) => {
    if (typing(e.target) || window.getSelection()?.toString()) return;
    if (!act.copy()) return;
    e.clipboardData?.setData('text/plain', CLIP);
    e.preventDefault();
    if (e.type === 'cut') act.remove();
  };

  const paste = (e: ClipboardEvent) => {
    if (typing(e.target)) return;
    const data = e.clipboardData;
    if (!data) return;
    const text = data.getData('text/plain');
    const files = [...data.files].filter((f) => f.type.startsWith('image/'));
    const s = useStore.getState();
    e.preventDefault();
    if (text === CLIP) return act.paste();
    if (files.length) {
      const v = currentView(s);
      const [w, h] = canvasSize();
      for (const f of files) void addImageFile(f, [(w / 2 - v.x) / v.k, (h / 2 - v.y) / v.k]);
    } else if (/^https?:\/\/\S+$/.test(text.trim())) {
      s.setRefs([...s.project.refs, { id: uid(), title: new URL(text.trim()).hostname, url: text.trim() }]);
      s.say(tr().linkAdded);
    }
  };

  const drop = (e: DragEvent) => {
    const f = [...(e.dataTransfer?.files ?? [])].find((f) => /\.(botnapkin|zip)$/i.test(f.name));
    if (!f) return;
    e.preventDefault();
    e.stopPropagation();
    void loadBlob(f);
  };
  const over = (e: DragEvent) => e.preventDefault();

  window.addEventListener('keydown', keydown);
  document.addEventListener('copy', copy);
  document.addEventListener('cut', copy);
  document.addEventListener('paste', paste);
  window.addEventListener('drop', drop, true);
  window.addEventListener('dragover', over);
  return () => {
    window.removeEventListener('keydown', keydown);
    document.removeEventListener('copy', copy);
    document.removeEventListener('cut', copy);
    document.removeEventListener('paste', paste);
    window.removeEventListener('drop', drop, true);
    window.removeEventListener('dragover', over);
  };
}
