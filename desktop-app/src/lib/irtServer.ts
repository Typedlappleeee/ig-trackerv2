// iRemoTech sur SERVEUR (PC éteint) — côté ScaleFlow : envoi d'une session dans la file (irt_server_runs), liste des
// sessions de l'espace, journal en direct (irt_server_logs), arrêt, et état des serveurs (irt_workers).
// SQL : supabase/migrations/20261125_irt_server.sql · serveur : public/irt-worker/ (install.sh, worker.mjs).
import { supabase } from './supabase'
import { planTotal, planTitle, type ServerPlan } from './irtServerSession'
import { nextRun, routineTitle, type RoutineDef, type RoutineState } from './irtRoutine'

export type ServerRunStatus = 'scheduled' | 'queued' | 'running' | 'done' | 'failed' | 'cancelled'
/** Résultat d'une tâche : d = iPhone (id), p = son nom, n = compte, e = erreur, j = n° de la tâche dans le plan de
 *  l'iPhone, t = bouton de publication touché (post peut-être parti → jamais relancé tout seul). */
export interface RunResult { d: string; p?: string; n: string; ok: boolean; e?: string; j?: number; t?: boolean }
/** iPhones EN PANNE d'une session (hors ligne, verrouillé, écran qui ne répond plus) d'après les résultats par tâche :
 *  un par iPhone, pour l'alerte rouge de la session. Un échec de publication ordinaire n'en fait pas partie. Pure. */
export function phoneAlerts(results: RunResult[] | undefined): { phone: string; why: string }[] {
  const out = new Map<string, string>()
  for (const r of results ?? []) {
    if (r.ok || !r.e || !/^(iPhone injoignable|iPhone verrouillé|écran de l’iPhone ne répond pas)/.test(r.e)) continue
    const name = r.p || r.d
    if (!out.has(name)) out.set(name, r.e)
  }
  return [...out].map(([phone, why]) => ({ phone, why }))
}
export interface ServerRun {
  id: string; kind?: string | null; title: string | null; status: ServerRunStatus; cancel_requested: boolean
  progress: { total?: number; done?: number; ok?: number; results?: RunResult[]; runAt?: string }; error: string | null
  created_by_name: string | null; created_at: string; started_at: string | null; finished_at: string | null; worker_id: string | null
}
export interface ServerLog { id: number; at: string; line: string }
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
    if (/^🏁 iPhone terminé/.test(msg)) p.finished = true
    else if (msg.trim()) p.last = msg.replace(/^[^\p{L}\d«(@]+/u, '').slice(0, 140)
    m.set(phone, p)
  }
  return [...m.values()]
}

// ── Routines : lancements qui se répètent (lignes `status` = 'routine', recette dans `plan`, état dans `progress`) ─────
export interface Routine { id: string; title: string | null; def: RoutineDef; state: RoutineState; created_by_name: string | null; created_at: string }
export async function saveRoutine(s: Scope, def: RoutineDef, byName: string | null): Promise<{ ok: boolean; next?: number | null; error?: string }> {
  const next = nextRun(def, Date.now())
  if (!next) return { ok: false, error: 'aucune heure valide (ex. 14:00)' }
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
/** Un passage tout de suite (le serveur le prend dans les 20 s), sans changer le rythme. */
export async function fireRoutineNow(r: Routine): Promise<void> {
  await supabase.from('irt_server_runs').update({ progress: { ...r.state, enabled: true, next: new Date().toISOString(), lastError: null } }).eq('id', r.id).eq('status', 'routine')
}
export async function deleteRoutine(r: Routine): Promise<void> {
  await supabase.from('irt_server_runs').update({ status: 'deleted', finished_at: new Date().toISOString() }).eq('id', r.id).eq('status', 'routine')
}
