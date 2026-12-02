// ESPACES de ScaleFlow (refonte du 02/12/2026, demande du propriétaire : « séparer GeeLark de la Banque, la Banque sert
// pour tout »). Un espace COMMUN « ScaleFlow » (accueil, Banque, Studio, Auto-contenu, Genjutsu, Veille, Liens) et un
// espace par SERVICE (GeeLark, iRemoTech, Blowsome, ScaleFlow Cloud) qui ne garde que ce qui lui est propre.
// Chaque page sait dans quel(s) espace(s) elle vit : ouvrir « Banque » depuis GeeLark ou iRemoTech bascule tout seul
// dans l'espace ScaleFlow, ouvrir « Publication » depuis l'accueil bascule dans GeeLark. Pur + tests (spaces.test.ts).
import type { PageKey } from '@/Shell'
import type { InfraKey } from '@/lib/theme'

/** Ordre d'affichage dans la barre des espaces. */
export const SPACE_ORDER: InfraKey[] = ['scaleflow', 'veille', 'geelark', 'iremotech', 'blowsome', 'cloud']
/** Espaces qui ne sont pas des services de téléphones (séparés des services dans la barre). */
export const COMMON_SPACES: InfraKey[] = ['scaleflow', 'veille']
/** Page d'accueil de chaque espace. */
export const SPACE_HOME: Record<InfraKey, PageKey> = { scaleflow: 'sfHome', veille: 'viral', geelark: 'hub', iremotech: 'irtHome', blowsome: 'hub', cloud: 'hub' }
/** Espaces réservés à l'accès Blowsome (ou au super-admin). */
const VIP: InfraKey[] = ['iremotech', 'blowsome', 'cloud']

/** Pages communes : elles vivent dans l'espace ScaleFlow, quel que soit l'endroit d'où on les ouvre. */
export const COMMON_PAGES: PageKey[] = ['sfHome', 'explore', 'bank', 'studio', 'blowTools', 'blowContent', 'blowGenjutsu', 'genjutsu', 'links', 'fbReels']
/** Pages sans espace : elles s'ouvrent là où on est (réglages, abonnements, admin). */
export const ANYWHERE_PAGES: PageKey[] = ['settings', 'pricing', 'admin']
/** Pages propres à un ou plusieurs services (le 1er de la liste = celui où on va par défaut). */
const SERVICE_PAGES: Partial<Record<PageKey, InfraKey[]>> = {
  hub: ['geelark', 'blowsome', 'cloud'],
  // Veille de contenu : chaque rubrique est une page de son espace
  viral: ['veille'], viralReels: ['veille'], viralFeed: ['veille'], viralTrends: ['veille'], viralFavs: ['veille'], viralMine: ['veille'],
  phones: ['geelark'], publish: ['geelark', 'blowsome'], flowBuilder: ['geelark'], scheduled: ['geelark'], warmup: ['geelark'],
  activity: ['geelark', 'cloud'], connections: ['geelark'], flows: ['geelark'], automation: ['geelark'], health: ['geelark', 'cloud'], insights: ['geelark', 'cloud', 'blowsome'],
  cloud: ['cloud'], proxies: ['cloud'], recipes: ['cloud'],
  blowParc: ['blowsome'], blowDuo: ['blowsome'], blowAuto: ['blowsome'],
}
export const isIrtPage = (p: PageKey) => p.startsWith('irt')

/** Espaces visibles pour ce compte, dans l'ordre. Pure. */
export function visibleSpaces(canBlowsome: boolean, isAdmin: boolean): InfraKey[] {
  return SPACE_ORDER.filter(s => !VIP.includes(s) || canBlowsome || isAdmin)
}

/** Espace dans lequel une page doit s'ouvrir, depuis l'espace `current`. Une page d'un service fermé à ce compte
 *  ne fait pas changer d'espace. Pure. */
export function spaceFor(page: PageKey, current: InfraKey, allowed: InfraKey[]): InfraKey {
  if (COMMON_PAGES.includes(page)) return 'scaleflow'
  if (ANYWHERE_PAGES.includes(page)) return current
  const list = isIrtPage(page) ? ['iremotech' as InfraKey] : SERVICE_PAGES[page] ?? ['geelark']
  if (list.includes(current)) return current
  return list.find(s => allowed.includes(s)) ?? current
}

/** La page peut-elle s'afficher dans cet espace ? (sinon l'espace montre son accueil). Pure. */
export function pageFits(page: PageKey, space: InfraKey): boolean {
  if (ANYWHERE_PAGES.includes(page)) return true
  if (COMMON_PAGES.includes(page)) return space === 'scaleflow'
  if (isIrtPage(page)) return space === 'iremotech'
  return (SERVICE_PAGES[page] ?? ['geelark']).includes(space)
}
/** Rubrique de la Veille affichée par une page (null = pas une page de la Veille). Pure. */
export const VIRAL_TABS = { viral: 'dash', viralReels: 'reels', viralFeed: 'feed', viralTrends: 'trends', viralFavs: 'favs', viralMine: 'mine' } as const
export type ViralTab = typeof VIRAL_TABS[keyof typeof VIRAL_TABS]
export function viralTabOf(page: PageKey): ViralTab | null {
  return (VIRAL_TABS as Record<string, ViralTab>)[page] ?? null
}
