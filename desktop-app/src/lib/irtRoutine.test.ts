import { vi, describe, it, expect } from 'vitest'
// irtRoutine lit le marché des comptes dans les réglages d'équipe (irtTeam), qui charge le client Supabase (navigateur)
vi.mock('./supabase', () => ({ supabase: {} }))
import { nextRun, cleanTimes, describeRhythm, buildRoutinePlan, parisInputToUtc, utcToParisInput, fmtZoned, sameClockAsParis, PARIS, type RoutineDef, type RoutineEnv, type BankRowLite, statusDeadline, rotateByDay, SCAN_STATUS_STOP, makeSeries, seriesTimes, describeSeries, nextParisClock, SERIES_MAX, routineFacts, routineAccounts, realignTargets } from './irtRoutine'

const opts = { airplaneOn: true, gapMin: 3, gapScroll: true, parallel: true }
const vid = (id: string, title: string, used = 0): BankRowLite => ({ id, title, storage_path: `v/${id}.mp4`, file_url: null, used_count: used })
const env = (rows: BankRowLite[], over: Partial<RoutineEnv> = {}): RoutineEnv => ({
  bank: async () => rows, containers: async () => ['@a', '@b'], team: async () => ({ posted: {}, links: {} }), busy: async () => [],
  texts: async (_k, _m, _p, n) => Array.from({ length: n }, (_, i) => `texte ${i}`), city: () => null, rnd: () => 0.5, ...over,
})

describe('routines : heures', () => {
  it('nettoie les heures', () => { expect(cleanTimes(['14:00', '9h30', '25:00', '14:00', 'x'])).toEqual(['09:30', '14:00']) })
  it('prochain passage dans le fuseau de la personne (Paris, hiver = UTC+1)', () => {
    const def = { times: ['14:00', '19:30'], days: [], tz: 'Europe/Paris' }
    const from = Date.parse('2026-11-30T12:30:00Z')                       // 13 h 30 à Paris
    expect(new Date(nextRun(def, from)!).toISOString()).toBe('2026-11-30T13:00:00.000Z')   // 14 h à Paris
    expect(new Date(nextRun(def, Date.parse('2026-11-30T13:00:00Z'))!).toISOString()).toBe('2026-11-30T18:30:00.000Z')   // strictement après
    expect(new Date(nextRun(def, Date.parse('2026-11-30T19:00:00Z'))!).toISOString()).toBe('2026-12-01T13:00:00.000Z')   // lendemain
  })
  it('respecte les jours choisis et l’heure d’été', () => {
    // lundi 30/11/2026 ; routine seulement le mercredi (3)
    expect(new Date(nextRun({ times: ['09:00'], days: [3], tz: 'Europe/Paris' }, Date.parse('2026-11-30T12:00:00Z'))!).toISOString()).toBe('2026-12-02T08:00:00.000Z')
    // été : Paris = UTC+2
    expect(new Date(nextRun({ times: ['14:00'], days: [], tz: 'Europe/Paris' }, Date.parse('2026-07-01T00:00:00Z'))!).toISOString()).toBe('2026-07-01T12:00:00.000Z')
    expect(nextRun({ times: [], days: [], tz: 'Europe/Paris' }, 0)).toBeNull()
  })
  it('texte du rythme', () => {
    expect(describeRhythm({ times: ['19:30', '14:00'], days: [] })).toBe('Tous les jours à 14:00 et 19:30')
    expect(describeRhythm({ times: ['09:00'], days: [3, 1] })).toBe('lun., mer. à 09:00')
  })
})

describe('routine « scan quotidien »', () => {
  const def: RoutineDef = { routine: true, kind: 'scan', phones: [], times: ['06:30'], days: [], tz: 'Europe/Paris', opts: { airplaneOn: false, gapMin: 0, gapScroll: false, parallel: false, pool: 4 } }
  it('tous les jours à 6 h 30, heure de Paris', () => {
    expect(new Date(nextRun(def, Date.parse('2026-11-30T12:00:00Z'))!).toISOString()).toBe('2026-12-01T05:30:00.000Z')
    expect(describeRhythm(def)).toBe('Tous les jours à 06:30')
  })
  it('tous les iPhones de l’espace au moment du passage, sauf les jailbreaks ; une tâche par iPhone, 12 à la fois', async () => {
    const conts: Record<string, string[]> = { n1: ['@a', '@b'], jb1: ['Default', '1', '2'], jb2: ['@x'], neuf: [] }
    const plan = await buildRoutinePlan(def, env([], {
      devices: async () => [{ dev: 'n1', name: 'STEVIE1' }, { dev: 'jb1', name: 'JB1' }, { dev: 'jb2', name: 'JB2' }, { dev: 'neuf', name: 'NEUF' }],
      containers: async d => conts[d] ?? [], team: async () => ({ posted: {}, links: {}, jb: ['jb2'] }),
    }))
    expect(plan.kind).toBe('scan')
    // jailbreak vérifié (« Default ») et marqué à la main : laissés ; statuts = tâche FINALE pour tous les iPhones
    expect(plan.phones.map(p => p.name)).toEqual(['STEVIE1', 'NEUF', 'Statut Instagram'])
    expect(plan.phones[0].known).toEqual(['@a', '@b']); expect(plan.phones[0].jobs).toHaveLength(1)
    expect(plan.phones[2]).toMatchObject({ step: 'status', jobs: [], targets: [{ dev: 'n1', name: 'STEVIE1', n: 2 }, { dev: 'neuf', name: 'NEUF', n: 0 }] })
    expect(plan.opts).toMatchObject({ parallel: false, pool: 12, statusLater: true })
  })
  it('statut coupé : pas de tâche finale', async () => {
    const plan = await buildRoutinePlan({ ...def, opts: { ...def.opts, status: false } }, env([], { devices: async () => [{ dev: 'n1', name: 'STEVIE1' }], containers: async () => ['@a'], team: async () => ({ posted: {}, links: {} }) }))
    expect(plan.phones.map(p => p.name)).toEqual(['STEVIE1']); expect(plan.opts.statusLater).toBe(false)
  })
  it('programme serveur trop ancien (pas de liste des iPhones) : erreur claire', async () => {
    await expect(buildRoutinePlan(def, env([]))).rejects.toThrow(/programme serveur trop ancien/)
  })
})

describe('routines : plan d’un passage', () => {
  const def: RoutineDef = { routine: true, kind: 'reel', phones: [{ dev: 'd1', name: 'STEVIE1', containers: null }], times: ['14:00'], days: [], tz: 'Europe/Paris', folder: 'Kenza', perAcct: 1, captions: { mode: 'ai', market: 'fr', location: false }, opts }
  it('Reels : tous les comptes de l’iPhone, vidéos jamais publiées, pas celles déjà prises ni la même vidéo d’origine', async () => {
    const rows = [vid('1', 'kenz 1 · v1'), vid('2', 'kenz 1 · v2'), vid('3', 'kenz 2 · v1'), vid('4', 'kenz 3', 2), vid('5', 'kenz 5')]
    const plan = await buildRoutinePlan(def, env(rows, { busy: async () => ['5'], team: async () => ({ posted: { 'd1::@a': ['kenz 2'] }, links: {} }) }))
    expect(plan.kind).toBe('reel')
    const jobs = plan.phones[0].jobs
    expect(jobs.map(j => j.container)).toEqual(['@a', '@b'])
    const ids = jobs.flatMap(j => j.vids.map(v => v.id))
    expect(ids).not.toContain('4'); expect(ids).not.toContain('5')            // déjà publiée / déjà prise
    expect(jobs[0].vids[0].title.startsWith('kenz 2')).toBe(false)           // @a a déjà posté « kenz 2 »
    expect(jobs.every(j => j.caption.startsWith('texte'))).toBe(true)
  })
  it('winner du compte : son 1er post du jour est une copie prête du winner, noté pour la journée ; sans le serveur récent, rien ne change', async () => {
    const rows = [vid('1', 'kenz 1'), vid('2', 'kenz 2'), vid('3', 'kenz 3')]
    const winnerRows = [vid('w0', 'Insta WINNER1', 0), vid('w1', 'Insta WINNER1 · copie 1', 1), vid('w2', 'Insta WINNER1 · copie 2')]
    const reposts = { enabled: true, enabledAt: 1, at: 0, done: {}, winners: { a: { code: 'WINNER1', views: 90000, ratio: 300, base: 300, found: 1, status: 'active' as const, reposts: [], upd: 1 } } }
    const marked: { user: string; dev: string }[] = []
    const plan = await buildRoutinePlan({ ...def, perAcct: 2 }, env(rows, {
      bank: async f => f === 'Winners/WINNER1' ? winnerRows : rows,
      reposts: async () => reposts, markReposts: async l => { marked.push(...l) },
    }))
    const jobs = plan.phones[0].jobs
    expect(jobs.map(j => `${j.container}:${j.vids[0].id}`)[0]).toBe('@a:w2')     // jamais l'original, jamais une copie déjà publiée
    expect(jobs.filter(j => j.vids[0].id.startsWith('w')).length).toBe(1)          // un seul post de winner par compte
    expect(jobs.length).toBe(4)                                                     // 2 comptes × 2 posts, dont 3 pris dans le dossier
    expect(marked.map(m => `${m.user}@${m.dev}`)).toEqual(['a@d1'])
    // déjà reposté aujourd'hui → rien
    const again = await buildRoutinePlan({ ...def, perAcct: 2 }, env([...rows, vid('4', 'kenz 4')], { bank: async f => f === 'Winners/WINNER1' ? winnerRows : [...rows, vid('4', 'kenz 4')], reposts: async () => ({ ...reposts, winners: { a: { ...reposts.winners.a, reposts: [{ at: Date.now(), dev: 'd1' }] } } }), markReposts: async () => undefined }))
    expect(again.phones[0].jobs.some(j => j.vids[0].id.startsWith('w'))).toBe(false)
    // programme serveur trop ancien (pas de `reposts`) : routine comme avant
    const old = await buildRoutinePlan(def, env(rows))
    expect(old.phones[0].jobs.some(j => j.vids[0].id.startsWith('w'))).toBe(false)
  })
  it('pas assez de vidéos → erreur claire, rien n’est lancé', async () => {
    await expect(buildRoutinePlan({ ...def, perAcct: 3 }, env([vid('1', 'a'), vid('2', 'b')]))).rejects.toThrow(/il faut 6 vidéo\(s\).*il n’en reste que 2/)
  })
  it('warm-up : un passage par compte, sans média', async () => {
    const plan = await buildRoutinePlan({ ...def, kind: 'warmup', folder: undefined, phones: [{ dev: 'd1', name: 'S', containers: ['@b'] }] }, env([]))
    expect(plan).toMatchObject({ kind: 'warmup', phones: [{ dev: 'd1', jobs: [{ container: '@b', vids: [] }] }] })
  })
  it('comptes choisis à la création, remplacés depuis sur l’iPhone → ignorés, JAMAIS un autre compte à la place', async () => {
    // Story CTA du 05/12/2026 au matin : 3 comptes sur 5 de la recette n'étaient plus sur l'iPhone → « introuvables »
    const plan = await buildRoutinePlan({ ...def, kind: 'warmup', folder: undefined, phones: [{ dev: 'd1', name: 'SEDRA7', containers: ['@annahmerr', '@lexi', '@liahtexxm'] }] },
      env([], { containers: async () => ['@lexi', '@elvie', '@vero', '@miu'] }))
    expect(plan.phones[0].jobs.map(j => j.container)).toEqual(['@lexi'])
  })
  it('« tous les comptes » : un compte ajouté depuis moins de 24 h ne reçoit rien', async () => {
    const job = (accounts: string[], h: number) => ({ job_id: String(h), type: 'list_accounts', status: 'completed', created_at: new Date(Date.now() - h * 3600e3).toISOString(), finished_at: new Date(Date.now() - h * 3600e3).toISOString(), result: { accounts } })
    const wdef: RoutineDef = { ...def, kind: 'warmup', folder: undefined }
    // @neuf apparu à la lecture d'il y a 5 h (absent de celle d'il y a 30 h) ; @b là depuis longtemps
    const plan = await buildRoutinePlan(wdef, env([], { containers: async () => ['@b', '@neuf'], read: async () => [job(['b', 'neuf'], 5), job(['b'], 30)] as never, saveConts: async () => undefined }))
    expect(plan.phones[0].jobs.map(j => j.container)).toEqual(['@b'])
    // apparu il y a 30 h : il poste
    const later = await buildRoutinePlan(wdef, env([], { containers: async () => ['@b', '@neuf'], read: async () => [job(['b', 'neuf'], 5), job(['b', 'neuf'], 30), job(['b'], 50)] as never, saveConts: async () => undefined }))
    expect(later.phones[0].jobs.map(j => j.container)).toEqual(['@b', '@neuf'])
  })
  it('lecture à l’écran plus récente que la lecture iRemoTech : le recalage ne l’annule pas', async () => {
    const at = Date.now() - 5 * 3600e3
    const job = { job_id: 'j', type: 'list_accounts', status: 'completed', created_at: new Date(at).toISOString(), finished_at: new Date(at).toISOString(), result: { accounts: ['b', 'ancien'] } }
    const saved: string[][] = []
    const wdef: RoutineDef = { ...def, kind: 'warmup', folder: undefined }
    // « Détecter » il y a 1 h : @nouveau vu, @ancien manquant → la liste enregistrée (@b, @nouveau) est gardée
    const seen = { seen: { 'd1::nouveau': Date.now() - 3600e3 }, miss: { 'd1::ancien': Date.now() - 3600e3 }, read: {} }
    // (@b est sur l'iPhone depuis longtemps : une lecture d'il y a 3 jours le contient déjà)
    const older = { ...job, job_id: 'o', created_at: new Date(at - 72 * 3600e3).toISOString(), finished_at: new Date(at - 72 * 3600e3).toISOString(), result: { accounts: ['b', 'ancien'] } }
    const plan = await buildRoutinePlan(wdef, env([], { containers: async () => ['@b', '@nouveau'], read: async () => [job, older] as never, saveConts: async (_d, l) => { saved.push(l) }, seen: async () => seen }))
    expect(plan.phones[0].jobs.map(j => j.container)).toEqual(['@b', '@nouveau']); expect(saved).toEqual([])
  })
  it('iPhone TOUT NEUF (toutes ses lectures ont moins de 24 h) : aucun de ses comptes ne reçoit rien ; « déjà là avant » = jamais neuf', async () => {
    const job = (accounts: string[], h: number) => ({ job_id: String(h), type: 'list_accounts', status: 'completed', created_at: new Date(Date.now() - h * 3600e3).toISOString(), finished_at: new Date(Date.now() - h * 3600e3).toISOString(), result: { accounts } })
    const wdef: RoutineDef = { ...def, kind: 'warmup', folder: undefined, phones: [{ dev: 'neuf', name: 'IPHONE NEUF', containers: null }, { dev: 'd1', name: 'IPHONE1', containers: null }] }
    const reads: Record<string, unknown[]> = { neuf: [job(['x', 'y'], 3)], d1: [job(['a'], 3), job(['a'], 60)] }
    const plan = await buildRoutinePlan(wdef, env([], { containers: async d => d === 'neuf' ? ['@x', '@y'] : ['@a'], read: async d => reads[d] as never, saveConts: async () => undefined }))
    expect(plan.phones.map(p => p.dev)).toEqual(['d1'])
    // tous les comptes visés sont neufs : rien n'est lancé, et la raison est dite
    await expect(buildRoutinePlan({ ...wdef, phones: [wdef.phones[0]] }, env([], { containers: async () => ['@x', '@y'], read: async () => reads.neuf as never, saveConts: async () => undefined }))).rejects.toThrow(/moins de 24 h/)
    // l'équipe a marqué @x « déjà là avant » : il poste ; @y reste de côté et c'est écrit dans le plan (journal de la session)
    const marked = await buildRoutinePlan({ ...wdef, phones: [wdef.phones[0]] }, env([], { containers: async () => ['@x', '@y'], read: async () => reads.neuf as never, saveConts: async () => undefined, team: async () => ({ posted: {}, links: {}, raw: { oldAccs: ['neuf::@x'] } }) }))
    expect(marked.phones[0].jobs.map(j => j.container)).toEqual(['@x']); expect(marked.phones[0].newSkipped).toEqual(['@y'])
  })
  it('liste enregistrée périmée : recalée sur la dernière lecture iRemoTech (< 36 h) et enregistrée pour l’équipe ; serveur ancien = comme avant', async () => {
    const saved: string[][] = []
    const job = (accounts: string[], h: number) => ({ job_id: String(h), type: 'list_accounts', status: 'completed', created_at: new Date(Date.now() - h * 3600e3).toISOString(), finished_at: new Date(Date.now() - h * 3600e3).toISOString(), result: { accounts } })
    const wdef: RoutineDef = { ...def, kind: 'warmup', folder: undefined }
    const fresh = await buildRoutinePlan(wdef, env([], { containers: async () => ['@vieux1', '@b', '@vieux2'], read: async () => [job(['b', 'neuf1', 'neuf2'], 5), job(['vieux1', 'b'], 40)] as never, saveConts: async (_d, l) => { saved.push(l) } }))
    // la liste de l'équipe est recalée (les nouveaux comptes y entrent)… mais ils sont apparus il y a 5 h : rien pour eux
    expect(saved).toEqual([['@b', '@neuf1', '@neuf2']])
    expect(fresh.phones[0].jobs.map(j => j.container)).toEqual(['@b'])
    // lecture de plus de 36 h : la liste enregistrée sert telle quelle, rien n'est écrit
    saved.length = 0
    const stale = await buildRoutinePlan(wdef, env([], { containers: async () => ['@vieux1', '@b'], read: async () => [job(['b', 'neuf1'], 40)] as never, saveConts: async (_d, l) => { saved.push(l) } }))
    expect(stale.phones[0].jobs.map(j => j.container)).toEqual(['@vieux1', '@b']); expect(saved).toEqual([])
    // jailbreak : jamais recalé sur iRemoTech (il n'y voit que le container ouvert)
    const jb = await buildRoutinePlan(wdef, env([], { containers: async () => ['12', 'Default'], team: async () => ({ posted: {}, links: {}, jb: ['d1'] }), read: async () => [job(['x', 'y'], 1)] as never, saveConts: async (_d, l) => { saved.push(l) } }))
    expect(jb.phones[0].jobs.map(j => j.container)).toEqual(['12', 'Default']); expect(saved).toEqual([])
  })
  it('Story CTA : lien de l’équipe, jamais l’original d’une photo spoofée, compte sans lien sauté', async () => {
    const img = (id: string, title: string): BankRowLite => ({ id, title, storage_path: `p/${id}.jpg`, file_url: null, used_count: 0 })
    const rows = [img('o', 'photo'), img('c1', 'photo · copie 1'), img('c2', 'photo · copie 2')]
    const plan = await buildRoutinePlan({ ...def, kind: 'story', story: { links: {}, defaultLink: '', texts: { mode: 'list', list: ['clique'] } } },
      env(rows, { containers: async () => ['@a'], team: async () => ({ posted: {}, links: { 'd1::@a': 'https://l.ink/a' } }) }))
    const j = plan.phones[0].jobs[0]
    expect(j.link).toBe('https://l.ink/a'); expect(j.caption).toBe('clique'); expect(j.vids[0].id).not.toBe('o')
  })
  it('Story CTA : une photo sans copie n’est jamais prise (original jamais publié)', async () => {
    const img = (id: string, title: string): BankRowLite => ({ id, title, storage_path: `p/${id}.jpg`, file_url: null, used_count: 0 })
    const story = { links: {}, defaultLink: 'https://l.ink/x', texts: { mode: 'list' as const, list: [] } }
    await expect(buildRoutinePlan({ ...def, kind: 'story', story }, env([img('o1', 'cta 1'), img('o2', 'cta 2')], { containers: async () => ['@a'] })))
      .rejects.toThrow(/il faut 1 copie\(s\) spoofée\(s\).*il n’en reste que 0/)
    const plan = await buildRoutinePlan({ ...def, kind: 'story', story }, env([img('o1', 'cta 1'), img('c', 'cta 2 · copie 1')], { containers: async () => ['@a'] }))
    expect(plan.phones[0].jobs[0].vids[0].id).toBe('c')
  })
  it('Story CTA réservée aux comptes éligibles : seuls ceux qui ont un Reel au seuil (ou déjà notés à vie) la reçoivent', async () => {
    const img = (id: string, title: string): BankRowLite => ({ id, title, storage_path: `p/${id}.jpg`, file_url: null, used_count: 0 })
    const rows = [img('c1', 'p · copie 1'), img('c2', 'p · copie 2'), img('c3', 'p · copie 3')]
    const story = { links: {}, defaultLink: 'https://l.ink/x', texts: { mode: 'list' as const, list: [] } }
    const stats = async () => ({ neuf: { recent: [{ at: 1, views: 3000, code: 'R1' }] }, faible: { recent: [{ at: 1, views: 120 }] } })
    const gateOn = async () => ({ on: true, min: 2000, at: 1, ok: { vieux: { at: 1, views: 2100 } } })
    const marked: unknown[] = []
    const plan = await buildRoutinePlan({ ...def, kind: 'story', story }, env(rows, { containers: async () => ['@vieux', '@neuf', '@faible'], stats, storyGate: gateOn, markStoryOk: async l => { marked.push(...l) } }))
    expect(plan.phones[0].jobs.map(j => j.container).sort()).toEqual(['@neuf', '@vieux'])
    expect((plan.phones[0].notes ?? []).join(' ')).toContain('1 compte(s) pas encore éligible(s) à la Story CTA (aucun Reel à 2 000 vues) : @faible')
    // le compte trouvé éligible dans les stats est noté pour toujours
    expect(marked).toEqual([{ user: 'neuf', at: expect.any(Number), views: 3000, code: 'R1' }])
    // aucun compte éligible : rien n'est publié, la raison est dite
    await expect(buildRoutinePlan({ ...def, kind: 'story', story }, env(rows, { containers: async () => ['@faible', '@inconnu'], stats, storyGate: gateOn })))
      .rejects.toThrow(/aucun des 2 compte\(s\) visés n’est éligible à la Story CTA/)
    // règle coupée, ou programme serveur trop ancien (pas de lecture du réglage) : tous les comptes, comme avant
    const off = await buildRoutinePlan({ ...def, kind: 'story', story }, env(rows, { containers: async () => ['@faible', '@inconnu'], stats, storyGate: async () => ({ on: false, min: 2000, at: 1, ok: {} }) }))
    expect(off.phones[0].jobs).toHaveLength(2)
    const old = await buildRoutinePlan({ ...def, kind: 'story', story }, env(rows, { containers: async () => ['@faible', '@inconnu'], stats }))
    expect(old.phones[0].jobs).toHaveLength(2)
    // un Reel (pas une Story) n'est jamais filtré par cette règle
    const reel = await buildRoutinePlan({ ...def, kind: 'reel' }, env([vid('v1', 'a'), vid('v2', 'b')], { containers: async () => ['@faible', '@inconnu'], stats, storyGate: gateOn }))
    expect(reel.phones[0].jobs).toHaveLength(2)
  })
  it('Story CTA : lien AUTOMATIQUE domaine/nomducompte pour les comptes sans lien écrit à la main (nouveaux comptes compris)', async () => {
    const img = (id: string, title: string): BankRowLite => ({ id, title, storage_path: `p/${id}.jpg`, file_url: null, used_count: 0 })
    const rows = [img('c1', 'photo · copie 1'), img('c2', 'photo · copie 2'), img('c3', 'photo · copie 3')]
    const story = { links: {}, defaultLink: '', texts: { mode: 'list' as const, list: [] } }
    // @lina.rose_fr vient d'arriver sur l'iPhone : aucun lien saisi → domaine actuel de l'espace + son nom sans signe
    const plan = await buildRoutinePlan({ ...def, kind: 'story', story }, env(rows, { containers: async () => ['@kenza', '@lina.rose_fr'], team: async () => ({ posted: {}, links: { 'd1::@kenza': 'autre.com/k' }, linkDomain: 'mymain.page' }) }))
    expect(Object.fromEntries(plan.phones[0].jobs.map(j => [j.container, j.link]))).toEqual({ '@kenza': 'autre.com/k', '@lina.rose_fr': 'mymain.page/linarosefr' })
    // programme serveur pas encore à jour (pas de domaine renvoyé) : domaine gardé à la création de la routine
    const old = await buildRoutinePlan({ ...def, kind: 'story', story: { ...story, domain: 'ancien.page' } }, env(rows, { containers: async () => ['@lina.rose_fr'], team: async () => ({ posted: {}, links: {} }) }))
    expect(old.phones[0].jobs[0].link).toBe('ancien.page/linarosefr')
    // domaine vidé depuis dans l'espace : plus de lien automatique, le compte sans lien est sauté
    await expect(buildRoutinePlan({ ...def, kind: 'story', story: { ...story, domain: 'ancien.page' } }, env(rows, { containers: async () => ['@lina.rose_fr'], team: async () => ({ posted: {}, links: {}, linkDomain: '' }) })))
      .rejects.toThrow(/aucun compte de la routine n’a de lien CTA/)
  })
})

describe('heure de Paris pour tout ce qui est programmé', () => {
  it('le champ date-heure est lu comme l’heure de Paris, quel que soit l’ordinateur', () => {
    // hiver (UTC+1) et été (UTC+2)
    expect(new Date(parisInputToUtc('2026-12-01T14:00')!).toISOString()).toBe('2026-12-01T13:00:00.000Z')
    expect(new Date(parisInputToUtc('2026-07-01T14:00')!).toISOString()).toBe('2026-07-01T12:00:00.000Z')
    // aller-retour : champ date-heure à l'heure de Paris (hiver et été)
    expect(utcToParisInput(Date.parse('2026-12-01T13:00:00Z'))).toBe('2026-12-01T14:00')
    expect(utcToParisInput(Date.parse('2026-07-01T12:00:00Z'))).toBe('2026-07-01T14:00')
    expect(parisInputToUtc(utcToParisInput(Date.parse('2026-12-02T05:30:00Z')))).toBe(Date.parse('2026-12-02T05:30:00Z'))
    // nuit du changement d'heure (29/03/2026 : 02:00 → 03:00)
    expect(new Date(parisInputToUtc('2026-03-29T03:30')!).toISOString()).toBe('2026-03-29T01:30:00.000Z')
    expect(parisInputToUtc('')).toBeNull()
    expect(parisInputToUtc('2026-13-01T10:00')).toBeNull()
  })
  it('affichage à l’heure de Paris, ou de l’ordinateur', () => {
    const at = Date.parse('2026-12-01T13:00:00Z')
    expect(fmtZoned(at)).toBe('01/12 14:00')
    expect(fmtZoned(at, 'Indian/Antananarivo')).toBe('01/12 16:00')
    expect(fmtZoned(at, PARIS, false)).toBe('14:00')
  })
  it('ordinateur à la même heure que Paris (France, Belgique) ou non', () => {
    const at = Date.parse('2026-12-01T13:00:00Z')
    expect(sameClockAsParis(at, 'Europe/Paris')).toBe(true)
    expect(sameClockAsParis(at, 'Europe/Brussels')).toBe(true)
    expect(sameClockAsParis(at, 'Indian/Antananarivo')).toBe(false)
  })
  it('rythme : le fuseau n’est écrit que s’il n’est pas celui de Paris', () => {
    expect(describeRhythm({ times: ['14:00'], days: [], tz: PARIS })).toBe('Tous les jours à 14:00')
    expect(describeRhythm({ times: ['14:00'], days: [], tz: 'Indian/Antananarivo' })).toBe('Tous les jours à 14:00 (heure de Antananarivo)')
  })
})

describe('scan quotidien : lecture des statuts arrêtée à 7 h (heure de Paris)', () => {
  const at = (iso: string) => Date.parse(iso)
  it('scan de 4 h : la fin de plage est 7 h le même jour, hiver comme été', () => {
    expect(SCAN_STATUS_STOP).toBe('07:00')
    expect(statusDeadline('07:00', at('2026-12-03T03:00:00Z'))).toBe(at('2026-12-03T06:00:00Z'))   // 4 h à Paris (UTC+1) → 7 h
    expect(statusDeadline('07:00', at('2026-07-03T02:00:00Z'))).toBe(at('2026-07-03T05:00:00Z'))   // été (UTC+2)
    expect(statusDeadline('07:00', at('2026-12-02T22:30:00Z'))).toBe(at('2026-12-03T06:00:00Z'))   // lancé à 23 h 30 : jusqu'à 7 h
  })
  it('scan lancé en journée : hors plage, aucun statut ; à 7 h pile aussi', () => {
    expect(statusDeadline('07:00', at('2026-12-03T09:00:00Z'))).toBe(0)                             // 10 h à Paris
    expect(statusDeadline('07:00', at('2026-12-03T06:00:00Z'))).toBe(0)                             // 7 h pile
  })
  it('pas d’heure d’arrêt (champ vide ou invalide) : aucune limite', () => {
    expect(statusDeadline('', at('2026-12-03T03:00:00Z'))).toBeNull()
    expect(statusDeadline(undefined, at('2026-12-03T03:00:00Z'))).toBeNull()
    expect(statusDeadline('25:99', at('2026-12-03T03:00:00Z'))).toBeNull()
  })
  it('l’ordre des iPhones tourne d’un jour sur l’autre, sans en perdre', () => {
    const l = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const d1 = rotateByDay(l, at('2026-12-03T03:00:00Z')), d2 = rotateByDay(l, at('2026-12-04T03:00:00Z'))
    expect([...d1].sort()).toEqual(l); expect(d1).not.toEqual(d2)
    expect(rotateByDay(l, at('2026-12-03T03:00:00Z'))).toEqual(rotateByDay(l, at('2026-12-03T05:30:00Z')))   // même nuit : même ordre
    expect(rotateByDay(['x'], 0)).toEqual(['x'])
  })
})

describe('routine Story : le lien automatique prend le domaine du marché du compte', () => {
  const rows: BankRowLite[] = Array.from({ length: 6 }, (_, i) => ({ id: 'm' + i, title: `photo ${i} · copie 1`, storage_path: `p/${i}.jpg`, file_url: null, used_count: 0 }))
  const base: RoutineDef = { routine: true, kind: 'story', phones: [{ dev: 'd1', name: 'IPHONE US 1', containers: ['@amy'] }, { dev: 'd2', name: 'IPHONE 2', containers: ['@lea', '@greta'] }], times: ['14:00'], days: [], tz: PARIS, folder: 'Stories',
    opts: { airplaneOn: true, gapMin: 3, gapScroll: true, parallel: true },
    story: { links: {}, defaultLink: '', texts: { mode: 'list', list: ['clique'] }, domain: 'defaut.com', domains: { us: 'vieux-us.com' }, markets: { d1: 'us' }, acctMarkets: { 'd2::@greta': 'de' } } }
  const mkEnv = (team: Awaited<ReturnType<RoutineEnv['team']>>): RoutineEnv => ({ bank: async () => rows, containers: async () => [], team: async () => team, busy: async () => [], texts: async () => [], city: () => null, rnd: () => 0.5 })
  const linkOf = (plan: Awaited<ReturnType<typeof buildRoutinePlan>>, c: string) => plan.phones.flatMap(p => p.jobs).find(j => j.container === c)?.link
  it('programme serveur à jour : domaines et marchés relus au moment du passage', async () => {
    const plan = await buildRoutinePlan(base, mkEnv({ posted: {}, links: {}, linkDomain: 'defaut.com', linkDomains: { us: 'us-links.com', de: 'de-links.de' }, raw: { markets: { d1: 'us' }, acctMarkets: { 'd2::@greta': 'de' } } }))
    expect(linkOf(plan, '@amy')).toBe('us-links.com/amy')        // iPhone US → domaine USA (celui d'aujourd'hui, pas celui de la création)
    expect(linkOf(plan, '@greta')).toBe('de-links.de/greta')     // marché propre au compte
    expect(linkOf(plan, '@lea')).toBe('defaut.com/lea')          // marché sans domaine → domaine par défaut
  })
  it('programme serveur ancien : domaines et marchés gardés dans la recette', async () => {
    const plan = await buildRoutinePlan(base, mkEnv({ posted: {}, links: {}, linkDomain: 'defaut.com' }))
    expect(linkOf(plan, '@amy')).toBe('vieux-us.com/amy')
    expect(linkOf(plan, '@greta')).toBe('defaut.com/greta')      // pas de domaine Allemagne dans la recette → défaut
  })
  it('un lien écrit à la main reste prioritaire', async () => {
    const plan = await buildRoutinePlan(base, mkEnv({ posted: {}, links: { 'd1::@amy': 'a-la-main.com/x' }, linkDomain: 'defaut.com', linkDomains: { us: 'us-links.com' }, raw: { markets: { d1: 'us' } } }))
    expect(linkOf(plan, '@amy')).toBe('a-la-main.com/x')
  })
  it('un domaine assigné à l’iPhone passe avant celui du marché', async () => {
    const plan = await buildRoutinePlan(base, mkEnv({ posted: {}, links: {}, linkDomain: 'defaut.com', linkDomains: { us: 'us-links.com' }, linkPhones: { d1: 'modele-a.com' }, raw: { markets: { d1: 'us' } } }))
    expect(linkOf(plan, '@amy')).toBe('modele-a.com/amy')
    const old = await buildRoutinePlan({ ...base, story: { ...base.story!, phoneDomains: { d2: 'modele-b.com' } } }, mkEnv({ posted: {}, links: {}, linkDomain: 'defaut.com' }))
    expect(linkOf(old, '@lea')).toBe('modele-b.com/lea')         // programme serveur ancien : gardé dans la recette
  })
  it('un domaine par groupe d’iPhones : après celui de l’iPhone, avant celui du marché', async () => {
    const plan = await buildRoutinePlan(base, mkEnv({ posted: {}, links: {}, linkDomain: 'defaut.com', linkDomains: { us: 'us-links.com' }, linkGroups: { 'Modèle 1': 'modele1.com' }, raw: { markets: { d1: 'us' }, groups: { d1: 'Modèle 1' } } }))
    expect(linkOf(plan, '@amy')).toBe('modele1.com/amy')          // groupe relu au moment du passage
    expect(linkOf(plan, '@lea')).toBe('defaut.com/lea')           // iPhone sans groupe → comme avant
    const both = await buildRoutinePlan(base, mkEnv({ posted: {}, links: {}, linkDomain: 'defaut.com', linkPhones: { d1: 'tel.com' }, linkGroups: { 'Modèle 1': 'modele1.com' }, raw: { groups: { d1: 'Modèle 1' } } }))
    expect(linkOf(both, '@amy')).toBe('tel.com/amy')              // l'iPhone passe avant son groupe
    const old = await buildRoutinePlan({ ...base, story: { ...base.story!, groupDomains: { 'Modèle 2': 'modele2.com' }, phoneGroups: { d2: 'Modèle 2' } } }, mkEnv({ posted: {}, links: {}, linkDomain: 'defaut.com' }))
    expect(linkOf(old, '@lea')).toBe('modele2.com/lea')           // programme serveur ancien : gardé dans la recette
  })
})

describe('série : « à partir de 14 h, un passage toutes les 3 h, N fois »', () => {
  const NOON = Date.parse('2026-12-04T11:00:00Z')   // 12 h à Paris (hiver : UTC + 1)
  const iso = (t: number | null) => t == null ? null : new Date(t).toISOString()
  it('le premier passage est le prochain « 14:00 » de Paris : aujourd’hui s’il est encore à venir, sinon demain', () => {
    expect(iso(nextParisClock('14:00', NOON))).toBe('2026-12-04T13:00:00.000Z')
    expect(iso(nextParisClock('14:00', Date.parse('2026-12-04T13:00:00Z')))).toBe('2026-12-05T13:00:00.000Z')   // 14 h pile : c'est passé
    expect(iso(nextParisClock('9h30', NOON))).toBe('2026-12-05T08:30:00.000Z')
    expect(nextParisClock('25:00', NOON)).toBeNull(); expect(nextParisClock('', NOON)).toBeNull()
  })
  it('14 h, toutes les 3 h, 4 fois : 14 h, 17 h, 20 h, 23 h — puis plus rien', () => {
    const e = makeSeries('14:00', 3, 4, NOON)!
    expect(seriesTimes(e).map(iso)).toEqual(['2026-12-04T13:00:00.000Z', '2026-12-04T16:00:00.000Z', '2026-12-04T19:00:00.000Z', '2026-12-04T22:00:00.000Z'])
    expect(describeSeries(e)).toBe('04/12 14:00 · 17:00 · 20:00 · 23:00')
    const def = { times: [], days: [], tz: PARIS, every: e }
    expect(iso(nextRun(def, NOON))).toBe('2026-12-04T13:00:00.000Z')                       // avant le départ : le 1er passage
    expect(iso(nextRun(def, e.start))).toBe('2026-12-04T16:00:00.000Z')                    // à 14 h pile : le suivant (strictement après)
    expect(iso(nextRun(def, e.start + 4 * 3600_000))).toBe('2026-12-04T19:00:00.000Z')     // à 18 h : 20 h
    expect(nextRun(def, e.start + 9 * 3600_000)).toBeNull()                                // après 23 h : série terminée
    expect(describeRhythm(def)).toBe('Toutes les 3 h, 4 fois, à partir du 04/12 14:00')
  })
  it('une série qui passe minuit redit le jour ; un intervalle qui ne tombe pas juste sur 24 h reste exact', () => {
    expect(describeSeries(makeSeries('20:00', 3, 4, NOON)!)).toBe('04/12 20:00 · 23:00 · 05/12 02:00 · 05:00')
    const e = makeSeries('14:00', 5, 6, NOON)!   // 14 h, 19 h, 00 h, 05 h, 10 h, 15 h
    expect(describeSeries(e)).toBe('04/12 14:00 · 19:00 · 05/12 00:00 · 05:00 · 10:00 · 15:00')
    expect(iso(nextRun({ times: [], days: [], tz: PARIS, every: e }, e.start + 24 * 3600_000))).toBe('2026-12-05T14:00:00.000Z')   // le 6e : 15 h le lendemain
  })
  it('une seule fois = un seul passage ; réglages hors bornes refusés', () => {
    const one = makeSeries('14:00', 3, 1, NOON)!
    expect(seriesTimes(one).length).toBe(1); expect(nextRun({ times: [], days: [], tz: PARIS, every: one }, one.start)).toBeNull()
    expect(makeSeries('14:00', 0, 4, NOON)).toBeNull(); expect(makeSeries('14:00', 30, 4, NOON)).toBeNull()
    expect(makeSeries('14:00', 3, 0, NOON)).toBeNull(); expect(makeSeries('14:00', 3, SERIES_MAX + 1, NOON)).toBeNull()
    expect(makeSeries('pas une heure', 3, 4, NOON)).toBeNull()
    expect(makeSeries('14:00', 1.5, 3, NOON)!.hours).toBe(1.5)
    expect(describeRhythm({ times: [], days: [], every: makeSeries('14:00', 1.5, 3, NOON)! })).toBe('Toutes les 1 h 30, 3 fois, à partir du 04/12 14:00')
  })
  it('une routine « tous les jours » n’est pas touchée par la série', () => {
    expect(iso(nextRun({ times: ['14:00'], days: [], tz: PARIS }, NOON))).toBe('2026-12-04T13:00:00.000Z')
    expect(iso(nextRun({ times: ['14:00'], days: [], tz: PARIS }, Date.parse('2026-12-04T13:00:00Z')))).toBe('2026-12-05T13:00:00.000Z')
  })
})

describe('fiche d’une routine : marché, dossier, comptes, réglages', () => {
  const base = { routine: true as const, times: ['14:00'], days: [], tz: PARIS, phones: [{ dev: 'd1', name: 'IPHONE1', containers: null }, { dev: 'd2', name: 'IPHONE2', containers: ['@lea', '@mia'] }] }
  const opts = { airplaneOn: true, gapMin: 3, gapScroll: true, parallel: true }
  it('Reels : marché des descriptions, lieu, dossier, posts par compte et options cochées', () => {
    const f = routineFacts({ ...base, kind: 'reel', folder: 'Modèle 1/Reels', perAcct: 2, captions: { mode: 'ai', market: 'us', location: true }, opts: { ...opts, trial: true, trash: true } })
    expect(f.market).toBe('us'); expect(f.text).toBe('Description automatique, avec un lieu du marché')
    expect(f.folder).toBe('Modèle 1/Reels'); expect(f.perAccount).toBe(2); expect(f.link).toBeNull()
    expect(f.options).toEqual(['Reel d’essai (Trial)', 'vidéo retirée de la Banque une fois publiée', '3 min de scroll entre deux posts du même compte', 'nouvelle IP entre chaque compte', 'iPhones en même temps'])
  })
  it('Reels avec une liste de légendes : pas de marché ; un seul post par compte : pas de pause affichée', () => {
    const f = routineFacts({ ...base, kind: 'reel', folder: 'F', captions: { mode: 'list', list: ['a', 'b', 'c'] }, opts: { ...opts, airplaneOn: false, parallel: false } })
    expect(f.market).toBeNull(); expect(f.text).toBe('3 légende(s) de la liste, tirées au hasard'); expect(f.perAccount).toBe(1)
    expect(f.options).toEqual(['un iPhone après l’autre'])
    expect(routineFacts({ ...base, kind: 'reel', folder: 'F', opts }).text).toBe('Sans description')
  })
  it('Story CTA : marché des textes du sticker, liens, une copie par compte', () => {
    const f = routineFacts({ ...base, kind: 'story', folder: 'Modèle 1/Stories', story: { links: { 'd2::@lea': 'x.com/lea' }, defaultLink: '', texts: { mode: 'ai', market: 'de' }, domain: 'liens.exemple', domains: { de: 'de.exemple' } }, opts: { ...opts, storyUnique: true } })
    expect(f.market).toBe('de'); expect(f.text).toBe('Texte du sticker automatique'); expect(f.perAccount).toBe(1)
    expect(f.link).toBe('1 lien(s) écrit(s) à la main · lien automatique (liens.exemple, de.exemple)')
    expect(f.options).toContain('seules les copies spoofées sont publiées, puis consommées'); expect(f.options).toContain('métadonnées uniques sur les photos')
  })
  it('warm-up : durée et rythme, aucun dossier ni marché', () => {
    const f = routineFacts({ ...base, kind: 'warmup', opts: { ...opts, warmup: { minMs: 300_000, maxMs: 600_000, likeRate: 0.05, commentRate: 0 } } })
    expect(f.market).toBeNull(); expect(f.folder).toBeNull(); expect(f.perAccount).toBe(0)
    expect(f.text).toBe('5 à 10 min de scroll par compte'); expect(f.options.slice(0, 2)).toEqual(['5 % de likes', 'sans commentaire'])
  })
  it('comptes : ceux gardés dans la routine, ou la liste ACTUELLE de l’iPhone quand la routine dit « tous ses comptes »', () => {
    const def = { ...base, kind: 'reel' as const, opts }
    expect(routineAccounts(def, { d1: ['@zoe', '@eva', '@ana'] })).toEqual([
      { dev: 'd1', name: 'IPHONE1', all: true, accounts: ['@zoe', '@eva', '@ana'], dropped: [] },
      { dev: 'd2', name: 'IPHONE2', all: false, accounts: ['@lea', '@mia'], dropped: [] },
    ])
    expect(routineAccounts(def)[0]).toEqual({ dev: 'd1', name: 'IPHONE1', all: true, accounts: [], dropped: [] })   // liste pas encore lue
  })
})

describe('routines : comptes choisis recalés sur l’iPhone', () => {
  it('garde les présents, retire les partis — jamais un compte de l’iPhone hors routine à la place', () => {
    expect(realignTargets(['@A', '@gone1', '@b', '@gone2'], ['@a', '@b', '@c'])).toEqual({ list: ['@a', '@b'], dropped: ['@gone1', '@gone2'] })
  })
  it('liste actuelle vide, douteuse ou de jailbreak : rien ne change', () => {
    expect(realignTargets(['@x'], []).list).toEqual(['@x'])
    expect(realignTargets(['12', '@x'], ['12', 'Default']).list).toEqual(['12', '@x'])
  })
  it('fiche de la routine : ce que le prochain passage fera vraiment', () => {
    const d: RoutineDef = { routine: true, kind: 'warmup', phones: [{ dev: 'd1', name: 'S', containers: ['@a', '@old'] }, { dev: 'd2', name: 'T', containers: null }], times: ['14:00'], days: [], tz: PARIS, opts }
    const r = routineAccounts(d, { d1: ['@a', '@new'], d2: ['@z'] })
    expect(r[0]).toMatchObject({ all: false, accounts: ['@a'], dropped: ['@old'] })
    expect(r[1]).toMatchObject({ all: true, accounts: ['@z'] })
  })
})

describe('routines : Trials des meilleures vidéos (sans dossier)', () => {
  const bdef: RoutineDef = { routine: true, kind: 'reel', phones: [{ dev: 'd1', name: 'IPHONE1', containers: null }], times: ['01:00'], days: [], tz: PARIS, perAcct: 2, best: { top: 1, minViews: 1000 }, captions: { mode: 'ai', market: 'fr', location: false }, opts }
  const copy = (id: string, code: string, n: number, used = 0): BankRowLite => ({ id, title: `Insta ${code} · copie ${n}`, storage_path: `t/${id}.mp4`, file_url: null, used_count: used })
  const stats = async () => ({ a: { recent: [{ at: 1, views: 80000, code: 'TOP' }, { at: 2, views: 500, code: 'LOW' }] }, b: { recent: [{ at: 1, views: 200, code: 'NOPE' }] } })
  it('chaque compte reposte SA vidéo la plus vue, en Reel d’essai, avec les copies prêtes de « Trials/<code> »', async () => {
    const bank = async (f: string) => f === 'Trials/TOP' ? [{ id: 'o', title: 'Insta TOP', storage_path: 't/o.mp4', file_url: null, used_count: 0 }, copy('c1', 'TOP', 1, 1), copy('c2', 'TOP', 2), copy('c3', 'TOP', 3)] : []
    const plan = await buildRoutinePlan(bdef, env([], { stats, bank }))
    expect(plan.opts).toMatchObject({ trial: true, trash: true })
    const p = plan.phones[0]
    expect(p.jobs.map(j => `${j.container}:${j.vids[0].id}`)).toEqual(['@a:c2', '@a:c3'])   // jamais l'original, jamais une copie déjà publiée
    expect(p.notes?.[0]).toMatch(/1 compte\(s\) sans vidéo à reposter.*@b/)                     // @b : aucun Reel à 1 000 vues
  })
  it('aucune copie prête : rien n’est lancé, et la raison dit quoi faire ; programme serveur trop ancien : dit aussi', async () => {
    await expect(buildRoutinePlan(bdef, env([], { stats, bank: async () => [] }))).rejects.toThrow(/aucune copie de Trial prête/)
    await expect(buildRoutinePlan(bdef, env([]))).rejects.toThrow(/programme serveur trop ancien/)
  })
})

describe('routines : un dossier par iPhone (preset « un dossier par groupe »)', () => {
  const base: RoutineDef = { routine: true, kind: 'reel', phones: [{ dev: 'k1', name: 'KENZAFR1', containers: null, folder: 'Kenza' }, { dev: 'z1', name: 'ZOEFR1', containers: null, folder: 'Zoe' }], times: ['14:00'], days: [], tz: 'Europe/Paris', perAcct: 1, captions: { mode: 'ai', market: 'fr', location: false }, opts }
  const kenza = [vid('k1', 'kenza a'), vid('k2', 'kenza b')], zoe = [vid('z1', 'zoe a'), vid('z2', 'zoe b')]
  const bank = async (f: string) => f === 'Kenza' ? kenza : f === 'Zoe' ? zoe : []
  it('chaque iPhone reçoit les vidéos du dossier de son groupe, jamais celles de l’autre modèle', async () => {
    const plan = await buildRoutinePlan(base, env([], { bank }))
    const titles = (dev: string) => plan.phones.find(p => p.dev === dev)!.jobs.flatMap(j => j.vids.map(v => v.title))
    expect(titles('k1').every(t => t.startsWith('kenza'))).toBe(true)
    expect(titles('z1').every(t => t.startsWith('zoe'))).toBe(true)
  })
  it('un dossier vide ne bloque que ses iPhones (dit au journal)', async () => {
    const plan = await buildRoutinePlan(base, env([], { bank: async f => f === 'Kenza' ? kenza : [] }))
    expect(plan.phones.map(p => p.dev)).toEqual(['k1'])
    expect(plan.phones[0].notes?.join(' ')).toMatch(/ZOEFR1.*Zoe/)
  })
  it('les deux dossiers vides : erreur claire', async () => {
    await expect(buildRoutinePlan(base, env([], { bank: async () => [] }))).rejects.toThrow(/Kenza|Zoe/)
  })
  it('sans dossier propre, l’iPhone prend le dossier de la routine ; fiche : un dossier par ligne', () => {
    const def = { ...base, folder: 'Commun', phones: [...base.phones, { dev: 'n1', name: 'NEUF1', containers: null }] }
    expect(routineFacts(def).folders).toEqual([{ folder: 'Kenza', phones: 1 }, { folder: 'Zoe', phones: 1 }, { folder: 'Commun', phones: 1 }])
  })
})
