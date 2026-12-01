// Liens CTA automatiques : domaine réglé une fois + nom du compte Instagram sans signe.
import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { cleanDomain, linkSlug, autoLink, resolveLink, parseCta } from './irtLinks'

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
    expect(parseCta({ domain: 'https://MyMain.page/', at: 5, by: 'Quentin' })).toEqual({ domain: 'mymain.page', at: 5, by: 'Quentin' })
    expect(parseCta(null)).toEqual({ domain: '', at: 0, by: null })
    expect(parseCta({ domain: 42 })).toEqual({ domain: '', at: 0, by: null })
  })
})
