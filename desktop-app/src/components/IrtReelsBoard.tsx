// iRemoTech › Résultats › Reels : les Reels publiés ces dernières 24 / 48 / 72 h (ou 7 / 30 jours) par les comptes, avec leur
// miniature, classés par vues, les paliers winner (10k / 50k / 100k) en couleur, et un rapport par marché à copier pour
// les consignes du jour. Données : les stats Instagram déjà lues (aucune requête de plus) — logique dans lib/irtReels.ts.
import React, { Fragment, useMemo, useState, type CSSProperties } from 'react'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import type { IgStat } from '@/lib/irtStats'
import type { WinArchive } from '@/lib/irtWinners'
import { shortNum } from '@/lib/irtResults'
import { ago } from '@/lib/irtAccounts'
import { TIERS, tierOf, collectReels, needsReread, marketReport, reportText, reelUrl, BAD_LABEL, type ReelAccount, type ReelRow, type TierKey, type MarketReport } from '@/lib/irtReels'
import { toast } from '@/lib/ui'
import { CrmSkeleton, ReadingNote } from '@/components/IrtCrm'
import CopyIgLink from '@/components/CopyIgLink'

const GOLD = '#E9C46A', INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', OK = '#4ADE80', BAD = '#F87171'
const EDGE = 'rgba(255,255,255,0.07)', FIELD_BG = '#161618', FIELD_EDGE = 'rgba(255,255,255,0.09)'
const PERIODS = [{ k: '24', l: '24 h', h: 24, t: 'dernières 24 h' }, { k: '48', l: '48 h', h: 48, t: 'dernières 48 h' }, { k: '72', l: '72 h', h: 72, t: 'dernières 72 h' }, { k: '168', l: '7 jours', h: 168, t: '7 derniers jours' }, { k: '720', l: '30 jours', h: 720, t: '30 derniers jours' }]
const FIELD: CSSProperties = { height: 34, padding: '0 11px', borderRadius: 9, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 13 }
const seg = (on: boolean): CSSProperties => ({ height: 28, padding: '0 12px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: on ? 600 : 500, background: on ? 'rgba(255,255,255,0.1)' : 'transparent', color: on ? INK : MUTED })
function lsGet(k: string, d: string): string { try { return localStorage.getItem(k) ?? d } catch { return d } }
function lsSet(k: string, v: string) { try { localStorage.setItem(k, v) } catch { /* noop */ } }
const mLabel = (m: Market | null) => m ? MARKETS.find(x => x.k === m)?.label ?? m.toUpperCase() : 'Sans marché'

export default function IrtReelsBoard({ accounts, igstats, wins, busy, error, onRefresh, loading, reading, onTrial, reposting, hidden, onHide }: {
  /** codes des Reels cachés par un admin ScaleFlow (super-admin) : ils ne s'affichent pour personne et sortent des chiffres et du rapport */
  hidden?: ReadonlySet<string>
  /** cacher / réafficher un Reel — donné aux ADMINS SCALEFLOW (super-admins) seulement : sans lui, ni bouton « Cacher » ni liste des Reels cachés */
  onHide?: (code: string, on: boolean) => void
  /** winners repostés chaque jour, par code du Reel (nombre de reposts, arrêté ou non) */
  reposting?: Record<string, { n: number; done: boolean }>
  /** reposter un Reel en Reels d'essai (bouton « 🧪 Reposter en Trial » sous chaque Reel, doré sur un Reel à palier) */
  onTrial?: (r: { code: string; username: string; device: string; views: number; market: Market | null }) => void
  wins?: WinArchive                // winners (≥ 10 000 vues) gardés 30 jours, même sortis des 12 derniers Reels du compte
  accounts: ReelAccount[]          // déjà filtrés (iPhone, marché, recherche) par la page Résultats
  igstats: Record<string, IgStat>
  busy?: boolean; error?: string | null; loading?: boolean
  reading?: { done: number; total: number } | null   // relecture des stats en cours
  onRefresh?: () => void
}) {
  const [period, setPeriod] = useState(() => lsGet('sf-irt-reels-period', '24'))
  const [tier, setTier] = useState<TierKey | ''>(() => lsGet('sf-irt-reels-tier', '') as TierKey | '')
  const [sort, setSort] = useState(() => lsGet('sf-irt-reels-sort', 'views'))
  const [more, setMore] = useState(60)
  const [dead, setDead] = useState<Set<string>>(new Set())   // miniatures dont le lien a expiré
  const [showHidden, setShowHidden] = useState(false)        // admins : la liste des Reels cachés, repliée d'origine
  const P = PERIODS.find(p => p.k === period) ?? PERIODS[0]
  // la période part de l'heure d'ouverture de la page, arrondie à la minute (sinon la liste serait recalculée sans cesse)
  const since = useMemo(() => Math.floor(Date.now() / 60_000) * 60_000 - P.h * 3600_000, [P.h, igstats]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => collectReels(accounts, igstats, since, wins, hidden), [accounts, igstats, since, wins, hidden])
  // Reels cachés de la période, pour les admins seulement (les remettre) : jamais calculés pour un membre
  const hiddenRows = useMemo(() => onHide && hidden?.size ? collectReels(accounts, igstats, since, wins).filter(r => hidden.has(r.code)) : [], [accounts, igstats, since, wins, hidden, !!onHide]) // eslint-disable-line react-hooks/exhaustive-deps
  const reports = useMemo(() => {
    const ms = [...MARKETS.map(m => m.k as Market), null].filter(m => accounts.some(a => (a.market ?? null) === m))
    return ms.map(m => marketReport(m, accounts, igstats, since, wins, hidden))
  }, [accounts, igstats, since, wins, hidden])
  const count = (k: TierKey) => rows.filter(r => tierOf(r.views)?.k === k).length
  const minViews = tier ? TIERS.find(t => t.k === tier)!.min : 0
  const shown = rows.filter(r => r.views >= minViews).sort((a, b) => sort === 'new' ? b.at - a.at : b.views - a.views || b.at - a.at)
  const lastRead = accounts.map(a => igstats[a.name.replace(/^@/, '').toLowerCase()]?.at).filter(Boolean).sort().pop()
  const copy = (r: MarketReport) => {
    const txt = reportText(r, mLabel(r.market), P.t)
    void navigator.clipboard.writeText(txt).then(() => toast(`Rapport ${mLabel(r.market)} copié`, 'ok'), () => toast('Copie impossible', 'bad'))
  }
  const copyAll = () => {
    const txt = reports.map(r => reportText(r, mLabel(r.market), P.t)).join('\n\n———\n\n')
    void navigator.clipboard.writeText(txt).then(() => toast('Rapport de tous les marchés copié', 'ok'), () => toast('Copie impossible', 'bad'))
  }
  const kpi = (label: string, value: React.ReactNode, color: string, on?: boolean, onClick?: () => void, sub?: string) => (
    <div className="pol-card" onClick={onClick} style={{ flex: '1 1 150px', minWidth: 140, padding: '12px 14px', borderRadius: 12, cursor: onClick ? 'pointer' : 'default', border: `1px solid ${on ? `${color}88` : EDGE}`, background: on ? `${color}14` : '#0E0E10' }}>
      <div style={{ fontSize: 11.5, color: MUTED, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: 11.5, color: DIM, marginTop: 3 }}>{sub}</div>}
    </div>
  )
  const setT = (k: TierKey | '') => { const v = tier === k ? '' : k; setTier(v); lsSet('sf-irt-reels-tier', v) }

  // carte d'un Reel — une fonction appelée ({card(r)}), jamais un composant défini ici ; `off` = Reel caché (liste des admins)
  const card = (r: ReelRow, off = false) => {
    const t = off ? null : tierOf(r.views)
    const img = r.thumb && !dead.has(r.code) ? r.thumb : null
    return (
      <a key={r.code} href={reelUrl(r.code)} target="_blank" rel="noreferrer" className="pol-card" title="Ouvrir le Reel sur Instagram"
        style={{ display: 'block', textDecoration: 'none', borderRadius: 12, overflow: 'hidden', background: '#0E0E10', opacity: off ? 0.55 : 1, border: `1px solid ${t ? `${t.color}99` : EDGE}`, boxShadow: t?.k === 't100' ? `0 0 0 1px ${t.color}55, 0 10px 30px -14px ${t.color}` : 'none' }}>
        <div style={{ position: 'relative', aspectRatio: '9 / 14', background: 'linear-gradient(160deg, #1A1A1F, #101013)' }}>
          {img
            ? <img src={img} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setDead(d => new Set(d).add(r.code))} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            : <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 26, opacity: 0.35 }}>🎬</span>}
          {t && <span style={{ position: 'absolute', top: 7, left: 7, fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 6, color: '#0A0A0B', background: t.color }}>{t.k === 't100' ? `🏆 ${t.label}` : t.label}</span>}

          <span style={{ position: 'absolute', top: 7, right: 7, fontSize: 10.5, fontWeight: 600, padding: '2px 6px', borderRadius: 6, color: '#fff', background: 'rgba(0,0,0,0.55)' }}>{ago(new Date(r.at).toISOString()).replace(/^il y a /, '')}</span>
          {off && <span style={{ position: 'absolute', top: 7, left: 7, fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 6, color: '#fff', background: 'rgba(0,0,0,0.6)' }}>🙈 caché</span>}
          <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '22px 9px 7px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.85))' }}>
            <span style={{ display: 'block', fontSize: 19, fontWeight: 800, color: t?.color ?? '#fff', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{shortNum(r.views)}</span>
            <span style={{ display: 'block', fontSize: 10.5, color: 'rgba(255,255,255,0.75)' }}>{`vues${r.likes != null ? ` · ♥ ${shortNum(r.likes)}` : ''}${r.comments != null ? ` · 💬 ${shortNum(r.comments)}` : ''}`}</span>
          </span>
          {onHide && <button type="button" aria-label={off ? 'Réafficher ce Reel' : 'Cacher ce Reel'}
            title={off ? 'Réafficher ce Reel : il revient dans la vue, les chiffres et le rapport, pour toute l’équipe' : 'Cacher ce Reel : il ne s’affiche plus ici, pour toute l’équipe (rien n’est supprimé sur Instagram). Réservé aux admins ScaleFlow.'}
            onClick={e => { e.preventDefault(); e.stopPropagation(); onHide(r.code, !off) }}
            style={{ position: 'absolute', right: 6, bottom: 6, width: 30, height: 30, borderRadius: 99, cursor: 'pointer', display: 'grid', placeItems: 'center', fontSize: 14, lineHeight: 1, padding: 0, color: '#fff', background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.28)' }}>{off ? '↩' : '🙈'}</button>}
        </div>
        <div style={{ padding: '7px 9px 9px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
            <span data-no-tr style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: INK, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>@{r.username}</span>
            <CopyIgLink name={r.username} />
          </div>
          <div style={{ fontSize: 11, color: DIM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><span data-no-tr>{r.phone}</span>{r.market ? ` · ${mLabel(r.market)}` : ''}</div>
          {!off && reposting?.[r.code] && <div title={reposting[r.code].done ? 'Ce winner n’est plus reposté (reposts sans résultat, ou arrêté à la main)' : 'Winner du compte : reposté chaque jour en premier, tant qu’il marche'} style={{ marginTop: 5, fontSize: 11.5, fontWeight: 650, color: reposting[r.code].done ? MUTED : GOLD }}>{reposting[r.code].done ? `🔁 reposts arrêtés (${reposting[r.code].n})` : reposting[r.code].n ? `🔁 reposté chaque jour · ${reposting[r.code].n} fait(s)` : '🔁 à reposter chaque jour'}</div>}
          {!off && onTrial && <button type="button" title="Reposte ce Reel sur ce compte en Reel d’essai (Trial) : tu choisis le nombre de trials, ScaleFlow fait une copie différente pour chacun"
            onClick={e => { e.preventDefault(); e.stopPropagation(); onTrial({ code: r.code, username: r.username, device: r.device, views: r.views, market: r.market }) }}
            style={{ marginTop: 7, width: '100%', height: 28, borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 650, whiteSpace: 'nowrap', ...(t ? { color: '#0A0A0B', background: GOLD, border: 'none' } : { color: INK, background: 'rgba(255,255,255,0.05)', border: `1px solid ${EDGE}` }) }}>🧪 Reposter en Trial</button>}
        </div>
      </a>
    )
  }

  // stats partagées pas encore arrivées : pas de Reels provisoires (miniatures et vues changeaient 2 secondes plus tard)
  if (loading) return <CrmSkeleton rows={5} label="Chargement des Reels et de leurs vues…" />
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <span style={{ fontSize: 12.5, color: MUTED }}>Reels publiés ces</span>
        <div style={{ display: 'flex', gap: 3, padding: 3, borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10' }}>
          {PERIODS.map(p => <button key={p.k} onClick={() => { setPeriod(p.k); lsSet('sf-irt-reels-period', p.k); setMore(60) }} style={seg(period === p.k)}>{p.l}</button>)}
        </div>
        {P.h > 168 && <span title="Les stats d’un compte ne gardent que ses 12 derniers Reels. Les winners sont gardés à part pendant 30 jours, même quand ils en sortent. Les miniatures des plus anciens peuvent avoir expiré (lien Instagram)." style={{ fontSize: 12, color: DIM, cursor: 'help' }}>tous les winners (10k+) des 30 jours · les autres Reels : les 12 derniers de chaque compte ⓘ</span>}
        <select value={sort} onChange={e => { setSort(e.target.value); lsSet('sf-irt-reels-sort', e.target.value) }} style={{ ...FIELD, cursor: 'pointer' }}>
          <option value="views">Tri : les plus vus</option>
          <option value="new">Tri : les plus récents</option>
        </select>
        {onHide && hiddenRows.length > 0 && <button onClick={() => setShowHidden(v => !v)} title="Reels cachés par un admin ScaleFlow : ils ne s’affichent pour personne et ne comptent plus dans les chiffres ni dans le rapport"
          style={{ ...FIELD, cursor: 'pointer', color: showHidden ? INK : MUTED }}>{showHidden ? `🙈 Replier les ${hiddenRows.length} caché(s)` : `🙈 ${hiddenRows.length} caché(s) · Afficher`}</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: DIM }}>{reading ? <ReadingNote r={reading} /> : lastRead ? `Stats lues ${ago(lastRead)}` : 'Stats jamais lues'}</span>
        {onRefresh && <button onClick={onRefresh} disabled={busy} style={{ ...FIELD, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Lecture…' : '↻ Relire les stats'}</button>}
      </div>
      {error && <div data-no-tr style={{ marginBottom: 10, fontSize: 12.5, color: BAD }}>{error}</div>}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        {kpi('Reels publiés', rows.length, INK, false, undefined, `${accounts.length} compte(s)`)}
        {kpi('Vues cumulées', shortNum(rows.reduce((n, r) => n + r.views, 0)), INK)}
        {[...TIERS].reverse().map(t => <Fragment key={t.k}>{kpi(`Winners ${t.label}`, count(t.k), t.color, tier === t.k, () => setT(t.k), `≥ ${t.min.toLocaleString('fr-FR')} vues`)}</Fragment>)}
      </div>

      {/* Rapport par marché : chiffres, winners, bonnes et mauvaises nouvelles — à copier pour les consignes du jour */}
      {reports.length > 0 && (
        <div className="pol-card" style={{ marginBottom: 16, borderRadius: 14, border: `1px solid ${EDGE}`, background: '#0E0E10', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '11px 14px' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>📊 Rapport par marché</span>
            <span style={{ fontSize: 12, color: DIM }}>{P.t}</span>
            {reports.length > 1 && <button onClick={copyAll} style={{ ...FIELD, height: 28, fontSize: 12, marginLeft: 'auto', cursor: 'pointer' }}>Copier tous les rapports</button>}
          </div>
          {reports.map(r => (
            <details key={r.market ?? 'none'} style={{ borderTop: `1px solid ${EDGE}` }}>
              <summary style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 14px', cursor: 'pointer', listStyle: 'none' }}>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: INK, minWidth: 96 }}>{mLabel(r.market)}</span>
                <span style={{ fontSize: 12.5, color: MUTED }}>{`${r.accounts} compte(s) · ${r.reels} Reel(s) · ${shortNum(r.views)} vues`}</span>
                {TIERS.filter(t => r.winners[t.k]).map(t => <span key={t.k} style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99, color: t.color, background: `${t.color}1F`, border: `1px solid ${t.color}55` }}>{`${r.winners[t.k]} × ${t.label}`}</span>)}
                {r.good.length > 0 && <span style={{ fontSize: 12, color: OK }}>{`✅ ${r.good.length} bonne(s) nouvelle(s)`}</span>}
                {r.bad.length > 0 && <span style={{ fontSize: 12, color: BAD }}>{`⚠ ${r.bad.length} mauvaise(s) nouvelle(s)`}</span>}
                <button onClick={e => { e.preventDefault(); copy(r) }} style={{ ...FIELD, height: 28, fontSize: 12, marginLeft: 'auto', cursor: 'pointer', color: GOLD, borderColor: 'rgba(233,196,106,0.4)', background: 'rgba(233,196,106,0.1)' }}>Copier le rapport</button>
              </summary>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, padding: '4px 14px 14px' }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: OK, marginBottom: 6 }}>✅ Bonnes nouvelles</div>
                  {!r.good.length && <div style={{ fontSize: 12.5, color: DIM }}>Aucun compte au-dessus de 10 000 vues sur la période.</div>}
                  {r.good.slice(0, 30).map(g => <div key={g.username} style={{ fontSize: 12.5, color: INK, lineHeight: 1.7 }}><span data-no-tr>@{g.username}</span> <span data-no-tr style={{ color: DIM }}>{g.phone}</span> · <b style={{ color: tierOf(g.best)?.color ?? INK }}>{shortNum(g.best)}</b> <span style={{ color: MUTED }}>{`vues, ${g.reels} Reel(s)`}</span></div>)}
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: BAD, marginBottom: 6 }}>⚠ Mauvaises nouvelles</div>
                  {!r.bad.length && <div style={{ fontSize: 12.5, color: DIM }}>Rien à signaler.</div>}
                  {r.bad.slice(0, 40).map(b => <div key={b.username} style={{ fontSize: 12.5, color: INK, lineHeight: 1.7 }}><span data-no-tr>@{b.username}</span> <span data-no-tr style={{ color: DIM }}>{b.phone}</span> · <span style={{ color: b.why === 'missing' ? BAD : '#FBBF24' }}>{BAD_LABEL[b.why]}</span>{b.why === 'weak' && <span style={{ color: MUTED }}>{` (${b.reels} Reels, meilleur à ${shortNum(b.best)} vues)`}</span>}</div>)}
                </div>
              </div>
            </details>
          ))}
        </div>
      )}

      {needsReread(accounts, igstats) && <div style={{ marginBottom: 12, padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(251,191,36,0.35)', background: 'rgba(251,191,36,0.08)', fontSize: 12.5, color: '#FBBF24' }}>Certains comptes ont des stats lues avant cette mise à jour : leurs Reels n’apparaissent pas encore. Clique « ↻ Relire les stats » (ou attends le scan de demain matin).</div>}
      {!shown.length && <div style={{ padding: '26px 14px', borderRadius: 14, border: `1px dashed ${FIELD_EDGE}`, textAlign: 'center', fontSize: 13, color: MUTED }}>{loading ? 'Chargement…' : tier ? 'Aucun Reel à ce palier sur la période.' : 'Aucun Reel publié sur la période (ou stats pas encore lues).'}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
        {shown.slice(0, more).map(r => card(r))}
      </div>
      {shown.length > more && <div style={{ textAlign: 'center', marginTop: 14 }}><button onClick={() => setMore(n => n + 120)} style={{ ...FIELD, cursor: 'pointer' }}>{`Afficher plus (${shown.length - more} restants)`}</button></div>}
      {onHide && showHidden && hiddenRows.length > 0 && (
        <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${EDGE}` }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>{`🙈 Reels cachés (${hiddenRows.length})`}</span>
            <span style={{ fontSize: 12, color: DIM }}>visibles par les admins ScaleFlow seulement · ↩ pour en réafficher un</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
            {hiddenRows.slice(0, 120).map(r => card(r, true))}
          </div>
        </div>
      )}
      <div style={{ marginTop: 12, fontSize: 12, color: DIM }}>Paliers : <span style={{ color: TIERS[2].color }}>10k+</span> · <span style={{ color: TIERS[1].color }}>50k+</span> · <span style={{ color: TIERS[0].color }}>🏆 100k+</span> · miniature pour tous les Reels de moins de 72 h et pour les winners · clique un Reel pour l’ouvrir sur Instagram</div>
    </div>
  )
}
