// Comptes passés en professionnel par ScaleFlow : ligne sentinelle `__sf_pro__` de `iremotech_device_meta` (colonne
// `accounts`, { compte : heure }, aucun SQL). Sert à afficher « PRO » tout de suite, sans attendre le prochain statut
// Instagram (scan quotidien). Écrite par la page (Setup lancé sur ce PC) et par le programme serveur (`wpro`).
// Règles pures : irtPro.ts.
import { supabase } from './supabase'
import { PRO_ROW, parseProMarks, mergeProMarks, type ProMarks } from './irtPro'

type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const cacheKey = (s: Scope) => `sf-irt-pro:${rowOf(s).scope_id}`
export function cachedProMarks(s: Scope): ProMarks { try { return parseProMarks(JSON.parse(localStorage.getItem(cacheKey(s)) ?? '{}')) } catch { return {} } }
const keep = (s: Scope, m: ProMarks) => { try { localStorage.setItem(cacheKey(s), JSON.stringify(m)) } catch { /* plein */ } }
/** Marques de l'espace (fusionnées avec celles gardées par ce navigateur). null = lecture impossible. */
export async function pullProMarks(s: Scope): Promise<ProMarks | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', PRO_ROW).maybeSingle()
  if (error) return null
  const all = mergeProMarks(parseProMarks(data?.accounts), cachedProMarks(s))
  keep(s, all)
  return all
}
let chain: Promise<unknown> = Promise.resolve()
/** Marque un compte « professionnel » maintenant (relu puis fusionné : deux PC ne s'écrasent pas). Renvoie les marques. */
export function saveProMark(s: Scope, username: string): Promise<ProMarks> {
  const mine = parseProMarks({ [username]: Date.now() })
  keep(s, mergeProMarks(cachedProMarks(s), mine))
  const job = chain.then(async () => {
    const all = mergeProMarks(await pullProMarks(s) ?? cachedProMarks(s), mine)
    keep(s, all)
    await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: PRO_ROW, accounts: all, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return all
  }).catch(() => cachedProMarks(s))
  chain = job
  return job
}
