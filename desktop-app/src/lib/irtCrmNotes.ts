// Suivi du manager, compte par compte : une étiquette (Winner / À surveiller / À couper / En pause) et une note libre,
// partagées dans l'agence. Rangées À PART dans la ligne sentinelle `__sf_crm__` de `iremotech_device_meta` (colonne
// `accounts`, aucun SQL) — pas dans les réglages d'équipe, qu'un ScaleFlow resté sur une ancienne version réécrirait sans
// elles. Écriture = relire, fusionner (pour chaque compte la modification la plus récente gagne), enregistrer.
import { supabase } from './supabase'

export type CrmTag = 'winner' | 'watch' | 'cut' | 'pause'
export interface CrmNote { tag?: CrmTag | null; note?: string; at: number; by?: string | null }
export type CrmNotes = Record<string, CrmNote>
export const CRM_TAGS: { k: CrmTag; label: string; icon: string; color: string }[] = [
  { k: 'winner', label: 'Winner', icon: '⭐', color: '#E9C46A' },
  { k: 'watch', label: 'À surveiller', icon: '👀', color: '#FB923C' },
  { k: 'cut', label: 'À couper', icon: '✂', color: '#F87171' },
  { k: 'pause', label: 'En pause', icon: '⏸', color: '#8B8B94' },
]
const TAGS = new Set(CRM_TAGS.map(t => t.k))

/** Lecture brute → notes propres (clé = identifiant du compte, sans « @ », en minuscules). Pure. */
export function parseNotes(raw: unknown): CrmNotes {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const out: CrmNotes = {}
  for (const [k, v] of Object.entries(o)) {
    if (!k || !v || typeof v !== 'object') continue
    const r = v as Record<string, unknown>, at = Number(r.at) || 0
    if (!at) continue
    out[k.toLowerCase()] = { tag: TAGS.has(r.tag as CrmTag) ? r.tag as CrmTag : null, note: typeof r.note === 'string' ? r.note.slice(0, 600) : '', at, by: typeof r.by === 'string' ? r.by.slice(0, 60) : null }
  }
  return out
}
/** Fusion : pour chaque compte, la modification la plus récente gagne (une note effacée efface aussi chez les autres). Pure. */
export function mergeNotes(a: CrmNotes, b: CrmNotes): CrmNotes {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.at >= out[k].at) out[k] = v
  return out
}
/** Notes vides depuis plus de 30 jours retirées (elles ne servent qu'à propager un effacement). Pure. */
export function pruneNotes(n: CrmNotes, now = Date.now()): CrmNotes {
  return Object.fromEntries(Object.entries(n).filter(([, v]) => v.tag || v.note?.trim() || now - v.at < 30 * 864e5))
}
export const hasNote = (n?: CrmNote | null) => !!n && (!!n.tag || !!n.note?.trim())

const ROW = '__sf_crm__'
type Scope = { orgId: string | null; userId: string }
const rowOf = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const cacheKey = (s: Scope) => `sf-irt-crm:${rowOf(s).scope_id}`
export function cachedNotes(s: Scope): CrmNotes { try { return parseNotes(JSON.parse(localStorage.getItem(cacheKey(s)) ?? '{}')) } catch { return {} } }
export async function pullNotes(s: Scope): Promise<CrmNotes | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', rowOf(s).scope_id).eq('device_id', ROW).maybeSingle()
  if (error) return null
  const n = mergeNotes(cachedNotes(s), parseNotes(data?.accounts))
  try { localStorage.setItem(cacheKey(s), JSON.stringify(n)) } catch { /* plein */ }
  return n
}
let chain: Promise<unknown> = Promise.resolve()
/** Enregistre l'étiquette / la note d'un compte (file d'écritures : jamais deux en même temps). Renvoie toutes les notes. */
export function saveNote(s: Scope, username: string, patch: { tag?: CrmTag | null; note?: string }, by: string | null): Promise<CrmNotes> {
  const u = username.replace(/^@/, '').toLowerCase()
  const run = chain.then(async () => {
    const fresh = (await pullNotes(s).catch(() => null)) ?? cachedNotes(s)
    const cur = fresh[u]
    const n = pruneNotes(mergeNotes(fresh, { [u]: { tag: patch.tag !== undefined ? patch.tag : cur?.tag ?? null, note: patch.note !== undefined ? patch.note.slice(0, 600) : cur?.note ?? '', at: Date.now(), by } }))
    try { localStorage.setItem(cacheKey(s), JSON.stringify(n)) } catch { /* plein */ }
    await supabase.from('iremotech_device_meta').upsert({ ...rowOf(s), device_id: ROW, accounts: n, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return n
  })
  chain = run.catch(() => undefined)
  return run
}
