// iRemoTech — PRESETS de lancement (demande du propriétaire, 05/12/2026 : « une page exprès pour faire tes presets : sur
// tous les tels d'un certain groupe sauf les nouveaux de 24 h, ça poste x fois x temps en prenant les fichiers de x et
// sur le marché x »). Un preset = une RECETTE gardée pour toute l'équipe : iPhones visés (tous, un groupe ou un marché —
// retrouvés AU LANCEMENT, donc un iPhone ajouté au groupe plus tard est pris), dossier de la Banque, marché des textes,
// posts par compte et rythme (une fois, toutes les X heures N fois, ou tous les jours). « ▶ Lancer » en fait une routine
// du serveur (`RoutineDef`, irtRoutine.ts) : chaque passage prend les comptes réellement présents sur chaque iPhone, sauf
// ceux ajoutés depuis moins de 24 h, et des médias jamais publiés du dossier. Règles pures, testées (irtPresets.test.ts).
import type { Market } from './captionMarkets'
import { cleanTimes, makeSeries, PARIS, SERIES_MAX, type RoutineDef, type RoutinePhone, type SeriesDef } from './irtRoutine'

/** `trial` = Trials des meilleures vidéos : pas de dossier, chaque compte reposte en Reel d'essai ses Reels les plus vus. */
export type PresetKind = 'reel' | 'story' | 'trial'
export interface PresetTarget { mode: 'all' | 'group' | 'market'; group?: string; market?: Market }
/** `start` = « HH:MM » (heure de Paris) du 1er passage d'une série, vide = tout de suite ; `times` = heures d'une
 *  routine quotidienne, séparées par des virgules. */
export interface PresetRepeat { mode: 'once' | 'every' | 'daily'; hours: number; count: number; start: string; times: string }
export interface PresetOpts { airplaneOn: boolean; gapMin: number; parallel: boolean; trial: boolean; location: boolean; trash: boolean }
export interface PostingPreset {
  id: string; name: string; kind: PresetKind
  target: PresetTarget
  folder: string                 // dossier de la Banque (par défaut, quand `perGroup`)
  /** UN DOSSIER PAR GROUPE d'iPhones (demande du propriétaire, 10/12/2026 : « je lance 2 modèles sur le même marché…
   *  comme ça ça upload pas tous les contents d'un endroit ») : chaque iPhone prend le dossier de son groupe
   *  (`folders[groupe]`), sinon `folder`. */
  perGroup: boolean
  folders: Record<string, string>
  market: Market                 // marché des descriptions (Reels) / des textes CTA (Story)
  perAcct: number                // posts par compte à chaque passage (Reels / Trials ; une Story par compte)
  top: number                    // Trials : parmi ses N Reels les plus vus (1 à 5)
  minViews: number               // Trials : seulement les Reels à ce nombre de vues ou plus
  repeat: PresetRepeat
  opts: PresetOpts
  at: number; by: string | null  // dernière modification
}
/** Un iPhone de l'espace vu par les presets. `accounts` = comptes connus (affichage) ; `fresh` = ceux ajoutés depuis
 *  moins de 24 h (pastille « NEW » du Suivi) : ils ne recevront rien. */
export interface PresetPhone { dev: string; name: string; group: string | null; market: Market | null; jb: boolean; accounts: number; fresh?: number; names?: string[] }

export const PRESETS_MAX = 60
const MK: Market[] = ['fr', 'us', 'de']
const clamp = (n: unknown, lo: number, hi: number, dflt: number) => { const v = Number(n); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt }
const str = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const folderMap = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [k, f] of Object.entries(v as Record<string, unknown>).slice(0, 60)) { const g = str(k, 80), d = str(f, 300); if (g && d) out[g] = d }
  return out
}

export function blankPreset(id: string): PostingPreset {
  return { id, name: '', kind: 'reel', target: { mode: 'all' }, folder: '', perGroup: false, folders: {}, market: 'fr', perAcct: 1, top: 1, minViews: 1000,
    repeat: { mode: 'once', hours: 3, count: 4, start: '', times: '14:00' },
    opts: { airplaneOn: true, gapMin: 3, parallel: true, trial: false, location: true, trash: true }, at: 0, by: null }
}
/** Un preset lu dans la ligne partagée (champs abîmés → valeurs par défaut ; sans identifiant → null). Pure. */
export function parsePreset(raw: unknown): PostingPreset | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw as Record<string, unknown>
  const id = str(o.id, 40)
  if (!id) return null
  const b = blankPreset(id)
  const t = (o.target && typeof o.target === 'object' ? o.target : {}) as Record<string, unknown>
  const r = (o.repeat && typeof o.repeat === 'object' ? o.repeat : {}) as Record<string, unknown>
  const op = (o.opts && typeof o.opts === 'object' ? o.opts : {}) as Record<string, unknown>
  const market = (v: unknown, d: Market): Market => MK.includes(v as Market) ? v as Market : d
  const bool = (v: unknown, d: boolean) => typeof v === 'boolean' ? v : d
  const tm = t.mode === 'group' || t.mode === 'market' ? t.mode : 'all'
  return {
    id, name: str(o.name, 80), kind: o.kind === 'story' ? 'story' : o.kind === 'trial' ? 'trial' : 'reel',
    top: Math.round(clamp(o.top, 1, 5, 1)), minViews: Math.round(clamp(o.minViews, 0, 10_000_000, 1000)),
    target: tm === 'group' ? { mode: 'group', group: str(t.group, 80) } : tm === 'market' ? { mode: 'market', market: market(t.market, 'fr') } : { mode: 'all' },
    folder: str(o.folder, 300), perGroup: bool(o.perGroup, false), folders: folderMap(o.folders), market: market(o.market, b.market), perAcct: Math.round(clamp(o.perAcct, 1, 20, 1)),
    repeat: { mode: r.mode === 'every' || r.mode === 'daily' ? r.mode : 'once', hours: Math.round(clamp(r.hours, 0.5, 24, 3) * 2) / 2, count: Math.round(clamp(r.count, 1, SERIES_MAX, 4)), start: str(r.start, 5), times: str(r.times, 120) || b.repeat.times },
    opts: { airplaneOn: bool(op.airplaneOn, true), gapMin: Math.round(clamp(op.gapMin, 1, 30, 3)), parallel: bool(op.parallel, true), trial: bool(op.trial, false), location: bool(op.location, true), trash: bool(op.trash, true) },
    at: Number(o.at) > 0 ? Number(o.at) : 0, by: str(o.by, 60) || null,
  }
}
/** Liste des presets de la ligne partagée (`{ list: […] }`), les plus récents d'abord. Pure. */
export function parsePresets(raw: unknown): PostingPreset[] {
  const l = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as { list?: unknown }).list : null
  if (!Array.isArray(l)) return []
  const out: PostingPreset[] = []
  for (const x of l) { const p = parsePreset(x); if (p && !out.some(o => o.id === p.id)) out.push(p) }
  return out.sort((a, b) => b.at - a.at).slice(0, PRESETS_MAX)
}
export const upsertPreset = (list: PostingPreset[], p: PostingPreset): PostingPreset[] => [p, ...list.filter(x => x.id !== p.id)].slice(0, PRESETS_MAX)
export const removePreset = (list: PostingPreset[], id: string): PostingPreset[] => list.filter(x => x.id !== id)

/** iPhones visés par le preset À CET INSTANT (tous / un groupe / un marché), jailbreaks exclus (leurs containers se
 *  choisissent à la main dans l'écran de lancement). Pure. */
export function presetPhones(p: Pick<PostingPreset, 'target'>, phones: PresetPhone[]): PresetPhone[] {
  const t = p.target
  return phones.filter(d => !d.jb && (t.mode === 'all' || (t.mode === 'group' ? !!t.group && d.group === t.group : d.market === t.market)))
}
/** Groupes des iPhones visés (null = sans groupe), avec leur nombre d'iPhones, dans l'ordre naturel. Pure. */
export function presetGroups(p: Pick<PostingPreset, 'target'>, phones: PresetPhone[]): { group: string | null; n: number }[] {
  const m = new Map<string | null, number>()
  for (const d of presetPhones(p, phones)) m.set(d.group, (m.get(d.group) ?? 0) + 1)
  return [...m].map(([group, n]) => ({ group, n })).sort((a, b) => a.group == null ? 1 : b.group == null ? -1 : a.group.localeCompare(b.group, 'fr', { numeric: true }))
}
/** Dossier de la Banque d'un iPhone de ce groupe : celui du groupe (`perGroup`), sinon le dossier du preset. Pure. */
export function presetFolderFor(p: Pick<PostingPreset, 'folder' | 'perGroup' | 'folders'>, group: string | null): string {
  return ((p.perGroup && group ? p.folders[group] : '') || p.folder).trim()
}
/** Ce qui empêche d'enregistrer / de lancer le preset (vide = bon). Pure. */
export function presetIssues(p: PostingPreset, phones: PresetPhone[]): string[] {
  const out: string[] = []
  if (!p.name.trim()) out.push('Donne un nom au preset.')
  if (p.target.mode === 'group' && !p.target.group) out.push('Choisis un groupe d’iPhones.')
  if (p.kind !== 'trial') {
    if (!p.perGroup) { if (!p.folder.trim()) out.push('Choisis un dossier de la Banque.') }
    else {
      const miss = presetGroups(p, phones).filter(g => !presetFolderFor(p, g.group))
      if (miss.length) out.push(miss[0].group ? `Choisis un dossier pour le groupe « ${miss[0].group} » (ou un dossier par défaut).` : 'Choisis un dossier par défaut pour les iPhones sans groupe.')
      else if (!p.folder.trim() && !Object.values(p.folders).some(f => f.trim())) out.push('Choisis un dossier de la Banque.')
    }
  }
  if (p.repeat.mode === 'daily' && !cleanTimes(p.repeat.times.split(/[,;\s]+/)).length) out.push('Écris au moins une heure, ex. 14:00.')
  if (p.repeat.mode === 'every' && p.repeat.start && !cleanTimes([p.repeat.start]).length) out.push('Heure du premier passage à revoir, ex. 14:00.')
  if (!out.length && !presetPhones(p, phones).length) out.push('Aucun iPhone ne correspond à ce preset pour l’instant.')
  return out
}
/** Passages d'un lancement : une fois tout de suite, une série, ou null pour une routine quotidienne. Pure. */
export function presetSeries(r: PresetRepeat, now: number): SeriesDef | null {
  if (r.mode === 'daily') return null
  if (r.mode === 'once') return { start: now + 20_000, hours: 1, count: 1 }
  return r.start ? makeSeries(r.start, r.hours, r.count, now) : { start: now + 20_000, hours: Math.round(r.hours * 2) / 2, count: Math.floor(r.count) }
}
/** Le preset → la recette d'une routine du serveur. `ctx` = ce que la page sait (prompts des textes, liens CTA).
 *  Chaque iPhone est en « tous les comptes » : le serveur prend ses comptes réels au moment du passage, sauf ceux
 *  ajoutés depuis moins de 24 h. Pure. */
export function presetToRoutine(p: PostingPreset, phones: PresetPhone[], now: number, ctx: { captionPrompt?: string; ctaPrompt?: string; story?: Omit<NonNullable<RoutineDef['story']>, 'links' | 'defaultLink' | 'texts'> } = {}): { def?: RoutineDef; error?: string } {
  const issues = presetIssues(p, phones)
  if (issues.length) return { error: issues[0] }
  // un dossier par groupe : chaque iPhone garde le dossier de son groupe (le dossier de la routine sert aux autres)
  const target: RoutinePhone[] = presetPhones(p, phones).map(d => ({ dev: d.dev, name: d.name, containers: null, ...(p.kind !== 'trial' && p.perGroup ? { folder: presetFolderFor(p, d.group) } : {}) }))
  const every = presetSeries(p.repeat, now)
  if (p.repeat.mode !== 'daily' && !every) return { error: 'Série : heure de départ, intervalle ou nombre de fois à revoir.' }
  const times = p.repeat.mode === 'daily' ? cleanTimes(p.repeat.times.split(/[,;\s]+/)) : []
  const story = p.kind === 'story', trial = p.kind === 'trial'
  const def: RoutineDef = {
    routine: true, kind: story ? 'story' : 'reel', phones: target, times, days: [], tz: PARIS, ...(trial ? { best: { top: p.top, minViews: p.minViews } } : { folder: p.folder.trim() }), perAcct: story ? 1 : p.perAcct,
    opts: { airplaneOn: story ? true : p.opts.airplaneOn, gapMin: p.opts.gapMin, gapScroll: true, parallel: p.opts.parallel, storyUnique: true, trash: story ? false : trial ? true : p.opts.trash, trial: trial || (!story && p.opts.trial) },
    ...(story
      ? { story: { ...(ctx.story ?? {}), links: {}, defaultLink: '', texts: { mode: 'ai' as const, market: p.market, prompt: ctx.ctaPrompt } } }
      : { captions: { mode: 'ai' as const, market: p.market, prompt: ctx.captionPrompt, location: p.opts.location } }),
    ...(every ? { every } : {}),
  }
  return { def }
}
/** Le rythme en clair : « une fois, tout de suite », « toutes les 3 h, 5 fois, à partir de 14:00 », « tous les jours à
 *  14:00, 19:30 ». Pure. */
export function describeRepeat(r: PresetRepeat): string {
  if (r.mode === 'once') return 'une fois, tout de suite'
  if (r.mode === 'daily') return `tous les jours à ${cleanTimes(r.times.split(/[,;\s]+/)).join(', ') || '—'}`
  return `toutes les ${String(r.hours).replace('.', ',')} h, ${r.count} fois, ${r.start ? `à partir de ${r.start}` : 'dès le lancement'}`
}
