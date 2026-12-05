import { vi, describe, it, expect } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
const prepared: string[] = []
vi.mock('./irtTrialPrep', () => ({ prepareTrialFolder: async (_s: unknown, code: string, wanted: number) => { prepared.push(`${code}×${wanted}`); if (code === 'KO') throw new Error('Reel introuvable'); return { folder: `Trials/${code}`, ready: code === 'PART' ? wanted - 1 : wanted } } }))
import { bestTargets, prepareBestTrials } from './irtBestTrials'
import { bestCodes } from './irtRoutine'

const stats = {
  lina: { recent: [{ at: 1, views: 900, code: 'A' }, { at: 2, views: 52000, code: 'B' }, { at: 3, views: 4000, code: 'C' }] },
  mia: { recent: [{ at: 1, views: 300, code: 'D' }] },
}

describe('Trials des meilleures vidéos', () => {
  it('les Reels les plus vus du compte, au-dessus du seuil, du plus vu au moins vu', () => {
    expect(bestCodes(stats.lina, 2, 1000)).toEqual(['B', 'C'])
    expect(bestCodes(stats.lina, 1, 1000)).toEqual(['B'])
    expect(bestCodes(stats.mia, 3, 1000)).toEqual([])
    expect(bestCodes(undefined, 1, 0)).toEqual([])
  })
  it('copies à préparer : les trials du compte répartis sur ses meilleures vidéos ; un compte sans Reel au seuil n’a rien', () => {
    const acc = [{ account: '@Lina', market: 'fr' as const }, { account: '@mia', market: 'us' as const }]
    expect(bestTargets(acc, stats, 1, 1000, 3)).toEqual([{ account: '@Lina', code: 'B', wanted: 3, market: 'fr' }])
    expect(bestTargets(acc, stats, 2, 1000, 3)).toEqual([{ account: '@Lina', code: 'B', wanted: 2, market: 'fr' }, { account: '@Lina', code: 'C', wanted: 1, market: 'fr' }])
  })
  it('préparation : chaque vidéo une fois, les ratés sont dits (Reel introuvable, copies manquantes)', async () => {
    const steps: string[] = []
    const out = await prepareBestTrials({ orgId: null, userId: 'u' }, [{ account: '@a', code: 'OK', wanted: 2, market: null }, { account: '@b', code: 'KO', wanted: 1, market: null }, { account: '@c', code: 'PART', wanted: 3, market: null }], (d, t) => steps.push(`${d}/${t}`))
    expect(out.ready).toBe(1)
    expect(out.failed.map(f => `${f.account}:${f.why}`).sort()).toEqual(['@b:Reel introuvable', '@c:2 copie(s) prête(s) sur 3'])
    expect(prepared.sort()).toEqual(['KO×1', 'OK×2', 'PART×3']); expect(steps.at(-1)).toBe('3/3')
  })
})
