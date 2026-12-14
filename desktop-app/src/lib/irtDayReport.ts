// iRemoTech › BILAN DU POSTING (demande du propriétaire, 14/12/2026 : « flemme de vérifier à chaque fois que ça a bien
// posté x Reels… il faut afficher combien de Reels, combien de CTA sur les dernières 24 h »).
// Pour chaque compte, sur une période : ce que ScaleFlow dit avoir publié (résultats des automatisations, table
// `post_runs`) ET ce qu'on retrouve vraiment sur Instagram (stats du compte : ses derniers Reels avec leur date, sa
// Story en ligne avec ou sans lien). Un post de ScaleFlow est « vu » quand une lecture des stats faite APRÈS lui le
// retrouve sur le profil, « pas vu » quand elle ne le retrouve pas, « à vérifier » tant qu'aucune lecture n'est passée.
// Tout est calculé à partir de données déjà lues par la page : fonctions pures + tests (irtDayReport.test.ts).
import type { Market } from './captionMarkets'
import type { IgStat } from './irtStats'
import type { IrtResultEntry } from './irtResults'

export interface DayAccount {
  name: string; device: string; phone: string
  group?: string | null; market?: Market | null
  fresh?: boolean      // ajouté depuis moins de 24 h : rien à poster dessus
  parked?: boolean     // « En pause » / « À couper » par un manager : rien à poster non plus
}
export type DayPeriod = '24h' | 'today' | 'yesterday'
export const DAY_PERIODS: { k: DayPeriod; label: string }[] = [
  { k: '24h', label: 'Dernières 24 h' }, { k: 'today', label: 'Aujourd’hui' }, { k: 'yesterday', label: 'Hier' },
]
/** Bornes de la période (minuit = celui du navigateur, comme le reste du suivi). `live` = la période va jusqu'à
 *  maintenant : la Story en ligne peut alors être comparée à ce qui a été publié. Pure. */
export function periodRange(p: DayPeriod, now = Date.now()): { from: number; to: number; live: boolean } {
  if (p === '24h') return { from: now - 24 * 3600_000, to: now, live: true }
  const d = new Date(now); d.setHours(0, 0, 0, 0)
  const midnight = d.getTime()
  if (p === 'today') return { from: midnight, to: now, live: true }
  const y = new Date(midnight); y.setDate(y.getDate() - 1)
  return { from: y.getTime(), to: midnight - 1, live: false }
}

/** Délai laissé à Instagram pour montrer un post : une lecture faite moins de 8 min après ne prouve rien. */
export const VERIFY_GRACE = 8 * 60_000
/** Le Reel porte sur Instagram l'heure où « Share » a été touché ; ScaleFlow note le post quelques minutes après. */
const BEFORE = 25 * 60_000
export type StoryCheck = 'live' | 'nolink' | 'gone' | 'wait' | 'past' | 'none'
export interface DayRow extends DayAccount {
  key: string; user: string
  active: boolean          // compte sur lequel on attend des posts (ni neuf, ni en pause)
  reelOk: number           // Reels publiés par ScaleFlow sur la période
  trial: number            // … dont Reels d'essai : jamais sur le profil, donc jamais vérifiables
  carOk: number            // carrousels publiés par ScaleFlow
  postErr: number          // Reels / carrousels ratés
  reelIg: number | null    // Reels du profil publiés sur la période d'après Instagram (null = stats illisibles)
  seen: number             // Reels de ScaleFlow retrouvés sur Instagram
  miss: number             // Reels de ScaleFlow vérifiés et PAS retrouvés sur le profil
  wait: number             // Reels de ScaleFlow pas encore vérifiés (aucune lecture des stats depuis)
  posts: number            // posts du compte sur la période, toutes sources (le plus grand des deux comptages)
  lastPost: number | null
  storyOk: boolean         // Story CTA publiée par ScaleFlow sur la période
  storyAt: number | null
  storyErr: number
  story: StoryCheck        // live = en ligne avec le lien · nolink = en ligne sans lien · gone = publiée mais plus en ligne
  igLink: boolean | null   // Story avec lien en ligne à la dernière lecture (null = stats illisibles)
  cta: boolean             // Story CTA faite (publiée par ScaleFlow ou en ligne avec le lien)
  err: string | null       // dernier échec de la période pas rattrapé depuis
  readAt: number | null    // dernière lecture des stats Instagram
}
export interface DayInputs {
  stats: Record<string, IgStat>
  entries: IrtResultEntry[]
  /** Story CTA notée ailleurs que dans les résultats (réglages d'équipe) : clé « iPhone::@compte » en minuscules → heure */
  storyAt?: Map<string, number>
  from: number; to: number
  live?: boolean
  now?: number
}
const keyOf = (device: string, name: string) => `${device}::${name.toLowerCase()}`

/** Une ligne par compte : posts de ScaleFlow sur la période, ce qu'Instagram en montre, et ce qui reste à vérifier. Pure. */
export function buildDayRows(accounts: DayAccount[], inp: DayInputs): DayRow[] {
  const now = inp.now ?? Date.now(), live = inp.live ?? inp.to >= now - 60_000
  const by = new Map<string, IrtResultEntry[]>()
  for (const e of inp.entries) {
    if (!e || !e.name || !(e.at >= inp.from && e.at <= inp.to)) continue
    if (e.action !== 'reel' && e.action !== 'carousel' && e.action !== 'story') continue
    const k = keyOf(e.device, e.name)
    const l = by.get(k); if (l) l.push(e); else by.set(k, [e])
  }
  return accounts.map(a => {
    const key = keyOf(a.device, a.name), user = a.name.replace(/^@/, '').toLowerCase()
    const es = (by.get(key) ?? []).slice().sort((x, y) => x.at - y.at)
    const s = inp.stats[user]
    const readable = !!s && !s.missing
    const readAt = s ? Date.parse(s.at) || null : null
    const reels = es.filter(e => e.action === 'reel' && e.ok)
    const trial = reels.filter(e => e.trial).length
    const plain = reels.filter(e => !e.trial).map(e => e.at)
    const carOk = es.filter(e => e.action === 'carousel' && e.ok).length
    const postErr = es.filter(e => (e.action === 'reel' || e.action === 'carousel') && !e.ok).length
    const recent = readable ? s.recent ?? [] : []
    const reelIg = readable ? recent.filter(r => r.at >= inp.from && r.at <= inp.to).length : null
    // Reels de ScaleFlow vérifiables : ceux qu'une lecture des stats a suivis d'au moins 8 min
    let seen = 0, miss = 0, wait = plain.length
    if (readable && readAt && plain.length) {
      const checkable = plain.filter(t => t <= readAt - VERIFY_GRACE).length
      const found = recent.filter(r => r.at >= plain[0] - BEFORE && r.at <= Math.min(readAt, inp.to + BEFORE)).length
      seen = Math.min(checkable, found); miss = checkable - seen; wait = plain.length - checkable
    }
    const lastSf = Math.max(0, ...es.filter(e => e.ok && e.action !== 'story').map(e => e.at))
    const lastIg = Math.max(0, ...recent.filter(r => r.at <= inp.to).map(r => r.at))
    // Story CTA
    const stOk = es.filter(e => e.action === 'story' && e.ok).map(e => e.at)
    const extra = inp.storyAt?.get(key) ?? 0
    const storyAt = Math.max(0, ...stOk, extra >= inp.from && extra <= inp.to ? extra : 0) || null
    const storyErr = es.filter(e => e.action === 'story' && !e.ok).length
    const igLink = readable ? !!s.storyLink : null
    let story: StoryCheck = 'none'
    if (storyAt) {
      if (!live) story = 'past'
      else if (!readable || !readAt || readAt < storyAt + VERIFY_GRACE) story = 'wait'
      else story = s.storyLink ? 'live' : s.story ? 'nolink' : readAt - storyAt < 23 * 3600_000 ? 'gone' : 'past'
    } else if (live && igLink) story = 'live'
    // dernier échec pas rattrapé par une réussite du même type
    let err: string | null = null
    for (const kind of ['reel', 'carousel', 'story'] as const) {
      const l = es.filter(e => e.action === kind)
      const lastErr = l.filter(e => !e.ok).pop(), lastOk = l.filter(e => e.ok).pop()
      if (lastErr && (!lastOk || lastErr.at > lastOk.at)) err = lastErr.error || 'échec'
    }
    return {
      ...a, key, user, active: !a.fresh && !a.parked,
      reelOk: reels.length, trial, carOk, postErr, reelIg, seen, miss, wait,
      posts: Math.max(reels.length + carOk, reelIg ?? 0), lastPost: Math.max(lastSf, lastIg) || null,
      storyOk: !!storyAt, storyAt, storyErr, story, igLink, cta: !!storyAt || (live && !!igLink),
      err, readAt,
    }
  })
}

export interface DaySum {
  n: number                // comptes sur lesquels on attend des posts
  off: number              // comptes laissés de côté (neufs de moins de 24 h, en pause)
  reels: number            // Reels publiés par ScaleFlow
  trials: number; cars: number
  postErr: number
  reelsIg: number          // Reels retrouvés sur les profils (Instagram)
  read: number             // comptes dont les stats sont lisibles
  seen: number; miss: number; wait: number
  withPost: number         // comptes avec au moins un post
  noPost: number           // comptes sans aucun post sur la période
  atGoal: number           // comptes à l'objectif (≥ goal posts) ; = withPost sans objectif
  cta: number              // comptes avec la Story CTA faite
  ctaLive: number          // … dont Story en ligne avec le lien à la dernière lecture
  ctaBad: number           // Story publiée par ScaleFlow mais plus en ligne, ou en ligne sans lien
  ctaWait: number
  noCta: number
  storyErr: number
  failed: number           // comptes avec un échec pas rattrapé
  causes: { reason: string; n: number }[]
  last: number | null
}
/** Totaux d'un ensemble de comptes. `goal` = nombre de posts attendus par compte (0 = au moins un). Pure. */
export function sumDay(rows: DayRow[], goal = 0): DaySum {
  const act = rows.filter(r => r.active), g = Math.max(1, Math.floor(goal) || 0)
  const add = (f: (r: DayRow) => number) => rows.reduce((n, r) => n + f(r), 0)
  const causes = new Map<string, number>()
  for (const r of rows) if (r.err) causes.set(r.err, (causes.get(r.err) ?? 0) + 1)
  return {
    n: act.length, off: rows.length - act.length,
    reels: add(r => r.reelOk), trials: add(r => r.trial), cars: add(r => r.carOk), postErr: add(r => r.postErr),
    reelsIg: add(r => r.reelIg ?? 0), read: rows.filter(r => r.reelIg != null).length,
    seen: add(r => r.seen), miss: add(r => r.miss), wait: add(r => r.wait),
    withPost: act.filter(r => r.posts > 0).length, noPost: act.filter(r => !r.posts).length, atGoal: act.filter(r => r.posts >= g).length,
    cta: act.filter(r => r.cta).length, ctaLive: act.filter(r => r.story === 'live').length,
    ctaBad: rows.filter(r => r.story === 'gone' || r.story === 'nolink').length, ctaWait: rows.filter(r => r.story === 'wait').length,
    noCta: act.filter(r => !r.cta).length, storyErr: add(r => r.storyErr),
    failed: rows.filter(r => r.err).length,
    causes: [...causes].map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n).slice(0, 5),
    last: Math.max(0, ...rows.map(r => Math.max(r.lastPost ?? 0, r.storyAt ?? 0))) || null,
  }
}

export type DayGroupBy = 'group' | 'market' | 'phone'
export interface DayGroup { key: string; label: string; rows: DayRow[]; sum: DaySum }
const MARKET_ORDER: (Market | null)[] = ['fr', 'us', 'de', null]
/** Comptes regroupés par groupe d'iPhones (une modèle), par marché ou par iPhone, avec leurs totaux. Pure. */
export function groupDay(rows: DayRow[], by: DayGroupBy, goal = 0, marketLabel: (m: Market | null) => string = m => m ?? 'Sans marché', noGroup = 'Sans groupe'): DayGroup[] {
  const map = new Map<string, DayRow[]>()
  for (const r of rows) { const k = by === 'phone' ? r.device : by === 'group' ? r.group ?? '' : r.market ?? ''; const l = map.get(k); if (l) l.push(r); else map.set(k, [r]) }
  const groups = [...map].map(([key, rs]): DayGroup => ({ key, label: by === 'phone' ? rs[0].phone : by === 'group' ? key || noGroup : marketLabel(rs[0].market ?? null), rows: rs, sum: sumDay(rs, goal) }))
  if (by === 'market') return groups.sort((a, b) => MARKET_ORDER.indexOf((a.key || null) as Market | null) - MARKET_ORDER.indexOf((b.key || null) as Market | null))
  if (by === 'group') return groups.sort((a, b) => !a.key ? 1 : !b.key ? -1 : a.key.localeCompare(b.key, 'fr', { numeric: true }))
  return groups.sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }))
}

export type CatchKey = 'noPost' | 'under' | 'noCta' | 'miss' | 'ctaBad' | 'failed'
/** Comptes à rattraper, par raison. `under` = sous l'objectif (seulement s'il y en a un, hors comptes sans post). Pure. */
export function catchUp(rows: DayRow[], goal = 0): Record<CatchKey, DayRow[]> {
  const g = Math.floor(goal) || 0
  return {
    noPost: rows.filter(r => r.active && !r.posts),
    under: g > 1 ? rows.filter(r => r.active && r.posts > 0 && r.posts < g) : [],
    noCta: rows.filter(r => r.active && !r.cta),
    miss: rows.filter(r => r.miss > 0),
    ctaBad: rows.filter(r => r.story === 'gone' || r.story === 'nolink'),
    failed: rows.filter(r => !!r.err),
  }
}

/** Comptes dont un post de ScaleFlow attend encore sa vérification, et pour lesquels une lecture des stats serait
 *  concluante MAINTENANT (post vieux d'au moins 10 min). Les plus anciens d'abord. Pure. */
export function verifyDue(rows: DayRow[], now = Date.now()): string[] {
  const due: { user: string; at: number }[] = []
  for (const r of rows) {
    const ats: number[] = []
    if (r.wait > 0 && r.lastPost) ats.push(r.lastPost)
    if (r.story === 'wait' && r.storyAt) ats.push(r.storyAt)
    const at = Math.max(0, ...ats)
    if (at && now - at >= VERIFY_GRACE + 2 * 60_000) due.push({ user: r.user, at })
  }
  return [...new Map(due.sort((a, b) => a.at - b.at).map(d => [d.user, d])).keys()]
}

/** Bilan à coller dans un message (une ligne Reels et une ligne Story CTA par groupe, phrases courtes). Pure. */
export function dayReportText(groups: DayGroup[], total: DaySum, opts: { title: string; goal?: number }): string {
  const g = Math.floor(opts.goal ?? 0) || 0
  const reelLine = (s: DaySum) => {
    const bits = [`${s.reels + s.cars} publié(s)`, g > 1 ? `${s.atGoal}/${s.n} comptes à ${g}` : `${s.withPost}/${s.n} comptes`]
    if (s.miss) bits.push(`${s.miss} pas vu(s) sur Instagram`)
    if (s.postErr) bits.push(`${s.postErr} raté(s)`)
    return bits.join(' · ')
  }
  const ctaLine = (s: DaySum) => {
    const bits = [`${s.cta}/${s.n} comptes`]
    if (s.ctaBad) bits.push(`${s.ctaBad} à refaire`)
    if (s.storyErr) bits.push(`${s.storyErr} ratée(s)`)
    return bits.join(' · ')
  }
  const lines = [opts.title]
  for (const x of groups.filter(x => x.sum.n > 0)) lines.push(`-> Posting Reels ${x.label} : ${reelLine(x.sum)}`)
  for (const x of groups.filter(x => x.sum.n > 0)) lines.push(`-> Story CTA ${x.label} : ${ctaLine(x.sum)}`)
  if (groups.length > 1) lines.push(`-> Total : ${total.reels + total.cars} Reels · Story CTA ${total.cta}/${total.n} comptes`)
  return lines.join('\n')
}
