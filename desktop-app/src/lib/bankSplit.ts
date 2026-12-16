// Banque : SÉPARER des vidéos différentes rangées sous le même nom.
//
// Signalé par le propriétaire le 16/12/2026 (capture : une pile « char_knz 274 · 58 copies » qui mélange plusieurs Reels).
// Genjutsu donnait parfois le même numéro à plusieurs vidéos (corrigé dans gjVideoNo.ts) ; la Banque empile les copies
// par NOM, donc les copies de toutes ces vidéos se retrouvaient dans la même pile, et rien ne dit, en base, à quelle
// vidéo appartient une copie. On le retrouve À L'IMAGE : la miniature d'une copie est comparée à quelques images du
// début de chaque vidéo d'origine (une copie spoofée = la même vidéo, zoomée de 2 à 5 %, décalée de 0,1 à 0,8 s).
// Essayé le 16/12/2026 sur 4 vrais Reels et 16 copies : la bonne vidéo est à 2–10 d'écart, une autre à 41 et plus.
// Une copie n'est rangée que si c'est NET (sinon elle reste sous l'ancien nom) ; seuls des NOMS changent, aucun fichier
// n'est touché ni supprimé. Règles pures testées dans bankSplit.test.ts ; lecture des images (navigateur) en bas.
import { baseTitle } from './bankSpaces'
import { spoofSeqOf, withSpoofSeq } from './spoofUnique'

export type SplitItem = { id: string; title: string | null; folder: string | null; created_at: string; storage_path: string | null; thumbnail_path: string | null; tags: string[] | null }
/** Image réduite à une grille 8 × 8, rouge / vert / bleu (192 nombres de 0 à 255). */
export type Desc = number[]
export type MixedGroup = { key: string; name: string; originals: SplitItem[]; copies: SplitItem[] }

const isOriginal = (i: SplitItem) => !!(i.title ?? '').trim() && !(i.title ?? '').includes(' · ')
/** Groupes (même dossier, même nom) qui ont au moins DEUX originaux : des vidéos différentes sous un seul nom. Pure. */
export function mixedGroups(list: readonly SplitItem[]): MixedGroup[] {
  const by = new Map<string, SplitItem[]>()
  for (const i of list) {
    const b = baseTitle(i.title)
    if (!b) continue
    const k = `${i.folder ?? ''}|${b}`
    const g = by.get(k); if (g) g.push(i); else by.set(k, [i])
  }
  const out: MixedGroup[] = []
  for (const [key, g] of by) {
    const originals = g.filter(isOriginal).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
    if (originals.length < 2) continue
    out.push({ key, name: (originals[0].title ?? '').trim(), originals, copies: g.filter(i => !isOriginal(i)).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)) })
  }
  return out
}

/** Écart moyen entre deux images réduites (0 = pareilles, ~40 et plus = deux scènes différentes). Pure. */
export function descDist(a: Desc, b: Desc): number {
  const n = Math.min(a.length, b.length)
  if (!n) return Infinity
  let s = 0
  for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i])
  return s / n
}
export const MATCH_MAX = 20     // au-delà, ce n'est pas la même vidéo
export const MATCH_RATIO = 1.7  // la 2e vidéo la plus proche doit être nettement plus loin…
export const MATCH_GAP = 8      // … d'au moins cet écart
/** Vidéo à laquelle appartient une copie : la plus proche à l'image, et seulement si c'est net. null sinon. Pure. */
export function matchCopy(copy: Desc | null, originals: readonly { id: string; frames: readonly Desc[] }[]): string | null {
  if (!copy) return null
  const d = originals.map(o => ({ id: o.id, d: o.frames.reduce((m, f) => Math.min(m, descDist(copy, f)), Infinity) })).sort((a, b) => a.d - b.d)
  if (!d.length || d[0].d > MATCH_MAX) return null
  if (d.length > 1 && (d[1].d < d[0].d * MATCH_RATIO || d[1].d - d[0].d < MATCH_GAP)) return null
  return d[0].id
}

export type SplitPlan = {
  /** nouveaux titres (seulement ceux qui changent) */
  renames: { id: string; title: string }[]
  /** compteur de copies à poser sur chaque original (plus grand numéro de « · copie N » rangé avec lui) */
  counters: { id: string; tags: string[] }[]
  /** nom de chaque vidéo après la séparation, et nombre de copies rangées avec elle */
  videos: { id: string; title: string; copies: number }[]
  /** copies qu'on n'a pas su ranger (laissées sous l'ancien nom) */
  unknown: number
}
/** Plan de séparation d'un groupe : la vidéo la plus ancienne garde le nom, les autres deviennent « <nom> (2) »,
 *  « (3) »… (jamais un nom déjà pris, `taken`) ; chaque copie reconnue (`owner`) prend le nom de sa vidéo, avec un
 *  numéro qui n'est pas déjà pris dans sa pile. Pure. */
export function planSplit(g: MixedGroup, owner: ReadonlyMap<string, string | null>, taken: (title: string) => boolean): SplitPlan {
  const renames: SplitPlan['renames'] = [], counters: SplitPlan['counters'] = [], videos: SplitPlan['videos'] = []
  const nameOf = new Map<string, string>(), given = new Set<string>()
  let k = 2
  g.originals.forEach((o, i) => {
    let t = (o.title ?? '').trim()
    if (i > 0) {
      do { t = `${g.name} (${k++})` } while (given.has(t.toLowerCase()) || taken(t))
      renames.push({ id: o.id, title: t })
    }
    given.add(t.toLowerCase()); nameOf.set(o.id, t)
  })
  let unknown = 0
  for (const o of g.originals) {
    const mine = g.copies.filter(c => owner.get(c.id) === o.id), name = nameOf.get(o.id)!
    const used = new Set<string>()
    let top = 0
    // 1er passage : les numéros déjà là sont gardés quand ils sont libres ; 2e : les doublons prennent le numéro suivant
    const later: { c: SplitItem; kind: string }[] = []
    for (const c of mine) {
      const suffix = (c.title ?? '').slice((c.title ?? '').indexOf(' · '))
      const m = /^ · (copie |v)(\d+)$/.exec(suffix)
      if (m && used.has(suffix.toLowerCase())) { later.push({ c, kind: m[1] }); continue }
      used.add(suffix.toLowerCase())
      if (m && m[1] === 'copie ') top = Math.max(top, Number(m[2]))
      if (name + suffix !== c.title) renames.push({ id: c.id, title: name + suffix })
    }
    for (const { c, kind } of later) {
      let n = 1
      while (used.has(` · ${kind}${n}`.toLowerCase())) n++
      const suffix = ` · ${kind}${n}`
      used.add(suffix.toLowerCase())
      if (kind === 'copie ') top = Math.max(top, n)
      renames.push({ id: c.id, title: name + suffix })
    }
    if (top > spoofSeqOf(o.tags)) counters.push({ id: o.id, tags: withSpoofSeq(o.tags, top) })
    videos.push({ id: o.id, title: name, copies: mine.length })
  }
  for (const c of g.copies) if (!owner.get(c.id)) unknown++
  return { renames, counters, videos, unknown }
}

// ── Lecture des images (navigateur) ─────────────────────────────────────────────────────────────────────────────────
const GRID = 8, FINE = 64, CROP = 0.86
/** Instants lus dans la vidéo d'origine : la miniature d'une copie est prise 0,3 à 0,6 s après son début, lui-même
 *  0,1 à 0,8 s après celui de l'original. */
export const FRAME_TIMES = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5]

/** Réduit des pixels `FINE × FINE` (RVBA) à la grille 8 × 8 : moyenne de chaque case. Pure. */
export function gridOf(rgba: ArrayLike<number>, size = FINE): Desc {
  const cell = size / GRID, out: Desc = []
  for (let gy = 0; gy < GRID; gy++) for (let gx = 0; gx < GRID; gx++) {
    let r = 0, g = 0, b = 0
    for (let y = gy * cell; y < (gy + 1) * cell; y++) for (let x = gx * cell; x < (gx + 1) * cell; x++) { const p = (y * size + x) * 4; r += rgba[p]; g += rgba[p + 1]; b += rgba[p + 2] }
    const n = cell * cell
    out.push(Math.round(r / n), Math.round(g / n), Math.round(b / n))
  }
  return out
}
function descOf(src: CanvasImageSource, w: number, h: number): Desc | null {
  if (!w || !h) return null
  const c = document.createElement('canvas'); c.width = FINE; c.height = FINE
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  // le centre seulement : le zoom du spoof rogne les bords
  const cw = w * CROP, ch = h * CROP
  ctx.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, FINE, FINE)
  try { return gridOf(ctx.getImageData(0, 0, FINE, FINE).data) } catch { return null }
}
/** Image réduite d'une miniature (lien signé). null si elle ne se charge pas. */
export function imageDesc(url: string): Promise<Desc | null> {
  return new Promise(resolve => {
    const img = new Image()
    const t = setTimeout(() => resolve(null), 15_000)
    img.crossOrigin = 'anonymous'
    img.onload = () => { clearTimeout(t); resolve(descOf(img, img.naturalWidth, img.naturalHeight)) }
    img.onerror = () => { clearTimeout(t); resolve(null) }
    img.src = url
  })
}
/** Images réduites d'une vidéo aux instants donnés (ceux qui dépassent sa durée sont sautés). [] si elle ne se lit pas. */
export function videoFrames(url: string, times: readonly number[] = FRAME_TIMES): Promise<Desc[]> {
  return new Promise(resolve => {
    const v = document.createElement('video'), out: Desc[] = []
    let done = false, k = 0, list: number[] = []
    const finish = () => { if (done) return; done = true; clearTimeout(timer); v.removeAttribute('src'); try { v.load() } catch { /* rien */ } resolve(out) }
    const timer = setTimeout(finish, 40_000)
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'
    v.onerror = finish
    const seek = () => { if (k >= list.length) { finish(); return } try { v.currentTime = list[k] } catch { finish() } }
    v.onloadedmetadata = () => { const d = v.duration || 0; list = times.filter(t => t < d - 0.05); if (!list.length) list = [Math.max(0, d / 2)]; seek() }
    // laisse le décodeur peindre l'image avant de la lire (sinon image noire sur certains navigateurs)
    v.onseeked = () => { setTimeout(() => { const d = descOf(v, v.videoWidth, v.videoHeight); if (d) out.push(d); k++; seek() }, 60) }
    v.src = url
  })
}

const isImagePath = (p: string | null | undefined) => /\.(jpe?g|png|webp|gif|bmp)$/i.test(p ?? '')
/** Retrouve à l'image la vidéo de chaque copie d'un groupe. `urlOf` = lien signé d'un chemin du stockage. */
export async function ownersByImage(g: MixedGroup, urlOf: (path: string) => Promise<string | null>, onStep?: (done: number, total: number) => void): Promise<Map<string, string | null>> {
  const total = g.originals.length + g.copies.length
  let done = 0
  const step = () => onStep?.(++done, total)
  const originals: { id: string; frames: Desc[] }[] = []
  for (const o of g.originals) {
    let frames: Desc[] = []
    const vu = o.storage_path ? await urlOf(o.storage_path) : null
    // une photo est comparée telle quelle, une vidéo par quelques images de son début
    if (vu && isImagePath(o.storage_path)) { const d = await imageDesc(vu); if (d) frames = [d] }
    else if (vu) frames = await videoFrames(vu)
    // vidéo illisible dans ce navigateur : au moins sa miniature
    if (!frames.length && o.thumbnail_path) { const tu = await urlOf(o.thumbnail_path), d = tu ? await imageDesc(tu) : null; if (d) frames = [d] }
    originals.push({ id: o.id, frames }); step()
  }
  const usable = originals.filter(o => o.frames.length)
  const owner = new Map<string, string | null>()
  let k = 0
  await Promise.all(Array.from({ length: Math.min(6, g.copies.length) }, async () => {
    for (;;) {
      const c = g.copies[k++]
      if (!c) return
      const cp = c.thumbnail_path ?? (isImagePath(c.storage_path) ? c.storage_path : null)
      const tu = cp ? await urlOf(cp) : null
      // toutes les vidéos d'origine doivent avoir été lues : sinon la « plus proche » pourrait être la mauvaise
      owner.set(c.id, tu && usable.length === originals.length ? matchCopy(await imageDesc(tu), usable) : null); step()
    }
  }))
  return owner
}
