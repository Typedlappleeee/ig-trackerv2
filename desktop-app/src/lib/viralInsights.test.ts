import { describe, it, expect } from 'vitest'
import { median, parisDayHour, slotGrid, durationBuckets, topHashtags, hitRate, type InsightReel } from './viralInsights'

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
})
