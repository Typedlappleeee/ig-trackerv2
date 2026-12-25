// iRemoTech › Résultats : trois vues — « Comptes » (suivi des comptes pour les managers, components/IrtCrm.tsx),
// « Reels » (Reels récents, winners, rapport par marché, IrtReelsBoard.tsx) et « Automatisations » (ce qui a réussi ou raté,
// compte par compte, sur la période choisie ; données `post_runs`, irtResults.ts). Les filtres du haut (iPhone, marché,
// recherche) valent pour les trois.
import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useIrtVisible } from '@/lib/irtVisible'
import { aggregateResults, loadIrtResults, startOfToday, IRT_ACTIONS, type IrtAction, type IrtResultEntry, type ActionStat } from '@/lib/irtResults'
import { ago } from '@/lib/irtAccounts'
import { lastStatsError, statsApi, setStatsApi, hikerDown, type IgStat, type StatsApi } from '@/lib/irtStats'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import IrtReelsBoard from '@/components/IrtReelsBoard'
import IrtDayReport from '@/components/IrtDayReport'
import type { WinnerState } from '@/lib/irtWinnerRepost'
import { pullWinners, saveWinners, harvestWinners, type WinArchive } from '@/lib/irtWinners'
import { setHidden, hiddenCodes, mergeHidden, sameHidden, type HiddenReels } from '@/lib/irtHiddenReels'
import { cachedHidden, pullHidden, saveHidden } from '@/lib/irtHiddenReelsStore'
import { toast } from '@/lib/ui'
import IrtCrm, { type StatusRun } from '@/components/IrtCrm'

const GOLD = '#E9C46A', INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', OK = '#4ADE80', BAD = '#F87171'
const EDGE = 'rgba(255,255,255,0.07)', FIELD_BG = '#161618', FIELD_EDGE = 'rgba(255,255,255,0.09)'
const LABEL: Record<IrtAction, string> = { reel: '🎬 Reels', story: '🔗 Story CTA', carousel: '🖼 Carrousels', setup: '🪪 Setup', warmup: '🔥 Warm-up' }
const PERIODS: { k: string; l: string; ms: number }[] = [
  { k: '1', l: 'Aujourd’hui', ms: 0 }, { k: '7', l: '7 jours', ms: 7 * 864e5 }, { k: '30', l: '30 jours', ms: 30 * 864e5 }, { k: '90', l: '90 jours', ms: 90 * 864e5 },
]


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
const TABLE_WRAP: CSSProperties = { borderRadius: 14, border: `1px solid ${EDGE}`, background: '#0E0E10' }
const FIELD: CSSProperties = { height: 34, padding: '0 11px', borderRadius: 9, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 13 }
type Acc = { name: string; device: string; phone: string; group?: string | null; days?: number | null; exact?: boolean; isNew?: boolean; fresh?: boolean; market?: Market | null }   // fresh = ajouté il y a moins de 24 h ; market = marché du compte (le sien, sinon celui de son iPhone)

export default function IrtResults({ scope, igstats = {}, accounts = [], onRefreshStats, hideDevices, loading = false, reading = null, entries90, byName, onLaunch, onLink, onStatus, statusRun, onTrial, reposting, repostOf, onStopRepost, lastStory, canHideReels = false }: {
  canHideReels?: boolean                // admins ScaleFlow (super-admins) : cacher un Reel de la vue Reels (pour toute l'équipe) et le remettre
  lastStory?: Record<string, number>   // Story CTA notées dans les réglages d'équipe (bilan du posting)
  reposting?: Record<string, { n: number; done: boolean }>   // winners repostés chaque jour, par code du Reel
  repostOf?: (user: string) => WinnerState | undefined
  onStopRepost?: (user: string) => void
  onTrial?: (r: { code: string; username: string; device: string; views: number; market: Market | null }) => void   // relancer un Reel gagnant en Reels d'essai
  onLink?: (device: string, name: string, url: string) => void   // lien CTA d'un compte modifié depuis sa fiche
  onStatus?: (accs: { device: string; name: string }[]) => void   // lire le statut Instagram maintenant
  statusRun?: StatusRun
  entries90?: IrtResultEntry[]   // résultats des 90 derniers jours (déjà chargés par la page) : suivi des comptes
  byName?: string | null        // qui écrit les notes du suivi
  onLaunch?: (kind: 'reel' | 'story' | 'warmup' | 'pro' | 'link', accs: { device: string; name: string }[]) => void
  loading?: boolean             // iPhones pas encore chargés : « Chargement… » au lieu de « Aucun compte détecté »
  scope: { userId: string; orgId: string | null }
  hideDevices?: Set<string>     // iPhones jailbreak : jamais affichés dans les résultats ni les stats
  igstats?: Record<string, IgStat>
  accounts?: Acc[]
  onRefreshStats?: (only?: string[], api?: StatsApi) => Promise<number>
  reading?: { done: number; total: number } | null   // relecture des stats Instagram en cours (automatique ou demandée)
}) {
  const [statsBusy, setStatsBusy] = useState(false)
  const [api, setApiState] = useState<StatsApi>(() => statsApi())
  const setApi = (v: StatsApi) => { setApiState(v); setStatsApi(v) }
  const [statsErr, setStatsErr] = useState<string | null>(null)
  // HikerAPI à sec (constaté par ce navigateur) : dit à côté du menu des API ; relu quand une lecture avance ou finit
  const hikerOff = useMemo(() => hikerDown(), [reading, igstats, statsBusy])   // eslint-disable-line react-hooks/exhaustive-deps
  // winners des 30 derniers jours : historique partagé, complété par les winners des stats à chaque chargement
  // (écrit seulement s'il y a un nouveau winner ou des vues en hausse ; pas d'écriture si l'historique n'a pas pu être lu)
  const [wins, setWins] = useState<WinArchive>({})
  const [winsPulled, setWinsPulled] = useState(false)
  const winsRef = useRef<WinArchive>({})
  useEffect(() => {
    let alive = true
    setWinsPulled(false)
    void pullWinners(scope).then(w => { if (!alive) return; winsRef.current = w ?? {}; setWins(winsRef.current); setWinsPulled(w != null) }, () => undefined)
    return () => { alive = false }
  }, [scope.orgId, scope.userId])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (loading || !winsPulled) return
    const { next, changed } = harvestWinners(igstats, winsRef.current)
    winsRef.current = next
    setWins(next)
    if (changed) void saveWinners(scope, next).then(w => { winsRef.current = w; setWins(w) }, () => undefined)
  }, [igstats, loading, winsPulled])   // eslint-disable-line react-hooks/exhaustive-deps
  // Reels cachés de la vue Reels (liste de l'espace, irtHiddenReels.ts) : lus pour tout le monde, modifiés par les admins ScaleFlow
  const [hidden, setHiddenList] = useState<HiddenReels>(() => cachedHidden(scope))
  const hiddenRef = useRef<HiddenReels>(hidden)
  const putHidden = (h: HiddenReels) => { if (sameHidden(h, hiddenRef.current)) return; hiddenRef.current = h; setHiddenList(h) }
  useEffect(() => {
    let alive = true
    putHidden(cachedHidden(scope))
    void pullHidden(scope).then(h => { if (alive && h) putHidden(h) }, () => undefined)
    return () => { alive = false }
  }, [scope.orgId, scope.userId])   // eslint-disable-line react-hooks/exhaustive-deps
  const hiddenSet = useMemo(() => hiddenCodes(hidden), [hidden])
  const hideReel = (code: string, on: boolean) => {
    const next = setHidden(hiddenRef.current, code, on)
    if (next === hiddenRef.current) return
    putHidden(next)
    toast(on ? 'Reel caché pour toute l’équipe' : 'Reel réaffiché pour toute l’équipe', 'ok')
    void saveHidden(scope, next).then(saved => {
      if (!saved) { toast('Pas enregistré pour l’équipe (connexion ?) : le changement n’est gardé que sur ce navigateur', 'bad'); return }
      putHidden(mergeHidden(saved, hiddenRef.current))   // un autre Reel caché pendant l'enregistrement est gardé
    })
  }
  const [view, setView] = useState<'crm' | 'day' | 'reels' | 'auto'>(() => { const v = lsGet<string>('sf-irt-res-view', 'crm'); return v === 'reels' || v === 'auto' || v === 'day' ? v : 'crm' })
  const [period, setPeriod] = useState(() => { try { return localStorage.getItem('sf-irt-res-period') ?? '7' } catch { return '7' } })
  const [phone, setPhone] = useState('')
  const [mkt, setMkt] = useState<Market | ''>(() => lsGet<Market | ''>('sf-irt-res-mkt', ''))
  const mktByKey = useMemo(() => new Map(accounts.map(a => [`${a.device}::${a.name.toLowerCase()}`, a.market ?? null] as const)), [accounts])
  // groupe d'iPhones (ex. une modèle : 2 modèles sur le même marché se filtrent séparément)
  const [grp, setGrp] = useState(() => lsGet<string>('sf-irt-res-grp', ''))
  const grpByPhone = useMemo(() => new Map(accounts.map(a => [a.phone, a.group ?? ''] as const)), [accounts])
  const groupList = useMemo(() => [...new Set(accounts.map(a => a.group).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })), [accounts])
  const grpOn = grp && (grp === '∅' || groupList.includes(grp)) ? grp : ''
  const [q, setQ] = useState('')
  const [entries, setEntries] = useState<IrtResultEntry[] | null>(null)
  const [tick, setTick] = useState(0)
  const shown = useIrtVisible()
  const shownRef = useRef(shown); shownRef.current = shown
  const since = period === '1' ? startOfToday() : Date.now() - (PERIODS.find(p => p.k === period)?.ms ?? 7 * 864e5)
  useEffect(() => {
    let alive = true
    void loadIrtResults(scope, since).then(e => { if (alive) setEntries(hideDevices?.size ? e.filter(x => !hideDevices.has(x.device)) : e) }, () => { if (alive) setEntries([]) })
    // relu toutes les 60 s (lancements en cours), pas quand iRemoTech est caché derrière un autre espace
    const t = setInterval(() => { if (shownRef.current && document.visibilityState === 'visible') setTick(n => n + 1) }, 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [scope.orgId, scope.userId, period, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => aggregateResults(entries ?? [], since), [entries]) // eslint-disable-line react-hooks/exhaustive-deps
  const phones = useMemo(() => [...new Set([...all.map(a => a.phone), ...accounts.map(a => a.phone)])].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })), [all, accounts])
  const match = (name: string, ph: string, market?: Market | null) => (!phone || ph === phone) && (!mkt || market === mkt)
    && (!grpOn || (grpOn === '∅' ? !grpByPhone.get(ph) : grpByPhone.get(ph) === grpOn)) && (!q.trim() || name.toLowerCase().includes(q.trim().toLowerCase()))
  const rows = all.filter(a => match(a.name, a.phone, mktByKey.get(`${a.device}::${a.name.toLowerCase()}`)))
  const used = IRT_ACTIONS.filter(k => all.some(a => a.by[k].ok + a.by[k].err > 0))
  const cols = used.length ? used : (['reel', 'story'] as IrtAction[])
  const tot = (k: IrtAction) => rows.reduce((n, a) => n + a.by[k].ok, 0)
  const totErr = (k: IrtAction) => rows.reduce((n, a) => n + a.by[k].err, 0)
  const setP = (k: string) => { setPeriod(k); try { localStorage.setItem('sf-irt-res-period', k) } catch { /* noop */ } }
  const setV = (v: 'crm' | 'day' | 'reels' | 'auto') => { setView(v); lsSet('sf-irt-res-view', v) }
  // « Relire les stats » : avec Trendlytic (test, lent et payant au compte), seulement les comptes affichés par les
  // filtres (iPhone, marché, recherche), et confirmation au-delà de 10 comptes
  const refresh = onRefreshStats ? async () => {
    const shown = accounts.filter(a => match(a.name, a.phone, a.market)).map(a => a.name)
    if (api === 'trendlytic') {
      if (!shown.length) return
      const mins = Math.max(1, Math.ceil(shown.length / 2))
      if (shown.length > 10 && !window.confirm(`Relire ${shown.length} comptes avec Trendlytic ? Environ ${shown.length * 2} jetons et ${mins} min (≈ 1 min pour 2 comptes). Astuce : filtre un iPhone ou cherche un compte pour en tester quelques-uns.`)) return
    }
    setStatsBusy(true); setStatsErr(null)
    try { await onRefreshStats(api === 'trendlytic' ? shown : undefined, api); setStatsErr(lastStatsError) } finally { setStatsBusy(false) }
  } : undefined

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
          <button onClick={() => setV('crm')} style={seg(view === 'crm')}>👥 Comptes</button>
          <button onClick={() => setV('day')} style={seg(view === 'day')} title="Combien de Reels et de Story CTA ont été publiés, par groupe">📊 Bilan</button>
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
        {groupList.length > 0 && (
          <select value={grpOn} onChange={e => { setGrp(e.target.value); lsSet('sf-irt-res-grp', e.target.value) }} style={{ ...FIELD, cursor: 'pointer' }} title="Groupe d’iPhones choisi dans Téléphones (ex. une modèle)">
            <option value="">Tous les groupes</option>
            {groupList.map(g => <option key={g} value={g} data-no-tr>{`📁 ${g}`}</option>)}
            <option value="∅">Sans groupe</option>
          </select>
        )}
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un compte…" style={{ ...FIELD, width: 220 }} />
        {view !== 'auto' && view !== 'day' && onRefreshStats && (
          <select value={api} onChange={e => setApi(e.target.value as StatsApi)} aria-label="API des stats"
            title="API utilisée par « Relire les stats » sur ce PC. Trendlytic (test) : environ 1 min pour 2 comptes, 2 jetons par compte, seulement les comptes affichés par les filtres. Les lectures automatiques partent sur HikerAPI et passent par Trendlytic s’il n’a plus de crédit."
            style={{ ...FIELD, cursor: 'pointer', ...(api === 'trendlytic' ? { borderColor: 'rgba(251,191,36,0.5)', color: '#FBBF24' } : {}) }}>
            <option value="hiker">Stats : HikerAPI</option>
            <option value="trendlytic">Stats : Trendlytic (test)</option>
          </select>
        )}
        {view !== 'auto' && view !== 'day' && onRefreshStats && hikerOff && (
          <span title="HikerAPI refuse les lectures (solde épuisé ou clé refusée). ScaleFlow lit les stats par Trendlytic à la place : environ 1 min pour 2 comptes, 2 jetons par compte. HikerAPI est redemandé toutes les 3 h : dès qu’il a du crédit, il reprend."
            style={{ fontSize: 12.5, color: '#FBBF24', cursor: 'help' }}>⚠ HikerAPI n’a plus de crédit : les stats passent par Trendlytic (plus lent)</span>
        )}
        {view === 'auto' && (
          <div style={{ display: 'flex', gap: 3, padding: 3, borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10', marginLeft: 'auto' }}>
            {PERIODS.map(p => <button key={p.k} onClick={() => setP(p.k)} style={seg(period === p.k)}>{p.l}</button>)}
          </div>
        )}
        {view === 'auto' && <button onClick={() => setTick(n => n + 1)} style={{ ...FIELD, cursor: 'pointer' }}>↻ Actualiser</button>}
      </div>

      {view === 'day' && (
        <IrtDayReport scope={scope} loading={loading} reading={reading} igstats={igstats} accounts={accounts.filter(a => match(a.name, a.phone, a.market))} entries={entries90 ?? entries} lastStory={lastStory} onLaunch={onLaunch} />
      )}
      {view === 'reels' && (
        <IrtReelsBoard hidden={hiddenSet} onHide={canHideReels ? hideReel : undefined} onTrial={onTrial} reposting={reposting} loading={loading} reading={reading} igstats={igstats} wins={wins} accounts={accounts.filter(a => match(a.name, a.phone, a.market))} busy={statsBusy} error={statsErr}
          onRefresh={refresh} />
      )}
      {view === 'crm' && (
        <IrtCrm scope={scope} loading={loading} reading={reading} igstats={igstats} accounts={accounts.filter(a => match(a.name, a.phone, a.market))} entries={entries90 ?? entries} byName={byName} onLaunch={onLaunch} onLink={onLink} onStatus={onStatus} statusRun={statusRun} repostOf={repostOf} onStopRepost={onStopRepost} busy={statsBusy} error={statsErr}
          onRefresh={refresh} />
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

function lsGet<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d } catch { return d } }
function lsSet(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* noop */ } }
