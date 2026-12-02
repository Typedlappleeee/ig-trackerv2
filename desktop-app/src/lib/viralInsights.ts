// Veille de contenu › Tendances : ce que les Reels relevés disent de CE QUI MARCHE (refonte du 02/12/2026).
// Tout est calculé à partir des Reels déjà chargés (aucune requête de plus) :
//   • créneaux de publication (jour × tranche de 3 h, heure de Paris) classés par « ×normale » médiane ;
//   • durées (tranches en secondes) ;
//   • hashtags qui reviennent, avec leur ×normale moyenne.
// « ×normale » = vues du Reel / vues habituelles du compte (score). Une médiane sur peu de Reels ne veut rien dire :
// chaque résultat porte son nombre de Reels (`n`) et les « meilleurs » demandent un minimum. Fonctions pures + tests.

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
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', hour12: false }).formatToParts(new Date(t))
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

export interface DurBucket { label: string; min: number; max: number; n: number; score: number; views: number }
const DUR: [string, number, number][] = [['moins de 8 s', 0, 8], ['8 à 12 s', 8, 12], ['12 à 20 s', 12, 20], ['20 à 30 s', 20, 30], ['30 à 60 s', 30, 60], ['plus de 60 s', 60, Infinity]]
/** Reels rangés par durée. `best` = tranche à la meilleure ×normale médiane avec au moins `minN` Reels. Pure. */
export function durationBuckets(reels: InsightReel[], minN = 3): { buckets: DurBucket[]; best: DurBucket | null; total: number } {
  const buckets = DUR.map(([label, min, max]) => {
    const l = reels.filter(r => (r.kind ?? 'reel') === 'reel' && typeof r.duration === 'number' && r.duration > 0 && r.duration >= min && r.duration < max)
    return { label, min, max, n: l.length, score: Math.round(median(l.map(r => r.score)) * 10) / 10, views: Math.round(median(l.map(r => r.views))) }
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
