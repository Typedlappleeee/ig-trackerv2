// iRemoTech sur SERVEUR — ROUTINES : un lancement qui se répète tout seul (« tous les jours à 14 h, 1 Reel sur tous les
// comptes de STEVIE1 »). La routine garde la RECETTE (iPhones, comptes, dossier de la Banque, descriptions, options,
// jours et heures) ; à chaque heure prévue, le programme serveur fabrique un plan neuf (vidéos jamais publiées, nouvelles
// descriptions) et le met dans la file comme une session normale.
// Stockage : une ligne de `irt_server_runs` avec `status` = 'routine' (aucun SQL) — `plan` = la recette (RoutineDef),
// `progress` = { enabled, next, last, lastError, fired }.
import type { Market } from './captionMarkets'
import { isSpoofCopy } from './bankSpaces'
import { dueToday, winnerFolder, userOf, type RepostState } from './irtWinnerRepost'
import { harvestGate, gateTargets, gateNote, gateNone, type StoryGate } from './irtStoryGate'
import { autoLink, domainFor } from './irtLinks'
import { parseTeam, accountMarket, type IrtTeam } from './irtTeam'
import { scanDrift, refineDrift, accountAddedAt, accountFirstSeenAt } from './irtAccounts'
import { parseSeen, seenKey } from './irtSeen'
import type { IrtJob } from './iremotech'
import type { ServerPlan, ServerOpts, ServerJob, ServerVid, ServerLoc } from './irtServerSession'
import { dtf } from './intlCache'

export type RoutineKind = 'reel' | 'story' | 'warmup' | 'scan'
// containers null = tous les comptes de l'iPhone au moment du lancement ; folder = dossier de la Banque propre à cet iPhone
// (preset « un dossier par groupe » : 2 modèles sur le même marché, chacune ses vidéos — demande du propriétaire,
// 10/12/2026), sinon le dossier de la routine
export interface RoutinePhone { dev: string; name: string; containers: string[] | null; folder?: string }
export interface RoutineText { mode: 'list' | 'ai'; list?: string[]; market?: Market; prompt?: string }
export interface RoutineDef {
  routine: true
  kind: RoutineKind
  phones: RoutinePhone[]
  times: string[]              // « HH:MM », heure locale de `tz`
  days: number[]               // 0 = dimanche … 6 = samedi ; vide = tous les jours
  tz: string                   // fuseau de la personne qui a créé la routine (ex. Europe/Paris)
  folder?: string              // dossier de la Banque (Reels / Story) — médias rangés directement dedans
  perAcct?: number             // posts par compte à chaque passage (Reels)
  captions?: RoutineText & { location?: boolean }
  // domain / domains = domaines des liens automatiques (par défaut / par marché) au moment de la création ; markets /
  // acctMarkets = marché de chaque iPhone / compte à ce moment-là — secours quand le programme serveur est trop ancien
  // pour les relire (VERSION < 11)
  story?: { links: Record<string, string>; defaultLink: string; texts: RoutineText; domain?: string; domains?: Partial<Record<Market, string>>; phoneDomains?: Record<string, string>; groupDomains?: Record<string, string>; phoneGroups?: Record<string, string>; markets?: Record<string, Market>; acctMarkets?: Record<string, Market> }
  opts: ServerOpts
  /** TRIALS DES MEILLEURES VIDÉOS (demande du propriétaire, 06/12/2026 : « les trials, pas besoin de choisir de fichiers,
   *  ça reprend juste les vidéos qui ont le plus marché sur le compte ») : pas de dossier — chaque compte reposte en Reel
   *  d'essai ses `top` Reels les plus vus (au moins `minViews` vues), `perAcct` trials par compte, à partir des copies
   *  spoofées prêtes dans « Trials/<code> » (préparées par ScaleFlow ouvert sur un PC : irtBestTrials.ts). */
  best?: { top: number; minViews: number }
  /** SÉRIE (« toutes les 3 h à partir de 14 h, 4 fois ») : passages à `start`, `start + hours`, … `count` fois, puis plus
   *  rien. Quand ce champ est là, `times` / `days` ne servent pas. `start` = instant (ms) du 1er passage. */
  every?: SeriesDef
}
export interface SeriesDef { start: number; hours: number; count: number }
export interface RoutineState { enabled?: boolean; next?: string | null; last?: string | null; lastError?: string | null; fired?: number }

const pad = (n: number) => String(n).padStart(2, '0')
/** Décalage (ms) du fuseau `tz` par rapport à UTC à l'instant `at`. */
function tzOffset(at: number, tz: string): number {
  try {
    const p = Object.fromEntries(dtf('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(at)).map(x => [x.type, x.value]))
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) - Math.floor(at / 1000) * 1000
  } catch { return 0 }
}
/** Instant UTC d'une date / heure locale de `tz`. */
function zonedToUtc(y: number, m: number, d: number, hh: number, mm: number, tz: string): number {
  const guess = Date.UTC(y, m, d, hh, mm)
  const a = guess - tzOffset(guess, tz)
  return guess - tzOffset(a, tz)   // 2e passe : changement d'heure
}
// ── Heure de PARIS pour tout ce qui est programmé (demande du propriétaire, 30/11/2026) ─────────────────────────
// Avant, l'heure saisie était celle de l'ordinateur qui programmait : un VA à l'étranger lançait à SON heure.
export const PARIS = 'Europe/Paris'
/** Valeur d'un champ date-heure du navigateur (« AAAA-MM-JJTHH:MM ») lue comme l'heure de PARIS → instant (ms).
 *  null si la valeur n'est pas une date valide. Pure. */
export function parisInputToUtc(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || '')
  if (!m) return null
  const [y, mo, d, hh, mi] = m.slice(1).map(Number)
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mi > 59) return null
  return zonedToUtc(y, mo - 1, d, hh, mi, PARIS)
}
/** Instant (ms) → valeur d'un champ date-heure du navigateur (« AAAA-MM-JJTHH:MM ») à l'heure de PARIS. Pure. */
export function utcToParisInput(at: number): string {
  const d = new Date(at + tzOffset(at, PARIS))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}
const parts = (at: number, tz: string) => Object.fromEntries(dtf('fr-FR', { timeZone: tz, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .formatToParts(new Date(at)).map(x => [x.type, x.value])) as Record<string, string>
/** « 01/12 14:00 » à l'heure de Paris (ou d'un autre fuseau). Pure. */
export function fmtZoned(at: number, tz = PARIS, withDay = true): string {
  try { const p = parts(at, tz); return withDay ? `${p.day}/${p.month} ${p.hour}:${p.minute}` : `${p.hour}:${p.minute}` } catch { return '' }
}
/** Le fuseau `tz` est à la même heure que Paris à cet instant (ordinateur réglé sur la France, la Belgique…). Pure. */
export function sameClockAsParis(at: number, tz: string): boolean { return tzOffset(at, tz) === tzOffset(at, PARIS) }
/** Fuseau de l'ordinateur (navigateur). */
export const browserTz = (): string => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || PARIS } catch { return PARIS } }

// ── SÉRIE : « à partir de 14 h, un passage toutes les 3 h, 4 fois » (demande du propriétaire, 04/12/2026) ─────────────
export const SERIES_MAX = 48
const hoursLabel = (h: number) => Number.isInteger(h) ? `${h} h` : `${Math.floor(h)} h ${pad(Math.round((h % 1) * 60))}`
/** Instant (ms) du prochain « HH:MM » à l'heure de Paris, strictement après `now` (aujourd'hui, sinon demain). null si
 *  l'heure n'est pas valide. Pure. */
export function nextParisClock(time: string, now: number): number | null {
  const m = /^\s*(\d{1,2})[:h](\d{2})\s*$/.exec(time || '')
  if (!m) return null
  const hh = Number(m[1]), mm = Number(m[2])
  if (hh > 23 || mm > 59) return null
  const local = new Date(now + tzOffset(now, PARIS))
  for (let add = 0; add < 3; add++) {
    const at = zonedToUtc(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + add, hh, mm, PARIS)
    if (at > now) return at
  }
  return null
}
/** Série prête à enregistrer, ou null si un réglage n'est pas valide (heure, intervalle de 30 min à 24 h, 1 à 48 fois). Pure. */
export function makeSeries(time: string, hours: number, count: number, now: number): SeriesDef | null {
  const start = nextParisClock(time, now)
  if (start == null || !(hours >= 0.5 && hours <= 24) || !(count >= 1 && count <= SERIES_MAX)) return null
  return { start, hours: Math.round(hours * 2) / 2, count: Math.floor(count) }
}
/** Tous les passages d'une série (instants en ms). Pure. */
export function seriesTimes(e: SeriesDef): number[] { return Array.from({ length: Math.max(0, Math.floor(e.count)) }, (_, k) => e.start + k * e.hours * 3600_000) }
/** « 04/12 14:00 · 17:00 · 20:00 · 23:00 · 05/12 02:00 » (heure de Paris ; le jour n'est redit que quand il change). Pure. */
export function describeSeries(e: SeriesDef): string {
  let day = ''
  return seriesTimes(e).map(at => { const f = fmtZoned(at), d = f.slice(0, 5); const out = d === day ? f.slice(6) : f; day = d; return out }).join(' · ')
}
/** Heures valides, triées, sans doublon (« 14:00 »). Pure. */
export function cleanTimes(times: string[]): string[] {
  return [...new Set(times.map(t => { const m = /^\s*(\d{1,2})[:h](\d{2})\s*$/.exec(t); if (!m) return ''; const h = Number(m[1]), mi = Number(m[2]); return h < 24 && mi < 60 ? `${pad(h)}:${pad(mi)}` : '' }).filter(Boolean))].sort()
}
/** Prochain passage STRICTEMENT après `from` (ms). null = aucune heure valide. Pure. */
export function nextRun(def: Pick<RoutineDef, 'times' | 'days' | 'tz'> & { every?: SeriesDef }, from: number): number | null {
  if (def.every) {
    // série : le plus petit passage après `from` ; plus rien après le dernier
    const { start, hours, count } = def.every, step = hours * 3600_000
    if (!(step > 0) || !(count >= 1) || !Number.isFinite(start)) return null
    const k = from < start ? 0 : Math.floor((from - start) / step) + 1
    return k < Math.floor(count) ? start + k * step : null
  }
  const times = cleanTimes(def.times)
  if (!times.length) return null
  const local = new Date(from + tzOffset(from, def.tz))   // « horloge murale » du fuseau, lue en UTC
  for (let add = 0; add < 9; add++) {
    const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + add))
    if (def.days.length && !def.days.includes(day.getUTCDay())) continue
    for (const t of times) {
      const [hh, mm] = t.split(':').map(Number)
      const at = zonedToUtc(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh, mm, def.tz)
      if (at > from) return at
    }
  }
  return null
}
const DAY = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
/** « Tous les jours à 14:00 et 19:30 » / « lun., mer. à 09:00 ». Pure. */
export function describeRhythm(def: Pick<RoutineDef, 'times' | 'days'> & { tz?: string; every?: SeriesDef }): string {
  if (def.every) return `Toutes les ${hoursLabel(def.every.hours)}, ${Math.floor(def.every.count)} fois, à partir du ${fmtZoned(def.every.start)}`
  const times = cleanTimes(def.times).join(' et ')
  const days = !def.days.length || def.days.length === 7 ? 'Tous les jours' : [...def.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => DAY[d]).join(', ')
  // routine créée depuis un ordinateur réglé sur un autre fuseau (avant l'heure de Paris pour tous) : on le dit
  const zone = def.tz && def.tz !== PARIS && !sameClockAsParis(Date.now(), def.tz) ? ` (heure de ${def.tz.split('/').pop()?.replace(/_/g, ' ')})` : ''
  return `${days} à ${times || '—'}${zone}`
}
// ── Fiche d'une routine (page Serveur) : « pouvoir voir les infos des routines, le marché lancé, le dossier de posting,
// les comptes » (propriétaire, 04/12/2026). Tout est lu dans la recette gardée à la création. ─────────────────────────
export interface RoutineFacts {
  /** marché des textes générés (descriptions des Reels, textes du sticker de la Story) ; null = pas de texte automatique */
  market: Market | null
  /** d'où viennent les textes, en clair */
  text: string
  /** lien de la Story CTA (routine Story seulement) */
  link: string | null
  folder: string | null
  /** dossiers utilisés et nombre d'iPhones sur chacun (un dossier par groupe : plusieurs) */
  folders: { folder: string; phones: number }[]
  /** médias à prendre dans le dossier à CHAQUE passage, par compte */
  perAccount: number
  /** réglages cochés à la création, en clair */
  options: string[]
}
const minutes = (ms: number) => Math.round(ms / 6000) / 10
/** Ce qu'une routine fait, en clair. Pure. */
export function routineFacts(def: RoutineDef): RoutineFacts {
  const o = def.opts ?? ({} as ServerOpts)
  const options: string[] = []
  let market: Market | null = null, text = '', link: string | null = null
  if (def.kind === 'reel') {
    const c = def.captions
    if (c?.mode === 'ai') { market = c.market ?? null; text = c.location ? 'Description automatique, avec un lieu du marché' : 'Description automatique' }
    else if (c?.list?.length) text = `${c.list.length} légende(s) de la liste, tirées au hasard`
    else text = 'Sans description'
    if (o.trial) options.push('Reel d’essai (Trial)')
    if (o.trash) options.push('vidéo retirée de la Banque une fois publiée')
    if ((def.perAcct ?? 1) > 1) options.push(o.gapScroll ? `${o.gapMin} min de scroll entre deux posts du même compte` : `${o.gapMin} min de pause entre deux posts du même compte`)
  } else if (def.kind === 'story') {
    const st = def.story
    if (st?.texts.mode === 'ai') { market = st.texts.market ?? null; text = 'Texte du sticker automatique' }
    else if (st?.texts.list?.length) text = `${st.texts.list.length} texte(s) de sticker de la liste`
    else text = 'Sticker sans texte (le lien seul)'
    const manual = Object.keys(st?.links ?? {}).length
    const domains = [st?.domain, ...Object.values(st?.domains ?? {}), ...Object.values(st?.groupDomains ?? {}), ...Object.values(st?.phoneDomains ?? {})].filter((x): x is string => !!x)
    link = [manual ? `${manual} lien(s) écrit(s) à la main` : '', domains.length ? `lien automatique (${[...new Set(domains)].join(', ')})` : '', st?.defaultLink ? `lien par défaut ${st.defaultLink}` : ''].filter(Boolean).join(' · ') || 'lien automatique de chaque compte'
    options.push('nouvelle IP avant chaque compte')
    if (o.storyUnique) options.push('métadonnées uniques sur les photos')
    options.push('seules les copies spoofées sont publiées, puis consommées')
  } else if (def.kind === 'warmup') {
    const w = o.warmup
    text = w ? `${minutes(w.minMs)} à ${minutes(w.maxMs)} min de scroll par compte` : 'Scroll par compte'
    if (w) options.push(`${Math.round(w.likeRate * 100)} % de likes`, w.commentRate > 0 ? `${Math.round(w.commentRate * 100)} % de commentaires` : 'sans commentaire')
  }
  if (def.kind !== 'story' && o.airplaneOn) options.push('nouvelle IP entre chaque compte')
  options.push(o.parallel ? 'iPhones en même temps' : 'un iPhone après l’autre')
  const byFolder = new Map<string, number>()
  if (def.kind === 'reel' && def.best) { /* Trials des meilleures vidéos : pas de dossier */ }
  else if (def.kind === 'reel' || def.kind === 'story') for (const p of def.phones) { const f = (p.folder || def.folder || '').trim(); if (f) byFolder.set(f, (byFolder.get(f) ?? 0) + 1) }
  const folders = [...byFolder].map(([folder, phones]) => ({ folder, phones }))
  return { market, text, link, folder: def.folder || folders[0]?.folder || null, folders, perAccount: def.kind === 'reel' ? Math.max(1, def.perAcct ?? 1) : def.kind === 'story' ? 1 : 0, options }
}
/** Comptes CHOISIS d'une routine recalés sur la liste ACTUELLE de l'iPhone (Story CTA du 05/12/2026 au matin : routine
 *  créée avec des comptes cochés, remplacés depuis sur les iPhones → 29 posts « introuvables » sur 50) : un compte encore
 *  sur l'iPhone est gardé, un compte parti est RETIRÉ du passage (`dropped`) — jamais remplacé par un autre compte de
 *  l'iPhone (demande du propriétaire, 05/12/2026 : on ne poste jamais sur un compte qui n'a pas été sélectionné).
 *  Containers d'un jailbreak (sans « @ ») jamais touchés ; liste actuelle vide, douteuse ou de jailbreak = rien ne
 *  change. Pure. */
export function realignTargets(targets: string[], current: string[]): { list: string[]; dropped: string[] } {
  const norm = (u: string) => u.replace(/^@/, '').trim().toLowerCase()
  const normal = current.length > 0 && current.every(c => c.startsWith('@'))
  if (!normal) return { list: [...targets], dropped: [] }
  const onPhone = new Map(current.map(c => [norm(c), c]))
  const list: string[] = [], dropped: string[] = []
  for (const t of targets) {
    if (!t.startsWith('@')) list.push(t)
    else if (onPhone.has(norm(t))) list.push(onPhone.get(norm(t))!)
    else dropped.push(t)
  }
  return { list: [...new Set(list)], dropped }
}
/** Depuis quand le compte est connu sur l'iPhone (ms) — MÊME règle que la pastille « NEW » du Suivi des comptes : date
 *  exacte (apparu entre deux lectures iRemoTech), sinon la plus ancienne fois où il a été vu (réglages d'équipe `since` /
 *  `added`, 1re lecture iRemoTech qui le contient). Les comptes d'un iPhone TOUT NEUF n'ont que des lectures récentes :
 *  ils sont donc « neufs » eux aussi. null = inconnu, ou marqué « déjà là avant » par l'équipe (jamais neuf). Pure. */
export function accountSince(jobs: IrtJob[], dev: string, account: string, team?: Pick<IrtTeam, 'since' | 'added' | 'oldAccs'> | null): number | null {
  const u = account.replace(/^@/, '').toLowerCase(), k = `${dev}::@${u}`
  if (team?.oldAccs.includes(k) || team?.added[k] === 1) return null
  const exact = accountAddedAt(jobs, u)
  if (exact) return exact
  const seen = [team?.since[k], team?.added[k], accountFirstSeenAt(jobs, u)].filter((x): x is number => !!x && x > 1)
  return seen.length ? Math.min(...seen) : null
}
/** Compte ajouté sur l'iPhone depuis MOINS de 24 h (compte tout neuf, ou iPhone tout neuf) : une routine ne poste pas
 *  dessus (demande du propriétaire, 05/12/2026 : « sauf les nouveaux de 24 h », « sauf les nouveaux devices »). Date
 *  inconnue = pas considéré comme neuf. Pure. */
export const NEW_ACCOUNT_MS = 24 * 3600_000
export function tooNewToPost(jobs: IrtJob[], account: string, now: number, dev = '', team?: Pick<IrtTeam, 'since' | 'added' | 'oldAccs'> | null): boolean {
  const at = accountSince(jobs, dev, account, team)
  return at != null && now - at < NEW_ACCOUNT_MS
}
/** Les Reels d'un compte à reposter en Trial : ses `top` Reels les PLUS VUS parmi ceux que ScaleFlow connaît (12
 *  derniers), avec au moins `minViews` vues ; codes du plus vu au moins vu. Pure. */
export function bestCodes(stat: { recent?: { views: number; code?: string }[] } | undefined | null, top: number, minViews: number): string[] {
  const seen = new Set<string>()
  return [...(stat?.recent ?? [])].filter(r => !!r.code && r.views >= Math.max(0, minViews)).sort((a, b) => b.views - a.views)
    .map(r => r.code!).filter(c => !seen.has(c) && !!seen.add(c)).slice(0, Math.max(1, Math.min(5, Math.floor(top) || 1)))
}
/** Comptes d'une routine, iPhone par iPhone. `all` = tous les comptes de l'iPhone au moment du passage : ceux de la liste
 *  actuelle (`current`, quand elle est connue) ; comptes choisis = recalés sur la liste actuelle (`realignTargets` : ce que
 *  le prochain passage fera vraiment), `dropped` = comptes de la recette qui ne sont plus sur l'iPhone (ignorés). Pure. */
export function routineAccounts(def: RoutineDef, current: Record<string, string[]> = {}): { dev: string; name: string; all: boolean; accounts: string[]; dropped: string[] }[] {
  return def.phones.map(p => {
    if (p.containers === null) return { dev: p.dev, name: p.name, all: true, accounts: current[p.dev] ?? [], dropped: [] }
    const r = realignTargets(p.containers, current[p.dev] ?? [])
    return { dev: p.dev, name: p.name, all: false, accounts: r.list, dropped: r.dropped }
  })
}
export const ROUTINE_LABEL: Record<RoutineKind, string> = { reel: 'Reels', story: 'Story CTA', warmup: 'Warm-up', scan: 'Scan des comptes + stats' }
/** Titre d'une routine. Pure. */
export function routineTitle(def: RoutineDef): string {
  if (def.kind === 'scan') return 'Scan des comptes + stats · tous les iPhones'
  const what = def.kind === 'reel' ? (def.best ? `${def.perAcct ?? 1} Trial(s) par compte · meilleures vidéos` : `${def.perAcct ?? 1} Reel(s) par compte`) : def.kind === 'story' ? 'Story CTA' : 'Warm-up'
  return `${what} · ${def.phones.map(p => p.name).join(', ')}`
}

// ── Fabrication du plan au moment du passage ────────────────────────────────────────────────────────────────────
export interface BankRowLite { id: string; title: string | null; storage_path: string | null; file_url: string | null; used_count?: number | null; notes?: string | null; tags?: string[] | null }
export interface RoutineEnv {
  /** médias rangés DIRECTEMENT dans le dossier (non supprimés) */
  bank: (folder: string) => Promise<BankRowLite[]>
  /** comptes / containers connus de l'iPhone */
  containers: (dev: string) => Promise<string[]>
  /** dernières lectures des comptes de l'iPhone par iRemoTech (`list_accounts`) et enregistrement de la liste recalée pour
   *  toute l'équipe — programme serveur VERSION 17+ (sinon absents : la liste enregistrée sert telle quelle) */
  read?: (dev: string) => Promise<IrtJob[] | null>
  saveConts?: (dev: string, list: string[]) => Promise<void>
  /** stats Instagram partagées (`__sf_igstats__` : 12 derniers Reels de chaque compte, avec leurs vues) — programme
   *  serveur VERSION 20+, nécessaire aux « Trials des meilleures vidéos » */
  stats?: () => Promise<Record<string, { recent?: { at: number; views: number; code?: string }[] }> | null>
  /** ligne partagée `__sf_seen__` brute (comptes vus / manquants à l'écran) — programme serveur VERSION 18+ : le recalage
   *  n'annule pas ce qui a été lu à l'écran APRÈS la lecture iRemoTech (sans elle : recalage entier, comme la VERSION 17) */
  seen?: () => Promise<unknown>
  /** vidéos d'origine déjà publiées par compte (`dev::compte` → titres de base) et liens CTA de l'équipe */
  // linkDomain / linkDomains = domaines des liens CTA automatiques, par défaut / par marché (irtLinks.ts) ; raw = réglages
  // d'équipe bruts (marché des iPhones et des comptes) — ces deux derniers : programme serveur VERSION 11+
  team: () => Promise<{ posted: Record<string, string[]>; links: Record<string, string>; jb?: string[]; linkDomain?: string; linkDomains?: Partial<Record<Market, string>>; linkPhones?: Record<string, string>; linkGroups?: Record<string, string>; raw?: unknown }>
  /** tous les iPhones de l'espace à cet instant (scan quotidien) — absent sur un programme serveur trop ancien */
  devices?: () => Promise<{ dev: string; name: string }[]>
  /** médias déjà pris par une session en attente / en cours (jamais donnés deux fois) */
  busy: () => Promise<string[]>
  /** n textes générés (descriptions ou CTA) pour un marché, avec le prompt de la routine */
  texts: (kind: 'caption' | 'cta', market: Market, prompt: string | undefined, n: number) => Promise<string[]>
  /** lieu au hasard du marché (sérialisé) */
  city: (market: Market) => ServerLoc | null
  /** winners repostés chaque jour : état partagé et note des reposts prévus — programme serveur VERSION 16+ (sinon absents :
   *  la routine poste comme avant, sans winner) */
  reposts?: () => Promise<RepostState | null>
  markReposts?: (list: { user: string; dev: string; at: number }[]) => Promise<void>
  /** Story CTA réservée aux comptes éligibles (un Reel au seuil de vues, acquis à vie — irtStoryGate.ts) : réglage partagé
   *  de l'espace et note des comptes trouvés éligibles — programme serveur VERSION 25+ (sinon absents : la routine publie
   *  sur tous ses comptes, comme avant) */
  storyGate?: () => Promise<StoryGate | null>
  markStoryOk?: (list: { user: string; at: number; views: number; code?: string }[]) => Promise<void>
  rnd?: () => number
}
const isVideo = (r: BankRowLite) => /\.(mp4|mov|m4v|webm)(\?|$)/i.test(r.storage_path ?? r.file_url ?? '')
const isImage = (r: BankRowLite) => /\.(jpe?g|png|webp|heic)(\?|$)/i.test(r.storage_path ?? r.file_url ?? '')
const SENTINELS = ['__sf_folder__', '__sf_drive_folder__']
const baseOf = (t: string | null) => (t ?? '').split(' · ')[0].trim().toLowerCase()
const extOf = (r: BankRowLite, fallback: string) => { const e = ((r.storage_path ?? r.file_url ?? '').split('?')[0].split('.').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''); return ['mp4', 'mov', 'jpg', 'jpeg', 'png', 'webp', 'heic'].includes(e) ? e : fallback }
const toVid = (r: BankRowLite, fallback: string): ServerVid => ({ id: r.id, title: r.title ?? 'media', filename: `${r.title || 'media'}.${extOf(r, fallback)}`, storage_path: r.storage_path, file_url: r.file_url })

/** Scan quotidien : iPhones traités en même temps (le programme serveur plafonne lui-même). */
export const SCAN_POOL = 12
/** Scan quotidien : plus aucune lecture de statut à partir de cette heure (heure de Paris), pour que les iPhones soient
 *  libres quand l'équipe arrive (demande du propriétaire, 02/12/2026 : « à partir de 7 h on stop »). Scan lancé à 4 h :
 *  iRemoTech lit 50 statuts par heure, donc trois vagues (4 h, 5 h, 6 h). Réglable sur la carte du scan (`opts.statusStop`,
 *  « » = pas d'arrêt). */
export const SCAN_STATUS_STOP = '07:00'
/** Fin de la plage des statuts d'un scan qui commence à `from` : le prochain passage de l'heure `stop` (heure de Paris).
 *  0 = hors plage (ce passage est dans plus de `maxH` heures : scan lancé en journée → aucun statut n'est lu) ;
 *  null = pas d'heure d'arrêt. Pure. */
export function statusDeadline(stop: string | undefined, from: number, maxH = 8, tz = PARIS): number | null {
  const t = cleanTimes([stop ?? ''])[0]
  if (!t) return null
  const at = nextRun({ times: [t], days: [], tz }, from)
  if (at == null) return null
  return at - from <= maxH * 3_600_000 ? at : 0
}
/** Ordre des iPhones pour les statuts : il tourne d'un jour sur l'autre (jour de Paris), pour que ce ne soient pas
 *  toujours les mêmes iPhones, en fin de liste, qui restent sans lecture quand l'heure d'arrêt tombe. Pure. */
export function rotateByDay<T>(list: T[], at: number, tz = PARIS): T[] {
  if (list.length < 2) return [...list]
  const day = Math.floor((at + tzOffset(at, tz)) / 86_400_000)
  const start = ((day * 5) % list.length + list.length) % list.length
  return [...list.slice(start), ...list.slice(0, start)]
}
/** Plan d'un passage de la routine. Lève une erreur claire quand il ne peut pas être fabriqué (pas assez de vidéos…). */
export async function buildRoutinePlan(def: RoutineDef, env: RoutineEnv): Promise<ServerPlan> {
  const rnd = env.rnd ?? Math.random
  const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
  // Scan quotidien : TOUS les iPhones de l'espace à cet instant (les nouveaux compris), sauf les jailbreaks (iRemoTech
  // n'y voit que le compte du container ouvert) ; une tâche par iPhone, 12 iPhones à la fois (le statut de chaque compte
  // prend ~2 min par compte : iPhone par iPhone, le scan durerait des heures).
  if (def.kind === 'scan') {
    if (!env.devices) throw new Error('programme serveur trop ancien pour le scan : redémarre-le (il se met à jour tout seul)')
    const [devs, team] = [await env.devices(), await env.team()]
    const out: ServerPlan['phones'] = []
    for (const d of devs) {
      const known = [...new Set((await env.containers(d.dev)).filter(Boolean))]
      if ((team.jb ?? []).includes(d.dev) || known.some(c => /^default$/i.test(c.trim()))) continue
      out.push({ dev: d.dev, name: d.name, known, jobs: [{ container: 'comptes + stats', vids: [], caption: '' }] })
    }
    if (!out.length) throw new Error('aucun iPhone à scanner (clé iRemoTech absente, ou seulement des jailbreaks)')
    // statuts : une tâche FINALE pour tous les iPhones (comptes + stats d'abord, partout ; puis les statuts, limités par
    // iRemoTech à 50 comptes par heure pour l'agence — iPhone par iPhone, ils retenaient les autres iPhones des heures)
    const status = def.opts?.status !== false
    const phones: ServerPlan['phones'] = status
      ? [...out, { dev: '__status__', name: 'Statut Instagram', step: 'status', jobs: [], targets: out.map(p => ({ dev: p.dev, name: p.name, n: (p.known ?? []).filter(c => c.startsWith('@')).length })) }]
      : out
    return { kind: 'scan', opts: { ...def.opts, parallel: false, pool: SCAN_POOL, statusLater: status, statusStop: def.opts?.statusStop ?? SCAN_STATUS_STOP }, phones }
  }
  // comptes de chaque iPhone au moment du passage : la liste enregistrée, recalée sur la DERNIÈRE lecture iRemoTech de
  // moins de 36 h (comptes partis retirés, nouveaux ajoutés — `scanDrift`, et la liste recalée est enregistrée pour toute
  // l'équipe) ; puis tous ces comptes, ou la sélection gardée dans la recette recalée sur eux (`realignTargets`)
  const team0 = env.read ? await env.team() : null
  const jbs = new Set<string>(team0?.jb ?? [])
  const teamNow = team0?.raw ? parseTeam(team0.raw) : null   // dates « vu depuis » des comptes (réglages d'équipe)
  const seenSt = env.read && env.seen ? parseSeen(await env.seen().catch(() => null)) : null
  const now0 = Date.now()
  const currentOf = async (dev: string): Promise<{ list: string[]; jobs: IrtJob[] }> => {
    const known = (await env.containers(dev)).filter(Boolean)
    if (!env.read || jbs.has(dev) || !known.length || !known.every(c => c.startsWith('@'))) return { list: known, jobs: [] }
    const jobs = (await env.read(dev).catch(() => null)) ?? []
    const raw = jobs.length ? scanDrift(known, jobs, now0) : null
    // ce qui a été lu à l'écran APRÈS la lecture iRemoTech passe avant elle (compte ajouté / retiré en journée)
    const dr = raw && seenSt ? refineDrift(known, raw, a => seenSt.seen[seenKey(dev, a)] ?? 0, a => seenSt.miss[seenKey(dev, a)] ?? 0) : raw
    if (!dr) return { list: known, jobs }
    await env.saveConts?.(dev, dr.next).catch(() => undefined)
    return { list: dr.next, jobs }
  }
  const phones: { dev: string; name: string; targets: string[]; newSkipped?: string[]; folder?: string }[] = []
  let tooNewN = 0
  for (const p of def.phones) {
    const { list: current, jobs } = await currentOf(p.dev)
    // comptes cochés : ceux encore sur l'iPhone (jamais un remplaçant) ; sinon tous ses comptes. Dans les deux cas, SAUF
    // les comptes ajoutés depuis moins de 24 h (compte tout neuf, ou iPhone tout neuf) : ils ne postent pas
    const wanted = [...new Set((p.containers ? realignTargets(p.containers, current).list : current).filter(Boolean))]
    const fresh = jobs.length ? wanted.filter(c => c.startsWith('@') && tooNewToPost(jobs, c, now0, p.dev, teamNow)) : []
    const list = wanted.filter(c => !fresh.includes(c))
    tooNewN += fresh.length
    if (list.length) phones.push({ dev: p.dev, name: p.name, targets: list, ...(fresh.length ? { newSkipped: fresh } : {}), ...(p.folder ? { folder: p.folder } : {}) })
  }
  if (!phones.length) throw new Error(tooNewN ? `les ${tooNewN} compte(s) visés ont été ajoutés depuis moins de 24 h : rien à poster pour l’instant` : 'aucun compte connu sur les iPhones de la routine (relance « Détecter »)')
  // Story CTA : seulement les comptes ÉLIGIBLES quand la règle de l'espace est activée (un Reel au seuil de vues, acquis
  // à vie). Les autres sont laissés de côté et dits au journal ; aucun éligible = passage sans rien publier.
  const gateNotes = new Map<string, string[]>()
  if (def.kind === 'story' && env.storyGate) {
    const gate0 = await env.storyGate().catch(() => null)
    if (gate0?.on) {
      const stats = (env.stats ? await env.stats().catch(() => null) : null) ?? {}
      const gate = harvestGate(gate0, stats, now0)
      const fresh = Object.keys(gate.ok).filter(u => !gate0.ok[u])
      if (fresh.length) await env.markStoryOk?.(fresh.map(u => ({ user: u, ...gate.ok[u] }))).catch(() => undefined)
      let wantedN = 0
      const lost: string[] = []   // comptes des iPhones qui n'ont AUCUN compte éligible (iPhone retiré du passage)
      for (let i = phones.length - 1; i >= 0; i--) {
        const p = phones[i], { keep, held } = gateTargets(gate, p.targets, u => stats[u])
        wantedN += p.targets.length
        if (!held.length) continue
        if (keep.length) { phones[i] = { ...p, targets: keep }; gateNotes.set(p.dev, [gateNote(held, gate.min)]) }
        else { phones.splice(i, 1); lost.unshift(...held) }
      }
      if (!phones.length) throw new Error(gateNone(wantedN, gate.min))
      if (lost.length) gateNotes.set(phones[0].dev, [...(gateNotes.get(phones[0].dev) ?? []), gateNote(lost, gate.min)])
    }
  }
  const skippedOf = (p: { newSkipped?: string[] }) => p.newSkipped ? { newSkipped: p.newSkipped } : {}

  if (def.kind === 'warmup') {
    return { kind: 'warmup', opts: def.opts, phones: phones.map(p => ({ dev: p.dev, name: p.name, ...skippedOf(p), jobs: p.targets.map(c => ({ container: c, vids: [], caption: '' })) })) }
  }

  // 🧪 Trials des meilleures vidéos : pas de dossier, chaque compte reposte en Reel d'essai ses Reels les plus vus
  if (def.kind === 'reel' && def.best) {
    if (!env.stats) throw new Error('programme serveur trop ancien pour les Trials des meilleures vidéos : il se met à jour tout seul dès qu’il est libre')
    const stats = (await env.stats().catch(() => null)) ?? {}
    const taken = new Set(await env.busy())
    const per = Math.max(1, Math.min(10, def.perAcct ?? 1))
    const folders = new Map<string, BankRowLite[]>()
    const copiesOf = async (code: string) => { if (!folders.has(code)) folders.set(code, (await env.bank(`Trials/${code}`).catch(() => [] as BankRowLite[])).filter(r => isVideo(r) && isSpoofCopy(r.title) && (r.used_count ?? 0) === 0)); return folders.get(code)! }
    const picked: { dev: string; name: string; newSkipped?: string[]; notes: string[]; jobs: { c: string; v: BankRowLite }[] }[] = []
    for (const p of phones) {
      const jobs: { c: string; v: BankRowLite }[] = [], noVideo: string[] = [], noCopy: string[] = []
      for (const c of p.targets.filter(t => t.startsWith('@'))) {
        const codes = bestCodes(stats[userOf(c)], def.best.top, def.best.minViews)
        if (!codes.length) { noVideo.push(c); continue }
        let got = 0
        for (let k = 0; k < per * codes.length && got < per; k++) {
          const copy = (await copiesOf(codes[k % codes.length])).find(r => !taken.has(r.id))
          if (copy) { taken.add(copy.id); jobs.push({ c, v: copy }); got++ }
        }
        if (!got) noCopy.push(c)
      }
      const notes = [
        ...(noVideo.length ? [`🧪 ${noVideo.length} compte(s) sans vidéo à reposter (aucun Reel à ${def.best.minViews} vues ou plus) : ${noVideo.join(', ')}`] : []),
        ...(noCopy.length ? [`🧪 ${noCopy.length} compte(s) sans copie de Trial prête (à préparer depuis la page Presets, ScaleFlow ouvert) : ${noCopy.join(', ')}`] : []),
      ]
      if (jobs.length) picked.push({ dev: p.dev, name: p.name, ...skippedOf(p), notes, jobs })
    }
    const n = picked.reduce((s, p) => s + p.jobs.length, 0)
    if (!n) throw new Error('aucune copie de Trial prête : lance le preset depuis la page Presets (ScaleFlow prépare les copies des meilleures vidéos avant de programmer)')
    const cap = def.captions ?? { mode: 'list' as const, list: [] }
    const ai = cap.mode === 'ai' && cap.market ? shuffle(await env.texts('caption', cap.market, cap.prompt, n)) : []
    if (cap.mode === 'ai' && ai.length < n) throw new Error(`descriptions : ${ai.length} générée(s) sur ${n}`)
    const capList = cap.list ?? []
    return { kind: 'reel', opts: { ...def.opts, trial: true, trash: true }, phones: picked.map(p => ({ dev: p.dev, name: p.name, ...skippedOf(p), ...(p.notes.length ? { notes: p.notes } : {}), jobs: p.jobs.map((j): ServerJob => ({
      container: j.c, vids: [toVid(j.v, 'mp4')],
      caption: cap.mode === 'ai' ? (ai.pop() ?? '') : (capList.length ? capList[Math.floor(rnd() * capList.length)] : ''),
      location: cap.mode === 'ai' && cap.location && cap.market ? env.city(cap.market) : null,
    })) })) }
  }

  // un dossier PAR iPHONE possible (preset « un dossier par groupe » : 2 modèles sur le même marché, chacune ses
  // vidéos) : les iPhones sont rangés par dossier et chaque dossier est servi à part ; un dossier qui ne suffit pas ne
  // bloque que ses iPhones (dit au journal), sauf s'il n'y a qu'un dossier (erreur claire comme avant)
  type Ph = (typeof phones)[number]
  const buckets = new Map<string, Ph[]>()
  let noFolder = 0
  for (const p of phones) { const f = (p.folder || def.folder || '').trim(); if (!f) { noFolder++; continue } buckets.set(f, [...(buckets.get(f) ?? []), p]) }
  if (!buckets.size) throw new Error('la routine n’a pas de dossier de la Banque')
  const [team, busy] = [await env.team(), new Set(await env.busy())]
  const winTaken = new Set(busy)
  const fromFolder = async (folder: string, list: Ph[]): Promise<ServerPlan['phones']> => {
  const rows = await env.bank(folder)
  const media = rows.filter(r => !SENTINELS.includes(r.notes ?? '') && (r.storage_path || r.file_url) && !busy.has(r.id))

  if (def.kind === 'story') {
    // Story CTA : SEULEMENT des copies spoofées (« … · copie N »), jamais un original (ni publié ni supprimé)
    const pool0 = media.filter(r => isVideo(r) || isImage(r))
    const pool = shuffle(pool0.filter(r => (r.used_count ?? 0) === 0 && isSpoofCopy(r.title)))
    const st = def.story ?? { links: {}, defaultLink: '', texts: { mode: 'list' as const, list: [] } }
    const jobsN = list.reduce((n, p) => n + p.targets.length, 0)
    if (pool.length < jobsN) throw new Error(`il faut ${jobsN} copie(s) spoofée(s) dans « ${folder} », il n’en reste que ${pool.length} (un original n’est jamais publié : « Spoofer en copies » dans la Banque)`)
    const texts = st.texts.mode === 'ai' && st.texts.market ? shuffle(await env.texts('cta', st.texts.market, st.texts.prompt, jobsN)) : []
    const tl = st.texts.list ?? []
    // réglages d'équipe relus au moment du passage (marché de chaque iPhone / compte) quand le programme serveur les donne
    const liveTeam = team.raw ? parseTeam(team.raw) : null
    const out = list.map(p => ({ dev: p.dev, name: p.name, ...skippedOf(p), jobs: p.targets.map((c): ServerJob | null => {
      // lien écrit à la main pour le compte, sinon lien AUTOMATIQUE `domaine/nomducompte` (domaine actuel de l'espace ;
      // un nouveau compte a donc son lien sans rien saisir), sinon liens gardés à la création de la routine
      // lien automatique : domaine assigné à l'iPHONE, sinon celui du MARCHÉ du compte (le sien, sinon celui de son iPhone),
      // sinon le domaine par défaut
      const market = liveTeam ? accountMarket(liveTeam, p.dev, c, p.name) : st.acctMarkets?.[`${p.dev}::${c}`] ?? st.markets?.[p.dev] ?? null
      // lien automatique : … puis celui du GROUPE de l'iPhone (une modèle), avant celui du marché
      const group = liveTeam ? liveTeam.groups[p.dev] ?? null : st.phoneGroups?.[p.dev] ?? null
      const link = team.links[`${p.dev}::${c}`] || autoLink(domainFor({ domain: team.linkDomain ?? st.domain ?? '', domains: team.linkDomains ?? st.domains, phones: team.linkPhones ?? st.phoneDomains, groups: team.linkGroups ?? st.groupDomains }, market, p.dev, group), c) || st.links[`${p.dev}::${c}`] || st.defaultLink
      if (!link) return null   // compte sans lien CTA : sauté
      const v = pool.pop()!
      return { container: c, vids: [toVid(v, isVideo(v) ? 'mp4' : 'jpg')], caption: st.texts.mode === 'ai' ? (texts.pop() ?? '') : (tl.length ? tl[Math.floor(rnd() * tl.length)] : ''), link }
    }).filter((j): j is ServerJob => !!j) })).filter(p => p.jobs.length)
    if (!out.length) throw new Error('aucun compte de la routine n’a de lien CTA')
    return out
  }

  // Reels : seulement des vidéos jamais publiées ; un compte ne reçoit jamais deux versions de la même vidéo d'origine
  const per = Math.max(1, Math.min(10, def.perAcct ?? 1))
  const queue = shuffle(media.filter(r => isVideo(r) && (r.used_count ?? 0) === 0))
  // 🔁 winners : le 1er post du jour d'un compte qui a un winner actif = une copie spoofée prête de ce winner
  const winFor = new Map<string, BankRowLite>()
  const reposts = env.reposts ? await env.reposts().catch(() => null) : null
  if (reposts?.enabled) {
    const now0 = Date.now()
    for (const p of list) for (const c of p.targets) {
      const w = c.startsWith('@') ? dueToday(reposts, c, now0) : null
      if (!w) continue
      const copy = (await env.bank(winnerFolder(w.code)).catch(() => [] as BankRowLite[])).find(r => isVideo(r) && isSpoofCopy(r.title) && (r.used_count ?? 0) === 0 && !winTaken.has(r.id))
      if (copy) { winTaken.add(copy.id); winFor.set(`${p.dev}::${c}`, copy) }
    }
  }
  const need = list.reduce((n, p) => n + p.targets.length, 0) * per - winFor.size
  if (queue.length < need) throw new Error(`il faut ${need} vidéo(s) jamais publiée(s) dans « ${folder} », il n’en reste que ${queue.length}`)
  const cap = def.captions ?? { mode: 'list' as const, list: [] }
  const ai = cap.mode === 'ai' && cap.market ? shuffle(await env.texts('caption', cap.market, cap.prompt, need)) : []
  if (cap.mode === 'ai' && ai.length < need) throw new Error(`descriptions : ${ai.length} générée(s) sur ${need}`)
  const capList = cap.list ?? []
  const used: Record<string, Set<string>> = Object.fromEntries(Object.entries(team.posted).map(([k, v]) => [k, new Set(v)]))
  const winUsed = new Set<string>()
  const out = list.map(p => ({ dev: p.dev, name: p.name, ...skippedOf(p), jobs: p.targets.flatMap(c => Array.from({ length: per }, (): ServerJob => {
    const own = used[`${p.dev}::${c}`] ?? (used[`${p.dev}::${c}`] = new Set())
    const wk = `${p.dev}::${c}`, wcopy = !winUsed.has(wk) ? winFor.get(wk) : undefined
    let v: BankRowLite
    if (wcopy) { winUsed.add(wk); v = wcopy }
    else {
      let i = queue.length - 1
      while (i >= 0 && own.has(baseOf(queue[i].title))) i--
      v = i >= 0 ? queue.splice(i, 1)[0] : queue.pop()!
    }
    own.add(baseOf(v.title))
    return {
      container: c, vids: [toVid(v, 'mp4')],
      caption: cap.mode === 'ai' ? (ai.pop() ?? '') : (capList.length ? capList[Math.floor(rnd() * capList.length)] : ''),
      location: cap.mode === 'ai' && cap.location && cap.market ? env.city(cap.market) : null,
    }
  })) }))
  if (winFor.size && env.markReposts) {
    const at = Date.now()
    await env.markReposts([...winFor.keys()].map(k => ({ user: userOf(k.split('::')[1]), dev: k.split('::')[0], at }))).catch(() => undefined)
  }
  return out
  }
  const all: ServerPlan['phones'] = [], failed: string[] = []
  for (const [folder, list] of buckets) {
    try { all.push(...await fromFolder(folder, list)) }
    catch (e) {
      if (buckets.size === 1) throw e
      failed.push(`📁 ${list.length} iPhone(s) sans post à ce passage (${list.map(p => p.name).join(', ')}) : ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  if (noFolder) failed.push(`📁 ${noFolder} iPhone(s) sans dossier de la Banque : sautés`)
  if (!all.length) throw new Error(failed.join(' · ') || 'rien à poster')
  if (failed.length) all[0] = { ...all[0], notes: [...(all[0].notes ?? []), ...failed] }
  if (gateNotes.size) for (let i = 0; i < all.length; i++) { const n = gateNotes.get(all[i].dev); if (n) all[i] = { ...all[i], notes: [...(all[i].notes ?? []), ...n] } }
  return { kind: def.kind === 'story' ? 'story' : 'reel', opts: def.opts, phones: all }
}
