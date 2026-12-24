// Reels cachés de la vue « 🏆 Reels » — côté PAGE : liste de l'espace (ligne sentinelle `__sf_hidden_reels__` de
// `iremotech_device_meta`, colonne `accounts`, aucun SQL). Règles pures : irtHiddenReels.ts.
import { supabase } from './supabase'
import { HIDDEN_REELS_ROW, parseHidden, mergeHidden, type HiddenReels } from './irtHiddenReels'

type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const cacheKey = (s: Scope) => `sf-irt-hidden-reels:${rowOf(s).scope_id}`
export function cachedHidden(s: Scope): HiddenReels { try { return mergeHidden({}, parseHidden(JSON.parse(localStorage.getItem(cacheKey(s)) ?? 'null'))) } catch { return {} } }
const keep = (s: Scope, h: HiddenReels) => { try { localStorage.setItem(cacheKey(s), JSON.stringify(h)) } catch { /* plein */ } }
/** Liste de l'espace, fusionnée avec celle gardée par ce navigateur. null = lecture impossible. */
export async function pullHidden(s: Scope): Promise<HiddenReels | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', HIDDEN_REELS_ROW).maybeSingle()
  if (error) return null
  const h = mergeHidden(parseHidden(data?.accounts), cachedHidden(s))
  keep(s, h)
  return h
}
let chain: Promise<unknown> = Promise.resolve()
/** Enregistre (relit puis fusionne : deux PC ne s'écrasent pas). Renvoie la liste enregistrée ; null = pas écrite. */
export function saveHidden(s: Scope, h: HiddenReels): Promise<HiddenReels | null> {
  keep(s, h)
  const job = chain.then(async () => {
    const cur = await pullHidden(s)
    if (!cur) return null                       // base illisible : rien n'est écrit (la liste partagée serait écrasée)
    const all = mergeHidden(cur, h)
    keep(s, all)
    const { error } = await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: HIDDEN_REELS_ROW, accounts: all, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return error ? null : all
  }).catch(() => null)
  chain = job
  return job
}
