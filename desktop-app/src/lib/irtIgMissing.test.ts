import { vi, describe, it, expect } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { igDownloadPrompt, outsideInstagram } from './iremotechVision'

// mots tels que lus à l'écran (journal et captures des iPhones KENZAFR du 05/12/2026)
const w = (s: string, cy = 300) => s.split(/\s+/).map((text, i) => ({ text, cx: 40 + i * 30, cy }))
const H = 720

describe('Instagram plus installé / pas à l’écran', () => {
  it('alerte « Download "Instagram" Using Cellular Data? » reconnue', () => {
    const alert = [...w('Weather Stocks Find My Home', 80), ...w('Download “Instagram” Using Cellular Data?', 270), ...w('The app download size is 357 MB.', 310), ...w('Later on Wi-Fi Download', 370)]
    expect(igDownloadPrompt(alert)).toBe(true)
    expect(outsideInstagram(alert, H)).toBe(true)
    expect(igDownloadPrompt(w('Download your information from Instagram', 300))).toBe(false)   // page d'Instagram
  })
  it('accueil d’iOS, écran des widgets, Apple Music : pas Instagram (jamais de tap « barre d’onglets » dessus)', () => {
    expect(outsideInstagram([...w('FaceTime Calendar Photos Camera', 110), ...w('Mail Notes Reminders Clock', 200), ...w('Maps Health Settings', 390)], H)).toBe(true)
    expect(outsideInstagram([...w('Dow Jones S&P 500', 175), ...w('Turn on App & Website Activity in Screen Time.', 365)], H)).toBe(true)
    expect(outsideInstagram([...w('What’s New in Apple Music', 200), ...w('Listen Radio Browse', 600)], H)).toBe(true)
  })
  it('écran d’Instagram dont la légende cite des noms d’apps : toujours dans Instagram', () => {
    expect(outsideInstagram([...w('Reels Following', 40), ...w('mes notes dans mon calendar et maps', 600)], H)).toBe(false)
  })
  it('fil et profil d’Instagram : dans Instagram', () => {
    expect(outsideInstagram([...w('For you', 40), ...w('Your story', 150)], H)).toBe(false)
    expect(outsideInstagram([...w('12 posts 340 followers 80 following', 160), ...w('Edit profile Share profile', 260)], H)).toBe(false)
  })
})

// Profil d'Instagram, NOUVELLE mise en page (capture du 05/12/2026, 328 × 598) : le nom du compte n'est plus dans la
// barre du haut (« + », Threads, ☰) mais à droite de la photo, au-dessus des compteurs.
import { lowProfileName, profileHeaderUsername } from './iremotechVision'
describe('profil : nom du compte sous la barre du haut', () => {
  const W2 = 328, H2 = 598
  const at = (text: string, cx: number, cy: number) => ({ text, cx, cy })
  const profile = [at('Start', 40, 95), at('your', 66, 95), at('first', 38, 108), at('note...', 66, 108), at('louanneekenz', 165, 105),
    at('5', 113, 138), at('0', 172, 138), at('0', 250, 138), at('posts', 124, 154), at('followers', 192, 154), at('following', 270, 154), at('Edit', 62, 216), at('profile', 95, 216), at('Share', 196, 216)]
  it('le tap vise le nom lu, jamais la bulle « Start your first note » ni les compteurs', () => {
    expect(lowProfileName(profile, W2, H2)).toEqual({ x: 165, y: 105, text: 'louanneekenz' })
    expect(profileHeaderUsername(profile, W2, H2, ['louanneekenz'])).toBe('louanneekenz')
  })
  it('nom pas lu : position déduite des compteurs ; ancienne mise en page (compteurs hauts) : rien', () => {
    expect(lowProfileName(profile.filter(o => o.text !== 'louanneekenz'), W2, H2)).toEqual({ x: 171, y: 105, text: null })
    const old = [at('aliceha2nbx', 164, 40), at('posts', 150, 110), at('followers', 215, 110), at('following', 285, 110)]
    expect(lowProfileName(old, W2, H2)).toBeNull()
  })
})
