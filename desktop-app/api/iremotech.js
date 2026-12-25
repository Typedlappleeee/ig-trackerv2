// Proxy serverless iRemoTech (Device API) — garde la clé API côté serveur et
// évite le CORS navigateur. Utilisé par la sous-app Blowsome (Phone Farm).
//
// Config Vercel requise :
//   IREMOTECH_API_KEY   = irt_live_<key_id>_<secret>   (créée dans leur dashboard)
//   IREMOTECH_API_BASE  = https://api.iremotech.com/v1 (optionnel, défaut ci-dessous)
//
// Le client POST { op, deviceId?, body?, filename?, mediaUrl? } ; on relaie vers
// l'API iRemoTech. Snapshot renvoyé en data URL base64 (JPEG). Upload média :
// on télécharge le fichier de la banque Supabase (garde anti-SSRF) puis on POST
// les octets bruts sur /devices/{id}/media.

import { fetchMediaFollow } from './_ssrf.js'
import { num, ts, buildStat, fromTrendlytic, bioUrls, hikerVerdict } from './_igstat.js'
import { fetchGmsIndex, gmsLookup, cleanLinkKey } from './_gms.js'


const BASE = (process.env.IREMOTECH_API_BASE || 'https://api.iremotech.com/v1').replace(/\/$/, '')

async function jsonOr(res) { try { return await res.json() } catch { return null } }

export default async (req, res) => {
  if (req.method === 'GET') return res.status(200).json({ ok: true, base: BASE })
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })

  const { op, deviceId, body, filename, mediaUrl, apiKey } = req.body ?? {}
  // Clé : d'abord celle envoyée par le client (config par agence dans ScaleFlow),
  // sinon la variable d'env Vercel globale (fallback optionnel).
  const KEY = (typeof apiKey === 'string' && apiKey.trim()) ? apiKey.trim() : process.env.IREMOTECH_API_KEY
  if (!KEY) return res.status(200).json({ ok: false, error: 'Clé iRemoTech absente : colle ta clé API dans ScaleFlow (Phone Farm → ⚙) ou définis IREMOTECH_API_KEY sur Vercel.' })
  const auth = { Authorization: `Bearer ${KEY}` }
  const dev = encodeURIComponent(String(deviceId ?? ''))

  try {
    if (op === 'devices') {
      const r = await fetch(`${BASE}/devices`, { headers: auth, signal: AbortSignal.timeout(20000) })
      return res.status(200).json({ ok: r.ok, status: r.status, data: await jsonOr(r) })
    }
    if (op === 'usage') {
      const r = await fetch(`${BASE}/usage`, { headers: auth, signal: AbortSignal.timeout(20000) })
      return res.status(200).json({ ok: r.ok, status: r.status, data: await jsonOr(r) })
    }
    if (op === 'snapshot') {
      const r = await fetch(`${BASE}/devices/${dev}/snapshot`, { headers: auth, signal: AbortSignal.timeout(25000) })
      if (!r.ok) {
        // On remonte le corps réel d'iRemoTech (souvent un JSON { error, message })
        // pour diagnostiquer un 503 « device offline » vs autre chose.
        let detail = ''
        try { detail = (await r.text()).slice(0, 300) } catch { /* ignore */ }
        return res.status(200).json({ ok: false, status: r.status, error: `snapshot ${r.status}${detail ? ` — ${detail}` : ''}` })
      }
      const buf = Buffer.from(await r.arrayBuffer())
      return res.status(200).json({ ok: true, dataUrl: `data:image/jpeg;base64,${buf.toString('base64')}` })
    }
    if (op === 'action') {
      const r = await fetch(`${BASE}/devices/${dev}/actions`, {
        method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(20000),
      })
      return res.status(200).json({ ok: r.ok, status: r.status, data: await jsonOr(r) })
    }
    // Automations iRemoTech (scope « automations ») : list_accounts / account_status / warm_up, puis suivi des jobs.
    if (op === 'automation') {
      const r = await fetch(`${BASE}/devices/${dev}/automations`, {
        method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(20000),
      })
      // Retry-After (secondes) transmis : « automation ran too recently » (429) → l'appli sait combien attendre
      return res.status(200).json({ ok: r.ok, status: r.status, retryAfter: Number(r.headers.get('retry-after')) || null, data: await jsonOr(r) })
    }
    if (op === 'jobs') {
      const limit = Math.max(1, Math.min(100, Number(req.body?.limit) || 50))
      const r = await fetch(`${BASE}/devices/${dev}/automations?limit=${limit}`, { headers: auth, signal: AbortSignal.timeout(20000) })
      return res.status(200).json({ ok: r.ok, status: r.status, data: await jsonOr(r) })
    }
    if (op === 'job') {
      const id = String(req.body?.jobId ?? '')
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return res.status(200).json({ ok: false, error: 'job invalide' })
      const r = await fetch(`${BASE}/automations/${encodeURIComponent(id)}`, { headers: auth, signal: AbortSignal.timeout(20000) })
      return res.status(200).json({ ok: r.ok, status: r.status, data: await jsonOr(r) })
    }
    // Profils Instagram des comptes iRemoTech (photo, abonnés, abonnements, publications) via HikerAPI.
    // Secours quand l'edge function Supabase n'est pas déployée. Clé iRemoTech vérifiée (réservé aux clients
    // iRemoTech), 30 comptes max par appel ; HIKERAPI_KEY doit être définie sur Vercel.
    if (op === 'profiles') {
      const hk = process.env.HIKERAPI_KEY
      if (!hk) return res.status(200).json({ ok: false, error: 'HIKERAPI_KEY absente sur Vercel' })
      const chk = await fetch(`${BASE}/devices`, { headers: auth, signal: AbortSignal.timeout(15000) })
      if (!chk.ok) return res.status(200).json({ ok: false, error: 'clé iRemoTech refusée' })
      const list = [...new Set((Array.isArray(req.body?.usernames) ? req.body.usernames : []).map(u => String(u ?? '').toLowerCase().replace(/^@/, '').trim()).filter(u => /^[a-z0-9._]{1,30}$/.test(u)))].slice(0, 30)
      const profiles = {}
      await Promise.all(list.map(async u => {
        try {
          const r = await fetch(`https://api.hikerapi.com/v1/user/by/username?username=${encodeURIComponent(u)}`, { headers: { 'x-access-key': hk, accept: 'application/json' }, signal: AbortSignal.timeout(15000) })
          const j = r.ok ? await r.json() : null
          const x = j?.user ?? j
          if (!x || !(x.pk || x.username)) { profiles[u] = null; return }
          const num = v => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null)
          profiles[u] = { username: u, full_name: x.full_name || null, profile_pic: x.profile_pic_url_hd || x.profile_pic_url || null, followers: num(x.follower_count), following: num(x.following_count), media_count: num(x.media_count), is_verified: !!x.is_verified, at: new Date().toISOString() }
        } catch { profiles[u] = null }
      }))
      return res.status(200).json({ ok: true, profiles })
    }
    // Compte (@) qui a publié chaque Reel / post, à partir de son code (lien instagram.com/reel/<code>) — HikerAPI, passe
    // les Reels restreints (âge / pays) que l'oEmbed public refuse. 1 requête par lien, 25 liens max par appel.
    // Pages GetMySocial des liens CTA (lecture seule) : existe / active / mode Bridge — affiché sur les comptes du Suivi
    // et vérifié avant de mettre un lien en bio. Même garde que « stats » : clé iRemoTech valide. Clé GetMySocial =
    // variable Vercel GETMYSOCIAL_KEY ; sans elle, `no_key` (rien n'est affiché).
    if (op === 'gms') {
      const gk = process.env.GETMYSOCIAL_KEY
      if (!gk) return res.status(200).json({ ok: false, error: 'no_key' })
      const chk = await fetch(`${BASE}/devices`, { headers: auth, signal: AbortSignal.timeout(15000) })
      if (!chk.ok) return res.status(200).json({ ok: false, error: 'clé iRemoTech refusée' })
      const wanted = [...new Set((Array.isArray(req.body?.links) ? req.body.links : []).map(cleanLinkKey).filter(l => /^[a-z0-9.-]+\.[a-z]{2,}\/[a-z0-9._-]{1,80}$/.test(l)))].slice(0, 800)
      try {
        const idx = await fetchGmsIndex(gk)
        return res.status(200).json({ ok: true, links: gmsLookup(idx, wanted) })
      } catch (e) { return res.status(200).json({ ok: false, error: e instanceof Error ? e.message : String(e) }) }
    }
    if (op === 'owners') {
      const hk = process.env.HIKERAPI_KEY
      if (!hk) return res.status(200).json({ ok: false, error: 'HIKERAPI_KEY absente sur Vercel' })
      const chk = await fetch(`${BASE}/devices`, { headers: auth, signal: AbortSignal.timeout(15000) })
      if (!chk.ok) return res.status(200).json({ ok: false, error: 'clé iRemoTech refusée' })
      const codes = [...new Set((Array.isArray(req.body?.codes) ? req.body.codes : []).map(c => String(c ?? '').trim()).filter(c => /^[A-Za-z0-9_-]{5,40}$/.test(c)))].slice(0, 25)
      const owners = {}
      await Promise.all(codes.map(async code => {
        for (let a = 0; a < 2; a++) {
          try {
            const r = await fetch(`https://api.hikerapi.com/v1/media/by/code?${new URLSearchParams({ code })}`, { headers: { 'x-access-key': hk, accept: 'application/json' }, signal: AbortSignal.timeout(15000) })
            if (r.ok) { const j = await r.json().catch(() => null); owners[code] = j?.user?.username ?? j?.owner?.username ?? null; return }
            if (r.status !== 429 && r.status < 500) { owners[code] = null; return }
          } catch { /* relance */ }
          await new Promise(r => setTimeout(r, 1200))
        }
        owners[code] = null
      }))
      return res.status(200).json({ ok: true, owners })
    }
    // Stats Instagram (HikerAPI) des comptes iRemoTech : abonnés, Reels publiés ces 24 h et leurs vues, Reels > 5 000 vues
    // en 48 h, Story active (et lien) — 3 requêtes HikerAPI par compte, 8 comptes max par appel (temps Vercel).
    // Comptes qui ont publié des Reels (demande du propriétaire, 04/12/2026 : retrouver le @ derrière une liste de liens
    // de veille). L'embed public d'Instagram ne donne rien pour les comptes restreints ; le fournisseur de données de
    // l'appli (HikerAPI, /v1/media/by/code puis /v1/media/by/url — comme la fiche d'un Reel de la Veille) le donne.
    // Même garde que « stats » : clé iRemoTech valide, 10 codes par appel. null = Reel introuvable ; absent = pas de
    // réponse fiable du fournisseur (à relire plus tard).
    if (op === 'owners') {
      const hk = process.env.HIKERAPI_KEY
      if (!hk) return res.status(200).json({ ok: false, error: 'HIKERAPI_KEY absente sur Vercel' })
      const chk = await fetch(`${BASE}/devices`, { headers: auth, signal: AbortSignal.timeout(15000) })
      if (!chk.ok) return res.status(200).json({ ok: false, error: 'clé iRemoTech refusée' })
      const codes = [...new Set((Array.isArray(req.body?.codes) ? req.body.codes : []).map(c => String(c ?? '').trim()).filter(c => /^[A-Za-z0-9_-]{5,40}$/.test(c)))].slice(0, 10)
      const FAIL = Symbol('fail')
      // null = réponse NETTE « n'existe pas » (404) ; solde épuisé / clé refusée (401, 402, 403) → `credit` et FAIL
      let credit = false
      const hget = async (path, params) => {
        for (let a = 0; a < 2; a++) {
          if (credit) return FAIL
          try {
            const r = await fetch(`https://api.hikerapi.com${path}?${new URLSearchParams(params)}`, { headers: { 'x-access-key': hk, accept: 'application/json' }, signal: AbortSignal.timeout(15000) })
            const v = hikerVerdict(r.status)
            if (v === 'ok') return await r.json().catch(() => FAIL)
            if (v === 'none') return null
            if (v === 'credit') { credit = true; return FAIL }
            if (v === 'fail') return FAIL
          } catch { /* relance */ }
          if (a === 0) await new Promise(r => setTimeout(r, 1500))
        }
        return FAIL
      }
      const owners = {}
      await Promise.all(codes.map(async code => {
        let m = await hget('/v1/media/by/code', { code })
        if (!m || typeof m !== 'object') { const alt = await hget('/v1/media/by/url', { url: `https://www.instagram.com/p/${code}/` }); if (alt !== null || m !== FAIL) m = alt }
        if (m === FAIL) return
        const u = m && typeof m === 'object' ? (m.user?.username ?? m.owner?.username) : null
        owners[code] = typeof u === 'string' && /^[A-Za-z0-9._]{1,30}$/.test(u) ? u.toLowerCase() : null
      }))
      return res.status(200).json({ ok: true, owners })
    }
    if (op === 'stats') {
      // API au choix (demande du propriétaire, 07/12/2026) : HikerAPI par défaut, Trendlytic sur demande (bouton
      // « Relire les stats » avec « Trendlytic » choisi) — même calcul des stats (api/_igstat.js)
      const tk = req.body?.provider === 'trendlytic'
      const hk = process.env.HIKERAPI_KEY, tkKey = process.env.TRENDLYTIC_KEY
      if (tk && !tkKey) return res.status(200).json({ ok: false, error: 'TRENDLYTIC_KEY absente sur Vercel : ajoute la clé Trendlytic dans les variables du projet puis redéploie' })
      if (!tk && !hk) return res.status(200).json({ ok: false, error: 'HIKERAPI_KEY absente sur Vercel' })
      const chk = await fetch(`${BASE}/devices`, { headers: auth, signal: AbortSignal.timeout(15000) })
      if (!chk.ok) return res.status(200).json({ ok: false, error: 'clé iRemoTech refusée' })
      const list = [...new Set((Array.isArray(req.body?.usernames) ? req.body.usernames : []).map(u => String(u ?? '').toLowerCase().replace(/^@/, '').trim()).filter(u => /^[a-z0-9._]{1,30}$/.test(u)))].slice(0, tk ? 2 : 8)
      if (tk) {
        // Trendlytic lit le profil comme un navigateur : 30 s à 1 min 40 par lecture, 5 lectures à la fois au plus
        // chez eux → 2 comptes par appel (Reels + Stories en parallèle = 4 lectures), délai de la fonction : 300 s
        const TFAIL = Symbol('fail')
        let noTokens = false
        const tget = async path => {
          try {
            const r = await fetch(`https://data.trendlytic.net${path}`, { headers: { 'X-Api-Key': tkKey, accept: 'application/json' }, signal: AbortSignal.timeout(280_000) })
            const j = await r.json().catch(() => null)
            if (r.ok && j) return j
            const code = j?.detail?.code
            if (code === 'user_not_found') return { missing: true }
            if (code === 'user_private') return { private: true }
            if (code === 'no_tokens') noTokens = true
            return TFAIL
          } catch { return TFAIL }
        }
        const stats = {}
        await Promise.all(list.map(async u => {
          const [reels, stories] = await Promise.all([tget(`/api/reels/${encodeURIComponent(u)}?limit=12`), tget(`/api/stories/${encodeURIComponent(u)}`)])
          if (reels === TFAIL) { stats[u] = null; return }                       // lecture précédente gardée
          if (reels.missing || reels.private) { stats[u] = fromTrendlytic(u, reels, null); return }
          if (stories === TFAIL || stories.missing || stories.private) { stats[u] = null; return }   // pas de « sans Story » à tort
          stats[u] = fromTrendlytic(u, reels, stories)
        }))
        if (noTokens && !Object.values(stats).some(Boolean)) return res.status(200).json({ ok: false, error: 'Trendlytic : plus de jetons sur la clé' })
        return res.status(200).json({ ok: true, stats, provider: 'trendlytic' })
      }
      // FAIL = pas de réponse fiable (limite de débit, panne, délai dépassé) : à ne JAMAIS confondre avec « introuvable »
      // (null = réponse nette du fournisseur) — sinon un compte bien vivant passait « Compte introuvable » un jour chargé
      const FAIL = Symbol('fail')
      // null = réponse NETTE « n'existe pas » (404) ; solde épuisé / clé refusée (401, 402, 403) → `credit` et FAIL
      let credit = false
      const hget = async (path, params) => {
        for (let a = 0; a < 2; a++) {
          if (credit) return FAIL
          try {
            const r = await fetch(`https://api.hikerapi.com${path}?${new URLSearchParams(params)}`, { headers: { 'x-access-key': hk, accept: 'application/json' }, signal: AbortSignal.timeout(15000) })
            const v = hikerVerdict(r.status)
            if (v === 'ok') return await r.json().catch(() => FAIL)
            if (v === 'none') return null
            if (v === 'credit') { credit = true; return FAIL }
            if (v === 'fail') return FAIL
          } catch { /* relance */ }
          if (a === 0) await new Promise(r => setTimeout(r, 1500))
        }
        return FAIL
      }
      const now = Date.now()
      const stats = {}
      await Promise.all(list.map(async u => {
        try {
          const p = await hget('/v1/user/by/username', { username: u })
          if (p === FAIL) { stats[u] = null; return }   // la lecture précédente du compte est gardée
          if (p === null) { stats[u] = { username: u, missing: true, at: new Date().toISOString() }; return }   // 404 : le compte n'existe pas
          const x = p?.user ?? p
          if (!x || !(x.pk || x.username)) { stats[u] = null; return }   // réponse sans profil : pas « introuvable », lecture précédente gardée
          const pk = String(x.pk ?? x.id ?? '')
          const [clips, stories] = await Promise.all([pk ? hget('/v1/user/clips/chunk', { user_id: pk }) : null, pk ? hget('/v1/user/stories', { user_id: pk }) : null])
          if (clips === FAIL || stories === FAIL) { stats[u] = null; return }   // Reels / Story pas lus : pas de « 0 Reel » ni de « sans Story » à tort
          const items = Array.isArray(clips) ? (Array.isArray(clips[0]) ? clips[0] : clips.filter(i => i && typeof i === 'object' && !Array.isArray(i))) : Array.isArray(clips?.items) ? clips.items : []
          const reels = items.map(m => ({ code: String(m.code ?? ''), at: ts(m.taken_at ?? m.taken_at_ts), views: num(m.play_count, m.view_count, m.ig_play_count) ?? 0, likes: num(m.like_count), comments: num(m.comment_count), thumb: m.thumbnail_url ?? m?.image_versions2?.candidates?.[0]?.url ?? null })).filter(r => r.code && r.at)
          const st = Array.isArray(stories) ? stories : Array.isArray(stories?.items) ? stories.items : []
          // sticker lien = stickers[].story_link.url (vu en vrai le 27/11/2026 : type « gif », lien dans story_link)
          const hasLink = st.some(s => (Array.isArray(s.links) && s.links.length) || (Array.isArray(s.story_link_stickers) && s.story_link_stickers.length) || (Array.isArray(s.stickers) && s.stickers.some(k => k?.story_link?.url || /link/i.test(String(k?.type ?? k?.extra?.type ?? '')))))
          const bio = bioUrls(x)   // liens en bio (null = le fournisseur ne les donne pas)
          stats[u] = buildStat(u, { followers: num(x.follower_count), following: num(x.following_count), media: num(x.media_count), private: !!x.is_private, ...(bio ? { bio } : {}) },
            reels, { count: st.length, link: hasLink, lastAt: st.length ? Math.max(...st.map(s => ts(s.taken_at))) : null }, now)
        } catch { stats[u] = null }
      }))
      // solde HikerAPI épuisé (ou clé refusée) : RIEN n'est marqué introuvable ; la page bascule sur Trendlytic (`code`).
      // `ok` reste vrai avec des stats vides : un onglet resté sur une ancienne version n'écrit alors rien, au lieu de
      // se replier sur la fonction Supabase (même fournisseur, qui répondrait « introuvable » pour chaque compte).
      if (credit && !Object.values(stats).some(Boolean)) return res.status(200).json({ ok: true, stats: {}, credit: true, code: 'provider_credit', error: 'HikerAPI : solde épuisé ou clé refusée — aucune stat lue' })
      return res.status(200).json({ ok: true, stats, ...(credit ? { credit: true } : {}) })
    }
    // État des deux API de stats (gratuit : /sys/balance de HikerAPI n'est pas facturé) — la page s'en sert pour savoir
    // si des « introuvables » récents viennent d'un solde épuisé, et pour basculer sur Trendlytic sans attendre.
    if (op === 'statsHealth') {
      const hk = process.env.HIKERAPI_KEY
      const chk = await fetch(`${BASE}/devices`, { headers: auth, signal: AbortSignal.timeout(15000) })
      if (!chk.ok) return res.status(200).json({ ok: false, error: 'clé iRemoTech refusée' })
      let hiker = 'unknown'
      if (!hk) hiker = 'down'
      else try {
        const r = await fetch('https://api.hikerapi.com/sys/balance', { headers: { 'x-access-key': hk, accept: 'application/json' }, signal: AbortSignal.timeout(15000) })
        const v = hikerVerdict(r.status)
        if (v === 'credit') hiker = 'down'
        else if (v === 'ok') { const j = await r.json().catch(() => null); hiker = j && Number.isFinite(Number(j.requests)) ? (Number(j.requests) > 0 ? 'ok' : 'down') : 'unknown' }
      } catch { /* inconnu */ }
      return res.status(200).json({ ok: true, hiker, trendlytic: !!process.env.TRENDLYTIC_KEY })
    }
    if (op === 'media') {
      // Deux sources : fileData (base64, fichier PC ≤ ~4 Mo) OU mediaUrl (banque Supabase).
      let bytes
      if (typeof req.body?.fileData === 'string' && req.body.fileData) {
        try { bytes = Buffer.from(req.body.fileData, 'base64') }
        catch (e) { return res.status(200).json({ ok: false, error: `base64 invalide: ${e?.message ?? e}` }) }
      } else {
        let dl
        try { dl = await fetchMediaFollow(mediaUrl) }
        catch (e) { return res.status(200).json({ ok: false, error: `média refusé: ${e?.message ?? e}` }) }
        if (!dl.ok) return res.status(200).json({ ok: false, error: `fetch média ${dl.status}` })
        bytes = Buffer.from(await dl.arrayBuffer())
      }
      // Flux RECOMMANDÉ par iRemoTech (doc du 25/11/2026) : ticket d'envoi (un par fichier, 300 Mo) puis envoi direct ;
      // l'ancien POST /media (obsolète, 100 Mo) reste en secours. 429 / 5xx → nouvel essai (Retry-After respecté).
      const name = encodeURIComponent(filename || 'video.mp4')
      const t0 = Date.now()
      const left = () => 55000 - (Date.now() - t0)
      const wait = (ms) => new Promise(r => setTimeout(r, ms))
      let last = { ok: false, status: 0, data: null }
      for (let attempt = 0; attempt < 3 && left() > 8000; attempt++) {
        let r
        try {
          const tk = await fetch(`${BASE}/devices/${dev}/media/ticket`, { method: 'POST', headers: auth, signal: AbortSignal.timeout(Math.min(15000, left())) })
          const tj = tk.ok ? await jsonOr(tk) : null
          if (tj && tj.upload_url && tj.ticket && (!tj.max_bytes || bytes.length <= tj.max_bytes)) {
            r = await fetch(`${tj.upload_url}${tj.upload_url.includes('?') ? '&' : '?'}filename=${name}`, {
              method: 'POST', headers: { Authorization: `Bearer ${tj.ticket}`, 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.length) },
              body: bytes, signal: AbortSignal.timeout(Math.max(5000, left())),
            })
          } else {
            r = await fetch(`${BASE}/devices/${dev}/media?filename=${name}`, {
              method: 'POST', headers: { ...auth, 'Content-Type': 'application/octet-stream' },
              body: bytes, signal: AbortSignal.timeout(Math.max(5000, left())),
            })
          }
        } catch (e) { last = { ok: false, status: 0, data: { error: e?.message ?? String(e) } }; await wait(2000); continue }
        last = { ok: r.ok, status: r.status, data: await jsonOr(r) }
        if (r.ok || (r.status !== 429 && r.status < 500)) break
        const ra = Number(r.headers.get('retry-after'))
        await wait(Math.min(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 3000 * (attempt + 1), Math.max(0, left() - 6000)))
      }
      return res.status(200).json(last)
    }
    return res.status(400).json({ ok: false, error: `op inconnu: ${op}` })
  } catch (e) {
    return res.status(200).json({ ok: false, error: (e && e.message) ? e.message : String(e) })
  }
}

// maxDuration défini dans vercel.json (clé functions).
export const config = { maxDuration: 60 }
