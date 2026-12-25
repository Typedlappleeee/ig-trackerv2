import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
vi.mock('./supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }))
import { compactStat, staleAccounts, accountHealth, fetchIgStats, doubtfulMissing, hasRecentMissing, hikerDown, hikerDownSince, noteHikerDown, noteHikerUp, lastStatsError } from './irtStats'

describe('stats Instagram', () => {
  it('compacte la réponse du relais', () => {
    const c = compactStat({ username: 'Abc', followers: 120, following: 3, reels24: 2, views24: 900, viral48: [{ code: 'X1', views: 6200, at: 5, thumb: 'u' }], topReel: { code: 'X1', views: 6200 }, story: true, storyLink: true, at: '2026-11-27T00:00:00Z' })!
    expect(c).toMatchObject({ username: 'abc', followers: 120, reels24: 2, views24: 900, storyLink: true, top: { code: 'X1', views: 6200 } })
    expect(c.viral48).toEqual([{ code: 'X1', views: 6200, at: 5 }])
    expect(compactStat(c)?.top).toEqual({ code: 'X1', views: 6200 })
  })
  it('relit seulement les comptes de plus de 24 h', () => {
    const now = Date.parse('2026-11-27T12:00:00Z')
    const st = { a: { username: 'a', at: '2026-11-27T10:00:00Z' }, b: { username: 'b', at: '2026-11-25T10:00:00Z' } }
    expect(staleAccounts(['@a', '@b', '@c'], st, now)).toEqual(['b', 'c'])
    expect(staleAccounts(['@a'], st, now, true)).toEqual(['a'])
  })
})

describe('état des comptes', () => {
  const now = Date.parse('2026-11-27T12:00:00Z'), d = 864e5
  const st = (views: number[]) => ({ username: 'a', at: '', recent: views.map((v, i) => ({ at: now - (i + 2) * d, views: v })) })
  it('introuvable / privé', () => {
    expect(accountHealth({ username: 'a', at: '', missing: true }, now)).toBe('banned')
    expect(accountHealth({ username: 'a', at: '', private: true }, now)).toBe('private')
  })
  it('portée en chute et très faible', () => {
    expect(accountHealth(st([20, 30, 25, 900, 1200, 800]), now)).toBe('drop')
    expect(accountHealth(st([5, 8, 3, 9, 4, 6]), now)).toBe('low')
    expect(accountHealth(st([400, 500, 300, 600, 700, 450]), now)).toBe('ok')
  })
})

import { mergeStats } from './irtStats'
describe('fusion des stats partagées', () => {
  it('garde la lecture la plus récente de chaque compte, sans rien effacer', () => {
    const a = { x: { username: 'x', at: '2026-11-27T10:00:00Z', followers: 1 }, y: { username: 'y', at: '2026-11-27T10:00:00Z' } }
    const b = { x: { username: 'x', at: '2026-11-27T12:00:00Z', followers: 2 }, z: { username: 'z', at: '2026-11-27T12:00:00Z' } }
    const m = mergeStats(a, b)
    expect(Object.keys(m).sort()).toEqual(['x', 'y', 'z'])
    expect(m.x.followers).toBe(2)
    expect(mergeStats(b, a).x.followers).toBe(2)
  })
})

describe('stats : une fois par jour, viraux dans la fenêtre', async () => {
  const { staleAccounts, liveViral } = await import('./irtStats')
  it('un compte relu HIER (même il y a moins de 24 h) est relu aujourd’hui', () => {
    const now = new Date(2026, 10, 30, 13, 0).getTime()
    const at = (h: number) => new Date(now - h * 3600e3).toISOString()
    const stats = { hier: { username: 'hier', at: at(20) }, matin: { username: 'matin', at: at(4) } } as never
    expect(staleAccounts(['@hier', '@matin', '@jamais'], stats, now)).toEqual(['hier', 'jamais'])
  })
  it('un Reel viral sorti des 48 h n’est plus affiché', () => {
    const now = Date.now()
    expect(liveViral({ username: 'a', at: '', viral48: [{ code: 'x', views: 9000, at: now - 50 * 3600e3 }, { code: 'y', views: 7000, at: now - 10 * 3600e3 }] }, now).map(v => v.code)).toEqual(['y'])
    expect(liveViral(undefined)).toEqual([])
  })
})

describe('HikerAPI sans crédit → Trendlytic', () => {
  type Call = { url: string; provider: string; users: string[] }
  let calls: Call[] = []
  // faux relais : `hiker` et `trend` disent quoi répondre pour un paquet de comptes
  const serve = (hiker: (u: string[]) => unknown, trend: (u: string[]) => unknown = u => ({ ok: true, stats: Object.fromEntries(u.map(x => [x, { username: x, followers: 10, at: new Date().toISOString() }])) }), fn: (u: string[]) => unknown = () => ({ ok: false })) => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => {
      const b = JSON.parse(init.body) as { usernames: string[]; provider?: string }
      const sup = !String(url).startsWith('/api/iremotech')
      calls.push({ url: sup ? 'supabase' : 'relais', provider: sup ? 'hiker' : b.provider ?? 'hiker', users: b.usernames })
      return { json: async () => (sup ? fn(b.usernames) : b.provider === 'trendlytic' ? trend(b.usernames) : hiker(b.usernames)) }
    }))
  }
  const ok = (u: string[]) => ({ ok: true, stats: Object.fromEntries(u.map(x => [x, { username: x, followers: 5, at: new Date().toISOString() }])) })
  const noCredit = () => ({ ok: true, stats: {}, credit: true, code: 'provider_credit', error: 'HikerAPI : solde épuisé ou clé refusée — aucune stat lue' })
  beforeEach(() => { calls = []; noteHikerUp() })
  afterEach(() => { vi.unstubAllGlobals(); noteHikerUp() })

  it('solde épuisé : le paquet refusé et la suite sont relus par Trendlytic, 2 comptes à la fois', async () => {
    serve(noCredit)
    const asked: number[] = []
    const st = await fetchIgStats('k', ['a', 'b', 'c', 'd', 'e'], (_b, n) => asked.push(n))
    expect(calls.map(c => `${c.provider}:${c.users.join(',')}`)).toEqual(['hiker:a,b,c,d,e', 'trendlytic:a,b', 'trendlytic:c,d', 'trendlytic:e'])
    expect(Object.keys(st).sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(asked).toEqual([2, 2, 1])            // l'avancement ne compte pas deux fois le paquet refusé
    expect(lastStatsError).toBeNull()
    expect(hikerDown()).toBe(true)
    expect(calls.some(c => c.url === 'supabase')).toBe(false)   // le repli Supabase (même fournisseur) n'est pas appelé
  })
  it('tant que la panne est connue, HikerAPI n’est même plus demandé ; il est redemandé au bout de 3 h', async () => {
    const t0 = Date.parse('2026-12-25T10:00:00Z')
    noteHikerDown(t0)
    expect(hikerDown(t0 + 2 * 3600_000)).toBe(true)
    expect(hikerDown(t0 + 4 * 3600_000)).toBe(false)
    noteHikerDown()
    serve(ok)
    await fetchIgStats('k', ['a', 'b', 'c'])
    expect(calls.map(c => c.provider)).toEqual(['trendlytic', 'trendlytic'])
  })
  it('HikerAPI répond de nouveau : fin de la panne', async () => {
    noteHikerDown(Date.now() - 4 * 3600_000)    // panne ancienne : on redemande à HikerAPI
    expect(hikerDownSince()).toBeGreaterThan(0)
    serve(ok)
    await fetchIgStats('k', ['a', 'b'])
    expect(calls.map(c => c.provider)).toEqual(['hiker'])
    expect(hikerDownSince()).toBe(0)
  })
  it('refus en cours de paquet : seuls les comptes pas lus repartent par Trendlytic', async () => {
    serve(u => ({ ok: true, credit: true, stats: { [u[0]]: { username: u[0], followers: 5, at: new Date().toISOString() }, [u[1]]: null, [u[2]]: null } }))
    const st = await fetchIgStats('k', ['a', 'b', 'c'])
    expect(calls.map(c => `${c.provider}:${c.users.join(',')}`)).toEqual(['hiker:a,b,c', 'trendlytic:b,c'])
    expect(st.a.followers).toBe(5); expect(st.b.followers).toBe(10)
  })
  it('Trendlytic sans clé ou sans jetons : on s’arrête, et l’erreur dit les deux pannes', async () => {
    serve(noCredit, () => ({ ok: false, error: 'Trendlytic : plus de jetons sur la clé' }))
    const st = await fetchIgStats('k', ['a', 'b', 'c', 'd', 'e', 'f'])
    expect(st).toEqual({})
    expect(calls.map(c => c.provider)).toEqual(['hiker', 'trendlytic'])     // pas un appel par paquet
    expect(lastStatsError).toBe('HikerAPI n’a plus de crédit, et Trendlytic : plus de jetons sur la clé')
  })
  it('Trendlytic demandé pour un test : jamais de repli sur HikerAPI', async () => {
    serve(ok, () => ({ ok: false, error: 'Trendlytic : pas de réponse' }))
    await fetchIgStats('k', ['a', 'b', 'c'], undefined, 'trendlytic')
    expect(calls.every(c => c.provider === 'trendlytic')).toBe(true)
    expect(hikerDown()).toBe(false)
  })
  it('repli Supabase : ses « introuvables » ne sont pas gardés (il ne distingue pas un refus du fournisseur)', async () => {
    serve(() => ({ ok: false, error: 'relais en panne' }), undefined, u => ({ ok: true, stats: { [u[0]]: { username: u[0], missing: true, at: new Date().toISOString() }, [u[1]]: { username: u[1], followers: 7, at: new Date().toISOString() } } }))
    const st = await fetchIgStats('k', ['a', 'b'])
    expect(calls.map(c => c.url)).toEqual(['relais', 'supabase'])
    expect(st).toEqual({ b: expect.objectContaining({ username: 'b', followers: 7 }) })
  })

  it('« introuvables » douteux : ceux lus dans les 72 h avant le début de la panne, jamais ceux relus après', () => {
    const down = Date.parse('2026-12-25T10:00:00Z'), iso = (h: number) => new Date(down + h * 3600_000).toISOString()
    const stats = {
      avant: { username: 'avant', missing: true, at: iso(-1) },        // écrit pendant que le solde était vide → douteux
      vieux: { username: 'vieux', missing: true, at: iso(-100) },      // introuvable depuis longtemps → fiable
      apres: { username: 'apres', missing: true, at: iso(+1) },        // relu par Trendlytic après → fiable
      vivant: { username: 'vivant', followers: 3, at: iso(-1) },
    }
    expect(doubtfulMissing(['@Avant', '@vieux', '@apres', '@vivant', '@inconnu'], stats, down)).toEqual(['avant'])
    expect(doubtfulMissing(['@avant'], stats, 0)).toEqual([])           // pas de panne connue : rien n'est douteux
    expect(hasRecentMissing(['@avant', '@vivant'], stats, down)).toBe(true)
    expect(hasRecentMissing(['@vieux', '@vivant'], stats, down)).toBe(false)
  })
})
