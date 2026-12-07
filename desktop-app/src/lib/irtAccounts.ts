// Onglet « Comptes » du studio iRemoTech : tout est relu depuis l'historique des jobs iRemoTech (scan des comptes,
// statut, warm-up) — partagé avec toute l'équipe sans table — plus les profils Instagram (photo, abonnés…).
import type { IrtJob } from './iremotech'
import { supabase } from './supabase'

// Indicateurs du statut Instagram, santé et éligibilité « Trial » : règles pures dans irtIgStatus.ts (reprises ici).
import { healthOf, trialEligible, type Health } from './irtIgStatus'
export { STATE_LABELS, healthOf, trialEligible, type Health } from './irtIgStatus'

/** Faux comptes = lignes secondaires lues sous un compte dans Instagram (« • 1 notification », « 3 likes and
 *  4 more », « 1 follow and 4 more », « 2 new messages »…) → jamais des comptes. */
export function isJunkUsername(u: string): boolean {
  const t = u.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._]/g, '')
  // « 3 likes », « 2 follows »… lus sans la suite (« and 4 more ») : chiffre + mot de notification = jamais un compte
  if (/^\d+(likes?|follows?|comments?|notifications?|messages?|mentions?|replies|reply)$/.test(t)) return true
  return /notification|likes?and|follows?and|commentsand|andmore$|messages?$|newposts?$|unread/.test(t)
}

const pending = (j: IrtJob) => j.status === 'queued' || j.status === 'dispatched'
const newest = (a: IrtJob, b: IrtJob) => Date.parse(b.created_at) - Date.parse(a.created_at)

/** Un iPhone = 5 comptes Instagram au maximum. */
export const MAX_ACCOUNTS_PER_PHONE = 5

export interface AccountView {
  username: string
  health: Health
  trial: boolean | null  // éligible aux Reels « Trial » (compte professionnel : monétisation verte) ; null = pas encore vérifié
  checkedAt: string | null
  warmup: { at: string; seconds: number | null; likes: number | null; reels: number | null } | null
  running: 'account_status' | 'warm_up' | null
}
export interface DeviceAccounts { accounts: AccountView[]; scannedAt: string | null; scanning: boolean }

/** Comptes d'un iPhone : dernier scan terminé (list_accounts), sinon les comptes déjà connus (`known`, cibles « @nom »). Statut et warm-up = derniers jobs terminés de chaque compte. */
export function deviceAccounts(jobs: IrtJob[], known: string[] = [], live?: { at: number; accounts: string[] } | null, o: { shared?: boolean } = {}): DeviceAccounts {
  const js = [...jobs].sort(newest)
  const lastScan = js.find(j => j.type === 'list_accounts' && j.status === 'completed')
  // `shared` : la liste PARTAGÉE de l'iPhone (celle de toutes les autres pages) fait foi dès qu'elle a des comptes — avant,
  // cette page recalculait sa propre liste à partir des lectures de CE navigateur, et montrait d'autres comptes
  // La lecture la plus RÉCENTE fait foi : iRemoTech (list_accounts) ou lecture à l'écran de l'iPhone par ScaleFlow (`live`,
  // quand iRemoTech refuse un nouveau scan trop tôt) ; un compte déconnecté de l'iPhone disparaît. Sans lecture : les
  // cibles connues. 5 comptes max par iPhone.
  const scanAt = lastScan ? Date.parse(lastScan.finished_at ?? lastScan.created_at) : 0
  const useLive = !!live && live.accounts.length > 0 && live.at > scanAt
  const src = o.shared && known.length ? known : useLive ? live!.accounts : lastScan ? ((lastScan.result?.accounts as string[] | undefined) ?? []) : known
  const names = [...new Set(src.map(u => String(u).replace(/^@/, '').toLowerCase()).filter(u => u && !isJunkUsername(u)))].slice(0, MAX_ACCOUNTS_PER_PHONE)
  const accounts: AccountView[] = names.sort().map(u => {
    const mine = js.filter(j => (j.account ?? '').toLowerCase() === u)
    const st = mine.find(j => j.type === 'account_status' && j.status === 'completed')
    const wu = mine.find(j => j.type === 'warm_up' && j.status === 'completed')
    const run = mine.find(pending)
    return {
      username: u,
      health: healthOf(st?.result?.account_state as Record<string, unknown> | undefined),
      trial: trialEligible(st?.result?.account_state as Record<string, unknown> | undefined),
      checkedAt: st?.finished_at ?? null,
      warmup: wu ? { at: wu.finished_at ?? wu.created_at, seconds: (wu.result?.session_duration_s as number) ?? null, likes: (wu.result?.likes as number) ?? null, reels: (wu.result?.reels_viewed as number) ?? null } : null,
      running: run ? (run.type as 'account_status' | 'warm_up') : null,
    }
  })
  return { accounts, scannedAt: useLive ? new Date(live!.at).toISOString() : lastScan?.finished_at ?? null, scanning: js.some(j => j.type === 'list_accounts' && pending(j)) }
}

// ── Lectures des comptes faites À L'ÉCRAN de l'iPhone par ScaleFlow (quand iRemoTech refuse un scan trop rapproché) ──
// Gardées dans ce navigateur et SIGNALÉES à toute l'appli (évènement « sf-irt-live ») : l'onglet Comptes, le Posting, la
// Story, le warm-up… affichent tous la même liste, celle de la lecture la plus récente.
export const LIVE_KEY = 'sf-irt-live-accounts'
export type LiveRead = { at: number; accounts: string[] }
export function loadLiveReads(): Record<string, LiveRead> { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || '{}') } catch { return {} } }
export function saveLiveRead(dev: string, accounts: string[]): Record<string, LiveRead> {
  const n = { ...loadLiveReads(), [dev]: { at: Date.now(), accounts: accounts.map(u => u.replace(/^@/, '').toLowerCase()) } }
  try { localStorage.setItem(LIVE_KEY, JSON.stringify(n)) } catch { /* noop */ }
  try { window.dispatchEvent(new Event('sf-irt-live')) } catch { /* hors navigateur */ }
  return n
}
/** Lecture prise PENDANT une automatisation (liste des comptes ouverte pour une bascule) : acceptée tout de suite si elle
 *  contient au moins tous les comptes actuels ; un compte qui DISPARAÎT n'est retiré qu'après 2 lectures identiques de
 *  suite (une lecture OCR incomplète ne supprime jamais un compte). Renvoie la liste à enregistrer, ou null. Pure. */
export function acceptSeenRead(current: string[], seen: string[], pending: string[] | null): { apply: string[] | null; pending: string[] | null } {
  const norm = (l: string[]) => [...new Set(l.map(u => u.replace(/^@/, '').toLowerCase()).filter(u => u && !isJunkUsername(u)))].sort()
  const cur = norm(current), now = norm(seen)
  if (!now.length) return { apply: null, pending }
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])
  if (same(cur, now)) return { apply: null, pending: null }
  if (cur.every(x => now.includes(x))) return { apply: now, pending: null }        // que des ajouts
  if (pending && same(norm(pending), now)) return { apply: now, pending: null }   // 2e lecture identique → retrait confirmé
  return { apply: null, pending: now }
}

/** Lecture la PLUS RÉCENTE d'un iPhone (iRemoTech ou écran) avec son heure : comptes en minuscules sans « @ » ; null
 *  sans lecture. Pure. */
export function latestRead(jobs: IrtJob[], live?: LiveRead | null): { at: number; accounts: string[] } | null {
  const scans = jobs.filter(j => j.type === 'list_accounts' && j.status === 'completed').sort(newest)
  const last = scans[0], scanAt = last ? Date.parse(last.finished_at ?? last.created_at) : 0
  const useLive = !!live && live.accounts.length > 0 && live.at > scanAt
  const src = useLive ? live!.accounts : last ? ((last.result?.accounts as string[] | undefined) ?? []) : null
  if (!src) return null
  return { at: useLive ? live!.at : scanAt, accounts: [...new Set(src.map(u => String(u).replace(/^@/, '').toLowerCase()).filter(u => u && !isJunkUsername(u)))].slice(0, MAX_ACCOUNTS_PER_PHONE) }
}
/** Comptes de la lecture la PLUS RÉCENTE d'un iPhone, en minuscules sans « @ » ; null sans lecture. Pure. */
export function latestAccounts(jobs: IrtJob[], live?: LiveRead | null): string[] | null { return latestRead(jobs, live)?.accounts ?? null }
/** Liste partagée d'un iPhone à remplacer par une lecture ? Seulement si la lecture est PLUS RÉCENTE que la dernière
 *  écriture de la liste (lecture plus récente d'un autre PC, « Détecter », modification à la main) et si elle change
 *  vraiment quelque chose. Sans cette règle, chaque PC réécrivait SA lecture toutes les 2 minutes : des comptes
 *  apparaissaient et disparaissaient sur toutes les pages (30/11/2026). Renvoie la nouvelle liste, ou null. Pure. */
export function readToApply(cur: string[], read: { at: number; accounts: string[] } | null, writtenAt: number): string[] | null {
  if (!read || !read.accounts.length || read.at <= writtenAt) return null
  const next = [...cur.filter(c => !c.startsWith('@')), ...read.accounts.map(u => '@' + u)]
  const same = next.length === cur.length && next.every(c => cur.includes(c))
  return same ? null : next
}

/** Comptes de la dernière lecture iRemoTech réussie (`list_accounts`), en minuscules, sans les lectures parasites. */
export function irtScannedAccounts(jobs: IrtJob[]): string[] {
  const last = [...jobs].sort(newest).find(j => j.type === 'list_accounts' && j.status === 'completed')
  return [...new Set(((last?.result?.accounts as string[] | undefined) ?? []).map(u => String(u).toLowerCase().replace(/^@/, '')).filter(u => u && !isJunkUsername(u)))]
}

/** Liste de cibles d'un iPhone recalée sur ce qu'iRemoTech a déjà lu (pas besoin de vision). null = rien à changer.
 *  - « Default » dans la liste : jailbreak vérifié → on n'y touche pas (iRemoTech n'y voit que le compte du container ouvert) ;
 *  - iPhone normal (« @… ») : la liste devient celle d'iRemoTech (déconnectés retirés, nouveaux ajoutés, 5 max) ;
 *  - liste vide ou douteuse (noms sans « @ » ni « Default ») : remplacée par les comptes iRemoTech s'il en a lu au
 *    moins 2 (un iPhone jailbreaké n'en montre qu'un). Pure. */
export function reconcileWithIrt(list: string[], accs: string[]): string[] | null {
  if (!accs.length || list.some(c => /^default$/i.test(c.trim()))) return null
  const at = accs.slice(0, MAX_ACCOUNTS_PER_PHONE).map(u => '@' + u)
  if (list.length && list.every(c => c.startsWith('@'))) {
    // iRemoTech fait foi : comptes déconnectés retirés, nouveaux ajoutés (ordre et orthographe d'origine gardés)
    const kept = list.filter(c => at.includes(c.toLowerCase()))
    const next = [...kept, ...at.filter(a => !kept.some(c => c.toLowerCase() === a))].slice(0, MAX_ACCOUNTS_PER_PHONE)
    return next.length === list.length && next.every((c, i) => c === list[i]) ? null : next
  }
  return accs.length >= 2 ? at : null
}

/** Écart entre la liste PARTAGÉE d'un iPhone normal et la dernière lecture iRemoTech (`list_accounts`) de moins de
 *  `maxAgeMs` (36 h) : comptes partis de l'iPhone (`gone`), nouveaux comptes pas encore suivis (`added`) et liste à
 *  enregistrer (`next`, règles de `reconcileWithIrt`). null = pas de lecture récente, jailbreak, ou rien à changer.
 *  Sert au bandeau « Liste des comptes pas à jour » du Suivi des comptes (demande du propriétaire, 05/12/2026 : « trop de
 *  comptes périmés et pas les nouveaux comptes ajoutés »). Pure. */
export function scanDrift(cur: string[], jobs: IrtJob[], now: number, maxAgeMs = 36 * 3600_000): { at: number; gone: string[]; added: string[]; next: string[] } | null {
  const last = [...jobs].sort(newest).find(j => j.type === 'list_accounts' && j.status === 'completed')
  if (!last) return null
  const at = Date.parse(last.finished_at ?? last.created_at)
  if (!Number.isFinite(at) || now - at > maxAgeMs) return null
  const accs = irtScannedAccounts([last])
  const next = reconcileWithIrt(cur, accs)
  if (!next) return null
  const has = (l: string[], c: string) => l.some(x => x.toLowerCase() === c.toLowerCase())
  const gone = cur.filter(c => c.startsWith('@') && !has(next, c)), added = next.filter(c => c.startsWith('@') && !has(cur, c))
  return gone.length || added.length ? { at, gone, added, next } : null
}

/** Lecture automatique des comptes d'un iPhone (`list_accounts`) due ? Oui si la dernière réussie date de plus de
 *  `maxAgeMs` (12 h : au moins 2 fois par jour), sauf si une lecture tourne ou a été tentée récemment. Pure. */
export function scanDue(jobs: IrtJob[], now: number, triedAt: number, maxAgeMs = 12 * 3600_000): boolean {
  const da = deviceAccounts(jobs)
  const old = !da.scannedAt || now - Date.parse(da.scannedAt) > maxAgeMs
  return !da.scanning && old && now - triedAt > maxAgeMs
}

/** Date (ms) où le compte est APPARU sur l'iPhone d'après les lectures iRemoTech : 1re lecture réussie qui le contient,
 *  à condition qu'une lecture plus ancienne ne le contienne pas (sinon on ne sait pas : null). Pure. */
export function accountAddedAt(jobs: IrtJob[], username: string): number | null {
  const u = username.replace(/^@/, '').toLowerCase()
  const scans = jobs.filter(j => j.type === 'list_accounts' && j.status === 'completed').sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
  const has = (j: IrtJob) => ((j.result?.accounts as string[] | undefined) ?? []).some(x => String(x).replace(/^@/, '').toLowerCase() === u)
  const first = scans.findIndex(has)
  if (first <= 0) return null
  return Date.parse(scans[first].finished_at ?? scans[first].created_at)
}
/** 1re lecture iRemoTech réussie (list_accounts) qui contient le compte : il est connecté AU MOINS depuis cette date. Pure. */
export function accountFirstSeenAt(jobs: IrtJob[], username: string): number | null {
  const u = username.replace(/^@/, '').toLowerCase()
  let best: number | null = null
  for (const j of jobs) {
    if (j.type !== 'list_accounts' || j.status !== 'completed') continue
    if (!((j.result?.accounts as string[] | undefined) ?? []).some(x => String(x).replace(/^@/, '').toLowerCase() === u)) continue
    const t = Date.parse(j.finished_at ?? j.created_at)
    if (Number.isFinite(t) && (best == null || t < best)) best = t
  }
  return best
}
/** Depuis combien de jours le compte est connecté sur l'iPhone : date exacte connue (`exact`), sinon minimum connu
 *  (`atLeast` : connecté au moins depuis). null si rien n'est connu. Pure. */
export function connectedFor(exact: number | null, atLeast: number | null, now = Date.now()): { days: number; exact: boolean } | null {
  const d = (t: number) => Math.max(0, Math.floor((now - t) / 86400_000))
  if (exact && exact > 1) return { days: d(exact), exact: true }
  if (atLeast && atLeast > 1) return { days: d(atLeast), exact: false }
  return null
}

/** Âge d'un compte sur l'iPhone : ajouté il y a moins d'1 jour, de 3 jours ou de 7 jours ; null au-delà ou inconnu
 *  (1 = déjà là quand le suivi a commencé). Pure. */
export type AgeTier = '1d' | '3d' | '7d'
export function ageTier(addedMs: number | null | undefined, now = Date.now()): AgeTier | null {
  if (!addedMs || addedMs <= 1) return null
  const d = (now - addedMs) / 86400_000
  return d < 1 ? '1d' : d < 3 ? '3d' : d < 7 ? '7d' : null
}
export const AGE_LABEL: Record<AgeTier, string> = { '1d': '< 1 j', '3d': '< 3 j', '7d': '< 7 j' }
/** Comptes d'un iPhone pas encore datés → date à enregistrer : date connue (lecture iRemoTech / création ScaleFlow) sinon
 *  « maintenant » ; mais au tout 1er suivi de l'iPhone (aucun compte daté), les comptes déjà là sont marqués 1 (anciens). Pure. */
export function newAddedEntries(added: Record<string, number>, dev: string, accounts: string[], now: number, knownAt: (u: string) => number | null): Record<string, number> {
  const k = (u: string) => `${dev}::@${u.replace(/^@/, '').toLowerCase()}`
  const tracked = Object.keys(added).some(x => x.startsWith(`${dev}::`))
  const out: Record<string, number> = {}
  for (const a of accounts) { if (added[k(a)]) continue; out[k(a)] = knownAt(a) ?? (tracked ? now : 1) }
  return out
}
/** Tri « naturel » des noms d'iPhones : STEVIE2 avant STEVIE10. */
export const naturalCmp = (a: string, b: string) => a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' })

/** « il y a 5 min » */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'jamais'
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 60) return 'à l’instant'
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`
  return `il y a ${Math.round(s / 86400)} j`
}
/** 12 300 → « 12,3 k » */
export function compactNum(n: number | null | undefined): string {
  if (n == null) return '—'
  if (n >= 999_500) return `${(n / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} M`
  if (n >= 10_000) return `${Math.round(n / 1000)} k`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')} k`
  return String(n)
}

// ── Chiffres du profil lus sur l'écran de l'iPhone (« 12 posts · 340 followers · 210 following ») ─────────────
/** « 1,234 » / « 12.3K » / « 1,2 M » → nombre. */
export function parseCount(t: string): number | null {
  const m = t.replace(/\s/g, '').replace(/^[oO]$/, '0').match(/^(\d+(?:[.,]\d+)?)([kKmM]?)$/)
  if (!m) return null
  const unit = m[2].toLowerCase()
  if (!unit) return Number(m[1].replace(/[.,]/g, ''))
  return Math.round(parseFloat(m[1].replace(',', '.')) * (unit === 'k' ? 1000 : 1_000_000))
}
/** Les 3 compteurs du profil : le nombre juste au-dessus de chaque libellé posts / followers / following. */
export function parseProfileCounts(words: { text: string; cx: number; cy: number }[]): { media_count: number | null; followers: number | null; following: number | null } | null {
  const near = (re: RegExp) => {
    const lab = words.find(o => re.test(o.text))
    if (!lab) return null
    const n = words.filter(o => Math.abs(o.cx - lab.cx) < 45 && lab.cy - o.cy > 8 && lab.cy - o.cy < 40).map(o => parseCount(o.text)).find(v => v != null)
    return n ?? null
  }
  const r = { media_count: near(/^(posts?|publications?)$/i), followers: near(/^(followers?|abonnés?)$/i), following: near(/^(following|abonnements?|suivi\(e\)s)$/i) }
  return r.media_count == null && r.followers == null && r.following == null ? null : r
}
/** Enregistre les compteurs lus sur l'iPhone dans le cache des profils (affichés dans « Comptes Instagram »). */
export function saveScreenStats(username: string, c: { media_count: number | null; followers: number | null; following: number | null }): void {
  try {
    const u = username.replace(/^@/, '').toLowerCase()
    const cache = loadProfileCache()
    const prev = cache[u]
    cache[u] = { username: u, full_name: prev?.full_name ?? null, profile_pic: prev?.profile_pic ?? null, is_verified: prev?.is_verified ?? false, media_count: c.media_count ?? prev?.media_count ?? null, followers: c.followers ?? prev?.followers ?? null, following: c.following ?? prev?.following ?? null, at: new Date().toISOString() }
    localStorage.setItem(PKEY, JSON.stringify(cache))
  } catch { /* stockage indisponible */ }
}

// ── Profils Instagram (photo, abonnés, abonnements, publications) via l'edge function ─────────────────────
export interface IgProfile { username: string; full_name: string | null; profile_pic: string | null; followers: number | null; following: number | null; media_count: number | null; is_verified: boolean; at: string }
const FN_URL = 'https://fvmkmkspfksscgqyvysl.supabase.co/functions/v1/run-scheduled-posts'
const PKEY = 'sf-irt-profiles'
export function loadProfileCache(): Record<string, IgProfile> {
  try { return JSON.parse(localStorage.getItem(PKEY) || '{}') as Record<string, IgProfile> } catch { return {} }
}
/** Profils des comptes (30 par appel ; cache navigateur 6 h, cache serveur 6 h). Source : edge function Supabase,
 *  sinon relais iRemoTech sur Vercel (`apiKey` = clé iRemoTech) pour les comptes restés sans profil. */
export async function fetchProfiles(usernames: string[], force = false, apiKey?: string): Promise<Record<string, IgProfile>> {
  const cache = loadProfileCache()
  const todo = [...new Set(usernames.map(u => u.replace(/^@/, '').toLowerCase()))].filter(u => force || !cache[u] || Date.now() - Date.parse(cache[u].at) > 6 * 3600_000)
  if (todo.length) {
    const { data: s } = await supabase.auth.getSession()
    for (let i = 0; i < todo.length; i += 30) {
      try {
        const r = await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}` }, body: JSON.stringify({ irt: 'profiles', usernames: todo.slice(i, i + 30), force }) })
        const j = await r.json() as { ok?: boolean; profiles?: Record<string, IgProfile | null> }
        for (const [u, p] of Object.entries(j.profiles ?? {})) if (p) cache[u] = p
      } catch { /* profils facultatifs */ }
    }
    const missing = todo.filter(u => !cache[u] || (force && Date.now() - Date.parse(cache[u].at) > 60_000))
    if (apiKey && missing.length) {
      for (let i = 0; i < missing.length; i += 30) {
        try {
          const r = await fetch('/api/iremotech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'profiles', apiKey, usernames: missing.slice(i, i + 30) }) })
          const j = await r.json() as { ok?: boolean; profiles?: Record<string, IgProfile | null> }
          for (const [u, p] of Object.entries(j.profiles ?? {})) if (p) cache[u] = p
        } catch { /* relais indisponible */ }
      }
    }
    try { localStorage.setItem(PKEY, JSON.stringify(cache)) } catch { /* plein */ }
  }
  return cache
}
/** Image de profil affichable (proxy de l'edge function si c'est encore un lien Instagram). */
export const avatarSrc = (u: string | null | undefined, user: string) => !u ? null
  : /\/storage\/v1\/object\/public\/viral\//.test(u) ? u : `${FN_URL}?img=${encodeURIComponent(u)}&user=${encodeURIComponent(user)}`

/** Écart `scanDrift` AFFINÉ compte par compte avec ce qui a été lu À L'ÉCRAN après la lecture iRemoTech (ligne partagée
 *  `__sf_seen__`) — sans ça, le recalage sur la lecture de la nuit annulait une détection faite en journée (compte ajouté
 *  à 14 h et lu par « Détecter » → retiré, l'ancien compte remis : audit du 05/12/2026) :
 *   - un compte « parti » VU à l'écran après la lecture iRemoTech reste dans la liste ;
 *   - un « nouveau » compte qu'une lecture fiable à l'écran n'a PAS trouvé après la lecture iRemoTech n'est pas ajouté.
 *  `seenAt` / `missAt` = heure (ms) où le compte a été vu / a manqué sur cet iPhone, 0 si jamais. null = plus rien à
 *  changer. Pure. */
export function refineDrift(cur: string[], dr: { at: number; gone: string[]; added: string[]; next: string[] }, seenAt: (acc: string) => number, missAt: (acc: string) => number): { at: number; gone: string[]; added: string[]; next: string[] } | null {
  const low = (c: string) => c.toLowerCase()
  const gone = dr.gone.filter(g => !(seenAt(g) > dr.at)), added = dr.added.filter(a => !(missAt(a) > dr.at))
  if (!gone.length && !added.length) return null
  const drop = new Set(gone.map(low)), add = new Set(added.map(low))
  const kept = cur.filter(c => !drop.has(low(c)))
  const next = [...kept, ...dr.next.filter(c => add.has(low(c)) && !kept.some(k => low(k) === low(c)))]
  return next.some(c => c.startsWith('@')) ? { at: dr.at, gone, added, next } : null
}

/** Noms lus dans la feuille des comptes RECALÉS sur les comptes connus de l'iPhone : la lecture à l'écran tronque parfois
 *  un identifiant (« lucia. » pour « lucia.hhjolii », vu le 05/12/2026 — le compte tronqué entrait dans la liste, son
 *  lien CTA automatique devenait `domaine/lucia`, un lien mort). Un nom lu qui est le DÉBUT d'un seul compte connu (4
 *  caractères au moins) devient ce compte ; un nom qui finit par « . » (interdit par Instagram) et ne correspond à rien
 *  est écarté. Noms sans « @ », en minuscules. Pure. */
export function recalSeen(seen: string[], known: string[]): string[] {
  const norm = (u: string) => u.replace(/^@/, '').trim().toLowerCase()
  const kn = [...new Set(known.map(norm).filter(Boolean))]
  const out: string[] = []
  for (const raw of seen) {
    const u = norm(raw)
    if (!u) continue
    let pick: string | null = u
    if (!kn.includes(u)) {
      const stem = u.replace(/[._]+$/, '')
      const cands = stem.length >= 4 ? kn.filter(k => k.startsWith(stem) && k.length > stem.length) : []
      if (cands.length === 1) pick = cands[0]
      else if (/\.$/.test(u)) pick = null
    }
    if (pick && !out.includes(pick)) out.push(pick)
  }
  return out
}
