// Lien en bio (demande du propriétaire, 12/12/2026 : « fais l'automatisation lien en bio ») — lecture PURE des écrans
// d'Instagram, relevés en vrai le 12/12/2026 sur LINAGER10 (@linagorgie) :
//  · « Edit profile » : ligne « Links » à gauche (avec « New » ou le nombre de liens et › à droite) ;
//  · page « Links » : titre en haut, ligne « + Add link », un lien par ligne (« linajetzt.online/linagorgie », sans
//    https://), puis « Your links are visible to everyone on and off Instagram. Learn more » ;
//  · « Add link » / « Edit link » : titre en haut, champ « URL » (curseur déjà dedans, ⊗ à droite), champ « Title »,
//    ✓ en haut à droite (gris tant que l'URL est vide), « Remove link » en rouge sur « Edit link » seulement ;
//  · après le ✓ : retour à « Links » avec le bandeau « A link has been added to your bio. ».
// Le mot de l'URL est lu d'un seul tenant par l'OCR (pas d'espace) ; en cours de frappe il peut être coupé ou mal lu
// (« https://linaietzt-online/ ») : on attend que le lien ENTIER soit relu avant de toucher le ✓.

export interface BioWord { text: string; cx: number; cy: number }

/** Lien ramené à l'essentiel pour comparer : minuscules, sans https:// ni www., sans / final. Pure. */
export function bioLinkKey(s: string): string {
  return (s ?? '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
}
/** Lettres et chiffres seulement (l'OCR remplace parfois « . » par « - »). Pure. */
const alnum = (s: string) => bioLinkKey(s).replace(/[^a-z0-9]/g, '')
const digits = (s: string) => s.replace(/\D/g, '')
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
/** Même lien malgré l'OCR : identiques en lettres et chiffres, ou 2 lettres d'écart au plus sur un lien d'au moins
 *  12 signes — mais JAMAIS avec des chiffres différents (`…/lina1` et `…/lina2` sont deux comptes). Pure. */
export function sameBioLink(read: string, link: string): boolean {
  const a = alnum(read), b = alnum(link)
  if (!a || !b) return false
  if (a === b) return true
  if (digits(a) !== digits(b)) return false
  return Math.min(a.length, b.length) >= 12 && editDistance(a, b) <= 2
}
/** Adresse à taper : le lien du compte avec https:// devant (Instagram l'affiche ensuite sans). Pure. */
export function bioLinkUrl(link: string): string {
  const t = (link ?? '').trim()
  return !t ? '' : /^[a-z]+:\/\//i.test(t) ? t : `https://${t}`
}

/** Ligne « Links » de la page « Edit profile » (mot « Links » à gauche, sous la bio). Pure. */
export function editProfileLinksRow(words: BioWord[], W: number, H: number): BioWord | null {
  return words.filter(o => /^links$/i.test(o.text) && o.cx < W * 0.3 && o.cy > H * 0.25 && o.cy < H * 0.97).sort((a, b) => a.cy - b.cy)[0] ?? null
}

/** Mots d'une même ligne (à quelques pixels près), de gauche à droite, réunis. */
function lineText(words: BioWord[], cy: number, tol = 10): string {
  const seen = new Set<string>()
  return words.filter(o => Math.abs(o.cy - cy) <= tol).sort((a, b) => a.cx - b.cx)
    .filter(o => { const k = `${o.text}@${Math.round(o.cx / 12)}`; if (seen.has(k)) return false; seen.add(k); return true }).map(o => o.text).join(' ')
}

export interface BioLinksPage {
  /** ligne « + Add link » (à taper pour ajouter un lien) */
  add: BioWord
  /** liens déjà sur le profil, un par ligne, avec la hauteur de leur ligne */
  links: { text: string; cy: number }[]
}
/** Page « Links » (titre « Links » en haut, ligne « Add link ») et les liens déjà présents, lus entre la ligne « Add link »
 *  et la phrase « Your links are visible… ». null = pas cette page. Pure. */
export function bioLinksPage(words: BioWord[], W: number, H: number): BioLinksPage | null {
  const title = words.some(o => /^links$/i.test(o.text) && o.cy < H * 0.1 && Math.abs(o.cx - W / 2) < W * 0.2)
  const add = words.filter(o => /^add$/i.test(o.text) && o.cy < H * 0.4 && words.some(p => /^link$/i.test(p.text) && Math.abs(p.cy - o.cy) < 10 && p.cx > o.cx)).sort((a, b) => a.cy - b.cy)[0]
  const foot = add && words.filter(o => /^(visible|everyone)$/i.test(o.text) && o.cy > add.cy).sort((a, b) => a.cy - b.cy)[0]
  // le titre est caché par le bandeau « A link has been added… » juste après l'ajout : la phrase du bas suffit alors
  if (!add || (!title && !foot)) return null
  const bottom = foot ? foot.cy - H * 0.02 : H * 0.9
  const ys: number[] = []
  for (const o of words.filter(o => o.cy > add.cy + H * 0.03 && o.cy < bottom && o.cx > W * 0.12 && o.cx < W * 0.9).sort((a, b) => a.cy - b.cy)) {
    if (!ys.some(y => Math.abs(y - o.cy) <= 10)) ys.push(o.cy)
  }
  const links = ys.map(cy => ({ text: lineText(words.filter(o => o.cx > W * 0.12 && o.cx < W * 0.9), cy), cy }))
    .filter(l => /[a-z0-9-]\.[a-z]{2,}/i.test(l.text))
  return { add, links }
}

/** Écran « Add link » (nouveau lien) ou « Edit link » (lien existant) : titre en haut ET champ « URL ». Pure. */
export function bioLinkEditor(words: BioWord[], H: number): 'add' | 'edit' | null {
  if (!words.some(o => /^url$/i.test(o.text) && o.cy < H * 0.3)) return null
  const top = words.filter(o => o.cy < H * 0.1)
  if (!top.some(o => /^link$/i.test(o.text))) return null
  return top.some(o => /^edit$/i.test(o.text)) ? 'edit' : top.some(o => /^add$/i.test(o.text)) ? 'add' : null
}
/** Texte lu dans le champ URL (ligne juste sous le libellé « URL », ⊗ exclu). Pure. */
export function urlFieldText(words: BioWord[], W: number, H: number): string {
  const lab = words.filter(o => /^url$/i.test(o.text) && o.cy < H * 0.3).sort((a, b) => a.cy - b.cy)[0]
  if (!lab) return ''
  const row = words.filter(o => o.cy > lab.cy + 8 && o.cy < lab.cy + H * 0.06 && o.cx < W * 0.86)
  if (!row.length) return ''
  return lineText(row, row.sort((a, b) => b.text.length - a.text.length)[0].cy)
}
/** Point à toucher pour le champ URL (sous le libellé « URL »). Pure. */
export function urlFieldPoint(words: BioWord[], W: number, H: number): { x: number; y: number } {
  const lab = words.filter(o => /^url$/i.test(o.text) && o.cy < H * 0.3).sort((a, b) => a.cy - b.cy)[0]
  return { x: Math.round(W * 0.45), y: Math.round(lab ? lab.cy + H * 0.032 : H * 0.185) }
}
/** Message d'Instagram qui refuse le lien (lien interdit, invalide, réseau…) sur l'éditeur, s'il y en a un. Pure. */
export function bioLinkRefusal(words: BioWord[], H: number): string | null {
  const bad = words.find(o => /^(allowed|invalid|couldn'?t|unable|wrong|error|valid|blocked|violates)$/i.test(o.text) && o.cy > H * 0.05)
  return bad ? lineText(words, bad.cy, 12) : null
}
/** Bandeau « A link has been added to your bio. » (lu juste après le ✓). Pure. */
export function bioLinkAddedToast(words: BioWord[]): boolean {
  return words.some(o => /^added$/i.test(o.text) && words.some(p => /^bio\.?$/i.test(p.text) && Math.abs(p.cy - o.cy) < 14))
}

/** Lien en bio d'un compte, d'après les liens lus sur son profil Instagram (stats) : 'cta' = son lien CTA y est,
 *  'other' = un autre lien seulement, 'none' = aucun lien ; null = pas encore lu (stats sans les liens). Pure. */
export type BioState = 'cta' | 'other' | 'none'
export function bioState(bio: string[] | undefined | null, cta: string | null | undefined): BioState | null {
  if (!Array.isArray(bio)) return null
  if (cta && bio.some(b => sameBioLink(b, cta))) return 'cta'
  return bio.length ? 'other' : 'none'
}

// ── Marque « lien mis en bio par ScaleFlow » (demande du propriétaire, 12/12/2026 : « juste quand l'automatisation est
// faite ça le met ») : ligne sentinelle `__sf_biolink__` de `iremotech_device_meta` ({ compte : { link, at } }, aucun
// SQL), écrite dès que le lien est relu sur la page « Links » (PC : irtBioStore.ts ; serveur : `wbiolink` de worker.mjs).
// La pastille « 🔗 en bio » s'affiche donc tout de suite, sans attendre la prochaine lecture des stats.
export const BIO_ROW = '__sf_biolink__'
export type BioMarks = Record<string, { link: string; at: number }>
/** Contenu de la ligne partagée → marques valides (1 500 au plus, les plus récentes). Pure. */
export function parseBioMarks(raw: unknown): BioMarks {
  const out: [string, { link: string; at: number }][] = []
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const u = k.replace(/^@/, '').toLowerCase(), o = v && typeof v === 'object' ? v as Record<string, unknown> : {}
    const link = bioLinkKey(String(o.link ?? '')), at = Number(o.at)
    if (/^[a-z0-9._]{1,30}$/.test(u) && link && Number.isFinite(at) && at > 0) out.push([u, { link, at }])
  }
  return Object.fromEntries(out.sort((a, b) => a[1].at - b[1].at).slice(-1500))
}
/** Deux jeux de marques → le plus récent par compte. Pure. */
export function mergeBioMarks(a: BioMarks, b: BioMarks): BioMarks {
  const out: BioMarks = { ...a }
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.at > out[k].at) out[k] = v
  return parseBioMarks(out)
}
/** État affiché : la marque de ScaleFlow fait foi si elle est PLUS RÉCENTE que la dernière lecture du profil (ou si le
 *  profil n'a jamais été lu avec ses liens) et que son lien est le lien CTA du compte ; sinon ce que dit le profil. Pure. */
export function bioShown(bio: string[] | undefined | null, statAt: string | number | undefined | null, mark: { link: string; at: number } | undefined | null, cta: string | null | undefined): BioState | null {
  const read = statAt == null ? 0 : typeof statAt === 'number' ? statAt : Date.parse(statAt) || 0
  if (mark && cta && sameBioLink(mark.link, cta) && (!Array.isArray(bio) || mark.at > read)) return 'cta'
  return bioState(bio, cta)
}
