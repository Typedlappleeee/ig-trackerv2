// iPhone resté en MODE AVION (vu le 05/12/2026 : KENZAFR6 et SEDRA9 en mode avion toute la journée après la Story CTA du
// matin ; sur SEDRA, seul le 1er compte de chaque iPhone avait sa Story) et Instagram en « Waiting… » (mise à jour App Store
// en attente sur KENZAFR11). Ici : les règles pures, puis un iPhone SIMULÉ (barre d'état, Réglages › Airplane Mode).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const W = 406, H = 720
const w = (text: string, cx: number, cy: number) => ({ text, cx, cy, x: cx - 10, y: cy - 6, w: 20, h: 12, x0: cx - 10, x1: cx + 10, y0: cy - 6, y1: cy + 6, conf: 90 })
type Screen = 'home' | 'root' | 'other' | 'cc'
// `barMisread` : barre d'état illisible (texte blanc sur fond clair) — l'iPhone a du réseau mais aucun opérateur n'est lu
// `offline` : en mode avion, le raccourci iOS d'iRemoTech n'arrive plus (ni l'OFF natif, ni l'ouverture des Réglages) — seules
// les touches passent (Story CTA du 08/12/2026, KENZAFR2 / KENZAFR5) ; `ccWorks` : le Centre de contrôle s'ouvre au balayage
const phone = { screen: 'home' as Screen, last: 'other' as Screen, airplane: true, nativeWorks: false, barMisread: false, offline: false, ccWorks: false, actions: [] as string[] }
const shots = new Map<string, { screen: Screen; airplane: boolean }>()
let shotN = 0
const statusBar = (airplane: boolean) => airplane || phone.barMisread ? [w('1:52PM', 203, 10)] : [w('EZ', 70, 10), w('Telecom', 110, 10), w('5G', 150, 10), w('1:52PM', 203, 10)]
function wordsOf(s: { screen: Screen; airplane: boolean }) {
  const bar = statusBar(s.airplane)
  if (s.screen === 'root') return [...bar, w('Settings', 90, 105), w('Airplane', 80, 200), w('Mode', 140, 200), w('Wi-Fi', 70, 250), w('Search', 110, 664)]
  if (s.screen === 'other') return [...bar, w('Photos', 203, 46), w('Full', 40, 260), w('Access', 90, 260)]
  if (s.screen === 'cc') return [...bar, w('Focus', 100, 420), w('Screen', 280, 420), w('Mirroring', 330, 420)]
  return [...bar, w('Weather', 50, 130), w('Stocks', 150, 130), w('Books', 50, 230), w('Files', 150, 230), w('Settings', 250, 330), w('Instagram', 155, 482)]
}
function act(a: { type: string; x?: number; y?: number; y1?: number; name?: string; target?: string; on?: boolean }) {
  const p = phone
  p.actions.push(a.type === 'tap' ? `tap:${a.x},${a.y}` : a.type === 'airplane' ? `airplane:${a.on}` : a.type === 'swipe' ? `swipe:${a.y1}` : `${a.type}:${a.name ?? a.target ?? ''}`)
  const cut = p.offline && p.airplane   // raccourci iOS injoignable : iPhone sans réseau
  if (a.type === 'airplane') { if (p.nativeWorks && !cut) p.airplane = !!a.on; return p.nativeWorks && !cut }
  if (a.type === 'open_app' && a.target === 'ios_settings') { if (cut) return false; p.screen = p.last; return true }
  if (a.type === 'press' && a.name === 'home') { p.screen = 'home'; return true }
  if (a.type === 'swipe' && a.y1 != null) {
    if (p.screen === 'cc' && a.y1 > 0.95 * H) { p.screen = 'home'; return true }                    // Centre de contrôle refermé
    if (p.screen === 'home' && p.ccWorks && (a.y1 > 0.95 * H || a.y1 < 10)) p.screen = 'cc'        // ouvert
    return true
  }
  if (a.type === 'tap' && a.y != null && a.x != null) {
    if (p.screen === 'cc' && Math.abs(a.x - 80) < 20 && Math.abs(a.y - 210) < 20) { p.airplane = !p.airplane; return true }   // bouton avion
    if (p.screen === 'home' && Math.abs(a.x - 250) < 25 && a.y > 270 && a.y < 335) { p.screen = p.last; return true }          // icône Réglages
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
  // bouton avion ORANGE dans le Centre de contrôle quand le mode avion est allumé
  findColorBlob: async (shot: string) => { const s = shots.get(shot)!; return s.screen === 'cc' && s.airplane ? { cx: 80, cy: 210, n: 300, w: 52, h: 52 } : null },
}))

import { ensureAirplaneOff, igWaitingShown, airplaneSettingsRow, phoneState, airplaneReset, airplaneOrange, ccButtonSized } from './iremotechVision'
vi.stubGlobal('Image', class { onload?: () => void; onerror?: () => void; naturalWidth = W; naturalHeight = H; set src(_v: string) { queueMicrotask(() => this.onload?.()) } })

const run = async <T,>(p: Promise<T>) => { await vi.runAllTimersAsync(); return p }

describe('règles pures', () => {
  it('Instagram « Waiting… » sur l’ACCUEIL seulement (jamais un mot dans une publication)', () => {
    const home = [w('Weather', 50, 130), w('Stocks', 150, 130), w('Books', 50, 230), w('Files', 150, 230), w('Waiting...', 155, 482)]
    expect(igWaitingShown(home, H)).toBe(true)
    expect(igWaitingShown([w('Waiting', 120, 300), w('for', 170, 300), w('you', 200, 300), w('Follow', 300, 120)], H)).toBe(false)
    expect(igWaitingShown([...home.slice(0, 4), w('Instagram', 155, 482)], H)).toBe(false)
  })
  it('bouton avion ORANGE du Centre de contrôle : repéré à sa couleur et à sa taille', () => {
    expect(airplaneOrange([255, 149, 0])).toBe(true)          // orange iOS
    expect(airplaneOrange([255, 159, 10])).toBe(true)
    expect(airplaneOrange([255, 214, 10])).toBe(false)        // jaune (mode économie d'énergie)
    expect(airplaneOrange([52, 199, 89])).toBe(false)         // vert (Wi-Fi / données allumés)
    expect(airplaneOrange([235, 235, 240])).toBe(false)
    expect(ccButtonSized({ n: 300, w: 52, h: 52 }, W)).toBe(true)
    expect(ccButtonSized({ n: 6, w: 8, h: 8 }, W)).toBe(false)          // point orange d'enregistrement
    expect(ccButtonSized({ n: 3000, w: 400, h: 300 }, W)).toBe(false)   // fond d'écran orange
    expect(ccButtonSized(null, W)).toBe(false)
  })
  it('colorBlobIn : le plus grand amas, son centre (grille de 2 px)', async () => {
    const { colorBlobIn } = await vi.importActual<typeof import('./ocr')>('./ocr')   // le module est simulé plus haut
    // disque orange de rayon 25 centré en (80, 210), petit point orange en (300, 40)
    const rgb = (x: number, y: number): [number, number, number] => (x - 80) ** 2 + (y - 210) ** 2 <= 625 || ((x - 300) ** 2 + (y - 40) ** 2 <= 9) ? [255, 149, 0] : [30, 30, 32]
    const b = colorBlobIn(rgb, W, H, airplaneOrange)!
    expect(Math.abs(b.cx - 80)).toBeLessThanOrEqual(2); expect(Math.abs(b.cy - 210)).toBeLessThanOrEqual(2)
    expect(b.w).toBeGreaterThanOrEqual(48); expect(ccButtonSized(b, W)).toBe(true)
    expect(colorBlobIn(() => [30, 30, 32], W, H, airplaneOrange)).toBeNull()
  })
  it('ligne « Airplane Mode » des Réglages', () => {
    expect(airplaneSettingsRow([w('Settings', 90, 105), w('Airplane', 80, 200), w('Mode', 140, 200)], W, H)?.cy).toBe(200)
    expect(airplaneSettingsRow([w('Airplane', 300, 200)], W, H)).toBeNull()
  })
})

describe('iPhone SIMULÉ : jamais laissé en mode avion', () => {
  beforeEach(() => { vi.useFakeTimers(); Object.assign(phone, { screen: 'home', last: 'other', airplane: true, nativeWorks: false, barMisread: false, offline: false, ccWorks: false, actions: [] }) })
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
  it('SANS RÉSEAU (raccourci iOS injoignable) : coupé AU DOIGT par le Centre de contrôle, bouton orange tapé une fois', async () => {
    phone.offline = true; phone.ccWorks = true; phone.nativeWorks = true
    const logs: string[] = []
    expect(await run(ensureAirplaneOff('k', 'd', { log: m => { logs.push(m) } }))).toBe(true)
    expect(phone.airplane).toBe(false)
    expect(phone.actions.filter(a => a === 'tap:80,210')).toHaveLength(1)
    expect(phone.screen).toBe('home')                                        // Centre de contrôle refermé
    expect(logs.some(l => /Centre de contrôle\), réseau revenu/.test(l))).toBe(true)
  })
  it('SANS RÉSEAU et Centre de contrôle qui ne s’ouvre pas : Réglages ouverts par leur ICÔNE, interrupteur coupé', async () => {
    phone.offline = true
    expect(await run(ensureAirplaneOff('k', 'd'))).toBe(true)
    expect(phone.airplane).toBe(false)
    expect(phone.actions.some(a => /^tap:250,/.test(a))).toBe(true)          // icône Réglages
    expect(phone.actions.filter(a => a.startsWith('tap:') && Number(a.split(',')[1]) === 200)).toHaveLength(1)
  })
  it('Centre de contrôle ouvert mais AUCUN bouton orange (barre d’état mal lue) : rien n’y est tapé, iPhone gardé', async () => {
    phone.airplane = false; phone.barMisread = true; phone.ccWorks = true
    expect(await run(ensureAirplaneOff('k', 'd'))).toBe(true)
    expect(phone.airplane).toBe(false)
    expect(phone.actions.some(a => a === 'tap:80,210')).toBe(false)
  })
  it('début de session : iPhone trouvé en mode avion → coupé, puis « ok »', async () => {
    expect(await run(phoneState('k', 'd'))).toBe('ok')
    expect(phone.airplane).toBe(false)
  })
})
