// Passage d'un compte Instagram en compte PROFESSIONNEL (créateur) — demande du propriétaire, 04/12/2026 : « automatisation
// pour mettre en mode professionnel, et l'afficher sur ScaleFlow quand c'est en professionnel et quand ça l'est pas ».
// Le Reel d'essai (Trial) n'existe que sur un compte professionnel.
//
// Ici : la lecture PURE des écrans du parcours (testée, irtPro.test.ts) et la marque « passé en pro par ScaleFlow ».
// Le pilotage de l'iPhone est dans iremotechVision.ts (`switchToProByVision`).
// ATTENTION : écrans décrits d'après le parcours connu d'Instagram en anglais (Profil › ☰ « Settings and activity » ›
// « Account type and tools » › « Switch to professional account » › pages d'introduction « Continue » › catégorie ›
// « Creator » › « Next » › « Set up your professional account »). Seuls deux écrans ont été relevés en vrai sur les
// iPhones de l'agence (les réglages « Settings and activity », la page « Set up your professional account … steps »).
// Le reste n'a PAS encore été rejoué sur un vrai iPhone : tout écran non reconnu est confié à l'IA, avec ses garde-fous.

export type Word = { text: string; cx: number; cy: number }
type Pt = { x: number; y: number }
export type ProStage =
  /** le compte est déjà professionnel (rien à faire) */
  | { kind: 'already'; why: string }
  /** page « Set up your professional account » : le compte EST professionnel → ✕ */
  | { kind: 'setup_page'; tap: Pt }
  /** onglet Profil d'un compte personnel → ouvrir le menu ☰ */
  | { kind: 'profile' }
  /** réglages « Settings and activity » : ligne pas encore à l'écran → défiler */
  | { kind: 'scroll' }
  /** bouton ou ligne à taper ; `commit` = le tap qui change vraiment le type du compte */
  | { kind: 'tap'; id: 'row' | 'switch' | 'category' | 'category_done' | 'type' | 'type_next' | 'skip' | 'continue'; what: string; tap: Pt; commit?: boolean }

const clean = (t: string) => t.toLowerCase().replace(/[^a-z]/g, '')
/** Mots d'un écran, avec de quoi chercher « tel mot à côté de tel autre sur la même ligne ». */
function reader(words: Word[]) {
  const ws = words.map(o => ({ ...o, t: clean(o.text) })).filter(o => o.t)
  const find = (re: RegExp, pred: (o: Word) => boolean = () => true) => ws.find(o => re.test(o.t) && pred(o))
  const has = (re: RegExp, pred?: (o: Word) => boolean) => !!find(re, pred)
  /** 1er mot `a` qui a un mot `b` sur sa ligne (12 px) */
  const line = (a: RegExp, b: RegExp) => ws.find(o => a.test(o.t) && ws.some(p => p !== o && b.test(p.t) && Math.abs(p.cy - o.cy) < 12))
  return { ws, find, has, line }
}

/** Catégories acceptées, par ordre de préférence (1er mot, 2e mot sur la même ligne ou null). */
const CATEGORIES: [RegExp, RegExp | null, string][] = [
  [/^digital$/, /^creator$/, 'Digital creator'], [/^personal$/, /^blog$/, 'Personal blog'], [/^blogger$/, null, 'Blogger'],
  [/^video$/, /^creator$/, 'Video creator'], [/^artist$/, null, 'Artist'], [/^entrepreneur$/, null, 'Entrepreneur'],
]

/** Écran lu → étape du passage en compte professionnel ; null = écran inconnu (l'IA prend le relais).
 *  `catPicked` / `typePicked` : la catégorie / le type « Creator » viennent d'être tapés (reste à valider). Pure. */
export function proStage(words: Word[], W: number, H: number, s: { catPicked?: boolean; typePicked?: boolean } = {}): ProStage | null {
  const { ws, find, has, line } = reader(words)
  const bottom = (o: Word) => o.cy > H * 0.72
  const settings = has(/^settings$/, o => o.cy < H * 0.2) && has(/^activity$/, o => o.cy < H * 0.2)

  // 1. « Set up your professional account » (relevé en vrai : « professional » en haut + « N of 4 steps complete ») → ✕ en haut à droite
  if (has(/^professional$/, o => o.cy < H * 0.3) && has(/^steps$/)) return { kind: 'setup_page', tap: { x: Math.round(0.9 * W), y: Math.round(0.063 * H) } }
  // 2. Jamais « Switch to personal account » : sa présence = compte déjà professionnel
  if (line(/^switch$/, /^personal$/)) return { kind: 'already', why: '« Switch to personal account » proposé' }
  // 3. « Switch to professional account »
  const sw = line(/^switch$/, /^professional$/)
  if (sw) return { kind: 'tap', id: 'switch', what: 'Switch to professional account', tap: { x: Math.round(sw.cx + 30), y: Math.round(sw.cy) } }

  // 4. Réglages « Settings and activity »
  if (settings) {
    if (line(/^(creator|business)$/, /^tools$/) || line(/^professional$/, /^dashboard$/)) return { kind: 'already', why: 'outils professionnels dans les réglages' }
    const row = line(/^account$/, /^type$/)
    if (row) return { kind: 'tap', id: 'row', what: 'Account type and tools', tap: { x: Math.round(Math.max(row.cx, 0.3 * W)), y: Math.round(row.cy) } }
    return { kind: 'scroll' }
  }

  // 5. Catégorie (« What best describes you? ») : une catégorie de la liste, puis « Done »
  if (has(/^describes$/) || (has(/^category$/) && has(/^(select|choose)$/))) {
    const done = find(/^(done|next)$/, o => o.cy < H * 0.14 || bottom(o))
    if (s.catPicked && done) return { kind: 'tap', id: 'category_done', what: 'Done (catégorie)', tap: { x: Math.round(done.cx), y: Math.round(done.cy) } }
    for (const [a, b, label] of CATEGORIES) {
      const c = b ? line(a, b) : find(a, o => o.cy > H * 0.2)
      if (c && c.cy > H * 0.2) return { kind: 'tap', id: 'category', what: `catégorie « ${label} »`, tap: { x: Math.round(c.cx + 10), y: Math.round(c.cy) } }
    }
    return null   // aucune catégorie connue lisible → IA
  }

  // 6. « Creator » ou « Business » : toujours Creator, puis « Next » (c'est CE tap qui change le compte)
  const creator = find(/^creator$/, o => o.cy > H * 0.2 && o.cy < H * 0.8), business = find(/^business$/, o => o.cy > H * 0.2 && o.cy < H * 0.8)
  if (creator && business && Math.abs(creator.cy - business.cy) > 20) {
    const next = find(/^(next|done|continue)$/, bottom)
    if (s.typePicked && next) return { kind: 'tap', id: 'type_next', what: 'Next (type Creator)', tap: { x: Math.round(next.cx), y: Math.round(next.cy) }, commit: true }
    return { kind: 'tap', id: 'type', what: 'type « Creator »', tap: { x: Math.round(creator.cx + 10), y: Math.round(creator.cy) } }
  }

  // 7. Étapes facultatives après la bascule (coordonnées, Facebook, publicités, partage des connexions…) : jamais acceptées
  const optional = has(/^(facebook|contact|ads?|login|logins|center|page)$/)
  const skip = find(/^skip$/) ?? line(/^not$/, /^now$/)
  if (optional && skip) return { kind: 'tap', id: 'skip', what: 'Skip / Not now', tap: { x: Math.round(skip.cx + (skip.t === 'not' ? 15 : 0)), y: Math.round(skip.cy) } }

  // 8. Pages d'introduction (« Get professional tools »…) : « Continue » / « Next » en bas
  const go = find(/^(continue|next)$/, bottom)
  if (go && has(/^(professional|creator|creators|insights|tools|audience)$/) && !has(/^(pay|payment|subscribe|boost)$/)) return { kind: 'tap', id: 'continue', what: go.text, tap: { x: Math.round(go.cx), y: Math.round(go.cy) } }

  // 9. Onglet Profil : « Professional dashboard » ou « N of 4 steps complete » = déjà professionnel ; sinon menu ☰
  const counters = new Set(ws.filter(o => o.cy < H * 0.35 && /^(posts?|followers?|following)$/.test(o.t)).map(o => o.t.replace(/s$/, '')))
  if (counters.size >= 2 || (has(/^edit$/, o => o.cy < H * 0.6) && has(/^profile$/, o => o.cy < H * 0.6))) {
    if (line(/^professional$/, /^dashboard$/)) return { kind: 'already', why: '« Professional dashboard » sur le profil' }
    if (line(/^steps$/, /^complete$/)) return { kind: 'already', why: '« steps complete » sur le profil (compte professionnel à finir de régler)' }
    return { kind: 'profile' }
  }
  return null
}

/** Consigne donnée à l'IA quand un écran du parcours n'est pas reconnu (anglais : l'IA lit l'interface en anglais). */
export const PRO_GOAL = 'Switch THIS Instagram account to a PROFESSIONAL account of type CREATOR. Path: Profile tab → menu (top right) → "Settings and activity" → "Account type and tools" → "Switch to professional account" → Continue / Next through the introduction → pick the category "Digital creator" (or "Personal blog") → Done → choose "Creator" → Next. After that, skip every optional step (contact info, Facebook Page, ads, sharing logins: Skip / Not now / X). NEVER tap "Switch to personal account", "Business", "Log out", "Add account" or anything that costs money. If the account is already professional ("Switch to personal account", "Professional dashboard" or "Set up your professional account" is visible), answer done.'
/** Libellés que l'IA ne tape jamais pendant ce parcours (en plus de ses interdits habituels). */
export const PRO_FORBID = /^(personal|switchtopersonalaccount|business|addaccount|addprofile|boost|promote|createad)$/

// ── Marque « passé en compte professionnel par ScaleFlow » ───────────────────────────────────────────────────────────
// Le badge PRO / PAS PRO vient du statut Instagram (scan quotidien). Après un passage réussi par ScaleFlow, on n'attend
// pas le prochain scan : le compte est marqué professionnel tout de suite (ligne partagée `__sf_pro__`, { compte : heure }).
export const PRO_ROW = '__sf_pro__'
export type ProMarks = Record<string, number>
/** Contenu de la ligne partagée → marques valides (1 500 au plus, les plus récentes). Pure. */
export function parseProMarks(raw: unknown): ProMarks {
  const out: [string, number][] = []
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const u = k.replace(/^@/, '').toLowerCase(), n = Number(v)
    if (/^[a-z0-9._]{1,30}$/.test(u) && Number.isFinite(n) && n > 0) out.push([u, n])
  }
  return Object.fromEntries(out.sort((a, b) => a[1] - b[1]).slice(-1500))
}
/** Deux jeux de marques : la plus récente de chaque compte. Pure. */
export function mergeProMarks(a: ProMarks, b: ProMarks): ProMarks {
  const out: ProMarks = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v)
  return parseProMarks(out)
}
/** Professionnel ou non, pour l'affichage : le statut Instagram fait foi, sauf si ScaleFlow a passé le compte en pro
 *  APRÈS la dernière lecture du statut (ou si le statut n'a jamais dit). null = on ne sait pas. Pure. */
export function proOf(status: { pro: boolean | null; at: number } | null | undefined, markAt: number | undefined): boolean | null {
  if (markAt && (!status || status.pro == null || markAt > status.at)) return true
  return status?.pro ?? null
}
