// Historique des lancements (`post_runs`) : GeeLark ET iRemoTech écrivent dans la même table. Les tableaux de bord
// GeeLark (« Comptes publiés », Activité, posts de la semaine) comptaient donc aussi les publications iRemoTech
// (vu par le propriétaire le 02/12/2026 : 3 107 « comptes publiés » sur GeeLark, presque tous faits sur iPhone).
// Une ligne iRemoTech se reconnaît à ses détails — chaque entrée a `action` (reel, story…) et `device` (l'iPhone) —,
// que son `type` soit « irt_<action> » ou, dans les bases où ce type est refusé, « posting » / « story ».
// Filtres côté base (PostgREST) + la même règle en pur pour les lignes déjà chargées. Tests : runSource.test.ts.

const IRT_FIELD = 'details->0->>action'
type Q = { is: (c: string, v: null) => Q; not: (c: string, op: string, v: string | null) => Q }

/** Seulement les lancements GeeLark / Cloud (ni type iRemoTech, ni détails iRemoTech). */
export const onlyDevicesRuns = <T,>(q: T): T => (q as unknown as Q).not('type', 'like', 'irt_%').is(IRT_FIELD, null) as unknown as T
/** Seulement les lancements iRemoTech. */
export const onlyIrtRuns = <T,>(q: T): T => (q as unknown as Q).not(IRT_FIELD, 'is', null) as unknown as T

/** Ligne déjà chargée : vient-elle d'iRemoTech ? Pure. */
export function isIrtRun(r: { type?: string | null; details?: unknown }): boolean {
  if (typeof r.type === 'string' && r.type.startsWith('irt_')) return true
  const d = Array.isArray(r.details) ? r.details[0] as Record<string, unknown> | undefined : undefined
  return !!d && typeof d === 'object' && typeof d.action === 'string' && typeof d.device === 'string'
}
