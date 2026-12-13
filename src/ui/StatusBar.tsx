import { useEffect, useState } from 'react';
import { fitView } from '../actions';
import { useT } from '../i18n';
import { toFiles } from '../model/format';
import { canvasSize } from '../shortcuts';
import { currentView, useStore } from '../store';

const kb = (n: number) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** 저장하면 차지할 크기 (압축 전). 목표: 사진 빼고 1MB, 보드 하나 200KB */
function SizeMeter() {
  const t = useT();
  const project = useStore((s) => s.project);
  const [size, setSize] = useState({ text: 0, images: 0, big: false });
  useEffect(() => {
    const t = setTimeout(() => {
      let text = 0;
      let images = 0;
      let big = false;
      for (const [path, data] of Object.entries(toFiles(project))) {
        if (path.startsWith('assets/')) images += data.length;
        else text += data.length;
        if (path.startsWith('boards/') && data.length > 200 * 1024) big = true;
      }
      setSize({ text, images, big: big || text > 1024 * 1024 });
    }, 800);
    return () => clearTimeout(t);
  }, [project]);
  return (
    <span className={size.big ? 'warn' : ''} title={t.sizeTitle}>
      {kb(size.text)}
      {size.images > 0 && ` + ${t.photos(kb(size.images))}`}
    </span>
  );
}

export function StatusBar() {
  const t = useT();
  const k = useStore((s) => currentView(s).k);
  const toast = useStore((s) => s.toast);
  return (
    <footer className="status">
      <button
        title="100%"
        onClick={() => {
          const s = useStore.getState();
          const v = currentView(s);
          const [w, h] = canvasSize();
          s.setView({ k: 1, x: w / 2 - (w / 2 - v.x) / v.k, y: h / 2 - (h / 2 - v.y) / v.k });
        }}
      >
        {Math.round(k * 100)}%
      </button>
      <button title={t.fitTitle} onClick={() => fitView(...canvasSize())}>{t.fit}</button>
      <span className="toast" role="status">{toast}</span>
      <span className="spacer" />
      <span>{t.mouseHint}</span>
      <SizeMeter />
    </footer>
  );
}
