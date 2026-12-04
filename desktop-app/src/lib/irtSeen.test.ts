import { describe, it, expect } from 'vitest'
import { emptySeen, noteRead, goneAccounts, dropGone, mergeSeen, parseSeen, missingFor, devEntries, withDevEntries, seenKey, applyRead, worthSaving, GONE_AFTER_MS } from './irtSeen'

const H = 3600_000, T0 = Date.parse('2026-12-04T08:00:00Z')
const LIST = ['@lea', '@mia', '@zoe']

describe('compte plus détecté sur son iPhone depuis 48 h', () => {
  it('retiré seulement quand une lecture ne le trouve toujours pas 48 h après la 1re où il manquait', () => {
    let st = noteRead(emptySeen(), 'd1', LIST, ['lea', 'mia'], T0, true)          // @zoe manque pour la 1re fois
    expect(goneAccounts(st, 'd1', LIST)).toEqual([])
    st = noteRead(st, 'd1', LIST, ['lea', 'mia'], T0 + 24 * H, true)                // 24 h après : toujours absent, trop tôt
    expect(goneAccounts(st, 'd1', LIST)).toEqual([])
    expect(missingFor(st, 'd1', '@zoe', T0 + 30 * H)).toBe(30 * H)
    st = noteRead(st, 'd1', LIST, ['mia', 'lea'], T0 + 48 * H, true)                // 48 h après : retiré
    expect(goneAccounts(st, 'd1', LIST)).toEqual(['@zoe'])
    const out = dropGone(st, 'd1', LIST, ['@zoe'])
    expect(out.list).toEqual(['@lea', '@mia'])
    expect(out.state.miss[seenKey('d1', '@zoe')]).toBeUndefined()
  })
  it('revu entre-temps : le compteur repart de zéro', () => {
    let st = noteRead(emptySeen(), 'd1', LIST, ['lea', 'mia'], T0, true)
    st = noteRead(st, 'd1', LIST, ['lea', 'mia', 'zoe'], T0 + 40 * H, true)         // @zoe revu
    st = noteRead(st, 'd1', LIST, ['lea', 'mia'], T0 + 50 * H, true)                // manque à nouveau : 1re fois
    expect(goneAccounts(st, 'd1', LIST)).toEqual([])
    expect(missingFor(st, 'd1', '@zoe', T0 + 50 * H)).toBe(0)
  })
  it('iPhone plus lu du tout (hors ligne) : aucun compte retiré, même après des jours', () => {
    const st = noteRead(emptySeen(), 'd1', LIST, ['lea', 'mia'], T0, true)          // une seule lecture sans @zoe
    expect(goneAccounts(st, 'd1', LIST, GONE_AFTER_MS)).toEqual([])
    expect(goneAccounts(mergeSeen(st, emptySeen()), 'd1', LIST)).toEqual([])
  })
  it('lecture incomplète (peu fiable) : les absents ne comptent pas, les comptes vus sont notés', () => {
    let st = noteRead(emptySeen(), 'd1', LIST, ['lea'], T0, false)
    expect(st.miss).toEqual({}); expect(st.read).toEqual({})
    expect(st.seen[seenKey('d1', '@lea')]).toBe(T0)
    st = noteRead(st, 'd1', LIST, [], T0 + H, true)                                  // lecture vide : rien n'est conclu
    expect(st.miss).toEqual({})
  })
  it('faute de lecture à l’écran tolérée par la comparaison fournie : le compte compte comme vu', () => {
    const same = (a: string, b: string) => a.replace(/[il1]/g, 'l') === b.replace(/[il1]/g, 'l')
    const st = noteRead(emptySeen(), 'd1', ['@lili.rose'], ['l1li.rose', 'mia'], T0, true, same)
    expect(st.miss).toEqual({})
  })
  it('jailbreak (« Default », containers sans @) : jamais touché', () => {
    const st = noteRead(emptySeen(), 'd1', ['Default', '12', '@lea'], ['mia', 'zoe'], T0, true)
    expect(st.miss).toEqual({})
    const jb = noteRead(noteRead(emptySeen(), 'd2', ['12', '13'], ['mia', 'zoe'], T0, true), 'd2', ['12', '13'], ['mia', 'zoe'], T0 + 60 * H, true)
    expect(goneAccounts(jb, 'd2', ['12', '13'])).toEqual([])
  })
  it('deux iPhones : chacun son compteur, le même identifiant sur deux iPhones ne se mélange pas', () => {
    let st = noteRead(emptySeen(), 'd1', ['@lea', '@mia'], ['mia', 'zoe'], T0, true)
    st = noteRead(st, 'd2', ['@lea', '@mia'], ['lea', 'mia'], T0, true)
    st = noteRead(st, 'd1', ['@lea', '@mia'], ['mia', 'zoe'], T0 + 49 * H, true)
    st = noteRead(st, 'd2', ['@lea', '@mia'], ['lea', 'mia'], T0 + 49 * H, true)
    expect(goneAccounts(st, 'd1', ['@lea', '@mia'])).toEqual(['@lea'])
    expect(goneAccounts(st, 'd2', ['@lea', '@mia'])).toEqual([])
  })
})

describe('état partagé entre les PC et le serveur', () => {
  it('fusion : vue la plus récente, 1re absence gardée, absence effacée si le compte a été revu ailleurs', () => {
    const k = seenKey('d1', '@zoe')
    const a = { seen: {}, miss: { [k]: T0 }, read: { d1: T0 } }
    const b = { seen: {}, miss: { [k]: T0 + 10 * H }, read: { d1: T0 + 10 * H } }
    expect(mergeSeen(a, b)).toEqual({ seen: {}, miss: { [k]: T0 }, read: { d1: T0 + 10 * H } })
    const c = { seen: { [k]: T0 + 20 * H }, miss: {}, read: { d1: T0 + 20 * H } }
    expect(mergeSeen(mergeSeen(a, b), c).miss).toEqual({})
  })
  it('entrées d’un iPhone remplacées sans toucher aux autres', () => {
    let st = noteRead(emptySeen(), 'd1', LIST, ['lea'], T0, true)
    st = noteRead(st, 'd2', LIST, ['lea', 'mia', 'zoe'], T0, true)
    const mine = devEntries(noteRead(st, 'd1', LIST, ['lea', 'mia', 'zoe'], T0 + H, true), 'd1')
    const next = withDevEntries(st, 'd1', mine)
    expect(Object.keys(next.miss)).toEqual([])
    expect(next.read).toEqual({ d2: T0, d1: T0 + H })
    expect(next.seen[seenKey('d2', '@zoe')]).toBe(T0)
  })
  it('ligne abîmée ou absente : état vide, jamais d’erreur', () => {
    expect(parseSeen(null)).toEqual(emptySeen())
    expect(parseSeen({ seen: { 'd1::lea': '12', bad: 'x' }, miss: [1, 2], read: 4 })).toEqual({ seen: { 'd1::lea': 12 }, miss: {}, read: {} })
  })
})

describe('une lecture appliquée d’un trait (PC et serveur)', () => {
  it('compte manquant depuis 48 h : retiré de la liste, les autres gardés dans l’ordre', () => {
    const a = applyRead(emptySeen(), 'd1', LIST, ['lea', 'mia'], T0, true)
    expect(a.gone).toEqual([]); expect(a.list).toEqual(LIST)
    const b = applyRead(a.state, 'd1', LIST, ['mia', 'lea'], T0 + 49 * H, true)
    expect(b.gone).toEqual(['@zoe']); expect(b.list).toEqual(['@lea', '@mia'])
    expect(goneAccounts(b.state, 'd1', b.list)).toEqual([])
  })
  it('jamais une liste vidée : si tous les comptes de l’iPhone manquent, aucun n’est retiré', () => {
    const a = applyRead(emptySeen(), 'd1', ['@lea', '@mia'], ['zoe', 'eva'], T0, true)
    const b = applyRead(a.state, 'd1', ['@lea', '@mia'], ['zoe', 'eva'], T0 + 60 * H, true)
    expect(b.gone).toEqual([]); expect(b.list).toEqual(['@lea', '@mia'])
  })
  it('écriture seulement quand quelque chose change pour l’iPhone, ou au bout d’une heure', () => {
    const a = applyRead(emptySeen(), 'd1', LIST, ['lea', 'mia', 'zoe'], T0, true).state
    const same = applyRead(a, 'd1', LIST, ['lea', 'mia', 'zoe'], T0 + 10 * 60_000, true).state
    expect(worthSaving(emptySeen(), a, 'd1', T0)).toBe(true)                 // 1re lecture de l'iPhone
    expect(worthSaving(a, same, 'd1', T0 + 10 * 60_000)).toBe(false)          // rien de neuf 10 min après
    expect(worthSaving(a, same, 'd1', T0 + 2 * H)).toBe(true)                 // dernière lecture rangée trop vieille
    const miss = applyRead(a, 'd1', LIST, ['lea', 'mia'], T0 + 10 * 60_000, true).state
    expect(worthSaving(a, miss, 'd1', T0 + 10 * 60_000)).toBe(true)           // @zoe vient de manquer
    expect(worthSaving(miss, applyRead(miss, 'd1', LIST, ['lea', 'mia', 'zoe'], T0 + 20 * 60_000, true).state, 'd1', T0 + 20 * 60_000)).toBe(true)   // revu
  })
})
