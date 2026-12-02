// Cadence des lectures de statut Instagram (automation iRemoTech `account_status`).
// Limites d'iRemoTech (README de l'API, §4b, lu le 02/12/2026) : 50 comptes DIFFÉRENTS par heure pour toute l'agence,
// 2 lectures par 30 min pour un même compte. Au-delà : 429 avec Retry-After (parfois plusieurs minutes).
// Scan du 02/12/2026 : exactement 50 statuts lus entre 6 h 30 et 6 h 35, puis plus rien — les refus suivants étaient
// pris pour « lu trop récemment » et tous les autres comptes (≈ 90) ont été sautés en quelques secondes.
export const STATUS_AGENCY_PER_HOUR = 50
/** marge pour les lectures lancées à la main (ScaleFlow, tableau de bord iRemoTech) pendant un scan */
export const STATUS_GATE_PER_HOUR = 48
export const STATUS_ACCOUNT_WINDOW_MS = 30 * 60_000
const HOUR = 3_600_000

type JobLite = { job_id?: string; type?: string; account?: string | null; created_at?: string }

/** Refus 429 d'une lecture : limite du COMPTE (déjà lu dans les 30 dernières minutes, d'après les jobs connus) ?
 *  Sinon c'est la limite de l'agence (50 comptes par heure) : il faut attendre, pas sauter le compte. Pure. */
export function accountLimited(jobs: JobLite[], account: string, now: number): boolean {
  const a = account.toLowerCase()
  return jobs.some(j => j.type === 'account_status' && (j.account ?? '').toLowerCase() === a && now - Date.parse(j.created_at ?? '') < STATUS_ACCOUNT_WINDOW_MS)
}

/** Attente lisible (« 12 min », « 45 s »). Pure. */
export const fmtWait = (ms: number) => ms >= 90_000 ? `${Math.ceil(ms / 60_000)} min` : `${Math.max(1, Math.round(ms / 1000))} s`

export interface StatusGate {
  /** attend un créneau puis le réserve ; renvoie son jeton, ou null si l'arrêt a été demandé pendant l'attente */
  take(shouldStop: () => boolean): Promise<number | null>
  /** lancement refusé par iRemoTech : le créneau réservé est rendu (un refus ne compte pas chez eux) */
  release(token: number): void
  /** limite de l'agence atteinte : plus aucun lancement avant `retryAfterS` secondes (entre 1 et 65 min) */
  pause(retryAfterS: number | null | undefined): void
  /** lectures déjà lancées dans l'heure (autres PC, tableau de bord, scan précédent) : comptées une fois chacune */
  seed(jobs: JobLite[]): void
  /** prévenu une fois par attente longue (au plus toutes les 10 min) */
  onWait?: (ms: number) => void
  reset(): void
}

export function createStatusGate(o?: { now?: () => number; sleep?: (ms: number) => Promise<void>; perHour?: number }): StatusGate {
  const now = o?.now ?? (() => Date.now())
  const sleep = o?.sleep ?? ((ms: number) => new Promise<void>(r => setTimeout(r, ms)))
  const perHour = o?.perHour ?? STATUS_GATE_PER_HOUR
  let launches: number[] = []          // heures des lancements de l'heure glissante, triées
  const seen = new Set<string>()
  let pausedUntil = 0, toldAt = 0
  const prune = (t: number) => { while (launches.length && t - launches[0] >= HOUR) launches.shift() }
  const gate: StatusGate = {
    async take(shouldStop) {
      for (;;) {
        if (shouldStop()) return null
        const t = now()
        prune(t)
        const wait = Math.max(pausedUntil - t, launches.length >= perHour ? launches[0] + HOUR - t : 0)
        if (wait <= 0) { launches.push(t); return t }
        if (wait > 60_000 && t - toldAt > 10 * 60_000) { toldAt = t; gate.onWait?.(wait) }
        await sleep(Math.min(wait, 5000))    // l'arrêt est relu toutes les 5 s
      }
    },
    release(token) { const i = launches.lastIndexOf(token); if (i >= 0) launches.splice(i, 1) },
    pause(s) { pausedUntil = Math.max(pausedUntil, now() + Math.min(3900, Math.max(60, Number(s) || 600)) * 1000) },
    seed(jobs) {
      const t = now()
      for (const j of jobs) {
        const at = Date.parse(j.created_at ?? '')
        if (j.type !== 'account_status' || !j.job_id || seen.has(j.job_id) || !(t - at < HOUR)) continue
        seen.add(j.job_id); launches.push(at)
      }
      launches.sort((a, b) => a - b)
    },
    reset() { launches = []; seen.clear(); pausedUntil = 0; toldAt = 0 },
  }
  return gate
}
