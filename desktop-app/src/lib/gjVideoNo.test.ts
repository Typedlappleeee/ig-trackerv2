import { describe, it, expect } from 'vitest'
import { makeVideoNumbering, maxVideoNo, videoTitle, type VideoNoIO } from './gjVideoNo'

const scope = { orgId: 'org', userId: 'u' }
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Fausse Banque : `rows` = titres ; la lecture rend au plus `cap` lignes par appel (comme la vraie base). */
function bank(rows: string[], cap = 1000, delay = 5) {
  let reads = 0
  const io: VideoNoIO = {
    titles: async (_s, model, from, size) => { reads++; await wait(delay); return rows.filter(t => t.toLowerCase().startsWith(model.toLowerCase() + ' ')).slice(from, from + Math.min(size, cap)) },
    taken: async (_s, title) => { await wait(1); return rows.some(t => t === title || t.startsWith(title + ' ·')) },
  }
  return { io, reads: () => reads, rows }
}

describe('numéro des vidéos Genjutsu', () => {
  it('lit le plus grand numéro, versions et copies comprises', () => {
    expect(videoTitle('char_knz', 7)).toBe('char_knz 007')
    expect(maxVideoNo(['char_knz 012', 'char_knz 274 · v2', 'CHAR_KNZ 090 · copie 3', 'char_knzX 999', 'autre 400', null], 'char_knz')).toBe(274)
    expect(maxVideoNo([], 'char_knz')).toBe(0)
  })
  it('huit rendus qui finissent en même temps ont huit numéros différents', async () => {
    const b = bank(['char_knz 273', 'char_knz 273 · v1'])
    const next = makeVideoNumbering(b.io)
    const got = await Promise.all(Array.from({ length: 8 }, () => next(scope, 'char_knz')))
    expect(got).toEqual([274, 275, 276, 277, 278, 279, 280, 281])
    expect(b.reads()).toBe(1)
  })
  it('lit toute la Banque quand la modèle a plus de 1 000 fichiers', async () => {
    // 273 vidéos anciennes avec 4 copies chacune (1 365 lignes), puis les vidéos 274 à 290 : elles sont après la 1 000e ligne
    const rows = [...Array.from({ length: 273 }, (_, i) => [videoTitle('char_knz', i + 1), ...[1, 2, 3, 4].map(c => `${videoTitle('char_knz', i + 1)} · copie ${c}`)]).flat(), ...Array.from({ length: 17 }, (_, i) => videoTitle('char_knz', 274 + i))]
    const b = bank(rows, 1000, 0)
    expect(await makeVideoNumbering(b.io)(scope, 'char_knz')).toBe(291)
    expect(b.reads()).toBe(2)
  })
  it('saute un numéro qu’un collègue a pris entre-temps', async () => {
    const b = bank(['char_knz 010'])
    const next = makeVideoNumbering(b.io)
    expect(await next(scope, 'char_knz')).toBe(11)
    b.rows.push('char_knz 012', 'char_knz 013 · v1')   // rangés par un autre PC
    expect(await next(scope, 'char_knz')).toBe(14)
  })
  it('compte à part chaque modèle et chaque espace', async () => {
    const next = makeVideoNumbering(bank(['a 005', 'b 002']).io)
    expect(await next(scope, 'a')).toBe(6)
    expect(await next(scope, 'b')).toBe(3)
    expect(await next({ orgId: null, userId: 'u' }, 'a')).toBe(6)
  })
  it('une lecture impossible donne une erreur (jamais le numéro 1), et la fois suivante relit', async () => {
    let fail = true
    const io: VideoNoIO = { titles: async () => { if (fail) throw new Error('réseau'); return ['m 041'] }, taken: async () => false }
    const next = makeVideoNumbering(io)
    await expect(next(scope, 'm')).rejects.toThrow('réseau')
    fail = false
    expect(await next(scope, 'm')).toBe(42)
  })
})
