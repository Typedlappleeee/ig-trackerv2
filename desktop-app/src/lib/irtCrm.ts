// iRemoTech › suivi des comptes pour les managers (300 comptes à gérer) : chaque compte devient une ligne avec son état,
// ses chiffres, la tendance de ses derniers Reels et surtout CE QU'IL Y A À FAIRE dessus. Les
// segments (« Problèmes », « Sans Story CTA », « Winners »…) sont des filtres en un clic avec leur compteur ; les lignes se
// regroupent par iPhone ou par marché avec leurs totaux. Tout est calculé à partir de données déjà lues (stats Instagram,
// résultats des automatisations, notes des managers) : fonctions pures + tests (irtCrm.test.ts).
import type { GmsInfo } from './gmsLinks'
import { accountHealth, type Health, type IgStat } from './irtStats'
import type { Market } from './captionMarkets'
import { tierOf, type Tier } from './irtReels'
import { hasNote, type CrmNote, type CrmNotes } from './irtCrmNotes'
import type { IgStatus } from './irtIgStatus'

export interface CrmAccount { name: string; device: string; phone: string; /** groupe de l'iPhone (ex. une modèle) */ group?: string | null; market?: Market | null; days?: number | null; exact?: boolean; isNew?: boolean; fresh?: boolean; ctaLink?: string | null; ctaManual?: string | null; ig?: IgStatus | null; /** page GetMySocial du lien CTA : infos, null = aucune page, absent = pas lue */ gms?: GmsInfo | null; /** lien mis en bio par ScaleFlow (marque partagée) */ bioMark?: { link: string; at: number } | null; /** professionnel ou non, toutes sources (statut Instagram, ou bascule faite par ScaleFlow depuis) ; absent = d'après `ig` */ pro?: boolean | null }   // ctaLink = lien CTA du compte (sans https://)
export interface CrmInputs {
  stats: Record<string, IgStat>
  sfReels?: Map<string, number>      // Reels / carrousels publiés par ScaleFlow aujourd'hui (clé « iPhone::@compte » en minuscules)
  ctaDone?: Set<string>              // Story CTA publiée par ScaleFlow aujourd'hui
  sfLast?: Map<string, number>       // dernière publication réussie par ScaleFlow
  errToday?: Map<string, string>     // échec d'automatisation du jour pas rattrapé depuis (raison)
  notes?: CrmNotes                   // étiquettes et notes des managers
  now?: number
}
export type CtaState = 'link' | 'sf' | 'nolink' | 'none' | 'unknown'
export type TodoKey = 'banned' | 'private' | 'flag' | 'err' | 'drop' | 'idle' | 'noreel' | 'nocta' | 'low' | 'winner' | 'unread'
export interface Todo { k: TodoKey; label: string; color: string; w: number }
/** Ce qu'il y a à faire sur un compte, du plus urgent au moins urgent (`w` = poids de tri). */
export const TODOS: Record<TodoKey, Omit<Todo, 'k'>> = {
  banned: { label: 'Compte introuvable', color: '#F87171', w: 100 },
  private: { label: 'Passé en privé', color: '#FB923C', w: 90 },
  flag: { label: 'Non recommandé par Instagram', color: '#F87171', w: 85 },   // statut lu par iRemoTech (scan quotidien) : compte ou contenu plus recommandé (RECO_FLAGS)
  err: { label: 'Échec aujourd’hui', color: '#F87171', w: 80 },
  drop: { label: 'Portée en chute', color: '#FB923C', w: 70 },
  idle: { label: 'Rien depuis 48 h', color: '#FBBF24', w: 60 },
  noreel: { label: 'Poster un Reel', color: '#93C5FD', w: 40 },
  nocta: { label: 'Faire la Story CTA', color: '#C4B5FD', w: 30 },
  low: { label: 'Portée très faible', color: '#FBBF24', w: 20 },
  winner: { label: 'Winner à reposter', color: '#E9C46A', w: 10 },
  unread: { label: 'Stats pas encore lues', color: '#8B8B94', w: 5 },
}
export interface CrmRow extends CrmAccount {
  key: string; user: string; s?: IgStat
  health: Health; followers: number | null; reels: number; views24: number
  best: { code?: string; views: number; at: number; thumb?: string } | null   // meilleur Reel des 72 dernières heures
  tier: Tier | null
  cta: CtaState; last: number | null
  spark: number[]                    // vues des 12 derniers Reels, du plus ancien au plus récent
  note: CrmNote | null; err: string | null
  todo: Todo[]
}
const H72 = 72 * 3600_000, H48 = 48 * 3600_000

/** Une ligne par compte, avec tout ce qu'un manager regarde et la liste de ce qu'il y a à faire. Pure.
 *  Règles : un compte de moins de 3 jours n'est jamais « portée faible / en chute » ; un compte de moins de 24 h n'a rien
 *  à poster ; un compte marqué « En pause » ou « À couper » par un manager n'a plus rien à poster non plus. */
export function buildRows(accounts: CrmAccount[], inp: CrmInputs): CrmRow[] {
  const now = inp.now ?? Date.now()
  return accounts.map(a => {
    const user = a.name.replace(/^@/, '').toLowerCase(), key = `${a.device}::${a.name.toLowerCase()}`
    const s = inp.stats[user]
    const h0 = accountHealth(s)
    const health: Health = a.isNew && (h0 === 'low' || h0 === 'drop') ? 'ok' : h0
    const read = !!s && !s.missing
    const reels = read ? Math.max(s.reels24 ?? 0, inp.sfReels?.get(key) ?? 0) : inp.sfReels?.get(key) ?? 0
    const recent = s?.recent ?? []
    const bestR = recent.filter(r => now - r.at <= H72).sort((x, y) => y.views - x.views)[0]
    const best = bestR ? { code: bestR.code, views: bestR.views, at: bestR.at, thumb: bestR.thumb } : null
    const tier = best ? tierOf(best.views) : null
    const cta: CtaState = !s ? (inp.ctaDone?.has(key) ? 'sf' : 'unknown') : s.storyLink ? 'link' : inp.ctaDone?.has(key) ? 'sf' : s.story ? 'nolink' : 'none'
    const last = Math.max(recent[0]?.at ?? 0, inp.sfLast?.get(key) ?? 0) || null
    const note = inp.notes?.[user] ?? null
    const err = inp.errToday?.get(key) ?? null
    const parked = note?.tag === 'pause' || note?.tag === 'cut'
    const ks: TodoKey[] = []
    if (health === 'banned') ks.push('banned')
    else {
      if (health === 'private') ks.push('private')
      if (a.ig?.level === 'warn') ks.push('flag')
      if (err) ks.push('err')
      if (health === 'drop') ks.push('drop')
      if (!parked && !a.fresh && read) {
        if (!last || now - last > H48) ks.push('idle')
        else if (!reels) ks.push('noreel')
        if (cta === 'none' || cta === 'nolink') ks.push('nocta')
      }
      if (health === 'low') ks.push('low')
      if (tier) ks.push('winner')
      if (!s) ks.push('unread')
    }
    return {
      ...a, key, user, s, health, followers: read ? s.followers ?? null : null, reels, views24: read ? s.views24 ?? 0 : 0, best, tier, cta, last,
      spark: recent.slice(0, 12).map(r => r.views).reverse(),
      note: hasNote(note) ? note : null, err,
      todo: ks.map(k => ({ k, ...TODOS[k] })),
    }
  })
}

// ── Segments : un clic = un filtre, avec son compteur ───────────────────────────────────────────────────────────────
/** Compte professionnel ou non ; null = on ne sait pas (statut jamais lu). Pure. */
export const proState = (r: { pro?: boolean | null; ig?: IgStatus | null }): boolean | null => r.pro !== undefined ? r.pro : r.ig?.pro ?? null
export type SegKey = 'all' | 'problem' | 'watch' | 'idle' | 'noreel' | 'nocta' | 'winner' | 'new' | 'pro' | 'notpro' | 'noted'
/** `menu` = filtre proposé dans un menu déroulant (type de compte), pas dans la rangée des cases « à traiter ». */
export const SEGMENTS: { k: SegKey; icon: string; label: string; hint: string; color: string; menu?: boolean }[] = [
  { k: 'all', icon: '👥', label: 'Tous les comptes', hint: 'tout le parc', color: '#EDEDEF' },
  { k: 'problem', icon: '🔴', label: 'Problèmes', hint: 'introuvable, privé, signalé par Instagram, échec du jour', color: '#F87171' },
  { k: 'watch', icon: '🟠', label: 'À surveiller', hint: 'portée en chute ou très faible', color: '#FB923C' },
  { k: 'idle', icon: '💤', label: 'Inactifs 48 h', hint: 'rien publié depuis 2 jours', color: '#FBBF24' },
  { k: 'noreel', icon: '🎬', label: 'Sans Reel aujourd’hui', hint: 'à poster', color: '#93C5FD' },
  { k: 'nocta', icon: '🔗', label: 'Sans Story CTA', hint: 'pas de Story avec le lien', color: '#C4B5FD' },
  { k: 'winner', icon: '🏆', label: 'Winners', hint: 'Reel à 10 000 vues et plus (72 h)', color: '#E9C46A' },
  { k: 'new', icon: '🆕', label: 'Nouveaux', hint: 'moins de 3 jours', color: '#4ADE80' },
  // compte professionnel VÉRIFIÉ (vu sur l'iPhone par ScaleFlow, ou statut « monétisable ») ; le reste n'est PAS « pas pro » :
  // seulement pas encore vérifié (le statut Instagram ne permet pas de dire qu'un compte n'est pas professionnel)
  { k: 'pro', icon: '💼', label: 'Pro vérifié', hint: 'compte professionnel vu sur l’iPhone', color: '#93C5FD', menu: true },
  { k: 'notpro', icon: '👤', label: 'Pro pas encore vérifié', hint: 'jamais contrôlé sur l’iPhone', color: '#A1A1AA', menu: true },
  { k: 'noted', icon: '📌', label: 'Avec une note', hint: 'étiquette ou note d’un manager', color: '#8B8B94' },
]
const has = (r: CrmRow, k: TodoKey) => r.todo.some(t => t.k === k)
/** Le compte est-il dans ce segment ? Pure. */
export function inSegment(r: CrmRow, k: SegKey): boolean {
  switch (k) {
    case 'all': return true
    case 'problem': return has(r, 'banned') || has(r, 'private') || has(r, 'flag') || has(r, 'err')
    case 'watch': return has(r, 'drop') || has(r, 'low') || r.note?.tag === 'watch'
    case 'idle': return has(r, 'idle')
    case 'noreel': return has(r, 'noreel')
    case 'nocta': return has(r, 'nocta')
    case 'winner': return !!r.tier || r.note?.tag === 'winner'
    case 'new': return !!r.isNew
    case 'pro': return proState(r) === true
    case 'notpro': return proState(r) !== true
    case 'noted': return !!r.note
  }
}
export function segmentCounts(rows: CrmRow[]): Record<SegKey, number> {
  const out = {} as Record<SegKey, number>
  for (const s of SEGMENTS) out[s.k] = rows.filter(r => inSegment(r, s.k)).length
  return out
}

// ── Tri et regroupement ──────────────────────────────────────────────────────────────────────────────────────────────
export type SortKey = 'priority' | 'name' | 'followers' | 'reels' | 'views' | 'best' | 'last'
/** Tri d'une colonne. « priority » = le plus urgent d'abord, puis les plus vus. `dir` : -1 = du plus grand au plus petit
 *  (pour le nom : 1 = A → Z, -1 = Z → A). Pure. */
export function sortRows(rows: CrmRow[], key: SortKey, dir: 1 | -1 = -1): CrmRow[] {
  const urgency = (r: CrmRow) => Math.max(0, ...r.todo.filter(t => t.k !== 'winner').map(t => t.w))
  const val = (r: CrmRow): number => key === 'followers' ? r.followers ?? -1 : key === 'reels' ? r.reels : key === 'views' ? r.views24
    : key === 'best' ? r.best?.views ?? -1 : key === 'last' ? r.last ?? 0 : urgency(r)
  const natural = (x: CrmRow, y: CrmRow) => x.phone.localeCompare(y.phone, 'fr', { numeric: true }) || x.name.localeCompare(y.name, 'fr')
  return [...rows].sort((x, y) => key === 'name' ? dir * x.name.localeCompare(y.name, 'fr')
    : dir * (val(x) - val(y)) || (key === 'priority' ? y.views24 - x.views24 : 0) || natural(x, y))
}
export interface GroupSum { n: number; followers: number; reels: number; views: number; cta: number; problems: number; winners: number }
export interface CrmGroup { key: string; label: string; market?: Market | null; rows: CrmRow[]; sum: GroupSum }
export function sumRows(rows: CrmRow[]): GroupSum {
  return {
    n: rows.length, followers: rows.reduce((n, r) => n + (r.followers ?? 0), 0), reels: rows.reduce((n, r) => n + r.reels, 0), views: rows.reduce((n, r) => n + r.views24, 0),
    cta: rows.filter(r => r.cta === 'link' || r.cta === 'sf').length, problems: rows.filter(r => inSegment(r, 'problem')).length, winners: rows.filter(r => !!r.tier).length,
  }
}
const MARKET_ORDER: (Market | null)[] = ['fr', 'us', 'de', null]
/** Lignes regroupées par iPhone (ordre naturel : SEDRA2 avant SEDRA10) ou par marché, avec les totaux du groupe. L'ordre
 *  des lignes dans un groupe est celui reçu (déjà triées). Pure. */
export type CrmGroupBy = 'none' | 'phone' | 'market' | 'group'
/** Regroupe les lignes par iPhone, par marché ou par GROUPE d'iPhones (ex. une modèle : 2 modèles sur le même marché
 *  se voient séparément — demande du propriétaire, 10/12/2026), avec les totaux de chaque groupe. Pure. */
export function groupRows(rows: CrmRow[], by: CrmGroupBy, marketLabel: (m: Market | null) => string = m => m ?? '—', noGroup = 'Sans groupe'): CrmGroup[] {
  if (by === 'none') return [{ key: 'all', label: '', rows, sum: sumRows(rows) }]
  const map = new Map<string, CrmRow[]>()
  for (const r of rows) { const k = by === 'phone' ? r.device : by === 'group' ? r.group ?? '' : r.market ?? ''; map.set(k, [...(map.get(k) ?? []), r]) }
  const groups = [...map].map(([key, rs]): CrmGroup => ({ key, label: by === 'phone' ? rs[0].phone : by === 'group' ? key || noGroup : marketLabel(rs[0].market ?? null), market: by === 'market' || by === 'phone' ? rs[0].market ?? null : null, rows: rs, sum: sumRows(rs) }))
  if (by === 'group') return groups.sort((a, b) => !a.key ? 1 : !b.key ? -1 : a.key.localeCompare(b.key, 'fr', { numeric: true }))
  return by === 'phone' ? groups.sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }))
    : groups.sort((a, b) => MARKET_ORDER.indexOf(a.market ?? null) - MARKET_ORDER.indexOf(b.market ?? null))
}

// ── Export ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export const HEALTH_SHORT: Record<Health, string> = { banned: 'Introuvable', private: 'Privé', drop: 'Portée en chute', low: 'Portée faible', ok: 'OK', unknown: '—' }
export const CTA_SHORT: Record<CtaState, string> = { link: 'En ligne', sf: 'Publiée', nolink: 'Story sans lien', none: 'Pas faite', unknown: '—' }
/** Statut Instagram en une ligne (« Sain », « Non recommandé : … », « Pas encore lu »). Pure. */
export function igStatusText(ig: IgStatus | null | undefined): string {
  return !ig ? 'Pas encore lu' : ig.level === 'warn' ? `Non recommandé : ${ig.issues.join(', ')}` : ig.level === 'ok' ? 'Sain' : 'Rien de lisible'
}
/** Tableau pour un tableur (séparateur « ; », guillemets doublés) : une ligne par compte. Pure. */
export function toCsv(rows: CrmRow[], marketLabel: (m: Market | null) => string = m => m ?? ''): string {
  const cell = (v: string | number | null | undefined) => { const t = v == null ? '' : String(v); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
  const head = ['Compte', 'iPhone', 'Marché', 'État', 'Abonnés', 'Reels du jour', 'Vues 24 h', 'Meilleur Reel 72 h', 'Story CTA', 'Dernier post', 'Étiquette', 'Note', 'À faire', 'Statut Instagram', 'Pro vérifié']
  const lines = rows.map(r => [
    r.name, r.phone, marketLabel(r.market ?? null), HEALTH_SHORT[r.health], r.followers, r.reels, r.views24, r.best?.views ?? '',
    CTA_SHORT[r.cta], r.last ? new Date(r.last).toISOString().slice(0, 16).replace('T', ' ') : '', r.note?.tag ?? '', r.note?.note ?? '', r.todo.map(t => t.label).join(', '), igStatusText(r.ig), proState(r) === true ? 'oui' : '',
  ].map(cell).join(';'))
  return [head.join(';'), ...lines].join('\n')
}
