// iRemoTech sur SERVEUR (PC éteint) — côté ScaleFlow : envoi d'une session dans la file (irt_server_runs), liste des
// sessions de l'espace, journal en direct (irt_server_logs), arrêt, et état des serveurs (irt_workers).
// SQL : supabase/migrations/20261125_irt_server.sql · serveur : public/irt-worker/ (install.sh, worker.mjs).
import { supabase } from './supabase'
import { planTotal, planTitle, type ServerPlan } from './irtServerSession'
import { nextRun, routineTitle, type RoutineDef, type RoutineState } from './irtRoutine'
import { dtf } from './intlCache'

export type ServerRunStatus = 'scheduled' | 'queued' | 'running' | 'done' | 'failed' | 'cancelled'
/** Résultat d'une tâche : d = iPhone (id), p = son nom, n = compte, e = erreur, j = n° de la tâche dans le plan de
 *  l'iPhone, t = bouton de publication touché (post peut-être parti → jamais relancé tout seul). */
export interface RunResult { d: string; p?: string; n: string; ok: boolean; e?: string; j?: number; t?: boolean }
/** iPhones EN PANNE d'une session (hors ligne, verrouillé, écran qui ne répond plus, Instagram sans accès aux photos)
 *  d'après les résultats par tâche :
 *  un par iPhone, pour l'alerte rouge de la session. Un échec de publication ordinaire n'en fait pas partie. Pure. */
export function phoneAlerts(results: RunResult[] | undefined): { phone: string; why: string }[] {
  const out = new Map<string, string>()
  for (const r of results ?? []) {
    if (r.ok || !r.e || !/^(iPhone injoignable|iPhone verrouillé|iPhone resté en mode avion|Instagram en mise à jour|Instagram pas installé|écran de l’iPhone ne répond pas|Instagram n’a pas accès aux photos)/.test(r.e)) continue
    const name = r.p || r.d
    if (!out.has(name)) out.set(name, r.e)
  }
  return [...out].map(([phone, why]) => ({ phone, why }))
}
export interface ServerRun {
  id: string; kind?: string | null; title: string | null; status: ServerRunStatus; cancel_requested: boolean
  progress: { total?: number; done?: number; ok?: number; results?: RunResult[]; runAt?: string; resumedAt?: string; planned?: number; skipped?: SkipRec[] }; error: string | null
  created_by_name: string | null; created_at: string; started_at: string | null; finished_at: string | null; worker_id: string | null
}
export interface ServerLog { id: number; at: string; line: string }
/** Posts ignorés d'un compte prévu mais introuvable sur son iPhone (p = iPhone, n = compte, c = nombre de posts). */
export interface SkipRec { p: string; n: string; c: number }

// ── Posts IGNORÉS : un compte prévu n'est plus sur l'iPhone (déconnecté, banni, renommé) → ses posts ne sont pas tentés
// et sortent du total (« 250 post(s) » au titre, « 165/165 » au compteur : vu le 02/12/2026, 17 comptes sur 50). ──────
/** Nombre de tâches PRÉVUES : gardé par le programme serveur (VERSION 10+), sinon relu à la fin du titre
 *  (« … · 250 post(s) »). null = inconnu. Pure. */
export function plannedOf(r: Pick<ServerRun, 'title' | 'progress'>): number | null {
  const p = r.progress?.planned
  if (typeof p === 'number' && p > 0) return p
  const m = /·\s*(\d+)\s+(?:post|compte|lecture)\(s\)\s*$/.exec(r.title ?? '')
  return m ? Number(m[1]) : null
}
/** Nombre de tâches ignorées (prévues, jamais tentées : compte introuvable sur l'iPhone). Pure. */
export function ignoredOf(r: Pick<ServerRun, 'title' | 'progress' | 'status'>): number {
  if (r.status === 'scheduled' || r.status === 'queued') return 0
  const planned = plannedOf(r), total = r.progress?.total
  return planned != null && typeof total === 'number' ? Math.max(0, planned - total) : 0
}
const acct = (s: string) => s.trim().replace(/^@/, '').toLowerCase()
export interface PhoneDrift { phone: string; missing: { n: string; c: number }[]; extra: string[] }
/** Écart entre la liste de ScaleFlow et les iPhones, lu dans le journal d'une session : par iPhone, les comptes prévus
 *  introuvables (`missing`, avec leurs posts ignorés) et les comptes lus sur l'iPhone qui n'avaient rien de prévu
 *  (`extra` : présents sur le téléphone, absents de la liste). Pure. */
export function listDrift(lines: string[]): PhoneDrift[] {
  const m = new Map<string, { planned: Set<string>; seen: Map<string, string>; missing: Map<string, { n: string; c: number }> }>()
  for (const raw of lines) {
    const t = raw.replace(/^\n+/, '').match(/^\[([^\]]+)\]\s*([\s\S]*)$/)
    if (!t) continue
    const msg = t[2].replace(/^\s+/, '')
    const e = m.get(t[1]) ?? { planned: new Set<string>(), seen: new Map<string, string>(), missing: new Map<string, { n: string; c: number }>() }
    let x: RegExpMatchArray | null
    if ((x = msg.match(/^📦 \S+ « (@[^»]+?) »/))) e.planned.add(acct(x[1]))
    else if ((x = msg.match(/^❌ @\S+ n’est pas dans la liste des comptes de cet iPhone \(lu : ([^)]*)\)/))) { for (const n of x[1].split(',')) { const k = acct(n); if (k) e.seen.set(k, n.trim()) } }
    else if ((x = msg.match(/^🔎 compte « ([^»]+?) » introuvable sur cet iPhone(?: → (\d+) post)?/))) { const k = acct(x[1]), cur = e.missing.get(k); e.missing.set(k, { n: x[1].trim(), c: (cur?.c ?? 0) + (x[2] ? Number(x[2]) : 1) }) }
    else continue
    m.set(t[1], e)
  }
  return [...m.entries()].map(([phone, e]) => ({ phone, missing: [...e.missing.values()], extra: [...e.seen.entries()].filter(([k]) => !e.planned.has(k) && !e.missing.has(k)).map(([, n]) => n) }))
    .filter(d => d.missing.length || d.extra.length)
}
/** Réussis / ratés par iPhone d'après les résultats par tâche de la session (exacts, contrairement au journal quand il
 *  n'est chargé qu'en partie). Pure. */
export function phoneCounts(results: RunResult[] | undefined): Map<string, { ok: number; fail: number }> {
  const m = new Map<string, { ok: number; fail: number }>()
  for (const r of results ?? []) { const k = r.p || r.d, c = m.get(k) ?? { ok: 0, fail: 0 }; if (r.ok) c.ok++; else c.fail++; m.set(k, c) }
  return m
}
type Scope = { orgId: string | null; userId: string }
const missing = (m: string) => /relation|does not exist|schema cache|not find/i.test(m)

/** Serveurs en ligne (battement < 90 s). null = tables pas encore créées (SQL à passer). */
export async function serversOnline(): Promise<number | null> {
  const { data, error } = await supabase.from('irt_workers').select('id').gt('last_seen', new Date(Date.now() - 90_000).toISOString())
  if (error) return missing(error.message) ? null : 0
  return (data ?? []).length
}

/** `runAt` (futur) = session PROGRAMMÉE : elle attend son heure, puis le serveur la met dans la file. */
export async function enqueueServerRun(s: Scope, plan: ServerPlan, title: string, byName: string | null, runAt?: Date | null): Promise<{ ok: boolean; id?: string; error?: string }> {
  const devices = plan.phones.map(p => p.dev)
  const later = runAt && runAt.getTime() > Date.now() + 30_000 ? runAt : null
  const { data, error } = await supabase.from('irt_server_runs').insert({
    org_id: s.orgId, user_id: s.userId, kind: plan.kind, title, devices, plan, created_by_name: byName,
    status: later ? 'scheduled' : 'queued',
    progress: { total: planTotal(plan), done: 0, ok: 0, ...(later ? { runAt: later.toISOString() } : {}) },
  }).select('id').maybeSingle()
  if (error) return { ok: false, error: missing(error.message) ? 'tables du serveur absentes : colle le SQL 20261125_irt_server.sql dans Supabase' : error.message }
  return { ok: true, id: (data as { id: string } | null)?.id }
}

export async function listServerRuns(s: Scope, limit = 12): Promise<ServerRun[] | null> {
  const { data, error } = await supabase.from('irt_server_runs')
    .select('id,kind,title,status,cancel_requested,progress,error,created_by_name,created_at,started_at,finished_at,worker_id')
    .eq('space', s.orgId ?? `u:${s.userId}`).in('status', ['scheduled', 'queued', 'running', 'done', 'failed', 'cancelled']).order('created_at', { ascending: false }).limit(limit)
  if (error) return missing(error.message) ? null : []
  return (data ?? []) as ServerRun[]
}

/** Derniers passages (sessions) fabriqués par une routine (`progress.routine` = id de la routine), les plus récents
 *  d'abord — fiche de la routine (demande du propriétaire, 05/12/2026 : « ajoute les logs aux routines »). */
export async function listRoutineRuns(s: Scope, routineId: string, limit = 8): Promise<ServerRun[]> {
  const { data, error } = await supabase.from('irt_server_runs')
    .select('id,kind,title,status,cancel_requested,progress,error,created_by_name,created_at,started_at,finished_at,worker_id')
    .eq('space', s.orgId ?? `u:${s.userId}`).eq('progress->>routine', routineId)
    .in('status', ['scheduled', 'queued', 'running', 'done', 'failed', 'cancelled']).order('created_at', { ascending: false }).limit(limit)
  return error ? [] : (data ?? []) as ServerRun[]
}
/** Journal ENTIER d'une session (par pages de 500 lignes, `max` lignes au plus). */
export async function fetchAllServerLogs(runId: string, max = 6000): Promise<string[]> {
  const out: string[] = []
  let after = 0
  while (out.length < max) {
    const page = await fetchServerLogs(runId, after)
    out.push(...page.map(l => l.line))
    if (page.length < 500) break
    after = page[page.length - 1].id
  }
  return out
}
export async function fetchServerLogs(runId: string, afterId = 0): Promise<ServerLog[]> {
  const { data } = await supabase.from('irt_server_logs').select('id,at,line').eq('run_id', runId).gt('id', afterId).order('id').limit(500)
  return (data ?? []) as ServerLog[]
}

/** Arrêt demandé : le serveur termine le post en cours puis s'arrête (une session en attente / programmée est annulée tout de suite). */
export async function cancelServerRun(r: ServerRun): Promise<void> {
  if (r.status === 'queued' || r.status === 'scheduled') await supabase.from('irt_server_runs').update({ status: 'cancelled', cancel_requested: true, finished_at: new Date().toISOString() }).eq('id', r.id).in('status', ['queued', 'scheduled'])
  else await supabase.from('irt_server_runs').update({ cancel_requested: true }).eq('id', r.id)
}
/** Session programmée → lancée tout de suite. */
/** Reprogramme une session pas encore commencée (programmée ou en attente) à `at`. Raison précise si ça n'a pas pris
 *  (refus de la base, session démarrée entre-temps…) : avant, un échec ne disait rien. */
export async function rescheduleServerRun(r: ServerRun, at: Date): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.from('irt_server_runs').update({ status: 'scheduled', progress: { ...(r.progress ?? {}), runAt: at.toISOString() } })
    .eq('id', r.id).in('status', ['scheduled', 'queued']).select('id, status, progress')
  if (error) return { ok: false, error: error.message }
  if (data?.length) return { ok: true }
  const { data: cur } = await supabase.from('irt_server_runs').select('status').eq('id', r.id).maybeSingle()
  const st = (cur as { status?: string } | null)?.status
  return { ok: false, error: !st ? 'session introuvable (ou pas le droit de la modifier)' : st === 'running' ? 'la session a déjà démarré' : `session « ${st} », elle ne peut plus être reprogrammée` }
}
export async function startServerRunNow(r: ServerRun): Promise<void> {
  await supabase.from('irt_server_runs').update({ status: 'queued' }).eq('id', r.id).eq('status', 'scheduled')
}

// ── Serveurs (charge, version) ──────────────────────────────────────────────────────────────────────────────────
export interface WorkerInfo { id: string; online: boolean; lastSeen: string; active: number; v: string; cpu: number | null; mem: number | null; cores: number | null; ramGb: number | null; max: number | null; os: string | null }
/** `version` = « 3 » (ancien programme) ou un JSON { v, cpu, mem, cores, ramGb, max, os } (programme ≥ 4). Pure. */
export function parseWorker(row: { id: string; last_seen: string; version?: string | null; active_runs?: number | null }, now = Date.now()): WorkerInfo {
  let j: Record<string, unknown> = {}
  const raw = row.version ?? ''
  if (raw.startsWith('{')) { try { j = JSON.parse(raw) as Record<string, unknown> } catch { /* ancien format */ } }
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  return {
    id: row.id, online: now - Date.parse(row.last_seen) < 90_000, lastSeen: row.last_seen, active: row.active_runs ?? 0,
    v: typeof j.v === 'string' ? j.v : raw.startsWith('{') ? '?' : raw || '?', cpu: num(j.cpu), mem: num(j.mem), cores: num(j.cores), ramGb: num(j.ramGb), max: num(j.max), os: typeof j.os === 'string' ? j.os : null,
  }
}
export async function listWorkers(): Promise<WorkerInfo[] | null> {
  const { data, error } = await supabase.from('irt_workers').select('id,last_seen,version,active_runs').order('last_seen', { ascending: false }).limit(20)
  if (error) return missing(error.message) ? null : []
  // serveurs vus ces 7 derniers jours seulement (les anciens tests ne polluent pas la page)
  return ((data ?? []) as { id: string; last_seen: string; version: string | null; active_runs: number | null }[]).map(r => parseWorker(r)).filter(w => Date.now() - Date.parse(w.lastSeen) < 7 * 864e5)
}

// ── Relance des tâches ratées d'une session ─────────────────────────────────────────────────────────────────────
/** Tâches ratées relançables (jamais celles dont le bouton de publication a été touché : le post est peut-être
 *  parti) et tâches « à vérifier à la main ». Pure. */
export function failedJobs(results: RunResult[] | undefined): { retry: RunResult[]; check: RunResult[] } {
  const bad = (results ?? []).filter(r => !r.ok)
  return { retry: bad.filter(r => !r.t && typeof r.j === 'number'), check: bad.filter(r => r.t) }
}
/** Plan réduit aux tâches ratées relançables. null = rien à relancer. Pure. */
export function retryPlan(plan: ServerPlan, results: RunResult[] | undefined): ServerPlan | null {
  const { retry } = failedJobs(results)
  const phones = plan.phones.map(p => ({ ...p, jobs: p.jobs.filter((_, i) => retry.some(r => r.d === p.dev && r.j === i)) })).filter(p => p.jobs.length)
  return phones.length ? { ...plan, phones } : null
}
/** Reprise d'une session INTERROMPUE (serveur redémarré, session arrêtée) : tout ce qui n'a pas été fait, dans une
 *  nouvelle session. Jamais refaites : les tâches réussies et celles dont le bouton de publication a été touché (`t`).
 *  Relancées : les ratées et celles jamais commencées. La tâche qui était EN COURS sur un iPhone au moment de la coupure
 *  (1re tâche sans résultat d'un iPhone qui avait commencé, `started`) n'est PAS relancée : le post est peut-être parti
 *  → listée dans `check`, à vérifier à la main. Les tâches d'un iPhone passent dans l'ordre. Pure. */
export function resumePlan(plan: ServerPlan, results: RunResult[] | undefined, started: Set<string>): { plan: ServerPlan | null; check: { dev: string; phone: string; container: string }[] } {
  const check: { dev: string; phone: string; container: string }[] = []
  const phones = plan.phones.map(p => {
    const mine = (results ?? []).filter(r => r.d === p.dev && typeof r.j === 'number')
    const done = new Set(mine.filter(r => r.ok || r.t).map(r => r.j as number))
    const seen = new Set(mine.map(r => r.j as number))
    const firstOpen = started.has(p.dev) ? p.jobs.findIndex((_, i) => !seen.has(i)) : -1
    const jobs = p.jobs.filter((job, i) => {
      if (done.has(i)) return false
      if (i === firstOpen) { check.push({ dev: p.dev, phone: p.name, container: job.container }); return false }
      return true
    })
    return { ...p, jobs }
  }).filter(p => p.jobs.length)
  return { plan: phones.length ? { ...plan, phones } : null, check }
}
/** iPhones d'une session qui ont commencé (au moins une ligne « [nom] … » au journal). Pure. */
export function startedPhones(plan: ServerPlan, lines: string[]): Set<string> {
  return new Set(plan.phones.filter(p => lines.some(l => l.startsWith(`[${p.name}]`))).map(p => p.dev))
}
// ── Posts PRÉVUS d'une session (demande du propriétaire, 03/12/2026 : « voir les infos de chaque post programmé ») ─────
/** Une ligne par tâche prévue : compte, médias, description, lieu / lien, et ce qu'on sait déjà de son résultat. */
export interface PlanRow {
  dev: string; phone: string; j: number; account: string
  media: { id: string; title: string; path: string | null; url: string | null }[]
  caption: string; location: string | null; link: string | null; bio: string | null
  /** todo = pas encore faite ; check = bouton de publication touché (à vérifier à la main) ; skipped = compte introuvable sur l'iPhone */
  state: 'todo' | 'ok' | 'fail' | 'check' | 'skipped'
  error: string | null
}
/** Le plan d'une session, à plat (la tâche finale « statut » d'un scan n'est pas un post). Les résultats se retrouvent
 *  par iPhone (`d`) et numéro de tâche (`j`) ; un compte ignoré, par le nom de l'iPhone et du compte. Pure. */
export function planRows(plan: ServerPlan | null | undefined, progress?: ServerRun['progress'] | null): PlanRow[] {
  const res = progress?.results ?? []
  const gone = new Set((progress?.skipped ?? []).map(x => `${x.p}::${x.n.toLowerCase()}`))
  return (plan?.phones ?? []).filter(p => !p.step).flatMap(p => (p.jobs ?? []).map((job, j): PlanRow => {
    const r = res.find(x => x.d === p.dev && x.j === j)
    return {
      dev: p.dev, phone: p.name || p.dev, j, account: job.container,
      media: (job.vids ?? []).map(v => ({ id: v.id, title: v.title || v.filename || 'média', path: v.storage_path ?? null, url: v.file_url ?? null })),
      caption: job.caption ?? '', location: job.location?.label ?? null, link: job.link || null, bio: job.bio ?? null,
      state: r ? (r.ok ? 'ok' : r.t ? 'check' : 'fail') : gone.has(`${p.name || p.dev}::${String(job.container).toLowerCase()}`) ? 'skipped' : 'todo',
      error: r && !r.ok ? r.e ?? null : null,
    }
  }))
}
/** Lignes qui contiennent le texte cherché (compte, iPhone, titre du média, description, lien). Pure. */
export function filterPlanRows(rows: PlanRow[], q: string): PlanRow[] {
  const t = q.trim().toLowerCase()
  if (!t) return rows
  return rows.filter(r => [r.account, r.phone, r.caption, r.link ?? '', r.location ?? '', ...r.media.map(m => m.title)].some(x => x.toLowerCase().includes(t)))
}
const planCache = new Map<string, ServerPlan>()
/** Plan d'une session (lourd, jamais chargé avec la liste : lu à l'ouverture de la session, gardé en mémoire). */
export async function fetchRunPlan(runId: string): Promise<ServerPlan | null> {
  const hit = planCache.get(runId)
  if (hit) return hit
  const { data, error } = await supabase.from('irt_server_runs').select('plan').eq('id', runId).maybeSingle()
  const plan = !error && data ? (data as { plan: ServerPlan | null }).plan : null
  if (plan && Array.isArray(plan.phones)) { planCache.set(runId, plan); return plan }
  return null
}

/** Reprend une session interrompue dans une nouvelle session (voir `resumePlan`). */
export async function resumeInterrupted(s: Scope, r: ServerRun, byName: string | null, runAt?: Date | null): Promise<{ ok: boolean; n?: number; check?: { phone: string; container: string }[]; error?: string }> {
  const { data, error } = await supabase.from('irt_server_runs').select('plan').eq('id', r.id).maybeSingle()
  if (error || !data) return { ok: false, error: error?.message ?? 'session introuvable' }
  const plan0 = (data as { plan: ServerPlan }).plan
  // journal complet (par pages de 500) : quels iPhones avaient commencé
  const lines: string[] = []
  for (let after = 0, i = 0; i < 40; i++) {
    const page = await fetchServerLogs(r.id, after)
    lines.push(...page.map(l => l.line))
    if (page.length < 500) break
    after = page[page.length - 1].id
  }
  const { plan, check } = resumePlan(plan0, r.progress?.results, startedPhones(plan0, lines))
  if (!plan) return { ok: false, error: check.length ? 'il ne reste que des tâches à vérifier à la main' : 'tout a déjà été fait', check }
  const out = await enqueueServerRun(s, plan, `↻ Reprise · ${planTitle(plan)}`, byName, runAt)
  // l'ancienne session est marquée « reprise lancée » : plus de bouton « Reprendre » (jamais deux reprises = doubles posts)
  if (out.ok) await supabase.from('irt_server_runs').update({ progress: { ...(r.progress ?? {}), resumedAt: new Date().toISOString() } }).eq('id', r.id)
  return out.ok ? { ok: true, n: planTotal(plan), check } : { ok: false, error: out.error, check }
}
/** Retire une session finie de la liste (statut `deleted`, aucun DELETE accordé ; son journal reste). Jamais une session
 *  en cours, en attente ou programmée : l'arrêter d'abord. */
export async function deleteServerRun(r: ServerRun): Promise<void> {
  await supabase.from('irt_server_runs').update({ status: 'deleted' }).eq('id', r.id).in('status', ['done', 'failed', 'cancelled'])
}
/** Relance les tâches ratées d'une session terminée, dans une nouvelle session. */
export async function relaunchFailed(s: Scope, r: ServerRun, byName: string | null): Promise<{ ok: boolean; n?: number; error?: string }> {
  const { data, error } = await supabase.from('irt_server_runs').select('plan').eq('id', r.id).maybeSingle()
  if (error || !data) return { ok: false, error: error?.message ?? 'session introuvable' }
  const plan = retryPlan((data as { plan: ServerPlan }).plan, r.progress?.results)
  if (!plan) return { ok: false, error: 'aucune tâche à relancer' }
  const out = await enqueueServerRun(s, plan, `↻ ${planTitle(plan)}`, byName)
  return out.ok ? { ok: true, n: planTotal(plan) } : { ok: false, error: out.error }
}

/** Chiffres des sessions depuis `since` (ms). Pure. */
export function runStats(runs: ServerRun[], since: number): { sessions: number; done: number; ok: number; rate: number | null; running: number; waiting: number } {
  const recent = runs.filter(r => Date.parse(r.created_at) >= since)
  const done = recent.reduce((n, r) => n + (r.progress?.done ?? 0), 0), ok = recent.reduce((n, r) => n + (r.progress?.ok ?? 0), 0)
  return { sessions: recent.length, done, ok, rate: done ? ok / done : null, running: runs.filter(r => r.status === 'running').length, waiting: runs.filter(r => r.status === 'queued' || r.status === 'scheduled').length }
}

export interface PhoneProgress { phone: string; ok: number; fail: number; skipped: number; last: string; finished: boolean }
/** Avancement par iPhone tiré du journal d'une session serveur (lignes « [iPhone] message »). Pure. */
export function phoneProgress(lines: string[]): PhoneProgress[] {
  const m = new Map<string, PhoneProgress>()
  for (const raw of lines) {
    const t = raw.replace(/^\n+/, '').match(/^\[([^\]]+)\]\s*([\s\S]*)$/)
    if (!t) continue
    const phone = t[1], msg = t[2].replace(/^\s+/, '')
    const p = m.get(phone) ?? { phone, ok: 0, fail: 0, skipped: 0, last: '', finished: false }
    if (/^✅/.test(msg)) p.ok++
    else if (/^⚠ « .* » interrompu|^⏭ .*non atteint|^⏭ « .* » sauté|^❌ .*→ (suivant|post suivant|compte suivant)|^⚠ .* : photo/.test(msg)) p.fail++
    else if (/^🔎 compte .* introuvable/.test(msg)) p.skipped++
    if (/^🏁 (iPhone terminé|statuts lus)/.test(msg)) p.finished = true
    else if (msg.trim()) p.last = msg.replace(/^[^\p{L}\d«(@]+/u, '').slice(0, 140)
    m.set(phone, p)
  }
  return [...m.values()]
}

// ── Routines : lancements qui se répètent (lignes `status` = 'routine', recette dans `plan`, état dans `progress`) ─────
export interface Routine { id: string; title: string | null; def: RoutineDef; state: RoutineState; created_by_name: string | null; created_at: string }
export async function saveRoutine(s: Scope, def: RoutineDef, byName: string | null): Promise<{ ok: boolean; next?: number | null; error?: string }> {
  const next = nextRun(def, Date.now())
  if (!next) return { ok: false, error: def.every ? 'série sans passage à venir (heure, intervalle ou nombre de fois à revoir)' : 'aucune heure valide (ex. 14:00)' }
  const { error } = await supabase.from('irt_server_runs').insert({
    org_id: s.orgId, user_id: s.userId, kind: def.kind, title: routineTitle(def), devices: [], plan: def, created_by_name: byName,
    status: 'routine', progress: { enabled: true, next: new Date(next).toISOString(), last: null, lastError: null, fired: 0 },
  })
  if (error) return { ok: false, error: missing(error.message) ? 'tables du serveur absentes : colle le SQL 20261125_irt_server.sql dans Supabase' : error.message }
  return { ok: true, next }
}
export async function listRoutines(s: Scope): Promise<Routine[]> {
  const { data } = await supabase.from('irt_server_runs').select('id,title,plan,progress,created_by_name,created_at').eq('space', s.orgId ?? `u:${s.userId}`).eq('status', 'routine').order('created_at', { ascending: false }).limit(50)
  return ((data ?? []) as { id: string; title: string | null; plan: RoutineDef; progress: RoutineState | null; created_by_name: string | null; created_at: string }[])
    .filter(r => r.plan && r.plan.routine).map(r => ({ id: r.id, title: r.title, def: r.plan, state: r.progress ?? {}, created_by_name: r.created_by_name, created_at: r.created_at }))
}
/** Met en pause / relance une routine (le prochain passage est recalculé à la reprise). */
export async function setRoutineEnabled(r: Routine, enabled: boolean): Promise<void> {
  const next = enabled ? nextRun(r.def, Date.now()) : null
  await supabase.from('irt_server_runs').update({ progress: { ...r.state, enabled, next: next ? new Date(next).toISOString() : null, lastError: null } }).eq('id', r.id).eq('status', 'routine')
}
/** Change une option de la recette (scan quotidien : lire aussi le statut Instagram de chaque compte). Le rythme et
 *  l'état ne changent pas ; pris en compte au prochain passage. */
export async function setRoutineOpt(r: Routine, patch: Partial<RoutineDef['opts']>): Promise<void> {
  await supabase.from('irt_server_runs').update({ plan: { ...r.def, opts: { ...r.def.opts, ...patch } } }).eq('id', r.id).eq('status', 'routine')
}
/** Change l'heure d'une routine à une seule heure par jour (scan quotidien) ; le prochain passage est recalculé. */
export async function setRoutineTime(r: Routine, time: string): Promise<{ ok: boolean; next?: number | null }> {
  if (!/^\d{2}:\d{2}$/.test(time)) return { ok: false }
  const def = { ...r.def, times: [time] }
  const next = r.state.enabled !== false ? nextRun(def, Date.now()) : null
  const { error } = await supabase.from('irt_server_runs').update({ plan: def, progress: { ...r.state, next: next ? new Date(next).toISOString() : r.state.next ?? null } }).eq('id', r.id).eq('status', 'routine')
  return { ok: !error, next }
}
/** Un passage tout de suite (le serveur le prend dans les 20 s), sans changer le rythme. */
export async function fireRoutineNow(r: Routine): Promise<void> {
  await supabase.from('irt_server_runs').update({ progress: { ...r.state, enabled: true, next: new Date().toISOString(), lastError: null } }).eq('id', r.id).eq('status', 'routine')
}
export async function deleteRoutine(r: Routine): Promise<void> {
  await supabase.from('irt_server_runs').update({ status: 'deleted', finished_at: new Date().toISOString() }).eq('id', r.id).eq('status', 'routine')
}

// ── Page Serveur : planning du jour et causes des échecs ─────────────────────────────────────────────────────────────
export interface FailureCause { reason: string; n: number; sample: { n: string; p: string }[] }
/** Pourquoi ça a raté : les raisons des tâches en échec des sessions démarrées depuis `since`, de la plus fréquente à la
 *  plus rare, avec quelques comptes d'exemple (un même compte n'est cité qu'une fois par raison). Pure. */
export function failureCauses(runs: ServerRun[], since: number): FailureCause[] {
  const map = new Map<string, FailureCause>()
  for (const r of runs) {
    if (!(Date.parse(r.started_at ?? r.created_at) >= since)) continue
    for (const x of r.progress?.results ?? []) {
      if (x.ok) continue
      const reason = (x.e ?? '').trim() || 'raison non précisée'
      const key = reason.toLowerCase().slice(0, 80)
      const c = map.get(key) ?? { reason, n: 0, sample: [] }
      c.n++
      if (c.sample.length < 6 && !c.sample.some(q => q.n === x.n && q.p === (x.p ?? ''))) c.sample.push({ n: x.n, p: x.p ?? '' })
      map.set(key, c)
    }
  }
  return [...map.values()].sort((a, b) => b.n - a.n)
}

export type PlanKind = 'done' | 'failed' | 'cancelled' | 'running' | 'queued' | 'scheduled' | 'routine'
export interface PlanItem { key: string; id?: string; kind: PlanKind; start: number; end: number; title: string; ok?: number; done?: number; lane: number }
/** Planning d'une journée du serveur (de `dayStart` à + 24 h) : sessions passées et en cours (barres), sessions en attente
 *  ou programmées et prochains passages des routines actives (points). `lane` = ligne d'affichage (deux éléments qui se
 *  chevauchent ne sont jamais sur la même). Pure. */
export function dayPlan(runs: ServerRun[], routines: Pick<Routine, 'id' | 'def' | 'state'>[], now: number, dayStart: number, nextOf: (def: RoutineDef, from: number) => number | null = nextRun): PlanItem[] {
  const dayEnd = dayStart + 864e5, items: Omit<PlanItem, 'lane'>[] = []
  for (const r of runs) {
    const p = r.progress ?? {}, title = r.title ?? 'Session'
    if (r.status === 'scheduled') { const at = Date.parse(p.runAt ?? ''); if (at >= dayStart && at < dayEnd) items.push({ key: r.id, id: r.id, kind: 'scheduled', start: at, end: at, title }); continue }
    if (r.status === 'queued') { if (now >= dayStart && now < dayEnd) items.push({ key: r.id, id: r.id, kind: 'queued', start: now, end: now, title }); continue }
    const start = Date.parse(r.started_at ?? r.created_at)
    const end = r.status === 'running' ? now : Date.parse(r.finished_at ?? '') || start
    if (!(end >= dayStart && start < dayEnd)) continue
    items.push({ key: r.id, id: r.id, kind: r.status === 'running' ? 'running' : r.status === 'done' ? 'done' : r.status === 'cancelled' ? 'cancelled' : 'failed', start: Math.max(start, dayStart), end: Math.min(Math.max(end, start), dayEnd), title, ok: p.ok ?? 0, done: p.done ?? 0 })
  }
  for (const r of routines) {
    if (r.state?.enabled === false) continue
    let t = nextOf(r.def, now)
    for (let k = 0; k < 48 && t && t < dayEnd; k++) { items.push({ key: `${r.id}@${t}`, kind: 'routine', start: t, end: t, title: routineTitle(r.def) }); t = nextOf(r.def, t) }
  }
  // une ligne par élément qui ne chevauche pas le précédent de sa ligne (un point occupe ~40 minutes de large)
  const laneEnd: number[] = []
  return items.sort((a, b) => a.start - b.start).map(it => {
    const until = Math.max(it.end, it.start + 40 * 60_000)
    let lane = laneEnd.findIndex(e => e <= it.start)
    if (lane < 0) lane = laneEnd.length
    laneEnd[lane] = until
    return { ...it, lane }
  })
}


// ── Diagnostic COMPACT d'une session (bouton « 📋 Copier le diagnostic » de la page Serveur) : demande du propriétaire,
// 05/12/2026 (« check pourquoi y a eu beaucoup de posts ratés ») — le journal entier fait des milliers de lignes ; ici :
// bilan, ratés par iPhone, raisons, et seulement les lignes d'erreur du journal (avec la ligne « 📦 compte » qui les
// précède, pour savoir de quel compte il s'agit). ──────────────────────────────────────────────────────────────────
const DIAG_BAD = /⚠|❌|⏭|🧹|⛔|🔴|échou|raté|impossible|introuvable|non atteint|refus|erreur|error|timeout|hors ligne|verrouill|bloqu|abandon|interromp/i
const parisHm = (iso: string | null | undefined) => iso ? dtf('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—'
/** Texte du diagnostic (à coller à Claude ou à l'équipe). `max` = lignes d'erreur gardées (les dernières). Pure. */
export function runDiagnostic(r: Pick<ServerRun, 'title' | 'status' | 'progress' | 'created_at' | 'started_at' | 'finished_at' | 'error'>, lines: string[], max = 220): string {
  const res = r.progress?.results ?? []
  const ok = res.filter(x => x.ok).length, bad = res.filter(x => !x.ok)
  const out: string[] = [
    `Session : ${r.title ?? '—'} · ${r.status}`,
    `Créée ${parisHm(r.created_at)} · début ${parisHm(r.started_at)} · fin ${parisHm(r.finished_at)} (heure de Paris)`,
    `Résultats : ${ok} réussi(s), ${bad.length} raté(s) sur ${r.progress?.total ?? res.length} prévu(s)${r.error ? ` · erreur : ${r.error}` : ''}`,
  ]
  const phones = new Map<string, { ok: number; ko: number }>()
  for (const x of res) { const k = x.p || x.d; const c = phones.get(k) ?? { ok: 0, ko: 0 }; if (x.ok) c.ok++; else c.ko++; phones.set(k, c) }
  if (phones.size) {
    out.push('', 'Par iPhone :')
    for (const [p, c] of [...phones].sort((a, b) => b[1].ko - a[1].ko || a[0].localeCompare(b[0], 'fr', { numeric: true }))) out.push(`  ${p} : ${c.ok} ✓ · ${c.ko} ✗`)
  }
  if (bad.length) {
    const why = new Map<string, string[]>()
    for (const x of bad) { const k = (x.e ?? '').trim() || 'raison non précisée'; why.set(k, [...(why.get(k) ?? []), `${x.n}${x.p ? ` (${x.p})` : ''}`]) }
    out.push('', 'Raisons des ratés :')
    for (const [k, l] of [...why].sort((a, b) => b[1].length - a[1].length)) out.push(`  ${l.length} × ${k} — ${l.slice(0, 12).join(', ')}${l.length > 12 ? '…' : ''}`)
  }
  const keep: string[] = []
  let head = ''
  for (const l of lines) {
    if (/📦/.test(l)) { head = l.trim(); continue }
    if (DIAG_BAD.test(l)) { if (head) { keep.push(head); head = '' } keep.push(l.trim()) }
  }
  if (keep.length) out.push('', `Journal — lignes d’erreur (${Math.min(max, keep.length)} sur ${keep.length}) :`, ...keep.slice(-max).map(l => '  ' + l))
  return out.join('\n')
}
