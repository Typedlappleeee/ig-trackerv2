import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { trialPlan, copyNo, trialFolder, trialTitle, TRIAL_MAX } from './irtTrialPrep'

const CODE = 'DgAbC12xYz', BASE = trialTitle(CODE), F = trialFolder(CODE)
const row = (title: string, o: Partial<{ folder: string | null; used_count: number; deleted_at: string | null }> = {}) => ({ id: title, title, folder: F, used_count: 0, deleted_at: null, ...o })

describe('Reel gagnant → copies pour des Reels d’essai', () => {
  it('numéro d’une copie de CE Reel seulement', () => {
    expect(copyNo(`${BASE} · copie 7`, BASE)).toBe(7)
    expect(copyNo(BASE, BASE)).toBeNull(); expect(copyNo(`${BASE}x · copie 2`, BASE)).toBeNull(); expect(copyNo(`${BASE} · copie abc`, BASE)).toBeNull()
  })
  it('rien dans la Banque : pas d’original, toutes les copies à créer, numérotées à partir de 1', () => {
    expect(trialPlan([], CODE, 3)).toEqual({ originalId: null, ready: 0, make: [1, 2, 3] })
  })
  it('copies déjà prêtes comptées ; une copie publiée, à la corbeille ou rangée ailleurs ne compte pas, mais son numéro n’est jamais repris', () => {
    const rows = [row(BASE, { folder: 'Trials/Originaux' }), row(`${BASE} · copie 1`), row(`${BASE} · copie 2`, { used_count: 1 }), row(`${BASE} · copie 3`, { deleted_at: '2026-12-01' }), row(`${BASE} · copie 4`, { folder: 'Autre' })]
    expect(trialPlan(rows, CODE, 3)).toEqual({ originalId: BASE, ready: 1, make: [5, 6] })
  })
  it('assez de copies prêtes : rien à créer ; original à la corbeille = à retélécharger', () => {
    const rows = [row(BASE, { deleted_at: '2026-12-01' }), row(`${BASE} · copie 1`), row(`${BASE} · copie 2`)]
    expect(trialPlan(rows, CODE, 2)).toEqual({ originalId: null, ready: 2, make: [] })
  })
  it('le compteur gardé sur l’original passe devant les titres (copies publiées puis vidées de la corbeille)', () => {
    const rows = [{ ...row(BASE, { folder: 'Trials/Originaux' }), tags: ['spoof-src', 'spoofn:9'] }, row(`${BASE} · copie 2`)]
    expect(trialPlan(rows, CODE, 3)).toEqual({ originalId: BASE, ready: 1, make: [10, 11] })
  })
  it('jamais plus que le plafond', () => {
    expect(trialPlan([], CODE, 500).make.length).toBe(TRIAL_MAX)
  })
})
