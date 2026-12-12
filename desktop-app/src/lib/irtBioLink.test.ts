import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import fx from './irtBioLink.fixture.json'
import { gmsOf } from './gmsLinks'
import { editProfileButton } from './iremotechVision'
import { bioState, bioShown, parseBioMarks, mergeBioMarks, bioLinkKey, sameBioLink, bioLinkUrl, editProfileLinksRow, bioLinksPage, bioLinkEditor, urlFieldText, urlFieldPoint, bioLinkRefusal, bioLinkAddedToast, type BioWord } from './irtBioLink'

// mots OCR de vraies captures (iPhone 406 × 720, 12/12/2026 ; compte et domaine remplacés par des exemples)
const W = 406, H = 720
const words = (k: keyof typeof fx): BioWord[] => (fx[k] as [string, number, number][]).map(([text, cx, cy]) => ({ text, cx, cy }))
const LINK = 'monlien.online/modeleun'

describe('lien en bio : comparer les liens', () => {
  it('sans https://, www., / final ni majuscules', () => {
    expect(bioLinkKey('HTTPS://www.MonLien.online/Modeleun/')).toBe('monlien.online/modeleun')
    expect(sameBioLink('monlien.online/modeleun', 'https://monlien.online/modeleun')).toBe(true)
    expect(sameBioLink('monlien-online/modeleun', LINK)).toBe(true)            // « . » lu « - »
    expect(sameBioLink('monlicn.online/modeleun', LINK)).toBe(true)            // une lettre mal lue
  })
  it('jamais deux comptes frères (chiffres différents), jamais un autre lien', () => {
    expect(sameBioLink('monlien.online/lina1', 'monlien.online/lina2')).toBe(false)
    expect(sameBioLink('monlien.online/lina', 'monlien.online/lina2')).toBe(false)
    expect(sameBioLink('autre-site.com/modeleun', LINK)).toBe(false)
    expect(sameBioLink('', LINK)).toBe(false)
  })
  it('adresse tapée : https:// ajouté une seule fois', () => {
    expect(bioLinkUrl('monlien.online/x')).toBe('https://monlien.online/x')
    expect(bioLinkUrl('http://a.com/x')).toBe('http://a.com/x')
    expect(bioLinkUrl('  ')).toBe('')
  })
})

describe('lien en bio : écrans réels', () => {
  it('« Edit profile » : ligne « Links » (avec « New » ou le nombre de liens)', () => {
    expect(editProfileLinksRow(words('e1'), W, H)?.cy).toBe(504)
    expect(editProfileLinksRow(words('e2'), W, H)?.cy).toBe(504)
    expect(editProfileLinksRow(words('l1'), W, H)).toBeNull()                 // la page « Links » elle-même
    expect(editProfileLinksRow(words('p4'), W, H)).toBeNull()                 // le profil
  })
  it('page « Links » vide, puis avec le lien ajouté (bandeau compris)', () => {
    const empty = bioLinksPage(words('l1'), W, H)
    expect(empty?.add.cy).toBe(115)
    expect(empty?.links).toEqual([])
    const after = bioLinksPage(words('l5'), W, H)!
    expect(after.links.map(l => l.text)).toEqual(['monlien.online/modeleun'])
    expect(sameBioLink(after.links[0].text, LINK)).toBe(true)
    expect(bioLinkAddedToast(words('l5'))).toBe(true)
    expect(bioLinkAddedToast(words('l1'))).toBe(false)
    for (const k of ['e1', 'l2', 'l7', 'p4'] as const) expect(bioLinksPage(words(k), W, H)).toBeNull()
  })
  it('éditeur « Add link » / « Edit link » et texte du champ URL', () => {
    expect(bioLinkEditor(words('l2'), H)).toBe('add')
    expect(bioLinkEditor(words('l4'), H)).toBe('add')
    expect(bioLinkEditor(words('l7'), H)).toBe('edit')
    for (const k of ['l1', 'l5', 'e1', 'p4'] as const) expect(bioLinkEditor(words(k), H)).toBeNull()
    expect(urlFieldText(words('l2'), W, H)).toBe('')                          // champ vide
    expect(sameBioLink(urlFieldText(words('l3'), W, H), LINK)).toBe(false)    // frappe pas finie : on attend
    expect(sameBioLink(urlFieldText(words('l4'), W, H), LINK)).toBe(true)     // lien entier relu → ✓
    expect(sameBioLink(urlFieldText(words('l7'), W, H), LINK)).toBe(true)
    expect(urlFieldPoint(words('l2'), W, H).y).toBeGreaterThan(115)
    expect(urlFieldPoint(words('l2'), W, H).y).toBeLessThan(150)
  })
  it('aucun refus lu sur les écrans normaux', () => {
    for (const k of ['l2', 'l4', 'l5', 'l7'] as const) expect(bioLinkRefusal(words(k), H)).toBeNull()
    expect(bioLinkRefusal([{ text: 'This', cx: 100, cy: 300 }, { text: 'link', cx: 140, cy: 300 }, { text: "isn't", cx: 180, cy: 300 }, { text: 'allowed', cx: 230, cy: 300 }], H)).toBe("This link isn't allowed")
  })
})

describe('lien en bio : état affiché sur le compte', () => {
  it('lien CTA en bio, autre lien, aucun lien, pas lu', () => {
    expect(bioState(['monlien.online/modeleun'], 'monlien.online/modeleun')).toBe('cta')
    expect(bioState(['autre.site/x', 'monlien.online/modeleun'], 'https://monlien.online/modeleun')).toBe('cta')
    expect(bioState(['autre.site/x'], LINK)).toBe('other')
    expect(bioState(['monlien.online/lina2'], 'monlien.online/lina1')).toBe('other')   // compte frère : pas le sien
    expect(bioState([], LINK)).toBe('none')
    expect(bioState(['autre.site/x'], null)).toBe('other')
    expect(bioState(undefined, LINK)).toBeNull()
  })
})

describe('page GetMySocial d’un lien', () => {
  it('infos, aucune page, pas lu', () => {
    const map = { 'monlien.online/modeleun': { type: 'landing', mode: 'bridge', active: true }, 'monlien.online/vide': null }
    expect(gmsOf(map, 'https://MonLien.online/modeleun/')?.mode).toBe('bridge')
    expect(gmsOf(map, 'monlien.online/vide')).toBeNull()
    expect(gmsOf(map, 'monlien.online/autre')).toBeUndefined()
    expect(gmsOf(null, LINK)).toBeUndefined()
  })
})

describe('lien mis en bio par ScaleFlow : pastille tout de suite', () => {
  const T = Date.UTC(2026, 11, 12, 18)
  it('marques lues proprement, la plus récente gagne', () => {
    expect(parseBioMarks({ '@Modele.Un': { link: 'https://MonLien.online/modeleun/', at: 5 }, bad: { link: '', at: 1 }, 'x y': { link: 'a.com/b', at: 2 } })).toEqual({ 'modele.un': { link: 'monlien.online/modeleun', at: 5 } })
    expect(mergeBioMarks({ a: { link: 'x.com/a', at: 1 } }, { a: { link: 'y.com/a', at: 3 } }).a.link).toBe('y.com/a')
    expect(mergeBioMarks({ a: { link: 'x.com/a', at: 9 } }, { a: { link: 'y.com/a', at: 3 } }).a.link).toBe('x.com/a')
  })
  it('marque plus récente que la lecture du profil → « en bio » ; plus ancienne → le profil fait foi', () => {
    const mark = { link: LINK, at: T }
    expect(bioShown([], new Date(T - 3600_000).toISOString(), mark, LINK)).toBe('cta')     // lu avant l'ajout
    expect(bioShown(undefined, null, mark, LINK)).toBe('cta')                              // jamais lu avec les liens
    expect(bioShown([], new Date(T + 3600_000).toISOString(), mark, LINK)).toBe('none')    // relu APRÈS : retiré depuis
    expect(bioShown([], T - 1, { link: 'autre.site/x', at: T }, LINK)).toBe('none')        // marque d'un autre lien
    expect(bioShown(undefined, null, null, LINK)).toBeNull()
  })
})

describe('profil : bouton « Edit profile » quand « Edit » est caché', () => {
  it('retrouvé par « profile » à gauche de « Share profile »', () => {
    expect(editProfileButton(words('p4'), W, H)).toEqual({ x: 126, y: 434 })     // capture réelle (lien en bio + bannières)
    const hidden = words('p4').filter(o => !/^edit$/i.test(o.text))               // « Edit » caché par la bulle
    expect(editProfileButton(hidden, W, H)).toEqual({ x: 126, y: 434 })
    expect(editProfileButton(words('l1'), W, H)).toBeNull()
  })
})
