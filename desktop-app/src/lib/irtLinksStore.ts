// Domaine des liens CTA automatiques, PARTAGÉ dans l'espace : ligne sentinelle `__sf_cta__` de `iremotech_device_meta`
// (colonne `accounts`, aucun SQL), à part des réglages d'équipe — un ScaleFlow resté sur une ancienne version les
// réécrit sans les champs qu'il ne connaît pas et l'effacerait. Règles pures : irtLinks.ts.
import { supabase } from './supabase'
import { parseCta, type CtaDomain } from './irtLinks'

const ROW = '__sf_cta__'
type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const cacheKey = (s: Scope) => `sf-irt-cta-domain:${rowOf(s).scope_id}`
export function cachedCta(s: Scope): CtaDomain { try { return parseCta(JSON.parse(localStorage.getItem(cacheKey(s)) ?? '{}')) } catch { return parseCta(null) } }
/** Domaine de l'espace (la modification la plus récente gagne : une saisie pas encore envoyée n'est pas écrasée).
 *  null = lecture impossible → on garde ce qu'on a. */
export async function pullCta(s: Scope): Promise<CtaDomain | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', ROW).maybeSingle()
  if (error) return null
  const remote = parseCta(data?.accounts), local = cachedCta(s)
  const best = local.at > remote.at ? local : remote
  try { localStorage.setItem(cacheKey(s), JSON.stringify(best)) } catch { /* plein */ }
  return best
}
/** Enregistre les domaines (par défaut + par marché) pour tout l'espace. `shared` = false si l'envoi a échoué (gardé
 *  sur ce navigateur). */
export async function saveCta(s: Scope, next: Pick<CtaDomain, 'domain' | 'domains' | 'phones' | 'groups'>, by: string | null): Promise<{ cta: CtaDomain; shared: boolean }> {
  const cta: CtaDomain = { ...parseCta({ domain: next.domain, domains: next.domains, phones: next.phones, groups: next.groups }), at: Date.now(), by }
  try { localStorage.setItem(cacheKey(s), JSON.stringify(cta)) } catch { /* plein */ }
  const { error } = await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: ROW, accounts: cta, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
  return { cta, shared: !error }
}
