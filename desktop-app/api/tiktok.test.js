import { describe, it, expect } from 'vitest'
import { tiktokUrl, pickVideo, resolveTikTok } from './tiktok.js'

const ok = (over = {}) => ({ code: 0, msg: 'success', data: { id: '7300000000000000001', duration: 12, play: 'https://v16m.tiktokcdn-us.com/abc/video/x.mp4', hdplay: 'https://v16-notes.tiktokcdn-us.com/def/video/y.mp4', author: { unique_id: 'modele.demo' }, ...over } })

describe('liens TikTok (Genjutsu)', () => {
  it('reconnus sous toutes leurs formes, normalisés', () => {
    expect(tiktokUrl('https://www.tiktok.com/@modele.demo/video/7300000000000000001?is_from_webapp=1&sender_device=pc')).toBe('https://www.tiktok.com/@modele.demo/video/7300000000000000001')
    expect(tiktokUrl('tiktok.com/@modele.demo/video/7300000000000000001/')).toBe('https://www.tiktok.com/@modele.demo/video/7300000000000000001')
    expect(tiktokUrl('https://m.tiktok.com/v/7300000000000000001.html')).toBe('https://m.tiktok.com/v/7300000000000000001.html')
    expect(tiktokUrl('https://vm.tiktok.com/ZMabc123/')).toBe('https://vm.tiktok.com/ZMabc123/')
    expect(tiktokUrl('vt.tiktok.com/ZSxyz789')).toBe('https://vt.tiktok.com/ZSxyz789/')
    expect(tiktokUrl('https://www.tiktok.com/t/ZTabc123/')).toBe('https://www.tiktok.com/t/ZTabc123/')
  })
  it('refuse ce qui n’est pas une vidéo TikTok (profil, autre site, faux domaine)', () => {
    expect(tiktokUrl('https://www.tiktok.com/@modele.demo')).toBeNull()
    expect(tiktokUrl('https://www.tiktok.com/')).toBeNull()
    expect(tiktokUrl('https://www.instagram.com/reel/AbC/')).toBeNull()
    expect(tiktokUrl('https://tiktok.com.evil.example/@a/video/7300000000000000001')).toBeNull()
    expect(tiktokUrl('https://eviltiktok.com/@a/video/7300000000000000001')).toBeNull()
  })
  it('réponse du service : vidéo HD d’abord, compte, refus des adresses hors TikTok', () => {
    expect(pickVideo(ok())).toEqual({ ok: true, url: 'https://v16-notes.tiktokcdn-us.com/def/video/y.mp4', user: 'modele.demo', id: '7300000000000000001', duration: 12 })
    expect(pickVideo(ok({ hdplay: '' })).url).toBe('https://v16m.tiktokcdn-us.com/abc/video/x.mp4')
    expect(pickVideo(ok({ hdplay: '/video/media/hdplay/7300000000000000001.mp4' })).url).toBe('https://www.tikwm.com/video/media/hdplay/7300000000000000001.mp4')
    // une adresse vers un autre site (ou en http) n'est jamais renvoyée
    expect(pickVideo(ok({ hdplay: 'https://169.254.169.254/latest', play: 'http://v16m.tiktokcdn-us.com/x.mp4' })).ok).toBe(false)
    expect(pickVideo(ok({ images: ['a.jpg', 'b.jpg'] })).error).toMatch(/diaporama/)
    expect(pickVideo({ code: -1, msg: 'Url parsing is failed!' }).error).toMatch(/introuvable/)
    expect(pickVideo(null).ok).toBe(false)
  })
  it('limite du service gratuit : on attend puis on réessaie (3 fois au plus)', async () => {
    const asked = []
    const replies = [{ code: -1, msg: 'Free Api Limit: 1 request/second.' }, ok()]
    const out = await resolveTikTok('https://vm.tiktok.com/ZMabc123/', async u => { asked.push(u); return replies.shift() }, async () => undefined)
    expect(out.ok).toBe(true)
    expect(asked).toEqual(Array(2).fill('https://www.tikwm.com/api/?hd=1&url=https%3A%2F%2Fvm.tiktok.com%2FZMabc123%2F'))
    const never = await resolveTikTok('https://vm.tiktok.com/ZMabc123/', async () => ({ code: -1, msg: 'Free Api Limit' }), async () => undefined)
    expect(never).toEqual({ ok: false, error: 'trop de demandes, réessaie dans quelques secondes' })
    expect((await resolveTikTok('https://example.com/x', async () => ok())).error).toMatch(/pas un lien/)
  })
})
