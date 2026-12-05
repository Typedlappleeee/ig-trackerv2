// iPhone resté en MODE AVION (vu le 05/12/2026 : KENZAFR6 et SEDRA9 en mode avion toute la journée après la Story CTA du
// matin ; sur SEDRA, seul le 1er compte de chaque iPhone avait sa Story) et Instagram en « Waiting… » (mise à jour App Store
// en attente sur KENZAFR11). Ici : les règles pures, puis un iPhone SIMULÉ (barre d'état, Réglages › Airplane Mode).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const W = 406, H = 720
const w = (text: string, cx: number, cy: number) => ({ text, cx, cy, x: cx - 10, y: cy - 6, w: 20, h: 12, x0: cx - 10, x1: cx + 10, y0: cy - 6, y1: cy + 6, conf: 90 })
type Screen = 'home' | 'root' | 'other'
// `barMisread` : barre d'état illisible (texte blanc sur fond clair) — l'iPhone a du réseau mais aucun opérateur n'est lu
const phone = { screen: 'home' as Screen, last: 'other' as Screen, airplane: true, nativeWorks: false, barMisread: false, actions: [] as string[] }
const shots = new Map<string, { screen: Screen; airplane: boolean }>()
let shotN = 0
const statusBar = (airplane: boolean) => airplane || phone.barMisread ? [w('1:52PM', 203, 10)] : [w('EZ', 70, 10), w('Telecom', 110, 10), w('5G', 150, 10), w('1:52PM', 203, 10)]
function wordsOf(s: { screen: Screen; airplane: boolean }) {
  const bar = statusBar(s.airplane)
  if (s.screen === 'root') return [...bar, w('Settings', 90, 105), w('Airplane', 80, 200), w('Mode', 140, 200), w('Wi-Fi', 70, 250), w('Search', 110, 664)]
  if (s.screen === 'other') return [...bar, w('Photos', 203, 46), w('Full', 40, 260), w('Access', 90, 260)]
  return [...bar, w('Weather', 50, 130), w('Stocks', 150, 130), w('Books', 50, 230), w('Files', 150, 230), w('Instagram', 155, 482)]
}
function act(a: { type: string; x?: number; y?: number; name?: string; target?: string; on?: boolean }) {
  const p = phone
  p.actions.push(a.type === 'tap' ? `tap:${a.x},${a.y}` : a.type === 'airplane' ? `airplane:${a.on}` : `${a.type}:${a.name ?? a.target ?? ''}`)
  if (a.type === 'airplane') { if (p.nativeWorks) p.airplane = !!a.on; return p.nativeWorks }
  if (a.type === 'open_app' && a.target === 'ios_settings') { p.screen = p.last; return true }
  if (a.type === 'press' && a.name === 'home') { p.screen = 'home'; return true }
  if (a.type === 'tap' && a.y != null && a.x != null) {
    if (a.y < 0.1 * H && a.x < 0.2 * W && p.screen === 'other') { p.screen = p.last = 'root'; return true }   // flèche retour
    if (p.screen === 'root' && Math.abs(a.y - 200) < 15 && a.x > 0.75 * W) p.airplane = !p.airplane          // interrupteur
  }
  return true
}
vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('./iremotech', async importOriginal => ({
  ...await importOriginal<typeof import('./iremotech')>(),
  snapshot: async () => { const id = `data:sim/${++shotN}`; shots.set(id, { screen: phone.screen, airplane: phone.airplane }); return id },
  sendAction: async (_k: string, _d: string, a: Parameters<typeof act>[0]) => act(a),
  deviceStopped: () => false, lastSnapError: () => null,
}))
vi.mock('./ocr', () => ({
  // lecture resserrée (cropY) = seulement la bande demandée, comme le vrai OCR
  ocrWords: async (shot: string, _c: unknown, o?: { invert?: boolean; cropY?: [number, number] }) => o?.invert ? [] : wordsOf(shots.get(shot)!).filter(x => !o?.cropY || (x.cy >= o.cropY[0] * H && x.cy <= o.cropY[1] * H)),
  // interrupteur « Airplane Mode » à 0,86 W : vert s'il est allumé
  // interrupteur LARGE des iPhones de l'agence (capture du 01/12/2026) : allumé = vert à 0,754–0,815 W, rond blanc à droite
  // (0,82–0,92 W) ; éteint = gris. Lu à 0,86 W (ancien code), un interrupteur allumé paraissait toujours éteint.
  pixelRgb: async (shot: string, x: number, y: number) => { const s = shots.get(shot)!; return s.screen === 'root' && Math.abs(y - 200) < 15 && s.airplane && x >= 0.754 * W && x <= 0.815 * W ? [52, 199, 89] : [235, 235, 240] },
  findBlueButton: async () => null, findBlueDots: async () => [], findWhiteDisks: async () => [], meanLuma: async () => 0, findAssistiveTouch: async () => null,
}))

import { ensureAirplaneOff, igWaitingShown, airplaneSettingsRow, phoneState, airplaneReset } from './iremotechVision'
vi.stubGlobal('Image', class { onload?: () => void; onerror?: () => void; naturalWidth = W; naturalHeight = H; set src(_v: string) { queueMicrotask(() => this.onload?.()) } })

const run = async <T,>(p: Promise<T>) => { await vi.runAllTimersAsync(); return p }

describe('règles pures', () => {
  it('Instagram « Waiting… » sur l’ACCUEIL seulement (jamais un mot dans une publication)', () => {
    const home = [w('Weather', 50, 130), w('Stocks', 150, 130), w('Books', 50, 230), w('Files', 150, 230), w('Waiting...', 155, 482)]
    expect(igWaitingShown(home, H)).toBe(true)
    expect(igWaitingShown([w('Waiting', 120, 300), w('for', 170, 300), w('you', 200, 300), w('Follow', 300, 120)], H)).toBe(false)
    expect(igWaitingShown([...home.slice(0, 4), w('Instagram', 155, 482)], H)).toBe(false)
  })
  it('ligne « Airplane Mode » des Réglages', () => {
    expect(airplaneSettingsRow([w('Settings', 90, 105), w('Airplane', 80, 200), w('Mode', 140, 200)], W, H)?.cy).toBe(200)
    expect(airplaneSettingsRow([w('Airplane', 300, 200)], W, H)).toBeNull()
  })
})

describe('iPhone SIMULÉ : jamais laissé en mode avion', () => {
  beforeEach(() => { vi.useFakeTimers(); Object.assign(phone, { screen: 'home', last: 'other', airplane: true, nativeWorks: false, barMisread: false, actions: [] }) })
  afterEach(() => { vi.useRealTimers() })

  it('réseau présent : rien n’est touché', async () => {
    phone.airplane = false
    expect(await run(ensureAirplaneOff('k', 'd'))).toBe(true)
    expect(phone.actions).toEqual([])
  })
  it('OFF natif qui marche : coupé, Réglages jamais ouverts', async () => {
    phone.nativeWorks = true
    expect(await run(ensureAirplaneOff('k', 'd'))).toBe(true)
    expect(phone.airplane).toBe(false); expect(phone.actions.some(a => a.startsWith('open_app'))).toBe(false)
  })
  it('raccourci iOS en panne : coupé par Réglages › Airplane Mode (retour jusqu’à l’accueil des Réglages, un seul tap)', async () => {
    const logs: string[] = []
    expect(await run(ensureAirplaneOff('k', 'd', { log: m => { logs.push(m) } }))).toBe(true)
    expect(phone.airplane).toBe(false)
    expect(phone.actions.filter(a => a.startsWith('tap:') && Number(a.split(',')[1]) === 200)).toHaveLength(1)
    expect(phone.screen).toBe('home')
  })
  it('barre d’état mal lue mais interrupteur gris : PAS de tap (on ne rallume jamais le mode avion), iPhone gardé', async () => {
    phone.airplane = false; phone.barMisread = true
    expect(await run(ensureAirplaneOff('k', 'd'))).toBe(true)
    expect(phone.airplane).toBe(false)
    expect(phone.actions.filter(a => a.startsWith('tap:') && Number(a.split(',')[1]) === 200)).toHaveLength(0)
  })
  it('nouvelle IP avec le raccourci iOS en panne : Réglages › Airplane Mode allumé puis éteint (vérifiés), jamais laissé en mode avion', async () => {
    phone.airplane = false
    const logs: string[] = []
    expect(await run(airplaneReset('k', 'd', { log: m => { logs.push(m) } }))).toBe(true)
    expect(phone.airplane).toBe(false)
    expect(phone.actions.filter(a => a.startsWith('tap:') && Number(a.split(',')[1]) === 200)).toHaveLength(2)   // ON puis OFF
    expect(logs.some(l => /Mode avion ON \(Réglages\)/.test(l)) && logs.some(l => /Mode avion OFF \(Réglages\)/.test(l))).toBe(true)
  })
  it('début de session : iPhone trouvé en mode avion → coupé, puis « ok »', async () => {
    expect(await run(phoneState('k', 'd'))).toBe('ok')
    expect(phone.airplane).toBe(false)
  })
})
