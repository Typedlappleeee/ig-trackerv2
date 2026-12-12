// Pages GetMySocial des liens CTA (demande du propriétaire, 12/12/2026 : « vérifier que le lien est bien » et « bridge
// doit se montrer sur les comptes où y a ça ») : pour chaque lien `domaine/nomducompte`, la page existe-t-elle chez
// GetMySocial, est-elle active, en mode Bridge ? Lecture SEULE de l'API publique v3 (`GET /v3/links`, curseur de 100) avec
// la clé de l'agence en variable Vercel `GETMYSOCIAL_KEY` — jamais dans le code ni dans le navigateur. Pur sauf
// `fetchGmsIndex`, testé dans api/gms.test.js.

const BASE = 'https://api.getmysocial.com/v3'

/** Lien ramené à « domaine/chemin » : minuscules, sans https://, www. ni / final. Pur. */
export function cleanLinkKey(s) {
  return String(s ?? '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
}

/** Liens de l'API (`selected_domain` + `shortcode`) → index « domaine/shortcode » → infos utiles. Pur. */
export function gmsIndex(links) {
  const idx = {}
  for (const l of Array.isArray(links) ? links : []) {
    const dom = cleanLinkKey(l?.selected_domain || l?.domain), code = cleanLinkKey(l?.shortcode)
    if (!dom || !code) continue
    idx[`${dom}/${code}`] = { type: String(l.type ?? ''), mode: String(l.deeplink_mode ?? ''), active: (l.status ?? 'active') === 'active' }
  }
  return idx
}

/** Liens demandés → { lien : infos | null } (null = aucune page GetMySocial à cette adresse). Pur. */
export function gmsLookup(idx, wanted) {
  const out = {}
  for (const w of wanted) { const k = cleanLinkKey(w); if (k) out[k] = idx[k] ?? null }
  return out
}

/** Tous les liens du compte GetMySocial (curseur, 30 pages de 100 au plus) → index. Garde 5 min en mémoire. */
let cache = null
export async function fetchGmsIndex(key, fetchImpl = fetch, now = Date.now()) {
  if (cache && cache.key === key && now - cache.at < 5 * 60_000) return cache.idx
  const all = []
  let cur = null
  for (let p = 0; p < 30; p++) {
    const r = await fetchImpl(`${BASE}/links?limit=100${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`, { headers: { Authorization: `Bearer ${key}`, accept: 'application/json' }, signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'clé GetMySocial refusée' : `GetMySocial ${r.status}`)
    const j = await r.json()
    all.push(...(Array.isArray(j?.data) ? j.data : []))
    if (!j?.has_more || !j?.next_cursor) break
    cur = j.next_cursor
  }
  const idx = gmsIndex(all)
  cache = { key, at: now, idx }
  return idx
}
