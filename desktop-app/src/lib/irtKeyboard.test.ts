// Coupure de la correction automatique du clavier iOS (journal du 01/12/2026 : « réglage Keyboards introuvable dans
// Spotlight » sur SEDRA7 et LINAGER9). Vu en vrai sur KENZAFR4 : dans Spotlight, « Keyboard » affiche d'abord des
// résultats web et le réglage est tout en bas ; les Réglages ouverts directement rouvrent la DERNIÈRE page vue, et leur
// champ « Search » trouve « Auto-Correction » (General → Keyboard), qui ouvre la page Clavier sur les deux interrupteurs.
// Ici : un iPhone SIMULÉ qui rejoue ces écrans.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const W = 406, H = 720
const w = (text: string, cx: number, cy: number) => ({ text, cx, cy, x: cx - 10, y: cy - 6, w: 20, h: 12, x0: cx - 10, x1: cx + 10, y0: cy - 6, y1: cy + 6, conf: 90 })
const line = (y: number, x0: number, ...t: string[]) => t.map((s, i) => w(s, x0 + i * 60, y))

type Screen = 'home' | 'spotlight' | 'root' | 'other' | 'search' | 'results' | 'keyboards' | 'searchpage'
const phone = { screen: 'home' as Screen, last: 'root' as Screen, cap: true, corr: true, query: '', actions: [] as string[], resultsWork: true, hideQuery: false }
const shots = new Map<string, Screen>()
let shotN = 0

function wordsOf(sc: Screen) {
  switch (sc) {
    case 'home': return [w('Instagram', 155, 482), w('Settings', 300, 482)]
    case 'spotlight': return phone.query
      ? [...line(93, 62, 'Keyboard'), ...line(155, 62, 'keyboard', 'layout'), ...line(333, 102, 'Computer', 'keyboard'), w('Settings', 50, 631), w(phone.query, 90, 691)]
      : [w('Siri', 40, 44), w('Suggestions', 100, 44), w('Search', 82, 691)]
    case 'root': return [w('Settings', 90, 105), ...line(387, 80, 'Airplane', 'Mode'), w('Search', 110, 664)]
    case 'other': return [w('Photos', 203, 46), ...line(200, 40, 'Limited', 'Access'), ...line(260, 40, 'Full', 'Access')]
    case 'search': return phone.query && !phone.hideQuery ? [w(phone.query, 150, 664)] : [w('Suggestions', 70, 67), w('|Search', 110, 664)]
    // page de recherche des Réglages rouverte telle quelle (KENZAFR1) : suggestions, champ vide avec le curseur, micro
    case 'searchpage': return [w('Suggestions', 70, 67), w('Keyboards', 105, 113), w('General', 92, 188), w('|Search', 110, 664)]
    case 'results': return phone.resultsWork && phone.query === 'Auto-Correction' ? [w('Auto-Correction', 146, 84), ...line(104, 80, 'General', '→', 'Keyboard'), w(phone.query, 150, 664)]
      : [...line(325, 90, 'No', 'Results', 'for'), w(phone.query.slice(-21), 170, 664)]
    case 'keyboards': return [w('Keyboards', 203, 46), w('Sound', 60, 160), w('All', 50, 297), w('Keyboards', 110, 297), w('Auto-Capitalization', 113, 343), w('Auto-Correction', 101, 400), ...line(457, 35, 'Predictive', 'Text')]
  }
}
function act(a: { type: string; x?: number; y?: number; text?: string; name?: string; target?: string; y1?: number; y2?: number }) {
  const p = phone
  if (a.type === 'open_app') { p.actions.push(`open:${a.target}`); if (a.target === 'ios_settings') { p.screen = p.last; if (p.screen === 'results') p.screen = 'search' } return }
  if (a.type === 'press') { p.actions.push(`press:${a.name}`); if (a.name === 'home') p.screen = 'home'; return }
  if (a.type === 'text') { p.actions.push(`text:${a.text}`); p.query += a.text ?? ''; if (p.screen === 'search') p.screen = 'results'; return }
  if (a.type === 'swipe') { p.actions.push('swipe'); if (p.screen === 'home' && (a.y2 ?? 0) > (a.y1 ?? 0)) { p.screen = 'spotlight'; p.query = '' } return }
  if (a.type !== 'tap' || a.x == null || a.y == null) return
  p.actions.push(`tap:${a.x},${a.y}`)
  if (a.y < 0.1 * H && a.x < 0.2 * W && (p.screen === 'other' || p.screen === 'keyboards')) { p.screen = p.last = 'root'; return }   // flèche retour
  if ((p.screen === 'root' || p.screen === 'searchpage' || p.screen === 'search') && Math.abs(a.y - 664) < 20 && a.x < 250) { p.screen = 'search'; return }
  if (Math.abs(a.y - 664) < 20 && a.x > 250 && !p.query) { p.actions.push('MICRO'); return }                                  // micro, pas ⊗
  if (p.screen === 'results' && Math.abs(a.y - 664) < 20 && a.x > 250) { p.query = ''; p.screen = 'search'; return }         // ⊗ sur « No Results »
  if (p.screen === 'search' && Math.abs(a.y - 664) < 20 && a.x > 250) { p.query = ''; return }                                // ⊗
  if (p.screen === 'results' && Math.abs(a.y - 84) < 15 && phone.resultsWork) { p.screen = p.last = 'keyboards'; p.query = ''; return }
  if (p.screen === 'keyboards' && a.x > 0.75 * W) { if (Math.abs(a.y - 343) < 15) p.cap = !p.cap; if (Math.abs(a.y - 400) < 15) p.corr = !p.corr }
}

vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('./iremotech', async importOriginal => ({
  ...await importOriginal<typeof import('./iremotech')>(),
  snapshot: async () => { const id = `data:sim/${++shotN}`; shots.set(id, phone.screen); return id },
  sendAction: async (_k: string, _d: string, a: Parameters<typeof act>[0]) => { act(a); return true },
  deviceStopped: () => false, lastSnapError: () => null,
}))
vi.mock('./ocr', () => ({
  ocrWords: async (shot: string, _c: unknown, o?: { invert?: boolean }) => o?.invert ? [] : wordsOf(shots.get(shot)!),
  // interrupteur à 0,783 W : vert s'il est allumé (piste verte à gauche du rond blanc), gris sinon
  pixelRgb: async (shot: string, _x: number, y: number) => shots.get(shot) === 'keyboards' && ((Math.abs(y - 343) < 15 && phone.cap) || (Math.abs(y - 400) < 15 && phone.corr)) ? [52, 199, 89] : [200, 200, 205],
  findBlueButton: async () => null, findBlueDots: async () => [], findWhiteDisks: async () => [], meanLuma: async () => 0, findAssistiveTouch: async () => null,
}))

import { disableAutoCorrect, keyboardTogglesShown, settingsRootShown } from './iremotechVision'

vi.stubGlobal('Image', class { onload?: () => void; onerror?: () => void; naturalWidth = W; naturalHeight = H; set src(_v: string) { queueMicrotask(() => this.onload?.()) } })

const run = async () => {
  const logs: string[] = []
  const p = disableAutoCorrect('k', 'd', { log: (m: string) => { logs.push(m) } })
  await vi.runAllTimersAsync()
  return { ok: await p, logs }
}

describe('clavier iOS : correction et majuscule automatiques coupées', () => {
  beforeEach(() => { vi.useFakeTimers(); Object.assign(phone, { screen: 'home', last: 'root', cap: true, corr: true, query: '', actions: [], resultsWork: true, hideQuery: false }) })
  afterEach(() => { vi.useRealTimers() })

  it('écrans reconnus', () => {
    expect(keyboardTogglesShown(wordsOf('keyboards'), W, H)).toBe(true)
    expect(keyboardTogglesShown(wordsOf('results'), W, H)).toBe(false)   // « Auto-Correction » du résultat de recherche : trop haut
    // « Auto- » caché par le bouton AssistiveTouch (lu en vrai sur KENZAFR1 : « -Capitalization »)
    expect(keyboardTogglesShown([w('Keyboards', 204, 47), w('-Capitalization', 133, 344), w('Auto-Correction', 102, 400)], W, H)).toBe(true)
    expect(settingsRootShown(wordsOf('root'), H)).toBe(true)
    expect(settingsRootShown(wordsOf('other'), H)).toBe(false)
  })
  it('Réglages fermés sur l’accueil : champ « Search » → « Auto-Correction » → les deux interrupteurs coupés, sans Spotlight', async () => {
    const { ok } = await run()
    expect(ok).toBe(true)
    expect([phone.cap, phone.corr]).toEqual([false, false])
    expect(phone.actions[0]).toBe('open:ios_settings')
    expect(phone.actions).toContain('text:Auto-Correction')
    expect(phone.actions).not.toContain('text:Keyboard')
    expect(phone.screen).toBe('home')
  })
  it('Réglages rouverts sur la page Clavier (comme vu en vrai) : aucune recherche, interrupteurs coupés tout de suite', async () => {
    phone.last = 'keyboards'
    const { ok } = await run()
    expect(ok).toBe(true)
    expect([phone.cap, phone.corr]).toEqual([false, false])
    expect(phone.actions.some(a => a.startsWith('text:'))).toBe(false)
  })
  it('Réglages rouverts sur une autre page : retour à l’accueil des Réglages, puis recherche', async () => {
    phone.last = 'other'
    const { ok } = await run()
    expect(ok).toBe(true)
    expect([phone.cap, phone.corr]).toEqual([false, false])
    expect(phone.actions[1]).toBe(`tap:${Math.round(0.096 * W)},${Math.round(0.064 * H)}`)
  })
  it('Réglages rouverts sur leur page de recherche (KENZAFR1) : on tape directement, jamais le micro', async () => {
    phone.last = 'searchpage'
    const { ok } = await run()
    expect(ok).toBe(true)
    expect([phone.cap, phone.corr]).toEqual([false, false])
    expect(phone.actions).not.toContain('MICRO')
    expect(phone.actions.filter(a => a.startsWith('tap:') && a.endsWith(`,${Math.round(0.064 * H)}`))).toEqual([])   // aucune flèche retour
  })
  it('ancien texte resté dans le champ (« No Results ») : ⊗ puis on retape, puis interrupteurs coupés', async () => {
    Object.assign(phone, { last: 'search', query: 'Auto-Correction', hideQuery: true })   // texte resté, pas lu avant de taper
    phone.screen = 'home'
    const { ok } = await run()
    expect(ok).toBe(true)
    expect([phone.cap, phone.corr]).toEqual([false, false])
    expect(phone.actions.filter(a => a === 'text:Auto-Correction').length).toBe(2)
    expect(phone.actions).not.toContain('text:Keyboard')
  })
  it('déjà coupés : rien n’est touché, réussi', async () => {
    Object.assign(phone, { last: 'keyboards', cap: false, corr: false })
    const { ok } = await run()
    expect(ok).toBe(true)
    expect(phone.actions.filter(a => a.startsWith('tap:'))).toEqual([])
  })
  it('recherche des Réglages sans résultat : secours Spotlight ; réglage tout en bas → échec annoncé, interrupteurs intacts', async () => {
    phone.resultsWork = false
    const { ok, logs } = await run()
    expect(ok).toBe(false)
    expect(phone.actions).toContain('text:Keyboard')
    expect(logs.some(l => l.includes('introuvable (Réglages et Spotlight)'))).toBe(true)
    expect([phone.cap, phone.corr]).toEqual([true, true])
  })
})
