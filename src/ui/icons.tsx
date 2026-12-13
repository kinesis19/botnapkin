const PATHS: Record<string, string> = {
  select: 'M5 3l13 8-6 1.5L9 19z',
  pen: 'M4 20c4-1 3-7 7-8s3 4 6 2 1-7 3-10',
  line: 'M5 19L19 5',
  arrow: 'M5 19L19 5M10 5h9v9',
  rect: 'M4 6h16v12H4z',
  ellipse: 'M12 4a8 8 0 1 0 .01 0z',
  text: 'M5 7V5h14v2M12 5v14M9 19h6',
  pin: 'M12 7a5 5 0 1 0 .01 0zM12 12h.01M3 20l5-5',
  erase: 'M4 17l9-11 7 6-7 8H7zM9 11l7 6',
  pan: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6',
};

export const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
