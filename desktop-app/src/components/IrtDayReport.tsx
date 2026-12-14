// iRemoTech › BILAN DU POSTING (demande du propriétaire, 14/12/2026 : « flemme de vérifier à chaque fois que ça a bien
// posté x Reels… afficher combien de Reels, combien de CTA sur les dernières 24 h »). Pour une période : ce que ScaleFlow
// a publié, ce qu'on retrouve vraiment sur Instagram, les comptes sans rien, par groupe d'iPhones (une modèle), marché
// ou iPhone, et les comptes à rattraper en un clic. `compact` = la carte de l'accueil (24 h, sans réglages).
// Calculs : lib/irtDayReport.ts (pur, testé).
import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useIrtVisible } from '@/lib/irtVisible'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import type { IrtResultEntry } from '@/lib/irtResults'
import type { IgStat } from '@/lib/irtStats'
import { ago } from '@/lib/irtAccounts'
import { cachedNotes, pullNotes, type CrmNotes } from '@/lib/irtCrmNotes'
import { dtf } from '@/lib/intlCache'
import { toast, useNarrow } from '@/lib/ui'
import { buildDayRows, catchUp, dayReportText, groupDay, periodRange, sumDay, verifyDue, DAY_PERIODS, type CatchKey, type DayAccount, type DayGroupBy, type DayPeriod, type DayRow, type DaySum } from '@/lib/irtDayReport'
import { CrmSkeleton, ReadingNote } from '@/components/IrtCrm'

const GOLD = '#E9C46A', INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', OK = '#4ADE80', BAD = '#F87171', WARN = '#FBBF24'
const EDGE = 'rgba(255,255,255,0.07)', FIELD_BG = '#161618', FIELD_EDGE = 'rgba(255,255,255,0.09)'
const BTN: CSSProperties = { height: 32, padding: '0 12px', borderRadius: 9, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 12.5, cursor: 'pointer', whiteSpace: 'nowrap' }
const GOLD_BTN: CSSProperties = { ...BTN, color: GOLD, borderColor: 'rgba(233,196,106,0.45)', background: 'rgba(233,196,106,0.1)', fontWeight: 600 }
const SEL: CSSProperties = { ...BTN, paddingRight: 8 }
const CARD: CSSProperties = { borderRadius: 14, border: `1px solid ${EDGE}`, background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', overflow: 'hidden' }
const TH: CSSProperties = { textAlign: 'left', padding: '9px 10px', fontSize: 11, fontWeight: 600, letterSpacing: '.04em', textTransform: 'uppercase', color: MUTED, borderBottom: `1px solid ${EDGE}`, whiteSpace: 'nowrap' }
const TD: CSSProperties = { padding: '9px 10px', verticalAlign: 'middle', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }
const mLabel = (m: Market | null) => m ? MARKETS.find(x => x.k === m)?.label ?? m.toUpperCase() : 'Sans marché'
function lsGet(k: string, d: string): string { try { return localStorage.getItem(k) ?? d } catch { return d } }
function lsSet(k: string, v: string) { try { localStorage.setItem(k, v) } catch { /* noop */ } }
const hhmm = (t: number) => dtf('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(t)
const since = (t: number | null) => t ? ago(new Date(t).toISOString()) : '—'

export interface DayReportProps {
  scope: { userId: string; orgId: string | null }
  accounts: DayAccount[]
  igstats: Record<string, IgStat>
  entries?: IrtResultEntry[] | null
  /** Story CTA notées dans les réglages d'équipe (« iPhone::@compte » → heure) */
  lastStory?: Record<string, number>
  loading?: boolean
  reading?: { done: number; total: number } | null
  /** relire tout de suite les stats Instagram de ces comptes (noms sans @) */
  onVerify?: (users: string[]) => Promise<number> | void
  /** vérification automatique après chaque posting (réglage de ce navigateur) */
  auto?: { on: boolean; set: (v: boolean) => void }
  onLaunch?: (kind: 'reel' | 'story', accs: { device: string; name: string }[]) => void
  compact?: boolean
  onOpen?: () => void
}

const CATCH: { k: CatchKey; icon: string; label: string; hint: string; color: string; launch?: 'reel' | 'story' }[] = [
  { k: 'noPost', icon: '🎬', label: 'Sans Reel', hint: 'aucun Reel sur la période', color: '#93C5FD', launch: 'reel' },
  { k: 'under', icon: '📉', label: 'Sous l’objectif', hint: 'moins de Reels que l’objectif', color: WARN, launch: 'reel' },
  { k: 'noCta', icon: '🔗', label: 'Sans Story CTA', hint: 'aucune Story avec le lien', color: '#C4B5FD', launch: 'story' },
  { k: 'miss', icon: '👻', label: 'Reel pas vu sur Instagram', hint: 'publié d’après ScaleFlow, absent du profil', color: BAD, launch: 'reel' },
  { k: 'ctaBad', icon: '⚠', label: 'Story à refaire', hint: 'plus en ligne, ou en ligne sans le lien', color: BAD, launch: 'story' },
  { k: 'failed', icon: '✗', label: 'Échec pas rattrapé', hint: 'dernier essai raté', color: BAD },
]

export default function IrtDayReport(p: DayReportProps) {
  const narrow = useNarrow()
  const shown = useIrtVisible()
  const shownRef = useRef(shown); shownRef.current = shown
  const [period, setPeriodState] = useState<DayPeriod>(() => { const v = lsGet('sf-irt-day-period', '24h'); return p.compact ? '24h' : v === 'today' || v === 'yesterday' ? v : '24h' })
  const hasGroups = useMemo(() => p.accounts.some(a => !!a.group), [p.accounts])
  const [byState, setByState] = useState<DayGroupBy | ''>(() => { const v = lsGet('sf-irt-day-by', ''); return v === 'group' || v === 'market' || v === 'phone' ? v : '' })
  const by: DayGroupBy = byState || (hasGroups ? 'group' : 'market')
  const [goal, setGoalState] = useState(() => Math.max(0, Math.min(20, Number(lsGet('sf-irt-day-goal', '0')) || 0)))
  const [open, setOpen] = useState<string | null>(null)
  const [pick, setPick] = useState<CatchKey | null>(null)
  const [busy, setBusy] = useState(false)
  // la fenêtre « dernières 24 h » glisse : recalculée chaque minute, seulement quand la page est à l'écran
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => { if (shownRef.current && document.visibilityState === 'visible') setTick(n => n + 1) }, 60_000)
    return () => clearInterval(t)
  }, [])
  // comptes « En pause » / « À couper » (notes des managers) : on n'attend rien dessus
  const [notes, setNotes] = useState<CrmNotes>(() => cachedNotes(p.scope))
  useEffect(() => {
    let alive = true
    void pullNotes(p.scope).then(n => { if (alive && n) setNotes(n) }, () => undefined)
    return () => { alive = false }
  }, [p.scope.orgId, p.scope.userId]) // eslint-disable-line react-hooks/exhaustive-deps
  const sig = p.accounts.map(a => `${a.device}|${a.name}|${a.group ?? ''}|${a.market ?? ''}|${a.fresh ? 1 : 0}`).join(',')
  const storySig = p.lastStory ? Object.keys(p.lastStory).length + ':' + Math.max(0, ...Object.values(p.lastStory)) : ''
  const { rows, range } = useMemo(() => {
    const now = Date.now(), range = periodRange(period, now)
    const storyAt = new Map(Object.entries(p.lastStory ?? {}).map(([k, at]) => { const i = k.indexOf('::'); return [i < 0 ? k : `${k.slice(0, i)}::${k.slice(i + 2).toLowerCase()}`, at] as [string, number] }))
    const accounts = p.accounts.map(a => { const t = notes[a.name.replace(/^@/, '').toLowerCase()]?.tag; return t === 'pause' || t === 'cut' ? { ...a, parked: true } : a })
    return { range, rows: buildDayRows(accounts, { stats: p.igstats, entries: p.entries ?? [], storyAt, ...range, now }) }
  }, [sig, p.igstats, p.entries, storySig, notes, period, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = useMemo(() => sumDay(rows, goal), [rows, goal])
  const groups = useMemo(() => groupDay(rows, by, goal, mLabel), [rows, by, goal])
  const todo = useMemo(() => catchUp(rows, goal), [rows, goal])
  const waiting = useMemo(() => verifyDue(rows, Date.now() + 3600_000), [rows])
  const lastRead = useMemo(() => Math.max(0, ...rows.map(r => r.readAt ?? 0)) || null, [rows])
  const periodLabel = DAY_PERIODS.find(x => x.k === period)?.label ?? ''

  const setPeriod = (v: DayPeriod) => { setPeriodState(v); lsSet('sf-irt-day-period', v) }
  const setBy = (v: DayGroupBy) => { setByState(v); lsSet('sf-irt-day-by', v); setOpen(null) }
  const setGoal = (v: number) => { setGoalState(v); lsSet('sf-irt-day-goal', String(v)) }
  const verify = async () => {
    if (!p.onVerify || !waiting.length || busy) return
    setBusy(true)
    try { await p.onVerify(waiting) } finally { setBusy(false) }
  }
  const copy = () => {
    const txt = dayReportText(groups, total, { title: `Posting — ${periodLabel.toLowerCase()}`, goal })
    void navigator.clipboard.writeText(txt).then(() => toast('Bilan copié', 'ok'), () => toast('Copie impossible', 'bad'))
  }

  if (p.loading) return <div style={{ marginBottom: 16 }}><CrmSkeleton rows={p.compact ? 3 : 5} label="📊 Bilan du posting — chargement…" /></div>

  const checked = total.seen + total.miss, toCheck = total.reels - total.trials
  const tile = (icon: string, label: string, value: React.ReactNode, sub: React.ReactNode, color = INK, bar?: number) => (
    <div key={label} style={{ minWidth: 0, padding: p.compact ? '10px 12px' : '13px 15px', borderRadius: 12, border: `1px solid ${EDGE}`, background: 'rgba(255,255,255,0.02)' }}>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: MUTED }}>{icon} {label}</div>
      <div style={{ marginTop: 4, fontSize: p.compact ? 22 : 26, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1, color, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {bar != null && <div style={{ marginTop: 7, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}><div style={{ width: `${Math.round(Math.max(0, Math.min(1, bar)) * 100)}%`, height: '100%', borderRadius: 99, background: color }} /></div>}
      <div style={{ marginTop: 5, fontSize: 11.5, color: DIM, whiteSpace: 'normal' }}>{sub}</div>
    </div>
  )
  const dimOf = (n: number) => <span style={{ fontSize: '0.58em', color: DIM, fontWeight: 500 }}> / {n}</span>
  const seenColor = total.miss ? BAD : total.wait ? WARN : checked ? OK : DIM
  const tiles = (
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr 1fr' : 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
      {tile('🎬', 'Reels publiés', total.reels + total.cars,
        <>{total.postErr > 0 ? <span style={{ color: BAD }}>{`${total.postErr} raté(s)`}</span> : 'aucun raté'}{total.trials > 0 && ` · ${total.trials} Reel(s) d’essai`}{total.cars > 0 && ` · ${total.cars} carrousel(s)`}</>, total.reels + total.cars ? OK : DIM)}
      {tile('✅', 'Vus sur Instagram', <>{total.seen}{dimOf(toCheck)}</>,
        toCheck === 0 ? `${total.reelsIg} Reel(s) sur les profils` : <>{total.miss > 0 && <span style={{ color: BAD }}>{`${total.miss} pas vu(s)`}</span>}{total.miss > 0 && total.wait > 0 && ' · '}{total.wait > 0 && <span style={{ color: WARN }}>{`${total.wait} à vérifier`}</span>}{!total.miss && !total.wait && 'tous retrouvés sur les profils'}</>,
        seenColor, toCheck ? total.seen / toCheck : undefined)}
      {tile('👥', goal > 1 ? `Comptes à ${goal} Reels` : 'Comptes avec un Reel', <>{goal > 1 ? total.atGoal : total.withPost}{dimOf(total.n)}</>,
        total.noPost ? <span style={{ color: WARN }}>{`${total.noPost} sans Reel`}</span> : total.n ? 'aucun compte oublié' : 'aucun compte suivi',
        total.n && (goal > 1 ? total.atGoal : total.withPost) === total.n ? OK : GOLD, total.n ? (goal > 1 ? total.atGoal : total.withPost) / total.n : undefined)}
      {tile('🔗', 'Story CTA', <>{total.cta}{dimOf(total.n)}</>,
        <>{range.live ? `${total.ctaLive} en ligne avec le lien` : 'publiées par ScaleFlow'}{total.ctaBad > 0 && <span style={{ color: BAD }}>{` · ${total.ctaBad} à refaire`}</span>}{total.ctaWait > 0 && <span style={{ color: WARN }}>{` · ${total.ctaWait} à vérifier`}</span>}</>,
        total.n && total.cta === total.n ? OK : GOLD, total.n ? total.cta / total.n : undefined)}
    </div>
  )
  const meter = (n: number, of: number, color: string) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={{ minWidth: 44, color: of && n === of ? OK : INK, fontWeight: 600 }}>{n}<span style={{ color: DIM, fontWeight: 400 }}>/{of}</span></span>
      <span style={{ width: 54, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${of ? Math.round(100 * n / of) : 0}%`, height: '100%', background: of && n === of ? OK : color }} /></span>
    </span>
  )
  const seenCell = (s: DaySum) => {
    const of = s.reels - s.trials
    if (!of) return <span style={{ color: DIM }}>{s.reelsIg ? `${s.reelsIg} sur les profils` : '—'}</span>
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
        <span style={{ color: s.miss ? BAD : s.wait ? WARN : OK, fontWeight: 600 }}>{s.seen}<span style={{ color: DIM, fontWeight: 400 }}>/{of}</span></span>
        {s.miss > 0 && <span style={{ fontSize: 11.5, color: BAD }}>{`${s.miss} pas vu(s)`}</span>}
        {s.wait > 0 && <span style={{ fontSize: 11.5, color: WARN }}>{`${s.wait} à vérifier`}</span>}
      </span>
    )
  }
  const storyText = (r: DayRow) => r.story === 'live' ? ['✓ en ligne avec le lien', OK] : r.story === 'nolink' ? ['⚠ en ligne sans le lien', BAD] : r.story === 'gone' ? ['⚠ publiée, plus en ligne', BAD]
    : r.story === 'wait' ? ['publiée, à vérifier', WARN] : r.story === 'past' ? ['✓ publiée', OK] : ['—', DIM]
  const reelText = (r: DayRow): [string, string] => {
    if (!r.reelOk && !r.carOk) return r.reelIg ? [`${r.reelIg} sur le profil`, MUTED] : r.active ? ['aucun', WARN] : ['—', DIM]
    const bits = [`${r.reelOk + r.carOk} publié(s)`]
    if (r.seen) bits.push(`${r.seen} vu(s)`)
    if (r.miss) bits.push(`${r.miss} pas vu(s)`)
    if (r.wait) bits.push(`${r.wait} à vérifier`)
    if (r.trial) bits.push(`${r.trial} d’essai`)
    return [bits.join(' · '), r.miss ? BAD : r.wait ? WARN : OK]
  }
  // comptes d'un groupe (ou d'une raison « à rattraper ») : une ligne courte par compte
  const accountLines = (list: DayRow[]) => (
    <div style={{ borderTop: `1px solid ${EDGE}`, background: 'rgba(0,0,0,0.18)' }}>
      {list.map(r => {
        const [rt, rc] = reelText(r), [st, sc] = storyText(r)
        return (
          <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: narrow ? 6 : 14, flexWrap: 'wrap', padding: '7px 14px 7px 26px', borderTop: `1px solid ${EDGE}`, fontSize: 12.5 }}>
            <span style={{ minWidth: narrow ? '100%' : 210, display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span data-no-tr style={{ fontWeight: 600, color: r.active ? INK : MUTED }}>{r.name}</span>
              <span data-no-tr style={{ fontSize: 11.5, color: DIM }}>{r.phone}</span>
              {!r.active && <span style={{ fontSize: 11, color: DIM }}>{r.fresh ? 'moins de 24 h' : 'en pause'}</span>}
            </span>
            <span style={{ minWidth: narrow ? undefined : 250, color: rc }}>🎬 {rt}</span>
            <span style={{ minWidth: narrow ? undefined : 190, color: sc }}>🔗 {st}</span>
            {r.err && <span data-no-tr title={r.err} style={{ color: BAD, maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>✗ {r.err}</span>}
            <span style={{ marginLeft: 'auto', color: DIM, fontSize: 11.5 }}>{r.lastPost ? `dernier Reel ${since(r.lastPost)}` : ''}</span>
          </div>
        )
      })}
    </div>
  )
  const alertOf = (s: DaySum) => s.miss + s.ctaBad + s.failed
  // une ligne par groupe ; un clic la déplie sur ses comptes (vue complète seulement)
  const groupLine = (g: { key: string; label: string; rows: DayRow[]; sum: DaySum }) => {
    const s = g.sum, isOpen = open === g.key, done = goal > 1 ? s.atGoal : s.withPost
    if (narrow || p.compact) return (
      <div key={g.key}>
        <div role="button" className="pol-row" onClick={() => p.compact ? p.onOpen?.() : setOpen(isOpen ? null : g.key)} style={{ padding: '10px 14px', borderTop: `1px solid ${EDGE}`, cursor: 'pointer' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span data-no-tr={by !== 'market' ? true : undefined} style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>{g.label}</span>
            <span style={{ fontSize: 12, color: DIM }}>{`${s.n} compte(s)`}</span>
            {alertOf(s) > 0 && <span style={{ fontSize: 11.5, fontWeight: 700, color: BAD }}>{`⚠ ${alertOf(s)}`}</span>}
            <span style={{ marginLeft: 'auto', color: DIM }}>{p.compact ? '›' : isOpen ? '▾' : '▸'}</span>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 6, fontSize: 12.5, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ color: s.reels + s.cars ? OK : DIM }}>{`🎬 ${s.reels + s.cars} Reel(s)`}</span>
            <span style={{ color: done === s.n && s.n ? OK : WARN }}>{`👥 ${done}/${s.n} comptes`}</span>
            <span style={{ color: s.cta === s.n && s.n ? OK : WARN }}>{`🔗 ${s.cta}/${s.n} Story CTA`}</span>
            {s.miss > 0 && <span style={{ color: BAD }}>{`👻 ${s.miss} pas vu(s)`}</span>}
            {s.wait > 0 && <span style={{ color: WARN }}>{`${s.wait} à vérifier`}</span>}
            {s.postErr + s.storyErr > 0 && <span style={{ color: BAD }}>{`✗ ${s.postErr + s.storyErr} raté(s)`}</span>}
          </div>
        </div>
        {isOpen && !p.compact && accountLines(g.rows)}
      </div>
    )
    return (
      <React.Fragment key={g.key}>
        <tr role="button" className="pol-row" onClick={() => setOpen(isOpen ? null : g.key)} style={{ borderTop: `1px solid ${EDGE}`, cursor: 'pointer' }}>
          <td style={TD}><span style={{ color: DIM, marginRight: 8 }}>{isOpen ? '▾' : '▸'}</span><span data-no-tr={by !== 'market' ? true : undefined} style={{ fontWeight: 700, color: INK }}>{g.label}</span>{s.off > 0 && <span title="Comptes de moins de 24 h ou en pause : on n’attend rien dessus" style={{ marginLeft: 8, fontSize: 11.5, color: DIM }}>{`+ ${s.off} hors suivi`}</span>}</td>
          <td style={TD}>{s.n}</td>
          <td style={TD}><span style={{ color: s.reels + s.cars ? OK : DIM, fontWeight: 600 }}>{s.reels + s.cars}</span>{s.postErr > 0 && <span style={{ marginLeft: 7, fontSize: 11.5, color: BAD }}>{`✗ ${s.postErr}`}</span>}{s.trials > 0 && <span style={{ marginLeft: 7, fontSize: 11.5, color: DIM }}>{`${s.trials} d’essai`}</span>}</td>
          <td style={TD}>{seenCell(s)}</td>
          <td style={TD}>{meter(done, s.n, GOLD)}</td>
          <td style={TD}>{meter(s.cta, s.n, GOLD)}{s.ctaBad > 0 && <span style={{ marginLeft: 7, fontSize: 11.5, color: BAD }}>{`${s.ctaBad} à refaire`}</span>}{s.storyErr > 0 && <span style={{ marginLeft: 7, fontSize: 11.5, color: BAD }}>{`✗ ${s.storyErr}`}</span>}</td>
          <td style={{ ...TD, color: MUTED, textAlign: 'right' }}>{since(s.last)}</td>
        </tr>
        {isOpen && <tr><td colSpan={7} style={{ padding: 0 }}>{accountLines(g.rows)}</td></tr>}
      </React.Fragment>
    )
  }
  const shownGroups = groups.filter(g => g.rows.length)
  const checkNote = (
    <span style={{ fontSize: 12, color: DIM }}>
      {lastRead ? `Instagram relu ${since(lastRead)}` : 'Instagram pas encore relu'}
      {total.wait + total.ctaWait > 0 && <span style={{ color: WARN }}>{` · ${total.wait + total.ctaWait} post(s) à vérifier`}</span>}
    </span>
  )

  // ── Carte de l'accueil ────────────────────────────────────────────────────────────────────────────────────────────
  if (p.compact) return (
    <div className="pol-card" style={{ ...CARD, marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>📊 Posting — dernières 24 h</span>
        {checkNote}
        <ReadingNote r={p.reading} />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button style={{ ...BTN, height: 28, fontSize: 12 }} onClick={copy}>📋 Copier le bilan</button>
          <button style={{ ...BTN, height: 28, fontSize: 12 }} onClick={p.onOpen}>Détail ›</button>
        </span>
      </div>
      <div style={{ padding: '0 14px 12px' }}>{tiles}</div>
      {shownGroups.length > 1 && shownGroups.slice(0, 8).map(groupLine)}
      {!rows.length && <div style={{ padding: 14, borderTop: `1px solid ${EDGE}`, fontSize: 13, color: MUTED }}>Aucun compte suivi pour l’instant.</div>}
    </div>
  )

  // ── Vue complète (Suivi des comptes › Bilan) ──────────────────────────────────────────────────────────────────────
  const picked = pick ? todo[pick] : []
  const pickedDef = CATCH.find(c => c.k === pick)
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <select value={period} onChange={e => setPeriod(e.target.value as DayPeriod)} style={SEL} aria-label="Période">
          {DAY_PERIODS.map(x => <option key={x.k} value={x.k}>{x.label}</option>)}
        </select>
        <select value={by} onChange={e => setBy(e.target.value as DayGroupBy)} style={SEL} aria-label="Regrouper">
          <option value="group">Par groupe d’iPhones</option>
          <option value="market">Par marché</option>
          <option value="phone">Par iPhone</option>
        </select>
        <select value={goal} onChange={e => setGoal(Number(e.target.value))} style={SEL} aria-label="Objectif" title="Nombre de Reels attendus par compte sur la période. Gardé sur ce navigateur.">
          <option value={0}>Objectif : au moins 1 Reel</option>
          {[2, 3, 4, 5, 6, 8].map(n => <option key={n} value={n}>{`Objectif : ${n} Reels par compte`}</option>)}
        </select>
        {checkNote}
        <ReadingNote r={p.reading} />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {p.auto && (
            <button style={{ ...BTN, color: p.auto.on ? OK : MUTED }} onClick={() => p.auto!.set(!p.auto!.on)}
              title="Après chaque posting, ScaleFlow relit le profil Instagram des comptes publiés (environ 10 min après) pour confirmer que le Reel et la Story sont bien en ligne. Une lecture par compte publié : compte-le dans le coût de l’API des stats. Tourne quand iRemoTech est ouvert sur un PC.">
              {p.auto.on ? '🔎 Vérification auto : oui' : '🔎 Vérification auto : non'}
            </button>
          )}
          {p.onVerify && <button style={BTN} disabled={busy || !!p.reading || !waiting.length} onClick={() => void verify()} title={waiting.length ? 'Relit maintenant le profil Instagram des comptes dont un post attend sa vérification' : 'Tous les posts sont déjà vérifiés'}>{busy || p.reading ? 'Vérification…' : waiting.length ? `🔎 Vérifier ${waiting.length} compte(s)` : '🔎 Tout est vérifié'}</button>}
          <button style={GOLD_BTN} onClick={copy}>📋 Copier le bilan</button>
        </span>
      </div>
      <div style={{ marginBottom: 14 }}>{tiles}</div>

      {/* à rattraper : un clic = la liste des comptes, un 2e = le lancement prérempli */}
      {CATCH.some(c => todo[c.k].length > 0) && (
        <div className="pol-card" style={{ ...CARD, marginBottom: 14 }}>
          <div className="sf-hscroll" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: narrow ? 'nowrap' : 'wrap', padding: '10px 14px' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: INK, marginRight: 4, whiteSpace: 'nowrap' }}>🧯 À rattraper</span>
            {CATCH.filter(c => todo[c.k].length > 0).map(c => (
              <button key={c.k} title={c.hint} onClick={() => setPick(pick === c.k ? null : c.k)}
                style={{ ...BTN, height: 30, borderColor: pick === c.k ? c.color : FIELD_EDGE, color: pick === c.k ? c.color : INK, background: pick === c.k ? 'rgba(255,255,255,0.06)' : FIELD_BG }}>
                {c.icon} {c.label} <b style={{ marginLeft: 6, color: c.color }}>{todo[c.k].length}</b>
              </button>
            ))}
          </div>
          {pick && pickedDef && picked.length > 0 && (<>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '9px 14px', borderTop: `1px solid ${EDGE}` }}>
              <span style={{ fontSize: 12.5, color: MUTED }}>{`${picked.length} compte(s) — ${pickedDef.hint}`}</span>
              {pickedDef.launch && p.onLaunch && (
                <button style={{ ...GOLD_BTN, marginLeft: 'auto' }} onClick={() => p.onLaunch!(pickedDef.launch!, picked.filter(r => r.active).map(r => ({ device: r.device, name: r.name })))}>
                  {pickedDef.launch === 'reel' ? `▶ Préparer les Reels sur ces ${picked.filter(r => r.active).length} compte(s)` : `▶ Préparer la Story CTA sur ces ${picked.filter(r => r.active).length} compte(s)`}
                </button>
              )}
            </div>
            {accountLines(picked)}
          </>)}
        </div>
      )}

      <div className="pol-card" style={CARD}>
        {!rows.length ? <div style={{ padding: 22, fontSize: 13, color: MUTED, textAlign: 'center' }}>Aucun compte suivi avec ces filtres.</div>
          : narrow ? shownGroups.map(groupLine) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: INK }}>
                <thead>
                  <tr>
                    <th style={TH}>{by === 'group' ? 'Groupe' : by === 'market' ? 'Marché' : 'iPhone'}</th>
                    <th style={TH}>Comptes</th>
                    <th style={TH}>Reels publiés</th>
                    <th style={TH}>Vus sur Instagram</th>
                    <th style={TH}>{goal > 1 ? `Comptes à ${goal} Reels` : 'Comptes avec un Reel'}</th>
                    <th style={TH}>Story CTA</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Dernier post</th>
                  </tr>
                </thead>
                <tbody>
                  {shownGroups.map(groupLine)}
                  {shownGroups.length > 1 && (
                    <tr style={{ borderTop: `1px solid ${EDGE}`, background: 'rgba(255,255,255,0.02)' }}>
                      <td style={{ ...TD, fontWeight: 700 }}>Total</td>
                      <td style={TD}>{total.n}</td>
                      <td style={TD}><span style={{ fontWeight: 600 }}>{total.reels + total.cars}</span>{total.postErr > 0 && <span style={{ marginLeft: 7, fontSize: 11.5, color: BAD }}>{`✗ ${total.postErr}`}</span>}</td>
                      <td style={TD}>{seenCell(total)}</td>
                      <td style={TD}>{meter(goal > 1 ? total.atGoal : total.withPost, total.n, GOLD)}</td>
                      <td style={TD}>{meter(total.cta, total.n, GOLD)}</td>
                      <td style={{ ...TD, color: MUTED, textAlign: 'right' }}>{since(total.last)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
      </div>
      {total.causes.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 12, color: DIM }}>
          Échecs pas rattrapés : {total.causes.map((c, i) => <span key={c.reason} data-no-tr>{i ? ' · ' : ''}<span style={{ color: BAD }}>{c.n}×</span> {c.reason}</span>)}
        </div>
      )}
      <div style={{ marginTop: 8, fontSize: 12, color: DIM }}>
        « Publié » = ce que l’automatisation a fait · « Vu sur Instagram » = retrouvé sur le profil à la lecture suivante · un Reel d’essai n’est pas sur le profil, il ne se vérifie pas.
        {period !== 'yesterday' && lastRead ? ` Dernière lecture à ${hhmm(lastRead)}.` : ''}
      </div>
    </div>
  )
}
