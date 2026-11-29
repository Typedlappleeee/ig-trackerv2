import { describe, it, expect, vi } from 'vitest'
vi.mock('./iremotechVision', () => ({}))
vi.mock('./iremotech', () => ({}))
vi.mock('./studioTools', () => ({ SPOOF_DEVICES: [] }))
vi.mock('./pfpGenerator', () => ({}))
import { locToServer, locFromServer, planTotal } from './irtServerSession'
import { MARKET_CITIES } from './captionMarkets'

describe('session serveur : plan transportable en JSON', () => {
  it('le lieu (RegExp) survit à JSON aller-retour', () => {
    const loc = MARKET_CITIES.de.find(c => c.q.startsWith('Dusseldorf'))!
    const back = locFromServer(JSON.parse(JSON.stringify(locToServer(loc))))!
    expect(back.q).toBe(loc.q)
    expect(back.city.test('Düsseldorf,')).toBe(true)
    expect(back.region.test('Germany')).toBe(true)
    expect(back.first!.test('Dusseldorf')).toBe(true)
    expect(locToServer(null)).toBeNull()
  })
  it('total des posts', () => {
    expect(planTotal({ kind: 'reel', opts: { airplaneOn: true, gapMin: 3, gapScroll: true, parallel: true }, phones: [{ dev: 'a', name: 'A', jobs: [{ container: '@x', caption: '', vids: [] }, { container: '@x', caption: '', vids: [] }] }, { dev: 'b', name: 'B', jobs: [{ container: '@y', caption: '', vids: [] }] }] })).toBe(3)
  })
})

describe('session serveur : avancement par iPhone', async () => {
  vi.mock('./supabase', () => ({ supabase: {} }))
  const { phoneProgress } = await import('./irtServer')
  it('compte les réussites, échecs et comptes introuvables par iPhone', () => {
    const r = phoneProgress([
      '▶ Session « reel »…',
      '[STEVIE1] 🎯 Recalibrage',
      '[STEVIE1] \n📦 compte « @a » · v1',
      '[STEVIE1] ✅ « @a » publié',
      '[STEVIE1] ⚠ « @a » interrompu',
      '[STEVIE2] 🔎 compte « @b » introuvable sur cet iPhone → 2 post(s) ignoré(s)',
      '[STEVIE2] 🏁 iPhone terminé',
    ])
    expect(r).toEqual([
      { phone: 'STEVIE1', ok: 1, fail: 1, skipped: 0, last: '« @a » interrompu', finished: false },
      { phone: 'STEVIE2', ok: 0, fail: 0, skipped: 1, last: 'compte « @b » introuvable sur cet iPhone → 2 post(s) ignoré(s)', finished: true },
    ])
  })
})
