// iRemoTech › Résultats › Reels : les Reels publiés récemment par les comptes (lus avec les stats Instagram), classés
// par vues, avec les paliers « winner » (10 000 / 50 000 / 100 000 vues) et un rapport par marché (winners, bonnes et
// mauvaises nouvelles) à donner aux VA. Tout est calculé à partir des stats déjà lues (`IgStat.recent`) : aucune
// requête de plus. Fonctions pures + tests (irtReels.test.ts).
import type { IgStat } from './irtStats'
import type { WinArchive } from './irtWinners'
import type { Market } from './captionMarkets'
import { shortNum } from './irtResults'

/** Paliers winner, du plus haut au plus bas (demande du propriétaire, 30/11/2026). */
export const TIERS = [
  { k: 't100', min: 100_000, label: '100k+', color: '#E9C46A' },
  { k: 't50', min: 50_000, label: '50k+', color: '#F472B6' },
  { k: 't10', min: 10_000, label: '10k+', color: '#60A5FA' },
] as const
export type Tier = typeof TIERS[number]
export type TierKey = Tier['k']
/** Palier d'un Reel d'après ses vues ; null sous 10 000. Pure. */
export const tierOf = (views: number): Tier | null => TIERS.find(t => views >= t.min) ?? null

export interface ReelAccount { name: string; device: string; phone: string; market?: Market | null; isNew?: boolean }
export interface ReelRow { code: string; at: number; views: number; likes?: number; comments?: number; thumb?: string; username: string; device: string; phone: string; market: Market | null }
export const reelUrl = (code: string) => `https://www.instagram.com/reel/${code}/`
const userOf = (name: string) => name.replace(/^@/, '').toLowerCase()

/** Reels publiés depuis `since` par ces comptes, les plus vus d'abord (un Reel une seule fois). Les stats lues par une
 *  ancienne version n'ont pas le code du Reel : ces Reels sont ignorés jusqu'à la prochaine lecture. `skip` = codes des
 *  Reels cachés par l'équipe (irtHiddenReels.ts), laissés de côté. Pure. */
export function collectReels(accounts: ReelAccount[], stats: Record<string, IgStat>, since: number, wins?: WinArchive, skip?: ReadonlySet<string>): ReelRow[] {
  const seen = new Set<string>(skip ?? []), out: ReelRow[] = []
  const byUser = new Map<string, ReelAccount>()
  for (const a of accounts) {
    const u = userOf(a.name)
    if (!byUser.has(u)) byUser.set(u, a)
    for (const r of stats[u]?.recent ?? []) {
      if (!r.code || r.at < since || seen.has(r.code)) continue
      seen.add(r.code)
      // vues : les plus hautes entre la dernière lecture et l'historique des winners
      const w = wins?.[r.code], views = Math.max(r.views, w?.views ?? 0)
      out.push({ code: r.code, at: r.at, views, likes: r.likes, comments: r.comments, thumb: r.thumb ?? w?.thumb, username: u, device: a.device, phone: a.phone, market: a.market ?? null })
    }
  }
  // winners sortis des 12 derniers Reels du compte : repris de l'historique (30 jours), pour les comptes affichés
  for (const [code, w] of Object.entries(wins ?? {})) {
    const a = byUser.get(w.u)
    if (!a || w.at < since || seen.has(code)) continue
    seen.add(code)
    out.push({ code, at: w.at, views: w.views, likes: w.likes, comments: w.comments, thumb: w.thumb, username: w.u, device: a.device, phone: a.phone, market: a.market ?? null })
  }
  return out.sort((x, y) => y.views - x.views || y.at - x.at)
}
/** Des comptes ont des stats sans code de Reel (lues avant cette version) → proposer « Relire les stats ». Pure. */
export function needsReread(accounts: ReelAccount[], stats: Record<string, IgStat>): boolean {
  return accounts.some(a => (stats[userOf(a.name)]?.recent ?? []).some(r => !r.code))
}

export interface BadNews { username: string; phone: string; why: 'missing' | 'private' | 'silent' | 'weak'; reels: number; best: number }
export interface MarketReport {
  market: Market | null
  accounts: number; reels: number; views: number
  winners: Record<TierKey, number>
  top: ReelRow[]            // winners (≥ 10 000 vues), les plus vus d'abord
  good: { username: string; phone: string; best: number; reels: number }[]   // comptes dont un Reel a dépassé 10 000 vues
  bad: BadNews[]
}
const WEAK_MAX = 300   // « portée faible » : au moins 2 Reels sur la période, aucun au-dessus de 300 vues

/** Rapport d'un marché sur la période : chiffres, winners, bonnes nouvelles (comptes avec un Reel ≥ 10 000 vues) et
 *  mauvaises nouvelles (compte introuvable, passé en privé, sans Reel publié, ou portée faible). Un compte ajouté il y a
 *  moins de 3 jours (`isNew`) n'est jamais une mauvaise nouvelle. `skip` = Reels cachés par l'équipe : ils sortent des
 *  chiffres, des winners et des bonnes nouvelles, mais un compte dont le seul Reel est caché n'est pas dit « sans Reel
 *  publié » pour autant (les mauvaises nouvelles se jugent sur tous ses Reels). Pure. */
export function marketReport(market: Market | null, accounts: ReelAccount[], stats: Record<string, IgStat>, since: number, wins?: WinArchive, skip?: ReadonlySet<string>): MarketReport {
  const mine = accounts.filter(a => (a.market ?? null) === market)
  const all = collectReels(mine, stats, since, wins)
  const rows = skip?.size ? all.filter(r => !skip.has(r.code)) : all
  const winners = { t100: 0, t50: 0, t10: 0 } as Record<TierKey, number>
  for (const r of rows) { const t = tierOf(r.views); if (t) winners[t.k]++ }
  const good: MarketReport['good'] = [], bad: BadNews[] = []
  const seen = new Set<string>()
  for (const a of mine) {
    const u = userOf(a.name)
    if (seen.has(u)) continue
    seen.add(u)
    const s = stats[u]
    if (!s) continue                                  // jamais lu : ni bonne ni mauvaise nouvelle
    const own = rows.filter(r => r.username === u), best = own.reduce((m, r) => Math.max(m, r.views), 0)
    // tous ses Reels, cachés compris : c'est sur eux qu'on juge « sans Reel publié » et « portée faible »
    const posted = rows === all ? own : all.filter(r => r.username === u), top = posted.reduce((m, r) => Math.max(m, r.views), 0)
    if (s.missing) { bad.push({ username: u, phone: a.phone, why: 'missing', reels: 0, best: 0 }); continue }
    if (best >= 10_000) good.push({ username: u, phone: a.phone, best, reels: own.length })
    if (a.isNew) continue
    if (s.private) bad.push({ username: u, phone: a.phone, why: 'private', reels: own.length, best })
    else if (!posted.length) bad.push({ username: u, phone: a.phone, why: 'silent', reels: 0, best: 0 })
    else if (posted.length >= 2 && top < WEAK_MAX) bad.push({ username: u, phone: a.phone, why: 'weak', reels: posted.length, best: top })
  }
  const order = { missing: 0, private: 1, silent: 2, weak: 3 }
  return {
    market, accounts: seen.size, reels: rows.length, views: rows.reduce((n, r) => n + r.views, 0), winners,
    top: rows.filter(r => r.views >= 10_000), good: good.sort((x, y) => y.best - x.best),
    bad: bad.sort((x, y) => order[x.why] - order[y.why] || x.phone.localeCompare(y.phone, 'fr', { numeric: true })),
  }
}

export const BAD_LABEL: Record<BadNews['why'], string> = {
  missing: 'introuvable (suspendu, banni ou renommé)', private: 'passé en privé', silent: 'aucun Reel publié', weak: 'portée faible',
}
/** Texte du rapport d'un marché, prêt à coller dans une conversation (winners avec leur lien, bonnes et mauvaises
 *  nouvelles). Pure. */
export function reportText(r: MarketReport, marketLabel: string, periodLabel: string): string {
  const w = TIERS.filter(t => r.winners[t.k]).map(t => `${r.winners[t.k]} × ${t.label}`).join(', ')
  const lines = [
    `📊 Rapport ${marketLabel} — ${periodLabel}`,
    `${r.accounts} compte(s) · ${r.reels} Reel(s) publié(s) · ${shortNum(r.views)} vues · Winners : ${w || 'aucun'}`,
  ]
  if (r.top.length) {
    lines.push('', '🏆 Winners')
    for (const t of r.top.slice(0, 20)) lines.push(`• ${shortNum(t.views)} vues — @${t.username} (${t.phone}) — ${reelUrl(t.code)}`)
  }
  if (r.good.length) {
    lines.push('', '✅ Bonnes nouvelles')
    for (const g of r.good.slice(0, 20)) lines.push(`• @${g.username} (${g.phone}) : meilleur Reel à ${shortNum(g.best)} vues, ${g.reels} Reel(s) publié(s)`)
  }
  if (r.bad.length) {
    lines.push('', '⚠ Mauvaises nouvelles')
    for (const b of r.bad.slice(0, 40)) lines.push(`• @${b.username} (${b.phone}) : ${BAD_LABEL[b.why]}${b.why === 'weak' ? ` (${b.reels} Reels, meilleur à ${shortNum(b.best)} vues)` : ''}`)
  }
  if (!r.top.length && !r.good.length && !r.bad.length) lines.push('', 'Rien à signaler.')
  return lines.join('\n')
}
