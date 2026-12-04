// Compte PLUS DÉTECTÉ sur son iPhone depuis 48 h → retiré de la liste des comptes (demande du propriétaire, 04/12/2026).
// Vu le 02/12 puis le 04/12 : des comptes remplacés sur les iPhones restaient dans ScaleFlow (« Rien depuis 48 h »,
// « Faire la Story CTA » sur des comptes qui n'existent plus), parce que les sessions sur SERVEUR lisaient bien la liste
// des comptes à l'écran (« introuvable sur cet iPhone → ignoré ») sans jamais la reporter.
//
// Principe : chaque lecture FIABLE des comptes d'un iPhone (scan iRemoTech `list_accounts`, liste ouverte pour changer
// de compte pendant une automatisation, sur PC comme sur serveur) note pour chaque compte de la liste s'il a été VU ou
// s'il MANQUAIT. Un compte est retiré quand une lecture ne le trouve toujours pas 48 h après la 1re lecture où il
// manquait, sans avoir été revu entre-temps. Il faut donc DEUX lectures sans lui à 48 h d'écart : un iPhone qui n'est
// plus lu (hors ligne) ne perd aucun compte, et une seule lecture incomplète n'en retire jamais.
// Rangé pour tout l'espace dans la ligne sentinelle `__sf_seen__` de `iremotech_device_meta` (colonne `accounts`, aucun
// SQL). Clé d'un compte : « <id iPhone>::<compte en minuscules, sans @> ». Pur, testé (irtSeen.test.ts).

export const SEEN_ROW = '__sf_seen__'
export const GONE_AFTER_MS = 48 * 3600_000
/** `seen` = dernière fois vu ; `miss` = 1re lecture où il manquait depuis ; `read` = dernière lecture fiable de l'iPhone. */
export interface SeenState { seen: Record<string, number>; miss: Record<string, number>; read: Record<string, number> }
export const emptySeen = (): SeenState => ({ seen: {}, miss: {}, read: {} })

const norm = (a: string) => a.replace(/^@/, '').trim().toLowerCase()
export const seenKey = (dev: string, acc: string) => `${dev}::${norm(acc)}`
const numMap = (raw: unknown, max: number): Record<string, number> => {
  const out: Record<string, number> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, max)) { const n = Number(v); if (k.length <= 140 && Number.isFinite(n) && n > 0) out[k] = n }
  return out
}
/** Contenu de la ligne partagée → état (entrées abîmées ignorées). Pure. */
export function parseSeen(raw: unknown): SeenState {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return { seen: numMap(o.seen, 6000), miss: numMap(o.miss, 6000), read: numMap(o.read, 1500) }
}
/** Fusion de deux états (deux PC, un PC et un serveur) : la vue la plus récente gagne ; un compte revu depuis n'est
 *  plus « manquant » ; sinon on garde la 1re lecture où il manquait. Pure. */
export function mergeSeen(a: SeenState, b: SeenState): SeenState {
  const out = emptySeen()
  for (const k of new Set([...Object.keys(a.seen), ...Object.keys(b.seen)])) out.seen[k] = Math.max(a.seen[k] ?? 0, b.seen[k] ?? 0)
  for (const k of new Set([...Object.keys(a.read), ...Object.keys(b.read)])) out.read[k] = Math.max(a.read[k] ?? 0, b.read[k] ?? 0)
  for (const k of new Set([...Object.keys(a.miss), ...Object.keys(b.miss)])) {
    const m = Math.min(a.miss[k] ?? Infinity, b.miss[k] ?? Infinity)
    if (Number.isFinite(m) && m > (out.seen[k] ?? 0)) out.miss[k] = m
  }
  return out
}
/** Liste d'un iPhone NORMAL (comptes « @… ») ? Un jailbreak (« Default », containers « 12 ») n'est jamais touché. */
const accountsOf = (list: string[]) => list.some(c => /^default$/i.test(c.trim())) ? [] : list.filter(c => c.startsWith('@'))

/** Une lecture des comptes d'un iPhone. `full` = lecture FIABLE et complète (les absents comptent) ; sinon seuls les
 *  comptes vus sont notés. `same` = comparaison de deux identifiants (tolérante aux fautes de lecture à l'écran). Pure. */
export function noteRead(st: SeenState, dev: string, list: string[], read: string[], at: number, full: boolean, same: (a: string, b: string) => boolean = (a, b) => a === b): SeenState {
  const names = read.map(norm).filter(Boolean)
  if (!names.length) return st
  const out: SeenState = { seen: { ...st.seen }, miss: { ...st.miss }, read: { ...st.read } }
  for (const c of accountsOf(list)) {
    const k = seenKey(dev, c), u = norm(c)
    if (names.some(n => n === u || same(u, n))) { out.seen[k] = Math.max(out.seen[k] ?? 0, at); delete out.miss[k] }
    else if (full && (out.seen[k] ?? 0) < at && out.miss[k] == null) out.miss[k] = at
  }
  if (full) out.read[dev] = Math.max(out.read[dev] ?? 0, at)
  return out
}
/** Comptes de la liste à RETIRER : ils manquaient déjà il y a 48 h et la dernière lecture fiable de l'iPhone, faite au
 *  moins 48 h après, ne les a toujours pas trouvés. Pure. */
export function goneAccounts(st: SeenState, dev: string, list: string[], graceMs = GONE_AFTER_MS): string[] {
  const last = st.read[dev] ?? 0
  return accountsOf(list).filter(c => { const m = st.miss[seenKey(dev, c)]; return m != null && last - m >= graceMs })
}
/** Depuis combien de temps (ms) un compte manque à l'appel sur son iPhone ; null = il n'a pas été signalé manquant. Pure. */
export function missingFor(st: SeenState, dev: string, acc: string, now: number): number | null {
  const m = st.miss[seenKey(dev, acc)]
  return m == null ? null : Math.max(0, now - m)
}
/** Liste sans les comptes partis, et état débarrassé de leurs entrées. Pure. */
export function dropGone(st: SeenState, dev: string, list: string[], gone: string[]): { list: string[]; state: SeenState } {
  if (!gone.length) return { list, state: st }
  const out: SeenState = { seen: { ...st.seen }, miss: { ...st.miss }, read: { ...st.read } }
  for (const c of gone) { delete out.seen[seenKey(dev, c)]; delete out.miss[seenKey(dev, c)] }
  return { list: list.filter(c => !gone.includes(c)), state: out }
}
/** Entrées d'UN iPhone (ce que le programme serveur réécrit après une lecture, sans toucher aux autres iPhones). Pure. */
export function devEntries(st: SeenState, dev: string): SeenState {
  const pick = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith(`${dev}::`)))
  return { seen: pick(st.seen), miss: pick(st.miss), read: st.read[dev] ? { [dev]: st.read[dev] } : {} }
}
/** Remplace les entrées d'un iPhone dans l'état partagé (les autres iPhones sont gardés tels quels). Pure. */
export function withDevEntries(st: SeenState, dev: string, entries: SeenState): SeenState {
  const keep = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).filter(([k]) => !k.startsWith(`${dev}::`)))
  const read = { ...st.read }; delete read[dev]
  return { seen: { ...keep(st.seen), ...entries.seen }, miss: { ...keep(st.miss), ...entries.miss }, read: { ...read, ...entries.read } }
}
/** UNE lecture appliquée d'un trait : état à jour, comptes à retirer (`gone`) et liste qui en résulte. Jamais une liste
 *  VIDÉE : si tous les comptes « @… » de l'iPhone seraient retirés, rien ne l'est (lecture à revoir à la main). Pure. */
export function applyRead(st: SeenState, dev: string, list: string[], read: string[], at: number, full: boolean, same?: (a: string, b: string) => boolean): { state: SeenState; gone: string[]; list: string[] } {
  const noted = noteRead(st, dev, list, read, at, full, same)
  const gone = goneAccounts(noted, dev, list)
  if (!gone.length || !list.some(c => c.startsWith('@') && !gone.includes(c))) return { state: noted, gone: [], list }
  const out = dropGone(noted, dev, list, gone)
  return { state: out.state, gone, list: out.list }
}
/** Cette lecture vaut-elle une écriture dans la ligne partagée ? Oui si un compte vient de manquer, d'être revu ou
 *  retiré sur cet iPhone, ou si sa dernière lecture rangée a plus d'une heure (sinon : une écriture par bascule de compte,
 *  des centaines par session, pour rien). Pure. */
export function worthSaving(before: SeenState, after: SeenState, dev: string, at: number): boolean {
  const miss = (s: SeenState) => Object.keys(s.miss).filter(k => k.startsWith(`${dev}::`)).sort().join('|')
  const known = (s: SeenState) => Object.keys(s.seen).filter(k => k.startsWith(`${dev}::`)).length
  return miss(before) !== miss(after) || known(before) !== known(after) || at - (before.read[dev] ?? 0) > 3600_000
}
