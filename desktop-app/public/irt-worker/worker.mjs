// ScaleFlow · programme SERVEUR iRemoTech (PC éteint).
// Installé par install.sh (même dossier). Il prend les sessions en attente (table irt_server_runs), ouvre le moteur de
// ScaleFlow (page irt-worker.html du site, toujours la dernière version) dans un navigateur sans écran, fait tourner
// chaque iPhone et écrit le journal ligne par ligne (irt_server_logs). Les appels iRemoTech partent directement d'ici.
//
// Variables (fichier /etc/sf-irt-worker.env) :
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (Supabase › Project Settings › API)
//   SF_ORIGIN   site ScaleFlow (défaut https://scaleflow.company)
//   MAX_RUNS    sessions en même temps (défaut 4) — jamais deux sessions sur le même iPhone
// Windows : install.ps1 écrit ces variables dans worker.env (même dossier que ce programme).
import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { hostname, homedir, cpus, totalmem, freemem, platform } from 'node:os'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Windows (install.ps1) : pas de systemd → variables lues dans worker.env, à côté du programme (lignes NOM=valeur)
try {
  const envFile = process.env.SF_ENV_FILE || join(fileURLToPath(new URL('.', import.meta.url)), 'worker.env')
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2]
  }
} catch { /* Linux : variables fournies par le service systemd */ }

const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_ || !KEY) { console.error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquants (voir /etc/sf-irt-worker.env)'); process.exit(1) }
const ORIGIN = (process.env.SF_ORIGIN || 'https://scaleflow.company').replace(/\/$/, '')
const MAX_RUNS = Math.max(1, Number(process.env.MAX_RUNS) || 4)
const WORKER_ID = process.env.WORKER_ID || hostname()
const IRT = 'https://api.iremotech.com/v1'
const VERSION = '25'
const db = createClient(URL_, KEY, { auth: { persistSession: false } })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const now = () => new Date().toISOString()
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

// ── Navigateur partagé (profil gardé : mémos du moteur, ex. clavier iOS déjà réglé) ─────────────────────────
let ctx = null
async function browser() {
  if (ctx) return ctx
  ctx = await chromium.launchPersistentContext(process.env.SF_PROFILE_DIR || join(homedir(), '.sf-irt-worker', 'profile'), { headless: true })
  ctx.on('close', () => { ctx = null })
  return ctx
}

// Relais iRemoTech : la page appelle /api/iremotech (comme le site) → on répond ici, en direct (plus rapide).
async function irtRelay(route) {
  let q = {}
  try { q = JSON.parse(route.request().postData() || '{}') } catch { /* corps vide */ }
  const H = { Authorization: `Bearer ${q.apiKey}` }
  const dev = encodeURIComponent(q.deviceId || '')
  let out
  try {
    if (q.op === 'devices') { const r = await fetch(`${IRT}/devices`, { headers: H }); out = { ok: r.ok, status: r.status, data: await r.json().catch(() => null) } }
    else if (q.op === 'usage') { const r = await fetch(`${IRT}/usage`, { headers: H }); out = { ok: r.ok, status: r.status, data: await r.json().catch(() => null) } }
    else if (q.op === 'snapshot') {
      const r = await fetch(`${IRT}/devices/${dev}/snapshot`, { headers: H })
      out = r.ok ? { ok: true, dataUrl: 'data:image/jpeg;base64,' + Buffer.from(await r.arrayBuffer()).toString('base64') } : { ok: false, status: r.status, error: `snapshot ${r.status} — ${(await r.text().catch(() => '')).slice(0, 200)}` }
    }
    else if (q.op === 'action') { const r = await fetch(`${IRT}/devices/${dev}/actions`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify(q.body || {}) }); out = { ok: r.ok, status: r.status, data: await r.json().catch(() => null) } }
    else if (q.op === 'automation') { const r = await fetch(`${IRT}/devices/${dev}/automations`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify(q.body || {}) }); out = { ok: r.ok, status: r.status, retryAfter: Number(r.headers.get('retry-after')) || null, data: await r.json().catch(() => null) } }
    else if (q.op === 'jobs') { const r = await fetch(`${IRT}/devices/${dev}/automations?limit=${q.limit || 50}`, { headers: H }); out = { ok: r.ok, status: r.status, data: await r.json().catch(() => null) } }
    else if (q.op === 'job') { const r = await fetch(`${IRT}/automations/${encodeURIComponent(q.jobId)}`, { headers: H }); out = { ok: r.ok, status: r.status, data: await r.json().catch(() => null) } }
    else if (q.op === 'media') {
      // deux sources : fileData (base64 — photo générée par le moteur) ou mediaUrl (lien signé de la Banque)
      let bytes = null
      if (typeof q.fileData === 'string' && q.fileData) bytes = Buffer.from(q.fileData, 'base64')
      else {
        const src = await fetch(q.mediaUrl)
        if (!src.ok) out = { ok: false, error: `fetch média ${src.status}` }
        else bytes = Buffer.from(await src.arrayBuffer())
      }
      if (bytes) {
        const name = encodeURIComponent(q.filename || 'video.mp4')
        // flux recommandé par iRemoTech : ticket d'envoi (300 Mo) puis envoi direct ; ancien POST /media en secours
        let r = null
        try {
          const tk = await fetch(`${IRT}/devices/${dev}/media/ticket`, { method: 'POST', headers: H })
          const tj = tk.ok ? await tk.json().catch(() => null) : null
          if (tj?.upload_url && tj?.ticket && (!tj.max_bytes || bytes.length <= tj.max_bytes))
            r = await fetch(`${tj.upload_url}${tj.upload_url.includes('?') ? '&' : '?'}filename=${name}`, { method: 'POST', headers: { Authorization: `Bearer ${tj.ticket}`, 'Content-Type': 'application/octet-stream' }, body: bytes })
        } catch { r = null }
        if (!r || !r.ok) r = await fetch(`${IRT}/devices/${dev}/media?filename=${name}`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/octet-stream' }, body: bytes })
        out = { ok: r.ok, status: r.status, data: await r.json().catch(() => null) }
      }
    }
    // stats Instagram / auteurs de Reels : relais du site (la clé du fournisseur de stats reste sur le site, jamais ici)
    else if (q.op === 'stats' || q.op === 'owners') {
      const r = await fetch(`${ORIGIN}/api/iremotech`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) })
      out = await r.json().catch(() => ({ ok: false, error: `relais du site ${r.status}` }))
    }
    else out = { ok: false, error: `op ${q.op} non gérée sur le serveur` }
  } catch (e) { out = { ok: false, error: String(e) } }
  await route.fulfill({ contentType: 'application/json', body: JSON.stringify(out) })
}

// ── Une session ───────────────────────────────────────────────────────────────────────────────────────────
const active = new Map() // runId → true
// ── Média de remplacement (journal du 01/12/2026, LINAGER7 : « kenz 127 · v1 · copie 2 » introuvable → post sauté) ──
// Le fichier prévu a disparu de la Banque (supprimé, ou publié et purgé par une autre session) : on prend un autre média
// du MÊME dossier, jamais publié (used_count 0), du même type (vidéo / photo ; Story : copies spoofées seulement), absent
// des sessions en cours ou programmées de l'espace et pas déjà pris par une session de ce serveur, et dont le fichier
// répond vraiment. null = rien de sûr → la tâche est sautée comme avant.
const VID_RE = /\.(mp4|mov|m4v|webm)(\?|$)/i, IMG_RE = /\.(jpe?g|png|webp|heic)(\?|$)/i
const subTaken = new Set()
async function substituteMedia(run, v, kind, avoid) {
  if (!v || !v.id) return null
  const scoped = q => run.org_id ? q.eq('org_id', run.org_id) : q.eq('user_id', run.user_id).is('org_id', null)
  const planIds = (plan) => (plan?.phones ?? []).flatMap(p => (p.jobs ?? []).flatMap(j => (j.vids ?? []).map(x => x.id)))
  // dossier : SEULEMENT celui du média disparu (ligne encore là, même à la corbeille). Ligne effacée → rien de sûr :
  // tâche sautée. Avant, on prenait le dossier d'un AUTRE média de la session — avec un preset « un dossier par groupe »
  // (une session = plusieurs dossiers), une vidéo d'un autre dossier / d'une autre modèle pouvait partir (11/12/2026)
  const { data: own } = await db.from('content_bank').select('folder').eq('id', v.id).maybeSingle()
  if (!own) return null
  const folder = own.folder ?? null
  const taken = new Set([v.id, ...(avoid ?? []), ...planIds(run.plan)])
  const { data: active } = await scoped(db.from('irt_server_runs').select('plan')).in('status', ['queued', 'running', 'scheduled'])
  for (const r of active ?? []) for (const id of planIds(r.plan)) taken.add(id)
  let q = scoped(db.from('content_bank').select('id,title,storage_path,file_url,used_count')).is('deleted_at', null).limit(500)
  q = folder == null ? q.is('folder', null) : q.eq('folder', folder)
  const { data: rows } = await q
  const wantVid = VID_RE.test(v.storage_path ?? v.file_url ?? v.filename ?? '')
  const base = t => String(t ?? '').split(' · ')[0].trim().toLowerCase()
  const cands = (rows ?? []).filter(r => !taken.has(r.id) && !subTaken.has(r.id) && !(Number(r.used_count) > 0)
    && !String(r.title ?? '').startsWith('__sf_')
    && (wantVid ? VID_RE : IMG_RE).test(r.storage_path ?? r.file_url ?? '')
    && (kind !== 'story' || / · copie \d+/i.test(r.title ?? '')))
  for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]] }
  cands.sort((a, b) => Number(base(a.title) === base(v.title)) - Number(base(b.title) === base(v.title)))   // autre vidéo d'origine d'abord
  for (const r of cands.slice(0, 6)) {
    subTaken.add(r.id)
    let url = r.file_url ?? null
    if (r.storage_path) { const { data } = await db.storage.from('content').createSignedUrl(r.storage_path, 3600); url = data?.signedUrl ?? null }
    if (!url) continue
    const alive = await fetch(url, { headers: { Range: 'bytes=0-0' } }).then(x => { try { x.body?.cancel?.() } catch { /* rien */ } return x.ok }, () => false)
    if (!alive) continue
    const ext = ((r.storage_path ?? r.file_url ?? '').toLowerCase().split(/[?#]/)[0].split('.').pop() || '').replace(/[^a-z0-9]/g, '')
    const good = ['mp4', 'mov', 'jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext) ? ext : (wantVid ? 'mp4' : 'jpg')
    const title = r.title || 'media'
    return { id: r.id, title, filename: `${title}.${good}`, storage_path: r.storage_path ?? null, file_url: r.file_url ?? null }
  }
  return null
}

async function apiKeyFor(run) {
  const read = async (table, col, val) => {
    const { data } = await db.from(table).select('iremotech_config').eq(col, val).maybeSingle()
    return data?.iremotech_config?.api_key ?? null
  }
  return (run.org_id ? await read('org_config', 'org_id', run.org_id) : null) ?? await read('app_config', 'user_id', run.user_id)
}

async function runSession(run) {
  active.set(run.id, true)
  const buf = []
  let done = 0, ok = 0, cancel = false
  let total = (run.plan?.phones ?? []).reduce((n, p) => n + (p.jobs?.length ?? 0), 0)
  const kind = run.plan?.kind || 'reel'
  // résultats compte par compte → page Résultats de ScaleFlow (table post_runs, une ligne par session)
  const results = []
  let resultsId = null, resultsSaved = 0
  // résultats par tâche gardés dans la session elle-même (page Serveur : détail par compte, relance des ratés)
  const taskResults = []
  // posts ignorés (compte prévu introuvable sur l'iPhone) : `total` baisse, on garde le nombre PRÉVU et la liste des
  // comptes pour que la page Serveur le dise (« 250 prévus, 165 faits, 85 ignorés ») au lieu d'un « 165/165 » muet
  const planned = total
  const skipped = new Map()
  const prog = () => ({ total, done, ok, planned, skipped: [...skipped.values()].slice(0, 200), results: taskResults.slice(-400) })
  const saveResults = async () => {
    if (results.length === resultsSaved) return
    const n = results.length
    const row = { ok_count: results.filter(e => e.ok).length, err_count: results.filter(e => !e.ok).length, total: n, details: results.slice() }
    try {
      if (resultsId) await db.from('post_runs').update(row).eq('id', resultsId)
      else {
        // `post_runs.type` a une contrainte dans certaines bases : « irt_<action> » refusé → repli « posting » / « story »
        const base = { user_id: run.user_id, org_id: run.org_id, ...row }
        let r = await db.from('post_runs').insert({ ...base, type: `irt_${kind}` }).select('id').single()
        if (r.error) r = await db.from('post_runs').insert({ ...base, type: kind === 'story' ? 'story' : 'posting' }).select('id').single()
        resultsId = r.data?.id ?? null
      }
      if (resultsId) resultsSaved = n
    } catch { /* réessayé au prochain passage */ }
  }
  // réglages partagés de l'équipe (ligne __sf_team__) : Story CTA publiée / vidéos d'origine déjà publiées par un compte
  let teamChain = Promise.resolve()
  const teamPatch = patch => {
    teamChain = teamChain.then(async () => {
      const scope_id = run.org_id ?? run.user_id
      const { data } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_team__').maybeSingle()
      const t = data?.accounts && typeof data.accounts === 'object' && !Array.isArray(data.accounts) ? { ...data.accounts } : {}
      if (patch?.story) t.lastStory = { ...(t.lastStory || {}), [patch.story]: Date.now() }
      if (patch?.posted?.key) { const cur = (t.posted || {})[patch.posted.key] || []; t.posted = { ...(t.posted || {}), [patch.posted.key]: [...new Set([...cur, ...(patch.posted.bases || [])])].slice(-200) } }
      await db.from('iremotech_device_meta').upsert({ scope_id, is_org: !!run.org_id, device_id: '__sf_team__', accounts: t, updated_at: now() }, { onConflict: 'scope_id,device_id' })
    }).catch(() => undefined)
  }
  // stats Instagram : pour chaque compte la lecture la plus récente gagne (jamais d'écrasement), 600 comptes au plus
  const statsPatch = batch => {
    if (!batch || typeof batch !== 'object') return
    teamChain = teamChain.then(async () => {
      const scope_id = run.org_id ?? run.user_id
      const { data } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_igstats__').maybeSingle()
      const st = data?.accounts && typeof data.accounts === 'object' && !Array.isArray(data.accounts) ? { ...data.accounts } : {}
      for (const [k, v] of Object.entries(batch)) {
        if (!v || typeof v !== 'object' || !v.at) continue
        if (!st[k] || !(Date.parse(st[k].at) > Date.parse(v.at))) st[k] = v
      }
      const kept = Object.fromEntries(Object.entries(st).sort((a, b) => Date.parse(a[1]?.at ?? 0) - Date.parse(b[1]?.at ?? 0)).slice(-600))
      await db.from('iremotech_device_meta').upsert({ scope_id, is_org: !!run.org_id, device_id: '__sf_igstats__', accounts: kept, updated_at: now() }, { onConflict: 'scope_id,device_id' })
    }).catch(() => undefined)
  }
  // statuts Instagram (account_status) : ligne __sf_igstatus__, une entrée par compte { state, at }, la plus récente gagne
  const statusPatch = batch => {
    if (!batch || typeof batch !== 'object') return
    teamChain = teamChain.then(async () => {
      const scope_id = run.org_id ?? run.user_id
      const { data } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_igstatus__').maybeSingle()
      const st = data?.accounts && typeof data.accounts === 'object' && !Array.isArray(data.accounts) ? { ...data.accounts } : {}
      for (const [k, v] of Object.entries(batch)) {
        const u = String(k).replace(/^@/, '').toLowerCase()
        if (!/^[a-z0-9._]{1,30}$/.test(u) || !v || typeof v !== 'object' || !v.state || typeof v.state !== 'object' || !(Number(v.at) > 0)) continue
        if (!st[u] || !(Number(st[u].at) >= Number(v.at))) st[u] = { state: v.state, at: Number(v.at) }
      }
      const kept = Object.fromEntries(Object.entries(st).sort((a, b) => Number(a[1]?.at ?? 0) - Number(b[1]?.at ?? 0)).slice(-800))
      await db.from('iremotech_device_meta').upsert({ scope_id, is_org: !!run.org_id, device_id: '__sf_igstatus__', accounts: kept, updated_at: now() }, { onConflict: 'scope_id,device_id' })
    }).catch(() => undefined)
  }
  // comptes vus / manquants sur leur iPhone (ligne __sf_seen__) : seules les entrées de CET iPhone sont remplacées
  const seenPatch = (dev, entries) => {
    const d = String(dev || '')
    if (!d || d.startsWith('__sf_') || !entries || typeof entries !== 'object') return
    teamChain = teamChain.then(async () => {
      const scope_id = run.org_id ?? run.user_id
      const { data, error } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_seen__').maybeSingle()
      if (error) return
      const cur = data?.accounts && typeof data.accounts === 'object' && !Array.isArray(data.accounts) ? data.accounts : {}
      const nums = (m, keep) => Object.fromEntries(Object.entries(m && typeof m === 'object' && !Array.isArray(m) ? m : {}).filter(([k, v]) => keep(k) && Number(v) > 0).map(([k, v]) => [k, Number(v)]))
      const mine = k => k.startsWith(`${d}::`), others = k => !mine(k)
      const next = {
        seen: { ...nums(cur.seen, others), ...nums(entries.seen, mine) },
        miss: { ...nums(cur.miss, others), ...nums(entries.miss, mine) },
        read: { ...nums(cur.read, k => k !== d), ...nums(entries.read, k => k === d) },
      }
      await db.from('iremotech_device_meta').upsert({ scope_id, is_org: !!run.org_id, device_id: '__sf_seen__', accounts: next, updated_at: now() }, { onConflict: 'scope_id,device_id' })
    }).catch(() => undefined)
  }
  const flush = async () => {
    if (!buf.length) return
    const rows = buf.splice(0, buf.length).map(line => ({ run_id: run.id, line, at: now() }))
    const { error } = await db.from('irt_server_logs').insert(rows)
    if (error) log('journal non écrit :', error.message)
  }
  const flushTimer = setInterval(() => { void flush(); void saveResults() }, 2000)
  const beat = setInterval(async () => {
    const { data } = await db.from('irt_server_runs').update({ heartbeat_at: now(), progress: prog() }).eq('id', run.id).select('cancel_requested').maybeSingle()
    if (data?.cancel_requested) cancel = true
  }, 10000)
  let page = null
  let status = 'done', error = null
  try {
    const key = await apiKeyFor(run)
    if (!key) throw new Error('aucune clé iRemoTech enregistrée pour cet espace (ScaleFlow › iRemoTech › ⚙ Clé iRemoTech)')
    const c = await browser()
    page = await c.newPage()
    await page.route('**/api/iremotech', irtRelay)
    // Claude (cerveau des automatisations) : la page n'a pas de session → la clé secrète du projet sert de laissez-passer
    await page.route('**/api/claude', route => route.continue({ headers: { ...route.request().headers(), 'x-sf-worker-key': KEY } }))
    await page.exposeFunction('wlog', (_id, line) => { buf.push(String(line)) })
    await page.exposeFunction('wstop', async () => {
      if (cancel) return true
      const { data } = await db.from('irt_server_runs').select('cancel_requested').eq('id', run.id).maybeSingle()
      if (data?.cancel_requested) cancel = true
      return cancel
    })
    await page.exposeFunction('wmedia', async (_id, v) => {
      if (v.storage_path) { const { data } = await db.storage.from('content').createSignedUrl(v.storage_path, 3600); return data?.signedUrl ?? null }
      return v.file_url ?? null
    })
    await page.exposeFunction('wbump', async (_id, mediaId) => {
      const { data } = await db.from('content_bank').select('used_count').eq('id', mediaId).maybeSingle()
      await db.from('content_bank').update({ used_count: (data?.used_count ?? 0) + 1 }).eq('id', mediaId)
    })
    // fichier prévu disparu de la Banque → un autre média jamais publié du même dossier (voir substituteMedia)
    await page.exposeFunction('wsubst', async (_id, v, kind, avoid) => { try { return await substituteMedia(run, v, kind, avoid) } catch { return null } })
    await page.exposeFunction('wtick', (_id, good) => { done++; if (good) ok++ })
    await page.exposeFunction('wskip', (_id, phone, container) => {
      total = Math.max(done, total - 1)
      if (!container) return
      const k = `${phone || ''}::${container}`, e = skipped.get(k) ?? { p: String(phone || ''), n: String(container), c: 0 }
      e.c++; skipped.set(k, e)
    })
    await page.exposeFunction('wtrash', async (_id, mediaId) => { await db.from('content_bank').update({ deleted_at: now() }).eq('id', mediaId) })
    await page.exposeFunction('wrec', (_id, e) => { if (e && e.name) taskResults.push({ d: String(e.device || ''), p: String(e.phone || ''), n: String(e.name), ok: !!e.ok, ...(e.error ? { e: String(e.error).slice(0, 160) } : {}), ...(typeof e.job === 'number' ? { j: e.job } : {}), ...(e.tapped ? { t: true } : {}) }); if (e && e.name) results.push({ name: String(e.name), ok: !!e.ok, ...(e.error ? { error: String(e.error).slice(0, 200) } : {}), device: String(e.device || ''), phone: String(e.phone || ''), at: Date.now(), action: kind, ...(kind === 'reel' && run.plan?.opts?.trial ? { trial: true } : {}) }) })
    await page.exposeFunction('wteam', (_id, patch) => { teamPatch(patch) })
    // scan quotidien : comptes de l'iPhone (colonne containers) et stats Instagram (ligne __sf_igstats__, fusionnées)
    await page.exposeFunction('waccounts', async (_id, dev, list) => {
      if (!dev || !Array.isArray(list)) return
      const clean = [...new Set(list.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()))].slice(0, 60)
      if (!clean.length) return   // jamais une liste vidée par une lecture ratée
      await db.from('iremotech_device_meta').upsert({ scope_id: run.org_id ?? run.user_id, is_org: !!run.org_id, device_id: String(dev), containers: clean, updated_at: now() }, { onConflict: 'scope_id,device_id' })
    })
    // comptes plus détectés depuis 48 h (ligne __sf_seen__) : la page calcule (règles de ScaleFlow), le serveur lit et range
    await page.exposeFunction('wseenGet', async (_id, dev) => {
      const scope_id = run.org_id ?? run.user_id
      const [a, b] = await Promise.all([
        db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_seen__').maybeSingle(),
        db.from('iremotech_device_meta').select('containers').eq('scope_id', scope_id).eq('device_id', String(dev)).maybeSingle(),
      ])
      if (a.error || b.error) return null
      return { seen: a.data?.accounts ?? null, list: Array.isArray(b.data?.containers) ? b.data.containers.filter(x => typeof x === 'string') : [] }
    })
    await page.exposeFunction('wseenPut', (_id, dev, entries) => { seenPatch(dev, entries) })
    // setup : compte passé en professionnel par ScaleFlow → ligne __sf_pro__ ({ compte : heure }, la plus récente gagne)
    await page.exposeFunction('wpro', (_id, username) => {
      const u = String(username || '').replace(/^@/, '').toLowerCase()
      if (!/^[a-z0-9._]{1,30}$/.test(u)) return
      teamChain = teamChain.then(async () => {
        const scope_id = run.org_id ?? run.user_id
        const { data, error } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_pro__').maybeSingle()
        if (error) return
        const cur = data?.accounts && typeof data.accounts === 'object' && !Array.isArray(data.accounts) ? data.accounts : {}
        const next = Object.fromEntries(Object.entries({ ...cur, [u]: Date.now() }).filter(([, v]) => Number(v) > 0).sort((a, b) => Number(a[1]) - Number(b[1])).slice(-1500))
        await db.from('iremotech_device_meta').upsert({ scope_id, is_org: !!run.org_id, device_id: '__sf_pro__', accounts: next, updated_at: now() }, { onConflict: 'scope_id,device_id' })
      }).catch(() => undefined)
    })
    // setup : lien CTA mis en bio par ScaleFlow → ligne __sf_biolink__ ({ compte : { link, at } }, la plus récente gagne)
    await page.exposeFunction('wbiolink', (_id, username, link) => {
      const u = String(username || '').replace(/^@/, '').toLowerCase()
      const l = String(link || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
      if (!/^[a-z0-9._]{1,30}$/.test(u) || !/^[a-z0-9.-]+\.[a-z]{2,}\/\S{1,120}$/.test(l)) return
      teamChain = teamChain.then(async () => {
        const scope_id = run.org_id ?? run.user_id
        const { data, error } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_biolink__').maybeSingle()
        if (error) return
        const cur = data?.accounts && typeof data.accounts === 'object' && !Array.isArray(data.accounts) ? data.accounts : {}
        const next = Object.fromEntries(Object.entries({ ...cur, [u]: { link: l, at: Date.now() } }).filter(([, v]) => v && Number(v.at) > 0).sort((a, b) => Number(a[1].at) - Number(b[1].at)).slice(-1500))
        await db.from('iremotech_device_meta').upsert({ scope_id, is_org: !!run.org_id, device_id: '__sf_biolink__', accounts: next, updated_at: now() }, { onConflict: 'scope_id,device_id' })
      }).catch(() => undefined)
    })
    await page.exposeFunction('wstats', (_id, batch) => { statsPatch(batch) })
    await page.exposeFunction('wstatus', (_id, batch) => { statusPatch(batch) })
    await page.goto(`${ORIGIN}/irt-worker.html?v=${Date.now()}`, { waitUntil: 'load' })
    await page.waitForFunction(() => window.irtReady === true, null, { timeout: 120000 })
    const engine = await page.evaluate(() => window.irtVersion)
    const kinds = await page.evaluate(() => window.irtKinds || ['reel'])
    if (!kinds.includes(kind)) throw new Error(`le moteur ScaleFlow publié ne sait pas encore faire « ${kind} » sur le serveur`)
    buf.push(`▶ Session « ${kind} » sur le serveur ${WORKER_ID} · moteur ScaleFlow ${engine} · ${run.plan.phones.length} iPhone(s) · ${total} tâche(s)`)
    const runPhone = p => page.evaluate(([id, k, ph, o, kd]) => window.irtRunPhone(id, k, ph, o, kd), [run.id, key, p, run.plan.opts, kind])
    const pool = Math.min(16, Number(run.plan.opts?.pool) || 0)
    if (pool > 1) {
      // quelques iPhones à la fois (scan quotidien) : ni tous ensemble (limite de débit), ni un par un (trop long)
      const queue = [...run.plan.phones]
      await Promise.all(Array.from({ length: pool }, async () => { for (;;) { const p = queue.shift(); if (!p || cancel) return; await runPhone(p).catch(e => { buf.push(`[${p.name}] ❌ ${String(e).slice(0, 200)}`) }) } }))
    }
    else if (run.plan.opts?.parallel) await Promise.all(run.plan.phones.map(p => runPhone(p).catch(e => { buf.push(`[${p.name}] ❌ ${String(e).slice(0, 200)}`) })))
    else for (const p of run.plan.phones) { if (cancel) break; await runPhone(p).catch(e => { buf.push(`[${p.name}] ❌ ${String(e).slice(0, 200)}`) }) }
    if (cancel) status = 'cancelled'
    buf.push(cancel ? `⏹ Session arrêtée : ${ok}/${total} réussi(s)` : `🏁 Session terminée : ${ok}/${total} réussi(s)`)
  } catch (e) {
    status = 'failed'; error = e instanceof Error ? e.message : String(e)
    buf.push(`❌ Session interrompue : ${error}`)
  } finally {
    clearInterval(flushTimer); clearInterval(beat)
    await flush()
    await saveResults()
    await teamChain
    await db.from('irt_server_runs').update({ status, error, finished_at: now(), heartbeat_at: now(), progress: prog() }).eq('id', run.id)
    if (page) await page.close().catch(() => undefined)
    active.delete(run.id)
    log(`session ${run.id} : ${status} (${ok}/${total})`)
  }
}

// ── Boucle principale ─────────────────────────────────────────────────────────────────────────────────────
// Charge du serveur (processeur depuis le battement précédent, mémoire) : affichée dans ScaleFlow › iRemoTech › Serveur.
// Rangée en JSON dans la colonne `version` (aucun SQL à passer).
let cpuPrev = null
function load() {
  const t = cpus().reduce((a, c) => { const x = c.times; a.idle += x.idle; a.all += x.user + x.nice + x.sys + x.idle + x.irq; return a }, { idle: 0, all: 0 })
  const cpu = cpuPrev && t.all > cpuPrev.all ? Math.round(100 * (1 - (t.idle - cpuPrev.idle) / (t.all - cpuPrev.all))) : null
  cpuPrev = t
  return { v: VERSION, cpu, mem: Math.round(100 * (1 - freemem() / totalmem())), cores: cpus().length, ramGb: Math.round(totalmem() / 1073741824 * 10) / 10, max: MAX_RUNS, os: platform() }
}
async function heartbeat() {
  await db.from('irt_workers').upsert({ id: WORKER_ID, last_seen: now(), version: JSON.stringify(load()), active_runs: active.size }, { onConflict: 'id' })
}
// Sessions PROGRAMMÉES dont l'heure est passée → dans la file (l'heure est dans progress.runAt, format ISO UTC)
async function promoteScheduled() {
  await db.from('irt_server_runs').update({ status: 'queued' }).eq('status', 'scheduled').lte('progress->>runAt', now())
}
async function recoverStale() {
  // sessions « en cours » de CE serveur au démarrage = interrompues (redémarrage) ; ailleurs, plus de battement depuis 10 min.
  // JAMAIS relancées toutes seules : un post a pu partir (risque de double publication).
  const msg = 'Interrompue (serveur redémarré ou arrêté) : vérifie les comptes avant de relancer.'
  await db.from('irt_server_runs').update({ status: 'failed', error: msg, finished_at: now() }).eq('status', 'running').eq('worker_id', WORKER_ID)
  await db.from('irt_server_runs').update({ status: 'failed', error: msg, finished_at: now() }).eq('status', 'running').lt('heartbeat_at', new Date(Date.now() - 10 * 60_000).toISOString())
}

// ── Routines : lancements qui se répètent (lignes status = 'routine' ; recette dans plan, état dans progress) ────────────
// À l'heure prévue, la page moteur fabrique un plan neuf (vidéos jamais publiées, nouvelles descriptions) et il part dans
// la file comme une session normale. La prise est atomique (deux serveurs ne lancent jamais le même passage).
let routinePg = null, routineRow = null, firing = false
async function routinePage() {
  if (routinePg && !routinePg.isClosed()) return routinePg
  const c = await browser()
  const page = await c.newPage()
  await page.route('**/api/claude', route => route.continue({ headers: { ...route.request().headers(), 'x-sf-worker-key': KEY } }))
  const scoped = q => routineRow.org_id ? q.eq('org_id', routineRow.org_id) : q.eq('user_id', routineRow.user_id).is('org_id', null)
  await page.exposeFunction('wrbank', async folder => {
    const { data } = await scoped(db.from('content_bank').select('id,title,storage_path,file_url,used_count,notes,tags').eq('folder', folder).is('deleted_at', null)).limit(5000)
    return data ?? []
  })
  await page.exposeFunction('wrconts', async dev => {
    const { data } = await db.from('iremotech_device_meta').select('containers').eq('scope_id', routineRow.org_id ?? routineRow.user_id).eq('device_id', dev).maybeSingle()
    return Array.isArray(data?.containers) ? data.containers.filter(x => typeof x === 'string') : []
  })
  // dernières lectures des comptes de l'iPhone par iRemoTech (list_accounts) : la page moteur recale la liste enregistrée
  // dessus avant de fabriquer le plan (comptes partis retirés, nouveaux ajoutés), puis l'enregistre (wrsetconts)
  await page.exposeFunction('wrread', async dev => {
    const key = await apiKeyFor(routineRow)
    if (!key || !dev) return null
    const r = await fetch(`${IRT}/devices/${encodeURIComponent(String(dev))}/automations?limit=100`, { headers: { Authorization: `Bearer ${key}` } }).catch(() => null)
    const j = r && r.ok ? await r.json().catch(() => null) : null
    return Array.isArray(j?.jobs) ? j.jobs.filter(x => x && x.type === 'list_accounts') : null
  })
  // comptes vus / manquants à l'écran (ligne __sf_seen__) : le recalage n'annule pas une lecture à l'écran plus récente
  await page.exposeFunction('wrseen', async () => {
    const { data } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', routineRow.org_id ?? routineRow.user_id).eq('device_id', '__sf_seen__').maybeSingle()
    return data?.accounts ?? null
  })
  // stats Instagram partagées (12 derniers Reels de chaque compte) : « Trials des meilleures vidéos »
  await page.exposeFunction('wrigstats', async () => {
    const { data } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', routineRow.org_id ?? routineRow.user_id).eq('device_id', '__sf_igstats__').maybeSingle()
    return data?.accounts && typeof data.accounts === 'object' ? data.accounts : null
  })
  await page.exposeFunction('wrsetconts', async (dev, list) => {
    if (!dev || !Array.isArray(list)) return
    const clean = [...new Set(list.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()))].slice(0, 60)
    if (!clean.length) return   // jamais une liste vidée
    await db.from('iremotech_device_meta').upsert({ scope_id: routineRow.org_id ?? routineRow.user_id, is_org: !!routineRow.org_id, device_id: String(dev), containers: clean, updated_at: now() }, { onConflict: 'scope_id,device_id' })
  })
  await page.exposeFunction('wrteam', async () => {
    const { data } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', routineRow.org_id ?? routineRow.user_id).eq('device_id', '__sf_team__').maybeSingle()
    const t = data?.accounts && typeof data.accounts === 'object' ? data.accounts : {}
    // domaine des liens CTA automatiques (ligne à part « __sf_cta__ ») : chaque compte a le lien domaine/nomducompte
    const { data: cta } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', routineRow.org_id ?? routineRow.user_id).eq('device_id', '__sf_cta__').maybeSingle()
    const linkDomain = cta?.accounts && typeof cta.accounts === 'object' && typeof cta.accounts.domain === 'string' ? cta.accounts.domain : ''
    // domaines par marché (France, USA, Allemagne) + réglages d'équipe bruts : la page moteur y lit le marché de chaque
    // iPhone / compte pour donner à chacun le domaine de SON marché
    const linkDomains = cta?.accounts && typeof cta.accounts === 'object' && cta.accounts.domains && typeof cta.accounts.domains === 'object' ? cta.accounts.domains : {}
    return { posted: t.posted && typeof t.posted === 'object' ? t.posted : {}, links: t.links && typeof t.links === 'object' ? t.links : {}, jb: Array.isArray(t.jb) ? t.jb.filter(x => typeof x === 'string') : [], linkDomain, linkDomains, linkPhones: cta?.accounts && typeof cta.accounts === 'object' && cta.accounts.phones && typeof cta.accounts.phones === 'object' ? cta.accounts.phones : {}, linkGroups: cta?.accounts && typeof cta.accounts === 'object' && cta.accounts.groups && typeof cta.accounts.groups === 'object' ? cta.accounts.groups : {}, raw: t }
  })
  // tous les iPhones de l'espace (scan quotidien) : lus chez iRemoTech avec la clé de l'espace
  await page.exposeFunction('wrdevices', async () => {
    const key = await apiKeyFor(routineRow)
    if (!key) return []
    const r = await fetch(`${IRT}/devices`, { headers: { Authorization: `Bearer ${key}` } })
    const j = r.ok ? await r.json().catch(() => null) : null
    const list = Array.isArray(j) ? j : Array.isArray(j?.devices) ? j.devices : []
    return list.filter(d => d && d.public_id).map(d => ({ dev: String(d.public_id), name: String(d.custom_name || d.name || d.public_id) }))
  })
  await page.exposeFunction('wrbusy', async () => {
    // médias déjà dans une session en attente / programmée / en cours de l'espace : jamais donnés deux fois
    const { data } = await db.from('irt_server_runs').select('plan').eq('space', routineRow.space).in('status', ['queued', 'scheduled', 'running'])
    return (data ?? []).flatMap(r => (r.plan?.phones ?? []).flatMap(p => (p.jobs ?? []).flatMap(j => (j.vids ?? []).map(v => v.id))))
  })
  // winners repostés chaque jour (ligne __sf_reposts__) : la page moteur lit l'état, puis note les reposts qu'elle a prévus
  await page.exposeFunction('wrreposts', async () => {
    const { data } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', routineRow.org_id ?? routineRow.user_id).eq('device_id', '__sf_reposts__').maybeSingle()
    return data?.accounts ?? null
  })
  await page.exposeFunction('wrrepostMark', async list => {
    if (!Array.isArray(list) || !list.length) return
    const scope_id = routineRow.org_id ?? routineRow.user_id
    const { data, error } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_reposts__').maybeSingle()
    if (error || !data?.accounts || typeof data.accounts !== 'object') return
    const st = { ...data.accounts, winners: { ...(data.accounts.winners || {}) } }
    for (const e of list.slice(0, 500)) {
      const u = String(e?.user || '').toLowerCase(), w = st.winners[u]
      if (!w || !(Number(e.at) > 0) || typeof e.dev !== 'string') continue
      st.winners[u] = { ...w, reposts: [...(Array.isArray(w.reposts) ? w.reposts : []), { at: Number(e.at), dev: e.dev }].slice(-60), upd: Number(e.at) }
    }
    st.at = Date.now()
    await db.from('iremotech_device_meta').upsert({ scope_id, is_org: !!routineRow.org_id, device_id: '__sf_reposts__', accounts: st, updated_at: now() }, { onConflict: 'scope_id,device_id' })
  })
  // Story CTA réservée aux comptes éligibles (ligne __sf_storyok__ : réglage de l'espace + comptes éligibles à vie) :
  // la page moteur lit l'état, puis note les comptes qu'elle vient de trouver éligibles dans les stats
  await page.exposeFunction('wrstorygate', async () => {
    const { data } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', routineRow.org_id ?? routineRow.user_id).eq('device_id', '__sf_storyok__').maybeSingle()
    return data?.accounts ?? null
  })
  await page.exposeFunction('wrstoryok', async list => {
    if (!Array.isArray(list) || !list.length) return
    const scope_id = routineRow.org_id ?? routineRow.user_id
    const { data, error } = await db.from('iremotech_device_meta').select('accounts').eq('scope_id', scope_id).eq('device_id', '__sf_storyok__').maybeSingle()
    // sans la ligne (règle jamais réglée dans cet espace) : rien à noter
    if (error || !data?.accounts || typeof data.accounts !== 'object') return
    const st = { ...data.accounts, ok: { ...(data.accounts.ok || {}) } }
    let added = 0
    for (const e of list.slice(0, 1000)) {
      const u = String(e?.user || '').replace(/^@/, '').trim().toLowerCase()
      if (!u || st.ok[u] || !(Number(e.at) > 0)) continue
      st.ok[u] = { at: Number(e.at), views: Math.max(0, Math.round(Number(e.views) || 0)), ...(typeof e.code === 'string' && e.code ? { code: e.code } : {}) }
      added++
    }
    if (!added) return
    await db.from('iremotech_device_meta').upsert({ scope_id, is_org: !!routineRow.org_id, device_id: '__sf_storyok__', accounts: st, updated_at: now() }, { onConflict: 'scope_id,device_id' })
  })
  await page.goto(`${ORIGIN}/irt-worker.html?v=${Date.now()}`, { waitUntil: 'load' })
  await page.waitForFunction(() => window.irtReady === true, null, { timeout: 120000 })
  routinePg = page
  return page
}
let routinesAt = 0
async function fireRoutines() {
  if (firing || Date.now() - routinesAt < 20_000) return
  firing = true; routinesAt = Date.now()
  try {
    const { data } = await db.from('irt_server_runs').select('*').eq('status', 'routine')
    for (const r of data ?? []) {
      const st = r.progress || {}
      if (st.enabled === false || !r.plan?.routine) continue
      if (st.next && Date.parse(st.next) > Date.now()) continue
      const page = await routinePage()
      if (!(await page.evaluate(() => typeof window.irtBuildRoutine === 'function'))) continue   // moteur publié trop ancien
      const nx = await page.evaluate(([d, f]) => window.irtRoutineNext(d, f), [r.plan, Date.now()])
      const nextIso = nx ? new Date(nx).toISOString() : null
      const due = st.next || null
      // série terminée (« toutes les 3 h, 4 fois » : plus de passage à venir, aucun en attente) : rien à faire ni à écrire
      if (!nx && !due) continue
      // prise atomique : on avance « next » seulement si personne ne l'a déjà fait
      let q = db.from('irt_server_runs').update({ progress: { ...st, next: nextIso, ...(due ? { last: now() } : {}), lastError: null } }).eq('id', r.id).eq('status', 'routine')
      q = due ? q.eq('progress->>next', due) : q.is('progress->>next', null)
      const { data: got } = await q.select('id')
      if (!got?.length || !due) continue   // pas d'heure connue : seulement calculée, rien à lancer
      const setState = patch => db.from('irt_server_runs').update({ progress: { ...st, next: nextIso, last: now(), ...patch } }).eq('id', r.id).eq('status', 'routine')
      // serveur éteint à l'heure prévue : un passage en retard de plus de 3 h est sauté (pas de rafale au redémarrage)
      if (Date.now() - Date.parse(due) > 3 * 3600_000) { await setState({ lastError: 'passage sauté : le serveur était éteint à l’heure prévue' }); continue }
      try {
        routineRow = r
        const out = await page.evaluate(d => window.irtBuildRoutine(d), r.plan)
        const total = (out.plan.phones ?? []).reduce((n, p) => n + (p.jobs?.length ?? 0), 0)
        const { error } = await db.from('irt_server_runs').insert({
          org_id: r.org_id, user_id: r.user_id, kind: out.plan.kind, title: `🔁 ${out.title}`, devices: out.plan.phones.map(p => p.dev), plan: out.plan,
          created_by_name: r.created_by_name, status: 'queued', progress: { total, done: 0, ok: 0, routine: r.id },
        })
        if (error) throw new Error(error.message)
        await setState({ lastError: null, fired: (st.fired || 0) + 1 })
        log(`routine ${r.id} : session lancée (${out.title})`)
      } catch (e) {
        const msg = String(e instanceof Error ? e.message : e).replace(/^.*?Error: /, '').slice(0, 300)
        await setState({ lastError: msg })
        log(`routine ${r.id} : ${msg}`)
      }
    }
  } catch (e) { log('routines :', String(e)) } finally { firing = false }
}

log(`Serveur iRemoTech ScaleFlow ${WORKER_ID} · site ${ORIGIN} · ${MAX_RUNS} session(s) max`)
await recoverStale()
await heartbeat()
setInterval(() => void heartbeat().catch(() => undefined), 30_000)
// Mise à jour du programme : toutes les heures, si une nouvelle version est publiée ET qu'aucune session ne tourne,
// on s'arrête proprement → le service redémarre et télécharge la nouvelle version (ExecStartPre).
setInterval(async () => {
  if (active.size) return
  try {
    const remote = await (await fetch(`${ORIGIN}/irt-worker/worker.mjs?v=${Date.now()}`)).text()
    const mine = await readFile(fileURLToPath(import.meta.url), 'utf8')
    if (remote.includes('ScaleFlow · programme SERVEUR iRemoTech') && remote !== mine && !active.size) { log('nouvelle version publiée → redémarrage'); process.exit(0) }
  } catch { /* hors ligne : on garde la version actuelle */ }
}, 60 * 60_000)
for (;;) {
  try {
    await promoteScheduled().catch(() => undefined)
    void fireRoutines()
    if (active.size < MAX_RUNS) {
      const { data, error } = await db.rpc('irt_claim_run', { p_worker: WORKER_ID })
      if (error) log('file des sessions :', error.message)
      const run = Array.isArray(data) ? data[0] : data
      if (run?.id) { log(`session ${run.id} prise (${run.title ?? ''})`); void runSession(run); continue }
    }
  } catch (e) { log('boucle :', String(e)) }
  await sleep(5000)
}
