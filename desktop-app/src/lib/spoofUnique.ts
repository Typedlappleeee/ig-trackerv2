// Copies spoofées JAMAIS identiques (demande du propriétaire, 16/12/2026 : « faut que ça soit jamais la même »).
//
// Avant : chaque copie tirait ses réglages au hasard. Un spoof ne change que le zoom (2 à 5 %) et la petite coupe au
// début / à la fin : sur 20 copies d'une même vidéo, 1 chance sur 10 que deux copies aient le même zoom ET le même
// début (donc les mêmes images) ; sur 20 copies d'une même photo, 3 chances sur 10 d'avoir deux fois la même image.
//
// Désormais : la copie n° k d'un fichier a des réglages CHOISIS (plus tirés), différents de ceux des copies 1 à k − 1 :
//   • vidéo : jamais le même couple (zoom, début). Le début est pris sur une grille de 0,05 s — deux débuts différents
//     sont donc écartés d'au moins une image (à 20 images / s et plus) ; les 31 premières copies ont chacune leur zoom.
//   • photo : jamais le même zoom (au dix-millième), les zooms les plus écartés d'abord.
// Le choix est déterministe (même fichier + même numéro = même réglage, sur n'importe quel PC) : il suffit que les
// numéros de copie d'un fichier ne soient jamais repris — c'est le rôle du compteur gardé sur l'original (spoofSeq.ts).
// Les réglages restent ceux du spoof (mêmes formules, rien de plus fort) : on ne fait que choisir le seed.
// Pur (aucune dépendance), testé dans spoofUnique.test.ts.
import { spoofZoomFactor, spoofTrim, SPOOF_ZOOM, type SpoofIntensity } from './studioFilters'

export type SpoofKind = 'video' | 'image'
/** Ce qui change à l'image d'une copie : zoom (3 décimales pour une vidéo, 4 pour une photo), coupe du début / de la fin
 *  (vidéo), qualité JPEG (photo, spoof du serveur). */
export interface SpoofLook { zoom: number; start: number; end: number; q: number }

/** Réglages qu'un seed donne à une copie — mêmes formules que le spoof (serveur `_studio.js` et navigateur). */
export function spoofLook(seed: number, kind: SpoofKind, intensity: SpoofIntensity = 'normal'): SpoofLook {
  const z = spoofZoomFactor(seed, intensity)
  if (kind === 'image') return { zoom: +z.toFixed(4), start: 0, end: 0, q: 2 + Math.round(((Math.sin(seed * 13.7) + 1) / 2) * 2) }
  const t = spoofTrim(seed)
  return { zoom: +z.toFixed(3), start: t.start, end: t.end, q: 0 }
}

/** Écart minimum entre deux débuts de vidéo au même zoom : 0,05 s = au moins une image d'écart dès 20 images / s. */
export const START_STEP = 0.05
const onGrid = (start: number) => Math.round(start * 100) % Math.round(START_STEP * 100) === 0
/** Case occupée par une copie : deux copies d'un même fichier n'ont jamais la même. */
export const lookCell = (l: SpoofLook, kind: SpoofKind) => kind === 'image' ? l.zoom.toFixed(4) : `${l.zoom.toFixed(3)}|${l.start.toFixed(2)}`
const lookExact = (l: SpoofLook, kind: SpoofKind) => kind === 'image' ? `${l.zoom.toFixed(4)}|${l.q}` : `${l.zoom.toFixed(3)}|${l.start.toFixed(2)}|${l.end.toFixed(2)}`

/** Nombre de copies d'un même fichier garanties différentes (au-delà : seul le fichier diffère encore). */
export function spoofCapacity(kind: SpoofKind, intensity: SpoofIntensity = 'normal'): number {
  const [a, b] = SPOOF_ZOOM[intensity] ?? SPOOF_ZOOM.normal
  if (kind === 'image') return Math.round((b - a) * 10000) + 1
  return (Math.round((b - a) * 1000) + 1) * (Math.round(0.7 / START_STEP) + 1)
}

function hash32(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}
function mulberry32(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DRAWS = 6000      // seeds essayés au plus pour une copie
const SHORTLIST = 48    // parmi les premiers seeds valables, on garde le plus éloigné des copies déjà faites
type Seq = { seeds: number[]; looks: SpoofLook[]; cells: Set<string>; exact: Set<string>; zooms: Set<string> }
const cache = new Map<string, Seq>()

// Écart entre deux copies : un zoom différent passe toujours devant (une vidéo trop courte n'est pas coupée : seul le
// zoom la distingue), puis l'écart des débuts.
function gap(a: SpoofLook, b: SpoofLook, kind: SpoofKind, zr: number): number {
  const dz = Math.abs(a.zoom - b.zoom) / zr
  if (kind === 'image') return dz
  const ds = Math.abs(a.start - b.start) / 0.7
  return dz > 1e-9 ? 1 + dz + ds / 50 : ds
}

function nextSeed(seq: Seq, key: string, k: number, kind: SpoofKind, intensity: SpoofIntensity): number {
  const [za, zb] = SPOOF_ZOOM[intensity] ?? SPOOF_ZOOM.normal
  const zr = zb - za, dec = kind === 'image' ? 10000 : 1000
  const rng = mulberry32(hash32(`${key}|${kind}|${intensity}|${k}`))
  let spare = 0, first = 0
  // `newZoom` : tant qu'il reste un zoom jamais servi pour ce fichier (vidéo : 31 valeurs), la copie le prend.
  const pick = (newZoom: boolean, draws = DRAWS, shortlist = SHORTLIST): number => {
    let best = 0, bestScore = -1, kept = 0
    for (let i = 0; i < draws && kept < shortlist; i++) {
      const seed = 1 + Math.floor(rng() * 1_999_999_998)
      if (!first) first = seed
      // zoom à cheval sur un arrondi (à 1 / 10 000 près) : écarté, pour que le serveur et le navigateur arrondissent pareil
      const raw = spoofZoomFactor(seed, intensity) * dec
      if (Math.abs(raw - Math.floor(raw) - 0.5) < 1e-4) continue
      const l = spoofLook(seed, kind, intensity)
      if (!spare && !seq.exact.has(lookExact(l, kind))) spare = seed
      if (kind === 'video' && !onGrid(l.start)) continue
      if (seq.cells.has(lookCell(l, kind))) continue
      if (newZoom && seq.zooms.has(l.zoom.toFixed(3))) continue
      let score = 1e9
      for (const u of seq.looks) { const g = gap(l, u, kind, zr); if (g < score) score = g }
      kept++
      if (score > bestScore) { bestScore = score; best = seed }
    }
    return best
  }
  const zoomsLeft = kind === 'video' && seq.zooms.size < Math.round(zr * 1000) + 1
  // dernières cases libres (elles sont rares à tirer) : recherche longue, la 1re trouvée est prise
  const cellsLeft = seq.cells.size < spoofCapacity(kind, intensity)
  // toutes les cases sont prises (des centaines de copies du même fichier) : au moins un réglage exact jamais servi
  return (zoomsLeft ? pick(true) : 0) || pick(false) || (cellsLeft ? pick(false, 400_000, 1) : 0) || spare || first
}

/** Seed de la copie n° `variant` (1, 2, 3…) du fichier `key` : ses réglages ne sont ceux d'aucune copie de numéro plus
 *  petit du même fichier. Déterministe. `key` = titre de l'original (le même partout où ce fichier est spoofé). */
export function spoofSeedFor(key: string, variant: number, kind: SpoofKind, intensity: SpoofIntensity = 'normal'): number {
  const n = Math.max(1, Math.floor(variant) || 1)
  const id = `${key}|${kind}|${intensity}`
  let seq = cache.get(id)
  if (!seq) { seq = { seeds: [], looks: [], cells: new Set(), exact: new Set(), zooms: new Set() }; cache.set(id, seq); if (cache.size > 400) cache.delete(cache.keys().next().value as string) }
  while (seq.seeds.length < n) {
    const seed = nextSeed(seq, key, seq.seeds.length + 1, kind, intensity)
    const l = spoofLook(seed, kind, intensity)
    seq.seeds.push(seed); seq.looks.push(l); seq.cells.add(lookCell(l, kind)); seq.exact.add(lookExact(l, kind)); seq.zooms.add(l.zoom.toFixed(3))
  }
  return seq.seeds[n - 1]
}

// ── Compteur de copies, gardé sur l'original (tag de sa ligne de la Banque) ─────────────────────────────────────────
// Un numéro de copie ne doit JAMAIS resservir pour le même fichier, même quand la copie a été publiée puis vidée de la
// corbeille : le plus grand numéro donné est gardé dans un tag « spoofn:<N> » de l'original (aucun SQL).
export const SPOOF_SEQ = 'spoofn:'
export const isSpoofSeqTag = (t: string) => t.startsWith(SPOOF_SEQ)
/** Plus grand numéro de copie déjà donné pour cet original (0 = aucune copie numérotée). Pure. */
export function spoofSeqOf(tags: readonly string[] | null | undefined): number {
  let top = 0
  for (const t of tags ?? []) if (isSpoofSeqTag(t)) { const n = Number(t.slice(SPOOF_SEQ.length)); if (Number.isInteger(n) && n > top) top = n }
  return top
}
/** Les mêmes tags avec le compteur à `n` (jamais en dessous de celui déjà là). Pure. */
export function withSpoofSeq(tags: readonly string[] | null | undefined, n: number): string[] {
  const top = Math.max(spoofSeqOf(tags), Math.floor(n) || 0)
  return [...(tags ?? []).filter(t => !isSpoofSeqTag(t)), ...(top > 0 ? [`${SPOOF_SEQ}${top}`] : [])]
}
/** Numéro d'une copie d'après son titre (« Vidéo · copie 7 » → 7, « Vidéo · v3 » avec sep « · v »). null sinon. Pure. */
export function copyNumber(title: string, base: string, sep = ' · copie '): number | null {
  if (!title.startsWith(base + sep)) return null
  const n = Number(title.slice(base.length + sep.length).trim())
  return Number.isInteger(n) && n > 0 ? n : null
}
