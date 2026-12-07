// Page « Références » : lecture / écriture des références de chaque modèle de la Banque (comptes Instagram exemples
// `ref:<compte>` et liens photos `reflink:<lien>`, tags de la ligne sentinelle de la modèle — règles pures dans
// bankSpaces.ts). Une seule écriture par modification (tags relus juste avant, rien d'autre n'est touché).
import { supabase } from './supabase'
import { FOLDER_SENTINEL, ensureBankFolder, normPath, type BankScope } from './bankFolders'
import { COMMON_SPACE, MODEL_TAG, OTHER_TAG, marketsOfTags, refAccountsOfTags, refLinksOfTags, type ModelMarket } from './bankSpaces'

export interface ModelRef { model: string; markets: ModelMarket[]; accounts: string[]; links: string[] }
/** Références GÉNÉRALES, sans modèle (demande du propriétaire du 07/12/2026 : « pas être obligé de choisir une modèle »).
 *  Rangées sur une ligne sentinelle SANS dossier (folder null, titre vide, tag `GENERAL_TAG`) : aucun dossier n'apparaît
 *  dans la Banque et aucun lecteur ne la prend pour un média (notes = sentinelle, ni fichier ni lien). */
export const GENERAL_REFS = '__general__'
export const GENERAL_TAG = 'refs:general'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const scoped = (q: any, s: BankScope) => s.orgId ? q.eq('org_id', s.orgId) : q.eq('user_id', s.userId).is('org_id', null)

/** Modèles de la Banque (hors banques « hors modèle ») avec leurs références, A → Z. */
export async function loadModelRefs(s: BankScope): Promise<ModelRef[]> {
  const { data, error } = await scoped(supabase.from('content_bank').select('folder, tags').eq('notes', FOLDER_SENTINEL).contains('tags', [MODEL_TAG]), s)
  if (error) throw new Error(error.message)
  const by = new Map<string, string[]>()
  for (const r of (data ?? []) as { folder: string | null; tags: string[] | null }[]) {
    if (!r.folder) continue
    const m = normPath(r.folder)
    if (!m || m === COMMON_SPACE) continue
    by.set(m, [...new Set([...(by.get(m) ?? []), ...(r.tags ?? [])])])
  }
  const models = [...by.entries()].filter(([, t]) => !t.includes(OTHER_TAG))
    .map(([model, t]) => ({ model, markets: marketsOfTags(t), accounts: refAccountsOfTags(t), links: refLinksOfTags(t) }))
    .sort((a, b) => a.model.localeCompare(b.model, 'fr', { sensitivity: 'base', numeric: true }))
  const g = await scoped(supabase.from('content_bank').select('tags').eq('notes', FOLDER_SENTINEL).is('folder', null).contains('tags', [GENERAL_TAG]), s)
  if (g.error) throw new Error(g.error.message)
  const gt = [...new Set(((g.data ?? []) as { tags: string[] | null }[]).flatMap(r => r.tags ?? []))]
  return [{ model: GENERAL_REFS, markets: [], accounts: refAccountsOfTags(gt), links: refLinksOfTags(gt) }, ...models]
}

/** Lignes qui portent les références (celle de la modèle, ou la ligne générale — créée au 1er ajout). */
async function refRows(s: BankScope, model: string): Promise<{ id: string; tags: string[] | null }[]> {
  if (model === GENERAL_REFS) {
    const q = () => scoped(supabase.from('content_bank').select('id, tags').eq('notes', FOLDER_SENTINEL).is('folder', null).contains('tags', [GENERAL_TAG]), s)
    let { data, error } = await q()
    if (error) throw new Error(error.message)
    if (!(data ?? []).length) {
      const ins = await supabase.from('content_bank').insert({
        user_id: s.userId, org_id: s.orgId, title: '', folder: null, file_url: null, storage_path: null, thumbnail_path: null,
        duration: null, tags: [GENERAL_TAG], notes: FOLDER_SENTINEL,
      })
      if (ins.error) throw new Error(ins.error.message)
      ;({ data, error } = await q())
      if (error) throw new Error(error.message)
    }
    return (data ?? []) as { id: string; tags: string[] | null }[]
  }
  const p = normPath(model)
  if (!p) return []
  await ensureBankFolder(s, p)
  const { data, error } = await scoped(supabase.from('content_bank').select('id, tags').eq('notes', FOLDER_SENTINEL).eq('folder', p), s)
  if (error) throw new Error(error.message)
  return (data ?? []) as { id: string; tags: string[] | null }[]
}

/** Ajoute / retire des tags sur la ligne sentinelle de la modèle, ou la ligne générale (relue juste avant). */
export async function updateModelTags(s: BankScope, model: string, add: string[], remove: string[] = []): Promise<void> {
  for (const r of await refRows(s, model)) {
    const tags = (r.tags ?? []).filter(t => !remove.includes(t))
    for (const a of add) if (!tags.includes(a)) tags.push(a)
    const { error: e } = await supabase.from('content_bank').update({ tags }).eq('id', r.id)
    if (e) throw new Error(e.message)
  }
}
