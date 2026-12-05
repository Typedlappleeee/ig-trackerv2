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
