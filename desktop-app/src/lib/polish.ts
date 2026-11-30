// Finition visuelle commune aux pages iRemoTech et Genjutsu (styles en ligne partout → les états survol / focus /
// appui, les transitions et les barres de défilement passent par cette feuille, posée une fois sur la racine `.sf-pol`).
// `--pol` = couleur d'accent de la page (or pour iRemoTech, violet pour Genjutsu).
export const POLISH_CSS = `
.sf-pol button, .sf-pol [role="button"], .sf-pol select, .sf-pol input, .sf-pol textarea { transition: filter .14s ease, transform .1s ease, border-color .14s ease, box-shadow .16s ease, background-color .14s ease, opacity .14s ease; }
.sf-pol button:not(:disabled):hover, .sf-pol [role="button"]:hover { filter: brightness(1.16); }
.sf-pol button:not(:disabled):active { transform: scale(.975); }
.sf-pol button:disabled { cursor: not-allowed !important; }
.sf-pol button:disabled:not(.pol-cta) { opacity: .55; }
.sf-pol button:focus-visible, .sf-pol [role="button"]:focus-visible { outline: 2px solid var(--pol); outline-offset: 2px; }
.sf-pol input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):hover, .sf-pol select:hover, .sf-pol textarea:hover { border-color: rgba(255,255,255,.18) !important; }
.sf-pol input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):focus, .sf-pol select:focus, .sf-pol textarea:focus { border-color: var(--pol) !important; box-shadow: 0 0 0 3px var(--pol-soft); }
.sf-pol input[type="checkbox"], .sf-pol input[type="radio"], .sf-pol input[type="range"] { accent-color: var(--pol); cursor: pointer; }
.sf-pol ::placeholder { color: #6B6B75; }
.sf-pol ::selection { background: var(--pol-soft); }
.sf-pol *::-webkit-scrollbar { width: 10px; height: 10px; }
.sf-pol *::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 99px; border: 2px solid transparent; background-clip: padding-box; }
.sf-pol *::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,.2); background-clip: padding-box; border: 2px solid transparent; }
.sf-pol *::-webkit-scrollbar-track { background: transparent; }
.sf-pol .pol-card { transition: border-color .18s ease, box-shadow .18s ease; }
.sf-pol .pol-card:hover { border-color: rgba(255,255,255,.12) !important; }
.sf-pol .pol-row { transition: background-color .14s ease; }
.sf-pol .pol-row:hover { background-color: rgba(255,255,255,.035) !important; }
.sf-pol .pol-cta:not(:disabled) { box-shadow: 0 6px 22px -6px var(--pol-glow), inset 0 1px 0 rgba(255,255,255,.35); }
.sf-pol .pol-cta:not(:disabled):hover { filter: brightness(1.08); box-shadow: 0 10px 30px -6px var(--pol-glow), inset 0 1px 0 rgba(255,255,255,.4); transform: translateY(-1px); }
.sf-pol .gj-job { transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease; }
.sf-pol .gj-job:hover { transform: translateY(-2px); box-shadow: 0 14px 30px -18px rgba(0,0,0,.95); }
.sf-pol .pol-tile { transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease; }
.sf-pol .pol-tile:hover { transform: translateY(-2px); border-color: rgba(233,196,106,.4) !important; box-shadow: 0 16px 34px -20px rgba(233,196,106,.35) !important; filter: none; }
.sf-pol details > summary::-webkit-details-marker { display: none; }
.sf-pol details.pol-opts[open] > summary { border-color: rgba(233,196,106,.35) !important; }
@keyframes polPulse { 0%, 100% { opacity: 1 } 50% { opacity: .45 } }
.sf-pol .pol-live { animation: polPulse 1.4s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .sf-pol *, .sf-pol .pol-live { transition: none !important; animation: none !important; } }
`
