// Relais Claude (API Anthropic) pour les textes générés par ScaleFlow : descriptions de Reels, bios, textes CTA.
// La clé reste sur le serveur (variable Vercel ANTHROPIC_API_KEY), jamais envoyée au navigateur. Réservé aux
// utilisateurs connectés (session Supabase) et au serveur iRemoTech (en-tête x-sf-worker-key = clé secrète Supabase du projet). Modèle : variable CLAUDE_MODEL, sinon claude-haiku-5-5 (choix du propriétaire : rapide, peu cher).
//   POST { op: 'status' }                           → { ok, enabled, model }
//   POST { op: 'chat', system, user, max_tokens, image? } → { ok, text } | { ok: false, status, error, retryAfter }
//   (image = capture d'écran en data URL base64, pour le cerveau des automatisations iRemoTech)
import Anthropic from '@anthropic-ai/sdk'
import { db, bodyOf } from './_bank.js'

const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5'
// cerveau des automatisations (capture d'écran, quand le script échoue) : modèle plus fort, appelé rarement
const BRAIN_MODEL = process.env.CLAUDE_BRAIN_MODEL || 'claude-sonnet-5-5'
const send = (res, body) => res.status(200).json(body)

// clés de serveur déjà vérifiées (empreinte en mémoire, 1 h) : une vérification Supabase par instance et par heure
const okWorkers = new Map()
async function workerAllowed(k) {
  if (!k || k.length < 20 || k.length > 500) return false
  const { createHash } = await import('node:crypto')
  const h = createHash('sha256').update(k).digest('hex')
  const at = okWorkers.get(h)
  if (at && Date.now() - at < 3600_000) return true
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  if (!url) return false
  try {
    // réservé aux clés secrètes / service_role : la liste des utilisateurs (admin) n'est jamais accessible autrement
    const headers = { apikey: k, ...(k.startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {}) }
    const r = await fetch(`${url}/auth/v1/admin/users?per_page=1`, { headers, signal: AbortSignal.timeout(8000) })
    if (r.ok) { okWorkers.set(h, Date.now()); return true }
  } catch { /* refusé */ }
  return false
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, { ok: false, error: 'POST attendu' })
    const b = bodyOf(req)
    const key = process.env.ANTHROPIC_API_KEY
    if (b.op === 'status') return send(res, { ok: true, enabled: !!key, model: key ? MODEL : null, brain: key ? BRAIN_MODEL : null })
    if (!key) return send(res, { ok: false, status: 503, error: 'Claude non configuré (variable ANTHROPIC_API_KEY absente sur Vercel)' })
    // session ScaleFlow obligatoire (sinon n'importe qui consommerait la clé)
    const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    const { data: auth } = jwt ? await db().auth.getUser(jwt) : { data: null }
    // serveur iRemoTech (PC éteint) : pas de session utilisateur → il présente la clé secrète Supabase du projet,
    // vérifiée auprès de Supabase (seul le propriétaire du projet l'a) avant tout appel à Claude
    if (!auth?.user && !(await workerAllowed(String(req.headers['x-sf-worker-key'] || '')))) return send(res, { ok: false, status: 401, error: 'session expirée : reconnecte-toi' })
    if (b.op !== 'chat') return send(res, { ok: false, error: 'op inconnue' })
    const system = String(b.system ?? '').slice(0, 60_000)
    const user = String(b.user ?? '').slice(0, 60_000)
    if (!user.trim()) return send(res, { ok: false, error: 'message vide' })
    const max = Math.max(256, Math.min(16_000, Number(b.max_tokens) || 4000))
    const im = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image ?? ''))
    const img = im && im[2].length < 4_000_000 ? { type: im[1], data: im[2] } : null
    const client = new Anthropic({ apiKey: key, maxRetries: 1, timeout: 50_000 })
    try {
      // textes courts et nombreux : effort « low » (réflexion brève, réponse rapide et moins chère) ; marge de tokens
      // pour la réflexion en plus du texte demandé
      const model = img ? BRAIN_MODEL : MODEL
      const msg = await client.messages.create({
        model,
        max_tokens: Math.min(32_000, max + 4000),
        output_config: { effort: process.env.CLAUDE_EFFORT || 'low' },
        ...(system ? { system } : {}),
        // capture d'écran facultative (cerveau des automatisations iRemoTech) : data URL JPEG/PNG en base64
        messages: [{ role: 'user', content: img ? [{ type: 'image', source: { type: 'base64', media_type: img.type, data: img.data } }, { type: 'text', text: user }] : user }],
      })
      const text = msg.content.filter(c => c.type === 'text').map(c => c.text).join('')
      return send(res, { ok: true, text, model, stop: msg.stop_reason })
    } catch (e) {
      // 429 (débit) / 529 (surcharge) / 5xx : l'appli réessaie après le délai donné
      const status = Number(e?.status) || 500
      const retryAfter = Number(e?.headers?.get?.('retry-after') ?? e?.headers?.['retry-after']) || null
      return send(res, { ok: false, status, retryAfter, error: String(e?.error?.error?.message ?? e?.message ?? e).slice(0, 300) })
    }
  } catch (e) {
    return send(res, { ok: false, status: 500, error: e instanceof Error ? e.message : String(e) })
  }
}
