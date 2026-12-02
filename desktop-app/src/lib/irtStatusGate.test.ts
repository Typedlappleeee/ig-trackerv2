import { describe, it, expect } from 'vitest'
import { createStatusGate, accountLimited, fmtWait } from './irtStatusGate'

// horloge simulée : sleep fait avancer le temps
const clock = () => {
  let t = Date.parse('2026-12-02T05:30:00Z')
  return { now: () => t, sleep: async (ms: number) => { t += ms }, add: (ms: number) => { t += ms } }
}

describe('cadence des lectures de statut (limites iRemoTech)', () => {
  it('48 lectures tout de suite, la 49e attend que la plus ancienne ait une heure', async () => {
    const c = clock(), g = createStatusGate({ now: c.now, sleep: c.sleep })
    const t0 = c.now()
    for (let i = 0; i < 48; i++) { expect(await g.take(() => false)).toBe(t0); }
    await g.take(() => false)
    expect(c.now() - t0).toBe(3_600_000)
  })
  it('lancement refusé : créneau rendu ; pause de l’agence respectée (Retry-After, 1 min au moins)', async () => {
    const c = clock(), g = createStatusGate({ now: c.now, sleep: c.sleep, perHour: 1 })
    const tok = (await g.take(() => false))!
    g.release(tok)
    const t0 = c.now()
    await g.take(() => false)
    expect(c.now()).toBe(t0)                                    // rendu : pas d'attente
    const g2 = createStatusGate({ now: c.now, sleep: c.sleep })
    g2.pause(900); const t1 = c.now(); await g2.take(() => false); expect(c.now() - t1).toBe(900_000)
    g2.pause(5); const t2 = c.now(); await g2.take(() => false); expect(c.now() - t2).toBe(60_000)
  })
  it('lectures déjà lancées dans l’heure (autre PC, scan précédent) : comptées une seule fois', async () => {
    const c = clock(), g = createStatusGate({ now: c.now, sleep: c.sleep, perHour: 2 })
    const job = (id: string, minAgo: number) => ({ job_id: id, type: 'account_status', account: 'a', created_at: new Date(c.now() - minAgo * 60_000).toISOString() })
    g.seed([job('1', 10), job('1', 10), job('old', 90), { ...job('w', 5), type: 'warm_up' }])
    const t0 = c.now()
    await g.take(() => false)                                   // 1 lecture comptée sur 2 → passe
    await g.take(() => false)                                   // 2/2 → attend que « 1 » ait une heure (50 min)
    expect(c.now() - t0).toBe(50 * 60_000)
  })
  it('arrêt demandé pendant l’attente : null', async () => {
    const c = clock(), g = createStatusGate({ now: c.now, sleep: c.sleep })
    g.pause(3600)
    let n = 0
    expect(await g.take(() => ++n > 3)).toBeNull()
  })
  it('prévenu au début d’une attente longue puis toutes les 10 min, pas à chaque seconde', async () => {
    const c = clock(), g = createStatusGate({ now: c.now, sleep: c.sleep })
    const told: number[] = []
    g.onWait = ms => told.push(ms)
    g.pause(1200)
    await g.take(() => false)
    expect(told).toEqual([1_200_000, 595_000])                  // 20 min d'attente : au début, puis 10 min plus tard
  })
  it('refus : limite du compte (lu il y a moins de 30 min) ou de l’agence', () => {
    const now = Date.parse('2026-12-02T06:00:00Z')
    const j = (a: string, min: number) => ({ type: 'account_status', account: a, created_at: new Date(now - min * 60_000).toISOString() })
    expect(accountLimited([j('Lina', 12)], 'lina', now)).toBe(true)
    expect(accountLimited([j('lina', 45)], 'lina', now)).toBe(false)
    expect(accountLimited([j('autre', 2)], 'lina', now)).toBe(false)
    expect(fmtWait(900_000)).toBe('15 min'); expect(fmtWait(45_000)).toBe('45 s')
  })
})
