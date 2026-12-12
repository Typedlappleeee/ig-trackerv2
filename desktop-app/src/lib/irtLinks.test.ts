// Liens CTA automatiques : domaine réglé une fois + nom du compte Instagram sans signe.
import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { cleanDomain, linkSlug, autoLink, resolveLink, parseCta, domainFor, hasDomain, commonPhoneDomain, withPhoneDomain } from './irtLinks'

describe('liens CTA automatiques', () => {
  it('nom du compte : minuscules, lettres et chiffres seulement', () => {
    expect(linkSlug('@Lina.Rose_fr')).toBe('linarosefr')
    expect(linkSlug('@juliauniken_')).toBe('juliauniken')
    expect(linkSlug('@mali.aella')).toBe('maliaella')
    expect(linkSlug('victoria.rnty')).toBe('victoriarnty')
    expect(linkSlug('@__..__')).toBe('')
  })
  it('domaine nettoyé : sans https, sans / final, hôte en minuscules ; chemin gardé', () => {
    expect(cleanDomain(' https://Mon-Lien.com/ ')).toBe('mon-lien.com')
    expect(cleanDomain('mymain.page')).toBe('mymain.page')
    expect(cleanDomain('go.mon-lien.com/Fr')).toBe('go.mon-lien.com/Fr')
    expect(cleanDomain('pasundomaine')).toBe('')
    expect(cleanDomain('mon lien.com')).toBe('monlien.com')
    expect(cleanDomain('mon-lien.com/?a=1')).toBe('')
    expect(cleanDomain('')).toBe('')
  })
  it('lien automatique : domaine/nomducompte ; rien sans domaine ni pour un container de jailbreak', () => {
    expect(autoLink('mymain.page', '@lillykenzy_')).toBe('mymain.page/lillykenzy')
    expect(autoLink('https://mymain.page/', '@alinaa_yuni')).toBe('mymain.page/alinaayuni')
    expect(autoLink('', '@alinaa_yuni')).toBe('')
    expect(autoLink('mymain.page', '12')).toBe('')
    expect(autoLink('mymain.page', 'Default')).toBe('')
  })
  it('ordre : lien écrit à la main, sinon automatique, sinon lien par défaut', () => {
    expect(resolveLink('autre.com/kenza', 'mymain.page', '@kenza.fr', 'defaut.com')).toBe('autre.com/kenza')
    expect(resolveLink('', 'mymain.page', '@kenza.fr', 'defaut.com')).toBe('mymain.page/kenzafr')
    expect(resolveLink(undefined, '', '@kenza.fr', 'defaut.com')).toBe('defaut.com')
    expect(resolveLink('', 'mymain.page', '7', 'defaut.com')).toBe('defaut.com')
    expect(resolveLink('', '', '@kenza.fr')).toBe('')
  })
  it('réglage partagé lu proprement', () => {
    expect(parseCta({ domain: 'https://MyMain.page/', at: 5, by: 'Quentin' })).toEqual({ domain: 'mymain.page', domains: {}, phones: {}, groups: {}, at: 5, by: 'Quentin' })
    expect(parseCta(null)).toEqual({ domain: '', domains: {}, phones: {}, groups: {}, at: 0, by: null })
    expect(parseCta({ domain: 42 })).toEqual({ domain: '', domains: {}, phones: {}, groups: {}, at: 0, by: null })
  })
})

describe('liens CTA : un domaine par marché', () => {
  const cta = { domain: 'defaut.com', domains: { us: 'us-links.com', de: 'DE-Links.de/' } }
  it('chaque marché a son domaine, sinon le domaine par défaut', () => {
    expect(domainFor(cta, 'us')).toBe('us-links.com')
    expect(domainFor(cta, 'de')).toBe('de-links.de')                 // nettoyé comme les autres
    expect(domainFor(cta, 'fr')).toBe('defaut.com')                  // pas de domaine France → défaut
    expect(domainFor(cta, null)).toBe('defaut.com')                  // marché inconnu → défaut
    expect(domainFor({ domain: '', domains: { fr: 'fr.page' } }, 'us')).toBe('')
    expect(domainFor(null, 'fr')).toBe('')
  })
  it('le lien d’un compte prend le domaine de son marché', () => {
    expect(autoLink(domainFor(cta, 'us'), '@Lina.Rose_us')).toBe('us-links.com/linaroseus')
    expect(autoLink(domainFor(cta, 'fr'), '@lea')).toBe('defaut.com/lea')
  })
  it('réglage lu : domaines par marché nettoyés, valeurs invalides jetées, ancien réglage (un seul domaine) gardé', () => {
    expect(parseCta({ domain: 'https://A.com/', domains: { fr: 'fr.page', us: 'pas un domaine', xx: 'autre.com' }, phones: { d1: 'Tel.page/', d2: 'non' }, at: 5 })).toEqual({ domain: 'a.com', domains: { fr: 'fr.page' }, phones: { d1: 'tel.page' }, groups: {}, at: 5, by: null })
    expect(parseCta({ domain: 'seul.com', at: 1 })).toEqual({ domain: 'seul.com', domains: {}, phones: {}, groups: {}, at: 1, by: null })
    expect(hasDomain(parseCta({ domains: { de: 'de.page' } }))).toBe(true)
    expect(hasDomain(parseCta({}))).toBe(false)
  })
})

describe('liens CTA : un domaine assigné à des iPhones', () => {
  const cta = { domain: 'defaut.com', domains: { us: 'us-links.com' }, phones: { d1: 'modele-a.com' } }
  it('le domaine de l’iPhone passe avant celui du marché, puis le défaut', () => {
    expect(domainFor(cta, 'us', 'd1')).toBe('modele-a.com')
    expect(domainFor(cta, 'us', 'd2')).toBe('us-links.com')
    expect(domainFor(cta, 'fr', 'd2')).toBe('defaut.com')
    expect(autoLink(domainFor(cta, 'us', 'd1'), '@amy.x')).toBe('modele-a.com/amyx')
  })
  it('assigner à des iPhones cochés, puis retirer (ils reprennent le marché)', () => {
    const p = withPhoneDomain(cta.phones, ['d2', 'd3'], 'https://Modele-B.com/')
    expect(p).toEqual({ d1: 'modele-a.com', d2: 'modele-b.com', d3: 'modele-b.com' })
    expect(withPhoneDomain(p, ['d1', 'd2'], '')).toEqual({ d3: 'modele-b.com' })
    expect(withPhoneDomain(undefined, ['d9'], 'pas un domaine')).toEqual({})
  })
  it('domaine commun des iPhones cochés : le même, aucun, ou plusieurs', () => {
    const p = { ...cta, phones: { d1: 'a.com', d2: 'a.com', d3: 'b.com' } }
    expect(commonPhoneDomain(p, ['d1', 'd2'])).toBe('a.com')
    expect(commonPhoneDomain(p, ['d8', 'd9'])).toBe('')
    expect(commonPhoneDomain(p, ['d1', 'd3'])).toBeNull()
    expect(commonPhoneDomain(p, ['d1', 'd9'])).toBeNull()             // un avec, un sans : pas le même
    expect(commonPhoneDomain(p, [])).toBe('')
    expect(hasDomain({ domain: '', phones: { d1: 'a.com' } })).toBe(true)
  })
})

describe('liens CTA : un domaine par groupe d’iPhones (une modèle)', () => {
  const cta = { domain: 'defaut.com', domains: { fr: 'fr-links.com' }, phones: { d1: 'tel.com' }, groups: { 'Modèle 1': 'modele1.com', 'Modèle 2': 'modele2.com' } }
  it('ordre : iPhone → groupe → marché → défaut', () => {
    expect(domainFor(cta, 'fr', 'd1', 'Modèle 1')).toBe('tel.com')            // l'iPhone passe avant tout
    expect(domainFor(cta, 'fr', 'd2', 'Modèle 1')).toBe('modele1.com')        // deux modèles du même marché…
    expect(domainFor(cta, 'fr', 'd3', 'Modèle 2')).toBe('modele2.com')        // … ont chacune leur domaine
    expect(domainFor(cta, 'fr', 'd4', 'Sans domaine')).toBe('fr-links.com')   // groupe sans domaine → marché
    expect(domainFor(cta, 'fr', 'd4', null)).toBe('fr-links.com')
    expect(domainFor(cta, 'us', 'd4')).toBe('defaut.com')
  })
  it('réglage lu : domaines de groupe nettoyés, invalides jetés ; un groupe seul suffit pour « réglé »', () => {
    expect(parseCta({ groups: { 'Modèle 1': 'https://M1.com/', 'Modèle 2': 'pas un domaine', '': 'x.com' } }).groups).toEqual({ 'Modèle 1': 'm1.com' })
    expect(hasDomain(parseCta({ groups: { A: 'a.com' } }))).toBe(true)
    expect(parseCta({ domain: 'a.com' }).groups).toEqual({})                  // ancien réglage sans groupes
  })
})
