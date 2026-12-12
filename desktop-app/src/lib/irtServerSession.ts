// iRemoTech sur SERVEUR (PC éteint) : Posting Reels, carrousel photo, Story CTA, setup de profil et warm-up.
// La page ScaleFlow prépare un « plan » (iPhones → tâches : compte, médias, description / lien / bio déjà générés) et
// l'enregistre dans irt_server_runs ; le programme serveur (public/irt-worker/worker.mjs) ouvre la page irt-worker.html
// dans un navigateur sans écran et appelle `runServerPhone` pour chaque iPhone.
// COPIE des enchaînements de la page (BlowAutoPilot.tsx : `run`, `runSetup`, `runWarmup`) : toute évolution de l'un doit
// être reportée dans l'autre. Ce qui dépend de la session de l'utilisateur (Banque, résultats, réglages d'équipe) passe
// par les fonctions `ServerHooks`, fournies par le programme serveur.
import { uploadMedia, lastUploadError, scanAccountsAndWait, listJobs, accountStatusAndWait } from './iremotech'
import { irtScannedAccounts, reconcileWithIrt } from './irtAccounts'
import { fetchIgStats, type IgStat } from './irtStats'
import { statusFromJobs, statusDue, statusLine, statusView, STATUS_FAIL, type IgStatusRaw } from './irtIgStatus'
import { createStatusGate, accountLimited, fmtWait, STATUS_AGENCY_PER_HOUR, STATUS_GATE_PER_HOUR } from './irtStatusGate'
import { statusDeadline, rotateByDay } from './irtRoutine'
import { phoneFileNames, withExt } from './irtFileNames'
import { isSpoofCopy } from './bankSpaces'
import {
  recalibrateTouch, disableAutoCorrect, forceCloseForegroundApp, airplaneReset, warmupEditsByVision, openTargetByVision,
  warmupByVision, postReelByVision, postStoryByVision, postCarouselByVision, setupProfileByVision, switchToProByVision, touchBroken, phoneState,
  claudeCleanup, resetPublishFlag, publishTapped, targetNotInList, photoBlocked, PHOTO_BLOCKED_MSG, linkNotAllowed, LINK_NOT_ALLOWED_MSG, type LocTarget,
} from './iremotechVision'
import { generatePfp } from './pfpGenerator'
import { runImageSpoof, SPOOF_DEVICES } from './studioTools'

/** Lieu sérialisable (les RegExp ne passent pas en JSON) : sources des expressions, insensibles à la casse. */
export interface ServerLoc { q: string; label: string; city: string; region: string; first?: string }
export interface ServerVid { id: string; title: string; filename: string; storage_path: string | null; file_url: string | null }
/** Une tâche d'un iPhone. Posting : `vids` + `caption` (+ `location`) ; Story CTA : `vids` + `link` + `caption` (texte du
 *  sticker) ; setup : `bio` (déjà générée) ; warm-up : seulement `container`. */
export interface ServerJob { container: string; vids: ServerVid[]; caption: string; location?: ServerLoc | null; link?: string; bio?: string | null }
export interface ServerPhone {
  dev: string; name: string; jobs: ServerJob[]
  known?: string[]   // comptes connus de l'iPhone (scan quotidien)
  newSkipped?: string[]   // comptes ajoutés depuis moins de 24 h, laissés de côté par la routine (dits au journal)
  notes?: string[]        // remarques de la fabrication du plan, écrites au journal au début de l'iPhone
  /** scan quotidien : tâche FINALE « statut Instagram » de tous les iPhones (`targets`), une fois leurs comptes relus */
  step?: 'status'
  targets?: { dev: string; name: string; n?: number }[]
}
export type ServerKind = 'reel' | 'carousel' | 'story' | 'setup' | 'warmup' | 'scan'
export interface ServerWarmup { minMs: number; maxMs: number; likeRate: number; commentRate: number; comments?: string[] }
export interface ServerOpts {
  airplaneOn: boolean; gapMin: number; gapScroll: boolean; parallel: boolean
  carMusic?: boolean          // carrousel : musique obligatoire
  storyUnique?: boolean       // Story : métadonnées uniques (photos)
  trash?: boolean             // média publié → retiré de la Banque (corbeille)
  statusLater?: boolean       // scan : statuts lus par la tâche finale « statut Instagram » (pas iPhone par iPhone)
  pool?: number               // iPhones traités en même temps (scan quotidien) ; sinon `parallel` = tous, ou un par un
  status?: boolean            // scan quotidien : statut Instagram de chaque compte (iRemoTech `account_status`) — oui par défaut
  statusStop?: string         // scan quotidien : plus aucun statut lancé à partir de cette heure (« 07:00 », heure de Paris ; « » = pas d'arrêt)
  trial?: boolean             // Reel : Reel d'essai (« Trial ») — interrupteur vérifié, sinon rien n'est publié
  setupPfp?: boolean          // setup : photo de profil générée
  setupPro?: boolean          // setup : passer le compte en compte professionnel (Creator)
  setupLink?: boolean         // setup : lien CTA du compte (`job.link`) ajouté dans les liens du profil (lien en bio)
  setupLinkReplace?: boolean  // … en remplaçant un autre lien déjà en bio
  proFirst?: boolean          // Reel d'essai : passer d'abord le compte en professionnel s'il ne l'est pas (une fois par compte)
  warmup?: ServerWarmup       // warm-up : durée et rythme
}
/** Raison affichée dans Résultats quand un iPhone est sauté. */
export const PHONE_DOWN = { offline: 'iPhone injoignable (hors ligne chez iRemoTech)', locked: 'iPhone verrouillé (à déverrouiller à la main)', airplane: 'iPhone resté en mode avion (réseau coupé, à couper à la main)', igupdate: 'Instagram pas installé ou en téléchargement sur l’iPhone (« Waiting… » ou « Download Instagram » : iOS l’a retirée, mémoire presque pleine → « Download » sur l’iPhone et libérer de la place)' } as const
export interface ServerPlan { kind: ServerKind; phones: ServerPhone[]; opts: ServerOpts }
export const KIND_LABEL: Record<ServerKind, string> = { reel: 'Reels', carousel: 'Carrousels', story: 'Story CTA', setup: 'Setup', warmup: 'Warm-up', scan: 'Scan des comptes + stats' }

export const locToServer = (l: LocTarget | undefined | null): ServerLoc | null =>
  l ? { q: l.q, label: l.label, city: l.city.source, region: l.region.source, first: l.first?.source } : null
export const locFromServer = (l: ServerLoc | undefined | null): LocTarget | undefined =>
  l ? { q: l.q, label: l.label, city: new RegExp(l.city, 'i'), region: new RegExp(l.region, 'i'), first: l.first ? new RegExp(l.first, 'i') : undefined } : undefined

/** Nombre total de tâches d'un plan. Pure. */
export const planTotal = (p: ServerPlan) => p.phones.reduce((n, ph) => n + ph.jobs.length, 0)
/** Titre d'une session (« Story CTA · 3 iPhone(s) · 12 compte(s) »). Pure. */
export const planTitle = (p: ServerPlan) => `${KIND_LABEL[p.kind]} · ${p.phones.filter(x => !x.step).length} iPhone(s) · ${planTotal(p)} ${p.kind === 'scan' ? 'lecture(s)' : p.kind === 'setup' || p.kind === 'warmup' || p.kind === 'story' ? 'compte(s)' : 'post(s)'}`

export interface ServerHooks {
  log: (m: string) => void
  shouldStop: () => boolean
  /** lien de téléchargement du média (lien signé de la Banque, fourni par le serveur) */
  mediaUrl: (v: ServerVid) => Promise<string | null>
  /** fichier prévu disparu de la Banque → autre média jamais publié du même dossier (programme serveur VERSION 9+) */
  substitute?: (v: ServerVid, kind: ServerKind, avoid: string[]) => Promise<ServerVid | null>
  /** scan quotidien : nouvelle liste des comptes de l'iPhone, et stats Instagram lues (enregistrées par le serveur) */
  accounts?: (dev: string, list: string[]) => void
  /** setup / Reel d'essai : compte passé en professionnel (ou déjà professionnel) → marqué « PRO » pour l'équipe */
  pro?: (container: string) => void
  /** setup : lien CTA mis en bio et relu sur la page « Links » → marqué « en bio » pour l'équipe */
  biolink?: (container: string, link: string) => void
  /** scan quotidien : comptes relus par iRemoTech (lecture fiable) → notés « vus » pour la règle des 48 h (irtSeen.ts) */
  seen?: (dev: string, list: string[], read: string[]) => void
  stats?: (batch: Record<string, IgStat>) => void
  /** scan quotidien : statuts Instagram lus (rangés pour l'équipe par le serveur) */
  status?: (batch: Record<string, IgStatusRaw>) => void
  /** +1 au compteur d'utilisation du média */
  bumpUsed: (id: string) => void
  /** une tâche terminée (réussie ou non) */
  tick: (ok: boolean) => void
  /** tâche retirée du total (compte introuvable sur l'iPhone : ni réussie ni ratée) */
  skip?: (container?: string) => void
  /** média publié → corbeille de la Banque */
  trash?: (id: string) => void
  /** résultat d'un compte pour la page Résultats */
  rec?: (dev: string, phone: string, name: string, ok: boolean, error?: string, job?: number, tapped?: boolean) => void
  /** réglages d'équipe : Story CTA publiée / vidéos d'origine publiées par ce compte */
  teamStory?: (dev: string, container: string) => void
  teamPosted?: (dev: string, container: string, bases: string[]) => void
  /** octets (photo générée / photo aux métadonnées uniques) → pellicule de l'iPhone */
  uploadBytes?: (dev: string, bytes: Uint8Array, filename: string) => Promise<boolean>
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const imgName = () => phoneFileNames([{ src: null, video: false }])[0]   // photo de profil : IMG_xxxx.JPG jamais réutilisé
const baseOf = (v: ServerVid) => (v.title || v.id).split(' · ')[0].trim().toLowerCase()
const unit = (c: string) => c.startsWith('@') ? 'compte' : 'container'
/** Raison d'échec d'un Reel d'essai quand le compte n'a pas pu être passé en professionnel. */
export const NO_PRO = 'compte non professionnel (passage en professionnel non abouti)'

/** Session complète d'UN iPhone (toutes ses tâches). Ne lève pas d'erreur : chaque problème est écrit au journal. */
export async function runServerPhone(key: string, p: ServerPhone, opts: ServerOpts, h: ServerHooks, kind: ServerKind = 'reel'): Promise<void> {
  const tag = `[${p.name}]`
  const log = (m: string) => h.log(`${tag} ${m}`)
  const vh = { log, shouldStop: h.shouldStop }
  const rec: Rec = (c, ok, error, job, tapped) => h.rec?.(p.dev, p.name, c, ok, error, job, tapped)
  // scan quotidien : rien n'est touché à l'écran par ScaleFlow (iRemoTech lit les comptes lui-même)
  if (kind === 'scan' && p.step === 'status') { await statusAll(key, p, h, opts); return }
  if (kind === 'scan') { await scanPhone(key, p, opts, h, log); log('🏁 iPhone terminé'); return }
  for (const n of p.notes ?? []) log(n)
  if (p.newSkipped?.length) log(`🆕 ${p.newSkipped.length} compte(s) ajouté(s) depuis moins de 24 h laissé(s) de côté : ${p.newSkipped.join(', ')}`)
  try {
    // iPhone hors ligne chez iRemoTech ou resté verrouillé : sauté TOUT DE SUITE (sinon chaque compte perd ~5 minutes)
    const ps = await phoneState(key, p.dev, vh)
    if (ps !== 'ok') { for (const [i, j] of p.jobs.entries()) { h.tick(false); rec(j.container, false, PHONE_DOWN[ps], i) } log('🏁 iPhone terminé'); return }
    await recalibrateTouch(key, p.dev, vh)
    // écran qui ne répond plus aux touches : iPhone sauté, avec un message clair (comme dans la page)
    if (await touchBroken(key, p.dev, vh)) { for (const [i, j] of p.jobs.entries()) { h.tick(false); rec(j.container, false, 'écran de l’iPhone ne répond pas aux touches', i) } log('🏁 iPhone terminé'); return }
    // correction automatique du clavier iOS coupée une fois par iPhone (mémo dans le profil du navigateur du serveur)
    if (kind !== 'warmup') {
      const acKey = `sf-irt-kbclean2-${p.dev}`
      let acDone = false
      try { acDone = localStorage.getItem(acKey) === '1' } catch { /* noop */ }
      if (!acDone && await disableAutoCorrect(key, p.dev, vh)) { try { localStorage.setItem(acKey, '1') } catch { /* noop */ } }
    }
  } catch (e) { log(`⚠ préparation de l’iPhone : ${e instanceof Error ? e.message : String(e)}`) }

  if (kind === 'setup') await setupPhone(key, p, opts, h, log, vh, rec)
  else if (kind === 'warmup') await warmupPhone(key, p, opts, h, log, vh, rec)
  else await postingPhone(key, p, opts, h, kind, log, vh, rec)
  log('🏁 iPhone terminé')
}

type Vh = { log: (m: string) => void; shouldStop: () => boolean }
type Rec = (c: string, ok: boolean, error?: string, job?: number, tapped?: boolean) => void

/** Ouvre le compte / container ; un 2e essai après remise au propre par l'IA. 'missing' = compte absent de la liste. */
async function reach(key: string, dev: string, c: string, vh: Vh): Promise<'ok' | 'missing' | 'fail'> {
  let ok = await openTargetByVision(key, dev, c, vh)
  if (!ok && !vh.shouldStop() && !targetNotInList(dev) && await claudeCleanup(key, dev, vh)) ok = await openTargetByVision(key, dev, c, vh)
  return ok ? 'ok' : targetNotInList(dev) && !vh.shouldStop() ? 'missing' : 'fail'
}

// ── Posting : Reels, carrousel photo, Story CTA ──────────────────────────────────────────────────────────────────
async function postingPhone(key: string, p: ServerPhone, opts: ServerOpts, h: ServerHooks, kind: 'reel' | 'carousel' | 'story', log: (m: string) => void, vh: Vh, rec: Rec): Promise<void> {
  let stayedIn: string | null = null
  let cleaned = false
  const unreachable = new Set<string>(), notFound = new Set<string>()
  // Reel d'essai avec « passer en pro si besoin » : comptes déjà vérifiés / dont le passage en professionnel a raté
  const proChecked = new Set<string>(), noPro = new Set<string>()
  const proFirst = kind === 'reel' && !!opts.trial && !!opts.proFirst
  for (const [ji, job] of p.jobs.entries()) {
    if (h.shouldStop()) { log('⏹ arrêt demandé'); break }
    if (notFound.has(job.container)) { h.skip?.(job.container); continue }
    if (noPro.has(job.container)) { h.tick(false); rec(job.container, false, NO_PRO, ji); continue }
    // Story CTA : jamais un original (seules les copies spoofées sont publiées) — plan ancien ou fait à la main
    if (kind === 'story' && job.vids.some(v => !isSpoofCopy(v.title))) { log(`🛡 « ${job.container} » : « ${job.vids[0]?.title ?? '?'} » est un original, jamais publié en Story CTA → ignoré`); h.skip?.(); continue }
    if (unreachable.has(job.container)) { log(`⏭ « ${job.container} » sauté (compte non atteint plus tôt dans la session)`); h.tick(false); rec(job.container, false, 'compte non atteint (sauté)', ji); continue }
    try {
      log(`\n📦 ${unit(job.container)} « ${job.container} » · ${job.vids.map(v => v.title).join(' + ')}`)
      const sameAcct = stayedIn === job.container
      if (!sameAcct) {
        if (ji > 0 && job.container.startsWith('@') && !cleaned) {
          log('🚪 fin du compte précédent → Instagram fermé')
          await forceCloseForegroundApp(key, p.dev, vh)
        }
        cleaned = false
        // Story CTA : nouvelle IP avant CHAQUE compte, toujours
        if ((opts.airplaneOn || kind === 'story') && !await airplaneReset(key, p.dev, vh)) {
          // iPhone resté en mode avion : plus aucun post possible → arrêté avec une raison claire
          // (les posts d'un compte déjà « introuvable » restent ignorés, pas comptés ratés)
          for (const [i, j] of p.jobs.entries()) if (i >= ji) { if (notFound.has(j.container)) { h.skip?.(j.container); continue } h.tick(false); rec(j.container, false, PHONE_DOWN.airplane, i) }
          break
        }
        if (!job.container.startsWith('@')) await warmupEditsByVision(key, p.dev, job.container, vh)
        // compte prévu absent de l'iPhone : IGNORÉ, jamais remplacé par un autre compte de l'iPhone (demande du
        // propriétaire, 05/12/2026 : on ne poste jamais sur un compte qui n'a pas été sélectionné)
        const r = await reach(key, p.dev, job.container, vh)
        if (r === 'missing') {
          const left = p.jobs.slice(ji).filter(j => j.container === job.container).length
          log(`🔎 compte « ${job.container} » introuvable sur cet iPhone → ${left} post(s) ignoré(s), pas compté(s) comme échec`)
          notFound.add(job.container); h.skip?.(job.container); stayedIn = null; continue
        }
        if (r === 'fail') { log(`⏭ ${unit(job.container)} « ${job.container} » non atteint → suivant`); log('🧹 post raté → posting annulé, Instagram fermé (reprise propre)'); await forceCloseForegroundApp(key, p.dev, vh); cleaned = true; unreachable.add(job.container); h.tick(false); rec(job.container, false, 'compte non atteint', ji); stayedIn = null
          // compte non atteint parce que l'iPhone est tombé (hors ligne, redémarré → écran de verrouillage) : on arrête là
          const ps = await phoneState(key, p.dev, vh)
          if (ps !== 'ok') { for (const [i, j] of p.jobs.entries()) if (i > ji) { h.tick(false); rec(j.container, false, PHONE_DOWN[ps], i) } break }
          continue }
        await sleep(1200)
        // Reel d'essai : le compte est d'abord passé en professionnel s'il ne l'est pas (une fois par compte). Passage
        // raté → aucun Reel d'essai possible : les posts de ce compte sont comptés ratés, sans rien publier.
        if (proFirst && job.container.startsWith('@') && !proChecked.has(job.container)) {
          proChecked.add(job.container)
          if (await switchToProByVision(key, p.dev, vh) === 'fail') {
            log(`⏭ « ${job.container} » : ${NO_PRO} → Reel d’essai impossible, compte sauté`)
            await forceCloseForegroundApp(key, p.dev, vh); cleaned = true; noPro.add(job.container); stayedIn = null
            h.tick(false); rec(job.container, false, NO_PRO, ji); continue
          }
          h.pro?.(job.container)
        }
      }
      stayedIn = null
      const nextSame = p.jobs[ji + 1]?.container === job.container
      // entre deux posts DU MÊME COMPTE : scroll de durée aléatoire (80 à 180 % du réglage, 1 min minimum)
      if (sameAcct) {
        const ms = Math.max(60_000, opts.gapMin * 60_000 * (0.8 + Math.random()))
        if (opts.gapScroll) {
          log(`📱 ${Math.round(ms / 6000) / 10} min de scroll avant le post…`)
          try { const w = await warmupByVision(key, p.dev, { minMs: ms, maxMs: ms, likeRate: 0.03, commentRate: 0, keepApp: true }, { log: () => { /* silencieux */ }, shouldStop: h.shouldStop }); if (w) log(`   ✓ scroll fini (Instagram resté ouvert) : ${w.reels ?? 0} reel(s) vu(s), ${w.likes ?? 0} like(s)`) } catch { /* noop */ }
        } else { log(`⏳ pause ${Math.round(ms / 6000) / 10} min avant le post…`); const end = Date.now() + ms; while (Date.now() < end && !h.shouldStop()) await sleep(1000) }
        if (h.shouldStop()) { log('⏹ arrêt demandé'); break }
      }
      // médias → iPhone (carrousel : ordre INVERSE, la 1re photo = la plus récente). Fichier prévu disparu de la Banque
      // (supprimé, ou publié et purgé par une autre session) → remplacé par un autre média jamais publié du même dossier,
      // à la même place (2 fois max par tâche) ; sans remplaçant sûr, la tâche est sautée comme avant.
      let injected = true, why = '', subs = 0
      const order = [...job.vids].reverse()
      // nom de fichier comme sorti d'un iPhone (IMG_4821.MP4), jamais le titre de la Banque ; un remplaçant garde le nom de sa place
      const names = phoneFileNames(order.map(v => ({ src: v.storage_path ?? v.file_url ?? v.filename, video: kind === 'reel' })))
      for (let i = 0; i < order.length; i++) {
        const v = order[i]
        let missing = false
        const url = await h.mediaUrl(v)
        if (!url) { missing = true; why = `fichier « ${v.title} » absent du stockage de la Banque` }
        else {
          log(`⬆ injection ${job.vids.length > 1 ? `de la photo ${job.vids.length - i}/${job.vids.length}` : 'du média'}…`)
          // Story : métadonnées uniques pour les PHOTOS (micro-recadrage + EXIF réécrit) ; les vidéos partent telles quelles
          const isVid = /\.(mp4|mov|m4v|webm)$/i.test(v.storage_path ?? v.file_url ?? v.filename)
          if (kind === 'story' && opts.storyUnique && !isVid && h.uploadBytes) {
            try {
              const src = new Uint8Array(await (await fetch(url)).arrayBuffer())
              const iphones = SPOOF_DEVICES.filter(d => /iphone/i.test(d.k))
              const spoofed = await runImageSpoof(src, { seed: Math.random() * 1e6, intensity: 'subtle', device: iphones[Math.floor(Math.random() * iphones.length)]?.k ?? null })
              if (!await h.uploadBytes(p.dev, spoofed, withExt(names[i], 'JPG'))) { injected = false; why = 'envoi refusé par iRemoTech'; break }
              continue
            } catch { log('   (métadonnées uniques impossibles sur ce fichier → original)') }
          }
          if (await uploadMedia(key, p.dev, url, names[i])) {
            if (job.vids.length > 1) await sleep(2500) // dates distinctes → ordre de la galerie garanti
            continue
          }
          const e = lastUploadError(p.dev) ?? ''
          missing = /fetch média 4\d\d|média 4\d\d/.test(e)
          why = missing ? `fichier « ${v.title} » introuvable dans la Banque (supprimé ?)` : `envoi refusé par iRemoTech${e ? ` (${e})` : ''}`
        }
        const alt = missing && subs < 2 && h.substitute ? await h.substitute(v, kind, job.vids.map(x => x.id)).catch(() => null) : null
        if (!alt) { injected = false; break }
        subs++
        log(`🔁 ${why} → remplacé par « ${alt.title} » (même dossier, jamais publié)`)
        job.vids[job.vids.indexOf(v)] = alt
        order[i] = alt; i--   // même place : on recommence avec le remplaçant
      }
      if (!injected) { log(`❌ ${why || 'média introuvable ou injection refusée'} → suivant`); log('🧹 post raté → posting annulé, Instagram fermé (reprise propre)'); await forceCloseForegroundApp(key, p.dev, vh); cleaned = true; h.tick(false); rec(job.container, false, why || 'média introuvable ou injection refusée', ji); continue }
      log('⏳ 10 s (indexation)…')
      await sleep(10000)
      // Story : type du fichier envoyé (photo ou vidéo), vérifié sur la case de la galerie avant de la taper
      const sv = job.vids[0]
      const storyMedia = sv && /\.(mp4|mov|m4v|webm)$/i.test(sv.storage_path ?? sv.file_url ?? sv.filename ?? '') ? 'video' as const : 'photo' as const
      const doPost = async () => {
        resetPublishFlag(p.dev)
        try {
          return kind === 'story'
            ? await postStoryByVision(key, p.dev, { link: job.link, caption: job.caption, media: storyMedia }, vh)
            : kind === 'carousel'
              ? await postCarouselByVision(key, p.dev, { count: job.vids.length, caption: job.caption, music: !!opts.carMusic, location: locFromServer(job.location), stay: nextSame }, vh)
              : await postReelByVision(key, p.dev, { caption: job.caption, location: locFromServer(job.location), stay: nextSame, trial: !!opts.trial }, vh)
        } catch (e) { log(`❌ erreur inattendue : ${e instanceof Error ? e.message : String(e)}`); return false }
      }
      let posted = await doPost()
      // ÉCHEC AVANT le bouton de publication : l'IA remet l'écran au propre et on retente UNE fois. Après Share : jamais.
      // (jamais quand Instagram refuse le sticker lien sur ce compte : le 2e essai ratait pareil)
      if (!posted && !h.shouldStop() && !publishTapped(p.dev) && !(kind === 'story' && linkNotAllowed(p.dev)) && await claudeCleanup(key, p.dev, vh)) {
        log('🔁 2e essai du post (rien n’avait été publié)')
        if (await openTargetByVision(key, p.dev, job.container, vh)) { await sleep(1200); posted = await doPost() }
      }
      if (posted && nextSame && kind !== 'story') stayedIn = job.container
      log(posted ? `✅ « ${job.container} » publié` : `⚠ « ${job.container} » interrompu`)
      if (!posted && !h.shouldStop()) { log('🧹 post raté → posting annulé, Instagram fermé (reprise propre)'); await forceCloseForegroundApp(key, p.dev, vh); stayedIn = null; cleaned = true }
      if (posted) {
        for (const v of job.vids) h.bumpUsed(v.id)
        if (kind === 'story') h.teamStory?.(p.dev, job.container)
        else h.teamPosted?.(p.dev, job.container, job.vids.map(baseOf))
        // Story : une COPIE spoofée publiée est toujours consommée, un original JAMAIS supprimé ; Reels / carrousel :
        // corbeille seulement si l'option est cochée
        for (const v of job.vids) {
          const copy = kind === 'story' && isSpoofCopy(v.title)
          if (kind === 'story' ? !copy : !opts.trash) continue
          h.trash?.(v.id)
          log(copy ? `🧬 copie « ${v.title} » consommée (corbeille)` : `🗑 « ${v.title} » publié → retiré de la Banque (corbeille, 7 j)`)
        }
      }
      h.tick(posted)
      // Instagram ne voit pas les photos de l'iPhone (galerie restée vide 2 fois de suite) : chaque post suivant raterait
      // pareil (~8 min perdues par post, vu le 30/11/2026) → l'iPhone s'arrête là, avec la raison en clair (alerte rouge)
      const blocked = !posted && kind !== 'story' && photoBlocked(p.dev)
      if (!h.shouldStop() || posted) rec(job.container, posted, posted ? undefined : blocked ? PHOTO_BLOCKED_MSG : kind === 'story' && linkNotAllowed(p.dev) ? LINK_NOT_ALLOWED_MSG : 'publication interrompue', ji, !posted && publishTapped(p.dev))
      if (blocked && !h.shouldStop()) {
        log(`🚨 ${PHOTO_BLOCKED_MSG} → posts suivants de cet iPhone arrêtés`)
        for (const [i, j] of p.jobs.entries()) if (i > ji) { h.tick(false); rec(j.container, false, PHOTO_BLOCKED_MSG, i) }
        break
      }
    } catch (e) {
      log(`❌ erreur inattendue : ${e instanceof Error ? e.message : String(e)} → post suivant`)
      try { await forceCloseForegroundApp(key, p.dev, vh); cleaned = true } catch { /* noop */ }
      stayedIn = null
      h.tick(false); rec(job.container, false, 'erreur inattendue', ji, publishTapped(p.dev))
    }
  }
}

// ── Setup de profil : photo générée + bio (déjà écrite dans le plan) ─────────────────────────────────────────────
async function setupPhone(key: string, p: ServerPhone, opts: ServerOpts, h: ServerHooks, log: (m: string) => void, vh: Vh, rec: Rec): Promise<void> {
  const pfp = !!opts.setupPfp, wantPro = !!opts.setupPro, wantLink = !!opts.setupLink, linkReplace = !!opts.setupLinkReplace
  for (const [ji, job] of p.jobs.entries()) {
    if (h.shouldStop()) { log('⏹ arrêt demandé'); break }
    const c = job.container
    try {
      log(`\n🪪 ${c}`)
      const r0 = await reach(key, p.dev, c, vh)
      if (r0 === 'missing') { log(`🔎 compte « ${c} » introuvable sur cet iPhone → ignoré, pas compté comme échec`); await forceCloseForegroundApp(key, p.dev, vh); h.skip?.(c); continue }
      if (r0 === 'fail') { log(`⏭ ${c} non atteint`); await forceCloseForegroundApp(key, p.dev, vh); h.tick(false); rec(c, false, 'compte non atteint', ji); continue }
      if (pfp) {
        const { bytes } = await generatePfp()
        log('🎨 photo de profil générée → envoi sur l’iPhone')
        if (!h.uploadBytes || !await h.uploadBytes(p.dev, bytes, imgName())) { log('❌ envoi de la photo refusé'); h.tick(false); rec(c, false, 'envoi de la photo refusé', ji); continue }
        await sleep(9000)
      }
      const bio = job.bio || undefined
      // lien en bio = lien CTA du compte mis dans le plan par la page (aucun lien → rien n'est tapé)
      const link = wantLink ? (job.link ?? '').trim() : ''
      if (wantLink && !link) log(`⚠ ${c} : pas de lien CTA utilisable (aucun domaine réglé, ou aucune page GetMySocial active) → lien en bio non fait`)
      // ni photo, ni bio, ni lien demandés (passage en pro seul) : la page « Edit profile » n'est pas ouverte
      const r = pfp || bio || link ? await setupProfileByVision(key, p.dev, { pfp, bio, link: link || undefined, linkReplace }, vh) : { pfp: null, bio: null, link: null }
      if (wantLink && !link) r.link = false
      // partie ratée : l'IA remet l'écran au propre, on rouvre le compte et on refait SEULEMENT ce qui manque
      if (((pfp && r.pfp === false) || (bio && r.bio === false) || (link && r.link === false)) && !h.shouldStop() && await claudeCleanup(key, p.dev, vh)) {
        log(`🔁 2e essai du setup (${[pfp && r.pfp === false ? 'photo' : '', bio && r.bio === false ? 'bio' : '', link && r.link === false ? 'lien' : ''].filter(Boolean).join(' + ')})`)
        if (await openTargetByVision(key, p.dev, c, vh)) {
          const r2 = await setupProfileByVision(key, p.dev, { pfp: pfp && r.pfp === false, bio: r.bio === false ? bio : undefined, link: link && r.link === false ? link : undefined, linkReplace }, vh)
          if (r.pfp === false && r2.pfp) r.pfp = true
          if (r.bio === false && r2.bio) r.bio = true
          if (r.link === false && r2.link) r.link = true
        }
      }
      // compte professionnel (Creator) : après la photo et la bio, jamais retenté seul (écran laissé propre par le pilote)
      let pro: boolean | null = null
      if (wantPro && !h.shouldStop()) {
        const sp = await switchToProByVision(key, p.dev, vh)
        pro = sp !== 'fail'
        if (pro && c.startsWith('@')) h.pro?.(c)
      }
      if (link && r.link && c.startsWith('@')) h.biolink?.(c, link)
      const good = (r.pfp ?? true) && (r.bio ?? true) && (r.link ?? true) && (pro ?? true)
      log(`${good ? '✅' : '⚠'} ${c} : photo ${r.pfp == null ? '—' : r.pfp ? '✓' : '✗'} · bio ${r.bio == null ? '—' : r.bio ? '✓' : '✗'}${wantLink ? ` · lien ${r.link == null ? '—' : r.link ? '✓' : '✗'}` : ''}${wantPro ? ` · pro ${pro == null ? '—' : pro ? '✓' : '✗'}` : ''}`)
      if (!good && !h.shouldStop()) { log('🧹 setup raté → Instagram fermé (reprise propre)'); await forceCloseForegroundApp(key, p.dev, vh) }
      h.tick(good)
      rec(c, good, good ? undefined : `photo ${r.pfp === false ? '✗' : '✓'} · bio ${r.bio === false ? '✗' : '✓'}${wantLink ? ` · lien ${r.link === false ? (link ? '✗' : 'aucun lien CTA utilisable') : '✓'}` : ''}${wantPro ? ` · pro ${pro === false ? '✗' : '✓'}` : ''}`, ji)
    } catch (e) {
      log(`❌ erreur inattendue : ${e instanceof Error ? e.message : String(e)} → compte suivant`)
      try { await forceCloseForegroundApp(key, p.dev, vh) } catch { /* noop */ }
      h.tick(false); rec(c, false, 'erreur inattendue', ji)
    }
  }
}

// ── Warm-up : scroll naturel sur chaque compte ───────────────────────────────────────────────────────────────────
async function warmupPhone(key: string, p: ServerPhone, opts: ServerOpts, h: ServerHooks, log: (m: string) => void, vh: Vh, rec: Rec): Promise<void> {
  const cfg = opts.warmup ?? { minMs: 5 * 60_000, maxMs: 8 * 60_000, likeRate: 0.05, commentRate: 0 }
  for (const [ji, job] of p.jobs.entries()) {
    if (h.shouldStop()) { log('⏹ arrêt demandé'); break }
    const c = job.container
    try {
      log(`\n🔥 conteneur « ${c} »`)
      if (opts.airplaneOn) await airplaneReset(key, p.dev, vh)
      const r0 = await reach(key, p.dev, c, vh)
      if (r0 === 'missing') { log(`🔎 compte « ${c} » introuvable sur cet iPhone → ignoré, pas compté comme échec`); h.skip?.(c); continue }
      if (r0 === 'fail') { log('⏭ conteneur non atteint'); h.tick(false); rec(c, false, 'compte non atteint', ji); continue }
      await sleep(1200)
      let res: Awaited<ReturnType<typeof warmupByVision>> | undefined
      try { res = await warmupByVision(key, p.dev, { ...cfg, comments: cfg.comments ?? [] }, vh) } catch (e) { log(`✗ ${e instanceof Error ? e.message : String(e)}`) }
      h.tick(!!res?.ok)
      rec(c, !!res?.ok, res?.ok ? undefined : 'warm-up interrompu', ji)
    } catch (e) {
      log(`❌ erreur inattendue : ${e instanceof Error ? e.message : String(e)} → compte suivant`)
      h.tick(false); rec(c, false, 'erreur inattendue', ji)
    }
  }
}

// ── Scan quotidien : comptes connectés de l'iPhone (iRemoTech `list_accounts`), stats Instagram, statut de chaque compte ─
/** Un iPhone : iRemoTech relit ses comptes (nouveaux ajoutés, déconnectés retirés — `reconcileWithIrt`), la liste est
 *  enregistrée par le serveur, puis les stats Instagram de ses comptes sont lues, puis leur statut Instagram
 *  (`statusPhone`, sauf `opts.status` = false). Compte comme réussi si les comptes ont été lus. Les stats sont lues
 *  même si la lecture des comptes a raté (sur la liste déjà connue). */
async function scanPhone(key: string, p: ServerPhone, opts: ServerOpts, h: ServerHooks, log: (m: string) => void): Promise<void> {
  const known = p.known ?? []
  // comptes relus → remis à la tâche finale « statut Instagram » (même page, même session)
  let finish!: (v: ScanOut) => void
  scanDone.set(p.dev, new Promise<ScanOut>(r => { finish = r }))
  const out: ScanOut = { users: [...new Set(known.filter(c => c.startsWith('@')).map(c => c.slice(1).toLowerCase()).filter(Boolean))], offline: false }
  try { await scanPhoneBody(key, p, opts, h, log, known, out) } finally { finish(out) }
}
async function scanPhoneBody(key: string, p: ServerPhone, opts: ServerOpts, h: ServerHooks, log: (m: string) => void, known: string[], out: ScanOut): Promise<void> {
  // départs étalés : 12 iPhones lancés à la même seconde dépasseraient la limite de lancements d'iRemoTech
  if ((opts.pool ?? 0) > 1) await sleep(Math.random() * 6000)
  if (h.shouldStop()) { log('⏹ arrêt demandé'); return }
  let accs: string[] | null = null
  let offline = false
  log('🔍 lecture des comptes connectés (iRemoTech)…')
  try {
    const r = await scanAccountsAndWait(key, p.dev, { maxMs: 300_000 })
    if (r.job?.status === 'completed') accs = irtScannedAccounts([r.job])
    else if (r.recent) { accs = irtScannedAccounts(await listJobs(key, p.dev, 50)); log('   déjà lu il y a peu → dernière lecture reprise') }
    else { offline = r.job?.failure?.reason === 'device_offline'; log(`⚠ lecture des comptes impossible : ${offline ? 'iPhone hors ligne' : r.error ?? r.job?.status ?? 'sans réponse'}`) }
  } catch (e) { log(`⚠ lecture des comptes impossible : ${e instanceof Error ? e.message : String(e)}`) }
  let list = known
  if (accs?.length) {
    const next = reconcileWithIrt(known, accs)
    if (next) {
      const has = (l: string[], c: string) => l.some(x => x.toLowerCase() === c.toLowerCase())
      const added = next.filter(c => !has(known, c)), gone = known.filter(c => c.startsWith('@') && !has(next, c))
      if (added.length) log(`🆕 ${added.length} nouveau(x) compte(s) : ${added.join(', ')}`)
      if (gone.length) log(`➖ ${gone.length} compte(s) déconnecté(s) : ${gone.join(', ')}`)
      list = next
      h.accounts?.(p.dev, next)
    } else log(`   ✓ ${accs.length} compte(s) lu(s), rien de nouveau`)
  } else if (accs) log('⚠ aucun compte lu par iRemoTech → liste gardée telle quelle')
  if (accs?.length) h.seen?.(p.dev, list, accs)
  const users = [...new Set(list.filter(c => c.startsWith('@')).map(c => c.slice(1).toLowerCase()).filter(Boolean))]
  out.users = users; out.offline = offline
  if (users.length && !h.shouldStop()) {
    log(`📊 stats Instagram de ${users.length} compte(s)…`)
    const st = await withStatsSlot(() => fetchIgStats(key, users, b => { h.stats?.(b) })).catch(() => ({} as Record<string, IgStat>))
    const read = Object.values(st).filter(x => !x.missing).length
    log(read === users.length ? `   ✓ stats lues : ${read}/${users.length}` : `   ⚠ stats lues : ${read}/${users.length}`)
  }
  if (opts.status !== false && !opts.statusLater && users.length && !h.shouldStop()) {
    if (offline) log('🩺 statut Instagram : iPhone hors ligne → pas lu')
    else await statusPhone(key, p, users, h, log).catch(e => { log(`⚠ statut Instagram : ${e instanceof Error ? e.message : String(e)}`) })
  }
  h.tick(!!accs)
}

// Stats Instagram : 4 iPhones à la fois au plus. Le scan traite 12 iPhones de front (les statuts sont longs), mais le
// fournisseur des stats limite le débit : 12 lectures d'un coup en feraient refuser une partie.
let statsBusy = 0
const statsWait: (() => void)[] = []
async function withStatsSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (statsBusy >= 4) await new Promise<void>(res => statsWait.push(res)); else statsBusy++
  try { return await fn() } finally { const next = statsWait.shift(); if (next) next(); else statsBusy-- }
}

/** Statut Instagram de chaque compte de l'iPhone (automation iRemoTech `account_status`), UN compte après l'autre :
 *  iRemoTech pilote l'iPhone lui-même et ScaleFlow ne lui envoie RIEN pendant ce temps (une capture interromprait la
 *  lecture). Un statut de moins de 20 h n'est pas relu. On laisse l'iPhone dès qu'il est hors ligne, utilisé par
 *  quelqu'un, ou après 2 ratés de suite. Chaque statut lu est rangé pour l'équipe (`h.status`). */
async function statusPhone(key: string, p: ServerPhone, users: string[], h: ServerHooks, log: (m: string) => void, late?: () => boolean): Promise<StatusTally> {
  const jobs = await listJobs(key, p.dev, 100).catch(() => [])
  statusGate.seed(jobs)
  const known = statusFromJobs(jobs)
  const due = statusDue(users, known, Date.now())
  // statuts encore récents : (re)rangés pour l'équipe, une lecture faite hors du scan n'est pas perdue
  const fresh = Object.fromEntries(users.filter(u => known[u] && !due.includes(u)).map(u => [u, known[u]]))
  if (Object.keys(fresh).length) h.status?.(fresh)
  if (!due.length) { log(`🩺 statut Instagram : déjà lu il y a moins de 20 h pour les ${users.length} compte(s)`); return { read: 0, due: 0, flagged: 0 } }
  log(`🩺 statut Instagram de ${due.length} compte(s) — iRemoTech pilote l’iPhone, environ 1 à 2 min par compte…`)
  let read = 0, flagged = 0, missed = 0, stop = false
  const halt = () => h.shouldStop() || !!late?.()
  const bye = () => log(late?.() && !h.shouldStop() ? '⏰ heure d’arrêt des statuts atteinte → comptes suivants laissés pour le prochain scan' : '⏹ arrêt demandé')
  for (const u of due) {
    if (halt()) { bye(); break }
    let r: Awaited<ReturnType<typeof accountStatusAndWait>> | null = null
    for (let waits = 0; ; waits++) {
      // au plus 48 lectures par heure pour toute l'agence (iRemoTech : 50 comptes différents par heure)
      const token = await statusGate.take(halt)
      if (token == null) { stop = true; break }
      r = await accountStatusAndWait(key, p.dev, u, { shouldStop: h.shouldStop })
      if (!r.recent) break
      statusGate.release(token)
      // refus : le compte lui-même a été lu il y a moins de 30 min → on garde son dernier statut ; sinon c'est la
      // limite de l'agence → pause de toutes les lectures puis le MÊME compte est relu (3 fois au plus)
      if (accountLimited(jobs, u, Date.now()) || waits >= 3) break
      statusGate.pause(r.retryAfter)
      log(`   ⏸ @${u} : limite iRemoTech atteinte (${STATUS_AGENCY_PER_HOUR} comptes par heure pour toute l’agence) → relu dès que possible${r.retryAfter ? ` (dans ${fmtWait(r.retryAfter * 1000)})` : ''}`)
    }
    if (stop || !r) { bye(); break }
    if (r.stopped) { log('⏹ arrêt demandé'); break }
    const st = r.job?.status === 'completed' ? Object.values(statusFromJobs([r.job]))[0] : undefined
    if (st) {
      read++; missed = 0
      const warn = statusView(st)?.level === 'warn'
      if (warn) flagged++
      h.status?.({ [u]: st })
      log(`   ${warn ? '⚠' : '✓'} @${u} : ${statusLine(st)}`)
      continue
    }
    if (r.recent) { log(`   · @${u} : lu trop récemment pour iRemoTech${known[u] ? ' → dernier statut gardé' : ''}`); if (known[u]) h.status?.({ [u]: known[u] }); continue }
    if (r.code === 'account_not_found') { log(`   ⚠ @${u} : pas enregistré sur cet iPhone dans le tableau de bord iRemoTech (ou sous un autre nom) → à y ajouter`); continue }
    if (r.busy) { log(`   ⚠ @${u} : pas lu, iPhone utilisé pendant la lecture → comptes suivants laissés (iRemoTech réessaie de son côté)`); break }
    const reason = String(r.job?.failure?.reason ?? '')
    const why = r.job ? (r.job.status === 'completed' ? 'statut illisible' : STATUS_FAIL[reason] ?? (reason || r.job.status)) : r.error ?? 'sans réponse'
    log(`   ⚠ @${u} : pas lu — ${why}`)
    if (reason === 'missing_target_account' || reason === 'account_not_on_device') continue
    if (reason === 'device_offline' || reason === 'excessive_user_takeover' || r.code === 'forbidden' || ++missed >= 2) { log('   → statuts suivants laissés pour cet iPhone'); break }
  }
  log(`   🩺 statuts lus : ${read}/${due.length}${flagged ? ` · ${flagged} non recommandé(s) par Instagram` : ''}`)
  return { read, due: due.length, flagged }
}

/** Tâche FINALE du scan quotidien : statut Instagram des comptes de tous les iPhones, chacun dès que ses comptes ont été
 *  relus par sa propre tâche (comptes + stats ne sont plus retenus pendant les heures de statuts). Jusqu'à 12 iPhones
 *  à la fois, mais au plus 48 lectures par heure pour toute l'agence (`statusGate`) : ~3 h pour 140 comptes. */
async function statusAll(key: string, p: ServerPhone, h: ServerHooks, opts?: ServerOpts): Promise<void> {
  const head = (m: string) => h.log(`[${p.name}] ${m}`)
  // heure d'arrêt (« 07:00 », heure de Paris) : aucun statut lancé dans les 2 dernières minutes ni après — iRemoTech pilote
  // l'iPhone ~1 min 30 par lecture, il doit être libre à l'heure dite. Scan lancé en journée (hors plage) : aucun statut.
  const stop = opts?.statusStop, deadline = statusDeadline(stop, Date.now())
  if (deadline === 0) { head(`🏁 statuts lus : aucun — la lecture des statuts s’arrête à ${stop} (heure de Paris) et ce scan a été lancé après ; ils seront lus au prochain scan de nuit`); return }
  const late = deadline ? () => Date.now() >= deadline - 120_000 : undefined
  // l'ordre des iPhones tourne chaque jour : ceux de la fin de liste ne restent pas toujours sans lecture
  const targets = deadline ? rotateByDay(p.targets ?? [], Date.now()) : p.targets ?? []
  const n = targets.reduce((a, t) => a + (t.n ?? 0), 0)
  if (deadline) head(`⏰ lecture des statuts jusqu’à ${stop} (heure de Paris) : ${STATUS_GATE_PER_HOUR} lectures par heure, les comptes restants passeront au prochain scan`)
  head(`🩺 statut Instagram des comptes de ${targets.length} iPhone(s), chacun dès que ses comptes sont relus — iRemoTech en lit au plus ${STATUS_AGENCY_PER_HOUR} par heure pour toute l’agence${n ? ` (environ ${fmtWait(n / 48 * 3_600_000)} pour ${n} comptes)` : ''}`)
  statusGate.onWait = ms => head(`⏸ limite iRemoTech (${STATUS_AGENCY_PER_HOUR} comptes par heure pour l’agence) : prochaine lecture dans ${fmtWait(ms)}`)
  const queue = [...targets]
  const tot: StatusTally = { read: 0, due: 0, flagged: 0 }
  let left = 0   // iPhones pas (ou pas entièrement) lus à cause de l'heure d'arrêt
  await Promise.all(Array.from({ length: Math.min(12, queue.length) }, async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      if (h.shouldStop()) return
      if (late?.()) { left++; continue }
      const log = (m: string) => h.log(`[${t!.name}] ${m}`)
      const res = await waitScan(t.dev, h.shouldStop)
      if (!res) { if (!h.shouldStop()) log('🩺 statut Instagram : comptes pas relus → pas lu'); continue }
      if (res.offline) { log('🩺 statut Instagram : iPhone hors ligne → pas lu'); continue }
      if (!res.users.length) continue
      const r = await statusPhone(key, { ...p, dev: t.dev, name: t.name }, res.users, h, log, late).catch(e => { log(`⚠ statut Instagram : ${e instanceof Error ? e.message : String(e)}`); return null })
      if (r) { tot.read += r.read; tot.due += r.due; tot.flagged += r.flagged; if (late?.() && r.read < r.due) left++ }
    }
  }))
  statusGate.onWait = undefined
  head(`🏁 statuts lus : ${tot.read}/${tot.due}${tot.flagged ? ` · ${tot.flagged} non recommandé(s) par Instagram` : ''}${left ? ` · arrêt à ${stop} (heure de Paris), ${left} iPhone(s) pas finis : ils passeront au prochain scan (l’ordre des iPhones tourne chaque jour)` : ''}`)
}
async function waitScan(dev: string, shouldStop: () => boolean): Promise<ScanOut | null> {
  for (let i = 0; i < 600 && !scanDone.has(dev); i++) { if (shouldStop()) return null; await sleep(1000) }   // 10 min au plus
  const pr = scanDone.get(dev)
  return pr ? await pr : null
}
interface ScanOut { users: string[]; offline: boolean }
interface StatusTally { read: number; due: number; flagged: number }
/** comptes relus par chaque iPhone pendant la session (la page moteur ne sert qu'à UNE session) */
const scanDone = new Map<string, Promise<ScanOut>>()
/** cadence des lectures de statut, commune à tous les iPhones de la session */
export const statusGate = createStatusGate()
