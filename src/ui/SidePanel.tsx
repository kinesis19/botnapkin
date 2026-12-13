import { useRef, useState } from 'react';
import * as act from '../actions';
import { tr, useT } from '../i18n';
import { addImageFile, imageUrl, placeImage } from '../io/images';
import { DEG, normDeg, round1 } from '../model/geometry';
import { isBox, uid, type Item, type Ref } from '../model/types';
import { currentBoard, useStore } from '../store';

function Num({ label, value, onChange, unit = 'mm' }: { label: string; value: number; onChange: (v: number) => void; unit?: string }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const v = Number(text);
    setText(null);
    if (text.trim() && Number.isFinite(v) && v !== value) onChange(v);
  };
  return (
    <label className="field">
      <span>{label}</span>
      <input
        inputMode="decimal"
        value={text ?? String(value)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      <em>{unit}</em>
    </label>
  );
}

const itemName = (it: Item | undefined) => {
  const t = tr();
  if (!it) return t.ground;
  if (it.t === 'part') return it.s || t.parts[it.k];
  return t.shapes[it.t];
};

function Fields({ it, items }: { it: Item; items: Item[] }) {
  const t = useT();
  if (it.t === 'line') {
    const [x1, y1, x2, y2] = it.p;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const deg = normDeg(-Math.atan2(y2 - y1, x2 - x1) / DEG);
    const set = (L: number, a: number) =>
      act.update(it.id, { p: [x1, y1, round1(x1 + L * Math.cos(-a * DEG)), round1(y1 + L * Math.sin(-a * DEG))] });
    return (
      <>
        <Num key={`${it.id}l`} label={t.length} value={round1(len)} onChange={(v) => v > 0 && set(v, deg)} />
        <Num key={`${it.id}a`} label={t.angle} value={deg} unit="°" onChange={(v) => set(len, v)} />
        <label className="check">
          <input type="checkbox" checked={!!it.arrow} onChange={(e) => act.update(it.id, { arrow: e.target.checked || undefined })} /> {t.arrowhead}
        </label>
      </>
    );
  }
  if (isBox(it)) {
    const square = it.t === 'part' && (it.k === 'wheel' || it.k === 'motor');
    return (
      <>
        {square ? (
          <Num key={`${it.id}d`} label={t.diameter} value={it.w} onChange={(v) => v > 0 && act.update(it.id, { w: v, h: v })} />
        ) : (
          <>
            <Num key={`${it.id}w`} label={t.width} value={it.w} onChange={(v) => v > 0 && act.update(it.id, { w: v })} />
            <Num key={`${it.id}h`} label={t.height} value={it.h} onChange={(v) => v > 0 && act.update(it.id, { h: v })} />
          </>
        )}
        <Num key={`${it.id}r`} label={t.angle} value={normDeg(-(it.r ?? 0))} unit="°" onChange={(v) => act.update(it.id, { r: normDeg(-v) || undefined })} />
        {it.t === 'part' && (
          <label className="field">
            <span>{t.name}</span>
            <input
              key={it.id}
              defaultValue={it.s ?? ''}
              placeholder={t.parts[it.k]}
              onBlur={(e) => e.target.value.trim() !== (it.s ?? '') && act.update(it.id, { s: e.target.value.trim() || undefined })}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
            />
          </label>
        )}
      </>
    );
  }
  if (it.t === 'text') {
    return <Num key={`${it.id}s`} label={t.size} value={it.size} onChange={(v) => v >= 4 && act.update(it.id, { size: v })} />;
  }
  if (it.t === 'pin') {
    return (
      <>
        <p>{t.pinMoves}: <b>{itemName(items.find((i) => i.id === it.b))}</b></p>
        <p>{t.pinBase}: <b>{itemName(items.find((i) => i.id === it.a))}</b></p>
        {it.a && <button onClick={() => act.swapPin(it.id)}>{t.swap}</button>}
        <p className="hint">{t.pinHint}</p>
      </>
    );
  }
  return null;
}

function Inspector() {
  const t = useT();
  const board = useStore(currentBoard);
  const selection = useStore((s) => s.selection);
  const sel = board.items.filter((i) => selection.includes(i.id));
  if (!sel.length) {
    return (
      <div className="hint">
        {t.inspectorHints.map((h) => <p key={h}>{h}</p>)}
      </div>
    );
  }
  const grouped = sel.some((i) => i.g);
  return (
    <div className="inspector">
      <h3>{sel.length === 1 ? itemName(sel[0]) : t.selected(sel.length)}</h3>
      {sel.length === 1 && <Fields it={sel[0]} items={board.items} />}
      <div className="actions">
        <button onClick={act.duplicate} title="Ctrl+D">{t.duplicate}</button>
        <button onClick={act.flip}>{t.flip}</button>
        <button onClick={act.mirrorCopy} title={t.mirrorCopyTitle}>{t.mirrorCopy}</button>
        {sel.length > 1 && <button onClick={act.group} title="Ctrl+G">{t.group}</button>}
        {grouped && <button onClick={act.ungroup} title="Ctrl+Shift+G">{t.ungroup}</button>}
        <button onClick={() => act.restack('front')} title="]">{t.front}</button>
        <button onClick={() => act.restack('back')} title="[">{t.back}</button>
        <button className="danger" onClick={() => act.remove()} title="Delete">{t.delete}</button>
      </div>
    </div>
  );
}

function Memo() {
  const t = useT();
  const board = useStore(currentBoard);
  const setMemo = useStore((s) => s.setMemo);
  return (
    <textarea
      className="memo"
      aria-label={t.memoLabel}
      value={board.memo}
      placeholder={t.memoPlaceholder(board.name)}
      onChange={(e) => setMemo(e.target.value)}
    />
  );
}

const webUrl = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : undefined);

function RefCard({ r }: { r: Ref }) {
  const t = useT();
  const { setRefs } = useStore.getState();
  const patch = (p: Partial<Ref>) => setRefs(useStore.getState().project.refs.map((x) => (x.id === r.id ? { ...x, ...p } : x)));
  const img = useRef<HTMLImageElement>(null);
  const url = webUrl(r.url);
  return (
    <li className="card">
      {r.img && <img ref={img} src={imageUrl(r.img)} alt={r.title} />}
      <input value={r.title} aria-label={t.title} onChange={(e) => patch({ title: e.target.value })} />
      {url && <a href={url} target="_blank" rel="noopener noreferrer">{url.replace(/^https?:\/\/(www\.)?/, '')}</a>}
      <input value={r.tags ?? ''} aria-label={t.tags} placeholder={t.tags} onChange={(e) => patch({ tags: e.target.value })} />
      <textarea value={r.note ?? ''} aria-label={t.refNote} placeholder={t.refNote} onChange={(e) => patch({ note: e.target.value })} />
      <div className="actions">
        {r.img && <button onClick={() => img.current && placeImage(r.img!, img.current.naturalWidth, img.current.naturalHeight)}>{t.placeOnBoard}</button>}
        <button className="danger" onClick={() => setRefs(useStore.getState().project.refs.filter((x) => x.id !== r.id))}>{t.delete}</button>
      </div>
    </li>
  );
}

function Refs() {
  const t = useT();
  const refs = useStore((s) => s.project.refs);
  const [url, setUrl] = useState('');
  const [q, setQ] = useState('');
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    let u = url.trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    let title = u;
    try {
      title = new URL(u).hostname.replace(/^www\./, '');
    } catch {
      return useStore.getState().say(t.badUrl);
    }
    useStore.getState().setRefs([...refs, { id: uid(), title, url: u }]);
    setUrl('');
  };
  const shown = refs.filter((r) => `${r.title} ${r.tags ?? ''} ${r.note ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="refs">
      <form onSubmit={add}>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t.pasteLink} aria-label={t.link} />
        <button>{t.add}</button>
      </form>
      <label className="file-button">
        {t.addImage}
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            for (const f of e.target.files ?? []) void addImageFile(f);
            e.target.value = '';
          }}
        />
      </label>
      {refs.length > 3 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.searchRefs} aria-label={t.search} />}
      <ul>{shown.map((r) => <RefCard key={r.id} r={r} />)}</ul>
    </div>
  );
}

const TABS = { props: 'tabProps', memo: 'tabMemo', refs: 'tabRefs' } as const;

export function SidePanel() {
  const t = useT();
  const [tab, setTab] = useState<keyof typeof TABS>('props');
  const [open, setOpen] = useState(window.innerWidth > 900);
  return (
    <aside className={open ? 'side' : 'side closed'}>
      <div className="side-tabs">
        <button aria-label={open ? t.closePanel : t.openPanel} onClick={() => setOpen(!open)}>{open ? '›' : '‹'}</button>
        {open && Object.entries(TABS).map(([k, key]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k as keyof typeof TABS)}>{t[key]}</button>
        ))}
      </div>
      {open && (
        <div className="side-body">
          {tab === 'props' && <Inspector />}
          {tab === 'memo' && <Memo />}
          {tab === 'refs' && <Refs />}
        </div>
      )}
    </aside>
  );
}
