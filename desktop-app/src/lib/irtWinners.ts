// Historique des WINNERS (Reels ≥ 10 000 vues) des 30 derniers jours (demande du propriétaire, 02/12/2026 : « voir les
// winners jusqu'aux 30 derniers jours »). Les stats d'un compte ne gardent que ses 12 derniers Reels (`IgStat.recent`) :
// un winner en sortait au bout de quelques jours. Chaque fois que les stats sont chargées, ses winners sont recopiés ici
// (vues mises à jour, miniature la plus récente) et gardés 30 jours. Rangé dans la ligne sentinelle `__sf_winners__` de
// `iremotech_device_meta` (colonne `accounts`, aucun SQL), fusion « plus de vues gagne ». Fonctions pures + tests.
import { supabase } from './supabase'
import type { IgStat } from './irtStats'

export const WIN_MIN = 10_000
export const WIN_DAYS = 30
const WIN_ROW = '__sf_winners__'
const DAY = 864e5

/** Un winner gardé : compte, date de publication, vues (les plus hautes lues), miniature (lien Instagram, expire). */
export interface WinRec { u: string; at: number; views: number; likes?: number; comments?: number; thumb?: string; seen: number }
export type WinArchive = Record<string, WinRec>   // clé = code du Reel

const clean = (raw: unknown): WinArchive => {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const out: WinArchive = {}
  for (const [code, v] of Object.entries(o)) {
    if (!/^[\w-]{5,40}$/.test(code) || !v || typeof v !== 'object') continue
    const r = v as Record<string, unknown>
    const at = Number(r.at) || 0, views = Number(r.views) || 0, u = String(r.u ?? '').toLowerCase()
    if (!u || !at || views < WIN_MIN) continue
    const th = typeof r.thumb === 'string' && /^https:\/\/[a-z0-9.-]+\.(cdninstagram\.com|fbcdn\.net)\//i.test(r.thumb) && r.thumb.length < 1200 ? r.thumb : undefined
    out[code] = { u, at, views, ...(Number.isFinite(r.likes) ? { likes: Number(r.likes) } : {}), ...(Number.isFinite(r.comments) ? { comments: Number(r.comments) } : {}), ...(th ? { thumb: th } : {}), seen: Number(r.seen) || at }
  }
  return out
}
export const parseWinners = clean

/** Fusion de deux historiques : un Reel une fois, les vues les plus hautes gagnent (miniature la plus récente gardée),
 *  publiés il y a plus de 30 jours retirés. Pure. */
export function mergeWinners(a: WinArchive, b: WinArchive, now = Date.now()): WinArchive {
  const out: WinArchive = {}
  for (const src of [a, b]) for (const [code, w] of Object.entries(src)) {
    if (now - w.at > WIN_DAYS * DAY) continue
    const cur = out[code]
    if (!cur) { out[code] = w; continue }
    const best = w.views >= cur.views ? w : cur, other = best === w ? cur : w
    out[code] = { ...best, thumb: (w.seen >= cur.seen ? w.thumb : cur.thumb) ?? best.thumb ?? other.thumb, seen: Math.max(w.seen, cur.seen) }
  }
  return out
}

/** Winners présents dans les stats (Reels ≥ 10 000 vues des 30 derniers jours) ajoutés à l'historique. `changed` = un
 *  nouveau winner, ou des vues qui ont augmenté d'au moins 5 % (évite d'écrire à chaque ouverture). Pure. */
export function harvestWinners(stats: Record<string, IgStat>, prev: WinArchive, now = Date.now()): { next: WinArchive; changed: boolean } {
  const found: WinArchive = {}
  for (const [u, s] of Object.entries(stats)) {
    const seen = Date.parse(s.at) || now
    for (const r of s.recent ?? []) {
      if (!r.code || r.views < WIN_MIN || now - r.at > WIN_DAYS * DAY) continue
      found[r.code] = { u: u.toLowerCase(), at: r.at, views: r.views, ...(r.likes != null ? { likes: r.likes } : {}), ...(r.comments != null ? { comments: r.comments } : {}), ...(r.thumb ? { thumb: r.thumb } : {}), seen }
    }
  }
  const changed = Object.entries(found).some(([code, w]) => !prev[code] || w.views >= prev[code].views * 1.05)
  return { next: mergeWinners(prev, found, now), changed }
}

// ── stockage partagé ─────────────────────────────────────────────────────────────────────────────────────────────
type Scope = { orgId: string | null; userId: string }
const row = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
export async function pullWinners(s: Scope): Promise<WinArchive | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', row(s).scope_id).eq('device_id', WIN_ROW).maybeSingle()
  return error ? null : mergeWinners({}, clean(data?.accounts))
}
let chain: Promise<unknown> = Promise.resolve()
/** Ajoute des winners : relit l'historique partagé, fusionne, enregistre (écritures en file, jamais d'écrasement). */
export function saveWinners(s: Scope, add: WinArchive): Promise<WinArchive> {
  const run = chain.then(async () => {
    const cur = (await pullWinners(s).catch(() => null)) ?? {}
    const next = mergeWinners(cur, add)
    await supabase.from('iremotech_device_meta').upsert({ ...row(s), device_id: WIN_ROW, accounts: next, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return next
  })
  chain = run.catch(() => undefined)
  return run
}
