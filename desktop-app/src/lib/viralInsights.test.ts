import { describe, it, expect } from 'vitest'
import { median, parisDayHour, slotGrid, durationBuckets, topHashtags, hitRate, refineReels, accountBoard, marketCompare, newSince, type InsightReel } from './viralInsights'

const reel = (o: Partial<InsightReel>): InsightReel => ({ views: 1000, likes: 50, score: 1, taken_at: '2026-12-01T17:30:00Z', username: 'a', ...o })

describe('Veille › Tendances', () => {
  it('médiane', () => {
    expect(median([])).toBe(0); expect(median([3])).toBe(3); expect(median([1, 9, 3])).toBe(3); expect(median([1, 3, 5, 9])).toBe(4)
  })
  it('jour et heure à Paris (été comme hiver)', () => {
    expect(parisDayHour('2026-12-01T17:30:00Z')).toEqual({ day: 1, hour: 18 })   // mardi 18 h 30 (hiver, UTC+1)
    expect(parisDayHour('2026-07-05T22:30:00Z')).toEqual({ day: 0, hour: 0 })    // dimanche 22 h 30 UTC = lundi 0 h 30 (été, UTC+2)
    expect(parisDayHour('pas une date')).toBeNull()
  })
  it('créneaux : le meilleur demande au moins 3 Reels, un seul Reel énorme ne suffit pas', () => {
    const l = [
      ...[2, 4, 6].map(score => reel({ score, taken_at: '2026-12-01T17:30:00Z' })),        // mardi 18–21 h : médiane ×4
      reel({ score: 50, taken_at: '2026-12-03T08:00:00Z' }),                               // jeudi 9–12 h : 1 seul Reel
      reel({ score: 9, kind: 'feed', taken_at: '2026-12-01T17:30:00Z' }),                  // un post photo : ignoré
    ]
    const g = slotGrid(l)
    expect(g.total).toBe(4)
    expect(g.cells[1][6]).toEqual({ n: 3, score: 4, views: 1000 })
    expect(g.best).toEqual({ day: 1, slot: 6, n: 3, score: 4 })
    expect(g.max).toBe(4)                                                                  // la case à 1 Reel ne fixe pas l'échelle
  })
  it('créneaux : pas assez de données → rien d’annoncé', () => {
    expect(slotGrid([reel({ score: 9 })]).best).toBeNull()
    expect(slotGrid([reel({ score: 2 }), reel({ score: 4 })]).best).toEqual({ day: 1, slot: 6, n: 2, score: 3 })   // repli à 2 Reels
  })
  it('durées : tranches, meilleure tranche avec assez de Reels, durées inconnues ignorées', () => {
    const l = [...[9, 10, 11].map(d => reel({ duration: d, score: 5 })), ...[25, 26, 27].map(d => reel({ duration: d, score: 2 })), reel({ duration: 70, score: 40 }), reel({ duration: null }), reel({})]
    const d = durationBuckets(l)
    expect(d.total).toBe(7)
    expect(d.buckets.map(b => b.n)).toEqual([0, 3, 0, 3, 0, 1])
    expect(d.best?.label).toBe('8 à 12 s')
  })
  it('hashtags : comptés une fois par Reel, les plus fréquents d’abord, ×normale moyenne', () => {
    const l = [reel({ caption: 'ok #USA #fyp #usa', score: 4 }), reel({ caption: '#usa encore', score: 2 }), reel({ caption: 'rien' }), reel({ caption: '#été2026 #fyp', score: 6 })]
    const t = topHashtags(l)
    expect(t[0]).toEqual({ tag: '#fyp', n: 2, score: 5, views: 2000 })                     // à égalité de fréquence : la meilleure ×normale d'abord
    expect(t[1]).toEqual({ tag: '#usa', n: 2, score: 3, views: 2000 })
    expect(t.map(x => x.tag)).toContain('#été2026')                                         // peu de hashtags : ceux vus une fois restent
  })
  it('part des Reels qui explosent (×3 ou plus)', () => {
    expect(hitRate([reel({ score: 5 }), reel({ score: 1 }), reel({ score: 3 }), reel({ score: 9, kind: 'feed' })])).toEqual({ n: 3, hits: 2, rate: 2 / 3, score: 3 })
    expect(hitRate([]).rate).toBe(0)
  })
  it('Explorer : recherche par mot, @compte et #hashtag exact, niveau et durée', () => {
    const l = [
      reel({ username: 'lina.rose', caption: 'Nouvelle routine du matin #fyp #été2026', score: 4, duration: 9 }),
      reel({ username: 'kenza.fr', caption: 'tell me why #fypage', score: 1, duration: 25 }),
      reel({ username: 'mia', caption: null, score: 12, duration: null }),
    ]
    expect(refineReels(l, {})).toBe(l)                                                       // rien à filtrer : la même liste
    expect(refineReels(l, { q: 'ROUTINE matin' }).map(r => r.username)).toEqual(['lina.rose'])
    expect(refineReels(l, { q: 'ete2026' }).length).toBe(1)                                  // accents ignorés
    expect(refineReels(l, { q: '#fyp' }).map(r => r.username)).toEqual(['lina.rose'])        // #fyp n'est pas #fypage
    expect(refineReels(l, { q: '@kenza' }).map(r => r.username)).toEqual(['kenza.fr'])
    expect(refineReels(l, { q: 'kenza why' }).length).toBe(1)                                // tous les mots, compte ou légende
    expect(refineReels(l, { minScore: 3 }).map(r => r.username)).toEqual(['lina.rose', 'mia'])
    expect(refineReels(l, { dur: '8-12' }).map(r => r.username)).toEqual(['lina.rose'])      // durée inconnue : écartée
    expect(refineReels(l, { q: '#' }).length).toBe(0)
  })
  it('classement des comptes : fenêtre de 7 jours, doublons comptés une fois, dernier post même ancien', () => {
    const now = Date.parse('2026-12-02T12:00:00Z'), at = (h: number) => new Date(now - h * 3600000).toISOString()
    const b = accountBoard([
      { ...reel({ username: 'a', views: 1000, score: 4, taken_at: at(2) }), code: 'x1' },
      { ...reel({ username: 'a', views: 1000, score: 4, taken_at: at(2) }), code: 'x1' },    // même Reel vu par deux suivis
      { ...reel({ username: 'a', views: 3000, score: 1, taken_at: at(30) }), code: 'x2' },
      { ...reel({ username: 'a', views: 9000, score: 9, taken_at: at(24 * 9) }), code: 'x3' },     // hors fenêtre
      { ...reel({ username: 'b', views: 0, likes: 500, kind: 'feed', taken_at: at(5) }), code: 'y1' },   // une photo : pas un Reel
      { ...reel({ username: 'c', views: 50, taken_at: at(24 * 20) }), code: 'z1' },
    ], now)
    const a = b.find(r => r.username === 'a')!
    expect(a).toMatchObject({ n: 2, views: 4000, median: 2000, best: 4, hits: 1, last: now - 2 * 3600000 })
    expect(a.days).toEqual([0, 0, 0, 0, 0, 3000, 1000])
    expect(b.find(r => r.username === 'b')).toMatchObject({ n: 0, views: 0, last: now - 5 * 3600000 })
    expect(b.find(r => r.username === 'c')).toMatchObject({ n: 0, best: 0, last: now - 20 * 86400000 })
  })
  it('marchés comparés : une ligne par marché, même vide', () => {
    const l = [
      ...[2, 4, 6].map(score => ({ ...reel({ username: 'fr1', score, views: 1000 * score }), m: 'fr' })),
      { ...reel({ username: 'us1', score: 1, views: 500 }), m: 'us' }, { ...reel({ username: 'us2', score: 5, views: 700 }), m: 'us' },
      { ...reel({ username: 'us2', score: 9, kind: 'feed' }), m: 'us' },
    ]
    const c = marketCompare(l, r => r.m, ['fr', 'de', 'us'])
    expect(c.map(x => x.region)).toEqual(['fr', 'de', 'us'])
    expect(c[0]).toMatchObject({ accounts: 1, n: 3, views: 4000, score: 4, rate: 2 / 3 })
    expect(c[1]).toMatchObject({ accounts: 0, n: 0, views: 0, score: 0, rate: 0, slot: null, dur: null })
    expect(c[2]).toMatchObject({ accounts: 2, n: 2, views: 600, score: 3, rate: 0.5 })
  })
  it('nouveautés depuis la dernière visite', () => {
    const l = [{ taken_at: '2026-12-02T10:00:00Z' }, { taken_at: '2026-12-01T10:00:00Z' }, { taken_at: null }]
    expect(newSince(l, Date.parse('2026-12-02T00:00:00Z'))).toBe(1)
    expect(newSince(l, null)).toBe(0)
  })
})
