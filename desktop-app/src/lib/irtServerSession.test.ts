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

describe('page Serveur : charge, relance des ratés, chiffres', async () => {
  const { parseWorker, failedJobs, retryPlan, runStats } = await import('./irtServer')
  it('charge du serveur : ancien format (« 3 ») et nouveau (JSON)', () => {
    const now = Date.parse('2026-11-29T12:00:00Z')
    expect(parseWorker({ id: 'a', last_seen: '2026-11-29T11:59:30Z', version: '3', active_runs: 1 }, now)).toMatchObject({ online: true, v: '3', cpu: null, active: 1 })
    expect(parseWorker({ id: 'b', last_seen: '2026-11-29T11:00:00Z', version: '{"v":"4","cpu":37,"mem":58,"cores":4,"ramGb":7.8,"max":2,"os":"win32"}' }, now)).toMatchObject({ online: false, v: '4', cpu: 37, mem: 58, cores: 4, max: 2, os: 'win32' })
  })
  it('relance : seulement les tâches ratées dont le bouton de publication n’a pas été touché', () => {
    const results = [{ d: 'd1', n: '@a', ok: true, j: 0 }, { d: 'd1', n: '@a', ok: false, j: 1 }, { d: 'd1', n: '@b', ok: false, j: 2, t: true }, { d: 'd2', n: '@c', ok: false, j: 0 }]
    expect(failedJobs(results).retry.map(r => r.n)).toEqual(['@a', '@c'])
    expect(failedJobs(results).check.map(r => r.n)).toEqual(['@b'])
    const job = (c: string) => ({ container: c, vids: [], caption: '' })
    const plan = { kind: 'reel' as const, opts: { airplaneOn: true, gapMin: 3, gapScroll: true, parallel: true }, phones: [{ dev: 'd1', name: 'A', jobs: [job('@a'), job('@a'), job('@b')] }, { dev: 'd2', name: 'B', jobs: [job('@c')] }, { dev: 'd3', name: 'C', jobs: [job('@z')] }] }
    const again = retryPlan(plan, results)!
    expect(again.phones.map(p => `${p.dev}:${p.jobs.length}`)).toEqual(['d1:1', 'd2:1'])
    expect(retryPlan(plan, [{ d: 'd1', n: '@a', ok: true, j: 0 }])).toBeNull()
  })
  it('chiffres des dernières 24 h', () => {
    const now = Date.now(), iso = (h: number) => new Date(now - h * 3600e3).toISOString()
    const run = (status: string, h: number, done: number, ok: number) => ({ id: status + h, title: null, status, cancel_requested: false, progress: { total: done, done, ok }, error: null, created_by_name: null, created_at: iso(h), started_at: null, finished_at: null, worker_id: null }) as never
    expect(runStats([run('done', 2, 10, 9), run('running', 1, 4, 3), run('scheduled', 0, 0, 0), run('done', 40, 50, 50)], now - 864e5)).toEqual({ sessions: 3, done: 14, ok: 12, rate: 12 / 14, running: 1, waiting: 1 })
  })
})

describe('alerte « iPhone en panne » d’une session', async () => {
  const { phoneAlerts } = await import('./irtServer')
  it('un iPhone hors ligne ou verrouillé = une alerte, une seule par iPhone ; un échec ordinaire n’en fait pas', () => {
    const results = [
      { d: 'd4', p: 'SEDRA4', n: '@a', ok: false, e: 'iPhone injoignable (hors ligne chez iRemoTech)' },
      { d: 'd4', p: 'SEDRA4', n: '@b', ok: false, e: 'iPhone injoignable (hors ligne chez iRemoTech)' },
      { d: 'd7', p: 'SEDRA7', n: '@c', ok: false, e: 'iPhone verrouillé (à déverrouiller à la main)' },
      { d: 'd1', p: 'SEDRA1', n: '@d', ok: false, e: 'compte non atteint' },
      { d: 'd2', p: 'SEDRA2', n: '@e', ok: true },
    ]
    expect(phoneAlerts(results)).toEqual([
      { phone: 'SEDRA4', why: 'iPhone injoignable (hors ligne chez iRemoTech)' },
      { phone: 'SEDRA7', why: 'iPhone verrouillé (à déverrouiller à la main)' },
    ])
    expect(phoneAlerts(undefined)).toEqual([])
  })
})
