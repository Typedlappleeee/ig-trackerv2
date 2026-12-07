// Liens TikTok pour Genjutsu (demande du propriétaire, 07/12/2026 : « le link en mode reel et pouvoir faire du genjutsu »)
// → adresse directe de la vidéo.
//   POST /api/tiktok { url }   Authorization: Bearer <session Supabase>
//     → { ok: true, url, user, id, duration } | { ok: false, error }
// La vidéo est lue par le service public tikwm.com (aucune clé, aucun compte TikTok) : il renvoie une adresse de la
// vidéo sans filigrane, valable quelques heures — l'app en fait aussitôt une copie durable (relais `video_garder`).
// Seuls les liens tiktok.com partent chez lui, et seule une adresse https de TikTok / tikwm est renvoyée (anti-SSRF).
import { db, bodyOf } from './_bank.js'

const TT_HOST = /^(?:(?:www|m|vm|vt)\.)?tiktok\.com$/i
const VIDEO_HOST = /(?:^|\.)(?:tiktokcdn(?:-[a-z]+)?\.com|tiktokv\.com|tiktokv\.us|tiktokv\.eu|ibytedtos\.com|byteoversea\.com|tikwm\.com)$/i

/** Lien TikTok reconnu → adresse propre (vidéo, photo, lien court), sinon null. */
export function tiktokUrl(raw) {
  const s = String(raw ?? '').trim()
  let u
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { return null }
  if (!TT_HOST.test(u.hostname)) return null
  const host = u.hostname.toLowerCase().replace(/^tiktok\.com$/, 'www.tiktok.com')
  const p = u.pathname
  if (/^(?:www|m)\.tiktok\.com$/.test(host)) {
    const full = p.match(/^\/@([\w.-]+)\/(video|photo)\/(\d{5,25})\/?$/i)
    if (full) return `https://www.tiktok.com/@${full[1]}/${full[2].toLowerCase()}/${full[3]}`
    const t = p.match(/^\/t\/([\w-]{4,40})\/?$/i)
    if (t) return `https://www.tiktok.com/t/${t[1]}/`
    const v = p.match(/^\/v\/(\d{5,25})(?:\.html)?\/?$/i)
    if (v) return `https://m.tiktok.com/v/${v[1]}.html`
    return null
  }
  const short = p.match(/^\/([\w-]{4,40})\/?$/)   // vm.tiktok.com/XXXX, vt.tiktok.com/XXXX
  return short ? `https://${host}/${short[1]}/` : null
}

/** Réponse du service → { ok, url, user, id, duration } ou { ok: false, error }. Pure. */
export function pickVideo(j) {
  if (!j || typeof j !== 'object') return { ok: false, error: 'réponse illisible' }
  if (j.code !== 0 || !j.data) {
    const msg = String(j.msg || '')
    if (/limit/i.test(msg)) return { ok: false, error: 'trop de demandes, réessaie dans quelques secondes', retry: true }
    return { ok: false, error: msg ? `vidéo introuvable (${msg})` : 'vidéo introuvable (supprimée, privée ou lien invalide)' }
  }
  const d = j.data
  if (Array.isArray(d.images) && d.images.length) return { ok: false, error: 'c’est un diaporama de photos, pas une vidéo' }
  for (const cand of [d.hdplay, d.play]) {
    if (!cand || typeof cand !== 'string') continue
    let u
    try { u = new URL(cand, 'https://www.tikwm.com') } catch { continue }
    if (u.protocol === 'https:' && VIDEO_HOST.test(u.hostname)) {
      return { ok: true, url: u.toString(), user: d.author?.unique_id ? String(d.author.unique_id) : null, id: d.id ? String(d.id) : null, duration: Number(d.duration) || null }
    }
  }
  return { ok: false, error: 'pas d’adresse de vidéo dans la réponse' }
}

/** Lien → vidéo. `get(url)` → JSON du service : injecté (le vrai appel en production, un faux dans les tests). */
export async function resolveTikTok(raw, get, wait = ms => new Promise(r => setTimeout(r, ms))) {
  const url = tiktokUrl(raw)
  if (!url) return { ok: false, error: 'pas un lien de vidéo TikTok' }
  let last = { ok: false, error: 'service TikTok injoignable' }
  for (let k = 0; k < 3; k++) {
    let j
    try { j = await get(`https://www.tikwm.com/api/?hd=1&url=${encodeURIComponent(url)}`) } catch (e) {
      last = { ok: false, error: e?.name === 'TimeoutError' ? 'le service TikTok n’a pas répondu à temps' : 'service TikTok injoignable' }
      await wait(1200 * (k + 1)); continue
    }
    const out = pickVideo(j)
    if (out.ok || !out.retry) { delete out.retry; return out }
    last = { ok: false, error: out.error }
    await wait(1200 * (k + 1))   // service gratuit : 1 demande par seconde
  }
  return last
}

export default async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST seulement' })
  try {
    const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    const { data: auth } = jwt ? await db().auth.getUser(jwt) : { data: null }
    if (!auth?.user) return res.status(200).json({ ok: false, error: 'Connexion requise' })
    const out = await resolveTikTok(bodyOf(req).url, async u => {
      const r = await fetch(u, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) })
      if (r.status === 429) return { code: -1, msg: 'limit' }
      return r.json()
    })
    return res.status(200).json(out)
  } catch (e) {
    return res.status(200).json({ ok: false, error: String(e?.message || e) })
  }
}
