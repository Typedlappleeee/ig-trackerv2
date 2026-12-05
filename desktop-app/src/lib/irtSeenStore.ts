// Comptes plus détectés sur leur iPhone depuis 48 h — côté PAGE : chaque liste des comptes lue à l'écran pendant une
// automatisation lancée sur ce PC est notée dans la ligne partagée `__sf_seen__` de `iremotech_device_meta` (colonne
// `accounts`, aucun SQL), la même que celle du programme serveur. Règles pures : irtSeen.ts.
import { supabase } from './supabase'
import { SEEN_ROW, parseSeen, applyRead, devEntries, withDevEntries, worthSaving, type SeenState } from './irtSeen'

type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
async function pull(s: Scope): Promise<SeenState | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', SEEN_ROW).maybeSingle()
  return error ? null : parseSeen(data?.accounts)
}
/** État partagé des comptes vus / manquants (null = illisible) — sert à ne pas retirer un compte vu à l'écran APRÈS la
 *  dernière lecture iRemoTech (mise à jour automatique de la liste, BlowAutoPilot.tsx). */
export const pullSeenState = (s: Scope) => pull(s)
let chain: Promise<unknown> = Promise.resolve()
/** Note une lecture des comptes d'un iPhone (`full` = lecture fiable : les absents comptent). Renvoie les comptes à
 *  retirer (manquants depuis 48 h) et la liste sans eux ; null = ligne partagée illisible, rien n'est conclu. Les
 *  lectures passent une par une ; seules les entrées de CET iPhone sont réécrites (relues juste avant). */
export function noteSeenRead(s: Scope, dev: string, list: string[], read: string[], full: boolean, same?: (a: string, b: string) => boolean): Promise<{ gone: string[]; list: string[] } | null> {
  const at = Date.now()
  const job = chain.then(async () => {
    const st = await pull(s)
    if (!st) return null
    const out = applyRead(st, dev, list, read, at, full, same)
    if (!out.gone.length && !worthSaving(st, out.state, dev, at)) return { gone: [], list }
    const next = withDevEntries(await pull(s) ?? st, dev, devEntries(out.state, dev))
    const { error } = await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: SEEN_ROW, accounts: next, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return error ? null : { gone: out.gone, list: out.list }
  }).catch(() => null)
  chain = job
  return job
}
