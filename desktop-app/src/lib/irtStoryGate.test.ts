import { describe, it, expect } from 'vitest'
import { parseGate, mergeGate, bestReel, eligible, harvestGate, gateTargets, gateNote, gateNone, emptyGate, STORY_MIN_VIEWS, type StoryGate } from './irtStoryGate'

const gate = (o: Partial<StoryGate> = {}): StoryGate => ({ ...emptyGate(), on: true, at: 10, ...o })
const stat = (...views: number[]) => ({ recent: views.map((v, i) => ({ views: v, code: `c${i}` })) })

describe('Story CTA réservée aux comptes éligibles', () => {
  it('lit la ligne partagée et ignore ce qui est mal formé', () => {
    expect(parseGate(null)).toEqual({ on: false, min: STORY_MIN_VIEWS, at: 0, ok: {} })
    const g = parseGate({ on: true, min: '3000', at: 5, by: 'Moi', ok: { '@Lina.Rose': { at: 7, views: 4200.4, code: 'AbC' }, vide: null, sansdate: { views: 9000 } }, autre: 1 })
    expect(g).toEqual({ on: true, min: 3000, at: 5, by: 'Moi', ok: { 'lina.rose': { at: 7, views: 4200, code: 'AbC' } } })
    expect(parseGate({ on: 'oui', min: -4 }).on).toBe(false)
    expect(parseGate({ min: -4 }).min).toBe(STORY_MIN_VIEWS)
  })
  it('trouve le Reel le plus vu d’un compte', () => {
    expect(bestReel(null)).toBeNull()
    expect(bestReel({ recent: [] })).toBeNull()
    expect(bestReel(stat(150, 2400, 90))).toEqual({ views: 2400, code: 'c1' })
    expect(bestReel({ recent: [{ views: 100 }], top: { views: 5000, code: 'T' } })).toEqual({ views: 5000, code: 'T' })
    expect(bestReel({ viral48: [{ views: 7000, code: 'V' }] })).toEqual({ views: 7000, code: 'V' })
  })
  it('un compte est éligible avec un Reel au seuil, pas en dessous', () => {
    const g = gate()
    expect(eligible(g, '@a', stat(1999, 300))).toBe(false)
    expect(eligible(g, '@a', stat(2000))).toBe(true)
    expect(eligible(g, '@a', undefined)).toBe(false)
    expect(eligible(gate({ min: 500 }), '@a', stat(600))).toBe(true)
  })
  it('un compte déjà noté reste éligible à vie, même quand son Reel n’est plus dans ses stats', () => {
    const g = gate({ ok: { lina: { at: 1, views: 2300 } } })
    expect(eligible(g, '@Lina', stat(12, 4, 150))).toBe(true)
    expect(eligible(g, '@lina', undefined)).toBe(true)
    expect(eligible(gate({ min: 9000, ok: { lina: { at: 1, views: 2300 } } }), '@lina')).toBe(true)   // seuil remonté après coup
  })
  it('note les comptes devenus éligibles, sans toucher aux autres, et rend le même objet s’il n’y a rien de neuf', () => {
    const g = gate({ ok: { deja: { at: 3, views: 2500 } } })
    const h = harvestGate(g, { 'Kenza.fr1': stat(40, 3100), petit: stat(400), deja: stat(9000), vide: null }, 99)
    expect(h.ok).toEqual({ deja: { at: 3, views: 2500 }, 'kenza.fr1': { at: 99, views: 3100, code: 'c1' } })
    expect(harvestGate(h, { 'kenza.fr1': stat(8000), petit: stat(400) }, 120)).toBe(h)
    // noté même quand la règle est coupée : l'éligibilité est acquise le jour du Reel
    expect(Object.keys(harvestGate(gate({ on: false }), { a: stat(2000) }, 1).ok)).toEqual(['a'])
  })
  it('trie les comptes d’une Story : éligibles gardés, les autres laissés de côté, jailbreak jamais filtré', () => {
    const g = gate({ ok: { vieux: { at: 1, views: 2100 } } })
    const stats: Record<string, ReturnType<typeof stat>> = { neuf: stat(3000), faible: stat(120, 80) }
    expect(gateTargets(g, ['@vieux', '@neuf', '@faible', '@inconnu', '12', 'Default'], u => stats[u])).toEqual({ keep: ['@vieux', '@neuf', '12', 'Default'], held: ['@faible', '@inconnu'] })
  })
  it('règle coupée : tous les comptes sont gardés', () => {
    expect(gateTargets(gate({ on: false }), ['@a', '@b'], () => undefined)).toEqual({ keep: ['@a', '@b'], held: [] })
  })
  it('fusionne deux états : réglage le plus récent, comptes éligibles additionnés', () => {
    const a = gate({ on: true, min: 2000, at: 10, ok: { x: { at: 5, views: 2100, code: 'X1' }, y: { at: 6, views: 2500 } } })
    const b = gate({ on: false, min: 5000, at: 20, by: 'Bob', ok: { x: { at: 9, views: 4000, code: 'X2' }, z: { at: 7, views: 6000 } } })
    expect(mergeGate(a, b)).toEqual({ on: false, min: 5000, at: 20, by: 'Bob', ok: { x: { at: 5, views: 4000, code: 'X2' }, y: { at: 6, views: 2500 }, z: { at: 7, views: 6000 } } })
    expect(mergeGate(b, a).on).toBe(false)
    expect(Object.keys(mergeGate(a, emptyGate()).ok)).toEqual(['x', 'y'])
  })
  it('écrit les lignes du journal', () => {
    expect(gateNote(['@a', '@b'], 2000)).toBe('⏸ 2 compte(s) pas encore éligible(s) à la Story CTA (aucun Reel à 2 000 vues) : @a, @b')
    expect(gateNone(5, 2000)).toContain('aucun des 5 compte(s)')
  })
})
