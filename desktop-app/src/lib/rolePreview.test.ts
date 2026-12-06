import { describe, expect, it } from 'vitest'
import { canPreview, previewLicense, previewOrg, previewUsable } from './rolePreview'
import { creatorMode, isCreator } from './teamRoles'
import type { OrgState } from './data'
import type { License } from './license'

const org = (): OrgState => ({
  currentOrg: { id: 'o1', name: 'Agence', owner_id: 'u1', created_at: '' },
  myOrgs: [
    { org: { id: 'o1', name: 'Agence', owner_id: 'u1', created_at: '' }, member: { id: 'm1', org_id: 'o1', user_id: 'u1', role: 'owner', perm_overrides: { phone_groups: { mode: 'all' } } } },
    { org: { id: 'o2', name: 'Autre', owner_id: 'x', created_at: '' }, member: { id: 'm2', org_id: 'o2', user_id: 'u1', role: 'admin', perm_overrides: {} } },
  ],
  role: 'owner', perms: { phone_groups: { mode: 'all' } }, loading: false, switchOrg: () => {}, reload: async () => {},
})
const lic: License = { isSuperAdmin: true, blowsome: true, valid: true, expired: false, loading: false } as License

describe('aperçu d’un rôle', () => {
  it('réservé à l’owner, aux admins et au super-admin', () => {
    expect(canPreview('owner', false)).toBe(true)
    expect(canPreview('admin', false)).toBe(true)
    expect(canPreview('member', false)).toBe(false)
    expect(canPreview(null, true)).toBe(true)
  })
  it('VA création : membre marqué creator, mode VA création dans l’agence ouverte seulement', () => {
    const o = previewOrg(org(), 'creator')
    expect(o.role).toBe('member')
    expect(isCreator(o.role, o.perms)).toBe(true)
    expect(o.perms.phone_groups).toEqual({ mode: 'all' })
    expect(creatorMode(o.myOrgs, 'o1').here).toBe(true)
    expect(o.myOrgs[1].member.role).toBe('admin')        // les autres agences ne bougent pas
  })
  it('membre / lecture seule / admin : jamais VA création', () => {
    for (const r of ['member', 'viewer', 'admin'] as const) {
      const o = previewOrg({ ...org(), perms: { creator: true } }, r)
      expect(o.role).toBe(r)
      expect(isCreator(o.role, o.perms)).toBe(false)
    }
  })
  it('licence : jamais super-admin ; un client perd Blowsome, les membres le gardent', () => {
    expect(previewLicense(lic, 'creator')).toMatchObject({ isSuperAdmin: false, blowsome: true })
    expect(previewLicense(lic, 'client')).toMatchObject({ isSuperAdmin: false, blowsome: false })
  })
  it('un rôle d’agence demande une agence ouverte', () => {
    expect(previewUsable('creator', false)).toBe(false)
    expect(previewUsable('client', false)).toBe(true)
  })
})
