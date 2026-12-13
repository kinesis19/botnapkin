import { create } from 'zustand';
import { DICTS, tr } from './i18n';
import { uid, type Board, type Item, type PartKind, type Project, type Ref } from './model/types';

export type Tool = 'select' | 'pan' | 'pen' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'text' | 'pin' | 'part' | 'erase';

export interface View {
  /** 화면 좌표 = 월드 * k + (x, y) */
  x: number;
  y: number;
  k: number;
}

interface History {
  past: Item[][];
  future: Item[][];
}

export const newBoard = (name: string): Board => ({ id: uid(), name, items: [], memo: '' });
export const newProject = (): Project => ({ name: tr().newProject, boards: [newBoard(tr().boardName('A'))], refs: [], assets: {} });

interface State {
  project: Project;
  boardId: string;
  history: Record<string, History>;
  views: Record<string, View>;
  selection: string[];
  tool: Tool;
  stamp: PartKind;
  color: string | undefined;
  correct: boolean;
  gridSnap: boolean;
  /** 대칭 그리기 축의 x 좌표, 꺼져 있으면 null */
  mirror: number | null;
  toast: string;

  load: (p: Project) => void;
  /** 현재 보드의 도형을 바꾸고 실행 취소 지점을 남깁니다 */
  commit: (items: Item[]) => void;
  undo: () => void;
  redo: () => void;
  select: (ids: string[]) => void;
  setTool: (tool: Tool, stamp?: PartKind) => void;
  set: (patch: Partial<Pick<State, 'color' | 'correct' | 'gridSnap' | 'mirror'>>) => void;
  setView: (v: View) => void;
  say: (msg: string) => void;

  openBoard: (id: string) => void;
  addBoard: (copyOfCurrent: boolean) => void;
  renameBoard: (id: string, name: string) => void;
  removeBoard: (id: string) => void;
  setMemo: (memo: string) => void;
  setName: (name: string) => void;
  setRefs: (refs: Ref[], asset?: [string, Uint8Array]) => void;
}

const initial = newProject();
let toastTimer: ReturnType<typeof setTimeout>;

export const useStore = create<State>()((set, get) => {
  const patchBoard = (id: string, patch: Partial<Board>) =>
    set((s) => ({ project: { ...s.project, boards: s.project.boards.map((b) => (b.id === id ? { ...b, ...patch } : b)) } }));

  const step = (dir: 'past' | 'future') => {
    const s = get();
    const h = s.history[s.boardId];
    const stack = h?.[dir];
    if (!stack?.length) return;
    const items = stack[stack.length - 1];
    const current = currentBoard(s).items;
    const other = dir === 'past' ? 'future' : 'past';
    set({ history: { ...s.history, [s.boardId]: { ...h, [dir]: stack.slice(0, -1), [other]: [...h[other], current] } as History } });
    patchBoard(s.boardId, { items });
    const ids = new Set(items.map((i) => i.id));
    set({ selection: get().selection.filter((i) => ids.has(i)) });
  };

  return {
    project: initial,
    boardId: initial.boards[0].id,
    history: {},
    views: {},
    selection: [],
    tool: 'pen',
    stamp: 'wheel',
    color: undefined,
    correct: true,
    gridSnap: true,
    mirror: null,
    toast: '',

    load: (project) => set({ project, boardId: project.boards[0].id, history: {}, views: {}, selection: [], mirror: null }),
    commit: (items) => {
      const s = get();
      const h = s.history[s.boardId] ?? { past: [], future: [] };
      const past = [...h.past, currentBoard(s).items].slice(-200);
      set({ history: { ...s.history, [s.boardId]: { past, future: [] } } });
      patchBoard(s.boardId, { items });
    },
    undo: () => step('past'),
    redo: () => step('future'),
    select: (selection) => set({ selection }),
    setTool: (tool, stamp) => set((s) => ({ tool, stamp: stamp ?? s.stamp, selection: tool === 'select' ? s.selection : [] })),
    set: (patch) => set(patch),
    setView: (v) => set((s) => ({ views: { ...s.views, [s.boardId]: v } })),
    say: (toast) => {
      clearTimeout(toastTimer);
      set({ toast });
      toastTimer = setTimeout(() => set({ toast: '' }), 3500);
    },

    openBoard: (boardId) => set({ boardId, selection: [] }),
    addBoard: (copy) => {
      const s = get();
      const used = new Set(s.project.boards.map((b) => b.name));
      let i = 0;
      let letter = 'A';
      // 다른 언어로 만든 보드와도 글자가 겹치지 않게 합니다
      while (Object.values(DICTS).some((d) => used.has(d.boardName(letter)))) {
        i++;
        letter = `${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) + 1 : ''}`;
      }
      const b = newBoard(tr().boardName(letter));
      if (copy) {
        const src = currentBoard(s);
        b.items = src.items;
        b.memo = src.memo;
      }
      set({ project: { ...s.project, boards: [...s.project.boards, b] }, boardId: b.id, selection: [] });
    },
    renameBoard: (id, name) => patchBoard(id, { name }),
    removeBoard: (id) => {
      const s = get();
      if (s.project.boards.length < 2) return;
      const i = s.project.boards.findIndex((b) => b.id === id);
      const boards = s.project.boards.filter((b) => b.id !== id);
      const boardId = s.boardId === id ? boards[Math.max(0, i - 1)].id : s.boardId;
      set({ project: { ...s.project, boards }, boardId, selection: [] });
    },
    setMemo: (memo) => patchBoard(get().boardId, { memo }),
    setName: (name) => set((s) => ({ project: { ...s.project, name } })),
    setRefs: (refs, asset) =>
      set((s) => ({
        project: { ...s.project, refs, assets: asset ? { ...s.project.assets, [asset[0]]: asset[1] } : s.project.assets },
      })),
  };
});

export const currentBoard = (s: Pick<State, 'project' | 'boardId'>) =>
  s.project.boards.find((b) => b.id === s.boardId) ?? s.project.boards[0];

// 선택자는 같은 객체를 돌려줘야 하므로 기본값은 상수로 둡니다
const DEFAULT_VIEW: View = { x: 0, y: 0, k: 1 };
export const currentView = (s: Pick<State, 'views' | 'boardId'>): View => s.views[s.boardId] ?? DEFAULT_VIEW;
