import { useEffect, useState } from 'react';
import { useLang, useT } from '../i18n';
import { downloadCopy, exportPng, exportSvg, getTarget, isDirty, newFile, onTarget, openFile, openFolder, save } from '../io/files';
import { useStore } from '../store';
import { Icon } from './icons';

function BoardTabs() {
  const t = useT();
  const boards = useStore((s) => s.project.boards);
  const boardId = useStore((s) => s.boardId);
  const { openBoard, addBoard, renameBoard, removeBoard } = useStore.getState();
  const [renaming, setRenaming] = useState<string | null>(null);
  return (
    <div className="tabs" role="tablist">
      {boards.map((b) =>
        renaming === b.id ? (
          <input
            key={b.id}
            autoFocus
            defaultValue={b.name}
            onBlur={(e) => {
              renameBoard(b.id, e.target.value.trim() || b.name);
              setRenaming(null);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setRenaming(null);
            }}
          />
        ) : (
          <span key={b.id} className={b.id === boardId ? 'tab on' : 'tab'}>
            <button role="tab" aria-selected={b.id === boardId} title={t.renameBoard} onClick={() => openBoard(b.id)} onDoubleClick={() => setRenaming(b.id)}>
              {b.name}
            </button>
            {b.id === boardId && boards.length > 1 && (
              <button aria-label={t.deleteBoard(b.name)} onClick={() => confirm(t.confirmDeleteBoard(b.name)) && removeBoard(b.id)}>
                ×
              </button>
            )}
          </span>
        ),
      )}
      <button title={t.addBoard} aria-label={t.addBoard} onClick={() => addBoard(false)}>＋</button>
      <button title={t.copyBoardTitle} onClick={() => addBoard(true)}>{t.copyBoard}</button>
    </div>
  );
}

export function TopBar({ onHelp }: { onHelp: () => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  const name = useStore((s) => s.project.name);
  useStore((s) => s.project);
  const [, tick] = useState(0);
  useEffect(() => onTarget(() => tick((n) => n + 1)), []);
  const target = getTarget();
  const { undo, redo, setName } = useStore.getState();
  return (
    <header className="topbar">
      <img src="./icon.svg" alt="" width="24" height="24" />
      <input className="project-name" aria-label={t.projectName} value={name} onChange={(e) => setName(e.target.value)} />
      <BoardTabs />
      <div className="spacer" />
      <button title={t.undo} aria-label={t.undo} onClick={undo}><Icon name="undo" /></button>
      <button title={t.redo} aria-label={t.redo} onClick={redo}><Icon name="redo" /></button>
      <button onClick={newFile}>{t.new}</button>
      <button onClick={() => void openFile()} title="Ctrl+O">{t.open}</button>
      <button onClick={() => void openFolder()} title={t.folderTitle}>{t.folder}</button>
      <button className="primary" onClick={() => void save()} title={target ? t.saveTo(target.handle.name) : t.saveTitle}>
        {t.save}
        {isDirty() ? ' •' : ''}
      </button>
      <select
        aria-label={t.export}
        value=""
        onChange={(e) => {
          const v = e.target.value;
          if (v === 'png') void exportPng();
          if (v === 'svg') void exportSvg();
          if (v === 'file') downloadCopy();
          if (v === 'saveas') void save(true);
        }}
      >
        <option value="" disabled>{t.export}</option>
        <option value="png">{t.exportPng}</option>
        <option value="svg">{t.exportSvg}</option>
        <option value="file">{t.exportCopy}</option>
        <option value="saveas">{t.saveAs}</option>
      </select>
      <button lang={lang === 'en' ? 'ko' : 'en'} title={t.switchLanguage} onClick={() => setLang(lang === 'en' ? 'ko' : 'en')}>
        {t.otherLanguage}
      </button>
      <button title={t.helpTitle} aria-label={t.helpTitle} onClick={onHelp}>?</button>
    </header>
  );
}
