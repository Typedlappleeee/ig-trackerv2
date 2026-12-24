import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { tierOf, collectReels, needsReread, marketReport, reportText, type ReelAccount } from './irtReels'
import { compactStat, withoutThumbs, mergeStats, type IgStat } from './irtStats'

const now = Date.parse('2026-11-30T16:00:00Z'), H = 3600_000
const st = (u: string, recent: IgStat['recent'], over: Partial<IgStat> = {}): IgStat => ({ username: u, recent, at: new Date(now).toISOString(), ...over })
const acc = (name: string, market: 'fr' | 'us' | 'de' | null, phone = 'STEVIE1', isNew = false): ReelAccount => ({ name, device: phone, phone, market, isNew })

describe('paliers winner', () => {
  it('10 000 / 50 000 / 100 000 vues', () => {
    expect(tierOf(9_999)).toBeNull()
    expect(tierOf(10_000)?.label).toBe('10k+'); expect(tierOf(49_999)?.label).toBe('10k+')
    expect(tierOf(50_000)?.label).toBe('50k+'); expect(tierOf(100_000)?.label).toBe('100k+'); expect(tierOf(1_366_000)?.k).toBe('t100')
  })
})

describe('Reels de la période', () => {
  const stats = {
    lina: st('lina', [{ at: now - 2 * H, views: 800, code: 'AAAAA1' }, { at: now - 30 * H, views: 120_000, code: 'AAAAA2', thumb: 'https://scontent.cdninstagram.com/x.jpg' }, { at: now - 80 * H, views: 60_000, code: 'AAAAA3' }]),
    kenza: st('kenza', [{ at: now - 5 * H, views: 15_000, code: 'BBBBB1' }, { at: now - 6 * H, views: 50 }]),   // 2e Reel sans code (ancienne lecture)
  }
  const accounts = [acc('@Lina', 'fr'), acc('@kenza', 'us', 'SEDRA2'), acc('@lina', 'fr', 'STEVIE9')]
  it('24 h : seulement les Reels publiés dans la période, les plus vus d’abord, sans doublon', () => {
    const r = collectReels(accounts, stats, now - 24 * H)
    expect(r.map(x => x.code)).toEqual(['BBBBB1', 'AAAAA1'])
    expect(r[0]).toMatchObject({ username: 'kenza', phone: 'SEDRA2', market: 'us', views: 15_000 })
  })
  it('72 h : le winner de la veille remonte, avec sa miniature', () => {
    const r = collectReels(accounts, stats, now - 72 * H)
    expect(r.map(x => x.code)).toEqual(['AAAAA2', 'BBBBB1', 'AAAAA1'])
    expect(r[0].thumb).toContain('cdninstagram.com')
  })
  it('Reels cachés par l’équipe : laissés de côté, les autres ne bougent pas', () => {
    expect(collectReels(accounts, stats, now - 72 * H, undefined, new Set(['AAAAA2'])).map(x => x.code)).toEqual(['BBBBB1', 'AAAAA1'])
    expect(collectReels(accounts, stats, now - 72 * H, undefined, new Set()).map(x => x.code)).toEqual(['AAAAA2', 'BBBBB1', 'AAAAA1'])
    // un winner sorti des 12 derniers Reels, repris de l'historique, se cache aussi
    const wins = { OLDWIN: { u: 'lina', at: now - 10 * H, views: 70_000, seen: now } }
    expect(collectReels(accounts, stats, now - 24 * H, wins).map(x => x.code)).toEqual(['OLDWIN', 'BBBBB1', 'AAAAA1'])
    expect(collectReels(accounts, stats, now - 24 * H, wins, new Set(['OLDWIN'])).map(x => x.code)).toEqual(['BBBBB1', 'AAAAA1'])
  })
  it('stats lues avant la mise à jour (Reel sans code) → relecture proposée', () => {
    expect(needsReread(accounts, stats)).toBe(true)
    expect(needsReread([acc('@lina', 'fr')], stats)).toBe(false)
  })
})

describe('rapport par marché', () => {
  const stats = {
    win: st('win', [{ at: now - 3 * H, views: 120_000, code: 'WIN001' }, { at: now - 5 * H, views: 12_000, code: 'WIN002' }]),
    weak: st('weak', [{ at: now - 3 * H, views: 40, code: 'WEAK01' }, { at: now - 9 * H, views: 120, code: 'WEAK02' }]),
    silent: st('silent', [{ at: now - 60 * H, views: 900, code: 'OLD001' }]),
    gone: { username: 'gone', missing: true, at: new Date(now).toISOString() } as IgStat,
    priv: st('priv', [{ at: now - 2 * H, views: 20, code: 'PRIV01' }], { private: true }),
    neuf: st('neuf', []),
    us1: st('us1', [{ at: now - 2 * H, views: 55_000, code: 'US0001' }]),
  }
  const accounts = [acc('@win', 'fr'), acc('@weak', 'fr'), acc('@silent', 'fr', 'STEVIE2'), acc('@gone', 'fr', 'STEVIE3'), acc('@priv', 'fr'), acc('@neuf', 'fr', 'STEVIE4', true), acc('@jamaislu', 'fr'), acc('@us1', 'us', 'SEDRA1')]
  const fr = marketReport('fr', accounts, stats, now - 24 * H)
  it('chiffres et winners du marché seulement', () => {
    expect(fr).toMatchObject({ accounts: 7, reels: 5, views: 132_180, winners: { t100: 1, t50: 0, t10: 1 } })
    expect(fr.top.map(t => t.code)).toEqual(['WIN001', 'WIN002'])
    expect(marketReport('us', accounts, stats, now - 24 * H).winners).toEqual({ t100: 0, t50: 1, t10: 0 })
  })
  it('Reels cachés : sortis des chiffres, des winners et des bonnes nouvelles, sans fausse mauvaise nouvelle', () => {
    const h = marketReport('fr', accounts, stats, now - 24 * H, undefined, new Set(['WIN001', 'WEAK01']))
    expect(h).toMatchObject({ accounts: 7, reels: 3, views: 12_140, winners: { t100: 0, t50: 0, t10: 1 } })
    expect(h.top.map(t => t.code)).toEqual(['WIN002'])
    expect(h.good).toEqual([{ username: 'win', phone: 'STEVIE1', best: 12_000, reels: 1 }])
    // « weak » garde sa portée faible, jugée sur ses 2 Reels (dont le caché) ; les mauvaises nouvelles ne changent pas
    expect(h.bad).toEqual(fr.bad)
    // le seul Reel d'un compte est caché : il n'est pas dit « aucun Reel publié »
    const solo = { solo: st('solo', [{ at: now - 2 * H, views: 500, code: 'SOLO01' }]) }
    expect(marketReport('fr', [acc('@solo', 'fr')], solo, now - 24 * H, undefined, new Set(['SOLO01']))).toMatchObject({ reels: 0, views: 0, bad: [] })
    expect(marketReport('fr', accounts, stats, now - 24 * H, undefined, new Set())).toEqual(fr)
  })
  it('bonnes nouvelles : compte avec un Reel ≥ 10 000 vues', () => {
    expect(fr.good).toEqual([{ username: 'win', phone: 'STEVIE1', best: 120_000, reels: 2 }])
  })
  it('mauvaises nouvelles : introuvable, privé, sans Reel, portée faible — jamais un compte neuf ni un compte jamais lu', () => {
    expect(fr.bad.map(b => `${b.username}:${b.why}`)).toEqual(['gone:missing', 'priv:private', 'silent:silent', 'weak:weak'])
  })
  it('texte à copier : winners avec leur lien, bonnes et mauvaises nouvelles', () => {
    const t = reportText(fr, 'France', 'dernières 24 h')
    expect(t.split('\n')[0]).toBe('📊 Rapport France — dernières 24 h')
    expect(t).toContain('Winners : 1 × 100k+, 1 × 10k+')
    expect(t).toContain('• 120k vues — @win (STEVIE1) — https://www.instagram.com/reel/WIN001/')
    expect(t).toContain('• @gone (STEVIE3) : introuvable (suspendu, banni ou renommé)')
    expect(t).toContain('• @weak (STEVIE1) : portée faible (2 Reels, meilleur à 120 vues)')
  })
})

describe('stat compacte : code et miniature des Reels', () => {
  it('garde le code, les compteurs et une miniature Instagram ; refuse un lien d’ailleurs', () => {
    const s = compactStat({ username: 'Lina', at: '2026-11-30T16:00:00Z', recent: [
      { at: 5, views: 9, code: 'DRxyz_-123', likes: 4, comments: 1, thumb: 'https://scontent-sea5-1.cdninstagram.com/v/t51/x.jpg?oh=1' },
      { at: 6, views: 2, code: 'ABCDE12345', thumb: 'https://evil.example.com/x.jpg' }, { at: 7, views: 1, code: 'x y', thumb: 'javascript:alert(1)' },
    ] })!
    expect(s.recent).toEqual([
      { at: 5, views: 9, code: 'DRxyz_-123', likes: 4, comments: 1, thumb: 'https://scontent-sea5-1.cdninstagram.com/v/t51/x.jpg?oh=1' },
      { at: 6, views: 2, code: 'ABCDE12345' }, { at: 7, views: 1 },
    ])
  })
})

describe('miniatures : jamais dans le cache du navigateur', () => {
  it('le cache est allégé, la version partagée garde les miniatures et gagne à date égale', () => {
    const full = { lina: st('lina', [{ at: 5, views: 9, code: 'AAAAA1', thumb: 'https://scontent.cdninstagram.com/x.jpg' }, { at: 4, views: 2, code: 'AAAAA2' }]) }
    const light = withoutThumbs(full)
    expect(light.lina.recent).toEqual([{ at: 5, views: 9, code: 'AAAAA1' }, { at: 4, views: 2, code: 'AAAAA2' }])
    expect(full.lina.recent![0].thumb).toBeTruthy()                       // l'original n'est pas modifié
    expect(mergeStats(light, full).lina.recent![0].thumb).toBeTruthy()    // cache (sans) + version partagée (avec) → avec
  })
})
