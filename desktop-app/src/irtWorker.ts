// Page irt-worker.html : ouverte par le programme serveur (public/irt-worker/worker.mjs) dans un navigateur sans écran.
// Elle n'affiche rien : elle expose `window.irtRunPhone` qui fait tourner la session d'un iPhone avec le moteur iRemoTech
// de ScaleFlow (toujours la version publiée du site : le serveur se met à jour tout seul). Le journal, l'arrêt, les liens
// des médias, la Banque, les résultats et les réglages d'équipe passent par des fonctions fournies par le programme
// serveur (window.w*). Un programme serveur plus ancien n'a pas les nouvelles fonctions : elles sont alors ignorées.
import { claudeStatus } from './lib/claude'
import { setVisionBrainClaude } from './lib/visionBrain'
import { runServerPhone, type ServerPhone, type ServerOpts, type ServerVid, type ServerKind } from './lib/irtServerSession'

type Bridge = {
  wlog: (runId: string, line: string) => Promise<void>
  wstop: (runId: string) => Promise<boolean>
  wmedia: (runId: string, v: ServerVid) => Promise<string | null>
  wbump: (runId: string, id: string) => Promise<void>
  wtick: (runId: string, ok: boolean) => Promise<void>
  wskip?: (runId: string) => Promise<void>
  wtrash?: (runId: string, id: string) => Promise<void>
  wrec?: (runId: string, e: { device: string; phone: string; name: string; ok: boolean; error?: string; job?: number; tapped?: boolean }) => Promise<void>
  wteam?: (runId: string, patch: { story?: string; posted?: { key: string; bases: string[] } }) => Promise<void>
}
const w = window as unknown as Bridge & { irtRunPhone: unknown; irtReady: boolean; irtVersion: string; irtKinds: ServerKind[] }

/** Octets → base64 (par morceaux : `String.fromCharCode(...tout)` dépasse la pile sur une photo). */
function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const stopFlags = new Map<string, boolean>()
w.irtRunPhone = async (runId: string, key: string, phone: ServerPhone, opts: ServerOpts, kind: ServerKind = 'reel') => {
  // l'arrêt est relu toutes les 5 s (shouldStop doit rester synchrone pour le moteur)
  const timer = setInterval(() => { void w.wstop(runId).then(v => { if (v) stopFlags.set(runId, true) }, () => undefined) }, 5000)
  try {
    await runServerPhone(key, phone, opts, {
      log: m => { void w.wlog(runId, m) },
      shouldStop: () => stopFlags.get(runId) === true,
      mediaUrl: v => w.wmedia(runId, v),
      bumpUsed: id => { void w.wbump(runId, id) },
      tick: ok => { void w.wtick(runId, ok) },
      skip: () => { void w.wskip?.(runId) },
      trash: id => { void w.wtrash?.(runId, id) },
      rec: (device, ph, name, ok, error, job, tapped) => { void w.wrec?.(runId, { device, phone: ph, name, ok, ...(error ? { error } : {}), ...(typeof job === 'number' ? { job } : {}), ...(tapped ? { tapped: true } : {}) }) },
      teamStory: (dev, c) => { void w.wteam?.(runId, { story: `${dev}::${c}` }) },
      teamPosted: (dev, c, bases) => { void w.wteam?.(runId, { posted: { key: `${dev}::${c}`, bases } }) },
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
w.irtVersion = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev'
w.irtKinds = ['reel', 'carousel', 'story', 'setup', 'warmup']
w.irtReady = true
