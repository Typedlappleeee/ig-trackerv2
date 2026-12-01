// Statuts Instagram des comptes, PARTAGÉS dans l'espace : ligne sentinelle `__sf_igstatus__` de `iremotech_device_meta`
// (colonne `accounts`, aucun SQL). Écrite par le programme serveur seulement (scan quotidien) ; la page ne fait que lire,
// donc deux ordinateurs ne peuvent pas se contredire. Règles pures : irtIgStatus.ts.
import { supabase } from './supabase'
import { STATUS_ROW, mergeStatus, parseStatus, type IgStatusRaw } from './irtIgStatus'

type Scope = { orgId: string | null; userId: string }
const scopeId = (s: Scope) => s.orgId ?? s.userId
const cacheKey = (s: Scope) => `sf-irt-igstatus:${scopeId(s)}`
/** Dernière lecture gardée dans ce navigateur (affichage immédiat à l'ouverture). */
export function cachedIgStatus(s: Scope): Record<string, IgStatusRaw> {
  try { return parseStatus(JSON.parse(localStorage.getItem(cacheKey(s)) ?? '{}')) } catch { return {} }
}
/** Statuts de l'espace, fusionnés avec ceux déjà connus de ce navigateur. null = lecture impossible → on garde ce qu'on a. */
export async function pullIgStatus(s: Scope): Promise<Record<string, IgStatusRaw> | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', scopeId(s)).eq('device_id', STATUS_ROW).maybeSingle()
  if (error) return null
  const st = mergeStatus(cachedIgStatus(s), parseStatus(data?.accounts))
  try { localStorage.setItem(cacheKey(s), JSON.stringify(st)) } catch { /* plein */ }
  return st
}
