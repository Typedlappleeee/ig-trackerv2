// Reel d'essai (« Trial ») testé sur un iPhone SIMULÉ : la page de partage d'Instagram (ligne « Trial » + interrupteur,
// fenêtre d'info « Close », bouton Share) est rejouée en mémoire ; le moteur la lit par les mêmes captures / OCR / pixels
// que sur un vrai téléphone. On vérifie surtout qu'il ne touche JAMAIS Share et qu'il ne dit « allumé » que si c'est vrai.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const W = 406, H = 720
type Rgb = [number, number, number]
interface Phone {
  scroll: number            // 0..2 : la page de partage défilée (230 px par cran)
  trialY: number | null     // hauteur de la ligne « Trial » sans défilement ; null = compte sans Reel d'essai
  on: boolean               // interrupteur allumé
  sheet: boolean            // fenêtre d'info ouverte
  info: boolean             // la fenêtre d'info s'ouvre quand on allume
  style: 'blue' | 'mono'    // interrupteur bleu (Instagram) ou sans couleur
  stuck: boolean            // l'interrupteur ne réagit pas
  toggleTaps: number; shareTaps: number; closeTaps: number
}
const phone: Phone = { scroll: 0, trialY: 480, on: false, sheet: false, info: true, style: 'blue', stuck: false, toggleTaps: 0, shareTaps: 0, closeTaps: 0 }
const shots = new Map<string, Phone>()
let shotN = 0
const brain = { on: false, says: 'stop' as 'done' | 'stop', asked: 0 }

const rowY = (p: Phone) => p.trialY == null ? null : p.trialY - p.scroll * 230
const visible = (y: number | null): y is number => y != null && y > 70 && y < 650

function wordsOf(p: Phone) {
  const w = (text: string, cx: number, cy: number) => ({ text, cx, cy, x0: cx - 10, x1: cx + 10, y0: cy - 6, y1: cy + 6, conf: 90 })
  if (p.sheet) return [w('Try', 150, 330), w('a', 172, 330), w('trial', 196, 330), w('reel', 236, 330), w('Share', 120, 400), w('to', 160, 400), w('non-followers', 230, 400), w('first', 300, 400), w('Close', 203, 640)]
  const out = [w('New', 180, 40), w('reel', 215, 40), w('Share', 330, 690), w('Save', 70, 690), w('draft', 110, 690)]
  const line = (y: number, ...t: [string, number][]) => { const yy = y - p.scroll * 230; if (visible(yy)) for (const [text, cx] of t) out.push(w(text, cx, yy)) }
  line(300, ['Tag', 60], ['people', 110]); line(354, ['Add', 60], ['location', 118]); line(408, ['Audience', 82])
  const ty = rowY(p)
  if (visible(ty)) out.push(w('Trial', 64, ty))
  return out
}
function pixelOf(p: Phone, x: number, y: number): Rgb {
  if (p.sheet) return [28, 28, 30]
  const ty = rowY(p)
  if (!visible(ty) || Math.abs(y - ty) > 16 || x < 0.795 * W || x > 0.95 * W) return [0, 0, 0]
  const knob = p.on ? x > 0.9 * W : x < 0.85 * W
  if (knob) return [255, 255, 255]
  if (p.style === 'mono') return p.on ? [200, 200, 200] : [58, 58, 60]
  return p.on ? [0, 149, 246] : [58, 58, 60]
}
function act(a: { type: string; x?: number; y?: number; y1?: number; y2?: number }) {
  const p = phone
  if (a.type === 'swipe') { if (!p.sheet) p.scroll = Math.max(0, Math.min(2, p.scroll + ((a.y2 ?? 0) < (a.y1 ?? 0) ? 1 : -1))); return }
  if (a.type !== 'tap' || a.x == null || a.y == null) return
  if (p.sheet) { if (Math.abs(a.x - 203) < 60 && Math.abs(a.y - 640) < 25) { p.sheet = false; p.closeTaps++ } return }
  if (a.y > 665 && a.x > 250) { p.shareTaps++; return }
  const ty = rowY(p)
  if (visible(ty) && Math.abs(a.y - ty) < 22 && a.x > 0.78 * W) {
    p.toggleTaps++
    if (p.stuck) return
    p.on = !p.on
    if (p.on && p.info) { p.sheet = true; p.info = false }
  }
}

vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('./iremotech', () => ({
  snapshot: async () => { const id = `data:sim/${++shotN}`; shots.set(id, { ...phone }); return id },
  sendAction: async (_k: string, _d: string, a: Parameters<typeof act>[0]) => { act(a); return true },
  deviceIp: async () => null, deviceStopped: () => false, lastSnapError: () => null,
}))
vi.mock('./ocr', () => ({
  ocrWords: async (shot: string, _c: unknown, o?: { invert?: boolean }) => o?.invert ? [] : wordsOf(shots.get(shot)!),
  pixelRgb: async (shot: string, x: number, y: number) => pixelOf(shots.get(shot)!, x, y),
  findBlueButton: async () => null, findBlueDots: async () => [], findWhiteDisks: async () => [], meanLuma: async () => 0, findAssistiveTouch: async () => null,
}))
vi.mock('./visionBrain', () => ({
  hasVisionBrain: () => brain.on, visionBrainName: () => 'Claude',
  askBrain: async () => { brain.asked++; return { kind: brain.says } },
}))

import { enableTrialByVision } from './iremotechVision'

// captures : le moteur lit la taille avec `new Image()` (absent hors navigateur)
vi.stubGlobal('Image', class { onload?: () => void; onerror?: () => void; naturalWidth = W; naturalHeight = H; set src(_v: string) { queueMicrotask(() => this.onload?.()) } })

async function run() {
  const logs: string[] = []
  vi.useFakeTimers()
  const p = enableTrialByVision('k', 'd1', { log: m => logs.push(m) })
  await vi.runAllTimersAsync()
  const ok = await p
  vi.useRealTimers()
  return { ok, logs }
}

beforeEach(() => {
  Object.assign(phone, { scroll: 0, trialY: 480, on: false, sheet: false, info: true, style: 'blue', stuck: false, toggleTaps: 0, shareTaps: 0, closeTaps: 0 })
  Object.assign(brain, { on: false, says: 'stop', asked: 0 })
  shots.clear()
})

describe('Reel d’essai sur iPhone simulé', () => {
  it('interrupteur visible et éteint : un tap, fenêtre d’info fermée, allumé et vérifié — Share jamais touché', async () => {
    const { ok, logs } = await run()
    expect(ok).toBe(true)
    expect(phone).toMatchObject({ on: true, sheet: false, toggleTaps: 1, closeTaps: 1, shareTaps: 0 })
    expect(logs.some(l => l.includes('vérifié à l’écran'))).toBe(true)
  })
  it('ligne « Trial » sous l’écran : la page est défilée jusqu’à elle', async () => {
    phone.trialY = 900
    const { ok } = await run()
    expect(ok).toBe(true)
    expect(phone.scroll).toBeGreaterThan(0)
    expect(phone).toMatchObject({ on: true, toggleTaps: 1, shareTaps: 0 })
  })
  it('page arrivée déjà défilée trop bas : on remonte jusqu’à la ligne', async () => {
    phone.trialY = 500; phone.scroll = 2   // ligne passée au-dessus de l'écran (page défilée par l'étape du lieu)
    const { ok } = await run()
    expect(ok).toBe(true)
    expect(phone).toMatchObject({ on: true, shareTaps: 0 })
  })
  it('sans fenêtre d’info : même résultat', async () => {
    phone.info = false
    const { ok } = await run()
    expect(ok).toBe(true)
    expect(phone).toMatchObject({ on: true, toggleTaps: 1, closeTaps: 0, shareTaps: 0 })
  })
  it('déjà allumé à l’arrivée : éteint puis rallumé pour le prouver, il finit ALLUMÉ', async () => {
    phone.on = true
    const { ok } = await run()
    expect(ok).toBe(true)
    expect(phone).toMatchObject({ on: true, toggleTaps: 2, shareTaps: 0 })
  })
  it('compte sans Reel d’essai (pas de ligne « Trial ») : refus, rien n’est touché', async () => {
    phone.trialY = null
    const { ok, logs } = await run()
    expect(ok).toBe(false)
    expect(phone).toMatchObject({ toggleTaps: 0, shareTaps: 0 })
    expect(logs.some(l => l.includes('indisponible sur ce compte'))).toBe(true)
  })
  it('interrupteur qui ne réagit pas : refus (jamais « allumé » à tort)', async () => {
    phone.stuck = true
    const { ok, logs } = await run()
    expect(ok).toBe(false)
    expect(phone).toMatchObject({ on: false, shareTaps: 0 })
    expect(logs.some(l => l.includes('non confirmé allumé'))).toBe(true)
  })
  it('interrupteur sans couleur : sans IA, refus ; avec l’IA qui confirme, accepté', async () => {
    phone.style = 'mono'
    expect((await run()).ok).toBe(false)
    expect(phone.shareTaps).toBe(0)
    Object.assign(phone, { on: false, info: true, sheet: false, scroll: 0, toggleTaps: 0 })
    Object.assign(brain, { on: true, says: 'done' })
    const { ok } = await run()
    expect(ok).toBe(true)
    expect(phone).toMatchObject({ on: true, toggleTaps: 1, shareTaps: 0 })
    expect(brain.asked).toBe(1)
  })
  it('interrupteur sans couleur et IA qui doute : refus', async () => {
    phone.style = 'mono'; Object.assign(brain, { on: true, says: 'stop' })
    expect((await run()).ok).toBe(false)
    expect(phone.shareTaps).toBe(0)
  })
})
