// Reels CACHÉS de la vue « 🏆 Reels » du Suivi des comptes (demande du propriétaire, 24/12/2026 : « une option pour
// supprimer un Reel d'ici pour pas qu'il s'affiche », puis « que les admins ScaleFlow »). Un admin ScaleFlow (super-admin)
// cache un Reel : il sort de la vue, de ses chiffres et du rapport par marché, pour TOUTE l'équipe ; rien n'est supprimé
// (ni sur Instagram, ni dans les stats). Seuls les admins ScaleFlow voient le bouton et la liste « N cachés · Afficher ».
// Rangé dans la ligne sentinelle `__sf_hidden_reels__` de `iremotech_device_meta`
// (colonne `accounts`, aucun SQL) : une note par Reel `{ at, on }`, la plus récente gagne — un Reel réaffiché sur un PC
// n'est donc pas recaché par un autre resté sur l'ancienne liste. Fonctions pures + tests (irtHiddenReels.test.ts) ;
// lecture / écriture : irtHiddenReelsStore.ts.

export const HIDDEN_REELS_ROW = '__sf_hidden_reels__'
/** Une note est gardée 45 jours : la vue ne remonte pas au-delà de 30 jours. */
export const HIDE_DAYS = 45
export const HIDE_MAX = 3000
const DAY = 864e5

/** `on` = caché ; `at` = heure du dernier changement (cacher ou réafficher). */
export interface HideNote { at: number; on: boolean }
export type HiddenReels = Record<string, HideNote>   // clé = code du Reel

/** Lit la ligne partagée (ou le cache du navigateur) ; tout ce qui est mal formé est ignoré. Pure. */
export function parseHidden(raw: unknown): HiddenReels {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const out: HiddenReels = {}
  for (const [code, v] of Object.entries(o)) {
    if (!/^[\w-]{5,40}$/.test(code) || !v || typeof v !== 'object') continue
    const r = v as Record<string, unknown>, at = Number(r.at)
    if (!Number.isFinite(at) || at <= 0 || typeof r.on !== 'boolean') continue
    out[code] = { at: Math.round(at), on: r.on }
  }
  return out
}

/** Fusion de deux listes : pour chaque Reel la note la plus récente gagne (à égalité : « caché »), les notes de plus
 *  de 45 jours sont retirées, 3 000 notes au plus (les plus récentes). Pure. */
export function mergeHidden(a: HiddenReels, b: HiddenReels, now = Date.now()): HiddenReels {
  const all: HiddenReels = {}
  for (const src of [a, b]) for (const [code, n] of Object.entries(src)) {
    if (now - n.at > HIDE_DAYS * DAY) continue
    const cur = all[code]
    if (!cur || n.at > cur.at || (n.at === cur.at && n.on && !cur.on)) all[code] = n
  }
  const keys = Object.keys(all)
  if (keys.length <= HIDE_MAX) return all
  const out: HiddenReels = {}
  for (const k of keys.sort((x, y) => all[y].at - all[x].at).slice(0, HIDE_MAX)) out[k] = all[k]
  return out
}

/** Cache (`on`) ou réaffiche un Reel. Renvoie une nouvelle liste ; la même si rien ne change. Pure. */
export function setHidden(h: HiddenReels, code: string, on: boolean, now = Date.now()): HiddenReels {
  if (!/^[\w-]{5,40}$/.test(code)) return h
  const cur = h[code]
  if (cur ? cur.on === on : !on) return h
  return { ...h, [code]: { at: Math.max(now, (cur?.at ?? 0) + 1), on } }
}

/** Codes des Reels cachés. Pure. */
export function hiddenCodes(h: HiddenReels): Set<string> {
  const s = new Set<string>()
  for (const [code, n] of Object.entries(h)) if (n.on) s.add(code)
  return s
}

/** Deux listes disent-elles la même chose ? (évite un nouvel objet, donc un recalcul, quand rien n'a changé). Pure. */
export function sameHidden(a: HiddenReels, b: HiddenReels): boolean {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every(k => b[k] && b[k].at === a[k].at && b[k].on === a[k].on)
}
