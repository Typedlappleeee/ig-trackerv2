import { describe, it, expect, beforeEach } from 'vitest'
import { phoneFileNames, phoneExt, withExt, resetPhoneNames } from './irtFileNames'

describe('noms des fichiers envoyés sur les iPhones', () => {
  beforeEach(() => resetPhoneNames())
  it('comme sorti d’un iPhone : IMG_ + 4 chiffres + vraie extension en majuscules, jamais le titre de la Banque', () => {
    const [n] = phoneFileNames([{ src: 'videos/org/kenz 127 · v1 · copie 2.mp4', video: true }])
    expect(n).toMatch(/^IMG_\d{4}\.MP4$/)
    expect(n).not.toMatch(/kenz|copie/i)
    expect(phoneExt('a/b/photo.jpeg?token=x', false)).toBe('JPG')
    expect(phoneExt('a/b/clip.MOV', true)).toBe('MOV')
    expect(phoneExt(null, true)).toBe('MP4'); expect(phoneExt('sans-extension', false)).toBe('JPG')
    expect(withExt('IMG_0042.PNG', 'JPG')).toBe('IMG_0042.JPG')
  })
  it('jamais deux fois le même nom, même avec un hasard qui retombe pareil', () => {
    const fixed = () => 0.5
    const a = phoneFileNames([{ src: 'x.mp4', video: true }], fixed)
    const b = phoneFileNames([{ src: 'y.mp4', video: true }], () => 0.5)
    expect(a[0]).not.toBe(b[0])
    const many = Array.from({ length: 300 }, () => phoneFileNames([{ src: 'z.mp4', video: true }])[0])
    expect(new Set(many).size).toBe(300)
  })
  it('carrousel : numéros qui se suivent dans l’ordre d’envoi (le dernier envoyé, en tête du carrousel, a le plus grand)', () => {
    const ns = phoneFileNames([{ src: 'a.jpg', video: false }, { src: 'b.png', video: false }, { src: 'c.jpg', video: false }], () => 0.1)
    const nums = ns.map(s => Number(s.slice(4, 8)))
    expect(nums[1]).toBe(nums[0] + 1); expect(nums[2]).toBe(nums[0] + 2)
    expect(ns[1].endsWith('.PNG')).toBe(true)
  })
})
