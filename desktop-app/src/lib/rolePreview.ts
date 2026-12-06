// « Voir comme… » (demande du propriétaire, 06/12/2026 : « une vue dans les différents rôles, voir si tout est bon ») :
// l'owner / un admin / le super-admin affiche l'appli comme un autre rôle la voit. Aperçu de l'INTERFACE seulement :
// l'agence ouverte, ses données et les droits de la base restent ceux du vrai compte (les blocages SQL d'un VA création,
// par exemple, ne s'appliquent pas). Gardé pour l'onglet (sessionStorage), jamais pour toute l'équipe. Règles pures,
// testées (rolePreview.test.ts).
import type { OrgState } from './data'
import type { License } from './license'
import type { OrgRole, PermOverrides } from './supabase'

export type PreviewRole = 'admin' | 'member' | 'creator' | 'viewer' | 'client'
export const PREVIEW_ROLES: { k: PreviewRole; l: string; d: string }[] = [
  { k: 'admin', l: 'Admin', d: 'Tout, sauf la facturation' },
  { k: 'member', l: 'Membre', d: 'Publie, sans gérer l’équipe' },
  { k: 'creator', l: 'VA création', d: 'Banque et Genjutsu seulement' },
  { k: 'viewer', l: 'Lecture seule', d: 'Consulte' },
  { k: 'client', l: 'Client (sans accès Blowsome)', d: 'ScaleFlow, Veille et GeeLark' },
]
export const previewLabel = (r: PreviewRole) => PREVIEW_ROLES.find(x => x.k === r)?.l ?? r
export const PREVIEW_KEY = 'sf-view-as'
export const isPreviewRole = (v: unknown): v is PreviewRole => PREVIEW_ROLES.some(x => x.k === v)

/** Qui peut utiliser l'aperçu : owner / admin de l'agence ouverte, ou le super-admin. */
export const canPreview = (role: OrgRole | null, superAdmin: boolean) => superAdmin || role === 'owner' || role === 'admin'
/** Un rôle d'agence demande une agence ouverte ; « Client » marche partout. */
export const previewUsable = (r: PreviewRole, hasOrg: boolean) => r === 'client' || hasOrg

function roleOf(r: PreviewRole): { role: OrgRole; creator: boolean } {
  if (r === 'creator') return { role: 'member', creator: true }
  if (r === 'client') return { role: 'owner', creator: false }
  return { role: r, creator: false }
}
const withCreator = (p: PermOverrides | null | undefined, on: boolean): PermOverrides => {
  const { creator: _drop, ...rest } = p ?? {}
  return on ? { ...rest, creator: true } : rest
}
/** L'agence vue avec ce rôle (même agence, mêmes données ; rôle et réglages du membre remplacés). */
export function previewOrg(org: OrgState, r: PreviewRole): OrgState {
  const { role, creator } = roleOf(r)
  const cur = org.currentOrg?.id ?? null
  return {
    ...org,
    role: org.currentOrg ? role : null,
    perms: withCreator(org.perms, creator),
    myOrgs: org.myOrgs.map(o => o.org.id === cur ? { ...o, member: { ...o.member, role, perm_overrides: withCreator(o.member.perm_overrides, creator), guest: false } } : o),
  }
}
/** La licence vue avec ce rôle : jamais super-admin ; un client n'a pas l'accès Blowsome, les membres de l'agence
 *  héritent de celui de l'agence (celui du vrai compte). */
export const previewLicense = (lic: License, r: PreviewRole): License => ({ ...lic, isSuperAdmin: false, blowsome: r === 'client' ? false : lic.blowsome })
