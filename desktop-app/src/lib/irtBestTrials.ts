// « Trials des meilleures vidéos » (demande du propriétaire, 06/12/2026 : « les trials, pas besoin de choisir de fichiers,
// ça reprend juste les vidéos qui ont le plus marché sur le compte »). Le serveur ne sait ni reprendre une vidéo sur
// Instagram ni la spoofer : c'est ScaleFlow, ouvert sur un PC, qui prépare les copies AVANT de programmer le lancement —
// pour chaque compte, ses Reels les plus vus (`bestCodes`, irtRoutine.ts) → « Trials/<code> » avec autant de copies
// spoofées que de trials prévus (`prepareTrialFolder`, le même outil que « Reposter en Trial »). Le passage du serveur
// prend ensuite ces copies prêtes (`buildRoutinePlan`, recette `best`). Planification pure + tests ; préparation = réseau.
import type { Market } from './captionMarkets'
import { bestCodes } from './irtRoutine'
import { prepareTrialFolder } from './irtTrialPrep'

export interface BestTarget { account: string; code: string; wanted: number; market: Market | null }
type Stat = { recent?: { views: number; code?: string }[] } | undefined

/** Copies à avoir prêtes : pour chaque compte, `perAcct` trials répartis sur ses `top` meilleures vidéos (la plus vue
 *  d'abord). Un compte sans Reel au-dessus de `minViews` n'a rien. Pure. */
export function bestTargets(accounts: { account: string; market: Market | null }[], stats: Record<string, Stat>, top: number, minViews: number, perAcct: number): BestTarget[] {
  const out: BestTarget[] = []
  const per = Math.max(1, Math.min(10, Math.floor(perAcct) || 1))
  for (const a of accounts) {
    const codes = bestCodes(stats[a.account.replace(/^@/, '').toLowerCase()], top, minViews)
    if (!codes.length) continue
    const n = new Map<string, number>()
    for (let k = 0; k < per; k++) n.set(codes[k % codes.length], (n.get(codes[k % codes.length]) ?? 0) + 1)
    for (const [code, wanted] of n) out.push({ account: a.account, code, wanted, market: a.market })
  }
  return out
}

/** Prépare les copies de chaque cible, 3 vidéos à la fois. `onStep(faites, total)` à chaque vidéo finie. Renvoie le nombre
 *  de vidéos prêtes (toutes leurs copies) et celles qui ont raté (Reel introuvable, spoof refusé…). */
export async function prepareBestTrials(scope: { orgId: string | null; userId: string }, targets: BestTarget[], onStep: (done: number, total: number) => void, stop: () => boolean = () => false): Promise<{ ready: number; failed: { account: string; code: string; why: string }[] }> {
  let done = 0, ready = 0
  const failed: { account: string; code: string; why: string }[] = []
  const queue = [...targets]
  const worker = async () => {
    for (;;) {
      const t = queue.shift()
      if (!t || stop()) return
      try {
        const r = await prepareTrialFolder(scope, t.code, t.wanted, t.market, () => undefined, stop)
        if (r.ready >= t.wanted) ready++; else failed.push({ account: t.account, code: t.code, why: `${r.ready} copie(s) prête(s) sur ${t.wanted}` })
      } catch (e) { failed.push({ account: t.account, code: t.code, why: e instanceof Error ? e.message : String(e) }) }
      onStep(++done, targets.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker))
  return { ready, failed }
}
