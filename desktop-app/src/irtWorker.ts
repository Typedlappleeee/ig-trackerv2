// Page irt-worker.html : ouverte par le programme serveur (public/irt-worker/worker.mjs) dans un navigateur sans écran.
// Elle n'affiche rien : elle expose `window.irtRunPhone` qui fait tourner la session d'un iPhone avec le moteur iRemoTech
// de ScaleFlow (toujours la version publiée du site : le serveur se met à jour tout seul). Le journal, l'arrêt, les liens
// des médias, la Banque, les résultats et les réglages d'équipe passent par des fonctions fournies par le programme
// serveur (window.w*). Un programme serveur plus ancien n'a pas les nouvelles fonctions : elles sont alors ignorées.
import { claudeStatus } from './lib/claude'
import { setVisionBrainClaude } from './lib/visionBrain'
import { runServerPhone, planTitle, locToServer, type ServerPhone, type ServerOpts, type ServerVid, type ServerKind } from './lib/irtServerSession'
import { nextRun, buildRoutinePlan, type RoutineDef, type BankRowLite } from './lib/irtRoutine'
import { generateMarketCaptions, pickCity } from './lib/captionMarkets'
import { generateMarketCtas } from './lib/ctaMarkets'
import { onAccountsSeen, sameUsername } from './lib/iremotechVision'
import { parseSeen, applyRead, devEntries, worthSaving } from './lib/irtSeen'
import { parseRepostState } from './lib/irtWinnerRepost'
import { parseGate } from './lib/irtStoryGate'
import { recalSeen } from './lib/irtAccounts'
import type { IrtJob } from './lib/iremotech'

type Bridge = {
  wlog: (runId: string, line: string) => Promise<void>
  wstop: (runId: string) => Promise<boolean>
  wmedia: (runId: string, v: ServerVid) => Promise<string | null>
  wsubst?: (runId: string, v: ServerVid, kind: ServerKind, avoid: string[]) => Promise<ServerVid | null>
  wbump: (runId: string, id: string) => Promise<void>
  wtick: (runId: string, ok: boolean) => Promise<void>
  wskip?: (runId: string, phone?: string, container?: string) => Promise<void>
  wtrash?: (runId: string, id: string) => Promise<void>
  wrec?: (runId: string, e: { device: string; phone: string; name: string; ok: boolean; error?: string; job?: number; tapped?: boolean }) => Promise<void>
  wteam?: (runId: string, patch: { story?: string; posted?: { key: string; bases: string[] } }) => Promise<void>
  waccounts?: (runId: string, dev: string, list: string[]) => Promise<void>
  wstats?: (runId: string, batch: Record<string, unknown>) => Promise<void>
  wstatus?: (runId: string, batch: Record<string, unknown>) => Promise<void>
  /** comptes plus détectés depuis 48 h (programme serveur VERSION 13+) : état partagé + liste de l'iPhone, puis rangement */
  wseenGet?: (runId: string, dev: string) => Promise<{ seen: unknown; list: string[] } | null>
  wseenPut?: (runId: string, dev: string, entries: unknown) => Promise<void>
  /** setup : compte passé en professionnel → ligne partagée __sf_pro__ (programme serveur VERSION 14+) */
  wpro?: (runId: string, username: string) => Promise<void>
  /** setup : lien mis en bio → ligne partagée __sf_biolink__ (programme serveur VERSION 23+) */
  wbiolink?: (runId: string, username: string, link: string) => Promise<void>
}
const w = window as unknown as Bridge & { irtRunPhone: unknown; irtReady: boolean; irtVersion: string; irtKinds: ServerKind[] }

/** Octets → base64 (par morceaux : `String.fromCharCode(...tout)` dépasse la pile sur une photo). */
function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

// ── Compte plus détecté sur son iPhone depuis 48 h → retiré de la liste (règles : lib/irtSeen.ts) ──────────────────
// Chaque liste des comptes lue pendant la session (ouverte à l'écran pour changer de compte, ou relue par iRemoTech
// pendant le scan quotidien) est notée dans la ligne partagée ; un compte qui manque encore 48 h après la 1re lecture
// où il manquait est retiré de la liste de l'iPhone. Avant, les sessions serveur lisaient bien « introuvable sur cet
// iPhone » sans jamais le reporter : le compte restait dans ScaleFlow. Une page = une session (`activeRun`).
let activeRun = ''
const phoneNames = new Map<string, string>()
const seenChain = new Map<string, Promise<void>>()
function noteSeen(dev: string, read: string[], full: boolean, list?: string[]): void {
  if (typeof w.wseenGet !== 'function' || typeof w.wseenPut !== 'function' || !activeRun || !read.length) return
  const runId = activeRun, at = Date.now()
  seenChain.set(dev, (seenChain.get(dev) ?? Promise.resolve()).then(async () => {
    const r = await w.wseenGet!(runId, dev)
    if (!r) return
    const cur = list ?? r.list ?? []
    const before = parseSeen(r.seen)
    // noms tronqués par la lecture à l'écran (« lucia. ») recalés sur les comptes connus de l'iPhone
    const out = applyRead(before, dev, cur, recalSeen(read, cur), at, full, sameUsername)
    if (out.gone.length && typeof w.waccounts === 'function') {
      void w.wlog(runId, `[${phoneNames.get(dev) ?? dev}] 🧹 ${out.gone.join(', ')} : plus détecté sur cet iPhone depuis 48 h → retiré de la liste des comptes`)
      await w.waccounts(runId, dev, out.list)
    }
    if (out.gone.length || worthSaving(before, out.state, dev, at)) await w.wseenPut!(runId, dev, devEntries(out.state, dev))
  }).catch(() => undefined))
}
// liste ouverte à l'écran pour une bascule de compte : fiable (les absents comptent) à partir de 2 identifiants lus
onAccountsSeen((dev, seen) => noteSeen(dev, seen, seen.length >= 2))

const stopFlags = new Map<string, boolean>()
w.irtRunPhone = async (runId: string, key: string, phone: ServerPhone, opts: ServerOpts, kind: ServerKind = 'reel') => {
  activeRun = runId; phoneNames.set(phone.dev, phone.name || phone.dev)
  // l'arrêt est relu toutes les 5 s (shouldStop doit rester synchrone pour le moteur)
  const timer = setInterval(() => { void w.wstop(runId).then(v => { if (v) stopFlags.set(runId, true) }, () => undefined) }, 5000)
  try {
    await runServerPhone(key, phone, opts, {
      log: m => { void w.wlog(runId, m) },
      shouldStop: () => stopFlags.get(runId) === true,
      mediaUrl: v => w.wmedia(runId, v),
      substitute: w.wsubst ? (v, k, avoid) => w.wsubst!(runId, v, k, avoid) : undefined,
      bumpUsed: id => { void w.wbump(runId, id) },
      tick: ok => { void w.wtick(runId, ok) },
      skip: c => { void w.wskip?.(runId, phone.name || phone.dev, c) },
      trash: id => { void w.wtrash?.(runId, id) },
      rec: (device, ph, name, ok, error, job, tapped) => { void w.wrec?.(runId, { device, phone: ph, name, ok, ...(error ? { error } : {}), ...(typeof job === 'number' ? { job } : {}), ...(tapped ? { tapped: true } : {}) }) },
      teamStory: (dev, c) => { void w.wteam?.(runId, { story: `${dev}::${c}` }) },
      teamPosted: (dev, c, bases) => { void w.wteam?.(runId, { posted: { key: `${dev}::${c}`, bases } }) },
      accounts: (dev, list) => { void w.waccounts?.(runId, dev, list) },
      seen: (dev, list, read) => noteSeen(dev, read, true, list),
      pro: c => { void w.wpro?.(runId, c) },
      biolink: (c, l) => { void w.wbiolink?.(runId, c, l) },
      stats: batch => { void w.wstats?.(runId, batch as unknown as Record<string, unknown>) },
      status: batch => { void w.wstatus?.(runId, batch as unknown as Record<string, unknown>) },
      // photo générée / aux métadonnées uniques : envoyée en base64 au relais iRemoTech du programme serveur
      uploadBytes: async (dev, bytes, filename) => {
        try {
          const r = await fetch('/api/iremotech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'media', apiKey: key, deviceId: dev, filename, fileData: toBase64(bytes) }) })
          return !!(await r.json() as { ok?: boolean }).ok
        } catch { return false }
      },
    }, kind)
  } finally { clearInterval(timer) }
}
// Claude en renfort sur les écrans inconnus / erreurs, comme dans la page (relais /api/claude, clé ajoutée par le serveur)
;(window as unknown as { __SF_WORKER: boolean }).__SF_WORKER = true
void claudeStatus().then(st => setVisionBrainClaude(st.enabled))
// ── Routines : prochain passage, et plan d'un passage (les données viennent du programme serveur : fonctions wr*) ──
type RoutineBridge = {
  wrbank?: (folder: string) => Promise<BankRowLite[]>
  wrconts?: (dev: string) => Promise<string[]>
  /** lectures iRemoTech des comptes de l'iPhone et enregistrement de la liste recalée (programme serveur VERSION 17+) */
  wrread?: (dev: string) => Promise<IrtJob[] | null>
  wrsetconts?: (dev: string, list: string[]) => Promise<void>
  /** ligne `__sf_seen__` brute (programme serveur VERSION 18+) */
  wrseen?: () => Promise<unknown>
  /** ligne `__sf_igstats__` brute (programme serveur VERSION 20+) */
  wrigstats?: () => Promise<unknown>
  wrteam?: () => Promise<{ posted: Record<string, string[]>; links: Record<string, string>; jb?: string[]; linkDomain?: string; linkDomains?: Partial<Record<'fr' | 'us' | 'de', string>>; linkPhones?: Record<string, string>; linkGroups?: Record<string, string>; raw?: unknown }>
  wrdevices?: () => Promise<{ dev: string; name: string }[]>
  wrbusy?: () => Promise<string[]>
  /** winners repostés chaque jour (programme serveur VERSION 16+) */
  wrreposts?: () => Promise<unknown>
  wrrepostMark?: (list: { user: string; dev: string; at: number }[]) => Promise<void>
  wrstorygate?: () => Promise<unknown>
  wrstoryok?: (list: { user: string; at: number; views: number; code?: string }[]) => Promise<void>
}
/** Ligne partagée des stats → { compte : stats } (la ligne est rangée telle quelle, ou sous `stats`). */
const statsMap = (raw: unknown): Record<string, { recent?: { at: number; views: number; code?: string }[] }> | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw as Record<string, unknown>
  const m = (o.stats && typeof o.stats === 'object' && !Array.isArray(o.stats) ? o.stats : o) as Record<string, { recent?: { at: number; views: number; code?: string }[] }>
  return m
}
const rb = window as unknown as RoutineBridge & { irtRoutineNext: unknown; irtBuildRoutine: unknown }
rb.irtRoutineNext = (def: RoutineDef, from: number) => nextRun(def, from)
rb.irtBuildRoutine = async (def: RoutineDef) => {
  const plan = await buildRoutinePlan(def, {
    bank: f => rb.wrbank!(f), containers: d => rb.wrconts!(d), team: () => rb.wrteam!(), busy: () => rb.wrbusy!(),
    ...(typeof rb.wrdevices === 'function' ? { devices: () => rb.wrdevices!() } : {}),
    ...(typeof rb.wrread === 'function' && typeof rb.wrsetconts === 'function' ? { read: (d: string) => rb.wrread!(d), saveConts: (d: string, l: string[]) => rb.wrsetconts!(d, l) } : {}),
    ...(typeof rb.wrseen === 'function' ? { seen: () => rb.wrseen!() } : {}),
    ...(typeof rb.wrigstats === 'function' ? { stats: async () => statsMap(await rb.wrigstats!()) } : {}),
    ...(typeof rb.wrstorygate === 'function' ? { storyGate: async () => parseGate(await rb.wrstorygate!()), ...(typeof rb.wrstoryok === 'function' ? { markStoryOk: (l: { user: string; at: number; views: number; code?: string }[]) => rb.wrstoryok!(l) } : {}) } : {}),
    ...(typeof rb.wrreposts === 'function' && typeof rb.wrrepostMark === 'function' ? { reposts: async () => parseRepostState(await rb.wrreposts!()), markReposts: (l: { user: string; dev: string; at: number }[]) => rb.wrrepostMark!(l) } : {}),
    city: m => locToServer(pickCity(m)),
    // textes générés avec le prompt gardé dans la routine (posé dans le navigateur du serveur le temps de la génération)
    texts: async (kind, market, prompt, n) => {
      const k = `${kind === 'cta' ? 'sf-cta-prompt' : 'sf-cap-prompt'}-${market}`
      try { if (prompt && prompt.trim()) localStorage.setItem(k, prompt); else localStorage.removeItem(k) } catch { /* noop */ }
      return kind === 'cta' ? generateMarketCtas('', market, n) : generateMarketCaptions('', market, n)
    },
  })
  return { plan, title: planTitle(plan) }
}
w.irtVersion = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev'
// « scan » seulement si le programme serveur sait enregistrer les comptes et les stats (version 6 et plus)
w.irtKinds = ['reel', 'carousel', 'story', 'setup', 'warmup', ...(typeof w.waccounts === 'function' && typeof w.wstats === 'function' ? ['scan' as const] : [])]
w.irtReady = true
