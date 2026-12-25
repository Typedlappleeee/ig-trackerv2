// Stats Instagram (HikerAPI) des comptes iRemoTech, relues au plus une fois par 24 h et par compte (et à la demande) :
// abonnés / abonnements, Reels publiés ces 24 h et leurs vues, Reels > 5 000 vues en 48 h (mis en avant), Story en ligne
// avec ou sans lien. Partagées dans l'agence via les réglages d'équipe (`irtTeam.igstats`).
import { supabase } from './supabase'

const FN_URL = 'https://fvmkmkspfksscgqyvysl.supabase.co/functions/v1/run-scheduled-posts'

/** Un des derniers Reels du compte. `thumb` (lien Instagram, valable quelques jours) seulement pour les plus vus. */
export interface RecentReel { at: number; views: number; code?: string; likes?: number; comments?: number; thumb?: string }
export interface IgStat {
  username: string
  missing?: boolean                 // compte introuvable (supprimé / suspendu / renommé)
  followers?: number | null
  following?: number | null
  media?: number | null
  reels24?: number                  // Reels publiés ces dernières 24 h
  views24?: number                  // vues cumulées de ces Reels
  viral48?: { code: string; views: number; at: number }[]   // Reels ≥ 5 000 vues publiés ces 48 h
  top?: { code: string; views: number } | null              // Reel le plus vu (parmi les derniers)
  story?: boolean                   // Story en ligne
  storyLink?: boolean               // … avec un sticker lien (CTA)
  private?: boolean                 // compte passé en privé
  bio?: string[]                    // liens en bio lus sur le profil (sans https://) ; absent = pas lus
  recent?: RecentReel[]             // 12 derniers Reels (date, vues, code ; miniature des plus vus) → santé du compte, vue « Reels »
  at: string                        // date de la lecture
}

export type Health = 'banned' | 'private' | 'drop' | 'low' | 'ok' | 'unknown'
export const HEALTH_LABEL: Record<Health, string> = {
  banned: '🔴 Introuvable (suspendu, banni ou renommé)', private: '🟠 Compte privé', drop: '🟠 Portée en chute (shadowban possible)',
  low: '🟡 Portée très faible', ok: '🟢 OK', unknown: '—',
}
/** État d'un compte d'après ses stats : introuvable = suspendu / banni / renommé ; Reels récents (≥ 24 h, vues stabilisées)
 *  à moins d'un quart des précédents = portée en chute (shadowban possible) ; tous les Reels sous 30 vues = portée très
 *  faible. Indicatif : Instagram ne publie pas l'état « flag » d'un compte. Pure. */
export function accountHealth(s: IgStat | undefined, now = Date.now()): Health {
  if (!s) return 'unknown'
  if (s.missing) return 'banned'
  if (s.private) return 'private'
  const mature = (s.recent ?? []).filter(r => now - r.at >= 24 * 3600_000).sort((a, b) => b.at - a.at)
  const med = (v: number[]) => { const x = [...v].sort((a, b) => a - b); return x.length ? x[Math.floor(x.length / 2)] : 0 }
  if (mature.length >= 5) {
    const newest = med(mature.slice(0, 3).map(r => r.views)), older = med(mature.slice(3).map(r => r.views))
    if (older >= 200 && newest < older * 0.25) return 'drop'
  }
  if (mature.length >= 6 && mature.every(r => r.views < 30)) return 'low'
  return 'ok'
}
export const STATS_TTL = 24 * 3600_000
/** Raison du dernier échec de lecture (affichée sous le bouton « Relire les stats »), null si tout va bien. */
export let lastStatsError: string | null = null

/** Un Reel récent, nettoyé : code Instagram, compteurs, et miniature seulement si c'est un lien https d'Instagram. Pure. */
function compactReel(v: Record<string, unknown>): RecentReel {
  const code = typeof v.code === 'string' && /^[\w-]{5,40}$/.test(v.code) ? v.code : undefined
  const th = typeof v.thumb === 'string' && v.thumb.length < 1200 && /^https:\/\/[a-z0-9.-]+\.(cdninstagram\.com|fbcdn\.net)\//i.test(v.thumb) ? v.thumb : undefined
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined)
  return { at: Number(v.at) || 0, views: Number(v.views) || 0, ...(code ? { code } : {}), ...(n(v.likes) != null ? { likes: n(v.likes) } : {}), ...(n(v.comments) != null ? { comments: n(v.comments) } : {}), ...(code && th ? { thumb: th } : {}) }
}
/** Réponse brute du relais → stat compacte (miniatures des seuls Reels les plus vus, pour rester légère). Pure. */
export function compactStat(raw: unknown): IgStat | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const u = String(r.username ?? '').toLowerCase()
  if (!u) return null
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  if (r.missing) return { username: u, missing: true, at: String(r.at ?? new Date().toISOString()) }
  const viral = Array.isArray(r.viral48) ? (r.viral48 as Record<string, unknown>[]).map(v => ({ code: String(v.code ?? ''), views: Number(v.views) || 0, at: Number(v.at) || 0 })).filter(v => v.code) : []
  const tr = (r.top ?? r.topReel) as Record<string, unknown> | null | undefined
  const top = tr && typeof tr === 'object' ? { code: String(tr.code ?? ''), views: Number(tr.views) || 0 } : null
  return {
    username: u, followers: n(r.followers), following: n(r.following), media: n(r.media),
    reels24: Number(r.reels24) || 0, views24: Number(r.views24) || 0, viral48: viral.slice(0, 3), top: top?.code ? top : null,
    story: !!r.story, storyLink: !!r.storyLink, private: !!r.private,
    ...(Array.isArray(r.bio) ? { bio: (r.bio as unknown[]).map(String).filter(Boolean).slice(0, 5) } : {}),
    recent: Array.isArray(r.recent) ? (r.recent as Record<string, unknown>[]).map(compactReel).filter(v => v.at).slice(0, 12) : undefined,
    at: String(r.at ?? new Date().toISOString()),
  }
}
/** Comptes à relire : jamais lus ou lus il y a plus de 24 h (ou tous si `force`). Pure. */
export function staleAccounts(usernames: string[], stats: Record<string, IgStat>, now = Date.now(), force = false): string[] {
  // « une fois par jour » = pas encore relu AUJOURD'HUI (minuit local) : avant, un compte relu hier à 16 h n'était pas
  // relu avant 16 h aujourd'hui, donc les Reels viraux n'étaient pas à jour au moment du posting de 13 h
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0)
  return [...new Set(usernames.map(u => u.replace(/^@/, '').toLowerCase()).filter(Boolean))]
    .filter(u => force || !stats[u] || Date.parse(stats[u].at) < d0.getTime() || now - Date.parse(stats[u].at) > STATS_TTL)
}
/** Reels viraux encore DANS la fenêtre de 48 h (une stat d'hier peut contenir un Reel sorti de la fenêtre). Pure. */
export function liveViral(s: IgStat | undefined, now = Date.now()): { code: string; views: number; at: number }[] {
  return (s?.viral48 ?? []).filter(v => !v.at || now - v.at <= 48 * 3600_000)
}

// Comptes déjà DEMANDÉS récemment (même si la lecture a échoué) : sans ce mémo, un compte dont la lecture rate n'était
// jamais enregistré → relu à chaque ouverture de page, toutes les 3 h et à chaque détection, sur chaque PC → requêtes
// HikerAPI qui s'envolaient. Une seule tentative par compte toutes les 4 h (navigateur), sauf « Relire les stats ».
// Marqué PAQUET PAR PAQUET, au moment où le paquet est vraiment demandé (avant : toute la liste d'un coup → un F5
// pendant la lecture bloquait 12 h les comptes pas encore lus, vu le 30/11/2026 : viraux pas à jour avant le posting).
const TRIED_KEY = 'sf-irt-igstats-tried'
const TRIED_TTL = 4 * 3600_000
function loadTried(): Record<string, number> { try { return JSON.parse(localStorage.getItem(TRIED_KEY) ?? '{}') } catch { return {} } }
export function recentlyTried(u: string, now = Date.now(), ttl = TRIED_TTL): boolean { const t = loadTried()[u]; return !!t && now - t < ttl }
/** Heure du dernier essai de lecture d'un compte par ce navigateur (0 = jamais, ou oublié). */
export function triedAt(u: string): number { return loadTried()[u] ?? 0 }
function markTried(us: string[]) {
  const now = Date.now(), t = loadTried()
  for (const [k, v] of Object.entries(t)) if (now - v > TRIED_TTL) delete t[k]
  for (const u of us) t[u] = now
  try { localStorage.setItem(TRIED_KEY, JSON.stringify(t)) } catch { /* plein */ }
}

/** API qui lit les stats quand on clique « Relire les stats » (demande du propriétaire, 07/12/2026 : « tester cette API
 *  sans pour autant tester l'autre, un choix entre 2 API ») : HikerAPI par défaut, Trendlytic au choix. Réglage de CE
 *  navigateur ; les lectures automatiques (chargement, toutes les 30 min, scan du serveur) partent sur HikerAPI et
 *  passent toutes seules par Trendlytic quand HikerAPI n'a plus de crédit (voir plus bas). */
export type StatsApi = 'hiker' | 'trendlytic'
const STATS_API_KEY = 'sf-irt-stats-api'
export function statsApi(): StatsApi { try { return localStorage.getItem(STATS_API_KEY) === 'trendlytic' ? 'trendlytic' : 'hiker' } catch { return 'hiker' } }
export function setStatsApi(v: StatsApi): void { try { localStorage.setItem(STATS_API_KEY, v) } catch { /* privé */ } }

// ── HikerAPI sans crédit → Trendlytic (demande du propriétaire, 25/12/2026 : « plus de crédit HikerAPI… au lieu de
// prendre Trendlytic à la place pour scanner les comptes ») ───────────────────────────────────────────────────────
// Quand HikerAPI refuse pour solde épuisé / clé (le relais répond `code: 'provider_credit'`), toutes les lectures
// (automatiques, bouton, scan du serveur) passent par Trendlytic, 2 comptes à la fois. On redemande à HikerAPI au bout
// de 3 h. `first` = début de la panne : les « introuvables » écrits AVANT sont douteux (ancienne version : un solde
// épuisé était lu « compte introuvable ») et sont relus — voir `doubtfulMissing`.
const HIKER_DOWN_KEY = 'sf-irt-hiker-down'
const HIKER_RETRY = 3 * 3600_000
let downMem: { first: number; last: number } | null = null
function readDown(): { first: number; last: number } | null {
  try { const j = JSON.parse(localStorage.getItem(HIKER_DOWN_KEY) ?? 'null'); if (j && Number(j.first) > 0 && Number(j.last) > 0) return { first: Number(j.first), last: Number(j.last) } } catch { /* pas de stockage */ }
  return downMem
}
function writeDown(v: { first: number; last: number } | null) {
  downMem = v
  try { if (v) localStorage.setItem(HIKER_DOWN_KEY, JSON.stringify(v)); else localStorage.removeItem(HIKER_DOWN_KEY) } catch { /* privé */ }
}
/** HikerAPI vient de refuser (solde épuisé / clé) : la panne commence, ou continue. */
export function noteHikerDown(now = Date.now()): void { const c = readDown(); writeDown({ first: c?.first ?? now, last: now }) }
/** HikerAPI a répondu normalement : fin de la panne. */
export function noteHikerUp(): void { if (readDown()) writeDown(null) }
/** Début de la panne HikerAPI connue de ce navigateur (0 = aucune). */
export function hikerDownSince(): number { return readDown()?.first ?? 0 }
/** Faut-il passer par Trendlytic sans même demander à HikerAPI ? (refus constaté il y a moins de 3 h) */
export function hikerDown(now = Date.now()): boolean { const c = readDown(); return !!c && now - c.last < HIKER_RETRY }

/** Comptes « introuvables » dont la réponse n'est PAS fiable : lus dans les 72 h AVANT le début de la panne HikerAPI
 *  (`downFirst`), donc peut-être seulement « solde épuisé ». Relus une fois par l'autre API ; un compte vraiment
 *  introuvable redevient « introuvable » avec une heure d'après la panne, et n'est plus douteux. Pure. */
export function doubtfulMissing(usernames: string[], stats: Record<string, IgStat>, downFirst: number): string[] {
  if (!downFirst) return []
  return [...new Set(usernames.map(u => u.replace(/^@/, '').toLowerCase()).filter(Boolean))].filter(u => {
    const s = stats[u], at = s ? Date.parse(s.at) : NaN
    return !!s?.missing && Number.isFinite(at) && at < downFirst && downFirst - at < 72 * 3600_000
  })
}
/** Y a-t-il des « introuvables » lus ces dernières 24 h ? (seule raison de demander l'état des API au relais). Pure. */
export function hasRecentMissing(usernames: string[], stats: Record<string, IgStat>, now = Date.now()): boolean {
  return usernames.some(u => { const s = stats[u.replace(/^@/, '').toLowerCase()]; return !!s?.missing && now - Date.parse(s.at) < 24 * 3600_000 })
}
/** État des API de stats vu par le relais (gratuit). `hiker` : 'ok' | 'down' (solde épuisé, clé) | 'unknown'. Note la
 *  panne ou sa fin pour ce navigateur. null = relais muet. */
export async function checkStatsHealth(apiKey: string): Promise<{ hiker: 'ok' | 'down' | 'unknown'; trendlytic: boolean } | null> {
  try {
    const r = await fetch('/api/iremotech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'statsHealth', apiKey }), signal: AbortSignal.timeout(25_000) })
    const j = await r.json() as { ok?: boolean; hiker?: string; trendlytic?: boolean }
    if (!j.ok) return null
    const hiker = j.hiker === 'ok' || j.hiker === 'down' ? j.hiker : 'unknown'
    if (hiker === 'down') noteHikerDown(); else if (hiker === 'ok') noteHikerUp()
    return { hiker, trendlytic: !!j.trendlytic }
  } catch { return null }
}

type RelayAnswer = { ok?: boolean; stats?: Record<string, unknown>; error?: string; code?: string; credit?: boolean }
// Trendlytic n'accepte que 5 lectures à la fois : UN appel (2 comptes = 4 lectures) à la fois pour toute la page, même
// quand plusieurs lectures tournent ensemble (scan du serveur : 4 iPhones de front).
let tkChain: Promise<unknown> = Promise.resolve()
function oneAtATime<T>(fn: () => Promise<T>): Promise<T> { const run = tkChain.then(fn, fn); tkChain = run.catch(() => undefined); return run }
const relay = async (apiKey: string, part: string[], trendlytic: boolean): Promise<RelayAnswer> => {
  const r = await fetch('/api/iremotech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'stats', apiKey, usernames: part, ...(trendlytic ? { provider: 'trendlytic' } : {}) }) })
  return await r.json() as RelayAnswer
}
/** Trendlytic ne peut rien lire du tout (clé absente, plus de jetons) : inutile d'insister sur les comptes suivants. */
const trendlyticDead = (e: string | undefined) => /TRENDLYTIC_KEY|jetons/i.test(e ?? '')

/** Lit les stats par paquets (relais Vercel /api/iremotech op `stats`) : 8 comptes par appel avec HikerAPI, 2 avec
 *  Trendlytic. `api` = 'hiker' : HikerAPI, et Trendlytic TOUT SEUL dès que HikerAPI n'a plus de crédit (le paquet refusé
 *  est relu) ; `api` = 'trendlytic' (test demandé) : Trendlytic seulement, jamais de repli sur HikerAPI.
 *  `onBatch(stats lues, comptes demandés)` après chaque paquet. */
export async function fetchIgStats(apiKey: string, usernames: string[], onBatch?: (s: Record<string, IgStat>, asked: number) => void, api: StatsApi = 'hiker'): Promise<Record<string, IgStat>> {
  const out: Record<string, IgStat> = {}
  lastStatsError = null
  let cur: StatsApi = api === 'hiker' && hikerDown() ? 'trendlytic' : api
  const fallback = () => api === 'hiker' && cur === 'trendlytic'
  const queue = [...usernames]
  while (queue.length) {
    const part = queue.splice(0, cur === 'trendlytic' ? 2 : 8)
    try {
      markTried(part)
      let j: RelayAnswer = {}
      if (cur === 'trendlytic') {
        try { j = await oneAtATime(() => relay(apiKey, part, true)) } catch { j = { ok: false, error: 'Trendlytic : pas de réponse du relais (délai dépassé ?)' } }
      } else {
        // 1) relais Vercel (clé HIKERAPI_KEY), 2) repli : fonction Supabase (même fournisseur)
        try { j = await relay(apiKey, part, false) } catch { j = {} }
        if (j.code === 'provider_credit') {       // solde HikerAPI épuisé : ce paquet et la suite par Trendlytic
          noteHikerDown(); cur = 'trendlytic'; queue.unshift(...part); continue
        }
        if (!j.ok) {
          const first = j
          try {
            const { data: s } = await supabase.auth.getSession()
            const r = await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}` }, body: JSON.stringify({ irt: 'stats', usernames: part }), signal: AbortSignal.timeout(20_000) })
            j = await r.json() as RelayAnswer
            // cette fonction ne sait pas distinguer « introuvable » d'un refus du fournisseur : ses « introuvables » ne
            // sont pas gardés (la lecture précédente du compte reste)
            if (j.ok && j.stats) j.stats = Object.fromEntries(Object.entries(j.stats).filter(([, v]) => !(v && typeof v === 'object' && (v as { missing?: unknown }).missing)))
          } catch { j = first }
          if (!j.ok && first.error) j = first
        }
      }
      lastStatsError = j.ok ? null : `${fallback() ? 'HikerAPI n’a plus de crédit, et ' : ''}${String(j.error ?? 'lecture impossible')}`
      const batch: Record<string, IgStat> = {}
      for (const v of Object.values(j.stats ?? {})) { const c = compactStat(v); if (c) batch[c.username] = c }
      Object.assign(out, batch)
      onBatch?.(batch, part.length)
      if (cur === 'hiker') {
        if (j.credit) {                             // refusé en cours de paquet : les comptes pas lus repartent par Trendlytic
          noteHikerDown(); cur = 'trendlytic'; queue.unshift(...part.filter(u => !batch[u.replace(/^@/, '').toLowerCase()]))
        } else if (j.ok && Object.keys(batch).length) noteHikerUp()
      } else if (!j.ok && trendlyticDead(j.error)) break
    } catch { /* paquet suivant */ }
  }
  return out
}

// ── Stockage PARTAGÉ dans l'agence, à part des réglages d'équipe ─────────────────────────────────────────────────
// Ligne sentinelle `__sf_igstats__` de `iremotech_device_meta` (colonne `accounts`, aucun SQL). Avant, les stats étaient
// dans `irtTeam` : un ScaleFlow resté sur une ANCIENNE version (autre PC / onglet) réécrivait ces réglages sans elles et
// les effaçait pour tout le monde (vu le 27/11/2026). Ici, seule la version actuelle écrit, en FUSIONNANT (jamais d'écrasement).
const STATS_ROW = '__sf_igstats__'
type Scope = { orgId: string | null; userId: string }
const statsRow = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
const statsCacheKey = (s: Scope) => `sf-irt-igstats:${statsRow(s).scope_id}`
/** Lecture brute → stats propres (600 comptes max). Pure. */
export function parseStats(raw: unknown): Record<string, IgStat> {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, compactStat(v)] as const).filter((e): e is [string, IgStat] => !!e[1]).slice(-600))
}
/** Fusion : pour chaque compte, la lecture la plus récente gagne (à égalité : `b`). Renvoie `a` LUI-MÊME quand rien ne
 *  change — sinon chaque relecture (même identique) refaisait tous les calculs des pages iRemoTech. Pure. */
export function mergeStats(a: Record<string, IgStat>, b: Record<string, IgStat>): Record<string, IgStat> {
  let out: Record<string, IgStat> | null = null
  for (const [k, v] of Object.entries(b)) {
    const cur = (out ?? a)[k]
    if (cur === v) continue
    const tv = Date.parse(v.at), tc = cur ? Date.parse(cur.at) : NaN
    if (!cur || tv > tc || (tv === tc && JSON.stringify(v) !== JSON.stringify(cur))) (out ??= { ...a })[k] = v
  }
  return out ?? a
}
/** Stats sans les miniatures des Reels : c'est ce qui est gardé dans le navigateur (liens de ~500 caractères × 12 Reels ×
 *  des centaines de comptes rempliraient son petit stockage) ; la version partagée, relue à l'ouverture, les garde. Pure. */
export function withoutThumbs(st: Record<string, IgStat>): Record<string, IgStat> {
  return Object.fromEntries(Object.entries(st).map(([k, v]) => [k, v.recent?.some(r => r.thumb) ? { ...v, recent: v.recent.map(({ thumb: _t, ...r }) => r) } : v]))
}
export function loadStatsCache(s: Scope): Record<string, IgStat> {
  try { return parseStats(JSON.parse(localStorage.getItem(statsCacheKey(s)) ?? '{}')) } catch { return {} }
}
export async function pullIgStats(s: Scope): Promise<Record<string, IgStat> | null> {
  const { data, error } = await supabase.from('iremotech_device_meta').select('accounts').eq('scope_id', statsRow(s).scope_id).eq('device_id', STATS_ROW).maybeSingle()
  if (error) return null
  const st = mergeStats(loadStatsCache(s), parseStats(data?.accounts))
  try { localStorage.setItem(statsCacheKey(s), JSON.stringify(withoutThumbs(st))) } catch { /* plein */ }
  return st
}
/** Ajoute des stats : relit la version partagée, fusionne, enregistre (les écritures sont mises en file : pas de course). */
let saveChain: Promise<unknown> = Promise.resolve()
export function saveIgStats(s: Scope, batch: Record<string, IgStat>): Promise<Record<string, IgStat>> {
  const run = saveChain.then(async () => {
    const fresh = (await pullIgStats(s).catch(() => null)) ?? loadStatsCache(s)
    const st = mergeStats(fresh, batch)
    try { localStorage.setItem(statsCacheKey(s), JSON.stringify(withoutThumbs(st))) } catch { /* plein */ }
    await supabase.from('iremotech_device_meta').upsert({ ...statsRow(s), device_id: STATS_ROW, accounts: st, updated_at: new Date().toISOString() }, { onConflict: 'scope_id,device_id' })
    return st
  })
  saveChain = run.catch(() => undefined)
  return run
}
