import { describe, it, expect } from 'vitest'
import { baseTitle, stackCopies, proposeModelMoves, parseTemplate, templatePaths, groupModelsByMarket, marketsOfTags } from './bankSpaces'

describe('Banque par modèle', () => {
  it('titre d’origine', () => {
    expect(baseTitle('kenz 122 · v1 · copie 3')).toBe('kenz 122')
    expect(baseTitle('Kenza-6 083')).toBe('kenza-6 083')
  })
  it('copies empilées sous l’original (même dossier), pile dépliable', () => {
    const l = [
      { id: 'c1', title: 'kenz 122 · copie 1', folder: 'K' }, { id: 'o', title: 'kenz 122', folder: 'K' },
      { id: 'c2', title: 'kenz 122 · v1 · copie 2', folder: 'K' }, { id: 'x', title: 'kenz 130', folder: 'K' },
      { id: 'y', title: 'kenz 122', folder: 'Autre' },
    ]
    const s = stackCopies(l, new Set())
    expect(s.list.map(i => i.id)).toEqual(['o', 'x', 'y'])
    expect(s.size.get('o')).toBe(3)
    const open = stackCopies(l, new Set([s.keyOf.get('o')!]))
    expect(open.list.map(i => i.id)).toEqual(['c1', 'o', 'c2', 'x', 'y'])
  })
  it('rangement proposé par le nom du dossier', () => {
    const moves = proposeModelMoves(['kenz 122', 'Kenza-6', 'zoe reels', 'Divers', 'Kenza', 'Commun'], ['Kenza', 'Zoé'], f => f.startsWith('zoe') ? 0.2 : 0.9)
    expect(moves).toEqual([
      { src: 'kenz 122', model: 'Kenza', dest: 'Kenza/Reels' },
      { src: 'Kenza-6', model: 'Kenza', dest: 'Kenza/Reels' },
      { src: 'zoe reels', model: 'Zoé', dest: 'Zoé/Feed' },
    ])
  })
})

describe('template et marchés des modèles', () => {
  it('template : lignes propres, sans doublon ; vide = rubriques par défaut', () => {
    expect(parseTemplate(' Reels / Originaux \nReels/Originaux\n\nStories/CTA')).toEqual(['Reels/Originaux', 'Stories/CTA'])
    expect(templatePaths('Kenza', [])).toEqual(['Kenza/Reels', 'Kenza/Feed', 'Kenza/Stories', 'Kenza/Genjutsu'])
    expect(templatePaths('Zoé', ['Reels/Spoof'])).toEqual(['Zoé/Reels/Spoof'])
  })
  it('modèles groupées par marché (une modèle sur 2 marchés dans les 2), Commun à part', () => {
    const mk: Record<string, ('fr' | 'us' | 'de')[]> = { Kenza: ['fr', 'us'], Zoe: ['de'], Lia: [] }
    expect(groupModelsByMarket(['Kenza', 'Zoe', 'Lia', 'Commun'], m => mk[m] ?? [])).toEqual([
      { label: '🇫🇷 France', models: ['Kenza'] }, { label: '🇺🇸 USA', models: ['Kenza'] }, { label: '🇩🇪 Allemagne', models: ['Zoe'] }, { label: 'Sans marché', models: ['Lia'] },
    ])
    expect(marketsOfTags(['model', 'market:us'])).toEqual(['us'])
  })
})

import { groupFolders } from './bankSpaces'
describe('sélecteur de destination des outils', () => {
  it('Banque principale puis chaque modèle avec ses dossiers', () => {
    expect(groupFolders(['Divers', 'Kenza', 'Kenza/Reels', 'Zoe/Feed'], ['Kenza', 'Zoe'])).toEqual([
      { label: 'Banque principale', paths: ['Divers'] },
      { label: '👤 Kenza', paths: ['Kenza', 'Kenza/Reels'] },
      { label: '👤 Zoe', paths: ['Zoe', 'Zoe/Feed'] },
    ])
  })
})

describe('banques hors modèle (Telegram…)', () => {
  it('groupe « Hors modèle » à part, après les marchés', () => {
    const g = groupModelsByMarket(['Kenza FR', 'Telegram'], m => (m === 'Kenza FR' ? ['fr'] : []), m => m === 'Telegram')
    expect(g).toEqual([{ label: '🇫🇷 France', models: ['Kenza FR'] }, { label: 'Hors modèle', models: ['Telegram'] }])
  })
})

import { toggleMarket, marketShows } from './bankSpaces'
describe('modèle universelle (aucun marché en particulier)', () => {
  it('Universelle et pays s’excluent', () => {
    expect(toggleMarket(['fr', 'us'], 'universal')).toEqual(['universal'])
    expect(toggleMarket(['universal'], 'de')).toEqual(['de'])
    expect(toggleMarket(['universal'], 'universal')).toEqual([])
    expect(toggleMarket(['fr'], 'us')).toEqual(['fr', 'us'])
  })
  it('groupe à part en tête du menu, lu depuis le tag', () => {
    expect(marketsOfTags(['model', 'market:universal'])).toEqual(['universal'])
    const g = groupModelsByMarket(['Kenza', 'Mia'], m => (m === 'Mia' ? ['universal'] : ['fr']))
    expect(g.map(x => x.label)).toEqual(['🌍 Universelles · tous les marchés', '🇫🇷 France'])
  })
  it('visible quel que soit le marché filtré', () => {
    expect(marketShows('🌍 Universelles · tous les marchés', 'de')).toBe(true)
    expect(marketShows('🇫🇷 France', 'de')).toBe(false)
    expect(marketShows('🇩🇪 Allemagne', 'de')).toBe(true)
    expect(marketShows('🇫🇷 France', 'universal')).toBe(false)
    expect(marketShows('🇫🇷 France', 'all')).toBe(true)
  })
})

import { igUsernamesFrom, refAccountsOfTags, refLinksOfTags, linksFrom } from './bankSpaces'
describe('références d’une modèle', () => {
  it('comptes collés : @nom, nom, lien de profil ; jamais un lien de post', () => {
    expect(igUsernamesFrom('@Lina.Rose kenza_fr https://www.instagram.com/mia.demo/?igsh=abc instagram.com/zoe.x')).toEqual(['lina.rose', 'kenza_fr', 'mia.demo', 'zoe.x'])
    expect(igUsernamesFrom('https://www.instagram.com/reel/ABC123/ instagram.com/p/XYZ987 https://pinterest.com/x')).toEqual([])
    expect(igUsernamesFrom('@lina, @LINA')).toEqual(['lina'])
  })
  it('liens de photos : https ajouté, suivi d’Instagram retiré, sans doublon', () => {
    expect(linksFrom('instagram.com/p/ABC123/?igsh=xyz\nhttps://www.pinterest.com/pin/42/ texte https://www.instagram.com/p/ABC123/')).toEqual([
      'https://instagram.com/p/ABC123/', 'https://www.pinterest.com/pin/42/', 'https://www.instagram.com/p/ABC123/',
    ])
    expect(linksFrom('pas un lien, juste du texte')).toEqual([])
  })
  it('lus depuis les tags de la modèle', () => {
    const tags = ['model', 'market:fr', 'ref:lina', 'reflink:https://x.com/a', 'ref:mia']
    expect(refAccountsOfTags(tags)).toEqual(['lina', 'mia'])
    expect(refLinksOfTags(tags)).toEqual(['https://x.com/a'])
  })
})
