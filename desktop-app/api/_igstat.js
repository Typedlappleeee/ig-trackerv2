// Stats Instagram d'un compte (Suivi des comptes, vue Reels) — UN SEUL calcul, quelle que soit l'API qui a lu le
// compte : HikerAPI (par défaut) ou Trendlytic (au choix, demande du propriétaire du 07/12/2026 : « tester cette API
// sans pour autant tester l'autre, un choix entre 2 API »). Pur, testé dans api/igstat.test.js.

export const num = (...v) => { for (const x of v) { const k = Number(x); if (Number.isFinite(k) && k >= 0 && x !== null && x !== '') return k } return null }
export const ts = v => { if (v == null) return 0; const n = Number(v); if (Number.isFinite(n)) return n > 1e12 ? n : n * 1000; const d = Date.parse(String(v)); return Number.isFinite(d) ? d : 0 }
// lien de miniature raccourci de ses paramètres inutiles (vérifié le 30/11/2026 : sans `efg` ni `ig_cache_key` l'image
// se charge toujours, sans les autres elle est refusée)
export const slim = u => String(u).replace(/([?&])(?:efg|ig_cache_key)=[^&]*/g, '$1').replace(/([?&])&+/g, '$1').replace(/[?&]$/, '')

/** Sens d'une réponse HikerAPI d'après son code HTTP (leur description publique : 401 clé absente ou refusée, 402
 *  « Insufficient HikerAPI balance », 404 introuvable). 'none' est la SEULE réponse nette « ça n'existe pas » ; 'credit' =
 *  le fournisseur nous refuse (solde épuisé, clé) ; 'retry' = à retenter (429, panne) ; 'fail' = autre refus. Un refus
 *  n'est JAMAIS un compte introuvable (25/12/2026 : solde à zéro → tous les comptes affichés « Compte introuvable »). Pure. */
export function hikerVerdict(status) {
  const n = Number(status)
  if (n >= 200 && n < 300) return 'ok'
  if (n === 404) return 'none'
  if (n === 401 || n === 402 || n === 403) return 'credit'
  if (n === 429 || n >= 500) return 'retry'
  return 'fail'
}

/** Liens en bio d'un profil Instagram (HikerAPI : `bio_links[].url`, et l'ancien `external_url`) → adresses sans
 *  https://, sans www. ni / final, en minuscules, sans doublon, 5 au plus. [] = aucun lien ; absent du profil = inconnu
 *  (null). Lien en bio (demande du propriétaire, 12/12/2026 : « une mention lien en bio doit se montrer sur les comptes
 *  où y a ça »). Pur. */
export function bioUrls(user) {
  if (!user || typeof user !== 'object') return null
  if (!('bio_links' in user) && !('external_url' in user)) return null
  const raw = [...(Array.isArray(user.bio_links) ? user.bio_links.map(b => b?.url ?? b?.lynx_url) : []), user.external_url]
  const out = []
  for (const u of raw) {
    const k = String(u ?? '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
    if (k && /\./.test(k) && !out.includes(k)) out.push(k)
  }
  return out.slice(0, 5)
}

/** profil { followers, following, media, private, bio? } + Reels [{ code, at (ms), views, likes, comments, thumb }] + Stories
 *  { count, link, lastAt } → stats du compte (format lu par compactStat côté app). */
export function buildStat(username, profile, reels, story, now = Date.now()) {
  // miniatures : TOUS les Reels des 72 dernières heures et les winners de la semaine (≥ 10 000 vues)
  const withThumb = new Set(reels.filter(r => r.thumb && now - r.at <= 7 * 864e5 && (r.views >= 10000 || now - r.at <= 72 * 3600_000)).map(r => r.code))
  const d24 = reels.filter(r => now - r.at <= 24 * 3600_000), d48 = reels.filter(r => now - r.at <= 48 * 3600_000)
  return {
    username, followers: profile.followers ?? null, following: profile.following ?? null, media: profile.media ?? null,
    reels24: d24.length, views24: d24.reduce((n, r) => n + r.views, 0),
    viral48: d48.filter(r => r.views >= 5000).sort((a, b) => b.views - a.views).slice(0, 3),
    topReel: reels.slice().sort((a, b) => b.views - a.views)[0] ?? null,
    story: story.count > 0, storyLink: !!story.link, storyAt: story.count > 0 ? story.lastAt : null,
    private: !!profile.private,
    ...(Array.isArray(profile.bio) ? { bio: profile.bio } : {}),
    recent: reels.slice().sort((p, q) => q.at - p.at).slice(0, 12).map(r => ({ at: r.at, views: r.views, code: r.code, ...(r.likes != null ? { likes: r.likes } : {}), ...(r.comments != null ? { comments: r.comments } : {}), ...(withThumb.has(r.code) ? { thumb: slim(r.thumb) } : {}) })),
    at: new Date(now).toISOString(),
  }
}

/** Réponses Trendlytic (/api/reels/{u}, /api/stories/{u}) → stats. Les marqueurs `missing` / `private` viennent des
 *  erreurs 404 user_not_found / 403 user_private. Pur. */
export function fromTrendlytic(username, reelsJ, storiesJ, now = Date.now()) {
  if (reelsJ?.missing) return { username, missing: true, at: new Date(now).toISOString() }
  if (reelsJ?.private) return buildStat(username, { private: true }, [], { count: 0, link: false, lastAt: null }, now)
  const items = Array.isArray(reelsJ?.reels) ? reelsJ.reels : []
  const reels = items.map(m => ({ code: String(m.shortcode ?? ''), at: ts(m.taken_at), views: num(m.views) ?? 0, likes: num(m.likes), comments: num(m.comments), thumb: m.thumbnail_url ?? null })).filter(r => r.code && r.at)
  const st = Array.isArray(storiesJ?.stories) ? storiesJ.stories : []
  const count = num(storiesJ?.count) ?? st.length
  const link = (num(storiesJ?.cta_count) ?? 0) > 0 || st.some(s => s?.is_cta)
  const lastAt = st.length ? Math.max(...st.map(s => ts(s.taken_at))) : null
  return buildStat(username, { followers: num(reelsJ?.follower_count), following: num(reelsJ?.following_count), media: num(reelsJ?.media_count), private: false }, reels, { count, link, lastAt }, now)
}
