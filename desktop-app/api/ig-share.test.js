import { describe, it, expect } from 'vitest'
import { shareUrl, mediaCode, resolveShare } from './ig-share.js'

/** Faux Instagram : une table adresse → réponse ; note les adresses demandées. */
const fake = table => { const asked = []; const get = async u => { asked.push(u); return table[u] ?? { status: 200, location: null } }; return { get, asked } }

describe('liens de partage Instagram', () => {
  it('reconnus sous toutes leurs formes, normalisés', () => {
    expect(shareUrl('https://www.instagram.com/share/AbCd123XyZ')).toBe('https://www.instagram.com/share/AbCd123XyZ')
    expect(shareUrl('instagram.com/share/reel/AbCd_12-3/?igsh=xyz')).toBe('https://www.instagram.com/share/reel/AbCd_12-3')
    expect(shareUrl('http://instagram.com/share/p/AbCd123XyZ/')).toBe('https://www.instagram.com/share/p/AbCd123XyZ')
  })
  it('tout le reste est refusé : autre site, autre page d’Instagram, adresse piégée', () => {
    expect(shareUrl('https://www.instagram.com/reel/AbCd123XyZ/')).toBeNull()
    expect(shareUrl('https://evil.example/share/AbCd123XyZ')).toBeNull()
    expect(shareUrl('https://instagram.com.evil.example/share/AbCd123XyZ')).toBeNull()
    expect(shareUrl('https://www.instagram.com/share/../accounts/edit')).toBeNull()
    expect(shareUrl('https://www.instagram.com/share/')).toBeNull()
    expect(shareUrl('')).toBeNull(); expect(shareUrl(null)).toBeNull()
  })
  it('code du Reel lu dans l’adresse d’arrivée, même derrière la page de connexion', () => {
    expect(mediaCode(new URL('https://www.instagram.com/reel/DgLWhJctAks/?x=1'))).toBe('DgLWhJctAks')
    expect(mediaCode(new URL('https://www.instagram.com/p/C1_ab-XYZ99/'))).toBe('C1_ab-XYZ99')
    expect(mediaCode(new URL('https://www.instagram.com/accounts/login/?next=%2Freel%2FDgLWhJctAks%2F'))).toBe('DgLWhJctAks')
    expect(mediaCode(new URL('https://www.instagram.com/someone/'))).toBeNull()
  })
})

describe('résolution d’un lien de partage', () => {
  it('redirection directe vers le Reel', async () => {
    const f = fake({ 'https://www.instagram.com/share/AbCd123XyZ': { status: 302, location: 'https://www.instagram.com/reel/DgLWhJctAks/?k=1' } })
    expect(await resolveShare('https://www.instagram.com/share/AbCd123XyZ', f.get)).toEqual({ ok: true, code: 'DgLWhJctAks', url: 'https://www.instagram.com/reel/DgLWhJctAks/' })
  })
  it('deux sauts, adresse relative : suivis sans quitter Instagram', async () => {
    const f = fake({
      'https://www.instagram.com/share/reel/AbCd123XyZ': { status: 301, location: '/share/AbCd123XyZ/' },
      'https://www.instagram.com/share/AbCd123XyZ/': { status: 302, location: 'https://www.instagram.com/p/C1_ab-XYZ99/' },
    })
    expect(await resolveShare('instagram.com/share/reel/AbCd123XyZ', f.get)).toMatchObject({ ok: true, code: 'C1_ab-XYZ99' })
    expect(f.asked.length).toBe(2)
  })
  it('redirection vers un AUTRE site : refusée, rien d’autre n’est appelé', async () => {
    const f = fake({ 'https://www.instagram.com/share/AbCd123XyZ': { status: 302, location: 'https://169.254.169.254/latest/meta-data/' } })
    expect(await resolveShare('https://www.instagram.com/share/AbCd123XyZ', f.get)).toEqual({ ok: false, error: 'redirection hors d’Instagram refusée' })
    expect(f.asked).toEqual(['https://www.instagram.com/share/AbCd123XyZ'])
  })
  it('lien supprimé (pas de redirection), boucle de redirections, lien qui n’en est pas un', async () => {
    expect((await resolveShare('https://www.instagram.com/share/AbCd123XyZ', fake({}).get)).ok).toBe(false)
    const loop = fake({ 'https://www.instagram.com/share/AbCd123XyZ': { status: 302, location: 'https://www.instagram.com/share/AbCd123XyZ' } })
    expect(await resolveShare('https://www.instagram.com/share/AbCd123XyZ', loop.get)).toEqual({ ok: false, error: 'trop de redirections' })
    expect(loop.asked.length).toBe(4)
    const none = fake({})
    expect(await resolveShare('https://www.instagram.com/reel/DgLWhJctAks/', none.get)).toEqual({ ok: false, error: 'pas un lien de partage Instagram' })
    expect(none.asked).toEqual([])
  })
})
