import { describe, it, expect, vi } from 'vitest'
const mem = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } })
vi.mock('./supabase', () => ({ supabase: {} }))
const { saveJobs, mergeJobs, pickRefAccount } = await import('./genjutsuHF')
type GjJob = import('./genjutsuHF').GjJob

describe('Genjutsu : stockage plein → les rendus récents restent', () => {
  it('allège / raccourcit la liste au lieu de perdre les nouveaux', () => {
    const jobs = Array.from({ length: 500 }, (_, i) => ({ id: 'j' + i, status: 'done', prompt: 'x'.repeat(3000), createdAt: 1000 - i } as unknown as GjJob))
    let saved = ''
    const ok = saveJobs(jobs, (_k, v) => { if (v.length > 200_000) throw new Error('QuotaExceededError'); saved = v })
    expect(ok).toBe(true)
    const back = JSON.parse(saved) as GjJob[]
    expect(back[0].id).toBe('j0')                 // le plus récent est gardé
    expect(back[0].prompt.length).toBe(3000)       // les 40 premiers gardent leur prompt
  })
})

describe('Genjutsu : liste partagée dans l’agence', () => {
  const J = (id: string, by: string, at: number, status = 'done') => ({ id, by, createdAt: at, status } as unknown as GjJob)
  it('mes rendus = version locale, ceux des collègues = serveur, retirés s’ils n’y sont plus', () => {
    const mine = (j: GjJob) => j.by === 'me'
    const local = [{ ...J('a', 'me', 3), status: 'running' } as GjJob, J('b', 'other', 2), J('gone', 'other', 1)]
    const remote = [{ ...J('a', 'me', 3), status: 'waiting' } as GjJob, { ...J('b', 'other', 2), status: 'failed' } as GjJob, J('c', 'other', 4)]
    const out = mergeJobs(local, remote, mine)
    expect(out.map(j => j.id)).toEqual(['c', 'a', 'b'])
    expect(out.find(j => j.id === 'a')!.status).toBe('running')
    expect(out.find(j => j.id === 'b')!.status).toBe('failed')
  })
})

describe('compte des modèles', () => {
  const L = (account: string, ...ids: string[]) => ({ account, models: ids.map(id => ({ id })) })
  const none = () => 0
  it('compte choisi à la main, s’il répond', () => {
    expect(pickRefAccount([L('Compte 2', 'a'), L('Compte 1', 'b')], none, 'Compte 2')).toEqual({ account: 'Compte 2', why: 'choice' })
    expect(pickRefAccount([L('Compte 1', 'b')], none, 'Compte 2')?.account).toBe('Compte 1')
  })
  it('le compte qui porte le rangement de l’équipe (Zoe masquée, tenues de Kenza rangées, rendus)', () => {
    const used = new Set(['k1', 'k2', 'k3', 'zoeHidden'])
    const w = (id: string) => used.has(id) ? 1 : 0
    expect(pickRefAccount([L('Compte 1', 'z1', 'z2', 'k9'), L('Compte 3', 'k1', 'k2', 'k3', 'zoeHidden')], w)).toEqual({ account: 'Compte 3', why: 'used' })
  })
  it('sans rangement : « Compte 1 » par son nom, même s’il n’est pas 1er de la liste', () => {
    expect(pickRefAccount([L('Compte 2', 'a'), L('Compte 1', 'b')], none)).toEqual({ account: 'Compte 1', why: 'first' })
    expect(pickRefAccount([L('Lina', 'a'), L('Mia', 'b')], none)?.account).toBe('Lina')
  })
  it('égalité : « Compte 1 » gagne ; aucun compte lisible : rien', () => {
    const w = () => 1
    expect(pickRefAccount([L('Compte 2', 'a'), L('Compte 1', 'b')], w)?.account).toBe('Compte 1')
    expect(pickRefAccount([], w)).toBeNull()
  })
})
