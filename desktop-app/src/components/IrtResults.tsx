// iRemoTech › Résultats : vue claire, compte par compte, de ce qui a RÉUSSI (ou raté) en automatisation —
// Reels publiés, Story CTA, carrousels, setup, warm-up — sur la période choisie. Données : `post_runs` (irtResults.ts).
import React, { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { aggregateResults, loadIrtResults, startOfToday, shortNum, IRT_ACTIONS, type IrtAction, type IrtResultEntry, type ActionStat } from '@/lib/irtResults'
import { ago } from '@/lib/irtAccounts'
import { lastStatsError, accountHealth, HEALTH_LABEL, liveViral, type IgStat } from '@/lib/irtStats'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import IrtReelsBoard from '@/components/IrtReelsBoard'

const GOLD = '#E9C46A', INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', OK = '#4ADE80', BAD = '#F87171'
const EDGE = 'rgba(255,255,255,0.07)', FIELD_BG = '#161618', FIELD_EDGE = 'rgba(255,255,255,0.09)'
const LABEL: Record<IrtAction, string> = { reel: '🎬 Reels', story: '🔗 Story CTA', carousel: '🖼 Carrousels', setup: '🪪 Setup', warmup: '🔥 Warm-up' }
const PERIODS: { k: string; l: string; ms: number }[] = [
  { k: '1', l: 'Aujourd’hui', ms: 0 }, { k: '7', l: '7 jours', ms: 7 * 864e5 }, { k: '30', l: '30 jours', ms: 30 * 864e5 }, { k: '90', l: '90 jours', ms: 90 * 864e5 },
]

const fmt = shortNum

// ── briques visuelles ────────────────────────────────────────────────────────────────────────────────────────────
const HUES = ['#F472B6', '#60A5FA', '#34D399', '#FBBF24', '#A78BFA', '#FB923C', '#22D3EE', '#F87171']
const hueOf = (name: string) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return HUES[h % HUES.length] }
/** Pastille ronde avec l'initiale du compte (couleur stable par compte) : repère visuel dans les longues listes. */
function Avatar({ name }: { name: string }) {
  const c = hueOf(name), ch = (name.replace(/^@/, '')[0] ?? '?').toUpperCase()
  return <span aria-hidden="true" data-no-tr style={{ flex: 'none', width: 28, height: 28, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700, color: c, background: `${c}1F`, border: `1px solid ${c}40` }}>{ch}</span>
}
function Pill({ color, children, title }: { color: string; children: React.ReactNode; title?: string }) {
  return <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 22, padding: '0 8px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, color, background: `${color}1A`, border: `1px solid ${color}33`, whiteSpace: 'nowrap' }}>{children}</span>
}
const Dot = ({ color }: { color: string }) => <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 99, background: color, flex: 'none' }} />
/** Carte chiffre-clé ; cliquable quand elle sert de filtre (bordure dorée quand le filtre est actif). */
function Kpi({ label, value, sub, color = INK, on, onClick, bar }: { label: string; value: React.ReactNode; sub?: React.ReactNode; color?: string; on?: boolean; onClick?: () => void; bar?: number }) {
  return (
    <div onClick={onClick} role={onClick ? 'button' : undefined} className="pol-card"
      style={{ minWidth: 0, padding: '14px 16px', borderRadius: 14, cursor: onClick ? 'pointer' : 'default', background: on ? 'rgba(233,196,106,0.07)' : 'linear-gradient(180deg, #141417 0%, #101012 100%)', border: `1px solid ${on ? 'rgba(233,196,106,0.5)' : EDGE}`, boxShadow: '0 12px 30px -24px rgba(0,0,0,.9)' }}>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: MUTED, letterSpacing: '.02em' }}>{label}</div>
      <div style={{ marginTop: 6, fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1, color, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {bar != null && <div style={{ marginTop: 8, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}><div style={{ width: `${Math.round(Math.max(0, Math.min(1, bar)) * 100)}%`, height: '100%', borderRadius: 99, background: color }} /></div>}
      {sub && <div style={{ marginTop: 6, fontSize: 11.5, color: DIM }}>{sub}</div>}
    </div>
  )
}
const TH: CSSProperties = { padding: '10px 12px', fontWeight: 600, fontSize: 11.5, color: MUTED, whiteSpace: 'nowrap', textAlign: 'left', position: 'sticky', top: 0, background: '#121214', zIndex: 2, boxShadow: `0 1px 0 ${EDGE}` }
const TD: CSSProperties = { padding: '9px 12px', whiteSpace: 'nowrap', verticalAlign: 'middle' }
const NUM: CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums' }
const TABLE_WRAP: CSSProperties = { borderRadius: 14, border: `1px solid ${EDGE}`, background: '#0E0E10' }
const FIELD: CSSProperties = { height: 34, padding: '0 11px', borderRadius: 9, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 13 }
type Acc = { name: string; device: string; phone: string; days?: number | null; exact?: boolean; isNew?: boolean; fresh?: boolean; market?: Market | null }   // fresh = ajouté il y a moins de 24 h ; market = marché du compte (le sien, sinon celui de son iPhone)

export default function IrtResults({ scope, igstats = {}, accounts = [], onRefreshStats, hideDevices, loading = false }: {
  loading?: boolean             // iPhones pas encore chargés : « Chargement… » au lieu de « Aucun compte détecté »
  scope: { userId: string; orgId: string | null }
  hideDevices?: Set<string>     // iPhones jailbreak : jamais affichés dans les résultats ni les stats
  igstats?: Record<string, IgStat>
  accounts?: Acc[]
  onRefreshStats?: () => Promise<number>
}) {
  const [statsBusy, setStatsBusy] = useState(false)
  const [statsErr, setStatsErr] = useState<string | null>(null)
  const [view, setView] = useState<'stats' | 'reels' | 'auto'>(() => lsGet('sf-irt-res-view', 'stats'))
  const [period, setPeriod] = useState(() => { try { return localStorage.getItem('sf-irt-res-period') ?? '7' } catch { return '7' } })
  const [phone, setPhone] = useState('')
  const [mkt, setMkt] = useState<Market | ''>(() => lsGet<Market | ''>('sf-irt-res-mkt', ''))
  const mktByKey = useMemo(() => new Map(accounts.map(a => [`${a.device}::${a.name.toLowerCase()}`, a.market ?? null] as const)), [accounts])
  const [q, setQ] = useState('')
  const [entries, setEntries] = useState<IrtResultEntry[] | null>(null)
  const [tick, setTick] = useState(0)
  const since = period === '1' ? startOfToday() : Date.now() - (PERIODS.find(p => p.k === period)?.ms ?? 7 * 864e5)
  useEffect(() => {
    let alive = true
    void loadIrtResults(scope, since).then(e => { if (alive) setEntries(hideDevices?.size ? e.filter(x => !hideDevices.has(x.device)) : e) }, () => { if (alive) setEntries([]) })
    const t = setInterval(() => setTick(n => n + 1), 30_000) // relu toutes les 30 s (lancements en cours)
    return () => { alive = false; clearInterval(t) }
  }, [scope.orgId, scope.userId, period, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => aggregateResults(entries ?? [], since), [entries]) // eslint-disable-line react-hooks/exhaustive-deps
  const phones = useMemo(() => [...new Set([...all.map(a => a.phone), ...accounts.map(a => a.phone)])].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })), [all, accounts])
  const match = (name: string, ph: string, market?: Market | null) => (!phone || ph === phone) && (!mkt || market === mkt) && (!q.trim() || name.toLowerCase().includes(q.trim().toLowerCase()))
  const rows = all.filter(a => match(a.name, a.phone, mktByKey.get(`${a.device}::${a.name.toLowerCase()}`)))
  const used = IRT_ACTIONS.filter(k => all.some(a => a.by[k].ok + a.by[k].err > 0))
  const cols = used.length ? used : (['reel', 'story'] as IrtAction[])
  const tot = (k: IrtAction) => rows.reduce((n, a) => n + a.by[k].ok, 0)
  const totErr = (k: IrtAction) => rows.reduce((n, a) => n + a.by[k].err, 0)
  const setP = (k: string) => { setPeriod(k); try { localStorage.setItem('sf-irt-res-period', k) } catch { /* noop */ } }
  const setV = (v: 'stats' | 'reels' | 'auto') => { setView(v); lsSet('sf-irt-res-view', v) }

  const cell = (s: ActionStat) => {
    if (!s.ok && !s.err) return <span style={{ color: DIM }}>—</span>
    return (
      <span title={s.err && s.lastError ? `Dernier échec : ${s.lastError}` : undefined} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        {s.ok > 0 && <Pill color={OK}>✓ {s.ok}</Pill>}
        {s.err > 0 && <Pill color={BAD}>✗ {s.err}</Pill>}
        {s.lastOk && <span style={{ fontSize: 11, color: DIM }}>{ago(new Date(s.lastOk).toISOString()).replace(/^il y a /, '')}</span>}
      </span>
    )
  }
  const seg = (on: boolean): CSSProperties => ({ height: 28, padding: '0 12px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: on ? 600 : 500, background: on ? 'rgba(255,255,255,0.1)' : 'transparent', color: on ? INK : MUTED })
  return (
    <div>
      {/* barre d'outils : vue, iPhone, recherche */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 3, padding: 3, borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10' }}>
          <button onClick={() => setV('stats')} style={seg(view === 'stats')}>Stats Instagram</button>
          <button onClick={() => setV('reels')} style={seg(view === 'reels')}>🏆 Reels</button>
          <button onClick={() => setV('auto')} style={seg(view === 'auto')}>Automatisations</button>
        </div>
        <select value={phone} onChange={e => setPhone(e.target.value)} style={{ ...FIELD, cursor: 'pointer' }}>
          <option value="">Tous les iPhones</option>
          {phones.map(p => <option key={p} value={p} data-no-tr>{p}</option>)}
        </select>
        <select value={mkt} onChange={e => { const v = e.target.value as Market | ''; setMkt(v); lsSet('sf-irt-res-mkt', v) }} style={{ ...FIELD, cursor: 'pointer' }} title="Marché du compte : le sien, sinon celui de son iPhone (choisi dans Téléphones, ou deviné d’après son groupe)">
          <option value="">Tous les marchés</option>
          {MARKETS.map(m => <option key={m.k} value={m.k}>{m.label}</option>)}
        </select>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un compte…" style={{ ...FIELD, width: 220 }} />
        {view === 'auto' && (
          <div style={{ display: 'flex', gap: 3, padding: 3, borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10', marginLeft: 'auto' }}>
            {PERIODS.map(p => <button key={p.k} onClick={() => setP(p.k)} style={seg(period === p.k)}>{p.l}</button>)}
          </div>
        )}
        {view === 'auto' && <button onClick={() => setTick(n => n + 1)} style={{ ...FIELD, cursor: 'pointer' }}>↻ Actualiser</button>}
      </div>

      {view === 'reels' && (
        <IrtReelsBoard loading={loading} igstats={igstats} accounts={accounts.filter(a => match(a.name, a.phone, a.market))} busy={statsBusy} error={statsErr}
          onRefresh={onRefreshStats ? async () => { setStatsBusy(true); setStatsErr(null); try { await onRefreshStats(); setStatsErr(lastStatsError) } finally { setStatsBusy(false) } } : undefined} />
      )}
      {view === 'stats' && (
        <IgStatsTable loading={loading} igstats={igstats} accounts={accounts.filter(a => match(a.name, a.phone, a.market))}
          ctaDone={new Set(aggregateResults(entries ?? [], startOfToday()).filter(a => a.by.story.ok > 0).map(a => `${a.device}::${a.name.toLowerCase()}`))}
          sfLast={new Map(aggregateResults(entries ?? []).map(a => [`${a.device}::${a.name.toLowerCase()}`, Math.max(a.by.reel.lastOk ?? 0, a.by.carousel.lastOk ?? 0)] as [string, number]).filter(e => e[1] > 0))}
          sfReels={new Map(aggregateResults(entries ?? [], startOfToday()).map(a => [`${a.device}::${a.name.toLowerCase()}`, a.by.reel.ok + a.by.carousel.ok] as [string, number]))}
          busy={statsBusy} error={statsErr} onRefresh={onRefreshStats ? async () => { setStatsBusy(true); setStatsErr(null); try { await onRefreshStats(); setStatsErr(lastStatsError) } finally { setStatsBusy(false) } } : undefined} />
      )}

      {view === 'auto' && (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(148px, 1fr))', gap: 10, marginBottom: 16 }}>
          <Kpi label="Comptes actifs" value={rows.length} sub="sur la période" />
          {cols.map(k => {
            const ok = tot(k), ko = totErr(k)
            return <Kpi key={k} label={LABEL[k]} value={ok} color={OK} bar={ok + ko ? ok / (ok + ko) : undefined}
              sub={ko > 0 ? <span style={{ color: BAD }}>{ko} raté(s)</span> : ok ? 'aucun raté' : 'rien lancé'} />
          })}
        </div>
        {entries === null ? <div style={{ color: MUTED, fontSize: 13 }}>Chargement…</div>
          : !rows.length ? <div style={{ padding: 22, borderRadius: 14, border: `1px dashed ${FIELD_EDGE}`, color: MUTED, fontSize: 13, textAlign: 'center' }}>Aucun résultat sur cette période. Les résultats s’enregistrent à chaque lancement (Posting, Story CTA, carrousel, setup, warm-up) depuis cette mise à jour.</div>
          : (
            <div style={TABLE_WRAP}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: INK }}>
                <thead>
                  <tr>
                    <th style={{ ...TH, borderTopLeftRadius: 14 }}>Compte</th>
                    {cols.map(k => <th key={k} style={TH}>{LABEL[k]}</th>)}
                    <th style={{ ...TH, textAlign: 'right', borderTopRightRadius: 14 }}>Dernière activité</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(a => {
                    const storyToday = (a.by.story.lastOk ?? 0) >= startOfToday()
                    return (
                      <tr key={a.key} className="pol-row" style={{ borderTop: `1px solid ${EDGE}` }}>
                        <td style={TD}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Avatar name={a.name} />
                            <span style={{ minWidth: 0 }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span data-no-tr style={{ fontWeight: 600 }}>{a.name}</span>
                                {storyToday && <Pill color={OK}>Story aujourd’hui</Pill>}
                              </span>
                              <span data-no-tr style={{ display: 'block', fontSize: 11.5, color: DIM, marginTop: 1 }}>{a.phone}</span>
                            </span>
                          </span>
                        </td>
                        {cols.map(k => <td key={k} style={TD}>{cell(a.by[k])}</td>)}
                        <td style={{ ...TD, color: MUTED, textAlign: 'right' }}>{ago(new Date(a.last).toISOString())}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        <div style={{ marginTop: 10, fontSize: 12, color: DIM }}>✓ = réussi · ✗ = raté (survole pour la raison) · <span style={{ color: GOLD }}>partagé avec toute l’agence</span></div>
      </>)}
    </div>
  )
}

/** Stats Instagram du jour (HikerAPI) de tous les comptes iRemoTech : Reels > 5 000 vues en 48 h EN HAUT et surlignés. */
type StatFilter = 'nocta' | 'cta' | 'nolink' | 'noreel' | 'reel' | 'viral' | 'stale' | 'flag' | 'new' | 'new1' | 'idle'
type StatSort = 'viral' | 'views24' | 'followers' | 'reels24' | 'phone' | 'name' | 'last'
const FILTERS: { k: StatFilter; l: string }[] = [
  { k: 'nocta', l: 'Story CTA pas faite' }, { k: 'cta', l: 'Story CTA faite' }, { k: 'nolink', l: 'Story sans lien' }, { k: 'new1', l: 'Nouveaux (< 1 j)' }, { k: 'new', l: 'Nouveaux (< 3 j)' },
  { k: 'noreel', l: '0 Reel aujourd’hui' }, { k: 'idle', l: 'Pas de post depuis 48 h' }, { k: 'reel', l: 'Reels postés aujourd’hui' },
  { k: 'viral', l: '≥ 5 000 vues (48 h)' }, { k: 'flag', l: 'À surveiller (flag possible)' }, { k: 'stale', l: 'Pas relus / introuvables' },
]
const SORTS: { k: StatSort; l: string }[] = [
  { k: 'viral', l: 'Tri : 🚀 viraux d’abord' }, { k: 'views24', l: 'Tri : vues 24 h' }, { k: 'followers', l: 'Tri : abonnés' },
  { k: 'reels24', l: 'Tri : Reels 24 h' }, { k: 'last', l: 'Tri : dernier post (le plus ancien d’abord)' }, { k: 'phone', l: 'Tri : iPhone' }, { k: 'name', l: 'Tri : compte' },
]
function lsGet<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d } catch { return d } }
function lsSet(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* noop */ } }

function IgStatsTable({ igstats, accounts, busy, error, onRefresh, ctaDone, sfReels, sfLast, loading }: { loading?: boolean; igstats: Record<string, IgStat>; accounts: Acc[]; busy: boolean; error?: string | null; onRefresh?: () => void; ctaDone?: Set<string>; sfReels?: Map<string, number>; sfLast?: Map<string, number> }) {
  const [filters, setFilters] = useState<StatFilter[]>(() => lsGet('sf-irt-stat-filters', []))
  const [sort, setSort] = useState<StatSort>(() => lsGet('sf-irt-stat-sort', 'viral'))
  const toggle = (k: StatFilter) => setFilters(f => { const n = f.includes(k) ? f.filter(x => x !== k) : [...f, k]; lsSet('sf-irt-stat-filters', n); return n })
  // CTA faite = Story avec lien vue par HikerAPI OU Story CTA publiée par ScaleFlow AUJOURD'HUI (remis à zéro à minuit)
  const all = accounts.map(a => {
    const s = igstats[a.name.replace(/^@/, '').toLowerCase()] as IgStat | undefined
    const k = `${a.device}::${a.name.toLowerCase()}`
    const cta = !!s?.storyLink || !!ctaDone?.has(k)
    // Reels du jour = le plus grand de HikerAPI (vu sur Instagram) et des publications réussies par ScaleFlow aujourd'hui
    const reels = Math.max(s?.reels24 ?? 0, sfReels?.get(k) ?? 0)
    // compte NOUVEAU (< 3 j) : une portée faible est normale (pas encore dans l'algo) → jamais « à surveiller » pour ça
    const h0 = accountHealth(s)
    const health = a.isNew && (h0 === 'low' || h0 === 'drop') ? 'ok' : h0
    // dernier post = Reel le plus récent vu sur Instagram (HikerAPI) ou publication réussie par ScaleFlow
    const last = Math.max(s?.recent?.[0]?.at ?? 0, sfLast?.get(k) ?? 0) || null
    return { ...a, s, cta, reels, health, last }
  })
  const pass = (r: typeof all[number], k: StatFilter) =>
    k === 'nocta' ? !r.cta : k === 'cta' ? r.cta : k === 'nolink' ? !!r.s?.story && !r.s.storyLink : k === 'new1' ? !!r.fresh : k === 'new' ? !!r.isNew : k === 'idle' ? !!r.s && !r.s.missing && (!r.last || Date.now() - r.last > 48 * 3600_000) : k === 'noreel' ? !r.s?.missing && !r.reels : k === 'reel' ? r.reels > 0
      : k === 'viral' ? liveViral(r.s).length > 0 : k === 'flag' ? ['banned', 'private', 'drop', 'low'].includes(r.health) : !r.s || !!r.s.missing
  const cmp = (x: typeof all[number], y: typeof all[number]) =>
    sort === 'views24' ? (y.s?.views24 ?? -1) - (x.s?.views24 ?? -1)
      : sort === 'followers' ? (y.s?.followers ?? -1) - (x.s?.followers ?? -1)
      : sort === 'reels24' ? y.reels - x.reels
      : sort === 'last' ? (x.last ?? 0) - (y.last ?? 0)
      : sort === 'name' ? x.name.localeCompare(y.name, 'fr')
      : sort === 'phone' ? x.phone.localeCompare(y.phone, 'fr', { numeric: true }) || x.name.localeCompare(y.name, 'fr')
      : (liveViral(y.s)[0]?.views ?? 0) - (liveViral(x.s)[0]?.views ?? 0) || (y.s?.views24 ?? 0) - (x.s?.views24 ?? 0) || x.phone.localeCompare(y.phone, 'fr', { numeric: true })
  const rows = all.filter(r => filters.every(k => pass(r, k))).sort(cmp)
  const count = (k: StatFilter) => all.filter(r => pass(r, k)).length
  const last = Object.values(igstats).reduce((m, s) => Math.max(m, Date.parse(s.at) || 0), 0)
  // chiffres-clés (sur les comptes affichés : iPhone / recherche)
  const read = all.filter(r => r.s && !r.s.missing)
  const sum = (f: (r: typeof all[number]) => number) => read.reduce((n, r) => n + f(r), 0)
  const ctaN = all.filter(r => r.cta).length
  const SHORT: Record<string, string> = { banned: 'Introuvable', private: 'Privé', drop: 'Portée ↓', low: 'Faible', ok: 'OK', unknown: '—' }
  const HCOL: Record<string, string> = { banned: BAD, private: '#FB923C', drop: '#FB923C', low: GOLD, ok: OK, unknown: DIM }
  return (
    <div>
      {/* chiffres-clés — les cartes colorées servent aussi de filtre */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(148px, 1fr))', gap: 10, marginBottom: 16 }}>
        <Kpi label="Comptes suivis" value={all.length} sub={`${read.length} avec des stats`} />
        <Kpi label="Abonnés (total)" value={fmt(sum(r => r.s?.followers ?? 0))} />
        <Kpi label="Reels publiés (24 h)" value={all.reduce((n, r) => n + r.reels, 0)} color={OK} sub={`${count('noreel')} compte(s) sans Reel`} on={filters.includes('noreel')} onClick={() => toggle('noreel')} />
        <Kpi label="Vues (Reels 24 h)" value={fmt(sum(r => r.s?.views24 ?? 0))} />
        <Kpi label="Story CTA faites" value={<>{ctaN}<span style={{ fontSize: 15, color: DIM, fontWeight: 500 }}> / {all.length}</span></>} color={ctaN === all.length && all.length ? OK : GOLD} bar={all.length ? ctaN / all.length : 0} sub={all.length - ctaN ? `${all.length - ctaN} à faire` : 'toutes faites'} on={filters.includes('nocta')} onClick={() => toggle('nocta')} />
        <Kpi label="🚀 Viraux (48 h)" value={count('viral')} color="#F472B6" sub="Reel ≥ 5 000 vues" on={filters.includes('viral')} onClick={() => toggle('viral')} />
        <Kpi label="À surveiller" value={count('flag')} color={count('flag') ? '#FB923C' : OK} sub="flag possible" on={filters.includes('flag')} onClick={() => toggle('flag')} />
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 12px' }}>
        {FILTERS.map(f => {
          const on = filters.includes(f.k), n = count(f.k)
          return (
            <button key={f.k} onClick={() => toggle(f.k)} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 30, padding: '0 6px 0 11px', borderRadius: 99, cursor: 'pointer', fontSize: 12.5, fontWeight: on ? 600 : 500, opacity: n || on ? 1 : 0.5, background: on ? 'rgba(233,196,106,0.14)' : FIELD_BG, color: on ? GOLD : '#B4B4BD', border: `1px solid ${on ? 'rgba(233,196,106,0.5)' : FIELD_EDGE}` }}>
              {f.l}<span style={{ minWidth: 20, height: 20, padding: '0 6px', borderRadius: 99, display: 'inline-grid', placeItems: 'center', fontSize: 11, fontWeight: 700, background: on ? 'rgba(233,196,106,0.22)' : 'rgba(255,255,255,0.07)', color: on ? GOLD : MUTED, fontVariantNumeric: 'tabular-nums' }}>{n}</span>
            </button>
          )
        })}
        {filters.length > 0 && <button onClick={() => { setFilters([]); lsSet('sf-irt-stat-filters', []) }} style={{ height: 30, padding: '0 10px', borderRadius: 99, cursor: 'pointer', fontSize: 12.5, background: 'transparent', color: MUTED, border: 'none' }}>✕ Effacer les filtres</button>}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 10px' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: INK }}>{rows.length}/{all.length} compte(s)</span>
        <span style={{ fontSize: 12, color: DIM }}>{last ? `relues ${ago(new Date(last).toISOString())} · automatiquement chaque jour et à chaque détection des comptes` : 'pas encore relues'}</span>
        <select value={sort} onChange={e => { const v = e.target.value as StatSort; setSort(v); lsSet('sf-irt-stat-sort', v) }} style={{ ...FIELD, height: 30, marginLeft: 'auto', cursor: 'pointer', fontSize: 12.5 }}>
          {SORTS.map(o => <option key={o.k} value={o.k}>{o.l}</option>)}
        </select>
        {onRefresh && <button onClick={onRefresh} disabled={busy} style={{ ...FIELD, height: 30, fontSize: 12.5, cursor: busy ? 'default' : 'pointer' }}>{busy ? 'Lecture…' : '↻ Relire les stats maintenant'}</button>}
      </div>
      {error && <div style={{ margin: '0 0 10px', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.06)', color: BAD, fontSize: 12.5 }}>⚠ Stats non relues : <span data-no-tr>{error}</span>{/HIKERAPI_KEY/.test(error) ? ' — ajoute la clé HikerAPI (HIKERAPI_KEY) dans les variables d’environnement Vercel, puis redéploie.' : ''}</div>}
      {!rows.length ? <div style={{ padding: 22, borderRadius: 14, border: `1px dashed ${FIELD_EDGE}`, color: MUTED, fontSize: 13, textAlign: 'center' }}>{all.length ? 'Aucun compte ne correspond à ces filtres.' : loading ? 'Chargement…' : 'Aucun compte iRemoTech détecté.'}</div> : (
        <div style={TABLE_WRAP}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: INK }}>
            <thead><tr>
              <th style={{ ...TH, borderTopLeftRadius: 14 }}>Compte</th>
              <th style={TH} title="Indicatif : Instagram ne publie pas l’état « flag » d’un compte. Introuvable = suspendu / banni / renommé ; portée en chute = derniers Reels à moins d’un quart des précédents.">État</th>
              <th style={{ ...TH, ...NUM }}>Abonnés</th>
              <th style={{ ...TH, ...NUM }} title="Abonnements">Abonn.</th>
              <th style={{ ...TH, ...NUM }} title="Reels publiés ces 24 h">Reels</th>
              <th style={{ ...TH, ...NUM }} title="Vues des Reels publiés ces 24 h">Vues</th>
              <th style={TH}>CTA</th>
              <th style={TH} title="Reel de plus de 5 000 vues publié ces 48 h">🚀 48 h</th>
              <th style={TH} title="Dernier Reel vu sur Instagram ou publié par ScaleFlow">Dernier post</th>
              <th style={{ ...TH, textAlign: 'right', borderTopRightRadius: 14 }} title="Dernière lecture des stats">Relu</th>
            </tr></thead>
            <tbody>
              {rows.map(r => {
                const s = r.s, hot = liveViral(s), v = hot[0]
                const lastCol = !r.last ? DIM : Date.now() - r.last > 48 * 3600_000 ? BAD : Date.now() - r.last > 24 * 3600_000 ? GOLD : OK
                return (
                  <tr key={r.device + r.name} className="pol-row" style={{ borderTop: `1px solid ${EDGE}`, background: v ? 'rgba(244,114,182,0.06)' : r.fresh ? 'rgba(74,222,128,0.05)' : r.isNew ? 'rgba(96,165,250,0.05)' : undefined, boxShadow: v ? 'inset 3px 0 0 #F472B6' : r.fresh ? 'inset 3px 0 0 #4ADE80' : r.isNew ? 'inset 3px 0 0 #60A5FA' : undefined }}>
                    <td style={TD}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Avatar name={r.name} />
                        <span style={{ minWidth: 0 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <a data-no-tr href={`https://www.instagram.com/${r.name.replace(/^@/, '')}/`} target="_blank" rel="noreferrer" style={{ color: INK, fontWeight: 600, textDecoration: 'none' }}>{r.name}</a>
                            {r.isNew && <span title={r.fresh ? 'Compte ajouté il y a moins de 24 h : portée faible normale' : 'Compte de moins de 3 jours : portée faible normale'} style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.04em', padding: '1px 6px', borderRadius: 5, ...(r.fresh ? { color: '#4ADE80', background: 'rgba(74,222,128,0.16)' } : { color: '#93C5FD', background: 'rgba(96,165,250,0.16)' }) }}>{r.fresh ? 'NEW < 1 j' : 'NEW < 3 j'}</span>}
                          </span>
                          <span style={{ display: 'block', fontSize: 11.5, color: DIM, marginTop: 1 }}>{r.market ? <span title={MARKETS.find(m => m.k === r.market)?.label}>{MARKETS.find(m => m.k === r.market)?.label.split(' ')[0]} </span> : null}<span data-no-tr>{r.phone}</span>{r.days != null ? <> · {r.exact ? '' : '≥ '}{r.days} j</> : null}</span>
                        </span>
                      </span>
                    </td>
                    <td style={TD}>{r.health === 'unknown' ? <span style={{ color: DIM }}>—</span> : (() => { const fresh = r.isNew && r.health === 'ok' && !!s && !s.missing, c = fresh ? (r.fresh ? '#4ADE80' : '#60A5FA') : HCOL[r.health]
                      return <Pill color={c} title={fresh ? (r.fresh ? 'Compte ajouté il y a moins de 24 h : portée faible normale' : 'Compte de moins de 3 jours : portée faible normale') : HEALTH_LABEL[r.health]}><Dot color={c} />{fresh ? (r.fresh ? 'Nouveau < 1 j' : 'Nouveau < 3 j') : SHORT[r.health]}</Pill> })()}</td>
                    <td style={{ ...TD, ...NUM, fontWeight: 600 }}>{fmt(s?.followers)}</td>
                    <td style={{ ...TD, ...NUM, color: MUTED }}>{fmt(s?.following)}</td>
                    <td style={{ ...TD, ...NUM }}><b style={{ color: r.reels ? OK : DIM }}>{r.reels}</b></td>
                    <td style={{ ...TD, ...NUM }}>{s && !s.missing ? fmt(s.views24) : '—'}</td>
                    <td style={TD}>{s?.storyLink ? <Pill color={OK} title="Story avec sticker lien en ligne">🔗 en ligne</Pill> : r.cta ? <Pill color={OK} title="Story CTA publiée par ScaleFlow aujourd’hui">✓ ScaleFlow</Pill> : s?.story ? <Pill color={GOLD} title="Une Story est en ligne, sans sticker lien">📷 sans lien</Pill> : s ? <Pill color={BAD}>✗ pas faite</Pill> : <span style={{ color: DIM }}>—</span>}</td>
                    <td style={TD}>{v ? <a href={`https://www.instagram.com/reel/${v.code}/`} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}><Pill color="#F472B6">🚀 {fmt(v.views)}{hot.length > 1 ? ` (+${hot.length - 1})` : ''}</Pill></a> : <span style={{ color: DIM }}>—</span>}</td>
                    <td title={r.last ? new Date(r.last).toLocaleString() : undefined} style={{ ...TD, color: lastCol }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{r.last && <Dot color={lastCol} />}{r.last ? ago(new Date(r.last).toISOString()).replace(/^il y a /, '') : s ? 'aucun' : '—'}</span></td>
                    <td style={{ ...TD, color: DIM, textAlign: 'right' }}>{s ? ago(s.at).replace(/^il y a /, '') : 'jamais'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ marginTop: 10, fontSize: 12, color: DIM }}>Clique un compte pour ouvrir son profil Instagram · survole une colonne pour son explication · <span style={{ color: GOLD }}>partagé avec toute l’agence</span></div>
    </div>
  )
}
