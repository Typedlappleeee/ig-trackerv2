import { describe, it, expect } from 'vitest'
import { spaceFor, pageFits, visibleSpaces, viralTabOf, SPACE_HOME, COMMON_PAGES } from './spaces'

const ALL = visibleSpaces(true, true), CLIENT = visibleSpaces(false, false)

describe('espaces de ScaleFlow', () => {
  it('un client ne voit que l’espace commun et GeeLark ; l’accès Blowsome ouvre iRemoTech, Blowsome et Cloud', () => {
    expect(CLIENT).toEqual(['scaleflow', 'veille', 'geelark'])
    expect(visibleSpaces(true, false)).toEqual(['scaleflow', 'veille', 'geelark', 'iremotech', 'blowsome', 'cloud'])
    expect(visibleSpaces(false, true)).toEqual(ALL)
  })
  it('la Banque, le Studio, la Veille… s’ouvrent toujours dans l’espace ScaleFlow', () => {
    for (const from of ALL) for (const p of ['bank', 'studio', 'links', 'blowContent', 'blowGenjutsu', 'explore', 'fbReels'] as const) expect(spaceFor(p, from, ALL)).toBe('scaleflow')
    expect(pageFits('bank', 'geelark')).toBe(false); expect(pageFits('bank', 'scaleflow')).toBe(true)
  })
  it('la Veille a son espace : 4 rubriques, une page chacune, ouvertes de partout', () => {
    for (const from of ALL) for (const p of ['viral', 'viralReels', 'viralTrends', 'viralMine'] as const) expect(spaceFor(p, from, ALL)).toBe('veille')
    expect(viralTabOf('viralReels')).toBe('explore'); expect(viralTabOf('viralMine')).toBe('accounts'); expect(viralTabOf('viral')).toBe('dash'); expect(viralTabOf('bank')).toBeNull()
    expect(pageFits('viralReels', 'veille')).toBe(true); expect(pageFits('viralReels', 'scaleflow')).toBe(false)
  })
  it('une page d’un service ouverte depuis l’accueil bascule dans ce service', () => {
    expect(spaceFor('publish', 'scaleflow', ALL)).toBe('geelark')
    expect(spaceFor('phones', 'iremotech', ALL)).toBe('geelark')
    expect(spaceFor('irtPosting', 'scaleflow', ALL)).toBe('iremotech')
    expect(spaceFor('blowDuo', 'scaleflow', ALL)).toBe('blowsome')
    expect(spaceFor('activity', 'scaleflow', ALL)).toBe('geelark')
  })
  it('une page présente dans plusieurs services reste dans le service courant', () => {
    expect(spaceFor('publish', 'blowsome', ALL)).toBe('blowsome')
    expect(spaceFor('hub', 'cloud', ALL)).toBe('cloud')
    expect(spaceFor('hub', 'geelark', ALL)).toBe('geelark')
  })
  it('réglages, abonnements, admin : là où on est', () => {
    for (const from of ALL) expect(spaceFor('settings', from, ALL)).toBe(from)
    expect(pageFits('settings', 'iremotech')).toBe(true)
  })
  it('service fermé à ce compte : on ne change pas d’espace', () => {
    expect(spaceFor('irtPosting', 'scaleflow', CLIENT)).toBe('scaleflow')
    expect(spaceFor('blowParc', 'geelark', CLIENT)).toBe('geelark')
  })
  it('chaque espace a un accueil qui lui appartient ; les pages communes ne sont dans aucun service', () => {
    for (const s of ALL) expect(pageFits(SPACE_HOME[s], s)).toBe(true)
    for (const p of COMMON_PAGES) for (const s of ['veille', 'geelark', 'iremotech', 'blowsome', 'cloud'] as const) expect(pageFits(p, s)).toBe(false)
  })
})
