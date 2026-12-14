import { describe, expect, it } from 'vitest'
import { buildDayRows, catchUp, dayReportText, groupDay, periodRange, sumDay, verifyDue, VERIFY_GRACE, type DayAccount } from './irtDayReport'
import type { IgStat } from './irtStats'
import type { IrtResultEntry } from './irtResults'

const H = 3600_000, MIN = 60_000
const NOW = new Date(2026, 11, 14, 18, 0, 0).getTime()
const acc = (name: string, o: Partial<DayAccount> = {}): DayAccount => ({ name, device: 'dev1', phone: 'TEL1', group: 'Modèle 1', market: 'us', ...o })
const e = (name: string, action: IrtResultEntry['action'], at: number, ok = true, o: Partial<IrtResultEntry> = {}): IrtResultEntry => ({ name, ok, device: 'dev1', phone: 'TEL1', at, action, ...o })
const stat = (username: string, readAt: number, reels: number[], o: Partial<IgStat> = {}): IgStat => ({ username, at: new Date(readAt).toISOString(), recent: reels.map(at => ({ at, views: 100 })), story: false, storyLink: false, ...o })
const range = { from: NOW - 24 * H, to: NOW, now: NOW }

describe('periodRange', () => {
  it('24 h glissantes, aujourd’hui depuis minuit, hier en entier', () => {
    expect(periodRange('24h', NOW)).toEqual({ from: NOW - 24 * H, to: NOW, live: true })
    const t = periodRange('today', NOW)
    expect(new Date(t.from).getHours()).toBe(0); expect(t.to).toBe(NOW); expect(t.live).toBe(true)
    const y = periodRange('yesterday', NOW)
    expect(y.to).toBe(t.from - 1); expect(t.from - y.from).toBe(24 * H); expect(y.live).toBe(false)
  })
})

describe('buildDayRows — Reels', () => {
  it('un Reel publié et retrouvé sur le profil après coup est « vu »', () => {
    const t = NOW - 3 * H
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [e('@a', 'reel', t)], stats: { a: stat('a', NOW - H, [t - 2 * MIN]) } })
    expect(r).toMatchObject({ reelOk: 1, seen: 1, miss: 0, wait: 0, reelIg: 1, posts: 1 })
  })
  it('lecture des stats AVANT le post : à vérifier, jamais « pas vu »', () => {
    const t = NOW - 2 * H
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [e('@a', 'reel', t)], stats: { a: stat('a', NOW - 5 * H, []) } })
    expect(r).toMatchObject({ reelOk: 1, seen: 0, miss: 0, wait: 1 })
  })
  it('lecture moins de 8 min après le post : encore à vérifier', () => {
    const t = NOW - H
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [e('@a', 'reel', t)], stats: { a: stat('a', t + VERIFY_GRACE - MIN, []) } })
    expect(r).toMatchObject({ seen: 0, miss: 0, wait: 1 })
  })
  it('post vérifié et absent du profil : « pas vu »', () => {
    const t = NOW - 4 * H
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [e('@a', 'reel', t)], stats: { a: stat('a', NOW - H, [NOW - 40 * H]) } })
    expect(r).toMatchObject({ reelOk: 1, seen: 0, miss: 1, wait: 0, reelIg: 0, posts: 1 })
  })
  it('trois posts, une lecture entre le 2e et le 3e : 2 vérifiés, 1 en attente', () => {
    const t1 = NOW - 9 * H, t2 = NOW - 6 * H, t3 = NOW - 3 * H
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [e('@a', 'reel', t1), e('@a', 'reel', t2), e('@a', 'reel', t3)], stats: { a: stat('a', NOW - 5 * H, [t1 - MIN]) } })
    expect(r).toMatchObject({ reelOk: 3, seen: 1, miss: 1, wait: 1 })
  })
  it('un Reel d’essai n’est jamais compté « pas vu »', () => {
    const t = NOW - 4 * H
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [e('@a', 'reel', t, true, { trial: true })], stats: { a: stat('a', NOW - H, []) } })
    expect(r).toMatchObject({ reelOk: 1, trial: 1, seen: 0, miss: 0, wait: 0, posts: 1 })
  })
  it('Reels posés à la main (aucun résultat ScaleFlow) : comptés d’après Instagram', () => {
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [], stats: { a: stat('a', NOW - H, [NOW - 5 * H, NOW - 2 * H, NOW - 30 * H]) } })
    expect(r).toMatchObject({ reelOk: 0, reelIg: 2, posts: 2, wait: 0 })
  })
  it('hors période et autres iPhones ignorés ; stats illisibles = rien de vérifié', () => {
    const rows = buildDayRows([acc('@a'), acc('@b')], {
      ...range, stats: { b: { username: 'b', missing: true, at: new Date(NOW).toISOString() } },
      entries: [e('@a', 'reel', NOW - 30 * H), e('@a', 'reel', NOW - H, true, { device: 'dev9' }), e('@b', 'reel', NOW - 3 * H)],
    })
    expect(rows[0]).toMatchObject({ reelOk: 0, reelIg: null, posts: 0 })
    expect(rows[1]).toMatchObject({ reelOk: 1, reelIg: null, wait: 1, miss: 0 })
  })
  it('échec pas rattrapé gardé, échec suivi d’une réussite oublié', () => {
    const rows = buildDayRows([acc('@a'), acc('@b')], {
      ...range, stats: {},
      entries: [e('@a', 'reel', NOW - 5 * H, false, { error: 'compte non atteint' }), e('@a', 'reel', NOW - 4 * H), e('@b', 'story', NOW - 4 * H), e('@b', 'story', NOW - 2 * H, false, { error: 'lien refusé' })],
    })
    expect(rows[0]).toMatchObject({ err: null, postErr: 1, reelOk: 1 })
    expect(rows[1]).toMatchObject({ err: 'lien refusé', storyErr: 1, storyOk: true })
  })
})

describe('buildDayRows — Story CTA', () => {
  const t = NOW - 3 * H
  const story = (o: Partial<IgStat>, readAt = NOW - H) => buildDayRows([acc('@a')], { ...range, entries: [e('@a', 'story', t)], stats: { a: stat('a', readAt, [], o) } })[0]
  it('en ligne avec le lien, sans lien, plus en ligne, pas encore vérifiée', () => {
    expect(story({ story: true, storyLink: true })).toMatchObject({ story: 'live', cta: true })
    expect(story({ story: true, storyLink: false })).toMatchObject({ story: 'nolink', cta: true })
    expect(story({ story: false })).toMatchObject({ story: 'gone', cta: true })
    expect(story({ story: true, storyLink: true }, t - H)).toMatchObject({ story: 'wait' })
  })
  it('Story en ligne avec le lien sans résultat ScaleFlow : comptée faite', () => {
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [], stats: { a: stat('a', NOW - H, [], { story: true, storyLink: true }) } })
    expect(r).toMatchObject({ storyOk: false, story: 'live', cta: true })
  })
  it('Story notée dans les réglages d’équipe (sans ligne de résultat)', () => {
    const [r] = buildDayRows([acc('@a')], { ...range, entries: [], stats: {}, storyAt: new Map([['dev1::@a', NOW - 2 * H]]) })
    expect(r).toMatchObject({ storyOk: true, story: 'wait', cta: true })
  })
  it('période passée (hier) : la Story ne se vérifie plus', () => {
    const y = periodRange('yesterday', NOW)
    const [r] = buildDayRows([acc('@a')], { ...y, now: NOW, entries: [e('@a', 'story', y.from + 10 * H)], stats: { a: stat('a', NOW - H, [], { story: true, storyLink: true }) } })
    expect(r).toMatchObject({ storyOk: true, story: 'past', cta: true })
  })
})

describe('sumDay / groupDay / catchUp', () => {
  const t = NOW - 4 * H
  const rows = buildDayRows(
    [acc('@a'), acc('@b'), acc('@c', { group: 'Modèle 2', market: 'de' }), acc('@new', { fresh: true }), acc('@off', { parked: true })],
    {
      ...range,
      entries: [e('@a', 'reel', t), e('@a', 'reel', t + H), e('@a', 'story', t), e('@b', 'reel', t, false, { error: 'compte non atteint' }), e('@c', 'reel', t)],
      stats: { a: stat('a', NOW - H, [t - MIN, t + H - MIN], { story: true, storyLink: true }), b: stat('b', NOW - H, []), c: stat('c', NOW - H, []) },
    },
  )
  it('totaux : comptes neufs et en pause laissés de côté', () => {
    const s = sumDay(rows)
    expect(s).toMatchObject({ n: 3, off: 2, reels: 3, postErr: 1, seen: 2, miss: 1, wait: 0, withPost: 2, noPost: 1, cta: 1, ctaLive: 1, noCta: 2, failed: 1 })
    expect(s.causes).toEqual([{ reason: 'compte non atteint', n: 1 }])
  })
  it('objectif : comptes à N posts', () => {
    expect(sumDay(rows, 2)).toMatchObject({ atGoal: 1, withPost: 2 })
    expect(sumDay(rows, 0).atGoal).toBe(2)
  })
  it('regroupement par groupe, marché, iPhone', () => {
    const g = groupDay(rows, 'group')
    expect(g.map(x => [x.label, x.sum.n, x.sum.reels])).toEqual([['Modèle 1', 2, 2], ['Modèle 2', 1, 1]])
    expect(groupDay(rows, 'market', 0, m => m ?? '—').map(x => x.label)).toEqual(['us', 'de'])
    expect(groupDay(rows, 'phone').map(x => x.label)).toEqual(['TEL1'])
  })
  it('comptes à rattraper, par raison', () => {
    const c = catchUp(rows, 2)
    expect(c.noPost.map(r => r.name)).toEqual(['@b'])
    expect(c.under.map(r => r.name)).toEqual(['@c'])
    expect(c.noCta.map(r => r.name)).toEqual(['@b', '@c'])
    expect(c.miss.map(r => r.name)).toEqual(['@c'])
    expect(c.failed.map(r => r.name)).toEqual(['@b'])
    expect(catchUp(rows).under).toEqual([])
  })
  it('bilan à copier : une ligne Reels et une ligne Story CTA par groupe', () => {
    const txt = dayReportText(groupDay(rows, 'group'), sumDay(rows), { title: 'Posting — dernières 24 h' })
    expect(txt.split('\n')).toEqual([
      'Posting — dernières 24 h',
      '-> Posting Reels Modèle 1 : 2 publié(s) · 1/2 comptes · 1 raté(s)',
      '-> Posting Reels Modèle 2 : 1 publié(s) · 1/1 comptes · 1 pas vu(s) sur Instagram',
      '-> Story CTA Modèle 1 : 1/2 comptes',
      '-> Story CTA Modèle 2 : 0/1 comptes',
      '-> Total : 3 Reels · Story CTA 1/3 comptes',
    ])
  })
})

describe('verifyDue', () => {
  it('seulement les posts assez anciens pour être vérifiés, les plus anciens d’abord', () => {
    const rows = buildDayRows([acc('@a'), acc('@b'), acc('@c'), acc('@d')], {
      ...range, stats: { d: stat('d', NOW - MIN, [NOW - 2 * H]) },
      entries: [e('@a', 'reel', NOW - 20 * MIN), e('@b', 'reel', NOW - 3 * MIN), e('@c', 'story', NOW - 2 * H), e('@d', 'reel', NOW - 2 * H + MIN)],
    })
    expect(verifyDue(rows, NOW)).toEqual(['c', 'a'])
  })
})
