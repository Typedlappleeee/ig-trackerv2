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
  it('posts prévus d’une session : une ligne par post, avec son résultat quand il est connu', async () => {
    const { planRows, filterPlanRows } = await import('./irtServer')
    const vid = (t: string) => ({ id: t, title: t, filename: 'x.mp4', storage_path: `u/${t}.mp4`, file_url: null })
    const loc = { q: 'Paris', label: 'Paris, France', city: 'paris', region: 'france' }
    const plan = { kind: 'reel' as const, opts: { airplaneOn: true, gapMin: 3, gapScroll: true, parallel: true }, phones: [
      { dev: 'd1', name: 'TEL1', jobs: [{ container: '@a', vids: [vid('Reel 1 · copie 2')], caption: 'bonjour #fyp', location: loc }, { container: '@b', vids: [vid('Reel 2')], caption: 'salut' }, { container: '@c', vids: [vid('Reel 3')], caption: '' }, { container: '@gone', vids: [vid('Reel 4')], caption: '' }] },
      { dev: 'd2', name: 'TEL2', jobs: [{ container: '@d', vids: [vid('Photo 1'), vid('Photo 2')], caption: 'x', link: 'mon-lien.com/d' }] },
      { dev: '__status__', name: 'statuts', step: 'status' as const, jobs: [{ container: '', vids: [], caption: '' }] },
    ] }
    // session pas encore lancée : tout est « à faire », la tâche finale d'un scan n'est pas un post
    const before = planRows(plan, { total: 5 })
    expect(before.map(r => `${r.phone}/${r.j}/${r.account}/${r.state}`)).toEqual(['TEL1/0/@a/todo', 'TEL1/1/@b/todo', 'TEL1/2/@c/todo', 'TEL1/3/@gone/todo', 'TEL2/0/@d/todo'])
    expect(before[0]).toMatchObject({ caption: 'bonjour #fyp', location: 'Paris, France', link: null, media: [{ title: 'Reel 1 · copie 2', path: 'u/Reel 1 · copie 2.mp4' }] })
    expect(before[4]).toMatchObject({ link: 'mon-lien.com/d', location: null }); expect(before[4].media.length).toBe(2)
    // session lancée : résultats retrouvés par iPhone + numéro de tâche ; compte introuvable = ignoré, pas raté
    const after = planRows(plan, { results: [{ d: 'd1', n: '@a', ok: true, j: 0 }, { d: 'd1', n: '@b', ok: false, j: 1, e: 'galerie vide' }, { d: 'd1', n: '@c', ok: false, j: 2, t: true, e: 'Share touché' }], skipped: [{ p: 'TEL1', n: '@GONE', c: 1 }] })
    expect(after.map(r => r.state)).toEqual(['ok', 'fail', 'check', 'skipped', 'todo'])
    expect(after[1].error).toBe('galerie vide'); expect(after[0].error).toBeNull()
    // un résultat d'un AUTRE iPhone au même numéro de tâche ne se mélange pas
    expect(planRows(plan, { results: [{ d: 'd2', n: '@d', ok: true, j: 0 }] }).map(r => r.state)).toEqual(['todo', 'todo', 'todo', 'todo', 'ok'])
    // recherche : compte, iPhone, titre du média, description, lien
    expect(filterPlanRows(before, 'tel2').map(r => r.account)).toEqual(['@d'])
    expect(filterPlanRows(before, 'copie 2').map(r => r.account)).toEqual(['@a'])
    expect(filterPlanRows(before, 'MON-LIEN').map(r => r.account)).toEqual(['@d'])
    expect(filterPlanRows(before, '  ').length).toBe(5)
    expect(planRows(null).length).toBe(0)
  })
  it('reprise d’une session interrompue : jamais un post réussi ni touché, jamais le post en cours à la coupure', async () => {
    const { resumePlan, startedPhones } = await import('./irtServer')
    const job = (c: string) => ({ container: c, vids: [], caption: '' })
    const plan = { kind: 'reel' as const, opts: { airplaneOn: true, gapMin: 3, gapScroll: true, parallel: true }, phones: [
      { dev: 'd1', name: 'A', jobs: [job('@a1'), job('@a2'), job('@a3'), job('@a4'), job('@a5')] },   // a commencé : 0 ok, 1 raté, 2 touché, 3 en cours
      { dev: 'd2', name: 'B', jobs: [job('@b1'), job('@b2')] },                                        // a commencé, rien de fini : b1 en cours
      { dev: 'd3', name: 'C', jobs: [job('@c1'), job('@c2')] },                                        // jamais commencé : tout relancé
    ] }
    const results = [{ d: 'd1', n: '@a1', ok: true, j: 0 }, { d: 'd1', n: '@a2', ok: false, j: 1 }, { d: 'd1', n: '@a3', ok: false, j: 2, t: true }]
    const started = startedPhones(plan, ['▶ Session « reel »', '[A] 📦 compte « @a4 »', '[B] 🎯 Recalibrage', '[AB] autre iPhone'])
    expect([...started].sort()).toEqual(['d1', 'd2'])
    const { plan: again, check } = resumePlan(plan, results, started)
    expect(again!.phones.map(p => `${p.dev}:${p.jobs.map(j => j.container).join(',')}`)).toEqual(['d1:@a2,@a5', 'd2:@b2', 'd3:@c1,@c2'])
    expect(check).toEqual([{ dev: 'd1', phone: 'A', container: '@a4' }, { dev: 'd2', phone: 'B', container: '@b1' }])
    expect(resumePlan(plan, [...results, { d: 'd1', n: '@a2', ok: true, j: 1 }, { d: 'd1', n: '@a4', ok: true, j: 3 }, { d: 'd1', n: '@a5', ok: true, j: 4 }], new Set(['d1'])).plan!.phones.map(p => p.dev)).toEqual(['d2', 'd3'])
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

describe('page Serveur : planning du jour et causes des échecs', async () => {
  const { dayPlan, failureCauses } = await import('./irtServer')
  type Run = import('./irtServer').ServerRun
  const day = new Date(2026, 10, 30).getTime(), at = (h: number, m = 0) => day + h * 3600_000 + m * 60_000
  const iso = (t: number) => new Date(t).toISOString()
  const run = (id: string, status: Run['status'], over: Partial<Run> = {}): Run => ({ id, kind: 'reel', title: `Session ${id}`, status, cancel_requested: false, progress: {}, error: null, created_by_name: null, created_at: iso(at(1)), started_at: null, finished_at: null, worker_id: null, ...over })
  const now = at(15)
  it('barres pour ce qui a tourné ou tourne, points pour ce qui attend, routines à venir seulement', () => {
    const runs = [
      run('a', 'done', { started_at: iso(at(10)), finished_at: iso(at(11, 30)), progress: { done: 12, ok: 11 } }),
      run('b', 'failed', { started_at: iso(at(11)), finished_at: iso(at(11, 20)) }),
      run('c', 'running', { started_at: iso(at(14, 40)) }),
      run('d', 'scheduled', { progress: { runAt: iso(at(18)) } }),
      run('e', 'scheduled', { progress: { runAt: iso(at(30)) } }),                  // demain : hors du planning
      run('f', 'done', { started_at: iso(at(-5)), finished_at: iso(at(-4)) }),      // hier : hors du planning
      run('g', 'queued'),
    ]
    const routine = { id: 'r1', state: { enabled: true }, def: { routine: true as const, kind: 'reel' as const, phones: [], times: ['14:00', '19:30'], days: [], tz: 'UTC', opts: { airplaneOn: false, gapMin: 1, gapScroll: false, parallel: false } } }
    const paused = { ...routine, id: 'r2', state: { enabled: false } }
    // prochains passages : 19:30 aujourd'hui, puis demain (ignoré)
    const next = (_d: unknown, from: number) => from < at(19, 30) ? at(19, 30) : at(38)
    const plan = dayPlan(runs, [routine, paused], now, day, next)
    expect(plan.map(i => `${i.key.split('@')[0]}:${i.kind}`)).toEqual(['a:done', 'b:failed', 'c:running', 'g:queued', 'd:scheduled', 'r1:routine'])
    const byKey = Object.fromEntries(plan.map(i => [i.key.split('@')[0], i]))
    expect(byKey.c.end).toBe(now)                                                  // en cours : jusqu'à maintenant
    expect(byKey.a).toMatchObject({ ok: 11, done: 12, lane: 0 })
    expect(byKey.b.lane).toBe(1)                                                   // chevauche « a » → ligne suivante
    expect(byKey.d.start).toBe(at(18)); expect(byKey.r1.start).toBe(at(19, 30))
  })
  it('causes des échecs des dernières 24 h : la plus fréquente d’abord, comptes d’exemple sans doublon', () => {
    const res = (n: string, e?: string, ok = false, p = 'SEDRA1') => ({ d: 'x', p, n, ok, ...(e ? { e } : {}) })
    const runs = [
      run('a', 'done', { started_at: iso(at(10)), progress: { results: [res('@a', 'iPhone injoignable (hors ligne chez iRemoTech)', false, 'SEDRA4'), res('@b', 'iPhone injoignable (hors ligne chez iRemoTech)', false, 'SEDRA4'), res('@c', 'compte non atteint'), res('@ok', undefined, true)] } }),
      run('b', 'done', { started_at: iso(at(12)), progress: { results: [res('@a', 'IPHONE INJOIGNABLE (hors ligne chez iRemoTech)', false, 'SEDRA4'), res('@d')] } }),
      run('old', 'done', { started_at: iso(at(-30)), progress: { results: [res('@z', 'vieux')] } }),
    ]
    const c = failureCauses(runs, now - 864e5)
    expect(c.map(x => [x.reason, x.n])).toEqual([['iPhone injoignable (hors ligne chez iRemoTech)', 3], ['compte non atteint', 1], ['raison non précisée', 1]])
    expect(c[0].sample).toEqual([{ n: '@a', p: 'SEDRA4' }, { n: '@b', p: 'SEDRA4' }])
    expect(failureCauses([], 0)).toEqual([])
  })
})

describe('session serveur : posts ignorés (compte prévu introuvable sur l’iPhone)', async () => {
  vi.mock('./supabase', () => ({ supabase: {} }))
  const { plannedOf, ignoredOf, listDrift, phoneCounts } = await import('./irtServer')
  it('nombre prévu : gardé par le serveur, sinon relu à la fin du titre', () => {
    expect(plannedOf({ title: '🎬 Reels · 10 iPhone(s) · 250 post(s)', progress: {} })).toBe(250)
    expect(plannedOf({ title: '↻ Reprise · Story CTA · 2 iPhone(s) · 8 compte(s)', progress: {} })).toBe(8)
    expect(plannedOf({ title: 'Reels · 10 iPhone(s) · 250 post(s)', progress: { planned: 120 } })).toBe(120)
    expect(plannedOf({ title: 'Session', progress: {} })).toBeNull()
  })
  it('« 250 post(s) » au titre et « 165/165 » au compteur = 85 ignorés', () => {
    const run = { title: 'Reels · 10 iPhone(s) · 250 post(s)', status: 'done' as const, progress: { total: 165, done: 165, ok: 165 } }
    expect(ignoredOf(run)).toBe(85)
    expect(ignoredOf({ ...run, progress: { total: 250, done: 10, ok: 10 } })).toBe(0)
    expect(ignoredOf({ ...run, status: 'scheduled' as const })).toBe(0)            // pas commencée : rien d'ignoré
    expect(ignoredOf({ ...run, title: 'Session' })).toBe(0)                         // nombre prévu inconnu : on ne dit rien
  })
  it('écart avec les iPhones lu dans le journal : comptes introuvables et comptes présents sans rien de prévu', () => {
    const d = listDrift([
      '[P9] \n📦 compte « @sora » · v1',
      '[P9] ✅ « @sora » publié',
      '[P9] \n📦 compte « @ginna » · v2',
      '[P9] ❌ @ginna n’est pas dans la liste des comptes de cet iPhone (lu : @sora, @Elly, @kendra)',
      '[P9]    → compte déconnecté de cet iPhone (ou banni) : reconnecte-le dans Instagram',
      '[P9] 🔎 compte « @ginna » introuvable sur cet iPhone → 5 post(s) ignoré(s), pas compté(s) comme échec',
      '[P9] \n📦 compte « @kendra » · v3',
      '[P2] \n📦 compte « @ok » · v4',
      '[P2] ✅ « @ok » publié',
      '[P3] 🔎 compte « @seul » introuvable sur cet iPhone → ignoré, pas compté comme échec',
    ])
    expect(d).toEqual([
      { phone: 'P9', missing: [{ n: '@ginna', c: 5 }], extra: ['@Elly'] },           // @kendra avait un post prévu, @sora aussi
      { phone: 'P3', missing: [{ n: '@seul', c: 1 }], extra: [] },
    ])
    expect(listDrift(['[P2] ✅ « @ok » publié'])).toEqual([])
  })
  it('réussis / ratés par iPhone d’après les résultats par tâche', () => {
    const c = phoneCounts([{ d: 'd1', p: 'P1', n: '@a', ok: true }, { d: 'd1', p: 'P1', n: '@a', ok: false }, { d: 'd2', n: '@b', ok: true }])
    expect(c.get('P1')).toEqual({ ok: 1, fail: 1 }); expect(c.get('d2')).toEqual({ ok: 1, fail: 0 }); expect(phoneCounts(undefined).size).toBe(0)
  })
})
