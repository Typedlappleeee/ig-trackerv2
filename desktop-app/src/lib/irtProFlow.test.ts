// Passage en compte professionnel sur un iPhone SIMULÉ (écrans inventés d'après le parcours connu d'Instagram, 406 × 720) :
// le pilote lit chaque écran avant chaque tap, ne tape jamais « Business » ni « Switch to personal account », et ne dit
// « fait » que si la page finale ou les réglages le confirment.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const W = 406, H = 720
const w = (text: string, cx: number, cy: number) => ({ text, cx, cy, x: cx - 10, y: cy - 6, w: 20, h: 12, conf: 90 })
const l = (y: number, x0: number, ...t: string[]) => t.map((s, i) => w(s, x0 + i * 58, y))

type Scr = 'feed' | 'profile' | 'settings' | 'acct' | 'intro1' | 'intro2' | 'intro3' | 'category' | 'type' | 'setup' | 'mystery'
const phone = { scr: 'feed' as Scr, pro: false, scroll: 0, cat: false, type: false, taps: [] as { scr: Scr; x: number; y: number }[], mysteryAfterSwitch: false }
const PROFILE = [...l(150, 150, '12', '340', '95'), ...l(170, 150, 'posts', 'followers', 'following'), ...l(300, 60, 'Edit', 'profile'), ...l(300, 240, 'Share', 'profile')]
function screen(): ReturnType<typeof w>[] {
  switch (phone.scr) {
    case 'feed': return [...l(96, 40, 'Your', 'story'), ...l(400, 60, 'Liked', 'by', 'someone')]
    case 'profile': return phone.pro ? [...PROFILE, ...l(250, 40, 'Professional', 'dashboard')] : PROFILE
    case 'settings': return [...l(64, 120, 'Settings', 'and', 'activity'), ...l(200, 60, 'Saved'), ...l(260, 60, 'Account', 'privacy'),
      ...(phone.scroll >= 2 ? (phone.pro ? l(420, 60, 'Creator', 'tools', 'and', 'controls') : l(420, 60, 'Account', 'type', 'and', 'tools')) : [])]
    case 'acct': return [...l(64, 100, 'Account', 'type', 'and', 'tools'), ...(phone.pro ? l(200, 40, 'Switch', 'to', 'personal', 'account') : l(200, 40, 'Switch', 'to', 'professional', 'account'))]
    case 'intro1': case 'intro2': case 'intro3': return [...l(300, 80, 'Get', 'professional', 'tools'), w('Continue', 203, 660)]
    case 'category': return [...l(120, 60, 'What', 'best', 'describes', 'you?'), w('Done', 350, 64), w('Artist', 60, 260), ...l(320, 60, 'Digital', 'creator'), ...l(380, 60, 'Personal', 'blog')]
    case 'type': return [...l(120, 60, 'Are', 'you', 'a', 'creator?'), w('Creator', 60, 300), w('Business', 60, 380), w('Next', 203, 660)]
    case 'setup': return [...l(120, 40, 'Set', 'up', 'your', 'professional', 'account'), ...l(170, 40, '0', 'of', '4', 'steps', 'complete')]
    case 'mystery': return [...l(300, 60, 'Something', 'nobody', 'has', 'seen')]
  }
}
const near = (a: number, b: number, d = 24) => Math.abs(a - b) <= d
function tapAt(x: number, y: number) {
  const s = phone.scr
  phone.taps.push({ scr: s, x, y })
  if (s === 'feed' && y > H * 0.9 && x > W * 0.7) phone.scr = 'profile'
  else if (s === 'profile' && y < H * 0.12 && x > W * 0.85) { phone.scr = 'settings'; phone.scroll = 0 }
  else if (s === 'settings' && phone.scroll >= 2 && near(y, 420)) phone.scr = 'acct'
  else if (s === 'settings' && y < H * 0.12 && x < W * 0.2) phone.scr = 'profile'
  else if (s === 'acct' && near(y, 200) && !phone.pro) phone.scr = phone.mysteryAfterSwitch ? 'mystery' : 'intro1'
  else if (s === 'acct' && y < H * 0.12 && x < W * 0.2) phone.scr = 'settings'
  else if (s === 'intro1' && near(y, 660)) phone.scr = 'intro2'
  else if (s === 'intro2' && near(y, 660)) phone.scr = 'intro3'
  else if (s === 'intro3' && near(y, 660)) phone.scr = 'category'
  else if (s === 'category' && near(y, 320)) phone.cat = true
  else if (s === 'category' && near(y, 64) && x > W * 0.7 && phone.cat) phone.scr = 'type'
  else if (s === 'type' && near(y, 300)) phone.type = true
  else if (s === 'type' && near(y, 660) && phone.type) { phone.pro = true; phone.scr = 'setup' }
  else if (s === 'setup' && y < H * 0.12 && x > W * 0.8) phone.scr = 'profile'
}

vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('./iremotech', async importOriginal => ({
  ...await importOriginal<typeof import('./iremotech')>(),
  snapshot: async () => 'data:sim',
  sendAction: async (_k: string, _d: string, a: { type: string; x?: number; y?: number }) => {
    if ((a.type === 'tap' || a.type === 'double_tap') && a.x != null && a.y != null) tapAt(a.x, a.y)
    if (a.type === 'swipe' && phone.scr === 'settings') phone.scroll++
    return true
  },
  deviceIp: async () => null, deviceStopped: () => false, lastSnapError: () => null,
}))
vi.mock('./ocr', () => ({
  ocrWords: async () => screen(), meanLuma: async () => 120, pixelRgb: async () => [0, 0, 0],
  findBlueButton: async () => null, findBlueDots: async () => [], findWhiteDisks: async () => [], findAssistiveTouch: async () => null,
}))
vi.mock('./visionBrain', async importOriginal => ({ ...await importOriginal<typeof import('./visionBrain')>(), hasVisionBrain: () => false, visionBrainName: () => '—', askBrain: async () => null }))

import { switchToProByVision } from './iremotechVision'

vi.stubGlobal('Image', class { onload?: () => void; naturalWidth = W; naturalHeight = H; set src(_v: string) { queueMicrotask(() => this.onload?.()) } })
async function settle<T>(p: Promise<T>): Promise<T> {
  let done = false
  void p.then(() => { done = true }, () => { done = true })
  for (let i = 0; i < 2000 && !done; i++) await vi.advanceTimersByTimeAsync(1000)
  return p
}

describe('iPhone simulé : passage en compte professionnel', () => {
  beforeEach(() => { vi.useFakeTimers(); Object.assign(phone, { scr: 'feed', pro: false, scroll: 0, cat: false, type: false, taps: [], mysteryAfterSwitch: false }) })
  afterEach(() => { vi.useRealTimers() })

  it('compte personnel : tout le parcours, type Creator, confirmé par la page finale, retour au profil', async () => {
    const logs: string[] = []
    expect(await settle(switchToProByVision('k', 'd1', { log: m => logs.push(m) }))).toBe('done')
    expect(phone.pro).toBe(true); expect(phone.scr).toBe('profile')
    expect(phone.taps.some(t => t.scr === 'type' && near(t.y, 380))).toBe(false)          // jamais « Business »
    expect(phone.taps.filter(t => t.scr === 'category').length).toBe(2)                     // catégorie, puis Done
    expect(logs.some(l => l.includes('compte passé en professionnel'))).toBe(true)
  })

  it('compte déjà professionnel (« Professional dashboard » sur le profil) : rien n’est ouvert ni changé', async () => {
    Object.assign(phone, { scr: 'profile', pro: true })
    expect(await settle(switchToProByVision('k', 'd2', {}))).toBe('already')
    expect(phone.taps).toEqual([])
  })

  it('déjà professionnel mais le profil ne le dit pas : vu dans les réglages, « Switch to personal account » jamais tapé', async () => {
    Object.assign(phone, { scr: 'acct', pro: true })
    expect(await settle(switchToProByVision('k', 'd3', {}))).toBe('already')
    expect(phone.taps.some(t => t.scr === 'acct' && near(t.y, 200))).toBe(false)
    expect(phone.pro).toBe(true)
  })

  it('écran inconnu au milieu du parcours, sans IA : arrêt propre, compte resté personnel, rien de tapé au hasard', async () => {
    phone.mysteryAfterSwitch = true
    const logs: string[] = []
    expect(await settle(switchToProByVision('k', 'd4', { log: m => logs.push(m) }))).toBe('fail')
    expect(phone.pro).toBe(false)
    expect(phone.taps.filter(t => t.scr === 'mystery' && !(t.y < H * 0.12 && t.x < W * 0.2))).toEqual([])   // seulement la flèche retour
    expect(logs.some(l => l.includes('non abouti'))).toBe(true)
  })
})
