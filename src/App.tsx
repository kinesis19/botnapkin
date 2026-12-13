import { useEffect, useState } from 'react';
import { useT } from './i18n';
import { installShortcuts } from './shortcuts';
import { currentBoard, useStore } from './store';
import { Canvas } from './ui/Canvas';
import { SidePanel } from './ui/SidePanel';
import { StatusBar } from './ui/StatusBar';
import { Palette, Toolbar } from './ui/Toolbar';
import { TopBar } from './ui/TopBar';

export function App() {
  const t = useT();
  const [help, setHelp] = useState(false);
  const empty = useStore((s) => currentBoard(s).items.length === 0);
  useEffect(() => installShortcuts(() => setHelp((h) => !h)), []);
  return (
    <div className="app">
      <TopBar onHelp={() => setHelp(true)} />
      <main>
        <Toolbar />
        <Palette />
        <div className="stage">
          <Canvas />
          {empty && (
            <div className="empty">
              <p><b>{t.emptyTitle}</b></p>
              <p>{t.emptyBody}</p>
              <p>{t.emptyTip}</p>
            </div>
          )}
        </div>
        <SidePanel />
      </main>
      <StatusBar />
      {help && (
        <div className="modal" onClick={() => setHelp(false)}>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.help}>
            <h2>{t.help}</h2>
            <dl>
              {t.helpRows.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <button autoFocus onClick={() => setHelp(false)}>{t.close}</button>
          </div>
        </div>
      )}
    </div>
  );
}
