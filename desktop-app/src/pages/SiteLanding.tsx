import { useEffect, useRef, useState } from 'react'
import type { ReactNode, CSSProperties, MouseEvent as ReactMouseEvent } from 'react'
import SpaceMark from '@/components/SpaceMark'

/**
 * SiteLanding — page publique de scaleflow.company (affichée avant connexion). Refaite le 02/12/2026 (demande du
 * propriétaire : « avec TOUT ce qu'il y a dans l'appli », des animations, dans l'esprit de gncy.ai) : menu flottant,
 * hero animé + aperçu de l'app qui se redresse au défilement, scène épinglée « une vidéo, cent comptes », les services
 * (GeeLark, iRemoTech, Cloud, Reels Facebook), le suivi des comptes, le serveur, la Veille, le contenu, l'équipe,
 * les avis, les tarifs, la FAQ.
 *
 * index.html fige html/body/#root à 100 % de hauteur avec overflow:hidden (shell de l'app) : la landing est donc SON
 * PROPRE conteneur de défilement (.lp-root). Les animations liées au défilement lisent CE conteneur : chaque élément
 * `data-par` (ou `data-pin` pour une scène épinglée) reçoit sa progression 0 → 1 dans la variable CSS `--p`, et le CSS
 * fait le reste (aucun re-rendu React pendant le défilement). Tout est coupé si l'appareil demande moins d'animations.
 * RÈGLE (demande du propriétaire, 02/12/2026 : « mets pas les vraies infos ») : cette page est PUBLIQUE — jamais un vrai nom de
 * modèle, de compte, d'iPhone ou d'agence, jamais un vrai chiffre de l'agence. Les maquettes n'affichent que des exemples
 * inventés (identifiants fictifs, « Modèle 1 », chiffres ronds). Seuls les tarifs et les coûts sont ceux de l'app.
 * Styles : bloc <style> préfixé « lp- ». Images : public/site/ et public/brands/.
 */

const WIN_URL = 'https://github.com/typedlappleeee/ig-trackerv2/releases/latest/download/ScaleFlow-Setup.exe'
const TG_URL = 'https://t.me/justquentin'
const APP_URL = './index.html?auth=login'
const pic = (n: number) => `/site/c${((n % 14) + 14) % 14}.webp`
const HANDLES = ['lea.daily', 'manon.off', 'ines.paris', 'jade.xo', 'chloe.fit', 'emma.vibes', 'lou.officiel', 'sarah.ugc', 'nina.club', 'zoe.mood', 'ashley.rose', 'mila.studio', 'clara.vlog']
const handle = (n: number) => HANDLES[((n % HANDLES.length) + HANDLES.length) % HANDLES.length]
const dl = (ms: number) => ({ '--d': ms + 'ms' } as CSSProperties)
const vars = (o: Record<string, string | number>) => o as CSSProperties

// ── Icônes (trait, style Lucide) ─────────────────────────────────────────────
const P = {
  arrow: 'M5 12h14|M13 6l6 6-6 6',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4|M7 10l5 5 5-5|M12 15V3',
  check: 'M20 6L9 17l-5-5',
  play: 'M6 4l14 8-14 8V4z',
  pause: 'M7 4h3v16H7z|M14 4h3v16h-3z',
  link: 'M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1 1|M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1-1',
  menu: 'M4 7h16|M4 12h16|M4 17h16',
  close: 'M18 6L6 18|M6 6l12 12',
  plus: 'M12 5v14|M5 12h14',
  star: 'M12 2l2.9 6.9L22 10l-5.5 4.8L18 22l-6-3.6L6 22l1.5-7.2L2 10l7.1-1.1z',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  wand: 'M15 4V2|M15 16v-2|M8 9h2|M20 9h2|M17.8 11.8L19 13|M15 9h.01|M17.8 6.2L19 5|M3 21l9-9|M12.2 6.2L11 5',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M23 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75',
  layers: 'M12 2l10 5-10 5L2 7z|M2 12l10 5 10-5|M2 17l10 5 10-5',
  coins: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M15 9.2a3 3 0 0 0-3-1.900c-1.700 0-3 .9-3 2.300s1.300 2.100 3 2.400 3 1 3 2.400-1.300 2.300-3 2.300a3 3 0 0 1-3-1.900|M12 5.500v1.800|M12 16.700v1.800',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M2 12h20|M12 2a15 15 0 0 1 0 20|M12 2a15 15 0 0 0 0 20',
  server: 'M4 5h16v6H4z|M4 13h16v6H4z|M8 8h.01|M8 16h.01',
  alert: 'M12 9v4|M12 17h.01|M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  fb: 'M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z',
} as const
function Ico({ d, s = 16, sw = 1.9, style }: { d: string; s?: number; sw?: number; style?: CSSProperties }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, ...style }}>
      {d.split('|').map((p, i) => <path key={i} d={p} />)}
    </svg>
  )
}
const Brand = () => <span className="lp-brand"><SpaceMark k="scaleflow" size={28} /><span data-no-tr>ScaleFlow</span></span>
// Drapeaux dessinés (les emoji drapeaux ne s'affichent pas sous Windows).
function Flag({ c }: { c: 'fr' | 'de' | 'us' }) {
  if (c === 'fr') return <svg className="lp-flag" viewBox="0 0 3 2" aria-hidden="true"><rect width="1" height="2" fill="#2B4BA8" /><rect x="1" width="1" height="2" fill="#F4F4F5" /><rect x="2" width="1" height="2" fill="#E1394B" /></svg>
  if (c === 'de') return <svg className="lp-flag" viewBox="0 0 3 3" preserveAspectRatio="none" aria-hidden="true"><rect width="3" height="1" fill="#1A1A1A" /><rect y="1" width="3" height="1" fill="#DD0000" /><rect y="2" width="3" height="1" fill="#FFCE00" /></svg>
  return <svg className="lp-flag" viewBox="0 0 19 10" preserveAspectRatio="none" aria-hidden="true">{Array.from({ length: 13 }, (_, i) => <rect key={i} y={(i * 10) / 13} width="19" height={10 / 13} fill={i % 2 ? '#F4F4F5' : '#D63A48'} />)}<rect width="7.6" height={70 / 13} fill="#2B4BA8" /></svg>
}

// ── Données (alignées sur l'app : tarifs, coûts, fonctions réelles) ──────────
const NAV: [string, string, string][] = [['#services', 'Services', '#A78BFA'], ['#crm', 'Suivi', '#E9C46A'], ['#veille', 'Veille', '#F472B6'], ['#contenu', 'Contenu', '#22D3EE'], ['#pricing', 'Tarifs', '#F4F4F5']]
const WORDS = ['Reels', 'Stories avec lien', 'Carrousels', 'TikTok', 'Threads', 'Reels Facebook', 'Warm-up', 'Création de comptes', 'Programmation', 'Routines', 'Veille de contenu', 'Spoof', 'Sous-titres', 'Suivi des comptes']
const REVIEWS = [
  { name: 'Francis', date: '19 juin', src: '/avis/avis-francis.png', alt: 'Avis de Francis sur Telegram : très bon CRM, staff réduit de 90 %, très bon service, je recommande.' },
  { name: 'France Killian', date: '19 juin', src: '/avis/avis-france-killian.png', alt: 'Avis de France Killian sur Telegram : comptes augmentés de 300 % en réduisant le staff, je recommande à fond.' },
  { name: 'Leon', date: '20 juin', src: '/avis/avis-leon.png', alt: 'Avis de Leon sur Telegram : logiciel performant et intuitif, accompagnement irréprochable.' },
  { name: 'Alx', date: '4 juillet', src: '/avis/avis-alx.png', alt: "Avis d'Alx sur Telegram : tout est regroupé en une seule app, le meilleur outil GeeLark." },
  { name: 'Njmoss', date: '6 juillet', src: '/avis/avis-njmoss.png', alt: 'Avis de Njmoss sur Telegram : logiciel propre, beaucoup de choses automatisées, gain de temps.' },
]
const PLANS = [
  { name: 'Standard', price: '49,99', tag: 'Pour lancer ta première ferme de comptes.', credits: '2 500', items: ['50 téléphones', 'Mass Posting · 10 comptes', '5 Go de banque', 'Toutes les fonctionnalités', 'Support 24/7'] },
  { name: 'Pro', price: '99,99', tag: 'Le choix des agences qui scalent.', credits: '5 500', best: true, items: ['200 téléphones', 'Mass Posting illimité', '15 Go de banque', 'Organisation multi-membres', 'Auto-warmup', 'Support 24/7'] },
  { name: 'Organisation', price: '149,99', tag: 'Pour piloter des centaines de comptes.', credits: '11 000', items: ['Téléphones illimités', 'Mass Posting illimité', '50 Go de banque', 'Organisation multi-membres', 'Support prioritaire', 'Accès direct aux devs'] },
]
const COSTS: [string, string, string][] = [
  ['Reel / post', '2', 'crédits par téléphone'], ['Story', '1', 'crédit par téléphone'],
  ['Tâche automatique', '50', 'crédits / jour + 2 par téléphone'], ['Studio vidéo', '0', 'remix, spoof, montage'],
]
const PACKS: [string, string][] = [['500', '19,99'], ['1 200', '39,99'], ['2 500', '74,99'], ['6 000', '164,99'], ['15 000', '374,99']]
const QA: [string, string][] = [
  ["C'est quoi ScaleFlow exactement ?", 'Le poste de pilotage d’une agence : publier sur des dizaines de téléphones en même temps, programmer, chauffer les comptes, ranger le contenu par modèle, suivre chaque compte et repérer les Reels qui explosent.'],
  ["J'ai besoin de quoi pour l'utiliser ?", 'Un compte GeeLark (téléphones cloud) et sa clé API. ScaleFlow tourne sur Windows ou directement dans le navigateur.'],
  ['Ça marche avec de vrais iPhones ?', 'Oui, avec iRemoTech : Reels, carrousels, Stories avec lien, warm-up et création de comptes sur de vrais iPhones. Ce service s’ouvre sur demande : écris-nous sur Telegram.'],
  ['Ça marche aussi pour TikTok et Facebook ?', 'Oui. TikTok et Threads passent par les téléphones GeeLark ; les Reels Facebook partent par l’API officielle de Meta, sur toutes tes Pages en même temps.'],
  ['Mes posts partent même PC éteint ?', 'Oui : les publications programmées, les tâches automatiques et les sessions iRemoTech tournent sur serveur, ordinateur éteint.'],
  ['Combien coûte une publication ?', 'Un Reel ou un post coûte 2 crédits par téléphone (même tarif en direct, en masse ou programmé). Une story coûte 1 crédit. Les outils du Studio vidéo sont gratuits.'],
  ["C'est risqué pour mes comptes ?", "Chaque téléphone a sa propre adresse IP et sa session isolée, et le warm-up suit un rythme humain. Aucune méthode n'est sans risque, mais tu gardes la main sur le rythme."],
  ['Comment je m’abonne ?', 'Contacte-nous sur Telegram : on te donne une clé d’activation à coller dans Réglages → Licence & crédits. Ton offre est active tout de suite.'],
]
const FOOT_COLS: { h: string; links: [string, string][] }[] = [
  { h: 'Produit', links: [['#services', 'Services'], ['#crm', 'Suivi des comptes'], ['#veille', 'Veille de contenu'], ['#contenu', 'Contenu'], ['#pricing', 'Tarifs']] },
  { h: 'Ressources', links: [['#faq', 'Questions fréquentes'], ['#reviews', 'Avis'], [APP_URL, "Ouvrir l'app"]] },
  { h: 'Contact', links: [[TG_URL, 'Telegram'], [WIN_URL, 'Télécharger pour Windows']] },
]

function useInView<T extends HTMLElement>(margin = '0px'): [React.RefObject<T>, boolean] {
  const ref = useRef<T>(null)
  const [v, setV] = useState(false)
  useEffect(() => {
    const el = ref.current; if (!el || typeof IntersectionObserver === 'undefined') { setV(true); return }
    const io = new IntersectionObserver(([e]) => setV(!!e?.isIntersecting), { rootMargin: margin })
    io.observe(el); return () => io.disconnect()
  }, [margin])
  return [ref, v]
}

function Head({ kicker, l1, l2, sub, center, tone }: { kicker: string; l1: ReactNode; l2?: ReactNode; sub?: ReactNode; center?: boolean; tone?: string }) {
  return (
    <div className={'lp-head lp-rv' + (center ? ' lp-c' : '')} style={tone ? vars({ '--hc': tone }) : undefined}>
      <span className="lp-kick"><i className="lp-dot" />{kicker}</span>
      <h2 className="lp-h2"><span>{l1}</span>{l2 && <><br /><span className="lp-dim">{l2}</span></>}</h2>
      {sub && <p>{sub}</p>}
    </div>
  )
}
const Ticks = ({ items }: { items: string[] }) => (
  <ul className="lp-ticks">{items.map((x, i) => <li key={x} className="lp-rv" style={dl(60 + i * 55)}><span><Ico d={P.check} s={11} sw={3} /></span>{x}</li>)}</ul>
)

// ── Aperçu de l'app (maquette en HTML : la barre des espaces, le menu, l'accueil) ──
function AppShot() {
  return (
    <div className="lp-shot" aria-hidden="true">
      <div className="lp-shot-bar"><i /><i /><i /><span data-no-tr>scaleflow.company</span></div>
      <div className="lp-shot-body">
        <div className="lp-shot-rail">
          {(['scaleflow', 'veille', 'geelark', 'iremotech', 'cloud'] as const).map((k, i) => <SpaceMark key={k} k={k} size={30} on={i === 0} />)}
        </div>
        <div className="lp-shot-menu">
          <b data-no-tr>scaleflow</b>
          {['Accueil', 'Tous les outils', 'Banque', 'Studio vidéo', 'Auto-contenu', 'Liens', 'Reels Facebook'].map((l, i) => <span key={l} className={i === 0 ? 'on' : ''}>{l}</span>)}
        </div>
        <div className="lp-shot-main">
          <span className="lp-shot-hi">Bonsoir, <em>on lance quoi ?</em></span>
          <span className="lp-shot-search">Chercher une page, un outil, un service…</span>
          <div className="lp-shot-cards">
            <div className="lp-shot-card">
              <span className="lp-shot-ct"><SpaceMark k="geelark" size={22} on /><b data-no-tr>GeeLark</b></span>
              <span className="lp-shot-nums" data-no-tr><span><b>120</b>téléphones</span><span><b>900</b>posts · 7 j</span></span>
              <span className="lp-shot-fan">{[3, 6, 12].map((n, i) => <img key={n} src={pic(n)} alt="" style={vars({ '--i': i - 1 })} />)}</span>
            </div>
            <div className="lp-shot-card">
              <span className="lp-shot-ct"><SpaceMark k="iremotech" size={22} on /><b data-no-tr>iRemoTech</b><i>Tendance</i></span>
              <span className="lp-shot-nums" data-no-tr><span><b>1 500</b>publiés · 7 j</span><span><b>80</b>comptes</span></span>
              <span className="lp-shot-fan">{[1, 9, 5].map((n, i) => <img key={n} src={pic(n)} alt="" style={vars({ '--i': i - 1 })} />)}</span>
            </div>
          </div>
          <div className="lp-shot-tiles">{[0, 4, 7, 8, 13, 2].map(n => <img key={n} src={pic(n)} alt="" />)}</div>
        </div>
      </div>
    </div>
  )
}

// ── Scène épinglée : une vidéo part du centre et devient 16 publications ──────
// Position finale de chaque téléphone (x en vw, y en vh) autour du titre, et son retard dans la progression.
const FLY: [number, number, number][] = [
  [-41, -30, 0], [-27, -34, .05], [-43, -3, .1], [-31, 5, .14], [-40, 26, .2], [-25, 31, .26], [-14, -38, .3], [-12, 36, .34],
  [41, -30, .02], [27, -34, .08], [43, -3, .12], [31, 5, .18], [40, 26, .22], [25, 31, .28], [14, -38, .32], [12, 36, .36],
]
function Hundred({ countRef }: { countRef: React.RefObject<HTMLElement> }) {
  return (
    <section className="lp-pin" data-pin aria-label="Une vidéo publiée sur cent comptes">
      <div className="lp-pin-in">
        <div className="lp-fly" aria-hidden="true">
          {FLY.map(([x, y, d], i) => (
            <div key={i} className="lp-card" style={vars({ '--x': x, '--y': y, '--xm': [-37.5, -12.5, 12.5, 37.5][i % 4] + (i % 3 - 1), '--ym': [-40, -27, 27, 40][Math.floor(i / 4)], '--dd': d, '--r': (i % 2 ? 1 : -1) * (3 + (i % 4) * 2) })}>
              <img src={pic(i)} alt="" loading="lazy" decoding="async" />
              <span className="lp-card-shade" />
              <span className="lp-chip lp-chip-run"><i className="lp-spin" />Publication…</span>
              <span className="lp-chip lp-chip-ok"><Ico d={P.check} s={11} sw={3} />Publié</span>
              <span className="lp-card-user" data-no-tr>@{handle(i)}</span>
            </div>
          ))}
        </div>
        <div className="lp-pin-txt">
          <span className="lp-kick"><i className="lp-dot" />Publication en masse</span>
          <h2 className="lp-mega"><span>Une vidéo.</span><span className="lp-mega-2">Cent comptes.</span></h2>
          <p>Chaque téléphone reçoit sa copie, publie, puis se libère. Tu regardes la liste se cocher.</p>
          <div className="lp-count"><span className="lp-count-bar"><i /></span><span className="lp-mono"><b ref={countRef} data-no-tr>0</b> / 100 comptes publiés</span></div>
        </div>
      </div>
    </section>
  )
}

// ── Lancement en direct : 24 comptes publient, comme dans l'app ──────────────
const RUN_N = 24, RUN_PAR = 6
function LiveRun() {
  const [ref, inView] = useInView<HTMLDivElement>('100px')
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!inView) return
    const id = window.setInterval(() => setT(v => (v + 1) % (RUN_N + 10)), 420)
    return () => window.clearInterval(id)
  }, [inView])
  const done = Math.min(RUN_N, t)
  const log = Array.from({ length: Math.min(done, 4) }, (_, i) => done - 1 - i)
  return (
    <div ref={ref} className="lp-run lp-spot">
      <div className="lp-run-head">
        <span className="lp-live"><i />Lancement en cours</span>
        <span className="lp-mono" data-no-tr><b>{done}</b> / {RUN_N}</span>
      </div>
      <div className="lp-run-bar"><i style={{ width: `${(done / RUN_N) * 100}%` }} /></div>
      <div className="lp-run-grid">
        {Array.from({ length: RUN_N }, (_, i) => {
          const st = i < done ? 'ok' : i < done + RUN_PAR ? 'run' : 'idle'
          return (
            <div key={i} className={'lp-tile lp-tile-' + st}>
              <img src={pic(i * 5 + 1)} alt="" loading="lazy" decoding="async" />
              <span className="lp-tile-b">{st === 'ok' ? <Ico d={P.check} s={12} sw={3} /> : st === 'run' ? <i className="lp-spin" /> : null}</span>
            </div>
          )
        })}
      </div>
      <div className="lp-run-log lp-mono">
        {log.length === 0 ? <span className="lp-faint">Démarrage des téléphones…</span> : log.map(i => (
          <span key={i} style={{ opacity: 1 - (done - 1 - i) * 0.22 }}><b>✓</b> <span data-no-tr>@{handle(i * 5 + 1)}</span> · Reel publié</span>
        ))}
      </div>
    </div>
  )
}

// ── Suivi des comptes : maquette du tableau ──────────────────────────────────
const CRM_ROWS: { n: number; m: 'fr' | 'de' | 'us'; day: string; views: string; best: string; tier?: '10k' | '50k' | '100k'; st: 'post' | 'ok' | 'flag' | 'new' }[] = [
  { n: 0, m: 'fr', day: '1 / 3', views: '48,2 k', best: '212 k', tier: '100k', st: 'post' },
  { n: 3, m: 'us', day: '3 / 3', views: '9,6 k', best: '61 k', tier: '50k', st: 'ok' },
  { n: 6, m: 'de', day: '2 / 3', views: '21,4 k', best: '18 k', tier: '10k', st: 'post' },
  { n: 9, m: 'fr', day: '0 / 3', views: '310', best: '1,2 k', st: 'flag' },
  { n: 12, m: 'us', day: '3 / 3', views: '4,1 k', best: '8,8 k', st: 'ok' },
  { n: 5, m: 'de', day: '—', views: '—', best: '—', st: 'new' },
]
const CRM_ST = { post: ['À poster', 'p'], ok: ['À jour', 'o'], flag: ['Signalé par Instagram', 'f'], new: ['Nouveau · en chauffe', 'n'] } as const
function CrmMock() {
  return (
    <div className="lp-crm lp-spot">
      <div className="lp-crm-top">
        <b>À traiter aujourd’hui</b>
        <span className="lp-pillc lp-pc-p"><b data-no-tr>12</b> à poster</span>
        <span className="lp-pillc lp-pc-f"><b data-no-tr>3</b> signalés</span>
        <span className="lp-pillc lp-pc-w"><b data-no-tr>5</b> winners</span>
      </div>
      <div className="lp-crm-h"><span>Compte</span><span>Reels du jour</span><span>Vues 24 h</span><span>Meilleur Reel</span><span>État</span></div>
      {CRM_ROWS.map((r, i) => (
        <div key={r.n} className="lp-crm-r lp-rv" style={dl(120 + i * 70)}>
          <span className="lp-crm-acc"><i style={{ backgroundImage: `url(${pic(r.n)})` }} /><span data-no-tr>@{handle(r.n)}</span><Flag c={r.m} /></span>
          <span className="lp-mono" data-no-tr>{r.day}</span>
          <span className="lp-mono" data-no-tr>{r.views}</span>
          <span className="lp-mono" data-no-tr>{r.best}{r.tier && <em className={'lp-tier lp-tier-' + r.tier}>{r.tier}</em>}</span>
          <span className={'lp-st lp-st-' + CRM_ST[r.st][1]}>{CRM_ST[r.st][0]}</span>
        </div>
      ))}
      <span className="lp-crm-scan" aria-hidden="true" />
    </div>
  )
}

// ── Serveur : la journée programmée, heure de Paris ──────────────────────────
const DAY: [number, number, string, string][] = [[4, 2.6, 'Scan des comptes', '#22D3EE'], [9, 1.6, 'Reels France', '#A78BFA'], [12.5, 1.2, 'Story avec lien', '#F472B6'], [15, 1.6, 'Reels Allemagne', '#A78BFA'], [18, 1.8, 'Reels USA', '#A78BFA'], [19.4, 1.4, 'Warm-up', '#E9C46A']]
function ServerMock() {
  return (
    <div className="lp-srv lp-spot">
      <div className="lp-srv-top"><span className="lp-live"><i />Serveur en ligne</span><span className="lp-mono lp-faint">heure de Paris</span></div>
      <div className="lp-srv-track">
        {[0, 4, 8, 12, 16, 20, 24].map(h => <span key={h} className="lp-srv-h lp-mono" data-no-tr style={{ left: `${(h / 24) * 100}%` }}>{String(h).padStart(2, '0')}</span>)}
        {DAY.map(([h, w, l, c], i) => (
          <span key={l} className="lp-srv-b" style={vars({ left: `${(h / 24) * 100}%`, width: `${(w / 24) * 100}%`, '--c': c, '--row': i % 3, '--at': h / 24 })}><i />{l}</span>
        ))}
        <span className="lp-srv-now" aria-hidden="true" />
      </div>
      <div className="lp-srv-rows">
        <span><Ico d={P.check} s={12} sw={3} />Reels France · 48 comptes<em data-no-tr>09:00</em></span>
        <span><Ico d={P.check} s={12} sw={3} />Story avec lien · 48 comptes<em data-no-tr>12:30</em></span>
        <span className="lp-srv-alert"><Ico d={P.alert} s={13} />iPhone hors ligne : sauté, l’équipe est prévenue<em data-no-tr>15:02</em></span>
      </div>
    </div>
  )
}

// ── Veille : le mur, les créneaux, les marchés ───────────────────────────────
const HEAT = [0, 1, 0, 2, 1, 3, 4, 2, 1, 0, 2, 5, 1, 3, 6, 2, 0, 1, 1, 2, 3, 4, 5, 3, 1, 0, 2, 1, 2, 4, 7, 5, 0, 2, 1, 3, 2, 6, 8, 4, 1, 1, 3, 2, 4, 5, 9, 6, 0, 1, 2, 2, 3, 4, 6, 3]
function VeilleMock() {
  return (
    <div className="lp-vw">
      <div className="lp-wall">
        {[['2,4 M', '×59', 6], ['1,4 M', '×25', 13], ['812 k', '×16', 2], ['412 k', '×10', 12], ['212 k', '×6,1', 8]].map(([v, x, n], i) => (
          <div key={i} className={'lp-reel lp-rv' + (i === 0 ? ' lp-reel-big' : '')} style={dl(i * 80)}>
            <img src={pic(n as number)} alt="" loading="lazy" decoding="async" />
            <span className="lp-card-shade" />
            <span className="lp-reel-rank lp-mono" data-no-tr>{i === 0 ? 'N°1' : String(i + 1).padStart(2, '0')}</span>
            <span className="lp-reel-x" data-no-tr>🔥 {x}</span>
            <span className="lp-reel-v"><b data-no-tr>{v}</b>vues</span>
          </div>
        ))}
      </div>
      <div className="lp-vside">
        <div className="lp-vcard lp-spot lp-rv">
          <span className="lp-vk">Meilleur créneau</span>
          <b className="lp-vbig">Vendredi <em data-no-tr>18–21 h</em></b>
          <div className="lp-heat" aria-hidden="true">{HEAT.map((v, i) => <i key={i} style={vars({ '--v': v / 9, '--i': i })} className={v === 9 ? 'top' : ''} />)}</div>
        </div>
        <div className="lp-mk lp-rv" style={dl(120)}>
          {([['fr', 'France', '×3,8'], ['de', 'Allemagne', '×3,3'], ['us', 'USA', '×2,1']] as const).map(([c, l, x], i) => (
            <div key={c} className={'lp-mkc lp-spot' + (i === 0 ? ' lead' : '')}><span><Flag c={c} />{l}</span><b data-no-tr>{x}</b><small>la normale</small></div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Contenu : petits visuels des tuiles ──────────────────────────────────────
const VizBank = () => (
  <div className="lp-vz lp-vz-bank">
    {([['Modèle 1 / Reels', 120, 0], ['Modèle 1 / Stories', 60, 4], ['Modèle 2 / Reels', 90, 7]] as const).map(([f, n, p], i) => (
      <div key={i} className="lp-fold" style={vars({ '--i': i })}>
        <span className="lp-fold-imgs">{[0, 1, 2].map(k => <img key={k} src={pic(p + k * 3)} alt="" loading="lazy" />)}</span>
        <span className="lp-fold-n"><Ico d={P.folder} s={13} /><span>{f}</span></span><small data-no-tr>{n}</small>
      </div>
    ))}
  </div>
)
const VizStudio = () => (
  <div className="lp-vz lp-vz-studio">
    <div className="lp-src"><img src={pic(1)} alt="" loading="lazy" /><span>Source</span></div>
    <span className="lp-vz-arrow"><Ico d={P.arrow} s={18} /></span>
    <div className="lp-varis">
      {[0, 1, 2, 3, 4, 5].map(i => (
        <div key={i} className="lp-vari" style={vars({ '--i': i })}>
          <img src={pic(1)} alt="" loading="lazy" style={{ filter: `brightness(${0.86 + (i % 3) * 0.08}) saturate(${0.9 + (i % 2) * 0.25}) hue-rotate(${(i - 2) * 4}deg)`, transform: `scale(${1.05 + (i % 3) * 0.06}) translate(${(i % 2 ? 1 : -1) * 3}%, ${(i % 3 - 1) * 2}%)${i % 4 === 1 ? ' scaleX(-1)' : ''}` }} />
        </div>
      ))}
    </div>
  </div>
)
const VizCaptions = () => (
  <div className="lp-vz lp-vz-cap">
    {([['fr', 'Petite journée parfaite, qui vient avec moi demain ?'], ['us', 'ok but who’s taking me to get coffee'], ['de', 'Wer kommt morgen mit an den See?']] as const).map(([c, t], i) => (
      <span key={c} className="lp-cap" style={vars({ '--i': i })}><Flag c={c} /><span data-no-tr>{t}</span></span>
    ))}
  </div>
)
const VizGenjutsu = () => (
  <div className="lp-vz lp-vz-gj">
    <div className="lp-gj"><img src={pic(12)} alt="" loading="lazy" /><span>Reel viral</span></div>
    <span className="lp-gj-wave" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} style={vars({ '--i': i })} />)}</span>
    <div className="lp-gj"><img src={pic(6)} alt="" loading="lazy" /><span>Ta modèle</span></div>
  </div>
)
const VizLinks = () => (
  <div className="lp-vz lp-vz-links">
    <span className="lp-link-pill"><Ico d={P.link} s={13} sw={2.2} /><span data-no-tr>ton-domaine.fr/lea</span></span>
    <div className="lp-bars">{[38, 56, 44, 72, 60, 88, 70, 96, 82, 64, 90, 100].map((v, i) => <i key={i} style={vars({ height: `${v}%`, '--i': i })} />)}</div>
  </div>
)
const VizFlow = () => (
  <div className="lp-vz lp-vz-flow">
    {['Warm-up 20 min', 'Reel', 'Pause 2 h', 'Story avec lien'].map((b, i) => (
      <span key={b} style={{ display: 'contents' }}>
        {i > 0 && <span className="lp-flow-l" />}
        <span className="lp-flow-b" style={vars({ '--i': i })}><em className="lp-mono" data-no-tr>{String(i + 1).padStart(2, '0')}</em>{b}</span>
      </span>
    ))}
  </div>
)
type Tile = { k: string; tag?: string; title: ReactNode; text: string; viz: ReactNode; size: 'l' | 'm' }
const TILES: Tile[] = [
  { k: 'Banque', size: 'l', viz: <VizBank />, title: <>Tout ton contenu, <span>rangé par modèle.</span></>, text: 'Vidéos, photos et légendes dans des dossiers et sous-dossiers. La Banque sert tous tes services : un média publié est marqué, une copie n’écrase jamais l’original.' },
  { k: 'Studio vidéo', tag: 'Gratuit', size: 'l', viz: <VizStudio />, title: <>Une vidéo, <span>des dizaines de copies uniques.</span></>, text: 'Remix, spoof, sous-titres automatiques, montage et téléchargeur Instagram. Chaque compte reçoit un fichier différent.' },
  { k: 'Descriptions par marché', size: 'm', viz: <VizCaptions />, title: <>Une légende <span>par compte.</span></>, text: 'Écrites par l’IA dans la langue du marché : France, USA, Allemagne. Jamais deux fois la même.' },
  { k: 'Automatisations', size: 'm', viz: <VizFlow />, title: <>Tes routines <span>en blocs.</span></>, text: 'Enchaîne warm-up, Reels, stories et pauses, puis lance la séquence sur tous tes comptes.' },
  { k: 'Genjutsu', tag: 'VIP', size: 'm', viz: <VizGenjutsu />, title: <>Le mouvement d’un Reel, <span>rejoué par ta modèle.</span></>, text: 'Choisis un Reel qui marche et une modèle : le rendu arrive rangé dans son dossier.' },
  { k: 'Liens', size: 'm', viz: <VizLinks />, title: <>Chaque clic <span>compté.</span></>, text: 'Un lien suivi par compte : tu sais quel compte amène des visites.' },
]

function VoiceNote() {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [pct, setPct] = useState(0)
  const [time, setTime] = useState('0:00')
  const fmt = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`
  const toggle = () => { const a = audio.current; if (!a) return; if (a.paused) a.play().then(() => setPlaying(true)).catch(() => {}); else { a.pause(); setPlaying(false) } }
  return (
    <figure className="lp-rev lp-voice lp-rv">
      <button type="button" className="lp-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Écouter le message vocal'}><Ico d={playing ? P.pause : P.play} s={16} /></button>
      <span className="lp-voice-in">
        <span className="lp-wave" aria-hidden="true">{Array.from({ length: 40 }, (_, i) => { const seed = Math.abs(Math.sin(i * 2.7) * Math.cos(i * 0.9)); return <i key={i} className={i / 40 <= pct && pct > 0 ? 'p' : ''} style={{ height: (22 + seed * 70) + '%' }} /> })}</span>
        <span className="lp-voice-m"><b>Message vocal d’un client</b><span className="lp-mono" data-no-tr>{time}</span><span data-no-tr>Telegram</span></span>
      </span>
      <audio ref={audio} src="/avis/avis-vocal.ogg" preload="metadata" style={{ display: 'none' }}
        onTimeUpdate={e => { const a = e.currentTarget; if (!a.duration || !isFinite(a.duration)) return; setPct(a.currentTime / a.duration); setTime(`${fmt(a.currentTime)} / ${fmt(a.duration)}`) }}
        onEnded={() => { setPlaying(false); setPct(0); setTime('0:00') }} />
    </figure>
  )
}

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="lp-sec">
      <div className="lp-wrap lp-faq-grid">
        <Head kicker="FAQ" l1="Questions" l2="fréquentes." sub={<>Une autre question ? <a href={TG_URL} target="_blank" rel="noreferrer" className="lp-ul">Écris-nous sur Telegram</a>.</>} />
        <div className="lp-faq">
          {QA.map(([q, a], i) => {
            const on = open === i
            return (
              <div key={q} className={'lp-qa lp-rv' + (on ? ' lp-on' : '')} style={dl(i * 40)}>
                <button type="button" onClick={() => setOpen(on ? null : i)} aria-expanded={on}>{q}<span className="lp-qa-ic"><Ico d={P.plus} s={16} /></span></button>
                <div className="lp-qa-a"><div><p>{a}</p></div></div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────
export function SiteLanding({ onStudio }: { onStudio: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const countRef = useRef<HTMLElement>(null)
  const [menu, setMenu] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const scrolledRef = useRef(false)

  // Révélation au défilement + progression des scènes : tout part du conteneur de défilement de la landing.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const els = Array.from(root.querySelectorAll<HTMLElement>('.lp-rv'))
    let io: IntersectionObserver | null = null
    if (typeof IntersectionObserver === 'undefined') els.forEach(el => el.classList.add('lp-in'))
    else {
      io = new IntersectionObserver(entries => {
        for (const en of entries) if (en.isIntersecting) { en.target.classList.add('lp-in'); io?.unobserve(en.target) }
      }, { root, rootMargin: '0px 0px -7% 0px', threshold: 0.01 })
      els.forEach(el => io?.observe(el))
    }
    const pins = Array.from(root.querySelectorAll<HTMLElement>('[data-pin]'))
    const pars = Array.from(root.querySelectorAll<HTMLElement>('[data-par]'))
    let raf = 0, lastN = -1
    const frame = () => {
      raf = 0
      const vh = root.clientHeight, top = root.scrollTop, rt = root.getBoundingClientRect().top
      for (const el of pins) {   // scène épinglée : 0 quand elle se colle, 1 quand elle se décolle
        const y = el.getBoundingClientRect().top - rt + top
        const p = Math.min(1, Math.max(0, (top - y) / Math.max(1, el.offsetHeight - vh)))
        el.style.setProperty('--p', p.toFixed(4))
        if (countRef.current && el.contains(countRef.current)) { const n = Math.round(Math.min(1, Math.max(0, (p - 0.12) / 0.7)) * 100); if (n !== lastN) { lastN = n; countRef.current.textContent = String(n) } }
      }
      for (const el of pars) {   // élément qui traverse l'écran : 0 quand il entre par le bas, 1 quand il sort par le haut
        const r = el.getBoundingClientRect()
        el.style.setProperty('--p', Math.min(1, Math.max(0, (vh - (r.top - rt)) / (vh + r.height))).toFixed(4))
      }
      const s = top > 12
      if (s !== scrolledRef.current) { scrolledRef.current = s; setScrolled(s) }
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(frame) }
    root.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    frame()
    return () => { io?.disconnect(); root.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf) }
  }, [])

  useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu])

  // Halo qui suit la souris sur les cartes « lp-spot ».
  const onMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>('.lp-spot')
    if (!c) return
    const r = c.getBoundingClientRect()
    c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`)
  }
  // Ancres internes : défilement doux DANS le conteneur (pas de changement d'URL).
  const onRootClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const a = (e.target as HTMLElement).closest('a')
    const href = a?.getAttribute('href') ?? ''
    if (!href.startsWith('#')) return
    e.preventDefault()
    setMenu(false)
    const root = rootRef.current
    if (!root) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth'
    const el = href.length > 1 ? document.getElementById(href.slice(1)) : null
    if (!el || href === '#top') root.scrollTo({ top: 0, behavior })
    else el.scrollIntoView({ behavior, block: 'start' })
  }

  const cta = (
    <div className="lp-ctas">
      <button type="button" className="lp-btn lp-btn-w lp-btn-lg" onClick={onStudio}>Créer mon compte<Ico d={P.arrow} s={17} /></button>
      <a href={WIN_URL} className="lp-btn lp-btn-o lp-btn-lg"><Ico d={P.download} s={16} />Télécharger pour Windows</a>
    </div>
  )

  return (
    <div ref={rootRef} className="lp-root" onClick={onRootClick} onMouseMove={onMove}>
      <style>{CSS}</style>

      {/* MENU FLOTTANT */}
      <header className={'lp-nav' + (scrolled || menu ? ' lp-scrolled' : '')}>
        <div className="lp-nav-in">
          <a href="#top" aria-label="ScaleFlow"><Brand /></a>
          <nav className="lp-nav-links" aria-label="Navigation principale">
            {NAV.map(([href, label, c]) => <a key={href} href={href}><i style={{ background: c }} />{label}</a>)}
          </nav>
          <div className="lp-nav-cta">
            <button type="button" className="lp-btn lp-btn-g lp-btn-sm lp-nav-login" onClick={onStudio}>Connexion</button>
            <button type="button" className="lp-btn lp-btn-w lp-btn-sm" onClick={onStudio}>Commencer<Ico d={P.arrow} s={14} /></button>
            <button type="button" className="lp-burger" aria-label={menu ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menu} aria-controls="lp-menu" onClick={() => setMenu(m => !m)}><Ico d={menu ? P.close : P.menu} s={18} /></button>
          </div>
        </div>
        <div id="lp-menu" className={'lp-menu' + (menu ? ' lp-open' : '')}>
          {NAV.map(([href, label]) => <a key={href} href={href} tabIndex={menu ? 0 : -1}>{label}<Ico d={P.arrow} s={15} /></a>)}
          <button type="button" className="lp-btn lp-btn-w" tabIndex={menu ? 0 : -1} onClick={() => { setMenu(false); onStudio() }}>Commencer</button>
        </div>
      </header>

      <main>
        {/* HERO */}
        <section id="top" className="lp-hero">
          <div className="lp-hero-bg" aria-hidden="true"><span className="lp-grid" /><span className="lp-beam" /><span className="lp-orb lp-orb1" /><span className="lp-orb lp-orb2" /><span className="lp-noise" /></div>
          <div className="lp-wrap lp-hero-in">
            <span className="lp-kick lp-up" style={dl(60)}><i className="lp-dot" />Le poste de pilotage des agences Instagram, TikTok et Facebook</span>
            <h1 className="lp-h1">
              <span className="lp-line"><span style={dl(140)}>Toute ton agence.</span></span>
              <span className="lp-line"><span className="lp-grad" style={dl(260)}>Un seul écran.</span></span>
            </h1>
            <p className="lp-sub lp-up" style={dl(420)}>Téléphones cloud, vrais iPhones, contenu, veille et suivi des comptes. Ce que ton équipe fait à la main part d’ici, même ordinateur éteint.</p>
            <div className="lp-up" style={dl(520)}>{cta}</div>
            <div className="lp-with lp-up" style={dl(620)}>
              <span className="lp-with-l">Pilote</span>
              <span className="lp-with-c"><SpaceMark k="geelark" size={20} on /><span data-no-tr>GeeLark</span></span>
              <span className="lp-with-c"><SpaceMark k="iremotech" size={20} on /><span data-no-tr>iRemoTech</span></span>
              {['Instagram', 'TikTok', 'Threads', 'Facebook'].map(x => <span key={x} className="lp-with-c lp-with-t" data-no-tr>{x}</span>)}
            </div>
          </div>
          <div className="lp-shot-wrap" data-par><AppShot /></div>
        </section>

        {/* BANDEAU DÉFILANT */}
        <div className="lp-marq" aria-hidden="true">
          {[0, 1].map(k => (
            <div key={k} className={'lp-marq-row' + (k ? ' rev' : '')}>
              {[0, 1].map(j => <span key={j}>{(k ? [...WORDS].reverse() : WORDS).map(w => <em key={w}>{w}<i>✦</i></em>)}</span>)}
            </div>
          ))}
        </div>

        <Hundred countRef={countRef} />

        {/* SERVICES */}
        <section id="services" className="lp-sec">
          <div className="lp-wrap">
            <Head kicker="Services" l1="Tes téléphones." l2="Tous, au même endroit." sub="Android dans le cloud ou vrais iPhones sur une étagère : un espace par service, les mêmes vidéos, la même équipe." />
            <div className="lp-svcs">
              <article className="lp-svc lp-spot lp-rv" style={vars({ '--tone': '139,92,246' })}>
                <img className="lp-svc-img" src="/site/gl-phones.webp" alt="" loading="lazy" decoding="async" />
                <div className="lp-svc-in">
                  <span className="lp-svc-h"><SpaceMark k="geelark" size={40} on /><span><b data-no-tr>GeeLark</b><small>Téléphones cloud Android</small></span></span>
                  <ul>{['Reels, stories avec lien, TikTok et Threads en masse', 'Warm-up, bio, photo et pseudo modifiés en série', 'Automatisations en blocs', 'Programmé : ça part ordinateur éteint'].map(x => <li key={x}><Ico d={P.check} s={12} sw={3} />{x}</li>)}</ul>
                </div>
              </article>
              <article className="lp-svc lp-spot lp-rv" style={{ ...dl(90), ...vars({ '--tone': '233,196,106' }) }}>
                <img className="lp-svc-img" src="/site/irt-home.webp" alt="" loading="lazy" decoding="async" />
                <div className="lp-svc-in">
                  <span className="lp-svc-h"><SpaceMark k="iremotech" size={40} on /><span><b data-no-tr>iRemoTech</b><small>Vrais iPhones</small></span><em className="lp-hot">🔥 Tendance</em></span>
                  <ul>{['Reels, carrousels et stories avec lien, pilotés à l’écran', 'Création, setup et warm-up des comptes', 'Sessions sur serveur et routines quotidiennes', 'Alerte dès qu’un iPhone est hors ligne'].map(x => <li key={x}><Ico d={P.check} s={12} sw={3} />{x}</li>)}</ul>
                  <span className="lp-svc-note">Ouvert sur demande</span>
                </div>
              </article>
              <article className="lp-svc lp-svc-s lp-spot lp-rv" style={vars({ '--tone': '34,211,238' })}>
                <div className="lp-svc-in">
                  <span className="lp-svc-h"><SpaceMark k="cloud" size={36} on /><span><b data-no-tr>ScaleFlow Cloud</b><small>Nos appareils, notre agent</small></span><em className="lp-tagc">Bêta</em></span>
                  <p>Des téléphones hébergés par ScaleFlow, pilotés par notre agent natif.</p>
                </div>
              </article>
              <article className="lp-svc lp-svc-s lp-spot lp-rv" style={{ ...dl(90), ...vars({ '--tone': '59,130,246' }) }}>
                <div className="lp-svc-in">
                  <span className="lp-svc-h"><span className="lp-fbm"><Ico d={P.fb} s={17} /></span><span><b>Reels Facebook</b><small>Par l’API officielle de Meta</small></span><em className="lp-tagc">API</em></span>
                  <p>Toutes tes Pages en même temps, sans téléphone, avec un commentaire automatique sous le Reel.</p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* LANCEMENT EN DIRECT */}
        <section className="lp-sec">
          <div className="lp-wrap lp-duo">
            <div>
              <Head kicker="En direct" l1="Lance." l2="Regarde. C’est posté." sub="Tu choisis tes comptes et ta vidéo. ScaleFlow démarre les téléphones, publie et te montre chaque compte en direct." />
              <Ticks items={['Chaque téléphone se libère dès que son post est parti', 'Un rafraîchissement ? Le lancement reprend où il en était', 'Historique complet et relance des échecs en un clic', 'Crédits remboursés sur les comptes en échec']} />
            </div>
            <div className="lp-rv" style={dl(100)}><LiveRun /></div>
          </div>
        </section>

        {/* SUIVI DES COMPTES */}
        <section id="crm" className="lp-sec lp-sec-glow" style={vars({ '--tone': '233,196,106' })}>
          <div className="lp-wrap lp-duo lp-duo-r">
            <div className="lp-rv" style={dl(100)}><CrmMock /></div>
            <div>
              <Head tone="#E9C46A" kicker="Suivi des comptes" l1="300 comptes." l2="Zéro tableur." sub="Une ligne par compte et, chaque matin, la liste de ce qu’il y a à faire. Pensé pour les managers qui gèrent des équipes." />
              <Ticks items={['État, Reels du jour, vues 24 h et meilleur Reel de chaque compte', 'Segments : à poster, en chute, winners, problèmes', 'Fiche compte : ses Reels en images, ses automatisations, ta note', 'Statut Instagram relu chaque matin, les comptes signalés remontent', 'Winners 10 k, 50 k et 100 k sur 30 jours, rapport par marché à copier']} />
            </div>
          </div>
        </section>

        {/* SERVEUR */}
        <section className="lp-sec">
          <div className="lp-wrap lp-duo">
            <div>
              <Head tone="#22D3EE" kicker="Serveur" l1="Ordinateur éteint." l2="Ça tourne." sub="Programme une session, ou une routine qui se répète tous les jours. Le serveur s’en occupe et te dit ce qui s’est passé." />
              <Ticks items={['Heures à l’heure de Paris, pour toute l’équipe', 'Routines : « tous les jours à 14 h », sur tous les comptes du moment', 'Scan quotidien des comptes, des stats et du statut Instagram', 'Session interrompue : reprise sans jamais publier deux fois', 'Un fichier manque ? Remplacé par un autre du même dossier']} />
            </div>
            <div className="lp-rv" style={dl(100)}><ServerMock /></div>
          </div>
        </section>

        {/* VEILLE */}
        <section id="veille" className="lp-sec lp-sec-glow" style={vars({ '--tone': '236,72,153' })}>
          <div className="lp-wrap">
            <div className="lp-veille-h">
              <span className="lp-rv"><SpaceMark k="veille" size={64} on /></span>
              <Head tone="#F472B6" kicker="Veille de contenu" l1="Ce qui explose." l2="Avant tout le monde." sub="Les Reels des comptes que tu suis, relevés chaque jour, classés par ce qu’ils font de plus que d’habitude." />
            </div>
            <VeilleMock />
            <div className="lp-four">
              {[['À la une', 'Les plus chauds du jour, les comptes en forme, tes favoris.'], ['Explorer', 'Reels, photos et favoris. Recherche par mot, #hashtag ou @compte.'], ['Tendances', 'Créneaux, durées et hashtags qui marchent, marchés comparés.'], ['Comptes', 'Le classement de tous les comptes suivis, triable par pays.']].map(([t, d], i) => (
                <div key={t} className="lp-four-c lp-rv" style={dl(i * 70)}><em className="lp-mono" data-no-tr>{String(i + 1).padStart(2, '0')}</em><b>{t}</b><p>{d}</p></div>
              ))}
            </div>
          </div>
        </section>

        {/* CONTENU */}
        <section id="contenu" className="lp-sec">
          <div className="lp-wrap">
            <Head tone="#22D3EE" kicker="Contenu" l1="Une banque." l2="Pour tous tes services." sub="Le contenu ne dépend d’aucun téléphone : tu le ranges une fois, tu le publies partout." />
            <div className="lp-bento">
              {TILES.map((f, i) => (
                <article key={f.k} className={'lp-tile2 lp-spot lp-rv lp-tile2-' + f.size} style={dl((i % 3) * 80)}>
                  <div className="lp-tile2-viz">{f.viz}</div>
                  <div className="lp-tile2-txt">
                    <span className="lp-kick"><i className="lp-dot" />{f.k}{f.tag && <em className="lp-tagc">{f.tag}</em>}</span>
                    <h3>{f.title}</h3>
                    <p>{f.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ÉQUIPE */}
        <section className="lp-sec lp-sec-tight">
          <div className="lp-wrap">
            <Head center kicker="Agence" l1="Fait pour" l2="les équipes." />
            <div className="lp-team">
              {([[P.users, 'Rôles et permissions', 'Propriétaire, admin, membre, lecteur : chacun voit et fait ce que tu décides.'], [P.layers, 'Un espace par service', 'GeeLark, iRemoTech, Veille : leurs chiffres ne se mélangent jamais.'], [P.coins, 'Crédits partagés', 'Débités au lancement, remboursés sur chaque compte en échec.'], [P.globe, 'Windows et navigateur', 'La même app sur ton PC ou en ligne, en français et en anglais.']] as const).map(([ic, t, d], i) => (
                <div key={t} className="lp-team-c lp-spot lp-rv" style={dl(i * 70)}><span><Ico d={ic} s={18} /></span><b>{t}</b><p>{d}</p></div>
              ))}
            </div>
          </div>
        </section>

        {/* AVIS */}
        <section id="reviews" className="lp-sec">
          <div className="lp-wrap">
            <Head center kicker="Ils l’utilisent" l1="Ils font tourner" l2="ScaleFlow." sub="Les messages reçus, tels quels. Rien de réécrit." />
            <div className="lp-revs">
              {REVIEWS.map((r, i) => (
                <figure key={r.name} className="lp-rev lp-rv" style={dl((i % 3) * 70)}>
                  <img src={r.src} alt={r.alt} loading="lazy" decoding="async" />
                  <figcaption><span className="lp-stars">{[0, 1, 2, 3, 4].map(k => <Ico key={k} d={P.star} s={12} />)}</span><b data-no-tr>{r.name}</b><span><span data-no-tr>Telegram · </span>{r.date}</span></figcaption>
                </figure>
              ))}
              <VoiceNote />
            </div>
          </div>
        </section>

        {/* TARIFS */}
        <section id="pricing" className="lp-sec">
          <div className="lp-wrap">
            <Head center kicker="Tarifs" l1="Choisis" l2="ta puissance." sub="Toutes les fonctionnalités dans chaque offre. Plus de crédits, de téléphones et d’espace quand tu grandis." />
            <div className="lp-plans">
              {PLANS.map((p, i) => (
                <div key={p.name} className={'lp-plan lp-spot lp-rv' + (p.best ? ' lp-best' : '')} style={dl(i * 90)}>
                  <div className="lp-plan-top"><span className="lp-plan-name">{p.name}</span>{p.best && <span className="lp-tagc lp-tagc-on">Le plus choisi</span>}</div>
                  <div className="lp-price"><b data-no-tr>{p.price}$</b><span>/ mois</span></div>
                  <p className="lp-plan-tag">{p.tag}</p>
                  <div className="lp-plan-cr"><b className="lp-mono" data-no-tr>{p.credits}</b><span>crédits / mois</span></div>
                  <button type="button" className={'lp-btn ' + (p.best ? 'lp-btn-w' : 'lp-btn-o')} onClick={onStudio}>Choisir {p.name}<Ico d={P.arrow} s={16} /></button>
                  <ul>{p.items.map(x => <li key={x}><span><Ico d={P.check} s={11} sw={3} /></span>{x}</li>)}</ul>
                </div>
              ))}
            </div>
            <div className="lp-costs lp-rv">
              {COSTS.map(([l, v, s]) => (
                <div key={l}><span className="lp-costs-k">{l}</span><b className={v === '0' ? 'lp-free' : ''}>{v === '0' ? 'Gratuit' : v}</b><span>{s}</span></div>
              ))}
            </div>
            <div className="lp-packs lp-rv">
              <span className="lp-packs-h">Besoin de plus ? <b>Recharges de crédits</b></span>
              {PACKS.map(([c, p]) => <span key={c} className="lp-pack" data-no-tr><b className="lp-mono">{c} cr</b><span>{p}$</span></span>)}
            </div>
          </div>
        </section>

        <Faq />

        {/* APPEL FINAL */}
        <section className="lp-final">
          <div className="lp-hero-bg" aria-hidden="true"><span className="lp-grid" /><span className="lp-orb lp-orb1" /><span className="lp-orb lp-orb2" /></div>
          <div className="lp-wrap lp-final-in lp-rv">
            <span className="lp-kick"><i className="lp-dot" />C’est le moment</span>
            <h2 className="lp-h1 lp-h1-final"><span className="lp-line"><span>Prêt à</span></span><span className="lp-line"><span className="lp-grad">scaler ?</span></span></h2>
            <p className="lp-sub">Relie tes téléphones, charge tes vidéos et lance ta première publication aujourd’hui.</p>
            {cta}
          </div>
        </section>
      </main>

      {/* PIED DE PAGE */}
      <footer className="lp-foot">
        <div className="lp-wrap">
          <div className="lp-foot-grid">
            <div className="lp-foot-brand">
              <Brand />
              <p>Le poste de pilotage des agences Instagram, TikTok et Facebook.</p>
            </div>
            {FOOT_COLS.map(col => (
              <nav key={col.h} className="lp-foot-col" aria-label={col.h}>
                <h3>{col.h}</h3>
                {col.links.map(([href, label]) => <a key={label} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">{label}</a>)}
              </nav>
            ))}
          </div>
          <div className="lp-foot-word" aria-hidden="true" data-no-tr>SCALEFLOW</div>
          <div className="lp-foot-bot">
            <span>© 2026 ScaleFlow. Tous droits réservés.</span>
            <span className="lp-fr">Conçu en France<Flag c="fr" /></span>
          </div>
        </div>
      </footer>
    </div>
  )
}

// ── Styles ───────────────────────────────────────────────────────────────────
const CSS = `
@property --lp-a{syntax:'<angle>';inherits:false;initial-value:0deg}
.lp-root{--bg:#060607;--s1:#0E0E10;--s2:#141416;--b:rgba(255,255,255,0.07);--b2:rgba(255,255,255,0.13);--t1:#F4F4F5;--t2:#A1A1AA;--t3:#8B8B94;--t4:#63636B;--v:#A78BFA;--v2:#C4B5FD;--pk:#F472B6;--grad:linear-gradient(100deg,#A78BFA 0%,#E879F9 45%,#F472B6 100%);--e:cubic-bezier(0.16,1,0.3,1);--tone:139,92,246;
  position:relative;height:100vh;height:100dvh;overflow-x:hidden;overflow-y:auto;overscroll-behavior-y:none;-webkit-overflow-scrolling:touch;background:var(--bg);color:var(--t1);font-size:15px;line-height:1.5;letter-spacing:-0.006em}
.lp-root *,.lp-root *::before,.lp-root *::after{box-sizing:border-box}
.lp-root h1,.lp-root h2,.lp-root h3,.lp-root p,.lp-root ul,.lp-root figure,.lp-root dl,.lp-root dd{margin:0;padding:0}
.lp-root ul{list-style:none}.lp-root a{color:inherit;text-decoration:none}.lp-root img{display:block;max-width:100%}.lp-root button{font:inherit}
.lp-root i,.lp-root em{font-style:normal}
.lp-wrap{width:100%;max-width:1220px;margin:0 auto;padding:0 24px}
.lp-mono{font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums}
.lp-faint{color:var(--t4)}.lp-dim{color:#5C5C66}
.lp-flag{width:18px;height:12px;border-radius:2px;box-shadow:0 0 0 1px rgba(255,255,255,.15);flex-shrink:0;display:inline-block}
.lp-ul{color:var(--v2);text-decoration:underline!important;text-underline-offset:3px}
.lp-brand{display:inline-flex;align-items:center;gap:10px;font-size:17px;font-weight:800;letter-spacing:-0.03em}
.lp-dot{width:7px;height:7px;border-radius:99px;background:rgb(var(--tone));box-shadow:0 0 0 4px rgba(var(--tone),.18);flex-shrink:0;animation:lpPulse 2s ease-in-out infinite}
.lp-kick{display:inline-flex;align-items:center;gap:10px;font-family:'JetBrains Mono',ui-monospace,monospace;font-size:11.5px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--t2)}
.lp-grad{background:var(--grad);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;padding:.26em .05em .1em;margin:-.26em -.05em -.1em}
/* boutons */
.lp-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:9px;height:44px;padding:0 18px;border-radius:99px;border:1px solid transparent;font-size:14px;font-weight:700;letter-spacing:-0.01em;cursor:pointer;white-space:nowrap;transition:transform .25s var(--e),background .2s ease,border-color .2s ease,box-shadow .3s ease}
.lp-btn:hover{transform:translateY(-2px)}.lp-btn:active{transform:translateY(0) scale(.98)}
.lp-btn-lg{height:54px;padding:0 26px;font-size:15.5px}.lp-btn-sm{height:38px;padding:0 15px;font-size:13.5px}
.lp-btn-w{background:#F4F4F5;color:#0A0A0B;box-shadow:0 10px 40px -12px rgba(244,244,245,.5)}.lp-btn-w:hover{background:#fff;box-shadow:0 16px 50px -12px rgba(196,181,253,.8)}
.lp-btn-o{background:rgba(255,255,255,.03);border-color:var(--b2);color:var(--t1)}.lp-btn-o:hover{border-color:rgba(167,139,250,.7);background:rgba(167,139,250,.08)}
.lp-btn-g{background:transparent;color:var(--t2)}.lp-btn-g:hover{color:var(--t1)}
.lp-ctas{display:flex;gap:12px;flex-wrap:wrap}
/* apparitions */
.lp-rv{opacity:0;transform:translateY(26px);filter:blur(6px);transition:opacity .8s var(--e) var(--d,0ms),transform .9s var(--e) var(--d,0ms),filter .8s ease var(--d,0ms)}
.lp-rv.lp-in{opacity:1;transform:none;filter:none}
.lp-up{opacity:0;animation:lpUp .9s var(--e) var(--d,0ms) forwards}
@keyframes lpUp{from{opacity:0;transform:translateY(22px);filter:blur(8px)}to{opacity:1;transform:none;filter:none}}
@keyframes lpPulse{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes lpSpin{to{transform:rotate(360deg)}}
.lp-spin{width:10px;height:10px;border-radius:99px;border:2px solid rgba(255,255,255,.3);border-top-color:#fff;animation:lpSpin .7s linear infinite;display:inline-block}
/* halo sous la souris */
.lp-spot{position:relative;isolation:isolate}
.lp-spot::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:3;opacity:0;transition:opacity .35s ease;background:radial-gradient(420px circle at var(--mx,50%) var(--my,0%),rgba(var(--tone),.16),transparent 62%)}
.lp-spot:hover::after{opacity:1}
/* menu flottant */
.lp-nav{position:sticky;top:0;z-index:50;height:0}
.lp-nav-in{position:relative;display:flex;align-items:center;justify-content:space-between;gap:16px;width:calc(100% - 32px);max-width:1240px;height:60px;margin:14px auto 0;padding:0 10px 0 18px;border-radius:99px;border:1px solid transparent;transition:background .35s ease,border-color .35s ease,box-shadow .35s ease,backdrop-filter .35s ease}
.lp-scrolled .lp-nav-in{background:rgba(10,10,12,.72);border-color:var(--b2);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 20px 60px -30px rgba(0,0,0,.9)}
.lp-nav-links{display:flex;gap:2px;padding:4px;border-radius:99px;background:rgba(255,255,255,.03);border:1px solid var(--b)}
.lp-nav-links a{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 14px;border-radius:99px;font-size:13px;font-weight:650;color:var(--t2);transition:color .2s ease,background .2s ease}
.lp-nav-links a i{width:6px;height:6px;border-radius:99px;opacity:.9}
.lp-nav-links a:hover{color:var(--t1);background:rgba(255,255,255,.06)}
.lp-nav-cta{display:flex;align-items:center;gap:6px}
.lp-burger{color:var(--t1);display:none;width:38px;height:38px;border-radius:99px;border:1px solid var(--b2);background:rgba(255,255,255,.04);align-items:center;justify-content:center;cursor:pointer}
.lp-menu{display:none}
/* hero */
.lp-hero{position:relative;padding:150px 0 0;overflow:hidden}
.lp-hero-bg{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.lp-grid{position:absolute;left:-50%;right:-50%;bottom:-10%;height:90%;background-image:linear-gradient(rgba(167,139,250,.16) 1px,transparent 1px),linear-gradient(90deg,rgba(167,139,250,.16) 1px,transparent 1px);background-size:72px 72px;transform:perspective(700px) rotateX(64deg);transform-origin:50% 0;mask-image:linear-gradient(180deg,transparent 0%,#000 30%,transparent 92%);-webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 30%,transparent 92%);animation:lpGrid 5s linear infinite}
@keyframes lpGrid{to{background-position:0 72px,0 0}}
.lp-beam{position:absolute;left:-20%;top:8%;width:80%;height:240px;transform:rotate(-14deg);background:linear-gradient(90deg,transparent,rgba(139,92,246,.5) 30%,rgba(232,121,249,.45) 55%,rgba(244,114,182,.35) 72%,transparent);filter:blur(60px);animation:lpBeam 9s ease-in-out infinite alternate}
@keyframes lpBeam{from{transform:translateX(-8%) rotate(-14deg);opacity:.75}to{transform:translateX(26%) rotate(-9deg);opacity:1}}
.lp-orb{position:absolute;border-radius:999px;filter:blur(90px);opacity:.5}
.lp-orb1{width:520px;height:520px;right:-140px;top:-120px;background:#6D28D9;animation:lpOrb 14s ease-in-out infinite alternate}
.lp-orb2{width:420px;height:420px;left:-160px;top:340px;background:#BE185D;opacity:.3;animation:lpOrb 18s ease-in-out infinite alternate-reverse}
@keyframes lpOrb{from{transform:translate(0,0) scale(1)}to{transform:translate(-60px,50px) scale(1.18)}}
.lp-noise{position:absolute;inset:0;opacity:.5;background-image:radial-gradient(rgba(255,255,255,.05) 1px,transparent 1px);background-size:3px 3px;mask-image:radial-gradient(ellipse at 50% 30%,#000,transparent 75%);-webkit-mask-image:radial-gradient(ellipse at 50% 30%,#000,transparent 75%)}
.lp-hero-in{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:26px}
.lp-h1{font-size:clamp(40px,7.5vw,118px);font-weight:900;line-height:.9;letter-spacing:-0.062em;text-transform:uppercase}
.lp-line{display:block;overflow:hidden;padding:.32em .04em .1em;margin-top:-.28em}
.lp-line>span{display:inline-block;transform:translateY(112%);animation:lpLine 1.1s var(--e) var(--d,0ms) forwards}
@keyframes lpLine{to{transform:none}}
.lp-sub{max-width:620px;font-size:clamp(16px,1.5vw,19px);line-height:1.55;color:var(--t2)}
.lp-hero-in .lp-ctas{justify-content:center}
.lp-with{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:6px}
.lp-with-l{font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--t4);margin-right:4px}
.lp-with-c{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 13px 0 8px;border-radius:99px;background:rgba(255,255,255,.035);border:1px solid var(--b);font-size:13px;font-weight:650;color:#D4D4D8}
.lp-with-t{padding:0 13px;color:var(--t2)}
/* aperçu de l'app : se redresse quand on défile */
.lp-shot-wrap{--t:clamp(0,calc(var(--p,0) * 2.6 - .28),1);position:relative;max-width:1180px;margin:70px auto 0;padding:0 20px;perspective:1700px}
.lp-shot{position:relative;border-radius:18px 18px 0 0;border:1px solid var(--b2);border-bottom:none;background:#09090B;overflow:hidden;transform-origin:50% 0;transform:rotateX(calc((1 - var(--t)) * 30deg)) scale(calc(.88 + var(--t) * .12));box-shadow:0 -30px 120px -30px rgba(139,92,246,.55),0 0 0 1px rgba(255,255,255,.03) inset;will-change:transform}
.lp-shot::after{content:'';position:absolute;left:0;right:0;bottom:0;height:42%;background:linear-gradient(180deg,transparent,var(--bg));pointer-events:none}
.lp-shot-bar{display:flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-bottom:1px solid var(--b);background:#0C0C0E}
.lp-shot-bar i{width:10px;height:10px;border-radius:99px;background:#2A2A2E}
.lp-shot-bar span{margin:0 auto;padding:4px 40px;border-radius:99px;background:#151517;font-size:11.5px;color:var(--t3);font-family:'JetBrains Mono',monospace}
.lp-shot-body{display:grid;grid-template-columns:56px 190px minmax(0,1fr);height:clamp(340px,44vw,560px)}
.lp-shot-rail{display:flex;flex-direction:column;align-items:center;gap:12px;padding-top:14px;border-right:1px solid var(--b);background:#070708}
.lp-shot-menu{display:flex;flex-direction:column;gap:3px;padding:14px 10px;border-right:1px solid var(--b)}
.lp-shot-menu b{padding:2px 8px 12px;font-size:14px;letter-spacing:-0.03em}
.lp-shot-menu span{height:30px;display:flex;align-items:center;padding:0 9px;border-radius:8px;font-size:12.5px;color:var(--t3)}
.lp-shot-menu span.on{background:#161618;color:var(--t1);font-weight:650}
.lp-shot-main{display:flex;flex-direction:column;gap:14px;padding:26px 26px 0;min-width:0;background:radial-gradient(70% 60% at 50% 0%,rgba(139,92,246,.2),transparent 70%)}
.lp-shot-hi{font-size:clamp(20px,2.6vw,34px);font-weight:850;letter-spacing:-0.045em;text-align:center}
.lp-shot-hi em{background:var(--grad);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.lp-shot-search{align-self:center;width:min(440px,90%);height:38px;display:flex;align-items:center;padding:0 16px;border-radius:12px;background:#111113;border:1px solid var(--b2);font-size:12.5px;color:var(--t4);white-space:nowrap;overflow:hidden}
.lp-shot-cards{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.lp-shot-card{position:relative;display:flex;flex-direction:column;gap:12px;min-height:120px;padding:14px;border-radius:14px;border:1px solid var(--b);background:#0E0E10;overflow:hidden}
.lp-shot-ct{display:flex;align-items:center;gap:8px;font-size:14px}
.lp-shot-ct i{padding:2px 7px;border-radius:99px;background:rgba(233,196,106,.14);border:1px solid rgba(233,196,106,.4);color:#F3DDA0;font-size:10px;font-weight:700}
.lp-shot-nums{display:flex;gap:18px}
.lp-shot-nums span{display:flex;flex-direction:column;font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--t3)}
.lp-shot-nums b{font-size:22px;font-weight:900;letter-spacing:-0.04em;color:var(--t1)}
.lp-shot-fan{position:absolute;right:26px;top:14px;width:52px;height:92px}
.lp-shot-fan img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:9px;border:2px solid #1A1A1D;transform:translateX(calc(var(--i) * 26px)) rotate(calc(var(--i) * 9deg)) translateY(calc(var(--i) * var(--i) * 6px))}
.lp-shot-tiles{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
.lp-shot-tiles img{width:100%;aspect-ratio:1/1.1;object-fit:cover;border-radius:10px;opacity:.85}
/* bandeau défilant */
.lp-marq{position:relative;padding:54px 0 30px;overflow:hidden;mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}
.lp-marq-row{display:flex;width:max-content;animation:lpMarq 46s linear infinite}
.lp-marq-row.rev{animation-direction:reverse;animation-duration:58s;margin-top:10px}
.lp-marq-row>span{display:flex;flex-shrink:0}
.lp-marq em{display:inline-flex;align-items:center;gap:22px;padding-right:22px;font-size:clamp(22px,3.2vw,44px);font-weight:900;letter-spacing:-0.045em;text-transform:uppercase;white-space:nowrap;color:transparent;-webkit-text-stroke:1px rgba(255,255,255,.22)}
.lp-marq-row.rev em{color:#1D1D21;-webkit-text-stroke:0}
.lp-marq em i{font-size:.5em;color:var(--v);-webkit-text-stroke:0}
@keyframes lpMarq{to{transform:translateX(-50%)}}
/* scène épinglée */
.lp-pin{position:relative;height:330vh}
.lp-pin-in{position:sticky;top:0;height:100vh;height:100dvh;display:flex;align-items:center;justify-content:center;overflow:hidden}
.lp-pin-in::before{content:'';position:absolute;inset:0;background:radial-gradient(60% 55% at 50% 50%,rgba(139,92,246,calc(.1 + var(--p,0) * .22)),transparent 70%)}
.lp-fly{position:absolute;inset:0}
.lp-card{--q:clamp(0,calc((var(--p,0) - var(--dd) * .9) * 2.4),1);--ok:clamp(0,calc((var(--p,0) - var(--dd) * .9 - .34) * 9),1);position:absolute;left:50%;top:50%;width:clamp(74px,9.6vw,142px);aspect-ratio:9/16;margin:calc(clamp(74px,9.6vw,142px) * -0.89) 0 0 calc(clamp(74px,9.6vw,142px) * -0.5);border-radius:14px;overflow:hidden;border:1px solid var(--b2);background:#111;opacity:var(--q);transform:translate(calc(var(--x) * var(--q) * 1vw),calc(var(--y) * var(--q) * 1vh)) rotate(calc(var(--r) * (1 - var(--q)) * 4deg + var(--r) * .5deg)) scale(calc(.25 + var(--q) * .75));box-shadow:0 30px 60px -30px rgba(0,0,0,.9);will-change:transform,opacity}
.lp-card img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.lp-card-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.45),transparent 30%,transparent 55%,rgba(0,0,0,.85))}
.lp-chip{position:absolute;left:7px;top:7px;display:inline-flex;align-items:center;gap:5px;height:20px;padding:0 7px;border-radius:99px;font-size:9.5px;font-weight:750;color:#fff;white-space:nowrap}
.lp-chip-run{background:rgba(10,10,11,.7);border:1px solid rgba(255,255,255,.18);opacity:calc(1 - var(--ok))}
.lp-chip-ok{background:#16A34A;opacity:var(--ok);transform:scale(calc(.8 + var(--ok) * .2))}
.lp-card-user{position:absolute;left:8px;right:6px;bottom:7px;font-size:10px;font-weight:700;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lp-pin-txt{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;text-align:center;gap:18px;padding:0 20px}
.lp-pin-txt::before{content:'';position:absolute;z-index:-1;inset:-12% -8%;background:radial-gradient(closest-side,rgba(6,6,7,.9),rgba(6,6,7,.55) 62%,transparent)}
.lp-mega{display:flex;flex-direction:column;font-size:clamp(40px,8.4vw,128px);font-weight:900;line-height:.9;letter-spacing:-0.062em;text-transform:uppercase}
.lp-mega-2{--g:clamp(0,calc(var(--p,0) * 3 - .5),1);opacity:calc(.16 + var(--g) * .84);filter:blur(calc((1 - var(--g)) * 10px));background:var(--grad);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;padding:.2em .04em .08em;margin-top:-.2em}
.lp-pin-txt p{max-width:440px;font-size:16px;color:var(--t2)}
.lp-count{display:flex;flex-direction:column;align-items:center;gap:10px;font-size:13px;color:var(--t2)}
.lp-count b{color:var(--t1);font-size:15px}
.lp-count-bar{width:min(320px,70vw);height:4px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}
.lp-count-bar i{display:block;height:100%;border-radius:99px;background:var(--grad);transform-origin:0 50%;transform:scaleX(clamp(0,calc((var(--p,0) - .12) / .7),1))}
/* sections */
.lp-sec{position:relative;padding:120px 0}
.lp-sec-tight{padding:70px 0}
.lp-sec-glow::before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(55% 46% at 50% 46%,rgba(var(--tone),.12),transparent 72%)}
.lp-head{display:flex;flex-direction:column;gap:18px;max-width:720px;margin-bottom:46px}
.lp-head .lp-dot,.lp-tile2 .lp-dot{background:var(--hc,#A78BFA);box-shadow:0 0 0 4px rgba(255,255,255,.07)}
.lp-head.lp-c{align-items:center;text-align:center;margin-left:auto;margin-right:auto}
.lp-h2{font-size:clamp(34px,5.6vw,78px);font-weight:900;line-height:1.06;letter-spacing:-0.055em;text-transform:uppercase}
.lp-head p{max-width:560px;font-size:16.5px;line-height:1.55;color:var(--t2)}
.lp-duo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:56px;align-items:center}
.lp-duo-r{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}
.lp-duo .lp-head{margin-bottom:26px}
.lp-duo .lp-h2{font-size:clamp(32px,4.3vw,60px)}
.lp-ticks{display:flex;flex-direction:column;gap:12px}
.lp-ticks li{display:flex;align-items:flex-start;gap:12px;font-size:15px;color:#D4D4D8}
.lp-ticks li>span{display:flex;align-items:center;justify-content:center;width:20px;height:20px;margin-top:1px;border-radius:99px;background:rgba(167,139,250,.16);color:var(--v2);flex-shrink:0}
/* services */
.lp-svcs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.lp-svc{position:relative;min-height:400px;border-radius:26px;border:1px solid var(--b);background:var(--s1);overflow:hidden;transition:transform .5s var(--e),border-color .3s ease,opacity .8s var(--e) var(--d,0ms),filter .8s ease var(--d,0ms)}
.lp-svc.lp-in:hover{transform:translateY(-5px);border-color:rgba(var(--tone),.55)}
.lp-svc-s{min-height:0}
.lp-svc-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.55;transition:transform 1.2s var(--e),opacity .4s ease}
.lp-svc:hover .lp-svc-img{transform:scale(1.06);opacity:.7}
.lp-svc-img+.lp-svc-in{background:linear-gradient(180deg,rgba(6,6,7,.25) 0%,rgba(6,6,7,.86) 52%,rgba(6,6,7,.97) 100%)}
.lp-svc-in{position:relative;z-index:2;display:flex;flex-direction:column;justify-content:flex-end;gap:18px;height:100%;padding:26px}
.lp-svc-h{display:flex;align-items:center;gap:14px}
.lp-svc-h>span:nth-child(2){display:flex;flex-direction:column;min-width:0}
.lp-svc-h b{font-size:24px;font-weight:850;letter-spacing:-0.04em;line-height:1.1}
.lp-svc-h small{font-size:13px;color:var(--t2)}
.lp-svc ul{display:flex;flex-direction:column;gap:9px}
.lp-svc li{display:flex;align-items:flex-start;gap:10px;font-size:14.5px;color:#D4D4D8}
.lp-svc li svg{margin-top:4px;color:rgb(var(--tone))}
.lp-svc p{font-size:14.5px;color:var(--t2);max-width:440px}
.lp-svc-note{align-self:flex-start;font-family:'JetBrains Mono',monospace;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--t3)}
.lp-hot,.lp-tagc{margin-left:auto;display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:99px;font-size:11px;font-weight:750;white-space:nowrap}
.lp-hot{background:rgba(251,146,60,.14);border:1px solid rgba(251,146,60,.5);color:#FDBA74}
.lp-tagc{background:rgba(255,255,255,.05);border:1px solid var(--b2);color:var(--t2);font-family:'JetBrains Mono',monospace;letter-spacing:.06em;text-transform:uppercase;font-size:10px}
.lp-kick .lp-tagc{margin-left:4px}
.lp-tagc-on{background:var(--grad);border:none;color:#fff}
.lp-fbm{display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:11px;background:rgba(59,130,246,.16);border:1px solid rgba(59,130,246,.45);color:#93C5FD;flex-shrink:0}
/* lancement en direct */
.lp-run,.lp-crm,.lp-srv{border-radius:24px;border:1px solid var(--b2);background:linear-gradient(180deg,#111113,#0B0B0D);padding:20px;overflow:hidden;box-shadow:0 40px 120px -50px rgba(var(--tone),.6)}
.lp-run-head,.lp-srv-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;font-size:13px}
.lp-run-head b{font-size:16px;color:var(--t1)}
.lp-live{display:inline-flex;align-items:center;gap:8px;font-weight:700}
.lp-live i{width:8px;height:8px;border-radius:99px;background:#4ADE80;box-shadow:0 0 0 4px rgba(74,222,128,.2);animation:lpPulse 1.5s ease-in-out infinite}
.lp-run-bar{height:4px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden;margin-bottom:14px}
.lp-run-bar i{display:block;height:100%;border-radius:99px;background:var(--grad);transition:width .4s ease}
.lp-run-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:7px}
.lp-tile{position:relative;aspect-ratio:9/14;border-radius:9px;overflow:hidden;background:#161618;transition:opacity .4s ease,transform .4s var(--e)}
.lp-tile img{width:100%;height:100%;object-fit:cover;transition:filter .4s ease}
.lp-tile-idle{opacity:.32}.lp-tile-idle img{filter:grayscale(1)}
.lp-tile-run{transform:scale(1.04);box-shadow:0 0 0 2px var(--v)}
.lp-tile-b{position:absolute;right:4px;top:4px;display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:99px;color:#fff}
.lp-tile-ok .lp-tile-b{background:#16A34A}.lp-tile-run .lp-tile-b{background:rgba(10,10,11,.75)}
.lp-run-log{display:flex;flex-direction:column;gap:5px;min-height:92px;margin-top:14px;padding-top:12px;border-top:1px solid var(--b);font-size:12px;color:var(--t2)}
.lp-run-log b{color:#4ADE80}
/* suivi des comptes */
.lp-crm{position:relative;padding:18px 16px 12px}
.lp-crm-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}
.lp-crm-top>b{margin-right:auto;font-size:16px;font-weight:800;letter-spacing:-0.03em}
.lp-pillc{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:99px;font-size:12px;font-weight:650;border:1px solid var(--b2);color:var(--t2)}
.lp-pillc b{color:var(--t1)}
.lp-pc-p{border-color:rgba(167,139,250,.5);background:rgba(167,139,250,.1)}.lp-pc-f{border-color:rgba(248,113,113,.5);background:rgba(248,113,113,.1)}.lp-pc-w{border-color:rgba(233,196,106,.5);background:rgba(233,196,106,.1)}
.lp-crm-h,.lp-crm-r{display:grid;grid-template-columns:minmax(0,1.6fr) .8fr .8fr 1fr minmax(0,1.3fr);align-items:center;gap:10px;padding:0 8px}
.lp-crm-h{padding-bottom:9px;border-bottom:1px solid var(--b);font-size:10px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--t4)}
.lp-crm-r{height:50px;border-bottom:1px solid rgba(255,255,255,.045);font-size:12.5px;color:#D4D4D8}
.lp-crm-r:last-of-type{border-bottom:none}
.lp-crm-acc{display:flex;align-items:center;gap:9px;min-width:0;font-weight:700;color:var(--t1)}
.lp-crm-acc i{width:28px;height:28px;border-radius:99px;background-size:cover;background-position:center;flex-shrink:0;box-shadow:0 0 0 2px #0E0E10,0 0 0 3.5px rgba(233,196,106,.6)}
.lp-crm-acc span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lp-tier{margin-left:7px;padding:1px 6px;border-radius:99px;font-size:9.5px;font-weight:800;font-family:inherit}
.lp-tier-10k{background:rgba(59,130,246,.18);color:#93C5FD}.lp-tier-50k{background:rgba(236,72,153,.18);color:#F9A8D4}.lp-tier-100k{background:rgba(233,196,106,.2);color:#F3DDA0}
.lp-st{justify-self:start;max-width:100%;padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lp-st-p{background:rgba(167,139,250,.15);color:var(--v2)}.lp-st-o{background:rgba(74,222,128,.12);color:#86EFAC}.lp-st-f{background:rgba(248,113,113,.14);color:#FCA5A5}.lp-st-n{background:rgba(34,211,238,.12);color:#67E8F9}
.lp-crm-scan{position:absolute;left:0;right:0;top:0;height:90px;pointer-events:none;background:linear-gradient(180deg,transparent,rgba(233,196,106,.07),transparent);animation:lpScan 5.5s ease-in-out infinite}
@keyframes lpScan{0%{transform:translateY(-90px)}100%{transform:translateY(520px)}}
/* serveur */
.lp-srv-track{position:relative;height:150px;margin:6px 0 16px;border-radius:14px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.045) 0 1px,transparent 1px calc(100% / 24)),#0A0A0C;border:1px solid var(--b);overflow:hidden}
.lp-srv-h{position:absolute;bottom:6px;transform:translateX(4px);font-size:9.5px;color:var(--t4)}
.lp-srv-b{position:absolute;top:calc(14px + var(--row) * 34px);min-width:fit-content;height:26px;display:flex;align-items:center;gap:7px;padding:0 9px;border-radius:8px;font-size:11px;font-weight:700;white-space:nowrap;color:#fff;background:color-mix(in srgb,var(--c) 22%,#0E0E10);border:1px solid color-mix(in srgb,var(--c) 55%,transparent);animation:lpBlock 12s linear infinite;animation-delay:calc(var(--at) * 12s - 12s)}
.lp-srv-b i{width:6px;height:6px;border-radius:99px;background:var(--c)}
@keyframes lpBlock{0%,3%{filter:brightness(1.9);transform:scale(1.04)}9%,100%{filter:none;transform:none}}
.lp-srv-now{position:absolute;top:0;bottom:0;left:0;width:2px;background:#22D3EE;box-shadow:0 0 18px 2px rgba(34,211,238,.8);animation:lpNow 12s linear infinite}
@keyframes lpNow{from{left:0}to{left:100%}}
.lp-srv-rows{display:flex;flex-direction:column;gap:7px}
.lp-srv-rows span{display:flex;align-items:center;gap:9px;height:36px;padding:0 12px;border-radius:10px;background:#101012;border:1px solid var(--b);font-size:12.5px;color:#D4D4D8}
.lp-srv-rows span svg{color:#4ADE80}
.lp-srv-rows em{margin-left:auto;font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--t4)}
.lp-srv-rows .lp-srv-alert{border-color:rgba(248,113,113,.4);background:rgba(248,113,113,.07);color:#FCA5A5}
.lp-srv-rows .lp-srv-alert svg{color:#F87171}
/* veille */
.lp-veille-h{display:flex;align-items:flex-start;gap:26px;flex-wrap:wrap}
.lp-veille-h>span{margin-top:6px;filter:drop-shadow(0 20px 40px rgba(236,72,153,.5));animation:lpFloat 6s ease-in-out infinite}
@keyframes lpFloat{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-10px) rotate(3deg)}}
.lp-vw{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:stretch}
.lp-wall{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-flow:dense;gap:12px}
.lp-reel{position:relative;aspect-ratio:9/16;border-radius:16px;overflow:hidden;border:1px solid var(--b);background:#111}
.lp-reel-big{grid-column:span 2;grid-row:span 2}
.lp-reel img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform 1s var(--e)}
.lp-reel:hover img{transform:scale(1.07)}
.lp-reel-rank{position:absolute;left:9px;top:9px;padding:3px 8px;border-radius:99px;background:#F4F4F5;color:#0A0A0B;font-size:10.5px;font-weight:800}
.lp-reel-x{position:absolute;right:9px;top:9px;padding:3px 9px;border-radius:99px;background:linear-gradient(135deg,#8B5CF6,#EC4899);font-size:11px;font-weight:800;color:#fff;box-shadow:0 6px 18px -6px rgba(236,72,153,.9)}
.lp-reel-v{position:absolute;left:11px;bottom:10px;display:flex;align-items:baseline;gap:6px;font-size:10px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#A1A1AA}
.lp-reel-v b{font-size:22px;letter-spacing:-0.05em;color:#fff}
.lp-reel-big .lp-reel-v b{font-size:clamp(34px,4.4vw,58px)}
.lp-vside{display:flex;flex-direction:column;gap:14px}
.lp-vcard{flex:1;display:flex;flex-direction:column;gap:12px;padding:20px;border-radius:20px;border:1px solid var(--b);background:var(--s1)}
.lp-vk{font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--t3)}
.lp-vbig{font-size:26px;font-weight:900;letter-spacing:-0.045em}
.lp-vbig em{background:linear-gradient(135deg,#8B5CF6,#EC4899);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.lp-heat{flex:1;display:grid;grid-template-columns:repeat(8,1fr);grid-auto-rows:1fr;gap:5px;min-height:170px}
.lp-heat i{border-radius:6px;background:rgba(244,114,182,calc(.06 + var(--v) * .7));animation:lpHeat 4s ease-in-out infinite;animation-delay:calc(var(--i) * -70ms)}
.lp-heat i.top{background:linear-gradient(135deg,#8B5CF6,#EC4899);box-shadow:0 6px 18px -6px rgba(236,72,153,.9)}
@keyframes lpHeat{0%,100%{opacity:1}50%{opacity:.55}}
.lp-mk{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.lp-mkc{display:flex;flex-direction:column;gap:4px;padding:14px;border-radius:16px;border:1px solid var(--b);background:var(--s1)}
.lp-mkc.lead{border-color:rgba(244,114,182,.5);background:linear-gradient(160deg,rgba(139,92,246,.16),rgba(236,72,153,.06) 60%,var(--s1))}
.lp-mkc span{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700}
.lp-mkc b{font-size:26px;font-weight:900;letter-spacing:-0.045em}
.lp-mkc small{font-size:11px;color:var(--t3)}
.lp-four{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;margin-top:16px;border-radius:20px;overflow:hidden;border:1px solid var(--b);background:var(--b)}
.lp-four-c{display:flex;flex-direction:column;gap:8px;padding:22px;background:var(--s1)}
.lp-four-c em{font-size:11px;color:var(--pk)}
.lp-four-c b{font-size:19px;font-weight:850;letter-spacing:-0.035em}
.lp-four-c p{font-size:13.5px;color:var(--t2)}
/* contenu */
.lp-bento{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px}
.lp-tile2{display:flex;flex-direction:column;border-radius:24px;border:1px solid var(--b);background:var(--s1);overflow:hidden;transition:transform .5s var(--e),border-color .3s ease,opacity .8s var(--e) var(--d,0ms),filter .8s ease var(--d,0ms)}
.lp-tile2.lp-in:hover{transform:translateY(-5px);border-color:rgba(167,139,250,.45)}
.lp-tile2-l{grid-column:span 3}.lp-tile2-m{grid-column:span 3}
.lp-tile2-viz{position:relative;height:230px;overflow:hidden;background:radial-gradient(90% 100% at 50% 0%,rgba(139,92,246,.14),transparent 70%),#0B0B0D;border-bottom:1px solid var(--b)}
.lp-tile2-txt{display:flex;flex-direction:column;gap:10px;padding:22px 24px 26px}
.lp-tile2-txt h3{font-size:clamp(20px,2.1vw,27px);font-weight:850;line-height:1.08;letter-spacing:-0.04em}
.lp-tile2-txt h3 span{color:#6F6F78}
.lp-tile2-txt p{font-size:14.5px;color:var(--t2)}
.lp-vz{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:14px;padding:22px}
.lp-fold{display:flex;flex-direction:column;gap:8px;width:30%;padding:10px;border-radius:14px;background:#131315;border:1px solid var(--b2);animation:lpBob 5s ease-in-out infinite;animation-delay:calc(var(--i) * -1.2s)}
@keyframes lpBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.lp-fold-imgs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.lp-fold-imgs img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:6px}
.lp-fold-n{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;color:#D4D4D8;white-space:nowrap;overflow:hidden}
.lp-fold small{font-family:'JetBrains Mono',monospace;font-size:10.5px;color:var(--t4)}
.lp-src,.lp-gj{position:relative;height:160px;aspect-ratio:9/16;border-radius:12px;overflow:hidden;border:1px solid var(--b2);flex-shrink:0}
.lp-src img,.lp-gj img{width:100%;height:100%;object-fit:cover}
.lp-src span,.lp-gj span{position:absolute;left:6px;bottom:6px;padding:2px 7px;border-radius:99px;background:rgba(10,10,11,.75);font-size:9.5px;font-weight:700}
.lp-vz-arrow{color:var(--v);animation:lpNudge 1.6s ease-in-out infinite}
@keyframes lpNudge{0%,100%{transform:translateX(0)}50%{transform:translateX(6px)}}
.lp-varis{display:grid;grid-template-columns:repeat(3,56px);gap:7px}
.lp-vari{aspect-ratio:9/14;border-radius:8px;overflow:hidden;border:1px solid var(--b2);animation:lpPop 4.8s var(--e) infinite;animation-delay:calc(var(--i) * .25s)}
.lp-vari img{width:100%;height:100%;object-fit:cover}
@keyframes lpPop{0%{opacity:0;transform:scale(.7)}12%,82%{opacity:1;transform:none}100%{opacity:0;transform:scale(.95)}}
.lp-vz-cap{flex-direction:column;align-items:stretch;gap:9px;padding:26px 30px}
.lp-cap{display:flex;align-items:center;gap:10px;height:42px;padding:0 14px;border-radius:12px;background:#131315;border:1px solid var(--b2);font-size:13px;color:#D4D4D8;white-space:nowrap;overflow:hidden;animation:lpCap 6s ease-in-out infinite;animation-delay:calc(var(--i) * 2s)}
.lp-cap span{overflow:hidden;text-overflow:ellipsis}
@keyframes lpCap{0%,22%{border-color:rgba(167,139,250,.85);box-shadow:0 0 30px -8px rgba(139,92,246,.8);transform:translateX(6px)}34%,100%{border-color:var(--b2);box-shadow:none;transform:none}}
.lp-vz-flow{flex-wrap:nowrap;gap:0;padding:20px}
.lp-flow-b{display:flex;flex-direction:column;gap:5px;padding:11px 12px;border-radius:12px;background:#131315;border:1px solid var(--b2);font-size:12px;font-weight:700;white-space:nowrap;animation:lpStep 6s ease-in-out infinite;animation-delay:calc(var(--i) * 1.5s)}
.lp-flow-b em{font-size:10px;color:var(--v)}
.lp-flow-l{width:18px;height:1px;background:var(--b2);flex-shrink:0}
@keyframes lpStep{0%,20%{border-color:rgba(167,139,250,.9);box-shadow:0 0 30px -6px rgba(139,92,246,.8)}30%,100%{border-color:var(--b2);box-shadow:none}}
.lp-gj-wave{display:flex;align-items:center;gap:4px;height:60px}
.lp-gj-wave i{width:4px;border-radius:99px;background:var(--grad);animation:lpWave 1.2s ease-in-out infinite;animation-delay:calc(var(--i) * -.13s)}
@keyframes lpWave{0%,100%{height:10px;opacity:.5}50%{height:56px;opacity:1}}
.lp-vz-links{flex-direction:column;align-items:stretch;padding:22px 28px}
.lp-link-pill{align-self:flex-start;display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 12px;border-radius:99px;background:rgba(167,139,250,.12);border:1px solid rgba(167,139,250,.4);font-size:12px;font-weight:700;color:var(--v2)}
.lp-bars{flex:1;display:flex;align-items:flex-end;gap:6px}
.lp-bars i{flex:1;border-radius:5px 5px 0 0;background:linear-gradient(180deg,#A78BFA,rgba(167,139,250,.15));transform-origin:50% 100%;animation:lpBar 3.6s var(--e) infinite;animation-delay:calc(var(--i) * 90ms)}
@keyframes lpBar{0%{transform:scaleY(.1)}25%,80%{transform:none}100%{transform:scaleY(.1)}}
/* équipe */
.lp-team{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.lp-team-c{display:flex;flex-direction:column;gap:10px;padding:22px;border-radius:20px;border:1px solid var(--b);background:var(--s1)}
.lp-team-c>span{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:12px;background:rgba(167,139,250,.12);border:1px solid rgba(167,139,250,.35);color:var(--v2)}
.lp-team-c b{font-size:17px;font-weight:800;letter-spacing:-0.03em}
.lp-team-c p{font-size:13.5px;color:var(--t2)}
/* avis */
.lp-revs{columns:3;column-gap:16px}
.lp-rev{break-inside:avoid;margin-bottom:16px;border-radius:20px;border:1px solid var(--b);background:var(--s1);overflow:hidden}
.lp-rev img{width:100%}
.lp-rev figcaption{display:flex;align-items:center;gap:10px;padding:12px 16px;font-size:12.5px;color:var(--t3)}
.lp-rev figcaption b{color:var(--t1);font-size:13.5px}
.lp-rev figcaption>span:last-child{margin-left:auto}
.lp-stars{display:flex;gap:2px;color:#FBBF24}.lp-stars svg{fill:currentColor}
.lp-voice{display:flex;align-items:center;gap:14px;padding:18px}
.lp-play{display:flex;align-items:center;justify-content:center;width:46px;height:46px;border-radius:99px;border:none;background:var(--grad);color:#fff;cursor:pointer;flex-shrink:0}
.lp-voice-in{flex:1;display:flex;flex-direction:column;gap:10px;min-width:0}
.lp-wave{display:flex;align-items:center;gap:2px;height:34px}
.lp-wave i{flex:1;border-radius:99px;background:rgba(255,255,255,.16);min-width:2px}
.lp-wave i.p{background:var(--v)}
.lp-voice-m{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--t3);white-space:nowrap;min-width:0}
.lp-voice-m b{color:var(--t1);font-weight:650;overflow:hidden;text-overflow:ellipsis}
.lp-voice-m span:last-child{margin-left:auto}
/* tarifs */
.lp-plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:stretch}
.lp-plan{display:flex;flex-direction:column;gap:16px;padding:28px;border-radius:26px;border:1px solid var(--b);background:var(--s1)}
.lp-best{border-color:transparent;background:linear-gradient(var(--s1),var(--s1)) padding-box,conic-gradient(from var(--lp-a),#8B5CF6,#EC4899,#22D3EE,#8B5CF6) border-box;animation:lpAngle 6s linear infinite;box-shadow:0 40px 120px -50px rgba(139,92,246,.9)}
@keyframes lpAngle{to{--lp-a:360deg}}
.lp-plan-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.lp-plan-name{font-size:18px;font-weight:800;letter-spacing:-0.03em}
.lp-plan-top .lp-tagc{margin-left:0}
.lp-price{display:flex;align-items:baseline;gap:8px}
.lp-price b{font-size:52px;font-weight:900;letter-spacing:-0.055em;line-height:1}
.lp-price span{color:var(--t3);font-size:14px}
.lp-plan-tag{font-size:14px;color:var(--t2)}
.lp-plan-cr{display:flex;align-items:baseline;gap:8px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.035);border:1px solid var(--b)}
.lp-plan-cr b{font-size:18px}.lp-plan-cr span{font-size:12.5px;color:var(--t3)}
.lp-plan ul{display:flex;flex-direction:column;gap:10px;margin-top:4px}
.lp-plan li{display:flex;align-items:center;gap:10px;font-size:14px;color:#D4D4D8}
.lp-plan li span{display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:99px;background:rgba(167,139,250,.16);color:var(--v2);flex-shrink:0}
.lp-costs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;margin-top:16px;border-radius:20px;overflow:hidden;border:1px solid var(--b);background:var(--b)}
.lp-costs>div{display:flex;flex-direction:column;gap:6px;padding:20px 22px;background:var(--s1);font-size:12.5px;color:var(--t3)}
.lp-costs-k{font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}
.lp-costs b{font-size:30px;font-weight:900;letter-spacing:-0.045em;color:var(--t1);line-height:1}
.lp-costs b.lp-free{background:var(--grad);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.lp-packs{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px;padding:14px 18px;border-radius:18px;border:1px solid var(--b);background:var(--s1)}
.lp-packs-h{margin-right:auto;font-size:13.5px;color:var(--t2)}.lp-packs-h b{color:var(--t1)}
.lp-pack{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:99px;background:rgba(255,255,255,.04);border:1px solid var(--b);font-size:12.5px;color:var(--t3)}
.lp-pack b{color:var(--t1);font-size:12px}
/* FAQ */
.lp-faq-grid{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:50px;align-items:start}
.lp-faq{display:flex;flex-direction:column;gap:8px}
.lp-qa{border-radius:18px;border:1px solid var(--b);background:var(--s1);overflow:hidden;transition:border-color .25s ease,opacity .8s var(--e) var(--d,0ms),transform .9s var(--e) var(--d,0ms),filter .8s ease var(--d,0ms)}
.lp-qa.lp-on{border-color:rgba(167,139,250,.45)}
.lp-qa button{color:var(--t1);width:100%;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:18px 20px;border:none;background:transparent;text-align:left;font-size:16px;font-weight:700;letter-spacing:-0.02em;cursor:pointer}
.lp-qa-ic{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:99px;background:rgba(255,255,255,.05);flex-shrink:0;transition:transform .35s var(--e),background .25s ease}
.lp-on .lp-qa-ic{transform:rotate(45deg);background:rgba(167,139,250,.2)}
.lp-qa-a{display:grid;grid-template-rows:0fr;transition:grid-template-rows .4s var(--e)}
.lp-on .lp-qa-a{grid-template-rows:1fr}
.lp-qa-a>div{overflow:hidden}
.lp-qa-a p{padding:0 20px 20px;font-size:14.5px;line-height:1.6;color:var(--t2)}
/* appel final */
.lp-final{position:relative;padding:150px 0 130px;overflow:hidden;border-top:1px solid var(--b)}
.lp-final-in{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:24px}
.lp-final-in .lp-ctas{justify-content:center}
.lp-h1-final .lp-line>span{transform:none;animation:none}
/* pied de page */
.lp-foot{position:relative;padding:70px 0 34px;border-top:1px solid var(--b);overflow:hidden}
.lp-foot-grid{display:grid;grid-template-columns:1.4fr repeat(3,1fr);gap:30px}
.lp-foot-brand p{margin-top:14px;max-width:280px;font-size:14px;color:var(--t3)}
.lp-foot-col{display:flex;flex-direction:column;gap:10px}
.lp-foot-col h3{font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--t4);margin-bottom:4px}
.lp-foot-col a{font-size:14px;color:var(--t2);transition:color .2s ease}.lp-foot-col a:hover{color:var(--t1)}
.lp-foot-word{margin:50px 0 10px;font-size:clamp(46px,14.2vw,200px);font-weight:900;line-height:.8;letter-spacing:-0.07em;text-align:center;white-space:nowrap;background:linear-gradient(180deg,rgba(255,255,255,.13),rgba(255,255,255,0) 85%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;user-select:none}
.lp-foot-bot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:22px;border-top:1px solid var(--b);font-size:12.5px;color:var(--t4)}
.lp-fr{display:inline-flex;align-items:center;gap:8px}
/* écrans moyens et petits */
@media (max-width:1020px){
  .lp-nav-links{display:none}.lp-burger{display:flex}.lp-nav-login{display:none}
  .lp-menu{display:flex;flex-direction:column;gap:4px;width:calc(100% - 32px);max-width:1240px;margin:8px auto 0;padding:10px;border-radius:22px;background:rgba(10,10,12,.94);border:1px solid var(--b2);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);opacity:0;transform:translateY(-8px);pointer-events:none;transition:opacity .25s ease,transform .3s var(--e)}
  .lp-menu.lp-open{opacity:1;transform:none;pointer-events:auto}
  .lp-menu a{display:flex;align-items:center;justify-content:space-between;height:48px;padding:0 14px;border-radius:12px;font-size:16px;font-weight:700}
  .lp-menu a svg{color:var(--t4)}
  .lp-duo,.lp-duo-r,.lp-faq-grid,.lp-vw{grid-template-columns:minmax(0,1fr);gap:34px}
  .lp-duo-r>div:first-child{order:2}
  .lp-team,.lp-four,.lp-costs{grid-template-columns:repeat(2,minmax(0,1fr))}
  .lp-plans{grid-template-columns:minmax(0,1fr)}
  .lp-revs{columns:2}
  .lp-tile2-l,.lp-tile2-m{grid-column:span 6}
  .lp-shot-body{grid-template-columns:50px minmax(0,1fr)}.lp-shot-menu{display:none}
  .lp-foot-grid{grid-template-columns:1fr 1fr}
}
@media (max-width:680px){
  .lp-wrap{padding:0 18px}
  .lp-sec{padding:84px 0}
  .lp-hero{padding-top:124px}
  .lp-btn-lg{height:50px;padding:0 20px;font-size:14.5px}
  .lp-ctas{width:100%}.lp-ctas .lp-btn{flex:1 1 100%}
  .lp-svcs{grid-template-columns:minmax(0,1fr)}.lp-svc{min-height:360px}.lp-svc-s{min-height:0}
  .lp-shot-wrap{margin-top:48px;padding:0 12px}.lp-shot-cards{grid-template-columns:1fr}.lp-shot-card:nth-child(2){display:none}.lp-shot-tiles{grid-template-columns:repeat(3,1fr)}.lp-shot-main{padding:18px 14px 0}
  .lp-card{width:60px;margin:-53px 0 0 -30px;border-radius:10px;transform:translate(calc(var(--xm) * var(--q) * 1vw),calc(var(--ym) * var(--q) * 1vh)) rotate(calc(var(--r) * (1 - var(--q)) * 4deg + var(--r) * .4deg)) scale(calc(.25 + var(--q) * .75))}
  .lp-card .lp-chip{left:4px;top:4px;height:16px;padding:0 5px;font-size:8px}.lp-card-user{font-size:8.5px;left:5px;bottom:5px}
  .lp-pin-txt p{font-size:14px;max-width:300px}.lp-pin-txt{gap:12px}
  .lp-hero .lp-kick{justify-content:center;text-align:center;font-size:10.5px;line-height:1.6}.lp-hero .lp-kick .lp-dot{display:none}
  .lp-run-grid{grid-template-columns:repeat(6,1fr)}
  .lp-crm-h,.lp-crm-r{grid-template-columns:minmax(0,1.5fr) .7fr minmax(0,1.2fr)}
  .lp-crm-h span:nth-child(3),.lp-crm-h span:nth-child(4),.lp-crm-r>span:nth-child(3),.lp-crm-r>span:nth-child(4){display:none}
  .lp-wall{grid-template-columns:repeat(2,minmax(0,1fr))}
  .lp-team,.lp-four,.lp-costs{grid-template-columns:minmax(0,1fr)}
  .lp-revs{columns:1}
  .lp-varis{grid-template-columns:repeat(3,44px)}.lp-src,.lp-gj{height:130px}
  .lp-vz-flow{flex-wrap:wrap;gap:8px}.lp-flow-l{display:none}
  .lp-foot-grid{grid-template-columns:1fr}
  .lp-marq{padding:38px 0 16px}
}
@media (prefers-reduced-motion:reduce){
  .lp-root *,.lp-root *::before,.lp-root *::after{animation:none!important;transition:none!important}
  .lp-rv,.lp-up{opacity:1;transform:none;filter:none}.lp-line>span{transform:none}
  .lp-pin{height:auto}.lp-pin-in{position:relative;height:auto;padding:110px 0}
  .lp-card{--q:1;--ok:1}.lp-mega-2{--g:1}.lp-shot-wrap{--t:1}
}
`

export default SiteLanding
