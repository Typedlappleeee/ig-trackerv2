import { describe, it, expect } from 'vitest'
import { findWinner, updateRepostState, dueToday, recordRepost, stopWinner, mergeReposts, parseRepostState, emptyReposts, matchReposts, exhausted, parisDay, setRepostEnabled, median, legacyEnabled, WIN_MIN_VIEWS, type RepostState } from './irtWinnerRepost'
import type { IgStat, RecentReel } from './irtStats'

const H = 3600_000, D = 24 * H
const NOW = Date.parse('2026-12-04T13:00:00Z')   // 14 h à Paris
const reel = (code: string, views: number, hAgo: number): RecentReel => ({ code, views, at: NOW - hAgo * H })
const stat = (recent: RecentReel[], over: Partial<IgStat> = {}): IgStat => ({ username: 'x', recent, at: new Date(NOW).toISOString(), ...over })
// compte « normal » : 5 Reels autour de 300 vues, plus un Reel à 90 000 vues publié il y a 30 h → winner (×300)
const NORMAL = [reel('AAAAA1', 280, 50), reel('AAAAA2', 310, 74), reel('AAAAA3', 300, 98), reel('AAAAA4', 260, 122), reel('AAAAA5', 350, 146)]
const WIN = reel('WINNER1', 90000, 30)

describe('winner d’un compte : un Reel à 50 000 vues ou plus', () => {
  it('Reel ≥ 50 000 vues → winner (avec son écart par rapport aux autres Reels du compte)', () => {
    expect(findWinner(stat([...NORMAL, WIN]), NOW)).toEqual({ code: 'WINNER1', views: 90000, ratio: 300, base: 300 })
    expect(WIN_MIN_VIEWS).toBe(50000)
  })
  it('aucun Reel à 50 000 vues → pas de winner, posts normaux (même un Reel ×30 à 9 000 vues)', () => {
    expect(findWinner(stat([...NORMAL, reel('SMALLW', 9000, 30)]), NOW)).toBeNull()
    expect(findWinner(stat([...NORMAL, reel('ALMOST', 49999, 30)]), NOW)).toBeNull()
  })
  it('plusieurs Reels à 50 000+ : le plus vu ; un gros compte (40 000 partout) a aussi son winner à 60 000', () => {
    expect(findWinner(stat([...NORMAL, WIN, reel('WINNER2', 120000, 60)]), NOW)?.code).toBe('WINNER2')
    const big = [40000, 38000, 42000, 39000, 41000].map((v, i) => reel(`BIG${i}xx`, v, 50 + i * 24))
    expect(findWinner(stat([...big, reel('BIGWIN', 60000, 30)]), NOW)).toMatchObject({ code: 'BIGWIN', ratio: 1.5 })
  })
  it('compte récent (peu de Reels) : winner quand même ; Reel trop vieux (> 7 j), compte introuvable : rien', () => {
    expect(findWinner(stat([NORMAL[0], NORMAL[1], WIN]), NOW)).toMatchObject({ code: 'WINNER1', base: 295 })
    expect(findWinner(stat([WIN]), NOW)).toMatchObject({ code: 'WINNER1', ratio: 0, base: 0 })   // écart inconnu
    expect(findWinner(stat([...NORMAL, reel('OLDWIN', 90000, 8 * 24)]), NOW)).toBeNull()
    expect(findWinner(stat([...NORMAL, WIN], { missing: true }), NOW)).toBeNull()
  })
  it('médiane', () => { expect(median([3, 1, 2])).toBe(2); expect(median([4, 1, 2, 3])).toBe(2.5); expect(median([])).toBe(0) })
})

describe('reposté chaque jour, en premier, tant qu’il marche', () => {
  const start = () => updateRepostState(setRepostEnabled(emptyReposts(), true, 1), { lea: stat([...NORMAL, WIN]) }, ['@lea'], NOW).state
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
    expect(w.reposts[0]).toMatchObject({ code: 'REPOST1', views: 2400, ok: true })   // ≥ 2 × 300 et ≥ 1 000
    const weak = matchReposts(st.winners.lea, [...NORMAL, WIN, { ...repost, views: 800 }], NOW + 30 * H)
    expect(weak.reposts[0].ok).toBe(false)                                          // ≥ 2 × 300 mais < 1 000 vues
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
    const out = updateRepostState(st, { lea: stat([...NORMAL, WIN, reel('WINNER2', 200000, 26)]) }, ['@lea'], NOW + H).state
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
    const base = updateRepostState(setRepostEnabled(emptyReposts(), true, 1), { lea: stat([...NORMAL, WIN]) }, ['@lea'], NOW).state
    const a = setRepostEnabled(recordRepost(base, '@lea', 'd1', NOW), false, NOW + 2 * H)
    const b = stopWinner(recordRepost(base, '@lea', 'd1', NOW + D), '@lea', NOW + D)
    const m = mergeReposts(a, b)
    expect(m.winners.lea.reposts.map(e => e.at)).toEqual([NOW, NOW + D])
    expect(m.winners.lea.status).toBe('done'); expect(m.enabled).toBe(false)
    expect(mergeReposts(a, setRepostEnabled(b, true, NOW + 3 * H)).enabled).toBe(true)
  })
  it('ligne abîmée ou absente : état vide, reposts DÉSACTIVÉS par défaut (activés seulement si quelqu’un a coché la case)', () => {
    expect(parseRepostState(null)).toEqual(emptyReposts()); expect(emptyReposts().enabled).toBe(false)
    expect(parseRepostState({ enabled: true, enabledAt: 0 }).enabled).toBe(false)     // 1re version : activée d'office, sans heure
    expect(parseRepostState({ enabled: true, enabledAt: NOW }).enabled).toBe(true)
    expect(dueToday(updateRepostState(emptyReposts(), { lea: stat([...NORMAL, WIN]) }, ['@lea'], NOW).state, '@lea', NOW)).toBeNull()
    expect(legacyEnabled({ winners: {} })).toBe(true); expect(legacyEnabled({ enabled: true, enabledAt: NOW })).toBe(false); expect(legacyEnabled({ enabled: false })).toBe(false); expect(legacyEnabled(null)).toBe(false)
    // winner repéré avec l'ancien seuil (2 000 vues) : ignoré
    expect(Object.keys(parseRepostState({ winners: { old: { code: 'OLDWIN1', views: 9000, status: 'active', reposts: [] } } }).winners)).toEqual([])
    const st: RepostState = parseRepostState({ enabled: false, winners: { 'Bad Name': { code: 'x' }, lea: { code: 'WINNER1', views: '90000', status: 'active', reposts: [{ at: 5, dev: 'd1' }, { bad: 1 }] } } })
    expect(st.enabled).toBe(false); expect(Object.keys(st.winners)).toEqual(['lea']); expect(st.winners.lea.reposts).toEqual([{ at: 5, dev: 'd1' }])
  })
})
