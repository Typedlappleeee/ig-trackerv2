// Réglages communs pour le TÉLÉPHONE (demande du propriétaire, 03/12/2026 : « à mort utilisable sur tel »). L'app est
// écrite en styles en ligne : ce qui dépend de la largeur de l'écran passe par cette feuille, posée une fois dans <head>
// à l'import (vraie app et aperçu local). Seuil = 860 px, le même que `useNarrow()` et le menu (`Shell.tsx`).
//   • `--sf-bottom`    : hauteur de la barre d'onglets du bas ; tout élément fixé en bas de l'écran (notifications,
//                        barre de lancement flottante, suivi des runs) s'en décale : `bottom: calc(16px + var(--sf-bottom, 0px))`.
//   • `.sf-app`        : hauteur de l'écran VISIBLE (100dvh) — avec 100vh, la barre d'adresse du téléphone cachait le bas.
//   • champs à 16 px   : en dessous, iOS zoome sur le champ dès qu'on le touche (et ne dézoome pas).
//   • `.sf-modal(-wrap)` : une fenêtre devient une feuille collée en bas, pleine largeur.
//   • `.sf-sheet`      : un panneau latéral (fiche d'un compte…) prend tout l'écran.
//   • `.sf-hscroll`    : rangée qui défile au doigt (onglets, filtres) au lieu de passer sur 3 lignes.
//   • `.sf-hero`       : bandeau d'en-tête d'une page, réduit à son titre (le titre est déjà dans la barre du haut).
//   • `.sf-m-grid2`    : rangée de filtres sur 2 colonnes (le champ de recherche prend toute la largeur).
//   • `.sf-m-hide` / `.sf-m-only` : montrer ou cacher un élément sur téléphone sans toucher au code de la page.
export const MOBILE_MAX = 860
export const MOBILE_CSS = `
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
:root{--sf-bottom:0px}
.sf-app{height:100vh;height:100dvh}
button,a,summary,label,select,[role="button"]{-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.sf-m-only{display:none!important}
@media (max-width:${MOBILE_MAX - 1}px){
  :root{--sf-bottom:calc(56px + env(safe-area-inset-bottom))}
  input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]),select,textarea{font-size:16px!important}
  .sf-modal-wrap{padding:0!important;align-items:flex-end!important}
  .sf-modal{width:100%!important;max-width:100%!important;max-height:92vh!important;max-height:92dvh!important;margin:auto 0 0!important;border-radius:22px 22px 0 0!important;padding-bottom:env(safe-area-inset-bottom)}
  .sf-sheet{width:100%!important;max-width:100%!important;border-left:none!important;border-radius:0!important;padding-top:max(16px,env(safe-area-inset-top))!important;padding-bottom:max(28px,env(safe-area-inset-bottom))!important}
  .sf-hscroll{flex-wrap:nowrap!important;overflow-x:auto!important;scrollbar-width:none;-webkit-overflow-scrolling:touch;margin-left:-14px;margin-right:-14px;padding-left:14px;padding-right:14px}
  .sf-hscroll::-webkit-scrollbar{display:none}
  .sf-hscroll>*{flex-shrink:0!important}
  .sf-bar{padding:8px 12px!important;gap:8px!important}
  .sf-hero{min-height:0!important;padding:14px 16px!important;margin-bottom:12px!important;border-radius:14px!important;align-items:center!important}
  .sf-hero.sf-hero-plain{padding:0!important}
  .sf-hero h1{font-size:24px!important}
  .sf-hero-txt{flex:1 1 auto!important}
  input[type="time"]{min-width:112px!important}
  input[type="datetime-local"]{min-width:232px!important}
  .sf-m-grid2{display:grid!important;grid-template-columns:1fr 1fr!important}
  .sf-m-grid2>*{min-width:0!important;max-width:none!important;width:100%!important;box-sizing:border-box}
  .sf-m-grid2>input{grid-column:1/-1}
  .sf-m-grid2 select{width:100%!important;max-width:none!important}
  .sf-m-hide{display:none!important}
  .sf-m-only{display:revert!important}
  .sf-m-col{flex-direction:column!important;align-items:stretch!important}
  .sf-m-full{width:100%!important;max-width:100%!important;min-width:0!important;flex-basis:100%!important;box-sizing:border-box}
}
@media (max-width:${MOBILE_MAX - 1}px) and (pointer:coarse){
  ::-webkit-scrollbar{width:0!important;height:0!important}
  *{scrollbar-width:none}
}
`
if (typeof document !== 'undefined' && !document.getElementById('sf-mobile-css')) {
  const el = document.createElement('style')
  el.id = 'sf-mobile-css'
  el.textContent = MOBILE_CSS
  document.head.appendChild(el)
}
