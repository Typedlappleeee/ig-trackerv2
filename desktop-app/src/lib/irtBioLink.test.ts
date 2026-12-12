import { describe, it, expect } from 'vitest'
import fx from './irtBioLink.fixture.json'
import { gmsOf } from './gmsLinks'
import { bioState, bioLinkKey, sameBioLink, bioLinkUrl, editProfileLinksRow, bioLinksPage, bioLinkEditor, urlFieldText, urlFieldPoint, bioLinkRefusal, bioLinkAddedToast, type BioWord } from './irtBioLink'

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
