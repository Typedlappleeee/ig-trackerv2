// Automatisation iRemoTech par VISION : on lit l'écran (OCR) pour trouver le bon
// container Crane dans le sélecteur « Select Container » et taper dessus, en scrollant
// tout seul si besoin. Bien plus fiable que des coordonnées devinées : on VÉRIFIE
// ce qu'on voit avant de taper, et ça s'adapte au scroll.
import { snapshot, sendAction, deviceIp, deviceStopped, lastSnapError, type IrtAction } from './iremotech'
import { ocrWords, findBlueButton, findBlueDots, findWhiteDisks, meanLuma, pixelRgb, findAssistiveTouch, findColorBlob, type OcrWord } from './ocr'
import { isInstagramText, withJoined } from './ocrMatch'
import { parseProfileCounts, saveScreenStats, parseCount } from './irtAccounts'
import { askBrain, hasVisionBrain, visionBrainName, type BrainOpts } from './visionBrain'
import { proStage, PRO_GOAL, PRO_FORBID } from './irtPro'
import { bioLinkKey, sameBioLink, bioLinkUrl, editProfileLinksRow, bioLinksPage, bioLinkEditor, urlFieldText, urlFieldPoint, bioLinkRefusal, bioLinkAddedToast } from './irtBioLink'
import { findGalleryThumb, findMatchingCell } from './screenMatch'

// Barre d'onglets d'Instagram : l'ancienne barre pleine largeur (Accueil 0,1 · Reels 0,3 · … · Profil 0,9 W, à 0,962 H)
// ET la nouvelle barre FLOTTANTE arrondie (vue le 23/11/2026 sur STEVIE1 : Accueil 0,18 · Reels 0,35 · Profil 0,85 W,
// à 0,933 H). Positions choisies pour tomber juste dans les deux.
// Profil à 0,82 W : dans la zone de l'icône pour l'ANCIENNE barre pleine largeur (0,8–1) comme pour la barre FLOTTANTE
// étroite (icône à 0,78 W, vue en vrai sur STEVIE10 le 24/11/2026 : à 0,86 le tap tombait au bord et le Profil ne
// s'ouvrait jamais → bascule de compte ratée). Les boucles essaient aussi 0,78 puis 0,86.
export const TAB = { y: 0.945, home: { x: 0.15 }, reels: { x: 0.33 }, profile: { x: 0.82 } }
// 0,9 : nouvelle barre à 5 onglets « Home, Reels, Messages, Search, Profile » (vue le 28/11/2026 sur LINAGER7/9)
export const PROFILE_XS = [0.82, 0.9, 0.78, 0.86]
export const HOME_XS = [0.17, 0.22, 0.12]   // Accueil : barre pleine (≈0,1) ou flottante étroite (≈0,22)

/** Fil d'accueil d'Instagram à l'écran (le « + » du créateur est en haut à gauche) : « Your story » ou l'en-tête
 *  « For you / Following » en haut. Pure. */
export function homeFeedShown(words: { text: string; cy: number }[], H: number): boolean {
  const top = (re: RegExp) => words.some(o => re.test(o.text) && o.cy < H * 0.3)
  return (top(/^your$/i) && top(/^story$/i)) || (top(/^for$/i) && top(/^you$/i) && words.some(o => /^for$/i.test(o.text) && o.cy < H * 0.1)) || words.some(o => /^following$/i.test(o.text) && o.cy < H * 0.1)
}
/** Bouton AssistiveTouch d'iOS sur une zone de taps d'Instagram (haut à gauche : « + », ✕, retour ; ou barre d'onglets) :
 *  glissé sur le bord droit. Vu en vrai sur STEVIE10 : posé sur le « + », chaque tap ouvrait le sélecteur d'apps
 *  (l'app Preview passait au premier plan, plus aucun post possible). true si déplacé. */
export async function clearAssistiveTouch(key: string, deviceId: string, hooks?: VisionHooks, zone: 'right' | 'left' = 'right'): Promise<boolean> {
  for (let k = 0; k < 2; k++) {
    const shot = await snapRetry(key, deviceId)
    if (!shot) return false
    const { w: W, h: H } = await imgSize(shot)
    const at = await findAssistiveTouch(shot).catch(() => null)
    if (!at) return k > 0
    // rangé = contre le bord DROIT, vers le milieu de l'écran (zone qu'aucune étape ne tape). Partout ailleurs il gêne :
    // vu en vrai le 25/11/2026, posé à gauche il recevait le tap sur la ville choisie et ouvrait le sélecteur d'apps.
    // Éditeur de STORY : la colonne d'outils (Aa, sticker, musique, @…) occupe le bord droit → rangé à GAUCHE
    // (vu en vrai le 26/11/2026 : posé sur l'icône sticker, il ouvrait le sélecteur d'apps à la place du tiroir).
    const parked = zone === 'left'
      ? at.cx < W * 0.18 && at.cy > H * 0.4 && at.cy < H * 0.62
      : at.cx > W * 0.82 && at.cy > H * 0.3 && at.cy < H * 0.55
    if (parked) return k > 0
    if (!k) hooks?.log?.(zone === 'left' ? '   bouton AssistiveTouch sur les outils de la Story → déplacé sur le bord gauche' : '   bouton AssistiveTouch sur une zone d’Instagram → déplacé sur le bord droit')
    await sendAction(key, deviceId, { type: 'swipe', x1: at.cx, y1: at.cy, x2: zone === 'left' ? 30 : W - 30, y2: Math.round(H * (zone === 'left' ? 0.5 : 0.42)), duration_ms: 700 })
    await sleep(1800)
  }
  return true
}

/** Raccourci iRemoTech `open_app` CASSÉ sur un iPhone (il ouvre Apple Music au lieu d'Instagram : vu sur SEDRA3 le
 *  26/11/2026) : mémorisé 24 h par iPhone → Instagram ouvert par son ICÔNE à la place, à chaque fois. */
const OA_BAD = 'sf-irt-openapp-bad3-' // v3 : SEDRA7 / SEDRA9 marqués à tort (widget « Music », libellé de l'icône Music)
export function openAppBroken(deviceId: string): boolean {
  try { return Date.now() - Number(localStorage.getItem(OA_BAD + deviceId) || 0) < 24 * 3600_000 } catch { return false }
}
function markOpenAppBroken(deviceId: string, hooks?: VisionHooks) {
  if (!openAppBroken(deviceId)) hooks?.log?.('   ⚠ le raccourci iRemoTech de cet iPhone ouvre Apple Music au lieu d’Instagram → Instagram sera ouvert par son icône (24 h)')
  try { localStorage.setItem(OA_BAD + deviceId, String(Date.now())) } catch { /* noop */ }
}
/** `open_app` vers une cible Instagram, VÉRIFIÉ : une autre app ouverte (Apple Music…) → iPhone marqué, retour à
 *  Instagram par son icône, et false (l'appelant prend son chemin de secours, déjà dans Instagram). */
async function openAppChecked(key: string, deviceId: string, target: string, hooks?: VisionHooks): Promise<boolean> {
  if (openAppBroken(deviceId)) return false
  if (!await sendAction(key, deviceId, { type: 'open_app', target })) return false
  for (let t = 0; t < 3; t++) {
    await sleep(t ? 2000 : 3000)
    const scr = await readScreenWords(key, deviceId)
    if (!scr) continue
    if (controlCenterShown(scr.words)) { await closeControlCenterIfShown(key, deviceId, hooks); await sendAction(key, deviceId, { type: 'open_app', target }); continue }
    if (otherAppOpened(scr.words)) {
      markOpenAppBroken(deviceId, hooks)
      await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1500)
      await tapInstagramIcon(key, deviceId, hooks)
      await sleep(2500)
      return false
    }
    if (scr.words.length >= 8) return true   // écran rempli et pas une autre app (Music met ~5 s à s'afficher : écran blanc)
  }
  return true
}

/** Remise à zéro SÛRE : Instagram fermé complètement puis rouvert → il repart sur le fil d'accueil (testé sur STEVIE1).
 *  Utilisée quand ScaleFlow ne retrouve plus la barre d'onglets (page d'un autre compte, notifications…). */
export async function resetInstagramToHome(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  hooks?.log?.('   ↺ Instagram remis à zéro (fermé puis rouvert sur l’accueil)')
  await forceCloseForegroundApp(key, deviceId, hooks)
  if (await openAppChecked(key, deviceId, 'instagram', hooks)) await sleep(2500)
  else if (openAppBroken(deviceId)) { await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1500); await tapInstagramIcon(key, deviceId, hooks); await sleep(3500) }
  await dismissIgInfoSheet(key, deviceId, hooks)
  const scr = await readScreenWords(key, deviceId)
  return !!scr && homeFeedShown(scr.words, scr.H)
}

/** Onglet Accueil, VÉRIFIÉ (après le scroll des Reels, sinon le « + » est introuvable et le post suivant échoue). */
export async function goHomeTab(key: string, deviceId: string, W: number, H: number, hooks?: VisionHooks): Promise<boolean> {
  // page sans barre d'onglets (profil d'un autre compte…) : flèche retour d'abord, sinon les taps « Accueil » ouvrent une vidéo
  for (let b = 0; b < 3; b++) {
    const sc = await readScreenWords(key, deviceId)
    if (!sc || !otherPageShown(sc.words, sc.W, sc.H)) break
    hooks?.log?.('   page d’un autre compte → retour avant l’accueil')
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.09 * W), y: Math.round(0.068 * H) }); await sleep(1800)
  }
  for (let k = 0; k < HOME_XS.length; k++) {
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(HOME_XS[k] * W), y: Math.round(TAB.y * H) })
    await sleep(1800)
    const scr = await readScreenWords(key, deviceId)
    if (scr && homeFeedShown(scr.words, scr.H)) return true
    if (k + 1 < HOME_XS.length) hooks?.log?.(`   accueil pas encore affiché → autre position (${k + 2}/${HOME_XS.length})`)
  }
  return resetInstagramToHome(key, deviceId, hooks)
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

function imgSize(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise(res => {
    const i = new Image()
    i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight })
    i.onerror = () => res({ w: 0, h: 0 })
    i.src = dataUrl
  })
}

export interface VisionHooks { log?: (m: string) => void; shouldStop?: () => boolean }

// Rotation d'IP via le mode avion iRemoTech : ON → attente → OFF, puis on renvoie le
// OFF plusieurs fois en vérifiant la reconnexion (snapshot). Si iRemoTech pilote via
// un canal qui survit à l'avion, le OFF passe ; sinon on le signale clairement.
// Rotation d'IP en opérant le CENTRE DE CONTRÔLE (comme à la main) : on ouvre le CC
// (swipe depuis le coin haut-droit), on tape l'icône avion (ON), on attend 8 s, on
// re-tape l'icône (OFF), on ferme le CC, puis on laisse le réseau revenir. Les taps
// atteignent le device via iRemoTech (dont le contrôle survit à l'avion).
const AIRPLANE_ICON = { x: 0.155, y: 0.30 } // icône avion dans le Centre de contrôle (haut-gauche du bloc connectivité)

// Recalibrage du clic (bouton « Calibrate » de la section SYSTEM d'iRemoTech). À lancer
// au début de chaque automatisation pour que les taps tombent au bon endroit. Best-effort :
// si l'action n'est pas acceptée (nom différent côté API), on log et on continue.
/** L'écran répond-il aux TOUCHES ? (iPhone dont les taps / glissements n'arrivent plus — AssistiveTouch / injection
 *  iRemoTech en panne, vu sur TL-3131) : sur l'accueil, un glissement doit changer de page. true / false / null (illisible). */
export async function touchWorks(key: string, deviceId: string): Promise<boolean | null> {
  await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1500)
  const sig = (r: { words: { text: string }[] }) => r.words.map(o => o.text.toLowerCase()).filter(t => /^[a-z]{3,}$/.test(t)).sort().join(',')
  const a = await readScreenWords(key, deviceId)
  if (!a) return null
  // alerte / Centre de contrôle à l'écran : un glissement n'y change rien → pas de conclusion (jamais d'iPhone sauté à tort)
  if (controlCenterShown(a.words) || a.words.some(o => /^(allow|cancel|ok|dismiss|continue)$/i.test(o.text) && o.cy > a.H * 0.3 && o.cy < a.H * 0.8)) return null
  await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(a.W * 0.85), y1: Math.round(a.H * 0.5), x2: Math.round(a.W * 0.15), y2: Math.round(a.H * 0.5), duration_ms: 350 })
  await sleep(1500)
  const b = await readScreenWords(key, deviceId)
  if (!b) return null
  const moved = sig(a) !== sig(b)
  // retour à la page précédente (glissement inverse, jamais un 2e « home » d'affilée = sélecteur d'apps)
  if (moved) { await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(a.W * 0.15), y1: Math.round(a.H * 0.5), x2: Math.round(a.W * 0.85), y2: Math.round(a.H * 0.5), duration_ms: 350 }); await sleep(1000) }
  return moved
}
/** Écran de VERROUILLAGE : la date en haut (jour + mois : « Mon Nov 30 »), ou « Press home / Swipe up to unlock / open ».
 *  L'accueil n'affiche jamais un jour ET un mois en haut (l'icône Calendrier montre le jour et un chiffre). Pure. */
export function lockScreenShown(words: { text: string; cy: number }[], H: number): boolean {
  const top = words.filter(o => o.cy < H * 0.22).map(o => o.text.toLowerCase().replace(/[^a-zéû]/g, ''))
  const day = top.some(t => /^(mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)$/.test(t))
  const month = top.some(t => /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)$/.test(t))
  if (day && month) return true
  const all = words.map(o => o.text.toLowerCase())
  return (all.includes('unlock') || all.includes('open')) && ((all.includes('press') && all.includes('home')) || (all.includes('swipe') && all.includes('up')))
}
/** État de l'iPhone avant (ou pendant) une session : 'offline' = aucune capture d'écran possible (éteint, débranché ou
 *  hors ligne chez iRemoTech — vu le 30/11/2026 sur SEDRA4 : `device_offline`, chaque compte perdait 5 minutes) ;
 *  'locked' = resté sur l'écran de verrouillage après un essai de déverrouillage (vu sur SEDRA7 après un redémarrage
 *  d'iOS en pleine session) ; 'ok' sinon. */
export async function phoneState(key: string, deviceId: string, hooks?: VisionHooks): Promise<'ok' | 'offline' | 'locked' | 'airplane' | 'igupdate'> {
  let scr = await readScreenWords(key, deviceId)
  if (!scr) { await sleep(6000); scr = await readScreenWords(key, deviceId) }
  if (!scr) { hooks?.log?.('❌ iPhone injoignable : aucune capture d’écran (éteint, débranché ou hors ligne chez iRemoTech) → iPhone sauté'); return 'offline' }
  if (!lockScreenShown(scr.words, scr.H)) return readyOrDown(key, deviceId, scr.words, scr.H, hooks)
  hooks?.log?.('🔒 iPhone sur l’écran de verrouillage → déverrouillage…')
  await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(2500)
  scr = await readScreenWords(key, deviceId)
  if (scr && lockScreenShown(scr.words, scr.H)) {
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(scr.W / 2), y1: scr.H - 2, x2: Math.round(scr.W / 2), y2: Math.round(scr.H * 0.3), duration_ms: 350 }); await sleep(2500)
    scr = await readScreenWords(key, deviceId)
  }
  if (scr && lockScreenShown(scr.words, scr.H)) { hooks?.log?.('❌ iPhone resté verrouillé (code demandé ?) → iPhone sauté : déverrouille-le à la main'); return 'locked' }
  hooks?.log?.('   ✓ iPhone déverrouillé')
  return scr ? readyOrDown(key, deviceId, scr.words, scr.H, hooks) : 'ok'
}
/** Écran d'ACCUEIL où l'icône d'Instagram affiche « Waiting… » / « Updating… » au lieu de son nom (mise à jour ou
 *  téléchargement App Store en attente : l'app ne s'ouvre pas — vu le 05/12/2026 sur KENZAFR11, et les lectures de statut
 *  d'iRemoTech tombaient en `app_failed_to_open` sur 8 iPhones KENZAFR ce matin-là). Accueil = au moins 4 noms d'apps
 *  d'iOS lus (jamais un texte « waiting » dans une publication). Pure. */
export function igWaitingShown(words: { text: string; cy: number }[], H: number): boolean {
  const apps = /^(weather|stocks|find|home|podcasts|books|fitness|watch|contacts|files|preview|utilities|tips|translate|freeform|journal|games|passwords|telegram|gmail|shortcuts|settings|photos|camera|safari|messages|phone|music|calendar|clock|maps|notes|reminders|wallet|health)$/i
  if (words.filter(o => apps.test(o.text.replace(/[^a-z]/gi, ''))).length < 4) return false
  return words.some(o => /^(waiting|updating|installing)/i.test(o.text.replace(/[^a-z]/gi, '')) && o.cy > H * 0.06 && o.cy < H * 0.9)
}
/** Alerte d'iOS « Download "Instagram" Using Cellular Data? » (« Later on Wi-Fi » / « Download ») : l'app Instagram n'est
 *  PLUS INSTALLÉE — iOS l'a « déchargée » (mémoire presque pleine) et propose de la retélécharger (357 Mo) au tap sur son
 *  icône. Vu le 05/12/2026 sur les iPhones KENZAFR : `open_app` restait sans effet et chaque post ratait. Pure. */
export function igDownloadPrompt(words: { text: string }[]): boolean {
  const t = new Set(words.map(o => o.text.toLowerCase().replace(/[^a-z]/g, '')))
  return t.has('download') && t.has('instagram') && (t.has('cellular') || t.has('later') || t.has('wifi'))
}
/** L'écran n'est PAS Instagram : accueil d'iOS, écran des widgets, Bibliothèque d'apps, une autre app (Apple Music,
 *  Réglages…) ou l'alerte de retéléchargement d'Instagram. Taper la barre d'onglets d'Instagram dessus ouvre n'importe
 *  quoi (Apple Music dans le Dock, widgets Temps d'écran / Plans — journal KENZAFR du 05/12/2026). Pure. */
export function outsideInstagram(words: { text: string; cy: number }[], H: number): boolean {
  if (igDownloadPrompt(words)) return true
  if (homeFeedShown(words, H) || isProfileScreen(words, H)) return false
  // mots propres à Instagram à l'écran (Reel plein écran, liste d'abonnés…) : une légende qui cite « notes » et
  // « calendar » ne fait pas de l'écran l'accueil d'iOS (le libellé « Instagram » de l'icône, lui, ne prouve rien)
  if (words.some(o => /^(reels|followers|following|suggested)$/i.test(o.text.replace(/[^a-z]/gi, '')))) return false
  return homeScreenShown(words) || isTodayView(words) || isAppLibrary(words) || otherAppOpened(words)
}
/** Après « écran lisible et déverrouillé » : iPhone resté en MODE AVION (vu le 05/12/2026 sur KENZAFR6 et SEDRA9, toute la
 *  journée : chaque post y ratait) → coupé, sinon 'airplane' ; Instagram en mise à jour sur l'accueil → 'igupdate'. */
async function readyOrDown(key: string, deviceId: string, words: { text: string; cy: number }[], H: number, hooks?: VisionHooks): Promise<'ok' | 'airplane' | 'igupdate'> {
  if (igWaitingShown(words, H)) { hooks?.log?.('❌ Instagram affiche « Waiting… » sur l’accueil : mise à jour App Store en attente, l’app ne s’ouvre pas → iPhone sauté (ouvre l’App Store sur l’iPhone pour la débloquer)'); return 'igupdate' }
  if (igDownloadPrompt(words)) { hooks?.log?.(IG_MISSING_LOG); return 'igupdate' }
  if (!await ensureAirplaneOff(key, deviceId, hooks)) return 'airplane'
  return 'ok'
}
/** Avant une session : écran qui ne répond pas → recalibrage puis 2e test ; toujours mort → true (iPhone à sauter). */
export async function touchBroken(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  if (await touchWorks(key, deviceId) !== false) return false
  hooks?.log?.('   ⚠ l’écran ne répond pas aux touches → nouveau recalibrage')
  await recalibrateTouch(key, deviceId, hooks)
  if (await touchWorks(key, deviceId) !== false) return false
  hooks?.log?.('❌ L’écran de cet iPhone ne répond plus aux touches (AssistiveTouch / iRemoTech) → iPhone sauté. À faire vérifier par iRemoTech.')
  return true
}

export async function recalibrateTouch(key: string, deviceId: string, hooks?: VisionHooks): Promise<void> {
  hooks?.log?.('🎯 Recalibrage du clic (Calibrate)…')
  // On ne connaît pas le nom exact de l'action côté API iRemoTech → on essaie plusieurs
  // variantes plausibles et on garde la première acceptée. Best-effort (n'échoue jamais).
  const variants = [
    { type: 'recalibrate' }, { type: 'calibrate' }, { type: 'touch_calibrate' },
    { type: 'calibration' }, { type: 'press', name: 'calibrate' },
  ] as unknown as Parameters<typeof sendAction>[2][]
  try {
    for (const a of variants) {
      const ok = await sendAction(key, deviceId, a).catch(() => false)
      // ~12 s : avant la fin de l'étalonnage, un tap peut partir ailleurs (vu en vrai : Apple Music au lieu d'Instagram)
      if (ok) { hooks?.log?.(`   ✓ recalibrage lancé (${JSON.stringify(a)})`); await sleep(12000); return }
    }
    hooks?.log?.('   ⚠ aucune action « calibrate » acceptée par l’API — on continue (dis-moi le nom exact).')
  } catch (e) {
    hooks?.log?.(`   ⚠ recalibrage ignoré (${e instanceof Error ? e.message : String(e)})`)
  }
}

/** Nouvelle IP : mode avion par l'action NATIVE d'iRemoTech (avion ON → attente → OFF), avec lecture de
 *  l'IP avant/après (`device_ip`). Si l'action native est refusée, repli sur le Centre de contrôle (vision). */
/** Mode avion encore actif : aucun texte d'opérateur / réseau dans la barre d'état à gauche (hors heure). Pure. */
export function stillAirplane(words: { text: string; cx: number; cy: number }[], W: number, H: number): boolean {
  // type de réseau lu n'importe où dans la barre d'état (« LTE », « 5G »…) = réseau présent, pas en mode avion
  if (words.some(o => o.cy < H * 0.035 && /^(lte|5g|4g|3g|5ge|lte\+|wi-?fi)$/i.test(o.text))) return false
  // nom d'opérateur : un vrai mot (lettres seulement), à droite des barres de signal (lues « tl) », « etl) »…, x < 7 %)
  const left = words.filter(o => o.cy < H * 0.035 && o.cx > W * 0.07 && o.cx < W * 0.42 && /^\p{L}{2,}$/u.test(o.text))
  return left.length === 0
}

/** Barre d'état lue de près (zoom ×3, texte blanc ET noir) : la lecture plein écran rate souvent l'opérateur en blanc
 *  sur un fond d'écran clair (vu en vrai le 26/11/2026 : « EZ Telecom 5G » non lu → faux « toujours en mode avion »).
 *  true = mode avion (aucun opérateur / réseau lu), false = réseau présent, null = capture impossible. */
async function airplaneOnScreen(key: string, deviceId: string): Promise<boolean | null> {
  const shot = await snapRetry(key, deviceId)
  if (!shot) return null
  const { w: W, h: H } = await imgSize(shot)
  const words: OcrWord[] = []
  for (const invert of [false, true]) words.push(...await ocrWords(shot, undefined, { threshold: null, invert, scale: 3, psms: ['11'], cropY: [0, 0.045] }))
  // repères ramenés à la hauteur d'origine : la barre d'état fait ~3,5 % de l'écran
  return stillAirplane(words.map(o => ({ ...o, cy: Math.min(o.cy, H * 0.03) })), W, H)
}

/** Nouvelle IP (mode avion ON → OFF), puis l'état final est VÉRIFIÉ : jamais un iPhone laissé en mode avion (vu le
 *  05/12/2026 : KENZAFR6 et SEDRA9 restés en mode avion après la Story CTA du matin, tous leurs comptes ratés ensuite ;
 *  sur SEDRA, seul le 1er compte de chaque iPhone avait sa Story). true = réseau là ; false = iPhone resté en mode avion
 *  (l'appelant arrête l'iPhone au lieu de rater chaque compte un par un). */
export async function airplaneReset(key: string, deviceId: string, hooks?: VisionHooks, holdMs = 8000): Promise<boolean> {
  await airplaneCycle(key, deviceId, hooks, holdMs)
  if (hooks?.shouldStop?.()) return true
  return ensureAirplaneOff(key, deviceId, hooks)
}
/** Ligne « Airplane Mode » de l'accueil des Réglages (mot « Airplane » à gauche). Pure. */
export function airplaneSettingsRow<T extends { text: string; cx: number; cy: number }>(words: T[], W: number, H: number): T | null {
  return words.find(o => /^airplane$/i.test(o.text) && o.cx < W * 0.6 && o.cy > H * 0.08 && o.cy < H * 0.7) ?? null
}
/** Coupe le mode avion par les RÉGLAGES (ligne « Airplane Mode » + couleur de son interrupteur) : on ne tape QUE s'il est
 *  allumé (vert), puis on relit — jamais un tap à l'aveugle qui pourrait le rallumer (le repli « Centre de contrôle »
 *  tapait deux fois une position fixe sans rien vérifier). 'off' = déjà coupé (interrupteur gris : la barre d'état avait
 *  été mal lue), 'turned' = coupé à l'instant, 'stuck' = toujours allumé, null = ligne introuvable. */
/** Réglages ouverts sur leur accueil, ligne « Airplane Mode » trouvée (null = introuvable, accueil remis). */
async function settingsAirplane(key: string, deviceId: string, hooks?: VisionHooks): Promise<{ scr: NonNullable<Awaited<ReturnType<typeof readScreenWords>>>; row: { cx: number; cy: number } } | null> {
  await closeControlCenterIfShown(key, deviceId, hooks)
  await sendAction(key, deviceId, { type: 'open_app', target: 'ios_settings' })
  await sleep(2500)
  let scr = await readScreenWords(key, deviceId)
  if (!scr) return null
  const { W, H } = scr
  // les Réglages ne se sont PAS ouverts (raccourci iRemoTech en panne : l'accueil d'iOS ou Instagram est resté à
  // l'écran) : rien n'est tapé — la « flèche retour » en haut à gauche tomberait sur la 1re icône de l'accueil
  const notSettings = (w: { text: string; cx: number; cy: number }[]) => homeScreenShown(w) || isTodayView(w) || isAppLibrary(w) || igDownloadPrompt(w) || homeFeedShown(w, H) || isProfileScreen(w, H) || controlCenterShown(w)
  // EN MODE AVION, le raccourci iOS d'iRemoTech qui ouvre les Réglages n'arrive souvent plus à l'iPhone (réseau coupé —
  // Story CTA du 08/12/2026 : KENZAFR2 et KENZAFR5 abandonnés « restés en mode avion ») : Réglages ouverts au DOIGT,
  // par leur icône sur l'accueil (taps et lectures d'écran seulement, sans réseau)
  if (notSettings(scr.words)) {
    hooks?.log?.('   Réglages pas ouverts par le raccourci (réseau coupé ?) → ouverts par leur icône')
    await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1300)
    if (!await tapAppIcon(key, deviceId, t => /^settings$/i.test(t.replace(/[^a-z]/gi, '')), 'Réglages', hooks)) { await sendAction(key, deviceId, { type: 'press', name: 'home' }); return null }
    await sleep(2500)
    scr = await readScreenWords(key, deviceId)
    if (!scr || notSettings(scr.words)) return null
  }
  // les Réglages rouvrent la DERNIÈRE page vue : flèche retour jusqu'à leur accueil
  for (let i = 0; i < 5 && scr && !airplaneSettingsRow(scr.words, W, H) && !settingsRootShown(scr.words, H); i++) {
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.096 * W), y: Math.round(0.064 * H) }); await sleep(1200)
    scr = await readScreenWords(key, deviceId)
    if (scr && notSettings(scr.words)) return null
  }
  // accueil défilé vers le bas : on remonte une fois
  if (scr && !airplaneSettingsRow(scr.words, W, H)) {
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(H * 0.3), x2: Math.round(W / 2), y2: Math.round(H * 0.85), duration_ms: 300 }); await sleep(1300)
    scr = await readScreenWords(key, deviceId)
  }
  const row = scr ? airplaneSettingsRow(scr.words, W, H) : null
  if (!scr || !row) { await sendAction(key, deviceId, { type: 'press', name: 'home' }); return null }
  return { scr, row }
}
/** Interrupteur iOS d'une ligne des Réglages ALLUMÉ : du VERT lu quelque part sur sa piste (0,745 → 0,96 W). Un seul
 *  point fixe ne marche pas : sur les iPhones de l'agence (interrupteur large, capture du 01/12/2026) le vert est à
 *  0,75–0,81 W et le rond blanc couvre 0,82–0,92 W — lu à 0,86 W, un interrupteur ALLUMÉ était toujours « éteint »
 *  (journal KENZAFR du 05/12/2026 : « Réglages sans résultat » 8 fois sur 8, et un mode avion allumé pris pour coupé) ;
 *  sur l'ancien interrupteur, étroit, le vert est à 0,82–0,88 W. Éteint = gris / blanc partout. */
async function rowToggleOn(shot: string, W: number, y: number): Promise<boolean> {
  for (let fx = 0.745; fx <= 0.96; fx += 0.018) if (iosToggleOn(await pixelRgb(shot, Math.round(fx * W), Math.round(y), 2))) return true
  return false
}
/** Interrupteur « Airplane Mode » relu après un tap : true = allumé, false = éteint, null = ligne pas relue. */
async function airplaneToggleRead(key: string, deviceId: string): Promise<boolean | null> {
  const again = await readScreenWords(key, deviceId)
  const r2 = again ? airplaneSettingsRow(again.words, again.W, again.H) : null
  return again && r2 ? rowToggleOn(again.shot, again.W, r2.cy) : null
}
/** Nouvelle IP par les RÉGLAGES quand le raccourci iOS d'iRemoTech ne marche pas : interrupteur allumé (vérifié vert),
 *  attente, éteint (vérifié gris). false = ligne introuvable ou interrupteur qui ne suit pas (repli Centre de contrôle). */
async function airplaneCycleBySettings(key: string, deviceId: string, hooks?: VisionHooks, holdMs = 8000): Promise<boolean> {
  const got = await settingsAirplane(key, deviceId, hooks)
  if (!got) return false
  const { scr, row } = got
  const x = Math.round(0.86 * scr.W)
  let on = await rowToggleOn(scr.shot, scr.W, row.cy)
  if (!on) {
    hooks?.log?.('✈️ Mode avion ON (Réglages)…')
    await sendAction(key, deviceId, { type: 'tap', x, y: row.cy }); await sleep(1600)
    let r = await airplaneToggleRead(key, deviceId)
    // un 2e tap SEULEMENT si l'interrupteur est LU éteint (tap ignoré) ; pas relu → la barre d'état fait foi
    if (r === false) { await sendAction(key, deviceId, { type: 'tap', x, y: row.cy }); await sleep(1600); r = await airplaneToggleRead(key, deviceId) }
    on = r ?? (await airplaneOnScreen(key, deviceId) === true)
    if (!on) { await sendAction(key, deviceId, { type: 'press', name: 'home' }); return false }
    await sleep(holdMs)
  }
  for (let k = 0; k < 2 && on; k++) {
    hooks?.log?.('✈️ Mode avion OFF (Réglages)…')
    await sendAction(key, deviceId, { type: 'tap', x, y: row.cy }); await sleep(1600)
    // lu éteint, ou pas relu : jamais un 2e tap à l'aveugle (il le rallumerait) — l'état final est revérifié par
    // `ensureAirplaneOff` (barre d'état, puis cette même ligne des Réglages)
    if (await airplaneToggleRead(key, deviceId) !== true) on = false
  }
  await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(8000)
  return !on
}
async function airplaneOffBySettings(key: string, deviceId: string, hooks?: VisionHooks): Promise<'off' | 'turned' | 'stuck' | null> {
  const got = await settingsAirplane(key, deviceId, hooks)
  if (!got) return null
  const { scr, row } = got
  const W = scr.W
  let on = await rowToggleOn(scr.shot, W, row.cy)
  const was = on
  for (let k = 0; k < 2 && on; k++) {
    hooks?.log?.('   ✈️ Réglages : « Airplane Mode » allumé → coupé')
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.86 * W), y: row.cy }); await sleep(1600)
    // pas relu après le tap : on s'arrête là (un 2e tap à l'aveugle le rallumerait), l'appelant attend le réseau
    on = await airplaneToggleRead(key, deviceId) === true
  }
  await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1500)
  return on ? 'stuck' : was ? 'turned' : 'off'
}
/** Bouton « mode avion » ALLUMÉ du Centre de contrôle : ORANGE (iOS #FF9500). Pure. */
export const airplaneOrange = ([r, g, b]: [number, number, number]) => r > 215 && g > 100 && g < 195 && b < 90 && r - b > 150
/** Taille d'un bouton du Centre de contrôle (pas un point orange d'enregistrement ni un bord d'image). Pure. */
export const ccButtonSized = (blob: { n: number; w: number; h: number } | null, W: number): boolean =>
  !!blob && blob.n >= 40 && blob.w >= W * 0.06 && blob.w <= W * 0.3 && blob.h >= W * 0.06 && blob.h <= W * 0.3
/** Coupe le mode avion AU DOIGT par le Centre de contrôle, sans le raccourci iOS d'iRemoTech (qui n'arrive plus à un
 *  iPhone sans réseau — Story CTA du 08/12/2026, KENZAFR2 / KENZAFR5) : Centre de contrôle ouvert (bas → haut sur les
 *  iPhones à bouton d'accueil, sinon haut droit → bas), bouton avion repéré à sa COULEUR orange (sa place change selon
 *  iOS : la position fixe d'avant tombait à côté), tapé, puis VÉRIFIÉ (plus d'orange). Jamais de tap sans orange vu.
 *  'turned' = coupé, 'none' = Centre de contrôle ouvert mais aucun bouton orange (mode avion pas allumé ?), 'stuck' =
 *  toujours orange, null = Centre de contrôle pas ouvert. */
export async function airplaneOffByControlCenter(key: string, deviceId: string, hooks?: VisionHooks): Promise<'turned' | 'none' | 'stuck' | null> {
  const orange = async (shot: string, W: number) => {
    try { const b = await findColorBlob(shot, airplaneOrange, { x0: 0, x1: 1, y0: 0.05, y1: 0.75 }); return ccButtonSized(b, W) ? b : null } catch { return null }
  }
  await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1200)
  let scr = await readScreenWords(key, deviceId)
  if (!scr) return null
  const { W, H } = scr
  const gestures: IrtAction[] = [
    { type: 'swipe', x1: Math.round(W * 0.5), y1: H - 1, x2: Math.round(W * 0.5), y2: Math.round(H * 0.15), duration_ms: 950 },
    { type: 'swipe', x1: Math.round(W * 0.92), y1: 2, x2: Math.round(W * 0.88), y2: Math.round(H * 0.6), duration_ms: 700 },
  ]
  let btn: Awaited<ReturnType<typeof orange>> = null
  let opened = false
  for (const g of gestures) {
    hooks?.log?.('   ✈️ Centre de contrôle (au doigt, sans le raccourci iOS)…')
    await sendAction(key, deviceId, g); await sleep(1700)
    scr = await readScreenWords(key, deviceId)
    if (!scr) continue
    btn = await orange(scr.shot, W)
    opened = !!btn || controlCenterShown(scr.words)
    if (opened) break
    await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1000)
  }
  if (!opened) { hooks?.log?.('   ⚠ Centre de contrôle pas ouvert'); return null }
  if (!btn) { hooks?.log?.('   Centre de contrôle : aucun bouton avion allumé (orange)'); await closeControlCenterIfShown(key, deviceId, hooks); return 'none' }
  let still: { cx: number; cy: number; n: number; w: number; h: number } | null = btn
  for (let k = 0; k < 2 && still; k++) {
    hooks?.log?.(`   ✈️ bouton avion allumé (orange) → coupé (${still.cx}, ${still.cy})`)
    await sendAction(key, deviceId, { type: 'tap', x: still.cx, y: still.cy }); await sleep(1800)
    const again = await snapRetry(key, deviceId)
    // capture ratée : pas de 2e tap à l'aveugle (il rallumerait) — la barre d'état tranchera
    still = again ? await orange(again, W) : null
  }
  await closeControlCenterIfShown(key, deviceId, hooks)
  return still ? 'stuck' : 'turned'
}
/** Attend le retour du réseau dans la barre d'état (jusqu'à ~25 s). */
async function waitNetwork(key: string, deviceId: string): Promise<boolean> {
  for (let w = 0; w < 5; w++) { await sleep(5000); if (await airplaneOnScreen(key, deviceId) !== true) return true }
  return false
}
/** L'iPhone doit avoir du RÉSEAU : mode avion lu dans la barre d'état (deux lectures) → OFF natif (raccourci iOS, sans
 *  risque s'il est déjà coupé) → Centre de contrôle au doigt (bouton orange) → Réglages › Airplane Mode (ouverts par le
 *  raccourci, sinon par leur icône) ; un 2e tour complet avant d'abandonner (demande du propriétaire, 08/12/2026 :
 *  « faut que ça fasse les tels, et que ça enlève le mode avion »). true = réseau (ou rien à conclure : capture impossible). */
export async function ensureAirplaneOff(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  if (await airplaneOnScreen(key, deviceId) !== true) return true
  await sleep(1500)
  if (await airplaneOnScreen(key, deviceId) !== true) return true
  hooks?.log?.('✈️ iPhone en MODE AVION (aucun réseau dans la barre d’état) → coupure…')
  let lastSettings: 'off' | 'turned' | 'stuck' | null = null
  for (let round = 0; round < 2; round++) {
    if (round) { hooks?.log?.('   ✈️ toujours en mode avion → 2e tour (attente 20 s puis nouvelle coupure)'); await sleep(20000) }
    await sendWithRetry(key, deviceId, { type: 'airplane', on: false }, round ? 2 : 3)
    await sleep(8000)
    if (await airplaneOnScreen(key, deviceId) !== true) { hooks?.log?.('   ✓ mode avion coupé, réseau revenu'); return true }
    // sans réseau, le raccourci iOS d'iRemoTech n'arrive souvent plus : coupure AU DOIGT par le Centre de contrôle
    const cc = await airplaneOffByControlCenter(key, deviceId, hooks)
    if (cc === 'turned') {
      if (await waitNetwork(key, deviceId)) { hooks?.log?.('   ✓ mode avion coupé (Centre de contrôle), réseau revenu'); return true }
      hooks?.log?.('   ⚠ bouton avion coupé mais réseau pas encore revenu → vérification par les Réglages')
    }
    const bySettings = await airplaneOffBySettings(key, deviceId, hooks)
    lastSettings = bySettings
    // interrupteur des Réglages gris = pas en mode avion (barre d'état mal lue : texte blanc sur fond clair) → on continue
    if (bySettings === 'off') { hooks?.log?.('   ✓ Réglages : mode avion déjà coupé'); return true }
    // coupé à l'instant (interrupteur vérifié gris) : on laisse au réseau le temps de revenir
    if (bySettings === 'turned') { await waitNetwork(key, deviceId); hooks?.log?.('   ✓ mode avion coupé (Réglages)'); return true }
    if (cc === 'turned') { hooks?.log?.('   ✓ mode avion coupé (Centre de contrôle), réseau à revenir'); return true }
  }
  hooks?.log?.(lastSettings === null
    ? '❌ iPhone resté en MODE AVION (ni le raccourci, ni le Centre de contrôle, ni les Réglages n’ont pu le couper) → à couper à la main'
    : '❌ iPhone resté en MODE AVION malgré la coupure → à vérifier à la main')
  return false
}
async function airplaneCycle(key: string, deviceId: string, hooks?: VisionHooks, holdMs = 8000): Promise<void> {
  // `device_ip` passe par le raccourci iOS « iRemotech » (souvent null) et chaque appel compte dans la limite
  // de débit : un appel avant, et on ne relit après que si la 1re lecture a marché.
  // JAMAIS avec Instagram à l'écran (une coupure réseau en pleine session peut déclencher une vérification) :
  // on sort sur l'écran d'accueil d'abord ; Instagram ne sera rouvert qu'APRÈS, sur le compte / container suivant.
  // Instagram FERMÉ (App Switcher), pas seulement mis en arrière-plan, avant de couper le réseau (demande du propriétaire)
  hooks?.log?.('🏠 Sortie d’Instagram (fermé par l’App Switcher) avant le mode avion…')
  await forceCloseForegroundApp(key, deviceId, hooks)
  const before = await deviceIp(key, deviceId)
  // refus d'iRemoTech (limite de débit ~20 s, raccourci pas encore prêt) : on RÉESSAIE (~1 min) avant tout repli
  // sur le Centre de contrôle (demande du propriétaire : « si ça refuse, réessaie »)
  if (await sendWithRetry(key, deviceId, { type: 'airplane', on: true }, 6, n => hooks?.log?.(`   mode avion refusé par iRemoTech → nouvel essai (${n + 1}/6)`))) {
    hooks?.log?.(`✈️ Mode avion ON (natif)${before ? ` · IP actuelle ${before}` : ''}…`)
    // VÉRIFIÉ à l'écran : iRemoTech accepte l'ordre mais le raccourci iOS ne tourne pas toujours → l'IP ne change pas
    // (l'IP elle-même est rarement lisible). Opérateur / « 5G » encore affichés = mode avion PAS activé → ON renvoyé,
    // puis Centre de contrôle en dernier recours.
    await sleep(3500)
    let onOk = false
    for (let k = 0; k < 2 && !onOk; k++) {
      const st = await airplaneOnScreen(key, deviceId)
      onOk = st !== false
      if (!onOk && k === 0) { hooks?.log?.('   ⚠ mode avion pas activé à l’écran (réseau toujours affiché) → ON renvoyé'); await sendWithRetry(key, deviceId, { type: 'airplane', on: true }, 4); await sleep(4000) }
    }
    if (!onOk) {
      hooks?.log?.('   ⚠ mode avion toujours pas activé (raccourci iOS en panne ?) → Réglages')
      await sendWithRetry(key, deviceId, { type: 'airplane', on: false }, 2)
      if (await airplaneCycleBySettings(key, deviceId, hooks, holdMs)) return
      hooks?.log?.('   ⚠ Réglages sans résultat → Centre de contrôle')
      return airplaneResetByVision(key, deviceId, hooks, holdMs)
    }
    hooks?.log?.('   ✓ mode avion activé (vérifié à l’écran)')
    await sleep(Math.max(0, holdMs - 3500))
    // OFF OBLIGATOIRE : vu en direct, un « off » refusé (429 rate_limited) laissait l'iPhone en mode avion.
    if (!await sendWithRetry(key, deviceId, { type: 'airplane', on: false }, 6)) {
      await sleep(30000)
      if (!await sendWithRetry(key, deviceId, { type: 'airplane', on: false }, 3)) { hooks?.log?.('❌ Mode avion OFF refusé par iRemoTech : l’iPhone est peut-être resté en mode avion !'); return }
    }
    hooks?.log?.('✈️ Mode avion OFF, attente du réseau…')
    await sleep(8000)
    await allowShortcutPrompt(key, deviceId, hooks)
    // VÉRIFIÉ à l'écran : iRemoTech accepte l'ordre mais le raccourci iOS ne s'exécute pas toujours (vu en vrai :
    // iPhone resté en mode avion → publications en échec). En mode avion, la barre d'état n'affiche AUCUN texte
    // d'opérateur à gauche (seulement ✈) ; on renvoie OFF jusqu'à 3 fois tant que c'est le cas.
    for (let k = 0; k < 3; k++) {
      const st = await airplaneOnScreen(key, deviceId)
      if (st !== true) break
      hooks?.log?.(`   ⚠ toujours en mode avion (barre d’état vide) → OFF renvoyé (${k + 1}/3)`)
      await sendWithRetry(key, deviceId, { type: 'airplane', on: false }, 3)
      await sleep(9000)
      // 3 renvois sans réseau lu (vu le 30/11/2026 sur SEDRA7 : les posts suivants ont raté) : on attend encore le réseau
      // jusqu'à 1 minute avant de rouvrir Instagram, et on le dit clairement
      if (k === 2 && await airplaneOnScreen(key, deviceId) === true) {
        let back = false
        for (let w = 0; w < 6 && !back && !hooks?.shouldStop?.(); w++) { await sleep(10000); back = await airplaneOnScreen(key, deviceId) !== true }
        hooks?.log?.(back ? '   ✓ réseau revenu' : '   ❌ aucun réseau lu après 1 minute : l’iPhone est peut-être resté en mode avion (publication à risque)')
      }
    }
    // réseau mobile revenu ? (« No Service » / « SOS » dans la barre d'état) — jusqu'à ~40 s
    for (let k = 0; k < 8; k++) {
      const scr = await readScreenWords(key, deviceId)
      if (!scr || !scr.words.some(o => o.cy < scr.H * 0.035 && /^(no|sos|searching)$/i.test(o.text))) break
      if (k === 0) hooks?.log?.('   📶 « No Service » : on attend le retour du réseau…')
      await sleep(5000)
    }
    if (!before) { hooks?.log?.('   (IP non lisible par iRemoTech : rotation non vérifiable, on continue)'); return }
    for (let i = 0; i < 4; i++) {
      if (hooks?.shouldStop?.()) return
      const ip = await deviceIp(key, deviceId)
      if (ip) { hooks?.log?.(ip === before ? `   ⚠ même IP qu'avant (${ip}) : l'IP n'a pas changé` : `   nouvelle IP ✓ ${ip}`); return }
      await sleep(5000)
    }
    hooks?.log?.('   (IP pas encore lisible, on continue)')
    return
  }
  hooks?.log?.('✈️ Mode avion natif refusé → Réglages')
  if (await airplaneCycleBySettings(key, deviceId, hooks, holdMs)) return
  hooks?.log?.('   ⚠ Réglages sans résultat → Centre de contrôle')
  await airplaneResetByVision(key, deviceId, hooks, holdMs)
  await closeControlCenterIfShown(key, deviceId, hooks)
}

/** Texte avec accents / emojis / ß…, ou pas : l'action `text` d'iRemoTech ne tape QUE l'ASCII (vu en vrai : « vous êtes
 *  là ou pas ? 🙈 » → « vous tes l ou pas ? ») mais les retours à la ligne passent. Hors ASCII : presse-papiers de
 *  l'iPhone (`clipboard_set`) puis ⌘V (modificateur « gui » chez iRemoTech) → texte exact, lignes comprises. Pure. */
/** Page de partage encore affichée : titre « New reel » / « New post » en haut, ou bouton « Share » en bas à DROITE
 *  (le texte d'aide de la localisation, à gauche et plus haut, contient aussi le mot « share »). Pure. */
export function sharePageShown(words: { text: string; cx: number; cy: number }[], W: number, H: number): boolean {
  const title = words.some(o => /^new$/i.test(o.text) && o.cy < H * 0.08) && words.some(o => /^(reel|post)$/i.test(o.text) && o.cy < H * 0.08)
  return title || sharePageBody(words, W, H)
}
/** Page de partage reconnue à son CONTENU (bouton « Share » en bas à droite, lignes « Tag people / Add location /
 *  Audience / Save draft ») — pas à son titre « New reel », que la galerie porte aussi. Pure. */
export function sharePageBody(words: { text: string; cx: number; cy: number }[], W: number, H: number): boolean {
  const btn = words.some(o => /^(share|partager)$/i.test(o.text) && o.cy > H * 0.9 && o.cx > W * 0.5)
  // page défilée (titre hors écran) et « Share » blanc sur bleu souvent illisible : autres repères propres à la page
  const sameLine = (a: RegExp, b: RegExp) => words.some(o => a.test(o.text) && words.some(p => b.test(p.text) && Math.abs(p.cy - o.cy) < 12 && p.cx > o.cx))
  const rows = [sameLine(/^tag$/i, /^people$/i), sameLine(/^add$/i, /^location$/i), words.some(o => /^audience$/i.test(o.text)), sameLine(/^save$/i, /^draft$/i)].filter(Boolean).length
  return btn || rows >= 1
}
/** Centre de contrôle iOS resté ouvert (repli « mode avion » : vu le 26/11/2026 sur SEDRA7, son widget « Music » faisait
 *  croire à Apple Music et l'icône Instagram était cherchée dedans). Pure. */
export function controlCenterShown(words: { text: string }[]): boolean {
  const t = new Set(words.map(o => o.text.toLowerCase().replace(/[^a-z]/g, '')))
  const dnd = t.has('disturb') && t.has('not')
  return (t.has('controls') && t.has('camera')) || dnd || (t.has('focus') && t.has('controls')) || (t.has('screen') && t.has('mirroring')) || (t.has('focus') && t.has('mirroring'))
}
/** Ferme le Centre de contrôle s'il est à l'écran (balayage vers le haut, sinon accueil, sinon tap dans le vide en bas). */
export async function closeControlCenterIfShown(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  let scr = await readScreenWords(key, deviceId)
  if (!scr || !controlCenterShown(scr.words)) return false
  hooks?.log?.('   Centre de contrôle resté ouvert → fermé')
  const { W, H } = scr
  const tries: IrtAction[] = [
    { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(H * 0.99), x2: Math.round(W / 2), y2: Math.round(H * 0.3), duration_ms: 300 },
    { type: 'press', name: 'home' },
    { type: 'tap', x: Math.round(W / 2), y: Math.round(H * 0.975) },
  ]
  for (const a of tries) {
    await sendAction(key, deviceId, a); await sleep(1500)
    scr = await readScreenWords(key, deviceId)
    if (scr && !controlCenterShown(scr.words)) return true
  }
  return true
}
/** Pub de l'app « Edits: Video Editor » (Meta) affichée par-dessus l'éditeur Reel : renvoie le titre « Edits ». Pure. */
export function editsPromo<T extends { text: string; cy: number }>(words: T[]): T | null {
  const t = words.find(o => /^edits:?$/i.test(o.text))
  if (!t) return null
  const near = (re: RegExp, d: number) => words.some(o => o !== t && re.test(o.text) && Math.abs(o.cy - t.cy) < d)
  // titre « Edits: Video Editor » sur la même ligne, ou « Editor / maker » juste dessous (titre sur 2 lignes), ou le bouton
  // « Get » de l'App Store avec « Video / from Instagram » — jamais la feuille « Create » (Reel / Edits / Post / Story…)
  return near(/^(editor|video)$/i, 30) || near(/^(editor|maker)$/i, 150) || (near(/^get$/i, 400) && near(/^(video|from|instagram|instagr)$/i, 150)) ? t : null
}
/** Fenêtre affichée après Share, Reel pas encore parti : « Update on your original audio », ou sa variante « About Reels »
 *  (journal du 01/12/2026, LINAGER8 : bouton bleu « Share » de la feuille plus haut que d'habitude, jamais touché). Pure. */
export function originalAudioSheet(words: { text: string; cy?: number }[]): boolean {
  const has = (re: RegExp) => words.some(o => re.test(o.text))
  if (has(/^original$/i) && has(/^audio$/i) && has(/^(update|turn)$/i)) return true
  return aboutReelsSheet(words)
}
/** Feuille « About Reels » (titre « About » + « Reels » sur la même ligne). Pure. */
export function aboutReelsSheet(words: { text: string; cy?: number }[]): boolean {
  return words.some(a => /^about$/i.test(a.text) && words.some(r => /^reels?$/i.test(r.text) && (a.cy == null || r.cy == null || Math.abs(r.cy - a.cy) < 20)))
}
/** Bouton bleu « Share » DE la fenêtre « Update on your original audio » (vue en vrai : bouton plein à ~0,886 H, et
 *  dessous le lien « Turn off and share » à ~0,96 H, qu'il ne faut PAS taper — il coupe l'audio original et ne
 *  publiait pas : vu le 26/11/2026 sur SEDRA4/SEDRA5). « share » de la phrase d'explication ignoré (autres mots sur sa
 *  ligne). Pure. */
export function audioSheetShareWord<T extends { text: string; cx: number; cy: number }>(words: T[], H: number): T | null {
  const alone = (o: T) => !words.some(p => p !== o && Math.abs(p.cy - o.cy) < 14 && /[a-z]/i.test(p.text))
  return words.filter(o => /^share$/i.test(o.text) && o.cy > H * 0.8 && o.cy < H * 0.93 && alone(o)).sort((a, b) => a.cy - b.cy)[0] ?? null
}
export function needsPaste(text: string): boolean {
  return /[^\x00-\x7F]/.test(text)
}
export async function typeRich(key: string, deviceId: string, text: string): Promise<void> {
  if (!needsPaste(text)) { await sendAction(key, deviceId, { type: 'text', text }); return }
  const ok = await sendAction(key, deviceId, { type: 'clipboard_set', text })
  if (!ok) { await sendAction(key, deviceId, { type: 'text', text }); return } // repli : au moins l'ASCII
  await sleep(700)
  await sendAction(key, deviceId, { type: 'press', modifiers: ['gui'], key: 'v' })
}

/** Les alertes iOS (« Stop creating account »…) et l'écran des cookies ignorent un tap simple d'iRemoTech :
 *  deux taps rapprochés passent (vérifié en direct le 20/11/2026). */
async function doubleTap(key: string, deviceId: string, x: number, y: number): Promise<void> {
  await sendAction(key, deviceId, { type: 'tap', x, y })
  await sendAction(key, deviceId, { type: 'tap', x, y })
}

/** Popup iOS « Allow "iRemotech 1.4" to connect to "ifconfig.me"? » (raccourci iRemoTech qui lit l'IP, à autoriser
 *  une fois par iPhone) : elle bloque tous les taps → on tape « Allow » (double tap : alerte iOS). true si traitée. */
export async function allowShortcutPrompt(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  const scr = await readScreenWords(key, deviceId)
  if (!scr || !scr.words.some(o => /ifconfig|iremotech/i.test(o.text) && o.cy < scr.H * 0.45)) return false
  const allow = scr.words.find(o => /^allow$/i.test(o.text) && o.cx > scr.W * 0.5 && o.cy < scr.H * 0.5)
  hooks?.log?.('🔓 Popup « Allow iRemotech to connect to ifconfig.me » → Allow (une seule fois par iPhone)')
  await doubleTap(key, deviceId, allow ? allow.cx : Math.round(0.73 * scr.W), allow ? allow.cy : Math.round(0.35 * scr.H))
  await sleep(1500)
  return true
}

/** Feuille Instagram « Allow Instagram to access your camera and microphone » (bouton « Continue » seul). Pure. */
export function cameraSheet(words: { text: string; cy: number }[], H: number): boolean {
  const top = (re: RegExp) => words.some(o => re.test(o.text) && o.cy < H * 0.5)
  return top(/^camera$/i) && top(/^microphone$/i) && top(/^(allow|access)$/i) && !words.some(o => /^would$/i.test(o.text))
    && words.some(o => /^continue$/i.test(o.text) && o.cy > H * 0.7)
}

type W3 = { text: string; cx: number; cy: number }
const onLine = (words: W3[], o: W3, re: RegExp, tol = 14) => words.some(p => p !== o && re.test(p.text) && Math.abs(p.cy - o.cy) < tol)

/** Alerte iOS « "Instagram" Would Like to Access Your Photo Library » : point du bouton « Allow Full Access » (iOS 17
 *  et plus) / « Allow Access to All Photos » (avant) — jamais « Limit Access… / Select Photos… » ni « Don't Allow ».
 *  Reconnue à ses BOUTONS, pas à son titre : vu le 30/11/2026 sur 8 iPhones neufs, l'alerte était prise pour la feuille
 *  d'Instagram (« Continue » tapé en boucle, 126 posts en échec). Le mot « full » du texte de l'alerte ne compte pas
 *  (il faut « Access » sur sa ligne) et on prend la ligne juste AU-DESSUS de « Don't Allow ». La page « Photos » des
 *  Réglages iOS (« Full Access » sans « Don't Allow » ni « Would ») n'est pas une alerte. Pure. */
export function photoAlertTarget(words: W3[], W: number): { x: number; y: number } | null {
  const full = words.filter(o => /^full$/i.test(o.text) && onLine(words, o, /^access[.…]*$/i))
  const all = words.filter(o => /^all$/i.test(o.text) && onLine(words, o, /^photos[.…]*$/i) && onLine(words, o, /^(allow|access)$/i))
  let rows = full.length ? full : all
  if (!rows.length) return null
  const dont = words.filter(o => /^don['’]?t$/i.test(o.text) && onLine(words, o, /^allow$/i))
  // un AUTRE bouton de l'alerte doit être lu (« Don't Allow », « Limit Access… », « Select Photos… ») ; à défaut, le titre
  // (« Would ») et le bouton entier « Allow Full Access » — jamais un simple « full access » dans un texte
  const strong = dont.length > 0 || words.some(o => /^limit$/i.test(o.text) && onLine(words, o, /^access/i)) || words.some(o => /^select$/i.test(o.text) && onLine(words, o, /^photos/i))
  if (!strong) {
    // (« Cancel » : fenêtre de confirmation des Réglages iOS quand on y coche « Full Access »)
    if (!words.some(o => /^(would|cancel)$/i.test(o.text))) return null
    rows = rows.filter(o => onLine(words, o, /^allow$/i))
    if (!rows.length) return null
  }
  const below = dont.length ? Math.max(...dont.map(o => o.cy)) : Infinity
  const row = rows.filter(o => o.cy < below - 10).sort((a, b) => b.cy - a.cy)[0] ?? [...rows].sort((a, b) => b.cy - a.cy)[0]
  return { x: Math.round(W / 2), y: Math.round(row.cy) }
}

export type IosAlert = { kind: 'photos' | 'allow' | 'deny'; x: number; y: number; what: string }
/** Alerte de permission iOS à l'écran (elle bloque TOUS les taps, donc elle se traite avant tout le reste) :
 *  photos → accès complet ; caméra / micro (« Would Like to Access the Camera ») → bouton de droite (« Allow » / « OK ») ;
 *  toute autre demande (notifications, contacts, localisation, suivi…) → « Don't Allow ». Le sujet se lit dans le TITRE
 *  (les lignes autour de « Would ») : le texte d'explication de la caméra parle de « photos » et celui des photos de
 *  « camera roll ». Pure. */
export function iosAlertStep(words: W3[], W: number, H: number): IosAlert | null {
  const ph = photoAlertTarget(words, W)
  if (ph) return { kind: 'photos', ...ph, what: 'accès aux photos' }
  const would = words.find(o => /^would$/i.test(o.text) && o.cy > H * 0.1)
  if (!would || !words.some(o => /^like$/i.test(o.text))) return null
  const title = words.filter(o => o.cy > would.cy - 8 && o.cy < would.cy + 0.07 * H)
  const cam = title.some(o => /^(camera|microphone)[.,]?$/i.test(o.text))
  // le bouton « Don't Allow » doit être LU sous le titre (une légende « I would like… » n'est pas une alerte) : sans
  // lui, rien n'est tapé — la relecture suivante l'aura
  const dont = words.filter(o => /^don['’]?t$/i.test(o.text) && o.cy > would.cy && o.cy < would.cy + 0.5 * H && onLine(words, o, /^allow$/i)).sort((a, b) => a.cy - b.cy)[0]
  if (!dont) return null
  // « Would like to paste from … » : c'est NOTRE collage (légende avec accents / emojis) → « Allow Paste »
  // bouton de DROITE d'une alerte à deux boutons côte à côte (« OK » / « Allow ») : nettement à droite de « Don't Allow »
  // (dans une alerte à boutons empilés, le « Allow » de « Don't Allow » est au centre : jamais pris pour lui)
  const right = words.filter(o => /^(allow|ok)$/i.test(o.text) && o.cx > W * 0.6 && o.cx > dont.cx + 0.2 * W && Math.abs(o.cy - dont.cy) < 14).sort((a, b) => b.cx - a.cx)[0]
  const yes = (what: string): IosAlert => ({ kind: 'allow', x: right ? Math.round(right.cx) : Math.round(0.72 * W), y: Math.round(right ? right.cy : dont.cy), what })
  // « Would like to paste from … » : c'est NOTRE collage (légende avec accents / emojis) → « Allow Paste »
  if (onLine(words, dont, /^paste$/i)) return yes('coller')
  if (cam) return yes('caméra / micro')
  // PHOTOS : alerte à deux boutons (« Would Like to Add to your Photos » → OK) ; alerte à trois boutons dont « Allow
  // Full Access » n'est pas lu → rien ici (jamais « Don't Allow »), la relecture agrandie s'en charge
  if (title.some(o => /^(photos?|library)[.,]?$/i.test(o.text))) return right ? yes('ajout aux photos') : null
  return { kind: 'deny', x: Math.round(dont.cx + 25), y: Math.round(dont.cy), what: 'autre permission' }
}

/** Titre d'une alerte iOS d'accès aux PHOTOS lu (« … Would Like to Access Your Photo Library ») — ses boutons, en petit
 *  texte bleu, ne sont pas toujours lus sur l'écran entier : l'appelant relit alors le bas de l'écran en plus gros. Pure. */
export function photoAlertTitle(words: W3[], H: number): boolean {
  const would = words.find(o => /^would$/i.test(o.text) && o.cy > H * 0.1)
  if (!would) return false
  const title = words.filter(o => o.cy > would.cy - 8 && o.cy < would.cy + 0.07 * H)
  return title.some(o => /^(photos?|library)[.,]?$/i.test(o.text)) && !title.some(o => /^(camera|microphone)[.,]?$/i.test(o.text))
}
/** Relecture AGRANDIE d'une bande de l'écran (texte clair et texte sombre) : boutons d'alerte, « Continue » blanc sur bleu. */
async function zoomWords(shot: string, cropY: [number, number]): Promise<OcrWord[]> {
  const out: OcrWord[] = []
  for (const invert of [false, true]) out.push(...await ocrWords(shot, undefined, { threshold: null, invert, scale: 3.5, psms: ['11'], cropY }))
  return out
}

/** Feuille d'Instagram « Allow Instagram to access your photos and videos » (bouton bleu « Continue »), SANS alerte iOS
 *  par-dessus. Pure. */
export function photoExplainer(words: W3[], W: number, H: number): boolean { return explainerLevel(words, W, H) > 0 }
/** 0 = pas la feuille ; 1 = titre lu en partie (on ne tape que si le bouton « Continue » est LU) ; 2 = titre entier
 *  (« Allow », « Instagram », « access », « photos », « videos » : le bouton peut être visé à sa position). Jamais sur
 *  la page de partage : une légende peut contenir ces mots, et son bouton bleu est « Share ». Pure. */
export function explainerLevel(words: W3[], W: number, H: number): 0 | 1 | 2 {
  if (iosAlertStep(words, W, H) || words.some(o => /^(would|please)$/i.test(o.text)) || sharePageBody(words, W, H)) return 0
  const mid = (re: RegExp) => words.some(o => re.test(o.text) && o.cy >= 0.3 * H && o.cy <= 0.5 * H)
  const acc = mid(/^access$/i), ph = mid(/^photos[.,]?$/i), vid = mid(/^videos[.,]?$/i), al = mid(/^allow$/i), ig = mid(/^instagram$/i)
  if (!acc || !(ph || vid) || !(al || ig)) return 0
  return ph && vid && al && ig ? 2 : 1
}
/** Accès aux photos REFUSÉ auparavant : « Please allow access to your photos » + lien « Enable library access » (il ouvre
 *  les Réglages iOS d'Instagram). Renvoie le point du lien. Pure. */
export function photoDeniedLink(words: W3[], W: number, H: number): { x: number; y: number } | null {
  if (sharePageBody(words, W, H)) return null   // jamais sur la page de partage (une légende peut contenir ces mots)
  const has = (re: RegExp, a = 0, b = 1) => words.some(o => re.test(o.text) && o.cy >= a * H && o.cy <= b * H)
  const link = words.filter(o => /^(enable|library)$/i.test(o.text) && o.cy > H * 0.25 && onLine(words, o, /^(enable|library|access)$/i)).sort((a, b) => b.cy - a.cy)[0]
  // lien lu en entier, ou (lecture partielle) le message « Please … photos » au milieu de l'écran avec un bout du lien
  if (!link && !(has(/^please$/i, 0.2, 0.75) && has(/^photos\.?$/i, 0.2, 0.75) && has(/^(enable|library)$/i, 0.3, 0.85))) return null
  const row = link ? words.filter(o => Math.abs(o.cy - link.cy) < 14 && /^(enable|library|access)$/i.test(o.text)) : []
  return { x: row.length ? Math.round(row.reduce((n, o) => n + o.cx, 0) / row.length) : Math.round(W / 2), y: link ? Math.round(link.cy) : Math.round(0.615 * H) }
}
/** Une demande d'accès (alerte iOS, feuille « Continue », accès refusé) est à l'écran : à traiter avant tout tap. Pure. */
export function photoPromptShown(words: W3[], W: number, H: number): boolean {
  return !!iosAlertStep(words, W, H) || photoExplainer(words, W, H) || !!photoDeniedLink(words, W, H) || cameraSheet(words, H)
}

// Dernière alerte « accès aux photos » ACCORDÉE, par iPhone : l'appelant rouvre alors la galerie proprement (le 2e tap
// d'un double tap peut être tombé sur la galerie, sous l'alerte).
const PHOTO_GRANTED_AT = new Map<string, number>()
export const photoJustGranted = (deviceId: string, withinMs = 90_000) => Date.now() - (PHOTO_GRANTED_AT.get(deviceId) ?? 0) < withinMs

/** Pour PUBLIER, Instagram doit voir la galerie. Ordre : 1) alertes iOS (elles bloquent tout) — photos → « Allow Full
 *  Access » / « Allow Access to All Photos », caméra / micro → Allow, le reste → Don't Allow ; 2) écrans d'Instagram —
 *  accès refusé auparavant (lien → Réglages iOS), feuilles « Continue ». Chaque tap est VÉRIFIÉ à la relecture et la
 *  façon de taper change si l'alerte est toujours là (tap simple, double tap, double tap fait sur l'iPhone).
 *  (À l'inverse de l'inscription, où l'on refuse.) Sans effet si rien n'est demandé. true = Instagram a été relancé
 *  (passage par les Réglages iOS) : l'appelant rouvre le créateur. */
export async function grantPhotoAccessIfAsked(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  let relaunched = false
  const tries = { photos: 0, allow: 0, deny: 0, explain: 0 }
  let photoAlertSeen = false
  for (let k = 0; k < 9; k++) {
    if (hooks?.shouldStop?.()) return relaunched
    const scr = await readScreenWords(key, deviceId)
    if (!scr) return relaunched
    const has = (re: RegExp, a = 0, b = 1) => scr.words.some(o => re.test(o.text) && o.cy >= a * scr.H && o.cy <= b * scr.H)
    // 1. ALERTE iOS (modale) : traitée en premier, quel que soit l'écran dessous
    let al = iosAlertStep(scr.words, scr.W, scr.H)
    // boutons de l'alerte « photos » pas lus sur l'écran entier (titre seul, ou feuille d'Instagram dessous qui se lit à
    // sa place) → bas de l'écran relu en plus gros avant de décider
    let zoom: OcrWord[] | null = null
    if (!al && (photoAlertTitle(scr.words, scr.H) || photoExplainer(scr.words, scr.W, scr.H))) {
      zoom = await zoomWords(scr.shot, [0.55, 1])
      const ph = photoAlertTarget([...scr.words, ...zoom], scr.W)
      if (ph) al = { kind: 'photos', ...ph, what: 'accès aux photos' }
      else if (photoAlertTitle(scr.words, scr.H)) {
        if (tries.photos++ >= 2) { hooks?.log?.('❌ alerte iOS « accès aux photos » : boutons illisibles → rien n’est tapé à l’aveugle'); return relaunched }
        await sleep(1500); continue
      }
    }
    if (al) {
      const n = tries[al.kind]++
      if (n >= 4) {
        hooks?.log?.(`❌ alerte iOS « ${al.what} » toujours à l’écran après 4 essais (lu : ${scr.words.map(o => o.text).filter(t => /[a-z]{3,}/i.test(t)).slice(0, 18).join(', ')})`)
        return relaunched
      }
      if (al.kind === 'photos') { photoAlertSeen = true; hooks?.log?.(n ? `   alerte toujours là → nouvel essai (${n + 1}/4, autre façon de taper)` : '🖼 Alerte iOS → « Allow Full Access » (toutes les photos)') }
      else hooks?.log?.(n ? `   alerte toujours là → nouvel essai (${n + 1}/4)` : `🔔 Alerte iOS (${al.kind === 'allow' ? `${al.what} → Allow` : 'permission → Don’t Allow'})`)
      // tap simple d'abord (aucun tap perdu sur l'écran du dessous), puis double tap, puis double tap fait sur l'iPhone
      if (n === 0) await sendAction(key, deviceId, { type: 'tap', x: al.x, y: al.y })
      else if (n === 2) await sendAction(key, deviceId, { type: 'double_tap', x: al.x, y: al.y, gap_ms: 140 })
      else await doubleTap(key, deviceId, al.x, al.y + (n === 3 ? 4 : 0))
      await sleep(2500); continue
    }
    if (photoAlertSeen) { photoAlertSeen = false; PHOTO_GRANTED_AT.set(deviceId, Date.now()); hooks?.log?.('   ✓ accès aux photos accordé') }
    // alerte iOS « iMessage / FaceTime » (vue le 26/11/2026 sur SEDRA3 : bloquait la liste des comptes, et l'IA ne
    // pouvait pas taper « Don't Use », illisible) → refusée (« Don't Use / Not Now / Cancel »)
    if (has(/^imessage$/i) && has(/^facetime$/i)) {
      const b = scr.words.find(o => /^(don['’]?t|not|cancel|later)$/i.test(o.text) && o.cy > scr.H * 0.4)
      hooks?.log?.('   alerte iOS « iMessage / FaceTime » → refusée')
      await doubleTap(key, deviceId, b ? b.cx + 15 : Math.round(scr.W * 0.305), b ? b.cy : Math.round(0.6 * scr.H))
      await sleep(1800); continue
    }
    // 2. Accès refusé auparavant : « Please allow access to your photos » + lien « Enable library access » → Réglages iOS
    // (Instagram › Photos › All Photos / Full Access) → retour à Instagram (iOS le relance : l'appelant rouvre le créateur).
    const denied = photoDeniedLink(scr.words, scr.W, scr.H)
    if (denied) {
      if (relaunched) return relaunched   // déjà passé par les Réglages : pas de boucle
      hooks?.log?.('🖼 Instagram n’a pas accès aux photos → Réglages iOS › Photos › Accès complet')
      await sendAction(key, deviceId, { type: 'tap', x: denied.x, y: denied.y })
      await sleep(3000)
      if (await settingsGrantAllPhotos(key, deviceId, hooks)) { relaunched = true; PHOTO_GRANTED_AT.set(deviceId, Date.now()); await sleep(6000) }
      else return relaunched
      continue
    }
    // Accès caméra / micro REFUSÉ auparavant : « Allow Instagram to access your camera and microphone » + « Open settings »
    // (vu le 26/11/2026, caméra Story bloquée) → Réglages iOS › Instagram › Camera + Microphone activés → retour Instagram
    if (has(/^camera$/i) && has(/^microphone$/i) && scr.words.some(o => /^open$/i.test(o.text) && scr.words.some(p => /^settings$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12))) {
      hooks?.log?.('📷 Instagram n’a pas accès à la caméra / au micro → Réglages iOS › Camera + Microphone')
      const o = scr.words.find(w => /^open$/i.test(w.text))!
      await sendAction(key, deviceId, { type: 'tap', x: o.cx + 20, y: o.cy })
      await sleep(3000)
      if (await settingsGrantCameraMic(key, deviceId, hooks)) { relaunched = true; await sleep(5000) }
      continue
    }
    if (cameraSheet(scr.words, scr.H)) {
      if (tries.explain++ >= 3) return relaunched
      hooks?.log?.('📷 « Allow Instagram to access your camera and microphone » → Continue')
      const c = scr.words.find(o => /^continue$/i.test(o.text) && o.cy > 0.7 * scr.H)
      await sendAction(key, deviceId, { type: 'tap', x: c ? c.cx : Math.round(scr.W / 2), y: c ? c.cy : Math.round(0.93 * scr.H) })
      await sleep(2500); continue // puis alertes iOS caméra / micro → Allow (règle plus haut)
    }
    const lvl = explainerLevel(scr.words, scr.W, scr.H)
    if (lvl) {
      const n = tries.explain++
      if (n >= 3) { hooks?.log?.('   ⚠ feuille « accès aux photos » : « Continue » sans effet'); return relaunched }
      const c = [...scr.words, ...(zoom ?? [])].find(o => /^continue$/i.test(o.text) && o.cy > 0.7 * scr.H)
      // titre lu en partie seulement : on ne tape que si « Continue » est LU (jamais un bouton bleu ou une position à
      // l'aveugle — sur un autre écran, le bouton bleu du bas pourrait être « Share »)
      if (!c && lvl < 2) return relaunched
      hooks?.log?.('🖼 Accès aux photos demandé → Continue')
      // vu en vrai : le tap « Continue » répété 4 fois sans effet → dès le 2e essai, le gros bouton bleu repéré à sa
      // couleur — CENTRÉ seulement (« Continue » est large et centré ; « Share » / « Next » sont à droite)
      const b0 = !c && n > 0 ? await findBlueButton(scr.shot, 0.7, 1).catch(() => null) : null
      const blue = b0 && Math.abs(b0.cx - scr.W / 2) < scr.W * 0.2 ? b0 : null
      await sendAction(key, deviceId, { type: 'tap', x: c ? c.cx : blue ? blue.cx : Math.round(scr.W / 2), y: c ? c.cy : blue ? blue.cy : Math.round((n % 2 ? 0.9 : 0.94) * scr.H) })
      await sleep(2500); continue
    }
    return relaunched
  }
  return relaunched
}

/** Réglages iOS › Instagram : interrupteurs « Camera » et « Microphone » activés (vert), puis retour à Instagram par
 *  « ◀ Instagram » de la barre d'état. true = au moins la page reconnue et les deux interrupteurs verts. */
async function settingsGrantCameraMic(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  for (let k = 0; k < 3; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (!scr) return false
    const { words, W, H } = scr
    const rows = ['camera', 'microphone'].map(n => words.find(o => o.text.toLowerCase() === n && o.cx < W * 0.5 && o.cy > H * 0.1))
    if (!rows.some(Boolean)) { await sleep(1500); continue }
    let allOn = true
    for (const row of rows) {
      if (!row) continue
      const on = await rowToggleOn(scr.shot, W, row.cy)
      if (!on) { allOn = false; await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.86 * W), y: row.cy }); await sleep(1200) }
    }
    if (allOn) {
      hooks?.log?.('   ✓ Camera + Microphone activés pour Instagram')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.075 * W), y: Math.round(0.016 * H) }) // « ◀ Instagram »
      await sleep(2500)
      return true
    }
  }
  hooks?.log?.('   ⚠ interrupteurs Camera / Microphone non confirmés')
  if (!await openAppChecked(key, deviceId, 'instagram_camera', hooks) && openAppBroken(deviceId)) { await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1500); await tapInstagramIcon(key, deviceId, hooks) }
  await sleep(3000)
  return false
}

/** Réglages iOS › Instagram : ligne « Photos » → « All Photos » (iOS 17) / « Full Access » (iOS 18) → retour à
 *  Instagram par le lien « ◀ Instagram » de la barre d'état. true = accès complet coché (Instagram redémarre). */
async function settingsGrantAllPhotos(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  for (let k = 0; k < 4; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (!scr) return false
    const { words, W, H } = scr
    const choice = words.find(o => /^full$/i.test(o.text) && words.some(p => /^access$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12))
      ?? words.find(o => /^all$/i.test(o.text) && words.some(p => /^photos$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12 && p.cx > o.cx))
    if (choice) {
      hooks?.log?.('   ✓ « All Photos » / « Full Access » coché')
      await sendAction(key, deviceId, { type: 'tap', x: choice.cx, y: choice.cy })
      await sleep(1800)
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.075 * W), y: Math.round(0.016 * H) }) // « ◀ Instagram »
      return true
    }
    // page Instagram des Réglages : ligne « Photos » (valeur « None » / « Limited » à droite)
    const row = words.find(o => /^photos$/i.test(o.text) && o.cx < W * 0.5 && o.cy > H * 0.1)
    if (row) { await sendAction(key, deviceId, { type: 'tap', x: row.cx, y: row.cy }); await sleep(2200); continue }
    await sleep(1500)
  }
  hooks?.log?.('   ⚠ Réglages Photos non reconnus')
  return false
}

/** Fenêtres « première fois » d'Instagram avec un seul bouton OK (« Share more », « Find your vibe », « Sharing posts »,
 *  « Video posts are now shared as reels »…) : renvoie le point à taper, ou null. Jamais une alerte de permission. Pure. */
export function firstTimeOkTap(words: { text: string; cx: number; cy: number }[], W: number, H: number): { x: number; y: number } | null {
  const t = (o: { text: string }) => o.text.replace(/[^\p{L}]/gu, '')
  if (words.some(o => /^(would|allow|dontallow|notifications|contacts|location|track)$/i.test(t(o)))) return null
  const ok = words.find(o => /^ok[.!]?$/i.test(o.text.trim()) && o.cx > W * 0.3 && o.cx < W * 0.7 && o.cy > H * 0.3 && o.cy < H * 0.95)
  return ok ? { x: ok.cx, y: ok.cy } : null
}

/** Action renvoyée jusqu'à acceptation (attente croissante : la limite de débit iRemoTech demande ~20 s). */
async function sendWithRetry(key: string, deviceId: string, action: IrtAction, tries: number, onRetry?: (n: number) => void): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (await sendAction(key, deviceId, action)) return true
    if (deviceStopped(deviceId)) return false   // lancement arrêté : pas d'attente inutile
    if (i < tries - 1) { onRetry?.(i + 1); await sleep(Math.min(20000, 4000 * (i + 1))) }
  }
  return false
}

async function airplaneResetByVision(key: string, deviceId: string, hooks?: VisionHooks, holdMs = 8000): Promise<void> {
  // Écran connu d'abord.
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(1000)
  const shot = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot ? await imgSize(shot) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('⚠ écran illisible → mode avion sauté'); return }
  const tapIcon = () => sendAction(key, deviceId, { type: 'tap', x: Math.round(AIRPLANE_ICON.x * W), y: Math.round(AIRPLANE_ICON.y * H) })
  // 1. Ouvrir le Centre de contrôle (swipe du TOUT EN BAS vers le haut, franc et LENT).
  //    Retry : parfois le geste ne « prend » pas depuis le bord → on vérifie que l'accueil
  //    (icônes Instagram/Edits) a bien disparu, sinon on rebalaie.
  for (let attempt = 0; attempt < 3; attempt++) {
    if (hooks?.shouldStop?.()) return
    hooks?.log?.(attempt === 0 ? '✈️ Ouverture du Centre de contrôle (swipe bas→haut)…' : `✈️ CC pas ouvert → nouvel essai (${attempt + 1}/3)…`)
    // Départ collé au bord bas, remontée longue, geste lent (iOS reconnaît mieux le tirage du bord).
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W * 0.5), y1: Math.round(H) - 1, x2: Math.round(W * 0.5), y2: Math.round(H * 0.15), duration_ms: 950 })
    await sleep(1700)
    // Vérif : si on lit encore une icône d'accueil connue → le CC ne s'est pas ouvert.
    const chk = await snapRetry(key, deviceId)
    if (!chk) break // pas de snapshot : on tente la suite quand même
    const w1 = await ocrWords(chk, undefined, { threshold: null, scale: 2, psms: ['11'] })
    const homeStill = w1.some(o => isInstagramText(o.text) || /edits|r[ée]glages|settings|app\s?store/i.test(o.text))
    if (!homeStill) break // accueil disparu → CC ouvert (ou autre écran) → on continue
    await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(800) // reset avant re-essai
  }
  // 2. Activer l'avion.
  hooks?.log?.('✈️ Mode avion ON…')
  await tapIcon()
  await sleep(holdMs) // 8 s en avion → l'IP tourne
  // 3. Désactiver l'avion (2e tap sur la même icône).
  hooks?.log?.('✈️ Mode avion OFF…')
  await tapIcon()
  await sleep(2000)
  // 4. Fermer le Centre de contrôle.
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(2500)
  // 5. Laisser le réseau revenir (vérif snapshot).
  for (let i = 0; i < 6; i++) {
    if (hooks?.shouldStop?.()) return
    const s = await snapRetry(key, deviceId)
    if (s) { hooks?.log?.('   réseau rétabli ✓'); return }
    await sleep(3000)
  }
  hooks?.log?.('   (réseau pas encore confirmé, on continue)')
}

// Brique réutilisable : cherche à l'écran un bouton dont le TEXTE matche l'un des
// motifs (ex. /reel/i, /next|suivant/i, /share|partager/i) et tape dessus.
// Réessaie plusieurs fois (l'écran met parfois du temps à charger). true si tapé.
// Vrai si un texte matchant est présent à l'écran (SANS taper) — pour vérifier qu'on
// est sur le bon écran avant d'agir.
type TextPattern = RegExp | ((t: string) => boolean)
const matchText = (p: TextPattern, t: string) => typeof p === 'function' ? p(t) : p.test(t)
async function hasText(key: string, deviceId: string, patterns: TextPattern[], hooks?: VisionHooks, opts?: { cropY?: [number, number]; tries?: number }): Promise<boolean> {
  const tries = opts?.tries ?? 3
  for (let i = 0; i < tries; i++) {
    if (hooks?.shouldStop?.()) return false
    const shot = await snapRetry(key, deviceId)
    if (shot) {
      const wa = await ocrWords(shot, undefined, { threshold: null, scale: 2, psms: ['11'], cropY: opts?.cropY })
      const wb = await ocrWords(shot, undefined, { threshold: null, invert: true, scale: 2, psms: ['11'], cropY: opts?.cropY })
      if (withJoined([...wa, ...wb]).some(o => patterns.some(p => matchText(p, o.text)))) return true
    }
    await sleep(700)
  }
  return false
}

export async function findTapText(
  key: string, deviceId: string, patterns: RegExp[], hooks?: VisionHooks,
  opts?: { tries?: number; label?: string; minY?: number; maxY?: number; minX?: number; maxX?: number; cropY?: [number, number] },
): Promise<boolean> {
  const tries = opts?.tries ?? 5
  const label = opts?.label ?? patterns.map(p => p.source).join('|')
  for (let i = 0; i < tries; i++) {
    if (hooks?.shouldStop?.()) return false
    const shot = await snapRetry(key, deviceId)
    if (!shot) { await sleep(600); continue }
    const { w: W, h: H } = await imgSize(shot)
    if (!W || !H) { await sleep(500); continue }
    // Lecture RECADRÉE sur la zone du bouton (cropY) → texte plus gros, sans le bruit
    // des vignettes ; en DOUBLE POLARITÉ (normale + inversée) → texte de n'importe
    // quelle couleur tant qu'il contraste (ex. « Next » blanc sur bouton bleu).
    const crop = opts?.cropY
    const sc = crop ? 3.5 : 2
    const wa = await ocrWords(shot, undefined, { threshold: null, scale: sc, psms: ['11'], cropY: crop })
    const wb = await ocrWords(shot, undefined, { threshold: null, invert: true, scale: sc, psms: ['11'], cropY: crop })
    const words = [...wa, ...wb]
    const minY = (opts?.minY ?? 0) * H, maxY = (opts?.maxY ?? 1) * H
    const minX = (opts?.minX ?? 0) * W, maxX = (opts?.maxX ?? 1) * W
    const hit = words.find(o => o.cy >= minY && o.cy <= maxY && o.cx >= minX && o.cx <= maxX && patterns.some(p => p.test(o.text)))
    if (hit) {
      hooks?.log?.(`🎯 « ${hit.text} » trouvé → tap (${hit.cx}, ${hit.cy})`)
      await sendAction(key, deviceId, { type: 'tap', x: hit.cx, y: hit.cy })
      return true
    }
    if (i === 0) hooks?.log?.(`🔎 recherche « ${label} »… (lu : ${words.map(w => w.text).filter(Boolean).slice(0, 12).join(', ') || 'rien'})`)
    await sleep(800)
  }
  hooks?.log?.(`   « ${label} » non lu à l’écran`)
  return false
}

// Comme findTapText mais NE TAPE PAS : renvoie la position (px) du 1er mot trouvé dans
// la zone, ou null. Utile quand on veut taper soi-même (double-tap, ré-essais avec vérif).
async function findWordPoint(
  key: string, deviceId: string, patterns: RegExp[], hooks?: VisionHooks,
  opts?: { tries?: number; minY?: number; maxY?: number; minX?: number; maxX?: number; cropY?: [number, number] },
): Promise<{ x: number; y: number } | null> {
  const tries = opts?.tries ?? 2
  for (let i = 0; i < tries; i++) {
    if (hooks?.shouldStop?.()) return null
    const shot = await snapRetry(key, deviceId)
    if (!shot) { await sleep(500); continue }
    const { w: W, h: H } = await imgSize(shot)
    if (!W || !H) { await sleep(400); continue }
    const crop = opts?.cropY
    const sc = crop ? 3.5 : 2
    const wa = await ocrWords(shot, undefined, { threshold: null, scale: sc, psms: ['11'], cropY: crop })
    const wb = await ocrWords(shot, undefined, { threshold: null, invert: true, scale: sc, psms: ['11'], cropY: crop })
    const words = [...wa, ...wb]
    const minY = (opts?.minY ?? 0) * H, maxY = (opts?.maxY ?? 1) * H
    const minX = (opts?.minX ?? 0) * W, maxX = (opts?.maxX ?? 1) * W
    const hit = words.find(o => o.cy >= minY && o.cy <= maxY && o.cx >= minX && o.cx <= maxX && patterns.some(p => p.test(o.text)))
    if (hit) return { x: hit.cx, y: hit.cy }
    await sleep(600)
  }
  return null
}

// Ferme les popups Instagram fréquents qui bloquent le flux (« Not now », « OK »,
// « Skip », notifications, « Add to your story »…). Balayage léger, sans échec.
/** Feuilles d'info d'Instagram (« Introducing story-to-story sharing », « New: … ») avec un bouton OK → OK.
 *  true si une feuille a été fermée. */
/** Interrupteur iOS ACTIF = piste verte visible à gauche du rond blanc. Pure. */
export const iosToggleOn = ([r, g, b]: [number, number, number]) => g > 170 && r < 140 && b < 160

/** Secours : page Clavier par Spotlight (« Keyboard » → résultat Réglages « Keyboards · General » en haut de la liste),
 *  puis haut de page et un demi-écran plus bas (section « All Keyboards »). true = page ouverte. */
async function keyboardSettingsBySpotlight(key: string, deviceId: string, W: number, H: number, hooks?: VisionHooks): Promise<boolean> {
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(1200)
  await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(0.42 * H), x2: Math.round(W / 2), y2: Math.round(0.72 * H), duration_ms: 350 })
  await sleep(1800)
  // Spotlight garde la recherche précédente → bouton ⊗ du champ (en bas à droite) avant de taper
  let scr = await readScreenWords(key, deviceId)
  if (scr?.words.some(o => o.cy > H * 0.93 && /[a-z]{3,}/i.test(o.text))) { await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.904 * W), y: Math.round(0.96 * H) }); await sleep(800) }
  await sendAction(key, deviceId, { type: 'text', text: 'Keyboard' })
  await sleep(2500)
  scr = await readScreenWords(key, deviceId)
  const hit = scr?.words.find(o => /^keyboards$/i.test(o.text) && o.cy < H * 0.3)
  if (!hit || !scr?.words.some(o => /^general$/i.test(o.text) && o.cy < H * 0.3)) { hooks?.log?.('   ⚠ réglage « Keyboards » introuvable (Réglages et Spotlight)'); await sendAction(key, deviceId, { type: 'press', name: 'home' }); return false }
  await sendAction(key, deviceId, { type: 'tap', x: hit.cx, y: hit.cy })
  await sleep(2800)
  const swipeV = (y1: number, y2: number) => sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(y1 * H), x2: Math.round(W / 2), y2: Math.round(y2 * H), duration_ms: 350 })
  for (let i = 0; i < 2; i++) { await swipeV(0.3, 0.85); await sleep(700) }
  await swipeV(0.75, 0.4); await sleep(1200)
  return true
}

/** Page Clavier des Réglages avec ses DEUX lignes « Auto-Capitalization » et « Auto-Correction » à l'écran. Les deux
 *  sont exigées : le résultat de recherche « Auto-Correction » (General → Keyboard) n'a qu'une ligne et pas
 *  d'interrupteur — le prendre pour la page aurait fait croire à une correction « déjà coupée ». Pure. */
export function keyboardTogglesShown(words: { text: string; cx: number; cy: number }[], W: number, H: number): boolean {
  const row = (re: RegExp) => words.some(o => re.test(o.text) && o.cx < W * 0.6 && o.cy > H * 0.1 && o.cy < H * 0.95)
  return row(KB_CORRECTION) && row(KB_CAPITALIZATION)
}
// « Auto- » souvent caché par le bouton AssistiveTouch posé sur le bord gauche : lu « -Capitalization » sur KENZAFR1
// (01/12/2026) — la page était bien ouverte mais pas reconnue
const KB_CORRECTION = /^(auto)?-?correction$/i
const KB_CAPITALIZATION = /^(auto)?-?capitali[sz]ation$/i
/** Page d'accueil des Réglages (titre « Settings » en haut, ou champ « Search » en bas avec « Airplane Mode »). Pure. */
export function settingsRootShown(words: { text: string; cy: number }[], H: number): boolean {
  return words.some(o => /^settings$/i.test(o.text) && o.cy < H * 0.2)
    || (settingsSearchField(words, H) && words.some(o => /^airplane$/i.test(o.text)))
}
/** Champ « Search » des Réglages en bas de l'écran (accueil des Réglages, ou leur page de recherche — rouverte telle
 *  quelle, vu sur KENZAFR1 le 01/12/2026 ; lu « Search » ou « |Search » avec le curseur). Pure. */
export function settingsSearchField(words: { text: string; cy: number }[], H: number): boolean {
  return words.some(o => o.cy > H * 0.85 && o.text.replace(/[^a-z]/gi, '').toLowerCase() === 'search')
    // page de recherche rouverte : « Suggestions » / « Recents » en haut, ou « No Results for … » (libellé du champ grisé, souvent pas lu)
    || words.some(o => /^(suggestions|recents)$/i.test(o.text) && o.cy < H * 0.25)
    || (words.some(o => /^no$/i.test(o.text)) && words.some(o => /^results$/i.test(o.text)))
}
/** Texte déjà tapé dans le champ de recherche (pas le libellé « Search », pas l'icône micro) → à effacer par le ⊗. Pure. */
export function settingsSearchHasText(words: { text: string; cx: number; cy: number }[], W: number, H: number): boolean {
  return words.some(o => o.cy > H * 0.88 && o.cx < W * 0.72 && o.text.replace(/[^a-z]/gi, '').length >= 3 && o.text.replace(/[^a-z]/gi, '').toLowerCase() !== 'search')
}

/** Coupe la CORRECTION AUTOMATIQUE du clavier iOS (Réglages › Général › Clavier) : sinon le clavier anglais remplace
 *  les mots français au moment de valider (« Clique ici » → « Clique I I » sur un sticker lien, le 21/11/2026).
 *  Accès (testé en vrai le 01/12/2026 sur KENZAFR4) : Réglages ouverts directement (`open_app` `ios_settings`), qui
 *  rouvrent la DERNIÈRE page vue — souvent déjà la page Clavier ; sinon retour à l'accueil des Réglages, leur champ
 *  « Search » en bas, « Auto-Correction » → 1er résultat « General → Keyboard », qui ouvre la page Clavier déjà
 *  défilée sur les deux interrupteurs. Spotlight seulement en secours : « Keyboard » y affiche d'abord des résultats web,
 *  le réglage est tout en bas (cause du « réglage introuvable » sur SEDRA7 / LINAGER9). Vérifié à l'écran ;
 *  true = coupée (ou déjà coupée). */
export async function disableAutoCorrect(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  hooks?.log?.('⌨️ Clavier iOS : coupure de la correction et de la majuscule automatiques (une fois par iPhone)…')
  await sendAction(key, deviceId, { type: 'open_app', target: 'ios_settings' })
  await sleep(2500)
  let scr = await readScreenWords(key, deviceId)
  if (!scr) return false
  const { W, H } = scr
  let atToggles = keyboardTogglesShown(scr.words, W, H)
  if (!atToggles) {
    // une autre page des Réglages : flèche retour (en haut à gauche) jusqu'à l'accueil des Réglages
    for (let i = 0; i < 4 && scr && !settingsRootShown(scr.words, H) && !settingsSearchField(scr.words, H); i++) {
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.096 * W), y: Math.round(0.064 * H) })
      await sleep(1200)
      scr = await readScreenWords(key, deviceId)
    }
    if (scr && (settingsRootShown(scr.words, H) || settingsSearchField(scr.words, H))) {
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.49 * W), y: Math.round(0.922 * H) })
      await sleep(1200)
      // recherche précédente restée dans le champ → bouton ⊗
      scr = await readScreenWords(key, deviceId)
      // (le ⊗ n'existe que s'il y a du texte : sans texte, à cet endroit c'est le micro — vu sur KENZAFR1)
      if (scr && settingsSearchHasText(scr.words, W, H)) { await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.687 * W), y: Math.round(0.922 * H) }); await sleep(700) }
      // résultat « Auto-Correction » (General → Keyboard) en haut de la liste
      const findHit = () => scr?.words.find(o => /^auto-?correction$/i.test(o.text) && o.cy < H * 0.4) ?? null
      await sendAction(key, deviceId, { type: 'text', text: 'Auto-Correction' })
      await sleep(2500)
      scr = await readScreenWords(key, deviceId)
      // pas de résultat : un ancien texte s'est collé devant (vu sur KENZAFR1 : « Auto-CorrectionAuto-Correction ») → ⊗ et on retape
      if (!findHit() && scr && settingsSearchHasText(scr.words, W, H)) {
        await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.687 * W), y: Math.round(0.922 * H) })
        await sleep(800)
        await sendAction(key, deviceId, { type: 'text', text: 'Auto-Correction' })
        await sleep(2500)
        scr = await readScreenWords(key, deviceId)
      }
      const hit = findHit()
      if (hit) {
        await sendAction(key, deviceId, { type: 'tap', x: hit.cx, y: hit.cy })
        await sleep(2800)
        scr = await readScreenWords(key, deviceId)
        atToggles = !!scr && keyboardTogglesShown(scr.words, W, H)
        if (!atToggles) { await sleep(1500); scr = await readScreenWords(key, deviceId); atToggles = !!scr && keyboardTogglesShown(scr.words, W, H) }
      }
    }
  }
  if (!atToggles && !await keyboardSettingsBySpotlight(key, deviceId, W, H, hooks)) return false
  // Deux interrupteurs à couper : « Auto-Capitalization » (sinon les descriptions en minuscules prennent une majuscule)
  // et « Auto-Correction » (sinon « ici » → « I I »). Vert à gauche du pouce = activé.
  const targets: { re: RegExp; label: string; done: boolean }[] = [
    { re: KB_CAPITALIZATION, label: 'majuscule automatique', done: false },
    { re: KB_CORRECTION, label: 'correction automatique', done: false },
  ]
  const swipeV = (y1: number, y2: number) => sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(y1 * H), x2: Math.round(W / 2), y2: Math.round(y2 * H), duration_ms: 350 })
  for (let k = 0; k < 8 && targets.some(t => !t.done); k++) {
    scr = await readScreenWords(key, deviceId)
    if (!scr) { await sleep(1200); continue }
    let seen = false, tapped = false
    for (const t of targets.filter(x => !x.done)) {
      const row = scr.words.find(o => t.re.test(o.text) && o.cx < W * 0.6 && o.cy > H * 0.1 && o.cy < H * 0.95)
      if (!row) continue
      seen = true
      if (!iosToggleOn(await pixelRgb(scr.shot, Math.round(0.783 * W), row.cy))) { t.done = true; hooks?.log?.(`   ✓ ${t.label} coupée`); continue }
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.84 * W), y: row.cy })
      tapped = true
      await sleep(1200)
    }
    if (tapped) continue // relecture : l'interrupteur doit être passé au gris
    if (!seen || targets.some(t => !t.done)) {
      // ligne(s) plus bas dans la page (Réglages s'ouvre parfois en haut) → défiler la page des Réglages
      // pas encore vu : un coup plus bas, un coup plus haut (la page peut s'ouvrir n'importe où)
      if (k % 2 === 0) await swipeV(0.7, 0.45); else await swipeV(0.35, 0.75)
      await sleep(1200)
    }
  }
  if (targets.every(t => t.done)) {
    // UN seul appui (deux appuis rapprochés ouvrent le sélecteur d'apps)
    await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1500)
    return true
  }
  hooks?.log?.(`   ⚠ interrupteur non coupé : ${targets.filter(t => !t.done).map(t => t.label).join(', ')}`)
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  return false
}

/** Feuille d'info Instagram à gros bouton bleu « OK » + lien « View settings » / « Manage settings » dessous
 *  (« Introducing story-to-story sharing », « Sharing posts ») : point du OK (6,8 % de la hauteur au-dessus du lien). Pure. */
export function okAboveSettingsLink(words: { text: string; cx: number; cy: number }[], H: number): { y: number } | null {
  const lk = words.find(o => /^(view|manage)$/i.test(o.text) && o.cy > H * 0.5
    && words.some(p => /^settings$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12 && p.cx > o.cx))
  return lk ? { y: lk.cy - Math.round(0.068 * H) } : null
}

/** Écrans Meta « pub » (UE) pendant le posting. Pure : renvoie les taps à faire.
 *  1. « Choose if we process your data for ads » → « Get started » ;
 *  2. « Want to subscribe or continue using our products free of charge with ads? » → ligne « Use free of charge
 *     with ads » (JAMAIS « Subscribe », payant) puis « Continue » ;
 *  3. puis « Agree », puis « OK » (vu en vrai le 24/11/2026). */
export function adsConsentTaps(words: { text: string; cx: number; cy: number }[], W: number, H: number): { x: number; y: number }[] | null {
  const has = (re: RegExp) => words.some(o => re.test(o.text))
  const btn = (re: RegExp, minY = 0.45) => words.find(o => re.test(o.text) && o.cy > H * minY)
  const adsTalk = has(/^ads\??\.?$/i) && (has(/^meta$/i) || has(/^personali[sz]ed$/i) || has(/^consent$/i) || has(/^process$/i))
  if (!adsTalk) return null
  const gs = btn(/^started$/i)
  if (gs && has(/^choose$/i)) return [{ x: Math.round(W / 2), y: gs.cy }]
  if (has(/^subscribe$/i) && has(/^free$/i)) {
    // « Use free of charge with ads » : mot « Use » en début de ligne, à côté de « free »
    const use = words.find(o => /^use$/i.test(o.text) && o.cy > H * 0.35
      && words.some(p => /^free$/i.test(p.text) && Math.abs(p.cy - o.cy) < 14 && p.cx > o.cx))
    const cont = btn(/^continue$/i, 0.8)
    const out: { x: number; y: number }[] = []
    if (use) out.push({ x: Math.round(W * 0.5), y: use.cy })
    out.push({ x: Math.round(W / 2), y: cont ? cont.cy : Math.round(0.925 * H) })
    return out
  }
  const ok = btn(/^(agree|continue|confirm|ok)$/i, 0.6)
  return ok && !has(/^subscribe$/i) ? [{ x: ok.cx, y: ok.cy }] : null
}

/** Coche bleue « ✓ » (OK) de l'éditeur de légende, en haut à droite : repérée à sa couleur (repli 90 % / 7,5 %). */
async function tapCaptionCheck(key: string, deviceId: string, W: number, H: number, shot?: string): Promise<void> {
  const b = shot ? await findBlueButton(shot, 0.035, 0.16, 0.6, 1).catch(() => null) : null
  await sendAction(key, deviceId, { type: 'tap', x: b ? b.cx : Math.round(0.9 * W), y: b ? b.cy : Math.round(0.075 * H) })
}

/** Éditeur de légende ouvert, vu À L'ÉCRAN : titre / puces lus (captionEditorOpen) OU coche bleue en haut à droite
 *  repérée à sa couleur. Testé en vrai sur STEVIE2 le 24/11/2026 : le titre « Caption » (blanc sur bandeau gris) n'est
 *  souvent PAS lu par l'OCR → ScaleFlow croyait l'éditeur fermé, défilait dans les hashtags suggérés puis tapait Share. */
async function captionEditorShown(scr: { words: { text: string; cy: number }[]; H: number; shot: string }): Promise<boolean> {
  if (captionEditorOpen(scr.words, scr.H)) return true
  // coche bleue en haut à droite ET puces « Hashtags / Poll / Prompt » HAUTES (≤ 40 % : dans l'éditeur ; sur la page de
  // partage elles sont vers 60 %). Sans cette 2e condition, la page de partage passait pour l'éditeur (vu en vrai : 15
  // taps « ✓ » de suite, puis « Add location » introuvable).
  const chipsHigh = scr.words.some(o => /^(hashtags|poll|prompt)$/i.test(o.text) && o.cy < scr.H * 0.4)
  if (!chipsHigh) return false
  return !!await findBlueButton(scr.shot, 0.035, 0.12, 0.75, 1).catch(() => null)
}

/** Éditeur plein écran « Caption » encore ouvert : titre « Caption » en haut ET (OK / Done en haut, ou les puces
 *  « Hashtags / Poll / Prompt » sous le texte). Depuis le 24/11/2026 le OK est une coche bleue SANS texte en haut à
 *  droite : sans les puces, ScaleFlow croyait l'éditeur fermé et tapait Share dessous (rien n'était publié). Pure. */
export function captionEditorOpen(words: { text: string; cy: number }[], H: number): boolean {
  // titre « Caption » tout en haut = éditeur (la page de partage s'intitule « New reel / New post »)
  const title = words.some(o => /^(caption|l[ée]gende)$/i.test(o.text) && o.cy < H * 0.12)
  const chips = words.filter(o => /^(hashtags|poll|prompt)$/i.test(o.text) && o.cy < H * 0.45).length >= 1
  // liste des hashtags suggérés (« #rvlifestyle · 814K posts »…) ouverte sous un « #… » en fin de légende
  const suggest = words.filter(o => /^#\w/.test(o.text) && o.cy > H * 0.3).length >= 3 && words.filter(o => /^posts$/i.test(o.text)).length >= 2
  return title || (chips && suggest)
}

/** Aperçu plein écran du média (ouvert par un tap sur la miniature de la page de partage) : seule commande = pastille
 *  blanche « Done » en bas au centre. Vu en vrai le 25/11/2026 sur STEVIE7 (téléphone resté bloqué dessus). Pure. */
export function mediaPreviewDone(words: { text: string; cx: number; cy: number }[], W: number, H: number): { x: number; y: number } | null {
  const d = words.find(o => /^done$/i.test(o.text) && o.cy > H * 0.68 && Math.abs(o.cx - W / 2) < W * 0.2)
  if (!d) return null
  // jamais sur un écran Instagram ordinaire (page de partage, éditeur, feuilles)
  if (words.some(o => /^(share|next|caption|cancel|location|people|audience|edit|save|post|reel)$/i.test(o.text))) return null
  return { x: d.cx, y: d.cy }
}

/** Écran « What happened / We removed some content or messages » : hauteur de la croix (celle du titre en haut). Pure. */
export function removedContentScreen(words: { text: string; cy: number }[], H: number): { y: number } | null {
  const has = (re: RegExp) => words.some(o => re.test(o.text))
  // « We removed your content / messages / story / post / reel / comment » (« We removed your story », vu le 26/11/2026)
  if (!(has(/^removed$/i) && has(/^(content|messages?|story|storys|stories|post|posts|reels?|comments?)$/i) && (has(/^happened$/i) || has(/^we$/i)))) return null
  const t = words.find(o => /^(what|happened)$/i.test(o.text) && o.cy < H * 0.15)
  return { y: t ? t.cy : Math.round(0.058 * H) }
}

/** Feuille « Finish setting up your profile » (ou autre feuille à gros bouton bleu « Continue » + lien « Not now »
 *  dessous) : point du lien « Not now » — JAMAIS « Continue ». Vu en vrai le 24/11/2026 pendant le scroll des Reels
 *  entre deux posts. Pure. */
export function notNowUnderContinue(words: { text: string; cx: number; cy: number }[], H: number): { x: number; y: number } | null {
  const now = words.find(o => /^now$/i.test(o.text) && o.cy > H * 0.3
    && words.some(p => /^not$/i.test(p.text) && Math.abs(p.cy - o.cy) < 14 && p.cx < o.cx))
  const cont = words.find(o => /^continue$/i.test(o.text) && o.cy > H * 0.3)
  const setup = words.some(o => /^finish$/i.test(o.text)) && words.some(o => /^setting$/i.test(o.text)) && words.some(o => /^profile\.?$/i.test(o.text))
  if (!(setup || (cont && now && now.cy > cont.cy))) return null
  if (now) { const n = words.find(p => /^not$/i.test(p.text) && Math.abs(p.cy - now.cy) < 14)!; return { x: Math.round((n.cx + now.cx) / 2), y: now.cy } }
  return cont ? { x: cont.cx, y: cont.cy + Math.round(0.072 * H) } : null // « Not now » ~7 % sous « Continue »
}

export async function dismissIgInfoSheet(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  const scr = await readScreenWords(key, deviceId)
  if (!scr) return false
  const has = (re: RegExp) => scr.words.some(o => re.test(o.text))
  if (cameraSheet(scr.words, scr.H)) return grantPhotoAccessIfAsked(key, deviceId, hooks).then(() => true) // → Continue, puis Allow (caméra / micro)
  // Écran Instagram « What happened · We removed some content or messages » (contenus retirés) → croix ✕ en haut à
  // droite, à la hauteur du titre « What happened » (jamais « See all » ni rien d'autre). Vu en vrai le 25/11/2026.
  const preview = mediaPreviewDone(scr.words, scr.W, scr.H)
  if (preview) {
    hooks?.log?.('   aperçu plein écran du média → Done')
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(preview.x), y: Math.round(preview.y) })
    await sleep(1500)
    return true
  }
  const removed = removedContentScreen(scr.words, scr.H)
  if (removed) {
    hooks?.log?.(scr.words.some(o => /^(story|storys|stories)$/i.test(o.text)) ? '   ⚠ Instagram a SUPPRIMÉ une Story de ce compte (« We removed your story ») → écran fermé (✕)' : '   écran « We removed some content » → fermé (✕)')
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.9 * scr.W), y: removed.y })
    await sleep(1600)
    return true
  }
  // Alerte iOS « Turn On Location Services to Allow … » (autre app, vue en vrai sur STEVIE1) → Cancel (jamais Settings)
  if (has(/^location$/i) && has(/^services$/i) && has(/^cancel$/i) && has(/^settings$/i)) {
    const c = scr.words.find(o => /^cancel$/i.test(o.text))!
    hooks?.log?.('   alerte iOS « Location Services » → Cancel')
    await doubleTap(key, deviceId, c.cx, c.cy); await sleep(1500)
    return true
  }
  // Feuille « Introducing instants · A new no-edit camera… » (vue en vrai le 25/11/2026 après le mode avion) → Not now
  if (has(/^introducing$/i) && has(/^instants?$/i)) {
    const nw = scr.words.filter(o => /^now$/i.test(o.text) && scr.words.some(n => /^not$/i.test(n.text) && Math.abs(n.cy - o.cy) < 12)).sort((a, b) => b.cy - a.cy)[0]
    hooks?.log?.('   feuille « Introducing instants » → Not now')
    await sendAction(key, deviceId, { type: 'tap', x: nw ? Math.round(scr.W / 2) : Math.round(scr.W / 2), y: nw ? nw.cy : Math.round(scr.H * 0.9) }); await sleep(1500)
    return true
  }
  // Instagram propose de reprendre le dernier brouillon (« Continue » / « Start new video ») → TOUJOURS une nouvelle vidéo
  // (« Continue » rouvrirait un ancien Reel avec une autre vidéo). Vu en vrai le 25/11/2026.
  if (has(/^start$/i) && has(/^new$/i) && has(/^video$/i)) {
    const st = scr.words.find(o => /^start$/i.test(o.text))!
    hooks?.log?.('   « Continuer le brouillon ? » → Start new video')
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(scr.W / 2), y: st.cy }); await sleep(1800)
    return true
  }
  // Offre « Meta Verified » (abonnement payant, vue en vrai le 24/11/2026 par-dessus le créateur) → Cancel / Not now,
  // sinon la feuille glissée vers le bas. JAMAIS le bouton d'abonnement.
  if (has(/^verified$/i) && (has(/^meta$/i) || has(/^subscription/i))) {
    // « Cancel anytime. » sous « Try for $0.00 » n'est qu'un texte (vu en vrai le 26/11/2026 : tapé 4 fois, rien ne se
    // fermait) → jamais ce « Cancel »-là ; page plein écran → ✕ en haut à gauche
    const sameLine = (o: { cx: number; cy: number }, re: RegExp) => scr.words.some(p => re.test(p.text) && Math.abs(p.cy - o.cy) < 12 && p.cx > o.cx)
    const no = scr.words.find(o => /^(cancel|cance!|not|close|dismiss)$/i.test(o.text) && o.cy > scr.H * 0.3 && !sameLine(o, /^anytime/i))
    const x = scr.words.find(o => /^[x×✕]$/i.test(o.text) && o.cx < scr.W * 0.2 && o.cy < scr.H * 0.25)
    const fullPage = has(/^try$/i) || has(/^plans?$/i) || has(/^benefits$/i)
    hooks?.log?.('   offre « Meta Verified » → fermée (aucun abonnement)')
    if (no) await sendAction(key, deviceId, { type: 'tap', x: no.cx + (/^not$/i.test(no.text) ? 18 : 0), y: no.cy })
    else if (x || fullPage) await sendAction(key, deviceId, { type: 'tap', x: x ? x.cx : Math.round(scr.W * 0.09), y: x ? x.cy : Math.round(scr.H * 0.135) })
    else await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(scr.W / 2), y1: Math.round(scr.H * 0.35), x2: Math.round(scr.W / 2), y2: Math.round(scr.H * 0.95), duration_ms: 300 })
    await sleep(1500)
    return true
  }
  const ads = adsConsentTaps(scr.words, scr.W, scr.H)
  if (ads) {
    // enchaînement Get started → gratuit avec pub + Continue → Agree → OK : on suit jusqu'à revenir sur Instagram
    let taps: { x: number; y: number }[] | null = ads, okAfter = false
    for (let k = 0; k < 6 && taps; k++) {
      hooks?.log?.('   écran Meta « pub » (UE) → version gratuite avec pub, on continue')
      for (const t of taps) { await sendAction(key, deviceId, { type: 'tap', x: t.x, y: t.y }); await sleep(1500) }
      await sleep(2000)
      const nx = await readScreenWords(key, deviceId)
      if (!nx) break
      taps = adsConsentTaps(nx.words, nx.W, nx.H)
      if (!taps) {
        // dernier écran « OK » (souvent sans le mot « ads ») : bouton OK seul dans la moitié basse
        const ok = nx.words.find(o => /^(ok|agree)$/i.test(o.text) && o.cy > nx.H * 0.45) 
        if (ok && !okAfter && !nx.words.some(o => /^subscribe$/i.test(o.text))) { okAfter = true; taps = [{ x: ok.cx, y: ok.cy }] }
        // « OK » blanc sur bouton bleu NON LU (vu le 30/11/2026 : l'IA tournait en rond, le bouton n'étant pas dans sa
        // liste) : écran qui parle encore de pub (« ad experience ») → le bouton bleu du bas
        else if (!ok && !okAfter && nx.words.some(o => /^(ads?|experience)[.,]?$/i.test(o.text)) && !nx.words.some(o => /^subscribe$/i.test(o.text))) {
          const bb = await findBlueButton(nx.shot, 0.55, 0.98).catch(() => null)
          if (bb) { okAfter = true; taps = [{ x: bb.cx, y: bb.cy }] }
        }
      }
    }
    return true
  }
  const nn = notNowUnderContinue(scr.words, scr.H)
  if (nn) {
    hooks?.log?.('   feuille « Finish setting up your profile » → Not now')
    await sendAction(key, deviceId, { type: 'tap', x: nn.x, y: nn.y })
    await sleep(1500)
    return true
  }
  // feuille d'info = un bouton « OK » centré dans la moitié basse, sans les boutons d'une alerte de permission iOS
  // alerte iOS « "Instagram" would like to access the Camera / Microphone » → Allow (via grantPhotoAccessIfAsked)
  if (has(/^would$/i) && has(/^like$/i) && has(/^(camera|camera\.|microphone|microphone\.)$/i)) return grantPhotoAccessIfAsked(key, deviceId, hooks).then(() => true)
  if (has(/^would$/i) && has(/^like$/i)) return false
  // boutons d'alerte à côté du OK (moitié basse) → ce n'est pas une simple feuille d'info
  if (scr.words.some(o => /^(allow|don['’]?t|cancel|discard)$/i.test(o.text) && o.cy > scr.H * 0.4) && !has(/^introducing$/i)) return false
  const ok = scr.words.find(o => /^ok$/i.test(o.text) && o.cy > scr.H * 0.45 && Math.abs(o.cx - scr.W / 2) < scr.W * 0.2)
  // « OK » blanc sur gros bouton bleu souvent illisible : il est juste AU-DESSUS du lien « View settings » / « Manage settings »
  const link = ok ? null : okAboveSettingsLink(scr.words, scr.H)
  if (!ok && !link) return false
  hooks?.log?.('   feuille d’info Instagram (« Introducing… ») → OK')
  await sendAction(key, deviceId, { type: 'tap', x: ok ? ok.cx : Math.round(scr.W / 2), y: ok ? ok.cy : link!.y })
  await sleep(1500)
  return true
}

export async function dismissPopups(key: string, deviceId: string, hooks?: VisionHooks): Promise<void> {
  const found = await findTapText(
    key, deviceId,
    [/^not now$/i, /^plus tard$/i, /^pas maintenant$/i, /^skip$/i, /^ignorer$/i, /^cancel$/i, /^annuler$/i, /^dismiss$/i],
    { shouldStop: hooks?.shouldStop }, { label: 'popup', tries: 1 }, // recherche silencieuse (le journal ne dit que s'il y en avait un)
  )
  if (found) { hooks?.log?.('   (popup fermé)'); await sleep(1200) }
}

// Cherche le container `target` (ex. "12" ou "Default") dans le sélecteur affiché à
// l'écran et tape dessus, UNE fois (un 2e tap tomberait dans Instagram), puis vérifie que la feuille
// s'est fermée. Jamais de défilement (un balayage sélectionne une ligne). true si tapé.
export async function findAndTapContainer(key: string, deviceId: string, target: string, hooks?: VisionHooks): Promise<boolean> {
  const wanted = target.trim()
  const wantedNum = /^\d+$/.test(wanted) ? parseInt(wanted) : null
  const isDefault = /^default$/i.test(wanted)
  const whitelist = '0123456789Defaultefaul'
  const maxSteps = 4
  let sawSheet = false
  for (let step = 0; step < maxSteps; step++) {
    if (hooks?.shouldStop?.()) return false
    const shot = await snapRetry(key, deviceId)
    if (!shot) { hooks?.log?.('⚠ snapshot indisponible'); await sleep(700); continue }
    const { w: W, h: H } = await imgSize(shot)
    if (!W || !H) { hooks?.log?.('⚠ image illisible'); await sleep(500); continue }
    const words = await ocrWords(shot, whitelist)
    const rows = pickerRows(words, W, H)
    if (rows.length) sawSheet = true
    hooks?.log?.(`👁 lu : ${rows.map(r => r.text).join(', ') || '(rien)'}`)
    // Cible visible ?
    const hit = rows.find(o => isDefault ? /^default$/i.test(o.text) : o.text === wanted)
    if (hit) {
      // Tap dans la ligne mais À CÔTÉ du libellé : un tap pile sur le chiffre n'était parfois pas pris
      // (vérifié en direct sur le « 4 »). Puis on vérifie que la feuille s'est fermée, sinon on retape.
      for (const [i, fx] of [0.72, 0.3, 0.72].entries()) {
        const x = Math.round(W * fx)
        hooks?.log?.(`🎯 « ${wanted} » → ${i ? 'double ' : ''}tap (${x}, ${hit.cy})`)
        // la feuille Crane est une alerte iOS : un tap simple est parfois ignoré, le double tap passe
        if (i) await doubleTap(key, deviceId, x, hit.cy)
        else await sendAction(key, deviceId, { type: 'tap', x, y: hit.cy })
        await sleep(1800)
        // feuille encore ouverte sur 2 captures espacées (pas une simple animation de fermeture) → on retape
        const stillOpen = async () => { const sh = await snapRetry(key, deviceId); return !!sh && pickerRows(await ocrWords(sh, whitelist), W, H).length >= 2 }
        if (!await stillOpen()) return true
        await sleep(1200)
        if (!await stillOpen()) return true
        hooks?.log?.('   le sélecteur est encore ouvert → nouvel essai')
      }
      hooks?.log?.(`❌ « ${wanted} » : le tap n’est pas pris par le sélecteur`)
      await sendAction(key, deviceId, { type: 'press', name: 'home' })
      return false
    }
    // Pas de défilement : dans la feuille Crane, tout balayage SÉLECTIONNE la ligne touchée (vérifié en
    // direct le 20/11/2026) et ouvrirait un mauvais container. La feuille montre tous les containers
    // tant qu'ils tiennent à l'écran ; sinon on s'arrête proprement.
    if (rows.length) { hooks?.log?.(`❌ « ${wanted} » n’est pas dans le sélecteur (containers vus : ${rows.map(r => r.text).join(', ')})`); await sendAction(key, deviceId, { type: 'press', name: 'home' }); return false }
    await sleep(900)
  }
  hooks?.log?.(sawSheet ? `❌ « ${wanted} » introuvable après ${maxSteps} essais` : '❌ sélecteur « Select Container » non détecté à l’écran')
  return false
}

// Tape l'icône d'une app sur l'écran d'accueil (libellé repéré par OCR). C'est CE geste
// qui déclenche le sélecteur Crane — l'ouverture par open_url ne le déclenche pas.
// Cherche sur jusqu'à 3 pages d'accueil (swipe). true si tapé.
/** Bibliothèque d'apps iOS (au-delà de la dernière page d'accueil) : titres de ses dossiers. Pure. */
/** Page des widgets iOS (« Today view », tout à gauche) : widgets Screen Time / Photos / batterie. Pure. */
/** Écran d'ACCUEIL iOS (Instagram s'est fermé tout seul en plein post — vu le 26/11/2026 sur SEDRA10 : « Next » tapé à
 *  l'aveugle sur les icônes) : au moins 2 libellés d'apps connus. Pure. */
export function homeScreenShown(words: { text: string }[]): boolean {
  const t = new Set(words.map(o => o.text.toLowerCase().replace(/[^a-z]/g, '')))
  // (+ libellés lus en vrai sur les iPhones KENZAFR le 30/11/2026 : Podcasts, Fitness, Translate, iTunes Store…)
  return ['iremotech', 'weather', 'stocks', 'wallet', 'books', 'clock', 'calendar', 'maps', 'shortcuts', 'appstore', 'facetime', 'notes', 'reminders', 'calculator',
    'podcasts', 'fitness', 'translate', 'itunes', 'measure', 'compass', 'freeform', 'passwords', 'magnifier', 'testflight'].filter(w => t.has(w)).length >= 2
}
export function isTodayView(words: { text: string }[]): boolean {
  const t = new Set(words.map(o => o.text.toLowerCase().replace(/[^a-z]/g, '')))
  return (t.has('screen') && t.has('time')) || (t.has('photos') && t.has('appear')) || (t.has('activity') && t.has('website'))
}
export function isAppLibrary(words: { text: string }[]): boolean {
  const n = new Set(words.map(o => o.text.toLowerCase()).filter(t => /^(suggestions|recently|added|utilities|productivity|creativity|social|entertainment|information)$/.test(t)))
  return n.size >= 2
}

async function tapAppIcon(
  key: string, deviceId: string,
  matcher: (t: string) => boolean, label: string,
  hooks?: VisionHooks,
): Promise<boolean> {
  // Sens de défilement : vers la gauche (pages suivantes). Au-delà de la dernière page, iOS affiche la
  // Bibliothèque d'apps (vu en vrai : « home » ne l'en sortait pas) → on repart vers la droite.
  let dir: 'left' | 'right' = 'left'
  for (let page = 0; page < 7; page++) {
    if (hooks?.shouldStop?.()) return false
    const shot = await snapRetry(key, deviceId)
    if (!shot) { await sleep(700); continue }
    const { w: W, h: H } = await imgSize(shot)
    if (!W || !H) { await sleep(500); continue }
    // Libellé BLANC sur fond coloré : on ISOLE le texte quasi-blanc (invert + seuil) → le blanc
    // devient texte noir net, le fond coloré ET l'ombre du libellé disparaissent. 2 seuils (labels
    // + ou - lumineux) + un repli grayscale. Rapide (3 passes) et fiable.
    const words: Awaited<ReturnType<typeof ocrWords>> = []
    for (const th of [95, 140]) {
      words.push(...await ocrWords(shot, undefined, { threshold: th, invert: true, scale: 3, psms: ['11'] }))
    }
    words.push(...await ocrWords(shot, undefined, { threshold: null, scale: 2, psms: ['11'] }))
    let hit = withJoined(words).find(o => matcher(o.text))
    // Fond d'écran CLAIR : le libellé blanc se confond avec le fond → passe « texte blanc »
    // (blanc plus clair que son voisinage, ombre comprise), puis en BANDES agrandies.
    if (!hit) {
      words.push(...await ocrWords(shot, undefined, { threshold: null, whiteText: true, scale: 3, psms: ['11'] }))
      hit = withJoined(words).find(o => matcher(o.text))
    }
    for (const band of [[0.04, 0.32], [0.28, 0.56], [0.52, 0.8], [0.76, 0.93]] as [number, number][]) {
      if (hit) break
      words.push(...await ocrWords(shot, undefined, { threshold: null, whiteText: true, scale: 4, psms: ['11'], cropY: band }))
      hit = withJoined(words).find(o => matcher(o.text))
    }
    if (!hit && controlCenterShown(words)) { await closeControlCenterIfShown(key, deviceId, hooks); continue }
    const lus = [...new Set(words.map(w => w.text).filter(Boolean))].slice(0, 28)
    hooks?.log?.(`👁 accueil (${W}×${H}) lu : ${lus.join(', ') || '(rien)'}`)
    if (hit) {
      const ty = Math.max(0, hit.cy - Math.round(H * 0.055)) // viser l'icône, bien au-dessus du libellé
      hooks?.log?.(`📸 icône ${label} repérée → tap (${hit.cx}, ${ty})`)
      await sendAction(key, deviceId, { type: 'tap', x: hit.cx, y: ty })
      return true
    }
    // Bibliothèque d'apps : reconnue à ses titres de dossiers (le titre « App Library » se lit mal : « Apr »)
    // Page des widgets (à gauche de la 1re page) : on repart vers la gauche (pages d'accueil)
    if (isTodayView(words)) {
      hooks?.log?.('   page des widgets → retour aux pages d’accueil')
      dir = 'left'
      await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W * 0.82), y1: Math.round(H * 0.6), x2: Math.round(W * 0.18), y2: Math.round(H * 0.6), duration_ms: 350 })
      await sleep(900); continue
    }
    if (isAppLibrary(words)) {
      hooks?.log?.('   Bibliothèque d’apps → retour aux pages d’accueil')
      dir = 'right'
      await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W * 0.18), y1: Math.round(H * 0.6), x2: Math.round(W * 0.82), y2: Math.round(H * 0.6), duration_ms: 350 })
      await sleep(900); continue
    }
    hooks?.log?.(`🔎 ${label} pas sur cette page → page suivante`)
    const [xa, xb] = dir === 'left' ? [0.82, 0.18] : [0.18, 0.82]
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W * xa), y1: Math.round(H * 0.6), x2: Math.round(W * xb), y2: Math.round(H * 0.6), duration_ms: 350 })
    await sleep(900)
  }
  return false
}

async function tapInstagramIcon(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  // UNIQUEMENT par son NOM (libellé sous l'icône), lu de façon tolérante (« lnstagram »,
  // « Instagrarn », « Insta » « gram »…). Pas de repérage au logo : il tapait parfois ailleurs.
  // Puis VÉRIFIÉ : si une autre app s'est ouverte (vu en vrai : Apple Music), retour à l'accueil et nouvel essai.
  for (let k = 0; k < 2; k++) {
    if (!await tapAppIcon(key, deviceId, isInstagramText, 'Instagram', hooks)) return false
    // surveillé ~10 s : Apple Music met quelques secondes à afficher son contenu (écran blanc d'abord — vu le 26/11/2026
    // sur SEDRA3 : non détectée à 3 s, puis « What's New in Apple Music »). Instagram reconnu → OK tout de suite.
    let other = false
    for (let t = 0; t < 4 && !other; t++) {
      await sleep(t ? 2500 : 3200)
      const scr = await readScreenWords(key, deviceId)
      if (!scr) continue
      if (homeFeedShown(scr.words, scr.H) || isProfileScreen(scr.words, scr.H) || scr.words.some(o => /^(default|container)$/i.test(o.text))) return true
      other = otherAppOpened(scr.words)
    }
    if (!other) return true
    hooks?.log?.('   ⚠ une autre app s’est ouverte à la place d’Instagram → retour à l’accueil, nouvel essai')
    await sendAction(key, deviceId, { type: 'press', name: 'home' })
    await sleep(1800)
    await recalibrateTouch(key, deviceId, hooks) // un tap décalé (étalonnage iRemoTech) est la cause la plus probable
  }
  return false
}
/** Une autre app qu'Instagram est ouverte (Apple Music, Réglages, Photos…) : pas d'indice d'Instagram ni du
 *  sélecteur Crane, et des mots typiques d'autres apps. Pure. */
export function otherAppOpened(words: { text: string }[]): boolean {
  const t = new Set(words.map(o => o.text.toLowerCase().replace(/[^a-z]/g, '')))
  // indices d'Instagram (fil, profil, inscription, connexion) ou du sélecteur de containers Crane
  // mots propres à Instagram / Crane uniquement (« you », « story »… existent aussi dans Apple Music : piège vu en vrai)
  // (+ pages d'Instagram où « music » apparaît : « Edit profile » → « Add music, profiles and more », vu le 26/11/2026)
  const ig = ['instagram', 'following', 'reels', 'followers', 'default', 'container', 'suggested', 'pronouns', 'banners', 'avatar'].some(w => t.has(w))
  if (ig) return false
  if (controlCenterShown(words)) return false   // Centre de contrôle (widget « Music ») ≠ Apple Music
  // écran d'ACCUEIL : l'icône « Music » y a son libellé (SEDRA9 marqué à tort le 26/11/2026 : tap pas encore ouvert)
  if (homeScreenShown(words)) return false
  // une autre app : Apple Music (« What's New in Apple Music »), Réglages, Photos… — au moins 2 indices (un seul mot
  // « music » / « settings » se retrouve ailleurs)
  // (+ app Téléphone « Calls / Contacts / Keypad », ouverte à la place d'Instagram sur SEDRA7 le 26/11/2026)
  return ['music', 'apple', 'listen', 'radio', 'browse', 'songs', 'albums', 'playlists', 'settings', 'general', 'memories', 'wifi', 'automix', 'keypad', 'voicemail', 'calls', 'contacts'].filter(w => t.has(w)).length >= 2
}

// ── Publication d'un Reel entièrement pilotée à la VISION ────────────────────
// Chemin (Instagram EN) validé sur captures : feed → + (haut-gauche) → REEL →
// 1re vignette (dernière vidéo uploadée) → Next → Next → légende → Share.
// Les 2 seuls éléments non-textuels (+ et 1re vignette) sont des ANCRES en
// fractions d'écran (iPhones identiques) ; tout le reste est trouvé par OCR et
// VÉRIFIÉ (si un bouton texte manque, on abandonne proprement — jamais de post raté).
const REEL_ANCHORS = {
  createPlus: { x: 0.07, y: 0.06 },  // bouton + création, haut-gauche du feed
  galleryThumb: { x: 0.09, y: 0.93 }, // vignette galerie en bas-GAUCHE de la caméra
  firstThumb: { x: 0.50, y: 0.40 },  // 1re vignette de la galerie = dernière vidéo
  nextBtn: { x: 0.85, y: 0.93 },     // bouton Next → bas-droite (position fixe, tels identiques)
  shareBtn: { x: 0.85, y: 0.93 },    // bouton Share → bas-droite
  captionField: { x: 0.35, y: 0.57 }, // champ « Add a caption » (milieu-gauche)
  okBtn: { x: 0.92, y: 0.095 },        // bouton « OK » de l'éditeur de légende (haut-droite)
}

// Tape un bouton : cherche son TEXTE (vision) et, à défaut, tape sa position connue
// (ancre). Ne bloque jamais tant que la position est fiable (iPhones identiques).
async function tapButton(
  key: string, deviceId: string, patterns: RegExp[], anchor: { x: number; y: number },
  W: number, H: number, hooks?: VisionHooks, cropY?: [number, number], label?: string, tries = 3,
  blueX?: [number, number],
): Promise<boolean> {
  const lab = label ?? patterns[0].source
  // 1. Vision : lire le texte du bouton (plusieurs essais → tolère un affichage lent).
  //    minX : si le bouton est connu à droite (Next/Share), on ignore les textes de
  //    gauche (ex. « First draft ») pour ne jamais taper à côté.
  const minX = blueX ? blueX[0] : undefined
  if (await findTapText(key, deviceId, patterns, hooks, { label: lab, tries, cropY, minX })) return true
  // 2. Couleur : le bouton d'action Instagram est BLEU (Next/Share) — les outils sont gris.
  const shot = await snapRetry(key, deviceId)
  if (shot) {
    const blue = await findBlueButton(shot, cropY ? cropY[0] : 0.6, cropY ? cropY[1] : 1, blueX ? blueX[0] : 0, blueX ? blueX[1] : 1)
    if (blue) {
      hooks?.log?.(`🔵 « ${lab} » : bouton bleu détecté → tap (${blue.cx}, ${blue.cy})`)
      await sendAction(key, deviceId, { type: 'tap', x: blue.cx, y: blue.cy })
      return true
    }
  }
  // 3. Non détecté. Si le bouton est un bouton d'action connu en BAS-DROITE (blueX fourni,
  //    ex. Next/Share), on tape sa POSITION CONNUE en dernier recours : cette position est
  //    sous la rangée d'outils et à droite de « First draft » → aucun risque de mauvais bouton.
  if (blueX) {
    const ax = Math.round(anchor.x * W), ay = Math.round(anchor.y * H)
    hooks?.log?.(`↳ « ${lab} » non lu → tap position connue (${ax}, ${ay})`)
    await sendAction(key, deviceId, { type: 'tap', x: ax, y: ay })
    return true
  }
  // Sinon (bouton sans position fiable) on n'appuie pas à l'aveugle.
  void W; void H
  hooks?.log?.(`❌ « ${lab} » non détecté`)
  return false
}

/** Éditeur vidéo Instagram : barre d'outils (Audio / Text / Voice / Captions / Overlay / Edit…) en bas. Le bouton
 *  « Next → » est TOUJOURS sous cette barre ; renvoie la hauteur des libellés (null si pas l'éditeur). Vu en vrai le
 *  25/11/2026 (STEVIE5) : nouvel éditeur SANS « Edit video » → le tap à hauteur fixe tombait sur « Overlay ». Pure. */
export function editorToolsY(words: { text: string; cy: number }[], H: number): number | null {
  const tools = words.filter(o => o.cy > H * 0.7 && /^(audio|text|voice|captions|overlay|edit|effects|stickers|filters?|clips?)$/i.test(o.text))
  const kinds = new Set(tools.map(o => o.text.toLowerCase()))
  // OCR souvent partiel (« [e¢), A, Captions » vu en vrai) : 2 outils, ou « Captions » / « Overlay » seuls suffisent
  if (kinds.size < 2 && !kinds.has('captions') && !kinds.has('overlay')) return null
  return Math.max(...tools.map(o => o.cy))
}
/** Point de « Next → » dans l'éditeur : bouton bleu cherché SOUS la barre d'outils, sinon 7 % sous ses libellés. */
async function editorNextPoint(shot: string | null, toolsY: number, W: number, H: number): Promise<{ x: number; y: number }> {
  const y0 = (toolsY + 0.025 * H) / H
  const blue = shot ? await findBlueButton(shot, y0, 1, 0.55, 1) : null
  return blue ? { x: blue.cx, y: blue.cy } : { x: Math.round(0.84 * W), y: Math.round(Math.min(0.975 * H, toolsY + 0.07 * H)) }
}

// Tape un bouton d'action bas-droite (Next/Share) PUIS vérifie qu'on a bien changé
// d'écran : les repères `stillHere` de l'écran courant doivent DISPARAÎTRE. Réessaie
// en décalant légèrement le tap de secours (couvre un petit décalage de calibration).
async function tapAdvance(
  key: string, deviceId: string, patterns: RegExp[], base: { x: number; y: number },
  W: number, H: number, stillHere: RegExp[], hooks?: VisionHooks, label = 'Next', tries = 4,
): Promise<boolean> {
  const dx = [0, 0.03, -0.03, 0.06], dy = [0, -0.01, -0.02, 0]
  for (let t = 0; t < tries; t++) {
    if (hooks?.shouldStop?.()) return false
    const anchor = { x: base.x + dx[t % dx.length], y: base.y + dy[t % dy.length] }
    // Éditeur vidéo reconnu à sa barre d'outils → « Next » visé SOUS la barre (jamais sur Overlay / Captions…)
    const ed = await readScreenWords(key, deviceId)
    const ty = ed ? editorToolsY(ed.words, ed.H) : null
    if (ed && ty != null) {
      const pt = await editorNextPoint(ed.shot, ty, ed.W, ed.H)
      hooks?.log?.(`   éditeur vidéo → « Next → » sous la barre d'outils (${pt.x}, ${pt.y})`)
      await sendAction(key, deviceId, { type: 'tap', x: pt.x, y: pt.y })
    } else await tapButton(key, deviceId, patterns, anchor, W, H, hooks, [0.80, 1], t ? `${label} (essai ${t + 1})` : label, 2, [0.5, 1])
    await sleep(2600)
    // Toujours sur le même écran ? (repères encore lisibles → le tap n'a pas fait avancer)
    if (!await hasText(key, deviceId, stillHere, hooks, { cropY: [0.72, 1], tries: 1 })) {
      hooks?.log?.(`   ✓ ${label} : passé à l'écran suivant`)
      return true
    }
    hooks?.log?.(`   ↻ ${label} n'a pas fait avancer → réessai (position ajustée)`)
  }
  hooks?.log?.(`❌ ${label} : impossible d'avancer après ${tries} essais`)
  return false
}

// Sélectionne un mode dans le bandeau du bas (POST STORY INSTANTS REEL LIVE). Si le
// mode voulu n'est pas visible, scrolle le bandeau HORIZONTALEMENT jusqu'à le trouver.
// `alreadyIn(capture)` : barre des modes MASQUÉE (Instagram rouvre le dernier mode utilisé ;
// une bulle d'effet la remplace) mais la caméra voulue est reconnue → rien à faire.
const MODE_WORD = /^(post|publication|publier|story|stories|reels?|live|direct|instants?|templates?|mod[eè]les?)$/i
// Ordre de la barre (gauche → droite) : POST STORY INSTANTS REEL LIVE → sens du balayage.
const MODE_ORDER = [/^(post|publication|publier)$/i, /^(story|stories)$/i, /^instants?$/i, /^reels?$/i, /^(live|direct)$/i]
const modeIndex = (t: string) => MODE_ORDER.findIndex(r => r.test(t))
async function selectMode(key: string, deviceId: string, patterns: RegExp[], label: string, hooks?: VisionHooks, alreadyIn?: (shot: string) => Promise<boolean>): Promise<boolean> {
  for (let i = 0; i < 6; i++) {
    if (hooks?.shouldStop?.()) return false
    if (await findTapText(key, deviceId, patterns, hooks, { label, minY: 0.72, tries: 2, cropY: [0.78, 1] })) return true
    const shot = await snapRetry(key, deviceId)
    const { w: W, h: H } = shot ? await imgSize(shot) : { w: 0, h: 0 }
    if (!shot || !W || !H) { await sleep(600); continue }
    // On ne balaie QUE sur la barre des modes, à la hauteur de ses mots LUS. Ailleurs (aperçu
    // caméra, carrousel ou bulle d'effet), un balayage horizontal CHANGE D'EFFET (« pretty »…).
    const wa = await ocrWords(shot, undefined, { threshold: null, scale: 3, psms: ['11'], cropY: [0.78, 1] })
    const wb = await ocrWords(shot, undefined, { threshold: null, invert: true, scale: 3, psms: ['11'], cropY: [0.78, 1] })
    const bar = [...wa, ...wb].filter(o => MODE_WORD.test(o.text))
    if (!bar.length) {
      if (alreadyIn && await alreadyIn(shot)) { hooks?.log?.(`   ✓ caméra ${label} déjà ouverte (barre des modes masquée)`); return true }
      if (i === 0) { await sleep(1500); continue } // caméra encore en chargement
      // une feuille couvre le créateur (« Meta Verified… », accès aux photos…) : on la ferme puis on relit
      if (i === 1 && (await dismissIgInfoSheet(key, deviceId, hooks) || await grantPhotoAccessIfAsked(key, deviceId, hooks) || photoJustGranted(deviceId, 20_000))) { await sleep(1500); continue }
      hooks?.log?.(`❌ mode ${label} : barre des modes invisible → aucun balayage (il changerait l'effet de la caméra)`)
      return false
    }
    const by = Math.round(bar.reduce((n, o) => n + o.cy, 0) / bar.length)
    // Le mode voulu est à GAUCHE des mots lus (ex. POST quand LIVE est actif) → balayer vers la
    // droite pour le faire apparaître ; à DROITE → vers la gauche ; sinon on alterne.
    const want = modeIndex(label), seen = bar.map(o => modeIndex(o.text)).filter(n => n >= 0)
    let toRight = i >= 3
    if (want >= 0 && seen.length) {
      if (want < Math.min(...seen)) toRight = true
      else if (want > Math.max(...seen)) toRight = false
    }
    const [xa, xb] = toRight ? [0.25, 0.82] : [0.82, 0.25]
    hooks?.log?.(`↔ scroll du bandeau des modes pour trouver ${label}…`)
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W * xa), y1: by, x2: Math.round(W * xb), y2: by, duration_ms: 350 })
    await sleep(900)
  }
  hooks?.log?.(`❌ mode ${label} introuvable`)
  return false
}

/** Feuille « Create » (Reel / Edits / Post / Story / Instants / Highlights / Live) : ce que le + ouvre depuis
 *  l'onglet PROFIL (depuis le fil, il ouvre directement la galerie « New post »). Pure. */
export function createSheetShown(words: { text: string; cy: number }[], H: number): boolean {
  const rows = new Set(words.filter(o => o.cy > H * 0.3 && /^(reel|edits|post|story|instants|highlights|live)$/i.test(o.text)).map(o => o.text.toLowerCase()))
  return rows.size >= 3 && words.some(o => /^create$/i.test(o.text) && o.cy > H * 0.25 && o.cy < H * 0.6)
}

/** Tape le + (haut-gauche) et ramène sur le bon écran. Vu en vrai (22/11/2026) : le + ouvre selon le cas la galerie
 *  « New post », la feuille « Create » (Reel / Edits / Post / Story…, sur le profil ET maintenant sur le fil) ou
 *  DIRECTEMENT le dernier mode utilisé (galerie « Add to story » après une Story).
 *  - feuille « Create » → ligne « Post » (galerie « New post » avec la barre POST / STORY / REEL : chemin testé) ;
 *  - galerie « Add to story » alors qu'on veut un post → croix ✕ (caméra avec la barre des modes, gérée ensuite).
 *  Renvoie 'story-gallery' si la galerie « Add to story » est ouverte (Story : on choisit le média tout de suite). */
async function tapCreatePlus(key: string, deviceId: string, W: number, H: number, pt: { x: number; y: number }, hooks?: VisionHooks, want: 'post' | 'story' = 'post'): Promise<'story-gallery' | 'post-gallery' | 'other'> {
  const plus = () => sendAction(key, deviceId, { type: 'tap', x: Math.round(pt.x * W), y: Math.round(pt.y * H) })
  const home = () => sendAction(key, deviceId, { type: 'tap', x: Math.round(TAB.home.x * W), y: Math.round(TAB.y * H) })
  // Hors profil (fil d'actualité) : le fil garde sa position de défilement (vu en vrai : bannière « Start Survey »,
  // Reels) et le + du haut n'est plus visible → Accueil, puis 2e tap séparé qui remonte le fil tout en haut.
  const before = await readScreenWords(key, deviceId)
  if (before && want === 'post' && newPostGallery(before.words, before.H)) return 'post-gallery' // déjà dans la galerie « New post »
  // Jamais dans le créateur / la caméra (en bas à gauche il y a la vignette de la galerie, pas l'onglet Accueil).
  const inCreator = !!before?.words.some(o => /^(post|story|reel|reels|instants|recents|live)$/i.test(o.text) && o.cy > before.H * 0.85)
    || !!before?.words.some(o => /^(recents|collage|yours)$/i.test(o.text))
    || (!!before && sharePageShown(before.words, before.W, before.H)) // page de partage : en bas à gauche = « Save draft »
  if (before && !inCreator && !isProfileScreen(before.words, before.H)) { await home(); await sleep(1800); await home(); await sleep(2500) }
  await plus()
  await sleep(2200)
  for (let k = 0; k < 3; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (!scr) return 'other'
    if (createSheetShown(scr.words, scr.H)) {
      const row = scr.words.find(o => /^post$/i.test(o.text) && o.cy > scr.H * 0.3)
      hooks?.log?.('   feuille « Create » → « Post » (galerie New post)')
      await sendAction(key, deviceId, { type: 'tap', x: row ? row.cx + 20 : Math.round(0.2 * scr.W), y: row ? row.cy : Math.round(0.623 * scr.H) })
      await sleep(2500); continue
    }
    if (storyGalleryPick(scr.words, scr.W, scr.H)) {
      if (want === 'story') return 'story-gallery'
      hooks?.log?.('   galerie « Add to story » rouverte (dernier mode utilisé) → ✕, retour à la caméra et sa barre des modes')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.084 * scr.W), y: Math.round(0.08 * scr.H) })
      await sleep(2200); continue
    }
    // Galerie « New post » ouverte par la ligne « Post » : déjà en mode POST, SANS barre des modes en bas (vu en vrai).
    return newPostGallery(scr.words, scr.H) ? 'post-gallery' : 'other'
  }
  return 'other'
}
/** Galerie « New post » (titre en haut). Pure. */
export function newPostGallery(words: { text: string; cy: number }[], H: number): boolean {
  return words.some(o => /^new$/i.test(o.text) && o.cy < H * 0.08) && words.some(o => /^post$/i.test(o.text) && o.cy < H * 0.08)
}

/** Brouillon de Reel rouvert par Instagram (éditeur / page de partage d'un ANCIEN post, vu en vrai le 25/11/2026 après
 *  un post interrompu) : on l'ABANDONNE — retour en haut à gauche, puis « Discard » / « Start over » / « Delete »
 *  (jamais « Save draft ») — jusqu'à revenir à la galerie « New reel ». true si la galerie est affichée. */
async function discardReelDraft(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  let unknown = 0
  for (let k = 0; k < 10; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (!scr) { await sleep(1000); continue }
    if (newReelGallery(scr.words, scr.H)) return true
    // le BOUTON (« Start over » rouge, « Discard »…) est sous le titre de la fenêtre (« Start over? ») : la ligne la plus
    // basse qui correspond, jamais le titre (vu en vrai le 25/11/2026 : le tap sur le titre ne faisait rien)
    const choice = scr.words.filter(o => /^(discard|start|delete|abandonner|supprimer)$/i.test(o.text) && o.cy > scr.H * 0.3).sort((a, b) => b.cy - a.cy)[0]
    if (choice) { hooks?.log?.(`   brouillon d’un ancien Reel → « ${choice.text} »`); await sendAction(key, deviceId, { type: 'tap', x: choice.cx, y: choice.cy }); await sleep(2000); continue }
    // retour seulement sur un écran de création Instagram reconnu (jamais sur l'accueil iOS : le coin ouvrirait une app)
    const creating = editorToolsY(scr.words, scr.H) != null || sharePageShown(scr.words, scr.W, scr.H)
      || scr.words.some(o => /^(trim|pinch|captions?|swipe|edit|overlay|suggested|voice)$/i.test(o.text))
    // écran en pleine animation ou éditeur sur fond uni mal lu (vu en vrai le 25/11/2026 : 2 lectures ratées de suite
    // sur l'éditeur vert) → on relit plusieurs fois avant d'abandonner
    if (!creating) { if (++unknown >= 4) return false; await sleep(1500); continue }
    unknown = 0
    if (k === 0) hooks?.log?.('   un ancien brouillon de Reel s’est rouvert → abandon (jamais publié)')
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.085 * scr.W), y: Math.round(0.06 * scr.H) })   // ‹ / ✕ / ⌃ en haut à gauche
    await sleep(1800)
  }
  return false
}

/** MODE TEST (« dry run ») par iPhone : tout l'enchaînement d'un post tourne (galerie, éditeur, légende, lieu, page de
 *  partage) mais on s'arrête JUSTE AVANT « Share » ; Instagram est alors fermé (brouillon abandonné) → rien n'est publié. */
export const DRY_RUN = new Set<string>()
async function dryRunStop(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  const sp = await readScreenWords(key, deviceId)
  const onShare = !!sp && sharePageShown(sp.words, sp.W, sp.H)
  hooks?.log?.(onShare ? '🧪 TEST : page de partage atteinte → arrêt AVANT Share (rien n’est publié)' : '🧪 TEST : arrêt avant Share — ⚠ page de partage NON reconnue')
  // comme après une vraie publication : brouillon abandonné, galerie fermée (✕), retour sur le fil d'accueil
  if (onShare && await discardReelDraft(key, deviceId, hooks)) {
    const g = await readScreenWords(key, deviceId)
    if (g) { await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.09 * g.W), y: Math.round(0.08 * g.H) }); await sleep(2000) }
    const home = await readScreenWords(key, deviceId)
    if (home && homeFeedShown(home.words, home.H)) { hooks?.log?.('🏠 TEST : post annulé, retour sur le fil d’accueil'); return true }
    if (home) await goHomeTab(key, deviceId, home.W, home.H, hooks)
    const h2 = await readScreenWords(key, deviceId)
    if (h2 && homeFeedShown(h2.words, h2.H)) { hooks?.log?.('🏠 TEST : post annulé, retour sur le fil d’accueil'); return true }
  }
  hooks?.log?.('   TEST : retour au fil impossible → Instagram fermé')
  await forceCloseForegroundApp(key, deviceId, hooks)
  return onShare
}

/** MODE TEST de la Story CTA : tout est prêt (photo, sticker lien avec texte, placé en bas à droite) → on s'arrête AVANT
 *  la flèche de partage, puis on abandonne la Story (✕ → Discard) jusqu'au fil d'accueil. Rien n'est publié. */
async function storyDryRunStop(key: string, deviceId: string, placed: boolean, hooks?: VisionHooks): Promise<boolean> {
  hooks?.log?.(`🧪 TEST : Story prête (sticker lien ${placed ? 'en bas à droite ✓' : '⚠ position NON confirmée'}) → arrêt AVANT le partage (rien n’est publié)`)
  for (let k = 0; k < 8; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (!scr) { await sleep(1000); continue }
    if (homeFeedShown(scr.words, scr.H)) { hooks?.log?.('🏠 TEST : Story annulée, retour sur le fil d’accueil'); return true }
    const choice = scr.words.filter(o => /^(discard|delete|supprimer|abandonner)$/i.test(o.text) && o.cy > scr.H * 0.3).sort((a, b) => b.cy - a.cy)[0]
    if (choice) { await sendAction(key, deviceId, { type: 'tap', x: choice.cx, y: choice.cy }); await sleep(2000); continue }
    if (k >= 4) { await goHomeTab(key, deviceId, scr.W, scr.H, hooks); await sleep(1500); continue }
    // ✕ en haut à gauche : plus bas sur l'écran « Add link » / le tiroir des stickers (feuille sous la barre d'état)
    const sheet = addLinkScreen(scr.words) || scr.words.some(o => /^(giphy|stickers)$/i.test(o.text))
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.1 * scr.W), y: Math.round((sheet ? 0.115 : 0.065) * scr.H) })
    await sleep(2000)
  }
  hooks?.log?.('   TEST : retour au fil impossible → Instagram fermé')
  await forceCloseForegroundApp(key, deviceId, hooks)
  return true
}

export async function postReelByVision(key: string, deviceId: string, opts: { caption?: string; location?: LocTarget; stay?: boolean; trial?: boolean; anchors?: typeof REEL_ANCHORS }, hooks?: VisionHooks): Promise<boolean> {
  const A = opts.anchors ?? REEL_ANCHORS
  // capture ratée (limite de débit d'iRemoTech avec 5 iPhones) : 2e série d'essais avant d'abandonner le post
  const shot0 = await snapRetry(key, deviceId) ?? (await sleep(6000), await snapRetry(key, deviceId))
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('❌ écran illisible'); return false }
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })

  // 0. Ferme un éventuel popup avant de commencer (sinon il bloque le tap du +) ; bouton AssistiveTouch hors du chemin.
  await dismissPopups(key, deviceId, hooks)
  await dismissIgInfoSheet(key, deviceId, hooks)
  await clearAssistiveTouch(key, deviceId, hooks)
  // 1. Galerie « New reel » ouverte directement par iRemoTech (sans le +) ; sinon le créateur par le + (haut-gauche)
  const direct = await postViaReelGallery(key, deviceId, A, opts.caption, hooks, opts.location, opts.stay, opts.trial)
  if (direct !== null) return direct
  hooks?.log?.('➕ Ouverture du créateur (+)…')
  let landing = await tapCreatePlus(key, deviceId, W, H, A.createPlus, hooks)
  if (landing === 'other') {
    // Écran inattendu après le + (vu en vrai : vidéo en lecture « 0:13 », ni galerie ni barre des modes) → Instagram
    // remis à zéro sur le fil, puis + à nouveau, au lieu de chercher POST / REEL à l'aveugle.
    const chk = await readScreenWords(key, deviceId)
    const knownCreator = !!chk && (chk.words.some(o => o.cy > chk.H * 0.75 && MODE_WORD.test(o.text)) || newPostGallery(chk.words, chk.H))
    if (!knownCreator) {
      hooks?.log?.('   écran inattendu après le + → Instagram remis à zéro, nouvel essai')
      await resetInstagramToHome(key, deviceId, hooks)
      await dismissIgInfoSheet(key, deviceId, hooks)
      landing = await tapCreatePlus(key, deviceId, W, H, A.createPlus, hooks)
    }
  }
  if (await grantPhotoAccessIfAsked(key, deviceId, hooks)) {
    hooks?.log?.('   Instagram relancé après l’accès aux photos → on rouvre le créateur')
    // (les Réglages iOS peuvent être restés à l'écran : Instagram est rouvert par iRemoTech avant de taper le +)
    if (await openAppChecked(key, deviceId, 'instagram', hooks)) await sleep(2500)
    await dismissPopups(key, deviceId, hooks)
    await tapFrac(A.createPlus.x, A.createPlus.y)
    await sleep(2200)
  }
  // 2. Mode POST : galerie directe, dernière vidéo pré-sélectionnée, pas de caméra (ni effets).
  //    Une vidéo publiée en POST devient un Reel. Si POST est introuvable → caméra REEL.
  // « POST » souvent coupé au bord gauche de la barre (« OST STORY REEL TEMPLATES », vu en vrai sur STEVIE1 le 25/11/2026)
  if (landing === 'post-gallery' || await selectMode(key, deviceId, [/^post$/i, /^publication$/i, /^publier$/i, /^[|l1i]?ost$/i], 'POST', hooks)) {
    return postViaPostMode(key, deviceId, W, H, A, opts.caption, hooks, opts.location, opts.stay, opts.trial)
  }
  hooks?.log?.('   POST introuvable → passage par la caméra REEL')
  // 2bis. Passer en mode REEL (bandeau du bas POST STORY INSTANTS REEL LIVE) — scroll si besoin.
  if (!await selectMode(key, deviceId, [/reels?/i], 'REEL', hooks)) return false
  await sleep(1600)
  // 3. Ouvrir la galerie : la caméra Reel affiche une vignette en BAS-GAUCHE — c'est ELLE
  //    qu'on tape (pas le centre de l'écran, qui n'est que l'aperçu caméra).
  hooks?.log?.('🖼 Ouverture de la galerie (bas-gauche)…')
  {
    // la vignette de la galerie est sur la LIGNE de la barre des modes (à gauche de « POST »), pas à une hauteur fixe
    const cam = await readScreenWords(key, deviceId)
    const bar = cam?.words.filter(o => o.cy > cam.H * 0.75 && MODE_WORD.test(o.text)) ?? []
    const by = bar.length ? bar.reduce((n, o) => n + o.cy, 0) / bar.length / H : A.galleryThumb.y
    await tapFrac(A.galleryThumb.x * 0.75, by)
  }
  await sleep(2200)
  {
    // VÉRIFIÉ : une galerie doit être ouverte (« Recents » / vignettes) ; sinon on n'enchaîne pas de taps à l'aveugle
    const g = await readScreenWords(key, deviceId)
    const inGallery = !!g && (g.words.some(o => /^(recents?|recent|gallery|camera|roll|all|videos?)$/i.test(o.text) && o.cy < g.H * 0.3) || newPostGallery(g.words, g.H))
    const stillCam = !!g && g.words.some(o => /^(reel|story|templates)$/i.test(o.text) && o.cy > g.H * 0.8)
    if (!inGallery && stillCam) { hooks?.log?.('❌ galerie non ouverte depuis la caméra REEL → rien n’est publié (Instagram sera relancé)'); return false }
  }
  // 4. Sélectionner la 1re vignette (= dernière vidéo uploadée) — VÉRIFIÉ : c'est une vidéo (durée lue autour de la
  //    vignette visée ; la grille de cette galerie n'est pas connue au pixel près, d'où un rectangle large d'une case).
  {
    const fx = A.firstThumb.x * W, fy = A.firstThumb.y * H, cwT = W / 3
    const around = { x0: Math.max(0, fx - cwT * 0.55), x1: Math.min(W, fx + cwT * 0.55), y0: Math.max(0, fy - cwT), y1: Math.min(H, fy + cwT) }
    let v = false
    for (let k = 0; k <= MEDIA_WAITS.length && !v; k++) {
      if (k) { if (hooks?.shouldStop?.()) return false; hooks?.log?.(`   ⏳ pas de vidéo en tête de la galerie : la vidéo envoyée n’est pas encore arrivée → ${MEDIA_WAITS[k - 1] / 1000} s puis relecture`); await sleep(MEDIA_WAITS[k - 1]) }
      const gs = await readScreenWords(key, deviceId)
      v = !!gs && await cellIsVideo(gs.shot, gs.words, around, gs.W, gs.H)
    }
    if (!v) { hooks?.log?.(`❌ ${MEDIA_NOT_ARRIVED}`); return false }
  }
  hooks?.log?.('🎞️ Sélection de la dernière vidéo…')
  await tapFrac(A.firstThumb.x, A.firstThumb.y)
  await sleep(1800)
  // 4. Next (après sélection) : vision → bouton bleu. Si non détecté → on abandonne ce
  //    container (l'appelant passera au suivant en recommençant le cycle).
  if (!await tapButton(key, deviceId, [/next|suivant/i], A.nextBtn, W, H, hooks, [0.80, 1], 'Next (après sélection)', 3, [0.5, 1])) return false
  hooks?.log?.('   ⏳ chargement de la vidéo dans l’éditeur…')
  await sleep(5000) // laisse l'éditeur charger la vidéo (sinon aperçu gris)
  // 5. Next (écran d'édition) — AUTO-VÉRIFIÉ : on tape puis on contrôle que les outils
  //    d'édition (Overlay / Edit video) ont disparu ; sinon on retape (position ajustée).
  if (!await tapAdvance(key, deviceId, [/next|suivant/i], A.nextBtn, W, H, [/overlay/i, /edit\s?video/i], hooks, 'Next (édition)')) return false
  await sleep(3000)
  // 6. Légende : taper « Add a caption » ouvre un éditeur plein écran → écrire → valider « OK » (haut-droite).
  if (opts.caption && opts.caption.trim()) {
    hooks?.log?.('✏️ Saisie de la légende…')
    await tapFrac(A.captionField.x, A.captionField.y)
    await sleep(1400) // laisse l'éditeur de légende s'ouvrir
    await typeRich(key, deviceId, opts.caption.trim())
    await sleep(900)
    for (let k = 0; k < 3; k++) { // OK = coche bleue sans texte : éditeur encore ouvert → ✓ haut-droite, vérifié
      const ce = await readScreenWords(key, deviceId)
      if (!ce || !await captionEditorShown(ce)) break
      hooks?.log?.('   éditeur de légende encore ouvert → ✓ (haut-droite)')
      await tapCaptionCheck(key, deviceId, W, H, ce.shot); await sleep(1500)
    }
  }
  // 7. Publier : « Share » direct, sinon un « Next » intermédiaire puis « Share ».
  //    Si Share n'est jamais détecté → on abandonne (container suivant).
  if (opts.trial && !await enableTrialByVision(key, deviceId, hooks)) return false
  if (DRY_RUN.has(deviceId)) return dryRunStop(key, deviceId, hooks)
  PUBLISH_TAPPED.add(deviceId)
  if (await findTapText(key, deviceId, [/share|partager/i], hooks, { label: 'Share', tries: 3, cropY: [0.85, 1], minX: 0.5 })) {
    hooks?.log?.('📤 Reel partagé.')
  } else {
    hooks?.log?.('   pas de Share direct → Next intermédiaire puis Share')
    if (!await tapButton(key, deviceId, [/next|suivant/i], A.nextBtn, W, H, hooks, [0.85, 1], 'Next (avant Share)', 3, [0.5, 1])) return false
    await sleep(2600)
    if (!await tapButton(key, deviceId, [/share|partager/i], A.shareBtn, W, H, hooks, [0.85, 1], 'Share', 3, [0.5, 1])) return false
    hooks?.log?.('📤 Reel partagé.')
  }
  await sleep(4000) // laisse le partage se finaliser
  // Vérifié : toujours sur la page de partage (Share + Tag people / Add location…) = rien n'est parti.
  {
    const sp = await readScreenWords(key, deviceId)
    if (sp && sp.words.some(o => /^(share|partager)$/i.test(o.text) && o.cy > sp.H * 0.8) && sp.words.some(o => /^(tag|location|audience|rename|draft)$/i.test(o.text))) {
      hooks?.log?.('❌ Share sans effet (toujours sur la page de partage) → non publié'); return false
    }
  }
  await dismissPopups(key, deviceId, hooks) // ferme une éventuelle fenêtre post-partage (pas toujours là)
  // action RÉUSSIE : Instagram n'est pas fermé (enchaînement post → warm-up → post sur le même compte, demande du
  // propriétaire) ; il n'est fermé qu'après un échec ou avant de changer de compte (mode avion)
  hooks?.log?.('🏠 Retour à l’accueil.')
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(1200)
  return true
}

// Publication par le mode POST : galerie « New post » (la vidéo la plus récente est en 1re case,
// déjà pré-sélectionnée) → Next (haut-droite) → [popup « shared as reels » → OK] → éditeur →
// Next → écran de légende → légende → Share. On n'appuie sur Share QUE si l'écran de légende /
// partage est reconnu (sinon abandon : jamais de post à moitié).
const CAPTION_MARK = [/^caption[.…]*$/i, /^l[ée]gende[.…]*$/i]
/** Galerie « New reel » ouverte DIRECTEMENT par l'action iRemoTech `open_app` cible `instagram_reel` (vérifié en vrai
 *  le 25/11/2026 sur STEVIE4) : plus de « + », de feuille « Create » ni de barre POST / REEL. 3 colonnes de cases hautes
 *  sous « Recents », appareil photo en 1re case ; pastille blanche « Cancel » = sélection multiple active → un tap la
 *  coupe (sinon le tap sur la vidéo la cocherait au lieu de l'ouvrir). Tap sur la vidéo la plus récente = éditeur.
 *  Renvoie null si la galerie n'est pas reconnue (l'appelant passe alors par le +). */
async function postViaReelGallery(key: string, deviceId: string, A: typeof REEL_ANCHORS, caption: string | undefined, hooks?: VisionHooks, location?: LocTarget, stay?: boolean, trial?: boolean): Promise<boolean | null> {
  let scr: Awaited<ReturnType<typeof readScreenWords>> = null
  for (let round = 0; round < 3; round++) {
    if (!await openAppChecked(key, deviceId, 'instagram_reel', hooks)) return null
    await sleep(1500)
    scr = await readScreenWords(key, deviceId)
    // 1re ouverture de la galerie sur un iPhone : accès aux photos / à la caméra demandé → accordé PAR LES RÈGLES, puis la
    // galerie est rouverte proprement (un tap sur l'alerte peut avoir touché une vignette dessous)
    if (!scr || round === 2 || !photoPromptShown(scr.words, scr.W, scr.H)) break
    await grantPhotoAccessIfAsked(key, deviceId, hooks)
    await sleep(1500)
  }
  if (scr && !newReelGallery(scr.words, scr.H) && await dismissIgInfoSheet(key, deviceId, hooks)) { await sleep(1500); scr = await readScreenWords(key, deviceId) }
  // ancien brouillon rouvert (éditeur avec sa barre d'outils, ou page de partage) → abandonné, puis la galerie
  if (scr && !newReelGallery(scr.words, scr.H) && (editorToolsY(scr.words, scr.H) != null || sharePageShown(scr.words, scr.W, scr.H) || scr.words.some(o => /^(trim|pinch)$/i.test(o.text)))) {
    if (await discardReelDraft(key, deviceId, hooks)) scr = await readScreenWords(key, deviceId)
  }
  if (!scr || !newReelGallery(scr.words, scr.H)) { hooks?.log?.('   galerie « New reel » directe non reconnue → passage par le +'); return null }
  hooks?.log?.('🎞️ Galerie « New reel » ouverte directement')
  // GALERIE VIDE (aucune vignette) = Instagram ne voit pas les photos de l'iPhone (accès refusé — vu le 30/11/2026 sur 3
  // iPhones : « Next » cherché 12 fois dans une galerie noire, puis Apple Music ouvert par un tap à l'aveugle) ou la
  // vidéo n'est pas encore dans la pellicule. Réparé si possible (Réglages iOS), sinon rien n'est tapé.
  let g = reelGrid(scr.words, scr.W, scr.H)
  if (reelGalleryEmpty(scr.words, g.gridTop, [await cellLuma(scr.shot, g, 0, scr.H), await cellLuma(scr.shot, g, 1, scr.H), await cellLuma(scr.shot, g, 2, scr.H)])) {
    hooks?.log?.('   ⚠ galerie vide : Instagram ne montre aucune vidéo de cet iPhone')
    let fixed = await grantPhotoAccessIfAsked(key, deviceId, hooks) || photoJustGranted(deviceId, 30_000)
    if (!fixed) fixed = await brainGrantPhotos(key, deviceId, hooks)
    if (!fixed) await sleep(6000)   // vidéo peut-être pas encore arrivée dans la pellicule
    scr = await openAppChecked(key, deviceId, 'instagram_reel', hooks) ? (await sleep(2000), await readScreenWords(key, deviceId)) : null
    const still = !scr || !newReelGallery(scr.words, scr.H) ? null : (g = reelGrid(scr.words, scr.W, scr.H), reelGalleryEmpty(scr.words, g.gridTop, [await cellLuma(scr.shot, g, 0, scr.H), await cellLuma(scr.shot, g, 1, scr.H), await cellLuma(scr.shot, g, 2, scr.H)]))
    if (still === null || !scr) { hooks?.log?.('   galerie « New reel » non retrouvée après la vérification → passage par le +'); return null }
    if (still) {
      const n = (EMPTY_GALLERY.get(deviceId) ?? 0) + 1
      EMPTY_GALLERY.set(deviceId, n)
      hooks?.log?.(`❌ galerie toujours vide : Instagram ne voit aucune vidéo de cet iPhone (accès aux photos refusé ?) → ${n > 1 ? 'rien n’est publié' : 'essai par le +'}`)
      // 1re fois : le chemin du « + » connaît l'écran « Please allow access to your photos » ; ensuite on n'insiste plus
      return n > 1 ? false : null
    }
    hooks?.log?.('   ✓ les vidéos de l’iPhone sont visibles')
  }
  EMPTY_GALLERY.delete(deviceId)
  const { W, H } = scr
  // sélection multiple active (pastille BLANCHE à droite de « Recents ») → la couper
  const pill = await meanLuma(scr.shot, 0.74, (g.recY - 0.02 * H) / H, 0.94, (g.recY + 0.02 * H) / H)
  if (pill > 170) { hooks?.log?.('   sélection multiple active → coupée'); await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.83 * W), y: g.recY }); await sleep(1500) }
  /** Case du média le plus récent (juste après l'appareil photo s'il est là) et ce qu'elle contient. */
  const locate = async (s: NonNullable<typeof scr>) => {
    const gg = reelGrid(s.words, s.W, s.H)
    const cam = (await meanLuma(s.shot, 0.03, (gg.gridTop + gg.rowH * 0.2) / s.H, 0.3, (gg.gridTop + gg.rowH * 0.8) / s.H)) < 60
    const c = cam ? 1 : 0
    return { gg, cam, c, video: await cellIsVideo(s.shot, s.words, { x0: gg.cw * c, x1: gg.cw * (c + 1), y0: gg.gridTop, y1: gg.gridTop + gg.rowH }, s.W, s.H) }
  }
  let at = await locate(scr)
  // VÉRIFIÉ : c'est une VIDÉO (durée sur la vignette). Sinon la vidéo envoyée n'est pas encore là → on l'attend.
  // (durée non lue : l'IA donne un second avis tout de suite, puis une dernière fois avant d'abandonner)
  if (!at.video) at.video = await brainSeesVideo(scr, at.c, 3, hooks)
  for (let k = 0; !at.video && k < MEDIA_WAITS.length; k++) {
    if (hooks?.shouldStop?.()) return false
    hooks?.log?.(`   ⏳ le média le plus récent de la pellicule n’est pas une vidéo : la vidéo envoyée n’est pas encore arrivée → ${MEDIA_WAITS[k] / 1000} s puis relecture`)
    await sleep(MEDIA_WAITS[k])
    const again = await openAppChecked(key, deviceId, 'instagram_reel', hooks) ? (await sleep(2000), await readScreenWords(key, deviceId)) : null
    if (!again || !newReelGallery(again.words, again.H)) continue
    scr = again
    at = await locate(again)
  }
  if (!at.video) at.video = await brainSeesVideo(scr, at.c, 3, hooks)
  if (!at.video) { hooks?.log?.(`❌ ${MEDIA_NOT_ARRIVED}`); return false }
  g = at.gg
  const camera = at.cam, cell = at.c
  const pt = { x: Math.round(g.cw * (cell + 0.5)), y: Math.round(g.gridTop + g.rowH / 2) }
  hooks?.log?.(`🎞️ Vidéo la plus récente (${camera ? 'case après l’appareil photo' : '1re case'}, durée lue) → tap (${pt.x}, ${pt.y})`)
  await sendAction(key, deviceId, { type: 'tap', x: pt.x, y: pt.y })
  await sleep(3500)
  return finishPostFromGallery(key, deviceId, W, H, A, caption, hooks, 'Vidéo publiée (REEL)', false, location, stay, trial)
}
// ── Le média visé est-il bien une VIDÉO ? ───────────────────────────────────────────────────────────────────────
// Vu par le propriétaire le 03/12/2026 : une PHOTO de Story publiée en Reel, avec la description du Reel. La vidéo
// envoyée n'était pas encore dans la pellicule (iRemoTech accepte le fichier, rien ne dit quand il arrive sur l'iPhone)
// et le posting tapait « le média le plus récent » sans regarder ce que c'était : la photo de Story restée en 1re place.
// Dans les galeries d'Instagram, une VIDÉO porte sa durée (« 0:06 ») en bas de sa vignette ; une photo n'en a jamais.
// Règle : pas de durée lue sur la case visée → on attend la vidéo, et si elle n'arrive pas, RIEN n'est publié.
export type CellRect = { x0: number; x1: number; y0: number; y1: number }
const DURATION = /^\d{1,2}[:.]\d{2}$/
/** Une durée de vidéo est lue dans ce rectangle de l'écran (une case de galerie). Pure. */
export function durationInRect(words: { text: string; cx: number; cy: number }[], r: CellRect): boolean {
  return words.some(o => DURATION.test(o.text) && o.cx >= r.x0 && o.cx <= r.x1 && o.cy >= r.y0 && o.cy <= r.y1)
}
/** La case `r` d'une galerie montre une VIDÉO : durée lue par la lecture de l'écran entier (`words`), sinon par deux
 *  lectures resserrées sur le bas de la case (texte blanc isolé, puis tons inversés). Essayé sur de vraies captures
 *  (galeries « Add to story » et « New post », 26 écrans sans galerie) : toutes les vidéos reconnues, aucune photo ni
 *  aucun autre écran pris pour une vidéo. */
export async function cellIsVideo(shot: string, words: { text: string; cx: number; cy: number }[], r: CellRect, W: number, H: number): Promise<boolean> {
  if (durationInRect(words, r)) return true
  const h = r.y1 - r.y0
  const cropX: [number, number] = [Math.max(0, r.x0 / W), Math.min(1, r.x1 / W)]
  const cropY: [number, number] = [Math.max(0, (r.y0 + h * 0.7) / H), Math.min(1, (r.y1 + h * 0.03) / H)]
  for (const o of [{ whiteText: true }, { threshold: 200, invert: true }]) {
    const ws = await ocrWords(shot, '0123456789:', { cropX, cropY, scale: 4, psms: ['7', '6'], ...o })
    if (ws.some(w => /^\d{1,2}:\d{2}$/.test(w.text))) return true
  }
  return false
}
/** SECOND AVIS quand aucune durée n'est LUE sur la case (vignette très claire : durée blanche sur fond blanc) : l'IA
 *  regarde la capture, sans rien taper. true seulement si elle voit nettement une durée de vidéo sur cette case — une
 *  vraie vidéo n'est donc pas refusée à tort, et une photo ne passe pas (« pas sûr » = non). Sans IA : false. */
async function brainSeesVideo(s: { shot: string; words: { text: string; cx: number; cy: number }[]; W: number; H: number }, col: number, cols: number, hooks?: VisionHooks): Promise<boolean> {
  if (!hasVisionBrain() || hooks?.shouldStop?.()) return false
  const pos = ['first (leftmost)', 'second', 'third', 'fourth'][col] ?? `number ${col + 1}`
  const act = await askBrain(s.shot, s.words, s.W, s.H, `Do NOT tap anything. This is an Instagram media gallery: a grid of thumbnails with ${cols} columns under "Recents". Look ONLY at the ${pos} thumbnail of the FIRST row of that grid. Answer done ONLY if that thumbnail clearly shows a video duration label (such as 0:06 or 1:02) in its bottom-right corner. If it shows no duration label (it is a photo), if it is the camera tile, or if you are not sure, answer stop.`).catch(() => null)
  if (act?.kind !== 'done') return false
  hooks?.log?.(`   ✓ c’est bien une vidéo (durée vue par ${visionBrainName()})`)
  return true
}
/** Attentes (ms) avant de relire la galerie quand la vidéo envoyée n'y est pas encore : 3 relectures, ~40 s en tout. */
const MEDIA_WAITS = [8000, 12000, 20000]
export const MEDIA_NOT_ARRIVED = 'la vidéo envoyée n’est pas arrivée dans la pellicule de l’iPhone (le média le plus récent est une photo) → rien n’est publié'
export const STORY_MEDIA_NOT_ARRIVED = 'le média envoyé n’est pas arrivé dans la pellicule de l’iPhone (le plus récent est un autre fichier) → rien n’est publié'

/** Grille de la galerie « New reel » : 3 colonnes de cases hautes sous « Recents ». Pure. */
export function reelGrid(words: { text: string; cy: number }[], W: number, H: number): { recY: number; cw: number; gridTop: number; rowH: number } {
  const rec = words.find(o => /^recents?$/i.test(o.text) && o.cy < H * 0.4)
  const recY = rec ? rec.cy : Math.round(0.242 * H)
  const cw = W / 3
  return { recY, cw, gridTop: recY + Math.round(0.04 * H), rowH: cw * 1.75 }
}
/** Luminosité moyenne du cœur d'une case de la 1re rangée (0 = noir). */
const cellLuma = (shot: string, g: { gridTop: number; rowH: number }, col: number, H: number) =>
  meanLuma(shot, (col + 0.15) / 3, (g.gridTop + g.rowH * 0.2) / H, (col + 0.85) / 3, (g.gridTop + g.rowH * 0.8) / H)
/** Galerie « New reel » sans aucun média : les deux cases après l'appareil photo sont NOIRES, la 1re case n'est pas une
 *  vignette claire (appareil photo ou noir) et aucune durée de vidéo (« 0:06 ») n'est lue dans la grille.
 *  `luma` = luminosité moyenne des 3 cases de la 1re rangée. Pure. */
export function reelGalleryEmpty(words: { text: string; cy: number }[], gridTop: number, luma: [number, number, number]): boolean {
  if (words.some(o => /^\d{1,2}[:.]\d{2}$/.test(o.text) && o.cy > gridTop)) return false
  return luma[0] < 60 && luma[1] < 12 && luma[2] < 12
}
// Nombre de fois DE SUITE où la galerie d'un iPhone est restée vide. À 2, les posts de cet iPhone s'arrêtent avec un
// message clair (au lieu de retenter chaque post pendant ~8 minutes).
const EMPTY_GALLERY = new Map<string, number>()
export const photoBlocked = (deviceId: string) => (EMPTY_GALLERY.get(deviceId) ?? 0) >= 2
export const PHOTO_BLOCKED_MSG = 'Instagram n’a pas accès aux photos de cet iPhone (Réglages › Instagram › Photos › Accès complet)'
/** Accès aux photos refusé et écran non reconnu par les règles : l'IA suit le lien d'Instagram vers les Réglages iOS, puis
 *  les règles y cochent l'accès complet. true = accès rendu (Instagram relancé par iOS). */
async function brainGrantPhotos(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  if (!hasVisionBrain() || hooks?.shouldStop?.()) return false
  hooks?.log?.(`🧠 ${visionBrainName()} : Instagram ne voit pas les photos → recherche du lien vers les Réglages…`)
  await brainNavigate(key, deviceId, 'Instagram has NO access to the photo library of this iPhone (its gallery is empty). Tap the link or button on this screen that enables photo library access (for example "Enable library access", "Allow access", "Open settings", "Go to settings") so that the iOS Settings page of Instagram opens. If iOS shows a permission alert, choose "Allow Full Access". Never choose "Limit Access", "Select Photos", "None" or "Don\'t Allow". Answer done as soon as the iOS Settings app is on screen. If nothing on this screen can enable photo access, answer stop.', hooks, 3, { allowPhotos: true })
  if (photoJustGranted(deviceId, 20_000)) return true
  const scr = await readScreenWords(key, deviceId)
  // page Instagram des Réglages iOS (« Allow Instagram to Access » : Photos, Camera, Microphone, Siri & Search…)
  const marks = new Set((scr?.words ?? []).map(o => o.text.toLowerCase().replace(/[^a-z]/g, '')).filter(t => /^(siri|notifications|cellular|microphone|background|language|tracking)$/.test(t)))
  if (!scr || marks.size < 2 || !scr.words.some(o => /^photos$/i.test(o.text))) return false
  const ok = await settingsGrantAllPhotos(key, deviceId, hooks)
  if (ok) { PHOTO_GRANTED_AT.set(deviceId, Date.now()); await sleep(6000) }
  return ok
}
/** Galerie « New reel » (titre en haut + « Recents »). Pure. */
export function newReelGallery(words: { text: string; cy: number }[], H: number): boolean {
  return words.some(o => /^new$/i.test(o.text) && o.cy < H * 0.12) && words.some(o => /^reels?$/i.test(o.text) && o.cy < H * 0.12) && words.some(o => /^recents?$/i.test(o.text) && o.cy < H * 0.4)
}

async function postViaPostMode(key: string, deviceId: string, W: number, H: number, A: typeof REEL_ANCHORS, caption: string | undefined, hooks?: VisionHooks, location?: LocTarget, stay?: boolean, trial?: boolean): Promise<boolean> {
  await sleep(1800) // la galerie se charge
  // a. Vidéo la plus récente : 1re case de la grille, juste sous « Récents » (x = 1/8 de la largeur :
  //    dans la 1re case en 3 comme en 4 colonnes). Sans repère, on garde la pré-sélection d'Instagram.
  // La vidéo la plus récente = 1re vignette portant une DURÉE (« 0:06 ») sous « Récents » : sur un iPhone normal
  // la 1re case est l'APPAREIL PHOTO (la taper ouvrait la caméra).
  // La plus récente = la case juste APRÈS l'appareil photo (1re case), choisie par POSITION et toujours tapée :
  // la pré-sélection d'Instagram reprend parfois une ANCIENNE vidéo (vu en vrai le 22/11/2026 : 0:06 au lieu de 0:14).
  const rec = await findWordPoint(key, deviceId, [/^recents?$/i, /^r[ée]cents?$/i], hooks, { minY: 0.25, maxY: 0.85, tries: 3 })
  if (!rec) { hooks?.log?.('❌ grille « Recents » introuvable → rien n’est publié'); return false }
  const gridTop = rec.y + Math.round(0.076 * W)
  const gshot = await snapRetry(key, deviceId)
  const cw = W / GRID_COLS
  const camera = gshot ? (await meanLuma(gshot, 0.03, (gridTop + cw * 0.15) / H, 0.22, (gridTop + cw * 0.85) / H)) < 60 : true
  const cell = camera ? 1 : 0
  const pt = gridCellPoint(cell, gridTop, W)
  // VÉRIFIÉ : la case visée est une VIDÉO (durée sur sa vignette, cases carrées). Une photo ici = la vidéo envoyée
  // n'est pas arrivée : une photo ne part jamais à la place d'un Reel.
  const cellRect = { x0: cw * cell, x1: cw * (cell + 1), y0: gridTop, y1: gridTop + cw }
  let lastShot = gshot
  let isVideo = !!gshot && (await cellIsVideo(gshot, [], cellRect, W, H) || await brainSeesVideo({ shot: gshot, words: [], W, H }, cell, GRID_COLS, hooks))
  for (let k = 0; !isVideo && k < MEDIA_WAITS.length; k++) {
    if (hooks?.shouldStop?.()) return false
    hooks?.log?.(`   ⏳ le média le plus récent de la pellicule n’est pas une vidéo : la vidéo envoyée n’est pas encore arrivée → ${MEDIA_WAITS[k] / 1000} s puis relecture`)
    await sleep(MEDIA_WAITS[k])
    const again = await snapRetry(key, deviceId)
    if (again) lastShot = again
    isVideo = !!again && await cellIsVideo(again, [], cellRect, W, H)
  }
  if (!isVideo && lastShot && lastShot !== gshot) isVideo = await brainSeesVideo({ shot: lastShot, words: [], W, H }, cell, GRID_COLS, hooks)
  if (!isVideo) { hooks?.log?.(`❌ ${MEDIA_NOT_ARRIVED}`); return false }
  hooks?.log?.(`🎞️ Vidéo la plus récente (${camera ? 'case après l’appareil photo' : '1re case'}, durée lue) → tap (${pt.x}, ${pt.y})`)
  await sendAction(key, deviceId, { type: 'tap', x: pt.x, y: pt.y })
  await sleep(1800)
  return finishPostFromGallery(key, deviceId, W, H, A, caption, hooks, 'Vidéo publiée (POST)', false, location, stay, trial)
}

/** Éditeur photo : musique présente ? Le bouton « Audio » (1er de la barre d'outils) affiche la POCHETTE du morceau
 *  une fois une musique ajoutée → son libellé « Audio » disparaît (Text / Overlay / Filter restent). Pure. */
export function editorHasMusic(words: { text: string; cy: number }[], H: number): boolean {
  const tools = words.filter(o => o.cy > H * 0.8 && o.cy < H * 0.9)
  return tools.some(o => /^(overlay|filter|text)$/i.test(o.text)) && !tools.some(o => /^audio$/i.test(o.text))
}

/** Ajoute une musique dans l'éditeur photo : la « Suggested audio » d'Instagram (pastille en haut → + → Add),
 *  sinon bouton Audio → un des 1ers morceaux « For you » → flèche →. Vérifié à l'écran. */
async function addSuggestedMusic(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (hooks?.shouldStop?.()) return false
    const scr = await readScreenWords(key, deviceId)
    if (!scr) return false
    const { words, W, H } = scr
    if (editorHasMusic(words, H)) { hooks?.log?.('   ✓ musique présente'); return true }
    const sugg = words.find(o => /^suggested$/i.test(o.text) && o.cy < H * 0.15)
    if (sugg) {
      hooks?.log?.('🎵 Musique suggérée par Instagram → +')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.754 * W), y: Math.max(Math.round(0.06 * H), sugg.cy - Math.round(0.011 * H)) })
    } else {
      const au = words.find(o => /^audio$/i.test(o.text) && o.cy > H * 0.8 && o.cy < H * 0.9)
      if (!au) { hooks?.log?.('   ⚠ bouton Audio introuvable'); return false }
      hooks?.log?.('🎵 Pas de suggestion → Audio › « For you »')
      await sendAction(key, deviceId, { type: 'tap', x: au.cx, y: au.cy - Math.round(0.016 * H) })
      await sleep(3500)
      const list = await readScreenWords(key, deviceId)
      // lignes de morceaux = sous-titres « Artiste · 30K reels · 1:55 » ; on prend l'un des 3 premiers (varie entre comptes)
      const rows = (list?.words ?? []).filter(o => /^reels?$/i.test(o.text) && o.cy > H * 0.2).sort((a, b) => a.cy - b.cy)
        .filter((o, i, a) => i === 0 || o.cy - a[i - 1].cy > 20)
      const row = rows[Math.floor(Math.random() * Math.min(3, rows.length))]
      const y = row ? row.cy - Math.round(0.032 * H) : Math.round(0.305 * H)
      hooks?.log?.(`   morceau ${row ? rows.indexOf(row) + 1 : 1} de la liste → aperçu`)
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.4 * W), y })
      await sleep(3000)
      hooks?.log?.('   ✓ choisir ce morceau (→)')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.9 * W), y: Math.round(0.946 * H) })
      await sleep(3000)
      continue
    }
    await sleep(3000)
    // feuille de découpe : « Cancel … Add » → Add (haut-droite de la feuille)
    const sh = await readScreenWords(key, deviceId)
    const add = sh?.words.find(o => /^(add|ajouter|done|ok)$/i.test(o.text) && o.cx > W * 0.6 && o.cy > H * 0.3 && o.cy < H * 0.7)
    hooks?.log?.('   ✓ « Add »')
    await sendAction(key, deviceId, { type: 'tap', x: add ? add.cx : Math.round(0.897 * W), y: add ? add.cy : Math.round(0.457 * H) })
    await sleep(2500)
  }
  const fin = await readScreenWords(key, deviceId)
  const ok = !!fin && editorHasMusic(fin.words, fin.H)
  hooks?.log?.(ok ? '   ✓ musique ajoutée' : '❌ musique non ajoutée')
  return ok
}

/** Mots « stables » d'un écran (lettres, 3 caractères et plus, sans la barre d'état) pour comparer deux lectures. Pure. */
export function screenKey(words: { text: string }[]): string[] {
  return [...new Set(words.map(o => o.text.toLowerCase().replace(/[^a-zà-ÿ]/g, '')).filter(t => t.length >= 3))].sort()
}
/** Deux lectures du MÊME écran (l'OCR varie un peu d'une capture à l'autre) : au moins 4 mots et 80 % en commun. Un
 *  écran presque sans texte (éditeur vidéo plein cadre) n'est jamais déclaré « identique ». Pure. */
export function sameScreen(a: string[], b: string[]): boolean {
  if (a.length < 4 || b.length < 4) return false
  const sb = new Set(b), common = a.filter(t => sb.has(t)).length
  return common / Math.max(a.length, b.length) >= 0.8
}

// Fin commune Vidéo / Carrousel : galerie « New post » (médias choisis) → Next → éditeur → Next → légende → Share.
async function finishPostFromGallery(key: string, deviceId: string, W: number, H: number, A: typeof REEL_ANCHORS, caption: string | undefined, hooks: VisionHooks | undefined, doneLabel: string, music = false, location?: LocTarget, stay = false, trial = false): Promise<boolean> {
  // b. Avancer jusqu'à l'écran de légende : Next en haut-droite (texte) ou en bas-droite (bouton bleu).
  let atCaption = false
  let regalleried = 0
  let prev: string[] | null = null, stuck = 0
  for (let step = 0; step < 11 && !atCaption; step++) {
    if (hooks?.shouldStop?.()) return false
    const shot = await snapRetry(key, deviceId)
    if (!shot) { await sleep(800); continue }
    const words = withJoined([
      ...await ocrWords(shot, undefined, { threshold: null, scale: 2, psms: ['11'] }),
      ...await ocrWords(shot, undefined, { threshold: null, invert: true, scale: 2, psms: ['11'] }),
    ])
    // Instagram fermé tout seul (écran d'accueil) : on arrête ce post, JAMAIS de tap à l'aveugle sur les icônes
    if (homeScreenShown(words)) { hooks?.log?.('❌ Instagram s’est fermé tout seul (écran d’accueil) → post abandonné, rien de publié'); return false }
    // une AUTRE app est à l'écran (Apple Music ouvert par un tap sur le Dock, vu le 30/11/2026) → on arrête tout de suite
    if (!music && otherAppOpened(words)) { hooks?.log?.('❌ une autre app qu’Instagram est à l’écran → post abandonné, rien de publié'); return false }
    // alerte iOS ou demande d'accès aux photos par-dessus le créateur → réglée par les règles, puis l'écran est relu
    if (photoPromptShown(words, W, H)) { await grantPhotoAccessIfAsked(key, deviceId, hooks); await sleep(1200); if (step < 9) continue }
    // même écran que la fois d'avant malgré le tap : au 3e tap sans effet on arrête de taper (vu le 30/11/2026 : « Next »
    // tapé 12 fois à position fixe sur un écran qui ne bougeait pas, ~3 min perdues par post)
    const now = screenKey(words)
    stuck = prev && sameScreen(prev, now) ? stuck + 1 : 0
    prev = now
    if (stuck >= 3 && !editsPromo(words)) { hooks?.log?.('   l’écran ne change plus malgré les taps → on arrête de taper'); break }
    // Feuille « Sharing posts » (1re publication : compte public, réutilisation) → gros bouton bleu OK
    if (words.some(o => /^sharing$/i.test(o.text)) && words.some(o => /^posts?$/i.test(o.text) && o.cy > H * 0.3)) {
      hooks?.log?.('   feuille « Sharing posts » → OK')
      // OK = gros bouton bleu JUSTE AU-DESSUS du lien bleu « Manage settings » (le lien fausse le centre du bleu)
      const ok = words.find(o => /^ok$/i.test(o.text) && o.cy > H * 0.6)
      const manage = words.find(o => /^manage$/i.test(o.text) && o.cy > H * 0.6)
      const blue = ok || manage ? null : await findBlueButton(shot, 0.7, 0.88, 0.05, 0.95)
      const y = ok ? ok.cy : manage ? manage.cy - Math.round(0.067 * H) : blue ? blue.cy : Math.round(0.85 * H)
      await sendAction(key, deviceId, { type: 'tap', x: ok ? ok.cx : Math.round(W / 2), y })
      await sleep(1800); continue
    }
    // Pub « Edits: Video Editor » (app Edits de Meta, « Get » / App Store) posée sur l'éditeur (vu le 26/11/2026 sur
    // SEDRA6/7/9 : Next introuvable, post abandonné) → fermée (✕ / « Not now »), JAMAIS « Get » ni l'App Store
    const edits = editsPromo(words)
    if (edits) {
      hooks?.log?.('   pub « Edits: Video Editor » → fermée')
      const close = words.find(o => /^(not|cancel|close|dismiss)$/i.test(o.text) && o.cy > edits.cy - H * 0.3)
      const x = words.find(o => /^[x×✕]$/i.test(o.text) && o.cy < edits.cy && o.cy > edits.cy - H * 0.25 && o.cx < W * 0.3)
      if (close || x) await sendAction(key, deviceId, { type: 'tap', x: (close ?? x)!.cx, y: (close ?? x)!.cy })
      else await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.max(Math.round(edits.cy - H * 0.06), Math.round(H * 0.1)), x2: Math.round(W / 2), y2: Math.round(H * 0.98), duration_ms: 300 })
      await sleep(1800)
      let still = await readScreenWords(key, deviceId)
      // ✕ de la feuille en haut à gauche, juste au-dessus du titre « Edits » (ce que l'IA a tapé en vrai sur SEDRA7)
      const e2 = still ? editsPromo(still.words) : null
      if (still && e2) { await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.07 * still.W), y: Math.max(Math.round(e2.cy - 0.055 * still.H), 10) }); await sleep(1800); still = await readScreenWords(key, deviceId) }
      if (still && editsPromo(still.words)) await rescue(key, deviceId, 'Close the "Edits: Video Editor" app promotion (tap its X / close / "Not now"). NEVER tap "Get", "Open" or anything that opens the App Store.',
        async () => { const r = await readScreenWords(key, deviceId); return !!r && !editsPromo(r.words) }, hooks)
      continue
    }
    // Revenu sur la galerie « New reel » (onglets STORY / REEL en bas) : la vidéo n'est pas ouverte → on la retape
    // (avant : « Next » tapé à l'aveugle en boucle dans la galerie, post abandonné — SEDRA9 le 26/11/2026)
    // (titre « New reel » à ~8 % de la hauteur : la limite à 8 % le ratait une fois sur deux → 12 % comme `newReelGallery`)
    if (words.some(o => /^new$/i.test(o.text) && o.cy < H * 0.12) && words.some(o => /^reels?$/i.test(o.text) && o.cy < H * 0.12) && words.some(o => /^(story|instants|live)$/i.test(o.text) && o.cy > H * 0.85)) {
      // la vidéo ne s'ouvre pas depuis la galerie (galerie vide, vignette pas encore chargée) : JAMAIS de « Next » à
      // l'aveugle ici (il n'y en a pas dans cette galerie) → on s'arrête, rien n'est publié
      if (regalleried >= 2) { hooks?.log?.('❌ la vidéo ne s’ouvre pas depuis la galerie « New reel » → rien n’est publié'); return false }
      regalleried++
      hooks?.log?.('   revenu sur la galerie « New reel » → vidéo la plus récente retapée')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(W / 2), y: Math.round(0.446 * H) })
      await sleep(3500); prev = null; continue
    }
    // Page « Reels and Remix controls » ouverte par erreur (lien « Manage settings ») → croix en haut à gauche
    if (words.some(o => /^remix$/i.test(o.text) && o.cy < H * 0.1) && words.some(o => /^controls$/i.test(o.text) && o.cy < H * 0.1)) {
      hooks?.log?.('   réglages « Reels and Remix » ouverts par erreur → fermeture (✕)')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.08 * W), y: Math.round(0.064 * H) })
      await sleep(1800); continue
    }
    if (words.some(o => CAPTION_MARK.some(p => p.test(o.text)))) { atCaption = true; break }
    // PAGE DE PARTAGE déjà atteinte (« Tag people / Add location / Save draft ») même si « caption » n'est pas lu : on s'arrête
    // là. Avant, le script y cherchait encore « Next » et tapait le bouton BLEU du bas… qui est Share → Reel publié SANS
    // légende, puis retenté (vu le 27/11/2026 sur STEVIE4 @haann.arose).
    if (sharePageShown(words, W, H)) { hooks?.log?.('   page de partage atteinte (légende non lue à l’écran) → saisie de la légende'); atCaption = true; break }
    // Fenêtre « première fois » à un seul OK (« Find your vibe »…) qui masque l'éditeur
    const first = !words.some(o => /^reels?[.!]?$/i.test(o.text)) ? firstTimeOkTap(words, W, H) : null
    if (first) {
      hooks?.log?.('   fenêtre d’information Instagram → OK')
      await sendAction(key, deviceId, { type: 'tap', x: first.x, y: first.y })
      await sleep(1500); continue
    }
    // Popup « Video posts are now shared as reels » / « … partagées en tant que reels » → OK
    // (petit « OK » blanc sur bouton BLEU : OCR recadré, sinon le bouton bleu de la popup).
    if (words.some(o => /^reels?[.!]?$/i.test(o.text)) && words.some(o => /^(shared|partag[ée]e?s?)$/i.test(o.text))) {
      hooks?.log?.('   popup « vidéos partagées en reels » → OK')
      // (le bouton OK peut être tout en bas, ~90 % de la hauteur, sur iPhone normal ; lien « Go to settings » juste dessous)
      if (!await findTapText(key, deviceId, [/^ok[.!]?$/i], hooks, { label: 'OK', tries: 1, cropY: [0.25, 0.97] })) {
        const blue = await findBlueButton(shot, 0.25, 0.94, 0.1, 0.9)
        if (blue) await sendAction(key, deviceId, { type: 'tap', x: blue.cx, y: blue.cy })
      }
      await sleep(1500); continue
    }
    // Éditeur vidéo (« Edit video » + Audio / Text / Captions en bas) : bouton « Next → » bleu en bas à droite
    // éditeur reconnu aussi à sa pastille « Suggested audio » (haut) ou à « Swipe up to edit » quand l'OCR rate les outils
    const edHint = (words.some(o => /^sug+[ge]?[ae]?sted$/i.test(o.text) && o.cy < H * 0.14) && words.some(o => /^audio$/i.test(o.text) && o.cy < H * 0.14)) || words.some(o => /^swipe$/i.test(o.text) && o.cy > H * 0.7)
    const toolsY = editorToolsY(words, H) ?? (edHint ? Math.round(H * 0.888) : null)
    const inEditor = toolsY != null || (words.some(o => /^edit$/i.test(o.text) && o.cy > H * 0.85) && words.some(o => /^(audio|captions|overlay|voice)$/i.test(o.text) && o.cy > H * 0.75))
    if (inEditor) {
      // Musique obligatoire (post photo) : ajoutée et vérifiée AVANT de quitter l'éditeur, sinon rien n'est publié
      if (music && !editorHasMusic(words, H)) {
        if (!await addSuggestedMusic(key, deviceId, hooks)) { hooks?.log?.('❌ pas de musique → rien n’est publié (container suivant)'); return false }
        continue
      }
      // « Next → » TOUJOURS sous la barre d'outils (bouton bleu cherché sous ses libellés), jamais à hauteur fixe
      const pt = toolsY != null ? await editorNextPoint(shot, toolsY, W, H) : await (async () => { const b = await findBlueButton(shot, 0.86, 0.99, 0.55, 1); return b ? { x: b.cx, y: b.cy } : { x: Math.round(0.82 * W), y: Math.round(0.925 * H) } })()
      hooks?.log?.(`   éditeur vidéo → « Next → » (${pt.x}, ${pt.y})`)
      await sendAction(key, deviceId, { type: 'tap', x: pt.x, y: pt.y })
      await sleep(3500)
      const after = await readScreenWords(key, deviceId)
      if (after && editorToolsY(after.words, after.H) != null) { hooks?.log?.('   éditeur toujours affiché → double tap'); await doubleTap(key, deviceId, pt.x, pt.y); await sleep(3500) }
      // un outil ouvert par erreur (Overlay, Captions…) : panneau par-dessus l'éditeur → on le referme (✕ / Cancel / Done)
      else if (after && after.words.some(o => /^(overlay|captions|voice|text)$/i.test(o.text) && o.cy < after.H * 0.2)) {
        hooks?.log?.('   outil de l’éditeur ouvert par erreur → fermé')
        if (!await findTapText(key, deviceId, [/^(cancel|done|close)$/i], hooks, { label: 'Cancel', tries: 1 })) await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.08 * W), y: Math.round(0.07 * H) })
        await sleep(1800)
      }
      continue
    }
    // Écran DÉJÀ lu ci-dessus : si « Next » y est (haut ou bas à droite), on le tape tout de suite — avant, deux nouvelles
    // captures + OCR relisaient exactement le même écran (~6-10 s perdues par post). Sinon, recherche ciblée (1 essai).
    const seen = words.find(o => /^(next|suivant)$/i.test(o.text) && ((o.cy < H * 0.14 && o.cx > W * 0.55) || (o.cy > H * 0.8 && o.cx > W * 0.5)))
    if (seen) {
      hooks?.log?.(`   « Next » lu → tap (${seen.cx}, ${seen.cy})`)
      await sendAction(key, deviceId, { type: 'tap', x: seen.cx, y: seen.cy })
      await sleep(step === 0 ? 3000 : 4500); continue
    }
    let top = await findTapText(key, deviceId, [/^next$/i, /^suivant$/i], hooks, { label: 'Next (haut)', tries: 1, minX: 0.55, cropY: [0, 0.14] })
    // écran « New post » (iPhone normal) : « Next » violet sur noir en haut à droite, souvent illisible → position connue
    if (!top && words.some(o => /^new$/i.test(o.text) && o.cy < H * 0.07) && words.some(o => /^post$/i.test(o.text) && o.cy < H * 0.07)) {
      hooks?.log?.(`   écran « New post » → Next en haut à droite (${Math.round(0.9 * W)}, ${Math.round(0.034 * H)})`)
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.9 * W), y: Math.round(0.034 * H) }); top = true
    }
    if (!top && !await tapButton(key, deviceId, [/^next$/i, /^suivant$/i], A.nextBtn, W, H, hooks, [0.80, 1], 'Next (bas)', 1, [0.5, 1])) return false
    await sleep(step === 0 ? 3000 : 4500) // l'éditeur charge la vidéo
  }
  if (!atCaption) atCaption = await rescue(key, deviceId, 'Reach the final page of this Instagram post where the caption field ("Write a caption" / "Add a caption") and the Share button are shown: tap Next or the arrow to advance. NEVER tap Share or Post.',
    async () => { const r = await readScreenWords(key, deviceId); return !!r && r.words.some(o => CAPTION_MARK.some(p => p.test(o.text))) }, hooks)
  if (!atCaption) { hooks?.log?.('❌ écran de légende non atteint → rien n’est publié (container suivant)'); return false }
  EMPTY_GALLERY.delete(deviceId)   // la vidéo est dans l'éditeur : Instagram voit bien les photos de l'iPhone
  // page de partage atteinte = zone à risque : un échec à partir d'ici n'est JAMAIS retenté (double publication possible)
  PUBLISH_TAPPED.add(deviceId)
  // c. Légende : tap sur « Write a caption… » → saisie → OK/Done (haut-droite) s'il apparaît.
  if (caption && caption.trim()) {
    hooks?.log?.('✏️ Saisie de la légende…')
    const f = await findWordPoint(key, deviceId, CAPTION_MARK, hooks, { tries: 2 })
    await sendAction(key, deviceId, { type: 'tap', x: f ? f.x : Math.round(A.captionField.x * W), y: f ? f.y : Math.round(A.captionField.y * H) })
    await sleep(1400)
    await typeRich(key, deviceId, caption.trim())
    await sleep(900)
    // (plus de recherche du mot « OK » : c'est une coche bleue sans texte, la boucle ci-dessous la tape directement — ~4 s gagnées)
    // Éditeur « Caption » encore ouvert (un hashtag en fin de texte ouvre des suggestions, vu en vrai) → OK, vérifié.
    for (let k = 0; k < 3; k++) {
      const ce = await readScreenWords(key, deviceId)
      if (!ce || !await captionEditorShown(ce)) break
      hooks?.log?.('   éditeur de légende encore ouvert → ✓ (haut-droite)')
      await tapCaptionCheck(key, deviceId, W, H, ce.shot)
      await sleep(1500)
    }
  }
  // c bis. Localisation (ville du marché du compte) — jamais bloquante : sans elle, on publie quand même.
  if (location && !await addLocationByVision(key, deviceId, location, hooks)) {
    hooks?.log?.('   📍 2e essai de localisation…')
    await addLocationByVision(key, deviceId, location, hooks)
  }
  // d. Partager (bouton bleu en bas), puis VÉRIFIÉ : la page de partage (Share + Tag people / Add location…) doit
  //    avoir disparu. Sinon on retape, et au bout de 3 essais : non publié (plus jamais annoncé à tort).
  // Toujours sur la page de partage = titre « New reel / New post » en haut OU bouton « Share » en bas à droite.
  // (Le petit texte « People you share this content with… » sous la localisation contient aussi « share » : ignoré.)
  // Éditeur de légende encore ouvert par-dessus (souvent avec la liste des hashtags suggérés après un « #… » final) :
  // on le ferme par la coche bleue en haut à droite avant de taper Share (vu en vrai le 24/11/2026).
  const closeCaptionEditor = async () => {
    for (let j = 0; j < 2; j++) {
      const ce = await readScreenWords(key, deviceId)
      // aperçu plein écran du média (tap sur la miniature) → Done, sinon Share est introuvable (STEVIE7, 25/11/2026)
      const pv = ce ? mediaPreviewDone(ce.words, ce.W, ce.H) : null
      if (pv) { hooks?.log?.('   aperçu plein écran du média → Done'); await sendAction(key, deviceId, { type: 'tap', x: Math.round(pv.x), y: Math.round(pv.y) }); await sleep(1500); continue }
      if (!ce || !await captionEditorShown(ce)) return
      hooks?.log?.('   éditeur de légende encore ouvert → ✓ (haut-droite)')
      await tapCaptionCheck(key, deviceId, W, H, ce.shot) // jamais Share ici : la liste des hashtags suggérés est dessous
      await sleep(1800)
    }
  }
  // État APRÈS un tap sur Share, lu jusqu'à 3 fois (une capture ratée ne veut PAS dire « pas publié ») :
  // true = toujours sur la page de partage / éditeur / fenêtre audio ; false = parti (bandeau « Posting… », fil…) ;
  // null = écran illisible 3 fois.
  const stillOnShare = async (): Promise<boolean | null> => {
    for (let t = 0; t < 3; t++) {
      const sp = await readScreenWords(key, deviceId)
      if (!sp) { await sleep(1500); continue }
      if (sp.words.some(o => /^(posting|uploading)[.…]*$/i.test(o.text) && o.cy < sp.H * 0.5)) return false
      return originalAudioSheet(sp.words) || sharePageShown(sp.words, sp.W, sp.H) || await captionEditorShown(sp)
    }
    return null
  }
  await closeCaptionEditor()
  // c ter. Reel d'essai : interrupteur « Trial » allumé ET vérifié, sinon RIEN n'est publié (jamais un Reel normal à la place)
  if (trial && !await enableTrialByVision(key, deviceId, hooks)) return false
  if (DRY_RUN.has(deviceId)) return dryRunStop(key, deviceId, hooks)
  PUBLISH_TAPPED.add(deviceId)
  let shared = false
  for (let k = 0; k < 3 && !shared; k++) {
    if (k) {
      // On ne retape Share QUE si on voit vraiment encore la page de partage (sinon risque de double post / faux échec)
      const st = await stillOnShare()
      if (st === false) { shared = true; break }
      if (st === null) { hooks?.log?.('   ⚠ écran illisible après Share → considéré comme publié (jamais retapé : risque de double post)'); shared = true; break }
      hooks?.log?.(`   toujours sur la page de partage → nouveau tap sur Share (${k + 1}/3)`)
      await closeCaptionEditor()
    }
    if (!await tapButton(key, deviceId, [/^share$/i, /^partager$/i], A.shareBtn, W, H, hooks, [0.9, 1], 'Share', 3, [0.5, 1])) {
      // Share introuvable : soit on n'est plus sur la page (déjà parti au tap précédent), soit vraiment bloqué
      if (k && await stillOnShare() === false) { shared = true; break }
      return false
    }
    await sleep(4000)
    // Fenêtre « Update on your original audio » (vue en vrai le 22/11/2026) : le Reel attend → bouton bleu « Share »
    // de la fenêtre (choix par défaut d'Instagram).
    let audioSeen = false
    for (let j = 0; j < 2; j++) {
      const sh = await readScreenWords(key, deviceId)
      if (!sh || !originalAudioSheet(sh.words)) break
      audioSeen = true
      // le bouton bleu plein « Share » DE LA FENÊTRE (jamais « Turn off and share » juste dessous)
      const sw = audioSheetShareWord(sh.words, sh.H)
      const blue = sw ? null : (await findBlueButton(sh.shot, 0.8, 0.93)) ?? (await findBlueButton(sh.shot, 0.55, 0.98))
      hooks?.log?.(`   fenêtre « ${aboutReelsSheet(sh.words) ? 'About Reels' : 'Update on your original audio'} » → Share${j ? ' (2e essai)' : ''}${sw ? '' : blue ? ` (bouton bleu ${blue.cx}, ${blue.cy})` : ' (position par défaut)'}`)
      await sendAction(key, deviceId, { type: 'tap', x: sw ? sw.cx : blue ? blue.cx : Math.round(W / 2), y: sw ? sw.cy : blue ? blue.cy : Math.round(0.886 * H) })
      await sleep(4000)
    }
    // fenêtre toujours là → l'IA confirme la fenêtre (jamais le Share de la page : risque de double post)
    if (audioSeen) {
      const still = await readScreenWords(key, deviceId)
      if (still && originalAudioSheet(still.words)) await rescue(key, deviceId, 'Confirm the sheet shown after Share ("Update on your original audio" or "About Reels") by tapping ITS blue "Share" button (inside the sheet). Do not tap anything else.',
        async () => { const r = await readScreenWords(key, deviceId); return !!r && !originalAudioSheet(r.words) }, hooks)
    }
    let st = await stillOnShare()
    // fenêtre audio encore à l'écran : on ne retape PAS le Share de la page (elle reviendrait ; double post possible)
    if (st === true) { const r = await readScreenWords(key, deviceId); if (r && originalAudioSheet(r.words)) { hooks?.log?.('❌ fenêtre « original audio » non validée → non publié (Share de la page jamais retapé)'); return false } }
    // fenêtre audio validée : Instagram a ACCEPTÉ le Share → on attend que la page parte, mais on ne retape JAMAIS
    // le Share de la page (sinon double publication possible)
    if (audioSeen && st === true) {
      for (let t = 0; t < 3 && st === true; t++) { await sleep(4000); st = await stillOnShare() }
      if (st === true) { hooks?.log?.('❌ page de partage toujours là après la fenêtre « original audio » → arrêt sans retaper Share (vérifie le profil)'); return false }
    }
    shared = st !== true
    if (st === null) hooks?.log?.('   ⚠ écran illisible après Share → considéré comme publié (jamais retapé : risque de double post)')
  }
  if (!shared) { hooks?.log?.('❌ Share sans effet (toujours sur la page de partage) → non publié'); return false }
  hooks?.log?.(`📤 ${doneLabel}.`)
  // Bandeau « Posting… » en haut du fil : on ne quitte pas Instagram tant que l'envoi n'est pas fini (max ~90 s)
  for (let k = 0; k < 15; k++) {
    if (hooks?.shouldStop?.()) break
    const scr = await readScreenWords(key, deviceId)
    if (!scr || !scr.words.some(o => /^(posting|publication|envoi|uploading)[.…]*$/i.test(o.text) && o.cy < scr.H * 0.5)) break
    if (k === 0) hooks?.log?.('   ⏳ envoi en cours (« Posting… »)…')
    await sleep(5000)
  }
  await dismissPopups(key, deviceId, hooks)
  if (stay) {
    // session : le compte reposte juste après → on reste dans Instagram (onglet Accueil), le scroll part d'ici
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(TAB.home.x * W), y: Math.round(TAB.y * H) })
    await sleep(1200)
    return true
  }
  // action RÉUSSIE : Instagram n'est pas fermé (enchaînement post → warm-up → post sur le même compte, demande du
  // propriétaire) ; il n'est fermé qu'après un échec ou avant de changer de compte (mode avion)
  hooks?.log?.('🏠 Retour à l’accueil.')
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(1200)
  return true
}

// ── Localisation (page de partage) : « Add location » → recherche « Ville, Pays » → la BONNE ligne → Add ─────────
// Relevé en vrai le 22/11/2026 (NOJB) : 1re fois, fenêtre « Content tagged with a location will appear on the map »
// → OK ; feuille « Locations » avec « Search » (jamais « Turn on Location Services ») ; la 1re ligne n'est pas
// forcément la ville (« Paris » → « Paris Las Vegas ») ; une ligne tapée ouvre « Map preview » → bouton « Add ».
export type LocTarget = { q: string; city: RegExp; region: RegExp; label: string; first?: RegExp }

/** Ligne de résultat = nom de la ville ET pays / État sur la même ligne, sous le champ de recherche, et la ligne
 *  COMMENCE par la ville (vu en vrai : « Miami, Florida » donnait d'abord « West Miami, Florida »). Pure. */
export function locationRow(words: { text: string; cx: number; cy: number }[], loc: { city: RegExp; region: RegExp; first?: RegExp }, belowY: number): { x: number; y: number } | null {
  const cities = words.filter(o => o.cy > belowY && loc.city.test(o.text)).sort((a, b) => a.cy - b.cy)
  const ok: { x: number; y: number; plain: boolean }[] = []
  for (const c of cities) {
    const line = words.filter(o => Math.abs(o.cy - c.cy) < 12).sort((a, b) => a.cx - b.cx)
    const ri = line.findIndex(o => o !== c && o.cx > c.cx && loc.region.test(o.text.replace(/[,.]$/, '')))
    if (ri < 0) continue
    if (!(loc.first ?? loc.city).test(line[0].text)) continue // un mot avant la ville (« West », « North »…) : autre lieu
    // « Frankfurt, Germany » (rien après le pays) = la ville ; « Frankfurt Germany Temple » = un lieu (vu en vrai)
    ok.push({ x: c.cx, y: c.cy, plain: ri === line.length - 1 })
  }
  // Résultat sur DEUX lignes : nom de la ville seul (titre), pays / État sur la ligne grise juste dessous
  // (« Berlin » / « Germany » — vu en vrai le 25/11/2026 : « Berlin, Germany absent des résultats »)
  if (!ok.length) for (const c of cities) {
    const line = words.filter(o => Math.abs(o.cy - c.cy) < 12)
    if (line.length > 3 || !(loc.first ?? loc.city).test(line.sort((a, b) => a.cx - b.cx)[0].text)) continue
    const sub = words.filter(o => o.cy > c.cy + 8 && o.cy < c.cy + 40 && Math.abs(o.cx - c.cx) < 220)
    if (sub.some(o => loc.region.test(o.text.replace(/[,.]$/, '')))) ok.push({ x: c.cx, y: c.cy, plain: true })
  }
  const best = ok.find(o => o.plain) ?? ok[0]
  return best ? { x: best.x, y: best.y } : null
}

/** Lieu DÉJÀ posé sur la page de partage : ligne avec la ville ou le pays sous « Tag people », et plus de ligne « Add
 *  location ». Pure. */
export function locationAlreadySet(words: { text: string; cx: number; cy: number }[], loc: { city: RegExp; region: RegExp }, H: number): boolean {
  const addLoc = words.some(o => /^location$/i.test(o.text) && words.some(a => /^add$/i.test(a.text) && Math.abs(a.cy - o.cy) < 12 && a.cx < o.cx))
  if (addLoc) return false
  const isPlace = (o: { text: string }) => loc.city.test(o.text) || loc.region.test(o.text.replace(/[,.]$/, ''))
  // repère 1 : juste sous « Tag people »
  const tag = words.find(o => /^tag$/i.test(o.text) && words.some(p => /^people$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12))
  if (tag && words.some(o => o.cy > tag.cy && o.cy < tag.cy + H * 0.12 && isPlace(o))) return true
  // repère 2 : juste AU-DESSUS du texte « People you share this content with can see the location… » (page défilée :
  // « Tag people » n'est plus à l'écran — vu en vrai : 2e essai « Add location introuvable » alors que le lieu était posé)
  const note = words.find(o => /^people$/i.test(o.text) && words.some(p => /^share$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12 && p.cx > o.cx))
  return !!note && words.some(o => o.cy < note.cy && o.cy > note.cy - H * 0.1 && isPlace(o))
}

/** Alerte iOS « Allow “Instagram” to use your location? » (Allow Once / While Using / Don't Allow) : on refuse
 *  toujours (la recherche de ville marche sans la position). true si traitée. */
export function locationAlertDontAllow(words: { text: string; cx: number; cy: number }[]): { x: number; y: number } | null {
  const t = (o: { text: string }) => o.text.toLowerCase().replace(/[^a-z']/g, '')
  if (!words.some(o => t(o) === 'location' || t(o) === 'locationservices') || !words.some(o => /^(allow|once|while)$/.test(t(o)))) return null
  const d = words.find(o => /^(don't|dont)$/.test(t(o)))
  return d ? { x: d.cx + 25, y: d.cy } : null
}
/** Ajoute la localisation sur la page de partage. true si posée et vérifiée ; sinon referme proprement (Cancel) et
 *  renvoie false : la publication continue SANS localisation (jamais bloquée pour ça). */
export async function addLocationByVision(key: string, deviceId: string, loc: LocTarget, hooks?: VisionHooks): Promise<boolean> {
  const s0 = await readScreenWords(key, deviceId)
  if (!s0) return false
  const { W, H } = s0
  const tap = (x: number, y: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(x), y: Math.round(y) })
  if (locationAlreadySet(s0.words, loc, H)) { hooks?.log?.(`   ✓ localisation déjà posée (${loc.label})`); return true }
  hooks?.log?.(`📍 Localisation : ${loc.label}…`)
  // 1. ligne « Add location » (sous « Tag people », souvent hors écran → on fait défiler la page de partage)
  let row: { x: number; y: number } | null = null
  let closeTries = 0
  for (let k = 0; k < 3 && !row; k++) {
    const scr = k || closeTries ? await readScreenWords(key, deviceId) : s0
    const lw = scr?.words.find(o => /^location$/i.test(o.text) && o.cy > H * 0.25 && o.cy < H * 0.9 && scr.words.some(a => /^add$/i.test(a.text) && Math.abs(a.cy - o.cy) < 12 && a.cx < o.cx))
    if (lw) { row = { x: lw.cx, y: lw.cy }; break }
    // « Add location » pas lu, mais « Tag people » visible : la ligne du lieu est juste en dessous (≈ 7,5 % de la hauteur)
    const tg = scr?.words.find(o => /^tag$/i.test(o.text) && o.cy > H * 0.25 && o.cy < H * 0.82 && scr.words.some(p => /^people$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12))
    if (tg && scr && !locationAlreadySet(scr.words, loc, H) && !(await captionEditorShown(scr))) { hooks?.log?.('   « Add location » non lu → ligne sous « Tag people »'); row = { x: Math.round(0.35 * W), y: Math.round(tg.cy + 0.075 * H) }; break }
    // aperçu plein écran du média ouvert par erreur (tap sur la miniature) → Done, puis on relit la page
    const pv = scr ? mediaPreviewDone(scr.words, W, H) : null
    if (pv) { hooks?.log?.('   aperçu plein écran du média → Done'); await tap(pv.x, pv.y); await sleep(1500); k--; if (++closeTries > 3) break; continue }
    // éditeur de légende encore ouvert (liste des hashtags suggérés) : JAMAIS de défilement ici → coche ✓ d'abord
    if (scr && await captionEditorShown(scr)) {
      hooks?.log?.('   éditeur de légende encore ouvert → ✓ (haut-droite)')
      await tapCaptionCheck(key, deviceId, W, H, scr.shot); await sleep(1600); k--; if (++closeTries > 3) break; continue
    }
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(0.78 * H), x2: Math.round(W / 2), y2: Math.round(0.42 * H), duration_ms: 500 })
    await sleep(1200)
  }
  if (!row) { hooks?.log?.('   ⚠ ligne « Add location » introuvable → publication sans localisation'); return false }
  await tap(row.x, row.y)
  await sleep(2800)
  // Fermeture SÛRE de la feuille de lieu : « Cancel » (anciennes versions) OU croix ✕ en haut à droite, à la hauteur du
  // titre « Locations » ; sinon on la glisse vers le bas. VÉRIFIÉE (vu en vrai le 24/11/2026 : la feuille restait
  // ouverte, champ vide, et bloquait toute la session).
  const cancel = async () => {
    for (let k = 0; k < 3; k++) {
      const c = await readScreenWords(key, deviceId)
      if (!c) { await sleep(800); continue }
      const title = c.words.find(o => /^locations?$/i.test(o.text) && o.cy < H * 0.25)
      const cw = c.words.find(o => /^cancel$/i.test(o.text) && o.cy < H * 0.2)
      const search = c.words.some(o => o.text.replace(/[^a-z]/gi, '').toLowerCase() === 'search' && o.cy < H * 0.45)
      const mapPreview = c.words.some(o => /^preview$/i.test(o.text)) && c.words.some(o => /^map$/i.test(o.text))
      const pv = mediaPreviewDone(c.words, W, H)
      if (pv) { await tap(pv.x, pv.y); await sleep(1500); continue }
      if (!title && !cw && !search && !mapPreview) return // plus de feuille : page de partage (la miniature dit « Preview » : ignorée)
      if (cw) await tap(cw.cx, cw.cy)
      else if (title && k < 2) await tap(0.9 * W, title.cy)          // croix ✕ alignée sur le titre
      else await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(0.2 * H), x2: Math.round(W / 2), y2: Math.round(0.9 * H), duration_ms: 300 })
      await sleep(1600)
    }
  }
  // 2. fenêtre « … will appear on the map » (1re fois) → OK, puis champ « Search »
  let search: { x: number; y: number } | null = null
  let sheetOpen = false
  for (let k = 0; k < 5 && !search; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (!scr) { await sleep(800); continue }
    const la = locationAlertDontAllow(scr.words)
    if (la) { hooks?.log?.('   alerte iOS « utiliser votre position » → Don’t Allow'); await doubleTap(key, deviceId, Math.round(la.x), Math.round(la.y)); await sleep(1800); continue }
    if (scr.words.some(o => /^map$/i.test(o.text)) && scr.words.some(o => /^tagged$/i.test(o.text))) {
      const ok = firstTimeOkTap(scr.words, W, H)
      const blue = ok ? null : await findBlueButton(scr.shot, 0.75, 0.97)
      hooks?.log?.('   fenêtre « location … on the map » → OK')
      await tap(ok ? ok.x : blue ? blue.cx : W / 2, ok ? ok.y : blue ? blue.cy : 0.888 * H)
      await sleep(1800); continue
    }
    // « Search » peut être lu avec le curseur collé (« |Search ») → mot nettoyé
    if (scr.words.some(o => /^locations$/i.test(o.text) && o.cy < H * 0.1)) sheetOpen = true
    const sw = scr.words.find(o => o.text.replace(/[^a-z]/gi, '').toLowerCase() === 'search' && o.cy < H * 0.45)
    if (sw) search = { x: sw.cx, y: sw.cy }
    else {
      // autre fenêtre « première fois » avec un OK au centre → OK
      const ok = firstTimeOkTap(scr.words, W, H)
      if (ok) { hooks?.log?.('   fenêtre Instagram → OK'); await tap(ok.x, ok.y); await sleep(1800) } else await sleep(1000)
    }
  }
  // feuille « Locations » ouverte mais « Search » mal lu (curseur, bulle Paste/AutoFill) → position connue du champ
  if (!search && sheetOpen) search = { x: 0.3 * W, y: 0.314 * H }
  if (!search) { hooks?.log?.('   ⚠ recherche de lieu introuvable → publication sans localisation'); await cancel(); return false }
  await tap(Math.max(search.x, Math.round(W * 0.45)), search.y)
  await sleep(1200)
  await typeRich(key, deviceId, loc.q)
  // la saisie se fait lettre par lettre (vu en vrai : « Miami, Fl… » encore en cours) et la liste montre d'abord les
  // anciennes suggestions → on attend que le dernier mot de la recherche soit dans le champ, puis que la liste suive
  const lastWord = loc.q.split(/[\s,]+/).filter(Boolean).pop()!.toLowerCase()
  const waitTyped = async (): Promise<'done' | 'partial' | 'empty'> => {
    let seen = false
    for (let k = 0; k < 10; k++) {
      await sleep(1000)
      const f = await readScreenWords(key, deviceId)
      const row = f?.words.filter(o => Math.abs(o.cy - search!.y) < 18 && !/^search$/i.test(o.text.replace(/[^a-z]/gi, ''))) ?? []
      if (row.some(o => o.text.toLowerCase().replace(/[^a-zäöüß]/g, '') === lastWord.replace(/[^a-zäöüß]/g, ''))) return 'done'
      if (row.some(o => /[a-z]{2,}/i.test(o.text))) seen = true
    }
    return seen ? 'partial' : 'empty'
  }
  // champ resté VIDE après 10 s (la saisie n'a pas pris) → on retape le champ et la ville, une seule fois.
  // (Vérifier trop tôt retapait pendant la frappe : « Stuttgart, GermanyStuttgart… » → aucun résultat, vu le 24/11/2026.)
  if (await waitTyped() === 'empty') {
    hooks?.log?.('   champ de recherche resté vide → nouvelle saisie')
    await tap(Math.max(search.x, Math.round(W * 0.45)), search.y); await sleep(1200)
    await typeRich(key, deviceId, loc.q)
    await waitTyped()
  }
  await sleep(1300)
  // 3. la bonne ligne (ville + pays/État, commençant par la ville), jamais la 1re au hasard
  let pt: { x: number; y: number } | null = null
  for (let k = 0; k < 3 && !pt; k++) {
    const scr = await readScreenWords(key, deviceId)
    const la = scr ? locationAlertDontAllow(scr.words) : null
    if (la) { hooks?.log?.('   alerte iOS « utiliser votre position » → Don’t Allow'); await doubleTap(key, deviceId, Math.round(la.x), Math.round(la.y)); await sleep(1800); continue }
    if (scr) pt = locationRow(scr.words, loc, search.y + 15)
    if (!pt) await sleep(1500)
  }
  if (!pt) { hooks?.log?.(`   ⚠ « ${loc.label} » absent des résultats → publication sans localisation`); await cancel(); return false }
  await clearAssistiveTouch(key, deviceId, hooks)
  await tap(Math.round(W * 0.5), pt.y)   // milieu de la ligne (toute la ligne est cliquable), jamais le bord gauche
  // 4. « Map preview » → bouton « Add » (bleu, en bas) — la feuille met un peu de temps à monter
  for (let k = 0; k < 4; k++) {
    await sleep(k ? 1200 : 1000)
    const mp = await readScreenWords(key, deviceId)
    if (!mp?.words.some(o => /^preview$/i.test(o.text))) continue
    const addW = mp.words.find(o => /^add$/i.test(o.text) && o.cy > H * 0.85)
    const blue = addW ? null : await findBlueButton(mp.shot, 0.85, 1)
    await tap(addW ? addW.cx : blue ? blue.cx : W / 2, addW ? addW.cy : blue ? blue.cy : 0.942 * H)
    break
  }
  // 5. vérifié : retour sur la page de partage, la ligne du lieu remplace « Add location » (relu jusqu'à 4 fois)
  let set = false
  for (let k = 0; k < 5 && !set; k++) {
    await sleep(k ? 1200 : 800)
    const v = await readScreenWords(key, deviceId)
    set = !!v && (locationAlreadySet(v.words, loc, H) || (sharePageShown(v.words, W, H) && v.words.some(o => loc.region.test(o.text.replace(/[,.]$/, '')) || loc.city.test(o.text)) && !v.words.some(o => /^(locations|search)$/i.test(o.text))))
  }
  if (set) { hooks?.log?.(`   ✓ localisation : ${loc.label}`); return true }
  hooks?.log?.('   ⚠ localisation non confirmée → publication sans');
  await cancel()
  return false
}

// ── Mise en place du compte ouvert : photo de profil + bio, via Profil › Edit profile ─────────────────────────────
// Écrans relevés en vrai le 22/11/2026 (NOJB) : bouton « Edit profile » sous les compteurs ; en haut la photo
// (tap → feuille « Choose from library / Import from Facebook / Take photo ») ; galerie « Cancel · Library · Done »,
// grille 4 colonnes sous « Recents », 1re case = appareil photo, la photo la plus récente déjà sélectionnée ;
// ligne « Bio » → éditeur « Bio » avec « Done » en haut à droite.
async function openEditProfile(key: string, deviceId: string, W: number, H: number, hooks?: VisionHooks): Promise<boolean> {
  const tap = (x: number, y: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(x), y: Math.round(y) })
  for (let k = 0; k < 6; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (scr && editProfileShown(scr.words, H)) return true
    // feuille des comptes restée ouverte après la bascule (« Add Instagram » / « Meta Account settings », vu en vrai le
    // 26/11/2026 sur SEDRA1) → fermée par un tap au-dessus de la feuille, sinon « Edit profile » reste caché
    if (scr?.words.some(o => /^(meta|add)$/i.test(o.text) && o.cy > H * 0.6) && scr.words.some(o => /^(instagram|account)$/i.test(o.text) && o.cy > H * 0.6)) {
      hooks?.log?.('   liste des comptes encore ouverte → fermée')
      // glissée vers le bas depuis le haut de la feuille (un tap en haut retombait sur le nom du compte et la ROUVRAIT)
      const top = Math.min(...scr.words.filter(o => o.cy > H * 0.35).map(o => o.cy))
      await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.max(Math.round(top - 0.04 * H), Math.round(0.4 * H)), x2: Math.round(W / 2), y2: Math.round(0.99 * H), duration_ms: 300 })
      await sleep(1800); continue
    }
    // page « Complete your profile » (compte récent) = équivalent d'« Edit profile » (photo, Bio…)
    if (scr?.words.some(o => /^complete$/i.test(o.text) && o.cy < H * 0.25) && scr.words.some(o => /^bio$/i.test(o.text)) && scr.words.some(o => /^(name|username|pronouns|picture|avatar)$/i.test(o.text))) return true
    // bouton « Edit profile » : plus bas qu'avant quand le profil a un lien en bio + « Add banners » (0,6 H sur LINAGER10
    // le 12/12/2026 : « page Edit profile non atteinte ») → cherché jusqu'à 0,85 H (la barre d'onglets est à 0,945 H)
    const e = scr?.words.find(o => /^edit$/i.test(o.text) && o.cy < H * 0.85 && scr.words.some(p => /^profile$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12 && p.cx > o.cx))
    if (e) { await tap(e.cx + 20, e.cy); await sleep(3500); continue }
    // « Edit » caché par la bulle AssistiveTouch rangée sur le bord gauche (vu en vrai le 12/12/2026 sur LINAGER3 : 2 fois
    // « page Edit profile non atteinte ») → le bouton est retrouvé par son mot « profile », à gauche de « Share profile »
    const ep = scr && editProfileButton(scr.words, W, H)
    if (ep) { await tap(ep.x, ep.y); await sleep(3500); continue }
    // COMPTE RÉCENT (vu en vrai le 26/11/2026 sur SEDRA3) : pas de bouton « Edit profile » mais « 0 of 4 steps complete »
    // → page « Set up your professional account » → ligne « Complete your profile »
    const cyp = scr?.words.find(o => /^complete$/i.test(o.text) && o.cy > H * 0.3 && scr.words.some(p => /^your$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12))
    if (cyp) { hooks?.log?.('   compte récent → « Complete your profile »'); await tap(W * 0.5, cyp.cy); await sleep(3000); continue }
    const steps = scr?.words.find(o => /^steps$/i.test(o.text) && o.cy < H * 0.25)
    if (steps) { await tap(steps.cx, steps.cy); await sleep(2500); continue }
    await tap(PROFILE_XS[k % PROFILE_XS.length] * W, TAB.y * H) // onglet Profil (plusieurs positions : barre flottante ou pleine)
    await sleep(2500)
  }
  const v = await readScreenWords(key, deviceId)
  if (v && editProfileShown(v.words, H)) return true
  // l'IA prend le relais (écran inconnu, feuille, page d'un autre compte…)
  return rescue(key, deviceId, 'Open the "Edit profile" page of the CURRENT Instagram profile (Profile tab → "Edit profile" button, or "Complete your profile" for a new account). Close any sheet or popup first. Do not change any setting, do not switch account.',
    async () => { const r = await readScreenWords(key, deviceId); return !!r && editProfileShown(r.words, H) }, hooks)
}
/** Bouton « Edit profile » du profil retrouvé par son mot « profile » (moitié gauche) sur la même ligne que « Share
 *  profile » (moitié droite) — quand « Edit » est caché. Pure. */
export function editProfileButton(words: { text: string; cx: number; cy: number }[], W: number, H: number): { x: number; y: number } | null {
  const pr = words.filter(o => /^profile$/i.test(o.text) && o.cy > H * 0.15 && o.cy < H * 0.85)
  const left = pr.find(o => o.cx < W * 0.5 && pr.some(p => p.cx > W * 0.5 && Math.abs(p.cy - o.cy) < 12) && words.some(p => /^share$/i.test(p.text) && p.cx > W * 0.5 && Math.abs(p.cy - o.cy) < 12))
  return left ? { x: Math.round(left.cx), y: Math.round(left.cy) } : null
}
/** Page « Edit profile » / « Complete your profile » : ligne « Bio » ET champs du profil (Name / Username / Pronouns /
 *  Edit picture). « Bio » seul ne suffit plus (la bio du profil, ou la feuille des comptes, le faisaient croire). Pure. */
export function editProfileShown(words: { text: string; cy: number }[], H: number): boolean {
  const title = words.some(o => /^edit$/i.test(o.text) && o.cy < H * 0.08) && words.some(o => /^profile$/i.test(o.text) && o.cy < H * 0.08)
  const fields = words.some(o => /^bio$/i.test(o.text)) && words.filter(o => /^(name|username|pronouns|picture|avatar)$/i.test(o.text)).length >= 2
  return title || fields
}

/** ✓ bleu rond de la nouvelle galerie « Library » (haut-droite, vu le 26/11/2026) — lu à la couleur. */
async function blueCheckTopRight(shot: string, W: number, H: number): Promise<boolean> {
  const [r, g, b] = await pixelRgb(shot, Math.round(0.9 * W), Math.round(0.048 * H), 4)
  return b > 180 && b - r > 60 && b - g > 40
}
/** Bio relue à l'écran : au moins un des 2 premiers mots de la 1re ligne (≥ 2 lettres/chiffres, emojis ignorés). Avant, les
 *  6 premières lettres SANS espaces (« Team Matcha » → « teamma ») ne correspondaient à aucun mot lu. Pure. */
export function bioSeen(words: { text: string }[], bio: string): boolean {
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9äöüßéèàçùêâîôûñ]/g, '')
  // vrais mots (≥ 4 lettres) des premières lignes ; « 18 🇩🇪 » seul en 1re ligne n'est pas lu (vu le 26/11/2026)
  const long = bio.split('\n').slice(0, 3).join(' ').split(/\s+/).map(norm).filter(w => w.length >= 4).slice(0, 3)
  const want = long.length ? long : bio.split(/\s+/).map(norm).filter(w => w.length >= 2).slice(0, 2)
  if (!want.length) return true
  const seen = words.map(o => norm(o.text)).filter(Boolean)
  return want.some(w => seen.some(s => s === w || (w.length >= 4 && (s.includes(w) || w.includes(s) && s.length >= 4))))
}

/** Photo de profil = la photo la plus récente de la pellicule (injectée juste avant). Depuis « Edit profile ». */
async function setPfpOnEditProfile(key: string, deviceId: string, W: number, H: number, hooks?: VisionHooks): Promise<boolean> {
  const tap = (x: number, y: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(x), y: Math.round(y) })
  hooks?.log?.('🖼 Photo de profil : Edit picture › Choose from library…')
  // lien « Edit picture (or avatar) » lu à l'écran (sa place change : page « Complete your profile » plus bas), sinon la photo
  // (« Edit profile » : y ≈ 0,29 H ; « Complete your profile » : y ≈ 0,49 H — vu en vrai le 26/11/2026)
  // texte bleu parfois illisible → positions connues de la photo : « Edit profile » (0,2 H) puis « Complete your profile » (0,4 H)
  const ep = (await readScreenWords(key, deviceId))?.words.find(o => /^(picture|avatar)$/i.test(o.text) && o.cy < H * 0.6)
  const spots: [number, number][] = [...(ep ? [[ep.cx, ep.cy] as [number, number]] : []), [0.36 * W, 0.2 * H], [0.36 * W, 0.4 * H]]
  let choose: { cx: number; cy: number } | undefined, gallery = false
  for (const [x, y] of spots) {
    await tap(x, y)
    await sleep(2200)
    const sh = await readScreenWords(key, deviceId)
    // « Choose from library » : le bouton AssistiveTouch (rangé à gauche) masque parfois le « C » (vu le 26/11/2026 sur
    // SEDRA3) → aussi « hoose » ou « library », et tap au MILIEU de la ligne (toute la ligne est cliquable)
    const cw = sh?.words.find(o => /^c?hoose$/i.test(o.text) && o.cy > H * 0.4) ?? sh?.words.find(o => /^library$/i.test(o.text) && o.cy > H * 0.4 && o.cy < H * 0.9)
    if (cw) choose = { cx: Math.round(W * 0.5) - 30, cy: cw.cy }
    if (choose) break
    if (sh?.words.some(o => /^recents?$/i.test(o.text))) { gallery = true; break }   // galerie ouverte directement
    // un éditeur de champ (« Name », « Username »… avec ✓) ouvert par erreur → ‹ sans rien changer
    if (sh && !sh.words.some(o => /^bio$/i.test(o.text)) && sh.words.some(o => /^(name|username|pronouns)$/i.test(o.text) && o.cy < H * 0.12)) {
      hooks?.log?.('   éditeur ouvert par erreur → retour sans rien changer')
      await tap(0.08 * W, 0.064 * H); await sleep(1800); await discardEditIfAsked(key, deviceId, hooks)
    }
  }
  if (!choose && !gallery) {
    const got = await rescue(key, deviceId, 'Open the phone photo library to change the profile picture: on "Edit profile" tap "Edit picture or avatar" (the picture at the top), then "Choose from library" / "New profile picture". NEVER tap "Remove current picture", never create an avatar.',
      async () => { const r = await readScreenWords(key, deviceId); return !!r && r.words.some(o => /^recents?$/i.test(o.text)) }, hooks)
    if (!got) { hooks?.log?.('   ⚠ « Choose from library » introuvable'); return false }
    gallery = true
  }
  if (choose) { await tap(choose.cx + 30, choose.cy); await sleep(3000) }
  const lib = await readScreenWords(key, deviceId)
  const rec = lib?.words.find(o => /^recents?$/i.test(o.text))
  if (!lib || !rec) { hooks?.log?.('   ⚠ galerie « Library » non reconnue'); return false }
  const cw = W / 4
  await tap(cw * 1.5, rec.cy + 0.076 * W + cw * 0.45) // photo la plus récente (case après l'appareil photo)
  await sleep(1500)
  if (DRY_RUN.has(deviceId)) {
    // MODE TEST : photo choisie, puis « Cancel » (haut-gauche) au lieu de « Done » → rien n'est changé
    const lb = await readScreenWords(key, deviceId)
    const cancel = lb?.words.find(o => /^cancel$/i.test(o.text) && o.cy < H * 0.1)
    // nouvelle galerie (vue le 26/11/2026) : « ✕ · Library · ✓ bleu » au lieu de « Cancel · Library · Done »
    const ok = !!lb?.words.some(o => /^done$/i.test(o.text) && o.cy < H * 0.1) || (!!lb && await blueCheckTopRight(lb.shot, W, H))
    hooks?.log?.(ok ? '🧪 TEST : photo choisie dans la galerie → « Cancel » (rien n’est changé)' : '   ⚠ TEST : bouton « Done » de la galerie introuvable')
    await tap(cancel ? cancel.cx : 0.1 * W, cancel ? cancel.cy : 0.056 * H); await sleep(2500)
    const back = await readScreenWords(key, deviceId)
    if (!back?.words.some(o => /^bio$/i.test(o.text))) { hooks?.log?.('   ⚠ TEST : retour sur « Edit profile » non confirmé'); return false }
    return ok
  }
  const lbr = await readScreenWords(key, deviceId)
  const done = lbr?.words.find(o => /^done$/i.test(o.text) && o.cy < H * 0.1)
  // nouvelle galerie : ✓ bleu rond en haut à droite (≈ 0,9 W ; 0,048 H)
  await tap(done ? done.cx : 0.9 * W, done ? done.cy : 0.05 * H)
  await sleep(4500)
  // éventuelle feuille après la photo (partage au fil, etc.) : on ne publie rien → « Not now / Cancel »
  for (let k = 0; k < 2; k++) {
    const x = await readScreenWords(key, deviceId)
    const nn = x?.words.find(o => /^(not|cancel|skip)$/i.test(o.text) && o.cy > H * 0.3)
    if (!x || x.words.some(o => /^bio$/i.test(o.text)) || !nn) break
    await tap(nn.cx + 15, nn.cy); await sleep(2000)
  }
  // vérifiée : la photo n'est plus l'avatar gris par défaut (rose du générateur). La photo est à gauche sur « Edit
  // profile » et CENTRÉE plus bas sur « Complete your profile » (on ne regardait qu'à 0,36 W · 0,2 H → « toujours grise »
  // à tort sur les comptes récents, vu le 26/11/2026) → plusieurs points, couleur vive sur l'un d'eux = photo posée
  const v = await snapRetry(key, deviceId)
  const pts: [number, number][] = [[0.36, 0.2], [0.5, 0.2], [0.5, 0.4], [0.36, 0.4], ...(ep ? [[ep.cx / W, Math.max(0.05, ep.cy / H - 0.09)] as [number, number]] : [])]
  let grey = true
  if (v) for (const [fx, fy] of pts) {
    const [r, g, b] = await pixelRgb(v, Math.round(fx * W), Math.round(fy * H), 6)
    if (Math.max(r, g, b) - Math.min(r, g, b) > 30) { grey = false; break }
  }
  hooks?.log?.(grey ? '   ⚠ photo de profil non confirmée (toujours grise)' : '   ✓ photo de profil changée')
  return !grey
}

/** Bio : ligne « Bio » › éditeur › texte remplacé (⌘A puis saisie/collage) › Done, vérifiée. Depuis « Edit profile ». */
async function setBioOnEditProfile(key: string, deviceId: string, W: number, H: number, bio: string, hooks?: VisionHooks): Promise<boolean> {
  const tap = (x: number, y: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(x), y: Math.round(y) })
  hooks?.log?.('✏️ Bio…')
  const findBio = async () => { const r = await readScreenWords(key, deviceId); return r?.words.find(o => /^bio$/i.test(o.text) && o.cx < W * 0.3 && o.cy > H * 0.3 && o.cy < H * 0.9) }
  let b = await findBio()
  if (!b && await rescue(key, deviceId, 'Go to the "Edit profile" page of this Instagram account where the "Bio" line is visible (close any editor or popup without saving changes). Do not change anything else.',
    async () => !!await findBio(), hooks)) b = await findBio()
  if (!b) { hooks?.log?.('   ⚠ ligne « Bio » introuvable'); return false }
  await tap(W * 0.5, b.cy)
  await sleep(2500)
  await tap(W * 0.5, H * 0.16)
  await sleep(600)
  await sendAction(key, deviceId, { type: 'press', modifiers: ['gui'], key: 'a' })
  await sleep(500)
  await typeRich(key, deviceId, bio)
  await sleep(1500)
  if (DRY_RUN.has(deviceId)) {
    // MODE TEST : bio tapée et relue dans l'éditeur, puis « ‹ » / Cancel (haut-gauche) sans Done → rien n'est changé
    const ed = await readScreenWords(key, deviceId)
    const typed = !!ed && bioSeen(ed.words, bio)
    hooks?.log?.(typed ? '🧪 TEST : bio tapée et relue dans l’éditeur → annulée (rien n’est changé)' : '   ⚠ TEST : bio non relue dans l’éditeur')
    await tap(0.06 * W, 0.064 * H); await sleep(2000)
    await discardEditIfAsked(key, deviceId, hooks)
    return typed
  }
  // ✓ / Done en haut à droite : le bouton AssistiveTouch s'y pose parfois (vu le 26/11/2026 sur SEDRA4) → rangé avant,
  // puis vérifié que l'éditeur est fermé (sinon : bouton écarté du ✓ par glissement, et nouveau tap)
  await clearAssistiveTouch(key, deviceId, hooks, 'left')
  const done = (await readScreenWords(key, deviceId))?.words.find(o => /^done$/i.test(o.text) && o.cy < H * 0.1)
  const dx = done ? done.cx : 0.9 * W, dy = done ? done.cy : 0.064 * H
  await tap(dx, dy)
  await sleep(3000)
  const inEditor = (r: Awaited<ReturnType<typeof readScreenWords>>) => !!r && r.words.some(o => /^(change|font)$/i.test(o.text)) && r.words.some(o => /^\d+\/150$|^150$/.test(o.text) || /^visible$/i.test(o.text))
  for (let k = 0; k < 2 && inEditor(await readScreenWords(key, deviceId)); k++) {
    hooks?.log?.('   éditeur de bio encore ouvert → bouton AssistiveTouch écarté du ✓, nouvel essai')
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(dx), y1: Math.round(dy), x2: 30, y2: Math.round(H * 0.5), duration_ms: 700 })
    await sleep(1500); await tap(dx, dy); await sleep(2500)
  }
  const v = await readScreenWords(key, deviceId)
  const ok = !!v && v.words.some(o => /^bio$/i.test(o.text)) && bioSeen(v.words, bio)
  hooks?.log?.(ok ? '   ✓ bio enregistrée' : '   ⚠ bio non confirmée à l’écran')
  return ok
}

/** LIEN EN BIO (demande du propriétaire, 12/12/2026) : depuis « Edit profile », ligne « Links » → page « Links » → lien
 *  déjà là = rien à faire ; sinon « + Add link » (ou, avec `replace`, le 1er autre lien ouvert en « Edit link » et son
 *  adresse remplacée) → adresse tapée puis relue EN ENTIER dans le champ URL → ✓ → lien relu sur la page « Links ».
 *  Parcours relevé en vrai sur LINAGER10 le 12/12/2026 (lecture pure des écrans : irtBioLink.ts). Finit sur « Edit
 *  profile ». Mode test (DRY_RUN) : lien tapé et relu, puis annulé sans ✓. */
async function setBioLinkOnEditProfile(key: string, deviceId: string, W: number, H: number, link: string, replace: boolean, hooks?: VisionHooks): Promise<boolean> {
  const tap = (x: number, y: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(x), y: Math.round(y) })
  const back = async () => { await tap(0.1 * W, 0.064 * H); await sleep(2000) }
  const read = () => readScreenWords(key, deviceId)
  const log = (m: string) => hooks?.log?.(m)
  log(`🔗 Lien en bio : ${bioLinkKey(link)}…`)
  // 1. ligne « Links » d'« Edit profile » (sous la bio : un petit défilement si une longue bio la pousse hors de l'écran)
  let row: ReturnType<typeof editProfileLinksRow> = null
  for (let k = 0; k < 2 && !row; k++) {
    const r = await read()
    row = r ? editProfileLinksRow(r.words, W, H) : null
    if (!row && r && editProfileShown(r.words, H)) { await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(H * 0.75), x2: Math.round(W / 2), y2: Math.round(H * 0.5), duration_ms: 400 }); await sleep(1500) }
  }
  if (!row && await rescue(key, deviceId, 'Go to the "Edit profile" page of this Instagram account where the "Links" line is visible (close any editor or popup without saving changes). Do not change anything.',
    async () => { const r = await read(); return !!r && !!editProfileLinksRow(r.words, W, H) }, hooks)) { const r = await read(); row = r ? editProfileLinksRow(r.words, W, H) : null }
  if (!row) { log('   ⚠ ligne « Links » introuvable'); return false }
  await tap(W * 0.5, row.cy); await sleep(2500)
  // 2. page « Links » : lien déjà là → rien ; sinon « Add link » (ou un autre lien remplacé)
  let scr = await read()
  let page = scr ? bioLinksPage(scr.words, W, H) : null
  let editor = scr ? bioLinkEditor(scr.words, H) : null
  if (!page && !editor) { await sleep(2000); scr = await read(); page = scr ? bioLinksPage(scr.words, W, H) : null; editor = scr ? bioLinkEditor(scr.words, H) : null }
  if (!page && !editor) { log('   ⚠ page « Links » non ouverte'); await back(); return false }
  if (page) {
    if (page.links.some(l => sameBioLink(l.text, link))) { log('   ✓ lien déjà en bio : rien à changer'); await back(); return true }
    const other = page.links[0]
    if (other && replace) { log(`   autre lien en bio (${other.text}) → remplacé par le lien du compte`); await tap(W * 0.5, other.cy) }
    else {
      if (other) log(`   ${page.links.length} autre(s) lien(s) déjà en bio (${page.links.map(l => l.text).join(', ')}) → lien du compte AJOUTÉ en plus (« remplacer » non coché)`)
      await tap(page.add.cx + 20, page.add.cy)
    }
    await sleep(2500)
    scr = await read(); editor = scr ? bioLinkEditor(scr.words, H) : null
  }
  if (!editor || !scr) { log('   ⚠ écran « Add link » non ouvert'); await back(); return false }
  const cancel = async () => { await back(); await discardEditIfAsked(key, deviceId, hooks); const r = await read(); if (r && (bioLinksPage(r.words, W, H) || bioLinkEditor(r.words, H))) await back() }
  // 3. champ URL : touché, vidé si c'est un lien existant, adresse tapée puis relue EN ENTIER (la frappe d'iRemoTech
  //    arrive lettre par lettre : relue trop tôt, elle est coupée — vu en vrai)
  const pt = urlFieldPoint(scr.words, W, H)
  await tap(pt.x, pt.y); await sleep(600)
  if (editor === 'edit') { await sendAction(key, deviceId, { type: 'press', modifiers: ['gui'], key: 'a' }); await sleep(500) }
  await sendAction(key, deviceId, { type: 'text', text: bioLinkUrl(link) })
  // le point gris qu'iRemoTech laisse au DERNIER toucher se posait en plein sur l'adresse (champ touché au milieu) et
  // brouillait la lecture (vu en vrai le 12/12/2026 : 3 « lien pas relu » sur 11) → un toucher dans le blanc du bas de
  // l'écran l'en écarte (rien n'y est touchable sur « Add link » / « Edit link »)
  await sleep(1200)
  await tap(0.6 * W, 0.8 * H)
  let typed = false, last = '', same = 0
  for (let k = 0; k < 10 && !typed && same < 3; k++) {
    await sleep(1500)
    const r = await read()
    const txt = r ? urlFieldText(r.words, W, H) : ''
    typed = sameBioLink(txt, link)
    same = txt && txt === last ? same + 1 : 0; last = txt
  }
  if (!typed) { log('   ⚠ lien pas relu en entier dans le champ URL → annulé'); await cancel(); return false }
  if (DRY_RUN.has(deviceId)) { log('🧪 TEST : lien tapé et relu dans le champ URL → annulé (rien n’est changé)'); await cancel(); return true }
  // 4. ✓ en haut à droite (le bouton AssistiveTouch s'y pose parfois : rangé avant), puis lien relu sur la page « Links »
  await clearAssistiveTouch(key, deviceId, hooks, 'left')
  // l'enregistrement peut prendre quelques secondes : la page « Links » est relue jusqu'à 4 fois avant de juger, et le ✓
  // n'est touché une 2e fois que si l'éditeur est toujours là (vu en vrai : 1 « lien pas confirmé » sur 11)
  let ok = false, refused = false
  for (let k = 0; k < 2 && !ok && !refused; k++) {
    await tap(0.9 * W, 0.063 * H); await sleep(2500)
    let editorLeft = false
    for (let t = 0; t < 4 && !ok; t++) {
      if (t) await sleep(2000)
      const r = await read()
      if (!r) continue
      const pg = bioLinksPage(r.words, W, H)
      ok = (!!pg && pg.links.some(l => sameBioLink(l.text, link))) || bioLinkAddedToast(r.words)
      editorLeft = !bioLinkEditor(r.words, H)
      if (!ok && !editorLeft) { const why = bioLinkRefusal(r.words, H); if (why) { log(`   ❌ Instagram refuse le lien : « ${why} »`); refused = true; break } }
    }
    if (!ok && editorLeft) break   // éditeur fermé mais lien pas relu : jamais un 2e ✓ à l'aveugle
  }
  if (!ok) { log('   ⚠ lien pas confirmé sur la page « Links » → annulé'); await cancel(); return false }
  log('   ✓ lien en bio enregistré')
  await back()   // page « Links » → « Edit profile »
  return true
}

/** Fenêtre « Discard changes? / Unsaved changes » en quittant un éditeur → « Discard » (mode test : rien n'est gardé). */
async function discardEditIfAsked(key: string, deviceId: string, hooks?: VisionHooks): Promise<void> {
  for (let k = 0; k < 2; k++) {
    const scr = await readScreenWords(key, deviceId)
    const d = scr?.words.filter(o => /^(discard|leave)$/i.test(o.text) && o.cy > scr.H * 0.3).sort((a, b) => b.cy - a.cy)[0]
    if (!d) return
    hooks?.log?.('   modifications non enregistrées → « Discard »')
    await sendAction(key, deviceId, { type: 'tap', x: d.cx, y: d.cy }); await sleep(1800)
  }
}

/** Mise en place du compte ouvert : photo de profil (la plus récente de la pellicule) et/ou bio. */
export async function setupProfileByVision(key: string, deviceId: string, opts: { bio?: string; pfp?: boolean; link?: string; linkReplace?: boolean }, hooks?: VisionHooks): Promise<{ pfp: boolean | null; bio: boolean | null; link: boolean | null }> {
  const s0 = await readScreenWords(key, deviceId)
  if (!s0) return { pfp: null, bio: null, link: null }
  const { W, H } = s0
  if (!await openEditProfile(key, deviceId, W, H, hooks)) { hooks?.log?.('❌ page « Edit profile » non atteinte'); return { pfp: opts.pfp ? false : null, bio: opts.bio ? false : null, link: opts.link ? false : null } }
  const pfp = opts.pfp ? await setPfpOnEditProfile(key, deviceId, W, H, hooks) : null
  // la photo a pu laisser un autre écran ouvert : retour à « Edit profile » (ligne « Bio » visible) avant la bio
  // (SEDRA2, 26/11/2026 : 4 comptes « photo ✓ · bio ✗ » — deux retours ‹ à l'aveugle quittaient « Edit profile ») → UN seul
  // retour, puis réouverture complète d'« Edit profile » (onglet Profil → bouton) si on n'y est toujours pas
  if (opts.bio) {
    const cur = await readScreenWords(key, deviceId)
    if (cur && !editProfileShown(cur.words, H)) {
      // feuille posée après la photo (partage au fil…) → « Not now / Cancel », sinon un retour ‹
      const nn = cur.words.find(o => /^(not|cancel|skip)$/i.test(o.text) && o.cy > H * 0.3)
      hooks?.log?.('   retour à « Edit profile » avant la bio')
      if (nn) await sendAction(key, deviceId, { type: 'tap', x: nn.cx + 15, y: nn.cy })
      else await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.08 * W), y: Math.round(0.064 * H) })
      await sleep(1800)
      await discardEditIfAsked(key, deviceId, hooks)
      const again = await readScreenWords(key, deviceId)
      if (!again || !editProfileShown(again.words, H)) await openEditProfile(key, deviceId, W, H, hooks)
    }
  }
  const bio = opts.bio ? await setBioOnEditProfile(key, deviceId, W, H, opts.bio, hooks) : null
  // lien en bio : après la bio, toujours depuis « Edit profile » (rouvert si la bio a laissé un autre écran)
  let link: boolean | null = null
  if (opts.link) {
    const cur = await readScreenWords(key, deviceId)
    if (cur && !editProfileShown(cur.words, H)) { await discardEditIfAsked(key, deviceId, hooks); await openEditProfile(key, deviceId, W, H, hooks) }
    link = await setBioLinkOnEditProfile(key, deviceId, W, H, opts.link, !!opts.linkReplace, hooks)
  }
  await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.06 * W), y: Math.round(0.056 * H) }) // retour au profil
  await sleep(1500)
  if (DRY_RUN.has(deviceId)) await discardEditIfAsked(key, deviceId, hooks)
  // compte récent : on revient sur « Set up your professional account » → ✕ en haut à droite
  const after = await readScreenWords(key, deviceId)
  if (after?.words.some(o => /^professional$/i.test(o.text) && o.cy < H * 0.3) && after.words.some(o => /^steps$/i.test(o.text))) {
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.9 * W), y: Math.round(0.063 * H) }); await sleep(1500)
  }
  return { pfp, bio, link }
}

// ── Carrousel photo (post feed à plusieurs photos) ──────────────────────────────
// Galerie « New post » (mode POST) : grille de 4 colonnes sous « Recents » ; sur un iPhone la 1re case peut être
// l'appareil photo. Les photos sont injectées dans l'ordre INVERSE du carrousel (la 1re du carrousel en dernier =
// la plus récente, pré-cochée n°1 par Instagram), donc la photo k du carrousel est dans la case (départ + k).
// Bouton « Select » (sélection multiple) → chaque case cochée porte une pastille blanche numérotée.
export const CAROUSEL_MAX = 6 // 2 rangées visibles sans défiler la grille (défiler la grille déplace l'aperçu)
const GRID_COLS = 4

/** Case de la grille sous un point (pure). -1 hors grille. */
export function gridCellAt(x: number, y: number, gridTop: number, W: number, cols = GRID_COLS): number {
  const cw = W / cols
  if (y < gridTop || x < 0 || x >= W) return -1
  return Math.floor((y - gridTop) / cw) * cols + Math.min(cols - 1, Math.floor(x / cw))
}
/** Point à taper pour une case (haut de la case : le bas de la 2e rangée passe sous la barre des modes). Pure. */
export function gridCellPoint(idx: number, gridTop: number, W: number, cols = GRID_COLS): { x: number; y: number } {
  const cw = W / cols
  return { x: Math.round((idx % cols) * cw + cw * 0.42), y: Math.round(gridTop + Math.floor(idx / cols) * cw + cw * 0.4) }
}
/** Cases cochées d'après les pastilles blanches (pastille en haut à droite de sa case). Pure. */
export function checkedCells(disks: { cx: number; cy: number }[], gridTop: number, W: number, cols = GRID_COLS): number[] {
  const cw = W / cols
  // la pastille est dans le quart haut-droit de sa case : on recentre avant de chercher la case
  return [...new Set(disks.map(d => gridCellAt(d.cx - cw * 0.3, d.cy + cw * 0.3, gridTop, W, cols)).filter(i => i >= 0))].sort((a, b) => a - b)
}

async function readGrid(key: string, deviceId: string, hooks?: VisionHooks) {
  const scr = await readScreenWords(key, deviceId)
  if (!scr) return null
  const { words, W, H, shot } = scr
  const rec = words.find(o => /^r[ée]cents?$/i.test(o.text) && o.cy > H * 0.25 && o.cy < H * 0.85)
  if (!rec) return { scr, rec: null, gridTop: 0, checked: [] as number[] }
  const gridTop = Math.round(rec.cy + 0.076 * W)
  const disks = await findWhiteDisks(shot, gridTop / H, Math.min(1, (gridTop + 2 * (W / GRID_COLS)) / H))
  void hooks
  return { scr, rec, gridTop, checked: checkedCells(disks, gridTop, W) }
}

/** Coche `count` photos consécutives (la plus récente d'abord) en sélection multiple. Chaque tap est vérifié
 *  (pastille blanche) avant le suivant : un tap raté est refait UNE fois, jamais en double (re-taper = décocher). */
async function selectCarouselPhotos(key: string, deviceId: string, count: number, hooks?: VisionHooks): Promise<boolean> {
  let g = await readGrid(key, deviceId, hooks)
  for (let k = 0; k < 4 && (!g || !g.rec); k++) { await sleep(1200); g = await readGrid(key, deviceId, hooks) }
  if (!g || !g.rec) { hooks?.log?.('❌ galerie « New post » non reconnue (« Recents » introuvable)'); return false }
  // 1. Sélection multiple : « Select » à droite de « Recents » (devient « Cancel » une fois active)
  // État lu à la COULEUR du bouton (pastille BLANCHE « Cancel » = sélection active, sombre « Select » = inactive) :
  // l'OCR rate souvent « Cancel » (icône collée) → re-taper « Select » désactivait la sélection.
  const multiOn = async (gg: NonNullable<typeof g>) => {
    if (gg.scr.words.some(o => /cancel|annuler/i.test(o.text) && Math.abs(o.cy - gg.rec!.cy) < 25 && o.cx > gg.scr.W * 0.55)) return true
    const { W, H, shot } = gg.scr, ry = gg.rec!.cy
    return (await meanLuma(shot, 0.76, (ry - 0.006 * H) / H, 0.93, (ry + 0.006 * H) / H)) > 150 && W > 0
  }
  for (let k = 0; k < 4; k++) {
    const { words, W, H } = g!.scr
    const ry = g!.rec!.cy
    const cancel = await multiOn(g!)
    const ok = firstTimeOkTap(words, W, H)
    if (ok && words.some(o => /^share$/i.test(o.text)) && words.some(o => /^more$/i.test(o.text))) {
      hooks?.log?.('   fenêtre « Share more » → OK')
      await sendAction(key, deviceId, { type: 'tap', x: ok.x, y: ok.y }); await sleep(1500)
    } else if (cancel) break
    else {
      const sel = words.find(o => /^(select|s[ée]lectionner)$/i.test(o.text) && Math.abs(o.cy - ry) < 25 && o.cx > W * 0.55)
      hooks?.log?.('☑ Sélection multiple (« Select »)…')
      await sendAction(key, deviceId, { type: 'tap', x: sel ? sel.cx : Math.round(0.84 * W), y: sel ? sel.cy : ry })
      await sleep(1600)
      // 1re fois : fenêtre « Share more » (masque « Recents ») → OK
      const pop = await readScreenWords(key, deviceId)
      const pok = pop && pop.words.some(o => /^more$/i.test(o.text)) ? firstTimeOkTap(pop.words, pop.W, pop.H) : null
      if (pok) { hooks?.log?.('   fenêtre « Share more » → OK'); await sendAction(key, deviceId, { type: 'tap', x: pok.x, y: pok.y }); await sleep(1500) }
    }
    g = await readGrid(key, deviceId, hooks)
    if (!g || !g.rec) { hooks?.log?.('❌ galerie perdue après « Select »'); return false }
  }
  const { W, shot } = g!.scr
  if (!await multiOn(g!)) { hooks?.log?.('❌ sélection multiple non activée'); return false }
  // 2. Case de départ = celle pré-cochée (la plus récente). Sinon 1re case photo (après l'appareil photo, case sombre).
  let checked = g!.checked
  if (checked.length > 1) {
    hooks?.log?.(`   ${checked.length} cases déjà cochées → on repart d’une sélection propre`)
    for (const i of [...checked].reverse()) { const p = gridCellPoint(i, g!.gridTop, W); await sendAction(key, deviceId, { type: 'tap', x: p.x, y: p.y }); await sleep(900) }
    g = await readGrid(key, deviceId, hooks); checked = g?.checked ?? []
    if (checked.length) { hooks?.log?.('❌ impossible de décocher la sélection précédente'); return false }
  }
  let start = checked[0]
  if (start === undefined) {
    const cw = W / GRID_COLS, H = g!.scr.H
    const camera = (await meanLuma(shot, 0.04, (g!.gridTop + cw * 0.1) / H, 0.21, (g!.gridTop + cw * 0.9) / H)) < 60
    start = camera ? 1 : 0
    hooks?.log?.(`   aucune case pré-cochée → départ case ${start + 1}${camera ? ' (1re = appareil photo)' : ''}`)
  }
  if (start + count > 2 * GRID_COLS) { hooks?.log?.(`❌ ${count} photos ne tiennent pas dans les 2 rangées visibles`); return false }
  // 3. Cocher les cases dans l'ordre, chacune vérifiée
  for (let i = 0; i < count; i++) {
    const idx = start + i
    if (checked.includes(idx)) continue
    if (hooks?.shouldStop?.()) return false
    let done = false
    for (let t = 0; t < 2 && !done; t++) {
      const p = gridCellPoint(idx, g!.gridTop, W)
      hooks?.log?.(`🖼 Photo ${i + 1}/${count} → case ${idx + 1}${t ? ' (2e essai)' : ''}`)
      await sendAction(key, deviceId, { type: 'tap', x: p.x, y: p.y })
      await sleep(1100)
      const g2 = await readGrid(key, deviceId, hooks)
      if (!g2 || !g2.rec) { hooks?.log?.('❌ galerie perdue pendant la sélection'); return false }
      g = g2; checked = g2.checked
      done = checked.includes(idx)
    }
    if (!done) { hooks?.log?.(`❌ case ${idx + 1} non cochée`); return false }
  }
  const want = Array.from({ length: count }, (_, i) => start + i)
  if (checked.length !== count || !want.every(i => checked.includes(i))) { hooks?.log?.(`❌ sélection inattendue (cases ${checked.map(i => i + 1).join(', ') || 'aucune'})`); return false }
  hooks?.log?.(`   ✓ ${count} photos cochées dans l’ordre`)
  return true
}

/** Post feed CARROUSEL : `count` photos les plus récentes (injectées juste avant, dans l'ordre inverse) → légende → Share. */
export async function postCarouselByVision(key: string, deviceId: string, opts: { count: number; caption?: string; music?: boolean; location?: LocTarget; stay?: boolean; anchors?: typeof REEL_ANCHORS }, hooks?: VisionHooks): Promise<boolean> {
  const A = opts.anchors ?? REEL_ANCHORS
  const count = Math.max(1, Math.min(CAROUSEL_MAX, Math.round(opts.count)))
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('❌ écran illisible'); return false }
  let landing: Awaited<ReturnType<typeof tapCreatePlus>> = 'other'
  for (let k = 0; k < 2; k++) {
    await dismissPopups(key, deviceId, hooks)
    await dismissIgInfoSheet(key, deviceId, hooks)
    await clearAssistiveTouch(key, deviceId, hooks)
    hooks?.log?.(`➕ Ouverture du créateur (+) — carrousel de ${count} photo(s)…`)
    landing = await tapCreatePlus(key, deviceId, W, H, A.createPlus, hooks)
    if (!await grantPhotoAccessIfAsked(key, deviceId, hooks)) break
    hooks?.log?.('   Instagram relancé après l’accès aux photos → on rouvre le créateur')
  }
  if (landing !== 'post-gallery' && !await selectMode(key, deviceId, [/^post$/i, /^publication$/i, /^publier$/i], 'POST', hooks)) return false
  await sleep(1800)
  if (count > 1) { if (!await selectCarouselPhotos(key, deviceId, count, hooks)) return false }
  else hooks?.log?.('🖼 1 photo : la plus récente, pré-sélectionnée par Instagram')
  return finishPostFromGallery(key, deviceId, W, H, A, opts.caption, hooks, count > 1 ? `Carrousel de ${count} photos publié` : 'Photo publiée', opts.music !== false, opts.location, opts.stay)
}

// ── Création de compte Instagram pilotée à la VISION (début du flow) ────────────
// Écrans (Instagram EN) : « Join Instagram » → Get started → « What's your mobile
// number? » → Change (pays) → recherche « United » → United Kingdom → (si numéro
// fourni) saisie du numéro + Next. Le numéro viendra d'une API SIM (5sim) branchée
// plus tard : tant qu'aucun numéro n'est fourni, on s'arrête après le choix du pays.
export interface CreateAccountOpts {
  phoneNumber?: string        // numéro fourni par l'API SIM (sans indicatif si UK déjà sélectionné)
  searchTerm?: string         // terme tapé dans la recherche pays (défaut « United »)
  countryLabel?: RegExp       // mot distinctif du pays à cocher (défaut /kingdom/i)
  countryY?: number           // fraction de hauteur du pays dans les résultats (fallback si OCR rate)
}
/** Le container est-il « frais » (écran d'inscription « Join Instagram ») ? Vérifié AVANT d'acheter un
 *  numéro : un container déjà connecté (fil, profil) ne doit jamais faire acheter de numéro. */
export async function isSignupScreen(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  return (await rewindSignup(key, deviceId, hooks)) !== null
}

type SignupStage = 'join' | 'mobile' | 'code' | 'midway' | 'stop'

/** Container resté au milieu d'une inscription ratée (écran du code, mot de passe, date, nom…) : Instagram
 *  y revient même après fermeture. On remonte avec la flèche « < » jusqu'à l'écran du numéro (ou Join).
 *  Renvoie 'join' | 'mobile' quand on peut (re)commencer, null si ce n'est pas un écran d'inscription. */
export async function rewindSignup(key: string, deviceId: string, hooks?: VisionHooks): Promise<'join' | 'mobile' | null> {
  let st = await signupStage(key, deviceId, hooks)
  for (let i = 0; i < 7 && (st === 'code' || st === 'midway' || st === 'stop'); i++) {
    if (hooks?.shouldStop?.()) return null
    if (i === 0) hooks?.log?.(`↩ Inscription restée en cours (${st === 'code' ? 'écran du code' : 'étape intermédiaire'}) → on l’abandonne pour repartir de zéro`)
    if (st === 'stop') {
      // « Do you want to stop creating your account? » → « Stop creating account » = retour propre à Join
      const pt = await findWordPoint(key, deviceId, [/^stop$/i, /^arr[eê]ter$/i], hooks, { tries: 2, minY: 0.45, maxY: 0.7 })
      if (pt) await doubleTap(key, deviceId, Math.round(pt.x + 70), pt.y)
      await sleep(2500); st = await signupStage(key, deviceId, hooks, 2); continue
    }
    const shot = await snapRetry(key, deviceId)
    const { w: W, h: H } = shot ? await imgSize(shot) : { w: 0, h: 0 }
    if (!W || !H) break
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.065 * W), y: Math.round(0.069 * H) }) // flèche « < »
    await sleep(2200)
    st = await signupStage(key, deviceId, hooks, 2)
  }
  return st === 'join' || st === 'mobile' ? st : null
}

/** Mots lus → étape d'inscription : « join » (Join Instagram / Get started, bas de l'écran) ou « mobile »
 *  (« What's your mobile number? » : inscription commencée puis abandonnée, container toujours vierge). */
export function classifySignup(words: { text: string; cy: number }[], H: number): SignupStage | null {
  // un profil connecté n'est jamais l'inscription (« Follow some accounts to get started » contient « started »)
  if (isProfileScreen(words, H)) return null
  if (words.some(o => o.cy > H * 0.45 && /^(started|join|s.?inscrire|commencer)$/i.test(o.text.replace(/[^\p{L}']/gu, '')))) return 'join'
  const has = (re: RegExp) => words.some(o => re.test(o.text.replace(/[^\p{L}]/gu, '')))
  if (has(/^stop$/i) && has(/^creating$/i)) return 'stop'
  if (has(/^mobile$/i) && has(/^(change|changer|modifier|next|suivant)$/i)) return 'mobile'
  // « Enter the confirmation code » / « I didn't get the code »
  if (has(/^code$/i) && (has(/^confirmation$/i) || has(/^didnt$/i))) return 'code'
  // autres écrans du parcours d'inscription (titres)
  if ((has(/^create$/i) && has(/^(password|username)$/i)) || (has(/^whats$/i) && has(/^(birthday|name)$/i)) || (has(/^agree$/i) && has(/^terms$/i))) return 'midway'
  return null
}

export async function signupStage(key: string, deviceId: string, hooks?: VisionHooks, tries = 4): Promise<SignupStage | null> {
  for (let i = 0; i < tries; i++) {
    if (hooks?.shouldStop?.()) return null
    const shot = await snapRetry(key, deviceId)
    if (shot) {
      const { h: H } = await imgSize(shot)
      const wa = await ocrWords(shot, undefined, { threshold: null, scale: 2, psms: ['11'] })
      const wb = await ocrWords(shot, undefined, { threshold: null, invert: true, scale: 2, psms: ['11'] })
      const st = classifySignup([...wa, ...wb], H)
      if (st) return st
    }
    await sleep(700)
  }
  return null
}

export async function createInstagramAccountByVision(
  key: string, deviceId: string, opts: CreateAccountOpts, hooks?: VisionHooks,
): Promise<{ ok: boolean; stage: string }> {
  const searchTerm = opts.searchTerm ?? 'United'
  const countryLabel = opts.countryLabel ?? /kingdom/i
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('❌ écran illisible'); return { ok: false, stage: 'snapshot' } }
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })

  // 1. Écran « Join Instagram » → bouton bleu « Get started ».
  // NB : l'OCR renvoie les mots SÉPARÉS → on matche un mot distinctif isolé (« started »),
  // pas la chaîne « get started » (qui ne matcherait aucun mot seul).
  // Inscription déjà commencée (écran du numéro) : on reprend directement à l'étape 2.
  const stage0 = await rewindSignup(key, deviceId, hooks)
  if (!stage0) {
    hooks?.log?.('❌ Écran « Join Instagram » non détecté (container déjà connecté ?).')
    return { ok: false, stage: 'get_started' }
  }
  if (stage0 === 'mobile') hooks?.log?.('↪ Inscription déjà commencée : on reprend à l’écran du numéro.')
  else hooks?.log?.('🆕 Création de compte : « Get started »…')
  // « started » n'est QUE sur le bouton (« get » traîne dans « who get you » plus haut) ;
  // on restreint aussi à la moitié basse pour ne jamais taper le texte de description.
  // ⚠ Le tap simple sur ce bouton « marche pas » parfois (touch avalé) → on TAPE puis on
  // VÉRIFIE qu'on a avancé (écran mobile/number/Change) ; sinon on ré-appuie (double-tap +
  // ancre) jusqu'à 4 essais. On ne continue que quand l'écran suivant est bien apparu.
  let advanced = stage0 === 'mobile'
  for (let attempt = 0; attempt < 4 && !advanced; attempt++) {
    if (hooks?.shouldStop?.()) return { ok: false, stage: 'get_started' }
    // Position du bouton : OCR du mot, sinon ancre connue (bouton bleu ~80%).
    const btn = await findWordPoint(key, deviceId, [/^started$/i, /^s.?inscrire$/i, /commencer$/i], hooks, { minY: 0.6 })
    const bx = btn ? btn.x : Math.round(0.5 * W)
    const by = btn ? btn.y : Math.round(0.80 * H)
    if (!btn && attempt === 0) hooks?.log?.('   « Get started » non lu → tap position connue (bouton bleu ~80%).')
    hooks?.log?.(`👆 « S'inscrire » (essai ${attempt + 1}) → tap (${bx}, ${by})`)
    // Double-tap franc : un seul tap n'est pas toujours enregistré par ce bouton.
    await sendAction(key, deviceId, { type: 'tap', x: bx, y: by })
    await sleep(220)
    await sendAction(key, deviceId, { type: 'tap', x: bx, y: by })
    await sleep(2600)
    // Avancé ? L'écran suivant (« What's your mobile number? ») porte mobile/number/Change,
    // et le bouton « S'inscrire » a disparu.
    advanced = await hasText(key, deviceId, [/mobile/i, /^number$/i, /^change$/i, /changer/i], hooks, { tries: 2 })
    if (!advanced) hooks?.log?.('   écran pas avancé après « S\'inscrire » → nouvel essai.')
  }
  if (!advanced) {
    hooks?.log?.('❌ « S\'inscrire » : l\'écran n\'a pas avancé après plusieurs essais.')
    return { ok: false, stage: 'get_started' }
  }

  // 2. Écran « What's your mobile number? » → lien bleu « Change » (choix du pays).
  await hasText(key, deviceId, [/mobile/i, /^number$/i], hooks, { tries: 4 })
  hooks?.log?.('🌍 Ouverture du choix de pays : « Change »…')
  if (!await findTapText(key, deviceId, [/^change$/i, /^changer$/i], hooks, { label: 'Change', tries: 5, minY: 0.08, maxY: 0.5 })) {
    hooks?.log?.('❌ « Change » introuvable')
    return { ok: false, stage: 'change' }
  }
  await sleep(2200)

  // 3. Écran « Select a country » → barre de recherche → taper le terme.
  hooks?.log?.(`🔎 Recherche du pays « ${searchTerm} »…`)
  // Barre de recherche : DOUBLE-tap de sa position (sous le titre « Select a country »,
  // ~18% de hauteur) — un simple tap posait le curseur sans focus le champ.
  await tapFrac(0.5, 0.18); await sleep(200); await tapFrac(0.5, 0.18)
  await sleep(1200)
  await sendAction(key, deviceId, { type: 'text', text: searchTerm })
  await sleep(1900)

  // 4. Cocher le pays (mot distinctif : « Kingdom » / « States »).
  hooks?.log?.('🌍 Sélection du pays…')
  if (!await findTapText(key, deviceId, [countryLabel], hooks, { label: 'pays', tries: 5, maxY: 0.7 })) {
    // Repli : les résultats de « United » sont ordonnés (Arab Emirates, Kingdom, States).
    const fy = opts.countryY ?? 0.29
    hooks?.log?.(`   pays non lu → tap position connue (0.4, ${fy}).`)
    await tapFrac(0.4, fy)
  }
  await sleep(2200)

  // 5. Saisie du numéro si l'API SIM l'a fourni ; sinon on s'arrête (prêt pour le numéro).
  if (!opts.phoneNumber) {
    hooks?.log?.('⏸ Pays réglé sur UK. En attente d’un numéro (API SIM) pour continuer.')
    return { ok: true, stage: 'ready_for_number' }
  }
  hooks?.log?.('📱 Saisie du numéro de mobile…')
  // Le champ « Mobile number » DESCEND selon la longueur du texte au-dessus (mention Meta
  // Account) → on le cible par OCR de son placeholder « Mobile » dans la zone du champ
  // (minY 0.30 exclut le titre à ~0.13 ; maxY 0.42 exclut l'erreur rouge « required » à ~0.43).
  // DOUBLE-tap pour bien le focus ; repli position ~0.385 si non lu.
  const numPt = await findWordPoint(key, deviceId, [/mobile/i], hooks, { minY: 0.28, maxY: 0.39, tries: 2 })
  const nx = numPt ? numPt.x : Math.round(0.5 * W)
  const ny = numPt ? numPt.y : Math.round(0.34 * H)
  if (!numPt) hooks?.log?.('   champ numéro non lu → tap position connue (0.5, 0.34).')
  await sendAction(key, deviceId, { type: 'tap', x: nx, y: ny }); await sleep(220)
  await sendAction(key, deviceId, { type: 'tap', x: nx, y: ny })
  await sleep(1000)
  // ancien numéro d'un essai raté : la touche Backspace d'iRemoTech ne fait rien (testé) → bouton ✕ du champ
  if (stage0 === 'mobile') { await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.88 * W), y: ny }); await sleep(700); await sendAction(key, deviceId, { type: 'tap', x: nx, y: ny }); await sleep(700) }
  await sendAction(key, deviceId, { type: 'text', text: opts.phoneNumber })
  await sleep(1200)
  // Bouton bleu « Next » (centré, au-dessus de « Sign up with email »).
  if (!await tapButton(key, deviceId, [/^next$/i, /^suivant$/i], { x: 0.5, y: 0.62 }, W, H, hooks, [0.45, 0.9], 'Next (numéro)', 3, [0, 1])) {
    hooks?.log?.('❌ « Next » (numéro) non détecté')
    return { ok: false, stage: 'next_number' }
  }
  hooks?.log?.('✅ Numéro soumis — en attente du code SMS.')
  return { ok: true, stage: 'number_submitted' }
}

// Saisit le code SMS reçu (écran « Enter the confirmation code ») puis valide.
export async function enterSmsCodeByVision(key: string, deviceId: string, code: string, hooks?: VisionHooks): Promise<boolean> {
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('❌ écran illisible (code)'); return false }
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })
  hooks?.log?.(`🔢 Saisie du code SMS (${code})…`)
  // Vérifie qu'on est bien sur l'écran de code (best-effort).
  await hasText(key, deviceId, [/confirmation/i, /^code$/i, /^enter$/i], hooks, { tries: 4 })
  // Champ de code : PAS d'OCR (« code » traîne dans le titre) → DOUBLE-tap direct de la
  // position connue du champ (~30%). Ajuste-moi ce chiffre si besoin sur capture.
  await tapFrac(0.5, 0.30); await sleep(200); await tapFrac(0.5, 0.30)
  await sleep(900)
  await sendAction(key, deviceId, { type: 'text', text: code })
  await sleep(1300)
  // Bouton bleu « Next » / « Confirm ».
  if (!await tapButton(key, deviceId, [/^next$/i, /^suivant$/i, /confirm/i, /^done$/i], { x: 0.5, y: 0.62 }, W, H, hooks, [0.4, 0.95], 'Valider code', 3, [0, 1])) {
    hooks?.log?.('⚠ bouton de validation du code non détecté')
    return false
  }
  hooks?.log?.('✅ Code soumis.')
  return true
}

// Depuis l'écran « Enter the confirmation code » : revient à l'écran numéro (flèche retour
// haut-gauche), vide l'ancien numéro et saisit le NOUVEAU, puis re-soumet. Sert quand aucun
// code n'arrive sous 60 s → on jette le numéro et on en essaie un autre. true si on est bien
// repassé sur l'écran de code (numéro re-soumis).
export async function resubmitNumberByVision(key: string, deviceId: string, phoneNumber: string, hooks?: VisionHooks): Promise<boolean> {
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('❌ écran illisible (ré-saisie numéro)'); return false }
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })
  hooks?.log?.('↩ Retour à l’écran numéro pour re-saisir un nouveau numéro…')
  // Flèche retour (haut-gauche).
  await tapFrac(0.06, 0.06); await sleep(2200)
  // Vérifie qu'on est bien revenu sur l'écran numéro.
  if (!await hasText(key, deviceId, [/mobile/i, /^number$/i], hooks, { tries: 4 })) {
    hooks?.log?.('❌ écran numéro non retrouvé après retour')
    return false
  }
  // Champ « Mobile number » (même ciblage que la saisie initiale).
  const numPt = await findWordPoint(key, deviceId, [/mobile/i], hooks, { minY: 0.28, maxY: 0.39, tries: 2 })
  const nx = numPt ? numPt.x : Math.round(0.5 * W)
  const ny = numPt ? numPt.y : Math.round(0.34 * H)
  await sendAction(key, deviceId, { type: 'tap', x: nx, y: ny }); await sleep(220)
  await sendAction(key, deviceId, { type: 'tap', x: nx, y: ny }); await sleep(700)
  // Vide l'ancien numéro puis saisit le nouveau.
  for (let i = 0; i < 24; i++) await sendAction(key, deviceId, { type: 'key', key: 'Backspace' })
  await sleep(400)
  await sendAction(key, deviceId, { type: 'text', text: phoneNumber })
  await sleep(1200)
  // Next (bouton bleu centré) + vérifie qu'on a quitté l'écran numéro (→ écran code).
  let ok = false
  for (let t = 0; t < 3 && !ok; t++) {
    await tapButton(key, deviceId, [/^next$/i, /^suivant$/i], { x: 0.5, y: 0.62 }, W, H, hooks, [0.45, 0.9], t ? `Next numéro (essai ${t + 1})` : 'Next (numéro)', 2, [0, 1])
    await sleep(2600)
    ok = !await hasText(key, deviceId, [/mobile number/i, /required/i], hooks, { cropY: [0.25, 0.55], tries: 1 })
    if (!ok) hooks?.log?.('   ↻ toujours sur l’écran numéro → réessai Next')
  }
  if (ok) hooks?.log?.('✅ Nouveau numéro soumis — en attente du code SMS.')
  return ok
}

// Force l'envoi du code par SMS : Instagram l'envoie souvent par WhatsApp d'abord
// (donc l'API SMS ne reçoit rien). On tape « I didn't get the code » puis, dans la
// feuille, « Send code via SMS ».
export async function requestSmsResendByVision(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) return false
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })
  hooks?.log?.('🔁 Pas de code → « I didn\'t get the code » puis « Send code via SMS »…')
  // 1. « I didn't get the code » (bouton clair sous « Next »).
  if (!await findTapText(key, deviceId, [/didn.?t get/i, /get the code/i, /pas re[çc]u/i], hooks, { label: "I didn't get the code", tries: 4, minY: 0.3 })) {
    await tapFrac(0.5, 0.47)
  }
  await sleep(1800)
  // 2. Feuille → « Send code via SMS » (1re option).
  if (!await findTapText(key, deviceId, [/via sms/i, /par sms/i, /send code via sms/i], hooks, { label: 'Send code via SMS', tries: 4 })) {
    await tapFrac(0.5, 0.33)
  }
  await sleep(2500)
  return true
}

// Sur l'écran « Enter the confirmation code » : si IG indique l'envoi par WhatsApp (« we sent via
// WhatsApp to … »), le fournisseur SMS ne reçoit rien → on bascule en SMS via « I didn't get the
// code » → « Get a new code via SMS ». true si la bascule a été tentée.
export async function requestSmsIfWhatsApp(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  if (!await hasText(key, deviceId, [/whatsapp/i], hooks, { tries: 2, cropY: [0.1, 0.45] })) return false
  hooks?.log?.('💬 Code envoyé par WhatsApp → bascule en SMS…')
  return requestSmsResendByVision(key, deviceId, hooks)
}

// ── Fin d'inscription IG : mot de passe → anniversaire → nom → username → I agree ──
const FR_FIRST = ['Camille', 'Léa', 'Manon', 'Chloé', 'Sarah', 'Emma', 'Julie', 'Marie', 'Laura', 'Clara', 'Inès', 'Jade', 'Louise', 'Alice', 'Lucie', 'Anaïs', 'Océane', 'Pauline', 'Justine', 'Élise', 'Margaux', 'Célia', 'Zoé', 'Ambre', 'Lina', 'Nina', 'Romane', 'Eva', 'Lola', 'Maëva']
const FR_LAST = ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Michel', 'Garcia', 'Roux', 'Fontaine', 'Girard', 'Bonnet', 'Dupont', 'Lambert', 'Fournier', 'Rousseau', 'Vincent', 'Faure', 'André', 'Mercier', 'Blanc', 'Guerin', 'Boyer', 'Garnier', 'Chevalier']
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]
function randomPassword(n = 15): string {
  // Alphanumérique uniquement : les caractères spéciaux cassent la saisie iRemoTech sur le
  // champ mot de passe (et IG n'exige que « 6 lettres/chiffres »).
  const U = 'ABCDEFGHJKLMNPQRSTUVWXYZ', L = 'abcdefghijkmnpqrstuvwxyz', D = '23456789'
  const all = U + L + D
  const p = [pick([...U]), pick([...L]), pick([...D])]
  while (p.length < n) p.push(all[Math.floor(Math.random() * all.length)])
  for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[p[i], p[j]] = [p[j], p[i]] }
  return p.join('')
}
function randomUsername(first: string): string {
  const n = 5 + Math.floor(Math.random() * 4) // 5–8
  const ch = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let s = ''; for (let i = 0; i < n; i++) s += ch[Math.floor(Math.random() * ch.length)]
  const base = first.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '')
  return base + s
}

// Ferme COMPLÈTEMENT l'app au premier plan (iPhone Face ID) : ouvre l'App Switcher (swipe lent
// depuis le bas + pause) puis balaie la carte centrale vers le haut pour la quitter, puis accueil.
// iRemoTech n'a pas d'action « kill app » → on le fait au geste (coordonnées à ajuster si besoin).
export async function forceCloseForegroundApp(key: string, deviceId: string, hooks?: VisionHooks): Promise<void> {
  // capture réessayée (limite de débit d'iRemoTech avec plusieurs iPhones) ; à défaut, taille connue des iPhones
  // iRemoTech (406 × 720) — avant, l'étape était SAUTÉE et Instagram rouvrait sur l'ancien écran (vu sur STEVIE1)
  const shot = await snapRetry(key, deviceId)
  let { w: W, h: H } = shot ? await imgSize(shot) : { w: 0, h: 0 }
  if (!W || !H) { W = 406; H = 720; hooks?.log?.(`   (écran non capturé → fermeture faite à l’aveugle · ${noCapture(deviceId)})`) }
  const x = Math.round(0.5 * W)
  hooks?.log?.('🛑 Fermeture complète d’Instagram (App Switcher)…')
  // 1. Ouvrir l'App Switcher : swipe TRÈS LENT depuis le tout en bas jusqu'à ~45 %. Sur Face ID,
  //    une vitesse lente (longue durée) déclenche le switcher ; une vitesse rapide = retour accueil.
  await sendAction(key, deviceId, { type: 'swipe', x1: x, y1: Math.max(0, H - 2), x2: x, y2: Math.round(0.45 * H), duration_ms: 1800 })
  await sleep(1600)
  // 2. Balayer vers le HAUT la carte d'INSTAGRAM (repérée par son nom au-dessus de la carte) ; nom non lu → carte centrale
  //    (la plus récente = Instagram quand on vient d'en sortir)
  let cx = x
  const sw = await snapRetry(key, deviceId)
  if (sw) {
    const wa = await ocrWords(sw, undefined, { threshold: null, scale: 2, psms: ['11'] })
    const wb = await ocrWords(sw, undefined, { threshold: null, invert: true, scale: 2, psms: ['11'] })
    const ig = withJoined([...wa, ...wb]).find(o => isInstagramText(o.text) && o.cy < H * 0.3)
    if (ig) cx = Math.min(Math.max(ig.cx + Math.round(0.15 * W), Math.round(0.15 * W)), Math.round(0.85 * W))   // le nom est à gauche de sa carte
  }
  await sendAction(key, deviceId, { type: 'swipe', x1: cx, y1: Math.round(0.55 * H), x2: cx, y2: Math.round(0.05 * H), duration_ms: 500 })
  await sleep(1000)
  // 3. Revenir à l'accueil.
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(1200)
}

export interface SignupCreds { username: string; password: string; fullName: string }
export async function completeSignupByVision(key: string, deviceId: string, hooks?: VisionHooks, opts?: { container?: string }): Promise<{ ok: boolean; creds?: SignupCreds; refused?: boolean; captcha?: boolean; ready?: boolean }> {
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('❌ écran illisible (inscription)'); return { ok: false } }
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })
  const tapNext = async (label: string) => {
    if (!await tapButton(key, deviceId, [/^next$/i, /^suivant$/i], { x: 0.5, y: 0.4 }, W, H, hooks, [0.25, 0.55], label, 3, [0, 1])) await tapFrac(0.5, 0.36)
  }

  // 1. Create a password.
  await hasText(key, deviceId, [/password/i, /mot de passe/i], hooks, { tries: 5 })
  const password = randomPassword(15)
  hooks?.log?.('🔑 Mot de passe…')
  // Champ « Password » : on le localise par son placeholder (zone Y pour éviter le titre) puis on
  // DOUBLE-TAP le centre du champ à cette hauteur ; repli position connue ~0.33. Pas d'icône œil
  // ni de re-focus figé (ça ratait et dé-focusait le champ → saisie perdue).
  // Le libellé « Password » du champ (aligné à gauche), PAS la ligne d'erreur « Password can't be empty » juste
  // dessous (~0,40) ni le texte d'aide au-dessus. Repli : position mesurée du champ (~0,336 sur iPhone 406×720).
  const pwPt = await findWordPoint(key, deviceId, [/^password$/i], hooks, { minY: 0.25, maxY: 0.38, maxX: 0.45, tries: 2 })
  const pwY = pwPt ? pwPt.y : Math.round(0.336 * H)
  const pwX = Math.round(0.5 * W)
  if (!pwPt) hooks?.log?.('   champ mot de passe non lu → tap position connue (0.5, 0.336).')
  // Un tap simple (pas de double tap : sur un champ mot de passe iOS il ouvre le menu Coller/Remplissage auto).
  await sendAction(key, deviceId, { type: 'tap', x: pwX, y: pwY }); await sleep(900)
  await sendAction(key, deviceId, { type: 'text', text: password })
  await sleep(700)
  // Filet : si le champ est resté vide (saisie en bloc refusée), on re-tape le champ et char par char.
  if (await hasText(key, deviceId, [/can.?t be empty/i, /vide/i], hooks, { cropY: [0.2, 0.5], tries: 1 })) {
    hooks?.log?.('   ↻ saisie en bloc refusée → char par char…')
    const err = await findWordPoint(key, deviceId, [/^can.?t$/i], hooks, { minY: 0.3, maxY: 0.5, tries: 1 })
    const fy = err ? err.y - Math.round(0.069 * H) : Math.round(0.336 * H) // le champ est juste au-dessus de l'erreur
    await sendAction(key, deviceId, { type: 'tap', x: pwX, y: fy }); await sleep(900)
    for (const ch of password) { await sendAction(key, deviceId, { type: 'text', text: ch }); await sleep(60) }
  }
  await sleep(700)
  await tapNext('Next (mot de passe)')
  await sleep(3200)
  // GARDE : tant qu'on est encore sur « Create a password » (saisie non prise), on ne continue pas à
  // l'aveugle (vu en vrai : la suite tapait les écrans suivants sur la page mot de passe → faux « créé »).
  const onPasswordPage = () => hasText(key, deviceId, [/^password$/i], hooks, { tries: 1, cropY: [0.08, 0.2] })
  for (let k = 0; k < 3 && await onPasswordPage(); k++) {
    if (hooks?.shouldStop?.()) return { ok: false }
    hooks?.log?.(`   ↻ mot de passe pas pris (essai ${k + 2}) → on retape le champ`)
    const err = await findWordPoint(key, deviceId, [/^can.?t$/i], hooks, { minY: 0.3, maxY: 0.5, tries: 1 })
    const fy = err ? err.y - Math.round(0.069 * H) : Math.round(0.336 * H)
    await sendAction(key, deviceId, { type: 'tap', x: Math.round([0.3, 0.65, 0.5][k] * W), y: fy }); await sleep(1100)
    await sendAction(key, deviceId, { type: 'text', text: password }); await sleep(900)
    await tapNext('Next (mot de passe)')
    await sleep(3200)
  }
  if (await onPasswordPage()) { hooks?.log?.('❌ Mot de passe impossible à saisir : arrêt (compte NON créé)'); return { ok: false } }

  // 2. Birthday : scroll aléatoire des molettes. dy > 0 = swipe vers le BAS (recule dans le
  //    temps). Amplitude modérée, peu de swipes (l'utilisateur : « mauvais sens + trop long »).
  hooks?.log?.('🎂 Anniversaire (scroll aléatoire)…')
  const swipeCol = (fx: number, dy: number) => sendAction(key, deviceId, { type: 'swipe', x1: Math.round(fx * W), y1: Math.round(0.80 * H), x2: Math.round(fx * W), y2: Math.round((0.80 + dy) * H), duration_ms: 400 })
  // Année : assez de recul pour un ÂGE ADULTE (sinon IG grise « Next »).
  for (let i = 0; i < 4; i++) { await swipeCol(0.78, 0.14 + Math.random() * 0.06); await sleep(450) }
  await swipeCol(0.25, (Math.random() < 0.5 ? 1 : -1) * (0.06 + Math.random() * 0.08)); await sleep(450) // mois
  await swipeCol(0.5, (Math.random() < 0.5 ? 1 : -1) * (0.06 + Math.random() * 0.08)); await sleep(700)  // jour
  // Ici « Next » est CENTRÉ (~0.47), pas en bas-droite, et il reste GRISÉ tant que les molettes
  // animent (âge non figé). On laisse d'abord les molettes se poser, puis on tape en VÉRIFIANT
  // qu'on a quitté l'écran anniversaire ; sinon on retape (Next était grisé / tap manqué).
  await sleep(1200)
  let bdayOk = false
  for (let t = 0; t < 4 && !bdayOk; t++) {
    if (hooks?.shouldStop?.()) break
    await tapButton(key, deviceId, [/^next$/i, /^suivant$/i], { x: 0.5, y: 0.47 }, W, H, hooks, [0.30, 0.62], t ? `Next anniversaire (essai ${t + 1})` : 'Next (anniversaire)', 2, [0, 1])
    await sleep(2400)
    bdayOk = !await hasText(key, deviceId, [/birthday/i, /anniversaire/i], hooks, { cropY: [0, 0.35], tries: 1 })
    if (!bdayOk) hooks?.log?.('   ↻ toujours sur l’écran anniversaire → réessai Next')
  }
  if (!bdayOk) hooks?.log?.('   ⚠ anniversaire : Next n’a pas fait avancer après plusieurs essais.')
  await sleep(1500)

  // 3. Full name : nom de femme française aléatoire.
  const first = pick(FR_FIRST), fullName = `${first} ${pick(FR_LAST)}`
  hooks?.log?.(`🧑 Nom : ${fullName}`)
  if (!await findTapText(key, deviceId, [/full name/i, /nom complet/i], hooks, { label: 'champ nom', tries: 3, minY: 0.15, maxY: 0.35 })) await tapFrac(0.5, 0.25)
  await sleep(700)
  await sendAction(key, deviceId, { type: 'text', text: fullName })
  await sleep(600)
  await tapNext('Next (nom)')
  await sleep(3200)

  // 4. Username : effacer la suggestion puis saisir prénom + 5–8 car. aléatoires.
  let username = randomUsername(first)
  hooks?.log?.(`🏷 Username : @${username}`)
  // Le champ est sous le texte d'aide (~30 % de la hauteur, libellé « Username » dedans). L'ancien tap à 24 %
  // tombait sur le texte d'aide, fermait le clavier, et IG gardait sa suggestion (vu en direct).
  const uLbl = await findWordPoint(key, deviceId, [/^username$/i, /^utilisateur$/i], hooks, { minY: 0.2, maxY: 0.45, tries: 2 })
  const uy = uLbl ? uLbl.y + Math.round(0.025 * H) : Math.round(0.305 * H)
  await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.45 * W), y: uy }); await sleep(800)
  for (let i = 0; i < 30; i++) await sendAction(key, deviceId, { type: 'key', key: 'Backspace' }) // vide le champ
  await sleep(500)
  await sendAction(key, deviceId, { type: 'text', text: username })
  await sleep(1200)
  const inField = await readUsernameField(key, deviceId, uy)
  if (inField && !sameUsername(username, inField)) {
    hooks?.log?.(`   ⚠ le champ affiche @${inField} (saisie non prise) → on garde ce nom pour les identifiants`)
    username = inField
  }
  await tapNext('Next (username)')
  await sleep(3200)
  // Éventuel écran/Next intermédiaire.
  await tapButton(key, deviceId, [/^next$/i, /^suivant$/i], { x: 0.5, y: 0.4 }, W, H, hooks, [0.25, 0.55], 'Next (suite)', 1, [0, 1])
  await sleep(2000)

  // 5. Terms → I agree.
  hooks?.log?.('📜 Conditions → « I agree »…')
  if (!await tapButton(key, deviceId, [/i agree/i, /^agree$/i, /j.?accepte/i], { x: 0.5, y: 0.74 }, W, H, hooks, [0.6, 0.9], 'I agree', 4, [0, 1])) await tapFrac(0.5, 0.74)
  await sleep(3000)

  // 6. Écrans de fin : moteur piloté par l'écran (settleToFeed) — chaque écran connu a son action, et on ne
  //    s'arrête que sur le FIL Instagram (prêt à poster) ou sur un refus.
  const end = await settleToFeed(key, deviceId, hooks, opts?.container)
  if (end === 'refused') return { ok: false, creds: { username, password, fullName }, refused: true }
  if (end === 'captcha') return { ok: false, creds: { username, password, fullName }, captcha: true }
  hooks?.log?.(end === 'feed' ? `✅ Compte créé et fil Instagram affiché (prêt à poster) — 🔐 @${username} · ${password}` : `✅ Compte créé — 🔐 @${username} · ${password} (⚠ fil Instagram non confirmé à l’écran)`)
  return { ok: true, creds: { username, password, fullName }, ready: end === 'feed' }
}

// ── Moteur « écran → action » de fin d'inscription ──────────────────────────────
export type EndAction =
  | { kind: 'refused' } | { kind: 'captcha' } | { kind: 'feed' } | { kind: 'reopen'; why: string } | { kind: 'review' } | { kind: 'unfollowAll' }
  | { kind: 'tap'; x: number; y: number; label: string; double?: boolean }

/** Décide quoi faire selon les mots lus à l'écran (pure, testée). null = écran inconnu / transition. */
export function decideEndScreen(raw: { text: string; cx: number; cy: number; x?: number; w?: number; h?: number }[], W: number, H: number): EndAction | null {
  const words = withJoined(raw.map(o => ({ ...o, text: o.text.replace(/[^\p{L}\p{N}'’]/gu, '') })).filter(o => o.text))
  const find = (re: RegExp, minY = 0, maxY = 1) => words.find(o => re.test(o.text) && o.cy >= minY * H && o.cy <= maxY * H)
  const has = (re: RegExp, minY = 0, maxY = 1) => !!find(re, minY, maxY)
  // 1. Refus d'Instagram / retour à Join
  if (has(/^couldn['’]?t$/i) && (has(/^create$/i) || has(/^sign$/i))) return { kind: 'refused' }
  if (has(/^(started|getstarted)$/i, 0.6) && has(/^join$/i, 0.45)) return { kind: 'refused' }
  // 1b. Vérification humaine (« Confirm you're human to use your profile », captcha) → on ne la résout PAS :
  //     on passe au container suivant (règle du propriétaire)
  if (has(/^human$/i) && (has(/^confirm$/i) || has(/^you['’]?re$/i)) || has(/^(captcha|robot)$/i)) return { kind: 'captcha' }
  // 2. Alerte iOS de permission (« Would Like to Access Your Contacts / Send You Notifications / Use Your
  //    Location », suivi publicitaire) → « Don't Allow » / « Ask App Not to Track » (double tap : alerte iOS)
  if (has(/^would$/i) && has(/^like$/i) || has(/^track$/i) && has(/^ask$/i)) {
    const b = find(/^(don['’]?t|dontallow|ask|askapp)$/i, 0.3, 0.95)
    if (b) return { kind: 'tap', x: b.cx + 25, y: b.cy, label: 'Don’t Allow', double: true }
  }
  // 3. Cookies → « Allow all cookies » (double tap)
  if (has(/^cookies\??$/i, 0.05, 0.35)) { const b = find(/^(allow|allowall)$/i, 0.8); if (b) return { kind: 'tap', x: b.cx + 40, y: b.cy, label: 'Allow all cookies', double: true } }
  // 3a. Feuille « Allow Instagram to access your photos and videos » (par-dessus la galerie) → Continue
  //     (puis l'alerte iOS « Would Like to Access Your Photos » → Don't Allow, règle 2)
  // (« Continue » blanc sur bleu est souvent illisible → position du bouton en bas, ~94 %)
  if (has(/^access$/i, 0.3, 0.5) && has(/^videos$/i, 0.3, 0.5) && !has(/^please$/i)) { const b = find(/^continue$/i, 0.8); return { kind: 'tap', x: b ? b.cx : Math.round(W / 2), y: b ? b.cy : Math.round(0.94 * H), label: 'Continue (photos)' } }
  // 3b. Galerie photo ouverte par « Add profile picture » (en-tête « Cancel · Library · Done ») → Cancel
  if (has(/^library$/i, 0, 0.08) || (has(/^cancel$/i, 0, 0.08) && has(/^(photos|recents|library)$/i))) { const b = find(/^cancel$/i, 0, 0.08); if (b) return { kind: 'tap', x: b.cx, y: b.cy, label: 'Cancel (galerie)' } }
  // 4. « Review the settings for your new profile » (Turn on Notifications/Contacts/Location) → faire défiler
  //    jusqu'en bas puis le bouton bleu « Next » (jamais les « Turn on »), sans quitter l'app
  if ((has(/^review$/i) && has(/^settings$/i)) || (has(/^location$/i) && has(/^contacts$/i) && has(/^turn$/i))) {
    if (!has(/^(notnow|not)$/i, 0.6)) return { kind: 'review' }
  }
  // 5. Fil d'accueil : rangée des stories (« Your story ») → prêt à poster
  if (has(/^(your|yourstory)$/i, 0.08, 0.35) && has(/^story$/i, 0.08, 0.35) || has(/^yourstory$/i, 0.08, 0.35)) return { kind: 'feed' }
  // 6. « Save your login info? » → Save (évite de redemander la connexion)
  if (has(/^login$/i) && has(/^save$/i, 0.45)) { const b = find(/^save$/i, 0.45)!; return { kind: 'tap', x: b.cx, y: b.cy, label: 'Save (login)' } }
  // 7. Passer : Skip / Not now / Plus tard
  // « Follow 5 or more people » SANS Skip en haut : « Unselect all accounts to skip this step » → tout décocher
  const followTitle = has(/^follow$/i, 0.1, 0.3) && has(/^(people|more)$/i, 0.1, 0.3)
  if ((has(/^unselect$/i, 0.85) || followTitle) && !words.some(o => /^skip$/i.test(o.text) && o.cy <= 0.1 * H)) return { kind: 'unfollowAll' }
  // en bas OU en haut à droite (écran « Create a profile that shows your vibe » : Skip en haut à droite)
  const skipRe = /^(skip|notnow|ignorer|plustard|pasmaintenant|later|maybelater)$/i
  const skip = (has(/^unselect$/i) ? undefined : find(skipRe, 0.45)) ?? words.find(o => skipRe.test(o.text) && o.cy <= 0.1 * H && o.cx >= 0.6 * W)
  if (skip) return { kind: 'tap', x: skip.cx, y: skip.cy, label: skip.text }
  // 8. I agree (conditions)
  const agree = find(/^(iagree|agree|jaccepte|accepter)$/i, 0.5)
  if (agree) return { kind: 'tap', x: agree.cx, y: agree.cy, label: 'I agree' }
  // 9. Avancer : Next / Continue / Done
  const next = find(/^(next|suivant|continue|continuer|done|ok)$/i, 0.55)
  if (next) return { kind: 'tap', x: next.cx, y: next.cy, label: next.text }
  return null
}

/** Capture d'écran avec réessais (iRemoTech refuse parfois une capture rapprochée : limite de débit). */
async function snapRetry(key: string, deviceId: string): Promise<string | null> {
  let shot: string | null = null
  // limite de débit d'iRemoTech (429) : on attend nettement plus entre deux essais (sa fenêtre est d'environ 20 s)
  for (let k = 0; k < 4 && !shot; k++) { if (k) await sleep((/429|rate/i.test(lastSnapError(deviceId) ?? '') ? 5000 : 1500) * k); shot = await snapshot(key, deviceId) }
  return shot
}
/** Dernière capture refusée par iRemoTech, en clair pour le journal (« 429 rate_limited », « 503 device_offline »…). */
const noCapture = (deviceId: string) => `capture d’écran refusée par iRemoTech : ${lastSnapError(deviceId) ?? 'raison inconnue'}`

async function readScreenWords(key: string, deviceId: string, _guard = 0): Promise<{ words: Awaited<ReturnType<typeof ocrWords>>; W: number; H: number; shot: string } | null> {
  const shot = await snapRetry(key, deviceId)
  if (!shot) return null
  const { w: W, h: H } = await imgSize(shot)
  if (!W || !H) return null
  const wa = await ocrWords(shot, undefined, { threshold: null, scale: 2, psms: ['11'] })
  const wb = await ocrWords(shot, undefined, { threshold: null, invert: true, scale: 2, psms: ['11'] })
  const words = [...wa, ...wb]
  // GARDE GLOBALE : la feuille « Introducing instants » arrive quelques secondes APRÈS l'ouverture d'Instagram, sur n'importe
  // quel écran (fil, messages… vu le 26/11/2026), et bloque tous les taps → fermée dès qu'elle est lue, où qu'on soit,
  // par « Not now » (jamais « Try it »), puis l'écran est relu
  if (_guard < 2 && words.some(o => /^introducing$/i.test(o.text)) && words.some(o => /^instants?$/i.test(o.text))) {
    const nw = words.filter(o => /^now$/i.test(o.text) && words.some(n => /^not$/i.test(n.text) && Math.abs(n.cy - o.cy) < 12)).sort((a, b) => b.cy - a.cy)[0]
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(W / 2), y: nw ? nw.cy : Math.round(H * 0.9) })
    await sleep(1500)
    return readScreenWords(key, deviceId, _guard + 1)
  }
  return { words, W, H, shot }
}

/** Fait défiler les écrans de fin jusqu'au fil Instagram. 'feed' = prêt à poster, 'refused' = refus, 'unknown'. */
export async function settleToFeed(key: string, deviceId: string, hooks?: VisionHooks, container?: string): Promise<'feed' | 'refused' | 'captcha' | 'unknown'> {
  hooks?.log?.('⏭ Écrans de fin : lecture de l’écran → action, jusqu’au fil Instagram…')
  let idle = 0, reopened = false, last = '', unfollowRounds = 0
  const brainLog: string[] = []
  let same = 0
  for (let step = 0; step < 28; step++) {
    if (hooks?.shouldStop?.()) return 'unknown'
    await sleep(1500)
    const scr = await readScreenWords(key, deviceId)
    if (!scr) { idle++; continue }
    const act = decideEndScreen(scr.words, scr.W, scr.H)
    if (act?.kind === 'refused') { hooks?.log?.('⛔ Instagram refuse la création (« We couldn’t create an account for you ») : anti-robot (IP, numéro ou créations trop rapprochées)'); await findTapText(key, deviceId, [/^ok$/i], hooks, { label: 'OK', tries: 1, minY: 0.4, maxY: 0.75 }); return 'refused' }
    if (act?.kind === 'feed') { hooks?.log?.('🏠 Fil Instagram affiché ✓'); return 'feed' }
    if (act?.kind === 'captcha') { hooks?.log?.('🤖 Vérification humaine demandée par Instagram → on passe au container suivant (non résolue)'); return 'captcha' }
    if (act?.kind === 'unfollowAll') {
      if (++unfollowRounds > 3) { hooks?.log?.('   ⚠ « Follow 5 » : impossible de tout décocher'); break }
      // décoche tout ce qui est visible, vérifie, défile une fois, revérifie ; puis le bouton du bas (« Next »)
      let scrolled = false
      for (let k = 0; k < 6; k++) {
        const sh = await snapRetry(key, deviceId)
        const dots = sh ? await findBlueDots(sh, 0.84, 0.97, 0.33, 0.84) : []
        if (dots.length) {
          hooks?.log?.(`   ☐ « Follow 5 » : ${dots.length} compte(s) coché(s) → décoche`)
          for (const d of dots) { await sendAction(key, deviceId, { type: 'tap', x: d.cx, y: d.cy }); await sleep(700) }
          await sleep(800); continue
        }
        if (!scrolled) {
          hooks?.log?.('   ↓ « Follow 5 » : défilement de la liste pour trouver d’autres comptes cochés')
          await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(0.5 * scr.W), y1: Math.round(0.78 * scr.H), x2: Math.round(0.5 * scr.W), y2: Math.round(0.42 * scr.H), duration_ms: 500 })
          scrolled = true; await sleep(1200); continue
        }
        break
      }
      const sh = await snapRetry(key, deviceId)
      const btn = sh ? await findBlueButton(sh, 0.84, 0.97, 0.1, 0.8) : null
      const bx = btn ? btn.cx : Math.round(scr.W / 2), by = btn ? btn.cy : Math.round(0.895 * scr.H)
      hooks?.log?.(`   👆 « Follow 5 » : plus rien de coché → bouton du bas (Next) (${bx}, ${by})`)
      await sendAction(key, deviceId, { type: 'tap', x: bx, y: by })
      idle = 0; await sleep(2500); continue
    }
    if (act?.kind === 'review') {
      hooks?.log?.('   ⚙ « Review the settings » → défilement jusqu’en bas puis « Next »')
      for (let k = 0; k < 2; k++) { await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(0.93 * scr.W), y1: Math.round(0.86 * scr.H), x2: Math.round(0.93 * scr.W), y2: Math.round(0.2 * scr.H), duration_ms: 500 }); await sleep(1200) }
      const sh = await snapRetry(key, deviceId)
      const blue = sh ? await findBlueButton(sh, 0.85, 0.99, 0, 1) : null
      const bx = blue ? blue.cx : Math.round(scr.W / 2), by = blue ? blue.cy : Math.round(0.95 * scr.H)
      hooks?.log?.(`   👆 Next (bas de page) → tap (${bx}, ${by})`)
      await sendAction(key, deviceId, { type: 'tap', x: bx, y: by })
      idle = 0; await sleep(2500); continue
    }
    if (act?.kind === 'reopen' && !reopened) {
      hooks?.log?.(`   ⚙ écran « ${act.why} » → fermer Instagram puis rouvrir le MÊME container`)
      await forceCloseForegroundApp(key, deviceId, hooks)
      if (container) await selectContainerByVision(key, deviceId, container, hooks)
      await sleep(5000); reopened = true; idle = 0; continue
    }
    if (act?.kind === 'tap') {
      // même bouton tapé 3 fois sans effet → on bascule en double tap (alerte iOS qui ignore le tap simple)
      const sig = `${act.label}@${Math.round(act.y / 20)}`
      same = sig === last ? same + 1 : 0; last = sig
      const dbl = act.double || same >= 1
      hooks?.log?.(`   👆 ${act.label} → ${dbl ? 'double ' : ''}tap (${act.x}, ${act.y})`)
      if (dbl) await doubleTap(key, deviceId, act.x, act.y)
      else await sendAction(key, deviceId, { type: 'tap', x: act.x, y: act.y })
      if (same >= 5) { hooks?.log?.('   ⚠ écran bloqué sur le même bouton'); break }
      idle = 0; await sleep(1500); continue
    }
    // Écran inconnu → d'abord le cerveau vision (il lit l'écran et choisit un bouton sûr)
    if (hasVisionBrain() && idle < 6) {
      const b = await askBrain(scr.shot, scr.words, scr.W, scr.H, 'Finish Instagram\'s new-account onboarding and reach the home feed ("For you" / "Your story"). Skip every optional step (profile photo, find friends, follow people, notifications, contacts, sync).', brainLog)
      if (b) {
        hooks?.log?.(`   🧠 IA : ${b.kind === 'tap' ? `tap « ${b.label} »` : b.kind}${b.reason ? ` — ${b.reason}` : ''}`)
        if (b.kind === 'stop') return /human|captcha|robot|verif/i.test(b.reason) ? 'captcha' : 'unknown'
        if (b.kind === 'done') return 'feed'
        if (b.kind === 'wait') { idle++; await sleep(2500); continue }
        if (b.kind === 'back') await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.07 * scr.W), y: Math.round(0.065 * scr.H) })
        else await sendAction(key, deviceId, { type: 'tap', x: b.x, y: b.y })
        brainLog.push(b.kind === 'tap' ? `tap "${b.label}"` : b.kind)
        idle++; await sleep(1800); continue
      }
    }
    // Écran inconnu avec un bouton bleu : 1er passage → « Skip » juste dessous ; si l'écran n'a pas bougé →
    // le bouton bleu lui-même (Next / Continue mal lu). On ne quitte JAMAIS le container ici.
    const shot = await snapRetry(key, deviceId)
    const blue = shot ? await findBlueButton(shot, 0.6, 0.97, 0.1, 0.8) : null
    if (blue) {
      if (idle % 2 === 0) {
        const belowY = Math.min(scr.H - 6, blue.cy + Math.round(0.075 * scr.H))
        hooks?.log?.(`   ⏭ bouton bleu en ${blue.cy} → d’abord « Skip » dessous (${blue.cx}, ${belowY})`)
        await sendAction(key, deviceId, { type: 'tap', x: blue.cx, y: belowY })
      } else {
        hooks?.log?.(`   👆 écran inchangé → bouton bleu (${blue.cx}, ${blue.cy})`)
        await sendAction(key, deviceId, { type: 'tap', x: blue.cx, y: blue.cy })
      }
    } else if (idle >= 3) {
      // rien de lisible : on tente « Retour » du système (sans fermer l'app)
      hooks?.log?.('   … écran sans bouton reconnu, on attend')
    }
    idle++
    if (idle >= 10) break
  }
  return 'unknown'
}

/** Le nom lu par l'OCR est-il le nom tapé (au bruit de lecture près : 5↔s, 0↔o, 1↔l…) ? */
/** Distance entre un identifiant attendu et un identifiant lu à l'écran (0 = identique ; OCR : 5↔s, 0↔o, 1↔l…).
 *  Deux comptes « FRÈRES » — mêmes lettres, chiffres différents (`kenza.fr1` / `kenza.fr2`, `lina` / `lina2`) — ne sont
 *  JAMAIS le même compte : Infinity (06/12/2026 : deux Reels à chaque passage sur un compte — la bascule vers son frère
 *  du même iPhone était « confirmée » sur lui, distance 1, et le post du frère partait sur le mauvais compte). Pure. */
export function usernameDistance(typed: string, read: string): number {
  const raw = (v: string) => v.toLowerCase().replace(/^@/, '')
  const ta = raw(typed), rb = raw(read)
  if (ta === rb) return 0
  const skel = (v: string) => v.replace(/[0-9]/g, ''), digits = (v: string) => v.replace(/[^0-9]/g, '')
  if (skel(ta) === skel(rb) && digits(ta) !== digits(rb)) return Infinity
  const n = (v: string) => v.replace(/5/g, 's').replace(/0/g, 'o').replace(/[1i|]/g, 'l').replace(/8/g, 'b').replace(/6/g, 'g').replace(/2/g, 'z')
  const a = n(ta), b = n(rb)
  if (a === b) return 0
  // distance d'édition (un caractère mal lu / manqué)
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
export const sameUsername = (typed: string, read: string): boolean => usernameDistance(typed, read) <= 2
/** Parmi des candidats, celui dont l'identifiant est le PLUS PROCHE (≤ 2) — jamais « le premier qui ressemble » (un
 *  compte frère listé avant le bon passait). null si aucun. Pure. */
export function closestUsername<T>(items: T[], dist: (x: T) => number): T | null {
  let best: T | null = null, bd = 3
  for (const x of items) { const d = dist(x); if (d < bd) { bd = d; best = x } }
  return best
}

/** Valeur lue dans le champ Username (mot type identifiant sur la ligne du champ), null si illisible. */
async function readUsernameField(key: string, deviceId: string, fieldY: number): Promise<string | null> {
  const shot = await snapRetry(key, deviceId)
  if (!shot) return null
  const { h: H } = await imgSize(shot)
  const words = await ocrWords(shot)
  // il faut être sur l'écran « Create a username » (libellé du champ présent), sinon on ne lit rien
  if (!words.some(o => /^username$/i.test(o.text))) return null
  const w = words.filter(o => Math.abs(o.cy - fieldY) < H * 0.06 && /^[a-z0-9._]{4,30}$/i.test(o.text) && !/^(username|password|create|next|add|change)$/i.test(o.text))
  return w.length ? w.sort((a, b) => b.text.length - a.text.length)[0].text.toLowerCase() : null
}

/** Écran « Allow the use of cookies by Instagram? » → « Allow all cookies ». true si l'écran a disparu. */
export async function acceptCookiesIfShown(key: string, deviceId: string, hooks?: VisionHooks, container?: string): Promise<boolean> {
  const onCookies = () => hasText(key, deviceId, [/^cookies\??$/i], hooks, { tries: 1, cropY: [0.05, 0.35] })
  if (!await onCookies()) return true
  for (let round = 0; round < 3; round++) {
    hooks?.log?.(round ? `🍪 Cookies toujours affichés → redémarrage d’Instagram (${round}/2)` : '🍪 Écran des cookies → « Allow all cookies »')
    if (round) {
      // écran figé (même à la main) : on ferme Instagram et on rouvre le container
      await forceCloseForegroundApp(key, deviceId, hooks)
      if (!container || !await selectContainerByVision(key, deviceId, container, hooks)) break
      await sleep(6000)
      if (!await onCookies()) return true
    }
    for (let i = 0; i < 2; i++) {
      const pt = await findWordPoint(key, deviceId, [/^allow$/i, /^autoriser$/i], hooks, { tries: 2, minY: 0.8 })
      if (!pt) break
      await doubleTap(key, deviceId, pt.x, pt.y)
      await sleep(3000)
      if (!await onCookies()) { hooks?.log?.('   cookies acceptés ✓'); return true }
    }
  }
  hooks?.log?.('   ⚠ l’écran des cookies ne répond pas : à valider plus tard à la main')
  return false
}

// ── Warm-up piloté à la VISION (activité humaine sur les Reels) ────────────────
// Après selectContainerByVision (IG ouvert), on va sur l'onglet Reels puis, pendant
// une durée tirée au hasard, on défile : on regarde chaque reel un temps aléatoire
// (parfois un « glance » court), on like selon un taux, on commente selon un taux.
// Comportement aléatoire à chaque session → reste humain.
export interface WarmupOpts {
  minMs: number            // durée mini de la session (ms)
  maxMs: number            // durée maxi de la session (ms)
  likeRate: number         // 0..1 : proba de liker un reel
  commentRate?: number     // 0..1 : proba de commenter un reel
  comments?: string[]      // pool de commentaires (tirés au hasard)
  glanceRate?: number      // 0..1 : proba de « glance » (regard court) — défaut 0.25
  keepApp?: boolean        // true : reste dans Instagram à la fin (retour au fil) — scroll entre deux posts d'une session
}
export interface WarmupResult { ok: boolean; reels: number; likes: number; comments: number }

const REELS_TAB = { x: TAB.reels.x, y: TAB.y } // onglet Reels = 2e icône de la barre du bas (Accueil · Reels · Messages · Recherche · Profil), vu le 22/11/2026
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

export async function warmupByVision(key: string, deviceId: string, opts: WarmupOpts, hooks?: VisionHooks): Promise<WarmupResult> {
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('❌ écran illisible (warm-up)'); return { ok: false, reels: 0, likes: 0, comments: 0 } }
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })
  const glanceRate = opts.glanceRate ?? 0.25

  // 0. Fermer un éventuel popup, puis ouvrir l'onglet Reels.
  await dismissPopups(key, deviceId, hooks)
  // on part du fil d'accueil (barre d'onglets visible) : sinon le tap « Reels » tombe sur autre chose (vu en vrai)
  { const s0 = await readScreenWords(key, deviceId); if (s0 && !homeFeedShown(s0.words, s0.H) && !isProfileScreen(s0.words, s0.H)) await goHomeTab(key, deviceId, W, H, hooks) }
  hooks?.log?.('🔥 Warm-up : ouverture des Reels…')
  await tapFrac(REELS_TAB.x, REELS_TAB.y)
  await sleep(2800)

  const duration = Math.round(rnd(opts.minMs, opts.maxMs))
  const endAt = Date.now() + duration
  hooks?.log?.(`   session ~${Math.round(duration / 1000)}s (like ${Math.round(opts.likeRate * 100)}%${opts.commentRate ? `, comment ${Math.round(opts.commentRate * 100)}%` : ''})`)
  let reels = 0, likes = 0, comments = 0

  while (Date.now() < endAt) {
    if (hooks?.shouldStop?.()) break
    // Toutes les 3 vidéos : une feuille Instagram (« Finish setting up your profile »…) a-t-elle recouvert les Reels ?
    // Sinon le double-tap « like » ou le swipe tomberait dedans et la suite (post suivant) serait bloquée.
    if (reels % 3 === 0 && await dismissIgInfoSheet(key, deviceId, hooks)) continue
    // … ou un tap a ouvert le profil d'un autre compte (vu en vrai sur STEVIE1) → retour aux Reels
    if (reels % 3 === 1) {
      const sc = await readScreenWords(key, deviceId)
      if (sc && otherPageShown(sc.words, sc.W, sc.H)) {
        hooks?.log?.('   profil d’un autre compte ouvert pendant le scroll → retour')
        await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.09 * sc.W), y: Math.round(0.068 * sc.H) }); await sleep(1800)
        reels++; continue
      }
    }
    // Regarder le reel : dwell aléatoire (glance court OU visionnage plus long).
    const glance = Math.random() < glanceRate
    await sleep(Math.round(glance ? rnd(800, 2200) : rnd(3500, 9000)))
    reels++
    if (hooks?.shouldStop?.()) break

    // Like (double-tap au centre) selon le taux.
    if (Math.random() < opts.likeRate) {
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.5 * W), y: Math.round(0.45 * H) })
      await sleep(150)
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.5 * W), y: Math.round(0.45 * H) })
      likes++
      hooks?.log?.(`   ❤️ like (${likes})`)
      await sleep(Math.round(rnd(600, 1400)))
    }

    // Commentaire (best-effort) selon le taux.
    if (opts.commentRate && opts.comments && opts.comments.length && Math.random() < opts.commentRate) {
      const text = opts.comments[Math.floor(Math.random() * opts.comments.length)]
      const ok = await tryComment(key, deviceId, text, W, H, hooks)
      if (ok) { comments++; hooks?.log?.(`   💬 commenté : "${text}"`) }
    }

    // Reel suivant : swipe vers le haut.
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(0.5 * W), y1: Math.round(0.80 * H), x2: Math.round(0.5 * W), y2: Math.round(0.20 * H), duration_ms: 350 })
    await sleep(Math.round(rnd(500, 1300)))
  }

  hooks?.log?.(`🏁 Warm-up terminé : ${reels} reels · ${likes} likes · ${comments} comments.`)
  await dismissIgInfoSheet(key, deviceId, hooks)
  if (opts.keepApp) {
    // session de posts : on reste dans Instagram, onglet Accueil VÉRIFIÉ (le « + » du post suivant est sur le fil)
    if (!await goHomeTab(key, deviceId, W, H, hooks)) hooks?.log?.('   ⚠ fil d’accueil non reconnu après le scroll')
  } else {
    await sendAction(key, deviceId, { type: 'press', name: 'home' })   // warm-up réussi : Instagram pas fermé (enchaînement possible)
    await sleep(1000)
  }
  return { ok: true, reels, likes, comments }
}

// Poste un commentaire sur le reel courant (best-effort) : ouvre les commentaires
// (icône bulle, droite), tape le champ, écrit, poste, puis referme.
async function tryComment(key: string, deviceId: string, text: string, W: number, H: number, hooks?: VisionHooks): Promise<boolean> {
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })
  try {
    await tapFrac(0.92, 0.55)   // icône commentaire (colonne d'actions à droite)
    await sleep(1800)
    await tapFrac(0.5, 0.92)    // champ « Add a comment… » en bas
    await sleep(1000)
    await sendAction(key, deviceId, { type: 'text', text })
    await sleep(800)
    // Bouton d'envoi (flèche/Post) à droite du champ, sinon on abandonne proprement.
    if (!await tapButton(key, deviceId, [/^post$/i, /^send$/i, /publier/i, /envoyer/i], { x: 0.92, y: 0.92 }, W, H, hooks, [0.85, 1], 'Post commentaire', 2, [0.6, 1])) {
      await sendAction(key, deviceId, { type: 'press', name: 'back' }); return false
    }
    await sleep(900)
    await sendAction(key, deviceId, { type: 'press', name: 'back' }) // referme la feuille commentaires
    await sleep(700)
    return true
  } catch { return false }
}

// ── Publication d'une STORY pilotée à la VISION (base — flow lien à compléter) ──
// Chemin (Instagram EN) d'après captures : (+ créateur) → mode STORY → galerie
// (vignette bas-gauche) → 1re vidéo (dernière uploadée) → Done (haut-droite) →
// icône sticker (droite) → [sticker lien + partage — à venir].
const STORY_ANCHORS = {
  galleryThumb: { x: 0.09, y: 0.93 }, // vignette galerie en bas-gauche du story camera (repli si non repérée)
  firstThumb: { x: 0.50, y: 0.40 },   // 1re vidéo de la galerie (dernière uploadée)
  doneBtn: { x: 0.87, y: 0.12 },      // « Done » haut-droite (après sélection vidéo)
  stickerIcon: { x: 0.91, y: 0.16 },  // icône « sticker » (tout à droite, 2e du haut sous Aa)
  searchBar: { x: 0.5, y: 0.18 },     // barre de recherche du tiroir stickers
  urlField: { x: 0.5, y: 0.21 },      // champ URL de « Add link »
  customText: { x: 0.5, y: 0.35 },    // « Customize sticker text »
  linkDone: { x: 0.88, y: 0.10 },      // « Done » de « Add link » (haut-droite, ligne du titre)
  stickerFrom: { x: 0.5, y: 0.43 },   // position initiale du sticker lien
  stickerTo: { x: 0.76, y: 0.80 },    // cible : bas-droite, juste AU-DESSUS des boutons du bas (« Your story »…)
  shareArrow: { x: 0.87, y: 0.93 },   // flèche bleue de partage (bas-droite)
  shareSheet: { x: 0.5, y: 0.93 },    // bouton « Share » de la feuille de partage (bas, pleine largeur)
}

/** Message d'Instagram « Your account isn't eligible to add links » (compte trop récent ou restreint : le sticker
 *  lien est refusé — vu le 05/12/2026 sur abigailkensss). Pure. */
export function linkNotEligibleShown(words: { text: string }[]): boolean {
  const t = new Set(words.map(o => o.text.toLowerCase().replace(/[^a-z]/g, '')))
  return t.has('eligible') && (t.has('links') || t.has('link'))
}
export const LINK_NOT_ALLOWED_MSG = 'Instagram n’autorise pas encore les liens en Story sur ce compte (« isn’t eligible to add links ») → aucune Story publiée'
const LINK_BLOCKED = new Set<string>()
/** La dernière Story de cet iPhone a échoué parce qu'Instagram refuse le sticker lien sur ce compte (échec certain :
 *  ni remise au propre par l'IA ni 2e essai). */
export function linkNotAllowed(deviceId: string): boolean { return LINK_BLOCKED.has(deviceId) }
export async function postStoryByVision(key: string, deviceId: string, opts: { caption?: string; link?: string; /** type du média envoyé : vérifié sur la case de la galerie avant de la taper */ media?: 'photo' | 'video'; anchors?: typeof STORY_ANCHORS }, hooks?: VisionHooks): Promise<boolean> {
  LINK_BLOCKED.delete(deviceId)
  const A = opts.anchors ?? STORY_ANCHORS
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) { hooks?.log?.('❌ écran illisible'); return false }
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })

  await dismissPopups(key, deviceId, hooks)
  await dismissIgInfoSheet(key, deviceId, hooks) // « Stories archive », « Introducing… » : bouton OK au milieu
  await clearAssistiveTouch(key, deviceId, hooks)
  // 1. Caméra Story ouverte DIRECTEMENT par iRemoTech (`open_app` cible `instagram_camera`, vérifiée en vrai le 25/11/2026 :
  //    caméra en mode STORY, vignette de la galerie en bas à gauche) ; sinon le créateur par le + (haut-gauche).
  let viaCam = false
  if (await openAppChecked(key, deviceId, 'instagram_camera', hooks)) {
    await sleep(1500)
    await dismissIgInfoSheet(key, deviceId, hooks)
    await grantPhotoAccessIfAsked(key, deviceId, hooks)
    const cs = await snapRetry(key, deviceId)
    if (cs && await findGalleryThumb(cs)) { viaCam = true; hooks?.log?.('📷 Caméra Story ouverte directement') }
    else hooks?.log?.('   caméra Story directe non reconnue → passage par le +')
  }
  if (!viaCam) hooks?.log?.('➕ Ouverture du créateur (+)…')
  const landing = viaCam ? 'other' : await tapCreatePlus(key, deviceId, W, H, REEL_ANCHORS.createPlus, hooks, 'story')
  await grantPhotoAccessIfAsked(key, deviceId, hooks)
  // 2. Mode STORY (bandeau du bas) — inutile si le + a rouvert directement la galerie « Add to story ». Barre masquée (Instagram a rouvert la caméra Story, une
  //    bulle d'effet la remplace) + vignette de galerie en bas-gauche → déjà sur la caméra.
  //    (Si c'était la caméra Reel, l'écran « Add link » n'apparaîtrait jamais → abandon sans post.)
  const inStoryCamera = async (s: string) => !!await findGalleryThumb(s)
  if (landing !== 'story-gallery') {
    if (!await selectMode(key, deviceId, [/story|stories/i], 'STORY', hooks, inStoryCamera)) return false
    await sleep(1600)
  }
  /** MIROIR de la photo de Story publiée en Reel (03/12/2026) : le média le plus récent de la galerie « Add to story »
   *  est-il du TYPE envoyé (photo : aucune durée sur sa case ; vidéo : une durée) ? Sinon le fichier envoyé n'est pas
   *  encore dans la pellicule et c'est un ANCIEN média (la vidéo du dernier Reel…) qui partirait en Story avec le lien.
   *  3 relectures espacées, puis rien n'est publié. Sans `opts.media` (type inconnu) : rien n'est vérifié. */
  const storyMediaOk = async (s0: NonNullable<Awaited<ReturnType<typeof readScreenWords>>>, gridTop0: number, cell: number): Promise<boolean> => {
    if (!opts.media) return true
    let s: typeof s0 | null = s0, gridTop = gridTop0
    for (let k = 0; ; k++) {
      if (s) {
        const cw = s.W / 3
        const video = await cellIsVideo(s.shot, s.words, { x0: cw * cell, x1: cw * (cell + 1), y0: gridTop, y1: gridTop + cw * 1.76 }, s.W, s.H)
        if (video === (opts.media === 'video')) return true
        // vidéo attendue mais durée non lue (vignette très claire) : second avis de l'IA, à la 1re et à la dernière lecture
        if (opts.media === 'video' && (k === 0 || k === MEDIA_WAITS.length) && await brainSeesVideo(s, cell, 3, hooks)) return true
      }
      if (k >= MEDIA_WAITS.length || hooks?.shouldStop?.()) break
      hooks?.log?.(`   ⏳ le média le plus récent de la pellicule n’est pas celui qui vient d’être envoyé (pas le bon type) : pas encore arrivé → ${MEDIA_WAITS[k] / 1000} s puis relecture`)
      await sleep(MEDIA_WAITS[k])
      s = await readScreenWords(key, deviceId)
      const again = s ? storyGalleryPick(s.words, s.W, s.H) : null
      if (again) gridTop = again.gridTop; else s = null   // la galerie n'est plus à l'écran : rien à en conclure
    }
    hooks?.log?.(`❌ ${STORY_MEDIA_NOT_ARRIVED}`)
    return false
  }
  // 2bis. Galerie « Add to story » ouverte DIRECTEMENT (depuis la galerie POST, iPhone normal) : 3 colonnes sous « Recents »,
  //       1re case = appareil photo → le média le plus récent est la case juste après. Pas de caméra ni de vignette.
  const sg = await readScreenWords(key, deviceId)
  const sgPick = sg ? storyGalleryPick(sg.words, sg.W, sg.H) : null
  if (sg && sgPick) {
    const cw = sg.W / 3
    const camera = (await meanLuma(sg.shot, 0.04, (sgPick.gridTop + cw * 0.15) / sg.H, 0.29, (sgPick.gridTop + cw * 1.5) / sg.H)) < 60
    if (!await storyMediaOk(sg, sgPick.gridTop, camera ? 1 : 0)) return false
    const x = Math.round(camera ? cw * 1.5 : cw * 0.5), y = sgPick.y
    hooks?.log?.(`🖼️ Galerie « Add to story » → média le plus récent (${camera ? '2e case, après l’appareil photo' : '1re case'}) → tap (${x}, ${y})`)
    await sendAction(key, deviceId, { type: 'tap', x, y })
    return finishStoryFromEditor(key, deviceId, W, H, A, opts, hooks)
  }
  // 3. Ouvrir la galerie : la VIGNETTE en bas-gauche = dernier média de la pellicule, donc la
  //    vidéo qu'on vient d'envoyer. Repérée à l'image (bordure blanche) ; son aperçu sert
  //    ensuite à retrouver CE média dans la galerie.
  hooks?.log?.('🖼️ Ouverture de la galerie (vignette en bas à gauche)…')
  const camShot = await snapRetry(key, deviceId)
  const thumb = camShot ? await findGalleryThumb(camShot) : null
  const tx = thumb ? thumb.cx : Math.round(A.galleryThumb.x * W), ty = thumb ? thumb.cy : Math.round(A.galleryThumb.y * H)
  hooks?.log?.(thumb ? `   vignette repérée → tap (${tx}, ${ty})` : `   vignette non repérée → position connue (${tx}, ${ty})`)
  // Galerie ouverte = la vignette a disparu (ou, sans repère, un titre de galerie est lu).
  const galleryOpen = async () => {
    if (!thumb) return hasText(key, deviceId, [/^recents?$/i, /^r[ée]cents?$/i, /^select$/i, /^s[ée]lectionner$/i, /^gallery$/i, /^galerie$/i, /^pellicule$/i], hooks, { cropY: [0, 0.5], tries: 2 })
    const s = await snapRetry(key, deviceId)
    const t2 = s ? await findGalleryThumb(s) : null
    return !t2 || Math.abs(t2.cx - thumb.cx) > thumb.size || Math.abs(t2.cy - thumb.cy) > thumb.size
  }
  let opened = false
  for (let attempt = 0; attempt < 3 && !opened; attempt++) {
    if (hooks?.shouldStop?.()) return false
    if (attempt < 2) await sendAction(key, deviceId, { type: 'tap', x: tx, y: ty })
    else {
      // Dernier recours : balayage VERTICAL vers le haut (ouvre la pellicule, sans toucher aux effets).
      hooks?.log?.('   ↑ balayage vers le haut pour ouvrir la pellicule…')
      await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W * 0.5), y1: Math.round(H * 0.6), x2: Math.round(W * 0.5), y2: Math.round(H * 0.2), duration_ms: 400 })
    }
    await sleep(1800)
    // alertes iOS (caméra / micro → Allow, photos → accès complet) : sinon l'IA les refusait (« Don't Allow », SEDRA4)
    await grantPhotoAccessIfAsked(key, deviceId, hooks)
    opened = await galleryOpen()
    if (!opened) hooks?.log?.(`   galerie pas encore ouverte (essai ${attempt + 1}/3)`)
  }
  if (!opened) opened = await rescue(key, deviceId, 'Open the photo gallery to add the most recent picture to this Instagram story (gallery thumbnail at the bottom left of the story camera). Do not take a photo, do not change settings.', galleryOpen, hooks)
  if (!opened) { hooks?.log?.('❌ galerie non ouverte → container suivant'); return false }
  // 4. La vidéo la plus récente : la case de la galerie qui montre le même média que la vignette
  //    (repli : 1re case, position connue).
  hooks?.log?.('🎞️ Sélection de la vidéo la plus récente…')
  // Galerie « Add to story » reconnue → POSITION (case après l'appareil photo) : la vignette de la caméra montre parfois
  // le dernier média UTILISÉ, pas le dernier ajouté (testé le 21/11/2026 : elle montrait une ancienne photo).
  const sg2 = await readScreenWords(key, deviceId)
  const pick2 = sg2 ? storyGalleryPick(sg2.words, sg2.W, sg2.H) : null
  if (sg2 && pick2) {
    const cw = sg2.W / 3
    const camera = (await meanLuma(sg2.shot, 0.04, (pick2.gridTop + cw * 0.15) / sg2.H, 0.29, (pick2.gridTop + cw * 1.5) / sg2.H)) < 60
    if (!await storyMediaOk(sg2, pick2.gridTop, camera ? 1 : 0)) return false
    const x = Math.round(camera ? cw * 1.5 : cw * 0.5)
    hooks?.log?.(`🖼️ Galerie « Add to story » → média le plus récent (${camera ? '2e case' : '1re case'}) → tap (${x}, ${pick2.y})`)
    await sendAction(key, deviceId, { type: 'tap', x, y: pick2.y })
    return finishStoryFromEditor(key, deviceId, W, H, A, opts, hooks)
  }
  let cell: { cx: number; cy: number } | null = null
  for (let i = 0; i < 2 && thumb && !cell; i++) {
    if (i) await sleep(1200) // vignettes de la galerie encore en chargement
    const g = await snapRetry(key, deviceId)
    cell = g ? await findMatchingCell(g, thumb.sig) : null
  }
  if (cell) {
    hooks?.log?.(`🎞️ vidéo la plus récente repérée (case ${cell.cx}, ${cell.cy}) → tap`)
    await sendAction(key, deviceId, { type: 'tap', x: cell.cx, y: cell.cy })
  } else {
    // tap à l'aveugle SEULEMENT si une galerie est vraiment à l'écran (SEDRA9, 26/11/2026 : profil affiché → un Reel ouvert)
    const isGallery = () => hasText(key, deviceId, [/^recents?$/i, /^r[ée]cents?$/i, /^gallery$/i, /^story$/i, /^select$/i], hooks, { cropY: [0, 0.3], tries: 1 })
    if (!await isGallery() && !await rescue(key, deviceId, 'Open the "Add to story" photo gallery (story camera → gallery thumbnail at the bottom left). Do not take a photo.', isGallery, hooks)) {
      hooks?.log?.('❌ galerie de la Story non affichée → rien n’est publié'); return false
    }
    hooks?.log?.('   vidéo non reconnue dans la galerie → 1re case (position connue)')
    await tapFrac(A.firstThumb.x, A.firstThumb.y)
  }
  return finishStoryFromEditor(key, deviceId, W, H, A, opts, hooks)
}

/** Galerie « Add to story » (titre en haut, raccourcis Add Yours / Music / Collage, « Recents ») : y du centre de la
 *  1re rangée de cases (cases hautes : ~1,76 × la largeur d'une colonne) et haut de la grille. null sinon. Pure. */
export function storyGalleryPick(words: { text: string; cx: number; cy: number }[], W: number, H: number): { y: number; gridTop: number } | null {
  const top = (re: RegExp) => words.some(o => re.test(o.text) && o.cy < H * 0.12)
  const title = top(/^add$/i) && top(/^story$/i)
  const shortcuts = words.some(o => /^(collage|music)$/i.test(o.text) && o.cy < H * 0.35)
  const rec = words.find(o => /^r[ée]cents?$/i.test(o.text) && o.cy > H * 0.15 && o.cy < H * 0.5)
  if (!rec || !(title || shortcuts)) return null
  const cw = W / 3, gridTop = Math.round(rec.cy + 0.067 * W)
  return { y: Math.round(gridTop + cw * 0.88), gridTop }
}

/** Écran « Add link » du sticker lien (et non le tiroir des stickers). Pure. */
export function addLinkScreen(words: { text: string }[]): boolean {
  const has = (re: RegExp) => words.some(o => re.test(o.text))
  // « Customize sticker text » n'existe QUE sur l'écran Add link : il suffit, même si le tiroir se lit encore derrière
  // la feuille (vu le 30/11/2026 sur SEDRA1 : écran ouvert, confirmé par l'IA, mais refusé à cause du mot « Stickers »)
  if (has(/^customi[sz]e$/i)) return true
  if (has(/^(giphy|stickers)$/i) || has(/^searching/i)) return false
  return has(/^url[:.]?$/i)
}
/** Sticker « Link » dans le tiroir après la recherche « link » : le mot lu (sous « Stickers », au-dessus de « GIPHY »),
 *  sinon la puce juste sous l'intitulé « Stickers » (+5,8 % de la hauteur). Pure. */
export function linkStickerPoint(words: { text: string; cx: number; cy: number }[], W: number, H: number): { x: number; y: number } | null {
  const st = words.find(o => /^stickers$/i.test(o.text) && o.cy < H * 0.4)
  const gi = words.find(o => /^giphy$/i.test(o.text) && o.cy < H * 0.5)
  const lo = st ? st.cy + 5 : H * 0.15, hi = gi ? gi.cy - 5 : H * 0.35
  const w = words.find(o => /^link$/i.test(o.text) && o.cy > lo && o.cy < hi)
  if (w) return { x: w.cx, y: w.cy }
  if (st) return { x: Math.round(W * 0.52), y: Math.round(st.cy + 0.058 * H) }
  return null
}

// ── Reel d'ESSAI (« Trial ») ─────────────────────────────────────────────────────────────────────────────────────────
/** Ligne « Trial » de la page de partage d'un Reel : libellé à gauche, interrupteur à droite. Renvoie le point de
 *  l'interrupteur. Pure. */
export function trialRow(words: { text: string; cx: number; cy: number }[], W: number, H: number): { x: number; y: number } | null {
  const w = words.filter(o => /^trial$/i.test(o.text) && o.cx < W * 0.5 && o.cy > H * 0.22 && o.cy < H * 0.9).sort((a, b) => a.cy - b.cy)[0]
  return w ? { x: Math.round(0.885 * W), y: Math.round(w.cy + 0.006 * H) } : null
}
/** Interrupteur ALLUMÉ = une couleur vive (bleu Instagram ou vert iOS) lue à au moins 2 endroits de sa piste.
 *  Gris, blanc ou noir = éteint (ou illisible : dans le doute, éteint). Pure. */
export function toggleLit(samples: [number, number, number][]): boolean {
  return samples.filter(([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx - mn > 80 && mx > 140 && (b === mx || g === mx) }).length >= 2
}
async function trialToggleLit(shot: string, W: number, H: number, y: number): Promise<boolean> {
  const pts: [number, number, number][] = []
  for (const fx of [0.81, 0.84, 0.87, 0.9, 0.93]) for (const dy of [0, 0.012]) pts.push(await pixelRgb(shot, Math.round(fx * W), Math.round(y + dy * H), 2))
  return toggleLit(pts)
}
/** Page de partage d'un Reel : allume l'interrupteur « Trial » (Reel d'essai, montré d'abord aux non-abonnés) et le
 *  VÉRIFIE. true = allumé et prouvé à l'écran ; false = interrupteur absent (compte non professionnel / non éligible)
 *  ou non prouvé → l'appelant NE PUBLIE PAS (jamais un Reel normal à la place d'un essai). Ne touche jamais Share.
 *  Écrit d'après l'écran Android connu (ligne « Trial » → fenêtre d'info « Close ») : pas encore testé en vrai sur iPhone. */
export async function enableTrialByVision(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  hooks?.log?.('🧪 Reel d’essai : interrupteur « Trial »…')
  const tap = (x: number, y: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(x), y: Math.round(y) })
  type Scr = NonNullable<Awaited<ReturnType<typeof readScreenWords>>>
  // feuille d'info ouverte par l'interrupteur : « Close » / « Got it » = toujours une feuille (la page de partage n'a pas
  // ces mots) → fermée d'abord, même si son titre contient « trial » ; « OK » / « Done » seulement sans ligne « Trial ».
  // Jamais « Share ».
  const closeInfo = async (scr: Scr): Promise<boolean> => {
    const low = (o: { cy: number }) => o.cy > scr.H * 0.45
    const strong = scr.words.find(o => /^close[.!]?$/i.test(o.text) && low(o))
      ?? scr.words.find(o => /^got$/i.test(o.text) && low(o) && scr.words.some(i => /^it[.!]?$/i.test(i.text) && Math.abs(i.cy - o.cy) < 14))
    const c = strong ?? (trialRow(scr.words, scr.W, scr.H) ? undefined : scr.words.find(o => /^(ok|done)[.!]?$/i.test(o.text) && low(o)))
    if (!c) return false
    hooks?.log?.(`   fenêtre d’info du Reel d’essai → « ${c.text} »`)
    await tap(c.cx, c.cy); await sleep(1600)
    return true
  }
  // 1. trouver la ligne (page de partage défilée vers le bas, puis vers le haut)
  const find = async (): Promise<{ scr: Scr; row: { x: number; y: number } } | null> => {
    let closes = 0
    for (let k = 0; k < 6; k++) {
      if (hooks?.shouldStop?.()) return null
      const scr = await readScreenWords(key, deviceId)
      if (!scr) { await sleep(1000); continue }
      if (closes < 3 && await closeInfo(scr)) { closes++; k--; continue }
      const row = trialRow(scr.words, scr.W, scr.H)
      if (row) return { scr, row }
      const pv = mediaPreviewDone(scr.words, scr.W, scr.H)
      if (pv && closes < 3) { closes++; await tap(pv.x, pv.y); await sleep(1500); k--; continue }
      if (await captionEditorShown(scr) && closes < 3) { closes++; await tapCaptionCheck(key, deviceId, scr.W, scr.H, scr.shot); await sleep(1600); k--; continue }
      const down = k < 3
      await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(scr.W / 2), y1: Math.round((down ? 0.74 : 0.42) * scr.H), x2: Math.round(scr.W / 2), y2: Math.round((down ? 0.42 : 0.74) * scr.H), duration_ms: 500 })
      await sleep(1200)
    }
    return null
  }
  let cur = await find()
  if (!cur) { hooks?.log?.('⛔ Reel d’essai indisponible sur ce compte (interrupteur « Trial » introuvable : compte professionnel requis) → rien n’est publié'); return false }
  // 2. allumer, en PROUVANT que c'est bien l'interrupteur : on doit le voir passer d'éteint à allumé (3 taps au plus)
  const litNow = (c: { scr: Scr; row: { x: number; y: number } }) => trialToggleLit(c.scr.shot, c.scr.W, c.scr.H, c.row.y)
  // couleur non lue (interrupteur d'un autre style) : l'IA regarde la capture et tranche — « done » = allumé
  const judge = async (c: { scr: Scr }): Promise<boolean> => {
    if (!hasVisionBrain()) return false
    const act = await askBrain(c.scr.shot, c.scr.words, c.scr.W, c.scr.H, 'Do NOT tap anything. Look at the switch on the right of the "Trial" row of this Instagram share page. Answer done ONLY if that switch is clearly ON (knob on the right side, coloured track). If it is OFF, missing or you are not sure, answer stop.').catch(() => null)
    if (act?.kind === 'done') { hooks?.log?.(`   ✓ « Trial » allumé (confirmé par ${visionBrainName()})`); return true }
    return false
  }
  const press = async (why: string): Promise<boolean> => {
    hooks?.log?.(why)
    await tap(cur!.row.x, cur!.row.y); await sleep(1800)
    const next = await find()
    if (next) cur = next
    return !!next
  }
  let colourOk = true
  if (await litNow(cur)) {
    // déjà allumé à l'arrivée : on l'éteint d'abord (une décoration colorée ne s'éteint pas), puis on le rallume
    if (!await press('   « Trial » semble déjà allumé → éteint puis rallumé pour le prouver')) return false
    if (await litNow(cur)) colourOk = false   // la couleur ne suit pas l'interrupteur : seule l'IA peut trancher
  }
  if (colourOk) {
    if (!await press('   tap sur l’interrupteur « Trial »')) return false
    if (await litNow(cur)) { hooks?.log?.('   ✓ « Trial » allumé (vérifié à l’écran)'); return true }
    if (await judge(cur)) return true
  } else {
    if (await judge(cur)) return true
    if (await press('   tap sur l’interrupteur « Trial »') && await judge(cur)) return true
  }
  hooks?.log?.('⛔ interrupteur « Trial » non confirmé allumé → rien n’est publié (jamais un Reel normal à la place d’un essai)')
  return false
}

/** Lien CTA SANS « https:// » : c'est ce qui est enregistré, affiché et tapé dans le sticker (demande du propriétaire,
 *  30/11/2026 — Instagram ajoute le protocole lui-même). Pure. */
export const bareLink = (link?: string | null): string => (link ?? '').trim().replace(/^https?:\/\//i, '')
/** Texte affiché par le sticker lien sans texte perso : le domaine (sans www). Pure. */
export function stickerDomain(link?: string): string {
  if (!link) return ''
  try { return new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`).hostname.replace(/^www\./i, '') } catch { return '' }
}
const normTok = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]/g, '')
/** Boîte du texte du sticker lien dans l'éditeur de Story (ligne qui contient le plus de mots du libellé),
 *  hors en-tête et barre du bas. Pure. */
export function findStickerBox(words: { text: string; x: number; w: number; cx: number; cy: number }[], label: string, W: number, H: number): { x0: number; x1: number; cx: number; cy: number } | null {
  const toks = label.split(/\s+/).map(normTok).filter(t => t.length > 0)
  if (!toks.length) return null
  const hits = words.filter(o => {
    const t = normTok(o.text)
    if (!t || o.cy < H * 0.1 || o.cy > H * 0.93) return false
    return toks.some(k => t === k || (k.length >= 4 && t.length >= 4 && (t.includes(k) || k.includes(t))))
  })
  if (!hits.length) return null
  let best: typeof hits = []
  for (const h of hits) {
    const line = hits.filter(o => Math.abs(o.cy - h.cy) < H * 0.025)
    const n = new Set(line.map(o => normTok(o.text))).size
    if (n > new Set(best.map(o => normTok(o.text))).size) best = line
  }
  // le libellé d'une seule lettre/mot court peut traîner ailleurs : au moins la moitié des mots requise
  if (new Set(best.map(o => normTok(o.text))).size < Math.ceil(toks.length / 2)) return null
  const x0 = Math.min(...best.map(o => o.x)), x1 = Math.max(...best.map(o => o.x + o.w))
  const cy = best.reduce((a, o) => a + o.cy, 0) / best.length
  return { x0, x1, cx: (x0 + x1) / 2, cy }
}
/** Sticker dans le coin bas-droite (bord droit du texte LU ≥ 80 % de la largeur, hauteur 70–88 %). L'emoji de fin
 *  (💗, 💕…) n'est pas lu par l'OCR : un sticker bien calé finit son texte vers 85 % (vu en vrai le 26/11/2026). Pure. */
export function stickerInCorner(box: { x1: number; cy: number }, W: number, H: number): boolean {
  return box.x1 >= W * 0.8 && box.cy >= H * 0.7 && box.cy <= H * 0.88
}
/** Glissement qui amène le bord droit du texte à 92 % de la largeur et le sticker à 80 % de la hauteur
 *  (au-dessus des boutons « Your story »…, loin de la corbeille centrale). Pure. */
export function stickerDrag(box: { x1: number; cx: number; cy: number }, W: number, H: number): { x1: number; y1: number; x2: number; y2: number } {
  const dx = W * 0.92 - box.x1, dy = H * 0.8 - box.cy
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)))
  return { x1: Math.round(box.cx), y1: Math.round(box.cy), x2: clamp(box.cx + dx, W * 0.1, W * 0.95), y2: clamp(box.cy + dy, H * 0.15, H * 0.86) }
}

// Suite commune de la Story, une fois le média choisi : éditeur → stickers → lien → partage.
async function finishStoryFromEditor(key: string, deviceId: string, W: number, H: number, A: typeof STORY_ANCHORS, opts: { caption?: string; link?: string; media?: 'photo' | 'video' }, hooks?: VisionHooks): Promise<boolean> {
  const tapFrac = (fx: number, fy: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(fx * W), y: Math.round(fy * H) })
  await sleep(3500) // laisse le média se charger (le « Done » apparaît ensuite)
  await dismissIgInfoSheet(key, deviceId, hooks) // « Introducing story-to-story sharing » (iPhone normal)
  // 5. Done (haut-droite) — si absent, on saute juste l'étape et on continue (des fois il n'y en a pas).
  //    Zone [0,04 ; 0,16] : la barre d'état (souvent bleue) était prise pour le bouton.
  // Éditeur de Story déjà affiché (« Your story » / « Close Friends » / « Add a caption » en bas) → pas de Done à chercher
  // Galerie « Add to story » ENCORE affichée : le tap sur le média n'a pas pris (vu le 30/11/2026 sur SEDRA10 et SEDRA3 :
  // on cherchait ensuite les stickers sur la galerie → outil Texte ouvert, 1er essai perdu) → média retapé, 2 fois au plus
  let ed0 = await readScreenWords(key, deviceId)
  for (let g = 0; g < 2 && ed0; g++) {
    const pick = storyGalleryPick(ed0.words, ed0.W, ed0.H)
    if (!pick) break
    hooks?.log?.('   galerie « Add to story » encore affichée → média retapé')
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(ed0.W * 0.5), y: pick.y })
    await sleep(3500)
    await dismissIgInfoSheet(key, deviceId, hooks)
    ed0 = await readScreenWords(key, deviceId)
  }
  // repères : « Your story / Close Friends / Add a caption » en bas, OU la flèche bleue de partage en bas à droite
  // (repérée à l'image, sans lecture : vu en vrai, la lecture ne voyait que « o, =D, 6 » et le repli « bouton bleu Done »
  // tapait au milieu de la Story → outil Texte ouvert → stickers impossibles)
  const arrow = ed0 ? await findBlueButton(ed0.shot, 0.85, 1) : null
  const inEditor = !!ed0 && (ed0.words.some(o => o.cy > ed0.H * 0.8 && /^(friends|caption|caption\.+)$/i.test(o.text.replace(/[^a-z.]/gi, ''))) || (!!arrow && arrow.cx > ed0.W * 0.78))
  if (inEditor) hooks?.log?.('   éditeur de Story déjà ouvert (pas de Done)')
  else if (!await tapButton(key, deviceId, [/^done$|terminé/i], A.doneBtn, W, H, hooks, [0.04, 0.16], 'Done', 6)) hooks?.log?.('   (pas de Done → on continue)')
  await sleep(inEditor ? 800 : 2600)
  await dismissIgInfoSheet(key, deviceId, hooks)
  // 6. Icône sticker (colonne de droite) → tiroir des stickers. VÉRIFIÉ avant d'écrire quoi que ce soit : sur
  //    certaines stories (photo) la colonne est décalée et le tap ouvrait l'outil Texte (« link » écrit en texte).
  if (!opts.link || !opts.link.trim()) { hooks?.log?.('⚠ Aucun lien fourni pour la story.'); return false }
  await clearAssistiveTouch(key, deviceId, hooks, 'left')
  // outil Texte ouvert par erreur (« Classic / Modern » en bas) → refermé par « Done » (haut-droite), sans rien écrire
  if (await hasText(key, deviceId, [/^(classic|modern|signature|typewriter)$/i], hooks, { tries: 1, cropY: [0.6, 1] })) {
    hooks?.log?.('   outil Texte ouvert → fermé sans écrire')
    await tapFrac(A.doneBtn.x, 0.065); await sleep(1500)
  }
  hooks?.log?.('🔖 Ouverture des stickers…')
  let tray = false
  // 1er essai : BALAYAGE VERS LE HAUT au milieu de la Story (geste natif d'Instagram qui ouvre le tiroir des stickers),
  // loin de la colonne d'outils de droite — le bouton AssistiveTouch, estompé (semi-transparent) donc invisible pour le
  // détecteur, s'y pose et recevait le tap de l'icône sticker (vu en vrai le 26/11/2026 sur STEVIE3).
  await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W * 0.45), y1: Math.round(H * 0.7), x2: Math.round(W * 0.45), y2: Math.round(H * 0.25), duration_ms: 350 })
  await sleep(1800)
  if (await hasText(key, deviceId, [/^search$/i, /^rechercher$/i, /^giphy$/i], hooks, { tries: 2, cropY: [0, 0.6] })) { tray = true; hooks?.log?.('   tiroir des stickers ouvert (balayage vers le haut)') }
  // (0,22 = icône MUSIQUE juste sous le sticker sur iPhone normal → essayée en dernier)
  if (!tray) for (const fy of [A.stickerIcon.y, 0.10, 0.28, 0.22]) {
    await dismissIgInfoSheet(key, deviceId, hooks) // « Introducing story-to-story sharing » peut arriver en retard
    await tapFrac(A.stickerIcon.x, fy)
    await sleep(1700)
    if (await hasText(key, deviceId, [/^search$/i, /^rechercher$/i, /^giphy$/i], hooks, { tries: 2, cropY: [0, 0.6] })) { tray = true; break }
    // feuille MUSIQUE ouverte par erreur (« For you / Trending ») → tap sur l'aperçu en haut pour la fermer
    if (await hasText(key, deviceId, [/^trending$/i, /^saved$/i], hooks, { tries: 1, cropY: [0.4, 0.75] })) {
      hooks?.log?.('   feuille Musique ouverte par erreur → fermée, icône suivante')
      await tapFrac(0.5, 0.2); await sleep(1500); continue
    }
    // outil Texte ouvert par erreur (« Classic / Modern », « Done ») → on le referme SANS rien écrire
    if (await hasText(key, deviceId, [/^(classic|modern|signature|typewriter)$/i], hooks, { tries: 1, cropY: [0.6, 1] })) {
      hooks?.log?.('   outil Texte ouvert par erreur → fermé sans écrire, icône suivante')
      await tapFrac(A.doneBtn.x, 0.06); await sleep(1500)
    } else hooks?.log?.('   tiroir des stickers pas ouvert → icône suivante')
  }
  if (!tray) tray = await rescue(key, deviceId, 'Open the STICKERS tray of this Instagram story editor (the square smiley sticker icon in the right column, or swipe up on the story). Do not type any text, do not add music.',
    () => hasText(key, deviceId, [/^search$/i, /^rechercher$/i, /^giphy$/i], hooks, { tries: 2, cropY: [0, 0.6] }), hooks)
  if (!tray) { hooks?.log?.('❌ tiroir des stickers introuvable → rien n’est publié'); return false }

  // 7. Recherche → « link ».
  if (!await findTapText(key, deviceId, [/search|rechercher/i], hooks, { label: 'Search', maxY: 0.6, tries: 3 })) {
    await tapFrac(A.searchBar.x, A.searchBar.y) // repli : tap la barre de recherche
  }
  await sleep(1000)
  await sendAction(key, deviceId, { type: 'text', text: 'link' })
  await sleep(1400)
  // résultats de la recherche lents (réseau qui revient après le mode avion : SEDRA7 / SEDRA10 le 26/11/2026) → jusqu'à ~10 s
  for (let w = 0; w < 5; w++) {
    const r = await readScreenWords(key, deviceId)
    if (r && linkStickerPoint(r.words, r.W, r.H)) break
    if (w === 0) hooks?.log?.('   résultats « link » pas encore chargés → attente…')
    await sleep(2000)
  }
  // 8. Sticker « Link » : OCR recadré serré sur la ligne « Stickers » (exclut GIPHY),
  //    sinon POSITION connue (après recherche « link » le bouton est toujours au même
  //    endroit) → ne bloque plus.
  // VÉRIF : écran « Add link » = « URL » ou « Customize sticker text », et PLUS le tiroir (« Stickers » / « GIPHY »).
  // ⚠ « Cancel » seul ne prouve rien : il est aussi à côté de la recherche du tiroir (le 21/11/2026 l'URL a été
  // tapée dans la recherche et la Story est partie SANS lien).
  const onAddLink = async () => {
    const scr = await readScreenWords(key, deviceId)
    if (!scr) return false
    return addLinkScreen(scr.words)
  }
  let linkOk = false
  for (let t = 0; t < 3 && !linkOk; t++) {
    if (hooks?.shouldStop?.()) return false
    const scr = await readScreenWords(key, deviceId)
    const pt = scr ? linkStickerPoint(scr.words, scr.W, scr.H) : null
    if (pt) {
      hooks?.log?.(`🔗 sticker « Link » → tap (${pt.x}, ${pt.y})${t ? ` (essai ${t + 1})` : ''}`)
      await sendAction(key, deviceId, { type: 'tap', x: pt.x, y: pt.y })
    } else {
      hooks?.log?.('   « Link » non lu → position connue')
      await tapFrac(0.52, 0.265)
    }
    await sleep(2000)
    linkOk = await onAddLink()
    if (!linkOk) { await sleep(1200); linkOk = await onAddLink() }
    if (!linkOk) {
      const chk = await readScreenWords(key, deviceId)
      if (chk && linkNotEligibleShown(chk.words)) {
        LINK_BLOCKED.add(deviceId)
        hooks?.log?.(`❌ ${LINK_NOT_ALLOWED_MSG}`)
        const ok = chk.words.find(o => /^ok$/i.test(o.text))
        if (ok) await sendAction(key, deviceId, { type: 'tap', x: ok.cx, y: ok.cy })
        return false
      }
    }
  }
  if (!linkOk) linkOk = await rescue(key, deviceId, 'Open the "Add link" screen of the LINK sticker: in the stickers tray search "link" and tap the "Link" sticker (screen with a URL field and "Customize sticker text"). Never type in the search a URL.', onAddLink, hooks)
  if (!linkOk) {
    hooks?.log?.('❌ écran « Add link » non atteint → rien n’est publié (container suivant)')
    return false
  }
  // 9. Saisir l'URL — le champ URL est déjà focus à l'ouverture, on tape directement.
  hooks?.log?.('🔗 Saisie de l’URL…')
  await sendAction(key, deviceId, { type: 'text', text: bareLink(opts.link) })
  await sleep(900)
  {
    // URL bien arrivée dans le champ ? (domaine relu, zoom sur le haut de l'écran). JAMAIS de 2e saisie à l'aveugle :
    // si la 1re était passée sans être relue, le lien serait doublé (« …sf-testhttps://… »).
    const dom = normTok(stickerDomain(opts.link).split('.')[0] ?? '')
    if (dom) {
      // le texte tapé n'apparaît qu'après ~1 à 2 s (vu en vrai : lu « non relu » à 0,9 s alors que l'URL était là)
      let seen = false
      for (let k = 0; k < 3 && !seen; k++) {
        await sleep(1500)
        const shot = await snapRetry(key, deviceId)
        const words = shot ? await ocrWords(shot, undefined, { threshold: null, scale: 3, psms: ['6'], cropY: [0.05, 0.45] }) : []
        seen = words.some(o => normTok(o.text).includes(dom.slice(0, 6)))
      }
      hooks?.log?.(seen ? '   ✓ URL relue dans le champ' : '   ⚠ URL non relue dans le champ (on continue)')
    }
  }
  // 10. Texte du sticker (facultatif) via « Customize sticker text ».
  if (opts.caption && opts.caption.trim()) {
    if (await findTapText(key, deviceId, [/customize|sticker text/i], hooks, { label: 'Customize sticker text', tries: 3 })) {
      await sleep(1200)
      await typeRich(key, deviceId, opts.caption.trim())
      await sleep(800)
    }
  }
  // 11. Done de « Add link » : on a DÉJÀ vérifié l'écran (8b) et le bouton est toujours
  //     en haut-droite → on tape sa position directement (fiable, sans OCR capricieux).
  hooks?.log?.('✅ Validation « Done » (haut-droite)…')
  await tapFrac(A.linkDone.x, A.linkDone.y)
  await sleep(2200)
  // « Add link » toujours affiché = le ✓ n'a pas reçu le tap : le bouton AssistiveTouch ESTOMPÉ (semi-transparent, donc
  // invisible pour le détecteur) est posé dessus (vu en vrai le 26/11/2026 sur STEVIE3). Glissement depuis le ✓ vers le
  // bord gauche (déplace le bouton s'il est là, sans effet sinon), puis ✓ à nouveau.
  // Le tap sur le bouton AssistiveTouch peut aussi ouvrir le SÉLECTEUR D'APPS (vu en vrai sur STEVIE3 : cartes Gmail /
  // Téléphone, Instagram à droite) → ni « Add link » ni éditeur : on rouvre Instagram par sa carte (à droite).
  // Sélecteur d'apps reconnu POSITIVEMENT (noms d'apps au-dessus des cartes) — sinon AUCUN tap : vu en vrai, un faux
  // positif (éditeur pas encore reconnu juste après le ✓) tapait sur la Story et ouvrait l'outil Texte.
  const switcherShown = async () => {
    const r = await readScreenWords(key, deviceId)
    return !!r && r.words.some(o => o.cy < r.H * 0.15 && o.cy > r.H * 0.04 && /^(gmail|settings|réglages|phone|téléphone|messages|safari|photos|mail|notes|music|musique|telegram|calendar|calendrier|weather|météo|clock|horloge|files|fichiers)$/i.test(o.text))
  }
  if (!await onAddLink() && await switcherShown()) {
    hooks?.log?.('   ✓ intercepté (sélecteur d’apps ouvert) → retour sur Instagram')
    await tapFrac(0.9, 0.5)
    await sleep(2000)
  }
  // outil Texte ouvert par un tap égaré (« Classic / Modern » en bas) → refermé par « Done » (haut-droite), sans écrire
  if (await hasText(key, deviceId, [/^(classic|modern|signature|typewriter)$/i], hooks, { tries: 1, cropY: [0.6, 1] })) {
    hooks?.log?.('   outil Texte ouvert → fermé sans écrire')
    await tapFrac(A.doneBtn.x, 0.065); await sleep(1500)
  }
  for (let k = 0; k < 2 && await onAddLink(); k++) {
    hooks?.log?.('   « Add link » encore ouvert → bouton AssistiveTouch déplacé du ✓, nouvel essai')
    await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(A.linkDone.x * W), y1: Math.round(A.linkDone.y * H), x2: 30, y2: Math.round(H * 0.5), duration_ms: 700 })
    await sleep(1800)
    await tapFrac(A.linkDone.x, A.linkDone.y)
    await sleep(2200)
  }
  if (await onAddLink()) await rescue(key, deviceId, 'Confirm this "Add link" screen: tap the check mark / Done at the top right. Never tap Cancel or the X.', async () => !(await onAddLink()), hooks)
  if (await onAddLink()) { hooks?.log?.('❌ écran « Add link » impossible à valider → rien n’est publié'); return false }
  // 12. Glisser le sticker (placé au CENTRE par défaut) dans le coin BAS-DROITE — swipe continu
  //     (doigt qui reste appuyé). On lit où il est (texte du sticker), on vise son bord droit à
  //     ~92 % de la largeur, puis on relit : jusqu'à 3 essais tant qu'il n'est pas dans le coin.
  const stickerLabel = (opts.caption && opts.caption.trim()) || stickerDomain(opts.link)
  // Le texte du sticker (noir sur pastille blanche) n'est lu qu'en mode « bloc » (psm 6) sur des bandes
  // horizontales — le mode épars (psm 11) plein écran ne le voit pas (vérifié sur captures réelles).
  const readSticker = async () => {
    const shot = await snapRetry(key, deviceId)
    if (!shot) return null
    const words: OcrWord[] = []
    for (const band of [[0.12, 0.4], [0.3, 0.62], [0.55, 0.92]] as [number, number][]) words.push(...await ocrWords(shot, undefined, { threshold: null, scale: 3, psms: ['6'], cropY: band }))
    return findStickerBox(words, stickerLabel, W, H)
  }
  // repli SANS lecture : la pastille BLANCHE du sticker occupe le coin bas-droite (luminosité moyenne ~210 quand il y est,
  // 55–115 sinon, mesuré sur captures réelles le 26/11/2026) — l'OCR ne lit pas toujours le texte (« viens me voir 💕 »)
  const pillInCorner = async () => { const sh = await snapRetry(key, deviceId); return !!sh && (await meanLuma(sh, 0.62, 0.765, 0.9, 0.805)) > 185 }
  let placed = false
  for (let attempt = 0; attempt < 3 && !placed; attempt++) {
    const box = await readSticker()
    if (box && stickerInCorner(box, W, H)) { placed = true; break }
    if (!box && await pillInCorner()) { placed = true; hooks?.log?.('   sticker repéré à l’image dans le coin bas-droite'); break }
    const mv = box ? stickerDrag(box, W, H) : { x1: Math.round(0.5 * W), y1: Math.round(0.45 * H), x2: Math.round(A.stickerTo.x * W), y2: Math.round(A.stickerTo.y * H) }
    hooks?.log?.(box ? `✋ Sticker lu en (${Math.round(box.cx)}, ${Math.round(box.cy)}) → coin bas-droite${attempt ? ` (essai ${attempt + 1}/3)` : ''}…` : '✋ Sticker non lu → glissement depuis le centre vers le bas-droite…')
    await sendAction(key, deviceId, { type: 'swipe', ...mv, duration_ms: 1400 })
    await sleep(1800)
  }
  if (!placed) { const box = await readSticker(); placed = box ? stickerInCorner(box, W, H) : await pillInCorner() }
  hooks?.log?.(placed ? '📍 Sticker lien en bas à droite.' : '   (position du sticker non confirmée par la lecture — on continue)')
  if (DRY_RUN.has(deviceId)) return storyDryRunStop(key, deviceId, placed, hooks)
  PUBLISH_TAPPED.add(deviceId)
  // 13. Flèche bleue (bas-droite) → ouvre la feuille de partage.
  const shot2 = await snapRetry(key, deviceId)
  let arrowTapped = false
  if (shot2) {
    const blue = await findBlueButton(shot2, 0.85, 1)
    if (blue) { hooks?.log?.(`🔵 flèche de partage → tap (${blue.cx}, ${blue.cy})`); await sendAction(key, deviceId, { type: 'tap', x: blue.cx, y: blue.cy }); arrowTapped = true }
  }
  if (!arrowTapped) { hooks?.log?.('   flèche bleue non lue → position connue'); await tapFrac(A.shareArrow.x, A.shareArrow.y) }
  await sleep(2200)
  // 14. Bouton « Share » de la feuille (bas, bleu, pleine largeur).
  if (!await tapButton(key, deviceId, [/^share$|partager/i], A.shareSheet, W, H, hooks, [0.80, 1], 'Share (feuille)')) return false
  const sharedAt = Date.now()
  hooks?.log?.('📤 Story partagée.')
  await sleep(3500)
  // Feuille « Also share to » après le partage (Highlights / Facebook / Suggested + boutons bleus « Share » et « Send ») →
  // « Done » = la LARGE barre bleue tout en bas, tapée en son MILIEU. Jamais « Send » (envoi de la Story à quelqu'un) ni
  // « Share » (Facebook) : avant, le repli « bouton bleu en bas » pouvait tomber sur un « Send » (vu le 26/11/2026).
  for (let k = 0; k < 3; k++) {
    const sh = await readScreenWords(key, deviceId)
    const alsoShare = !!sh && sh.words.some(o => /^also$/i.test(o.text)) && sh.words.some(o => /^share$/i.test(o.text) && o.cy < sh.H * 0.45)
    if (!sh || !alsoShare) break
    const dn = sh.words.find(o => /^done$/i.test(o.text) && o.cy > sh.H * 0.85 && Math.abs(o.cx - sh.W / 2) < sh.W * 0.2)
    hooks?.log?.(`   feuille « Also share to » → Done${k ? ` (essai ${k + 1})` : ''}`)
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(sh.W / 2), y: dn ? dn.cy : Math.round(0.92 * sh.H) })
    await sleep(2200)
  }
  await dismissPopups(key, deviceId, hooks) // autre popup éventuel
  // la Story s'envoie APRÈS le bouton Share : on reste dans Instagram le temps qu'elle parte (voir `holdForStoryUpload`)
  if (!await holdForStoryUpload(key, deviceId, opts.media, sharedAt, hooks)) return false
  await sendAction(key, deviceId, { type: 'press', name: 'home' })   // Story partagée : Instagram pas fermé (enchaînement possible)
  await sleep(1200)
  return true
}

// ── La DERNIÈRE Story CTA de la liste qui « saute » (signalé par le propriétaire le 04/12/2026) ──────────────────────
// Le bouton Share ne fait que LANCER l'envoi : la Story part ensuite en tâche de fond. Avant, on quittait Instagram
// ~8 s après Share. Pour tous les comptes sauf le dernier d'un iPhone, le compte suivant rouvrait Instagram (qui
// reprend alors un envoi resté en attente) ; pour le DERNIER, plus rien ne rouvrait l'app : un envoi pas fini (vidéo,
// réseau lent juste après le mode avion) restait en plan, la Story n'était jamais en ligne et le journal disait
// « publié ». Désormais on reste dans Instagram un temps minimum après Share, puis tant que le bandeau « Posting… »
// est affiché ; un message d'échec d'Instagram = pas publié (« à vérifier », jamais relancé : Share a été touché).
/** Temps minimum passé DANS Instagram après le bouton Share d'une Story (ms, compté depuis le tap). */
export const STORY_HOLD_MS = { photo: 15_000, video: 35_000, unknown: 22_000 } as const
const UPLOAD_FAILED = /(couldn.?t|could not|unable to|failed to)\s+(upload|post|share)|upload(ing)? failed|(post|story) failed|n.a pas pu [êe]tre (publi|envoy|partag)|[ée]chec de (l.envoi|la publication|l.importation)/i
/** L'écran dit-il que l'envoi a ÉCHOUÉ (bandeau du haut du fil : « Couldn't upload. Try again. ») ? Lu par LIGNE, dans
 *  le haut de l'écran seulement (une légende du fil qui contiendrait ces mots est plus bas). Pure. */
export function uploadFailedShown(words: { text: string; cx: number; cy: number }[], H: number): boolean {
  const rows: { y: number; ws: { text: string; cx: number }[] }[] = []
  for (const o of words) {
    if (o.cy > H * 0.4) continue
    const r = rows.find(x => Math.abs(x.y - o.cy) < 10)
    if (r) r.ws.push(o); else rows.push({ y: o.cy, ws: [o] })
  }
  return rows.some(r => UPLOAD_FAILED.test(r.ws.sort((a, b) => a.cx - b.cx).map(w => w.text).join(' ')))
}
async function holdForStoryUpload(key: string, deviceId: string, media: 'photo' | 'video' | undefined, sharedAt: number, hooks?: VisionHooks): Promise<boolean> {
  const need = STORY_HOLD_MS[media ?? 'unknown']
  if (sharedAt + need > Date.now()) hooks?.log?.(`   ⏳ Instagram gardé ouvert ${Math.round(need / 1000)} s après le partage : la Story finit de s’envoyer avant de quitter`)
  while (Date.now() < sharedAt + need && !hooks?.shouldStop?.()) await sleep(1000)
  // bandeau « Posting… » encore à l'écran : on attend qu'il parte (~60 s de plus au maximum)
  for (let k = 0; k < 12; k++) {
    if (hooks?.shouldStop?.()) break
    const scr = await readScreenWords(key, deviceId)
    if (!scr) break
    if (uploadFailedShown(scr.words, scr.H)) { hooks?.log?.('❌ Instagram affiche que la Story n’a pas pu être envoyée → pas en ligne, à vérifier sur le compte (jamais relancée seule : le partage a été touché)'); return false }
    if (!scr.words.some(o => /^(posting|publication|envoi|uploading)[.…]*$/i.test(o.text) && o.cy < scr.H * 0.5)) break
    if (k === 0) hooks?.log?.('   ⏳ envoi en cours (« Posting… »)…')
    await sleep(5000)
  }
  return true
}

// Ferme Instagram via le multitâche : accueil → ouvre l'app switcher → REPÈRE la carte
// « Instagram » (par son nom, OCR) et balaie CELLE-LÀ vers le haut → accueil. Ne ferme
// jamais une autre appli. Force Crane à re-proposer le container au prochain lancement.
export async function closeInstagram(key: string, deviceId: string, hooks?: VisionHooks): Promise<void> {
  hooks?.log?.('🚪 Fermeture d’Instagram…')
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(1300)
  let shot = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot ? await imgSize(shot) : { w: 0, h: 0 }
  if (!W || !H) { return }
  const cx = Math.round(W * 0.5)
  // 1) Ouvre l'app switcher : swipe LENT depuis le tout bas jusqu'au milieu (Face ID).
  await sendAction(key, deviceId, { type: 'swipe', x1: cx, y1: Math.round(H * 0.995), x2: cx, y2: Math.round(H * 0.45), duration_ms: 1400 })
  await sleep(2000)
  // 2) Repère la carte « Instagram » par son nom (double polarité) → balaie CELLE-LÀ.
  shot = await snapRetry(key, deviceId)
  let swx = cx // repli : carte centrale (IG est normalement la plus récente)
  if (shot) {
    const wa = await ocrWords(shot, undefined, { threshold: null, scale: 2, psms: ['11'] })
    const wb = await ocrWords(shot, undefined, { threshold: null, invert: true, scale: 2, psms: ['11'] })
    const ig = withJoined([...wa, ...wb]).find(o => isInstagramText(o.text))
    if (ig) { swx = ig.cx; hooks?.log?.(`   carte Instagram repérée (x=${swx}) → balayage`) }
    else hooks?.log?.('   nom « Instagram » non lu → carte centrale (la plus récente)')
  }
  await sendAction(key, deviceId, { type: 'swipe', x1: swx, y1: Math.round(H * 0.55), x2: swx, y2: Math.round(H * 0.08), duration_ms: 400 })
  await sleep(1200)
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(900)
}

// Échauffement « Edits » avant chaque cycle : ouvre l'app Edits (même conteneur que
// l'IG à publier, via le sélecteur Crane), tape le 1er projet (le plus récent, en haut
// à gauche) puis revient à l'accueil. Best-effort : ne bloque JAMAIS le posting si Edits
// échoue — on log et on continue vers Instagram.
const EDITS_FIRST_PROJECT = { x: 0.20, y: 0.23 } // vignette du 1er projet (haut-gauche)
export async function warmupEditsByVision(key: string, deviceId: string, target: string, hooks?: VisionHooks): Promise<boolean> {
  try {
    hooks?.log?.('🎬 Échauffement Edits…')
    await sendAction(key, deviceId, { type: 'press', name: 'home' })
    await sleep(1200)
    hooks?.log?.('📲 Recherche de l’icône Edits…')
    const opened = await tapAppIcon(key, deviceId, t => /^edits$/i.test(t) || /^[el]dits$/i.test(t), 'Edits', hooks)
    if (!opened) { hooks?.log?.('⚠ icône Edits introuvable — on passe directement à Instagram.'); return false }
    await sleep(2800) // laisse le sélecteur Crane apparaître
    const inContainer = await findAndTapContainer(key, deviceId, target, hooks)
    if (!inContainer) { hooks?.log?.('⚠ conteneur Edits non sélectionné — on passe à Instagram.'); await sendAction(key, deviceId, { type: 'press', name: 'home' }); return false }
    await sleep(3500) // laisse la liste des projets s’afficher
    const shot = await snapRetry(key, deviceId)
    const { w: W, h: H } = shot ? await imgSize(shot) : { w: 0, h: 0 }
    if (W && H) {
      const x = Math.round(W * EDITS_FIRST_PROJECT.x), y = Math.round(H * EDITS_FIRST_PROJECT.y)
      hooks?.log?.(`🖼 ouverture du 1er projet Edits → tap (${x}, ${y})`)
      await sendAction(key, deviceId, { type: 'tap', x, y })
      await sleep(2500)
    }
    hooks?.log?.('🏠 Retour à l’accueil (fin échauffement Edits).')
    await sendAction(key, deviceId, { type: 'press', name: 'home' })
    await sleep(1200)
    return true
  } catch (e) {
    hooks?.log?.(`⚠ échauffement Edits ignoré (${e instanceof Error ? e.message : String(e)}).`)
    try { await sendAction(key, deviceId, { type: 'press', name: 'home' }) } catch { /* noop */ }
    return false
  }
}

/** Lignes du sélecteur Crane : noms (chiffres ou « Default ») CENTRÉS horizontalement, sous la barre d'état.
 *  Les icônes de l'écran d'accueil derrière la feuille (« 40 »…) sont décentrées et écartées. */
export function pickerRows<T extends { text: string; cx: number; cy: number }>(words: T[], W: number, H: number): T[] {
  return words.filter(o => o.text && (/^\d{1,3}$/.test(o.text) || /^default$/i.test(o.text)) && o.cy > H * 0.13 && Math.abs(o.cx - W / 2) < W * 0.12)
}

/** Noms de containers lus à l'écran (chiffres ou « Default »), triés : Default puis 1, 2, 3… */
export function sortContainerNames(names: Iterable<string>): string[] {
  const l = [...new Set([...names].map(n => /^default$/i.test(n) ? 'Default' : String(parseInt(n, 10))).filter(n => n === 'Default' || /^\d{1,3}$/.test(n)))]
  return l.sort((a, b) => a === 'Default' ? -1 : b === 'Default' ? 1 : Number(a) - Number(b))
}

/** Noms du sélecteur Crane, seulement s'il y a la ligne « Default » (toujours présente dans le vrai sélecteur).
 *  Sans elle, ce sont des chiffres d'Instagram (compteurs du profil, « 1 » d'une photo, pastilles…) : un iPhone
 *  normal était alors pris pour un jailbreak avec de faux containers. Pure. */
export function cranePickerNames(names: string[]): string[] {
  return names.some(n => /^default$/i.test(n)) ? sortContainerNames(names) : []
}

/** DÉTECTION des containers Crane d'un iPhone : ouvre le sélecteur (tap sur l'icône Instagram), lit tous
 *  les noms visibles SANS faire défiler (un balayage ouvrirait un container), puis referme (accueil).
 *  null = sélecteur introuvable. */
export async function detectContainersByVision(key: string, deviceId: string, hooks?: VisionHooks): Promise<string[] | null> {
  hooks?.log?.('🏠 Retour à l’écran d’accueil…')
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  await sleep(1200)
  hooks?.log?.('📲 Ouverture du sélecteur de containers (icône Instagram)…')
  if (!await tapInstagramIcon(key, deviceId, hooks)) { hooks?.log?.('❌ Icône Instagram introuvable sur l’accueil (mets-la sur la 1re page).'); return null }
  await sleep(2800)
  const found = new Set<string>()
  let overflow = false
  for (let k = 0; k < 3 && !found.size; k++) {
    if (k) await sleep(1500)
    const shot = await snapRetry(key, deviceId)
    if (!shot) continue
    const { w: W, h: H } = await imgSize(shot)
    const rows = pickerRows(await ocrWords(shot, '0123456789Defaultefaul'), W, H)
    for (const r of cranePickerNames(rows.map(o => o.text))) found.add(r)
    // feuille qui monte jusqu'en haut de l'écran = plus de containers qu'il n'en tient à l'écran
    if (rows.length && Math.min(...rows.map(o => o.cy)) < H * 0.2) overflow = true
  }
  if (!found.size) { hooks?.log?.('❌ Sélecteur « Select Container » non détecté (Crane installé ? Instagram en plusieurs containers ?)'); await sendAction(key, deviceId, { type: 'press', name: 'home' }); return null }
  if (overflow) hooks?.log?.('⚠ Le sélecteur déborde de l’écran : les containers du bas ne sont pas lisibles sans le faire défiler (ce qui en ouvrirait un). Ajoute-les à la main si besoin.')
  const list = sortContainerNames(found)
  hooks?.log?.(`✅ ${list.length} container(s) détecté(s) : ${list.join(', ')}`)
  await sendAction(key, deviceId, { type: 'press', name: 'home' })
  return list
}

// ── iPhone NON jailbreaké : plusieurs comptes dans Instagram (pas de containers) ────────────────────────
// Profil → tap sur le nom en haut → feuille « liste des comptes · Add Instagram account · Go to Accounts Center ».
// Une cible « @username » (au lieu d'un nom de container) = basculer sur ce compte via cette feuille.
const ACCOUNT_STOP = /^(add|instagram|account|accounts|go|to|center|meta|switch|log|into|existing|create|new|profile)$/i

/** Ligne « Add Instagram account » de la feuille (et pas les boutons « Add photo / Add bio » du profil). */
function addAccountRowY(words: { text: string; cx: number; cy: number }[]): number | null {
  const add = words.filter(o => /^add$/i.test(o.text)).find(a => words.some(o => /^instagram$/i.test(o.text) && Math.abs(o.cy - a.cy) < 12))
  if (add) return add.cy
  const go = words.find(o => /^go$/i.test(o.text) && words.some(m => /^(meta|accounts)$/i.test(m.text) && Math.abs(m.cy - o.cy) < 12))
  return go ? go.cy - 70 : null
}

/** Noms de comptes lus dans la feuille de bascule (pure, testée) : identifiants alignés à gauche, sous le haut de la feuille. */
export function sheetUsernames(words: { text: string; cx: number; cy: number }[], W: number, H: number): string[] {
  const top = addAccountRowY(words) // la liste est au-dessus de « Add Instagram account »
  if (top == null) return [] // pas la feuille des comptes
  const out: { u: string; y: number }[] = []
  // ligne secondaire sous un compte (« • 1 notification », « 2 new messages », « New posts ») : jamais un compte
  const SUBLINE = /notification|likes?and|follows?and|commentsand|andmore$|messages?$|newposts?$|unread/
  for (const o of [...words].sort((a, b) => a.cy - b.cy)) {
    const t = o.text.toLowerCase().replace(/[^a-z0-9._]/g, '')
    if (t.length < 3 || t.length > 30 || !/[a-z]/.test(t) || ACCOUNT_STOP.test(t) || SUBLINE.test(t)) continue
    if (o.cy < H * 0.25 || o.cy >= top || o.cx > W * 0.75) continue
    if (out.some(x => o.cy - x.y > 8 && o.cy - x.y < 30)) continue // juste sous un compte déjà lu = sa ligne secondaire
    // même compte lu deux fois (lecture « minuscules/chiffres » d'abord, puis lecture normale : 5↔S, 0↔O…)
    if (!out.some(x => sameUsername(x.u, t) || Math.abs(x.y - o.cy) < 12)) out.push({ u: t, y: o.cy })
  }
  return out.sort((a, b) => a.y - b.y).map(x => x.u)
}

/** Message du journal quand l'app Instagram n'est plus installée sur l'iPhone (alerte de retéléchargement d'iOS). */
export const IG_MISSING_LOG = '❌ L’app Instagram n’est PLUS INSTALLÉE sur cet iPhone : iOS l’a retirée (mémoire presque pleine, l’icône garde un petit nuage) et propose « Download "Instagram" Using Cellular Data? » → rien n’est tapé : sur l’iPhone, appuie sur « Download » puis libère de la place (Photos › supprimer les vieilles vidéos, puis « Recently Deleted »)'
// iPhones dont iRemoTech ne donnait plus AUCUNE capture au dernier essai d'ouverture d'Instagram (message d'échec clair)
const NO_CAPTURE = new Set<string>()
/** Instagram ouvert à neuf depuis l'accueil. 'picker' = iPhone jailbreaké (sélecteur Crane), 'app' = Instagram direct. */
async function openInstagramApp(key: string, deviceId: string, hooks?: VisionHooks): Promise<'app' | 'picker' | null> {
  await allowShortcutPrompt(key, deviceId, hooks)
  await grantPhotoAccessIfAsked(key, deviceId, hooks) // alertes iOS restées à l'écran (elles bloquent tous les taps)
  await closeControlCenterIfShown(key, deviceId, hooks) // Centre de contrôle laissé par le repli « mode avion »
  await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1500)
  { const s0 = await readScreenWords(key, deviceId); if (s0 && igDownloadPrompt(s0.words)) { hooks?.log?.(IG_MISSING_LOG); return null } }
  // 1. action iRemoTech « open_app » : ouvre Instagram où que soit son icône (aucun tap sur l'accueil). Vérifiée.
  // réessayé : juste après le mode avion, iRemoTech refuse parfois l'action (limite de débit) alors qu'Instagram s'ouvre
  const broken = openAppBroken(deviceId)
  if (broken) hooks?.log?.('   (raccourci iRemoTech de cet iPhone cassé → Instagram ouvert par son icône)')
  const opened = broken ? false : await sendWithRetry(key, deviceId, { type: 'open_app', target: 'instagram' }, 3)
  if (!broken) {
    // surveillé ~10 s : quand le raccourci ouvre Apple Music à la place d'Instagram (vu le 26/11/2026 sur SEDRA3, en vrai),
    // Music affiche d'abord un écran blanc → l'ancien contrôle unique à 4 s le prenait pour Instagram (« Instagram ouvert »)
    // puis toute la bascule de compte échouait. Instagram n'est accepté que RECONNU, ou après 10 s sans autre app.
    let scr: Awaited<ReturnType<typeof readScreenWords>> = null
    let other = false, miss = 0
    for (let t = 0; t < 4; t++) {
      await sleep(t ? 2200 : 4000)
      await dismissIgInfoSheet(key, deviceId, hooks)   // « Introducing instants », « Stories archive »… posées sur le fil
      scr = await readScreenWords(key, deviceId)
      if (!scr) { if (++miss >= 2) break; continue }   // 2 lectures sans capture : inutile d'insister ici (attente plus bas)
      // Instagram DÉJÀ à l'écran (même si l'action a été refusée) : jamais de recherche d'icône par-dessus
      if (homeFeedShown(scr.words, scr.H) || isProfileScreen(scr.words, scr.H) || scr.words.some(o => /^(instants|reels)$/i.test(o.text)) && scr.words.some(o => /^(for|following)$/i.test(o.text))) {
        hooks?.log?.('📲 Instagram ouvert (open_app)')
        await grantPhotoAccessIfAsked(key, deviceId, hooks)
        return 'app'
      }
      if (igDownloadPrompt(scr.words)) { hooks?.log?.(IG_MISSING_LOG); return null }
      if (otherAppOpened(scr.words)) { other = true; break }
      if (!opened) break   // action refusée : inutile d'attendre, icône de l'accueil
    }
    // AUCUNE capture pendant ~40 s (vu le 30/11/2026 sur 4 iPhones : iRemoTech refusait les captures plusieurs minutes,
    // « Icône introuvable » puis « iPhone jailbreaké ? » à tort) : on laisse passer sa limite de débit avant de conclure
    if (!other && opened && !scr) {
      hooks?.log?.(`   ⚠ écran de l’iPhone illisible (${noCapture(deviceId)}) → on attend 20 s`)
      await sleep(20000)
      scr = await readScreenWords(key, deviceId)
      if (!scr) { hooks?.log?.(`❌ toujours aucune capture d’écran de cet iPhone (${noCapture(deviceId)}) → rien n’est tapé à l’aveugle`); NO_CAPTURE.add(deviceId); return null }
      if (homeFeedShown(scr.words, scr.H) || isProfileScreen(scr.words, scr.H)) { hooks?.log?.('📲 Instagram ouvert (open_app)'); await grantPhotoAccessIfAsked(key, deviceId, hooks); return 'app' }
    }
    NO_CAPTURE.delete(deviceId)
    if (other) markOpenAppBroken(deviceId, hooks)
    // (jamais l'ACCUEIL d'iOS pris pour Instagram : quand l'app n'est plus installée, `open_app` ne fait rien et les taps
    // sur la « barre d'onglets » tombaient sur Apple Music, les widgets… — journal KENZAFR du 05/12/2026)
    else if (opened && scr && !outsideInstagram(scr.words, scr.H) && !scr.words.some(o => /^(weather|stocks|wallet)$/i.test(o.text))) {
      hooks?.log?.('📲 Instagram ouvert (open_app)')
      await grantPhotoAccessIfAsked(key, deviceId, hooks)
      return 'app'
    } else if (opened) hooks?.log?.('   open_app sans effet → icône de l’accueil')
    await sendAction(key, deviceId, { type: 'press', name: 'home' }); await sleep(1500)
  }
  // 2. secours : icône trouvée à son nom sur les pages d'accueil
  if (!await tapInstagramIcon(key, deviceId, hooks)) { hooks?.log?.(lastSnapError(deviceId) ? `❌ Icône Instagram introuvable : ${noCapture(deviceId)}` : '❌ Icône Instagram introuvable sur l’accueil.'); return null }
  await sleep(3500)
  // (jailbreak : le sélecteur de containers Crane s'affiche PAR-DESSUS l'accueil — « Default » / « Container » lus = pas
  // l'accueil, c'est le test du sélecteur juste après qui tranche)
  // icône d'une app « déchargée » par iOS : le tap propose de la retélécharger → on ne touche à rien (ni « Download » :
  // 357 Mo en 4G/5G, ni « Later on Wi-Fi » : elle ne reviendrait jamais sans Wi-Fi), l'équipe décide sur l'iPhone
  { const s1 = await readScreenWords(key, deviceId); if (s1 && (igDownloadPrompt(s1.words) || homeScreenShown(s1.words) && !homeFeedShown(s1.words, s1.H) && !s1.words.some(o => /^(default|container)$/i.test(o.text)))) { hooks?.log?.(igDownloadPrompt(s1.words) ? IG_MISSING_LOG : '❌ Instagram ne s’ouvre pas : toujours l’accueil après le tap sur son icône (app plus installée ?)'); return null } }
  await grantPhotoAccessIfAsked(key, deviceId, hooks) // alerte « accès aux photos » restée d'une tentative précédente
  const shot = await snapRetry(key, deviceId)
  if (!shot) return 'app'
  const { w: W, h: H } = await imgSize(shot)
  // sélecteur Crane = « Default » + au moins un autre container (les compteurs « 0 posts / 0 followers » du profil ne comptent pas)
  const rows = pickerRows(await ocrWords(shot, '0123456789Defaultefaul'), W, H)
  return rows.length >= 2 && rows.some(o => /^default$/i.test(o.text)) ? 'picker' : 'app'
}

/** Ouvre la feuille de bascule de comptes (onglet Profil → nom en haut). Renvoie les mots lus, ou null. */
/** Écran de blocage d'un compte : vérification humaine, ou retour à « Join Instagram » (compte déconnecté). */
async function accountBlockedScreen(key: string, deviceId: string): Promise<string | null> {
  const scr = await readScreenWords(key, deviceId)
  if (!scr) return null
  const act = decideEndScreen(scr.words, scr.W, scr.H)
  if (act?.kind === 'captcha') return 'Instagram demande une vérification humaine (« Confirm you’re human »)'
  if (classifySignup(scr.words, scr.H) === 'join') return 'Instagram est revenu sur « Join Instagram » (compte déconnecté)'
  return null
}

/** Quelques pas pilotés par le cerveau vision (écran inconnu). 'done' / 'stop' / 'none' (pas de cerveau ou pas sûr). */
/** L'IA (Claude, sinon Groq) PREND LE RELAIS quand le script échoue à une étape : elle voit l'écran et enchaîne au plus
 *  4 actions sûres pour atteindre `goal`, puis `check()` vérifie que l'étape est vraiment atteinte (sinon échec normal). */
/** Bouton de PUBLICATION (Share / flèche de la Story) déjà touché pendant cette action : un échec après ce point n'est
 *  JAMAIS retenté (double publication possible). Remis à zéro avant chaque post par l'appelant. */
const PUBLISH_TAPPED = new Set<string>()
export const resetPublishFlag = (deviceId: string) => { PUBLISH_TAPPED.delete(deviceId) }
export const publishTapped = (deviceId: string) => PUBLISH_TAPPED.has(deviceId)

/** Après un échec : Claude (ou Groq) remet l'écran au propre SANS rien publier, puis Instagram est fermé — l'appelant
 *  peut retenter l'action une fois. false si aucune IA n'est disponible (pas de 2e essai). */
export async function claudeCleanup(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  if (!hasVisionBrain() || hooks?.shouldStop?.()) return false
  hooks?.log?.(`🧠 ${visionBrainName()} : remise au propre de l’écran avant un 2e essai…`)
  await brainNavigate(key, deviceId, 'Leave whatever is on screen WITHOUT publishing anything: discard drafts (Discard / Cancel / X, never Delete), close sheets and popups, and go back to the Instagram home feed of the CURRENT account. NEVER tap Share, Post, Send or anything that publishes.', hooks, 5)
  await forceCloseForegroundApp(key, deviceId, hooks)
  return true
}

async function rescue(key: string, deviceId: string, goal: string, check: () => Promise<boolean>, hooks?: VisionHooks): Promise<boolean> {
  if (!hasVisionBrain() || hooks?.shouldStop?.()) return false
  hooks?.log?.(`🧠 ${visionBrainName()} prend le relais : ${goal}`)
  const r = await brainNavigate(key, deviceId, goal, hooks, 4)
  if (r === 'stop') { hooks?.log?.('   🧠 l’IA préfère s’arrêter (écran à risque)'); return false }
  const ok = await check().catch(() => false)
  hooks?.log?.(ok ? '   🧠 ✓ étape récupérée par l’IA, on continue' : '   🧠 l’IA n’a pas pu récupérer l’étape')
  return ok
}

export async function brainNavigate(key: string, deviceId: string, goal: string, hooks?: VisionHooks, maxSteps = 4, o: BrainOpts = {}): Promise<'done' | 'stop' | 'none'> {
  if (!hasVisionBrain()) return 'none'
  const history: string[] = []
  for (let k = 0; k < maxSteps; k++) {
    if (hooks?.shouldStop?.()) return 'none'
    const scr = await readScreenWords(key, deviceId)
    if (!scr) return 'none'
    // Demandes d'accès (alerte iOS photos / caméra / micro, feuille « Continue », accès refusé) : TOUJOURS réglées par les
    // règles du moteur, jamais par l'IA — vu le 30/11/2026 : elle tapait « Don't Allow » sur l'accès aux photos, la
    // galerie d'Instagram restait vide et tous les posts suivants de l'iPhone rataient
    if (photoPromptShown(scr.words, scr.W, scr.H)) {
      await grantPhotoAccessIfAsked(key, deviceId, hooks)
      history.push('permission prompt handled by the app')
      await sleep(1200); continue
    }
    const act = await askBrain(scr.shot, scr.words, scr.W, scr.H, goal, history, o)
    if (!act) return k ? 'done' : 'none'
    hooks?.log?.(`   🧠 IA : ${act.kind === 'tap' ? `tap « ${act.label} »` : act.kind}${act.reason ? ` — ${act.reason}` : ''}`)
    if (act.kind === 'done') return 'done'
    if (act.kind === 'stop') return 'stop'
    if (act.kind === 'wait') { await sleep(3000); continue }
    if (act.kind === 'back') await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.07 * scr.W), y: Math.round(0.065 * scr.H) })
    else await sendAction(key, deviceId, { type: 'tap', x: act.x, y: act.y })
    history.push(act.kind === 'tap' ? `tap "${act.label}"` : act.kind)
    await sleep(2200)
  }
  return 'done'
}

/** Ramène Instagram sur un écran avec la barre d'onglets (il rouvre là où on l'a laissé : créateur, Reel plein écran…). */
async function backToTabs(key: string, deviceId: string, hooks?: VisionHooks): Promise<void> {
  for (let k = 0; k < 4; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (!scr) return
    const { words, W, H } = scr
    const top = (re: RegExp) => words.some(o => re.test(o.text) && o.cy < H * 0.12)
    if (words.some(o => /^shared$/i.test(o.text)) && words.some(o => /^reels$/i.test(o.text))) {
      // popup « Video posts are now shared as reels » → OK (bas de la feuille, au-dessus de « Go to settings »)
      const ok = words.find(o => /^ok$/i.test(o.text) && o.cy > H * 0.6)
      hooks?.log?.('   popup « vidéos partagées en reels » → OK')
      await sendAction(key, deviceId, { type: 'tap', x: ok ? ok.cx : Math.round(W / 2), y: ok ? ok.cy : Math.round(0.9 * H) }); await sleep(1800); continue
    }
    const discard = words.find(o => /^discard$/i.test(o.text) && o.cy > H * 0.3)
    if (discard) { hooks?.log?.('   « Discard » (brouillon abandonné)'); await sendAction(key, deviceId, { type: 'tap', x: discard.cx, y: discard.cy }); await sleep(1800); continue }
    // page « Meta Account / Your account » (ouverte depuis la liste des comptes, Instagram s'y rouvre — vu le 26/11/2026
    // sur SEDRA3) → ✕ en haut à gauche
    if (top(/^meta$/i) && top(/^account$/i)) {
      hooks?.log?.('   page « Meta Account » → fermée (✕)')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.075 * W), y: Math.round(0.116 * H) }); await sleep(1800); continue
    }
    // page de recherche « Search or ask Meta AI » (onglet Recherche ouvert par erreur, vu le 26/11/2026 sur SEDRA5) → ‹ retour
    if (top(/^(search|ask)$/i) && words.some(o => /^meta$/i.test(o.text) && o.cy < H * 0.3) && words.some(o => /^(ai|suggestions)$/i.test(o.text))) {
      hooks?.log?.('   page « Search or ask Meta AI » → retour')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.09 * W), y: Math.round(0.075 * H) }); await sleep(1500); continue
    }
    const editor = (words.some(o => /^edit$/i.test(o.text) && o.cy > H * 0.9) && words.some(o => /^video$/i.test(o.text) && o.cy > H * 0.9))
      || (top(/^suggested$/i) && top(/^audio$/i)) // éditeur de Reel / Story (« Suggested audio » en haut)
    if (await dismissIgInfoSheet(key, deviceId, hooks)) continue
    // outil Texte d'une story (« Classic / Modern », « Done » en haut) → Done
    if (words.some(o => /^(classic|modern|signature)$/i.test(o.text) && o.cy > H * 0.7) && top(/^done$/i)) {
      const d = words.find(o => /^done$/i.test(o.text) && o.cy < H * 0.12)!
      hooks?.log?.('   outil Texte de story → Done')
      await sendAction(key, deviceId, { type: 'tap', x: d.cx, y: d.cy }); await sleep(1500); continue
    }
    // page « Locations » ouverte par erreur → Cancel
    if (top(/^locations$/i) && top(/^cancel$/i)) {
      const c = words.find(o => /^cancel$/i.test(o.text) && o.cy < H * 0.12)!
      hooks?.log?.('   page « Locations » → Cancel')
      await sendAction(key, deviceId, { type: 'tap', x: c.cx, y: c.cy }); await sleep(1500); continue
    }
    if (editor || top(/^new$/i) && top(/^(reel|post)$/i) || top(/^story$/i) && words.some(o => /^(post|instants|live)$/i.test(o.text) && o.cy > H * 0.9)) {
      hooks?.log?.('   créateur ouvert → ✕ en haut à gauche')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.09 * W), y: Math.round(0.08 * H) }); await sleep(1800); continue
    }
    if (top(/^(controls|settings)$/i)) {
      hooks?.log?.('   page de réglages ouverte par erreur → ✕')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.08 * W), y: Math.round(0.064 * H) }); await sleep(1800); continue
    }
    if (top(/^reels$/i) && top(/^friends$/i)) {
      hooks?.log?.('   Reel plein écran → retour')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.08 * W), y: Math.round(0.068 * H) }); await sleep(1800); continue
    }
    // Profil d'un AUTRE compte / sous-page sans barre d'onglets (ouvert par erreur pendant le scroll, vu en vrai sur
    // STEVIE1 : grille de @saraklavier, chaque tap « Profil » ouvrait une vidéo) → flèche retour en haut à gauche
    if (otherPageShown(words, W, H)) {
      hooks?.log?.('   page d’un autre compte (sans barre d’onglets) → retour')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.09 * W), y: Math.round(0.068 * H) }); await sleep(1800); continue
    }
    return
  }
}

/** Profil d'un autre compte ou sous-page (flèche « < » en haut à gauche, pas le fil ni mon profil) : boutons
 *  Follow / Message, ou compteurs de vues « 65.7K » de la grille des Reels, sans « Edit profile ». Pure. */
export function otherPageShown(words: { text: string; cx: number; cy: number }[], W: number, H: number): boolean {
  if (homeFeedShown(words, H) || words.some(o => /^edit$/i.test(o.text) && words.some(p => /^profile$/i.test(p.text) && Math.abs(p.cy - o.cy) < 12))) return false
  // SEUL signe retenu (les taps « retour » ailleurs ouvraient d'autres choses) : la GRILLE d'un profil — compteurs de vues
  // dans la colonne de gauche ET dans celle de droite, et un nom de compte en haut.
  const nums = words.filter(o => /^\d[\d.,]*[KkMm]?$/.test(o.text) && o.cy > H * 0.2)
  const left = nums.filter(o => o.cx < W * 0.4).length, right = nums.filter(o => o.cx > W * 0.6).length
  return left >= 2 && right >= 2 && words.some(o => o.cy < H * 0.1 && /^[a-z0-9._]{4,}$/.test(o.text))
}

/** Écran sans règle et sans barre d'onglets lisible → le cerveau vision ramène sur l'écran principal d'Instagram. */
async function brainBackToTabs(key: string, deviceId: string, hooks?: VisionHooks): Promise<void> {
  await brainNavigate(key, deviceId, 'Get back to Instagram\'s main screen where the bottom tab bar (Home, Reels, Messages, Search, Profile) is visible. Close popups, sheets, editors and drafts WITHOUT posting, saving or changing anything (Cancel / Not now / Discard / close X / back arrow).', hooks, 4)
}

/** Onglet Profil d'Instagram : 2 des 3 compteurs (posts / followers / following) en haut, ou « Edit profile » et
 *  « Share profile ». Un seul mot (« posts » d'une popup « Video posts are now shared… ») ne suffit pas. Pure. */
export function isProfileScreen(words: { text: string; cy: number }[], H: number): boolean {
  const top = new Set(words.filter(o => o.cy < H * 0.35).map(o => o.text.toLowerCase().replace(/[^a-z]/g, '')).filter(t => /^(posts?|followers?|following)$/.test(t)).map(t => t.replace(/s$/, '')))
  if (top.size >= 2) return true
  const has = (re: RegExp) => words.some(o => re.test(o.text) && o.cy < H * 0.6)
  return has(/^edit$/i) && has(/^share$/i) && has(/^profile$/i)
}

async function openAccountSheet(key: string, deviceId: string, hooks?: VisionHooks): Promise<{ words: Awaited<ReturnType<typeof ocrWords>>; W: number; H: number } | null> {
  const isSheet = (scr: { words: { text: string; cx: number; cy: number }[]; H: number } | null) => !!scr && (addAccountRowY(scr.words) ?? 0) > scr.H * 0.4
  // « followers » ET « following » en haut (le mot « posts » seul trompait : popup « Video posts are now shared… »)
  // 2 des 3 compteurs (« followers » est parfois illisible, vu en vrai) ou les boutons « Edit profile » + « Share profile »
  const isProfile = (scr: { words: { text: string; cy: number }[]; H: number } | null) => !!scr && isProfileScreen(scr.words, scr.H)
  let scr = await readScreenWords(key, deviceId)
  if (!scr) return null
  if (isSheet(scr)) return scr // Instagram rouvert là où on l'avait laissé : la feuille est déjà ouverte
  if (decideEndScreen(scr.words, scr.W, scr.H)?.kind === 'captcha') { hooks?.log?.('🤖 Instagram demande une vérification humaine sur le compte actif : rien n’est tapé'); return null }
  const { W, H } = scr
  // 0. onglet Profil ouvert DIRECTEMENT par iRemoTech (`open_app` cible `instagram_profile`, vérifié en vrai le 25/11/2026)
  if (!isProfile(scr) && await openAppChecked(key, deviceId, 'instagram_profile', hooks)) {
    await sleep(500); scr = await readScreenWords(key, deviceId)
    if (isSheet(scr)) return scr
    if (isProfile(scr)) hooks?.log?.('   onglet Profil ouvert directement')
  }
  // 1. onglet Profil (vérifié : « followers / following » à l'écran), jusqu'à 3 taps ; d'abord retour à un écran
  //    avec la barre d'onglets (Instagram rouvre là où on l'a laissé : créateur, Reel plein écran, popup…)
  for (let k = 0; k < 3 && !isProfile(scr); k++) {
    // PAS dans Instagram (accueil d'iOS, widgets, Apple Music, Réglages…) : jamais un tap « barre d'onglets » ni un retour
    // de l'IA dessus (le Dock ouvrait Apple Music, le glissement « retour » ouvrait l'écran des widgets) → Instagram rouvert
    if (scr && outsideInstagram(scr.words, scr.H)) {
      hooks?.log?.('   Instagram n’est pas à l’écran (accueil d’iOS ou autre app) → réouverture d’Instagram')
      if (await openInstagramApp(key, deviceId, hooks) !== 'app') return null
      scr = await readScreenWords(key, deviceId)
      if (isSheet(scr)) return scr
      if (scr && outsideInstagram(scr.words, scr.H)) { hooks?.log?.('❌ Instagram toujours pas à l’écran → rien n’est tapé'); return null }
      if (isProfile(scr)) break
    }
    if (k === 0) await backToTabs(key, deviceId, hooks)
    else if (k === 1 && hasVisionBrain()) await brainBackToTabs(key, deviceId, hooks)
    else hooks?.log?.('   onglet Profil pas ouvert → nouveau tap')
    const px = Math.round(PROFILE_XS[k % PROFILE_XS.length] * W), py = Math.round(TAB.y * H)
    if (k) await doubleTap(key, deviceId, px, py) // tap simple parfois ignoré ; double tap sans risque sur cet onglet
    else await sendAction(key, deviceId, { type: 'tap', x: px, y: py })
    await sleep(2500); scr = await readScreenWords(key, deviceId)
    if (isSheet(scr)) return scr
  }
  if (!isProfile(scr)) {
    // profil peut-être ouvert mais pas reconnu (bannière, popup, mise en page différente — vu sur STEVIE1/4) :
    // un dernier essai sur le nom du compte en haut, sans risque (au pire rien ne s'ouvre)
    hooks?.log?.('   profil non reconnu → essai direct sur le nom du compte en haut')
    { const low = scr ? lowProfileName(scr.words, W, H) : null
      await sendAction(key, deviceId, { type: 'tap', x: low ? low.x : Math.round(0.5 * W), y: low ? low.y : Math.round(0.068 * H) }) }
    await sleep(2200); scr = await readScreenWords(key, deviceId)
    if (isSheet(scr)) return scr
    // dernier recours : Instagram remis à zéro (fil d'accueil), puis onglet Profil
    await resetInstagramToHome(key, deviceId, hooks)
    for (let k = 0; k < PROFILE_XS.length && !isProfile(scr); k++) {
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(PROFILE_XS[k] * W), y: Math.round(TAB.y * H) })
      await sleep(2500); scr = await readScreenWords(key, deviceId)
      if (isSheet(scr)) return scr
    }
    if (!isProfile(scr)) return null
  }
  // 2. nom du compte en haut (avec ⌄) → feuille des comptes, jusqu'à 3 taps
  // Le NOM est repéré à l'écran (ligne du haut, centrée, pas « steps complete ») : sur les comptes avec la bannière
  // « 0 of 8 steps complete » juste dessous, le tap à position fixe tombait sur la bannière (vu le 26/11/2026).
  for (let k = 0; k < 3; k++) {
    if (k) hooks?.log?.('   liste des comptes pas ouverte → nouveau tap')
    // page « Set up your professional account » ouverte par erreur (tap sur la bannière) → ✕ puis nouvel essai
    if (scr && scr.words.some(o => /^professional$/i.test(o.text) && o.cy < H * 0.3) && scr.words.some(o => /^steps$/i.test(o.text))) {
      hooks?.log?.('   bannière « steps complete » ouverte par erreur → fermée')
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.9 * W), y: Math.round(0.063 * H) }); await sleep(1800)
      scr = await readScreenWords(key, deviceId)
    }
    const steps = scr?.words.find(o => /^steps$/i.test(o.text) && o.cy < H * 0.25)
    const band = (scr?.words ?? []).filter(o => o.cy > H * 0.035 && o.cy < (steps ? steps.cy - 8 : H * 0.11) && /[a-z0-9]{3,}/i.test(o.text) && !/^(steps|complete|of)$/i.test(o.text))
    // nom centré (ancienne mise en page) sinon nom EN HAUT À GAUCHE (nouvelle mise en page d'Instagram, 28/11/2026 :
    // le tap au centre tombait à côté → « Liste des comptes introuvable » sur LINAGER7/9)
    const name = band.filter(o => Math.abs(o.cx - W / 2) < W * 0.3).sort((a, b) => b.text.length - a.text.length)[0]
      ?? band.filter(o => o.cx < W * 0.75).sort((a, b) => b.text.length - a.text.length)[0]
    // aucun nom dans le bandeau du haut : mise en page où il est PLUS BAS, à droite de la photo (au-dessus des compteurs)
    const low = !name && scr ? lowProfileName(scr.words, W, H) : null
    const y = name ? name.cy : low ? low.y : steps ? Math.round(Math.min(0.068 * H, steps.cy - 0.04 * H)) : Math.round(0.068 * H)
    // sans nom lu : centre, puis gauche (nouvelle mise en page), puis centre
    const x = name ? name.cx : low ? low.x : Math.round((k === 1 ? 0.28 : 0.5) * W)
    if (low && k === 0) hooks?.log?.(`   nom du compte sous la barre du haut (nouvelle mise en page) → tap dessus${low.text ? ` (${low.text})` : ''}`)
    await sendAction(key, deviceId, { type: 'tap', x, y })
    await sleep(2200); scr = await readScreenWords(key, deviceId)
    if (isSheet(scr)) return scr
  }
  // Derniers recours (vu le 30/11/2026 : « Liste des comptes introuvable » 4 fois de suite sur un iPhone, 12 posts perdus) :
  // 1) appui LONG sur l'onglet Profil — il ouvre la liste des comptes dans toutes les versions d'Instagram ;
  hooks?.log?.('   liste des comptes pas ouverte → appui long sur l’onglet Profil')
  await sendAction(key, deviceId, { type: 'long_press', x: Math.round(TAB.profile.x * W), y: Math.round(TAB.y * H), hold_ms: 900 })
  await sleep(2500); scr = await readScreenWords(key, deviceId)
  if (isSheet(scr)) return scr
  // 2) l'IA, qui voit l'écran (page « following » ouverte par erreur, feuille posée dessus…)
  if (await rescue(key, deviceId, 'Open the Instagram ACCOUNT SWITCHER sheet: the list of the accounts logged in on this iPhone, with an "Add Instagram account" row. On the Profile tab, tap the account username (with a small arrow) at the very top of the screen. If another page is open (followers / following list, a post, search), go back to the Profile tab first. Never tap "+", never log out, never add an account, never follow anyone.',
    async () => isSheet(await readScreenWords(key, deviceId)), hooks)) { const r = await readScreenWords(key, deviceId); if (isSheet(r)) return r }
  // ce que ScaleFlow lit en haut de l'écran, pour comprendre la prochaine fois
  const head = (await readScreenWords(key, deviceId))?.words.filter(o => o.cy < H * 0.22 && /[a-z0-9]{2,}/i.test(o.text)).map(o => o.text).slice(0, 14).join(', ')
  hooks?.log?.(`   (haut de l’écran lu : ${head || 'rien'})`)
  return null
}

async function closeAccountSheet(key: string, deviceId: string, W: number, H: number): Promise<void> {
  await sendAction(key, deviceId, { type: 'tap', x: Math.round(0.5 * W), y: Math.round(0.15 * H) }) // zone grisée au-dessus
  await sleep(1200)
}

/** DÉTECTION des comptes Instagram d'un iPhone non jailbreaké. null = feuille introuvable. */
export async function detectAccountsByVision(key: string, deviceId: string, hooks?: VisionHooks): Promise<string[] | null> {
  hooks?.log?.('📲 Ouverture d’Instagram…')
  const mode = await openInstagramApp(key, deviceId, hooks)
  if (mode !== 'app') { if (mode === 'picker') await sendAction(key, deviceId, { type: 'press', name: 'home' }); return null }
  hooks?.log?.('👤 Profil → liste des comptes…')
  const scr = await openAccountSheet(key, deviceId, hooks)
  if (!scr) { hooks?.log?.('❌ Liste des comptes introuvable (onglet Profil → nom en haut).'); return null }
  // lecture « minuscules / chiffres / . _ » en premier : bien plus juste sur les identifiants (lucielr5c0 et non lucielrScO)
  const shot = await snapRetry(key, deviceId)
  const exact = shot ? await ocrWords(shot, 'abcdefghijklmnopqrstuvwxyz0123456789._', { threshold: null, scale: 2, psms: ['11'] }) : []
  const list = sheetUsernames([...exact, ...scr.words], scr.W, scr.H)
  await closeAccountSheet(key, deviceId, scr.W, scr.H)
  hooks?.log?.(list.length ? `✅ ${list.length} compte(s) détecté(s) : ${list.map(u => '@' + u).join(', ')}` : '❌ Aucun compte lu dans la liste')
  return list.length ? list : null
}

/** Bascule sur @username (iPhone non jailbreaké) et vérifie que c'est bien lui qui est actif : dans la feuille des
 *  comptes, le compte actif porte la coche bleue (le gros nom en haut, grisé, n'est pas lisible par l'OCR). */
/** Écouteurs : comptes lus dans la liste des comptes d'un iPhone pendant une bascule (posting, Story, setup…). */
const accountsSeenListeners = new Set<(deviceId: string, usernames: string[]) => void>()
export function onAccountsSeen(fn: (deviceId: string, usernames: string[]) => void): () => void { accountsSeenListeners.add(fn); return () => { accountsSeenListeners.delete(fn) } }

// iPhones dont la dernière bascule a échoué parce que le compte N'EST PAS dans la liste lue (déconnecté / banni) : échec
// certain → pas de remise au propre par l'IA ni de 2e essai (ils relisaient la même liste pour rien, ~1 min perdue)
const NOT_IN_LIST = new Set<string>()
export function targetNotInList(deviceId: string): boolean { return NOT_IN_LIST.has(deviceId) }
export async function switchAccountByVision(key: string, deviceId: string, username: string, hooks?: VisionHooks): Promise<boolean> {
  const u = username.replace(/^@/, '').toLowerCase()
  NOT_IN_LIST.delete(deviceId)
  hooks?.log?.(`👤 Bascule sur @${u}…`)
  if (await openInstagramApp(key, deviceId, hooks) !== 'app') { if (!NO_CAPTURE.has(deviceId)) hooks?.log?.('❌ Instagram ne s’ouvre pas directement (iPhone jailbreaké ?)'); return false }
  for (let k = 0; k < 3; k++) {
    const scr = await openAccountSheet(key, deviceId, hooks)
    if (!scr) { hooks?.log?.('❌ Liste des comptes introuvable'); return false }
    const shot = await snapRetry(key, deviceId)
    const exact = shot ? await ocrWords(shot, 'abcdefghijklmnopqrstuvwxyz0123456789._', { threshold: null, scale: 2, psms: ['11'] }) : []
    const all = [...exact, ...scr.words]
    const top = addAccountRowY(all) ?? scr.H
    // la liste des comptes est à l'écran : elle est signalée (gratuitement, sans scan) → mise à jour des comptes partout
    if (k === 0) { const seen = sheetUsernames(all, scr.W, scr.H); if (seen.length) for (const fn of accountsSeenListeners) try { fn(deviceId, seen) } catch { /* noop */ } }
    const row = closestUsername(all.filter(o => o.cy > scr.H * 0.25 && o.cy < top), o => usernameDistance(u, o.text.toLowerCase().replace(/[^a-z0-9._]/g, '')))
    if (!row) { const lu = sheetUsernames(all, scr.W, scr.H); if (lu.length >= 2) NOT_IN_LIST.add(deviceId); hooks?.log?.(`❌ @${u} n’est pas dans la liste des comptes de cet iPhone (lu : ${lu.map(x => '@' + x).join(', ') || 'rien'})`); if (lu.length >= 2) hooks?.log?.('   → compte déconnecté de cet iPhone (ou banni) : reconnecte-le dans Instagram (retiré de la liste ScaleFlow à la lecture suivante)'); await closeAccountSheet(key, deviceId, scr.W, scr.H); return false }
    const dots = shot ? await findBlueDots(shot, 0.8, 0.95, 0.25, 0.95) : []
    if (dots.some(d => Math.abs(d.cy - row.cy) < 20)) {
      hooks?.log?.(`   ✓ compte actif : @${u}`)
      await closeAccountSheet(key, deviceId, scr.W, scr.H)
      // on est sur le profil : publications / abonnés / abonnements lus à l'écran → onglet « Comptes Instagram »
      let counts = null as { media_count: number | null; followers: number | null; following: number | null } | null
      for (let k = 0; k < 3; k++) { // la feuille finit de se fermer → jusqu'à 3 lectures, on fusionne
        if (k) await sleep(1200)
        const prof = await readScreenWords(key, deviceId)
        // Lecture zoomée de la seule bande des chiffres (au-dessus de « posts / followers / following ») : un « 0 » isolé
        // est illisible sur l'écran entier. 3 nombres lus → attribués de gauche à droite.
        let c = prof ? parseProfileCounts(prof.words) : null
        // chaque compteur lu DANS SA PROPRE BOÎTE (au-dessus de son libellé), zoomé, chiffres seulement
        if (prof) {
          const ps = await snapRetry(key, deviceId)
          const box = async (re: RegExp) => {
            const lab = prof.words.find(o => re.test(o.text))
            if (!ps || !lab) return null
            const W = prof.W, H = prof.H
            const crop = { cropY: [Math.max(0, (lab.cy - 36) / H), Math.min(1, (lab.cy - 7) / H)] as [number, number], cropX: [Math.max(0, (lab.x - 12) / W), Math.min(1, (lab.x + lab.w + 12) / W)] as [number, number] }
            // vote sur 3 lectures (binarisé, gris, plus gros) : un chiffre isolé est parfois mal lu par l'une d'elles
            const votes: number[] = []
            for (const o of [{ scale: 4, psms: ['7'] }, { scale: 4, threshold: null, psms: ['7'] }, { scale: 6, psms: ['8'] }]) {
              const v = (await ocrWords(ps, '0123456789.,KMkm', { ...o, ...crop })).map(w => parseCount(w.text)).find(x => x != null)
              if (v != null) votes.push(v)
            }
            if (!votes.length) return null
            const tally = new Map<number, number>(); for (const v of votes) tally.set(v, (tally.get(v) ?? 0) + 1)
            return [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0]
          }
          const z = { media_count: await box(/^(posts?|publications?)$/i), followers: await box(/^(followers?|abonnés?)$/i), following: await box(/^(following|abonnements?)$/i) }
          c = { media_count: z.media_count ?? c?.media_count ?? null, followers: z.followers ?? c?.followers ?? null, following: z.following ?? c?.following ?? null }
        }
        if (c) counts = { media_count: counts?.media_count ?? c.media_count, followers: counts?.followers ?? c.followers, following: counts?.following ?? c.following }
        if (counts && counts.media_count != null && counts.followers != null && counts.following != null) break
      }
      if (counts) { saveScreenStats(u, counts); hooks?.log?.(`   📊 ${counts.media_count ?? '?'} publications · ${counts.followers ?? '?'} abonnés · ${counts.following ?? '?'} abonnements`) }
      await sendAction(key, deviceId, { type: 'tap', x: Math.round(TAB.home.x * scr.W), y: Math.round(TAB.y * scr.H) }) // accueil d'Instagram
      await sleep(1500)
      return true
    }
    const x = Math.round(0.45 * scr.W) // dans la ligne, à côté du texte (un tap pile sur les lettres est parfois ignoré)
    // SÉCURITÉ : la liste doit être ouverte JUSTE avant de taper (vu en vrai : la liste refermée, le tap tombait sur
    // les comptes suggérés du profil et ouvrait un inconnu — un « Follow » aurait pu partir)
    const fresh = await readScreenWords(key, deviceId)
    if (!fresh || addAccountRowY(fresh.words) == null) { hooks?.log?.('   liste des comptes refermée → pas de tap, on la rouvre'); continue }
    hooks?.log?.(`   tap sur @${u} (ligne y=${row.cy}, coches y=${dots.map(d => d.cy).join('/') || 'aucune'})`)
    if (k) await doubleTap(key, deviceId, x, row.cy); else await sendAction(key, deviceId, { type: 'tap', x, y: row.cy })
    await sleep(4500) // Instagram recharge le profil du compte
    // vérifié d'abord par le NOM en haut du profil (plus fiable que la coche bleue avec la nouvelle barre d'Instagram)
    const after = await readScreenWords(key, deviceId)
    if (after && isProfileScreen(after.words, after.H)) {
      const shotA = await snapRetry(key, deviceId)
      const exactA = shotA ? await ocrWords(shotA, 'abcdefghijklmnopqrstuvwxyz0123456789._', { threshold: null, scale: 3, psms: ['11'], cropY: [0, 0.12] }) : []
      const head = profileHeaderUsername([...exactA, ...after.words], after.W, after.H, [u])
      if (head && sameUsername(u, head)) {
        hooks?.log?.(`   ✓ compte actif : @${u} (nom du profil)`)
        await sendAction(key, deviceId, { type: 'tap', x: Math.round(TAB.home.x * after.W), y: Math.round(TAB.y * after.H) }) // accueil d'Instagram
        await sleep(1500)
        return true
      }
    }
    // Compte bloqué par Instagram juste après la bascule (vu en vrai) : on n'y touche pas, compte suivant
    const blocked = await accountBlockedScreen(key, deviceId)
    if (blocked) { hooks?.log?.(`🤖 @${u} : ${blocked} → compte passé (à régler à la main)`); return false }
  }
  hooks?.log?.(`❌ bascule sur @${u} non confirmée`)
  return false
}

// ─── Vérification à l'écran : qu'y a-t-il VRAIMENT dans un container ? ──────────────────────────────────
// La liste « Comptes créés » ne dit que ce que ScaleFlow a créé ; un compte peut avoir été déconnecté
// (boucle, à la main) ou ajouté hors ScaleFlow. On ouvre donc le container et on lit l'écran.

/** NOUVELLE mise en page du profil (capture du propriétaire, 05/12/2026) : la barre du haut n'a plus que « + », Threads
 *  et ☰ ; le nom du compte (avec sa flèche ⌄, qui ouvre la liste des comptes) est PLUS BAS, à droite de la photo, juste
 *  au-dessus des compteurs « posts / followers / following ». Les taps « nom en haut » tombaient dans le vide (« ça
 *  clique en haut alors que le truc est en bas »). Renvoie où taper : le nom lu (`text`), sinon la position déduite des
 *  compteurs (`text` null) ; null = ancienne mise en page (compteurs hauts) ou profil non reconnu. Pure. */
export function lowProfileName(words: { text: string; cx: number; cy: number }[], W: number, H: number): { x: number; y: number; text: string | null } | null {
  const labels = words.filter(o => o.cy < H * 0.4 && /^(posts?|followers?|following)$/i.test(o.text.replace(/[^a-z]/gi, '')))
  if (labels.length < 2) return null
  const cnt = Math.min(...labels.map(o => o.cy))
  if (cnt < H * 0.2) return null
  const STOP = /^(start|your|first|note|notes|edit|share|profile|posts?|followers?|following|threads)$/i
  const n = words
    .filter(o => o.cy > H * 0.11 && o.cy < cnt - 0.03 * H && o.cx > W * 0.3 && /[a-z]/i.test(o.text) && o.text.replace(/[^a-z0-9._]/gi, '').length >= 3 && !STOP.test(o.text.replace(/[^a-z]/gi, '')))
    .sort((a, b) => b.text.length - a.text.length)[0]
  return n ? { x: Math.round(n.cx), y: Math.round(n.cy), text: n.text.toLowerCase().replace(/[^a-z0-9._]/g, '') } : { x: Math.round(0.52 * W), y: Math.round(cnt - 0.082 * H), text: null }
}
/** Identifiant affiché en haut de l'onglet Profil (« aliceha2nbx ⌄ ») : le plus long mot plausible du bandeau
 *  du haut, recalé sur un identifiant connu s'il y ressemble (OCR : 5↔s, 0↔o, chevron lu « v »). Pure. */
export function profileHeaderUsername(words: { text: string; cx: number; cy: number }[], W: number, H: number, known: string[] = []): string | null {
  const cands = words
    .filter(o => o.cy < H * 0.11 && o.cy > H * 0.03 && o.cx > W * 0.15 && o.cx < W * 0.85)
    .map(o => o.text.toLowerCase().replace(/[^a-z0-9._]/g, ''))
    .filter(t => t.length >= 3 && t.length <= 31 && /[a-z]/.test(t))
    .sort((a, b) => b.length - a.length)
  // nouvelle mise en page : le nom est sous la barre du haut, à droite de la photo
  const low = lowProfileName(words, W, H)?.text
  if (low && !cands.includes(low)) cands.push(low)
  for (const t of cands) {
    const k = closestUsername(known, k => Math.min(usernameDistance(k, t), t.endsWith('v') ? usernameDistance(k, t.slice(0, -1)) : Infinity))
    if (k) return k
  }
  return cands[0] ?? null
}

export type ContainerState = { state: 'empty' | 'account' | 'blocked' | 'unknown'; username?: string }

/** Ouvre le container et dit ce qu'il contient : 'empty' (écran d'inscription : Join, numéro, ou inscription
 *  restée en cours), 'account' + identifiant (onglet Profil lu), 'blocked' (vérification humaine), 'unknown'.
 *  Ne touche à rien d'autre (aucun achat, aucune déconnexion). */
export async function containerAccountByVision(key: string, deviceId: string, container: string, known: string[] = [], hooks?: VisionHooks): Promise<ContainerState> {
  if (!await selectContainerByVision(key, deviceId, container, hooks)) return { state: 'unknown' }
  await sleep(3000)
  await dismissPopups(key, deviceId, hooks)
  const st = await signupStage(key, deviceId, hooks, 2)
  if (st) return { state: 'empty' }
  const blocked = await accountBlockedScreen(key, deviceId)
  if (blocked) return { state: blocked.includes('Join') ? 'empty' : 'blocked' }
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) return { state: 'unknown' }
  // Instagram finit parfois de charger le fil après le changement de container : jusqu'à 3 taps sur Profil
  for (let k = 0; k < 3; k++) {
    await sendAction(key, deviceId, { type: 'tap', x: Math.round(TAB.profile.x * W), y: Math.round(TAB.y * H) }) // onglet Profil
    await sleep(2500 + k * 1500)
    const shot = await snapRetry(key, deviceId)
    if (!shot) continue
    const prof = await readScreenWords(key, deviceId)
    const onProfile = !!prof?.words.some(o => /^(posts?|followers?|following)$/i.test(o.text))
    if (!onProfile) continue
    const exact = await ocrWords(shot, 'abcdefghijklmnopqrstuvwxyz0123456789._', { threshold: null, scale: 3, psms: ['11'], cropY: [0, 0.12] })
    const u = profileHeaderUsername([...exact, ...(prof?.words ?? [])], W, H, known)
    if (u) return { state: 'account', username: u }
  }
  return { state: 'unknown' }
}

// ─── Boucle de création : déconnexion du compte du container → « Create new account » ──────────────────
// Écrans relevés en vrai (21/11/2026) : Profil › ☰ → « Settings and activity » ; tout en bas, section « Login » :
// « Add profile » (bleu) et « Log out » (rouge) ; puis alerte « Log out of your account? » → « Log out » / « Cancel ».

/** Écran lu pendant la déconnexion → étape. Pure. */
export function logoutStage(words: { text: string; cx: number; cy: number }[], H: number):
  | { kind: 'dialog'; tap: { x: number; y: number } }
  | { kind: 'settings_logout'; tap: { x: number; y: number } }
  | { kind: 'settings' }
  | { kind: 'save_login'; tap: { x: number; y: number } }
  | { kind: 'logged_out'; tap?: { x: number; y: number } }
  | null {
  const t = (o: { text: string }) => o.text.replace(/[^\p{L}?]/gu, '')
  const has = (re: RegExp) => words.some(o => re.test(t(o)))
  const logOuts = words.filter(o => /^log$/i.test(t(o)) && words.some(p => /^out$/i.test(t(p)) && Math.abs(p.cy - o.cy) < 12 && p.cx > o.cx && p.cx - o.cx < 70))
  // Alerte « Log out of your account? » : le bouton « Log out » est la ligne « Log out » SOUS le titre, au-dessus de « Cancel »
  const title = words.find(o => /^account\??$/i.test(t(o)) && words.some(p => /^your$/i.test(t(p)) && Math.abs(p.cy - o.cy) < 12))
  const cancel = words.find(o => /^cancel$/i.test(t(o)))
  if (title && cancel) {
    const btn = logOuts.find(o => o.cy > title.cy + 15 && o.cy < cancel.cy - 10)
    return { kind: 'dialog', tap: btn ? { x: btn.cx + 15, y: btn.cy } : { x: cancel.cx, y: Math.round(cancel.cy - 0.058 * H) } }
  }
  // « Save your login info? » → Not now
  if (has(/^save$/i) && has(/^(login|info\??)$/i)) {
    const nn = words.find(o => /^not$/i.test(t(o)))
    if (nn) return { kind: 'save_login', tap: { x: nn.cx + 15, y: nn.cy } }
  }
  // Déconnecté : écran de connexion (« Create new account » / « Log in » / « Use another profile ») ou Join
  if (has(/^create$/i) && has(/^new$/i) && has(/^account$/i)) {
    const nw = words.find(o => /^new$/i.test(t(o)) && o.cy > H * 0.5) ?? words.find(o => /^new$/i.test(t(o)))!
    return { kind: 'logged_out', tap: { x: nw.cx, y: nw.cy } }
  }
  if (words.some(o => o.cy > H * 0.45 && /^(started|join)$/i.test(t(o)))) return { kind: 'logged_out' }
  if (has(/^settings$/i) && has(/^activity$/i)) {
    const lo = logOuts.find(o => o.cy > H * 0.3)
    return lo ? { kind: 'settings_logout', tap: { x: lo.cx + 15, y: lo.cy } } : { kind: 'settings' }
  }
  return null
}

/** Déconnecte le compte du container ouvert puis lance « Create new account » → écran d'inscription
 *  (Join / numéro). true si l'écran d'inscription est atteint. Jamais d'« Add profile » (le compte resterait
 *  connecté). */
export async function logoutToSignupByVision(key: string, deviceId: string, hooks?: VisionHooks): Promise<boolean> {
  const shot0 = await snapRetry(key, deviceId)
  const { w: W, h: H } = shot0 ? await imgSize(shot0) : { w: 0, h: 0 }
  if (!W || !H) return false
  const tap = (x: number, y: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(x), y: Math.round(y) })
  hooks?.log?.('🚪 Déconnexion du compte du container (Profil › ☰ › Log out)…')
  await dismissPopups(key, deviceId, hooks)
  await tap(TAB.profile.x * W, TAB.y * H) // onglet Profil
  await sleep(2500)
  let scrolls = 0, menuTaps = 0, logoutTapped = false
  for (let step = 0; step < 24; step++) {
    if (hooks?.shouldStop?.()) return false
    const scr = await readScreenWords(key, deviceId)
    if (!scr) { await sleep(800); continue }
    const st = logoutStage(scr.words, scr.H)
    if (st?.kind === 'logged_out') {
      if (st.tap) { hooks?.log?.('   déconnecté → « Create new account »'); await tap(st.tap.x, st.tap.y); await sleep(3500) }
      const ok = await isSignupScreen(key, deviceId, hooks)
      hooks?.log?.(ok ? '   ✓ écran d’inscription atteint' : '❌ écran d’inscription introuvable après la déconnexion')
      return ok
    }
    if (st?.kind === 'dialog') { hooks?.log?.('   alerte « Log out of your account? » → Log out'); await tap(st.tap.x, st.tap.y); logoutTapped = true; await sleep(4000); continue }
    if (st?.kind === 'save_login') { hooks?.log?.('   « Save your login info? » → Not now'); await tap(st.tap.x, st.tap.y); await sleep(2500); continue }
    if (st?.kind === 'settings_logout') { hooks?.log?.('   « Log out » (bas des réglages) → tap'); await tap(st.tap.x, st.tap.y); await sleep(2500); continue }
    if (st?.kind === 'settings') {
      if (scrolls++ > 12) break
      await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(0.86 * H), x2: Math.round(W / 2), y2: Math.round(0.17 * H), duration_ms: 250 })
      await sleep(900); continue
    }
    if (logoutTapped) { await sleep(2000); continue } // Instagram recharge après « Log out »
    // Profil (ou autre écran d'Instagram) → menu ☰ en haut à droite
    if (menuTaps++ > 3) break
    if (menuTaps > 1) { await tap(TAB.profile.x * W, TAB.y * H); await sleep(2000) }
    await tap(0.917 * W, 0.069 * H)
    await sleep(3000)
  }
  hooks?.log?.('❌ déconnexion non aboutie')
  return false
}

// ── Passage en compte PROFESSIONNEL (créateur) — règles pures : irtPro.ts ───────────────────────────────────────────
/** Passe le compte OUVERT dans Instagram en compte professionnel de type Creator. 'already' = il l'était déjà (rien n'est
 *  touché), 'done' = bascule faite et vue à l'écran (page « Set up your professional account » ou « Professional
 *  dashboard »), 'fail' = pas abouti. Chaque écran est lu avant chaque tap (`proStage`) ; un écran inconnu est confié à
 *  l'IA, qui ne tape jamais « Switch to personal account », « Business », ni rien de payant. BÊTA : le parcours entre
 *  « Account type and tools » et la page finale n'a pas encore été rejoué sur un vrai iPhone. */
export async function switchToProByVision(key: string, deviceId: string, hooks?: VisionHooks): Promise<'done' | 'already' | 'fail'> {
  const s0 = await readScreenWords(key, deviceId)
  if (!s0) { hooks?.log?.('❌ écran illisible'); return 'fail' }
  const { W, H } = s0
  const tap = (x: number, y: number) => sendAction(key, deviceId, { type: 'tap', x: Math.round(x), y: Math.round(y) })
  hooks?.log?.('💼 Passage en compte professionnel…')
  await dismissPopups(key, deviceId, hooks)
  let out: 'done' | 'already' | 'fail' = 'fail'
  let committed = false, catPicked = false, typePicked = false, scrolls = 0, menus = 0, brains = 0, unknown = 0, last = '', repeats = 0, inFlow = false
  for (let step = 0; step < 40; step++) {
    if (hooks?.shouldStop?.()) break
    const scr = await readScreenWords(key, deviceId)
    if (!scr) { await sleep(900); continue }
    const st = proStage(scr.words, scr.W, scr.H, { catPicked, typePicked })
    // même étape encore et encore (tap sans effet) : on n'insiste pas à l'aveugle
    const sig = st ? `${st.kind}:${st.kind === 'tap' ? st.id : ''}` : 'unknown'
    repeats = sig === last && st?.kind !== 'scroll' ? repeats + 1 : 0; last = sig
    if (repeats >= 7) { hooks?.log?.(`❌ écran qui ne change plus (${sig}) → arrêt`); break }   // 7 : l'introduction a plusieurs « Continue » de suite
    if (st) inFlow = true
    if (st?.kind === 'already') {
      // après le tap qui change le compte, « déjà professionnel » = la bascule a pris
      out = committed ? 'done' : 'already'
      hooks?.log?.(committed ? '   ✓ compte professionnel confirmé à l’écran' : `   ✓ compte déjà professionnel (${st.why}) → rien à changer`)
      break
    }
    if (st?.kind === 'setup_page') {
      out = committed ? 'done' : 'already'
      hooks?.log?.(committed ? '   ✓ page « Set up your professional account » : le compte est professionnel' : '   ✓ compte déjà professionnel (page « Set up your professional account ») → rien à changer')
      await tap(st.tap.x, st.tap.y); await sleep(1800)
      break
    }
    if (st?.kind === 'profile') {
      if (menus++ >= 3) { hooks?.log?.('❌ menu des réglages (☰) impossible à ouvrir'); break }
      // revenu au profil après le parcours sans rien lire de « professionnel » : on le vérifie dans les réglages
      if (committed) hooks?.log?.('   retour au profil → vérification dans les réglages')
      await tap(0.917 * W, 0.069 * H); await sleep(3000); continue
    }
    if (st?.kind === 'scroll') {
      if (scrolls++ >= 14) { hooks?.log?.('❌ ligne « Account type and tools » introuvable dans les réglages'); break }
      // défilement COURT et lent : la ligne est au milieu des réglages, un grand coup la ferait passer sans être lue
      await sendAction(key, deviceId, { type: 'swipe', x1: Math.round(W / 2), y1: Math.round(0.74 * H), x2: Math.round(W / 2), y2: Math.round(0.36 * H), duration_ms: 600 })
      await sleep(1300); continue
    }
    if (st?.kind === 'tap') {
      // « Switch to professional account » encore proposé APRÈS le parcours : le compte est resté personnel
      if (committed && st.id === 'switch') { hooks?.log?.('❌ le compte est toujours personnel après le parcours'); break }
      hooks?.log?.(`   ${st.what} → tap`)
      await tap(st.tap.x, st.tap.y)
      if (st.id === 'category') catPicked = true
      if (st.id === 'type') typePicked = true
      if (st.commit) { committed = true; await sleep(3500) }
      await sleep(2200); continue
    }
    // écran inconnu AVANT d'avoir vu le moindre écran du parcours (fil, Reels…) : onglet Profil ; ensuite seulement l'IA
    // (jamais un tap « à la place de l'onglet » sur une page du parcours : il tomberait sur un bouton du bas)
    if (!inFlow && unknown++ < PROFILE_XS.length) { await tap(PROFILE_XS[(unknown - 1) % PROFILE_XS.length] * W, TAB.y * H); await sleep(2500); continue }
    if (brains++ >= 4 || !hasVisionBrain()) { hooks?.log?.('❌ écran non reconnu pendant le passage en compte professionnel'); break }
    hooks?.log?.(`🧠 ${visionBrainName()} prend le relais sur un écran non reconnu`)
    const r = await brainNavigate(key, deviceId, PRO_GOAL, hooks, 3, { allowSettings: true, forbid: PRO_FORBID })
    if (r === 'stop' || r === 'none') { hooks?.log?.('   🧠 l’IA préfère s’arrêter'); break }
  }
  // retour à l'onglet Profil : flèche ‹ tant qu'on est dans les réglages ou une page du parcours (4 fois au plus)
  for (let k = 0; k < 4; k++) {
    const scr = await readScreenWords(key, deviceId)
    if (!scr || isProfileScreen(scr.words, scr.H)) break
    await tap(0.07 * W, 0.065 * H); await sleep(1500)
  }
  hooks?.log?.(out === 'done' ? '✅ compte passé en professionnel (Creator)' : out === 'already' ? '✅ compte déjà professionnel' : '⚠ passage en compte professionnel non abouti')
  return out
}

/** Ouvre une cible de posting : « @username » (compte d'un iPhone non jailbreaké) ou nom de container Crane. */
export async function openTargetByVision(key: string, deviceId: string, target: string, hooks?: VisionHooks): Promise<boolean> {
  return target.startsWith('@') ? switchAccountByVision(key, deviceId, target, hooks) : selectContainerByVision(key, deviceId, target, hooks)
}

// Ouvre Instagram (via l'icône → déclenche le sélecteur Crane) puis sélectionne le container.
export async function selectContainerByVision(key: string, deviceId: string, target: string, hooks?: VisionHooks): Promise<boolean> {
  await allowShortcutPrompt(key, deviceId, hooks)
  // 2 essais : vu en direct, un « home » ignoré laissait Instagram ouvert → le mot « Instagram » de l'app était
  // pris pour l'icône, et le sélecteur ne s'ouvrait jamais. On ferme alors l'app et on recommence.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) { hooks?.log?.('   ↻ sélecteur pas ouvert → fermeture d’Instagram et nouvel essai'); await forceCloseForegroundApp(key, deviceId, hooks) }
    hooks?.log?.('🏠 Retour à l’écran d’accueil…')
    await sendAction(key, deviceId, { type: 'press', name: 'home' })
    await sleep(1500)
    hooks?.log?.('📲 Recherche de l’icône Instagram…')
    const opened = await tapInstagramIcon(key, deviceId, hooks)
    if (!opened) { hooks?.log?.('❌ Icône Instagram introuvable sur l’accueil (mets-la sur la 1re page).'); continue }
    await sleep(2800) // laisse le sélecteur Crane apparaître
    if (await findAndTapContainer(key, deviceId, target, hooks)) return true
  }
  return false
}
