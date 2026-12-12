// iRemoTech › Résultats › Comptes : le suivi des comptes pour les managers (pensé pour 300 comptes). En haut, les segments
// « à traiter » avec leur compteur ; dessous, un tableau regroupé par iPhone ou par marché (totaux par groupe), colonnes
// triables, tendance des derniers Reels et colonne « À faire ». Un clic sur un compte ouvre sa
// fiche (Reels, historique, étiquette et note du manager). Les comptes cochés peuvent être envoyés d'un clic vers un
// lancement (Reels, Story CTA, warm-up). Calculs : lib/irtCrm.ts (pur, testé).
import React, { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useIrtVisible } from '@/lib/irtVisible'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import { aggregateResults, startOfToday, shortNum, IRT_ACTIONS, type IrtAction, type IrtResultEntry } from '@/lib/irtResults'
import { ago } from '@/lib/irtAccounts'
import { HEALTH_LABEL, type IgStat } from '@/lib/irtStats'
import { tierOf, reelUrl } from '@/lib/irtReels'
import { CRM_TAGS, cachedNotes, pullNotes, saveNote, type CrmNotes, type CrmTag } from '@/lib/irtCrmNotes'
import type { WinnerState } from '@/lib/irtWinnerRepost'
import { buildRows, proState, SEGMENTS, inSegment, segmentCounts, sortRows, groupRows, toCsv, HEALTH_SHORT, CTA_SHORT, type CrmAccount, type CrmRow, type SegKey, type SortKey, type CrmGroup, type CrmGroupBy } from '@/lib/irtCrm'
import { toast, useNarrow } from '@/lib/ui'
import CopyIgLink from '@/components/CopyIgLink'
import BioLinkBadge, { bioLinkText } from '@/components/BioLinkBadge'

const GOLD = '#E9C46A', INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', OK = '#4ADE80', BAD = '#F87171'
const EDGE = 'rgba(255,255,255,0.07)', FIELD_BG = '#161618', FIELD_EDGE = 'rgba(255,255,255,0.09)'
const HCOL: Record<string, string> = { banned: BAD, private: '#FB923C', drop: '#FB923C', low: '#FBBF24', ok: OK, unknown: DIM }
const CTACOL: Record<string, string> = { link: OK, sf: OK, nolink: '#FBBF24', none: BAD, unknown: DIM }
const ACT_LABEL: Record<IrtAction, string> = { reel: '🎬 Reel', story: '🔗 Story CTA', carousel: '🖼 Carrousel', setup: '🪪 Setup', warmup: '🔥 Warm-up' }
const BTN: CSSProperties = { height: 32, padding: '0 12px', borderRadius: 9, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 12.5, cursor: 'pointer', whiteSpace: 'nowrap' }
const GOLD_BTN: CSSProperties = { ...BTN, color: GOLD, borderColor: 'rgba(233,196,106,0.45)', background: 'rgba(233,196,106,0.1)', fontWeight: 600 }
const TH: CSSProperties = { position: 'sticky', top: 0, zIndex: 2, textAlign: 'left', padding: '9px 9px', fontSize: 11, fontWeight: 600, letterSpacing: '.04em', textTransform: 'uppercase', color: MUTED, background: '#131316', borderBottom: `1px solid ${EDGE}`, whiteSpace: 'nowrap', userSelect: 'none' }
const TD: CSSProperties = { padding: '7px 9px', verticalAlign: 'middle', whiteSpace: 'nowrap' }
const NUM: CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums' }
const seg = (on: boolean): CSSProperties => ({ height: 28, padding: '0 11px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: on ? 600 : 500, background: on ? 'rgba(255,255,255,0.1)' : 'transparent', color: on ? INK : MUTED })
function lsGet(k: string, d: string): string { try { return localStorage.getItem(k) ?? d } catch { return d } }
function lsSet(k: string, v: string) { try { localStorage.setItem(k, v) } catch { /* noop */ } }
const mLabel = (m: Market | null) => m ? MARKETS.find(x => x.k === m)?.label ?? m.toUpperCase() : 'Sans marché'

// ── Chargement : jamais un chiffre provisoire ───────────────────────────────────────────────────────────────────
// Tant que les données partagées (stats, résultats, réglages) ne sont pas arrivées, on montre des blocs gris à la place
// des chiffres. Avant, la page affichait les chiffres gardés par le navigateur puis d'autres 2 secondes plus tard.
const PULSE = '@keyframes sfSkel{0%,100%{opacity:.35}50%{opacity:.85}}'
const bar = (w: string | number, h = 11): CSSProperties => ({ display: 'inline-block', width: w, height: h, borderRadius: 6, background: 'rgba(255,255,255,0.08)', animation: 'sfSkel 1.2s ease-in-out infinite' })
export function CrmSkeleton({ rows = 6, label = 'Chargement des comptes et de leurs stats…' }: { rows?: number; label?: string }) {
  return (
    <div aria-busy="true" style={{ borderRadius: 14, border: `1px solid ${EDGE}`, background: '#0E0E10', overflow: 'hidden' }}>
      <style>{PULSE}</style>
      <div style={{ padding: '11px 14px', fontSize: 12.5, color: MUTED }}>{label}</div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '11px 14px', borderTop: `1px solid ${EDGE}` }}>
          <span style={{ ...bar(28, 28), borderRadius: 99, flex: 'none' }} />
          <span style={bar(`${24 - (i % 3) * 4}%`)} />
          <span style={{ ...bar('auto'), flex: 1 }} />
          <span style={bar(46)} />
        </div>
      ))}
    </div>
  )
}
/** Relecture des stats Instagram en cours : les chiffres bougent au fur et à mesure, on le dit. */
export function ReadingNote({ r }: { r?: { done: number; total: number } | null }) {
  if (!r) return null
  return (
    <span title="Les chiffres se mettent à jour au fur et à mesure de la lecture" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: GOLD }}>
      <style>{PULSE}</style>
      <span aria-hidden="true" style={{ animation: 'sfSkel 1.2s ease-in-out infinite' }}>↻</span>
      {`Lecture des stats Instagram : ${r.done} / ${r.total} compte(s)…`}
    </span>
  )
}
const since = (t: number) => ago(new Date(t).toISOString()).replace(/^il y a /, '')
const HUES = [12, 38, 150, 190, 215, 262, 300, 335]
const hue = (s: string) => HUES[[...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length]

function Avatar({ name, size = 30 }: { name: string; size?: number }) {
  const u = name.replace(/^@/, ''), h = hue(u)
  return <span aria-hidden="true" style={{ flex: 'none', width: size, height: size, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: size * 0.42, fontWeight: 700, color: `hsl(${h} 85% 82%)`, background: `hsl(${h} 45% 22%)`, border: `1px solid hsl(${h} 45% 34%)`, textTransform: 'uppercase' }}>{u[0] ?? '?'}</span>
}
function Pill({ color, children, title }: { color: string; children: React.ReactNode; title?: string }) {
  return <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 22, padding: '0 8px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, color, background: `${color}1A`, border: `1px solid ${color}40`, whiteSpace: 'nowrap' }}>{children}</span>
}
const Dot = ({ color }: { color: string }) => <span style={{ width: 6, height: 6, borderRadius: 99, background: color, flex: 'none' }} />
/** Tendance : une barre par Reel (12 derniers, du plus ancien au plus récent), colorée selon son palier. */
function Spark({ v }: { v: number[] }) {
  if (!v.length) return <span style={{ color: DIM }}>—</span>
  const max = Math.max(1000, ...v), W = 5, G = 2, H = 22
  return (
    <svg width={12 * (W + G)} height={H} aria-hidden="true" style={{ display: 'block' }}>
      {v.map((x, i) => { const h = Math.max(2, Math.round(Math.sqrt(x / max) * H)); return <rect key={i} x={(12 - v.length + i) * (W + G)} y={H - h} width={W} height={h} rx={1.5} fill={tierOf(x)?.color ?? (x >= 1000 ? '#A1A1AA' : '#52525B')} /> })}
    </svg>
  )
}
const Check = ({ on, some, onClick, title }: { on: boolean; some?: boolean; onClick: (e: React.MouseEvent) => void; title?: string }) => (
  <span role="checkbox" aria-checked={on} title={title} onClick={e => { e.stopPropagation(); onClick(e) }}
    style={{ display: 'inline-grid', placeItems: 'center', width: 17, height: 17, borderRadius: 5, cursor: 'pointer', fontSize: 11, fontWeight: 800, lineHeight: 1, background: on || some ? GOLD : 'transparent', color: '#0A0A0B', border: `1.5px solid ${on || some ? GOLD : 'rgba(255,255,255,0.22)'}` }}>{on ? '✓' : some ? '–' : ''}</span>
)

export interface CrmProps {
  scope: { userId: string; orgId: string | null }
  accounts: CrmAccount[]            // déjà filtrés (iPhone, marché, recherche) par la page Résultats
  igstats: Record<string, IgStat>
  entries: IrtResultEntry[] | null  // résultats des automatisations (90 jours)
  byName?: string | null
  busy?: boolean; error?: string | null
  loading?: boolean                                   // données partagées pas encore arrivées : blocs gris, aucun chiffre
  reading?: { done: number; total: number } | null    // relecture des stats en cours
  onRefresh?: () => void
  onLaunch?: (kind: 'reel' | 'story' | 'warmup' | 'pro' | 'link', accs: { device: string; name: string }[]) => void
  onLink?: (device: string, name: string, url: string) => void   // lien CTA du compte modifié depuis sa fiche
  onStatus?: (accs: { device: string; name: string }[]) => void   // lire le statut Instagram maintenant (iRemoTech)
  statusRun?: StatusRun                                           // lectures en cours / finies, clé « iPhone::@compte »
  /** winner du compte reposté chaque jour (irtWinnerRepost.ts) et arrêt à la main */
  repostOf?: (user: string) => WinnerState | undefined
  onStopRepost?: (user: string) => void
}
/** Lecture du statut demandée à la main, par compte (clé « iPhone::@compte ») : en attente, en cours, finie (message). */
export type StatusRun = Record<string, { s: 'wait' | 'run' | 'ok' | 'err'; msg?: string; url?: string }>   // url = page de l'iPhone sur iRemoTech (compte à y ajouter)

/** Données communes au tableau et au bloc « À traiter » de l'accueil : lignes prêtes et notes à jour. */
export function useCrmRows({ scope, accounts, igstats, entries }: Pick<CrmProps, 'scope' | 'accounts' | 'igstats' | 'entries'>) {
  const [notes, setNotes] = useState<CrmNotes>(() => cachedNotes(scope))
  useEffect(() => {
    let alive = true
    const pull = () => void pullNotes(scope).then(n => { if (alive && n) setNotes(n) }, () => undefined)
    pull(); const t = setInterval(pull, 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [scope.orgId, scope.userId]) // eslint-disable-line react-hooks/exhaustive-deps
  // la liste des comptes est refabriquée à chaque affichage de la page : on ne recalcule que si elle a vraiment changé
  const sig = accounts.map(a => `${a.device}|${a.name}|${a.market ?? ''}|${a.days ?? ''}|${a.isNew ? 1 : 0}${a.fresh ? 1 : 0}|${a.ctaLink ?? ''}|${a.ctaManual ?? ''}|${a.ig ? `${a.ig.level}${a.ig.at}${a.ig.pro}` : ''}|${a.gms === undefined ? '' : a.gms === null ? 'x' : `${a.gms.mode}${a.gms.active ? 1 : 0}`}|${a.bioMark?.at ?? ''}`).join(',')
  const rows = useMemo(() => {
    const day = aggregateResults(entries ?? [], startOfToday()), all = aggregateResults(entries ?? [])
    const errToday = new Map<string, string>()
    for (const a of day) { const k = IRT_ACTIONS.find(x => a.by[x].err > 0 && (a.by[x].lastErr ?? 0) > (a.by[x].lastOk ?? 0)); if (k) errToday.set(a.key, a.by[k].lastError ?? 'échec') }
    return buildRows(accounts, {
      stats: igstats, notes, errToday,
      sfReels: new Map(day.map(a => [a.key, a.by.reel.ok + a.by.carousel.ok] as [string, number])),
      ctaDone: new Set(day.filter(a => a.by.story.ok > 0).map(a => a.key)),
      sfLast: new Map(all.map(a => [a.key, Math.max(a.by.reel.lastOk ?? 0, a.by.carousel.lastOk ?? 0)] as [string, number]).filter(e => e[1] > 0)),
    })
  }, [sig, igstats, entries, notes]) // eslint-disable-line react-hooks/exhaustive-deps
  return { rows, notes, setNotes }
}

export default function IrtCrm(p: CrmProps) {
  const { rows, setNotes } = useCrmRows(p)
  const [segK, setSegK] = useState<SegKey>(() => { const k = lsGet('sf-irt-crm-seg', 'all') as SegKey; return SEGMENTS.some(x => x.k === k && !x.menu) ? k : 'all' })
  // type de compte (professionnel ou non, lu dans le statut Instagram) : un menu déroulant, qui se combine aux cases du haut
  const [proK, setProK] = useState<'all' | 'pro' | 'notpro'>(() => { const k = lsGet('sf-irt-crm-pro', 'all'); return k === 'pro' || k === 'notpro' ? k : 'all' })
  const [groupByRaw, setGroupBy] = useState(() => lsGet('sf-irt-crm-group', 'phone') as CrmGroupBy)
  const hasGroups = p.accounts.some(a => a.group)
  const groupBy: CrmGroupBy = groupByRaw === 'group' && !hasGroups ? 'phone' : groupByRaw
  const [sort, setSort] = useState<{ k: SortKey; d: 1 | -1 }>({ k: 'priority', d: -1 })
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [openKey, setOpenKey] = useState<string | null>(null)
  const irtShown = useIrtVisible()   // iRemoTech en arrière-plan : la fiche ne reste pas par-dessus une autre page
  const narrow = useNarrow()         // téléphone : une carte par compte au lieu du tableau de 12 colonnes
  const counts = useMemo(() => segmentCounts(rows), [rows])
  const visible = useMemo(() => sortRows(rows.filter(r => inSegment(r, segK) && (proK === 'all' || inSegment(r, proK))), sort.k, sort.d), [rows, segK, proK, sort])
  const groups = useMemo(() => groupRows(visible, groupBy, mLabel), [visible, groupBy])
  const open = openKey ? rows.find(r => r.key === openKey) ?? null : null
  const picked = visible.filter(r => checked.has(r.key))
  const setSegment = (k: SegKey) => { setSegK(k); lsSet('sf-irt-crm-seg', k); setChecked(new Set()) }
  const setGroup = (g: CrmGroupBy) => { setGroupBy(g); lsSet('sf-irt-crm-group', g); setClosed(new Set()) }
  const toggle = (keys: string[], on: boolean) => setChecked(c => { const n = new Set(c); for (const k of keys) on ? n.add(k) : n.delete(k); return n })
  const sortBy = (k: SortKey) => setSort(s => s.k === k ? { k, d: s.d === -1 ? 1 : -1 } : { k, d: k === 'name' ? 1 : -1 })
  const launch = (kind: 'reel' | 'story' | 'warmup' | 'pro' | 'link', list: CrmRow[]) => { if (list.length) p.onLaunch?.(kind, list.map(r => ({ device: r.device, name: r.name }))) }
  const exportCsv = () => {
    const blob = new Blob(['﻿' + toCsv(visible, m => (m ? mLabel(m) : ''))], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `comptes-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }
  const lastRead = p.accounts.map(a => p.igstats[a.name.replace(/^@/, '').toLowerCase()]?.at).filter(Boolean).sort().pop()
  const th = (label: string, k?: SortKey, extra?: CSSProperties, title?: string) => (
    <th style={{ ...TH, ...extra, cursor: k ? 'pointer' : 'default', color: k && sort.k === k ? INK : MUTED }} title={title} onClick={k ? () => sortBy(k) : undefined}>
      {label}{k && sort.k === k ? <span style={{ marginLeft: 4, color: GOLD }}>{sort.d === -1 ? '↓' : '↑'}</span> : null}
    </th>
  )
  const cols = 12
  const allOn = visible.length > 0 && picked.length === visible.length

  const groupHead = (g: CrmGroup) => {
    const isClosed = closed.has(g.key), keys = g.rows.map(r => r.key), on = keys.filter(k => checked.has(k)).length
    const chip = (t: React.ReactNode, color = MUTED, title?: string) => <span title={title} style={{ fontSize: 11.5, color, fontVariantNumeric: 'tabular-nums' }}>{t}</span>
    return (
      <tr key={`g-${g.key}`} onClick={() => setClosed(c => { const n = new Set(c); n.has(g.key) ? n.delete(g.key) : n.add(g.key); return n })} style={{ cursor: 'pointer', background: '#17171B', borderTop: `1px solid ${EDGE}` }}>
        <td style={{ ...TD, width: 34, paddingLeft: 12 }}><Check on={on === keys.length && keys.length > 0} some={on > 0} onClick={() => toggle(keys, on !== keys.length)} title="Cocher tout le groupe" /></td>
        <td colSpan={cols - 1} style={{ ...TD, padding: '8px 10px' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: INK }}><span style={{ color: DIM, fontSize: 10, width: 10 }}>{isClosed ? '▶' : '▼'}</span><span data-no-tr={groupBy === 'phone' ? true : undefined}>{g.label}</span>{groupBy === 'phone' && g.market ? <span style={{ fontWeight: 500, color: DIM, fontSize: 11.5 }}>{mLabel(g.market).split(' ')[0]}</span> : null}</span>
            {chip(`${g.sum.n} compte(s)`)}
            {chip(`🎬 ${g.sum.reels}`, g.sum.reels ? OK : DIM, 'Reels publiés aujourd’hui')}
            {chip(`👁 ${shortNum(g.sum.views)}`, MUTED, 'Vues des Reels des dernières 24 h')}
            {chip(`🔗 ${g.sum.cta}/${g.sum.n}`, g.sum.cta === g.sum.n ? OK : '#FBBF24', 'Story CTA faites')}
            {g.sum.winners > 0 && chip(`🏆 ${g.sum.winners}`, GOLD, 'Comptes avec un Reel à 10 000 vues et plus')}
            {g.sum.problems > 0 && chip(`⚠ ${g.sum.problems} problème(s)`, BAD)}
          </span>
        </td>
      </tr>
    )
  }
  const line = (r: CrmRow) => {
    const on = checked.has(r.key), lastCol = !r.last ? DIM : Date.now() - r.last > 48 * 3600_000 ? BAD : Date.now() - r.last > 24 * 3600_000 ? '#FBBF24' : OK
    const top = r.todo.filter(t => t.k !== 'unread').slice(0, 1), more = r.todo.filter(t => t.k !== 'unread').length - top.length
    const edge = r.todo[0] && r.todo[0].w >= 60 ? r.todo[0].color : r.tier ? r.tier.color : null
    const tag = r.note?.tag ? CRM_TAGS.find(t => t.k === r.note!.tag) : null
    return (
      <tr key={r.key} className="pol-row" onClick={() => setOpenKey(r.key)} style={{ cursor: 'pointer', borderTop: `1px solid ${EDGE}`, background: on ? 'rgba(233,196,106,0.06)' : undefined, boxShadow: edge ? `inset 3px 0 0 ${edge}` : undefined }}>
        <td style={{ ...TD, width: 34, paddingLeft: 12 }}><Check on={on} onClick={() => toggle([r.key], !on)} /></td>
        <td style={TD}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Avatar name={r.name} />
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span data-no-tr style={{ color: INK, fontWeight: 600 }}>{r.name}</span>
                <CopyIgLink name={r.name} />
                {r.isNew && <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.04em', padding: '1px 5px', borderRadius: 5, ...(r.fresh ? { color: '#04220F', background: '#4ADE80' } : { color: '#93C5FD', background: 'transparent', boxShadow: 'inset 0 0 0 1px rgba(96,165,250,0.7)' }) }} title={r.fresh ? 'Ajouté il y a moins de 24 h' : 'Ajouté il y a moins de 3 jours'}>{r.fresh ? '● NEW < 1 j' : 'NEW < 3 j'}</span>}
                {proBadge(r)}
                {tag && <span title={r.note?.note || tag.label} style={{ fontSize: 11 }}>{tag.icon}</span>}
                {!tag && r.note?.note && <span title={r.note.note} style={{ fontSize: 11 }}>📝</span>}
              </span>
              <span style={{ display: 'block', fontSize: 11, color: DIM, marginTop: 1 }}>{groupBy !== 'phone' && <span data-no-tr>{r.phone} · </span>}{r.market && groupBy !== 'market' ? `${mLabel(r.market).split(' ')[0]} · ` : ''}{r.days != null ? `${r.exact ? '' : '≥ '}${r.days} j` : ''}</span>
            </span>
          </span>
        </td>
        <td style={TD}>{statePill(r) ?? <span style={{ color: DIM }}>—</span>}</td>
        <td style={TD}>
          <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
            {top.length ? top.map(t => <Pill key={t.k} color={t.color} title={t.k === 'err' ? r.err ?? undefined : undefined}>{t.label}</Pill>) : <span style={{ fontSize: 12, color: r.s ? OK : DIM }}>{r.s ? '✓ rien à faire' : '—'}</span>}
            {more > 0 && top.length > 0 && <span title={r.todo.slice(1).map(t => t.label).join(' · ')} style={{ fontSize: 11, fontWeight: 600, color: MUTED, padding: '2px 6px', borderRadius: 99, background: 'rgba(255,255,255,0.06)' }}>+{more}</span>}
          </span>
        </td>
        <td style={{ ...TD, ...NUM, fontWeight: 600 }}>{shortNum(r.followers)}</td>
        <td style={{ ...TD, ...NUM }}><b style={{ color: r.reels ? OK : DIM }}>{r.reels}</b></td>
        <td style={{ ...TD, ...NUM }}>{r.s && !r.s.missing ? shortNum(r.views24) : '—'}</td>
        <td style={TD} title="Vues des 12 derniers Reels, du plus ancien au plus récent"><Spark v={r.spark} /></td>
        <td style={TD}>{r.best && r.best.views > 0 ? (r.best.code
          ? <a href={reelUrl(r.best.code)} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} style={{ textDecoration: 'none' }}><Pill color={r.tier?.color ?? '#A1A1AA'}>{r.tier?.k === 't100' ? '🏆 ' : ''}{shortNum(r.best.views)}</Pill></a>
          : <Pill color={r.tier?.color ?? '#A1A1AA'}>{shortNum(r.best.views)}</Pill>) : <span style={{ color: DIM }}>—</span>}</td>
        <td style={TD}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>{r.cta === 'unknown' ? <span style={{ color: DIM }}>—</span> : <Pill color={CTACOL[r.cta]}>{r.cta === 'link' ? '🔗 ' : r.cta === 'sf' ? '✓ ' : r.cta === 'none' ? '✗ ' : ''}{CTA_SHORT[r.cta]}</Pill>}<BioLinkBadge bio={r.s?.bio} statAt={r.s?.at} mark={r.bioMark} cta={r.ctaLink} gms={r.gms} /></span></td>
        <td style={{ ...TD, color: lastCol }} title={r.last ? new Date(r.last).toLocaleString() : undefined}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{r.last ? <><Dot color={lastCol} />{since(r.last)}</> : r.s ? 'aucun' : '—'}</span></td>
        <td style={{ ...TD, width: 26, color: DIM, textAlign: 'right' }}>›</td>
      </tr>
    )
  }

  // ── TÉLÉPHONE : le tableau (990 px de large) devient une liste de cartes, l'essentiel d'un compte sur 3 lignes ──
  /** Zone d'appui large autour de la case à cocher (17 px, trop petite au doigt). */
  const tap = (el: React.ReactNode, on: () => void) => <span onClick={e => { e.stopPropagation(); on() }} style={{ display: 'grid', placeItems: 'center', width: 40, height: 40, margin: '-6px -6px -6px -8px', flexShrink: 0 }}>{el}</span>
  const mGroupHead = (g: CrmGroup) => {
    const isClosed = closed.has(g.key), keys = g.rows.map(r => r.key), on = keys.filter(k => checked.has(k)).length
    const chip = (t: React.ReactNode, color = MUTED) => <span style={{ fontSize: 11.5, color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{t}</span>
    return (
      <div key={`g-${g.key}`} onClick={() => setClosed(c => { const n = new Set(c); n.has(g.key) ? n.delete(g.key) : n.add(g.key); return n })} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', cursor: 'pointer', background: '#17171B', borderTop: `1px solid ${EDGE}` }}>
        {tap(<Check on={on === keys.length && keys.length > 0} some={on > 0} onClick={() => toggle(keys, on !== keys.length)} title="Cocher tout le groupe" />, () => toggle(keys, on !== keys.length))}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '4px 12px', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 700, color: INK }}><span data-no-tr={groupBy === 'phone' ? true : undefined}>{g.label}</span>{groupBy === 'phone' && g.market ? <span style={{ fontWeight: 500, color: DIM, fontSize: 12 }}>{mLabel(g.market).split(' ')[0]}</span> : null}</span>
          {chip(`${g.sum.n} compte(s)`)}
          {chip(`🎬 ${g.sum.reels}`, g.sum.reels ? OK : DIM)}
          {chip(`👁 ${shortNum(g.sum.views)}`)}
          {chip(`🔗 ${g.sum.cta}/${g.sum.n}`, g.sum.cta === g.sum.n ? OK : '#FBBF24')}
          {g.sum.winners > 0 && chip(`🏆 ${g.sum.winners}`, GOLD)}
          {g.sum.problems > 0 && chip(`⚠ ${g.sum.problems}`, BAD)}
        </span>
        <span style={{ color: DIM, fontSize: 11, flexShrink: 0 }}>{isClosed ? '▶' : '▼'}</span>
      </div>
    )
  }
  const mLine = (r: CrmRow) => {
    const on = checked.has(r.key), lastCol = !r.last ? DIM : Date.now() - r.last > 48 * 3600_000 ? BAD : Date.now() - r.last > 24 * 3600_000 ? '#FBBF24' : OK
    const todo = r.todo.filter(t => t.k !== 'unread'), top = todo.slice(0, 1), more = todo.length - top.length
    const edge = r.todo[0] && r.todo[0].w >= 60 ? r.todo[0].color : r.tier ? r.tier.color : null
    const tag = r.note?.tag ? CRM_TAGS.find(t => t.k === r.note!.tag) : null
    const state = statePill(r)
    const meta = [groupBy !== 'phone' ? r.phone : '', r.market && groupBy !== 'market' ? mLabel(r.market).split(' ')[0] : '', r.days != null ? `${r.exact ? '' : '≥ '}${r.days} j` : ''].filter(Boolean)
    return (
      <div key={r.key} className="pol-row" onClick={() => setOpenKey(r.key)} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '12px 10px 12px 12px', cursor: 'pointer', borderTop: `1px solid ${EDGE}`, background: on ? 'rgba(233,196,106,0.06)' : undefined, boxShadow: edge ? `inset 3px 0 0 ${edge}` : undefined }}>
        {tap(<Check on={on} onClick={() => toggle([r.key], !on)} />, () => toggle([r.key], !on))}
        <Avatar name={r.name} size={34} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <span data-no-tr style={{ color: INK, fontWeight: 650, fontSize: 14.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
            <CopyIgLink name={r.name} />
            {r.isNew && <span style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 800, letterSpacing: '.04em', padding: '1px 5px', borderRadius: 5, ...(r.fresh ? { color: '#04220F', background: '#4ADE80' } : { color: '#93C5FD', background: 'transparent', boxShadow: 'inset 0 0 0 1px rgba(96,165,250,0.7)' }) }}>{r.fresh ? '● NEW < 1 j' : 'NEW < 3 j'}</span>}
            {proBadge(r)}
            {tag ? <span style={{ fontSize: 12, flexShrink: 0 }}>{tag.icon}</span> : r.note?.note ? <span style={{ fontSize: 12, flexShrink: 0 }}>📝</span> : null}
            {meta.length > 0 && <span data-no-tr={groupBy !== 'phone' ? true : undefined} style={{ marginLeft: 'auto', flexShrink: 0, fontSize: 11.5, color: DIM }}>{meta.join(' · ')}</span>}
          </span>
          {(state || top.length > 0 || r.s) && <span style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {state}
            {top.map(t => <Pill key={t.k} color={t.color}>{t.label}</Pill>)}
            {more > 0 && top.length > 0 && <span style={{ fontSize: 11, fontWeight: 600, color: MUTED, padding: '2px 6px', borderRadius: 99, background: 'rgba(255,255,255,0.06)' }}>+{more}</span>}
            {!top.length && r.s && <span style={{ fontSize: 12, color: OK }}>✓ rien à faire</span>}
          </span>}
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px 12px', flexWrap: 'wrap', fontSize: 12.5, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>
            <span>🎬 <b style={{ color: r.reels ? OK : DIM }}>{r.reels}</b></span>
            <span>👁 {r.s && !r.s.missing ? shortNum(r.views24) : '—'}</span>
            <span>👥 {shortNum(r.followers)}</span>
            {r.best && r.best.views > 0 && <Pill color={r.tier?.color ?? '#A1A1AA'}>{r.tier?.k === 't100' ? '🏆 ' : ''}{shortNum(r.best.views)}</Pill>}
            {r.cta !== 'unknown' && <Pill color={CTACOL[r.cta]}>{r.cta === 'link' ? '🔗 ' : r.cta === 'sf' ? '✓ ' : r.cta === 'none' ? '✗ ' : ''}{CTA_SHORT[r.cta]}</Pill>}
            <BioLinkBadge bio={r.s?.bio} statAt={r.s?.at} mark={r.bioMark} cta={r.ctaLink} gms={r.gms} />
            {r.last ? <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5, color: lastCol }}><Dot color={lastCol} />{since(r.last)}</span> : null}
          </span>
        </span>
        <span style={{ color: DIM, fontSize: 16, alignSelf: 'center', flexShrink: 0 }}>›</span>
      </div>
    )
  }
  const SORTS: { k: SortKey; l: string }[] = [{ k: 'priority', l: 'À faire' }, { k: 'name', l: 'Compte' }, { k: 'followers', l: 'Abonnés' }, { k: 'reels', l: 'Reels' }, { k: 'views', l: 'Vues 24 h' }, { k: 'best', l: 'Meilleur 72 h' }, { k: 'last', l: 'Dernier post' }]

  return (
    <div>
      {/* Segments : ce qu'il y a à traiter, en un clic */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))', gap: 8, marginBottom: 14 }}>
        {SEGMENTS.filter(s => !s.menu).map(s => {
          const on = segK === s.k, n = counts[s.k]
          return (
            <div key={s.k} role="button" className="pol-card" title={s.hint} onClick={() => setSegment(s.k)}
              style={{ padding: '10px 12px', borderRadius: 12, cursor: 'pointer', opacity: n || on || s.k === 'all' || p.loading ? 1 : 0.45, border: `1px solid ${on ? `${s.color}AA` : EDGE}`, background: on ? `${s.color}14` : '#0E0E10' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: n && !p.loading ? s.color : DIM, fontVariantNumeric: 'tabular-nums' }}>{p.loading ? '…' : n}</span>
                <span style={{ fontSize: 14 }}>{s.icon}</span>
              </div>
              <div style={{ marginTop: 3, fontSize: 11.5, fontWeight: on ? 600 : 500, color: on ? INK : MUTED, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.label}</div>
            </div>
          )
        })}
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: INK }}>{p.loading ? 'Chargement…' : `${visible.length} compte(s)`}</span>
        <span style={{ fontSize: 12, color: DIM }}>Grouper par</span>
        <div style={{ display: 'flex', gap: 3, padding: 3, borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10' }}>
          <button onClick={() => setGroup('phone')} style={seg(groupBy === 'phone')}>iPhone</button>
          {hasGroups && <button onClick={() => setGroup('group')} title="Groupe d’iPhones choisi dans Téléphones (ex. une modèle)" style={seg(groupBy === 'group')}>Groupe</button>}
          <button onClick={() => setGroup('market')} style={seg(groupBy === 'market')}>Marché</button>
          <button onClick={() => setGroup('none')} style={seg(groupBy === 'none')}>Aucun</button>
        </div>
        {groupBy !== 'none' && groups.length > 1 && <button style={{ ...BTN, height: 28, fontSize: 12 }} onClick={() => setClosed(closed.size ? new Set() : new Set(groups.map(g => g.key)))}>{closed.size ? 'Tout déplier' : 'Tout replier'}</button>}
        {(counts.pro > 0 || proK !== 'all') && <select value={proK} title="« Pro vérifié » = compte professionnel vu sur l’iPhone par ScaleFlow. Les autres ne sont pas forcément personnels : ils n’ont pas encore été contrôlés." onChange={e => { const k = e.target.value as typeof proK; setProK(k); lsSet('sf-irt-crm-pro', k); setChecked(new Set()) }}
          style={{ ...BTN, height: 28, fontSize: 12, ...(proK !== 'all' ? { color: '#93C5FD', borderColor: 'rgba(96,165,250,0.5)' } : {}) }}>
          <option value="all">Tous les comptes</option>
          <option value="pro">{`💼 Pro vérifié (${counts.pro})`}</option>
          <option value="notpro">{`Pro pas encore vérifié (${counts.notpro})`}</option>
        </select>}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 12, color: DIM }}>{p.reading ? <ReadingNote r={p.reading} /> : p.loading ? null : lastRead ? `Stats lues ${ago(lastRead)}` : 'Stats jamais lues'}</span>
        <button style={BTN} onClick={exportCsv} disabled={!visible.length || p.loading} title="Télécharger les comptes affichés pour un tableur">⬇ Exporter</button>
        {p.onRefresh && <button style={{ ...BTN, opacity: p.busy ? 0.6 : 1, cursor: p.busy ? 'wait' : 'pointer' }} disabled={p.busy} onClick={() => p.onRefresh?.()}>{p.busy ? 'Lecture…' : '↻ Relire les stats'}</button>}
      </div>
      {p.error && <div style={{ margin: '0 0 10px', padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.06)', color: BAD, fontSize: 12.5 }}>⚠ Stats non relues : <span data-no-tr>{p.error}</span></div>}

      {/* Comptes cochés : une action en un clic */}
      {picked.length > 0 && !p.loading && (
        <div style={{ position: 'sticky', top: 8, zIndex: 5, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 10px', padding: '9px 12px', borderRadius: 12, border: '1px solid rgba(233,196,106,0.45)', background: '#1B1810', boxShadow: '0 14px 30px -18px rgba(0,0,0,.9)' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: GOLD }}>{`${picked.length} compte(s) coché(s)`}</span>
          {p.onLaunch && <>
            <button style={GOLD_BTN} onClick={() => launch('reel', picked)}>🎬 Poster des Reels</button>
            <button style={GOLD_BTN} onClick={() => launch('story', picked)}>🔗 Story CTA</button>
            <button style={GOLD_BTN} onClick={() => launch('warmup', picked)}>🔥 Warm-up</button>
            {picked.some(r => proState(r) !== true) && <button style={BTN} title="Passe tout de suite ces comptes en compte professionnel (type Creator). Un compte déjà professionnel n’est pas touché ; ni la photo ni la bio ne changent." onClick={() => { launch('pro', picked.filter(r => proState(r) !== true)); setChecked(new Set()) }}>💼 Passer en pro</button>}
            <button style={BTN} title="Ajoute tout de suite le lien CTA de chaque compte dans les liens de son profil Instagram. Rien n’est fait si le lien y est déjà ; un autre lien n’est jamais retiré." onClick={() => { launch('link', picked); setChecked(new Set()) }}>🔗 Lien en bio</button>
          </>}
          {p.onStatus && <button style={BTN} title="iRemoTech vérifie le statut Instagram de chaque compte coché, environ 2 minutes par compte (un compte à la fois par iPhone). Ne touche pas à ces iPhones pendant ce temps." onClick={() => { p.onStatus?.(picked.map(r => ({ device: r.device, name: r.name }))); setChecked(new Set()) }}>🩺 Lire le statut</button>}
          <button style={BTN} onClick={() => void navigator.clipboard.writeText(picked.map(r => r.name).join('\n')).then(() => toast(`${picked.length} identifiant(s) copié(s)`, 'ok'), () => toast('Copie impossible', 'bad'))}>Copier les @</button>
          <button style={{ ...BTN, marginLeft: 'auto', background: 'transparent', border: 'none', color: MUTED }} onClick={() => setChecked(new Set())}>✕ Tout décocher</button>
        </div>
      )}

      {p.loading ? <CrmSkeleton rows={8} /> : !visible.length ? (
        <div style={{ padding: 26, borderRadius: 14, border: `1px dashed ${FIELD_EDGE}`, color: MUTED, fontSize: 13, textAlign: 'center' }}>{rows.length ? (segK === 'problem' || segK === 'watch' ? '✓ Aucun compte dans ce cas : tout va bien.' : 'Aucun compte dans ce segment.') : p.loading ? 'Chargement…' : 'Aucun compte iRemoTech détecté.'}</div>
      ) : narrow ? (
        <div style={{ borderRadius: 14, border: `1px solid ${EDGE}`, background: '#0E0E10', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#131316' }}>
            {tap(<Check on={allOn} some={picked.length > 0} onClick={() => toggle(visible.map(r => r.key), !allOn)} title="Cocher tous les comptes affichés" />, () => toggle(visible.map(r => r.key), !allOn))}
            <span style={{ fontSize: 12.5, color: MUTED }}>Tout cocher</span>
            <label style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: MUTED }}>
              Trier
              <select value={sort.k} onChange={e => { const k = e.target.value as SortKey; setSort({ k, d: k === 'name' ? 1 : -1 }) }} style={{ height: 36, padding: '0 8px', borderRadius: 9, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK }}>
                {SORTS.map(o => <option key={o.k} value={o.k} style={{ background: FIELD_BG, color: INK }}>{o.l}</option>)}
              </select>
            </label>
          </div>
          {groups.flatMap(g => [groupBy !== 'none' ? mGroupHead(g) : null, ...(closed.has(g.key) ? [] : g.rows.map(mLine))])}
        </div>
      ) : (
        <div style={{ borderRadius: 14, border: `1px solid ${EDGE}`, background: '#0E0E10', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: INK }}>
            <thead><tr>
              <th style={{ ...TH, width: 34, paddingLeft: 12, borderTopLeftRadius: 14 }}><Check on={allOn} some={picked.length > 0} onClick={() => toggle(visible.map(r => r.key), !allOn)} title="Cocher tous les comptes affichés" /></th>
              {th('Compte', 'name')}
              {th('État', undefined, undefined, 'Indicatif : Instagram ne publie pas l’état « flag » d’un compte. Introuvable = suspendu / banni / renommé ; portée en chute = derniers Reels à moins d’un quart des précédents.')}
              {th('À faire', 'priority', undefined, 'Ce qu’il y a à faire sur le compte, le plus urgent d’abord')}
              {th('Abonnés', 'followers', NUM)}
              {th('Reels', 'reels', NUM, 'Reels publiés aujourd’hui')}
              {th('Vues 24 h', 'views', NUM, 'Vues des Reels publiés ces 24 h')}
              {th('Tendance', undefined, undefined, 'Vues des 12 derniers Reels, du plus ancien au plus récent')}
              {th('Meilleur 72 h', 'best', undefined, 'Reel le plus vu des 72 dernières heures')}
              {th('Story CTA')}
              {th('Dernier post', 'last')}
              <th style={{ ...TH, borderTopRightRadius: 14 }} />
            </tr></thead>
            <tbody>
              {groups.flatMap(g => [groupBy !== 'none' ? groupHead(g) : null, ...(closed.has(g.key) ? [] : g.rows.map(line))])}
            </tbody>
          </table>
        </div>
      )}
      <div className="sf-m-hide" style={{ marginTop: 10, fontSize: 12, color: DIM }}>Clique un compte pour ouvrir sa fiche · clique un titre de colonne pour trier · coche des comptes pour lancer une action dessus · <span style={{ color: GOLD }}>partagé avec toute l’agence</span></div>

      {/* Fiche rendue dans <body> (portail) : dans l'application, un bloc parent animé décale tout élément « fixed », et la
          fiche s'ouvrait tout en haut de la page au lieu de rester à l'écran (bug vu par le propriétaire le 30/11/2026) */}
      {open && irtShown && createPortal(<Sheet r={open} entries={p.entries ?? []} onClose={() => setOpenKey(null)} canLaunch={!!p.onLaunch} onLaunch={k => { setOpenKey(null); launch(k, [open]) }} run={p.statusRun?.[open.key]} onStatus={p.onStatus ? () => p.onStatus!([{ device: open.device, name: open.name }]) : undefined} onLink={p.onLink ? url => p.onLink!(open.device, open.name, url) : undefined}
        repost={p.repostOf?.(open.user)} onStopRepost={p.onStopRepost ? () => p.onStopRepost!(open.user) : undefined}
        onNote={patch => void saveNote(p.scope, open.user, patch, p.byName ?? null).then(setNotes, () => toast('Note non enregistrée', 'bad'))} />, document.body)}
    </div>
  )
}

/** Fiche d'un compte : état, étiquette et note du manager, chiffres, derniers Reels, dernières automatisations. */
/** Pastille « État » : la portée du compte (stats), sauf si Instagram ne le recommande plus alors que sa portée va bien —
 *  un « OK » vert à côté de « Non recommandé par Instagram » se contredirait. null = rien à montrer. */
/** Badge « PRO » : compte professionnel VÉRIFIÉ (vu sur l'iPhone par ScaleFlow). Jamais de badge « pas pro » : le statut
 *  Instagram ne permet pas de le dire (04/12/2026 : il marquait « pas pro » des comptes tous professionnels). */
function proBadge(r: CrmRow): React.ReactNode {
  if (proState(r) !== true) return null
  return <span title="Compte professionnel, vérifié sur l’iPhone par ScaleFlow"
    style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 800, letterSpacing: '.04em', padding: '1px 5px', borderRadius: 5, color: '#93C5FD', boxShadow: 'inset 0 0 0 1px rgba(96,165,250,0.55)' }}>PRO</span>
}
function statePill(r: CrmRow): React.ReactNode {
  if (r.ig?.level === 'warn' && (r.health === 'ok' || r.health === 'unknown')) return <Pill color={BAD} title={`Non recommandé par Instagram : ${r.ig.issues.join(', ')}`}><Dot color={BAD} />Non recommandé</Pill>
  return r.health === 'unknown' ? null : <Pill color={HCOL[r.health]} title={HEALTH_LABEL[r.health]}><Dot color={HCOL[r.health]} />{HEALTH_SHORT[r.health]}</Pill>
}
function Sheet({ r, entries, onClose, onNote, onLaunch, canLaunch, onLink, run, onStatus, repost, onStopRepost }: { repost?: WinnerState; onStopRepost?: () => void; run?: StatusRun[string]; onStatus?: () => void; r: CrmRow; entries: IrtResultEntry[]; onClose: () => void; onNote: (p: { tag?: CrmTag | null; note?: string }) => void; onLaunch: (k: 'reel' | 'story' | 'warmup' | 'pro' | 'link') => void; canLaunch: boolean; onLink?: (url: string) => void }) {
  const [note, setNote] = useState(r.note?.note ?? '')
  // champ = lien écrit À LA MAIN ; vide, le compte utilise son lien automatique (domaine/nomducompte), montré en gris
  const manual = r.ctaManual ?? (r.ctaManual === undefined ? r.ctaLink ?? '' : ''), auto = !manual && r.ctaLink ? r.ctaLink : ''
  const [link, setLink] = useState(manual)
  useEffect(() => { setLink(manual) }, [r.key, manual]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setNote(r.note?.note ?? '') }, [r.key, r.note?.at]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const hist = useMemo(() => entries.filter(e => e.device === r.device && e.name.toLowerCase() === r.name.toLowerCase()).sort((a, b) => b.at - a.at).slice(0, 10), [entries, r.device, r.name])
  const reels = (r.s?.recent ?? []).slice(0, 12)
  const box = (label: string, v: React.ReactNode, sub?: string, color = INK) => (
    <div style={{ padding: '10px 12px', borderRadius: 11, border: `1px solid ${EDGE}`, background: '#101012', minWidth: 0 }}>
      <div style={{ fontSize: 11, color: MUTED }}>{label}</div>
      <div style={{ marginTop: 3, fontSize: 19, fontWeight: 700, color, fontVariantNumeric: 'tabular-nums' }}>{v}</div>
      {sub && <div style={{ fontSize: 11, color: DIM, marginTop: 1 }}>{sub}</div>}
    </div>
  )
  const head = (t: string) => <div style={{ margin: '18px 0 8px', fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: MUTED }}>{t}</div>
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.55)', display: 'flex', justifyContent: 'flex-end' }}>
      <div onClick={e => e.stopPropagation()} className="sf-sheet" style={{ width: 'min(480px, 100vw)', height: '100%', overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box', background: '#0C0C0E', borderLeft: `1px solid ${EDGE}`, boxShadow: '-30px 0 60px -30px rgba(0,0,0,.9)', padding: '18px 18px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar name={r.name} size={46} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <a data-no-tr href={`https://www.instagram.com/${r.user}/`} target="_blank" rel="noreferrer" style={{ fontSize: 17, fontWeight: 700, color: INK, textDecoration: 'none' }}>{r.name} <span style={{ fontSize: 12, color: DIM }}>↗</span></a>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}><span data-no-tr>{r.phone}</span>{r.market ? ` · ${mLabel(r.market)}` : ''}{r.days != null ? ` · ${r.exact ? '' : '≥ '}${r.days} j` : ''}</div>
          </div>
          <CopyIgLink name={r.name} label />
          <button onClick={onClose} title="Fermer" aria-label="Fermer" style={{ ...BTN, width: 40, height: 40, padding: 0, fontSize: 15, flexShrink: 0 }}>✕</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
          {statePill(r)}
          {r.todo.map(t => <Pill key={t.k} color={t.color}>{t.label}</Pill>)}
          {!r.todo.length && r.s && <Pill color={OK}>✓ rien à faire</Pill>}
        </div>
        {r.err && <div data-no-tr style={{ marginTop: 8, fontSize: 12, color: BAD }}>{r.err}</div>}

        {canLaunch && r.health !== 'banned' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          <button style={GOLD_BTN} onClick={() => onLaunch('reel')}>🎬 Poster un Reel</button>
          <button style={GOLD_BTN} onClick={() => onLaunch('story')}>🔗 Story CTA</button>
          <button style={BTN} onClick={() => onLaunch('warmup')}>🔥 Warm-up</button>
          {proState(r) !== true && <button style={{ ...BTN, color: '#93C5FD', borderColor: 'rgba(96,165,250,0.5)' }} title="Passe tout de suite ce compte en compte professionnel (type Creator), nécessaire pour le Reel d’essai (Trial). Ni la photo ni la bio ne changent." onClick={() => onLaunch('pro')}>💼 Passer en pro</button>}
          {r.ctaLink && <button style={BTN} title="Ajoute tout de suite le lien CTA de ce compte dans les liens de son profil Instagram. Rien n’est fait si le lien y est déjà ; un autre lien n’est jamais retiré." onClick={() => onLaunch('link')}>🔗 Lien en bio</button>}
        </div>}

        {head('Suivi du manager')}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {CRM_TAGS.map(t => { const on = r.note?.tag === t.k; return (
            <button key={t.k} onClick={() => onNote({ tag: on ? null : t.k })} style={{ ...BTN, height: 30, color: on ? t.color : MUTED, borderColor: on ? `${t.color}88` : FIELD_EDGE, background: on ? `${t.color}1A` : FIELD_BG, fontWeight: on ? 700 : 500 }}>{t.icon} {t.label}</button>
          ) })}
        </div>
        <textarea value={note} onChange={e => setNote(e.target.value)} onBlur={() => { if (note !== (r.note?.note ?? '')) onNote({ note }) }} placeholder="Note pour l’équipe : pourquoi on le surveille, ce qui a été décidé…" rows={3}
          style={{ marginTop: 8, width: '100%', boxSizing: 'border-box', padding: '9px 11px', borderRadius: 10, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 13, lineHeight: 1.5, resize: 'vertical', fontFamily: 'inherit' }} />
        {r.note && <div style={{ marginTop: 4, fontSize: 11, color: DIM }}>{`Modifié ${ago(new Date(r.note.at).toISOString())}`}{r.note.by ? <> · <span data-no-tr>{r.note.by}</span></> : null}</div>}

        {onLink && <>
          {head('Lien CTA de la Story')}
          <input data-no-tr value={link} onChange={e => setLink(e.target.value.replace(/^\s*https?:\/\//i, ''))} onBlur={() => { if (link.trim() !== manual) onLink(link.trim()) }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} placeholder={auto ? `auto : ${auto}` : 'mon-lien.com/compte'}
            style={{ width: '100%', boxSizing: 'border-box', height: 34, padding: '0 11px', borderRadius: 10, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 13 }} />
        </>}
        {r.ctaLink && (() => { const t = bioLinkText(r.s?.bio, r.s?.at, r.bioMark, r.ctaLink, r.gms); return (
          <div style={{ marginTop: 8, display: 'grid', gap: 3, fontSize: 12.5, color: MUTED, lineHeight: 1.5 }}>
            <span>Lien en bio : <b style={{ color: INK, fontWeight: 600 }}>{t.bio}</b></span>
            <span>Page du lien : <b style={{ color: INK, fontWeight: 600 }}>{t.page}</b></span>
          </div>) })()}

        {head('Chiffres')}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
          {box('Abonnés', shortNum(r.followers))}
          {box('Reels du jour', r.reels, undefined, r.reels ? OK : INK)}
          {box('Vues 24 h', r.s && !r.s.missing ? shortNum(r.views24) : '—')}
          {box('Meilleur 72 h', r.best ? shortNum(r.best.views) : '—', undefined, r.tier?.color ?? INK)}
        </div>

        {repost && <>
          {head('Winner reposté chaque jour')}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5, color: INK, lineHeight: 1.5 }}>
            <a href={reelUrl(repost.code)} target="_blank" rel="noreferrer" style={{ color: GOLD, fontWeight: 650, textDecoration: 'none' }}>{`${shortNum(repost.views)} vues`}</a>
            {repost.ratio > 0 && <span style={{ color: MUTED }}>{`×${repost.ratio >= 10 ? Math.round(repost.ratio) : Math.round(repost.ratio * 10) / 10} par rapport à ses autres Reels`}</span>}
            {repost.status === 'active'
              ? <Pill color={GOLD}>{repost.reposts.some(e => !e.lost) ? `🔁 ${repost.reposts.filter(e => !e.lost).length} repost(s)` : '🔁 pas encore reposté'}</Pill>
              : <Pill color={MUTED}>{`Arrêté : ${repost.why ?? 'fini'}`}</Pill>}
            {repost.status === 'active' && onStopRepost && <button style={{ ...BTN, height: 28, fontSize: 12 }} onClick={onStopRepost}>Arrêter les reposts</button>}
          </div>
          {repost.reposts.some(e => e.code) && <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 12, color: MUTED }}>
            {repost.reposts.filter(e => e.code).slice(-8).map(e => <a key={e.at} href={reelUrl(e.code!)} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
              <Pill color={e.ok === false ? '#F87171' : e.ok ? '#4ADE80' : MUTED}>{`${shortNum(e.views ?? 0)}${e.ok === false ? ' ✗' : e.ok ? ' ✓' : ''}`}</Pill></a>)}
          </div>}
        </>}
        {head('Statut Instagram')}
        {onStatus && <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <button style={{ ...BTN, height: 30, opacity: run?.s === 'wait' || run?.s === 'run' ? 0.6 : 1 }} disabled={run?.s === 'wait' || run?.s === 'run'} onClick={onStatus}
            title="iRemoTech vérifie le statut de ce compte, environ 2 minutes. Ne touche pas à l’iPhone pendant ce temps.">{run?.s === 'run' ? '🩺 Lecture en cours…' : run?.s === 'wait' ? '🩺 En attente…' : '🩺 Lire le statut maintenant'}</button>
          {run?.s === 'run' && <span style={{ fontSize: 12, color: GOLD }}>iRemoTech pilote l’iPhone, environ 2 min : n’y touche pas</span>}
          {run?.s === 'wait' && <span style={{ fontSize: 12, color: MUTED }}>{run.msg ?? 'un autre compte de cet iPhone passe d’abord'}</span>}
          {run?.s === 'err' && <span data-no-tr style={{ fontSize: 12, color: BAD }}>{run.msg}</span>}
        </div>}
        {run?.s === 'err' && run.url && <div style={{ margin: '-2px 0 8px', fontSize: 12, color: MUTED, lineHeight: 1.5 }}>
          Ajoute ce compte sur la page de l’iPhone dans iRemoTech (même nom que sur Instagram), puis relance la lecture. <a href={run.url} target="_blank" rel="noreferrer" style={{ color: GOLD, fontWeight: 600 }}>Ouvrir l’iPhone sur iRemoTech ↗</a>
        </div>}
        {!r.ig ? <div style={{ fontSize: 12.5, color: DIM }}>Pas encore lu : le scan quotidien du serveur le lit pour chaque compte.{proState(r) === true && <span style={{ display: 'block', marginTop: 6 }}><Pill color={MUTED}>Compte professionnel</Pill></span>}</div> : <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Pill color={r.ig.level === 'warn' ? BAD : r.ig.level === 'ok' ? OK : MUTED}>{r.ig.level === 'warn' ? '⚠ Non recommandé par Instagram' : r.ig.level === 'ok' ? '✓ Sain' : 'Rien de lisible'}</Pill>
            {proState(r) === true && <Pill color={MUTED}>Compte professionnel</Pill>}
            <span style={{ fontSize: 12, color: DIM }}>{`lu ${ago(new Date(r.ig.at).toISOString())}`}</span>
          </div>
          {r.ig.level === 'warn' && <div style={{ marginTop: 6, fontSize: 12.5, color: '#FCA5A5', lineHeight: 1.5 }}>{r.ig.issues.join(' · ')}</div>}
          {r.ig.others.length > 0 && <div style={{ marginTop: 6, fontSize: 12, color: DIM, lineHeight: 1.5 }}>{`À noter, sans alerte : ${r.ig.others.join(' · ')}`}</div>}
        </>}

        {head('Derniers Reels')}
        {!reels.length ? <div style={{ fontSize: 12.5, color: DIM }}>Aucun Reel lu pour ce compte.</div> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 7 }}>
            {reels.map((x, i) => { const t = tierOf(x.views); const inner = (
              <div style={{ position: 'relative', aspectRatio: '9 / 14', borderRadius: 9, overflow: 'hidden', background: 'linear-gradient(160deg, #1A1A1F, #101013)', border: `1px solid ${t ? `${t.color}99` : EDGE}` }}>
                {x.thumb ? <img src={x.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 18, opacity: 0.3 }}>🎬</span>}
                <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '14px 6px 4px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.85))' }}>
                  <span style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: t?.color ?? '#fff', fontVariantNumeric: 'tabular-nums' }}>{shortNum(x.views)}</span>
                  <span style={{ display: 'block', fontSize: 9.5, color: 'rgba(255,255,255,0.7)' }}>{since(x.at)}</span>
                </span>
              </div>)
              return x.code ? <a key={i} href={reelUrl(x.code)} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>{inner}</a> : <div key={i}>{inner}</div> })}
          </div>
        )}

        {head('Dernières automatisations')}
        {!hist.length ? <div style={{ fontSize: 12.5, color: DIM }}>Aucune automatisation ces 90 derniers jours.</div> : hist.map((e, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '6px 0', borderTop: i ? `1px solid ${EDGE}` : 'none', fontSize: 12.5 }}>
            <span style={{ color: e.ok ? OK : BAD, fontWeight: 700, width: 12 }}>{e.ok ? '✓' : '✗'}</span>
            <span style={{ color: INK, width: 104, flex: 'none' }}>{ACT_LABEL[e.action as IrtAction] ?? e.action}</span>
            <span data-no-tr style={{ flex: 1, minWidth: 0, color: e.ok ? DIM : '#FCA5A5', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.error ?? undefined}>{e.ok ? '' : e.error ?? ''}</span>
            <span style={{ color: DIM, flex: 'none' }}>{since(e.at)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Accueil : « À traiter aujourd'hui » (les segments qui demandent une action, du plus urgent au moins urgent) et un
 *  résumé par marché. Un clic ouvre le suivi des comptes sur le bon segment ou le bon marché. */
export function CrmInbox(p: Pick<CrmProps, 'scope' | 'accounts' | 'igstats' | 'entries' | 'loading' | 'reading'> & { onOpen: (seg: SegKey, market?: Market | null) => void; phonesDown?: number; onPhones?: () => void }) {
  const { rows } = useCrmRows(p)
  const counts = useMemo(() => segmentCounts(rows), [rows])
  const markets = useMemo(() => groupRows(rows, 'market', mLabel), [rows])
  const items = (['problem', 'watch', 'idle', 'noreel', 'nocta', 'winner'] as SegKey[]).map(k => ({ s: SEGMENTS.find(x => x.k === k)!, n: counts[k] })).filter(x => x.n > 0)
  const row = (icon: string, label: string, hint: string, n: number, color: string, onClick?: () => void) => (
    <div key={label} role="button" className="pol-row" onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderTop: `1px solid ${EDGE}`, cursor: onClick ? 'pointer' : 'default' }}>
      <span style={{ fontSize: 17, width: 24, textAlign: 'center' }}>{icon}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: INK }}>{label}</span>
        <span style={{ display: 'block', fontSize: 11.5, color: DIM }}>{hint}</span>
      </span>
      <span style={{ fontSize: 20, fontWeight: 700, color, fontVariantNumeric: 'tabular-nums' }}>{n}</span>
      <span style={{ color: DIM }}>›</span>
    </div>
  )
  const stat = (icon: string, v: React.ReactNode, title: string, color = MUTED) => <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, color, fontVariantNumeric: 'tabular-nums' }}><span style={{ fontSize: 12 }}>{icon}</span>{v}</span>
  // données partagées pas encore arrivées : pas de compteurs provisoires (ils changeaient 2 secondes plus tard)
  if (p.loading) return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14, marginBottom: 20, alignItems: 'start' }}>
      <CrmSkeleton rows={3} label="🧭 À traiter aujourd’hui — chargement…" />
      <CrmSkeleton rows={3} label="🌍 Par marché — chargement…" />
    </div>
  )
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14, marginBottom: 20, alignItems: 'start' }}>
      <div className="pol-card" style={{ borderRadius: 14, border: `1px solid ${EDGE}`, background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>🧭 À traiter aujourd’hui</span>
          <span style={{ fontSize: 12, color: DIM }}>{`${rows.length} compte(s) suivis`}</span>
          <ReadingNote r={p.reading} />
          <button style={{ ...BTN, height: 28, fontSize: 12, marginLeft: 'auto' }} onClick={() => p.onOpen('all')}>Tous les comptes ›</button>
        </div>
        {(p.phonesDown ?? 0) > 0 && row('🚨', 'iPhones hors ligne', 'leurs comptes ne peuvent pas être faits', p.phonesDown!, BAD, p.onPhones)}
        {items.map(x => row(x.s.icon, x.s.label, x.s.hint, x.n, x.s.color, () => p.onOpen(x.s.k)))}
        {!items.length && !(p.phonesDown ?? 0) && <div style={{ padding: '14px', borderTop: `1px solid ${EDGE}`, fontSize: 13, color: rows.length ? OK : MUTED }}>{rows.length ? '✓ Rien à traiter : tous les comptes sont à jour.' : 'Aucun compte suivi pour l’instant : détecte les comptes de tes iPhones.'}</div>}
      </div>
      <div className="pol-card" style={{ borderRadius: 14, border: `1px solid ${EDGE}`, background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>🌍 Par marché</span>
          <span style={{ fontSize: 12, color: DIM }}>aujourd’hui</span>
        </div>
        {!rows.length && <div style={{ padding: '14px', borderTop: `1px solid ${EDGE}`, fontSize: 13, color: MUTED }}>Aucun compte suivi pour l’instant.</div>}
        {markets.filter(g => g.rows.length).map(g => (
          <div key={g.key} role="button" className="pol-row" onClick={() => p.onOpen('all', g.market ?? null)} style={{ padding: '11px 14px', borderTop: `1px solid ${EDGE}`, cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>{g.label}</span>
              <span style={{ fontSize: 12, color: DIM }}>{`${g.sum.n} compte(s)`}</span>
              {g.sum.problems > 0 && <span style={{ fontSize: 11.5, fontWeight: 700, color: BAD }}>{`⚠ ${g.sum.problems}`}</span>}
              <span style={{ marginLeft: 'auto', color: DIM }}>›</span>
            </div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 6 }}>
              {stat('🎬', `${g.sum.reels} Reel(s)`, 'Reels publiés aujourd’hui', g.sum.reels ? OK : DIM)}
              {stat('👁', `${shortNum(g.sum.views)} vues`, 'Vues des Reels des dernières 24 h')}
              {stat('🔗', `${g.sum.cta}/${g.sum.n} Story CTA`, 'Story CTA faites', g.sum.cta === g.sum.n ? OK : '#FBBF24')}
              {g.sum.winners > 0 && stat('🏆', `${g.sum.winners} winner(s)`, 'Comptes avec un Reel à 10 000 vues et plus', GOLD)}
            </div>
            <div style={{ marginTop: 7, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}><div style={{ width: `${g.sum.n ? Math.round(100 * g.sum.cta / g.sum.n) : 0}%`, height: '100%', borderRadius: 99, background: g.sum.cta === g.sum.n ? OK : '#FBBF24' }} /></div>
          </div>
        ))}
      </div>
    </div>
  )
}
