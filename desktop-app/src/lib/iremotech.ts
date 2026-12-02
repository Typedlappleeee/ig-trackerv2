// Client iRemoTech (Parc VIP Blowsome) — pilote de vrais iPhones à distance.
// La clé API est configurée PAR AGENCE dans Supabase (app_config/org_config.
// iremotech_config.api_key), comme le token GeeLark. L'app Electron (webSecurity:false)
// appelle api.iremotech.com EN DIRECT (pas de proxy serverless, pas de CORS).
import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { OrgState } from './data'
import { IS_WEB } from './platform'

const BASE = 'https://api.iremotech.com/v1'

// WEB : relais /api/iremotech (op-based). Renvoie { ok, data, dataUrl }.
async function irtProxy(op: string, apiKey: string, payload: Record<string, unknown> = {}): Promise<any> {
  const res = await fetch('/api/iremotech', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, apiKey, ...payload }),
  })
  return res.json()
}
const WS_BASE = 'wss://api.iremotech.com/v1'

export interface IrtDevice { public_id: string; name?: string | null; custom_name?: string | null; model?: string; status?: string; [k: string]: unknown }
/** iPhone en ligne. L'API actuelle (GET /devices) ne renvoie PLUS d'état : sans information, l'iPhone est
 *  considéré joignable (une action sur un iPhone vraiment hors ligne renvoie 503, déjà géré). Si un état
 *  est fourni : booléens online/connected, ou texte « online », « connected »… (pas « offline »…). */
export const isDeviceOn = (d: IrtDevice): boolean => {
  for (const k of ['online', 'connected', 'is_online', 'reachable']) if (typeof d[k] === 'boolean') return d[k] as boolean
  const raw = d.status ?? d.state ?? d.connection
  if (raw == null || raw === '') return true
  const s = String(raw).toLowerCase()
  return !/off|disconn|unreach|down|error/.test(s)
}
/** Nom affiché : celui donné dans iRemoTech (custom_name), sinon le nom de l'appareil. */
export const deviceLabel = (d: IrtDevice): string => d.custom_name || d.name || d.public_id
export interface IrtBudget { used?: number; budget?: number | null; remaining?: number | null; unlimited?: boolean }
export interface IrtUsage {
  active_minutes?: IrtBudget; actions?: IrtBudget; snapshots?: IrtBudget; uploads?: IrtBudget
  max_active_devices?: number; devices?: number; resets_at?: string
  // facturation : plafond du mois (micro-dollars), dépensé, et gratuit restant aujourd'hui
  billing?: { period?: string; resets_at?: string; cap_micros?: number; spent_micros?: number; reserved_micros?: number
    free_remaining_today?: { actions?: number; frames?: number; upload_bytes?: number } }
  // compat ancien affichage
  used?: number; budget?: number; remaining?: number
}

// Actions supportées (cf. OpenAPI /devices/{id}/actions).
export type IrtAction =
  | { type: 'tap'; x: number; y: number; hold_ms?: number }
  // double tap fait SUR l'iPhone (l'écart entre les deux appuis ne dépend pas du réseau)
  | { type: 'double_tap'; x: number; y: number; gap_ms?: number }
  | { type: 'swipe'; x1: number; y1: number; x2: number; y2: number; duration_ms?: number }
  | { type: 'long_press'; x: number; y: number; hold_ms?: number }
  | { type: 'drag'; x1: number; y1: number; x2: number; y2: number; duration_ms?: number }
  | { type: 'scroll'; x: number; y: number; dy: number }
  | { type: 'text'; text: string }
  | { type: 'key'; key: string }
  | { type: 'press'; name?: string; key?: string; modifiers?: string[] }
  | { type: 'open_url'; url: string }
  | { type: 'open_app'; target: string }
  | { type: 'airplane'; on: boolean }
  | { type: 'device_ip' }
  | { type: 'clipboard_set'; text: string }
  | { type: 'calibrate' }

// ── Clé API : perso (app_config) d'abord, sinon agence (org_config) ───────────
async function readKey(table: string, col: string, val: string): Promise<string | null> {
  try {
    const { data } = await supabase.from(table).select('iremotech_config').eq(col, val).maybeSingle()
    return (data?.iremotech_config as { api_key?: string } | null)?.api_key ?? null
  } catch { return null }
}
// Dans une agence, la clé de l'AGENCE passe en premier (c'est elle qui voit les iPhones de l'équipe ;
// une ancienne clé perso la masquait et les nouveaux iPhones n'apparaissaient pas). Perso : sa clé.
export async function loadIremotechKey(user: User, org: OrgState): Promise<string | null> {
  if (org.currentOrg) { const k = await readKey('org_config', 'org_id', org.currentOrg.id); if (k) return k }
  return readKey('app_config', 'user_id', user.id)
}
export async function saveIremotechKey(orgId: string | null, userId: string, key: string): Promise<{ ok: boolean; error?: string }> {
  const val = { api_key: key.trim() }
  const { error } = await supabase.from('app_config').upsert({ user_id: userId, iremotech_config: val }, { onConflict: 'user_id' })
  if (error) return { ok: false, error: error.message }
  if (orgId) { try { await supabase.from('org_config').upsert({ org_id: orgId, iremotech_config: val }, { onConflict: 'org_id' }) } catch { /* best-effort */ } }
  return { ok: true }
}

// ── Limiteur de débit (token-bucket ~5 req/s, comme iRemoTech) ────────────────
const BUCKET_CAP = 5, REFILL_MS = 220
let tokens = BUCKET_CAP
let lastRefill = Date.now()
const queue: Array<() => void> = []
let pumping = false
function refill() { const now = Date.now(); const add = Math.floor((now - lastRefill) / REFILL_MS); if (add > 0) { tokens = Math.min(BUCKET_CAP, tokens + add); lastRefill += add * REFILL_MS } }
function slot(): Promise<void> { return new Promise(res => { queue.push(res); pump() }) }
function pump() {
  if (pumping) return
  pumping = true
  const step = () => {
    refill()
    if (tokens >= 1 && queue.length) { tokens -= 1; queue.shift()?.(); setTimeout(step, 0) }
    else if (queue.length) { setTimeout(step, REFILL_MS) }
    else { pumping = false }
  }
  step()
}

// ── Appels directs (Electron webSecurity:false → pas de CORS) ─────────────────
async function get<T>(key: string, path: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, { headers: { Authorization: `Bearer ${key}` } })
  if (!res.ok) throw new Error(`iRemoTech HTTP ${res.status}`)
  return (await res.json()) as T
}

export async function listDevices(key: string): Promise<IrtDevice[]> {
  const d = IS_WEB
    ? (await irtProxy('devices', key)).data
    : await get<{ devices?: IrtDevice[] } | IrtDevice[]>(key, 'devices')
  return Array.isArray(d) ? d : (Array.isArray((d as any)?.devices) ? (d as any).devices : [])
}
export async function fetchUsage(key: string): Promise<IrtUsage | null> {
  try { return IS_WEB ? (await irtProxy('usage', key)).data : await get<IrtUsage>(key, 'usage') } catch { return null }
}

// Capture d'écran → data URL JPEG.
// Raison de la dernière capture REFUSÉE par iRemoTech, par iPhone (429 limite de débit, 503 hors ligne…) : sans elle,
// le journal disait seulement « écran non capturé » (vu le 30/11/2026 : 4 iPhones sans capture pendant plusieurs
// minutes, cause inconnue). Effacée dès qu'une capture réussit.
const SNAP_ERR = new Map<string, string>()
export const lastSnapError = (deviceId: string): string | null => SNAP_ERR.get(deviceId) ?? null
/** Raison courte et lisible d'une capture refusée (« 429 rate_limited », « 503 device_offline »…). Pure. */
export function snapErrorLabel(status: unknown, detail: unknown): string {
  const d = typeof detail === 'string' ? detail : ''
  const code = d.match(/"code"\s*:\s*"([\w.-]{2,40})"/)?.[1] ?? d.match(/\b(rate_limited|device_offline|kernel_timeout|forbidden|unauthorized|upstream_unavailable)\b/i)?.[1]
  const st = typeof status === 'number' && status ? String(status) : d.match(/\b([45]\d\d)\b/)?.[1] ?? ''
  return [st, code?.toLowerCase()].filter(Boolean).join(' ') || (d ? d.slice(0, 60) : 'sans réponse')
}

export async function snapshot(key: string, deviceId: string): Promise<string | null> {
  if (STOPPED.has(deviceId)) return null
  await slot()
  try {
    if (IS_WEB) {
      const j = await irtProxy('snapshot', key, { deviceId })
      if (j.ok && j.dataUrl) { SNAP_ERR.delete(deviceId); return j.dataUrl }
      SNAP_ERR.set(deviceId, snapErrorLabel(j.status, j.error))
      return null
    }
    const res = await fetch(`${BASE}/devices/${encodeURIComponent(deviceId)}/snapshot`, { headers: { Authorization: `Bearer ${key}` } })
    if (!res.ok) { SNAP_ERR.set(deviceId, snapErrorLabel(res.status, await res.text().catch(() => ''))); return null }
    const buf = await res.arrayBuffer()
    let bin = ''; const bytes = new Uint8Array(buf)
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    SNAP_ERR.delete(deviceId)
    return `data:image/jpeg;base64,${btoa(bin)}`
  } catch { SNAP_ERR.set(deviceId, 'réseau'); return null }
}

// Arrêt IMMÉDIAT d'un lancement : les iPhones arrêtés ne reçoivent plus aucune action / capture / envoi (chaque appel
// échoue tout de suite), donc l'automatisation en cours se termine en quelques secondes au lieu de finir son étape.
const STOPPED = new Set<string>()
export function stopDevices(ids: string[]) { for (const id of ids) STOPPED.add(id) }
export function releaseDevices(ids: string[]) { for (const id of ids) STOPPED.delete(id) }
export const deviceStopped = (id: string) => STOPPED.has(id)

// Envoie UNE action (tap/texte/swipe…).
export async function sendAction(key: string, deviceId: string, action: IrtAction): Promise<boolean> {
  if (STOPPED.has(deviceId)) return false
  await slot()
  try {
    if (IS_WEB) { const j = await irtProxy('action', key, { deviceId, body: action }); return !!j.ok }
    const res = await fetch(`${BASE}/devices/${encodeURIComponent(deviceId)}/actions`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    })
    return res.ok
  } catch { return false }
}

// Action avec réponse (device_ip → { ip }, clipboard_get…). null = action refusée / iPhone injoignable.
export async function actionResult(key: string, deviceId: string, action: IrtAction): Promise<Record<string, unknown> | null> {
  if (STOPPED.has(deviceId)) return null
  await slot()
  try {
    if (IS_WEB) { const j = await irtProxy('action', key, { deviceId, body: action }); return j.ok ? (j.data ?? {}) : null }
    const res = await fetch(`${BASE}/devices/${encodeURIComponent(deviceId)}/actions`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(action),
    })
    return res.ok ? await res.json().catch(() => ({})) as Record<string, unknown> : null
  } catch { return null }
}
/** IP publique actuelle de l'iPhone (action native `device_ip`), null si illisible. */
export async function deviceIp(key: string, deviceId: string): Promise<string | null> {
  const r = await actionResult(key, deviceId, { type: 'device_ip' })
  if (!r) return null
  const v = r.ip ?? r.device_ip ?? r.address ?? Object.values(r).find(x => typeof x === 'string' && /^[\d.:a-f]+$/i.test(x as string))
  return typeof v === 'string' && v ? v : null
}

// ── Automations iRemoTech (list_accounts, account_status, warm_up) ──────────────────────────────────────
export type IrtJobStatus = 'queued' | 'dispatched' | 'completed' | 'failed' | 'needs_review' | 'expired'
export interface IrtJob {
  job_id: string; type: 'warm_up' | 'account_status' | 'list_accounts'; device: string; account: string | null
  status: IrtJobStatus; created_at: string; dispatched_at: string | null; finished_at: string | null; duration_ms: number | null
  result: Record<string, any> | null; failure: Record<string, any> | null
}
export type IrtAutomation = { type: 'list_accounts' } | { type: 'account_status'; account: string; rotate_ip?: boolean } | { type: 'warm_up'; account: string; session_duration_s: number }
async function irtCall(key: string, op: string, payload: Record<string, unknown>, method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ ok: boolean; status?: number; data?: any; retryAfter?: number | null }> {
  try {
    if (IS_WEB) return await irtProxy(op, key, payload)
    const r = await fetch(`${BASE}/${path}`, { method, headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
    let data: any = null; try { data = await r.json() } catch { /* vide */ }
    return { ok: r.ok, status: r.status, data, retryAfter: Number(r.headers.get('retry-after')) || null }
  } catch (e) { return { ok: false, data: { detail: e instanceof Error ? e.message : String(e) } } }
}
/** Lance une automation iRemoTech sur un iPhone. Erreur lisible si refusée (jetons, compte inconnu, déjà en cours…). */
export async function launchAutomation(key: string, deviceId: string, a: IrtAutomation): Promise<{ ok: boolean; job?: IrtJob; error?: string; code?: string; retryAfter?: number | null }> {
  const r = await irtCall(key, 'automation', { deviceId, body: a }, 'POST', `devices/${encodeURIComponent(deviceId)}/automations`, a)
  if (r.ok && r.data?.job_id) return { ok: true, job: r.data as IrtJob }
  // « this automation ran too recently on this device or account » (429) : délai minimum entre deux lancements
  const tooSoon = r.status === 429 || /too recently|rate.?limit/i.test(String(r.data?.detail ?? r.data?.code ?? ''))
  const retryAfter = r.retryAfter ?? (Number(r.data?.retry_after) || null)
  if (tooSoon) return { ok: false, code: 'too_recent', retryAfter, error: `lancé trop récemment sur cet iPhone${retryAfter ? ` (réessayer dans ${retryAfter < 120 ? `${retryAfter} s` : `${Math.ceil(retryAfter / 60)} min`})` : ''}` }
  const code = String(r.data?.code ?? r.status ?? '')
  const msg = code === 'insufficient_tokens' ? 'solde de jetons iRemoTech insuffisant pour ce warm-up'
    : code === 'account_not_found' ? 'compte inconnu d’iRemoTech sur cet iPhone (ajoute-le dans le tableau de bord iRemoTech)'
    : code === 'automation_pending' ? 'déjà en cours sur ce compte / cet iPhone'
    : code === 'forbidden' ? 'clé iRemoTech sans le droit « automations » (crée une nouvelle clé dans le tableau de bord)'
    : String(r.data?.detail ?? r.data?.error ?? `erreur ${r.status ?? ''}`)
  return { ok: false, error: msg, code }
}
/** Jobs lancés par l'API sur un iPhone (plus récents d'abord). N'utilise pas le téléphone. */
export async function listJobs(key: string, deviceId: string, limit = 50): Promise<IrtJob[]> {
  const r = await irtCall(key, 'jobs', { deviceId, limit }, 'GET', `devices/${encodeURIComponent(deviceId)}/automations?limit=${limit}`)
  return r.ok && Array.isArray(r.data?.jobs) ? r.data.jobs as IrtJob[] : []
}
export async function getJob(key: string, jobId: string): Promise<IrtJob | null> {
  const r = await irtCall(key, 'job', { jobId }, 'GET', `automations/${encodeURIComponent(jobId)}`)
  return r.ok && r.data?.job_id ? r.data as IrtJob : null
}

/** Scan des comptes (list_accounts) d'UN iPhone, ATTENDU jusqu'à la fin : lancé puis relu toutes les 4 s
 *  (≤ `maxMs`, 4 min par défaut). Résultat : le job terminé (completed / failed…), ou null si non lancé / trop long. */
export async function scanAccountsAndWait(key: string, deviceId: string, opts?: { maxMs?: number; onLaunched?: (j: IrtJob) => void }): Promise<{ job: IrtJob | null; error?: string; recent?: boolean }> {
  let r = await launchAutomation(key, deviceId, { type: 'list_accounts' })
  // scanné trop récemment : attente courte (≤ 90 s) puis 2e essai ; sinon l'iPhone vient d'être lu → « déjà à jour »
  if (!r.ok && r.code === 'too_recent') {
    if (r.retryAfter && r.retryAfter <= 90) { await new Promise(res => setTimeout(res, (r.retryAfter! + 2) * 1000)); r = await launchAutomation(key, deviceId, { type: 'list_accounts' }) }
    if (!r.ok && r.code === 'too_recent') return { job: null, recent: true, error: r.error }
  }
  if (!r.ok || !r.job) return { job: null, error: r.error }
  opts?.onLaunched?.(r.job)
  const end = Date.now() + (opts?.maxMs ?? 240_000)
  let last: IrtJob = r.job
  while (Date.now() < end) {
    await new Promise(res => setTimeout(res, 4000))
    const j = await getJob(key, r.job.job_id)
    if (j) last = j
    if (j && !['queued', 'dispatched'].includes(j.status)) return { job: j }
  }
  return { job: last, error: 'scan trop long (toujours en cours chez iRemoTech)' }
}
/** Statut Instagram (account_status) d'UN compte, ATTENDU jusqu'à la fin : lancé puis relu toutes les 8 s (≤ `maxMs`,
 *  8 min par défaut). iRemoTech pilote l'iPhone lui-même : ScaleFlow ne doit RIEN lui envoyer pendant ce temps (une
 *  capture ou une action interrompt le job, repoussé de 5 à 7 min, abandonné à la 3e fois). `recent` = iRemoTech refuse
 *  une lecture si rapprochée (la précédente reste valable) ; `busy` = pas fini à temps (iPhone utilisé) ; le job
 *  continue alors chez iRemoTech et son résultat arrivera dans l'historique. */
export async function accountStatusAndWait(key: string, deviceId: string, account: string, opts?: { maxMs?: number; pollMs?: number; shouldStop?: () => boolean }): Promise<{ job: IrtJob | null; error?: string; code?: string; recent?: boolean; retryAfter?: number | null; busy?: boolean; stopped?: boolean }> {
  const a: IrtAutomation = { type: 'account_status', account }
  const wait = (ms: number) => new Promise(res => setTimeout(res, ms))
  const pendingJob = (j: IrtJob) => j.status === 'queued' || j.status === 'dispatched'
  let r = await launchAutomation(key, deviceId, a)
  // limite de débit courte (≤ 60 s) ou service indisponible : un 2e essai, pas plus (le lancement n'est pas idempotent)
  const shortLimit = !r.ok && r.code === 'too_recent' && !!r.retryAfter && r.retryAfter <= 60
  if (shortLimit || (!r.ok && /^(503|upstream_unavailable)$/.test(r.code ?? ''))) {
    await wait(((shortLimit ? r.retryAfter! : 10) + 2) * 1000)
    r = await launchAutomation(key, deviceId, a)
  }
  // refus 429 : limite du compte (2 lectures / 30 min) OU de l'agence (50 comptes / heure) — l'appelant tranche (irtStatusGate)
  if (!r.ok && r.code === 'too_recent') return { job: null, recent: true, error: r.error, code: r.code, retryAfter: r.retryAfter ?? null }
  let job = r.ok ? r.job ?? null : null
  // « déjà en cours » : la lecture lancée juste avant (1er essai parti malgré l'erreur, autre ScaleFlow) est suivie
  if (!r.ok && r.code === 'automation_pending') {
    job = (await listJobs(key, deviceId, 50)).find(j => j.type === 'account_status' && (j.account ?? '').toLowerCase() === account.toLowerCase() && pendingJob(j)) ?? null
    if (!job) return { job: null, error: 'déjà en cours, lancé depuis le tableau de bord iRemoTech', code: r.code }
  }
  if (!job) return { job: null, error: r.error, code: r.code }
  const end = Date.now() + (opts?.maxMs ?? 480_000)
  let last: IrtJob = job
  while (Date.now() < end) {
    if (opts?.shouldStop?.()) return { job: last, stopped: true }
    await wait(opts?.pollMs ?? 8000)
    const j = await getJob(key, job.job_id)
    if (j) last = j
    if (j && !pendingJob(j)) return { job: j }
  }
  return { job: last, busy: true, error: 'pas fini à temps (iPhone utilisé pendant la lecture ?)' }
}
/** File d'attente des scans de comptes PAR iPhone : jamais deux scans en même temps sur le MÊME iPhone, mais les
 *  iPhones différents scannent en parallèle (demande du propriétaire : un par un, c'était trop long). Le bouton
 *  « Tout scanner », le scan automatique 12 h et « Détecter » passent tous par ici. */
const scanChains = new Map<string, Promise<unknown>>()
export function queueAccountScan<T>(task: () => Promise<T>, deviceId = ''): Promise<T> {
  const run = (scanChains.get(deviceId) ?? Promise.resolve()).then(task, task)
  scanChains.set(deviceId, run.catch(() => undefined))
  return run
}

// Raison du dernier envoi de média raté par iPhone (affichée dans le journal au lieu d'un « refusé » sans détail)
const UPLOAD_ERR = new Map<string, string>()
export const lastUploadError = (deviceId: string) => UPLOAD_ERR.get(deviceId) ?? null
// Upload d'un média (URL signée Supabase) → octets bruts sur l'iPhone.
export async function uploadMedia(key: string, deviceId: string, mediaUrl: string, filename = 'video.mp4'): Promise<boolean> {
  if (STOPPED.has(deviceId)) return false
  try {
    // un 2e essai si le 1er échoue (iRemoTech saturé, coupure) : au pire la vidéo est 2 fois dans la pellicule, la plus
    // récente est prise de toute façon
    UPLOAD_ERR.delete(deviceId)
    // 3 essais espacés (4 s puis 10 s) : iRemoTech saturé avec plusieurs iPhones en même temps
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise(r => setTimeout(r, attempt === 1 ? 4000 : 10000))
      if (STOPPED.has(deviceId)) return false
      if (IS_WEB) {
        const j = await irtProxy('media', key, { deviceId, mediaUrl, filename }) as { ok?: boolean; error?: string; status?: number }
        if (j.ok) return true
        UPLOAD_ERR.set(deviceId, String(j.error ?? (j.status ? `erreur ${j.status}` : 'refusé')))
        if (/fetch média 4\d\d/.test(String(j.error ?? ''))) return false   // fichier absent du stockage : inutile de réessayer
        continue
      }
      const dl = await fetch(mediaUrl)
      if (!dl.ok) { UPLOAD_ERR.set(deviceId, `fetch média ${dl.status}`); if (dl.status >= 400 && dl.status < 500) return false; continue }
      const bytes = await dl.arrayBuffer()
      // flux recommandé : ticket d'envoi puis envoi direct ; ancien POST /media en secours
      let ok = false
      try {
        const tk = await fetch(`${BASE}/devices/${encodeURIComponent(deviceId)}/media/ticket`, { method: 'POST', headers: { Authorization: `Bearer ${key}` } })
        const tj = tk.ok ? await tk.json() as { upload_url?: string; ticket?: string } : null
        if (tj?.upload_url && tj.ticket) {
          const r = await fetch(`${tj.upload_url}${tj.upload_url.includes('?') ? '&' : '?'}filename=${encodeURIComponent(filename)}`, { method: 'POST', headers: { Authorization: `Bearer ${tj.ticket}`, 'Content-Type': 'application/octet-stream' }, body: bytes })
          ok = r.ok
        }
      } catch { /* secours ci-dessous */ }
      if (!ok) {
        const res = await fetch(`${BASE}/devices/${encodeURIComponent(deviceId)}/media?filename=${encodeURIComponent(filename)}`, {
          method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/octet-stream' },
          body: bytes,
        })
        ok = res.ok
        if (!ok) UPLOAD_ERR.set(deviceId, `iRemoTech ${res.status}`)
      }
      if (ok) return true
    }
    return false
  } catch (e) { UPLOAD_ERR.set(deviceId, e instanceof Error ? e.message : String(e)); return false }
}

// Flux vidéo temps réel (WebSocket, frames JPEG Blob).
export function openLiveStream(key: string, deviceId: string, h: { onOpen?: () => void; onFrame: (b: Blob) => void; onClose?: (why: string) => void }, fps = 8): () => void {
  let ws: WebSocket | null = null
  let closed = false, fired = false
  const fireClose = (why: string) => { if (closed || fired) return; fired = true; h.onClose?.(why) }
  try {
    ws = new WebSocket(`${WS_BASE}/devices/${encodeURIComponent(deviceId)}/stream?token=${encodeURIComponent(key)}&fps=${fps}`)
    ws.binaryType = 'blob'
    ws.onopen = () => { if (!closed) h.onOpen?.() }
    ws.onmessage = (ev) => { if (!closed && ev.data instanceof Blob) h.onFrame(ev.data) }
    ws.onerror = () => fireClose('error')
    ws.onclose = (ev) => fireClose(`close ${ev.code}`)
  } catch (e) { fireClose(String(e)) }
  return () => { closed = true; try { ws?.close() } catch { /* noop */ } }
}

// ── Comptes + notes par appareil (partagés dans l'agence via Supabase) ────────
export interface IrtAccount { ig_base?: string; ig_modified?: string; password?: string; a2f?: string }
export interface IrtDeviceMeta { notes: string; accounts: IrtAccount[] }
function metaScope(orgId: string | null, userId: string) { return orgId ? { scope_id: orgId, is_org: true } : { scope_id: userId, is_org: false } }
export async function loadDeviceMeta(orgId: string | null, userId: string, deviceId: string): Promise<IrtDeviceMeta> {
  const { scope_id } = metaScope(orgId, userId)
  try {
    const { data } = await supabase.from('iremotech_device_meta').select('notes, accounts').eq('scope_id', scope_id).eq('device_id', deviceId).maybeSingle()
    return { notes: data?.notes ?? '', accounts: (data?.accounts as IrtAccount[] | null) ?? [] }
  } catch { return { notes: '', accounts: [] } }
}
export async function saveDeviceMeta(orgId: string | null, userId: string, deviceId: string, meta: IrtDeviceMeta): Promise<{ ok: boolean; error?: string }> {
  const { scope_id, is_org } = metaScope(orgId, userId)
  const { error } = await supabase.from('iremotech_device_meta').upsert(
    { scope_id, is_org, device_id: deviceId, notes: meta.notes, accounts: meta.accounts, updated_at: new Date().toISOString() },
    { onConflict: 'scope_id,device_id' },
  )
  return error ? { ok: false, error: error.message } : { ok: true }
}

// ── Séquences (macros de posting) ─────────────────────────────────────────────
// Une étape = un délai + une action, OU une étape "upload" (envoyer la vidéo), OU
// une étape texte marquée captionVar (remplacée par la légende choisie au rejeu).
export interface SeqStep { delay: number; action?: IrtAction; upload?: boolean; captionVar?: boolean }
export interface IrtSequence { id?: string; name: string; steps: SeqStep[] }
function seqScope(orgId: string | null, userId: string) { return orgId ? { scope_id: orgId, is_org: true } : { scope_id: userId, is_org: false } }
export async function loadSequences(orgId: string | null, userId: string): Promise<IrtSequence[]> {
  const { scope_id } = seqScope(orgId, userId)
  try {
    const { data } = await supabase.from('iremotech_sequences').select('id, name, steps').eq('scope_id', scope_id).order('created_at', { ascending: false })
    return (data ?? []).map(r => ({ id: r.id as string, name: r.name as string, steps: (r.steps as SeqStep[]) ?? [] }))
  } catch { return [] }
}
export async function saveSequence(orgId: string | null, userId: string, name: string, steps: SeqStep[]): Promise<{ ok: boolean; error?: string }> {
  const { scope_id, is_org } = seqScope(orgId, userId)
  const { error } = await supabase.from('iremotech_sequences').insert({ scope_id, is_org, name, steps })
  return error ? { ok: false, error: error.message } : { ok: true }
}
export async function deleteSequence(id: string): Promise<void> {
  try { await supabase.from('iremotech_sequences').delete().eq('id', id) } catch { /* noop */ }
}

// Rejoue une séquence sur un ou plusieurs iPhones, avec la vidéo + légende choisies.
export async function replaySequence(
  key: string, deviceIds: string[], steps: SeqStep[],
  vars: { videoUrl?: string; videoName?: string; caption?: string },
  hooks?: { onStep?: (i: number, total: number) => void; log?: (m: string) => void; shouldStop?: () => boolean },
): Promise<void> {
  const sleep = (ms: number) => new Promise(r => setTimeout(r, Math.min(Math.max(ms, 0), 20000)))
  for (let i = 0; i < steps.length; i++) {
    if (hooks?.shouldStop?.()) return
    const s = steps[i]
    await sleep(s.delay)
    hooks?.onStep?.(i, steps.length)
    for (const dev of deviceIds) {
      if (s.upload) {
        if (vars.videoUrl) { hooks?.log?.(`⬆ upload vidéo → ${dev}`); await uploadMedia(key, dev, vars.videoUrl, vars.videoName || 'video.mp4') }
      } else if (s.action) {
        const a: IrtAction = (s.action.type === 'text' && s.captionVar && vars.caption != null) ? { type: 'text', text: vars.caption } : s.action
        await sendAction(key, dev, a)
      }
    }
  }
}

// Hook : clé + statut. Dormant (key=null) tant que rien n'est configuré.
export interface IrtState { key: string | null; loading: boolean; reload: () => void }
export function useIremotech(user: User, org: OrgState): IrtState {
  const { currentOrg } = org
  const [state, setState] = useState<{ key: string | null; loading: boolean }>({ key: null, loading: true })
  const [n, setN] = useState(0)
  useEffect(() => {
    let cancelled = false
    setState(s => ({ ...s, loading: true }))
    loadIremotechKey(user, org).then(key => { if (!cancelled) setState({ key, loading: false }) })
    return () => { cancelled = true }
  }, [currentOrg?.id, user.id, n])
  return { ...state, reload: () => setN(x => x + 1) }
}
