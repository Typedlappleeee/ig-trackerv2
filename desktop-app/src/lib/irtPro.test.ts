// Passage en compte professionnel : lecture pure des écrans (dispositions INVENTÉES d'après le parcours connu d'Instagram
// en anglais, sur un écran 406 × 720 — pas des captures réelles, sauf la page « Set up your professional account »).
import { describe, it, expect } from 'vitest'
import { proStage, proOf, parseProMarks, mergeProMarks, PRO_FORBID, type Word } from './irtPro'

const W = 406, H = 720
const l = (y: number, x0: number, ...t: string[]): Word[] => t.map((text, i) => ({ text, cx: x0 + i * 58, cy: y }))
const SETTINGS_TOP = l(64, 120, 'Settings', 'and', 'activity')
const PROFILE = [...l(150, 150, '12', '340', '95'), ...l(170, 150, 'posts', 'followers', 'following'), ...l(300, 60, 'Edit', 'profile'), ...l(300, 240, 'Share', 'profile')]

describe('réglages « Settings and activity »', () => {
  it('ligne « Account type and tools » à l’écran → tapée (jamais « Account privacy »)', () => {
    const st = proStage([...SETTINGS_TOP, ...l(300, 60, 'Account', 'privacy'), ...l(420, 60, 'Account', 'type', 'and', 'tools')], W, H)
    expect(st).toMatchObject({ kind: 'tap', what: 'Account type and tools' })
    expect((st as { tap: { y: number } }).tap.y).toBe(420)
  })
  it('ligne pas encore à l’écran → défiler ; outils de créateur déjà là → déjà professionnel', () => {
    expect(proStage([...SETTINGS_TOP, ...l(300, 60, 'Account', 'privacy'), ...l(360, 60, 'Close', 'Friends')], W, H)).toEqual({ kind: 'scroll' })
    expect(proStage([...SETTINGS_TOP, ...l(420, 60, 'Creator', 'tools', 'and', 'controls')], W, H)?.kind).toBe('already')
  })
})

describe('page « Account type and tools »', () => {
  it('« Switch to professional account » → tapé', () => {
    expect(proStage([...l(64, 100, 'Account', 'type', 'and', 'tools'), ...l(200, 40, 'Switch', 'to', 'professional', 'account')], W, H)).toMatchObject({ kind: 'tap', what: 'Switch to professional account' })
  })
  it('« Switch to personal account » : compte déjà professionnel, JAMAIS tapé', () => {
    const st = proStage([...l(64, 100, 'Account', 'type', 'and', 'tools'), ...l(200, 40, 'Switch', 'to', 'personal', 'account'), ...l(260, 40, 'Add', 'new', 'professional', 'account')], W, H)
    expect(st?.kind).toBe('already')
  })
})

describe('parcours', () => {
  it('pages d’introduction : « Continue » du bas', () => {
    expect(proStage([...l(300, 80, 'Get', 'professional', 'tools'), ...l(660, 203, 'Continue')], W, H)).toMatchObject({ kind: 'tap', what: 'Continue', tap: { x: 203, y: 660 } })
  })
  it('un « Continue » sur un écran qui parle de paiement n’est jamais tapé par les règles', () => {
    expect(proStage([...l(300, 80, 'Boost', 'your', 'professional', 'tools'), ...l(660, 203, 'Continue')], W, H)).toBeNull()
  })
  it('catégorie : « Digital creator » d’abord, puis « Done » une fois choisie', () => {
    const scr = [...l(120, 60, 'What', 'best', 'describes', 'you?'), ...l(64, 350, 'Done'), ...l(260, 60, 'Artist'), ...l(320, 60, 'Digital', 'creator'), ...l(380, 60, 'Personal', 'blog')]
    expect(proStage(scr, W, H)).toMatchObject({ kind: 'tap', what: 'catégorie « Digital creator »', tap: { y: 320 } })
    expect(proStage(scr, W, H, { catPicked: true })).toMatchObject({ kind: 'tap', what: 'Done (catégorie)', tap: { x: 350, y: 64 } })
  })
  it('catégorie illisible → écran laissé à l’IA', () => {
    expect(proStage([...l(120, 60, 'What', 'best', 'describes', 'you?'), ...l(260, 60, 'Restaurant')], W, H)).toBeNull()
  })
  it('« Creator » ou « Business » : Creator, puis « Next » (le tap qui change le compte)', () => {
    const scr = [...l(120, 60, 'Are', 'you', 'a', 'creator?'), ...l(300, 60, 'Creator'), ...l(380, 60, 'Business'), ...l(660, 203, 'Next')]
    const a = proStage(scr, W, H)
    expect(a).toMatchObject({ kind: 'tap', what: 'type « Creator »', tap: { y: 300 } }); expect((a as { commit?: boolean }).commit).toBeUndefined()
    expect(proStage(scr, W, H, { typePicked: true })).toMatchObject({ kind: 'tap', what: 'Next (type Creator)', commit: true })
  })
  it('étapes facultatives (Facebook, coordonnées) : « Skip » / « Not now », jamais « Continue »', () => {
    expect(proStage([...l(200, 60, 'Connect', 'a', 'Facebook', 'Page'), ...l(600, 203, 'Continue'), ...l(660, 203, 'Skip')], W, H)).toMatchObject({ kind: 'tap', what: 'Skip / Not now', tap: { y: 660 } })
    expect(proStage([...l(200, 60, 'Review', 'your', 'contact', 'info'), ...l(660, 160, 'Not', 'now')], W, H)).toMatchObject({ kind: 'tap', what: 'Skip / Not now' })
  })
  it('« Set up your professional account » (relevé en vrai) : compte professionnel → ✕ en haut à droite', () => {
    const st = proStage([...l(120, 40, 'Set', 'up', 'your', 'professional', 'account'), ...l(170, 40, '0', 'of', '4', 'steps', 'complete'), ...l(300, 40, 'Complete', 'your', 'profile')], W, H)
    expect(st).toEqual({ kind: 'setup_page', tap: { x: 365, y: 45 } })
  })
})

describe('onglet Profil', () => {
  it('compte personnel → menu ☰', () => { expect(proStage(PROFILE, W, H)).toEqual({ kind: 'profile' }) })
  it('« Professional dashboard » ou « steps complete » → déjà professionnel', () => {
    expect(proStage([...PROFILE, ...l(250, 40, 'Professional', 'dashboard')], W, H)?.kind).toBe('already')
    expect(proStage([...PROFILE, ...l(250, 40, '0', 'of', '4', 'steps', 'complete')], W, H)?.kind).toBe('already')
  })
  it('écran quelconque (fil, popup) → inconnu', () => { expect(proStage(l(96, 40, 'Your', 'story'), W, H)).toBeNull() })
})

describe('affichage : professionnel ou non', () => {
  const T = Date.parse('2026-12-04T10:00:00Z'), Hh = 3600_000
  it('le statut Instagram fait foi ; une bascule ScaleFlow plus récente le devance ; sans rien, on ne sait pas', () => {
    expect(proOf({ pro: false, at: T }, undefined)).toBe(false)
    expect(proOf({ pro: false, at: T }, T + Hh)).toBe(true)          // passé en pro après la lecture du statut
    expect(proOf({ pro: false, at: T + 2 * Hh }, T + Hh)).toBe(false) // statut relu après : il fait foi (repassé en personnel)
    expect(proOf(null, T)).toBe(true); expect(proOf({ pro: null, at: T + Hh }, T)).toBe(true)
    expect(proOf(null, undefined)).toBeNull()
  })
  it('marques : la plus récente gagne, entrées abîmées ignorées', () => {
    expect(mergeProMarks({ lea: T }, parseProMarks({ '@Lea': T + Hh, 'bad name': 3, mia: 'x', zoe: T }))).toEqual({ lea: T + Hh, zoe: T })
  })
  it('l’IA ne tape jamais « personal », « business » ni une publicité', () => {
    for (const w of ['personal', 'business', 'boost', 'addaccount']) expect(PRO_FORBID.test(w)).toBe(true)
    for (const w of ['creator', 'continue', 'next', 'done', 'professional']) expect(PRO_FORBID.test(w)).toBe(false)
  })
})
