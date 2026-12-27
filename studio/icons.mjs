// Original 20-unit line icons. Every control supplies its own accessible name.
const paths={
  undo:'M7 5 3 9l4 4M3 9h8a5 5 0 0 1 5 5v1',redo:'M13 5l4 4-4 4m4-4H9a5 5 0 0 0-5 5v1',
  down:'m5 8 5 5 5-5',right:'m8 5 5 5-5 5',
  export:'M10 13V2m-4 4 4-4 4 4M3 11v6h14v-6',open:'M2 16V5h6l2 2h7v2M2 16l3-6h13l-3 6z',
  lock:'M6 9V6a4 4 0 0 1 8 0v3M4 9h12v9H4zM10 13v1.5',
  chip:'M4 4h12v12H4zM7 1.5V4m6-2.5V4M7 16v2.5m6-2.5v2.5M1.5 7H4m-2.5 6H4m12-6h2.5M16 13h2.5M8 8h4v4H8z',
  edit:'M2 4h16v12H2zM2 8h16M13 8v8M6 4v4',
  stack:'m10 2 8 4-8 4-8-4 8-4zm-8 8 8 4 8-4M2 14l8 4 8-4',
  search:'M14.5 8.5a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM13 13l5 5M6 8.5h5M8.5 6v5',
  chart:'M3 2v15h15M6 13V9m5 4V4m5 9V7',
  command:'M7 7V5a2.5 2.5 0 1 0-2.5 2.5H15.5A2.5 2.5 0 1 0 13 5v10a2.5 2.5 0 1 0 2.5-2.5H4.5A2.5 2.5 0 1 0 7 15Z',
  help:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM7.8 7.5A2.25 2.25 0 1 1 11 9.6q-1 .4-1 2M10 14h.01',
  split:'M2 4h16v12H2zM10 2v16',film:'M2 3h16v14H2zM6 3v14m8-14v14M2 8h4m-4 4h4m8-4h4m-4 4h4',
  zoom:'M14.5 8.5a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM13 13l5 5M6 8.5h5M8.5 6v5',
  expand:'M3 7V3h4m6 0h4v4m0 6v4h-4m-6 0H3v-4', reset:'M3 4v5h5M3 9a7 7 0 1 1 1 5',
  target:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM10 1v4m0 10v4M1 10h4m10 0h4M12 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  plus:'M4 10h12M10 4v12',minus:'M4 10h12',
  fork:'M3 10h3q3 0 4-3t4-3h3m-3-2 3 2-3 3M6 10q3 0 4 3t4 3h3m-3-3 3 3-3 2',
  info:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM10 9v5M10 6h.01',
  pulse:'M1 10h4l3-7 4 14 3-7h4',repeat:'M16.5 9V7q0-2-2-2H4m3-3L4 5l3 3M3.5 11v2q0 2 2 2H16m-3-3 3 3-3 3',
  home:'M4 4v12M16 4 7 10l9 6z',previous:'M6 5v10m9-10-6 5 6 5',next:'M14 5v10M5 5l6 5-6 5',
  play:'M6 3.5 16.5 10 6 16.5Z',pause:'M6 4h2v12H6zM12 4h2v12h-2z',marker:'M4 18V3h12l-3 4 3 4H4',
  list:'M3 5h.1M7 5h10M3 10h.1M7 10h10M3 15h.1M7 15h10',video:'M2 5h11v10H2zM13 8l5-3v10l-5-3',
  move:'M10 2v16m-4-4 4 4 4-4M6 6l4-4 4 4', close:'M5 5l10 10m0-10L5 15',
  check:'m3 10 5 5 9-10',download:'M10 2v10m-4-4 4 4 4-4M3 14v3h14v-3',
  arrow:'M3 10h14m-6-6 6 6-6 6',external:'M11 3h6v6m0-6L8 12M9 4H3v13h13v-6',
  copy:'M3 13V3h10v3M7 7h10v10H7z', clock:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM10 5v5l3 2',
  file:'M4 2h8l4 4v12H4zM11 2v5h5M7 11h6m-6 3h4',layers:'M2 4h16v12H2zM5 12l4-5 4 4 2-2'
};
export const icon=name=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.55" fill="'+(['play','pause'].includes(name)?'currentColor':'none')+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
export function mountIcons(){
  document.querySelectorAll('[data-icon]').forEach(el=>{el.outerHTML=icon(el.dataset.icon)});
}
