import { supabase } from './supabase'

/** Code d'un post Instagram dans un lien (reel, reels, p, tv ; avec ou sans https://, avec le compte
 *  devant ou des paramètres derrière). null si ce n'est pas un lien de post. Pure. */
export function igCodeFromLink(link: string): string | null {
  const m = link.trim().match(/instagram\.com\/(?:[A-Za-z0-9._]+\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]{5,40})/i)
  return m ? m[1] : null
}

// ── Téléchargement d'un post Instagram (Reel, photo, carrousel) ─────────────────────────────────────
// Lecture du post par l'edge function (HikerAPI, déjà utilisée par la Veille), puis octets récupérés via
// ses proxys publics du CDN Instagram (?vid= vidéo, ?img= image) : le navigateur ne peut pas lire le CDN.

const FN_URL = 'https://fvmkmkspfksscgqyvysl.supabase.co/functions/v1/run-scheduled-posts'

export interface IgMediaFile { bytes: Uint8Array; ext: 'mp4' | 'jpg'; index: number }
export interface IgPost { code: string; caption: string; files: IgMediaFile[] }

async function getBytes(url: string): Promise<Uint8Array> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`média indisponible (HTTP ${r.status})`)
  return new Uint8Array(await r.arrayBuffer())
}

/** Lien Instagram → fichiers du post (vidéo .mp4, ou photo(s) .jpg pour une photo / un carrousel). */
export async function downloadIgPost(link: string): Promise<IgPost> {
  const code = igCodeFromLink(link)
  if (!code) throw new Error('lien Instagram non reconnu (instagram.com/reel/… ou /p/…)')
  const { data: s } = await supabase.auth.getSession()
  const res = await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}` }, body: JSON.stringify({ viral: 'media', code }) })
  const j = await res.json().catch(() => null) as { ok?: boolean; videoUrl?: string | null; caption?: string; images?: string[]; thumb?: string | null; error?: string } | null
  if (!j?.ok) throw new Error(j?.error === 'reel introuvable' || !j?.error ? 'post introuvable (supprimé, compte privé ?)' : j.error)
  if (j.videoUrl) return { code, caption: j.caption ?? '', files: [{ bytes: await getBytes(`${FN_URL}?vid=${encodeURIComponent(j.videoUrl)}`), ext: 'mp4', index: 0 }] }
  const pics = j.images?.length ? j.images : j.thumb ? [j.thumb] : []
  if (!pics.length) throw new Error('aucun média dans ce post')
  const files: IgMediaFile[] = []
  for (let i = 0; i < pics.length; i++) files.push({ bytes: await getBytes(`${FN_URL}?img=${encodeURIComponent(pics[i])}`), ext: 'jpg', index: i })
  return { code, caption: j.caption ?? '', files }
}

/** Liens collés (un par ligne, ou séparés par des espaces) → liens de posts distincts. Pure. */
export function igLinksFrom(text: string): string[] {
  const seen = new Set<string>(), out: string[] = []
  for (const part of text.split(/[\s,]+/)) {
    const code = igCodeFromLink(part)
    if (code && !seen.has(code)) { seen.add(code); out.push(part.trim()) }
  }
  return out
}

// ── Aperçu d'un post Instagram (page Références : les liens photos sont surtout des posts Instagram) ───────────
// Même lecture que le téléchargement (edge function, HikerAPI), mais RIEN n'est rangé : seuls les liens des images
// sont gardés dans ce navigateur (2 jours — les liens du CDN Instagram expirent en quelques jours), et les images
// passent par le proxy public de l'edge function (?img=). 3 lectures à la fois au plus.
export interface IgPreview { thumb: string | null; images: string[]; video: boolean; at: number }
const PREV_KEY = 'sf-ig-prev'
const PREV_TTL = 2 * 86_400_000
let prevMem: Record<string, IgPreview> | null = null
function prevStore(): Record<string, IgPreview> {
  if (!prevMem) {
    try { prevMem = JSON.parse(localStorage.getItem(PREV_KEY) ?? '{}') ?? {} } catch { prevMem = {} }
    const now = Date.now()
    for (const [k, v] of Object.entries(prevMem!)) if (!v || typeof v.at !== 'number' || now - v.at > PREV_TTL) delete prevMem![k]
  }
  return prevMem!
}
function prevSave(): void {
  try {
    const all = Object.entries(prevStore()).sort((a, b) => b[1].at - a[1].at).slice(0, 400)
    localStorage.setItem(PREV_KEY, JSON.stringify(Object.fromEntries(all)))
  } catch { /* plein : gardé en mémoire seulement */ }
}
/** Aperçu déjà lu (moins de 2 jours), sinon null. */
export function cachedPreview(code: string): IgPreview | null {
  const p = prevStore()[code]
  return p && Date.now() - p.at < PREV_TTL ? p : null
}
/** Réponse de l'edge function → aperçu (images d'un carrousel, sinon la miniature). Pure. */
export function toPreview(j: { ok?: boolean; videoUrl?: string | null; images?: string[]; thumb?: string | null } | null, at: number): IgPreview | null {
  if (!j?.ok) return null
  const images = (j.images ?? []).filter(u => typeof u === 'string' && /^https:\/\//.test(u)).slice(0, 20)
  const thumb = typeof j.thumb === 'string' && /^https:\/\//.test(j.thumb) ? j.thumb : images[0] ?? null
  return thumb || images.length ? { thumb, images, video: !!j.videoUrl, at } : null
}
const prevInflight = new Map<string, Promise<IgPreview | null>>()
let prevActive = 0
const prevQueue: (() => void)[] = []
async function prevSlot<T>(f: () => Promise<T>): Promise<T> {
  if (prevActive >= 3) await new Promise<void>(r => prevQueue.push(r))
  prevActive++
  try { return await f() } finally { prevActive--; prevQueue.shift()?.() }
}
/** Lit l'aperçu d'un post (gardé 2 jours). `force` = relire (image expirée). null = post introuvable / privé. */
export function igPreview(code: string, force = false): Promise<IgPreview | null> {
  if (!force) { const hit = cachedPreview(code); if (hit) return Promise.resolve(hit) }
  let p = prevInflight.get(code)
  if (p) return p
  p = prevSlot(async () => {
    const { data: s } = await supabase.auth.getSession()
    const res = await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}` }, body: JSON.stringify({ viral: 'media', code }) })
    const prev = toPreview(await res.json().catch(() => null), Date.now())
    if (prev) { prevStore()[code] = prev; prevSave() }
    return prev
  }).finally(() => prevInflight.delete(code))
  prevInflight.set(code, p)
  return p
}
/** Image du CDN Instagram affichable dans la page (proxy public de l'edge function). */
export const igImg = (u: string) => `${FN_URL}?img=${encodeURIComponent(u)}`
