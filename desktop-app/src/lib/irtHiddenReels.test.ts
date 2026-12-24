import { describe, it, expect } from 'vitest'
import { parseHidden, mergeHidden, setHidden, hiddenCodes, sameHidden, HIDE_DAYS, HIDE_MAX } from './irtHiddenReels'

const now = Date.parse('2026-12-24T10:00:00Z'), DAY = 864e5

describe('Reels cachés de la vue Reels', () => {
  it('lit la ligne partagée et ignore ce qui est mal formé', () => {
    expect(parseHidden(null)).toEqual({})
    expect(parseHidden(['x'])).toEqual({})
    expect(parseHidden({
      DgAbC_12345: { at: 1000.4, on: true }, DgXyZ98765: { at: 2000, on: false, by: 'quelqu’un' },
      'pas un code !': { at: 5, on: true }, abc: { at: 5, on: true }, DgSansDate1: { on: true }, DgSansEtat1: { at: 5 }, DgZero00001: { at: 0, on: true }, DgNul000001: null,
    })).toEqual({ DgAbC_12345: { at: 1000, on: true }, DgXyZ98765: { at: 2000, on: false } })
  })

  it('cacher puis réafficher : une nouvelle liste, la même quand rien ne change', () => {
    const a = setHidden({}, 'DgAbC_12345', true, now)
    expect(a).toEqual({ DgAbC_12345: { at: now, on: true } })
    expect(setHidden(a, 'DgAbC_12345', true, now + 5)).toBe(a)          // déjà caché
    expect(setHidden({}, 'DgAbC_12345', false, now)).toEqual({})        // jamais caché : rien à réafficher
    expect(setHidden({}, 'trop court', true, now)).toEqual({})
    const b = setHidden(a, 'DgAbC_12345', false, now + 60_000)
    expect(b).toEqual({ DgAbC_12345: { at: now + 60_000, on: false } })
    expect([...hiddenCodes(a)]).toEqual(['DgAbC_12345'])
    expect(hiddenCodes(b).size).toBe(0)
    // horloge du PC en retard : la nouvelle note reste plus récente que l'ancienne
    expect(setHidden(a, 'DgAbC_12345', false, now - 9_000).DgAbC_12345).toEqual({ at: now + 1, on: false })
  })

  it('fusion : la note la plus récente gagne, dans les deux sens', () => {
    const cache = { DgAbC_12345: { at: now, on: true }, DgXyZ98765: { at: now, on: true } }
    const base = { DgAbC_12345: { at: now + 1000, on: false }, DgMno00001: { at: now - 5000, on: true } }
    const m = mergeHidden(base, cache, now + 2000)
    expect(m).toEqual({ DgAbC_12345: { at: now + 1000, on: false }, DgXyZ98765: { at: now, on: true }, DgMno00001: { at: now - 5000, on: true } })
    expect(mergeHidden(cache, base, now + 2000)).toEqual(m)
    // un Reel réaffiché sur un PC n'est pas recaché par un autre resté sur l'ancienne liste
    expect(hiddenCodes(m).has('DgAbC_12345')).toBe(false)
    // même heure exacte : « caché » gagne
    expect(mergeHidden({ DgAbC_12345: { at: now, on: false } }, { DgAbC_12345: { at: now, on: true } }, now).DgAbC_12345.on).toBe(true)
  })

  it('les notes de plus de 45 jours sont retirées, 3 000 au plus', () => {
    const old = { DgVieux0001: { at: now - (HIDE_DAYS + 1) * DAY, on: true }, DgRecent001: { at: now - 3 * DAY, on: true } }
    expect(Object.keys(mergeHidden(old, {}, now))).toEqual(['DgRecent001'])
    const many: Record<string, { at: number; on: boolean }> = {}
    for (let i = 0; i < HIDE_MAX + 50; i++) many[`DgCode${String(i).padStart(6, '0')}`] = { at: now - i * 1000, on: true }
    const kept = mergeHidden(many, {}, now)
    expect(Object.keys(kept).length).toBe(HIDE_MAX)
    expect(kept.DgCode000000).toBeTruthy()                               // les plus récentes sont gardées
    expect(kept[`DgCode${String(HIDE_MAX + 49).padStart(6, '0')}`]).toBeUndefined()
  })

  it('deux listes identiques se reconnaissent', () => {
    const a = { DgAbC_12345: { at: 5, on: true } }
    expect(sameHidden(a, { DgAbC_12345: { at: 5, on: true } })).toBe(true)
    expect(sameHidden(a, { DgAbC_12345: { at: 5, on: false } })).toBe(false)
    expect(sameHidden(a, {})).toBe(false)
    expect(sameHidden({}, {})).toBe(true)
  })
})
