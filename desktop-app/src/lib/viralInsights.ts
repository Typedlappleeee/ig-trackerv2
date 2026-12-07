// Veille de contenu › Tendances : ce que les Reels relevés disent de CE QUI MARCHE (refonte du 02/12/2026).
// Tout est calculé à partir des Reels déjà chargés (aucune requête de plus) :
//   • créneaux de publication (jour × tranche de 3 h, heure de Paris) classés par « ×normale » médiane ;
//   • durées (tranches en secondes) ;
//   • hashtags qui reviennent, avec leur ×normale moyenne.
// « ×normale » = vues du Reel / vues habituelles du compte (score). Une médiane sur peu de Reels ne veut rien dire :
// chaque résultat porte son nombre de Reels (`n`) et les « meilleurs » demandent un minimum. Fonctions pures + tests.
import { dtf } from './intlCache'

export interface InsightReel {
  views: number; likes: number; score: number; taken_at: string | null
  caption?: string | null; duration?: number | null; kind?: 'reel' | 'feed'; username: string
}

export const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const
export const DAYS_LONG = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] as const
/** 8 tranches de 3 h : 0–3 h … 21–24 h. */
export const SLOTS = Array.from({ length: 8 }, (_, i) => `${i * 3}–${i * 3 + 3} h`)

export function median(v: number[]): number {
  if (!v.length) return 0
  const s = [...v].sort((a, b) => a - b), m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Jour (0 = lundi) et heure à PARIS d'un instant. */
export function parisDayHour(iso: string): { day: number; hour: number } | null {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return null
  const p = dtf('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', hour12: false }).formatToParts(new Date(t))
  const wd = p.find(x => x.type === 'weekday')?.value ?? '', h = Number(p.find(x => x.type === 'hour')?.value ?? '0') % 24
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(wd)
  return day < 0 ? null : { day, hour: h }
}

export interface SlotCell { n: number; score: number; views: number }   // score = ×normale médiane, views = vues médianes
export interface SlotGrid { cells: SlotCell[][]; max: number; total: number; best: { day: number; slot: number; n: number; score: number } | null }
/** Grille jour × tranche de 3 h. `best` = la case à la meilleure ×normale médiane parmi celles qui ont au moins
 *  `minN` Reels (3 par défaut). S'il y a moins de 3 cases aussi fournies, on compare celles à 2 Reels ou plus (sinon
 *  la seule case à 3 Reels gagnait d'office, même médiocre). Pure. */
export function slotGrid(reels: InsightReel[], minN = 3): SlotGrid {
  const acc: { s: number[]; v: number[] }[][] = Array.from({ length: 7 }, () => Array.from({ length: 8 }, () => ({ s: [], v: [] })))
  let total = 0
  for (const r of reels) {
    if ((r.kind ?? 'reel') !== 'reel' || !r.taken_at) continue
    const dh = parisDayHour(r.taken_at)
    if (!dh) continue
    const c = acc[dh.day][Math.floor(dh.hour / 3)]
    c.s.push(r.score); c.v.push(r.views); total++
  }
  const cells = acc.map(row => row.map(c => ({ n: c.s.length, score: Math.round(median(c.s) * 10) / 10, views: Math.round(median(c.v)) })))
  const pick = (need: number) => {
    let best: SlotGrid['best'] = null
    cells.forEach((row, day) => row.forEach((c, slot) => { if (c.n >= need && (!best || c.score > best.score || (c.score === best.score && c.n > best.n))) best = { day, slot, n: c.n, score: c.score } }))
    return best
  }
  const rich = cells.flat().filter(c => c.n >= minN).length
  const best = rich >= 3 ? pick(minN) : pick(2) ?? pick(minN)
  return { cells, max: Math.max(0, ...cells.flat().filter(c => c.n >= 2).map(c => c.score)), total, best }
}

/** Tranches de durée : les mêmes pour Tendances et pour le filtre « Durée » d'Explorer. */
export const DURATIONS: { id: string; label: string; min: number; max: number }[] = [
  { id: 'lt8', label: 'moins de 8 s', min: 0, max: 8 }, { id: '8-12', label: '8 à 12 s', min: 8, max: 12 }, { id: '12-20', label: '12 à 20 s', min: 12, max: 20 },
  { id: '20-30', label: '20 à 30 s', min: 20, max: 30 }, { id: '30-60', label: '30 à 60 s', min: 30, max: 60 }, { id: 'gt60', label: 'plus de 60 s', min: 60, max: Infinity },
]
export interface DurBucket { id: string; label: string; min: number; max: number; n: number; score: number; views: number }
/** Reels rangés par durée. `best` = tranche à la meilleure ×normale médiane avec au moins `minN` Reels. Pure. */
export function durationBuckets(reels: InsightReel[], minN = 3): { buckets: DurBucket[]; best: DurBucket | null; total: number } {
  const buckets = DURATIONS.map(({ id, label, min, max }) => {
    const l = reels.filter(r => (r.kind ?? 'reel') === 'reel' && typeof r.duration === 'number' && r.duration > 0 && r.duration >= min && r.duration < max)
    return { id, label, min, max, n: l.length, score: Math.round(median(l.map(r => r.score)) * 10) / 10, views: Math.round(median(l.map(r => r.views))) }
  })
  const ok = buckets.filter(b => b.n >= minN)
  return { buckets, best: ok.length ? ok.reduce((a, b) => b.score > a.score ? b : a) : null, total: buckets.reduce((n, b) => n + b.n, 0) }
}

export interface TagStat { tag: string; n: number; score: number; views: number }
/** Hashtags des légendes : nombre de Reels, ×normale moyenne, vues cumulées. Les plus fréquents d'abord (au moins 2
 *  Reels quand il y en a assez), `limit` au plus. Pure. */
export function topHashtags(reels: InsightReel[], limit = 16): TagStat[] {
  const m = new Map<string, { n: number; s: number; v: number }>()
  for (const r of reels) {
    const tags = new Set((r.caption ?? '').toLowerCase().match(/#[\p{L}\d_]{2,40}/gu) ?? [])
    for (const t of tags) { const c = m.get(t) ?? { n: 0, s: 0, v: 0 }; c.n++; c.s += r.score; c.v += r.views; m.set(t, c) }
  }
  const all = [...m.entries()].map(([tag, c]) => ({ tag, n: c.n, score: Math.round((c.s / c.n) * 10) / 10, views: c.v }))
  const many = all.filter(t => t.n >= 2)
  return (many.length >= 5 ? many : all).sort((a, b) => b.n - a.n || b.score - a.score).slice(0, limit)
}

/** Part des Reels « qui explosent » (×3 la normale ou plus) et ×normale médiane de l'ensemble. Pure. */
export function hitRate(reels: InsightReel[]): { n: number; hits: number; rate: number; score: number } {
  const l = reels.filter(r => (r.kind ?? 'reel') === 'reel')
  const hits = l.filter(r => r.score >= 3).length
  return { n: l.length, hits, rate: l.length ? hits / l.length : 0, score: Math.round(median(l.map(r => r.score)) * 10) / 10 }
}

// ── Explorer : recherche et filtres fins ─────────────────────────────────────
const plain = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export interface Refine { q?: string; minScore?: number; dur?: string }
/** Recherche + niveau + durée sur une liste déjà filtrée. Recherche : chaque mot doit se retrouver — « @nom » dans le
 *  compte, « #tag » = ce hashtag exact dans la légende, sinon dans le compte ou la légende (accents ignorés). Pure. */
export function refineReels<T extends InsightReel>(list: T[], o: Refine): T[] {
  const words = plain(o.q ?? '').split(/\s+/).filter(Boolean)
  const d = o.dur ? DURATIONS.find(x => x.id === o.dur) : undefined
  const min = o.minScore ?? 0
  if (!words.length && !d && !(min > 0)) return list
  return list.filter(r => {
    if (min > 0 && !(r.score >= min)) return false
    if (d && !(typeof r.duration === 'number' && r.duration > 0 && r.duration >= d.min && r.duration < d.max)) return false
    if (!words.length) return true
    const user = plain(r.username), cap = plain(r.caption ?? '')
    return words.every(w => w.startsWith('@') ? user.includes(w.slice(1))
      : w.startsWith('#') ? w.length > 1 && new RegExp(`${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d_])`, 'u').test(cap)
      : user.includes(w) || cap.includes(w))
  })
}

// ── Comptes : le classement ──────────────────────────────────────────────────
export interface AccountRow {
  username: string; n: number; views: number; median: number; best: number; hits: number
  days: number[]          // vues par jour sur la fenêtre (le dernier = aujourd'hui)
  last: number | null     // dernier post connu (ms), Reel ou photo, même hors fenêtre
}
/** Une ligne par compte : Reels publiés sur `days` jours, vues cumulées et médianes, record ×normale, Reels à ×3
 *  ou plus, courbe par jour, dernier post. Les Reels en double (même code) ne comptent qu'une fois. Pure. */
export function accountBoard(reels: (InsightReel & { code?: string })[], now = Date.now(), days = 7): AccountRow[] {
  const m = new Map<string, { v: number[]; best: number; hits: number; days: number[]; last: number | null }>()
  const seen = new Set<string>()
  for (const r of reels) {
    if (r.code) { if (seen.has(r.code)) continue; seen.add(r.code) }
    const t = r.taken_at ? Date.parse(r.taken_at) : NaN
    const a = m.get(r.username) ?? { v: [], best: 0, hits: 0, days: Array(days).fill(0) as number[], last: null }
    if (Number.isFinite(t) && (a.last == null || t > a.last)) a.last = t
    if ((r.kind ?? 'reel') === 'reel' && Number.isFinite(t) && now - t <= days * 86400000 && now - t >= 0) {
      a.v.push(r.views); a.best = Math.max(a.best, r.score); if (r.score >= 3) a.hits++
      a.days[Math.min(days - 1, Math.max(0, days - 1 - Math.floor((now - t) / 86400000)))] += r.views
    }
    m.set(r.username, a)
  }
  return [...m.entries()].map(([username, a]) => ({ username, n: a.v.length, views: a.v.reduce((s, x) => s + x, 0), median: Math.round(median(a.v)), best: a.best, hits: a.hits, days: a.days, last: a.last }))
}

// ── Marchés comparés ─────────────────────────────────────────────────────────
export interface MarketRow { region: string; accounts: number; n: number; views: number; score: number; rate: number; slot: SlotGrid['best']; dur: string | null }
/** Un marché par ligne (dans l'ordre de `regions`) : comptes, Reels, vues médianes, ×normale médiane, part des Reels
 *  qui explosent, meilleur créneau et meilleure durée. Un marché sans Reel reste dans la liste, à zéro. Pure. */
export function marketCompare<T extends InsightReel>(reels: T[], regionOf: (r: T) => string, regions: string[]): MarketRow[] {
  return regions.map(region => {
    const l = reels.filter(r => (r.kind ?? 'reel') === 'reel' && regionOf(r) === region)
    const h = hitRate(l)
    return { region, accounts: new Set(l.map(r => r.username)).size, n: l.length, views: Math.round(median(l.map(r => r.views))), score: h.score, rate: h.rate, slot: slotGrid(l).best, dur: durationBuckets(l).best?.label ?? null }
  })
}

/** Nombre de contenus publiés après `since` (« depuis ta dernière visite »). Pure. */
export function newSince(reels: { taken_at: string | null }[], since: number | null): number {
  if (!since) return 0
  return reels.filter(r => r.taken_at && Date.parse(r.taken_at) > since).length
}
