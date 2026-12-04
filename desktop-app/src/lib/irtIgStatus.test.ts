import { describe, it, expect } from 'vitest'
import { cleanState, parseStatus, mergeStatus, statusFromJobs, statusView, statusDue, statusLine, healthOf, trialEligible, STATUS_FRESH_MS } from './irtIgStatus'
import type { IrtJob } from './iremotech'

const job = (account: string, state: Record<string, string> | null, at: string, o: Partial<IrtJob> = {}): IrtJob => ({
  job_id: `j-${account}-${at}`, type: 'account_status', device: 'd1', account, status: 'completed', created_at: at, dispatched_at: at, finished_at: at,
  duration_ms: 94000, result: state ? { account_state: state } : null, failure: null, ...o,
})
const GREEN = { removed_content_and_messaging_issues: 'green', what_cant_be_recommended: 'green', monetization: 'warning', features_you_cant_use: 'green', who_dont_follow_you: 'green', under_18: 'green' }

describe('statut Instagram — règles', () => {
  it('monétisation en alerte = pas un problème, et ne dit PAS que le compte n’est pas professionnel', () => {
    expect(healthOf(GREEN)).toEqual({ level: 'ok', issues: [], others: [] })
    expect(trialEligible(GREEN)).toBeNull()   // « warning » = pas monétisable : vu sur des comptes bel et bien professionnels
    expect(trialEligible({ ...GREEN, monetization: 'green' })).toBe(true)
  })
  it('alerte seulement si le compte n’est plus recommandé ; les autres indicateurs restent une simple information', () => {
    const o = healthOf({ ...GREEN, removed_content_and_messaging_issues: 'warning', features_you_cant_use: 'warning', under_18: 'warning' })
    expect(o.level).toBe('ok'); expect(o.issues).toEqual([])
    expect(o.others).toEqual(['Contenu supprimé / messages', 'Fonctions bloquées', 'Moins de 18 ans'])
    expect(healthOf({ under_18: 'warning' }).level).toBe('ok')                      // lu, rien sur la recommandation
    expect(healthOf({ ...GREEN, who_dont_follow_you: 'warning' }).level).toBe('warn')
    expect(statusLine({ state: { ...GREEN, under_18: 'warning' }, at: 1 })).toBe('sain · à noter : Moins de 18 ans')
  })
  it('compte non recommandé = alerte, avec un libellé clair', () => {
    const v = statusView({ state: { ...GREEN, what_cant_be_recommended: 'warning', under_18: 'warning' }, at: 5 })!
    expect(v.level).toBe('warn')
    expect(v.issues).toEqual(['Contenu non recommandable']); expect(v.others).toEqual(['Moins de 18 ans'])
    expect(v.pro).toBeNull(); expect(v.at).toBe(5)
  })
  it('que des « unknown » = rien de lisible ; jamais lu = null', () => {
    expect(statusView({ state: { monetization: 'unknown' }, at: 1 })!.level).toBe('unknown')
    expect(statusView(undefined)).toBeNull()
  })
  it('seuls les indicateurs valides sont gardés', () => {
    expect(cleanState({ monetization: 'green', x: 'red', '<b>': 'green', n: 3 })).toEqual({ monetization: 'green' })
    expect(cleanState({ x: 'red' })).toBeNull()
    expect(cleanState(['green'])).toBeNull()
  })
})

describe('statut Instagram — ligne partagée', () => {
  it('entrées abîmées ignorées, clé = nom en minuscules sans @', () => {
    const st = parseStatus({ '@Lina.Rose': { state: GREEN, at: 10 }, bad1: { state: {}, at: 10 }, bad2: { state: GREEN }, bad3: 'x' })
    expect(Object.keys(st)).toEqual(['lina.rose'])
    expect(parseStatus(null)).toEqual({}); expect(parseStatus([1])).toEqual({})
  })
  it('fusion : la lecture la plus récente gagne, jamais de retour en arrière', () => {
    const old = { a: { state: { monetization: 'green' }, at: 100 } }, fresh = { a: { state: { monetization: 'warning' }, at: 200 }, b: { state: GREEN, at: 50 } }
    expect(mergeStatus(old, fresh).a.at).toBe(200)
    expect(mergeStatus(fresh, old).a.at).toBe(200)
    expect(Object.keys(mergeStatus(old, fresh)).sort()).toEqual(['a', 'b'])
  })
})

describe('statut Instagram — historique iRemoTech', () => {
  it('dernier statut TERMINÉ de chaque compte ; jobs ratés, en cours ou d’un autre type ignorés', () => {
    const st = statusFromJobs([
      job('Alice', GREEN, '2026-12-01T05:40:00Z'),
      job('alice', { ...GREEN, features_you_cant_use: 'warning' }, '2026-11-30T05:40:00Z'),
      job('bob', GREEN, '2026-12-01T05:45:00Z', { status: 'failed', result: null }),
      job('carl', GREEN, '2026-12-01T05:50:00Z', { status: 'dispatched' }),
      job('dan', GREEN, '2026-12-01T05:55:00Z', { type: 'warm_up' }),
    ])
    expect(Object.keys(st)).toEqual(['alice'])
    expect(st.alice.at).toBe(Date.parse('2026-12-01T05:40:00Z'))
    expect(statusView(st.alice)!.level).toBe('ok')
  })
  it('à lire : jamais lu, ou lu il y a plus de 20 h', () => {
    const now = Date.parse('2026-12-01T05:30:00Z')
    const known = { a: { state: GREEN, at: now - 3600_000 }, b: { state: GREEN, at: now - STATUS_FRESH_MS - 1 } }
    expect(statusDue(['a', 'b', 'c'], known, now)).toEqual(['b', 'c'])
  })
  it('ligne du journal', () => {
    expect(statusLine({ state: { ...GREEN, monetization: 'green' }, at: 1 })).toBe('sain · compte professionnel')
    expect(statusLine({ state: { ...GREEN, who_dont_follow_you: 'warning' }, at: 1 })).toBe('non recommandé par Instagram — Non recommandé aux non-abonnés')
  })
})
