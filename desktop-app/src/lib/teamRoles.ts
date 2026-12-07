// Rôle « VA création » (demande du propriétaire, 06/12/2026 : « ajouter des VA création, qui ont accès seulement à la
// Banque et à Genjutsu »). Aucun nouveau rôle en base : un VA création est un MEMBRE de l'agence marqué
// `perm_overrides.creator = true` sur sa ligne `organization_members` (seuls owner / admin modifient cette ligne : policy
// `om_update`). L'app ne lui montre que la Banque, Genjutsu et ses réglages de profil ; le SQL
// `20261206_va_creation.sql` lui ferme en plus la lecture des clés de l'agence (`org_config` : GeeLark, iRemoTech, Groq).
// Règles pures, testées (teamRoles.test.ts).
import type { OrgRole, PermOverrides } from './supabase'

export type TeamRole = OrgRole | 'creator'
/** Les seules pages d'un VA création (Banque, Références des modèles, Genjutsu, Réglages réduits au profil). */
export const CREATOR_PAGES = ['bank', 'refs', 'blowGenjutsu', 'settings'] as const
export type CreatorPage = (typeof CREATOR_PAGES)[number]
export const CREATOR_HOME: CreatorPage = 'bank'

export const isCreator = (role: OrgRole | null | undefined, perms: PermOverrides | null | undefined): boolean =>
  role === 'member' && perms?.creator === true
/** Rôle affiché dans l'écran Équipe. */
export const teamRoleOf = (m: { role: OrgRole; perm_overrides?: PermOverrides | null }): TeamRole =>
  isCreator(m.role, m.perm_overrides) ? 'creator' : m.role
/** Ce qu'on écrit sur la ligne du membre pour lui donner ce rôle (les autres réglages du membre sont gardés). */
export function roleUpdate(r: TeamRole, current: PermOverrides | null | undefined): { role: OrgRole; perm_overrides: PermOverrides } {
  const { creator: _drop, ...rest } = current ?? {}
  return r === 'creator' ? { role: 'member', perm_overrides: { ...rest, creator: true } } : { role: r, perm_overrides: rest }
}
/** La page qu'un VA création peut ouvrir : la demandée si elle est permise, sinon la Banque. */
export const creatorPage = <P extends string>(p: P): P | CreatorPage =>
  (CREATOR_PAGES as readonly string[]).includes(p) ? p : CREATOR_HOME
/** Mode « VA création » de l'appli. Dans une agence : selon sa ligne de membre. Dans son espace perso : seulement si
 *  la personne n'est VA création PARTOUT (sinon, via l'espace perso, elle aurait l'appli entière). Pure. */
export function creatorMode(myOrgs: { org: { id: string }; member: { role: OrgRole; perm_overrides?: PermOverrides | null } }[], currentOrgId: string | null): { here: boolean; everywhere: boolean } {
  const everywhere = myOrgs.length > 0 && myOrgs.every(o => isCreator(o.member.role, o.member.perm_overrides))
  const cur = currentOrgId ? myOrgs.find(o => o.org.id === currentOrgId) : null
  return { here: cur ? isCreator(cur.member.role, cur.member.perm_overrides) : everywhere, everywhere }
}
