import { describe, it, expect } from 'vitest'
import { findWinner, updateRepostState, dueToday, recordRepost, stopWinner, mergeReposts, parseRepostState, emptyReposts, matchReposts, exhausted, parisDay, setRepostEnabled, median, WIN_MIN_VIEWS, type RepostState } from './irtWinnerRepost'
import type { IgStat, RecentReel } from './irtStats'

const H = 3600_000, D = 24 * H
const NOW = Date.parse('2026-12-04T13:00:00Z')   // 14 h à Paris
const reel = (code: string, views: number, hAgo: number): RecentReel => ({ code, views, at: NOW - hAgo * H })
const stat = (recent: RecentReel[], over: Partial<IgStat> = {}): IgStat => ({ username: 'x', recent, at: new Date(NOW).toISOString(), ...over })
// compte « normal » : 5 Reels autour de 300 vues, plus un Reel à 9 000 vues publié il y a 30 h → winner (×30)
const NORMAL = [reel('AAAAA1', 280, 50), reel('AAAAA2', 310, 74), reel('AAAAA3', 300, 98), reel('AAAAA4', 260, 122), reel('AAAAA5', 350, 146)]
const WIN = reel('WINNER1', 9000, 30)

describe('winner d’un compte : par rapport à ses AUTRES Reels', () => {
  it('Reel ≥ 3 × la médiane des autres et ≥ 2 000 vues → winner', () => {
    expect(findWinner(stat([...NORMAL, WIN]), NOW)).toEqual({ code: 'WINNER1', views: 9000, ratio: 30, base: 300 })
  })
  it('un compte qui fait 8 000 vues partout n’a pas de winner à 10 000 ; 1 500 vues ×5 non plus (pas assez de vues)', () => {
    const big = [8000, 7500, 8200, 7900, 8100].map((v, i) => reel(`BIG${i}xx`, v, 50 + i * 24))
    expect(findWinner(stat([...big, reel('BIGWIN', 10000, 30)]), NOW)).toBeNull()
    expect(findWinner(stat([...NORMAL, reel('SMALLW', 1500, 30)]), NOW)).toBeNull()
    expect(WIN_MIN_VIEWS).toBe(2000)
  })
  it('pas assez de Reels pour juger, Reel trop vieux (> 7 j), compte introuvable : rien', () => {
    expect(findWinner(stat([NORMAL[0], NORMAL[1], WIN]), NOW)).toBeNull()
    expect(findWinner(stat([...NORMAL, reel('OLDWIN', 9000, 8 * 24)]), NOW)).toBeNull()
    expect(findWinner(stat([...NORMAL, WIN], { missing: true }), NOW)).toBeNull()
  })
  it('médiane', () => { expect(median([3, 1, 2])).toBe(2); expect(median([4, 1, 2, 3])).toBe(2.5); expect(median([])).toBe(0) })
})

describe('reposté chaque jour, en premier, tant qu’il marche', () => {
  const start = () => updateRepostState(emptyReposts(), { lea: stat([...NORMAL, WIN]) }, ['@lea'], NOW).state
  it('repéré → à reposter aujourd’hui ; une fois prévu aujourd’hui, plus rien avant demain (heure de Paris)', () => {
    let st = start()
    expect(st.winners.lea).toMatchObject({ code: 'WINNER1', status: 'active', base: 300 })
    expect(dueToday(st, '@lea', NOW)?.code).toBe('WINNER1')
    st = recordRepost(st, '@lea', 'd1', NOW)
    expect(dueToday(st, '@lea', NOW + 5 * H)).toBeNull()                       // 19 h le même jour
    expect(dueToday(st, '@lea', NOW + 11 * H)?.code).toBe('WINNER1')           // 00 h 00 à Paris le lendemain
    expect(parisDay(NOW + 11 * H)).toBe('2026-12-05')
  })
  it('reposts coupés pour l’espace : rien à reposter', () => {
    expect(dueToday(setRepostEnabled(start(), false, NOW), '@lea', NOW)).toBeNull()
  })
  it('chaque repost est retrouvé dans les stats (1er Reel publié après lui) et jugé après 24 h', () => {
    let st = recordRepost(start(), '@lea', 'd1', NOW)
    const repost = { code: 'REPOST1', views: 2400, at: NOW + 10 * 60_000 }
    const w = matchReposts(st.winners.lea, [...NORMAL, WIN, repost], NOW + 30 * H)
    expect(w.reposts[0]).toMatchObject({ code: 'REPOST1', views: 2400, ok: true })   // ≥ 2 × 300
    st = { ...st, winners: { lea: w } }
    expect(exhausted(st.winners.lea)).toBe(false)
  })
  it('deux reposts de suite qui ne marchent pas → winner arrêté et jamais repris ; un repost jamais retrouvé ne compte pas', () => {
    let st = recordRepost(start(), '@lea', 'd1', NOW)
    st = recordRepost(st, '@lea', 'd1', NOW + D)
    st = recordRepost(st, '@lea', 'd1', NOW + 2 * D)
    const later = NOW + 4 * D + H
    const recent = [...NORMAL, WIN, { code: 'REPA', views: 200, at: NOW + 5 * 60_000 }, { code: 'REPB', views: 350, at: NOW + D + 5 * 60_000 }]
    const out = updateRepostState(st, { lea: stat(recent) }, ['@lea'], later).state
    expect(out.winners.lea.reposts.map(e => e.code ?? (e.lost ? 'perdu' : '?'))).toEqual(['REPA', 'REPB', 'perdu'])
    expect(out.winners.lea.status).toBe('done'); expect(out.done.lea).toContain('WINNER1')
    expect(dueToday(out, '@lea', later)).toBeNull()
    // le même Reel n'est jamais redevenu winner
    expect(updateRepostState(out, { lea: stat(recent) }, ['@lea'], later + H).state.winners.lea.status).toBe('done')
  })
  it('un meilleur winner sur le même compte remplace l’ancien (l’ancien n’est jamais repris)', () => {
    const st = start()
    const out = updateRepostState(st, { lea: stat([...NORMAL, WIN, reel('WINNER2', 20000, 26)]) }, ['@lea'], NOW + H).state
    expect(out.winners.lea.code).toBe('WINNER2'); expect(out.done.lea).toContain('WINNER1')
  })
  it('arrêt à la main depuis la fiche du compte', () => {
    const out = stopWinner(start(), '@lea', NOW)
    expect(out.winners.lea).toMatchObject({ status: 'done', why: 'arrêté à la main' }); expect(dueToday(out, '@lea', NOW)).toBeNull()
  })
  it('rien à enregistrer si rien ne change', () => {
    const st = start()
    expect(updateRepostState(st, { lea: stat([...NORMAL, WIN]) }, ['@lea'], NOW).changed).toBe(false)
  })
})

describe('état partagé (PC et serveur)', () => {
  it('même winner : union des reposts, arrêté si l’un des deux l’a arrêté ; réglage : la modification la plus récente gagne', () => {
    const base = updateRepostState(emptyReposts(), { lea: stat([...NORMAL, WIN]) }, ['@lea'], NOW).state
    const a = setRepostEnabled(recordRepost(base, '@lea', 'd1', NOW), false, NOW + 2 * H)
    const b = stopWinner(recordRepost(base, '@lea', 'd1', NOW + D), '@lea', NOW + D)
    const m = mergeReposts(a, b)
    expect(m.winners.lea.reposts.map(e => e.at)).toEqual([NOW, NOW + D])
    expect(m.winners.lea.status).toBe('done'); expect(m.enabled).toBe(false)
    expect(mergeReposts(a, setRepostEnabled(b, true, NOW + 3 * H)).enabled).toBe(true)
  })
  it('ligne abîmée ou absente : état vide, reposts actifs par défaut', () => {
    expect(parseRepostState(null)).toEqual(emptyReposts())
    const st: RepostState = parseRepostState({ enabled: false, winners: { 'Bad Name': { code: 'x' }, lea: { code: 'WINNER1', views: '9000', status: 'active', reposts: [{ at: 5, dev: 'd1' }, { bad: 1 }] } } })
    expect(st.enabled).toBe(false); expect(Object.keys(st.winners)).toEqual(['lea']); expect(st.winners.lea.reposts).toEqual([{ at: 5, dev: 'd1' }])
  })
})
