import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { buildRows, inSegment, segmentCounts, sortRows, groupRows, sumRows, toCsv, type CrmAccount } from './irtCrm'
import { mergeNotes, parseNotes, pruneNotes, hasNote } from './irtCrmNotes'
import type { IgStat } from './irtStats'

const now = Date.parse('2026-11-30T16:00:00Z'), H = 3600_000
const acc = (name: string, phone = 'STEVIE1', market: 'fr' | 'us' | 'de' | null = 'fr', over: Partial<CrmAccount> = {}): CrmAccount => ({ name, device: phone.toLowerCase(), phone, market, ...over })
const reel = (hAgo: number, views: number, code = `R${hAgo}x${views}`) => ({ at: now - hAgo * H, views, code })
const st = (u: string, recent: IgStat['recent'], over: Partial<IgStat> = {}): IgStat => ({ username: u, followers: 1000, reels24: (recent ?? []).filter(r => now - r.at <= 24 * H).length, views24: (recent ?? []).filter(r => now - r.at <= 24 * H).reduce((n, r) => n + r.views, 0), recent, at: new Date(now).toISOString(), ...over })
// santé « ok » : assez de Reels récents réguliers
const steady = (first: number, views = 900) => Array.from({ length: 6 }, (_, k) => reel(first + k * 20, views))

const stats: Record<string, IgStat> = {
  good: st('good', steady(3), { storyLink: true }),
  winner: st('winner', [reel(5, 120_000), ...steady(30)], { storyLink: true }),
  nocta: st('nocta', steady(2), { story: true }),
  idle: st('idle', steady(60), { storyLink: true }),
  quiet: st('quiet', steady(30), { storyLink: true }),
  gone: { username: 'gone', missing: true, at: new Date(now).toISOString() },
  priv: st('priv', steady(3), { private: true, storyLink: true }),
  fresh: st('fresh', [], {}),
  paused: st('paused', steady(60), {}),
}
const accounts = [acc('@good'), acc('@winner'), acc('@nocta'), acc('@idle', 'STEVIE2'), acc('@quiet', 'STEVIE2'), acc('@gone', 'STEVIE10', 'us'), acc('@priv', 'STEVIE10', 'us'),
  acc('@fresh', 'SEDRA1', 'de', { isNew: true, fresh: true }), acc('@paused', 'SEDRA1', 'de'), acc('@unread', 'SEDRA1', 'de')]
const rows = buildRows(accounts, { stats, now, errToday: new Map([['stevie1::@good', 'écran de légende non atteint']]), notes: { paused: { tag: 'pause', note: 'en repos une semaine', at: now, by: 'Léon' } } })
const row = (u: string) => rows.find(r => r.user === u)!
const todo = (u: string) => row(u).todo.map(t => t.k)

describe('suivi des comptes : ce qu’il y a à faire', () => {
  it('compte à jour : rien à faire ; un échec du jour remonte quand même', () => {
    expect(todo('quiet')).toEqual(['noreel'])                       // dernier Reel il y a 30 h : à poster
    expect(todo('good')).toEqual(['err'])
    expect(row('good').err).toBe('écran de légende non atteint')
    expect(row('good')).toMatchObject({ reels: 2, cta: 'link', health: 'ok' })   // Reels d'il y a 3 h et 23 h
  })
  it('winner : Reel à 100 000 vues dans les 72 h → palier or, à reposter', () => {
    expect(row('winner').tier?.k).toBe('t100')
    expect(row('winner').best).toMatchObject({ views: 120_000 })
    expect(todo('winner')).toEqual(['winner'])
  })
  it('Story sans lien → Story CTA à faire ; rien depuis 48 h → inactif (et pas « poster » en double)', () => {
    expect(row('nocta').cta).toBe('nolink'); expect(todo('nocta')).toEqual(['nocta'])
    expect(todo('idle')).toEqual(['idle'])
  })
  it('introuvable : seul ce problème est affiché ; privé : signalé avec le reste', () => {
    expect(todo('gone')).toEqual(['banned'])
    expect(todo('priv')[0]).toBe('private')
  })
  it('compte de moins de 24 h : rien à poster ; compte « En pause » : plus rien à poster ; jamais lu : stats à lire', () => {
    expect(todo('fresh')).toEqual([])
    expect(todo('paused')).toEqual([])
    expect(row('paused').note?.tag).toBe('pause')
    expect(todo('unread')).toEqual(['unread'])
  })
  it('tendance : vues des derniers Reels, du plus ancien au plus récent', () => {
    expect(row('winner').spark.slice(-1)).toEqual([120_000])
    expect(row('winner').spark).toHaveLength(7)
  })
})

describe('segments', () => {
  it('compteurs', () => {
    expect(segmentCounts(rows)).toEqual({ all: 10, problem: 3, watch: 0, idle: 1, noreel: 1, nocta: 1, winner: 1, new: 1, pro: 0, notpro: 10, noted: 1 })
  })
  it('un winner marqué à la main par un manager entre dans « Winners »', () => {
    const r = buildRows([acc('@good')], { stats, now, notes: { good: { tag: 'winner', at: now } } })[0]
    expect(inSegment(r, 'winner')).toBe(true); expect(inSegment(r, 'noted')).toBe(true)
  })
})

describe('tri et regroupement', () => {
  it('priorité : le plus urgent d’abord (introuvable, privé, échec…), un winner seul n’est pas une urgence', () => {
    const order = sortRows(rows, 'priority').map(r => r.user)
    expect(order.slice(0, 3)).toEqual(['gone', 'priv', 'good'])
    expect(order.indexOf('winner')).toBeGreaterThan(order.indexOf('nocta'))
  })
  it('colonnes : meilleur Reel, nom (A → Z puis Z → A)', () => {
    expect(sortRows(rows, 'best')[0].user).toBe('winner')
    expect(sortRows(rows, 'name', 1)[0].user).toBe('fresh')
    expect(sortRows(rows, 'name', -1)[0].user).toBe('winner')
  })
  it('par iPhone : ordre naturel (STEVIE2 avant STEVIE10) et totaux du groupe', () => {
    const g = groupRows(rows, 'phone')
    expect(g.map(x => x.label)).toEqual(['SEDRA1', 'STEVIE1', 'STEVIE2', 'STEVIE10'])
    expect(g[1].sum).toMatchObject({ n: 3, reels: 5, cta: 2, winners: 1, problems: 1 })
  })
  it('par marché : France, US, Allemagne ; sans regroupement : un seul groupe', () => {
    expect(groupRows(rows, 'market', m => m ?? 'aucun').map(x => x.label)).toEqual(['fr', 'us', 'de'])
    expect(groupRows(rows, 'none')).toHaveLength(1)
    expect(sumRows(rows).n).toBe(10)
  })
})

describe('statut Instagram (lu par le scan quotidien)', () => {
  const flagged = { level: 'warn' as const, issues: ['Contenu non recommandable'], others: [], pro: false, at: now - H }
  const healthy = { level: 'ok' as const, issues: [], others: ['Moins de 18 ans'], pro: true, at: now - H }
  const rs = buildRows([acc('@good', 'STEVIE1', 'fr', { ig: flagged }), acc('@winner', 'STEVIE1', 'fr', { ig: healthy }), acc('@gone', 'STEVIE10', 'us', { ig: flagged }), acc('@nocta')], { stats, now })
  const r = (u: string) => rs.find(x => x.user === u)!
  it('compte non recommandé = « Non recommandé par Instagram », rangé dans Problèmes, juste sous « privé »', () => {
    expect(r('good').todo[0].k).toBe('flag'); expect(r('good').todo[0].label).toBe('Non recommandé par Instagram')
    expect(inSegment(r('good'), 'problem')).toBe(true)
    expect(sortRows(rs, 'priority')[0].user).toBe('gone')            // introuvable reste le plus urgent
  })
  it('compte sain ou jamais lu : rien de plus à faire ; compte introuvable : pas de 2e alerte', () => {
    expect(r('winner').todo.some(t => t.k === 'flag')).toBe(false)
    expect(r('nocta').todo.some(t => t.k === 'flag')).toBe(false)
    expect(r('gone').todo.map(t => t.k)).toEqual(['banned'])
  })
  it('export : colonnes « Statut Instagram » et « Pro vérifié » (« oui » seulement si c’est prouvé)', () => {
    const csv = toCsv([r('good'), r('winner'), r('nocta')]).split('\n')
    expect(csv[0].endsWith(';Statut Instagram;Pro vérifié')).toBe(true)
    expect(csv[1].endsWith(';Non recommandé : Contenu non recommandable;')).toBe(true)
    expect(csv[2].endsWith(';Sain;oui')).toBe(true); expect(csv[3].endsWith(';Pas encore lu;')).toBe(true)
  })
  it('« Pro vérifié » = prouvé seulement ; tous les autres sont « pas encore vérifié », jamais « pas pro »', () => {
    expect(rs.filter(x => inSegment(x, 'pro')).map(x => x.user)).toEqual(['winner'])
    expect(rs.filter(x => inSegment(x, 'notpro')).map(x => x.user).sort()).toEqual(['gone', 'good', 'nocta'])
    expect(segmentCounts(rs).pro).toBe(1); expect(segmentCounts(rs).notpro).toBe(3)
    // compte passé en pro par ScaleFlow (marque) : vérifié, quel que soit le statut Instagram
    const marked = buildRows([acc('@good', 'STEVIE1', 'fr', { ig: flagged, pro: true })], { stats, now })[0]
    expect(inSegment(marked, 'pro')).toBe(true); expect(inSegment(marked, 'notpro')).toBe(false)
  })
})

describe('export et notes', () => {
  it('tableau pour un tableur : une ligne par compte, point-virgule, guillemets doublés', () => {
    const csv = toCsv([row('paused'), row('winner')]).split('\n')
    expect(csv[0].split(';').slice(0, 4)).toEqual(['Compte', 'iPhone', 'Marché', 'État'])
    expect(csv[1]).toContain('@paused;SEDRA1;de;'); expect(csv[1]).toContain(';pause;en repos une semaine;')
    expect(csv[2]).toContain(';120000;'); expect(csv[2]).toContain('Winner à reposter')
    const tricky = buildRows([acc('@good')], { stats, now, notes: { good: { note: 'a; "b"', at: now } } })
    expect(toCsv(tricky).split('\n')[1]).toContain('"a; ""b"""')
  })
  it('notes : la modification la plus récente gagne, une note vidée s’efface chez tout le monde puis disparaît', () => {
    const a = parseNotes({ Lina: { tag: 'watch', note: 'x', at: 10 }, bad: { tag: 'nope', at: 5 }, zero: { tag: 'cut' } })
    expect(a).toEqual({ lina: { tag: 'watch', note: 'x', at: 10, by: null }, bad: { tag: null, note: '', at: 5, by: null } })
    const m = mergeNotes(a, { lina: { tag: null, note: '', at: 20 } })
    expect(hasNote(m.lina)).toBe(false)
    expect(pruneNotes(m, 20 + 31 * 864e5)).toEqual({})
    expect(Object.keys(pruneNotes(m, 20 + 864e5))).toEqual(['lina', 'bad'])
  })
})

describe('suivi des comptes : regroupement par groupe d’iPhones (2 modèles sur le même marché)', () => {
  it('un groupe par modèle, « Sans groupe » en dernier, même marché séparé', () => {
    const accs: CrmAccount[] = [
      { name: '@k1', device: 'd1', phone: 'KENZAFR1', group: 'Kenza', market: 'fr' },
      { name: '@z1', device: 'd2', phone: 'ZOEFR1', group: 'Zoé', market: 'fr' },
      { name: '@k2', device: 'd3', phone: 'KENZAFR2', group: 'Kenza', market: 'fr' },
      { name: '@n1', device: 'd4', phone: 'NEUF1', market: 'fr' },
    ]
    const g = groupRows(buildRows(accs, { stats: {} }), 'group')
    expect(g.map(x => [x.label, x.rows.length])).toEqual([['Kenza', 2], ['Zoé', 1], ['Sans groupe', 1]])
  })
})
