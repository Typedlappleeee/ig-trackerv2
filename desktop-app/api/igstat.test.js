import { describe, it, expect } from 'vitest'
import { buildStat, fromTrendlytic, hikerVerdict } from './_igstat.js'

const NOW = Date.UTC(2026, 11, 7, 12, 0, 0)
const h = n => Math.round((NOW - n * 3600_000) / 1000)   // il y a n heures, en secondes (format Trendlytic)

describe('stats Instagram : même calcul pour les deux API', () => {
  it('Trendlytic → stats (Reels 24 h, viraux 48 h, meilleur Reel, Story avec lien, miniatures récentes)', () => {
    const reels = { username: 'modele.demo', follower_count: 1200, following_count: 80, media_count: 40, count: 3, reels: [
      { shortcode: 'AAA1', taken_at: h(5), views: 8000, likes: 300, comments: 12, thumbnail_url: 'https://x.cdninstagram.com/a.jpg?efg=zz&stp=1' },
      { shortcode: 'BBB2', taken_at: h(30), views: 2500, likes: 90, comments: 3, thumbnail_url: 'https://x.cdninstagram.com/b.jpg' },
      { shortcode: 'CCC3', taken_at: h(200), views: 400, likes: 10, comments: 0, thumbnail_url: 'https://x.cdninstagram.com/c.jpg' },
    ] }
    const stories = { username: 'modele.demo', count: 2, cta_count: 1, stories: [{ taken_at: h(3), is_cta: false }, { taken_at: h(1), is_cta: true }] }
    const s = fromTrendlytic('modele.demo', reels, stories, NOW)
    expect(s).toMatchObject({ username: 'modele.demo', followers: 1200, following: 80, media: 40, reels24: 1, views24: 8000, story: true, storyLink: true, private: false })
    expect(s.viral48.map(r => r.code)).toEqual(['AAA1'])
    expect(s.topReel.code).toBe('AAA1')
    expect(s.storyAt).toBe(h(1) * 1000)
    expect(s.recent.map(r => r.code)).toEqual(['AAA1', 'BBB2', 'CCC3'])
    expect(s.recent[0].thumb).toBe('https://x.cdninstagram.com/a.jpg?stp=1')   // raccourci, < 72 h
    expect(s.recent[2].thumb).toBeUndefined()                                   // vieux et sous 10 000 vues
  })
  it('compte introuvable, privé, sans Story', () => {
    expect(fromTrendlytic('x', { missing: true }, null, NOW)).toEqual({ username: 'x', missing: true, at: new Date(NOW).toISOString() })
    expect(fromTrendlytic('x', { private: true }, null, NOW)).toMatchObject({ private: true, story: false, reels24: 0, recent: [] })
    const s = fromTrendlytic('x', { reels: [] }, { count: 0, cta_count: 0, stories: [] }, NOW)
    expect(s).toMatchObject({ story: false, storyLink: false, storyAt: null, topReel: null })
  })
  it('buildStat : une Story sans lien n’est pas une Story CTA', () => {
    const s = buildStat('y', { followers: 5 }, [], { count: 1, link: false, lastAt: 10 }, NOW)
    expect(s).toMatchObject({ story: true, storyLink: false, storyAt: 10, followers: 5 })
  })
})

describe('réponse de HikerAPI : un refus n’est jamais un compte introuvable', () => {
  it('seul le 404 veut dire « ça n’existe pas »', () => {
    expect(hikerVerdict(200)).toBe('ok')
    expect(hikerVerdict(404)).toBe('none')
  })
  it('solde épuisé ou clé refusée : le fournisseur nous refuse', () => {
    expect(hikerVerdict(402)).toBe('credit')   // « Insufficient HikerAPI balance »
    expect(hikerVerdict(401)).toBe('credit')
    expect(hikerVerdict(403)).toBe('credit')
  })
  it('limite de débit et panne : à retenter ; le reste : pas de réponse fiable', () => {
    expect(hikerVerdict(429)).toBe('retry')
    expect(hikerVerdict(503)).toBe('retry')
    expect(hikerVerdict(422)).toBe('fail')
    expect(hikerVerdict(400)).toBe('fail')
  })
})
