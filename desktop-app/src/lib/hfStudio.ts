// STUDIO LIBRE (super-admin seulement — demande du propriétaire, 13/12/2026 : « générer n'importe quel contenu avec
// n'importe quel Higgsfield, le résultat s'affiche que pour moi ») : file des générations et rangement PRIVÉ.
// Rangement = ligne sentinelle `__sf_hfstudio__` de `iremotech_device_meta` dans l'espace PERSONNEL du compte
// (`scope_id` = id de l'utilisateur, `is_org` = false) : la politique de la table ne la montre qu'à lui (jamais à
// l'agence). Cache dans ce navigateur. Moteur : genjutsuHF.ts (`studioGenerate`, `studioPoll`). Règles pures + tests.
import { supabase } from './supabase'
import type { HfCatalogModel, HfParam } from './genjutsuHF'

export const STUDIO_ROW = '__sf_hfstudio__'
export const STUDIO_MAX = 300
export type StudioKind = 'image' | 'video' | 'genjutsu'   // genjutsu = rendu Genjutsu / WAN 3.0 (résultat vidéo)
export interface StudioJob {
  id: string
  at: number                       // lancement
  upd: number                      // dernière modification (fusion : la plus récente gagne)
  account: string
  kind: StudioKind
  model: string
  modelName: string
  prompt: string
  params: Record<string, unknown>  // paramètres envoyés (sans les médias)
  refs: number                     // références jointes
  status: 'running' | 'done' | 'failed'
  jobIds: string[]
  urls: string[]
  error?: string | null
  credits?: number | null
}

/** Valeur d'un champ de paramètre → valeur envoyée (vide = rien, nombre / booléen convertis). Pure. */
export function paramValue(p: HfParam, raw: unknown): unknown {
  if (raw === undefined || raw === null || raw === '') return undefined
  if (p.type === 'bool') return raw === true || raw === 'true'
  if (p.type === 'number') { const n = Number(raw); if (!Number.isFinite(n)) return undefined; return Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, n)) }
  if (p.type === 'string_array') return String(raw).split(',').map(s => s.trim()).filter(Boolean)
  return String(raw)
}

/** Paramètres de la génération : modèle, prompt, format, réglages du modèle (seulement ceux qu'il connaît), médias, et
 *  paramètres en plus écrits à la main (JSON). Renvoie une erreur lisible si le JSON est faux. Pure. */
export function buildStudioParams(m: Pick<HfCatalogModel, 'id' | 'params' | 'aspects'>, o: { prompt: string; aspect?: string; values: Record<string, unknown>; medias: { value: string; role: string }[]; extra?: string; count?: number }): { params: Record<string, unknown> } | { error: string } {
  const params: Record<string, unknown> = { model: m.id }
  if (o.prompt.trim()) params.prompt = o.prompt.trim()
  if (o.aspect && (m.aspects.includes(o.aspect) || !m.aspects.length)) params.aspect_ratio = o.aspect
  for (const p of m.params) { const v = paramValue(p, o.values[p.name]); if (v !== undefined) params[p.name] = v }
  if (o.medias.length) params.medias = o.medias
  if (o.count && o.count > 1) params.count = Math.min(4, Math.round(o.count))
  if (o.extra?.trim()) {
    let x: unknown
    try { x = JSON.parse(o.extra) } catch { return { error: 'Paramètres en plus : JSON illisible (ex. {"seed": 42}).' } }
    if (!x || typeof x !== 'object' || Array.isArray(x)) return { error: 'Paramètres en plus : il faut un objet JSON, ex. {"seed": 42}.' }
    Object.assign(params, x)
  }
  const missing = m.params.filter(p => p.required && params[p.name] === undefined).map(p => p.name)
  if (missing.length) return { error: `Paramètre obligatoire pour ce modèle : ${missing.join(', ')}.` }
  return { params }
}

/** Contenu de la ligne → file propre (les plus récentes d'abord, STUDIO_MAX au plus). Pure. */
export function parseStudio(raw: unknown): StudioJob[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { list?: unknown }).list) ? (raw as { list: unknown[] }).list : []
  return list.filter((j): j is StudioJob => !!j && typeof j === 'object' && typeof (j as StudioJob).id === 'string' && Array.isArray((j as StudioJob).jobIds) && Array.isArray((j as StudioJob).urls))
    .sort((a, b) => b.at - a.at).slice(0, STUDIO_MAX)
}
/** Deux files → une seule (même génération : la plus récemment modifiée gagne ; une génération retirée n'est pas
 *  ressuscitée si `removed` la cite). Pure. */
export function mergeStudio(a: StudioJob[], b: StudioJob[], removed: string[] = []): StudioJob[] {
  const by = new Map<string, StudioJob>()
  for (const j of [...a, ...b]) { const cur = by.get(j.id); if (!cur || (j.upd ?? 0) > (cur.upd ?? 0)) by.set(j.id, j) }
  return [...by.values()].filter(j => !removed.includes(j.id)).sort((x, y) => y.at - x.at).slice(0, STUDIO_MAX)
}

/* ── rangement privé ── */
const cacheKey = (userId: string) => `sf-hfstudio:${userId}`
export function cachedStudio(userId: string): StudioJob[] { try { return parseStudio(JSON.parse(localStorage.getItem(cacheKey(userId)) ?? '{}')) } catch { return [] } }
const keep = (userId: string, list: StudioJob[]) => { try { localStorage.setItem(cacheKey(userId), JSON.stringify({ list })) } catch { /* plein */ } }
/** File gardée pour CE compte (relue puis fusionnée avec ce navigateur). null = lecture impossible. */
export async function pullStudio(userId: string): Promise<StudioJob[] | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', userId).eq('is_org', false).eq('device_id', STUDIO_ROW).maybeSingle()
  if (error) return null
  const all = mergeStudio(parseStudio(data?.accounts), cachedStudio(userId))
  keep(userId, all)
  return all
}
let chain: Promise<unknown> = Promise.resolve()
/** Enregistre la file (relue avant : deux onglets ne s'écrasent pas). */
export function saveStudio(userId: string, list: StudioJob[], removed: string[] = []): Promise<StudioJob[]> {
  keep(userId, mergeStudio(cachedStudio(userId), list, removed))
  const job = chain.then(async () => {
    const all = mergeStudio(await pullStudio(userId) ?? cachedStudio(userId), list, removed)
    keep(userId, all)
    await supabase.from('iremotech_device_meta').upsert({ scope_id: userId, is_org: false, device_id: STUDIO_ROW, accounts: { list: all }, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return all
  }).catch(() => cachedStudio(userId))
  chain = job
  return job
}
