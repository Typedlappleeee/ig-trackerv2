// Statut Instagram des comptes (automation iRemoTech « account_status ») : lu par le scan quotidien du serveur, un compte
// après l'autre, et rangé pour tout l'espace dans la ligne sentinelle `__sf_igstatus__` de `iremotech_device_meta`
// (colonne `accounts`, aucun SQL) — une entrée par compte : les indicateurs BRUTS d'iRemoTech + l'heure de la lecture.
// L'interprétation (sain / signalé, compte professionnel) se fait à l'affichage. Pur, testé (irtIgStatus.test.ts).
import type { IrtJob } from './iremotech'

/** Les 6 indicateurs du statut Instagram (« account_status ») avec un libellé clair. */
export const STATE_LABELS: Record<string, string> = {
  removed_content_and_messaging_issues: 'Contenu supprimé / messages',
  what_cant_be_recommended: 'Contenu non recommandable',
  monetization: 'Monétisation',
  features_you_cant_use: 'Fonctions bloquées',
  who_dont_follow_you: 'Non recommandé aux non-abonnés',
  under_18: 'Moins de 18 ans',
}
/** Les indicateurs qui lèvent l'ALERTE (demande du propriétaire, 03/12/2026 : « l'alerte, juste les comptes non
 *  recommandés ») : le compte ou son contenu n'est plus recommandé par Instagram. Les autres indicateurs en alerte
 *  (contenu supprimé, fonctions bloquées, moins de 18 ans) restent lisibles dans la fiche du compte, sans alerte. */
export const RECO_FLAGS = ['what_cant_be_recommended', 'who_dont_follow_you']
/** `level` 'warn' = compte NON RECOMMANDÉ (`issues` = pourquoi) ; `others` = autres indicateurs en alerte, pour information. */
export type Health = { level: 'ok' | 'warn' | 'unknown'; issues: string[]; others: string[] }

/** Santé d'un compte à partir de account_state (green / warning / unknown par indicateur). */
export function healthOf(state: Record<string, unknown> | null | undefined): Health {
  if (!state || typeof state !== 'object') return { level: 'unknown', issues: [], others: [] }
  // « monetization » en warning = compte pas monétisable (courant, même sur un compte professionnel) → pas un problème
  const warn = Object.entries(state).filter(([k, v]) => v === 'warning' && k !== 'monetization').map(([k]) => k)
  const issues = warn.filter(k => RECO_FLAGS.includes(k)).map(k => STATE_LABELS[k] ?? k)
  const others = warn.filter(k => !RECO_FLAGS.includes(k)).map(k => STATE_LABELS[k] ?? k)
  if (issues.length) return { level: 'warn', issues, others }
  return { level: others.length || Object.values(state).some(v => v === 'green') ? 'ok' : 'unknown', issues: [], others }
}

/** Compte PROFESSIONNEL d'après le statut ? « monetization » vert = oui (seul un compte professionnel peut être monétisé).
 *  Le reste ne dit RIEN : « warning » veut seulement dire « pas monétisable », ce qui est le cas de comptes bel et bien
 *  professionnels — relevé le 04/12/2026 sur 218 comptes de l'agence, tous professionnels d'après le propriétaire :
 *  165 « warning », 53 « unknown », aucun « green ». Jamais `false` donc : on ne dit pas « pas pro » sans preuve. Pure. */
export function trialEligible(state: Record<string, unknown> | null | undefined): true | null {
  const m = state && typeof state === 'object' ? state.monetization : undefined
  return m === 'green' ? true : null
}

/** Ligne sentinelle de l'espace où le serveur range les statuts lus. */
export const STATUS_ROW = '__sf_igstatus__'
/** Un statut de moins de 20 h n'est pas relu (un 2e passage du scan le même jour ne relance rien). */
export const STATUS_FRESH_MS = 20 * 3600_000
/** Statut lu d'un compte : indicateurs bruts (green / warning / unknown) + heure de la lecture (ms). */
export interface IgStatusRaw { state: Record<string, string>; at: number }
/** Ce que l'interface montre. */
export interface IgStatus extends Health { pro: boolean | null; at: number }

const userKey = (u: string) => u.trim().replace(/^@/, '').toLowerCase()
/** Indicateurs valides seulement (clé en lettres / chiffres / tiret bas, valeur green / warning / unknown). null = rien de lisible. */
export function cleanState(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (/^[a-z0-9_]{2,60}$/.test(k) && (v === 'green' || v === 'warning' || v === 'unknown')) out[k] = v
  return Object.keys(out).length ? out : null
}
/** Contenu de la ligne partagée → statuts par compte (entrées abîmées ignorées). Pure. */
export function parseStatus(raw: unknown): Record<string, IgStatusRaw> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, IgStatusRaw> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const e = v as { state?: unknown; at?: unknown } | null
    const state = cleanState(e?.state), at = Number(e?.at)
    if (state && Number.isFinite(at) && at > 0 && userKey(k)) out[userKey(k)] = { state, at }
  }
  return out
}
/** Fusion : pour chaque compte, la lecture la plus RÉCENTE gagne (jamais de retour en arrière). Pure. */
export function mergeStatus(a: Record<string, IgStatusRaw>, b: Record<string, IgStatusRaw>): Record<string, IgStatusRaw> {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.at > out[k].at) out[k] = v
  return out
}
/** Dernier statut TERMINÉ de chaque compte dans l'historique des jobs iRemoTech. Pure. */
export function statusFromJobs(jobs: IrtJob[]): Record<string, IgStatusRaw> {
  let out: Record<string, IgStatusRaw> = {}
  for (const j of jobs) {
    if (j.type !== 'account_status' || j.status !== 'completed' || !j.account) continue
    const state = cleanState(j.result?.account_state), at = Date.parse(j.finished_at ?? j.created_at)
    if (state && Number.isFinite(at)) out = mergeStatus(out, { [userKey(j.account)]: { state, at } })
  }
  return out
}
/** Statut prêt à afficher (sain / non recommandé + raisons, compte professionnel, heure). null = jamais lu. Pure. */
export function statusView(r: IgStatusRaw | null | undefined): IgStatus | null {
  return r ? { ...healthOf(r.state), pro: trialEligible(r.state), at: r.at } : null
}
/** Comptes dont le statut est à lire : jamais lu, ou lu il y a plus de `freshMs`. Ordre gardé. Pure. */
export function statusDue(users: string[], known: Record<string, IgStatusRaw>, now: number, freshMs = STATUS_FRESH_MS): string[] {
  return users.filter(u => { const k = known[userKey(u)]; return !k || now - k.at > freshMs })
}
/** Pourquoi iRemoTech n'a pas fini une lecture de statut (`failure.reason`). */
export const STATUS_FAIL: Record<string, string> = {
  device_offline: 'iPhone hors ligne',
  excessive_user_takeover: 'iPhone utilisé pendant la lecture (3 interruptions)',
  missing_target_account: 'compte introuvable sur l’iPhone',
  account_not_on_device: 'compte introuvable sur l’iPhone',
  rejected_by_dispatcher: 'refusé par iRemoTech avant de démarrer',
  shortcut_did_not_work: 'raccourci iOS d’iRemoTech en échec',
}
/** Résumé d'un statut pour le journal (« sain », « non recommandé par Instagram — … »). Pure. */
export function statusLine(r: IgStatusRaw): string {
  const v = statusView(r)!
  const pro = v.pro === true ? ' · compte professionnel' : ''
  const more = v.others.length ? ` · à noter : ${v.others.join(', ')}` : ''
  return v.level === 'warn' ? `non recommandé par Instagram — ${v.issues.join(', ')}${more}${pro}` : v.level === 'ok' ? `sain${more}${pro}` : `rien de lisible${pro}`
}
