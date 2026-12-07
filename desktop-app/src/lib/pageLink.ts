// Un lien par page (demande du propriétaire, 07/12/2026 : « chaque onglet a un lien ») : adresse `#/<espace>/<page>`.
// Le # marche partout sans réglage serveur (site Vercel ET appli PC en file://) ; « #/ » ne se confond pas avec le
// retour de connexion Supabase (`#access_token=…`). Pur + tests (pageLink.test.ts) ; la page est vérifiée par l'appelant.
import type { InfraKey } from './theme'

export const LINK_SPACES: InfraKey[] = ['scaleflow', 'veille', 'geelark', 'iremotech', 'cloud', 'blowsome']
export interface PageLink<P extends string = string> { space: InfraKey; page: P }

/** Lit `#/espace/page` ; null si l'adresse n'est pas un lien de page valide. */
export function readPageLink<P extends string>(hash: string, isPage: (p: string) => p is P): PageLink<P> | null {
  const m = /^#\/([a-z]+)\/([A-Za-z0-9]+)\/?$/.exec(hash || '')
  if (!m) return null
  const space = m[1] as InfraKey
  if (!LINK_SPACES.includes(space) || !isPage(m[2])) return null
  return { space, page: m[2] }
}

export const pageHash = (space: InfraKey, page: string) => `#/${space}/${page}`
