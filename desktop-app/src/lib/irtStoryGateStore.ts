// Story CTA réservée aux comptes éligibles — côté PAGE : réglage et comptes éligibles de l'espace (ligne sentinelle
// `__sf_storyok__` de `iremotech_device_meta`, colonne `accounts`, aucun SQL). Règles pures : irtStoryGate.ts.
import { supabase } from './supabase'
import { STORY_GATE_ROW, parseGate, mergeGate, type StoryGate } from './irtStoryGate'

type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const cacheKey = (s: Scope) => `sf-irt-storygate:${rowOf(s).scope_id}`
export function cachedGate(s: Scope): StoryGate { try { return parseGate(JSON.parse(localStorage.getItem(cacheKey(s)) ?? 'null')) } catch { return parseGate(null) } }
const keep = (s: Scope, g: StoryGate) => { try { localStorage.setItem(cacheKey(s), JSON.stringify(g)) } catch { /* plein */ } }
/** État de l'espace, fusionné avec celui gardé par ce navigateur. null = lecture impossible. */
export async function pullGate(s: Scope): Promise<StoryGate | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', STORY_GATE_ROW).maybeSingle()
  if (error) return null
  const g = mergeGate(parseGate(data?.accounts), cachedGate(s))
  keep(s, g)
  return g
}
let chain: Promise<unknown> = Promise.resolve()
/** Enregistre (relit puis fusionne : deux PC ne s'écrasent pas). Renvoie l'état enregistré. */
export function saveGate(s: Scope, g: StoryGate): Promise<StoryGate> {
  keep(s, g)
  const job = chain.then(async () => {
    const all = mergeGate(await pullGate(s) ?? g, g)
    keep(s, all)
    await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: STORY_GATE_ROW, accounts: all, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return all
  }).catch(() => g)
  chain = job
  return job
}
