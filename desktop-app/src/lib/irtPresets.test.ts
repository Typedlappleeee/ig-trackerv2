import { vi, describe, it, expect } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { blankPreset, parsePresets, presetPhones, presetIssues, presetToRoutine, presetSeries, describeRepeat, upsertPreset, removePreset, presetGroups, presetFolderFor, parsePreset, type PostingPreset, type PresetPhone } from './irtPresets'

const phones: PresetPhone[] = [
  { dev: 'd1', name: 'IPHONE1', group: 'France', market: 'fr', jb: false, accounts: 5 },
  { dev: 'd2', name: 'IPHONE2', group: 'France', market: 'fr', jb: false, accounts: 4 },
  { dev: 'd3', name: 'IPHONE3', group: 'USA', market: 'us', jb: false, accounts: 5 },
  { dev: 'd4', name: 'IPHONE4', group: 'France', market: 'fr', jb: true, accounts: 0 },
]
const preset = (over: Partial<PostingPreset> = {}): PostingPreset => ({ ...blankPreset('p1'), name: 'Reels France', folder: 'Modèle 1/Reels', ...over })
const NOW = Date.parse('2026-12-05T12:00:00Z')   // 13 h à Paris

describe('presets : iPhones visés', () => {
  it('tous, un groupe ou un marché — jamais un jailbreak', () => {
    expect(presetPhones(preset(), phones).map(d => d.dev)).toEqual(['d1', 'd2', 'd3'])
    expect(presetPhones(preset({ target: { mode: 'group', group: 'France' } }), phones).map(d => d.dev)).toEqual(['d1', 'd2'])
    expect(presetPhones(preset({ target: { mode: 'market', market: 'us' } }), phones).map(d => d.dev)).toEqual(['d3'])
  })
  it('ce qui manque est dit avant de lancer', () => {
    expect(presetIssues(preset({ name: ' ' }), phones)[0]).toMatch(/nom/)
    expect(presetIssues(preset({ folder: '' }), phones)[0]).toMatch(/dossier/)
    expect(presetIssues(preset({ target: { mode: 'group', group: 'Allemagne' } }), phones)[0]).toMatch(/Aucun iPhone/)
    expect(presetIssues(preset({ repeat: { ...blankPreset('x').repeat, mode: 'daily', times: 'midi' } }), phones)[0]).toMatch(/heure/)
    expect(presetIssues(preset(), phones)).toEqual([])
  })
})

describe('presets : lancement', () => {
  it('une fois : un seul passage, tout de suite, sur TOUS les comptes de chaque iPhone visé', () => {
    const { def } = presetToRoutine(preset({ target: { mode: 'group', group: 'France' }, perAcct: 2 }), phones, NOW, { captionPrompt: 'prompt fr' })
    expect(def?.phones).toEqual([{ dev: 'd1', name: 'IPHONE1', containers: null }, { dev: 'd2', name: 'IPHONE2', containers: null }])
    expect(def?.every).toEqual({ start: NOW + 20_000, hours: 1, count: 1 })
    expect(def).toMatchObject({ kind: 'reel', folder: 'Modèle 1/Reels', perAcct: 2, tz: 'Europe/Paris', captions: { mode: 'ai', market: 'fr', prompt: 'prompt fr', location: true }, opts: { airplaneOn: true, parallel: true, trash: true, trial: false } })
  })
  it('série « toutes les 3 h, 4 fois » : dès le lancement, ou à l’heure de Paris choisie', () => {
    const rep = { ...blankPreset('x').repeat, mode: 'every' as const, hours: 3, count: 4 }
    expect(presetSeries(rep, NOW)).toEqual({ start: NOW + 20_000, hours: 3, count: 4 })
    const at = presetSeries({ ...rep, start: '14:00' }, NOW)!
    expect(new Date(at.start).toISOString()).toBe('2026-12-05T13:00:00.000Z')   // 14 h à Paris
    expect(describeRepeat({ ...rep, start: '14:00' })).toBe('toutes les 3 h, 4 fois, à partir de 14:00')
  })
  it('tous les jours : une routine avec ses heures, sans série', () => {
    const { def } = presetToRoutine(preset({ repeat: { ...blankPreset('x').repeat, mode: 'daily', times: '19:30, 14h00' } }), phones, NOW)
    expect(def?.times).toEqual(['14:00', '19:30']); expect(def?.every).toBeUndefined()
  })
  it('Story CTA : une par compte, textes du marché, liens automatiques de l’espace, jamais retirée de la Banque', () => {
    const { def } = presetToRoutine(preset({ kind: 'story', market: 'de', perAcct: 5 }), phones, NOW, { ctaPrompt: 'cta de', story: { domain: 'liens.example.com' } })
    expect(def).toMatchObject({ kind: 'story', perAcct: 1, story: { domain: 'liens.example.com', links: {}, defaultLink: '', texts: { mode: 'ai', market: 'de', prompt: 'cta de' } }, opts: { trash: false, airplaneOn: true } })
    expect(def?.captions).toBeUndefined()
  })
  it('Trials des meilleures vidéos : pas de dossier à choisir, recette « best », toujours en Reel d’essai', () => {
    const p = preset({ kind: 'trial', folder: '', perAcct: 3, top: 2, minViews: 5000 })
    expect(presetIssues(p, phones)).toEqual([])
    const { def } = presetToRoutine(p, phones, NOW, { captionPrompt: 'prompt' })
    expect(def).toMatchObject({ kind: 'reel', perAcct: 3, best: { top: 2, minViews: 5000 }, opts: { trial: true, trash: true }, captions: { mode: 'ai', market: 'fr' } })
    expect(def?.folder).toBeUndefined()
  })
  it('preset incomplet : rien n’est lancé, la raison est donnée', () => {
    expect(presetToRoutine(preset({ folder: '' }), phones, NOW)).toEqual({ error: 'Choisis un dossier de la Banque.' })
  })
})

describe('presets : liste partagée', () => {
  it('lecture tolérante (champs abîmés → valeurs par défaut), plus récents d’abord, sans doublon', () => {
    const l = parsePresets({ list: [{ id: 'a', name: 'A', at: 1, perAcct: 99, repeat: { mode: 'every', hours: 0.1, count: 500 } }, { id: 'b', name: 'B', at: 5, kind: 'story', target: { mode: 'market', market: 'xx' } }, { name: 'sans id' }, { id: 'a', name: 'doublon' }] })
    expect(l.map(p => p.id)).toEqual(['b', 'a'])
    expect(l[1]).toMatchObject({ perAcct: 20, repeat: { mode: 'every', hours: 0.5, count: 48 } })
    expect(l[0]).toMatchObject({ kind: 'story', target: { mode: 'market', market: 'fr' } })
    expect(parsePresets(null)).toEqual([])
  })
  it('enregistrer remplace le preset du même identifiant ; supprimer le retire', () => {
    const a = preset({ id: 'a' }), b = preset({ id: 'b' })
    expect(upsertPreset([a, b], { ...a, name: 'nouveau' }).map(p => `${p.id}:${p.name}`)).toEqual(['a:nouveau', 'b:Reels France'])
    expect(removePreset([a, b], 'a').map(p => p.id)).toEqual(['b'])
  })
})

describe('presets : un dossier par groupe (2 modèles sur le même marché)', () => {
  const two: PresetPhone[] = [
    { dev: 'k1', name: 'KENZAFR1', group: 'Kenza', market: 'fr', jb: false, accounts: 5 },
    { dev: 'k2', name: 'KENZAFR2', group: 'Kenza', market: 'fr', jb: false, accounts: 5 },
    { dev: 'z1', name: 'ZOEFR1', group: 'Zoé', market: 'fr', jb: false, accounts: 4 },
    { dev: 'n1', name: 'NEUF1', group: null, market: 'fr', jb: false, accounts: 2 },
  ]
  const fr = preset({ target: { mode: 'market', market: 'fr' }, folder: '' })
  it('liste les groupes des iPhones visés (sans groupe en dernier)', () => {
    expect(presetGroups(fr, two)).toEqual([{ group: 'Kenza', n: 2 }, { group: 'Zoé', n: 1 }, { group: null, n: 1 }])
  })
  it('chaque groupe prend son dossier, sinon le dossier par défaut', () => {
    const p = { ...fr, perGroup: true, folders: { Kenza: 'Kenza/Reels', Zoé: 'Zoé/Reels' }, folder: 'Commun' }
    expect(presetFolderFor(p, 'Kenza')).toBe('Kenza/Reels')
    expect(presetFolderFor(p, null)).toBe('Commun')
    expect(presetFolderFor({ ...p, perGroup: false }, 'Kenza')).toBe('Commun')   // un seul dossier : le même pour tous
  })
  it('il manque un dossier : on le dit avant de lancer', () => {
    expect(presetIssues({ ...fr, perGroup: true, folders: { Kenza: 'Kenza/Reels' } }, two)[0]).toMatch(/groupe « Zoé »/)
    expect(presetIssues({ ...fr, perGroup: true, folders: { Kenza: 'K', Zoé: 'Z' } }, two)[0]).toMatch(/sans groupe/)
    expect(presetIssues({ ...fr, perGroup: true, folders: { Kenza: 'K', Zoé: 'Z' }, folder: 'Commun' }, two)).toEqual([])
  })
  it('la routine garde le dossier de chaque iPhone', () => {
    const { def } = presetToRoutine({ ...fr, perGroup: true, folders: { Kenza: 'K', Zoé: 'Z' }, folder: 'Commun' }, two, NOW)
    expect(def?.phones.map(p => [p.dev, p.folder])).toEqual([['k1', 'K'], ['k2', 'K'], ['z1', 'Z'], ['n1', 'Commun']])
    expect(presetToRoutine({ ...fr, folder: 'Commun' }, two, NOW).def?.phones.every(p => p.folder === undefined)).toBe(true)
  })
  it('relu depuis la ligne partagée (ancien preset = un seul dossier)', () => {
    expect(parsePreset({ id: 'x', folders: { Kenza: 'K', '': 'vide', Zoé: 3 }, perGroup: true })).toMatchObject({ perGroup: true, folders: { Kenza: 'K' } })
    expect(parsePreset({ id: 'old', folder: 'F' })).toMatchObject({ perGroup: false, folders: {}, folder: 'F' })
  })
})
