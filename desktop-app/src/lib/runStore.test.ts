// Un onglet ne doit JAMAIS se recharger tout seul pendant qu'une automatisation y tourne (mise à jour de ScaleFlow en
// pleine journée : la page demandée n'existe plus dans l'ancienne version → rechargement automatique → posting arrêté net).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { startRun, hasRunningRun, cancelRun } from './runStore'

describe('automatisation en cours dans l’onglet', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  it('vraie tant qu’un lancement tourne, même annulé mais pas encore fini ; fausse une fois terminé', () => {
    expect(hasRunningRun()).toBe(false)
    const a = startRun('farm', 'Posting', 3), b = startRun('farm', 'Setup', 1)
    expect(hasRunningRun()).toBe(true)
    a.finish()
    expect(hasRunningRun()).toBe(true)          // l'autre tourne encore
    cancelRun(b.id)
    expect(hasRunningRun()).toBe(true)          // annulation demandée : la boucle finit son étape
    b.finish()
    expect(hasRunningRun()).toBe(false)
    vi.advanceTimersByTime(7000)
    expect(hasRunningRun()).toBe(false)
  })
})
