// Story CTA seulement sur les comptes ÉLIGIBLES (demande du propriétaire, 17/12/2026 : « pour Story CTA, mettre les CTA
// que sur les comptes éligibles — compte éligible = compte ayant fait un Reel à + 2k vues — une fois fait, le compte est
// éligible et poste des Stories à vie »).
//
// Un compte devient éligible le jour où une lecture de ses stats lui trouve un Reel au seuil (2 000 vues par défaut), et
// le RESTE : il est noté dans la ligne partagée `__sf_storyok__` de `iremotech_device_meta` (colonne `accounts`, aucun
// SQL), parce que les stats ne gardent que ses 12 derniers Reels. Le réglage (activé ou non, seuil) est dans la même
// ligne, commun à tout l'espace. Désactivé = la Story CTA part sur tous les comptes cochés, comme avant.
// Un container de jailbreak (sans « @ ») n'a pas de nom de compte : il n'est pas filtré.
// Règles pures, testées dans irtStoryGate.test.ts ; lecture / écriture côté page dans irtStoryGateStore.ts, côté serveur
// par `wrstorygate` / `wrstoryok` de worker.mjs (VERSION 25).
export const STORY_GATE_ROW = '__sf_storyok__'
export const STORY_MIN_VIEWS = 2000
export interface StoryOk { at: number; views: number; code?: string }
export interface StoryGate { on: boolean; min: number; at: number; by?: string; ok: Record<string, StoryOk> }
/** Ce qu'il faut des stats d'un compte : ses derniers Reels et son Reel le plus vu. */
export type GateStat = { recent?: { views?: number; code?: string }[]; top?: { views?: number; code?: string } | null; viral48?: { views?: number; code?: string }[] } | null | undefined

export const emptyGate = (): StoryGate => ({ on: false, min: STORY_MIN_VIEWS, at: 0, ok: {} })
export const gateUser = (name: string) => name.trim().replace(/^@/, '').toLowerCase()
const cleanMin = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 1 ? Math.min(n, 10_000_000) : STORY_MIN_VIEWS }
const MAX_OK = 5000

/** Ligne lue en base → état propre (tout ce qui est mal formé est ignoré). Pure. */
export function parseGate(raw: unknown): StoryGate {
  const g = emptyGate()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return g
  const r = raw as Record<string, unknown>
  g.on = r.on === true
  g.min = cleanMin(r.min)
  g.at = Number(r.at) > 0 ? Number(r.at) : 0
  if (typeof r.by === 'string' && r.by) g.by = r.by.slice(0, 80)
  if (r.ok && typeof r.ok === 'object' && !Array.isArray(r.ok)) for (const [k, v] of Object.entries(r.ok as Record<string, unknown>)) {
    const u = gateUser(k), o = v as Partial<StoryOk> | null
    if (!u || !o || !(Number(o.at) > 0)) continue
    g.ok[u] = { at: Number(o.at), views: Math.max(0, Math.round(Number(o.views) || 0)), ...(typeof o.code === 'string' && o.code ? { code: o.code } : {}) }
  }
  return g
}
/** Fusion de deux états : le réglage le plus récent gagne, les comptes éligibles s'ajoutent (jamais retirés). Pure. */
export function mergeGate(a: StoryGate, b: StoryGate): StoryGate {
  const set = b.at > a.at ? b : a
  const ok: Record<string, StoryOk> = { ...a.ok }
  for (const [u, o] of Object.entries(b.ok)) {
    const cur = ok[u]
    ok[u] = !cur ? o : { at: Math.min(cur.at, o.at), views: Math.max(cur.views, o.views), ...((o.views > cur.views ? o.code : cur.code) ? { code: o.views > cur.views ? o.code : cur.code } : {}) }
  }
  const kept = Object.entries(ok).length > MAX_OK ? Object.fromEntries(Object.entries(ok).sort((x, y) => y[1].at - x[1].at).slice(0, MAX_OK)) : ok
  return { on: set.on, min: set.min, at: set.at, ...(set.by ? { by: set.by } : {}), ok: kept }
}
/** Reel le plus vu parmi ce que les stats gardent d'un compte. null = aucun Reel lu. Pure. */
export function bestReel(stat: GateStat): { views: number; code?: string } | null {
  let best: { views: number; code?: string } | null = null
  const see = (r: { views?: number; code?: string } | null | undefined) => { const v = Number(r?.views); if (Number.isFinite(v) && (!best || v > best.views)) best = { views: v, ...(r?.code ? { code: r.code } : {}) } }
  for (const r of stat?.recent ?? []) see(r)
  for (const r of stat?.viral48 ?? []) see(r)
  see(stat?.top)
  return best
}
/** Compte éligible : déjà noté (à vie), ou un Reel au seuil dans ses stats du moment. Pure. */
export function eligible(gate: StoryGate, name: string, stat?: GateStat): boolean {
  if (gate.ok[gateUser(name)]) return true
  const b = bestReel(stat)
  return !!b && b.views >= gate.min
}
/** Note les comptes devenus éligibles d'après les stats lues. Renvoie le MÊME objet quand il n'y a rien de neuf. Pure. */
export function harvestGate(gate: StoryGate, stats: Record<string, GateStat>, now: number): StoryGate {
  let ok: Record<string, StoryOk> | null = null
  for (const [k, s] of Object.entries(stats)) {
    const u = gateUser(k)
    if (!u || gate.ok[u]) continue
    const b = bestReel(s)
    if (!b || b.views < gate.min) continue
    ok ??= { ...gate.ok }
    ok[u] = { at: now, views: Math.round(b.views), ...(b.code ? { code: b.code } : {}) }
  }
  return ok ? { ...gate, ok } : gate
}
/** Tri des comptes d'une Story CTA : `keep` = à publier, `held` = pas encore éligibles. Règle coupée = tous gardés ;
 *  un container sans « @ » (jailbreak) est toujours gardé. Pure. */
export function gateTargets(gate: StoryGate, targets: readonly string[], statOf: (user: string) => GateStat): { keep: string[]; held: string[] } {
  if (!gate.on) return { keep: [...targets], held: [] }
  const keep: string[] = [], held: string[] = []
  for (const c of targets) (!c.startsWith('@') || eligible(gate, c, statOf(gateUser(c))) ? keep : held).push(c)
  return { keep, held }
}
const fr = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
/** Ligne de journal pour les comptes laissés de côté. */
export const gateNote = (held: readonly string[], min: number) => `⏸ ${held.length} compte(s) pas encore éligible(s) à la Story CTA (aucun Reel à ${fr(min)} vues) : ${held.slice(0, 12).join(', ')}${held.length > 12 ? '…' : ''}`
/** Journal de la page quand aucun compte coché n'est éligible. */
export const gateNoneLog = (n: number, min: number) => `⚠ Story CTA : aucun des ${n} compte(s) cochés n’est éligible (il faut un Reel à ${fr(min)} vues) : rien à publier`
/** Message quand aucun compte visé n'est éligible. */
export const gateNone = (n: number, min: number) => `aucun des ${n} compte(s) visés n’est éligible à la Story CTA (il faut un Reel à ${fr(min)} vues) : rien à publier`
