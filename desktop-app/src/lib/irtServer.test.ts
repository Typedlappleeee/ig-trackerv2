// Diagnostic compact d'une session serveur (bouton « 📋 Copier le diagnostic » de la page Serveur).
import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { runDiagnostic } from './irtServer'
describe('runDiagnostic : diagnostic compact d’une session', () => {
  const run = { title: '🔁 Reels · 3 post(s)', status: 'done' as const, error: null, created_at: '2026-12-04T14:00:00Z', started_at: '2026-12-04T14:00:05Z', finished_at: '2026-12-04T14:45:00Z',
    progress: { total: 3, results: [{ d: 'd1', p: 'IPHONE1', n: '@lea', ok: true, j: 0 }, { d: 'd1', p: 'IPHONE1', n: '@mia', ok: false, e: 'compte non atteint', j: 1 }, { d: 'd2', p: 'IPHONE2', n: '@zoe', ok: false, e: 'compte non atteint', j: 0 }] } }
  const lines = ['[IPHONE1] 📦 compte « @lea » · v1', '[IPHONE1] ✓ publié', '[IPHONE1] 📦 compte « @mia » · v2', '[IPHONE1] ⏭ compte « @mia » non atteint → suivant', '[IPHONE2] 🔍 rien']
  it('bilan, ratés par iPhone, raisons groupées, lignes d’erreur avec leur compte', () => {
    const t = runDiagnostic(run, lines)
    expect(t).toContain('1 réussi(s), 2 raté(s) sur 3 prévu(s)')
    expect(t).toContain('IPHONE1 : 1 ✓ · 1 ✗')
    expect(t).toContain('2 × compte non atteint — @mia (IPHONE1), @zoe (IPHONE2)')
    expect(t).toContain('[IPHONE1] 📦 compte « @mia » · v2\n  [IPHONE1] ⏭ compte « @mia » non atteint → suivant')
    expect(t).not.toContain('« @lea » · v1')
    expect(t).toContain('début 04/12 15:00')
  })
})
