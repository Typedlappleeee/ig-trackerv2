// OCR local via Tesseract.js — 100 % embarqué (worker + cœur wasm + langue servis
// depuis public/tesseract/, aucun CDN). Sert à LIRE l'écran d'un iPhone iRemoTech
// (ex. le sélecteur de container Crane « Select Container ») pour taper au bon endroit.
//
// Les coordonnées renvoyées sont dans l'espace PIXEL de l'image d'ORIGINE (les
// prétraitements internes sont re-convertis) = le même espace que les taps iRemoTech.
import { createWorker, type Worker } from 'tesseract.js'

export interface OcrWord { text: string; x: number; y: number; w: number; h: number; cx: number; cy: number; conf: number }
export interface OcrOpts {
  scale?: number       // agrandissement avant OCR (défaut 2.5) — clé pour les petits chiffres
  threshold?: number | null   // binarisation : lum < seuil → noir (défaut 195). null = pas de binarisation
  invert?: boolean     // inverse les tons (texte CLAIR sur fond FONCÉ → lisible par Tesseract)
  cropY?: [number, number]     // recadre verticalement [y0,y1] en fractions (0..1) → OCR focalisé, texte plus gros
  cropX?: [number, number]     // recadre horizontalement [x0,x1] en fractions (0..1) (ex. un seul compteur du profil)
  psms?: string[]      // modes de segmentation à fusionner (défaut ['6','11'])
  whiteText?: boolean  // isole le texte BLANC plus clair que son voisinage (libellés d'icônes, même sur fond clair)
}

const BASE = import.meta.env.BASE_URL // '/' en web, './' en Electron
let workerP: Promise<Worker> | null = null

async function getWorker(): Promise<Worker> {
  if (workerP) return workerP
  workerP = (async () => {
    return createWorker('eng', 1, {
      workerPath: `${BASE}tesseract/worker.min.js`,
      corePath: `${BASE}tesseract`,
      langPath: `${BASE}tesseract`,
      gzip: true,
    })
  })()
  workerP.catch(() => { workerP = null })
  return workerP
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
}

// CAPTURE DÉCODÉE UNE SEULE FOIS (audit du 07/12/2026 : « beaucoup de crash / la page ne répond pas ») : chaque fonction
// ci-dessous redécodait la capture et créait une toile pleine taille à CHAQUE appel (jusqu'à 12 fois pour lire un seul
// interrupteur), sur le fil principal du navigateur, multiplié par le nombre d'iPhones en parallèle. Les dernières
// captures décodées sont gardées (pixels lus une fois, toile côté processeur `willReadFrequently`).
interface Decoded { img: HTMLImageElement; W: number; H: number; data: Uint8ClampedArray }
const DECODED = new Map<string, Promise<Decoded>>()
const DECODED_MAX = 16
function decoded(image: string): Promise<Decoded> {
  const hit = DECODED.get(image)
  if (hit) { DECODED.delete(image); DECODED.set(image, hit); return hit }   // le plus récent en dernier
  const p = loadImg(image).then(img => {
    const W = img.naturalWidth, H = img.naturalHeight
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H
    const ctx = cv.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, W, H).data
    cv.width = cv.height = 0
    return { img, W, H, data }
  })
  DECODED.set(image, p)
  p.catch(() => { DECODED.delete(image) })
  while (DECODED.size > DECODED_MAX) DECODED.delete(DECODED.keys().next().value as string)
  return p
}
/** Comme `getImageData(x, y, w, h).data` (hors image = 0), lu dans la capture décodée. Le tableau entier quand la zone
 *  est l'image complète (lecture seule). */
function rect(d: Decoded, x: number, y: number, w: number, h: number): Uint8ClampedArray {
  x = Math.round(x); y = Math.round(y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h))
  if (x === 0 && y === 0 && w === d.W && h === d.H) return d.data
  const out = new Uint8ClampedArray(w * h * 4)
  for (let yy = 0; yy < h; yy++) {
    const sy = y + yy
    if (sy < 0 || sy >= d.H) continue
    const xa = Math.max(0, x), xb = Math.min(d.W, x + w)
    if (xb <= xa) continue
    out.set(d.data.subarray((sy * d.W + xa) * 4, (sy * d.W + xb) * 4), (yy * w + (xa - x)) * 4)
  }
  return out
}

// Agrandit + met en niveaux de gris + binarise (chiffres foncés → noir sur blanc).
// Améliore énormément la lecture de chiffres clairs/peu contrastés (sélecteur Crane).
// Retourne l'image prétraitée + l'offset vertical (px, espace d'origine) dû au recadrage.
// L'image préparée part en PNG encodé EN ARRIÈRE-PLAN (`toBlob`) : avant, `toDataURL` encodait sur le fil principal et
// Tesseract redécoupait ensuite le texte base64 caractère par caractère (des millions d'éléments à chaque lecture).
const toPng = (cv: HTMLCanvasElement): Promise<Blob> => new Promise((res, rej) => cv.toBlob(b => { cv.width = cv.height = 0; if (b) res(b); else rej(new Error('PNG impossible')) }, 'image/png'))
async function preprocess(image: string, scale: number, threshold: number | null, invert: boolean, cropY?: [number, number], whiteText = false, cropX?: [number, number]): Promise<{ url: Blob; offY: number; offX: number }> {
  const { img } = await decoded(image)
  const oW = img.naturalWidth, oH = img.naturalHeight
  const y0 = cropY ? Math.max(0, Math.round(cropY[0] * oH)) : 0
  const y1 = cropY ? Math.min(oH, Math.round(cropY[1] * oH)) : oH
  const x0 = cropX ? Math.max(0, Math.round(cropX[0] * oW)) : 0
  const x1 = cropX ? Math.min(oW, Math.round(cropX[1] * oW)) : oW
  const srcH = Math.max(1, y1 - y0), srcW = Math.max(1, x1 - x0)
  const W = Math.max(1, Math.round(srcW * scale)), H = Math.max(1, Math.round(srcH * scale))
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, x0, y0, srcW, srcH, 0, 0, W, H)
  const d = ctx.getImageData(0, 0, W, H); const p = d.data
  if (whiteText) { whiteTextMask(p, W, H, scale); ctx.putImageData(d, 0, 0); return { url: await toPng(cv), offY: y0, offX: x0 } }
  for (let i = 0; i < p.length; i += 4) {
    let g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]
    if (invert) g = 255 - g
    const v = threshold == null ? g : (g < threshold ? 0 : 255)
    p[i] = p[i + 1] = p[i + 2] = v
  }
  ctx.putImageData(d, 0, 0)
  return { url: await toPng(cv), offY: y0, offX: x0 }
}

// Libellés d'icônes iOS : texte BLANC (avec une légère ombre). Un pixel est du texte s'il est
// quasi blanc ET nettement plus clair que la moyenne de son voisinage (fenêtre ~15 px) → noir sur
// blanc, que le fond d'écran soit sombre ou CLAIR. Les grands aplats blancs (icônes blanches)
// restent blancs (pas plus clairs que leur voisinage).
function whiteTextMask(p: Uint8ClampedArray, W: number, H: number, scale: number): void {
  const N = W * H
  const L = new Float32Array(N), ok = new Uint8Array(N)
  for (let i = 0, j = 0; j < N; i += 4, j++) {
    const r = p[i], g = p[i + 1], b = p[i + 2]
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b)
    L[j] = 0.299 * r + 0.587 * g + 0.114 * b
    ok[j] = mn > 195 && mx - mn < 45 ? 1 : 0
  }
  const S = new Float64Array((W + 1) * (H + 1))           // image intégrale
  for (let y = 0; y < H; y++) {
    let row = 0
    for (let x = 0; x < W; x++) { row += L[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row }
  }
  const rad = Math.max(3, Math.round(7 * scale))
  for (let y = 0; y < H; y++) {
    const ya = Math.max(0, y - rad), yb = Math.min(H - 1, y + rad)
    for (let x = 0; x < W; x++) {
      const j = y * W + x
      let v = 255
      if (ok[j]) {
        const xa = Math.max(0, x - rad), xb = Math.min(W - 1, x + rad)
        const sum = S[(yb + 1) * (W + 1) + xb + 1] - S[ya * (W + 1) + xb + 1] - S[(yb + 1) * (W + 1) + xa] + S[ya * (W + 1) + xa]
        if (L[j] - sum / ((xb - xa + 1) * (yb - ya + 1)) > 8) v = 0
      }
      p[j * 4] = p[j * 4 + 1] = p[j * 4 + 2] = v
    }
  }
}

// Sérialise les appels OCR : le worker Tesseract est unique, donc deux lectures
// concurrentes (ex. 2 iPhones en parallèle) se télescoperaient. Le mutex garde les
// taps/attentes/uploads parallèles et ne sérialise QUE la reconnaissance.
let ocrMutex: Promise<unknown> = Promise.resolve()
let lastParams = ''   // réglages posés sur le worker (liste de caractères + mode) : reposés seulement s'ils changent
// Le worker Tesseract (mémoire WASM qui ne fait que grossir) est RECRÉÉ toutes les 400 lectures et libéré après 2 min
// sans lecture (fin des automatisations) — avant, il gardait sa taille maximale jusqu'à la fermeture de l'onglet.
let ocrUses = 0, ocrBusy = false
let idleTimer: ReturnType<typeof setTimeout> | null = null
export async function ocrWords(image: string, whitelist?: string, opts?: OcrOpts): Promise<OcrWord[]> {
  const run = async () => {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null }
    if (ocrUses >= 400) { ocrUses = 0; await terminateOcr() }
    ocrBusy = true
    try { return await ocrWordsInner(image, whitelist, opts) }
    finally {
      ocrBusy = false
      idleTimer = setTimeout(() => { idleTimer = null; if (!ocrBusy) void terminateOcr() }, 120_000)
    }
  }
  const p = ocrMutex.then(run, run)
  ocrMutex = p.then(() => undefined, () => undefined)
  return p
}

// Lit les « mots » d'une image avec leurs positions (dans l'espace de l'image d'origine).
// `whitelist` restreint les caractères (ex. chiffres) → plus fiable.
async function ocrWordsInner(image: string, whitelist?: string, opts?: OcrOpts): Promise<OcrWord[]> {
  const scale = opts?.scale ?? 2.5
  const threshold = opts?.threshold === undefined ? 195 : opts.threshold
  const invert = opts?.invert ?? false
  const psms = opts?.psms ?? ['6', '11']
  const pre = await preprocess(image, scale, threshold, invert, opts?.cropY, opts?.whiteText, opts?.cropX)
  const src = pre.url, offY = pre.offY, offX = pre.offX
  const w = await getWorker()
  const merged: OcrWord[] = []
  for (const psm of psms) {
    // On (re)définit TOUJOURS la whitelist : sinon un filtre chiffres posé à un appel
    // précédent resterait actif et empêcherait de relire des lettres (ex. « Instagram »).
    const params = `${whitelist ?? ''}\u0000${psm}`
    if (params !== lastParams) { await w.setParameters({ tessedit_char_whitelist: whitelist ?? '', tessedit_pageseg_mode: psm } as never); lastParams = params }
    const { data } = await w.recognize(src, undefined, { blocks: true })
    ocrUses++
    type AnyWord = { text?: string; confidence?: number; bbox?: { x0: number; y0: number; x1: number; y1: number } }
    const blocks = (data as { blocks?: unknown[] }).blocks ?? []
    for (const block of blocks as Array<{ paragraphs?: unknown[] }>) {
      for (const para of (block.paragraphs ?? []) as Array<{ lines?: unknown[] }>) {
        for (const line of (para.lines ?? []) as Array<{ words?: unknown[] }>) {
          for (const word of (line.words ?? []) as AnyWord[]) {
            const b = word.bbox; const t = (word.text ?? '').trim()
            if (!b || !t) continue
            const x = b.x0 / scale + offX, y = b.y0 / scale + offY, ww = (b.x1 - b.x0) / scale, hh = (b.y1 - b.y0) / scale
            merged.push({ text: t, x, y, w: ww, h: hh, cx: Math.round(x + ww / 2), cy: Math.round(y + hh / 2), conf: word.confidence ?? 0 })
          }
        }
      }
    }
  }
  // Dédoublonnage : même texte à ~même hauteur (les 2 passes PSM se recouvrent).
  const out: OcrWord[] = []
  for (const m of merged) {
    if (out.some(o => o.text === m.text && Math.abs(o.cy - m.cy) < 20 && Math.abs(o.cx - m.cx) < 40)) continue
    out.push(m)
  }
  return out
}

// Détecte le bouton d'action Instagram par sa COULEUR (bleu vif : Next/Share/Partager),
// dans une bande verticale [yMin,yMax]. Les outils (Overlay, Captions…) sont gris → ignorés.
// Renvoie le centre du plus gros amas bleu, en coordonnées de l'image d'origine. null si absent.
export async function findBlueButton(image: string, yMin = 0.55, yMax = 1, xMin = 0, xMax = 1): Promise<{ cx: number; cy: number } | null> {
  const px = await decoded(image)
  const W = px.W, H = px.H
  const y0 = Math.max(0, Math.round(yMin * H)), y1 = Math.min(H, Math.round(yMax * H))
  // Bande horizontale optionnelle : pour un bouton connu à droite (Next/Share), on
  // ignore le reste → évite qu'un amas bleu à gauche décale le centre (ex. « First draft »).
  const x0 = Math.max(0, Math.round(xMin * W)), x1 = Math.min(W, Math.round(xMax * W))
  const rows = Math.max(1, y1 - y0)
  const data = rect(px, 0, y0, W, rows)
  let sx = 0, sy = 0, n = 0
  let minX = W, maxX = 0, minY = rows, maxY = 0
  for (let yy = 0; yy < rows; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 4
      const r = data[i], g = data[i + 1], b = data[i + 2]
      // Bleu Instagram (#0095F6 / #3897F0) : B élevé, R faible, B >> R.
      if (b > 170 && r < 130 && b > r + 70 && g > 70 && g < 205) {
        sx += xx; sy += yy; n++
        if (xx < minX) minX = xx; if (xx > maxX) maxX = xx
        if (yy < minY) minY = yy; if (yy > maxY) maxY = yy
      }
    }
  }
  if (n < 120) return null // pas assez de bleu → pas de bouton
  // Centre de la boîte englobante (plus stable que le centroïde si le bleu est irrégulier).
  return { cx: Math.round((minX + maxX) / 2), cy: y0 + Math.round((minY + maxY) / 2) }
}

/** Pastilles bleues cochées (une par ligne de liste) dans une colonne : centres verticaux de chaque amas bleu
 *  (« Follow 5 or more people » : comptes pré-cochés à décocher). */
export async function findBlueDots(image: string, xMin: number, xMax: number, yMin: number, yMax: number): Promise<{ cx: number; cy: number }[]> {
  const px = await decoded(image)
  const W = px.W, H = px.H
  const x0 = Math.round(xMin * W), x1 = Math.round(xMax * W), y0 = Math.round(yMin * H), y1 = Math.round(yMax * H)
  const data = rect(px, x0, y0, x1 - x0, y1 - y0)
  const bw = x1 - x0
  const out: { cx: number; cy: number }[] = []
  let start = -1, sx = 0, n = 0
  for (let yy = 0; yy <= y1 - y0; yy++) {
    let cnt = 0, rx = 0
    if (yy < y1 - y0) for (let xx = 0; xx < bw; xx++) {
      const i = (yy * bw + xx) * 4
      const r = data[i], g = data[i + 1], b = data[i + 2]
      if (b > 170 && r < 130 && b > r + 70 && g > 70 && g < 205) { cnt++; rx += xx }
    }
    if (cnt >= 4) { if (start < 0) { start = yy; sx = 0; n = 0 } sx += rx; n += cnt }
    else if (start >= 0) {
      if (yy - start >= 12) out.push({ cx: x0 + Math.round(sx / n), cy: y0 + Math.round((start + yy) / 2) })
      start = -1
    }
  }
  return out
}

/** Disques blancs PLEINS (pastille numérotée d'une photo cochée dans la galerie « New post » en sélection
 *  multiple) dans la bande [yMin,yMax] : diamètre 4–8 % de la largeur, rempli, entouré de pixels NON blancs
 *  (une photo blanche sous un rond translucide ne compte pas). Centres en pixels de l'image d'origine. */
export async function findWhiteDisks(image: string, yMin: number, yMax: number): Promise<{ cx: number; cy: number }[]> {
  const px = await decoded(image)
  const W = px.W, H = px.H
  const y0 = Math.max(0, Math.round(yMin * H)), y1 = Math.min(H, Math.round(yMax * H)), rows = Math.max(1, y1 - y0)
  const data = rect(px, 0, y0, W, rows)
  const white = (x: number, y: number) => { const i = (y * W + x) * 4; return data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240 }
  return whiteDisksIn(white, W, rows).map(d => ({ cx: d.cx, cy: d.cy + y0 }))
}

/** Cœur pur de `findWhiteDisks` (testé) : composantes connexes blanches de la taille d'une pastille. */
export function whiteDisksIn(white: (x: number, y: number) => boolean, W: number, rows: number): { cx: number; cy: number }[] {
  const seen = new Uint8Array(W * rows)
  const out: { cx: number; cy: number }[] = []
  const dMin = W * 0.04, dMax = W * 0.085
  for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) {
    if (seen[y * W + x] || !white(x, y)) continue
    let n = 0, minX = x, maxX = x, minY = y, maxY = y, big = false
    const st = [y * W + x]; seen[y * W + x] = 1
    while (st.length) {
      const p = st.pop()!, px = p % W, py = (p - px) / W
      n++
      if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py
      if (maxX - minX > dMax * 2 || maxY - minY > dMax * 2) big = true
      for (const [qx, qy] of [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]]) {
        if (qx < 0 || qy < 0 || qx >= W || qy >= rows) continue
        const q = qy * W + qx
        if (!seen[q] && white(qx, qy)) { seen[q] = 1; st.push(q) }
      }
    }
    if (big) continue
    const w = maxX - minX + 1, h = maxY - minY + 1
    if (w < dMin || w > dMax || h < dMin || h > dMax || Math.abs(w - h) > 0.3 * Math.max(w, h)) continue
    if (n / (w * h) < 0.55) continue
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, r = Math.max(w, h) * 0.8
    let outside = 0, tot = 0
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, sx = Math.round(cx + Math.cos(a) * r), sy = Math.round(cy + Math.sin(a) * r)
      if (sx < 0 || sy < 0 || sx >= W || sy >= rows) continue
      tot++; if (!white(sx, sy)) outside++
    }
    if (tot && outside / tot >= 0.6) out.push({ cx: Math.round(cx), cy: Math.round(cy) })
  }
  return out
}

/** Bouton flottant AssistiveTouch d'iOS (carré gris arrondi ~60 px, disque blanc au centre). Il se déplace et peut
 *  couvrir un bouton d'Instagram (vu en vrai sur STEVIE10 : posé sur le « + », chaque tap ouvrait le sélecteur
 *  d'apps). Renvoie son centre en pixels, ou null. */
export async function findAssistiveTouch(image: string): Promise<{ cx: number; cy: number } | null> {
  const px = await decoded(image)
  const W = px.W, H = px.H
  const data = px.data
  return assistiveTouchIn((x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2]] }, W, H)
}

/** Cœur pur de `findAssistiveTouch` (testé) : disque blanc rond entouré d'un anneau GRIS neutre. */
export function assistiveTouchIn(rgb: (x: number, y: number) => [number, number, number], W: number, H: number): { cx: number; cy: number } | null {
  const white = (x: number, y: number) => { const [r, g, b] = rgb(x, y); return r > 232 && g > 232 && b > 232 }
  // anneau semi-transparent : gris plus ou moins teinté par le fond (photo, barre d'état bleue) → tolérance large
  const grey = (x: number, y: number) => { const [r, g, b] = rgb(x, y); const l = (r + g + b) / 3, sat = Math.max(r, g, b) - Math.min(r, g, b); return sat < 45 && l > 70 && l < 228 }
  const seen = new Uint8Array(W * H)
  const dMin = W * 0.05, dMax = W * 0.13
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    if (seen[y * W + x] || !white(x, y)) continue
    let n = 0, minX = x, maxX = x, minY = y, maxY = y, big = false
    const st = [y * W + x]; seen[y * W + x] = 1
    while (st.length) {
      const p = st.pop()!, px = p % W, py = (p - px) / W
      n++
      if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py
      if (maxX - minX > dMax * 1.5 || maxY - minY > dMax * 1.5) { big = true }
      if (big) continue
      for (const [qx, qy] of [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]]) {
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue
        const q = qy * W + qx
        if (!seen[q] && white(qx, qy)) { seen[q] = 1; st.push(q) }
      }
    }
    if (big) continue
    const w = maxX - minX + 1, h = maxY - minY + 1
    if (w < dMin || w > dMax || h < dMin || h > dMax || Math.abs(w - h) > 0.25 * Math.max(w, h) || n / (w * h) < 0.6) continue
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, r = Math.max(w, h) / 2
    let g = 0, tot = 0
    for (const rr of [r + 6, r + 12]) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, sx = Math.round(cx + Math.cos(a) * rr), sy = Math.round(cy + Math.sin(a) * rr)
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue
      tot++; if (grey(sx, sy)) g++
    }
    if (tot >= 16 && g / tot >= 0.55) return { cx: Math.round(cx), cy: Math.round(cy) }
  }
  return null
}

/** Couleur moyenne [r,g,b] d'un petit carré (rayon `r` px) autour d'un point en pixels. */
export async function pixelRgb(image: string, x: number, y: number, r = 2): Promise<[number, number, number]> {
  const px = await decoded(image)
  const d = rect(px, Math.max(0, x - r), Math.max(0, y - r), 2 * r + 1, 2 * r + 1)
  let R = 0, G = 0, B = 0, n = 0
  for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n++ }
  return [R / n, G / n, B / n]
}

/** Luminance moyenne d'une zone (fractions de l'image) : case « appareil photo » de la galerie = sombre. */
export async function meanLuma(image: string, x0: number, y0: number, x1: number, y1: number): Promise<number> {
  const px = await decoded(image)
  const W = px.W, H = px.H
  const ax = Math.round(x0 * W), ay = Math.round(y0 * H), bw = Math.max(1, Math.round((x1 - x0) * W)), bh = Math.max(1, Math.round((y1 - y0) * H))
  const d = rect(px, ax, ay, bw, bh)
  let s = 0
  for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
  return s / (d.length / 4)
}

export async function terminateOcr(): Promise<void> {
  if (!workerP) return
  const wp = workerP
  workerP = null; lastParams = ''   // un nouveau worker repart avec ses réglages par défaut
  try { const w = await wp; await w.terminate() } catch { /* noop */ }
}

/** Plus grand AMAS de pixels qui passent `test` dans une zone (fractions de l'image), lu sur une grille de `step` px
 *  (voisins sur la grille = même amas). Sert au bouton « mode avion » ORANGE du Centre de contrôle (allumé), qui ne se
 *  lit pas en texte et dont la place change selon la version d'iOS. Pure. */
export function colorBlobIn(rgb: (x: number, y: number) => [number, number, number], W: number, H: number, test: (c: [number, number, number]) => boolean,
  zone: { x0: number; x1: number; y0: number; y1: number } = { x0: 0, x1: 1, y0: 0, y1: 1 }, step = 2): { cx: number; cy: number; n: number; w: number; h: number } | null {
  const xa = Math.max(0, Math.round(zone.x0 * W)), xb = Math.min(W - 1, Math.round(zone.x1 * W))
  const ya = Math.max(0, Math.round(zone.y0 * H)), yb = Math.min(H - 1, Math.round(zone.y1 * H))
  const gw = Math.floor((xb - xa) / step) + 1, gh = Math.floor((yb - ya) / step) + 1
  if (gw <= 0 || gh <= 0) return null
  const hit = new Uint8Array(gw * gh), seen = new Uint8Array(gw * gh)
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) if (test(rgb(xa + gx * step, ya + gy * step))) hit[gy * gw + gx] = 1
  let best: { cx: number; cy: number; n: number; w: number; h: number } | null = null
  for (let s = 0; s < hit.length; s++) {
    if (!hit[s] || seen[s]) continue
    const st = [s]; seen[s] = 1
    let n = 0, minX = gw, maxX = 0, minY = gh, maxY = 0
    while (st.length) {
      const p = st.pop()!, px = p % gw, py = (p - px) / gw
      n++; if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py
      for (const q of [px > 0 ? p - 1 : -1, px < gw - 1 ? p + 1 : -1, py > 0 ? p - gw : -1, py < gh - 1 ? p + gw : -1]) if (q >= 0 && hit[q] && !seen[q]) { seen[q] = 1; st.push(q) }
    }
    if (!best || n > best.n) best = { cx: xa + Math.round((minX + maxX) / 2) * step, cy: ya + Math.round((minY + maxY) / 2) * step, n, w: (maxX - minX + 1) * step, h: (maxY - minY + 1) * step }
  }
  return best
}
/** `colorBlobIn` lu sur une capture (décodée une seule fois). */
export async function findColorBlob(image: string, test: (c: [number, number, number]) => boolean, zone?: { x0: number; x1: number; y0: number; y1: number }, step = 2): Promise<{ cx: number; cy: number; n: number; w: number; h: number } | null> {
  const px = await decoded(image)
  return colorBlobIn((x, y) => { const i = (y * px.W + x) * 4; return [px.data[i], px.data[i + 1], px.data[i + 2]] }, px.W, px.H, test, zone, step)
}
