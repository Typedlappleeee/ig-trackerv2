// Liens CTA automatiques : domaine réglé une fois + nom du compte Instagram sans signe.
import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { cleanDomain, linkSlug, autoLink, resolveLink, parseCta, domainFor, hasDomain } from './irtLinks'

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
    expect(parseCta({ domain: 'https://MyMain.page/', at: 5, by: 'Quentin' })).toEqual({ domain: 'mymain.page', domains: {}, at: 5, by: 'Quentin' })
    expect(parseCta(null)).toEqual({ domain: '', domains: {}, at: 0, by: null })
    expect(parseCta({ domain: 42 })).toEqual({ domain: '', domains: {}, at: 0, by: null })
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
    expect(parseCta({ domain: 'https://A.com/', domains: { fr: 'fr.page', us: 'pas un domaine', xx: 'autre.com' }, at: 5 })).toEqual({ domain: 'a.com', domains: { fr: 'fr.page' }, at: 5, by: null })
    expect(parseCta({ domain: 'seul.com', at: 1 })).toEqual({ domain: 'seul.com', domains: {}, at: 1, by: null })
    expect(hasDomain(parseCta({ domains: { de: 'de.page' } }))).toBe(true)
    expect(hasDomain(parseCta({}))).toBe(false)
  })
})
