// Sessions serveur : Story CTA, carrousel, setup et warm-up (moteur de vision remplacé par des faux) — on vérifie
// l'enchaînement et ce qui est remonté au serveur (compteurs, corbeille, résultats, réglages d'équipe).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls: string[] = []
const state = { phone: 'ok' as 'ok' | 'offline' | 'locked', open: true, notInList: false, post: true, publishTapped: false, setup: { pfp: true as boolean | null, bio: true as boolean | null }, warm: true, pro: 'done' as 'done' | 'already' | 'fail' }
const gone = new Set<string>(); let seenOnPhone: string[] = []
vi.stubGlobal('localStorage', { getItem: () => '1', setItem: () => undefined, removeItem: () => undefined })
const scan = { status: 'completed', accounts: ['a', 'new1'] as string[], recent: false, statsFor: [] as string[],
  // statut Instagram : jobs déjà dans l'historique d'iRemoTech, et réponse de la lecture de chaque compte
  history: [] as unknown[], statusFor: [] as string[], statusRes: {} as Record<string, unknown>, failure: null as { reason: string } | null }
const STATE = { monetization: 'green', what_cant_be_recommended: 'green' }
const statusJob = (account: string, state: Record<string, string>, at = new Date().toISOString(), o: Record<string, unknown> = {}) => ({ job_id: `s-${account}`, type: 'account_status', account, status: 'completed', created_at: at, finished_at: at, result: { account_state: state }, failure: null, ...o })
vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('./iremotech', () => ({
  uploadMedia: vi.fn(async () => { calls.push('upload'); return true }), lastUploadError: () => null,
  scanAccountsAndWait: async () => { calls.push('scan'); return scan.recent ? { job: null, recent: true } : { job: { job_id: 'j', type: 'list_accounts', status: scan.status, created_at: '2026-11-30T05:30:00Z', finished_at: '2026-11-30T05:31:00Z', result: { accounts: scan.accounts }, failure: scan.failure } } },
  listJobs: async () => [{ job_id: 'old', type: 'list_accounts', status: 'completed', created_at: '2026-11-30T05:00:00Z', finished_at: '2026-11-30T05:01:00Z', result: { accounts: scan.accounts } }, ...scan.history],
  accountStatusAndWait: async (_k: string, _d: string, u: string) => { calls.push(`status:${u}`); scan.statusFor.push(u); const v = scan.statusRes[u]; return (Array.isArray(v) ? v.shift() : v) ?? { job: statusJob(u, STATE) } },
}))
vi.mock('./irtStats', () => ({ fetchIgStats: async (_k: string, us: string[], onBatch?: (b: Record<string, unknown>) => void) => { scan.statsFor = us; const b = Object.fromEntries(us.map(u => [u, { username: u, at: '2026-11-30T05:32:00Z' }])); onBatch?.(b); return b } }))
vi.mock('./pfpGenerator', () => ({ generatePfp: async () => ({ bytes: new Uint8Array([1, 2, 3]) }) }))
vi.mock('./studioTools', () => ({ runImageSpoof: async (b: Uint8Array) => b, SPOOF_DEVICES: [{ k: 'iphone15' }] }))
vi.mock('./iremotechVision', () => ({
  recalibrateTouch: async () => { calls.push('recalibrate') }, disableAutoCorrect: async () => true, touchBroken: async () => false, phoneState: async () => state.phone,
  forceCloseForegroundApp: async () => { calls.push('close') }, airplaneReset: async () => { calls.push('airplane'); return true },
  warmupEditsByVision: async () => undefined,
  openTargetByVision: async (_k: string, _d: string, c: string) => { calls.push(`open ${c}`); state.notInList = gone.has(c); return state.notInList ? false : state.open },
  lastSeenOnPhone: () => seenOnPhone, linkNotAllowed: () => false, LINK_NOT_ALLOWED_MSG: 'lien refusé',
  warmupByVision: async () => { calls.push('warmup'); return { ok: state.warm, reels: 3, likes: 0, comments: 0 } },
  postReelByVision: async (_k: string, _d: string, o: { trial?: boolean }) => { calls.push(o.trial ? 'reel trial' : 'reel'); return state.post },
  postStoryByVision: async (_k: string, _d: string, o: { link?: string }) => { calls.push(`story ${o.link}`); return state.post },
  postCarouselByVision: async (_k: string, _d: string, o: { count: number; music?: boolean }) => { calls.push(`carousel ${o.count} ${o.music}`); return state.post },
  setupProfileByVision: async (_k: string, _d: string, o: { pfp?: boolean; bio?: string }) => { calls.push(`setup ${o.pfp} ${o.bio ?? ''}`); return { ...state.setup } },
  switchToProByVision: async () => { calls.push('pro'); return state.pro },
  claudeCleanup: async () => false, resetPublishFlag: () => undefined, publishTapped: () => state.publishTapped, targetNotInList: () => state.notInList,
}))
const { runServerPhone, planTitle, statusGate } = await import('./irtServerSession')
type Opts = import('./irtServerSession').ServerOpts

const vid = (id: string, title: string) => ({ id, title, filename: `${title}.jpg`, storage_path: `p/${id}.jpg`, file_url: null })
const base: Opts = { airplaneOn: false, gapMin: 1, gapScroll: false, parallel: false }
function hooks() {
  const out = { ticks: [] as boolean[], skips: 0, trash: [] as string[], recs: [] as string[], story: [] as string[], posted: [] as string[], bytes: 0, bumped: [] as string[] }
  return { out, h: {
    log: () => undefined, shouldStop: () => false, mediaUrl: async () => 'https://x/y.jpg',
    bumpUsed: (id: string) => { out.bumped.push(id) }, tick: (ok: boolean) => { out.ticks.push(ok) }, skip: () => { out.skips++ },
    trash: (id: string) => { out.trash.push(id) }, rec: (_d: string, _p: string, n: string, ok: boolean) => { out.recs.push(`${n}:${ok}`) },
    teamStory: (d: string, c: string) => { out.story.push(`${d}::${c}`) }, teamPosted: (d: string, c: string, b: string[]) => { out.posted.push(`${d}::${c}=${b.join(',')}`) },
    uploadBytes: async () => { out.bytes++; return true },
  } }
}
beforeEach(() => { gone.clear(); seenOnPhone = []; calls.length = 0; Object.assign(state, { phone: 'ok', open: true, notInList: false, post: true, publishTapped: false, setup: { pfp: true, bio: true }, warm: true, pro: 'done' }) })
vi.stubGlobal('fetch', vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(4) })))

describe('sessions serveur', () => {
  it('compte prévu ABSENT de l’iPhone (liste périmée) : posté sur un compte de l’iPhone sans rien de prévu, lien automatique repris', async () => {
    vi.useFakeTimers()
    const { out, h } = hooks()
    gone.add('@old1'); gone.add('@old2'); seenOnPhone = ['a', 'new1', 'new2']
    const jobs = [
      { container: '@old1', vids: [vid('1', 'p · copie 1')], caption: '', link: 'links.example.com/old1' },
      { container: '@a', vids: [vid('2', 'p · copie 2')], caption: '', link: 'links.example.com/a' },
      { container: '@old2', vids: [vid('3', 'p · copie 3')], caption: '', link: 'https://bio.site/promo' },   // lien écrit à la main
    ]
    const p = runServerPhone('k', { dev: 'd1', name: 'STEVIE1', jobs }, base, h, 'story')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls.filter(c => c.startsWith('story '))).toEqual(['story links.example.com/new1', 'story links.example.com/a'])
    expect(out.recs).toEqual(['@new1:true', '@a:true'])
    expect(out.skips).toBe(1)   // @old2 : lien à la main → ignoré comme avant
  })

  it('Story CTA : un original n’est jamais publié ni supprimé, même avec l’option corbeille', async () => {
    vi.useFakeTimers()
    const { out, h } = hooks()
    calls.length = 0
    const p = runServerPhone('k', { dev: 'd1', name: 'STEVIE1', jobs: [{ container: '@a', vids: [vid('9', 'photo')], caption: 'txt', link: 'https://l.ink/a' }] }, { ...base, storyUnique: true, trash: true }, h, 'story')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls.some(c => c.startsWith('story'))).toBe(false)
    expect(out.trash).toEqual([]); expect(out.story).toEqual([]); expect(out.skips).toBe(1)
  })
  it('Story CTA : mode avion toujours, lien du compte, copie spoofée consommée, date gardée pour l’équipe', async () => {
    vi.useFakeTimers()
    const { out, h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'STEVIE1', jobs: [{ container: '@a', vids: [vid('1', 'photo · copie 2')], caption: 'txt', link: 'https://l.ink/a' }] }, { ...base, storyUnique: true }, h, 'story')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls).toContain('airplane')
    expect(calls).toContain('story https://l.ink/a')
    expect(out.bytes).toBe(1)                       // photo aux métadonnées uniques envoyée en octets
    expect(out.trash).toEqual(['1'])                // copie consommée même sans l'option corbeille
    expect(out.story).toEqual(['d1::@a'])
    expect(out.ticks).toEqual([true]); expect(out.recs).toEqual(['@a:true'])
  })
  it('carrousel : photos dans l’ordre inverse, musique, corbeille seulement si l’option est cochée', async () => {
    vi.useFakeTimers()
    const { out, h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@a', vids: [vid('1', 'kenz 1'), vid('2', 'kenz 2')], caption: 'c' }] }, { ...base, carMusic: true, trash: true }, h, 'carousel')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls.filter(c => c === 'upload')).toHaveLength(2)
    expect(calls).toContain('carousel 2 true')
    expect(out.trash).toEqual(['1', '2'])
    expect(out.posted).toEqual(['d1::@a=kenz 1,kenz 2'])
  })
  it('compte absent de la liste, aucun compte libre sur l’iPhone : retiré du total, pas un échec', async () => {
    vi.useFakeTimers()
    gone.add('@x')   // liste lue vide : aucun remplaçant possible
    const { out, h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@x', vids: [vid('1', 'v')], caption: '' }, { container: '@x', vids: [vid('2', 'w')], caption: '' }] }, base, h, 'reel')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(out.skips).toBe(2); expect(out.ticks).toEqual([]); expect(out.recs).toEqual([])
  })
  it('setup : photo générée envoyée, bio du plan, résultat par compte', async () => {
    vi.useFakeTimers()
    state.setup = { pfp: true, bio: false }
    const { out, h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@a', vids: [], caption: '', bio: 'ma bio' }] }, { ...base, setupPfp: true }, h, 'setup')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(out.bytes).toBe(1)
    expect(calls).toContain('setup true ma bio')
    expect(out.ticks).toEqual([false]); expect(out.recs).toEqual(['@a:false'])
  })
  it('setup « compte professionnel » : compte passé (ou déjà pro) marqué pour l’équipe ; bascule ratée = setup raté, rien de marqué', async () => {
    vi.useFakeTimers()
    const marked: string[] = []
    const go = async () => {
      const { out, h } = hooks()
      const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@a', vids: [], caption: '', bio: null }] }, { ...base, setupPfp: false, setupPro: true }, { ...h, pro: (c: string) => { marked.push(c) } }, 'setup')
      await vi.runAllTimersAsync(); await p
      return out
    }
    let out = await go()
    expect(calls).toContain('pro'); expect(marked).toEqual(['@a']); expect(out.ticks).toEqual([true])
    state.pro = 'already'; out = await go()
    expect(marked).toEqual(['@a', '@a']); expect(out.ticks).toEqual([true])
    state.pro = 'fail'; out = await go()
    expect(marked.length).toBe(2); expect(out.ticks).toEqual([false]); expect(out.recs).toEqual(['@a:false'])
    vi.useRealTimers()
  })
  it('« passer en pro » seul (ni photo ni bio) : la page « Edit profile » n’est jamais ouverte', async () => {
    vi.useFakeTimers()
    const { out, h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@a', vids: [], caption: '', bio: null }] }, { ...base, setupPfp: false, setupPro: true }, h, 'setup')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls.some(c => c.startsWith('setup '))).toBe(false); expect(calls).toContain('pro'); expect(out.ticks).toEqual([true])
  })
  it('Reel d’essai avec « passer en pro avant » : le compte passe en pro UNE fois, puis ses Reels partent en Trial', async () => {
    vi.useFakeTimers()
    const marked: string[] = []
    const { out, h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@x', vids: [vid('1', 'v')], caption: '' }, { container: '@x', vids: [vid('2', 'w')], caption: '' }] },
      { ...base, trial: true, proFirst: true }, { ...h, pro: (c: string) => { marked.push(c) } }, 'reel')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls.filter(c => c === 'pro').length).toBe(1); expect(marked).toEqual(['@x'])
    expect(calls.filter(c => c === 'reel trial').length).toBe(2); expect(out.ticks).toEqual([true, true])
    expect(calls.indexOf('pro')).toBeLessThan(calls.indexOf('reel trial'))
  })
  it('passage en pro raté : aucun Reel n’est publié sur ce compte (ni en Trial ni en normal), ses posts sont comptés ratés', async () => {
    vi.useFakeTimers()
    state.pro = 'fail'
    const errs: string[] = []
    const { out, h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@x', vids: [vid('1', 'v')], caption: '' }, { container: '@x', vids: [vid('2', 'w')], caption: '' }, { container: '@y', vids: [vid('3', 'z')], caption: '' }] },
      { ...base, trial: true, proFirst: true }, { ...h, rec: (_d: string, _p: string, n: string, ok: boolean, e?: string) => { if (!ok) errs.push(`${n}:${e}`) } }, 'reel')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls.some(c => c.startsWith('reel'))).toBe(false)
    expect(out.ticks).toEqual([false, false, false])
    expect(errs.filter(e => e.startsWith('@x:compte non professionnel')).length).toBe(2)
  })
  it('Reel d’essai SANS « passer en pro avant », ou Reel normal : le type du compte n’est jamais touché', async () => {
    vi.useFakeTimers()
    for (const o of [{ ...base, trial: true }, { ...base, proFirst: true }]) {
      const { h } = hooks()
      const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@x', vids: [vid('1', 'v')], caption: '' }] }, o, h, 'reel')
      await vi.runAllTimersAsync(); await p
    }
    vi.useRealTimers()
    expect(calls).not.toContain('pro')
  })
  it('setup sans la case « compte professionnel » : le type du compte n’est jamais touché', async () => {
    vi.useFakeTimers()
    const { h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@a', vids: [], caption: '', bio: 'ma bio' }] }, { ...base, setupPfp: true }, h, 'setup')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls).not.toContain('pro')
  })
  it('warm-up : un scroll par compte', async () => {
    vi.useFakeTimers()
    const { out, h } = hooks()
    const p = runServerPhone('k', { dev: 'd1', name: 'S', jobs: [{ container: '@a', vids: [], caption: '' }, { container: '@b', vids: [], caption: '' }] }, { ...base, airplaneOn: true, warmup: { minMs: 1, maxMs: 2, likeRate: 0, commentRate: 0 } }, h, 'warmup')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(calls.filter(c => c === 'warmup')).toHaveLength(2)
    expect(calls.filter(c => c === 'airplane')).toHaveLength(2)
    expect(out.ticks).toEqual([true, true])
  })
  it('titre de session', () => {
    expect(planTitle({ kind: 'story', opts: base, phones: [{ dev: 'd', name: 'S', jobs: [{ container: '@a', vids: [], caption: '' }] }] })).toBe('Story CTA · 1 iPhone(s) · 1 compte(s)')
  })
})

describe('scan quotidien (comptes + stats)', () => {
  const run = async (known: string[]) => {
    const { out, h } = hooks()
    const got = { accounts: [] as string[][], stats: [] as string[], logs: [] as string[] }
    await runServerPhone('k', { dev: 'd1', name: 'STEVIE1', jobs: [{ container: 'comptes + stats', vids: [], caption: '' }], known }, base,
      { ...h, log: (m: string) => { got.logs.push(m) }, accounts: (_d: string, l: string[]) => { got.accounts.push(l) }, stats: (b: Record<string, unknown>) => { got.stats.push(...Object.keys(b)) } }, 'scan')
    return { out, got }
  }
  beforeEach(() => { statusGate.reset(); Object.assign(scan, { status: 'completed', accounts: ['a', 'new1'], recent: false, statsFor: [], history: [], statusFor: [], statusRes: {}, failure: null }) })
  it('nouveau compte ajouté, déconnecté retiré, liste enregistrée, stats lues sur la nouvelle liste — l’écran n’est pas touché', async () => {
    const { out, got } = await run(['@a', '@gone'])
    expect(calls).toEqual(['scan', 'status:a', 'status:new1'])        // ni recalibrage, ni tap : iRemoTech lit seul
    expect(got.accounts).toEqual([['@a', '@new1']])
    expect(got.logs.some(l => l.includes('🆕 1 nouveau(x) compte(s) : @new1'))).toBe(true)
    expect(got.logs.some(l => l.includes('➖ 1 compte(s) déconnecté(s) : @gone'))).toBe(true)
    expect(scan.statsFor).toEqual(['a', 'new1']); expect(got.stats).toEqual(['a', 'new1'])
    expect(out.ticks).toEqual([true])
  })
  it('comptes relus par iRemoTech notés « vus » (règle des 48 h) ; rien de noté si la lecture a raté', async () => {
    const seen: { dev: string; list: string[]; read: string[] }[] = []
    const go = async () => { const { h } = hooks(); await runServerPhone('k', { dev: 'd1', name: 'STEVIE1', jobs: [{ container: 'comptes + stats', vids: [], caption: '' }], known: ['@a', '@gone'] }, base, { ...h, seen: (dev: string, list: string[], read: string[]) => { seen.push({ dev, list, read }) } }, 'scan') }
    await go()
    expect(seen).toEqual([{ dev: 'd1', list: ['@a', '@new1'], read: ['a', 'new1'] }])
    scan.status = 'failed'; await go()
    expect(seen.length).toBe(1)
  })
  it('rien de nouveau : liste non réécrite, stats lues quand même', async () => {
    scan.accounts = ['a', 'b']
    const { out, got } = await run(['@a', '@b'])
    expect(got.accounts).toEqual([]); expect(scan.statsFor).toEqual(['a', 'b']); expect(out.ticks).toEqual([true])
  })
  it('lecture des comptes ratée : liste gardée, stats lues sur les comptes connus, compté comme raté', async () => {
    scan.status = 'failed'
    const { out, got } = await run(['@a', '@b'])
    expect(got.accounts).toEqual([]); expect(scan.statsFor).toEqual(['a', 'b']); expect(out.ticks).toEqual([false])
  })
  it('iPhone lu il y a peu : dernière lecture reprise', async () => {
    scan.recent = true
    const { out, got } = await run(['@a'])
    expect(got.accounts).toEqual([['@a', '@new1']]); expect(out.ticks).toEqual([true])
  })
  // ── statut Instagram de chaque compte (iRemoTech `account_status`), après les comptes et les stats ──
  const runStatus = async (known: string[], opts = base) => {
    const { out, h } = hooks()
    const got = { status: [] as Record<string, { state: Record<string, string>; at: number }>[], logs: [] as string[] }
    await runServerPhone('k', { dev: 'd1', name: 'STEVIE1', jobs: [{ container: 'comptes + stats', vids: [], caption: '' }], known }, opts,
      { ...h, log: (m: string) => { got.logs.push(m) }, status: (b: Record<string, { state: Record<string, string>; at: number }>) => { got.status.push(b) } }, 'scan')
    return { out, got }
  }
  it('statut lu compte par compte et rangé pour l’équipe ; un compte non recommandé est écrit en clair au journal', async () => {
    scan.accounts = ['a', 'b']
    scan.statusRes = { b: { job: statusJob('b', { ...STATE, what_cant_be_recommended: 'warning' }) } }
    const { out, got } = await runStatus(['@a', '@b'])
    expect(scan.statusFor).toEqual(['a', 'b'])
    expect(got.status.map(b => Object.keys(b)[0])).toEqual(['a', 'b'])
    expect(got.status[1].b.state.what_cant_be_recommended).toBe('warning')
    expect(got.logs.some(l => l.includes('✓ @a : sain · compte professionnel'))).toBe(true)
    expect(got.logs.some(l => l.includes('⚠ @b : non recommandé par Instagram — Contenu non recommandable'))).toBe(true)
    expect(got.logs.some(l => l.includes('statuts lus : 2/2 · 1 non recommandé(s) par Instagram'))).toBe(true)
    expect(out.ticks).toEqual([true])
  })
  it('statut de moins de 20 h : pas relu (mais rangé pour l’équipe) ; plus ancien : relu', async () => {
    scan.accounts = ['a', 'b']
    scan.history = [statusJob('a', STATE, new Date(Date.now() - 2 * 3600_000).toISOString()), statusJob('b', STATE, new Date(Date.now() - 30 * 3600_000).toISOString())]
    const { got } = await runStatus(['@a', '@b'])
    expect(scan.statusFor).toEqual(['b'])
    expect(got.status.map(b => Object.keys(b)[0])).toEqual(['a', 'b'])
  })
  it('option coupée : aucun statut lu', async () => {
    scan.accounts = ['a', 'b']
    const { got } = await runStatus(['@a', '@b'], { ...base, status: false })
    expect(scan.statusFor).toEqual([]); expect(got.status).toEqual([])
  })
  it('iPhone hors ligne ou utilisé : on laisse ses autres comptes ; compte inconnu d’iRemoTech : on passe au suivant', async () => {
    scan.accounts = ['a', 'b', 'c']
    scan.statusRes = { a: { job: statusJob('a', STATE, undefined, { status: 'failed', result: null, failure: { reason: 'device_offline' } }) } }
    let r = await runStatus(['@a', '@b', '@c'])
    expect(scan.statusFor).toEqual(['a'])
    expect(r.got.logs.some(l => l.includes('@a : pas lu — iPhone hors ligne'))).toBe(true)
    scan.statusFor = []; scan.statusRes = { a: { job: null, code: 'account_not_found', error: 'compte inconnu' }, b: { job: statusJob('b', STATE, undefined, { status: 'dispatched', result: null }), busy: true } }
    r = await runStatus(['@a', '@b', '@c'])
    expect(scan.statusFor).toEqual(['a', 'b'])                         // « a » inconnu → suivant ; « b » iPhone utilisé → arrêt
    expect(r.got.status).toEqual([])
    expect(r.got.logs.some(l => l.includes('@a : pas enregistré sur cet iPhone dans le tableau de bord iRemoTech'))).toBe(true)
  })
  it('lecture refusée car CE compte vient d’être lu (moins de 30 min) : le dernier statut connu est gardé', async () => {
    scan.accounts = ['a']
    scan.history = [statusJob('a', STATE, new Date(Date.now() - 30 * 3600_000).toISOString()),
      statusJob('a', STATE, new Date(Date.now() - 10 * 60_000).toISOString(), { job_id: 's-a2', status: 'failed', result: null })]
    scan.statusRes = { a: { job: null, recent: true, code: 'too_recent' } }
    const { got } = await runStatus(['@a'])
    expect(got.status.map(b => Object.keys(b)[0])).toEqual(['a'])
    expect(got.logs.some(l => l.includes('lu trop récemment pour iRemoTech → dernier statut gardé'))).toBe(true)
  })
  it('lecture des comptes ratée : statut tenté quand même, sauf si l’iPhone est hors ligne', async () => {
    scan.status = 'failed'
    let r = await runStatus(['@a'])
    expect(scan.statusFor).toEqual(['a'])
    scan.statusFor = []; scan.failure = { reason: 'device_offline' }
    r = await runStatus(['@a'])
    expect(scan.statusFor).toEqual([])
    expect(r.got.logs.some(l => l.includes('statut Instagram : iPhone hors ligne → pas lu'))).toBe(true)
  })
  it('titre de la session', () => {
    expect(planTitle({ kind: 'scan', opts: base, phones: [{ dev: 'd1', name: 'S', jobs: [{ container: 'comptes + stats', vids: [], caption: '' }] }] })).toBe('Scan des comptes + stats · 1 iPhone(s) · 1 lecture(s)')
  })
})

describe('iPhone hors ligne ou verrouillé', () => {
  it('hors ligne chez iRemoTech : sauté tout de suite, chaque compte marqué avec la raison, rien n’est tenté', async () => {
    state.phone = 'offline'
    const { out, h } = hooks()
    const errs: string[] = []
    await runServerPhone('k', { dev: 'd4', name: 'SEDRA4', jobs: [{ container: '@a', vids: [vid('1', 'p · copie 1')], caption: '', link: 'l.ink/a' }, { container: '@b', vids: [vid('2', 'p · copie 2')], caption: '', link: 'l.ink/b' }] }, base,
      { ...h, rec: (_d: string, _p: string, n: string, ok: boolean, e?: string) => { errs.push(`${n}:${ok}:${e}`) } }, 'story')
    expect(calls).toEqual([])                                  // ni recalibrage, ni mode avion, ni Instagram
    expect(out.ticks).toEqual([false, false])
    expect(errs).toEqual(['@a:false:iPhone injoignable (hors ligne chez iRemoTech)', '@b:false:iPhone injoignable (hors ligne chez iRemoTech)'])
  })
  it('resté verrouillé : même chose, avec sa raison', async () => {
    state.phone = 'locked'
    const { out, h } = hooks()
    const errs: string[] = []
    await runServerPhone('k', { dev: 'd7', name: 'SEDRA7', jobs: [{ container: '@a', vids: [vid('1', 'v')], caption: '' }] }, base, { ...h, rec: (_d: string, _p: string, _n: string, _ok: boolean, e?: string) => { errs.push(String(e)) } }, 'reel')
    expect(out.ticks).toEqual([false]); expect(errs).toEqual(['iPhone verrouillé (à déverrouiller à la main)'])
  })
})

describe('média disparu de la Banque (journal du 01/12/2026, LINAGER7)', () => {
  const run = async (sub: ((v: { id: string }, k: string, avoid: string[]) => Promise<ReturnType<typeof vid> | null>) | undefined) => {
    vi.useFakeTimers()
    const { out, h } = hooks()
    const asked: string[] = []
    const p = runServerPhone('k', { dev: 'd1', name: 'LINAGER7', jobs: [{ container: '@a', vids: [vid('1', 'kenz 127 · v1 · copie 2')], caption: 'c' }] }, base, {
      ...h, mediaUrl: async (v: { id: string }) => v.id === '1' ? null : 'https://x/ok.mp4',
      ...(sub ? { substitute: async (v: { id: string }, k: string, avoid: string[]) => { asked.push(`${v.id}:${k}:${avoid.join(',')}`); return sub(v, k, avoid) } } : {}),
    }, 'reel')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    return { out, asked }
  }
  it('fichier envoyé sur l’iPhone : nom de vrai fichier iPhone (IMG_xxxx.MP4), jamais le titre « … · copie 2 »', async () => {
    const irt = await import('./iremotech')
    vi.mocked(irt.uploadMedia).mockClear()
    await run(async () => vid('7', 'kenz 130 · v1 · copie 1'))
    const names = vi.mocked(irt.uploadMedia).mock.calls.map(c => String(c[3]))
    expect(names.length).toBeGreaterThan(0)
    for (const n of names) { expect(n).toMatch(/^IMG_\d{4}\.(MP4|JPG)$/); expect(n).not.toMatch(/copie|kenz/i) }
  })
  it('remplacé par un autre média jamais publié du même dossier : publié, compteur sur le remplaçant', async () => {
    const { out, asked } = await run(async () => vid('7', 'kenz 130 · v1 · copie 1'))
    expect(asked).toEqual(['1:reel:1'])
    expect(calls).toContain('reel')
    expect(out.bumped).toEqual(['7'])
    expect(out.ticks).toEqual([true])
  })
  it('aucun remplaçant sûr (ou ancien programme serveur) : tâche sautée comme avant, rien de publié', async () => {
    for (const sub of [async () => null, undefined]) {
      calls.length = 0
      const { out } = await run(sub)
      expect(calls).not.toContain('reel')
      expect(out.bumped).toEqual([])
      expect(out.ticks).toEqual([false])
    }
  })
  it('remplaçant lui aussi disparu : 2 remplacements au plus, puis la tâche est sautée', async () => {
    const { out, asked } = await run(async () => vid('1', 'toujours absent'))
    expect(asked.length).toBe(2)
    expect(out.ticks).toEqual([false])
  })
})

describe('statut Instagram : limites d’iRemoTech (scan du 02/12/2026 arrêté net à 50 comptes)', () => {
  beforeEach(() => { statusGate.reset(); Object.assign(scan, { status: 'completed', accounts: ['a', 'b'], recent: false, statsFor: [], history: [], statusFor: [], statusRes: {}, failure: null }) })
  const phone = (dev: string, name: string, known: string[]) => ({ dev, name, jobs: [{ container: 'comptes + stats', vids: [], caption: '' }], known })
  const hk = () => {
    const { out, h } = hooks()
    const got = { status: [] as string[], logs: [] as string[] }
    return { out, got, h: { ...h, log: (m: string) => { got.logs.push(m) }, status: (b: Record<string, unknown>) => { got.status.push(...Object.keys(b)) } } }
  }
  it('limite de l’agence (50 comptes / heure) : pause, puis le MÊME compte est relu — plus aucun compte sauté', async () => {
    vi.useFakeTimers()
    scan.statusRes = { a: [{ job: null, recent: true, code: 'too_recent', retryAfter: 900 }] }
    const { got, h } = hk()
    const p = runServerPhone('k', phone('d1', 'SEDRA1', ['@a', '@b']), base, h, 'scan')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(scan.statusFor).toEqual(['a', 'a', 'b'])
    expect(got.status).toEqual(['a', 'b'])
    expect(got.logs.some(l => l.includes('limite iRemoTech atteinte (50 comptes par heure pour toute l’agence)') && l.includes('15 min'))).toBe(true)
    expect(got.logs.some(l => l.includes('statuts lus : 2/2'))).toBe(true)
  })
  it('au plus 48 lectures par heure : la 49e attend que la plus ancienne ait une heure', async () => {
    vi.useFakeTimers()
    const t0 = Date.now()
    statusGate.seed(Array.from({ length: 48 }, (_, i) => ({ job_id: `old${i}`, type: 'account_status', account: `x${i}`, created_at: new Date(t0 - 50 * 60_000).toISOString() })))
    scan.accounts = ['a']
    const { h } = hk()
    let at = 0
    const p = runServerPhone('k', phone('d1', 'SEDRA1', ['@a']), base, { ...h, status: () => { at = Date.now() } }, 'scan')
    await vi.runAllTimersAsync(); await p
    vi.useRealTimers()
    expect(scan.statusFor).toEqual(['a'])
    expect(at - t0).toBeGreaterThanOrEqual(10 * 60_000 - 1000)            // 10 min d'attente (la plus ancienne avait 50 min)
  })
  it('scan en deux temps : comptes + stats de chaque iPhone d’abord, puis la tâche finale lit les statuts', async () => {
    const { out, got, h } = hk()
    const opts = { ...base, statusLater: true }
    await runServerPhone('k', phone('d1', 'SEDRA1', ['@a']), opts, h, 'scan')
    expect(scan.statusFor).toEqual([])                                    // pas de statut pendant la tâche de l’iPhone
    expect(out.ticks).toEqual([true])
    await runServerPhone('k', { dev: '__status__', name: 'Statut Instagram', step: 'status', jobs: [], targets: [{ dev: 'd1', name: 'SEDRA1', n: 2 }] }, opts, h, 'scan')
    expect(scan.statusFor).toEqual(['a', 'b'])                            // comptes relus par la 1re tâche (« b » nouveau)
    expect(got.status).toEqual(['a', 'b'])
    expect(out.ticks).toEqual([true])                                     // la tâche finale ne compte pas dans le total
    expect(got.logs.some(l => l.startsWith('[SEDRA1]') && l.includes('✓ @b'))).toBe(true)
    expect(got.logs.some(l => l.startsWith('[Statut Instagram] 🏁 statuts lus : 2/2'))).toBe(true)
    expect(planTitle({ kind: 'scan', opts, phones: [phone('d1', 'SEDRA1', []), { dev: '__status__', name: 'Statut Instagram', step: 'status', jobs: [] }] })).toBe('Scan des comptes + stats · 1 iPhone(s) · 1 lecture(s)')
  })
  it('tâche finale : iPhone hors ligne pendant la lecture des comptes → pas de statut', async () => {
    scan.failure = { reason: 'device_offline' }; scan.status = 'failed'
    const { got, h } = hk()
    const opts = { ...base, statusLater: true }
    await runServerPhone('k', phone('d2', 'SEDRA9', ['@a']), opts, h, 'scan')
    await runServerPhone('k', { dev: '__status__', name: 'Statut Instagram', step: 'status', jobs: [], targets: [{ dev: 'd2', name: 'SEDRA9' }] }, opts, h, 'scan')
    expect(scan.statusFor).toEqual([])
    expect(got.logs.some(l => l.includes('[SEDRA9] 🩺 statut Instagram : iPhone hors ligne → pas lu'))).toBe(true)
  })
})
