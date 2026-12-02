import { describe, it, expect } from 'vitest'
import { isIrtRun, onlyDevicesRuns, onlyIrtRuns } from './runSource'

describe('historique : GeeLark et iRemoTech ne se mélangent pas', () => {
  it('ligne iRemoTech : type irt_…, ou type de repli avec des détails { action, device }', () => {
    expect(isIrtRun({ type: 'irt_reel', details: [] })).toBe(true)
    expect(isIrtRun({ type: 'posting', details: [{ name: '@lina', ok: true, action: 'reel', device: 'dev_1', at: 1 }] })).toBe(true)
    expect(isIrtRun({ type: 'story', details: [{ name: '@lina', ok: false, action: 'story', device: 'dev_1', at: 1 }] })).toBe(true)
  })
  it('ligne GeeLark : pas de champ action / device', () => {
    expect(isIrtRun({ type: 'mass_posting', details: [{ phone_id: 'p1', ok: true, kind: 'reels' }] })).toBe(false)
    expect(isIrtRun({ type: 'posting', details: [] })).toBe(false)
    expect(isIrtRun({ type: 'story', details: null })).toBe(false)
    expect(isIrtRun({})).toBe(false)
  })
  it('filtres côté base : les deux requêtes sont le contraire l’une de l’autre sur le champ des détails', () => {
    const calls: string[] = []
    const q = { is: (c: string, v: null) => { calls.push(`is ${c} ${v}`); return q }, not: (c: string, op: string, v: string | null) => { calls.push(`not ${c} ${op} ${v}`); return q } }
    onlyDevicesRuns(q)
    expect(calls).toEqual(['not type like irt_%', 'is details->0->>action null'])
    calls.length = 0
    onlyIrtRuns(q)
    expect(calls).toEqual(['not details->0->>action is null'])
  })
})
