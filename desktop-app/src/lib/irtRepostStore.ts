// Winners repostés chaque jour — côté PAGE : état partagé (ligne sentinelle `__sf_reposts__` de `iremotech_device_meta`,
// colonne `accounts`, aucun SQL) et copies prêtes dans « Winners/<code> ». Règles pures : irtWinnerRepost.ts.
import { supabase } from './supabase'
import { REPOST_ROW, parseRepostState, mergeReposts, winnerFolder, legacyEnabled, type RepostState } from './irtWinnerRepost'

type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const cacheKey = (s: Scope) => `sf-irt-reposts:${rowOf(s).scope_id}`
export function cachedReposts(s: Scope): RepostState { try { return parseRepostState(JSON.parse(localStorage.getItem(cacheKey(s)) ?? 'null')) } catch { return parseRepostState(null) } }
const keep = (s: Scope, st: RepostState) => { try { localStorage.setItem(cacheKey(s), JSON.stringify(st)) } catch { /* plein */ } }
/** État de l'espace (fusionné avec celui gardé par ce navigateur). null = lecture impossible. */
export async function pullReposts(s: Scope): Promise<RepostState | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', REPOST_ROW).maybeSingle()
  if (error) return null
  const st = mergeReposts(parseRepostState(data?.accounts), cachedReposts(s))
  if (legacyEnabled(data?.accounts)) {
    // écrite par la 1re version (activée d'office) : on écrit « désactivé » une fois, pour que les onglets restés sur
    // cette version arrêtent aussi (ils lisent `enabled !== false`)
    const off: RepostState = { ...st, enabled: false, enabledAt: Date.now(), at: Date.now() }
    keep(s, off)
    await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: REPOST_ROW, accounts: off, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return off
  }
  keep(s, st)
  return st
}
let chain: Promise<unknown> = Promise.resolve()
/** Enregistre (relit puis fusionne : deux PC ne s'écrasent pas). Renvoie l'état enregistré. */
export function saveReposts(s: Scope, st: RepostState): Promise<RepostState> {
  keep(s, st)
  const job = chain.then(async () => {
    const all = mergeReposts(await pullReposts(s) ?? st, st)
    keep(s, all)
    await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: REPOST_ROW, accounts: all, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return all
  }).catch(() => st)
  chain = job
  return job
}
export interface CopyRef { id: string; title: string; storage_path: string | null; file_url: string | null; used_count: number | null }
/** Copies spoofées jamais publiées d'un winner (dossier « Winners/<code> »), les plus anciennes d'abord. */
export async function readyCopies(s: Scope, code: string, avoid: Set<string> = new Set()): Promise<CopyRef[]> {
  let q = supabase.from('content_bank').select('id,title,storage_path,file_url,used_count,created_at').eq('folder', winnerFolder(code)).is('deleted_at', null).ilike('title', '% · copie %').order('created_at', { ascending: true }).limit(50)
  q = s.orgId ? q.eq('org_id', s.orgId) : q.eq('user_id', s.userId).is('org_id', null)
  const { data, error } = await q
  if (error) return []
  return ((data ?? []) as CopyRef[]).filter(r => (r.used_count ?? 0) === 0 && !avoid.has(r.id))
}
