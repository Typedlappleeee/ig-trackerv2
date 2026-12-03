// Liens de PARTAGE Instagram (« instagram.com/share/… », demande du propriétaire du 03/12/2026 : « il faut que les
// liens share marchent aussi dans Genjutsu ») → vrai lien du Reel / du post.
//   POST /api/ig-share { url }   Authorization: Bearer <session Supabase>
//     → { ok: true, url: 'https://www.instagram.com/reel/<code>/', code } | { ok: false, error }
// Un lien de partage est une simple redirection d'Instagram vers /reel/<code>/ (vérifié le 03/12/2026). Le navigateur
// ne peut pas la lire (CORS) : le serveur la suit, SANS jamais quitter instagram.com (anti-SSRF), et ne renvoie que le
// code du Reel. Aucune clé, aucun compte Instagram : c'est l'adresse publique que le lien ouvre dans un navigateur.
import { db, bodyOf } from './_bank.js'

const IG_HOST = /^(?:www\.)?instagram\.com$/i
const MEDIA = /\/(?:reel|reels|p|tv)\/([\w-]{5,40})(?:[/?#]|$)/i

/** Lien de partage reconnu → adresse normalisée (https://www.instagram.com/share/…), sinon null. */
export function shareUrl(raw) {
  const s = String(raw ?? '').trim()
  let u
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { return null }
  if (!IG_HOST.test(u.hostname)) return null
  const m = u.pathname.match(/^\/share\/((?:(?:reel|reels|p|tv|v)\/)?[\w-]{4,80})\/?$/i)
  return m ? `https://www.instagram.com/share/${m[1]}` : null
}
/** Code du Reel / post dans une adresse d'Instagram (/reel/CODE, /reels/CODE, /p/CODE, /tv/CODE), y compris derrière la
 *  page de connexion (« /accounts/login/?next=/reel/CODE/ »). null sinon. */
export function mediaCode(u) {
  const direct = u.pathname.match(MEDIA)?.[1]
  if (direct) return direct
  const next = u.searchParams.get('next')
  return next ? (next.match(MEDIA)?.[1] ?? null) : null
}
/** Suit les redirections du lien de partage (4 au plus) sans quitter instagram.com.
 *  `get(url)` → { status, location } : injecté (le vrai appel réseau en production, un faux dans les tests). */
export async function resolveShare(raw, get) {
  let url = shareUrl(raw)
  if (!url) return { ok: false, error: 'pas un lien de partage Instagram' }
  for (let hop = 0; hop < 4; hop++) {
    const r = await get(url)
    if (!(r.status >= 300 && r.status < 400 && r.location)) {
      return { ok: false, error: r.status === 404 || r.status === 200 ? 'lien de partage introuvable (supprimé, expiré ou privé)' : `Instagram n’a pas donné le Reel (HTTP ${r.status})` }
    }
    let next
    try { next = new URL(r.location, url) } catch { return { ok: false, error: 'redirection illisible' } }
    if (next.protocol !== 'https:' || !IG_HOST.test(next.hostname)) return { ok: false, error: 'redirection hors d’Instagram refusée' }
    const code = mediaCode(next)
    if (code) return { ok: true, code, url: `https://www.instagram.com/reel/${code}/` }
    url = next.toString()
  }
  return { ok: false, error: 'trop de redirections' }
}

export default async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST seulement' })
  try {
    const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    const { data: auth } = jwt ? await db().auth.getUser(jwt) : { data: null }
    if (!auth?.user) return res.status(200).json({ ok: false, error: 'Connexion requise' })
    const out = await resolveShare(bodyOf(req).url, async u => {
      const r = await fetch(u, { method: 'GET', redirect: 'manual', headers: { accept: 'text/html' }, signal: AbortSignal.timeout(10_000) })
      return { status: r.status, location: r.headers.get('location') }
    })
    return res.status(200).json(out)
  } catch (e) {
    return res.status(200).json({ ok: false, error: e?.name === 'TimeoutError' ? 'Instagram n’a pas répondu à temps' : String(e?.message || e) })
  }
}
