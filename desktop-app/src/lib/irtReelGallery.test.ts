// Photo de Story publiée en REEL (signalé par le propriétaire le 03/12/2026, avec la description du Reel) : la vidéo
// envoyée n'était pas encore dans la pellicule de l'iPhone, et le posting tapait « le média le plus récent » de la
// galerie sans regarder ce que c'était — la photo de Story restée en 1re place. Ici : la règle pure (une vidéo porte sa
// durée sur sa vignette, une photo jamais), puis un iPhone SIMULÉ dont la galerie « New reel » montre d'abord une photo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const W = 406, H = 720
const w = (text: string, cx: number, cy: number) => ({ text, cx, cy, x: cx - 10, y: cy - 6, w: 20, h: 12, conf: 90 })
const line = (y: number, x0: number, ...t: string[]) => t.map((s, i) => w(s, x0 + i * 46, y))

// Galerie « New reel » : « Recents » à y = 174 → 1re rangée de 203 à 440, 3 colonnes de 135 px ; appareil photo en 1re
// case, le média le plus récent dans la 2e. La 3e case et la 2e rangée sont d'anciennes VIDÉOS (durées « 0:14 », « 0:21 »).
const gallery = (first: 'video' | 'photo') => [
  ...line(57, 180, 'New', 'reel'), w('Recents', 52, 174), w('Select', 348, 174),
  ...(first === 'video' ? [w('0:09', 240, 424)] : []), w('0:14', 376, 424), w('0:21', 240, 660),
  ...line(689, 44, 'STORY', 'INSTANTS', 'REEL', 'LIVE'),
]

// ── iPhone simulé : la vidéo envoyée arrive dans la pellicule à la N-ième ouverture de la galerie (jamais = Infinity) ──
const phone = { opens: 0, videoAtOpen: Infinity, taps: [] as { x: number; y: number }[] }
const shots = new Map<string, 'video' | 'photo'>()
let shotN = 0
vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('./iremotech', async importOriginal => ({
  ...await importOriginal<typeof import('./iremotech')>(),
  snapshot: async () => { const id = `data:sim/${++shotN}`; shots.set(id, phone.opens >= phone.videoAtOpen ? 'video' : 'photo'); return id },
  sendAction: async (_k: string, _d: string, a: { type: string; x?: number; y?: number; target?: string }) => {
    if (a.type === 'open_app' && a.target === 'instagram_reel') phone.opens++
    if ((a.type === 'tap' || a.type === 'double_tap') && a.x != null && a.y != null) phone.taps.push({ x: a.x, y: a.y })
    return true
  },
  deviceIp: async () => null, deviceStopped: () => false, lastSnapError: () => null,
}))
vi.mock('./ocr', () => ({
  // lecture de l'écran entier, ou resserrée sur une zone (cropX / cropY en fractions) : seuls les mots de la zone reviennent
  ocrWords: async (shot: string, _c: unknown, o?: { cropX?: [number, number]; cropY?: [number, number] }) => gallery(shots.get(shot)!)
    .filter(x => (!o?.cropY || (x.cy >= o.cropY[0] * H && x.cy <= o.cropY[1] * H)) && (!o?.cropX || (x.cx >= o.cropX[0] * W && x.cx <= o.cropX[1] * W))),
  // 40 = case de l'appareil photo sombre (1re case), autres cases ni noires (galerie vide) ni blanches (sélection multiple)
  meanLuma: async () => 40,
  pixelRgb: async () => [0, 0, 0], findBlueButton: async () => null, findBlueDots: async () => [], findWhiteDisks: async () => [], findAssistiveTouch: async () => null,
}))
// IA de second avis (coupée par défaut) : `answer` = ce qu'elle répond à « vois-tu une durée de vidéo sur cette case ? »
const brain = { on: false, answer: 'stop' as 'stop' | 'done', asked: 0 }
vi.mock('./visionBrain', async importOriginal => ({
  ...await importOriginal<typeof import('./visionBrain')>(),
  hasVisionBrain: () => brain.on, visionBrainName: () => 'Claude', askBrain: async () => { brain.asked++; return { kind: brain.answer, reason: '' } },
}))

import { durationInRect, postReelByVision, MEDIA_NOT_ARRIVED } from './iremotechVision'

vi.stubGlobal('Image', class { onload?: () => void; onerror?: () => void; naturalWidth = W; naturalHeight = H; set src(_v: string) { queueMicrotask(() => this.onload?.()) } })
/** Laisse tourner le posting jusqu'au bout en faisant passer le temps simulé (attentes de plusieurs dizaines de secondes). */
async function settle<T>(p: Promise<T>): Promise<T> {
  let done = false
  void p.then(() => { done = true }, () => { done = true })
  for (let i = 0; i < 3000 && !done; i++) await vi.advanceTimersByTimeAsync(2000)
  return p
}
const inFirstRow = (t: { x: number; y: number }) => t.y > 203 && t.y < 440

describe('une vidéo porte sa durée sur sa vignette, une photo jamais', () => {
  const cell2 = { x0: 135, x1: 270, y0: 203, y1: 440 }
  it('durée dans la case visée = vidéo', () => {
    expect(durationInRect(gallery('video'), cell2)).toBe(true)
  })
  it('photo dans la case visée : les durées des AUTRES cases (voisine, rangée du dessous) ne comptent pas', () => {
    expect(durationInRect(gallery('photo'), cell2)).toBe(false)
    expect(durationInRect(gallery('photo'), { x0: 270, x1: 406, y0: 203, y1: 440 })).toBe(true)
  })
  it('l’heure de la barre du haut, un compteur ou un texte ne sont pas une durée de vidéo dans la case', () => {
    expect(durationInRect([w('10:42', 200, 11), w('412', 240, 400), w('12:3', 240, 410), w('0:061', 240, 420)], cell2)).toBe(false)
    expect(durationInRect([w('1:02', 150, 430)], cell2)).toBe(true)
  })
})

describe('iPhone simulé : galerie « New reel » dont le média le plus récent est une PHOTO', () => {
  beforeEach(() => { vi.useFakeTimers(); Object.assign(phone, { opens: 0, videoAtOpen: Infinity, taps: [] }); Object.assign(brain, { on: false, answer: 'stop', asked: 0 }); shots.clear() })
  afterEach(() => { vi.useRealTimers() })

  it('la vidéo n’arrive jamais : RIEN n’est tapé dans la galerie, rien n’est publié, le journal dit pourquoi', async () => {
    const logs: string[] = []
    const ok = await settle(postReelByVision('k', 'dev-photo', { caption: 'ma description' }, { log: m => logs.push(m) }))
    expect(ok).toBe(false)
    expect(phone.taps.filter(inFirstRow)).toEqual([])
    expect(logs.some(l => l.includes(MEDIA_NOT_ARRIVED))).toBe(true)
    expect(logs.filter(l => l.includes('pas encore arrivée')).length).toBe(3)        // 3 attentes avant d'abandonner
    expect(logs.some(l => /Share|partagé/i.test(l))).toBe(false)
  })

  it('la vidéo arrive pendant l’attente : elle est tapée (case après l’appareil photo), pas la photo', async () => {
    phone.videoAtOpen = 2   // 1re ouverture : encore la photo ; à la relecture, la vidéo est là
    const logs: string[] = []
    await settle(postReelByVision('k', 'dev-late', {}, { log: m => logs.push(m) }))
    expect(logs.filter(l => l.includes('pas encore arrivée')).length).toBe(1)
    expect(logs.some(l => l.includes('durée lue'))).toBe(true)
    expect(logs.some(l => l.includes(MEDIA_NOT_ARRIVED))).toBe(false)
    const first = phone.taps.find(inFirstRow)!
    expect(first.x).toBeGreaterThan(135); expect(first.x).toBeLessThan(270)          // 2e case : le média le plus récent
  })

  it('durée illisible (vignette très claire) mais l’IA la voit : la vidéo n’est pas refusée à tort, sans attente', async () => {
    Object.assign(brain, { on: true, answer: 'done' })
    const logs: string[] = []
    await settle(postReelByVision('k', 'dev-bright', {}, { log: m => logs.push(m) }))
    expect(logs.some(l => l.includes('durée vue par Claude'))).toBe(true)
    expect(logs.some(l => l.includes('pas encore arrivée'))).toBe(false)
    expect(phone.taps.some(inFirstRow)).toBe(true)
  })

  it('photo en tête et l’IA ne voit pas de durée non plus : toujours refusé (« pas sûr » = non)', async () => {
    Object.assign(brain, { on: true, answer: 'stop' })
    const logs: string[] = []
    const ok = await settle(postReelByVision('k', 'dev-photo2', {}, { log: m => logs.push(m) }))
    expect(ok).toBe(false)
    expect(phone.taps.filter(inFirstRow)).toEqual([])
    expect(brain.asked).toBeGreaterThanOrEqual(2)                                     // au 1er refus, puis avant d'abandonner
    expect(logs.some(l => l.includes(MEDIA_NOT_ARRIVED))).toBe(true)
  })

  it('vidéo déjà là : aucune attente', async () => {
    phone.videoAtOpen = 1
    const logs: string[] = []
    await settle(postReelByVision('k', 'dev-ok', {}, { log: m => logs.push(m) }))
    expect(logs.some(l => l.includes('pas encore arrivée'))).toBe(false)
    expect(phone.taps.some(inFirstRow)).toBe(true)
  })
})
