// Comptes dont ScaleFlow a mis le lien en bio : ligne sentinelle `__sf_biolink__` de `iremotech_device_meta` (colonne
// `accounts`, { compte : { link, at } }, aucun SQL). Sert à afficher « 🔗 en bio » tout de suite, sans attendre la
// prochaine lecture des stats. Écrite par la page (Setup lancé sur ce PC) et par le programme serveur (`wbiolink`).
// Règles pures : irtBioLink.ts. Même fonctionnement que irtProStore.ts.
import { supabase } from './supabase'
import { BIO_ROW, parseBioMarks, mergeBioMarks, type BioMarks } from './irtBioLink'

type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const cacheKey = (s: Scope) => `sf-irt-biolink:${rowOf(s).scope_id}`
export function cachedBioMarks(s: Scope): BioMarks { try { return parseBioMarks(JSON.parse(localStorage.getItem(cacheKey(s)) ?? '{}')) } catch { return {} } }
const keep = (s: Scope, m: BioMarks) => { try { localStorage.setItem(cacheKey(s), JSON.stringify(m)) } catch { /* plein */ } }
/** Marques de l'espace (fusionnées avec celles gardées par ce navigateur). null = lecture impossible. */
export async function pullBioMarks(s: Scope): Promise<BioMarks | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', BIO_ROW).maybeSingle()
  if (error) return null
  const all = mergeBioMarks(parseBioMarks(data?.accounts), cachedBioMarks(s))
  keep(s, all)
  return all
}
let chain: Promise<unknown> = Promise.resolve()
/** Marque « lien mis en bio » maintenant (relu puis fusionné : deux PC ne s'écrasent pas). Renvoie les marques. */
export function saveBioMark(s: Scope, username: string, link: string): Promise<BioMarks> {
  const mine = parseBioMarks({ [username]: { link, at: Date.now() } })
  keep(s, mergeBioMarks(cachedBioMarks(s), mine))
  const job = chain.then(async () => {
    const all = mergeBioMarks(await pullBioMarks(s) ?? cachedBioMarks(s), mine)
    keep(s, all)
    await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: BIO_ROW, accounts: all, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return all
  }).catch(() => cachedBioMarks(s))
  chain = job
  return job
}
