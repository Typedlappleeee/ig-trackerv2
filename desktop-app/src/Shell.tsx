import { useState, useEffect, Fragment } from 'react'
import type { ReactNode } from 'react'
import { INFRAS, themeFor, type InfraKey, type Theme } from '@/lib/theme'
import { Icon, MONO, Skeleton } from '@/lib/ui'
import { LangSwitch, UpdateBanner, UpdateChip, WhatsNewBar } from '@/components/AppUpdate'
import { isReleased, releaseLabel } from '@/lib/releases'
import { fmtNumber } from '@/lib/data'
import { searchTools, visibleTools } from '@/lib/tools'
import { openTool } from '@/lib/openTool'
import { useRuns } from '@/lib/runStore'
import SpaceMark from '@/components/SpaceMark'
import { COMMON_SPACES } from '@/lib/spaces'

export type PageKey =
  | 'sfHome' | 'fbReels' | 'refs'
  | 'hub'
  | 'cloud' | 'phones' | 'proxies' | 'bank' | 'activity' | 'connections'
  | 'flows' | 'recipes' | 'publish' | 'automation' | 'warmup' | 'flowBuilder'
  | 'studio'
  | 'insights' | 'health'
  | 'blowParc' | 'blowContent' | 'blowTools' | 'blowAuto' | 'blowGenjutsu' | 'blowDuo'
  | 'irtHome' | 'irtSetup' | 'irtPhones' | 'irtIgAccounts' | 'irtPosting' | 'irtStory' | 'irtWarmup' | 'irtAccount' | 'irtComptes' | 'irtResultats' | 'irtServeur' | 'irtPresets'
  | 'scheduled' | 'links' | 'viral' | 'viralReels' | 'viralTrends' | 'viralMine' | 'explore' | 'pricing' | 'genjutsu'
  | 'admin'
  | 'settings'

const REFS_ICON = 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z'
const GENJUTSU_ICON = 'M15 4V2|M15 16v-2|M8 9h2|M20 9h2|M17.8 11.8L19 13|M15 9h.01|M17.8 6.2L19 5|M3 21l9-9|M12.2 6.2L11 5'
interface NavItem { k: PageKey; l: string; i: string; n?: number; soon?: string; out?: boolean; arg?: Record<string, unknown> }   // out = raccourci vers l'espace commun ; arg = onglet précis de la page
interface NavSection { g: string | null; items: NavItem[] }

const IC = {
  home: 'M3 11l9-8 9 8|M5 10v10h14V10|M10 20v-6h4v6',
  grid: 'M3 3h7v7H3z|M14 3h7v7h-7z|M14 14h7v7h-7z|M3 14h7v7H3z',
  bank: 'M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z',
  studio: 'm22 8-6 4 6 4V8Z|M14 6H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2Z',
  bolt: 'M13 2 3 14h9l-1 8 10-12h-9z',
  pulse: 'M2 12h4l3-9 6 18 3-9h4',
  link: 'M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1 1|M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1-1',
  chart: 'M3 3v18h18|M7 15l4-6 4 3 5-8',
  phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z|M12 18h.01',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  send: 'M22 2L11 13|M22 2l-7 20-4-9-9-4 20-7z',
}
/** Raccourcis vers l'espace commun, en bas du menu de chaque service (un clic = on change d'espace). */
const COMMON_SHORTCUTS: NavSection = { g: 'Commun', items: [
  { k: 'bank', l: 'Banque', i: IC.bank, out: true },
  { k: 'studio', l: 'Studio vidéo', i: IC.studio, out: true },
] }

function navFor(infra: InfraKey, phoneCount: number | null, videoCount: number | null): NavSection[] {
  // Espace COMMUN : l'accueil et tout ce qui sert à tous les services (demande du propriétaire, 02/12/2026).
  if (infra === 'scaleflow') {
    return [
      { g: null, items: [
        { k: 'sfHome', l: 'Accueil', i: IC.home },
        { k: 'explore', l: 'Tous les outils', i: IC.grid },
      ] },
      { g: 'Contenu', items: [
        { k: 'bank', l: 'Banque', i: IC.bank, n: videoCount ?? undefined },
        { k: 'refs', l: 'Références', i: REFS_ICON },
        { k: 'studio', l: 'Studio vidéo', i: IC.studio },
        { k: 'blowContent', l: 'Auto-contenu', i: IC.bolt },
      ] },
      // (la Veille n'est plus ici : elle a son espace dans la barre de gauche — demande du propriétaire, 02/12/2026)
      { g: 'Trafic', items: [
        { k: 'links', l: 'Liens', i: IC.link },
      ] },
      // Publication SANS téléphone, par l'API officielle : ne dépend d'aucun service (demande du propriétaire, 02/12/2026).
      { g: 'Publier par API', items: [
        { k: 'fbReels', l: 'Reels Facebook', i: 'M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z', soon: 'API' },
      ] },
      // L'agence : équipe, rôles, abonnement — au même endroit pour tous les services.
      { g: 'Agence', items: [
        { k: 'settings', l: 'Équipe et réglages', i: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M23 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75', arg: { tab: 'team' } },
        { k: 'pricing', l: 'Abonnement', i: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z' },
      ] },
    ]
  }
  // Veille de contenu : 4 rubriques à plat (« trop d'onglets », 02/12/2026) — Reels, photos et favoris sont dans Explorer.
  if (infra === 'veille') {
    return [
      { g: null, items: [
        { k: 'viral', l: 'À la une', i: IC.chart },
        { k: 'viralReels', l: 'Explorer', i: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M21 21l-4.3-4.3' },
        { k: 'viralTrends', l: 'Tendances', i: IC.pulse },
        { k: 'viralMine', l: 'Comptes', i: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M23 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75' },
      ] },
    ]
  }
  if (infra === 'iremotech') {
    return [
      { g: null, items: [
        { k: 'irtHome', l: 'Accueil', i: 'M3 11l9-8 9 8|M5 10v10h14V10' },
        { k: 'irtResultats', l: 'Suivi des comptes', i: 'M3 3v18h18|M7 15l4-4 3 3 5-6' },
        { k: 'irtServeur', l: 'Serveur', i: 'M4 5h16v6H4z|M4 13h16v6H4z|M8 8h.01|M8 16h.01' },
      ] },
      { g: 'Lancer', items: [
        { k: 'irtPosting', l: 'Posting', i: 'M12 2v4|M12 18v4|M4.9 4.9l2.8 2.8|M16.3 16.3l2.8 2.8|M2 12h4|M18 12h4|M4.9 19.1l2.8-2.8|M16.3 7.7l2.8-2.8' },
        { k: 'irtPresets', l: 'Presets', i: 'M4 6h16|M4 12h16|M4 18h10|M18 16l3 2-3 2z' },
        { k: 'irtSetup', l: 'Setup compte', i: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21v-1a6 6 0 0 1 6-6h4|M18 15l1.5 1.5L22 14' },
        { k: 'irtWarmup', l: 'Warm-up', i: 'M12 2s5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 1-3s0 2 2 2 1-4-2-6c3 1 4 4 4 4' },
        { k: 'irtAccount', l: 'Création de compte', i: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M19 8v6|M22 11h-6' },
      ] },
      { g: 'iPhones et comptes', items: [
        { k: 'irtPhones', l: 'Téléphones', i: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z|M11 18h2' },
        { k: 'irtIgAccounts', l: 'Comptes Instagram', i: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M23 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75' },
        { k: 'irtComptes', l: 'Comptes créés', i: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M19 8v6|M22 11h-6' },
      ] },
      COMMON_SHORTCUTS,
    ]
  }
  if (infra === 'blowsome') {
    return [
      { g: null, items: [{ k: 'hub', l: 'Dashboard', i: 'M12 2l2.4 7.4H22l-6 4.6 2.3 7.4-6.3-4.6L5.7 21l2.3-7.4-6-4.6h7.6z' }] },
      { g: 'Diffusion', items: [
        { k: 'publish', l: 'Posting', i: IC.send },
      ] },
      { g: 'Parc', items: [
        { k: 'blowParc', l: 'Phone Farm', i: IC.phone, n: phoneCount ?? undefined },
        { k: 'blowDuo', l: 'DuoPlus', i: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z|M9 3v18|M15 3v18', soon: 'Nouveau' },
      ] },
      COMMON_SHORTCUTS,
    ]
  }
  if (infra === 'cloud') {
    return [
      { g: null, items: [{ k: 'hub', l: 'Tableau de bord', i: IC.chart }] },
      { g: 'Pilotage', items: [
        { k: 'cloud', l: 'Mes appareils', i: IC.phone, n: phoneCount ?? undefined },
        { k: 'proxies', l: 'Proxies', i: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M2 12h20|M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20z' },
        { k: 'activity', l: 'Activité', i: IC.activity },
      ] },
      { g: 'Diffusion', items: [
        { k: 'recipes', l: 'Mes séquences', i: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|M9 15h6' },
      ] },
      COMMON_SHORTCUTS,
    ]
  }
  // GeeLark : seulement ce qui pilote les téléphones GeeLark (Banque, Studio, Veille, Liens sont dans l'espace commun).
  return [
    { g: null, items: [{ k: 'hub', l: 'Tableau de bord', i: IC.chart }] },
    { g: 'Pilotage', items: [
      { k: 'phones', l: 'Téléphones GeeLark', i: IC.phone, n: phoneCount ?? undefined },
      { k: 'activity', l: 'Activité', i: IC.activity },
    ] },
    {
      // « Automatisation » retirée ; « Programmé » liste les posts planifiés (GeeLark).
      g: 'Diffusion', items: [
        { k: 'publish', l: 'Publication', i: IC.send },
        { k: 'flowBuilder', l: 'Flow Builder', i: 'M5 3h4v4H5z|M15 17h4v4h-4z|M7 7v4a2 2 0 0 0 2 2h6a2 2 0 0 1 2 2v2', soon: isReleased('flowBuilder') ? undefined : releaseLabel('flowBuilder') },
        { k: 'scheduled', l: 'Programmé', i: 'M8 2v4M16 2v4|M3 10h18|M5 21h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z' },
        { k: 'warmup', l: 'Warmup', i: 'M12 2c0 6-5 8-5 13a5 5 0 0 0 10 0c0-5-5-7-5-13z' },
      ],
    },
    COMMON_SHORTCUTS,
  ]
}
/** Menu d'un espace pour ce compte (Genjutsu : accès Blowsome ; ancienne version et Admin : super-admin). */
export function spaceNav(infra: InfraKey, o: { phoneCount: number | null; videoCount: number | null; canBlowsome: boolean; isAdmin: boolean }): NavSection[] {
  const GENJUTSU_VIP: NavItem = { k: 'blowGenjutsu', l: 'Genjutsu ✦', i: GENJUTSU_ICON }
  const GENJUTSU_OLD: NavItem = { k: 'genjutsu', l: 'Genjutsu IA (ancien)', i: GENJUTSU_ICON }
  return [
    ...navFor(infra, o.phoneCount, o.videoCount).map(g => infra === 'scaleflow' && g.g === 'Contenu'
      ? { ...g, items: [...g.items, ...(o.canBlowsome || o.isAdmin ? [GENJUTSU_VIP] : []), ...(o.isAdmin ? [GENJUTSU_OLD] : [])] }
      : g),
    ...(o.isAdmin && infra === 'scaleflow' ? [{ g: 'Admin', items: [
      { k: 'admin' as PageKey, l: 'Orgas & licences', i: 'M15 7a2 2 0 0 1 2 2m4-2a6 6 0 0 1-7.7 5.7L10 16H8v2H6v2H2v-4l6.3-6.3A6 6 0 1 1 21 7z' },
    ] }] : []),
  ]
}

/** Menu d'un VA création (lib/teamRoles.ts) : la Banque et Genjutsu, rien d'autre. */
export function creatorNav(videoCount: number | null): NavSection[] {
  return [{ g: null, items: [
    { k: 'bank', l: 'Banque', i: IC.bank, n: videoCount ?? undefined },
    { k: 'refs', l: 'Références', i: REFS_ICON },
    { k: 'blowGenjutsu', l: 'Genjutsu ✦', i: GENJUTSU_ICON },
  ] }]
}

/** TÉLÉPHONE (demande du propriétaire, 03/12/2026 : « à mort utilisable sur tel ») : barre d'onglets en bas de l'écran,
 *  les 4 pages les plus utilisées de chaque espace + « Menu » (le tiroir). Libellés courts : 5 onglets sur 390 px. */
const MOBILE_TABS: Record<InfraKey, PageKey[]> = {
  scaleflow: ['sfHome', 'bank', 'studio', 'explore'],
  veille: ['viral', 'viralReels', 'viralTrends', 'viralMine'],
  iremotech: ['irtHome', 'irtResultats', 'irtPosting', 'irtServeur'],
  geelark: ['hub', 'publish', 'phones', 'activity'],
  cloud: ['hub', 'cloud', 'proxies', 'activity'],
  blowsome: ['hub', 'publish', 'blowParc', 'blowDuo'],
}
const MOBILE_LABEL: Partial<Record<PageKey, string>> = { irtResultats: 'Suivi', explore: 'Outils', hub: 'Accueil', phones: 'Téléphones', cloud: 'Appareils', studio: 'Studio' }

/** Nom de chaque page dans le fil d'Ariane (précédé du nom de l'espace). */
/** Vrai si `p` est une page de l'appli (liens `#/espace/page`, lib/pageLink.ts). */
export const isPageKey = (p: string): p is PageKey => Object.prototype.hasOwnProperty.call(TITLES, p)
const TITLES: Record<PageKey, string> = {
  sfHome: 'Accueil', fbReels: 'Reels Facebook (API)', refs: 'Références', hub: 'Tableau de bord', cloud: 'Mes appareils', phones: 'Téléphones', proxies: 'Proxies', bank: 'Banque', activity: 'Activité',
  connections: 'Connexions IG', flows: 'Automatisation', recipes: 'Mes séquences', publish: 'Publication', automation: 'Automatisation', warmup: 'Warmup',
  flowBuilder: 'Flow Builder', studio: 'Studio vidéo', insights: 'Performances', health: 'Santé des comptes',
  blowParc: 'Phone Farm', blowAuto: 'Pilote Auto', blowContent: 'Auto-contenu', blowTools: 'Studio vidéo', blowGenjutsu: 'Genjutsu', blowDuo: 'DuoPlus',
  irtHome: 'Accueil', irtSetup: 'Setup compte', irtPhones: 'Téléphones', irtPosting: 'Posting', irtStory: 'Story', irtWarmup: 'Warm-up', irtAccount: 'Création de compte',
  irtIgAccounts: 'Comptes Instagram', irtComptes: 'Comptes créés', irtResultats: 'Suivi des comptes', irtServeur: 'Serveur', irtPresets: 'Presets',
  scheduled: 'Programmé', links: 'Liens', viral: 'À la une', viralReels: 'Explorer', viralTrends: 'Tendances', viralMine: 'Comptes', genjutsu: 'Genjutsu IA (ancien)', explore: 'Tous les outils', pricing: 'Abonnements',
  admin: 'Orgas & licences', settings: 'Réglages',
}

export default function Shell({
  theme, infra, spaces, onSpace, page, setPage,
  userName, orgName, role, balance, phoneCount, videoCount, canBlowsome, isAdmin,
  orgs, currentOrgId, onSwitchOrg, onSignOut, children, creator = false, allowPersonal = true,
}: {
  theme: Theme; infra: InfraKey
  /** espaces visibles pour ce compte (ScaleFlow commun + services), et bascule vers l'un d'eux */
  spaces: InfraKey[]; onSpace: (k: InfraKey) => void
  /** ouvre une page ; elle bascule toute seule dans son espace (`space` force l'espace d'une page présente dans plusieurs) */
  page: PageKey; setPage: (p: PageKey, space?: InfraKey) => void
  userName: string; orgName: string; role: string; balance: number | null
  phoneCount: number | null; videoCount: number | null; canBlowsome: boolean; isAdmin?: boolean
  orgs: { id: string; name: string; guest?: boolean }[]; currentOrgId: string | null; onSwitchOrg: (id: string | null) => void
  onSignOut: () => void; children: ReactNode
  /** VA création : menu réduit à la Banque et Genjutsu, ni espaces, ni crédits, ni abonnements */
  creator?: boolean
  /** false = pas d'« Espace perso » dans le choix de l'organisation (VA création dans toutes ses orgas) */
  allowPersonal?: boolean
}) {
  // Petits écrans (téléphone) : le menu est un TIROIR par-dessus la page (fermé d'origine), la page prend toute la
  // largeur, et une barre d'onglets en bas donne les pages les plus utilisées de l'espace.
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 860)
  const [navOpen, setNavOpen] = useState(() => !(typeof window !== 'undefined' && window.innerWidth < 860))
  useEffect(() => {
    const on = () => { const nw = window.innerWidth < 860; setNarrow(prev => { if (nw !== prev) setNavOpen(!nw); return nw }) }
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const [userMenu, setUserMenu] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQ, setPaletteQ] = useState('')
  const runs = useRuns()
  const live = runs.filter(r => r.status === 'running')
  const bellRuns = [...live, ...runs.filter(r => r.status !== 'running')].slice(0, 5)
  const [bellOpen, setBellOpen] = useState(false)
  const inf = INFRAS[infra]
  const T = theme

  // ⌘K / Ctrl+K ouvre la palette de commandes ; Échap ferme les menus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(o => !o); setPaletteQ('') }
      if (e.key === 'Escape') { setUserMenu(false); setPaletteOpen(false); setBellOpen(false); if (window.innerWidth < 860) setNavOpen(false) }
    }
    // l'accueil ScaleFlow ouvre la même palette avec sa grande barre de recherche
    const onPalette = () => { setPaletteOpen(true); setPaletteQ('') }
    window.addEventListener('keydown', onKey)
    window.addEventListener('sf-palette', onPalette)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('sf-palette', onPalette) }
  }, [])

  // Compteurs de nav = vrais counts (téléphones, banque) ; null tant que non chargés.
  const navOpts = { phoneCount, videoCount, canBlowsome, isAdmin: !!isAdmin }
  const NAV = creator ? creatorNav(videoCount) : spaceNav(infra, navOpts)

  const path = [inf.name, TITLES[page] ?? 'Accueil']
  const open = narrow || navOpen            // contenu du menu déplié (toujours dans le tiroir du téléphone)
  const navW = narrow ? 'min(86vw, 320px)' : navOpen ? 224 : 56
  const rail = !narrow && !creator   // barre des espaces : grands écrans ; sur petit écran, la rangée d'espaces du tiroir la remplace
  /** Ouvre une page depuis le menu : sur téléphone, le tiroir se referme. */
  const go = (p: PageKey, s?: InfraKey) => { if (narrow) { setNavOpen(false); setUserMenu(false) } setPage(p, s) }
  const flatNav = NAV.flatMap(sec => sec.items).filter(it => !it.out)
  const tabs = MOBILE_TABS[infra].map(k => flatNav.find(it => it.k === k)).filter((it): it is NavItem => !!it)
  const bottomTabs = tabs.length >= 2 ? tabs : flatNav.slice(0, 4)
  const initial = (userName || 'U').charAt(0).toUpperCase()

  return (
    <div className="sf-app" style={{ display: 'flex', overflow: 'hidden', background: T.appBg, transition: 'background 0.4s ease' }}>
      {/* voile derrière le tiroir du menu (téléphone) */}
      {narrow && <div aria-hidden onClick={() => { setNavOpen(false); setUserMenu(false) }} style={{ position: 'fixed', inset: 0, zIndex: 79, background: 'rgba(0,0,0,0.62)', backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)', opacity: navOpen ? 1 : 0, pointerEvents: navOpen ? 'auto' : 'none', transition: 'opacity .24s ease' }} />}

      {/* ══════════ BARRE DES ESPACES ══════════ */}
      {rail && (
        <div style={{ width: 68, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '8px 0 10px', background: '#070708', borderRight: '1px solid rgba(255,255,255,0.06)' }}>
          {spaces.map((k, i) => {
            const o = INFRAS[k], on = infra === k
            return (
              <Fragment key={k}>
                <button type="button" onClick={() => onSpace(k)} title={`${o.name} — ${o.desc}`} aria-label={o.name} aria-current={on ? 'page' : undefined}
                  className="sf-rail" style={{ position: 'relative', width: 60, padding: '5px 0 4px', border: 'none', borderRadius: 12, background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <span aria-hidden style={{ position: 'absolute', left: -4, top: 12, width: 3, height: on ? 26 : 0, borderRadius: 99, background: k === 'scaleflow' ? '#A78BFA' : o.color, transition: 'height .2s cubic-bezier(0.16,1,0.3,1)' }} />
                  <span className="sf-rail-ic" style={{ display: 'flex', borderRadius: 12 }}><SpaceMark k={k} size={40} on={on} /></span>
                  <span style={{ fontSize: 10, fontWeight: on ? 650 : 500, letterSpacing: '-0.015em', color: on ? '#EDEDEF' : '#7C7C86', lineHeight: 1 }}>{o.short}</span>
                  {o.beta && <span aria-hidden style={{ position: 'absolute', top: 2, right: 6, width: 7, height: 7, borderRadius: 99, background: '#22D3EE', border: '2px solid #070708' }} />}
                  {o.hot && <span title="Tendance" style={{ position: 'absolute', top: -2, right: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: 99, background: 'linear-gradient(135deg,#F97316,#EF4444)', border: '2px solid #070708', color: '#fff', boxShadow: '0 4px 10px -3px rgba(239,68,68,0.8)' }}><svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden><path d="M12 2c0 6-5 8-5 13a5 5 0 0 0 10 0c0-5-5-7-5-13z" /></svg></span>}
                </button>
                {COMMON_SPACES.includes(k) && spaces[i + 1] && !COMMON_SPACES.includes(spaces[i + 1]) && <span aria-hidden style={{ width: 26, height: 1, margin: '4px 0', background: 'rgba(255,255,255,0.08)' }} />}
              </Fragment>
            )
          })}
          <span style={{ flex: 1 }} />
          <button type="button" onClick={() => { setPaletteOpen(true); setPaletteQ('') }} title="Rechercher une page ou un outil (Ctrl + K)" aria-label="Rechercher" className="sf-rail-ic"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40, borderRadius: 12, border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.03)', color: '#8B8B94', cursor: 'pointer' }}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4.35-4.35" /></svg>
          </button>
          <style>{`.sf-rail:hover .sf-rail-ic>*{opacity:1!important}.sf-rail-ic:hover{color:#EDEDEF!important}`}</style>
        </div>
      )}

      {/* ══════════ SIDEBAR ══════════ */}
      <aside aria-hidden={narrow && !navOpen ? true : undefined} style={{
        position: narrow ? 'fixed' : 'relative', width: navW, flexShrink: 0, display: 'flex', flexDirection: 'column', boxSizing: 'border-box',
        background: T.navBg, borderRight: '1px solid rgba(255,255,255,0.06)', overflow: 'visible',
        ...(narrow
          ? { top: 0, bottom: 0, left: 0, zIndex: 80, transform: navOpen ? 'none' : 'translateX(-104%)', visibility: navOpen ? 'visible' as const : 'hidden' as const,
              boxShadow: navOpen ? '30px 0 70px -24px rgba(0,0,0,0.9)' : 'none', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)',
              transition: `transform .28s cubic-bezier(0.16,1,0.3,1), visibility 0s linear ${navOpen ? '0s' : '.28s'}` }
          : { transition: 'width 0.25s cubic-bezier(0.16,1,0.3,1), background 0.4s ease' }),
      }}>
        <span aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: 1, background: T.rim, pointerEvents: 'none' }} />

        {/* en-tête : l'espace où l'on est (grand écran) ; logo + sélecteur d'espace (petit écran, sans barre des espaces) */}
        {!narrow ? (
          <div title={inf.desc} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, height: 48, padding: open ? '0 14px' : '0', justifyContent: open ? 'flex-start' : 'center', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            {infra === 'scaleflow' ? (open ? (
              <>
                <span style={{ fontSize: 16, fontWeight: 650, letterSpacing: '-0.025em', whiteSpace: 'nowrap' }}>
                  <span style={{ color: '#EDEDEF' }}>scale</span><span style={{ color: '#8B8B94' }}>flow</span>
                </span>
                <span style={{ marginLeft: 'auto', padding: '2px 7px', borderRadius: 5, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', color: '#A1A1AA', fontSize: 11, fontWeight: 500 }}>PRO</span>
              </>
            ) : <span style={{ display: 'flex', color: T.accentText }}><Icon d={inf.icon} size={16} /></span>) : (
              <>
                <SpaceMark k={infra} size={26} on />
                {open && (
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <span data-no-tr style={{ fontSize: 14, fontWeight: 650, letterSpacing: '-0.02em', color: '#EDEDEF', whiteSpace: 'nowrap' }}>{inf.name}</span>
                    <span style={{ fontSize: 10.5, color: '#7C7C86', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{inf.desc.split(' · ')[0]}</span>
                  </span>
                )}
                {open && inf.beta && <span style={{ padding: '1px 6px', borderRadius: 4, background: 'rgba(6,182,212,0.08)', border: '1px solid rgba(6,182,212,0.18)', color: '#67E8F9', fontSize: 10.5, fontWeight: 600 }}>BETA</span>}
              </>
            )}
          </div>
        ) : (
          <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, height: 54, padding: '0 8px 0 14px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <button type="button" onClick={() => { onSpace('scaleflow'); setNavOpen(false) }} aria-label="Accueil ScaleFlow" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, width: 30, height: 30, borderRadius: 9, background: '#7462E8', flexShrink: 0, border: 'none', cursor: 'pointer', padding: 0 }}>
              <span style={{ width: 13, height: 2.5, borderRadius: 99, background: '#fff', transform: 'skewX(-14deg)' }} />
              <span style={{ width: 13, height: 2.5, borderRadius: 99, background: '#fff', transform: 'skewX(14deg)' }} />
            </button>
            <span style={{ flex: 1, fontFamily: 'inherit', fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
              <span style={{ color: '#EDEDEF' }}>scale</span><span style={{ color: '#8B8B94' }}>flow</span>
            </span>
            <button type="button" onClick={() => { setNavOpen(false); setUserMenu(false) }} aria-label="Fermer le menu" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, border: 'none', borderRadius: 12, background: 'transparent', color: '#A1A1AA', cursor: 'pointer', flexShrink: 0 }}>
              <Icon d="M18 6L6 18|M6 6l12 12" size={18} />
            </button>
          </div>
        )}

        {/* espaces (petit écran : la barre de gauche n'y est pas) — une rangée, un appui = on change d'espace */}
        {narrow && !creator && (
          <div style={{ flexShrink: 0, display: 'flex', gap: 2, padding: '10px 8px 8px', overflowX: 'auto', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            {spaces.map(k => {
              const o = INFRAS[k], on = infra === k
              return (
                <button key={k} type="button" onClick={() => onSpace(k)} aria-label={o.name} aria-current={on ? 'page' : undefined}
                  style={{ position: 'relative', flex: '1 0 50px', minWidth: 50, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '8px 2px 7px', border: 'none', borderRadius: 12, background: on ? 'rgba(255,255,255,0.07)' : 'transparent', cursor: 'pointer' }}>
                  <SpaceMark k={k} size={36} on={on} />
                  <span style={{ fontSize: 10, fontWeight: on ? 650 : 500, letterSpacing: '-0.025em', color: on ? '#EDEDEF' : '#7C7C86', lineHeight: 1, whiteSpace: 'nowrap' }}>{o.short}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* recherche ⌘K (visuel) */}
        {open && (
          <div style={{ flexShrink: 0, padding: '6px 10px' }}>
            <button onClick={() => { setPaletteOpen(true); setPaletteQ(''); if (narrow) setNavOpen(false) }} style={{
              display: 'flex', alignItems: 'center', gap: 8, width: '100%', height: narrow ? 42 : 30, padding: '0 8px 0 10px',
              border: '1px solid rgba(255,255,255,0.07)', borderRadius: 7, background: '#111113', color: '#7C7C86',
              fontSize: narrow ? 15 : 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left', boxSizing: 'border-box', transition: 'all 0.16s ease',
            }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.16)'; e.currentTarget.style.color = '#A1A1AA' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = '#71717A' }}>
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4.35-4.35" /></svg>
              <span style={{ flex: 1 }}>Rechercher…</span>
              <span style={{ display: narrow ? 'none' : 'flex', gap: 2 }}>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 16, height: 16, padding: '0 3px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', fontFamily: MONO, fontSize: 11, color: '#7C7C86' }}>⌘</span>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 16, height: 16, padding: '0 3px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', fontFamily: MONO, fontSize: 11, color: '#7C7C86' }}>K</span>
              </span>
            </button>
          </div>
        )}

        {/* nav */}
        <nav style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 10px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {NAV.map((sec, si) => (
            <div key={si} style={{ display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0 }}>
              {sec.g && open ? (
                <div style={{ padding: narrow ? '16px 12px 6px' : '14px 10px 4px', fontSize: narrow ? 12 : 11.5, fontWeight: 500, color: '#7C7C86' }}>{sec.g}</div>
              ) : sec.g ? <div style={{ height: 11 }} /> : null}
              {sec.items.map(it => {
                const on = page === it.k
                return (
                  <button key={`${it.k}:${it.l}`} onClick={() => it.arg ? openTool(go, it.k, it.arg) : go(it.k)} title={it.l} style={{
                    display: 'flex', alignItems: 'center', gap: narrow ? 12 : 9, width: '100%', flexShrink: 0, height: narrow ? 46 : 30,
                    padding: open ? (narrow ? '0 12px' : '0 9px') : '0', border: 'none', borderRadius: narrow ? 10 : 6, cursor: 'pointer', boxSizing: 'border-box',
                    justifyContent: open ? 'flex-start' : 'center',
                    background: on ? 'rgba(255,255,255,0.07)' : 'transparent', color: on ? '#EDEDEF' : '#A1A1AA',
                    fontSize: narrow ? 15 : 13, fontWeight: 500, transition: 'background .12s ease, color .12s ease', position: 'relative',
                  }}
                    onMouseEnter={e => { if (!on) { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = '#EDEDEF' } }}
                    onMouseLeave={e => { if (!on) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#A1A1AA' } }}>
                    <span style={{ display: 'flex', flexShrink: 0, color: on ? T.accentText : '#71717A' }}><Icon d={it.i} size={narrow ? 18 : 15} /></span>
                    {open && <span style={{ flex: 1, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.l}</span>}
                    {open && it.out && <span title="Dans l’espace ScaleFlow" style={{ display: 'flex', color: '#5A5A63', flexShrink: 0 }}><Icon d="M7 17L17 7|M8 7h9v9" size={12} /></span>}
                    {open && it.soon && <span style={{ padding: '1px 6px', borderRadius: 5, fontSize: 11, fontWeight: 500, color: '#A1A1AA', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>{it.soon}</span>}
                    {open && it.n != null && <span style={{ fontSize: 11.5, fontVariantNumeric: 'tabular-nums', color: '#7C7C86' }}>{fmtNumber(it.n)}</span>}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        {/* bas : crédits + user */}
        <div style={{ flexShrink: 0, borderTop: '1px solid rgba(255,255,255,0.05)', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6, position: 'relative' }}>
          {open && !creator && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 9px', borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                  <span style={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: '#EDEDEF', fontVariantNumeric: 'tabular-nums' }}>{balance === null ? <Skeleton w={36} h={11} style={{ display: 'inline-block' }} /> : fmtNumber(balance)}</span>
                  <span style={{ fontSize: 11, fontWeight: 500, color: '#7C7C86' }}>crédits</span>
                </span>
                <span style={{ height: 2, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${balance === null ? 0 : Math.min(100, Math.round((balance / 5000) * 100))}%`, borderRadius: 99, background: T.accent }} />
                </span>
              </span>
              <button onClick={() => openTool(go, 'settings', { tab: 'billing' })} title="Acheter des crédits" style={{ height: 22, padding: '0 8px', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 5, background: '#161618', color: '#EDEDEF', fontSize: 11, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap' }}>＋</button>
            </div>
          )}

          {userMenu && open && (
            <div style={{
              position: 'absolute', left: 10, right: 10, bottom: 'calc(100% - 4px)', zIndex: 40, borderRadius: 10, overflow: 'hidden',
              background: '#161618', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 16px 40px -12px rgba(0,0,0,0.7)', animation: 'aIn 0.2s cubic-bezier(0.16,1,0.3,1) both',
            }}>
              {/* Organisations : espace perso + chaque orga. Clic = bascule. */}
              <div style={{ padding: '10px 12px 4px', fontSize: 12, fontWeight: 500, color: '#8B8B94' }}>Organisation</div>
              {allowPersonal && <button onClick={() => { onSwitchOrg(null); setUserMenu(false) }} style={{ ...menuItemStyle, paddingTop: 8, paddingBottom: 8 }}>
                <span style={{ color: currentOrgId === null ? T.accentText : '#71717A', display: 'flex' }}><Icon d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2|M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" size={14} /></span>
                <span style={{ flex: 1 }}>Espace perso</span>
                {currentOrgId === null && <span style={{ color: T.accentText, display: 'flex' }}><Icon d="M20 6L9 17l-5-5" size={13} sw={2.4} /></span>}
              </button>}
              {/* Liste défilante : le super admin voit TOUTES les organisations. */}
              <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {orgs.map(o => (
                <button key={o.id} onClick={() => { onSwitchOrg(o.id); setUserMenu(false) }} style={{ ...menuItemStyle, paddingTop: 8, paddingBottom: 8 }}>
                  <span style={{ color: currentOrgId === o.id ? T.accentText : '#71717A', display: 'flex' }}><Icon d="M3 21h18|M5 21V7l8-4v18|M19 21V11l-6-4" size={14} /></span>
                  <span data-no-tr style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.name}</span>
                  {o.guest && <span title="Tu n'es pas membre : accès super admin" style={{ flexShrink: 0, padding: '1px 6px', borderRadius: 99, background: 'rgba(167,139,250,0.14)', color: '#C4B5FD', fontSize: 10, fontWeight: 700 }}>admin</span>}
                  {currentOrgId === o.id && <span style={{ color: T.accentText, display: 'flex' }}><Icon d="M20 6L9 17l-5-5" size={13} sw={2.4} /></span>}
                </button>
              ))}
              </div>
              <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '5px 0' }} />
              <button onClick={() => { go('settings'); setUserMenu(false) }} style={menuItemStyle}>
                <span style={{ color: '#7C7C86', display: 'flex' }}><Icon d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V15z" size={14} /></span>
                Réglages
              </button>
              <button onClick={onSignOut} style={{ ...menuItemStyle, color: '#F87171' }}>
                <span style={{ display: 'flex' }}><Icon d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4|M16 17l5-5-5-5|M21 12H9" size={14} /></span>
                Se déconnecter
              </button>
            </div>
          )}

          {narrow && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <LangSwitch theme={T} />
              <span style={{ flex: 1 }} />
              {!creator && <button onClick={() => go('pricing')} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 36, padding: '0 12px', borderRadius: 9, border: '1px solid rgba(167,139,250,0.45)', background: 'rgba(167,139,250,0.08)', color: '#C4B5FD', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>✦ Abonnements</button>}
              <button onClick={() => go('settings')} aria-label="Réglages" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, border: '1px solid rgba(255,255,255,0.08)', borderRadius: 9, background: 'transparent', color: '#A1A1AA', cursor: 'pointer' }}>
                <Icon d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V15z" size={16} />
              </button>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '5px 4px' }}>
            <button onClick={() => setUserMenu(m => !m)} aria-label="Menu utilisateur" style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', width: narrow ? 38 : 26, height: narrow ? 38 : 26, borderRadius: narrow ? 10 : 7,
              background: '#18181B', border: '1px solid rgba(255,255,255,0.08)', color: '#EDEDEF',
              fontSize: 11, fontWeight: 600, flexShrink: 0, cursor: 'pointer',
            }}>{initial}</button>
            {open && (
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#EDEDEF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userName}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, color: '#7C7C86', overflow: 'hidden' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{orgName}</span>
                  {role && <><span style={{ flexShrink: 0, opacity: 0.5 }}>·</span><span style={{ flexShrink: 0, color: T.accentText }}>{role}</span></>}
                </span>
              </span>
            )}
            {!narrow && <button onClick={() => setNavOpen(o => !o)} aria-label="Replier" style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, border: 'none', borderRadius: 6,
              background: 'transparent', color: '#7C7C86', cursor: 'pointer', flexShrink: 0, transition: 'all 0.16s ease',
            }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = '#EDEDEF' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#71717A' }}>
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={navOpen ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} /></svg>
            </button>}
          </div>
        </div>
      </aside>

      {/* ══════════ COLONNE PRINCIPALE ══════════ */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* topbar */}
        <header style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: narrow ? 6 : 14, height: narrow ? 52 : 48, padding: narrow ? '0 8px 0 4px' : '0 20px', paddingTop: narrow ? 'env(safe-area-inset-top)' : undefined, borderBottom: '1px solid rgba(255,255,255,0.06)', background: T.appBg }}>
          {narrow && (
            <button type="button" onClick={() => setNavOpen(true)} aria-label="Ouvrir le menu" aria-expanded={navOpen} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, border: 'none', borderRadius: 12, background: 'transparent', color: '#EDEDEF', cursor: 'pointer', flexShrink: 0 }}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h10" /></svg>
            </button>
          )}
          {narrow && <span style={{ display: 'flex', flexShrink: 0, marginRight: 4 }}><SpaceMark k={infra} size={26} on /></span>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: narrow ? 1 : undefined, overflow: 'hidden' }}>
            {(narrow ? path.slice(-1) : path).map((l, i, arr) => (
              <Fragment key={i}>
                <span style={{ fontSize: narrow ? 16 : 13, fontWeight: narrow ? 650 : 500, letterSpacing: narrow ? '-0.02em' : undefined, color: i === arr.length - 1 ? '#EDEDEF' : '#71717A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l}</span>
                {i < arr.length - 1 && <span style={{ color: '#7C7C86', fontSize: 13 }}>/</span>}
              </Fragment>
            ))}
          </div>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: narrow ? 2 : 8, flexShrink: 0 }}>
            {!narrow && <LangSwitch theme={T} />}
            {narrow && (
              <button type="button" onClick={() => { setPaletteOpen(true); setPaletteQ('') }} aria-label="Rechercher" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 42, height: 42, border: 'none', borderRadius: 12, background: 'transparent', color: '#A1A1AA', cursor: 'pointer' }}>
                <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4.35-4.35" /></svg>
              </button>
            )}
            {!narrow && <UpdateChip theme={T} />}
            {/* pastille de run (visuelle) */}
            {!narrow && !creator && <button onClick={() => setPage('activity')} style={{
              position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, height: 28, padding: '0 10px',
              border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, background: page === 'activity' ? 'rgba(255,255,255,0.07)' : 'transparent', color: '#EDEDEF',
              cursor: 'pointer', overflow: 'hidden', flexShrink: 0, transition: 'background .12s ease',
            }}>
              <span style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', gap: 1.5, height: 10, flexShrink: 0, color: T.accentText }}>
                <span style={{ width: 2, height: 6, borderRadius: 99, background: 'currentColor', animation: live.length ? 'aBeat 1.1s ease-in-out infinite' : 'none' }} />
                <span style={{ width: 2, height: 10, borderRadius: 99, background: 'currentColor', animation: live.length ? 'aBeat 1.1s ease-in-out 0.16s infinite' : 'none' }} />
                <span style={{ width: 2, height: 4, borderRadius: 99, background: 'currentColor', animation: live.length ? 'aBeat 1.1s ease-in-out 0.32s infinite' : 'none' }} />
              </span>
              <span style={{ position: 'relative', fontSize: 12.5, fontWeight: 500, whiteSpace: 'nowrap' }}>Activité</span>
              {live.length > 0 && <span style={{ position: 'relative', fontSize: 11, fontWeight: 700, padding: '0 6px', borderRadius: 99, background: 'rgba(167,139,250,0.2)', color: '#C4B5FD' }}>{live.length}</span>}
            </button>}
            {!creator && <span style={{ position: 'relative' }}>
              <button onClick={() => setBellOpen(o => !o)} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: narrow ? 42 : 28, height: narrow ? 42 : 28, border: narrow ? 'none' : '1px solid rgba(255,255,255,0.08)', borderRadius: narrow ? 12 : 6, background: bellOpen ? 'rgba(255,255,255,0.07)' : 'transparent', color: bellOpen ? '#EDEDEF' : narrow ? '#A1A1AA' : '#8B8B94', cursor: 'pointer', transition: 'background .12s ease' }}
                aria-label="Notifications">
                {narrow && live.length > 0 && <span aria-hidden style={{ position: 'absolute', top: 9, right: 9, width: 8, height: 8, borderRadius: 99, background: '#A78BFA', border: '2px solid #0A0A0B' }} />}
                <svg viewBox="0 0 24 24" width={narrow ? 19 : 14} height={narrow ? 19 : 14} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>
              </button>
              {bellOpen && (
                <div style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: narrow ? 'min(300px, calc(100vw - 20px))' : 260, zIndex: 50, borderRadius: 8, overflow: 'hidden', background: '#161618', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 16px 40px -12px rgba(0,0,0,0.7)', animation: 'aIn 0.18s cubic-bezier(0.16,1,0.3,1) both' }}>
                  <div style={{ padding: '11px 13px', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 13, fontWeight: 600, color: '#EDEDEF' }}>Notifications</div>
                  {bellRuns.length === 0
                    ? <div style={{ padding: '22px 13px', textAlign: 'center', color: '#7C7C86', fontSize: 12 }}>Tu es à jour — rien de nouveau.</div>
                    : bellRuns.map(r => (
                      <div key={r.id} style={{ padding: '10px 13px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: '#EDEDEF' }}>
                          <span style={{ width: 6, height: 6, borderRadius: 99, flexShrink: 0, background: r.status === 'running' ? '#A78BFA' : r.failed ? '#FBBF24' : '#4ADE80', animation: r.status === 'running' ? 'aPulse 1.6s ease-in-out infinite' : 'none' }} />
                          <span data-no-tr style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>
                        </span>
                        <span style={{ fontSize: 11.5, color: '#8B8B94', paddingLeft: 13 }}>{r.status === 'running' ? `En cours · ${r.done}/${r.total}` : `Terminé · ${r.done - r.failed}/${r.total} OK${r.failed ? ` · ${r.failed} échec(s)` : ''}`}</span>
                      </div>
                    ))}
                  <button onClick={() => { setPage('activity'); setBellOpen(false) }} style={{ ...menuItemStyle, borderTop: '1px solid rgba(255,255,255,0.05)', justifyContent: 'center', color: T.accentText, fontWeight: 600 }}>Voir l'activité</button>
                </div>
              )}
            </span>}
            {!narrow && !creator && <button onClick={() => setPage('pricing')} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px', borderRadius: 6, border: '1px solid rgba(167,139,250,0.45)', background: page === 'pricing' ? 'rgba(167,139,250,0.18)' : 'rgba(167,139,250,0.08)', color: '#C4B5FD', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }} aria-label="Abonnements">✦ Abonnements</button>}
            {!narrow && <button onClick={() => setPage('settings')} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
              border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6,
              background: page === 'settings' ? 'rgba(255,255,255,0.07)' : 'transparent', color: page === 'settings' ? '#EDEDEF' : '#8B8B94', cursor: 'pointer', transition: 'background .12s ease',
            }} aria-label="Réglages">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V10a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
            </button>}
          </div>
        </header>
        <UpdateBanner theme={T} />
        <WhatsNewBar theme={T} />

        {/* contenu */}
        <main style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehaviorY: 'contain', WebkitOverflowScrolling: 'touch', display: 'flex', flexDirection: 'column', position: 'relative', background: T.mainWash }}>
          <div style={{ maxWidth: 1360, margin: '0 auto', padding: narrow ? '16px 14px 32px' : '28px 32px 48px', width: '100%', boxSizing: 'border-box' }}>{children}</div>
        </main>

        {/* TÉLÉPHONE : onglets du bas (pages les plus utilisées de l'espace + le menu complet) */}
        {narrow && (
          <nav aria-label="Navigation rapide" style={{ flexShrink: 0, display: 'flex', alignItems: 'stretch', borderTop: '1px solid rgba(255,255,255,0.07)', background: '#0A0A0B', paddingBottom: 'env(safe-area-inset-bottom)' }}>
            {bottomTabs.map(it => {
              const on = page === it.k
              return (
                <button key={it.k} type="button" onClick={() => setPage(it.k)} aria-current={on ? 'page' : undefined}
                  style={{ flex: 1, minWidth: 0, height: 56, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '0 2px', border: 'none', background: 'transparent', color: on ? '#EDEDEF' : '#7C7C86', cursor: 'pointer' }}>
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 46, height: 26, borderRadius: 99, background: on ? 'rgba(255,255,255,0.09)' : 'transparent', color: on ? T.accentText : 'inherit', transition: 'background .16s ease' }}><Icon d={it.i} size={19} /></span>
                  <span style={{ maxWidth: '100%', fontSize: 10.5, fontWeight: on ? 650 : 500, letterSpacing: '-0.01em', lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{MOBILE_LABEL[it.k] ?? it.l}</span>
                </button>
              )
            })}
            <button type="button" onClick={() => setNavOpen(true)} aria-label="Ouvrir le menu" style={{ flex: 1, minWidth: 0, height: 56, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '0 2px', border: 'none', background: 'transparent', color: '#7C7C86', cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 46, height: 26 }}><Icon d="M4 7h16|M4 12h16|M4 17h16" size={19} /></span>
              <span style={{ fontSize: 10.5, fontWeight: 500, letterSpacing: '-0.01em', lineHeight: 1 }}>Menu</span>
            </button>
          </nav>
        )}
      </div>

      {/* ══════════ PALETTE DE COMMANDES (⌘K) ══════════ */}
      {paletteOpen && (() => {
        // Pages du menu + outils précis du catalogue (ouvre le bon onglet / format).
        type Entry = { id: string; l: string; i: string; sub?: string; on: boolean; run: () => void }
        const seen = new Set<string>()
        const pages: Entry[] = [
          ...(creator ? creatorNav(videoCount).flatMap(sec => sec.items.map(it => ({ it, k: infra })))
            : [infra, ...spaces.filter(k => k !== infra)].flatMap(k => spaceNav(k, navOpts).flatMap(sec => sec.items.filter(it => !it.out).map(it => ({ it, k }))))),
          { it: { k: 'settings' as PageKey, l: 'Réglages', i: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' }, k: infra },
        ].filter(x => { const id = `${x.k}:${x.it.k}`; if (seen.has(id)) return false; seen.add(id); return true })
          .map(({ it, k }) => ({ id: `p:${k}:${it.k}`, l: it.l, i: it.i, sub: k === infra ? undefined : INFRAS[k].name, on: k === infra && page === it.k, run: () => setPage(it.k, k) }))
        const ql = paletteQ.trim().toLowerCase()
        const tools: Entry[] = creator ? [] : searchTools(visibleTools('scaleflow', !!isAdmin), paletteQ)
          .map(t => ({ id: `t:${t.id}`, l: t.label, i: t.icon, sub: 'Outil', on: false, run: () => openTool(setPage, t.page, t.arg, t.id) }))
        const list = [...(ql ? pages.filter(it => it.l.toLowerCase().includes(ql)) : pages), ...(ql ? tools : tools.slice(0, 8))]
        return (
          <div onClick={() => setPaletteOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 95, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '12vh', background: 'rgba(0,0,0,0.6)', animation: 'aFade .14s ease both' }}>
            <div onClick={e => e.stopPropagation()} style={{ width: 560, maxWidth: '92%', borderRadius: 10, overflow: 'hidden', background: '#111113', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px -16px rgba(0,0,0,0.7)', animation: 'aPop .2s cubic-bezier(0.16,1,0.3,1) both' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '13px 15px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#71717A" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4.35-4.35" /></svg>
                <input autoFocus value={paletteQ} onChange={e => setPaletteQ(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && list[0]) { list[0].run(); setPaletteOpen(false) } }}
                  placeholder="Aller à une page ou ouvrir un outil…" style={{ flex: 1, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 14, outline: 'none' }} />
                <span style={{ fontFamily: MONO, fontSize: 11, color: '#7C7C86' }}>ESC</span>
              </div>
              <div style={{ maxHeight: 340, overflowY: 'auto', padding: 6 }}>
                {list.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: '#7C7C86', fontSize: 12 }}>Aucun résultat.</div>
                  : list.map(it => (
                    <button key={it.id} onClick={() => { it.run(); setPaletteOpen(false) }} style={{ display: 'flex', alignItems: 'center', gap: 11, width: '100%', padding: '9px 11px', border: 'none', borderRadius: 6, cursor: 'pointer', background: it.on ? 'rgba(255,255,255,0.07)' : 'transparent', color: it.on ? '#EDEDEF' : '#A1A1AA', fontSize: 13, fontWeight: 500, textAlign: 'left' }}
                      onMouseEnter={e => { if (!it.on) e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                      onMouseLeave={e => { if (!it.on) e.currentTarget.style.background = 'transparent' }}>
                      <span style={{ display: 'flex', color: it.on ? T.accentText : '#71717A' }}><Icon d={it.i} size={15} /></span>
                      <span style={{ flex: 1 }}>{it.l}</span>
                      {it.sub && <span style={{ fontSize: 11, color: '#7C7C86' }}>{it.sub}</span>}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}

const menuItemStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '10px 12px', border: 'none',
  background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 500, cursor: 'pointer', textAlign: 'left',
}
