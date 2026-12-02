import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
const { harvestWinners, mergeWinners, parseWinners } = await import('./irtWinners')
const { collectReels, marketReport } = await import('./irtReels')
type IgStat = import('./irtStats').IgStat

const NOW = Date.parse('2026-12-02T12:00:00Z'), DAY = 864e5
const TH = 'https://scontent.cdninstagram.com/v/t51/abc.jpg'
const stat = (u: string, recent: { code: string; views: number; daysAgo: number; thumb?: string }[]): IgStat =>
  ({ username: u, at: new Date(NOW).toISOString(), recent: recent.map(r => ({ code: r.code, views: r.views, at: NOW - r.daysAgo * DAY, ...(r.thumb ? { thumb: r.thumb } : {}) })) })

describe('winners des 30 derniers jours', () => {
  it('seuls les Reels ≥ 10 000 vues de moins de 30 jours sont gardés ; nouveau winner = à écrire', () => {
    const st = { lina: stat('lina', [{ code: 'AAAAA1', views: 12_000, daysAgo: 2, thumb: TH }, { code: 'AAAAA2', views: 9_999, daysAgo: 1 }, { code: 'AAAAA3', views: 80_000, daysAgo: 31 }]) }
    const { next, changed } = harvestWinners(st, {}, NOW)
    expect(Object.keys(next)).toEqual(['AAAAA1'])
    expect(next.AAAAA1).toMatchObject({ u: 'lina', views: 12_000, thumb: TH })
    expect(changed).toBe(true)
  })
  it('rien de nouveau (vues à peine plus hautes) : pas d’écriture ; +5 % ou plus : écriture', () => {
    const prev = harvestWinners({ lina: stat('lina', [{ code: 'AAAAA1', views: 12_000, daysAgo: 2 }]) }, {}, NOW).next
    expect(harvestWinners({ lina: stat('lina', [{ code: 'AAAAA1', views: 12_300, daysAgo: 2 }]) }, prev, NOW).changed).toBe(false)
    const up = harvestWinners({ lina: stat('lina', [{ code: 'AAAAA1', views: 13_000, daysAgo: 2 }]) }, prev, NOW)
    expect(up.changed).toBe(true); expect(up.next.AAAAA1.views).toBe(13_000)
  })
  it('fusion : un Reel une fois, vues les plus hautes, miniature la plus récente, plus de 30 jours retirés', () => {
    const a = { AAAAA1: { u: 'lina', at: NOW - 5 * DAY, views: 50_000, thumb: 'https://x.cdninstagram.com/old.jpg', seen: NOW - 3 * DAY }, OLD000: { u: 'lina', at: NOW - 40 * DAY, views: 99_000, seen: NOW - 35 * DAY } }
    const b = { AAAAA1: { u: 'lina', at: NOW - 5 * DAY, views: 40_000, thumb: TH, seen: NOW } }
    const m = mergeWinners(a, b, NOW)
    expect(Object.keys(m)).toEqual(['AAAAA1'])
    expect(m.AAAAA1).toMatchObject({ views: 50_000, thumb: TH, seen: NOW })
  })
  it('lecture : entrées abîmées ou sous 10 000 vues ignorées, miniature hors Instagram retirée', () => {
    const w = parseWinners({ GOOD01: { u: 'Lina', at: NOW, views: 20_000, thumb: 'https://evil.example/x.jpg' }, 'bad code!': { u: 'x', at: NOW, views: 90_000 }, LOW001: { u: 'x', at: NOW, views: 500 } })
    expect(Object.keys(w)).toEqual(['GOOD01']); expect(w.GOOD01.u).toBe('lina'); expect(w.GOOD01.thumb).toBeUndefined()
  })
  it('vue Reels sur 30 jours : un winner sorti des 12 derniers Reels du compte reste listé et compte dans le rapport', () => {
    const accounts = [{ name: '@lina', device: 'd1', phone: 'KENZAFR1', market: 'fr' as const }, { name: '@autre', device: 'd2', phone: 'SEDRA1', market: 'fr' as const }]
    const st = { lina: stat('lina', [{ code: 'NEW001', views: 300, daysAgo: 1 }]) }
    const wins = { OLD001: { u: 'lina', at: NOW - 20 * DAY, views: 120_000, seen: NOW - 15 * DAY }, GONE01: { u: 'parti', at: NOW - 3 * DAY, views: 60_000, seen: NOW } }
    const rows = collectReels(accounts, st, NOW - 30 * DAY, wins)
    expect(rows.map(r => r.code)).toEqual(['OLD001', 'NEW001'])          // compte plus sur aucun iPhone affiché : ignoré
    expect(rows[0]).toMatchObject({ phone: 'KENZAFR1', views: 120_000 })
    expect(collectReels(accounts, st, NOW - 7 * DAY, wins).map(r => r.code)).toEqual(['NEW001'])
    const rep = marketReport('fr', accounts, st, NOW - 30 * DAY, wins)
    expect(rep.winners.t100).toBe(1); expect(rep.top.map(r => r.code)).toEqual(['OLD001'])
  })
})
