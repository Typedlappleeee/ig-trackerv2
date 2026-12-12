import { describe, it, expect } from 'vitest'
import { cleanLinkKey, gmsIndex, gmsLookup, fetchGmsIndex } from './_gms.js'
import { bioUrls } from './_igstat.js'

// extrait de la vraie réponse de GET /v3/links (12/12/2026, noms remplacés)
const LINKS = [
  { type: 'landing', shortcode: 'modeleun', domain: 'getmysocial.com', selected_domain: 'monlien.online', status: 'active', deeplink_mode: 'bridge' },
  { type: 'landing', shortcode: 'Modeledeux', domain: 'getmysocial.com', selected_domain: 'autre.site', status: 'active', deeplink_mode: 'tap' },
  { type: 'direct', shortcode: 'lyixrccm', domain: 'getmysocial.com', selected_domain: 'monlien.online', status: 'paused', deeplink_mode: 'on_load' },
  { type: 'landing', shortcode: 'sansdomaine', domain: 'getmysocial.com', selected_domain: null, status: 'active', deeplink_mode: 'tap' },
]

describe('pages GetMySocial des liens CTA', () => {
  it('lien ramené à « domaine/chemin »', () => {
    expect(cleanLinkKey('HTTPS://www.MonLien.online/ModeleUn/')).toBe('monlien.online/modeleun')
  })
  it('index par domaine choisi + shortcode, mode et état', () => {
    const idx = gmsIndex(LINKS)
    expect(idx['monlien.online/modeleun']).toEqual({ type: 'landing', mode: 'bridge', active: true })
    expect(idx['autre.site/modeledeux'].mode).toBe('tap')
    expect(idx['monlien.online/lyixrccm'].active).toBe(false)
    expect(idx['getmysocial.com/sansdomaine']).toEqual({ type: 'landing', mode: 'tap', active: true })
  })
  it('lien sans page = null (jamais mis en bio)', () => {
    const r = gmsLookup(gmsIndex(LINKS), ['monlien.online/modeleun', 'https://monlien.online/inconnu', ''])
    expect(r['monlien.online/modeleun']?.mode).toBe('bridge')
    expect(r['monlien.online/inconnu']).toBeNull()
    expect(Object.keys(r)).toHaveLength(2)
  })
  it('lecture de toutes les pages par le curseur, clé refusée = erreur claire', async () => {
    const pages = { '': { data: LINKS.slice(0, 2), has_more: true, next_cursor: 'c2' }, c2: { data: LINKS.slice(2), has_more: false } }
    const calls = []
    const ok = async url => { calls.push(url); const c = new URL(url).searchParams.get('cursor') ?? ''; return { ok: true, status: 200, json: async () => pages[c] } }
    const idx = await fetchGmsIndex('k1', ok, 1)
    expect(Object.keys(idx)).toHaveLength(4)
    expect(calls).toHaveLength(2)
    await fetchGmsIndex('k1', ok, 2)                    // gardé 5 min : aucun nouvel appel
    expect(calls).toHaveLength(2)
    const refused = async () => ({ ok: false, status: 401, json: async () => ({}) })
    await expect(fetchGmsIndex('k2', refused, 3)).rejects.toThrow('clé GetMySocial refusée')
  })
})

describe('liens en bio lus sur le profil Instagram', () => {
  it('bio_links + external_url, nettoyés, sans doublon', () => {
    expect(bioUrls({ bio_links: [{ url: 'https://MonLien.online/ModeleUn/' }, { url: 'monlien.online/modeleun' }], external_url: 'https://www.autre.site/x' })).toEqual(['monlien.online/modeleun', 'autre.site/x'])
  })
  it('aucun lien = [] ; champ absent = inconnu (null)', () => {
    expect(bioUrls({ bio_links: [], external_url: '' })).toEqual([])
    expect(bioUrls({ username: 'x' })).toBeNull()
    expect(bioUrls(null)).toBeNull()
  })
})
