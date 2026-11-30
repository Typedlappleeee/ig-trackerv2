// Comptes qui apparaissaient / disparaissaient sur toutes les pages (30/11/2026) : chaque PC réécrivait toutes les 2 min
// la liste partagée d'un iPhone avec SA dernière lecture (les lectures faites à l'écran restent dans le navigateur qui les
// a faites). Règle : une lecture ne remplace la liste que si elle est PLUS RÉCENTE que la dernière écriture de la liste.
import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { latestRead, readToApply, deviceAccounts } from './irtAccounts'
import type { IrtJob } from './iremotech'

const scan = (at: string, accounts: string[]): IrtJob => ({ job_id: 'j' + at, type: 'list_accounts', status: 'completed', device: 'd', account: null, created_at: at, finished_at: at, result: { accounts } } as unknown as IrtJob)
const T = (s: string) => Date.parse(s)

describe('liste des comptes partagée : jamais réécrite par une lecture plus ancienne', () => {
  const jobs = [scan('2026-11-30T05:30:00Z', ['anna', 'bea', 'clea', 'dina'])]
  const live = { at: T('2026-11-30T09:00:00Z'), accounts: ['anna', 'bea', 'clea', 'dina', 'eva'] }

  it('la lecture la plus récente (écran ou iRemoTech) avec son heure', () => {
    expect(latestRead(jobs, live)).toEqual({ at: live.at, accounts: ['anna', 'bea', 'clea', 'dina', 'eva'] })
    expect(latestRead(jobs, null)?.at).toBe(T('2026-11-30T05:30:00Z'))
    expect(latestRead([], null)).toBeNull()
  })

  it('deux PC : le PC qui a lu 5 comptes à 9 h écrit ; l’autre (scan de 6 h 30, 4 comptes) ne réécrit plus', () => {
    // PC A : lecture à l'écran de 9 h, liste écrite pour la dernière fois à 7 h → il l'applique
    const a = readToApply(['@anna', '@bea', '@clea', '@dina'], latestRead(jobs, live), T('2026-11-30T07:00:00Z'))
    expect(a).toEqual(['@anna', '@bea', '@clea', '@dina', '@eva'])
    // PC B : il ne connaît que le scan de 6 h 30 ; la liste vient d'être écrite par A à 9 h 02 → il n'y touche pas
    // (avant : B remettait 4 comptes, puis A en remettait 5… toutes les 2 minutes)
    expect(readToApply(a!, latestRead(jobs, null), T('2026-11-30T09:02:00Z'))).toBeNull()
  })

  it('« Détecter » ou compte retiré à la main : un vieux scan ne l’annule plus 2 minutes après', () => {
    expect(readToApply(['@anna', '@bea'], latestRead(jobs, null), T('2026-11-30T11:00:00Z'))).toBeNull()
  })

  it('un nouveau scan, plus récent que la dernière écriture, est appliqué partout', () => {
    const fresh = [...jobs, scan('2026-11-30T12:00:00Z', ['anna', 'bea', 'clea'])]
    expect(readToApply(['@anna', '@bea', '@clea', '@dina', '@eva'], latestRead(fresh, live), T('2026-11-30T09:02:00Z'))).toEqual(['@anna', '@bea', '@clea'])
  })

  it('rien à changer → aucune écriture (les containers d’un jailbreak sont gardés)', () => {
    expect(readToApply(['Default', '@anna', '@bea', '@clea', '@dina'], latestRead(jobs, null), 0)).toBeNull()
  })

  it('page Comptes Instagram : la liste partagée fait foi (même comptes que les autres pages)', () => {
    const shared = ['@anna', '@bea', '@clea', '@dina', '@eva']
    expect(deviceAccounts(jobs, shared, null, { shared: true }).accounts.map(a => a.username)).toEqual(['anna', 'bea', 'clea', 'dina', 'eva'])
    // sans l'option (ancien comportement) : la lecture de CE navigateur
    expect(deviceAccounts(jobs, shared, null).accounts.map(a => a.username)).toEqual(['anna', 'bea', 'clea', 'dina'])
  })
})
