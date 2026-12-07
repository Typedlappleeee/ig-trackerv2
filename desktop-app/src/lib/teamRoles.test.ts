import { describe, expect, it } from 'vitest'
import { creatorMode, creatorPage, isCreator, roleUpdate, teamRoleOf } from './teamRoles'

describe('rôle VA création', () => {
  it('seulement un membre marqué creator', () => {
    expect(isCreator('member', { creator: true })).toBe(true)
    expect(isCreator('member', {})).toBe(false)
    expect(isCreator('admin', { creator: true })).toBe(false)
    expect(isCreator('owner', { creator: true })).toBe(false)
    expect(isCreator(null, { creator: true })).toBe(false)
  })
  it('rôle affiché', () => {
    expect(teamRoleOf({ role: 'member', perm_overrides: { creator: true } })).toBe('creator')
    expect(teamRoleOf({ role: 'viewer', perm_overrides: null })).toBe('viewer')
  })
  it('changer de rôle garde les autres réglages du membre', () => {
    const pg = { phone_groups: { mode: 'allow' as const, list: ['A'] } }
    expect(roleUpdate('creator', pg)).toEqual({ role: 'member', perm_overrides: { ...pg, creator: true } })
    expect(roleUpdate('admin', { ...pg, creator: true })).toEqual({ role: 'admin', perm_overrides: pg })
    expect(roleUpdate('member', null)).toEqual({ role: 'member', perm_overrides: {} })
  })
  it('pages permises : Banque, Références, Genjutsu, Réglages ; le reste → Banque', () => {
    expect(creatorPage('blowGenjutsu')).toBe('blowGenjutsu')
    expect(creatorPage('refs')).toBe('refs')
    expect(creatorPage('settings')).toBe('settings')
    expect(creatorPage('irtPosting')).toBe('bank')
    expect(creatorPage('sfHome')).toBe('bank')
    expect(creatorPage('pricing')).toBe('bank')
  })
})

describe('mode VA création selon l’organisation ouverte', () => {
  const o = (id: string, role: 'member' | 'admin', creator: boolean) => ({ org: { id }, member: { role, perm_overrides: creator ? { creator: true } : {} } })
  it('VA création dans sa seule agence : partout, espace perso compris', () => {
    expect(creatorMode([o('a', 'member', true)], 'a')).toEqual({ here: true, everywhere: true })
    expect(creatorMode([o('a', 'member', true)], null)).toEqual({ here: true, everywhere: true })
  })
  it('VA création ici mais membre ailleurs : seulement dans cette agence', () => {
    const l = [o('a', 'member', true), o('b', 'member', false)]
    expect(creatorMode(l, 'a')).toEqual({ here: true, everywhere: false })
    expect(creatorMode(l, 'b').here).toBe(false)
    expect(creatorMode(l, null).here).toBe(false)
  })
  it('sans agence : jamais', () => {
    expect(creatorMode([], null)).toEqual({ here: false, everywhere: false })
  })
})
