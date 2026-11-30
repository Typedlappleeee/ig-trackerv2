// Accès aux photos sur un iPhone NEUF (journal du 30/11/2026 : 11 iPhones KENZAFR, 126 posts). L'alerte iOS « Would Like
// to Access Your Photo Library » était prise pour la feuille d'Instagram (« Continue » tapé en boucle), puis l'IA de
// secours tapait « Don't Allow » : galerie vide, tous les posts suivants ratés. Ici : les règles pures, puis un iPhone
// SIMULÉ qui rejoue l'enchaînement feuille → alerte photos → alerte caméra.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const W = 406, H = 720
const w = (text: string, cx: number, cy: number) => ({ text, cx, cy, x: cx - 10, y: cy - 6, w: 20, h: 12, x0: cx - 10, x1: cx + 10, y0: cy - 6, y1: cy + 6, conf: 90 })
const line = (y: number, x0: number, ...t: string[]) => t.map((s, i) => w(s, x0 + i * 46, y))

// alerte iOS 17 et plus (haute : aperçu des photos, 3 boutons empilés — lus « Allow, Full, Access, Don't, Allow » en vrai)
const photoAlert = () => [
  ...line(214, 96, '“Instagram”', 'Would', 'Like', 'to'), ...line(236, 110, 'Access', 'Your', 'Photo', 'Library'),
  ...line(272, 70, 'This', 'lets', 'you', 'share', 'photos', 'from'), ...line(290, 80, 'your', 'library', 'and', 'camera', 'roll.'),
  ...line(330, 120, '212', 'Photos,', '38', 'Videos'),
  ...line(545, 150, 'Limit', 'Access…'), ...line(592, 130, 'Allow', 'Full', 'Access'), ...line(639, 160, "Don't", 'Allow'),
]
// alerte caméra : petite, 2 boutons côte à côte ; son texte parle de « photos » et de « videos »
const cameraAlert = (ok = 'OK') => [
  ...line(300, 96, '“Instagram”', 'Would', 'Like', 'to'), ...line(322, 120, 'Access', 'the', 'Camera'),
  ...line(350, 70, 'This', 'lets', 'you', 'take', 'photos', 'and'), ...line(368, 110, 'record', 'videos.'),
  w("Don't", 108, 420), w('Allow', 150, 420), w(ok, 300, 420),
]
const explainer = () => [...line(250, 60, 'Allow', 'Instagram', 'to', 'access', 'your'), ...line(276, 110, 'photos', 'and', 'videos'), w('Continue', 203, 664)]
const denied = () => [...line(40, 170, 'New', 'reel'), ...line(300, 60, 'Please', 'allow', 'access', 'to', 'your', 'photos'), ...line(442, 130, 'Enable', 'library', 'access')]
const gallery = () => [...line(57, 180, 'New', 'reel'), w('Recents', 52, 174), w('Cancel', 348, 174), w('0:06', 240, 424), w('0:14', 376, 424), ...line(689, 44, 'STORY', 'INSTANTS', 'REEL', 'LIVE')]

// ── iPhone simulé ───────────────────────────────────────────────────────────────────────────────────────────────
type Screen = 'explainer' | 'photos' | 'camera' | 'gallery'
const phone = { screen: 'explainer' as Screen, taps: [] as string[], denied: false, limited: false, singleTapIgnored: true, lastTapAt: 0, lastTapKey: '' }
const shots = new Map<string, Screen>()
let shotN = 0, now = 0
const wordsOf = (sc: Screen) => sc === 'explainer' ? explainer() : sc === 'photos' ? [...explainer(), ...photoAlert()] : sc === 'camera' ? cameraAlert() : gallery()
function press(x: number, y: number, effective: boolean) {
  const p = phone
  if (p.screen === 'explainer') { if (Math.abs(y - 664) < 30) { p.screen = 'photos'; p.taps.push('continue') } return }
  if (p.screen === 'photos') {
    if (!effective) { p.taps.push('ignored'); return }
    if (Math.abs(y - 592) < 20) { p.screen = 'camera'; p.taps.push('full') }
    else if (Math.abs(y - 639) < 20) { p.denied = true; p.screen = 'gallery'; p.taps.push('dont') }
    else if (Math.abs(y - 545) < 20) { p.limited = true; p.screen = 'gallery'; p.taps.push('limit') }
    return
  }
  if (p.screen === 'camera') {
    if (!effective) { p.taps.push('ignored'); return }
    if (Math.abs(y - 420) < 20 && x > 240) { p.screen = 'gallery'; p.taps.push('cam-ok') }
    else if (Math.abs(y - 420) < 20 && x < 200) { p.screen = 'gallery'; p.taps.push('cam-dont') }
    return
  }
  p.taps.push(`gallery@${x},${y}`)
}
function act(a: { type: string; x?: number; y?: number }) {
  if (a.x == null || a.y == null) return
  now += 300
  if (a.type === 'double_tap') { press(a.x, a.y, true); return }
  if (a.type !== 'tap') return
  // une alerte iOS ignore un tap isolé : seul le 2e tap rapproché au même endroit passe (comme sur les vrais iPhones)
  const k = `${a.x},${a.y}`, close = phone.lastTapKey === k && now - phone.lastTapAt < 1000
  phone.lastTapKey = k; phone.lastTapAt = now
  const alert = phone.screen === 'photos' || phone.screen === 'camera'
  press(a.x, a.y, !alert || !phone.singleTapIgnored || close)
}
const brain = { asked: 0 }

vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('./iremotech', async importOriginal => ({
  ...await importOriginal<typeof import('./iremotech')>(),
  snapshot: async () => { now += 3000; const id = `data:sim/${++shotN}`; shots.set(id, phone.screen); return id },
  sendAction: async (_k: string, _d: string, a: Parameters<typeof act>[0]) => { act(a); return true },
  deviceIp: async () => null, deviceStopped: () => false, lastSnapError: () => null,
}))
vi.mock('./ocr', () => ({
  ocrWords: async (shot: string, _c: unknown, o?: { invert?: boolean; cropY?: [number, number] }) => o?.invert ? [] : wordsOf(shots.get(shot)!).filter(x => !o?.cropY || (x.cy >= o.cropY[0] * H && x.cy <= o.cropY[1] * H)),
  pixelRgb: async () => [0, 0, 0], findBlueButton: async () => null, findBlueDots: async () => [], findWhiteDisks: async () => [], meanLuma: async () => 0, findAssistiveTouch: async () => null,
}))
vi.mock('./visionBrain', async importOriginal => ({
  ...await importOriginal<typeof import('./visionBrain')>(),
  hasVisionBrain: () => true, visionBrainName: () => 'Claude', askBrain: async () => { brain.asked++; return { kind: 'stop', reason: '' } },
}))

import { photoAlertTarget, iosAlertStep, photoExplainer, explainerLevel, photoDeniedLink, photoPromptShown, reelGalleryEmpty, reelGrid, screenKey, sameScreen, homeScreenShown, grantPhotoAccessIfAsked, brainNavigate, photoJustGranted } from './iremotechVision'
import { buttonsFrom, parseBrain } from './visionBrain'
import { snapErrorLabel } from './iremotech'
import { phoneAlerts } from './irtServer'

vi.stubGlobal('Image', class { onload?: () => void; onerror?: () => void; naturalWidth = W; naturalHeight = H; set src(_v: string) { queueMicrotask(() => this.onload?.()) } })
describe('alerte iOS « accès aux photos » : reconnue à ses boutons', () => {
  it('vise « Allow Full Access », jamais « Limit Access… » ni « Don\'t Allow »', () => {
    expect(photoAlertTarget(photoAlert(), W)).toEqual({ x: 203, y: 592 })
  })
  it('alerte posée sur la feuille d’Instagram : c’est l’alerte qui gagne (avant : « Continue » en boucle)', () => {
    const scr = [...explainer(), ...photoAlert()]
    expect(iosAlertStep(scr, W, H)).toMatchObject({ kind: 'photos', y: 592 })
    expect(photoExplainer(scr, W, H)).toBe(false)
  })
  it('« full access » dans le texte de l’alerte : on prend quand même la ligne du bouton', () => {
    const scr = [...photoAlert(), ...line(380, 60, 'gives', 'full', 'access', 'to', 'all', 'items')]
    expect(photoAlertTarget(scr, W)?.y).toBe(592)
  })
  it('ancien iOS : « Allow Access to All Photos »', () => {
    const scr = [...line(214, 96, '“Instagram”', 'Would', 'Like', 'to'), ...line(236, 110, 'Access', 'Your', 'Photos'), ...line(420, 130, 'Select', 'Photos…'), ...line(466, 70, 'Allow', 'Access', 'to', 'All', 'Photos'), ...line(512, 160, "Don't", 'Allow')]
    expect(photoAlertTarget(scr, W)?.y).toBe(466)
  })
  it('page « Photos » des Réglages iOS, ou simple texte : pas une alerte', () => {
    expect(photoAlertTarget([...line(60, 150, 'Photos'), ...line(200, 30, 'None'), ...line(244, 30, 'Limited', 'Access'), ...line(288, 30, 'Full', 'Access')], W)).toBeNull()
    expect(photoAlertTarget([...line(300, 40, 'I', 'would', 'give', 'you', 'full', 'access')], W)).toBeNull()
    expect(photoAlertTarget(gallery(), W)).toBeNull()
  })
})

describe('autres alertes iOS', () => {
  it('caméra : bouton de droite (« OK » ou « Allow »), même si son texte parle de photos', () => {
    expect(iosAlertStep(cameraAlert(), W, H)).toMatchObject({ kind: 'allow', x: 300, y: 420 })
    expect(iosAlertStep(cameraAlert('Allow'), W, H)).toMatchObject({ kind: 'allow', x: 300, y: 420 })
  })
  it('notifications / contacts : « Don\'t Allow »', () => {
    const scr = [...line(300, 96, '“Instagram”', 'Would', 'Like', 'to'), ...line(322, 120, 'Send', 'You', 'Notifications'), w("Don't", 108, 420), w('Allow', 150, 420), w('Allow', 300, 420)]
    expect(iosAlertStep(scr, W, H)).toMatchObject({ kind: 'deny', y: 420 })
    expect(iosAlertStep(scr, W, H)!.x).toBeLessThan(W / 2)
  })
  it('une légende « I would like… » sans bouton d’alerte : rien n’est tapé', () => {
    expect(iosAlertStep([...line(300, 40, 'I', 'would', 'like', 'to', 'see', 'you')], W, H)).toBeNull()
    expect(photoPromptShown([...line(300, 40, 'I', 'would', 'like', 'to', 'see', 'you'), w('Share', 330, 690)], W, H)).toBe(false)
  })
  it('« would like to paste » (notre collage de la légende) : « Allow Paste »', () => {
    const scr = [...line(300, 96, '“Instagram”', 'would', 'like', 'to'), ...line(322, 120, 'paste', 'from', '“iRemotech”'), w("Don't", 90, 420), w('Allow', 130, 420), w('Paste', 172, 420), w('Allow', 290, 420), w('Paste', 330, 420)]
    expect(iosAlertStep(scr, W, H)).toMatchObject({ kind: 'allow', x: 290, y: 420 })
  })
  it('confirmation des Réglages iOS (« Allow Full Access » / « Cancel »)', () => {
    const scr = [...line(300, 60, 'Allow', 'Full', 'Access', 'to', 'Your', 'Photo', 'Library?'), ...line(520, 130, 'Allow', 'Full', 'Access'), ...line(566, 180, 'Cancel')]
    expect(photoAlertTarget(scr, W)?.y).toBe(520)
  })
  it('titre « photos » sans ses boutons : jamais « Don\'t Allow » à la place', () => {
    const scr = [...line(214, 96, '“Instagram”', 'Would', 'Like', 'to'), ...line(236, 110, 'Access', 'Your', 'Photo', 'Library'), ...line(639, 160, "Don't", 'Allow')]
    expect(iosAlertStep(scr, W, H)).toBeNull()
  })
})

describe('écrans d’Instagram', () => {
  it('feuille « Allow Instagram to access your photos and videos »', () => {
    expect(photoExplainer(explainer(), W, H)).toBe(true); expect(explainerLevel(explainer(), W, H)).toBe(2)
    expect(photoExplainer(gallery(), W, H)).toBe(false)
    // titre lu en partie : niveau 1 (on ne tapera que si « Continue » est lu)
    expect(explainerLevel(explainer().filter(x => !/^(Instagram|photos)$/.test(x.text)), W, H)).toBe(1)
  })
  it('une LÉGENDE qui contient ces mots, sur la page de partage : jamais prise pour une demande d’accès', () => {
    const share = [...line(40, 180, 'New', 'reel'), ...line(250, 40, 'allow', 'me', 'full', 'access', 'to'), ...line(276, 40, 'your', 'photos', 'and', 'videos', 'please'), ...line(300, 40, 'enable', 'library', 'access'), ...line(420, 60, 'Tag', 'people'), ...line(474, 60, 'Add', 'location'), w('Share', 330, 690), w('Save', 70, 690), w('draft', 110, 690)]
    expect(photoPromptShown(share, W, H)).toBe(false)
    expect(photoDeniedLink(share, W, H)).toBeNull()
    expect(explainerLevel(share, W, H)).toBe(0)
  })
  it('accès refusé : lien « Enable library access »', () => {
    expect(photoDeniedLink(denied(), W, H)).toMatchObject({ y: 442 })
    expect(photoDeniedLink(gallery(), W, H)).toBeNull()
    expect(photoDeniedLink([...line(400, 60, 'Choose', 'from', 'library')], W, H)).toBeNull()
  })
  it('galerie vide = cases noires et aucune durée lue', () => {
    const g = reelGrid(gallery(), W, H)
    expect(g.gridTop).toBe(174 + 29)
    expect(reelGalleryEmpty(gallery(), g.gridTop, [28, 0, 0])).toBe(false)      // des durées « 0:06 » sont lues
    const empty = gallery().filter(x => !/^\d:\d\d$/.test(x.text))
    expect(reelGalleryEmpty(empty, g.gridTop, [28, 2, 4])).toBe(true)             // appareil photo + cases noires
    expect(reelGalleryEmpty(empty, g.gridTop, [28, 90, 3])).toBe(false)           // une vignette claire après l'appareil photo
    expect(reelGalleryEmpty(empty, g.gridTop, [120, 0, 0])).toBe(false)           // une seule vidéo, en 1re case
  })
  it('même écran relu deux fois / écran qui a changé', () => {
    const a = screenKey(gallery()), b = screenKey([...gallery(), w('xq', 10, 10)])
    expect(sameScreen(a, b)).toBe(true)
    expect(sameScreen(a, screenKey(explainer()))).toBe(false)
    expect(sameScreen(['next'], ['next'])).toBe(false)   // presque pas de texte : jamais « identique »
  })
  it('écran d’accueil des iPhones KENZAFR (libellés lus en vrai)', () => {
    expect(homeScreenShown(['Podcasts', 'Fitness', 'Watch', 'Find', 'My'].map(text => ({ text })))).toBe(true)
    expect(homeScreenShown(['New', 'reel', 'Recents', 'STORY'].map(text => ({ text })))).toBe(false)
  })
})

describe('IA de secours : ne refuse jamais l’accès aux photos', () => {
  const btns = buttonsFrom([...photoAlert()], H)
  const id = (t: string) => btns.find(b => b.text === t)!.id
  it('« Don\'t » et « Limit » refusés sur l’alerte photos (avant : l’IA tapait « Don\'t Allow »)', () => {
    expect(parseBrain(`{"action":"tap","id":${id("Don't")}}`, btns, W, H)).toBeNull()
    expect(parseBrain(`{"action":"tap","id":${id('Limit')}}`, btns, W, H)).toBeNull()
    expect(parseBrain(`{"action":"tap","id":${id("Don't")}}`, btns, W, H, { allowPhotos: true })).toBeNull()
  })
  it('« Don\'t Allow » reste possible sur les notifications', () => {
    const n = buttonsFrom([...line(300, 96, 'Would', 'Like', 'to'), ...line(322, 120, 'Send', 'You', 'Notifications'), w("Don't", 108, 420), w('Allow', 300, 420)], H)
    expect(parseBrain(`{"action":"tap","id":${n.find(b => b.text === "Don't")!.id}}`, n, W, H)?.kind).toBe('tap')
    expect(parseBrain(`{"action":"tap","id":${n.find(b => b.text === 'Allow')!.id}}`, n, W, H, { allowPhotos: true })).toBeNull()
  })
  it('« Enable library access » : seulement avec la consigne « rends l’accès aux photos »', () => {
    const d = buttonsFrom(denied(), H), en = d.find(b => b.text === 'Enable')!.id
    expect(parseBrain(`{"action":"tap","id":${en}}`, d, W, H)).toBeNull()
    expect(parseBrain(`{"action":"tap","id":${en}}`, d, W, H, { allowPhotos: true })?.kind).toBe('tap')
  })
})

describe('iPhone simulé : feuille d’Instagram → alerte photos → alerte caméra', () => {
  const logs: string[] = []
  const hooks = { log: (m: string) => { logs.push(m) }, shouldStop: () => false }
  beforeEach(() => { Object.assign(phone, { screen: 'explainer', taps: [], denied: false, limited: false, singleTapIgnored: true, lastTapAt: 0, lastTapKey: '' }); logs.length = 0; brain.asked = 0; shots.clear() })

  it('accès complet accordé, caméra autorisée, jamais « Don\'t Allow » ni « Limit Access »', async () => {
    await grantPhotoAccessIfAsked('k', 'dev1', hooks)
    expect(phone.screen).toBe('gallery')
    expect(phone.denied || phone.limited).toBe(false)
    expect(phone.taps.filter(t => t === 'continue')).toHaveLength(1)   // avant : « Continue » 4 fois par appel, sans fin
    expect(phone.taps).toContain('full'); expect(phone.taps).toContain('cam-ok')
    expect(phone.taps.some(t => t.startsWith('gallery@'))).toBe(false)  // aucun tap perdu sur la galerie dessous
    expect(photoJustGranted('dev1')).toBe(true)
    expect(logs.join('\n')).toContain('accès aux photos accordé')
  }, 20_000)
  it('alerte qui accepte un tap simple : un seul tap, rien de plus', async () => {
    phone.singleTapIgnored = false; phone.screen = 'photos'
    await grantPhotoAccessIfAsked('k', 'dev2', hooks)
    expect(phone.taps).toEqual(['full', 'cam-ok'])
  }, 20_000)
  it('l’IA appelée avec l’alerte à l’écran : les règles répondent, l’IA n’est pas consultée pour ça', async () => {
    phone.screen = 'photos'
    await brainNavigate('k', 'dev3', 'Leave whatever is on screen', hooks, 3)
    expect(phone.denied || phone.limited).toBe(false)
    expect(phone.taps).toContain('full')
  }, 20_000)
})

describe('journal et alertes', () => {
  it('raison d’une capture refusée', () => {
    expect(snapErrorLabel(429, 'snapshot 429 — {"code":"rate_limited","retry_after":20}')).toBe('429 rate_limited')
    expect(snapErrorLabel(undefined, 'snapshot 503 — {"code":"device_offline"}')).toBe('503 device_offline')
    expect(snapErrorLabel(undefined, undefined)).toBe('sans réponse')
  })
  it('« Instagram n’a pas accès aux photos » = alerte rouge de l’iPhone', () => {
    const r = phoneAlerts([{ d: 'dev', p: 'KENZAFR5', c: '@a', ok: false, e: 'Instagram n’a pas accès aux photos de cet iPhone (Réglages › Instagram › Photos › Accès complet)', at: 1, j: 0 } as never, { d: 'dev', p: 'KENZAFR5', c: '@a', ok: false, e: 'publication interrompue', at: 2, j: 1 } as never])
    expect(r).toHaveLength(1); expect(r[0].phone).toBe('KENZAFR5')
  })
})
