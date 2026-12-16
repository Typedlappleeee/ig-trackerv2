import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { mixedGroups, descDist, matchCopy, planSplit, gridOf, type SplitItem, type Desc } from './bankSplit'

const it0 = (id: string, title: string, o: Partial<SplitItem> = {}): SplitItem => ({ id, title, folder: 'Kenza/Genjutsu', created_at: `2026-12-${id}`, storage_path: `${id}.mp4`, thumbnail_path: `${id}_thumb.jpg`, tags: [], ...o })
const flat = (v: number): Desc => Array(192).fill(v)

describe('vidéos différentes sous le même nom', () => {
  it('repère un nom porté par plusieurs originaux, dans le même dossier seulement', () => {
    const list = [it0('01', 'char 274'), it0('02', 'char 274'), it0('03', 'char 274 · copie 1'), it0('04', 'char 275'), it0('05', 'char 275 · copie 1'),
      it0('06', 'char 276'), it0('07', 'char 276', { folder: 'Autre' }), it0('08', 'Char 274 · v2')]
    const g = mixedGroups(list)
    expect(g).toHaveLength(1)
    expect(g[0].name).toBe('char 274')
    expect(g[0].originals.map(o => o.id)).toEqual(['01', '02'])
    expect(g[0].copies.map(o => o.id)).toEqual(['03', '08'])
  })
  it('ne voit rien quand chaque nom n’a qu’un original', () => {
    expect(mixedGroups([it0('01', 'a'), it0('02', 'a · copie 1'), it0('03', 'a · copie 2'), it0('04', 'b')])).toEqual([])
  })
})

describe('reconnaître la vidéo d’une copie à l’image', () => {
  it('mesure l’écart moyen entre deux images réduites', () => {
    expect(descDist(flat(10), flat(10))).toBe(0)
    expect(descDist(flat(10), flat(52))).toBe(42)
    expect(descDist([], flat(1))).toBe(Infinity)
  })
  it('réduit une image à une grille 8 × 8 par moyenne de chaque case', () => {
    const px = new Uint8Array(64 * 64 * 4)
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const p = (y * 64 + x) * 4; px[p] = x < 8 ? 200 : 0; px[p + 1] = 40; px[p + 2] = y < 8 ? 100 : 0 }
    const g = gridOf(px)
    expect(g).toHaveLength(192)
    expect(g.slice(0, 3)).toEqual([200, 40, 100])   // case en haut à gauche
    expect(g.slice(3, 6)).toEqual([0, 40, 100])     // case suivante sur la 1re ligne
    expect(g.slice(24, 27)).toEqual([200, 40, 0])   // 1re case de la 2e ligne
  })
  it('range la copie avec la vidéo la plus proche quand c’est net (plus petit écart sur toutes ses images)', () => {
    const originals = [{ id: 'A', frames: [flat(90), flat(34)] }, { id: 'B', frames: [flat(80)] }]
    expect(matchCopy(flat(30), originals)).toBe('A')   // 4 d'écart avec A, 50 avec B
  })
  it('ne range pas une copie quand ce n’est pas net', () => {
    expect(matchCopy(flat(30), [{ id: 'A', frames: [flat(60)] }, { id: 'B', frames: [flat(90)] }])).toBeNull()   // trop loin de tout
    expect(matchCopy(flat(30), [{ id: 'A', frames: [flat(34)] }, { id: 'B', frames: [flat(36)] }])).toBeNull()   // deux vidéos pareilles
    expect(matchCopy(flat(30), [{ id: 'A', frames: [flat(42)] }, { id: 'B', frames: [flat(48)] }])).toBeNull()   // pas assez d'écart entre les deux
    expect(matchCopy(null, [{ id: 'A', frames: [flat(30)] }])).toBeNull()                                         // pas de miniature
    expect(matchCopy(flat(30), [])).toBeNull()
  })
})

describe('plan de séparation', () => {
  const g = mixedGroups([
    it0('01', 'char 274'), it0('02', 'char 274', { tags: ['spoof-src', 'spoofn:2'] }), it0('03', 'char 274'),
    it0('04', 'char 274 · copie 1'), it0('05', 'char 274 · copie 2'), it0('06', 'char 274 · copie 1'), it0('07', 'char 274 · copie 5'),
    it0('08', 'char 274 · copie 5'), it0('09', 'char 274 · v1'), it0('10', 'char 274 · copie 3'),
  ])[0]
  const owner = new Map<string, string | null>([['04', '01'], ['05', '01'], ['06', '02'], ['07', '02'], ['08', '02'], ['09', '03'], ['10', null]])
  const plan = planSplit(g, owner, t => t === 'char 274 (2)')

  it('la vidéo la plus ancienne garde son nom, les autres prennent un nom libre', () => {
    expect(plan.videos).toEqual([{ id: '01', title: 'char 274', copies: 2 }, { id: '02', title: 'char 274 (3)', copies: 3 }, { id: '03', title: 'char 274 (4)', copies: 1 }])
  })
  it('chaque copie reconnue prend le nom de sa vidéo ; un numéro en double prend le suivant libre', () => {
    const t = Object.fromEntries(plan.renames.map(r => [r.id, r.title]))
    expect(t['04']).toBeUndefined(); expect(t['05']).toBeUndefined()   // déjà au bon nom
    expect(t['02']).toBe('char 274 (3)'); expect(t['03']).toBe('char 274 (4)')
    expect(t['06']).toBe('char 274 (3) · copie 1'); expect(t['07']).toBe('char 274 (3) · copie 5')
    expect(t['08']).toBe('char 274 (3) · copie 2')   // « copie 5 » déjà prise dans sa pile
    expect(t['09']).toBe('char 274 (4) · v1')
  })
  it('laisse de côté une copie non reconnue et règle le compteur de copies de chaque vidéo', () => {
    expect(plan.unknown).toBe(1)
    expect(plan.renames.some(r => r.id === '10')).toBe(false)
    expect(plan.counters).toEqual([{ id: '01', tags: ['spoofn:2'] }, { id: '02', tags: ['spoof-src', 'spoofn:5'] }])
  })
})
