import { describe, it, expect, vi } from 'vitest'
import { spoofSeedFor, spoofLook, lookCell, spoofCapacity, spoofSeqOf, withSpoofSeq, copyNumber, isSpoofSeqTag, START_STEP } from './spoofUnique'
import { spoofZoomFactor } from './studioFilters'
// @ts-expect-error fichier JS du serveur (pas de types)
import * as srv from '../../api/_studio.js'

const looks = (key: string, n: number, kind: 'video' | 'image') => Array.from({ length: n }, (_, i) => spoofLook(spoofSeedFor(key, i + 1, kind), kind))

describe('spoofSeedFor — vidéo', () => {
  it('donne toujours le même seed pour le même fichier et le même numéro', async () => {
    const a = [1, 2, 7, 40].map(k => spoofSeedFor('Insta ABC', k, 'video'))
    expect([1, 2, 7, 40].map(k => spoofSeedFor('Insta ABC', k, 'video'))).toEqual(a)
    // même résultat dans un autre onglet / sur un autre PC (rien n'est gardé d'un calcul à l'autre), quel que soit l'ordre
    vi.resetModules()
    const fresh = await import('./spoofUnique')
    expect([40, 7, 2, 1].map(k => fresh.spoofSeedFor('Insta ABC', k, 'video')).reverse()).toEqual(a)
  })
  it('ne donne jamais le même zoom ET le même début à deux copies du même fichier, jusqu’à 465 copies', () => {
    for (const key of ['Insta DgqT53epBpm', 'IMG_4821', 'vidéo · é']) {
      const l = looks(key, spoofCapacity('video'), 'video')
      expect(spoofCapacity('video')).toBe(465)
      expect(new Set(l.map(x => lookCell(x, 'video'))).size).toBe(465)
      // débuts sur la grille de 0,05 s : deux débuts différents sont écartés d'au moins une image
      expect(l.every(x => Math.round(x.start * 100) % Math.round(START_STEP * 100) === 0)).toBe(true)
    }
  })
  it('donne un zoom différent à chacune des 31 premières copies, bien écartés au début', () => {
    const l = looks('Insta DgqT53epBpm', 31, 'video')
    expect(new Set(l.map(x => x.zoom)).size).toBe(31)
    const ten = l.slice(0, 10).map(x => x.zoom).sort((a, b) => a - b)
    expect(Math.min(...ten.slice(1).map((z, i) => z - ten[i]))).toBeGreaterThanOrEqual(0.0019)
  })
  it('au-delà de 465 copies, donne encore un réglage exact jamais servi', () => {
    const l = looks('IMG_4821', 520, 'video')
    expect(new Set(l.map(x => `${x.zoom}|${x.start}|${x.end}`)).size).toBe(520)
  })
  it('ne donne pas la même suite à deux fichiers différents', () => {
    expect(looks('a', 8, 'video').map(x => lookCell(x, 'video'))).not.toEqual(looks('b', 8, 'video').map(x => lookCell(x, 'video')))
  })
  it('choisit des seeds que le serveur lit pareil (mêmes zoom et coupes dans la commande)', () => {
    for (let k = 1; k <= 60; k++) {
      const seed = spoofSeedFor('Insta ABC', k, 'video'), l = spoofLook(seed, 'video')
      expect(Number.isInteger(seed) && seed >= 1 && seed < 2_000_000_000).toBe(true)
      expect(srv.spoofFilter(seed, 'normal')).toContain(`scale=iw*${l.zoom.toFixed(3)}:ih*${l.zoom.toFixed(3)}`)
      expect(srv.spoofTrim(seed)).toEqual({ start: l.start, end: l.end })
      // jamais un zoom à cheval sur un arrondi
      const raw = spoofZoomFactor(seed, 'normal') * 1000
      expect(Math.abs(raw - Math.floor(raw) - 0.5)).toBeGreaterThan(1e-4)
    }
  })
})

describe('spoofSeedFor — photo', () => {
  it('ne donne jamais le même zoom à deux copies de la même photo, jusqu’à 301 copies', () => {
    expect(spoofCapacity('image')).toBe(301)
    const l = looks('photo story 3', 301, 'image')
    expect(new Set(l.map(x => x.zoom)).size).toBe(301)
  })
  it('écarte bien les premières copies', () => {
    const ten = looks('photo story 3', 10, 'image').map(x => x.zoom).sort((a, b) => a - b)
    expect(Math.min(...ten.slice(1).map((z, i) => z - ten[i]))).toBeGreaterThanOrEqual(0.0015)
  })
  it('choisit des seeds que le serveur lit pareil', () => {
    for (let k = 1; k <= 40; k++) {
      const seed = spoofSeedFor('photo story 3', k, 'image'), l = spoofLook(seed, 'image')
      const args: string[] = srv.imageSpoofArgs({ seed, intensity: 'normal' })
      expect(args.join(' ')).toContain(`crop=iw/${l.zoom.toFixed(4)}:ih/${l.zoom.toFixed(4)}`)
      expect(args[args.indexOf('-q:v') + 1]).toBe(String(l.q))
    }
  })
  it('respecte l’intensité demandée', () => {
    const l = Array.from({ length: 20 }, (_, i) => spoofLook(spoofSeedFor('p', i + 1, 'image', 'subtle'), 'image', 'subtle'))
    expect(l.every(x => x.zoom >= 1.01 && x.zoom <= 1.025)).toBe(true)
    expect(new Set(l.map(x => x.zoom)).size).toBe(20)
  })
})

describe('compteur de copies (tag de l’original)', () => {
  it('lit le plus grand numéro déjà donné', () => {
    expect(spoofSeqOf(null)).toBe(0)
    expect(spoofSeqOf(['fav', 'spoof-src'])).toBe(0)
    expect(spoofSeqOf(['spoof-src', 'spoofn:12'])).toBe(12)
    expect(spoofSeqOf(['spoofn:3', 'spoofn:9', 'spoofn:x'])).toBe(9)
  })
  it('pose le compteur sans toucher aux autres tags, jamais en dessous de celui déjà là', () => {
    expect(withSpoofSeq(['fav', 'spoof-src'], 5)).toEqual(['fav', 'spoof-src', 'spoofn:5'])
    expect(withSpoofSeq(['spoofn:5', 'fav'], 8)).toEqual(['fav', 'spoofn:8'])
    expect(withSpoofSeq(['spoofn:8'], 3)).toEqual(['spoofn:8'])
    expect(withSpoofSeq(null, 0)).toEqual([])
    expect(isSpoofSeqTag('spoofn:4')).toBe(true)
    expect(isSpoofSeqTag('spoof-src')).toBe(false)
  })
  it('retrouve le numéro d’une copie dans son titre', () => {
    expect(copyNumber('Insta ABC · copie 7', 'Insta ABC')).toBe(7)
    expect(copyNumber('Insta ABC · copie 7 · copie 2', 'Insta ABC')).toBeNull()
    expect(copyNumber('Insta ABCD · copie 7', 'Insta ABC')).toBeNull()
    expect(copyNumber('Kenza · vidéo 4 · v3', 'Kenza · vidéo 4', ' · v')).toBe(3)
    expect(copyNumber('Insta ABC', 'Insta ABC')).toBeNull()
  })
})
