// Genjutsu (accès Blowsome) — moteur côté app. Pilote les comptes Higgsfield de l'équipe par le
// relais du générateur (/api/hf, servi à la même adresse que ScaleFlow ; son mot de passe est remis
// par la RPC sf_genjutsu_access aux seuls comptes Blowsome).
// Une génération = une vidéo source × une modèle (Element Higgsfield) :
//   lien → vidéo (ig_video) → import Higgsfield → generate_video (motion control) → suivi
//   → copie durable (video_garder) → dossier de la Banque de la modèle : X versions spoofées
//     (/api/v1/tools/spoof), ou la vidéo telle quelle si le spoof est coupé.
// La file est un singleton persisté (sf-gj-jobs) : quitter la page ne l'arrête pas, un rechargement
// reprend le suivi. Une génération déjà envoyée à Higgsfield n'est JAMAIS relancée automatiquement
// (coût double) : seulement par le bouton « Relancer ».
import { supabase } from './supabase'
import { IS_WEB } from './platform'
import { freshAccessToken } from './scaleflowLink'
import { saveOutputToBank } from './studioTools'
import { runFfmpeg } from './ffmpeg'
import { spoofSeedFor } from './spoofUnique'
import { reserveForTitle, reserveSpoofCopies, topCopyNumber } from './spoofSeq'
import { makeVideoNumbering, videoTitle } from './gjVideoNo'

export const GJ_ORIGIN = IS_WEB && typeof window !== 'undefined' && /^https?:/.test(window.location.origin) ? window.location.origin : 'https://scaleflow.company'
const RELAY = `${GJ_ORIGIN}/api/hf`
export const MAX_RUNNING = 8                    // Higgsfield : 8 Genjutsu à la fois par compte
export const TYPICAL_MS = 240_000               // durée habituelle d'une génération (barre d'avancement estimée)
const RUN_TIMEOUT_MS = 90 * 60_000
const JOBS_KEY = 'sf-gj-jobs', SRC_KEY = 'sf-gj-src', IMPORT_KEY = 'sf-gj-imports'

/* ── relais ── */
let password: string | null = null
export function setRelayPassword(p: string | null): void { password = p; if (p) pump() }
export const relayReady = () => !!password

class RelayError extends Error {
  status: number
  constructor(m: string, s: number) { super(m); this.status = s }
}
const errMsg = (e: unknown) => e instanceof Error ? e.message : String(e)
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

async function relay<T = Any>(body: Record<string, unknown>): Promise<T> {
  const long = /^(mcp|televerser|ig_video|video_garder)$/.test(String(body.a))
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), long ? 58_000 : 15_000)
  let r: Response
  try {
    r = await fetch(RELAY, {
      method: 'POST', signal: ctl.signal, body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(password ? { 'x-mot-de-passe': password } : {}) },
    })
  } catch {
    throw new RelayError(ctl.signal.aborted ? 'le relais Genjutsu n’a pas répondu à temps' : 'relais Genjutsu injoignable', 0)
  } finally { clearTimeout(timer) }
  const txt = await r.text()
  let j: Any
  try { j = JSON.parse(txt) } catch { throw new RelayError(`réponse illisible du relais (HTTP ${r.status})`, r.status) }
  if (!r.ok) {
    const m = j?.error?.message || `HTTP ${r.status}`
    throw new RelayError(/mot de passe refusé/i.test(m) ? 'mot de passe refusé : la clé du générateur enregistrée n’est pas la bonne' : m, r.status)
  }
  return j as T
}

/* ── MCP Higgsfield (le jeton du compte reste sur le serveur du relais) ── */
const sessions = new Map<string, string>()
const opening = new Map<string, Promise<void>>()
let rpcId = 0

async function rpc(account: string, method: string, params: unknown, withId = true): Promise<Any> {
  const msg: Record<string, unknown> = { jsonrpc: '2.0', method }
  if (params) msg.params = params
  if (withId) msg.id = ++rpcId
  const j = await relay<{ session?: string | null; rep?: Any }>({ a: 'mcp', compte: account, session: sessions.get(account) ?? null, rpc: msg })
  if (j.session) sessions.set(account, j.session)
  if (j.rep?.error) throw new Error(j.rep.error.message || JSON.stringify(j.rep.error))
  return j.rep?.result
}
function openSession(account: string): Promise<void> {
  if (sessions.has(account)) return Promise.resolve()
  let p = opening.get(account)
  if (!p) {
    p = (async () => {
      await rpc(account, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'scaleflow', version: '1' } })
      await rpc(account, 'notifications/initialized', null, false)
    })().finally(() => opening.delete(account))
    opening.set(account, p)
  }
  return p
}
async function tool<T = Any>(account: string, name: string, args: Record<string, unknown> = {}): Promise<T> {
  await openSession(account)
  let r: Any
  try { r = (await rpc(account, 'tools/call', { name, arguments: args })) ?? {} } catch (e) {
    // session ou jeton refusé : on rouvre une session et on rejoue une fois — jamais une création
    // qui a pu partir (seul un 401 garantit qu'elle n'a pas été prise en compte).
    const m = errMsg(e), st = e instanceof RelayError ? e.status : 0
    const sessionIssue = st === 401 || st === 404 || /HTTP (401|404)|Unauthorized|session/i.test(m)
    const creates = /^generate_/.test(name) || args.action === 'create'
    if (!sessionIssue || (creates && st !== 401 && !/HTTP 401/.test(m))) throw e
    sessions.delete(account)
    await openSession(account)
    r = (await rpc(account, 'tools/call', { name, arguments: args })) ?? {}
  }
  if (r.structuredContent != null) return r.structuredContent as T
  const txt = ((r.content ?? []) as Any[]).filter(x => x.type === 'text').map(x => x.text).join('\n')
  if (r.isError) throw new Error(txt.slice(0, 400))
  try { return JSON.parse(txt) as T } catch { return txt as unknown as T }
}

// Premier lien https d'un résultat (hors adresses de dépôt).
function urlIn(o: Any, depth = 0): string | null {
  if (!o || typeof o !== 'object' || depth > 6) return null
  for (const k of ['rawUrl', 'raw_url', 'result_url', 'video_url', 'url'])
    if (typeof o[k] === 'string' && /^https:\/\//.test(o[k]) && !/upload\.higgsfield/.test(o[k])) return o[k]
  for (const v of Object.values(o)) { const u = urlIn(v, depth + 1); if (u) return u }
  return null
}
// Raison lisible d'un refus / échec, cherchée dans la réponse brute.
function reasonIn(o: Any): string {
  const seen = new Set<unknown>(), found: string[] = []
  const walk = (x: Any, depth: number) => {
    if (!x || typeof x !== 'object' || depth > 7 || seen.has(x)) return
    seen.add(x)
    for (const [k, v] of Object.entries(x)) {
      if (typeof v === 'string' && v.trim() && v.length < 600 && /error|reason|message|detail|fail|moderation|nsfw|cause|explanation/i.test(k)
        && !/^(completed|failed|nsfw|error|queued)$/i.test(v.trim())) found.push(v.trim())
      else if (v && typeof v === 'object') walk(v, depth + 1)
    }
  }
  walk(o, 0)
  return [...new Set(found)].join(' — ').slice(0, 300)
}
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/* ── comptes, modèles, prompts ── */
export interface HfAccount { name: string; credits: number | null; plan: string }
export async function listAccounts(): Promise<{ cloud: boolean; accounts: HfAccount[] }> {
  const j = await relay<{ nuage?: boolean; comptes?: { nom: string; credits: number | null; plan: string | null }[] }>({ a: 'comptes' })
  return { cloud: !!j.nuage, accounts: (j.comptes ?? []).map(c => ({ name: c.nom, credits: c.credits == null ? null : Number(c.credits), plan: c.plan || '' })) }
}
// Connexion d'un compte Higgsfield (OAuth PKCE) : Higgsfield n'accepte comme adresse de retour
// qu'une adresse locale → la page de retour « ne charge pas » et on colle son adresse dans l'app.
// Le jeton est rangé dans la base de l'équipe par le relais : il ne revient jamais au navigateur.
interface PendingLogin { verifier: string; state: string; clientId: string; redirect: string; name: string; at: number }
const LOGIN_KEY = 'sf-gj-login'
const LOOPBACKS = ['http://127.0.0.1:33418/callback', 'http://localhost:33418/callback', 'http://127.0.0.1/callback', 'http://localhost/callback']
const b64url = (buf: ArrayBuffer | Uint8Array) => {
  let s = ''
  for (const o of new Uint8Array(buf)) s += String.fromCharCode(o)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export async function startAccountLogin(name: string): Promise<{ url: string; redirect: string }> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)))
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)))
  let d: { url?: string; client_id?: string } | null = null, redirect = ''
  for (const r of LOOPBACKS) {
    try { d = await relay({ a: 'depart', retour: r, state, challenge, client_id: null }); redirect = r; break } catch (e) {
      if (!/redirect/i.test(errMsg(e))) throw e
    }
  }
  if (!d?.url || !d.client_id) throw new Error('Higgsfield refuse la connexion d’une application extérieure pour le moment')
  const pending = readJson<PendingLogin[]>(LOGIN_KEY, []).filter(x => Date.now() - x.at < 20 * 60_000)
  pending.push({ verifier, state, clientId: d.client_id, redirect, name, at: Date.now() })
  writeJson(LOGIN_KEY, pending)
  return { url: d.url, redirect }
}
export async function finishAccountLogin(pasted: string): Promise<string> {
  let raw = String(pasted || '').trim().replace(/^[^hl1]*/i, '')
  if (!/^https?:\/\//i.test(raw)) raw = `http://${raw}`        // le navigateur copie parfois sans « http:// »
  let u: URL
  try { u = new URL(raw) } catch { throw new Error('ce n’est pas l’adresse de la page de retour') }
  const err = u.searchParams.get('error')
  if (err) throw new Error(`Higgsfield a refusé : ${u.searchParams.get('error_description') || err}`)
  const code = u.searchParams.get('code'), state = u.searchParams.get('state')
  if (!code) throw new Error('l’adresse collée ne contient pas de code (il faut celle de la page qui ne charge pas)')
  const pending = readJson<PendingLogin[]>(LOGIN_KEY, [])
  const p = pending.find(x => x.state === state)
  if (!p) throw new Error('cette adresse vient d’une autre tentative : relance « Ouvrir Higgsfield » une seule fois, puis colle la nouvelle adresse')
  const t = await relay<{ access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string }>({
    a: 'jeton', form: { grant_type: 'authorization_code', code, redirect_uri: p.redirect, client_id: p.clientId, code_verifier: p.verifier },
  })
  if (!t.access_token) throw new Error(t.error_description || t.error || 'jeton refusé')
  await relay({
    a: 'garder', nom: p.name, client_id: p.clientId, credits: null, plan: null,
    jeton: { access_token: t.access_token, refresh_token: t.refresh_token ?? null, expires_at: Math.floor(Date.now() / 1000) + (Number(t.expires_in) || 3600) },
  })
  writeJson(LOGIN_KEY, pending.filter(x => x.state !== state))
  sessions.delete(p.name)
  return p.name
}
export async function removeAccount(name: string): Promise<void> {
  await relay({ a: 'retirer', nom: name })
  sessions.delete(name)
}
// Le compte a perdu sa connexion (jeton révoqué) : il faut le reconnecter sous le même nom.
export const needsReconnect = (e: unknown) => /annulé la connexion|reconnecte|expirée|renouvellement refusé|compte non connecté|HTTP 401/i.test(errMsg(e))

export async function readCredits(account: string): Promise<number | null> {
  const b = await tool<Any>(account, 'balance', {})
  const n = b?.credits ?? b?.balance
  const credits = typeof n === 'number' ? n : null
  relay({ a: 'noter', nom: account, credits, plan: b?.subscription_plan_type || b?.plan || null }).catch(() => { /* simple mémo */ })
  return credits
}

export interface HfModel { id: string; name: string; photo: string | null; mediaId: string | null; ready: boolean; account?: string }
/** Modèles de CHAQUE compte, sans fusion ; `failed` = comptes illisibles (à reconnecter). */
export async function listEachAccount(accounts: string[]): Promise<{ lists: { account: string; models: HfModel[] }[]; failed: { account: string; error: unknown }[] }> {
  const failed: { account: string; error: unknown }[] = []
  type L = { account: string; models: HfModel[] }
  const all = await Promise.all(accounts.map(async (account): Promise<L | null> => {
    try { return { account, models: (await listModels(account)).map(m => ({ ...m, account })) } } catch (error) { failed.push({ account, error }); return null }
  }))
  return { lists: all.filter((l): l is L => !!l), failed }
}
/** Compte dont viennent les modèles (UN seul compte, jamais une fusion — demandes du propriétaire du 06/12/2026 : « tous
 *  les comptes ont les modèles en commun, prends le 1 par défaut, trop de bugs sinon », puis « pas les bonnes, j'avais
 *  supprimé Zoe et j'avais Kenza avec plusieurs photos » : le 1er de la liste du relais n'était pas le compte rangé).
 *  Ordre : compte choisi à la main (s'il répond) → compte qui porte le RANGEMENT de l'équipe (modèles rangées, masquées,
 *  utilisées dans les rendus, choisies : `weight(id)`) → compte nommé « Compte 1 » → 1er compte qui répond. Pure. */
export function pickRefAccount(lists: { account: string; models: { id: string }[] }[], weight: (id: string) => number, preferred?: string | null): { account: string; why: 'choice' | 'used' | 'first' } | null {
  if (!lists.length) return null
  if (preferred && lists.some(l => l.account === preferred)) return { account: preferred, why: 'choice' }
  const one = (a: string) => /^compte\s*0*1$/i.test(a.trim())
  const ordered = [...lists.filter(l => one(l.account)), ...lists.filter(l => !one(l.account))]
  let best: string | null = null, top = 0
  for (const l of ordered) { const sc = l.models.reduce((n, m) => n + weight(m.id), 0); if (sc > top) { top = sc; best = l.account } }
  return best ? { account: best, why: 'used' } : { account: ordered[0].account, why: 'first' }
}
/** Ligne du rangement partagé qui garde le compte des modèles choisi à la main (jamais l'id d'une modèle). */
export const REF_ACCOUNT_ROW = '__ref__'
export async function listModels(account: string): Promise<HfModel[]> {
  const all: Any[] = []
  let cursor: string | null = null
  for (let k = 0; k < 5; k++) {
    const r: Any = await tool<Any>(account, 'show_reference_elements', { action: 'list', size: 100, ...(cursor ? { cursor } : {}) })
    const items: Any[] = r?.items ?? []
    all.push(...items)
    cursor = r?.next_cursor ?? null
    if (!cursor || !items.length) break
  }
  return all.filter(e => e && e.id && e.status !== 'failed').map(e => {
    const m = (e.medias ?? [])[0]
    return { id: String(e.id), name: String(e.name ?? 'Modèle'), photo: m?.url ?? null, mediaId: m?.id ? String(m.id) : null, ready: e.status === 'completed' && !!m?.id }
  })
}

async function shrinkImage(b: Blob): Promise<Blob> {
  // Toujours ré-encodée en VRAI JPEG (≤ 2048 px, ≤ 2,5 Mo) : une photo d'iPhone (HEIC/PNG/WebP)
  // annoncée « image/jpeg » faisait refuser le dépôt chez Higgsfield (HTTP 403).
  try {
    const bmp = await createImageBitmap(b)
    let max = 2048, q = 0.9, out: Blob | null = null
    do {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
      const c = document.createElement('canvas')
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
      c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
      out = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', q))
      max = Math.round(max * 0.8); q = Math.max(0.7, q - 0.05)
    } while (out && out.size > 2.5e6 && max > 700)
    if (!out) throw new Error('photo illisible : enregistre-la en JPG puis réessaie')
    return out
  } catch (e) { if (e instanceof Error && /photo illisible/.test(e.message)) throw e; throw new Error('photo illisible (format non pris en charge) : enregistre-la en JPG puis réessaie') }
}
const toBase64 = (b: Blob) => new Promise<string>((ok, ko) => {
  const f = new FileReader()
  f.onload = () => ok(String(f.result).split(',')[1] ?? '')
  f.onerror = () => ko(new Error('photo illisible'))
  f.readAsDataURL(b)
})
// Supprimer une modèle : suppression de l'Element chez Higgsfield si le serveur l'accepte,
// sinon elle est masquée dans ScaleFlow (sur ce navigateur). Rend 'deleted' | 'hidden'.
const HIDDEN_KEY = 'sf-gj-hidden'
export const hiddenModels = (): string[] => readJson<string[]>(HIDDEN_KEY, [])
/** Modèles masquées par l'espace (rangement partagé) : recopiées ici pour que la liste les écarte. */
export const addHiddenModels = (ids: string[]) => writeJson(HIDDEN_KEY, [...new Set([...hiddenModels(), ...ids])])
export async function deleteModel(account: string, id: string): Promise<'deleted' | 'hidden'> {
  try {
    const r = await tool<Any>(account, 'show_reference_elements', { action: 'delete', id })
    if (!/error|unknown|invalid|not (allowed|supported)/i.test(JSON.stringify(r ?? ''))) return 'deleted'
  } catch { /* action non prise en charge → masquée */ }
  writeJson(HIDDEN_KEY, [...new Set([...hiddenModels(), id])])
  return 'hidden'
}

// Nouvelle modèle = un Element « character » Higgsfield (1 à 4 photos du visage).
export async function createModel(account: string, name: string, photos: Blob[]): Promise<void> {
  const medias: { id: string; url: string; type: string }[] = []
  for (const p of photos.slice(0, 4)) {
    const img = await shrinkImage(p)
    const r = await relay<{ media_id?: string; url?: string }>({
      a: 'televerser', compte: account, nom: 'element.jpg', type: 'image/jpeg', donnees: await toBase64(img),
    })
    if (!r.media_id || !r.url) throw new Error('Higgsfield n’a pas pris la photo')
    medias.push({ id: r.media_id, url: r.url, type: 'media_input' })
  }
  await tool(account, 'show_reference_elements', { action: 'create', category: 'character', name, medias })
}

// Prompts enregistrés par l'équipe dans le générateur (mêmes presets partout).
export async function readPromptPresets(): Promise<Record<string, string>> {
  try {
    const j = await relay<{ valeur?: string | null }>({ a: 'reglage_lire', cle: 'genjutsu_prompts' })
    const o = j.valeur ? JSON.parse(j.valeur) as Record<string, unknown> : {}
    const out: Record<string, string> = {}
    for (const [k, v] of Object.entries(o)) if (!k.startsWith('__') && typeof v === 'string' && v.trim()) out[k] = v
    return out
  } catch { return {} }
}

export interface PromptOpts { several: boolean; who: string; keepText: boolean; outfit: string; modelOutfit?: boolean }
export function buildPrompt(o: PromptOpts): string {
  const who = o.several && o.who.trim() ? `the woman ${o.who.trim()}` : 'the woman'
  return [
    'Same video as @Video 1: keep the exact same motion, camera movement, framing and timing.',
    `Replace ${who} with @Image 1, preserving her face and her exact hairstyle from @Image 1, no tattoos on any part of her body.${o.several ? ' Keep every other person exactly as in @Video 1.' : ''}`,
    o.keepText ? 'Keep the on-screen texts of @Video 1 exactly as they are.' : 'Remove the caption texts moving on screen.',
    o.modelOutfit ? 'She wears exactly the same outfit as in @Image 1 (not the outfit of @Video 1).' : o.outfit.trim() ? `She wears ${o.outfit.trim()}.` : 'Keep the same outfit as @Video 1.',
  ].join('\n')
}

// Duo (Genjutsu) : 2 filles, @Image 1 = celle de gauche, @Image 2 = celle de droite.
export function buildDuoPrompt(o: Omit<PromptOpts, 'several' | 'who'>): string {
  return [
    'Same video as @Video 1: keep the exact same motion, camera movement, framing and timing.',
    'Replace the woman on the left (at the start of the video) with @Image 1 and the woman on the right with @Image 2, preserving each face and exact hairstyle from her own image. Never swap or blend the two women, even when they move around each other. No tattoos on any part of their bodies. Keep every other person exactly as in @Video 1.',
    o.keepText ? 'Keep the on-screen texts of @Video 1 exactly as they are.' : 'Remove the caption texts moving on screen.',
    o.modelOutfit ? 'Each woman wears exactly the same outfit as in her own image (not the outfits of @Video 1).' : o.outfit.trim() ? `Both women wear ${o.outfit.trim()}.` : 'Keep the same outfits as @Video 1.',
  ].join('\n')
}

/* ── WAN 3.0 (Higgsfield) : même principe — photo de la modèle + vidéo de référence (15 s max) ── */
export type GjEngine = 'genjutsu' | 'wan'
export const ENGINE_LABEL: Record<GjEngine, string> = { genjutsu: 'Genjutsu', wan: 'WAN 3.0' }
export const WAN_MAX_S = 15
export const WAN_CUT_S = 14.8            // coupe automatique : un peu sous la limite (marge d'une image)

// Vidéo trop longue pour WAN 3.0 : on garde les 14,8 premières secondes (copie sans ré-encodage,
// ré-encodage en secours), déposée dans le stockage du relais. Une coupe par vidéo source (mémorisée).
const TRIM_KEY = 'sf-gj-trims'
let trimsCache: Record<string, string> | null = null
const trimsMap = () => (trimsCache ??= readJson<Record<string, string>>(TRIM_KEY, {}))
const trimming = new Map<string, Promise<string>>()
async function sourceBytes(url: string): Promise<Uint8Array> {
  try {
    const r = await fetch(url)
    if (r.ok) return new Uint8Array(await r.arrayBuffer())
  } catch { /* lien Instagram bloqué par le navigateur : copie par le relais */ }
  const kept = (await relay<{ url?: string }>({ a: 'video_garder', url })).url
  if (!kept) throw new Error('vidéo source illisible pour la coupe')
  const r = await fetch(kept)
  if (!r.ok) throw new Error(`vidéo source illisible pour la coupe (HTTP ${r.status})`)
  return new Uint8Array(await r.arrayBuffer())
}
export function trimForWan(url: string): Promise<string> {
  const known = trimsMap()[url]
  if (known) return Promise.resolve(known)
  let p = trimming.get(url)
  if (!p) {
    p = (async () => {
      const input = await sourceBytes(url)
      const base = ['-t', String(WAN_CUT_S), '-map', '0:v:0', '-map', '0:a:0?']
      let out: Uint8Array
      try { out = await runFfmpeg({ input, inputName: 'src.mp4', args: [...base, '-c', 'copy', '-avoid_negative_ts', 'make_zero', '-movflags', '+faststart'], outName: 'cut.mp4' }) }
      catch { out = await runFfmpeg({ input, inputName: 'src.mp4', args: [...base, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'], outName: 'cut.mp4' }) }
      if (!out.byteLength) throw new Error('coupe de la vidéo impossible')
      const cut = await uploadLocalVideo(new File([out as BlobPart], 'wan-15s.mp4', { type: 'video/mp4' }))
      const t = trimsMap(); t[url] = cut
      writeJson(TRIM_KEY, Object.fromEntries(Object.entries(t).slice(-200)))
      return cut
    })().finally(() => trimming.delete(url))
    trimming.set(url, p)
  }
  return p
}
export interface WanPromptOpts { duo: boolean; keepText: boolean; outfit: string; modelOutfit?: boolean }
const WAN_COMMON = (both: boolean) => [
  `Realism: the result must look like real smartphone footage, indistinguishable from the original video. Natural skin texture with visible pores, fine lines and subtle imperfections, no beauty filter, no airbrushed or plastic look. Realistic eyes with natural reflections and moisture, individual hair strands reacting naturally to movement and light.`,
  both
    ? 'Skin: bare, unmarked skin on all visible areas of both characters (face, neck, chest, arms, hands, back, legs). No tattoos. Remove any tattoo present in <<<video_1>>> and do not transfer any from <<<image_1>>> or <<<image_2>>>.'
    : 'Skin: bare, unmarked skin on all her visible areas (face, neck, chest, arms, hands, back, legs). No tattoos. Remove any tattoo present in <<<video_1>>> and do not transfer any from <<<image_1>>>.',
  both
    ? 'Integration: match the original video\'s lighting direction, shadows, color grading, white balance, sharpness, motion blur, grain and compression on both characters. Consistent skin tone across each character\'s face and body, natural contact with the environment and with each other. No morphing, no flickering, no identity drift.'
    : 'Integration: match the original video\'s lighting direction, shadows, color grading, white balance, sharpness, motion blur, grain and compression. Consistent skin tone across face and body, natural contact with the environment. No morphing, no flickering, no identity drift.',
]
export function buildWanPrompt(o: WanPromptOpts): string {
  const outfit = o.outfit.trim()
  const clean = o.keepText
    ? 'On-screen text: keep the captions and on-screen texts of <<<video_1>>> exactly as they are; remove only watermarks and logos.'
    : 'Clean frame: remove all captions, subtitles, on-screen text, watermarks, logos and stickers, and restore the underlying background.'
  // Solo : prompt par défaut de l'équipe (version du 01/12/2026), mot pour mot avec les réglages par défaut (textes gardés,
  // tenue de la vidéo). Les options « tenue » et « retirer les textes » ne changent que leur paragraphe.
  if (!o.duo) {
    const own = !!(o.modelOutfit || outfit)
    const clothing = o.modelOutfit
      ? 'CLOTHING:\nShe wears exactly the same outfit as in <<<image_1>>> (same garments, colors, cut, fabric and details), fitted naturally to her body, not the outfit of the original woman in <<<video_1>>>. Never add, remove or invent any other clothing.'
      : outfit
        ? `CLOTHING:\nShe wears ${outfit}, fitted naturally to her body from <<<image_1>>>, at every frame. Do not copy the original woman's clothing from <<<video_1>>> nor any clothing from <<<image_1>>>. Never add, remove or invent any other clothing.`
        : "CLOTHING:\nCopy the original woman's clothing exactly at every frame, including the identical outfit, fabric, fit and coverage, adapted naturally to the new body and medium-large bust. Never add, remove, invent or modify clothing or body coverage. Ignore all clothing from <<<image_1>>>."
    const captions = o.keepText
      ? 'Preserve every caption character for character, with identical typography, position and timing. Remove only watermarks and logos.'
      : 'Remove all captions, subtitles, on-screen text, watermarks, logos and stickers, and restore the underlying background.'
    return [
      'Perform a photorealistic, full-body character replacement in <<<video_1>>>.',
      'Replace ONLY the adult woman with the adult character from <<<image_1>>>, matching her exact facial identity, hair, skin tone, body shape, height and proportions, except for the breast size and shape specified below. This is a complete character replacement, not a face swap.\nShe has medium-large, full, naturally rounded breasts, regardless of the breast size or shape in either reference source. Keep their anatomy realistic and their size and shape consistent throughout the video.',
      `SOURCE PRIORITY:\n- IMAGE = character identity and physical anatomy${o.modelOutfit ? ', plus her outfit' : ''} ONLY, except for the medium-large, rounded breasts specified above.\n- VIDEO = everything else${outfit && !o.modelOutfit ? ' (except the outfit)' : ''}, reproduced frame by frame.`,
      "STRICT VIDEO FIDELITY:\nPreserve the original woman's exact poses, movements, gestures, hand positions, facial expressions, blinks, lip sync, head rotations, body orientation, motion speed and timing.",
      'Match every camera angle precisely. Front remains front, profile remains profile, back remains back. Never reveal a face when the original shows only the back.',
      clothing,
      'UNCHANGED ELEMENTS:\nPreserve all other people, background, objects, camera movement, framing, lighting, shadows, colors, original audio and timing.',
      captions,
      'VISUAL QUALITY:\nAuthentic smartphone footage, natural skin pores, realistic anatomy, seamless lighting, original grain and color grading. No added tattoos.',
      `ABSOLUTE CONSTRAINT:\nChange ONLY the woman's physical identity${own ? ' and her outfit' : ''}, including the medium-large, naturally rounded breasts specified above. Preserve everything else exactly as recorded. No reinterpretation, no invented details, no temporal inconsistencies.`,
    ].join('\n\n')
  }
  return [
    'Video edit of <<<video_1>>>.',
    `Reference roles (strict):\n- <<<image_1>>> defines the full body of the woman on the left: face, hair, body shape, body proportions, height, build, curves and skin tone.\n- <<<image_2>>> defines the full body of the woman on the right: face, hair, body shape, body proportions, height, build, curves and skin tone.\n- <<<video_1>>> defines ${o.modelOutfit || outfit ? 'everything else' : 'the outfits and everything else'}: ${o.modelOutfit || outfit ? '' : 'clothing, accessories, '}poses, movements, interactions, background, other people, camera motion, framing, lighting and timing.`,
    'Subject replacement: this is a full-body replacement of two adult women, not a face swap. Modify only these two characters; anyone else in the video remains completely unchanged.\n- Woman on the left (at the start of the video): replace her entirely with the character from <<<image_1>>>.\n- Woman on the right (at the start of the video): replace her entirely with the character from <<<image_2>>>.\nEach identity and body stays locked to its own reference in every frame and from every angle, even if the two women change positions later in the video. Never swap, mix or blend the two characters, even when they cross, overlap or move around each other.',
    o.modelOutfit ? 'Outfits: each woman wears exactly the same outfit as in her own reference image, not the outfits of <<<video_1>>>.'
      : outfit ? `Outfits: both women wear ${outfit}, fitted naturally to each new body. Do not copy the original clothing from <<<video_1>>> nor any clothing from <<<image_1>>> or <<<image_2>>>.`
      : 'Outfits: each woman wears exactly the same outfit as the original woman she replaces in <<<video_1>>> (same garments, colors, cut, fabric and details), refitted naturally to her new body. Do not copy any clothing from <<<image_1>>> or <<<image_2>>>.',
    'Motion: each new body performs exactly the same pose, movements, gestures, interactions and timing as the original woman she replaces. Retain each character\'s original head movements, facial expressions, eye blinks, micro-expressions and lip sync.',
    'Viewing angle: follow the original orientation of each head and body in every frame. When a character is seen from behind, show her hair and her body from behind, matching her own reference. Never turn a character toward the camera, never reveal or invent a face when it is not visible in <<<video_1>>>. In profile or three-quarter views, show only the parts of the face visible in the original.',
    'Preservation: keep everything else identical to <<<video_1>>>: background, other people, camera motion, framing, lighting and timing.',
    ...WAN_COMMON(true), clean, 'Audio: keep the original audio track.',
  ].join('\n\n')
}

// Identifiant du modèle WAN 3.0 chez Higgsfield : lu dans la description de generate_video
// (tools/list) — repli « wan3_0 » (celui de l'adresse higgsfield.ai/ai/video?model=wan3_0).
export function pickWanId(schemaText: string): string {
  const ids = [...new Set(schemaText.match(/\bwan[_-]?3(?:[._-]\d+)?[a-z0-9_-]*/gi) ?? [])]
  return ids.find(x => /^wan3_0$/i.test(x)) ?? ids.find(x => !/[-_](t2v|text)/i.test(x)) ?? 'wan3_0'
}
const wanIds = new Map<string, Promise<string>>()
function wanModelId(account: string): Promise<string> {
  let p = wanIds.get(account)
  if (!p) {
    p = (async () => {
      try { await openSession(account); return pickWanId(JSON.stringify(await rpc(account, 'tools/list', {}) ?? {})) } catch { return 'wan3_0' }
    })()
    wanIds.set(account, p)
  }
  return p
}

// Durée (s) d'une vidéo par son adresse (métadonnées seulement).
export function videoSeconds(url: string): Promise<number> {
  return new Promise(ok => {
    const v = document.createElement('video')
    const done = (d: number) => { v.removeAttribute('src'); v.load(); ok(d) }
    const t = setTimeout(() => done(0), 20_000)
    v.preload = 'metadata'; v.muted = true
    v.onloadedmetadata = () => { clearTimeout(t); done(Number.isFinite(v.duration) ? v.duration : 0) }
    v.onerror = () => { clearTimeout(t); done(0) }
    v.src = url
  })
}

/* ── crédits : coût réel de chaque génération (solde avant / après), et estimation apprise ── */
const COST_KEY = 'sf-gj-cost'
type CostStats = Record<string, { n: number; total: number; secs: number }>   // clé « moteur|résolution »
const costKey = (engine: GjEngine, res: string, duo = false) => `${engine}|${res}${duo ? '|duo' : ''}`
function learnCost(engine: GjEngine, res: string, duo: boolean, credits: number, secs: number): void {
  const st = readJson<CostStats>(COST_KEY, {}), k = costKey(engine, res, duo)
  const c = st[k] ?? { n: 0, total: 0, secs: 0 }
  // les 20 dernières comptent (prix qui changent)
  const keep = Math.min(c.n, 19) / Math.max(1, c.n)
  st[k] = { n: Math.min(c.n, 19) + 1, total: c.total * keep + credits, secs: c.secs * keep + (secs || 0) }
  writeJson(COST_KEY, st)
}
// Crédits estimés pour UNE génération (null = pas encore de mesure). `secs` : durée de la vidéo si connue.
export function estimateCredits(engine: GjEngine, res: string, duo = false, secs?: number): number | null {
  const st = readJson<CostStats>(COST_KEY, {})
  const one = (e: GjEngine) => {
    const c = st[costKey(e, res, duo)] ?? st[costKey(e, res)]
    if (!c || !c.n) return null
    if (secs && c.secs > 0) return (c.total / c.secs) * secs
    return c.total / c.n
  }
  const v = one(engine) ?? (engine === 'wan' ? (() => { const g = one('genjutsu'); return g == null ? null : g * 0.65 })() : null)
  return v == null ? null : Math.round(v * 10) / 10
}
// Les créations d'un même compte passent une par une (solde lu avant/après = coût exact).
const createLocks = new Map<string, Promise<unknown>>()
function oneAtATime<T>(account: string, fn: () => Promise<T>): Promise<T> {
  const prev = createLocks.get(account) ?? Promise.resolve()
  const next = prev.catch(() => undefined).then(fn)
  createLocks.set(account, next.catch(() => undefined))
  return next
}

/* ── vidéos sources ── */
export interface SourceVideo { url: string; user: string | null }
const readJson = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d } catch { return d } }
const writeJson = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* plein ou bloqué */ } }

/** Lien TikTok → adresse propre (vidéo « /@compte/video/ID », photo, lien court vm. / vt. / « /t/… »), sinon null.
 *  Même règle que `tiktokUrl` d'api/tiktok.js (le serveur revérifie). Pure. */
export function tiktokLink(u: URL): string | null {
  if (!/^(?:(?:www|m|vm|vt)\.)?tiktok\.com$/i.test(u.hostname)) return null
  const host = u.hostname.toLowerCase().replace(/^tiktok\.com$/, 'www.tiktok.com'), p = u.pathname
  if (/^(?:www|m)\.tiktok\.com$/.test(host)) {
    const full = p.match(/^\/@([\w.-]+)\/(video|photo)\/(\d{5,25})\/?$/i)
    if (full) return `https://www.tiktok.com/@${full[1]}/${full[2].toLowerCase()}/${full[3]}`
    const t = p.match(/^\/t\/([\w-]{4,40})\/?$/i)
    if (t) return `https://www.tiktok.com/t/${t[1]}/`
    const v = p.match(/^\/v\/(\d{5,25})(?:\.html)?\/?$/i)
    return v ? `https://m.tiktok.com/v/${v[1]}.html` : null
  }
  const short = p.match(/^\/([\w-]{4,40})\/?$/)
  return short ? `https://${host}/${short[1]}/` : null
}

// Liens collés (un par ligne, ou mélangés à du texte) → liens uniques, Instagram et TikTok normalisés.
export function parseLinks(text: string): string[] {
  const out: string[] = []
  // « instagram.com/reel/… », « www.instagram.com/… », « instagr.am/… » ou « tiktok.com/@…/video/… » collés sans
  // « https:// » comptent aussi
  const found = text.match(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:instagram\.com|instagr\.am|tiktok\.com)\/[^\s<>"')]+|https?:\/\/[^\s<>"')]+/gi) ?? []
  for (const hit of found) {
    const raw = /^https?:\/\//i.test(hit) ? hit : `https://${hit}`
    let u: URL
    try { u = new URL(raw) } catch { continue }
    if (/(^|\.)instagr\.am$/i.test(u.hostname)) u = new URL(`https://www.instagram.com${u.pathname}`)
    let link = u.toString()
    if (/(^|\.)tiktok\.com$/i.test(u.hostname)) {
      const tt = tiktokLink(u)
      if (!tt) continue   // profil, page d'accueil… : pas une vidéo
      link = tt
    }
    if (/(^|\.)instagram\.com$/i.test(u.hostname)) {
      // lien de PARTAGE (« /share/XXXX », « /share/reel/XXXX ») : gardé tel quel, résolu au moment de prendre la vidéo —
      // testé AVANT « /reel/CODE », que « /share/reel/XXXX » contient aussi (son XXXX n'est pas le code du Reel)
      const share = u.pathname.match(/^\/share\/((?:(?:reel|reels|p|tv|v)\/)?[\w-]{4,80})\/?$/i)?.[1]
      const code = u.pathname.match(/\/(?:reel|reels|p|tv)\/([\w-]+)/i)?.[1]
      if (share) link = `https://www.instagram.com/share/${share}`
      else if (code) link = `https://www.instagram.com/reel/${code}/`
      else continue
    }
    if (!out.includes(link)) out.push(link)
  }
  return out
}
export const isInstagram = (link: string) => /^https:\/\/www\.instagram\.com\//.test(link)
/** Lien de PARTAGE Instagram (« instagram.com/share/… », demande du propriétaire du 03/12/2026) : une redirection vers
 *  le vrai Reel. Le navigateur ne peut pas la lire (CORS) → suivie par /api/ig-share, qui ne renvoie que le lien du Reel. */
export const isShareLink = (link: string) => /^https:\/\/www\.instagram\.com\/share\//.test(link)
const shareResolved = new Map<string, string>()
export async function resolveShareLink(link: string): Promise<string> {
  const hit = shareResolved.get(link)
  if (hit) return hit
  const token = await freshAccessToken()
  if (!token) throw new Error('session expirée : reconnecte-toi')
  type Res = { ok?: boolean; url?: string; error?: string }
  const j = await fetch(`${GJ_ORIGIN}/api/ig-share`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ url: link }) })
    .then(r => r.json() as Promise<Res>)
    .catch((): never => { throw new Error('lien de partage : serveur injoignable, réessaie') })
  if (!j?.ok || !j.url || !/^https:\/\/www\.instagram\.com\/reel\/[\w-]+\/$/.test(j.url)) throw new Error(`lien de partage non résolu : ${j?.error ?? 'réponse vide'}`)
  shareResolved.set(link, j.url)
  return j.url
}
/** Lien TikTok (vidéo ou lien court) — demande du propriétaire du 07/12/2026 : « le link en mode reel ». */
export const isTikTok = (link: string) => /^https:\/\/(?:www|m|vm|vt)\.tiktok\.com\//.test(link)
/** Vidéo TikTok : adresse directe donnée par /api/tiktok (service public, valable quelques heures), puis copie DURABLE
 *  par le relais (`video_garder`) — c'est elle que Higgsfield importe et que la carte affiche. */
async function resolveTikTokVideo(link: string): Promise<SourceVideo & { durable: boolean }> {
  const token = await freshAccessToken()
  if (!token) throw new Error('session expirée : reconnecte-toi')
  type Res = { ok?: boolean; url?: string; user?: string | null; error?: string }
  const j = await fetch(`${GJ_ORIGIN}/api/tiktok`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ url: link }) })
    .then(r => r.json() as Promise<Res>)
    .catch((): never => { throw new Error('TikTok : serveur injoignable, réessaie') })
  if (!j?.ok || !j.url) throw new Error(`TikTok : ${j?.error ?? 'vidéo introuvable'}`)
  let durable = ''
  try { durable = (await relay<{ url?: string }>({ a: 'video_garder', url: j.url })).url ?? '' } catch { /* l'adresse directe sert quelques heures */ }
  return { url: durable || j.url, user: j.user ?? null, durable: !!durable }
}
export const isDirectVideo = (link: string) => /^https:\/\/[^?#]+\.(mp4|mov|webm)(?:[?#]|$)/i.test(link)

// `short` = adresse qui expire vite (vidéo TikTok sans copie durable) : gardée 2 h au lieu de 7 jours
const srcCache: Record<string, SourceVideo & { at: number; short?: boolean }> = readJson(SRC_KEY, {})
const srcInflight = new Map<string, Promise<SourceVideo>>()
export function cachedSource(link: string): SourceVideo | null {
  const c = srcCache[link]
  return c && Date.now() - c.at < (c.short ? 2 * 3_600_000 : 7 * 86_400_000) ? c : null
}
export function resolveVideo(link: string): Promise<SourceVideo> {
  const hit = cachedSource(link)
  if (hit) return Promise.resolve(hit)
  let p = srcInflight.get(link)
  if (p) return p
  p = (async (): Promise<SourceVideo> => {
    let v: SourceVideo
    let short = false
    if (isTikTok(link)) {
      const t = await resolveTikTokVideo(link)
      v = { url: t.url, user: t.user }
      short = !t.durable
    } else if (isInstagram(link)) {
      // lien de partage → vrai lien du Reel d'abord (le relais ne connaît que « /reel/CODE »)
      const target = isShareLink(link) ? await resolveShareLink(link) : link
      let last: unknown = null, got: { url?: string; pseudo?: string | null } | null = null
      for (let k = 0; k < 3 && !got; k++) {
        try { got = await relay<{ url?: string; pseudo?: string | null }>({ a: 'ig_video', url: target }) } catch (e) {
          last = e
          if (/pas de vidéo|pas un lien|lien invalide|clé HikerAPI/i.test(errMsg(e))) break
          await sleep(2000 * (k + 1))
        }
      }
      if (!got?.url) throw last instanceof Error ? last : new Error('vidéo introuvable')
      v = { url: got.url, user: got.pseudo ?? null }
    } else if (isDirectVideo(link)) v = { url: link, user: null }
    else throw new Error('lien non pris en charge (reel Instagram, vidéo TikTok ou fichier .mp4)')
    srcCache[link] = { ...v, at: Date.now(), ...(short ? { short: true } : {}) }
    const keep = Object.entries(srcCache).sort((a, b) => b[1].at - a[1].at).slice(0, 300)
    writeJson(SRC_KEY, Object.fromEntries(keep))
    return v
  })().finally(() => srcInflight.delete(link))
  srcInflight.set(link, p)
  return p
}

// Vidéo du PC : déposée dans le stockage du relais (adresse signée, le navigateur envoie le fichier
// lui-même, sans limite de taille Vercel), puis utilisée comme une vidéo source.
export async function uploadLocalVideo(file: File): Promise<string> {
  const type = /^video\//.test(file.type) ? file.type : 'video/mp4'
  const d = await relay<{ depot?: string; url?: string }>({ a: 'video_depot', type })
  if (!d.depot || !d.url) throw new Error('dépôt de la vidéo refusé')
  const put = await fetch(d.depot, { method: 'PUT', headers: { 'content-type': type, 'x-upsert': 'false' }, body: file })
  if (!put.ok) throw new Error(`envoi refusé (HTTP ${put.status})`)
  srcCache[d.url] = { url: d.url, user: null, at: Date.now() }
  return d.url
}

// Références PARTAGÉES : les modèles viennent du premier compte. Pour lancer sur un autre compte,
// sa photo y est déposée une fois (puis réutilisée) — chaque compte n'a pas à avoir ses modèles.
const REF_KEY = 'sf-gj-refs'
const refs: Record<string, string> = readJson(REF_KEY, {})
const refInflight = new Map<string, Promise<string>>()
function refFor(account: string, model: GjModelRef): Promise<string> {
  if (!model.account || model.account === account) return Promise.resolve(model.mediaId)
  const key = `${account}|${model.id}`
  if (refs[key]) return Promise.resolve(refs[key])
  let p = refInflight.get(key)
  if (!p) {
    p = (async () => {
      if (!model.photo) throw new Error('photo de la modèle introuvable')
      const img = await relay<{ type?: string; donnees?: string }>({ a: 'image_proxy', url: model.photo })
      if (!img.donnees) throw new Error('photo de la modèle illisible')
      const up = await relay<{ media_id?: string }>({ a: 'televerser', compte: account, nom: 'reference.jpg', type: /png/.test(img.type ?? '') ? 'image/png' : 'image/jpeg', donnees: img.donnees })
      if (!up.media_id) throw new Error('Higgsfield n’a pas pris la photo de la modèle')
      refs[key] = up.media_id
      writeJson(REF_KEY, Object.fromEntries(Object.entries(refs).slice(-500)))
      return up.media_id
    })().finally(() => refInflight.delete(key))
    refInflight.set(key, p)
  }
  return p
}

// La même vidéo n'est importée qu'une fois par compte.
const imports: Record<string, string> = readJson(IMPORT_KEY, {})
const importing = new Map<string, Promise<string>>()     // même vidéo × plusieurs modèles : un seul import
function importVideo(account: string, url: string): Promise<string> {
  const key = `${account}|${url}`
  if (imports[key]) return Promise.resolve(imports[key])
  let p = importing.get(key)
  if (!p) {
    p = (async () => {
      const r = await tool<Any>(account, 'media_import_url', { url, type: 'video' })
      const id = r?.media_id || r?.id || r?.media?.id || JSON.stringify(r ?? '').match(UUID)?.[0]
      if (!id) throw new Error('Higgsfield n’a pas accepté la vidéo')
      imports[key] = String(id)
      writeJson(IMPORT_KEY, Object.fromEntries(Object.entries(imports).slice(-400)))
      return String(id)
    })().finally(() => importing.delete(key))
    importing.set(key, p)
  }
  return p
}

/* ── file des générations ── */
export type GjStatus = 'waiting' | 'preparing' | 'running' | 'saving' | 'spoofing' | 'done' | 'failed'
// count = 0 : pas de spoof, la vidéo est rangée telle quelle dans le dossier.
export interface SpoofPlan { count: number; device: string; gps: string; folder: string; orgId: string | null }
export interface GjModelRef { id: string; name: string; mediaId: string; photo: string | null; account?: string | null }   // account = compte d'où vient la référence
export interface GjJob {
  id: string
  account: string
  model: GjModelRef
  source: string
  sourceUrl?: string | null
  sourceUser?: string | null
  label?: string | null           // nom du fichier importé depuis le PC
  videoNo?: number | null         // numéro de la vidéo pour sa modèle (« Zoe 012 »)
  prompt: string
  res: string
  engine?: GjEngine               // absent = Genjutsu (anciennes générations)
  model2?: GjModelRef | null      // duo : la 2e fille (à droite)
  credits?: number | null         // crédits réellement utilisés (solde avant / après)
  seconds?: number | null         // durée de la vidéo source
  trimmedFrom?: number | null     // WAN : durée d'origine quand la vidéo a été coupée à 15 s
  status: GjStatus
  sent?: boolean                 // generate_video envoyé (même sans réponse) → jamais relancé tout seul
  hfJobId?: string | null
  error?: string | null
  filtered?: boolean
  resultUrl?: string | null
  spoof?: SpoofPlan | null
  spoofDone?: number
  spoofSeq?: number               // plus grand numéro de version spoofée déjà donné pour ce rendu (jamais repris)
  originalSaved?: boolean         // l'original est TOUJOURS gardé dans la Banque, en plus des versions spoofées
  originalId?: string | null      // ligne de la Banque de l'original (ses versions suivent son nom, même renommé)
  spoofFailed?: number
  spoofError?: string | null
  createdAt: number
  startedAt?: number | null
  doneAt?: number | null
  by?: string | null              // navigateur qui l'a lancé : lui SEUL le fait avancer (les autres le voient via le serveur)
  byName?: string | null          // qui l'a lancé (affiché aux collègues)
}
export const isActive = (s: GjStatus) => s === 'preparing' || s === 'running' || s === 'saving' || s === 'spoofing'

// Identifiant de CE navigateur : un rendu partagé dans l'agence n'est lancé / suivi / rangé que par celui qui l'a créé.
const CLIENT = (() => { try { let c = localStorage.getItem('sf-gj-client'); if (!c) { c = crypto.randomUUID(); localStorage.setItem('sf-gj-client', c) } return c } catch { return 'local' } })()
export const isMine = (j: GjJob) => !j.by || j.by === CLIENT
let myName: string | null = null

let jobs: GjJob[] = (() => {
  const l = readJson<GjJob[]>(JOBS_KEY, [])
  return Array.isArray(l) ? l.map(recoverAfterReload) : []
})()
// Après un rechargement : ce qui n'était pas encore parti repart, ce qui a peut-être été envoyé
// est signalé (à vérifier dans Higgsfield avant de relancer), le reste reprend son suivi.
function recoverAfterReload(j: GjJob): GjJob {
  if (!isMine(j)) return j
  if (j.status === 'preparing') return j.sent
    ? { ...j, status: 'failed', error: 'Lancement interrompu (page rechargée) : la vidéo est peut-être partie sur Higgsfield. Vérifie ton historique Higgsfield avant de relancer.' }
    : { ...j, status: 'waiting' }
  if (j.status === 'spoofing') return { ...j, status: 'done', spoofError: 'Spoof interrompu (page rechargée) : relance-le avec « Spoofer ».' }
  return j
}
const subs = new Set<() => void>()
/** Écrit la file en gardant TOUJOURS les rendus récents : si le stockage du navigateur est plein (vu le 24/11/2026,
 *  les 3 derniers rendus n'apparaissaient plus après un rechargement), on allège les anciens rendus terminés
 *  (prompt, erreur) puis on en garde de moins en moins — jamais l'inverse. true si enregistré. */
export function saveJobs(list: GjJob[], set: (k: string, v: string) => void = (k, v) => localStorage.setItem(k, v)): boolean {
  const lite = (j: GjJob, i: number): GjJob => i < 40 || isActive(j.status) || j.status === 'waiting' ? j : { ...j, prompt: '', error: j.error ? j.error.slice(0, 120) : j.error }
  for (const n of [500, 300, 150, 80, 40, 15]) {
    try { set(JOBS_KEY, JSON.stringify(list.slice(0, n).map(lite))); return true } catch { /* plein : on garde moins d'anciens */ }
  }
  return false
}
function persistJobs(): void {
  saveTimer = null
  if (!saveJobs(jobs)) {
    // toujours plein : on libère les caches de Genjutsu (reconstruits à la demande) puis on réessaie
    for (const k of [SRC_KEY, IMPORT_KEY, 'sf-gj-refs', 'sf-gj-trims']) { try { localStorage.removeItem(k) } catch { /* noop */ } }
    saveJobs(jobs)
  }
}
// Écriture dans le navigateur REGROUPÉE (1,5 s) : avant, chaque avancement d'un rendu réécrivait les 500 rendus d'un
// coup (jusqu'à 12 fois quand le stockage était plein) — audit du 07/12/2026. Écrit aussi en quittant la page.
let saveTimer: ReturnType<typeof setTimeout> | null = null
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (saveTimer) { clearTimeout(saveTimer); persistJobs() } })
function commit(next: GjJob[]): void {
  jobs = next
  if (!saveTimer) saveTimer = setTimeout(persistJobs, 1500)
  schedulePush()
  subs.forEach(f => f())
}
const patch = (id: string, p: Partial<GjJob>) => commit(jobs.map(j => j.id === id ? { ...j, ...p } : j))
const byId = (id: string) => jobs.find(j => j.id === id)

export const getJobs = () => jobs
export function subscribeJobs(f: () => void): () => void { subs.add(f); return () => { subs.delete(f) } }

export interface NewJob { account: string; model: GjModelRef; model2?: GjModelRef | null; engine?: GjEngine; source: string; label?: string | null; prompt: string; res: string; spoof: SpoofPlan | null }
export function enqueue(items: NewJob[]): void {
  const now = Date.now()
  const fresh: GjJob[] = items.map((it, i) => {
    const src = cachedSource(it.source)
    return { ...it, id: crypto.randomUUID(), status: 'waiting', createdAt: now + i, sourceUrl: src?.url ?? null, sourceUser: src?.user ?? null, by: CLIENT, byName: myName }
  })
  commit([...fresh.reverse(), ...jobs])
  pump()
}
export function retryJob(id: string): void {
  const j = byId(id)
  if (!j) return
  enqueue([{ account: j.account, model: j.model, model2: j.model2 ?? null, engine: j.engine, source: j.source, label: j.label, prompt: j.prompt, res: j.res, spoof: j.spoof ?? null }])
  commit(jobs.filter(x => x.id !== id))
  void deleteRemote([id])
}
export function removeJob(id: string): void {
  const j = byId(id)
  if (!j || isActive(j.status)) return
  commit(jobs.filter(x => x.id !== id))
  void deleteRemote([id])
}
/** Vide MES rendus terminés (ceux des collègues restent : c'est à eux de les retirer). */
export function clearFinished(): void {
  const gone = jobs.filter(j => isMine(j) && (j.status === 'done' || j.status === 'failed')).map(j => j.id)
  commit(jobs.filter(j => !gone.includes(j.id)))
  void deleteRemote(gone)
}
export function respoof(id: string, plan: SpoofPlan): void {
  const j = byId(id)
  if (!j || !j.resultUrl || isActive(j.status)) return
  patch(id, { spoof: plan, spoofDone: 0, spoofFailed: 0, spoofError: null })
  void spoofJob(id)
}

// Lance ce qui attend (8 à la fois par compte) et reprend le suivi de ce qui tourne.
export function pump(): void {
  if (!password) return
  const active = new Map<string, number>()
  for (const j of jobs) if (j.status === 'preparing' || j.status === 'running') active.set(j.account, (active.get(j.account) ?? 0) + 1)
  const waiting = jobs.filter(j => j.status === 'waiting' && isMine(j)).sort((a, b) => a.createdAt - b.createdAt)
  for (const j of waiting) {
    const n = active.get(j.account) ?? 0
    if (n >= MAX_RUNNING) continue
    active.set(j.account, n + 1)
    void launch(j.id)
  }
  for (const acc of new Set(jobs.filter(j => j.status === 'running' && isMine(j)).map(j => j.account))) void pollAccount(acc)
  for (const j of jobs.filter(x => x.status === 'saving' && isMine(x))) void collect(j.id)
}

let noRatio = false
const TRANSIENT = /HTTP (429|5\d\d)|Bad gateway|rate.?limit|too many|busy|overload|temporar|try again|unavailable|n’a pas répondu à temps/i
// Une étape sans coût (import, lecture) qui tombe sur une saturation de Higgsfield : réessayée
// jusqu'à 4 fois (5 s, 10 s, 20 s).
async function patient<T>(fn: () => Promise<T>): Promise<T> {
  for (let k = 0; ; k++) {
    try { return await fn() } catch (e) { if (k >= 3 || !TRANSIENT.test(errMsg(e))) throw e; await sleep(5000 * 2 ** k) }
  }
}
// Message lisible quand Higgsfield est saturé (erreur 5xx de leur côté).
const friendly = (e: unknown) => /HTTP 5\d\d|Bad gateway|overlo/i.test(errMsg(e))
  ? 'Higgsfield est saturé en ce moment (erreur 502 de leur côté). Vérifie ton historique Higgsfield (la vidéo est peut-être partie) avant « Relancer ».'
  : errMsg(e)

async function generate(account: string, params: Record<string, unknown>, context = 'Transférer le mouvement d’une vidéo sur la personne de l’image de référence.'): Promise<Any> {
  let last: unknown = null
  for (let k = 0; k < 4; k++) {
    try {
      const r = await tool<Any>(account, 'generate_video', { params, context })
      const txt = JSON.stringify(r ?? {})
      // saturation passagère sans rien de créé → nouvel essai
      if (!UUID.test(txt) && /rate.?limit|too many|busy|overload|temporar|try again|unavailable|timeout/i.test(txt) && k < 3) { await sleep(5000 * 2 ** k); continue }
      return r
    } catch (e) {
      last = e
      // Seul un refus explicite (429 / limite) garantit que rien n'a été créé. Une erreur 5xx ou
      // une coupure peut arriver APRÈS que Higgsfield a lancé (et facturé) la génération :
      // on ne renvoie jamais dans ce cas (double coût) → « Relancer » à la main après vérification.
      if (k >= 3 || !/HTTP 429|rate.?limit|too many/i.test(errMsg(e))) throw e
      await sleep(5000 * 2 ** k)
    }
  }
  throw last
}

async function launch(id: string): Promise<void> {
  const j0 = byId(id)
  if (!j0 || j0.status !== 'waiting') return
  patch(id, { status: 'preparing', startedAt: Date.now(), error: null })
  try {
    const src = await resolveVideo(j0.source)
    patch(id, { sourceUrl: src.url, sourceUser: src.user })
    const wan = j0.engine === 'wan'
    // WAN 3.0 : vidéo de référence de 15 s maximum, rendu de la même durée
    let secs = j0.seconds ?? 0
    if (!secs) { secs = await videoSeconds(src.url); if (secs) patch(id, { seconds: Math.round(secs * 10) / 10 }) }
    // plus longue que 15 s : coupée automatiquement (les 14,8 premières secondes)
    let refUrl = src.url
    if (wan && secs > WAN_MAX_S) {
      try { refUrl = await trimForWan(src.url) } catch (e) { patch(id, { status: 'failed', error: `Vidéo de ${Math.round(secs)} s : la coupe automatique à 15 s a échoué (${errMsg(e)}).` }); return }
      patch(id, { trimmedFrom: Math.round(secs * 10) / 10 })
      secs = WAN_CUT_S
    }
    const vid = await patient(() => importVideo(j0.account, refUrl))
    const imgId = await patient(() => refFor(j0.account, j0.model))
    const img2 = j0.model2 ? await patient(() => refFor(j0.account, j0.model2!)) : null
    const medias = [{ value: vid, role: 'video_references' }, { value: imgId, role: 'image_references' }, ...(img2 ? [{ value: img2, role: 'image_references' }] : [])]
    const params: Record<string, unknown> = wan
      ? { model: await wanModelId(j0.account), resolution: j0.res, use_unlim: false, aspect_ratio: '9:16', ...(secs ? { duration: Math.max(1, Math.min(WAN_MAX_S, Math.round(secs))) } : {}), medias, ...(j0.prompt.trim() ? { prompt: j0.prompt.trim() } : {}) }
      : { model: 'hf_mult_motion_control', resolution: j0.res, use_unlim: false, ...(noRatio ? {} : { aspect_ratio: '9:16' }), medias, ...(j0.prompt.trim() ? { prompt: j0.prompt.trim() } : {}) }
    const ctx = wan ? 'Éditer la vidéo de référence : remplacer la personne par celle de l’image de référence (WAN 3.0), même durée que la vidéo.' : undefined
    // création + coût réel (solde avant / après) — une création à la fois par compte
    const r: Any = await oneAtATime(j0.account, async () => {
      const before = await readCredits(j0.account).catch(() => null)
      patch(id, { sent: true })
      let out: Any
      try { out = await generate(j0.account, params, ctx) } catch (e) {
        const m = errMsg(e)
        // refus de validation (rien n'est créé) : on retire le paramètre refusé et on renvoie une fois
        if (!wan && !noRatio && /aspect|ratio/i.test(m)) { noRatio = true; delete params.aspect_ratio }   // ce modèle refuse le format : rendu au format de la vidéo
        else if (wan && params.duration != null && /duration/i.test(m) && /invalid|not allowed|must|unsupported|enum|value/i.test(m)) delete params.duration
        else throw e
        out = await generate(j0.account, params, ctx)
      }
      if (before != null) {
        await sleep(1500)
        const after = await readCredits(j0.account).catch(() => null)
        const used = after != null ? Math.round((before - after) * 10) / 10 : null
        if (used != null && used > 0) { patch(id, { credits: used }); learnCost(wan ? 'wan' : 'genjutsu', j0.res, !!j0.model2, used, secs) }
      }
      return out
    })
    const ids = [...new Set((JSON.stringify(r ?? {}).match(/"(?:job_id|id)":"([0-9a-f-]{36})"/gi) ?? []).map(x => x.match(UUID)![0]))]
    const hfJobId = r?.job_id || r?.jobs?.[0]?.job_id || ids.find(x => x !== vid && x !== imgId && x !== img2)
    if (!hfJobId) { patch(id, { status: 'failed', error: reasonIn(r) || 'Higgsfield n’a lancé aucune génération.' }); return }
    patch(id, { status: 'running', hfJobId: String(hfJobId) })
  } catch (e) {
    patch(id, { status: 'failed', error: friendly(e) })
  } finally { pump() }
}

const FAIL = ['failed', 'nsfw', 'canceled', 'cancelled', 'error']
const polling = new Set<string>()
async function pollAccount(account: string): Promise<void> {
  if (polling.has(account)) return
  polling.add(account)
  let errors = 0
  try {
    for (;;) {
      if (!password) break
      const running = jobs.filter(j => j.account === account && j.status === 'running' && j.hfJobId && isMine(j))
      if (!running.length) break
      for (const j of running) if (Date.now() - (j.startedAt ?? j.createdAt) > RUN_TIMEOUT_MS)
        patch(j.id, { status: 'failed', error: 'Toujours en cours après 1 h 30 : regarde ton historique Higgsfield.' })
      const t0 = Date.now()
      let w: Any
      try {
        w = await tool<Any>(account, 'jobs_wait', { jobs: running.map((j, i) => ({ index: i, job_id: j.hfJobId })), timeout_seconds: 15 })
        errors = 0
      } catch {
        errors++
        await sleep(Math.min(15_000, 2000 * errors))
        continue
      }
      for (const st of (w?.jobs ?? []) as Any[]) {
        const j = running.find(x => x.hfJobId === st?.job_id)
        if (!j) continue
        const status = String(st.status ?? '')
        if (status === 'completed') { patch(j.id, { status: 'saving' }); void collect(j.id, st) }
        else if (FAIL.includes(status)) void fail(j.id, st, status)
      }
      // une réponse trop rapide ne doit pas tourner en boucle serrée
      if (Date.now() - t0 < 3000) await sleep(4000)
    }
  } finally { polling.delete(account) }
  pump()
}

async function fail(id: string, st: Any, status: string): Promise<void> {
  const j = byId(id)
  if (!j) return
  patch(id, { status: 'failed', filtered: status === 'nsfw' })
  let why = reasonIn(st)
  if (!why && j.hfJobId) { try { why = reasonIn(await tool(j.account, 'job_display', { id: j.hfJobId })) } catch { /* sans détail */ } }
  const head = status === 'nsfw' ? 'Refusée par le filtre de Higgsfield' : status.startsWith('cancel') ? 'Annulée chez Higgsfield' : 'Échec côté Higgsfield'
  patch(id, { error: why ? `${head} : ${why}` : `${head}.` })
}

const collecting = new Set<string>()
async function collect(id: string, st?: Any): Promise<void> {
  if (collecting.has(id)) return
  collecting.add(id)
  try {
    const j = byId(id)
    if (!j || !j.hfJobId) return
    let url = st ? urlIn(st) : null
    // l'adresse arrive parfois un peu après la fin
    for (let k = 0; !url && k < 4; k++) {
      if (k) await sleep(5000 * k)
      try { const r: Any = await tool<Any>(j.account, 'job_display', { id: j.hfJobId }); url = urlIn(r?.results ?? r) } catch { /* réessayé */ }
    }
    if (!url) {
      patch(id, { status: 'failed', error: 'Terminé, mais Higgsfield n’a pas rendu l’adresse de la vidéo : regarde ton historique Higgsfield.' })
      return
    }
    let durable = url
    try { durable = (await relay<{ url?: string }>({ a: 'video_garder', url })).url || url } catch { /* l'adresse Higgsfield reste valable un temps */ }
    patch(id, { resultUrl: durable, doneAt: Date.now() })
    if (j.spoof && j.spoof.count > 0) await spoofJob(id)                       // garde aussi l'original
    else if (j.spoof) await saveOriginal(id)
    else patch(id, { status: 'done' })
  } finally { collecting.delete(id) }
}

// Nom des vidéos : « <Modèle> <numéro> » (numéro suivant pour cette modèle dans la Banque de l'espace),
// puis « · v1, v2… » pour les variantes — une architecture par vidéo : modèle › numéro › variante.
// Numéro suivant : gjVideoNo.ts (un calcul à la fois par modèle, toute la Banque lue par pages, numéro vérifié libre —
// avant, plusieurs vidéos différentes recevaient le même numéro, d'où des piles de « copies » mélangées dans la Banque).
const escLike = (t: string) => t.replace(/[\\%_]/g, m => `\\${m}`)
export { videoTitle }
const nextVideoNo = makeVideoNumbering({
  titles: async (sc, model, from, size) => {
    let q = supabase.from('content_bank').select('title').ilike('title', `${escLike(model)} %`).order('id').range(from, from + size - 1)
    q = sc.orgId ? q.eq('org_id', sc.orgId) : q.eq('user_id', sc.userId).is('org_id', null)
    const { data, error } = await q
    if (error) throw new Error(`Banque illisible : ${error.message}`)
    return ((data ?? []) as { title: string | null }[]).map(r => r.title ?? '')
  },
  taken: async (sc, title) => {
    for (const pat of [escLike(title), `${escLike(title)} ·%`]) {
      let q = supabase.from('content_bank').select('id').ilike('title', pat).limit(1)
      q = sc.orgId ? q.eq('org_id', sc.orgId) : q.eq('user_id', sc.userId).is('org_id', null)
      const { data, error } = await q
      if (error) throw new Error(`Banque illisible : ${error.message}`)
      if ((data ?? []).length) return true
    }
    return false
  },
})
async function titleOf(id: string, userId: string): Promise<string> {
  const j = byId(id)!
  let no = j.videoNo
  if (!no) { no = await nextVideoNo({ orgId: j.spoof?.orgId ?? null, userId }, j.model.name); patch(id, { videoNo: no }) }
  return videoTitle(j.model.name, no)
}

// L'original tel quel, dans le dossier de la modèle. Toujours gardé : seul (spoof coupé) ou en plus des
// versions spoofées (alors appelé par spoofJob, sans clore le job). Jamais enregistré deux fois.
async function storeOriginal(id: string): Promise<void> {
  const j = byId(id)
  if (!j?.resultUrl || !j.spoof || j.originalSaved) return
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Session expirée : reconnecte-toi.')
  const r = await fetch(j.resultUrl)
  if (!r.ok) throw new Error(`vidéo indisponible (HTTP ${r.status})`)
  const bankId = await saveOutputToBank(session.user.id, j.spoof.orgId, new Uint8Array(await r.arrayBuffer()), await titleOf(id, session.user.id), 'mp4', j.spoof.folder)
  if (!bankId) throw new Error('enregistrement dans la Banque refusé')
  patch(id, { originalSaved: true, originalId: bankId })
}
async function saveOriginal(id: string): Promise<void> {
  const j = byId(id)
  if (!j?.resultUrl || !j.spoof) return
  patch(id, { status: 'spoofing', spoofDone: 0, spoofFailed: 0, spoofError: null })
  try { await storeOriginal(id); patch(id, { status: 'done', spoofDone: 1 }) }
  catch (e) { patch(id, { status: 'done', spoofFailed: 1, spoofError: errMsg(e) }) }
}

// X versions uniques (appareil + GPS + empreinte) rangées dans la Banque.
async function spoofJob(id: string): Promise<void> {
  const j = byId(id)
  if (!j?.resultUrl || !j.spoof) return
  const plan = j.spoof, n = Math.max(1, Math.min(10, plan.count))
  patch(id, { status: 'spoofing', spoofDone: 0, spoofFailed: 0, spoofError: null })
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) { patch(id, { status: 'done', spoofError: 'Session expirée : reconnecte-toi puis « Spoofer ».' }); return }
  let origErr: string | null = null
  try { await storeOriginal(id) } catch (e) { origErr = `original non gardé : ${errMsg(e)}` }
  let base: string
  try { base = await titleOf(id, session.user.id) }
  catch (e) { patch(id, { status: 'done', spoofFailed: n, spoofError: `nom de la vidéo non trouvé : ${errMsg(e)}` }); return }
  // Numéros de version jamais repris pour ce rendu : le numéro fixe les réglages de la version (spoofUnique.ts), donc
  // un 2e « Spoofer » ne refait jamais une version pareille. Compteur gardé sur l'original rangé dans la Banque, et en
  // secours sur le rendu lui-même. L'original a pu être renommé dans la Banque (« Séparer ») : ses versions suivent
  // son nom actuel.
  const scope = { orgId: plan.orgId, userId: session.user.id }
  const origId = byId(id)?.originalId ?? null
  let kept: { first: number; saved: boolean } | null = null
  if (origId) {
    try {
      const { data: row } = await supabase.from('content_bank').select('title').eq('id', origId).is('deleted_at', null).maybeSingle()
      const cur = ((row as { title: string | null } | null)?.title ?? '').trim()
      if (cur) { base = cur; kept = await reserveSpoofCopies(origId, n, await topCopyNumber(scope, base, ' · v')) }
    } catch { /* original introuvable : par le titre */ }
  }
  if (!kept) kept = await reserveForTitle(scope, base, n, ' · v').catch(() => null)
  const first = Math.max(kept?.first ?? 1, kept?.saved ? 1 : (j.spoofSeq ?? 0) + 1)
  patch(id, { spoofSeq: first + n - 1 })
  let done = 0, failed = 0, lastErr: string | null = null
  await Promise.all(Array.from({ length: n }, async (_, i) => {
    const k = first + i
    // 504 (traitement serveur trop long) / 5xx / coupure réseau → 2 nouveaux essais espacés avant l'échec
    let ok = false, err: string | null = null
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      if (attempt) await new Promise(res => setTimeout(res, 4000 * attempt + i * 500))
      try {
        const token = (await freshAccessToken(attempt > 0)) ?? session.access_token
        const r = await fetch(`${GJ_ORIGIN}/api/v1/tools/spoof`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ url: j.resultUrl, org_id: plan.orgId, device: plan.device, gps: plan.gps, intensity: 'normal', seed: spoofSeedFor(base, k, 'video'), folder: plan.folder, title: `${base} · v${k}` }),
        })
        const b = await r.json().catch(() => null) as { ok?: boolean; error?: string } | null
        if (b?.ok) ok = true
        else { err = b?.error ?? (r.status === 504 ? 'HTTP 504 : traitement serveur trop long' : `HTTP ${r.status}`); if (b && ![500, 502, 503, 504].includes(r.status)) break }
      } catch (e) { err = errMsg(e) }
    }
    if (ok) done++; else { failed++; lastErr = err }
    patch(id, { spoofDone: done, spoofFailed: failed })
  }))
  patch(id, { status: 'done', spoofDone: done, spoofFailed: failed, spoofError: [failed ? lastErr : null, origErr].filter(Boolean).join(' · ') || null })
}


// ── Liste PARTAGÉE dans l'agence (table genjutsu_renders, SQL 20261124_genjutsu_renders.sql) ─────────────────────────────
// Chaque rendu = une ligne. Ce navigateur n'écrit que SES rendus ; ceux des collègues arrivent par syncJobs()
// (toutes les 20 s, page ouverte). Sans la table (SQL pas encore passé) : liste de ce navigateur seulement.
type Space = { orgId: string | null; userId: string; name?: string | null }
let space: Space | null = null
let remoteOff = false
const pushed = new Map<string, string>()   // id → dernière version envoyée
let pushTimer: ReturnType<typeof setTimeout> | null = null
export function setJobsSpace(s: Space): void {
  if (space && (space.orgId !== s.orgId || space.userId !== s.userId)) pushed.clear()
  space = s; myName = s.name ?? null; remoteOff = false
}
function schedulePush(): void {
  if (!space || remoteOff) return
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(() => { pushTimer = null; void pushMine() }, 1500)
}
async function pushMine(): Promise<void> {
  if (!space || remoteOff) return
  const sp = space
  const rows = jobs.slice(0, 500).filter(isMine).filter(j => pushed.get(j.id) !== JSON.stringify(j))
  if (!rows.length) return
  const { error } = await supabase.from('genjutsu_renders').upsert(rows.map(j => ({
    id: j.id, org_id: sp.orgId, user_id: sp.userId, data: { ...j, by: j.by ?? CLIENT }, created_at: new Date(j.createdAt).toISOString(), updated_at: new Date().toISOString(),
  })), { onConflict: 'id' })
  if (error) { if (/relation|does not exist|schema cache|not find/i.test(error.message)) remoteOff = true; return }
  for (const j of rows) pushed.set(j.id, JSON.stringify(j))
}
async function deleteRemote(ids: string[]): Promise<void> {
  if (!space || remoteOff || !ids.length) return
  for (const id of ids) pushed.delete(id)
  await supabase.from('genjutsu_renders').delete().in('id', ids)
}
/** Fusion pure : mes rendus = version locale ; ceux des collègues = version du serveur (un rendu d'un collègue absent
 *  du serveur a été retiré). Mes rendus absents du serveur y seront envoyés. Le plus récent d'abord, 500 au plus. */
export function mergeJobs(local: GjJob[], remote: GjJob[], mine: (j: GjJob) => boolean): GjJob[] {
  const byIdR = new Map(remote.map(j => [j.id, j]))
  const out = new Map<string, GjJob>()
  for (const j of local) { if (mine(j)) out.set(j.id, j); else if (byIdR.has(j.id)) out.set(j.id, byIdR.get(j.id)!) }
  for (const j of remote) if (!out.has(j.id)) out.set(j.id, j)
  return [...out.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 500)
}
/** Récupère la liste de l'agence et la fusionne. false = synchro indisponible (SQL pas encore passé). */
export async function syncJobs(): Promise<boolean> {
  if (!space || remoteOff) return false
  const { data, error } = await supabase.from('genjutsu_renders').select('data').eq('space', space.orgId ?? `u:${space.userId}`).order('created_at', { ascending: false }).limit(500)
  if (error) { if (/relation|does not exist|schema cache|not find/i.test(error.message)) remoteOff = true; return false }
  const remote = ((data ?? []) as { data: GjJob }[]).map(r => r.data).filter(j => j && j.id)
  for (const j of remote) if (isMine(j)) pushed.set(j.id, pushed.get(j.id) ?? JSON.stringify(j))
  const next = mergeJobs(jobs, remote, isMine)
  if (JSON.stringify(next) !== JSON.stringify(jobs)) commit(next)
  else void pushMine()
  return true
}

/* ── STUDIO LIBRE (super-admin seulement — demande du propriétaire, 13/12/2026 : « une partie admin sur Genjutsu où je
 *    peux générer n'importe quel contenu avec n'importe quel Higgsfield, le résultat s'affiche que pour moi ») :
 *    n'importe quel modèle du catalogue Higgsfield (images et vidéos, lu par `models_explore`), par n'importe quel compte
 *    de l'équipe, avec ses propres paramètres. Mêmes règles que Genjutsu : jamais de 2e envoi après une erreur qui a pu
 *    créer (et facturer) la génération ; seul un refus 429 est réessayé. Résultats rangés à part (hfStudio.ts). ── */
export interface HfParam { name: string; type: string; options?: string[]; def?: unknown; min?: number; max?: number; desc?: string; required?: boolean }
export interface HfCatalogModel { id: string; name: string; kind: 'image' | 'video'; provider: string; desc: string; purpose: string; params: HfParam[]; roles: string[]; aspects: string[] }
const catalogCache = new Map<string, { at: number; list: HfCatalogModel[] }>()
/** Catalogue des modèles d'un type, lu par le compte choisi (gardé 30 min). */
export async function listCatalog(account: string, kind: 'image' | 'video'): Promise<HfCatalogModel[]> {
  const key = `${account}|${kind}`, c = catalogCache.get(key)
  if (c && Date.now() - c.at < 30 * 60_000) return c.list
  const items: Any[] = []
  let after: string | null = null
  for (let k = 0; k < 6; k++) {
    const r: Any = await tool<Any>(account, 'models_explore', { action: 'list', type: kind, limit: 100, ...(after ? { after } : {}) })
    items.push(...((r?.items ?? []) as Any[]))
    after = r?.has_more ? String(r?.next_page_token ?? '') || null : null
    if (!after) break
  }
  const seen = new Set<string>()
  const list = items.filter(m => m?.id && !seen.has(m.id) && seen.add(m.id)).map((m): HfCatalogModel => ({
    id: String(m.id), name: String(m.name ?? m.id), kind, provider: String(m.provider_name ?? ''), desc: String(m.description ?? ''), purpose: String(m.purpose ?? ''),
    params: ((m.parameters ?? []) as Any[]).filter(p => p?.name && !/^(folder_id|drama_ads_id|preset_session_id|run_id|draft_job_id)$/.test(p.name)).map(p => ({
      name: String(p.name), type: String(p.type ?? 'string'), ...(Array.isArray(p.options) ? { options: p.options.map(String) } : {}), ...(p.default !== undefined ? { def: p.default } : {}),
      ...(typeof p.min === 'number' ? { min: p.min } : {}), ...(typeof p.max === 'number' ? { max: p.max } : {}), ...(p.description ? { desc: String(p.description) } : {}), ...(p.required === 'required' ? { required: true } : {}),
    })),
    roles: [...new Set(((m.medias ?? []) as Any[]).flatMap(x => (x?.roles ?? []) as string[]).map(String))],
    aspects: ((m.aspect_ratios ?? []) as Any[]).map(String),
  }))
  catalogCache.set(key, { at: Date.now(), list })
  return list
}
/** Photo de référence déposée sur le compte (JPEG ré-encodé, comme les modèles) → media_id. */
export async function studioUploadImage(account: string, file: Blob): Promise<string> {
  const img = await shrinkImage(file)
  const r = await relay<{ media_id?: string }>({ a: 'televerser', compte: account, nom: 'reference.jpg', type: 'image/jpeg', donnees: await toBase64(img) })
  if (!r.media_id) throw new Error('Higgsfield n’a pas pris la photo')
  return r.media_id
}
/** Vidéo de référence du PC : déposée sur le relais puis importée sur le compte → media_id. */
export async function studioUploadVideo(account: string, file: File): Promise<string> {
  return importVideo(account, await uploadLocalVideo(file))
}
/** Toutes les adresses de résultat d'une réponse (plusieurs images possibles), hors dépôts et vignettes. */
function urlsIn(o: Any, out: string[] = [], depth = 0): string[] {
  if (!o || typeof o !== 'object' || depth > 7) return out
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'string' && /^https:\/\//.test(v) && /^(rawUrl|raw_url|result_url|video_url|image_url|url|output_url)$/i.test(k) && !/upload\.higgsfield/.test(v) && !out.includes(v)) out.push(v)
    else if (v && typeof v === 'object' && !/thumb|preview|avatar|icon|input|reference|media_input/i.test(k)) urlsIn(v, out, depth + 1)
  }
  return out
}
/** Lance UNE génération (image ou vidéo) → identifiants des jobs + crédits réellement utilisés (solde avant / après). */
export async function studioGenerate(account: string, kind: 'image' | 'video', params: Record<string, unknown>): Promise<{ jobIds: string[]; credits: number | null; error?: string }> {
  const name = kind === 'image' ? 'generate_image' : 'generate_video'
  const ctx = 'Génération libre lancée par l’administrateur depuis ScaleFlow.'
  return oneAtATime(account, async () => {
    const before = await readCredits(account).catch(() => null)
    let r: Any = null, last: unknown = null
    for (let k = 0; k < 4; k++) {
      try { r = await tool<Any>(account, name, { params: { ...params, use_unlim: false }, context: ctx }); last = null; break } catch (e) {
        last = e
        if (k >= 3 || !/HTTP 429|rate.?limit|too many/i.test(errMsg(e))) break   // seul un refus 429 garantit que rien n'est parti
        await sleep(5000 * 2 ** k)
      }
    }
    if (last) throw new Error(friendly(last))
    const txt = JSON.stringify(r ?? {})
    const ids = [...new Set([r?.job_id, ...((r?.jobs ?? []) as Any[]).map(j => j?.job_id), ...(txt.match(/"job_id":"([0-9a-f-]{36})"/gi) ?? []).map(x => x.match(UUID)![0])].filter(Boolean).map(String))]
    let credits: number | null = null
    if (before != null && ids.length) { await sleep(1500); const after = await readCredits(account).catch(() => null); if (after != null) credits = Math.round((before - after) * 10) / 10 }
    return ids.length ? { jobIds: ids, credits } : { jobIds: [], credits: null, error: reasonIn(r) || 'Higgsfield n’a lancé aucune génération.' }
  })
}
/** Où en sont ces jobs (attente de 15 s chez Higgsfield) : terminés → adresses des résultats (copie durable pour une vidéo). */
export async function studioPoll(account: string, kind: 'image' | 'video', jobIds: string[]): Promise<{ id: string; status: 'running' | 'done' | 'failed'; urls: string[]; reason: string }[]> {
  const w: Any = await tool<Any>(account, 'jobs_wait', { jobs: jobIds.map((job_id, index) => ({ index, job_id })), timeout_seconds: 15 })
  const out: { id: string; status: 'running' | 'done' | 'failed'; urls: string[]; reason: string }[] = []
  for (const id of jobIds) {
    const st: Any = ((w?.jobs ?? []) as Any[]).find(x => x?.job_id === id)
    const s = String(st?.status ?? '')
    if (s === 'completed') {
      let urls = urlsIn(st)
      for (let k = 0; !urls.length && k < 3; k++) { if (k) await sleep(4000 * k); try { urls = urlsIn(await tool<Any>(account, 'job_display', { id })) } catch { /* réessayé */ } }
      if (kind === 'video') urls = await Promise.all(urls.map(async u => { try { return (await relay<{ url?: string }>({ a: 'video_garder', url: u })).url || u } catch { return u } }))
      out.push({ id, status: urls.length ? 'done' : 'failed', urls, reason: urls.length ? '' : 'terminé, mais Higgsfield n’a pas rendu l’adresse du résultat' })
    } else if (FAIL.includes(s)) {
      let why = reasonIn(st)
      if (!why) { try { why = reasonIn(await tool(account, 'job_display', { id })) } catch { /* sans détail */ } }
      out.push({ id, status: 'failed', urls: [], reason: `${s === 'nsfw' ? 'refusée par le filtre de Higgsfield' : s.startsWith('cancel') ? 'annulée chez Higgsfield' : 'échec côté Higgsfield'}${why ? ` : ${why}` : ''}` })
    } else out.push({ id, status: 'running', urls: [], reason: '' })
  }
  return out
}

/** STUDIO LIBRE, mode Genjutsu (demande du propriétaire, 13/12/2026 : « mets le mode Genjutsu comme il y a sur ScaleFlow,
 *  avec le système de référence, prompt, etc. ») : MÊME enchaînement qu'un rendu Genjutsu (`launch`) — vidéo source résolue
 *  (reel Instagram, lien de partage, TikTok, fichier du PC), coupée à 15 s pour WAN 3.0, importée sur le compte, photo(s)
 *  de la modèle déposées sur le compte si elles viennent d'un autre, même modèle et mêmes paramètres —, mais lancé tout de
 *  suite et rangé à part (hfStudio.ts : jamais dans la Banque ni dans les rendus de l'équipe). */
export async function studioGenjutsu(account: string, o: { source: string; model: GjModelRef; model2?: GjModelRef | null; engine: GjEngine; res: string; prompt: string }): Promise<{ jobIds: string[]; credits: number | null; error?: string; trimmedFrom?: number }> {
  const src = await resolveVideo(o.source)
  const wan = o.engine === 'wan'
  let secs = await videoSeconds(src.url).catch(() => 0)
  let refUrl = src.url, trimmedFrom: number | undefined
  if (wan && secs > WAN_MAX_S) { refUrl = await trimForWan(src.url); trimmedFrom = Math.round(secs * 10) / 10; secs = WAN_CUT_S }
  const vid = await patient(() => importVideo(account, refUrl))
  const imgId = await patient(() => refFor(account, o.model))
  const img2 = o.model2 ? await patient(() => refFor(account, o.model2!)) : null
  const medias = [{ value: vid, role: 'video_references' }, { value: imgId, role: 'image_references' }, ...(img2 ? [{ value: img2, role: 'image_references' }] : [])]
  const prompt = o.prompt.trim()
  const params: Record<string, unknown> = wan
    ? { model: await wanModelId(account), resolution: o.res, use_unlim: false, aspect_ratio: '9:16', ...(secs ? { duration: Math.max(1, Math.min(WAN_MAX_S, Math.round(secs))) } : {}), medias, ...(prompt ? { prompt } : {}) }
    : { model: 'hf_mult_motion_control', resolution: o.res, use_unlim: false, ...(noRatio ? {} : { aspect_ratio: '9:16' }), medias, ...(prompt ? { prompt } : {}) }
  const ctx = wan ? 'Éditer la vidéo de référence : remplacer la personne par celle de l’image de référence (WAN 3.0), même durée que la vidéo.' : undefined
  return oneAtATime(account, async () => {
    const before = await readCredits(account).catch(() => null)
    let r: Any
    try { r = await generate(account, params, ctx) } catch (e) {
      const m = errMsg(e)
      // refus de validation (rien n'est créé) : on retire le paramètre refusé et on renvoie une fois — comme `launch`
      if (!wan && params.aspect_ratio && /aspect|ratio/i.test(m)) { noRatio = true; delete params.aspect_ratio }
      else if (wan && params.duration != null && /duration/i.test(m) && /invalid|not allowed|must|unsupported|enum|value/i.test(m)) delete params.duration
      else throw new Error(friendly(e))
      r = await generate(account, params, ctx)
    }
    const ids = [...new Set((JSON.stringify(r ?? {}).match(/"(?:job_id|id)":"([0-9a-f-]{36})"/gi) ?? []).map(x => x.match(UUID)![0]))]
    const job = r?.job_id || r?.jobs?.[0]?.job_id || ids.find(x => x !== vid && x !== imgId && x !== img2)
    let credits: number | null = null
    if (before != null && job) { await sleep(1500); const after = await readCredits(account).catch(() => null); if (after != null) credits = Math.round((before - after) * 10) / 10 }
    return job ? { jobIds: [String(job)], credits, ...(trimmedFrom ? { trimmedFrom } : {}) } : { jobIds: [], credits: null, error: reasonIn(r) || 'Higgsfield n’a lancé aucune génération.' }
  })
}
