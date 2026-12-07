// WINNER d'un compte reposté chaque jour, en premier, tant qu'il marche — demande du propriétaire, 04/12/2026 : « quand
// un compte a fait des vues par rapport à ses autres posts, c'est un winner : le reposter au moins 1× tous les jours sur
// le compte ; quand ça poste, ça priorise ça ; et tant qu'il fonctionne, ça reposte ».
//
// Règles (pures, testées dans irtWinnerRepost.test.ts) :
//   • winner = le Reel le plus vu des 7 derniers jours, s'il a au moins WIN_MIN_VIEWS vues (50 000 : demande du
//     propriétaire, 04/12/2026 : « si pas de winner à plus de 50k vues, juste poster normalement ») ; aucun autre critère ;
//   • DÉSACTIVÉ tant que quelqu'un n'a pas coché la case (« pas activée par défaut », même demande) : `enabled` n'est vrai
//     que si c'est écrit avec une heure de changement (`enabledAt`) — une ligne écrite par la 1re version (activée
//     d'office, sans heure) reste donc désactivée ;
//   • tant qu'il est « actif », le PREMIER post du compte de la journée (heure de Paris) est une copie spoofée de ce Reel,
//     quelle que soit la session (PC, serveur, routine) ;
//   • chaque repost est retrouvé dans les stats du compte (1er Reel publié après lui) et jugé après 24 h : il « marche »
//     s'il fait au moins REPOST_OK_RATIO × les vues habituelles du compte (médiane de ses autres Reels) et au moins
//     REPOST_OK_MIN vues ; deux reposts de suite qui ne marchent pas → winner
//     arrêté (« épuisé »), jamais repris ;
//   • un meilleur winner sur le même compte remplace l'ancien.
// Rangement pour tout l'espace : ligne sentinelle `__sf_reposts__` de `iremotech_device_meta` (colonne `accounts`,
// aucun SQL). Copies : dossier de la Banque « Winners/<code> » (préparées par irtTrialPrep.ts).
import type { IgStat, RecentReel } from './irtStats'
import { dtf } from './intlCache'

export const REPOST_ROW = '__sf_reposts__'
export const WINNERS_ROOT = 'Winners'
export const WIN_MIN_VIEWS = 50_000
export const WIN_MAX_AGE_MS = 7 * 864e5
export const REPOST_OK_RATIO = 2
export const REPOST_OK_MIN = 1000
export const REPOST_FAILS_TO_STOP = 2
/** copies prêtes à garder dans le dossier d'un winner (une par jour) ; on en refait quand il en reste moins de 2 */
export const COPY_STOCK = 3
const H = 3600_000

export interface RepostEntry {
  at: number            // moment où le repost a été prévu (session lancée / plan fabriqué)
  dev: string
  code?: string         // Reel du repost retrouvé dans les stats du compte
  views?: number
  ok?: boolean          // jugé après 24 h : marche / ne marche pas
  lost?: boolean        // jamais retrouvé (post raté ?) : ne compte pas
}
export interface WinnerState {
  code: string; views: number; ratio: number
  base: number          // médiane des autres Reels du compte au moment où le winner a été repéré
  found: number
  status: 'active' | 'done'
  why?: string
  reposts: RepostEntry[]
  prepAt?: number       // copies en préparation par un PC (évite que deux PC fassent les mêmes)
  upd: number
}
/** `enabledAt` = moment où le réglage « reposter les winners » a été changé (la modification la plus récente gagne). */
export interface RepostState { enabled: boolean; enabledAt: number; at: number; winners: Record<string, WinnerState>; done: Record<string, string[]> }
export const emptyReposts = (): RepostState => ({ enabled: false, enabledAt: 0, at: 0, winners: {}, done: {} })

export const userOf = (name: string) => name.replace(/^@/, '').trim().toLowerCase()
export function median(nums: number[]): number {
  const b = nums.filter(n => Number.isFinite(n)).sort((x, y) => x - y), n = b.length
  return !n ? 0 : n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2
}
/** Jour de Paris (« 2026-12-04 »). Pure. */
export function parisDay(at: number): string {
  try { return dtf('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at)) } catch { return new Date(at).toISOString().slice(0, 10) }
}

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
/** La ligne a-t-elle été écrite par la 1re version (reposts activés d'office, sans heure de changement) ? Pure. */
export const legacyEnabled = (raw: unknown): boolean => !!raw && typeof raw === 'object' && !Array.isArray(raw) && (raw as Record<string, unknown>).enabled !== false && !(num((raw as Record<string, unknown>).enabledAt) > 0)
/** Contenu de la ligne partagée → état (entrées abîmées ignorées ; reposts activés seulement si quelqu'un a coché la case). Pure. */
export function parseRepostState(raw: unknown): RepostState {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const winners: Record<string, WinnerState> = {}
  const ws = o.winners && typeof o.winners === 'object' && !Array.isArray(o.winners) ? o.winners as Record<string, unknown> : {}
  for (const [u, v] of Object.entries(ws).slice(0, 2000)) {
    const w = v && typeof v === 'object' ? v as Record<string, unknown> : null
    if (!w || !/^[a-z0-9._]{1,30}$/.test(u) || typeof w.code !== 'string' || !/^[\w-]{5,40}$/.test(w.code)) continue
    if (num(w.views) < WIN_MIN_VIEWS) continue   // repéré avec l'ancien seuil (1re version : 2 000 vues) → ignoré
    const reposts = (Array.isArray(w.reposts) ? w.reposts : []).slice(-60).flatMap(e => {
      const r = e && typeof e === 'object' ? e as Record<string, unknown> : null
      if (!r || !(num(r.at) > 0) || typeof r.dev !== 'string') return []
      return [{ at: num(r.at), dev: r.dev, ...(typeof r.code === 'string' ? { code: r.code } : {}), ...(r.views != null ? { views: num(r.views) } : {}), ...(typeof r.ok === 'boolean' ? { ok: r.ok } : {}), ...(r.lost ? { lost: true } : {}) } as RepostEntry]
    })
    winners[u] = { code: w.code, views: num(w.views), ratio: num(w.ratio), base: num(w.base), found: num(w.found), status: w.status === 'done' ? 'done' : 'active', ...(typeof w.why === 'string' ? { why: w.why.slice(0, 160) } : {}), reposts, ...(num(w.prepAt) > 0 ? { prepAt: num(w.prepAt) } : {}), upd: num(w.upd) }
  }
  const done: Record<string, string[]> = {}
  const ds = o.done && typeof o.done === 'object' && !Array.isArray(o.done) ? o.done as Record<string, unknown> : {}
  for (const [u, v] of Object.entries(ds).slice(0, 2000)) if (Array.isArray(v)) done[u] = v.filter((c): c is string => typeof c === 'string').slice(-30)
  return { enabled: o.enabled === true && num(o.enabledAt) > 0, enabledAt: num(o.enabledAt), at: num(o.at), winners, done }
}

/** Vues habituelles du compte : médiane de ses Reels de plus de 24 h hors codes exclus (au moins 4), sinon de tous ses
 *  autres Reels ; 0 s'il n'en a aucun. Pure. */
export function baselineOf(recent: RecentReel[], exclude: Set<string>, now: number): number {
  const others = recent.filter(r => r.code && !exclude.has(r.code) && r.views >= 0)
  const old = others.filter(r => now - r.at >= 24 * H).map(r => r.views)
  return old.length >= 4 ? median(old) : median(others.map(r => r.views))
}
/** Meilleur winner du compte d'après ses stats, en sautant les codes donnés (déjà épuisés, reposts). Pure. */
export function findWinner(stat: IgStat | undefined, now: number, skip: Set<string> = new Set()): { code: string; views: number; ratio: number; base: number } | null {
  if (!stat || stat.missing || !stat.recent?.length) return null
  const recent = stat.recent.filter(r => r.code && r.views > 0)
  let best: { code: string; views: number; ratio: number; base: number } | null = null
  for (const r of recent) {
    if (!r.code || skip.has(r.code) || now - r.at > WIN_MAX_AGE_MS || r.views < WIN_MIN_VIEWS) continue
    if (best && r.views <= best.views) continue
    const base = baselineOf(recent, new Set([...skip, r.code]), now)
    best = { code: r.code, views: r.views, ratio: base > 0 ? Math.round(r.views / base * 10) / 10 : 0, base: Math.round(base) }   // ratio 0 = inconnu
  }
  return best
}

/** Retrouve les reposts dans les stats du compte et les juge après 24 h. Pure (renvoie une copie). */
export function matchReposts(w: WinnerState, recent: RecentReel[], now: number): WinnerState {
  const taken = new Set(w.reposts.map(e => e.code).filter((c): c is string => !!c))
  const byCode = new Map(recent.filter(r => r.code).map(r => [r.code as string, r]))
  const reposts = [...w.reposts].sort((a, b) => a.at - b.at).map(e0 => {
    const e = { ...e0 }
    if (!e.code && !e.lost) {
      const cand = recent.filter(r => r.code && r.code !== w.code && !taken.has(r.code) && r.at >= e.at - 10 * 60_000 && r.at <= e.at + 36 * H).sort((a, b) => a.at - b.at)[0]
      if (cand?.code) { e.code = cand.code; taken.add(cand.code) }
      else if (now - e.at > 48 * H) e.lost = true
    }
    const r = e.code ? byCode.get(e.code) : undefined
    if (r) {
      e.views = Math.max(e.views ?? 0, r.views)
      if (now - r.at >= 24 * H) e.ok = e.views >= Math.max(REPOST_OK_RATIO * w.base, REPOST_OK_MIN)
    }
    return e
  })
  return { ...w, reposts }
}
/** Winner épuisé ? Les REPOST_FAILS_TO_STOP derniers reposts jugés ne marchent pas. Pure. */
export function exhausted(w: WinnerState): boolean {
  const judged = w.reposts.filter(e => !e.lost && typeof e.ok === 'boolean')
  const last = judged.slice(-REPOST_FAILS_TO_STOP)
  return last.length === REPOST_FAILS_TO_STOP && last.every(e => e.ok === false)
}

/** Met à jour l'état avec les stats des comptes suivis : reposts retrouvés et jugés, winners épuisés arrêtés, nouveaux
 *  winners repérés (ou remplacés par un meilleur). `changed` = quelque chose à enregistrer. Pure. */
export function updateRepostState(st: RepostState, stats: Record<string, IgStat>, users: string[], now: number): { state: RepostState; changed: boolean } {
  const next: RepostState = { ...st, winners: { ...st.winners }, done: { ...st.done } }
  for (const user of new Set(users.map(userOf))) {
    const stat = stats[user]
    if (!stat || stat.missing || !stat.recent?.length) continue
    let w = next.winners[user]
    if (w) {
      w = matchReposts(w, stat.recent, now)
      const cur = stat.recent.find(r => r.code === w!.code)
      if (cur && cur.views > w.views) w = { ...w, views: cur.views }
      if (w.status === 'active' && exhausted(w)) {
        w = { ...w, status: 'done', why: `${REPOST_FAILS_TO_STOP} reposts de suite sans résultat`, upd: now }
        next.done[user] = [...new Set([...(next.done[user] ?? []), w.code])].slice(-30)
      }
      next.winners[user] = w
    }
    const skip = new Set([...(next.done[user] ?? []), ...(w ? [w.code, ...w.reposts.map(e => e.code).filter((c): c is string => !!c)] : [])])
    const cand = findWinner(stat, now, skip)
    if (cand && (!w || w.status === 'done' || cand.views > w.views)) {
      if (w && w.status === 'active') next.done[user] = [...new Set([...(next.done[user] ?? []), w.code])].slice(-30)   // remplacé : jamais repris
      next.winners[user] = { ...cand, found: now, status: 'active', reposts: [], upd: now }
    }
  }
  const changed = JSON.stringify(next) !== JSON.stringify(st)
  return { state: changed ? { ...next, at: now } : st, changed }
}

/** Le compte a-t-il un winner à reposter AUJOURD'HUI (heure de Paris) ? Pure. */
export function dueToday(st: RepostState, account: string, now: number): WinnerState | null {
  const w = st.winners[userOf(account)]
  if (!st.enabled || !w || w.status !== 'active') return null
  const today = parisDay(now)
  return w.reposts.some(e => parisDay(e.at) === today) ? null : w
}
/** Note un repost prévu (session lancée ou plan fabriqué). Pure. */
export function recordRepost(st: RepostState, account: string, dev: string, at: number): RepostState {
  const u = userOf(account), w = st.winners[u]
  if (!w) return st
  return { ...st, at, winners: { ...st.winners, [u]: { ...w, reposts: [...w.reposts, { at, dev }].slice(-60), upd: at } } }
}
/** Arrêt à la main (fiche du compte). Pure. */
export function stopWinner(st: RepostState, account: string, at: number, why = 'arrêté à la main'): RepostState {
  const u = userOf(account), w = st.winners[u]
  if (!w) return st
  return { ...st, at, winners: { ...st.winners, [u]: { ...w, status: 'done', why, upd: at } }, done: { ...st.done, [u]: [...new Set([...(st.done[u] ?? []), w.code])].slice(-30) } }
}
/** Deux états (deux PC, un PC et le serveur) : par compte, le même winner garde l'union de ses reposts et reste arrêté
 *  si l'un des deux l'a arrêté ; deux winners différents → le plus récent. Pure. */
export function mergeReposts(a: RepostState, b: RepostState): RepostState {
  const winners: Record<string, WinnerState> = {}
  for (const u of new Set([...Object.keys(a.winners), ...Object.keys(b.winners)])) {
    const x = a.winners[u], y = b.winners[u]
    if (!x || !y) { winners[u] = (x ?? y)!; continue }
    if (x.code !== y.code) { winners[u] = x.found >= y.found ? x : y; continue }
    const reposts: RepostEntry[] = []
    for (const e of [...x.reposts, ...y.reposts].sort((p, q) => p.at - q.at)) {
      const same = reposts.find(r => r.dev === e.dev && Math.abs(r.at - e.at) < 60_000)
      if (same) Object.assign(same, { code: same.code ?? e.code, views: Math.max(same.views ?? 0, e.views ?? 0) || undefined, ok: same.ok ?? e.ok, lost: same.lost || e.lost || undefined })
      else reposts.push({ ...e })
    }
    const done = x.status === 'done' ? x : y.status === 'done' ? y : null
    winners[u] = { ...(x.upd >= y.upd ? x : y), views: Math.max(x.views, y.views), reposts: reposts.slice(-60), status: done ? 'done' : 'active', ...(done?.why ? { why: done.why } : {}), prepAt: Math.max(x.prepAt ?? 0, y.prepAt ?? 0) || undefined, upd: Math.max(x.upd, y.upd) }
  }
  const done: Record<string, string[]> = {}
  for (const u of new Set([...Object.keys(a.done), ...Object.keys(b.done)])) done[u] = [...new Set([...(a.done[u] ?? []), ...(b.done[u] ?? [])])].slice(-30)
  const on = a.enabledAt >= b.enabledAt ? a : b
  return { enabled: on.enabled, enabledAt: on.enabledAt, at: Math.max(a.at, b.at), winners, done }
}
/** Active / coupe les reposts pour tout l'espace. Pure. */
export const setRepostEnabled = (st: RepostState, on: boolean, at: number): RepostState => ({ ...st, enabled: on, enabledAt: at, at })
/** Dossier de la Banque des copies d'un winner. */
export const winnerFolder = (code: string) => `${WINNERS_ROOT}/${code}`
