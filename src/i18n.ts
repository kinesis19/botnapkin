/**
 * 화면 문구. 기본은 영어이고 한국어로 바꿀 수 있습니다.
 * 새 언어를 넣으려면 en 과 같은 모양의 객체를 만들어 DICTS 에 추가하세요.
 */
import { create } from 'zustand';

const en = {
  htmlTitle: 'botnapkin — robot sketchbook',
  otherLanguage: '한국어',
  switchLanguage: '한국어로 바꾸기',
  newProject: 'New robot',
  boardName: (letter: string) => `Idea ${letter}`,

  tools: {
    select: 'Select / move', pen: 'Pen', line: 'Line', arrow: 'Arrow', rect: 'Rectangle', ellipse: 'Ellipse',
    text: 'Text', pin: 'Pin joint', erase: 'Eraser', pan: 'Pan', part: 'Part',
  },
  parts: {
    wheel: 'Wheel', track: 'Track', flipper: 'Flipper', link: 'Arm link', motor: 'Motor', battery: 'Battery', board: 'Board', sensor: 'Sensor',
  },
  shapes: { line: 'Line', rect: 'Rectangle', ellipse: 'Ellipse', pen: 'Stroke', text: 'Text', image: 'Image', pin: 'Pin' },

  toolbar: 'Tools',
  partsPanel: 'Parts',
  color: (c: string) => `Color ${c}`,
  correct: 'Tidy',
  correctTitle: 'Tidy rough pen lines, rectangles and circles (S)',
  grid: 'Grid',
  gridTitle: 'Snap to the 20 mm grid (G). Hold Alt to turn off briefly',
  mirror: 'Mirror',
  mirrorTitle: 'Mirror drawing, left and right (M)',
  partTitle: (name: string, key: number) => `${name} (${key}) · click or drag on the canvas to place`,

  projectName: 'Project name',
  renameBoard: 'Double-click to rename',
  deleteBoard: (name: string) => `Delete ${name}`,
  confirmDeleteBoard: (name: string) => `Delete the board "${name}"? This cannot be undone.`,
  addBoard: 'Add an empty board',
  copyBoard: 'Copy',
  copyBoardTitle: 'Copy this board to try another idea',
  undo: 'Undo (Ctrl+Z)',
  redo: 'Redo (Ctrl+Y)',
  new: 'New',
  open: 'Open',
  folder: 'Folder',
  folderTitle: 'Open a folder (such as a git clone) and save as separate files',
  save: 'Save',
  saveTitle: 'Save (Ctrl+S)',
  saveTo: (name: string) => `Save to ${name} (Ctrl+S)`,
  export: 'Export',
  exportPng: 'PNG image',
  exportSvg: 'SVG vector',
  exportCopy: 'Download a .botnapkin copy',
  saveAs: 'Save as…',
  helpTitle: 'Help (/)',

  length: 'Length',
  angle: 'Angle',
  diameter: 'Dia.',
  width: 'Width',
  height: 'Height',
  name: 'Name',
  size: 'Size',
  arrowhead: 'Arrowhead',
  ground: 'Ground (fixed)',
  pinMoves: 'Rotates',
  pinBase: 'Around',
  swap: 'Swap',
  pinHint: 'Drag the part with the select tool to rotate it around the pin. Alt+drag moves it.',
  inspectorHints: [
    'Select a shape or part to type its exact size here.',
    'While dragging a line, type a number and press Enter to set its length.',
    'Drop or paste an image onto the canvas to trace over it.',
  ],
  selected: (n: number) => `${n} selected`,
  duplicate: 'Duplicate',
  flip: 'Flip',
  mirrorCopy: 'Mirror copy',
  mirrorCopyTitle: 'Copy to the other side of the mirror axis',
  group: 'Group',
  ungroup: 'Ungroup',
  front: 'To front',
  back: 'To back',
  delete: 'Delete',

  tabProps: 'Details',
  tabMemo: 'Notes',
  tabRefs: 'References',
  openPanel: 'Open panel',
  closePanel: 'Close panel',
  memoLabel: 'Notes',
  memoPlaceholder: (board: string) => `Notes for ${board} (Markdown)\n\n- Why this layout\n- What worries me\n- What to try next`,
  title: 'Title',
  tags: 'Tags',
  refNote: 'What to borrow',
  placeOnBoard: 'Place on board',
  badUrl: 'Check the link address.',
  pasteLink: 'Paste a link',
  link: 'Link',
  add: 'Add',
  addImage: 'Add image',
  searchRefs: 'Search titles and tags',
  search: 'Search',

  sizeTitle: 'Shapes and notes + images. Highlighted above 200 KB per board or 1 MB in total.',
  photos: (size: string) => `images ${size}`,
  fit: 'Fit',
  fitTitle: 'Show everything (F)',
  mouseHint: 'Wheel to zoom · right-drag to pan',

  emptyTitle: 'Sketch roughly with your mouse.',
  emptyBody: 'Lines, rectangles and circles are tidied for you.',
  emptyTip: 'Pick Track and Flipper on the left, press J to pin them, then swing the flipper.',

  help: 'How to use',
  close: 'Close',
  helpRows: [
    ['P', 'Pen. Rough strokes become lines, rectangles and circles. One Ctrl+Z brings back your stroke'],
    ['L · A · R · O · T', 'Line · arrow · rectangle · ellipse · text'],
    ['Number + Enter while dragging a line', 'Set the length (mm)'],
    ['1 – 8', 'Parts: wheel · track · flipper · arm link · motor · battery · board · sensor'],
    ['J', 'Pin joint. Click where two things overlap; the top one rotates'],
    ['V', 'Select and move. Dragging a pinned part rotates it, Alt+drag moves it'],
    ['E', 'Eraser'],
    ['S · G · M', 'Tidy shapes · grid snap · mirror drawing'],
    ['Alt', 'Hold to turn snapping off'],
    ['Shift', 'Lock to 15°, square or circle, multi-select'],
    ['Wheel · right-drag · Space+drag', 'Zoom · pan'],
    ['F', 'Show everything'],
    ['Ctrl+Z / Y / C / V / D / G / S / O', 'Undo / redo / copy / paste / duplicate / group / save / open'],
  ] as [string, string][],

  drawing: (n: string) => `length ${n}▏mm  Enter`,
  textPlaceholder: 'Type here',
  labelPlaceholder: 'Label',
  needPart: 'Click on a part or shape. The one on top will rotate.',
  mirrorOn: 'Mirror drawing: new things also appear on the other side. Drag the purple handle at the top to move the axis.',
  correctToggled: (on: boolean) => `Shape tidying ${on ? 'on' : 'off'}`,
  gridToggled: (on: boolean) => `Grid snap ${on ? 'on' : 'off'}`,
  linkAdded: 'Link added to references.',
  imageFailed: 'Image conversion failed.',
  pastedImage: 'Pasted image',
  imageUnreadable: 'This image could not be read.',

  fileType: 'botnapkin project',
  discard: 'You have unsaved changes. Discard them and continue?',
  opened: (name: string) => `Opened "${name}".`,
  noPermission: 'Not saved: no permission to write.',
  saved: 'Saved.',
  conflicts: (files: string) => `These files were changed outside the app:\n${files}\nOverwrite them?`,
  savedFiles: (n: number) => `Saved ${n} file${n === 1 ? '' : 's'} to the folder.`,
  noChanges: 'No files changed.',
  noFolderSupport: 'This browser cannot save to folders. Use Chrome or Edge, or save as a file.',
  confirmNewFolder: (name: string) => `"${name}" has no botnapkin project. Save your current work there?`,
  openedFolder: (name: string) => `Opened folder "${name}". Press Ctrl+S to save.`,
  autosaveFailed: 'Browser autosave is not available. Save your work to a file.',
  nothingToExport: 'There is nothing to export.',

  missingFile: (path: string) => `${path} is missing.`,
  brokenJson: (path: string) => `${path} is not valid JSON. Check for leftover git merge markers.`,
  badData: (path: string, detail: string) => `Cannot read ${path}: ${detail}`,
  newerFile: 'This file was made with a newer version of botnapkin.',
};

export type Dict = typeof en;

const ko: Dict = {
  htmlTitle: 'botnapkin — 로봇 구상 노트',
  otherLanguage: 'English',
  switchLanguage: 'Switch to English',
  newProject: '새 로봇',
  boardName: (letter) => `안 ${letter}`,

  tools: {
    select: '선택·이동', pen: '펜', line: '선', arrow: '화살표', rect: '사각형', ellipse: '원',
    text: '글자', pin: '핀 관절', erase: '지우개', pan: '화면 이동', part: '부품',
  },
  parts: { wheel: '바퀴', track: '트랙', flipper: '플리퍼', link: '팔 링크', motor: '모터', battery: '배터리', board: '보드', sensor: '센서' },
  shapes: { line: '선', rect: '사각형', ellipse: '원', pen: '획', text: '글자', image: '이미지', pin: '핀' },

  toolbar: '도구',
  partsPanel: '부품',
  color: (c) => `색 ${c}`,
  correct: '보정',
  correctTitle: '펜으로 그린 선·사각형·원을 반듯하게 (S)',
  grid: '격자',
  gridTitle: '20mm 격자에 붙이기 (G). Alt 를 누르면 잠시 해제',
  mirror: '대칭',
  mirrorTitle: '좌우 대칭 그리기 (M)',
  partTitle: (name, key) => `${name} (${key}) · 캔버스에서 클릭하거나 끌어서 놓기`,

  projectName: '프로젝트 이름',
  renameBoard: '두 번 눌러 이름 바꾸기',
  deleteBoard: (name) => `${name} 삭제`,
  confirmDeleteBoard: (name) => `'${name}' 보드를 삭제할까요? 되돌릴 수 없습니다.`,
  addBoard: '빈 보드 추가',
  copyBoard: '복제',
  copyBoardTitle: '지금 보드를 복제해 다른 안 만들기',
  undo: '실행 취소 (Ctrl+Z)',
  redo: '다시 실행 (Ctrl+Y)',
  new: '새로',
  open: '열기',
  folder: '폴더',
  folderTitle: '폴더(git clone 한 저장소)를 열어 파일별로 저장',
  save: '저장',
  saveTitle: '저장 (Ctrl+S)',
  saveTo: (name) => `${name} 에 저장 (Ctrl+S)`,
  export: '내보내기',
  exportPng: 'PNG 이미지',
  exportSvg: 'SVG 벡터',
  exportCopy: '.botnapkin 사본 내려받기',
  saveAs: '다른 이름으로 저장',
  helpTitle: '도움말 (/)',

  length: '길이',
  angle: '각도',
  diameter: '지름',
  width: '가로',
  height: '세로',
  name: '이름',
  size: '크기',
  arrowhead: '화살표',
  ground: '바닥(고정)',
  pinMoves: '돌아가는 것',
  pinBase: '기준',
  swap: '서로 바꾸기',
  pinHint: '선택 도구로 부품을 끌면 핀을 중심으로 돌아갑니다. Alt+끌기는 이동.',
  inspectorHints: [
    '도형이나 부품을 선택하면 여기서 치수를 숫자로 바꿀 수 있습니다.',
    '선을 끄는 중에 숫자를 치고 Enter 를 누르면 그 길이로 그어집니다.',
    '이미지는 캔버스에 끌어다 놓거나 붙여넣으면 밑그림이 됩니다.',
  ],
  selected: (n) => `${n}개 선택`,
  duplicate: '복제',
  flip: '좌우 뒤집기',
  mirrorCopy: '대칭 복제',
  mirrorCopyTitle: '대칭축 반대편에 복제',
  group: '그룹',
  ungroup: '그룹 해제',
  front: '맨 앞',
  back: '맨 뒤',
  delete: '삭제',

  tabProps: '속성',
  tabMemo: '메모',
  tabRefs: '레퍼런스',
  openPanel: '패널 펴기',
  closePanel: '패널 접기',
  memoLabel: '메모',
  memoPlaceholder: (board) => `'${board}' 메모 (Markdown)\n\n- 왜 이 구조인지\n- 걱정되는 점\n- 다음에 해볼 것`,
  title: '제목',
  tags: '태그',
  refNote: '참고할 점',
  placeOnBoard: '보드에 놓기',
  badUrl: '주소 형식을 확인하세요.',
  pasteLink: '링크 붙여넣기',
  link: '링크',
  add: '추가',
  addImage: '이미지 추가',
  searchRefs: '제목·태그 검색',
  search: '검색',

  sizeTitle: '도형·메모 크기 + 이미지 크기. 보드 200KB, 전체 1MB 를 넘으면 표시됩니다.',
  photos: (size) => `사진 ${size}`,
  fit: '맞춤',
  fitTitle: '전체 보기 (F)',
  mouseHint: '휠 확대 · 오른쪽 끌기 이동',

  emptyTitle: '마우스로 대충 그려 보세요.',
  emptyBody: '선·사각형·원은 반듯하게 바뀝니다.',
  emptyTip: '왼쪽에서 트랙과 플리퍼를 놓고, J 로 핀을 꽂아 돌려 보세요.',

  help: '사용법',
  close: '닫기',
  helpRows: [
    ['P', '펜. 대충 그리면 선·사각형·원으로 바뀝니다. Ctrl+Z 한 번이면 원래 획'],
    ['L · A · R · O · T', '선 · 화살표 · 사각형 · 원 · 글자'],
    ['선 끄는 중 숫자 + Enter', '길이 지정 (mm)'],
    ['1 – 8', '부품: 바퀴 · 트랙 · 플리퍼 · 팔 링크 · 모터 · 배터리 · 보드 · 센서'],
    ['J', '핀 관절. 겹친 곳을 클릭하면 위의 것이 돌아갑니다'],
    ['V', '선택·이동. 핀에 매달린 부품은 끌면 회전, Alt+끌기는 이동'],
    ['E', '지우개'],
    ['S · G · M', '모양 보정 · 격자 스냅 · 대칭 그리기'],
    ['Alt', '누르는 동안 스냅 해제'],
    ['Shift', '각도 15° 고정, 정사각형·정원, 여러 개 선택'],
    ['휠 · 오른쪽 끌기 · Space+끌기', '확대 · 화면 이동'],
    ['F', '전체 보기'],
    ['Ctrl+Z / Y / C / V / D / G / S / O', '취소 / 다시 / 복사 / 붙여넣기 / 복제 / 그룹 / 저장 / 열기'],
  ],

  drawing: (n) => `길이 ${n}▏mm  Enter`,
  textPlaceholder: '글자 입력',
  labelPlaceholder: '이름표',
  needPart: '부품이나 도형 위를 클릭하세요. 위에 있는 것이 돌아갑니다.',
  mirrorOn: '대칭 그리기: 새로 그리는 것이 반대편에도 생깁니다. 위의 보라색 손잡이로 축을 옮깁니다.',
  correctToggled: (on) => `모양 보정 ${on ? '켬' : '끔'}`,
  gridToggled: (on) => `격자 스냅 ${on ? '켬' : '끔'}`,
  linkAdded: '링크를 레퍼런스에 추가했습니다.',
  imageFailed: '이미지 변환에 실패했습니다.',
  pastedImage: '붙여넣은 이미지',
  imageUnreadable: '이 이미지는 읽을 수 없습니다.',

  fileType: 'botnapkin 프로젝트',
  discard: '저장하지 않은 변경이 있습니다. 버리고 계속할까요?',
  opened: (name) => `'${name}' 을(를) 열었습니다.`,
  noPermission: '쓰기 권한이 없어 저장하지 못했습니다.',
  saved: '저장했습니다.',
  conflicts: (files) => `폴더의 파일이 앱 밖에서 바뀌었습니다.\n${files}\n덮어쓸까요?`,
  savedFiles: (n) => `폴더에 ${n}개 파일을 저장했습니다.`,
  noChanges: '바뀐 파일이 없습니다.',
  noFolderSupport: '이 브라우저는 폴더 저장을 지원하지 않습니다. Chrome·Edge 를 쓰거나 파일로 저장하세요.',
  confirmNewFolder: (name) => `'${name}' 폴더에는 botnapkin 프로젝트가 없습니다. 지금 작업을 여기에 저장할까요?`,
  openedFolder: (name) => `'${name}' 폴더를 열었습니다. Ctrl+S 로 저장합니다.`,
  autosaveFailed: '브라우저 자동 저장을 쓸 수 없습니다. 파일로 저장해 두세요.',
  nothingToExport: '내보낼 그림이 없습니다.',

  missingFile: (path) => `${path} 파일이 없습니다.`,
  brokenJson: (path) => `${path} 의 JSON 형식이 깨졌습니다. (git 병합 표시가 남아 있는지 확인하세요)`,
  badData: (path, detail) => `${path} 를 읽을 수 없습니다: ${detail}`,
  newerFile: '더 새로운 버전의 botnapkin 에서 만든 파일입니다.',
};

export const DICTS = { en, ko };
export type Lang = keyof typeof DICTS;

const KEY = 'botnapkin.lang';

function savedLang(): Lang {
  try {
    return localStorage.getItem(KEY) === 'ko' ? 'ko' : 'en';
  } catch {
    return 'en';
  }
}

function applyToPage(lang: Lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title = DICTS[lang].htmlTitle;
}

export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>()((set) => ({
  lang: savedLang(),
  setLang: (lang) => {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      // 저장할 수 없으면 이번 방문 동안만 유지합니다
    }
    applyToPage(lang);
    set({ lang });
  },
}));

applyToPage(useLang.getState().lang);

/** 화면 밖(이벤트 처리 등)에서 지금 언어의 문구 */
export const tr = (): Dict => DICTS[useLang.getState().lang];
/** 컴포넌트에서 쓰는 문구. 언어가 바뀌면 다시 그립니다 */
export const useT = (): Dict => DICTS[useLang((s) => s.lang)];
