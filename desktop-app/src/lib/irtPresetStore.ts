// Presets de lancement PARTAGÉS dans l'espace : ligne sentinelle `__sf_presets__` de `iremotech_device_meta` (colonne
// `accounts` = `{ list: […] }`, aucun SQL). Chaque écriture relit la ligne juste avant (un preset créé par un collègue
// entre-temps n'est pas perdu). Règles pures : irtPresets.ts.
import { supabase } from './supabase'
import { parsePresets, upsertPreset, removePreset, type PostingPreset } from './irtPresets'

const ROW = '__sf_presets__'
type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const cacheKey = (s: Scope) => `sf-irt-presets:${rowOf(s).scope_id}`
const cache = (s: Scope, list: PostingPreset[]) => { try { localStorage.setItem(cacheKey(s), JSON.stringify({ list })) } catch { /* plein */ } }

export function cachedPresets(s: Scope): PostingPreset[] { try { return parsePresets(JSON.parse(localStorage.getItem(cacheKey(s)) ?? '{}')) } catch { return [] } }
/** Presets de l'espace ; null = lecture impossible (on garde ce qu'on a). */
export async function pullPresets(s: Scope): Promise<PostingPreset[] | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', ROW).maybeSingle()
  if (error) return null
  const list = parsePresets(data?.accounts)
  cache(s, list)
  return list
}
async function write(s: Scope, change: (list: PostingPreset[]) => PostingPreset[]): Promise<{ list: PostingPreset[]; shared: boolean }> {
  const fresh = await pullPresets(s)
  const list = change(fresh ?? cachedPresets(s))
  cache(s, list)
  if (fresh === null) return { list, shared: false }   // base illisible : gardé sur ce navigateur, rien n'est écrasé
  const { error } = await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: ROW, accounts: { list }, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
  return { list, shared: !error }
}
/** Enregistre (crée ou remplace) un preset pour toute l'équipe. `shared` = false si l'envoi a échoué. */
export const savePreset = (s: Scope, p: PostingPreset, by: string | null) => write(s, l => upsertPreset(l, { ...p, name: p.name.trim(), at: Date.now(), by }))
export const deletePreset = (s: Scope, id: string) => write(s, l => removePreset(l, id))
