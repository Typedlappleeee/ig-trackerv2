// Reel GAGNANT → Reels d'essai (Trial) : « quand t'as des Reels comme ça, il faut le spam en trials » (propriétaire,
// 04/12/2026). Depuis la vue « Reels » du Suivi des comptes, un Reel qui marche est repris tel qu'Instagram le sert,
// rangé dans la Banque, et décliné en copies spoofées (une par publication prévue : rien ne doit se ressembler) dans un
// dossier à lui. Le Posting Reels s'ouvre ensuite sur ce dossier, option « Reel d'essai (Trial) » cochée, comptes
// professionnels cochés — rien n'est publié avant que l'utilisateur lance.
//   Banque : original « Insta <code> » dans « Trials/Originaux » (jamais publié, jamais supprimé par la préparation),
//   copies « Insta <code> · copie N » dans « Trials/<code> » (le dossier que le Posting utilise).
import { supabase } from './supabase'
import { downloadIgPost } from './igLink'
import { saveOutputToBank, SPOOF_DEVICES } from './studioTools'
import { API_ORIGIN, freshAccessToken } from './scaleflowLink'
import { reelUrl } from './irtReels'
import { spoofSeedFor, spoofSeqOf } from './spoofUnique'
import { reserveSpoofCopies } from './spoofSeq'
import type { Market } from './captionMarkets'

export const TRIAL_ROOT = 'Trials'
export const TRIAL_ORIGINALS = `${TRIAL_ROOT}/Originaux`
export const TRIAL_MAX = 40
export const trialFolder = (code: string, root = TRIAL_ROOT) => `${root}/${code}`
export const trialTitle = (code: string) => `Insta ${code}`

type Row = { id: string; title: string; folder: string | null; used_count: number | null; deleted_at: string | null; tags?: string[] | null }
/** Numéro d'une copie (« Insta ABC · copie 7 » → 7) ; null si ce n'est pas une copie de ce Reel. Pure. */
export function copyNo(title: string, base: string): number | null {
  if (!title.startsWith(`${base} · copie `)) return null
  const n = Number(title.slice(base.length + 9).trim())
  return Number.isInteger(n) && n > 0 ? n : null
}
/** État de la Banque pour ce Reel : l'original encore là, les copies prêtes (jamais publiées, dans son dossier), et les
 *  numéros des copies à créer pour en avoir `wanted` — jamais un numéro déjà pris, même par une copie publiée ou mise à
 *  la corbeille. Pure. */
export function trialPlan(rows: Row[], code: string, wanted: number, root = TRIAL_ROOT): { originalId: string | null; ready: number; make: number[] } {
  const base = trialTitle(code), folder = trialFolder(code, root)
  const original = rows.find(r => r.title === base && !r.deleted_at) ?? null
  const copies = rows.map(r => ({ r, n: copyNo(r.title, base) })).filter((x): x is { r: Row; n: number } => x.n != null)
  const ready = copies.filter(x => !x.r.deleted_at && (x.r.used_count ?? 0) === 0 && x.r.folder === folder).length
  // le compteur gardé sur l'original (tag « spoofn:N ») couvre aussi les copies publiées puis vidées de la corbeille
  const top = Math.max(copies.reduce((m, x) => Math.max(m, x.n), 0), ...rows.filter(r => r.title === base).map(r => spoofSeqOf(r.tags)))
  const need = Math.max(0, Math.min(TRIAL_MAX, Math.floor(wanted)) - ready)
  return { originalId: original?.id ?? null, ready, make: Array.from({ length: need }, (_, i) => top + 1 + i) }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Prépare le dossier « Trials/<code> » avec `wanted` copies spoofées jamais publiées du Reel. Renvoie le dossier et le
 *  nombre de copies prêtes (peut être inférieur à `wanted` si des copies ont raté : dit au journal). Lève une erreur si
 *  le Reel ne peut pas être récupéré. */
export async function prepareTrialFolder(scope: { orgId: string | null; userId: string }, code: string, wanted: number, market: Market | null,
  log: (m: string) => void, stop: () => boolean = () => false, root = TRIAL_ROOT): Promise<{ folder: string; ready: number }> {
  const base = trialTitle(code), folder = trialFolder(code, root), originals = `${root}/Originaux`
  const read = async (): Promise<Row[]> => {
    let q = supabase.from('content_bank').select('id,title,folder,used_count,deleted_at,tags').ilike('title', `${base.replace(/[\\%_]/g, m => `\\${m}`)}%`).limit(500)
    q = scope.orgId ? q.eq('org_id', scope.orgId) : q.eq('user_id', scope.userId).is('org_id', null)
    const { data, error } = await q
    if (error) throw new Error(`Banque illisible : ${error.message}`)
    return (data ?? []) as Row[]
  }
  let plan = trialPlan(await read(), code, wanted, root)
  let originalId = plan.originalId
  if (!originalId) {
    log('⬇ Récupération de la vidéo du Reel sur Instagram…')
    const post = await downloadIgPost(reelUrl(code))
    const video = post.files.find(f => f.ext === 'mp4')
    if (!video) throw new Error('ce Reel n’a pas de vidéo à reprendre')
    originalId = await saveOutputToBank(scope.userId, scope.orgId, video.bytes, base, 'mp4', originals)
    if (!originalId) throw new Error('enregistrement de la vidéo dans la Banque refusé')
    log(`   ✓ vidéo rangée dans la Banque (« ${originals} »)`)
    plan = { ...plan, originalId }
  } else log('   ✓ vidéo déjà dans la Banque')
  if (!plan.make.length) { log(`   ✓ ${plan.ready} copie(s) déjà prête(s)`); return { folder, ready: plan.ready } }
  const devices = SPOOF_DEVICES.filter(d => d.k !== 'none')
  const gps = market === 'us' ? 'usa' : market === 'de' ? 'germany' : 'france'
  // Numéros jamais repris (gardés sur l'original) : le numéro fixe les réglages de la copie, deux copies du même Reel
  // ne sont donc jamais pareilles (spoofUnique.ts).
  const first = (await reserveSpoofCopies(originalId, plan.make.length, plan.make[0] - 1)).first
  const numbers = plan.make.map((_, i) => first + i)
  let made = 0
  for (const [i, k] of numbers.entries()) {
    if (stop()) { log('⏹ arrêt demandé'); break }
    log(`🧬 Copie spoofée ${i + 1}/${numbers.length}…`)
    const body = JSON.stringify({ file_id: originalId, org_id: scope.orgId, device: devices[Math.floor(Math.random() * devices.length)].k, gps, intensity: 'normal', seed: spoofSeedFor(base, k, 'video'), title: `${base} · copie ${k}`, folder })
    let ok = false, why = ''
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {   // 504 (traitement long) / réseau → nouvel essai espacé
      if (attempt) await sleep(4000 * attempt)
      const token = await freshAccessToken(attempt > 0)
      if (!token) { why = 'session expirée'; break }
      const r = await fetch(`${API_ORIGIN}/api/v1/tools/spoof`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body }).catch(() => null)
      const b = r ? await r.json().catch(() => null) as { ok?: boolean; error?: string } | null : null
      if (b?.ok) { ok = true; break }
      why = b?.error ?? (r ? `erreur ${r.status}` : 'réseau')
      if (r && b && ![500, 502, 503, 504].includes(r.status)) break
    }
    if (ok) made++; else log(`   ⚠ copie ${k} non créée (${why})`)
  }
  return { folder, ready: plan.ready + made }
}
