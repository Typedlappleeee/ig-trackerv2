// Lecture du statut Instagram d'un compte par iRemoTech (`accountStatusAndWait`) : lancement, suivi, refus.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('./platform', async importOriginal => ({ ...(await importOriginal<Record<string, unknown>>()), IS_WEB: true }))
import { accountStatusAndWait } from './iremotech'

type Ans = { ok: boolean; status?: number; data?: unknown; retryAfter?: number | null }
const sent: { op: string; body?: unknown; jobId?: string }[] = []
let answers: Record<string, Ans[]> = {}
const job = (status: string, o: Record<string, unknown> = {}) => ({ job_id: 'job1', type: 'account_status', device: 'd1', account: 'alice', status, created_at: '2026-12-01T05:40:00Z', dispatched_at: null, finished_at: null, duration_ms: null, result: null, failure: null, ...o })
const run = async <T,>(p: Promise<T>) => { await vi.runAllTimersAsync(); return p }

beforeEach(() => {
  sent.length = 0; answers = {}
  vi.useFakeTimers()
  vi.stubGlobal('fetch', async (_u: string, init: { body: string }) => {
    const q = JSON.parse(init.body) as { op: string; body?: unknown; jobId?: string }
    sent.push({ op: q.op, body: q.body, jobId: q.jobId })
    const list = answers[q.op] ?? []
    const a = list.length > 1 ? list.shift()! : list[0] ?? { ok: false, status: 500, data: null }
    return { json: async () => a }
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('statut Instagram d’un compte — lecture par iRemoTech', () => {
  it('lancé une fois, suivi sans rien envoyer à l’iPhone, rendu quand il est terminé', async () => {
    answers = { automation: [{ ok: true, status: 202, data: job('queued') }], job: [{ ok: true, data: job('dispatched') }, { ok: true, data: job('dispatched') }, { ok: true, data: job('completed', { result: { account_state: { monetization: 'green' } } }) }] }
    const r = await run(accountStatusAndWait('k', 'd1', 'alice'))
    expect(r.job?.status).toBe('completed')
    expect(sent.filter(s => s.op === 'automation')).toEqual([{ op: 'automation', body: { type: 'account_status', account: 'alice' }, jobId: undefined }])
    expect(new Set(sent.map(s => s.op))).toEqual(new Set(['automation', 'job']))   // ni capture, ni action
  })
  it('refusée car trop rapprochée (délai long) : pas de 2e lancement, « recent »', async () => {
    answers = { automation: [{ ok: false, status: 429, retryAfter: 3600, data: { code: 'rate_limited' } }] }
    const r = await run(accountStatusAndWait('k', 'd1', 'alice'))
    expect(r.recent).toBe(true); expect(r.job).toBeNull()
    expect(sent.filter(s => s.op === 'automation').length).toBe(1)
  })
  it('limite de débit courte : un 2e essai après le délai demandé', async () => {
    answers = { automation: [{ ok: false, status: 429, retryAfter: 5, data: { code: 'rate_limited' } }, { ok: true, status: 202, data: job('queued') }], job: [{ ok: true, data: job('completed', { result: { account_state: { monetization: 'warning' } } }) }] }
    const r = await run(accountStatusAndWait('k', 'd1', 'alice'))
    expect(r.job?.status).toBe('completed'); expect(sent.filter(s => s.op === 'automation').length).toBe(2)
  })
  it('« déjà en cours » : la lecture déjà lancée est suivie, rien n’est relancé', async () => {
    answers = { automation: [{ ok: false, status: 409, data: { code: 'automation_pending' } }], jobs: [{ ok: true, data: { jobs: [job('dispatched', { job_id: 'other', account: 'bob' }), job('dispatched', { job_id: 'job9', account: 'Alice' })] } }], job: [{ ok: true, data: job('completed', { job_id: 'job9' }) }] }
    const r = await run(accountStatusAndWait('k', 'd1', 'alice'))
    expect(r.job?.job_id).toBe('job9'); expect(sent.find(s => s.op === 'job')?.jobId).toBe('job9')
  })
  it('« déjà en cours » lancé depuis le tableau de bord (absent de l’historique) : message clair', async () => {
    answers = { automation: [{ ok: false, status: 409, data: { code: 'automation_pending' } }], jobs: [{ ok: true, data: { jobs: [] } }] }
    const r = await run(accountStatusAndWait('k', 'd1', 'alice'))
    expect(r.job).toBeNull(); expect(r.error).toContain('tableau de bord iRemoTech')
  })
  it('compte inconnu d’iRemoTech : rien n’est lancé, code rendu à l’appelant', async () => {
    answers = { automation: [{ ok: false, status: 404, data: { code: 'account_not_found' } }] }
    const r = await run(accountStatusAndWait('k', 'd1', 'alice'))
    expect(r.code).toBe('account_not_found'); expect(sent.some(s => s.op === 'job')).toBe(false)
  })
  it('pas fini à temps (iPhone utilisé) : « busy », le job reste chez iRemoTech', async () => {
    answers = { automation: [{ ok: true, status: 202, data: job('queued') }], job: [{ ok: true, data: job('dispatched') }] }
    const r = await run(accountStatusAndWait('k', 'd1', 'alice', { maxMs: 60_000 }))
    expect(r.busy).toBe(true); expect(r.job?.status).toBe('dispatched')
  })
  it('arrêt demandé : on cesse d’attendre', async () => {
    answers = { automation: [{ ok: true, status: 202, data: job('queued') }], job: [{ ok: true, data: job('dispatched') }] }
    let n = 0
    const r = await run(accountStatusAndWait('k', 'd1', 'alice', { shouldStop: () => ++n > 2 }))
    expect(r.stopped).toBe(true)
  })
})
