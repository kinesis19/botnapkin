import { setColor } from '../actions';
import { useT } from '../i18n';
import { DRAG_TYPE } from './Canvas';
import { Icon } from './icons';
import { PARTS } from '../model/parts';
import { INK } from '../model/render';
import { PART_KINDS } from '../model/types';
import { toggleMirror, TOOL_KEYS } from '../shortcuts';
import { useStore } from '../store';

const COLORS = [INK, '#2563eb', '#dc2626', '#16a34a', '#ea580c'];

export function Toolbar() {
  const t = useT();
  const tool = useStore((s) => s.tool);
  const color = useStore((s) => s.color) ?? INK;
  const { correct, gridSnap, mirror } = useStore();
  const set = useStore((s) => s.set);
  return (
    <nav className="toolbar" aria-label={t.toolbar}>
      {Object.entries(TOOL_KEYS).map(([code, id]) => (
        <button key={id} className={tool === id ? 'on' : ''} title={`${t.tools[id]} (${code.slice(3)})`} onClick={() => useStore.getState().setTool(id)}>
          <Icon name={id} />
          <kbd>{code.slice(3)}</kbd>
        </button>
      ))}
      <hr />
      <div className="colors">
        {COLORS.map((c) => (
          <button
            key={c}
            aria-label={t.color(c)}
            className={color === c ? 'swatch on' : 'swatch'}
            style={{ background: c }}
            onClick={() => setColor(c === INK ? undefined : c)}
          />
        ))}
      </div>
      <hr />
      <button className={correct ? 'toggle on' : 'toggle'} title={t.correctTitle} onClick={() => set({ correct: !correct })}>
        {t.correct}
      </button>
      <button className={gridSnap ? 'toggle on' : 'toggle'} title={t.gridTitle} onClick={() => set({ gridSnap: !gridSnap })}>
        {t.grid}
      </button>
      <button className={mirror !== null ? 'toggle on' : 'toggle'} title={t.mirrorTitle} onClick={toggleMirror}>
        {t.mirror}
      </button>
    </nav>
  );
}

export function Palette() {
  const t = useT();
  const tool = useStore((s) => s.tool);
  const stamp = useStore((s) => s.stamp);
  return (
    <aside className="palette" aria-label={t.partsPanel}>
      {PART_KINDS.map((k, i) => {
        const def = PARTS[k];
        const pad = 8;
        return (
          <button
            key={k}
            draggable
            className={tool === 'part' && stamp === k ? 'on' : ''}
            title={t.partTitle(t.parts[k], i + 1)}
            onClick={() => useStore.getState().setTool('part', k)}
            onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, k)}
          >
            <svg viewBox={`${-def.w / 2 - pad} ${-def.h / 2 - pad} ${def.w + pad * 2} ${def.h + pad * 2}`} aria-hidden="true">
              <path d={def.path(def.w, def.h)} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </svg>
            <span>{t.parts[k]}</span>
          </button>
        );
      })}
    </aside>
  );
}
