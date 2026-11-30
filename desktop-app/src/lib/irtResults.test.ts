import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { aggregateResults, startOfToday, shortNum, type IrtResultEntry } from './irtResults'

const e = (name: string, action: IrtResultEntry['action'], ok: boolean, at: number, device = 'd1', error?: string): IrtResultEntry => ({ name, action, ok, at, device, phone: device === 'd1' ? 'SEDRA1' : 'SEDRA2', ...(error ? { error } : {}) })

describe('aggregateResults', () => {
  it('compte réussites et échecs par compte et par action', () => {
    const r = aggregateResults([e('@a', 'reel', true, 10), e('@a', 'reel', false, 20, 'd1', 'x'), e('@A', 'story', true, 30), e('@a', 'reel', true, 40, 'd2'), e('@b', 'warmup', true, 5)])
    expect(r).toHaveLength(3)
    const a = r.find(x => x.device === 'd1' && x.name === '@a')!
    expect(a.by.reel).toMatchObject({ ok: 1, err: 1, lastOk: 10, lastErr: 20, lastError: 'x' })
    expect(a.by.story.ok).toBe(1)
    expect(a.last).toBe(30)
  })
  it('ignore les entrées avant la période', () => {
    expect(aggregateResults([e('@a', 'reel', true, 10)], 11)).toHaveLength(0)
  })
})

describe('compteurs du jour et grands nombres', () => {
  it('le jour commence à minuit : une publication d’hier soir ne compte plus', () => {
    const now = new Date(2026, 10, 30, 9, 0, 0).getTime()
    const t0 = startOfToday(now)
    expect(new Date(t0).getHours()).toBe(0)
    expect(now - t0).toBe(9 * 3600_000)
    expect(new Date(2026, 10, 29, 22, 0, 0).getTime() < t0).toBe(true)   // hier 22 h : moins de 24 h, mais plus « aujourd’hui »
  })
  it('1 366 000 s’écrit 1.4M, jamais 1366k', () => {
    expect(shortNum(1_366_000)).toBe('1.4M')
    expect(shortNum(2_000_000)).toBe('2M')
    expect(shortNum(999_700)).toBe('1M')
    expect(shortNum(137_400)).toBe('137k')
    expect(shortNum(12_340)).toBe('12.3k')
    expect(shortNum(84_000)).toBe('84k')
    expect(shortNum(null)).toBe('—')
  })
})
