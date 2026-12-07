// iRemoTech : sessions lancées SUR LE SERVEUR (PC éteint). Deux formes :
//  · compacte (sous chaque bouton « Lancer », Accueil) : les dernières sessions, avancement et journal ;
//  · page « Serveur » (`full`) : état et charge des serveurs, chiffres du jour, toutes les sessions avec filtres,
//    résultats compte par compte, relance des tâches ratées, sessions programmées (lancer maintenant / annuler).
// Visible par toute l'agence. Les résultats par compte vont aussi dans la page Résultats.
import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useIrtVisible } from '@/lib/irtVisible'
import {
  listServerRuns, fetchServerLogs, cancelServerRun, startServerRunNow, rescheduleServerRun, relaunchFailed, resumeInterrupted, deleteServerRun, listWorkers, phoneProgress, failedJobs, runStats, ignoredOf, listDrift, phoneCounts, plannedOf,
  listRoutines, setRoutineEnabled, setRoutineOpt, setRoutineTime, fireRoutineNow, deleteRoutine, saveRoutine, phoneAlerts,
  type ServerRun, type ServerLog, type WorkerInfo, type Routine, runDiagnostic } from '@/lib/irtServer'
import IrtRoutineInfo from '@/components/IrtRoutineInfo'
import { describeRhythm, describeSeries, nextRun, ROUTINE_LABEL, fmtZoned, PARIS, parisInputToUtc, utcToParisInput, SCAN_STATUS_STOP } from '@/lib/irtRoutine'
import { ServerTimeline, ServerFailures } from '@/components/IrtServerDay'
import IrtServerPlan from '@/components/IrtServerPlan'
import { confirmDialog, toast } from '@/lib/ui'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.07)', OK = '#4ADE80', BAD = '#F87171', BLUE = '#60A5FA', GOLD = '#E9C46A'
const btn: CSSProperties = { height: 28, padding: '0 10px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 500, background: '#161618', border: '1px solid rgba(255,255,255,0.09)', color: '#E4E4E7', whiteSpace: 'nowrap' }
const STATUS: Record<ServerRun['status'], { t: string; c: string }> = {
  scheduled: { t: 'Programmée', c: '#C4B5FD' }, queued: { t: 'En attente du serveur', c: '#FCD34D' }, running: { t: 'En cours', c: BLUE },
  done: { t: 'Terminée', c: OK }, failed: { t: 'Interrompue', c: BAD }, cancelled: { t: 'Arrêtée', c: MUTED },
}
const KIND_ICON: Record<string, string> = { reel: '🎬', carousel: '🖼', story: '🔗', setup: '🪪', warmup: '🔥', scan: '🔍' }
const ago = (iso: string) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : new Date(iso).toLocaleDateString() }
const dur = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` }
const inTime = (iso: string) => { const ms = Date.parse(iso) - Date.now(); return ms <= 0 ? 'maintenant' : `dans ${dur(ms)}` }
// heures programmées affichées à l'heure de PARIS (celle qui a été saisie), quel que soit l'ordinateur
const clock = (iso: string) => fmtZoned(Date.parse(iso))

function Kpi({ label, value, sub, color = INK, bar }: { label: string; value: React.ReactNode; sub?: React.ReactNode; color?: string; bar?: number }) {
  return (
    <div className="pol-card" style={{ minWidth: 0, padding: '14px 16px', borderRadius: 14, background: 'linear-gradient(180deg, #141417 0%, #101012 100%)', border: `1px solid ${EDGE}`, boxShadow: '0 12px 30px -24px rgba(0,0,0,.9)' }}>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: MUTED, letterSpacing: '.02em' }}>{label}</div>
      <div style={{ marginTop: 6, fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1, color, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {bar != null && <div style={{ marginTop: 8, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}><div style={{ width: `${Math.round(Math.max(0, Math.min(1, bar)) * 100)}%`, height: '100%', borderRadius: 99, background: color }} /></div>}
      {sub && <div style={{ marginTop: 6, fontSize: 11.5, color: DIM }}>{sub}</div>}
    </div>
  )
}
/** Jauge (processeur / mémoire) : verte, puis dorée à 70 %, rouge à 90 %. */
function Gauge({ label, pct }: { label: string; pct: number | null }) {
  const c = pct == null ? DIM : pct >= 90 ? BAD : pct >= 70 ? GOLD : OK
  return (
    <div style={{ flex: 1, minWidth: 120 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: MUTED }}><span>{label}</span><b style={{ color: c, fontVariantNumeric: 'tabular-nums' }}>{pct == null ? '—' : `${pct} %`}</b></div>
      <div style={{ marginTop: 5, height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}><div style={{ width: `${pct ?? 0}%`, height: '100%', borderRadius: 99, background: c, transition: 'width .8s' }} /></div>
    </div>
  )
}

/** Session encore utile sous un bouton « Lancer » : en cours / en attente / programmée, ou finie depuis moins de 30 min. */
const fresh = (r: ServerRun) => r.status === 'running' || r.status === 'queued' || r.status === 'scheduled' || (!!r.finished_at && Date.now() - Date.parse(r.finished_at) < 30 * 60_000)
type Filter = 'all' | 'live' | 'scheduled' | 'done' | 'bad'
const FILTERS: { k: Filter; l: string }[] = [{ k: 'all', l: 'Toutes' }, { k: 'live', l: 'En cours' }, { k: 'scheduled', l: 'Programmées' }, { k: 'done', l: 'Terminées' }, { k: 'bad', l: 'Interrompues' }]
const inFilter = (r: ServerRun, f: Filter) => f === 'all' ? true : f === 'live' ? r.status === 'running' || r.status === 'queued' : f === 'scheduled' ? r.status === 'scheduled' : f === 'done' ? r.status === 'done' : r.status === 'failed' || r.status === 'cancelled'

/** Série (« toutes les 3 h, 5 fois ») dont le dernier passage est parti : plus rien ne se lancera. */
const seriesEnded = (r: Routine): boolean => !!r.def.every && nextRun(r.def, Date.now()) == null && !(r.state.next && Date.parse(r.state.next) > Date.now() - 3 * 3600_000)

/** Même contenu (listes de sessions / serveurs / routines relues toutes les quelques secondes). */
const sameRuns = (a: unknown, b: unknown) => { try { return JSON.stringify(a) === JSON.stringify(b) } catch { return false } }
export default function IrtServerRuns({ scope, refreshKey, limit = 6, full = false, byName = null, onOpenServer, onNewRoutine }: {
  scope: { orgId: string | null; userId: string }; refreshKey: number; limit?: number
  full?: boolean                    // page « Serveur » complète
  byName?: string | null            // nom affiché de la personne (relances)
  onOpenServer?: () => void         // forme compacte : lien « Tout voir » vers la page Serveur
  onNewRoutine?: () => void         // page Serveur : ouvre l'écran de lancement pour créer une routine
}) {
  const [runs, setRuns] = useState<ServerRun[] | null | undefined>(undefined)   // undefined = pas encore chargé (rien n'est affiché : pas de flash)
  const [workers, setWorkers] = useState<WorkerInfo[] | null>(null)
  const [routines, setRoutines] = useState<Routine[]>([])
  const [openRoutine, setOpenRoutine] = useState<string | null>(null)   // routine dépliée (marché, dossier, comptes, réglages)
  const [showEnded, setShowEnded] = useState(false)   // séries terminées : masquées (demande du propriétaire, 05/12/2026 : « quand c'est fini ça doit disparaître »)
  const [scanAt, setScanAt] = useState('04:00')   // heure du scan quotidien : statuts limités à 50 comptes / h → ~3 h, à finir avant les VA
  const [open, setOpen] = useState<string | null>(null)
  const picked = useRef(false)          // l'utilisateur a choisi lui-même la session ouverte → plus d'ouverture auto
  const [logs, setLogs] = useState<ServerLog[]>([])
  const [raw, setRaw] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [busy, setBusy] = useState<string | null>(null)
  // reprogrammer : session ouverte dans le petit formulaire (« move » = programmée / en attente, « resume » = reprise plus tard)
  const [resched, setResched] = useState<{ id: string; mode: 'move' | 'resume'; at: string } | null>(null)
  const [tickN, setTickN] = useState(0)
  const lastId = useRef(0)
  const allLines = useRef<string[]>([])   // journal ENTIER de la session ouverte (les lignes affichées sont limitées aux 3 000 dernières)
  const [logN, setLogN] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  // iRemoTech caché derrière un autre espace, ou onglet en arrière-plan : on ne relit rien (audit du 07/12/2026)
  const irtShown = useIrtVisible()
  const shownRef = useRef(irtShown); shownRef.current = irtShown
  const awake = () => shownRef.current && document.visibilityState === 'visible'
  const anyLive = !!runs?.some(x => x.status === 'running' || x.status === 'queued')

  useEffect(() => {
    let alive = true, busy = false
    const tick = (force = false) => {
      if (busy || (!force && !awake())) return
      busy = true
      void listServerRuns(scope, full ? 60 : limit).then(r => {
        if (!alive) return
        setRuns(cur => sameRuns(cur, r) ? cur : r)
        // ouverture auto de la session en cours la plus récente (sinon la dernière lancée il y a moins d'1 h)
        if (full && !picked.current && r?.length) {
          const live = r.find(x => x.status === 'running' || x.status === 'queued') ?? r.find(x => x.status !== 'scheduled' && Date.now() - Date.parse(x.created_at) < 3600_000)
          if (live) setOpen(o => o ?? live.id)
        }
      }).finally(() => { busy = false })
      if (full) { void listWorkers().then(w => { if (alive) setWorkers(cur => sameRuns(cur, w) ? cur : w) }); void listRoutines(scope).then(r => { if (alive) setRoutines(cur => sameRuns(cur, r) ? cur : r) }, () => undefined) }
    }
    tick(true)
    // toutes les 4 s pendant qu'une session tourne, sinon toutes les 20 s
    const t = setInterval(() => tick(), anyLive ? 4000 : 20_000)
    return () => { alive = false; clearInterval(t) }
  }, [scope.orgId, scope.userId, refreshKey, limit, full, tickN, anyLive, irtShown]) // eslint-disable-line react-hooks/exhaustive-deps

  // journal de la session ouverte, en direct (toutes les 3 s)
  useEffect(() => {
    setLogs([]); lastId.current = 0; allLines.current = []; setLogN(0)
    if (!open) return
    let alive = true
    // TOUT le journal est lu d'un trait à l'ouverture (500 lignes par appel), puis seulement les nouvelles lignes : les
    // pastilles par iPhone et les comptes ignorés se comptent sur le journal entier (`allLines`), pas sur ce qui est affiché
    let pulling = false
    const pull = async (force = false) => {
      if (pulling || (!force && !awake())) return
      pulling = true
      // lignes ajoutées en UNE fois à la fin (avant : un affichage par page de 500 lignes, chacun relisant tout le journal)
      const got: ServerLog[] = []
      try {
        for (let k = 0; k < 80 && alive; k++) {
          const rows = await fetchServerLogs(open, lastId.current)
          if (!alive || !rows.length) break
          lastId.current = rows[rows.length - 1].id
          for (const r of rows) { got.push(r); allLines.current.push(r.line) }
          if (rows.length < 500) break
        }
      } finally { pulling = false }
      if (!alive || !got.length) return
      setLogs(l => l.concat(got).slice(-3000)); setLogN(allLines.current.length)
      requestAnimationFrame(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight })
    }
    void pull(true)
    const t = setInterval(() => void pull(), 3000)
    return () => { alive = false; clearInterval(t) }
  }, [open])

  // analyses du journal ENTIER refaites seulement quand des lignes arrivent (avant : à chaque affichage, toutes les 3-4 s)
  const openPhones = useMemo(() => (open ? phoneProgress(allLines.current) : []), [open, logN])
  const openDrift = useMemo(() => (open ? listDrift(allLines.current) : []), [open, logN])

  if (runs === undefined) return full ? <div style={{ padding: 22, color: MUTED, fontSize: 13 }}>Chargement…</div> : null
  if (runs === null) return full ? <div style={{ padding: 22, borderRadius: 14, border: `1px dashed rgba(255,255,255,0.12)`, color: MUTED, fontSize: 13 }}>Les tables du serveur ne sont pas encore créées dans Supabase (SQL 20261125_irt_server.sql).</div> : null
  if (!full) {
    if (!runs.some(fresh)) return null
  }

  const act = async (id: string, fn: () => Promise<void>) => { setBusy(id); try { await fn() } finally { setBusy(null); setTickN(n => n + 1) } }
  const shown = full ? runs.filter(r => inFilter(r, filter)) : runs.filter(fresh)
  const active = runs.filter(r => r.status === 'running' || r.status === 'queued').length
  const st24 = runStats(runs, Date.now() - 864e5)
  const online = (workers ?? []).filter(w => w.online)

  const plannedLabel = (r: ServerRun) => { const n = plannedOf(r); return n != null ? `${n} prévu(s)` : 'ceux prévus' }
  const runRow = (r: ServerRun) => {
    const st = STATUS[r.status] ?? STATUS.queued, p = r.progress ?? {}
    const live = r.status === 'running' || r.status === 'queued'
    const total = p.total ?? 0, done = p.done ?? 0, ok = p.ok ?? 0, ko = Math.max(0, done - ok)
    const isOpen = open === r.id
    // réussis / ratés par iPhone : d'après les résultats par tâche quand ils sont complets (exacts tout de suite), sinon le journal
    const exact = (p.results?.length ?? 0) >= done && done > 0 ? phoneCounts(p.results) : null
    const phones = isOpen ? openPhones.map(ph => { const c = exact?.get(ph.phone); return c ? { ...ph, ok: c.ok, fail: c.fail } : ph }) : []
    // posts ignorés : compte prévu introuvable sur l'iPhone (le total baisse, le titre garde le nombre prévu)
    const ignored = ignoredOf(r)
    const drift = isOpen ? openDrift : []
    const missing = p.skipped?.length ? p.skipped : drift.flatMap(d => d.missing.map(x => ({ p: d.phone, n: x.n, c: x.c })))
    const extra = drift.flatMap(d => d.extra.map(n => ({ p: d.phone, n })))
    const { retry, check } = failedJobs(p.results)
    const finished = r.status === 'done' || r.status === 'failed' || r.status === 'cancelled'
    // interrompue (serveur redémarré) ou arrêtée avant la fin : « Reprendre » relance tout ce qui n'a pas été fait
    const resumable = (r.status === 'failed' || r.status === 'cancelled') && total > 0 && done < total && !p.resumedAt
    const late = r.status === 'scheduled' && p.runAt && Date.parse(p.runAt) < Date.now() - 120_000
    const when = r.status === 'scheduled' && p.runAt ? `${clock(p.runAt)} · ${inTime(p.runAt)}`
      : r.started_at ? (r.finished_at ? `${clock(r.started_at)} · ${dur(Date.parse(r.finished_at) - Date.parse(r.started_at))}` : `depuis ${dur(Date.now() - Date.parse(r.started_at))}`) : ago(r.created_at)
    return (
      <div key={r.id} id={`srv-run-${r.id}`} style={{ borderTop: `1px solid ${EDGE}` }}>
        <div className="pol-row" onClick={() => { picked.current = true; setOpen(isOpen ? null : r.id) }} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px', cursor: 'pointer' }}>
          <span className={live ? 'pol-live' : undefined} style={{ width: 9, height: 9, borderRadius: 99, background: st.c, flex: 'none' }} />
          <span style={{ fontSize: 13, color: INK, fontWeight: 600 }} data-no-tr>{`${KIND_ICON[r.kind ?? ''] ?? '☁'} ${r.title ?? 'Session'}`}</span>
          <span style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99, color: st.c, background: `${st.c}1A`, border: `1px solid ${st.c}33` }}>{r.cancel_requested && r.status === 'running' ? 'Arrêt demandé…' : st.t}</span>
          <span style={{ fontSize: 11.5, color: DIM }} data-no-tr>{[r.created_by_name, when].filter(Boolean).join(' · ')}</span>
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {r.status !== 'scheduled' && (
              <span style={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums', color: MUTED }}>
                <b style={{ color: OK }}>{`✓ ${ok}`}</b>{ko > 0 && <b style={{ color: BAD, marginLeft: 8 }}>{`✗ ${ko}`}</b>}<span style={{ marginLeft: 8 }}>{`${done}/${total}`}</span>
                {ignored > 0 && <b title="Posts prévus mais pas tentés : leur compte n’est plus sur l’iPhone (déconnecté, banni ou renommé). Ouvre la session pour voir lesquels." style={{ marginLeft: 8, color: GOLD }}>{`🔎 ${ignored} ignoré(s)`}</b>}
              </span>
            )}
            {r.status === 'scheduled' && <button type="button" style={btn} disabled={busy === r.id} onClick={e => { e.stopPropagation(); void act(r.id, () => startServerRunNow(r)) }}>▶ Lancer maintenant</button>}
            {(r.status === 'scheduled' || (r.status === 'queued' && !r.cancel_requested)) && <button type="button" style={btn} disabled={busy === r.id} title="Choisir une autre heure de lancement (heure de Paris)"
              onClick={e => { e.stopPropagation(); setResched({ id: r.id, mode: 'move', at: utcToParisInput(p.runAt ? Date.parse(p.runAt) : Date.now() + 3600e3) }) }}>🕒 Reprogrammer</button>}
            {resumable && <button type="button" style={btn} disabled={busy === r.id} title="Reprendre cette session à une heure choisie (heure de Paris)"
              onClick={e => { e.stopPropagation(); setResched({ id: r.id, mode: 'resume', at: utcToParisInput(Date.now() + 3600e3) }) }}>🕒 Reprendre plus tard</button>}
            {resumable && <button type="button" style={{ ...btn, color: GOLD, borderColor: 'rgba(233,196,106,0.4)', background: 'rgba(233,196,106,0.1)' }} disabled={busy === r.id}
              title="Nouvelle session avec tout ce qui n’a pas été fait. Les posts réussis ne sont jamais refaits. Le post qui était en cours sur chaque iPhone au moment de la coupure n’est pas relancé (il est peut-être parti) : à vérifier."
              onClick={e => { e.stopPropagation(); void confirmDialog({ title: 'Reprendre cette session ?', text: 'Une nouvelle session refait tout ce qui n’a pas été fait. Les posts réussis ne sont jamais refaits. Le post qui était en cours sur chaque iPhone au moment de la coupure n’est pas relancé : il est peut-être parti, vérifie ces comptes.', confirmLabel: 'Reprendre' }).then(y => { if (y) void act(r.id, async () => {
                const out = await resumeInterrupted(scope, r, byName)
                const chk = out.check?.length ? ` · à vérifier (post en cours à la coupure) : ${out.check.slice(0, 6).map(c => `${c.container} (${c.phone})`).join(', ')}${out.check.length > 6 ? '…' : ''}` : ''
                toast(out.ok ? `Reprise lancée : ${out.n} tâche(s)${chk}` : `Reprise impossible : ${out.error}${chk}`, out.ok ? 'ok' : 'bad')
              }) }) }}>{`↻ Reprendre (${total - done} restante(s))`}</button>}
            {p.resumedAt && <span style={{ fontSize: 11.5, fontWeight: 600, color: DIM }}>↻ reprise lancée</span>}
            {finished && !resumable && !p.resumedAt && retry.length > 0 && <button type="button" style={{ ...btn, color: GOLD, borderColor: 'rgba(233,196,106,0.4)', background: 'rgba(233,196,106,0.1)' }} disabled={busy === r.id}
              title="Nouvelle session avec seulement les tâches ratées. Celles dont le bouton de publication a été touché ne sont jamais relancées (le post est peut-être parti)."
              onClick={e => { e.stopPropagation(); void act(r.id, async () => { const out = await relaunchFailed(scope, r, byName); toast(out.ok ? `${out.n} tâche(s) relancée(s) sur le serveur` : `Relance impossible : ${out.error}`, out.ok ? 'ok' : 'bad') }) }}>{`↻ Relancer les ${retry.length} raté(s)`}</button>}
            {(live || r.status === 'scheduled') && !r.cancel_requested && <button type="button" style={{ ...btn, color: BAD }} onClick={e => { e.stopPropagation(); void confirmDialog(r.status === 'running' ? { title: 'Arrêter cette session ?', text: 'Le post en cours se termine, puis le serveur s’arrête.', confirmLabel: 'Arrêter', danger: true } : { title: 'Annuler cette session ?', text: 'Elle n’a pas encore commencé : rien ne sera lancé.', confirmLabel: 'Annuler la session', danger: true }).then(y => { if (y) void act(r.id, () => cancelServerRun(r)) }) }}>{r.status === 'running' ? '■ Arrêter' : '✕ Annuler'}</button>}
            {finished && <button type="button" title="Supprimer cette session de la liste" aria-label="Supprimer cette session de la liste" style={{ ...btn, color: DIM, padding: '0 9px' }} disabled={busy === r.id}
              onClick={e => { e.stopPropagation(); void confirmDialog({ title: 'Supprimer cette session ?', text: 'Elle disparaît de la liste. Les posts déjà publiés ne sont pas touchés.', confirmLabel: 'Supprimer', danger: true }).then(y => { if (y) void act(r.id, () => deleteServerRun(r)) }) }}>✕</button>}
            <span style={{ fontSize: 12, color: DIM }}>{isOpen ? '▴' : '▾'}</span>
          </span>
          {resched?.id === r.id && (
            <div onClick={e => e.stopPropagation()} style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 10, border: '1px solid rgba(233,196,106,0.35)', background: 'rgba(233,196,106,0.06)' }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: INK }}>{resched.mode === 'move' ? '🕒 Nouvelle heure de lancement' : '🕒 Reprendre à'}</span>
              <input type="datetime-local" value={resched.at} onChange={e => setResched({ ...resched, at: e.target.value })} style={{ ...btn, cursor: 'text', colorScheme: 'dark' }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: GOLD }}>heure de Paris</span>
              <button type="button" style={{ ...btn, color: GOLD, borderColor: 'rgba(233,196,106,0.4)', background: 'rgba(233,196,106,0.1)' }} disabled={busy === r.id}
                onClick={() => {
                  const ms = parisInputToUtc(resched.at)
                  if (!ms || ms < Date.now() + 60_000) { toast('Choisis une heure dans le futur', 'bad'); return }
                  const at = new Date(ms), mode = resched.mode
                  void act(r.id, async () => {
                    if (mode === 'move') {
                      const out = await rescheduleServerRun(r, at)
                      toast(out.ok ? `Session reprogrammée : ${fmtZoned(ms)} (heure de Paris)` : `Pas reprogrammée : ${out.error}`, out.ok ? 'ok' : 'bad')
                    } else {
                      const out = await resumeInterrupted(scope, r, byName, at)
                      const chk = out.check?.length ? ` · à vérifier (post en cours à la coupure) : ${out.check.slice(0, 6).map(c => `${c.container} (${c.phone})`).join(', ')}${out.check.length > 6 ? '…' : ''}` : ''
                      toast(out.ok ? `Reprise programmée à ${fmtZoned(ms)} (heure de Paris) : ${out.n} tâche(s)${chk}` : `Reprise impossible : ${out.error}${chk}`, out.ok ? 'ok' : 'bad')
                    }
                    setResched(null)
                  })
                }}>Valider</button>
              <button type="button" style={{ ...btn, color: MUTED }} onClick={() => setResched(null)}>Annuler</button>
            </div>
          )}
          {total > 0 && r.status !== 'scheduled' && (
            <div style={{ flexBasis: '100%', height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden', display: 'flex' }}>
              <div style={{ width: `${(ok / total) * 100}%`, background: OK, transition: 'width .6s' }} />
              <div style={{ width: `${(ko / total) * 100}%`, background: BAD, transition: 'width .6s' }} />
            </div>
          )}
        </div>
        {r.error && <div style={{ padding: '0 14px 10px 33px', fontSize: 12, color: BAD }} data-no-tr>{r.error}</div>}
        {/* iPhone en panne : alerte rouge visible sans ouvrir la session */}
        {phoneAlerts(p.results).map(a => (
          <div key={a.phone} style={{ margin: '0 14px 10px 33px', padding: '8px 11px', borderRadius: 9, border: '1px solid rgba(248,113,113,0.45)', background: 'rgba(248,113,113,0.1)', fontSize: 12.5, fontWeight: 600, color: '#FCA5A5' }}>
            🚨 <span data-no-tr>{a.phone}</span> : {a.why} <span style={{ fontWeight: 400, color: '#FDA4AF' }}>— ses comptes n’ont pas été faits, vérifie ce téléphone.</span>
          </div>
        ))}
        {late && <div style={{ padding: '0 14px 10px 33px', fontSize: 12, color: GOLD }}>L’heure est passée et la session n’a pas démarré : le programme du serveur est trop ancien ou éteint. Redémarre-le, ou clique « Lancer maintenant ».</div>}
        {isOpen && (
          <div style={{ padding: '0 14px 14px' }}>
            {/* chaque post prévu : compte, média, description, lieu / lien (déplié d'origine tant que la session n'a pas commencé) */}
            {r.kind !== 'scan' && <IrtServerPlan key={r.id} run={r} startOpen={r.status === 'scheduled' || r.status === 'queued'} />}
            {phones.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8, marginBottom: 12 }}>
                {phones.map(ph => { const c = ph.finished ? (ph.fail ? '#FBBF24' : OK) : BLUE
                  return (
                    <div key={ph.phone} style={{ padding: '9px 11px', borderRadius: 10, background: '#0D0D0F', border: `1px solid ${ph.finished ? EDGE : 'rgba(96,165,250,0.3)'}`, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 99, flex: 'none', background: c }} className={ph.finished || !live ? undefined : 'pol-live'} />
                        <span data-no-tr style={{ fontSize: 12.5, fontWeight: 700, color: INK, flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ph.phone}</span>
                        <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          <b style={{ color: OK }}>{`✓ ${ph.ok}`}</b>{ph.fail > 0 && <b style={{ color: BAD, marginLeft: 6 }}>{`✗ ${ph.fail}`}</b>}{ph.skipped > 0 && <span title="Comptes introuvables sur l’iPhone : ignorés, pas comptés comme échec" style={{ color: MUTED, marginLeft: 6 }}>{`🔎 ${ph.skipped}`}</span>}
                        </span>
                      </div>
                      <div data-no-tr title={ph.last} style={{ marginTop: 4, fontSize: 11.5, color: ph.finished ? DIM : MUTED, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ph.finished ? 'terminé' : ph.last || '…'}</div>
                    </div>
                  ) })}
              </div>
            )}
            {(ignored > 0 || missing.length > 0) && (
              <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(233,196,106,0.35)', background: 'rgba(233,196,106,0.06)' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: GOLD }}>{`🔎 ${ignored || missing.reduce((n, x) => n + x.c, 0)} post(s) ignoré(s) sur ${plannedLabel(r)} : leur compte n’est plus sur l’iPhone`}</div>
                <div style={{ marginTop: 3, fontSize: 12, color: MUTED }}>Compte déconnecté, banni ou renommé depuis la dernière lecture des comptes. Ces posts n’ont pas été tentés et leurs vidéos sont restées dans la Banque.</div>
                {missing.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {missing.map(x => <span key={`${x.p}-${x.n}`} data-no-tr style={{ fontSize: 12, padding: '3px 9px', borderRadius: 99, border: '1px solid rgba(233,196,106,0.3)', color: INK }}>{x.n} <span style={{ color: DIM }}>{x.p}</span> <span style={{ color: GOLD }}>{`×${x.c}`}</span></span>)}
                </div>}
                {extra.length > 0 && <>
                  <div style={{ marginTop: 10, fontSize: 12, fontWeight: 700, color: INK }}>{`${extra.length} compte(s) vus sur ces iPhones n’avaient rien de prévu (absents de ta liste)`}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {extra.map(x => <span key={`${x.p}-${x.n}`} data-no-tr style={{ fontSize: 12, padding: '3px 9px', borderRadius: 99, border: `1px solid ${EDGE}`, color: INK }}>{x.n} <span style={{ color: DIM }}>{x.p}</span></span>)}
                  </div>
                </>}
                <div style={{ marginTop: 9, fontSize: 12, color: MUTED }}>Pour corriger : relis les comptes de ces iPhones (bouton « Détecter » dans Comptes Instagram), puis relance pour les comptes retrouvés.</div>
              </div>
            )}
            {(p.results?.length ?? 0) > 0 && (() => {
              const bad = p.results!.filter(x => !x.ok), good = p.results!.filter(x => x.ok)
              return (
                <div style={{ marginBottom: 12 }}>
                  {bad.length > 0 && <>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: BAD, margin: '2px 0 6px' }}>{`✗ ${bad.length} raté(s)`}</div>
                    <div style={{ borderRadius: 10, border: '1px solid rgba(248,113,113,0.22)', background: 'rgba(248,113,113,0.04)', marginBottom: 10 }}>
                      {bad.map((x, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '7px 11px', borderTop: i ? `1px solid ${EDGE}` : 'none', fontSize: 12.5 }}>
                          <span style={{ flex: 'none', fontWeight: 700, color: x.t ? GOLD : BAD }}>{x.t ? '?' : '✗'}</span>
                          <span data-no-tr style={{ flex: 'none', fontWeight: 600, color: INK }}>{x.n}</span>
                          {x.p && <span data-no-tr style={{ flex: 'none', color: DIM, fontSize: 11.5 }}>{x.p}</span>}
                          <span data-no-tr style={{ flex: 1, minWidth: 0, color: x.t ? GOLD : '#FCA5A5' }}>{x.e ?? 'raté'}{x.t ? ' — bouton de publication touché : vérifie le compte à la main' : ''}</span>
                        </div>
                      ))}
                    </div>
                  </>}
                  {good.length > 0 && <>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: OK, margin: '2px 0 6px' }}>{`✓ ${good.length} réussi(s)`}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {good.slice(0, 60).map((x, i) => (
                        <span key={i} data-no-tr style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 24, padding: '0 9px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, color: OK, background: `${OK}14`, border: `1px solid ${OK}33` }}>
                          {x.n}{x.p ? <span style={{ color: DIM, fontWeight: 500 }}>{x.p}</span> : null}
                        </span>
                      ))}
                      {good.length > 60 && <span style={{ fontSize: 11.5, color: DIM, alignSelf: 'center' }}>{`+ ${good.length - 60}`}</span>}
                    </div>
                  </>}
                  {check.length > 0 && <div style={{ marginTop: 8, fontSize: 11.5, color: GOLD }}>{`${check.length} post(s) à vérifier à la main : le bouton de publication a été touché, le post est peut-être en ligne (jamais relancé tout seul).`}</div>}
                </div>
              )
            })()}
            <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
              <button type="button" style={btn} onClick={() => setRaw(v => !v)}>{raw ? 'Masquer le journal' : 'Journal détaillé'}</button>
              {logs.length > 0 && <button type="button" style={btn} onClick={() => { try { navigator.clipboard.writeText(logs.map(l => l.line).join('\n')); toast('Journal copié : colle-le à Claude ou à l’équipe', 'ok') } catch { toast('Copie impossible', 'bad') } }}>📋 Copier le journal</button>}
              {(logs.length > 0 || (p.results?.length ?? 0) > 0) && <button type="button" style={btn} title="Bilan, ratés par iPhone, raisons et lignes d’erreur du journal : à coller à Claude ou à l’équipe" onClick={() => { void Promise.resolve().then(() => navigator.clipboard.writeText(runDiagnostic(r, allLines.current.length ? allLines.current : logs.map(l => l.line)))).then(() => toast('Diagnostic copié : colle-le à Claude ou à l’équipe', 'ok'), () => toast('Copie impossible', 'bad')) }}>📋 Copier le diagnostic</button>}
            </div>
            {(raw || (!phones.length && !(p.results?.length))) && (
              <div ref={box} data-no-tr style={{ maxHeight: 360, overflow: 'auto', padding: 10, borderRadius: 10, background: '#09090A', border: `1px solid ${EDGE}`, fontFamily: "'JetBrains Mono',monospace", fontSize: 11.5, lineHeight: 1.55, color: '#C4C4CC', whiteSpace: 'pre-wrap' }}>
                {logs.length ? logs.map(l => <div key={l.id}>{l.line}</div>) : <span style={{ color: DIM }}>{r.status === 'queued' ? 'En attente qu’un serveur prenne la session…' : r.status === 'scheduled' ? 'Session programmée : elle démarrera à son heure.' : 'Pas encore de journal.'}</span>}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  const list = (
    <div className="pol-card" style={{ margin: full ? 0 : '14px 0', borderRadius: 14, border: `1px solid ${active ? 'rgba(96,165,250,0.3)' : EDGE}`, background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>{full ? 'Sessions' : '☁ Sessions sur le serveur (PC éteint)'}</span>
        {active > 0 && <span className="pol-live" style={{ fontSize: 12, fontWeight: 600, color: BLUE }}>{`${active} en cours`}</span>}
        {full ? (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 3, padding: 3, borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10' }}>
            {FILTERS.map(f => { const n = runs.filter(r => inFilter(r, f.k)).length, on = filter === f.k
              return <button key={f.k} type="button" onClick={() => setFilter(f.k)} style={{ height: 26, padding: '0 10px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: on ? 600 : 500, background: on ? 'rgba(255,255,255,0.1)' : 'transparent', color: on ? INK : MUTED }}>{f.l} <span style={{ opacity: 0.6 }}>{n}</span></button> })}
          </span>
        ) : onOpenServer && <button type="button" style={{ ...btn, marginLeft: 'auto' }} onClick={onOpenServer}>Tout voir →</button>}
      </div>
      {shown.length ? shown.map(runRow) : <div style={{ padding: '18px 14px', borderTop: `1px solid ${EDGE}`, color: MUTED, fontSize: 13 }}>{runs.length ? 'Aucune session dans ce filtre.' : 'Aucune session pour l’instant. Coche « ☁ Sur le serveur » avant de lancer un Posting, une Story CTA, un setup ou un warm-up.'}</div>}
    </div>
  )
  if (!full) return list

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 16 }}>
        <Kpi label="Serveurs en ligne" value={online.length} color={online.length ? OK : BAD} sub={online.length ? online.map(w => w.id).join(', ') : 'aucun : les sessions attendent'} />
        <Kpi label="Sessions en cours" value={st24.running} color={st24.running ? BLUE : INK} sub={`${st24.waiting} en attente ou programmée(s)`} />
        <Kpi label="Tâches faites (24 h)" value={st24.done} sub={`${st24.sessions} session(s)`} />
        <Kpi label="Réussite (24 h)" value={st24.rate == null ? '—' : `${Math.round(st24.rate * 100)} %`} color={st24.rate == null ? INK : st24.rate >= 0.9 ? OK : st24.rate >= 0.7 ? GOLD : BAD} bar={st24.rate ?? undefined} sub={`${st24.ok} réussie(s) sur ${st24.done}`} />
      </div>

      <ServerTimeline runs={runs} routines={routines} onOpen={id => { picked.current = true; setFilter('all'); setOpen(id); setTimeout(() => document.getElementById(`srv-run-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120) }} />
      {(
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 10, marginBottom: 16, alignItems: 'start' }}>
          {(workers ?? []).map(w => (
            <div key={w.id} className="pol-card" style={{ padding: '14px 16px', borderRadius: 14, background: 'linear-gradient(180deg, #141417 0%, #101012 100%)', border: `1px solid ${w.online ? 'rgba(74,222,128,0.25)' : EDGE}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                <span className={w.online ? 'pol-live' : undefined} style={{ width: 9, height: 9, borderRadius: 99, background: w.online ? OK : BAD }} />
                <span data-no-tr style={{ fontSize: 14, fontWeight: 700, color: INK }}>{w.id}</span>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: w.online ? OK : BAD }}>{w.online ? 'En ligne' : `Hors ligne · vu ${ago(w.lastSeen)}`}</span>
                <span data-no-tr style={{ marginLeft: 'auto', fontSize: 11.5, color: DIM }}>{[w.os === 'win32' ? 'Windows' : w.os === 'linux' ? 'Linux' : w.os, w.cores ? `${w.cores} cœurs` : null, w.ramGb ? `${w.ramGb} Go` : null, `v${w.v}`].filter(Boolean).join(' · ')}</span>
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12 }}>
                <Gauge label="Processeur" pct={w.online ? w.cpu : null} />
                <Gauge label="Mémoire" pct={w.online ? w.mem : null} />
                <Gauge label={`Sessions (${w.active}/${w.max ?? '?'})`} pct={w.online && w.max ? Math.round((w.active / w.max) * 100) : null} />
              </div>
              {w.online && w.cpu == null && w.v !== '?' && Number(w.v) < 4 && <div style={{ marginTop: 10, fontSize: 11.5, color: GOLD }}>{`Programme ancien (v${w.v}) : redémarre-le pour voir la charge et utiliser les sessions programmées.`}</div>}
              {w.online && (w.cpu ?? 0) >= 90 && <div style={{ marginTop: 10, fontSize: 11.5, color: BAD }}>Processeur saturé : lance moins d’iPhones en même temps sur ce serveur, ou prends un serveur plus gros.</div>}
            </div>
          ))}
          <ServerFailures runs={runs} />
        </div>
      )}
      {/* ── Routines : lancements qui se répètent tout seuls ── */}
      <div className="pol-card" style={{ marginBottom: 16, borderRadius: 14, border: `1px solid ${routines.some(r => r.state.enabled !== false) ? 'rgba(233,196,106,0.3)' : EDGE}`, background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>🔁 Routines</span>
          <span style={{ fontSize: 12, color: DIM }}>lancements qui se répètent tout seuls, PC éteint</span>
          {onNewRoutine && <button type="button" style={{ ...btn, marginLeft: 'auto', color: GOLD, borderColor: 'rgba(233,196,106,0.4)', background: 'rgba(233,196,106,0.1)' }} onClick={onNewRoutine}>＋ Nouvelle routine</button>}
        </div>
        {/* Scan quotidien : comptes de tous les iPhones relus (nouveaux / déconnectés) puis stats Instagram, PC éteint */}
        {!routines.some(r => r.def.kind === 'scan') && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px', borderTop: `1px solid ${EDGE}` }}>
            <span style={{ flex: '1 1 320px', minWidth: 0, display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 700, color: INK }}>
              🔍 Scan quotidien des comptes + stats
              <span title="Chaque matin, le serveur relit les comptes de tous les iPhones (nouveaux comptes ajoutés, déconnectés retirés), lit les stats Instagram de tous les comptes, puis le statut Instagram de chaque compte (sain ou non recommandé). Pour le statut, iRemoTech pilote l’iPhone environ 2 minutes par compte : pendant ce temps l’iPhone ne fait rien d’autre. Les jailbreaks sont laissés de côté." style={{ display: 'inline-grid', placeItems: 'center', width: 16, height: 16, borderRadius: 99, fontSize: 10.5, fontWeight: 700, color: '#A1A1AA', border: '1px solid rgba(255,255,255,0.18)', cursor: 'help' }}>i</span>
              <span style={{ fontSize: 12, fontWeight: 400, color: DIM }}>pas encore activé</span>
            </span>
            <input type="time" value={scanAt} onChange={e => setScanAt(e.target.value || '04:00')} style={{ ...btn, cursor: 'text', colorScheme: 'dark', width: 96 }} />
            <span style={{ fontSize: 12, fontWeight: 600, color: GOLD }}>heure de Paris</span>
            <button type="button" style={{ ...btn, color: GOLD, borderColor: 'rgba(233,196,106,0.4)', background: 'rgba(233,196,106,0.1)' }} disabled={busy === 'scan'}
              onClick={() => void act('scan', async () => {
                const out = await saveRoutine(scope, { routine: true, kind: 'scan', phones: [], times: [scanAt], days: [], tz: PARIS, opts: { airplaneOn: false, gapMin: 0, gapScroll: false, parallel: false, pool: 4, status: true } }, byName)
                toast(out.ok ? `Scan quotidien activé : tous les jours à ${scanAt} (heure de Paris)` : `Scan non activé : ${out.error ?? 'erreur'}`, out.ok ? 'ok' : 'bad')
              })}>Activer</button>
          </div>
        )}
        {routines.some(r => r.def.kind === 'scan') && (workers ?? []).some(w => w.online && !(Number(w.v) >= 6)) && (
          <div style={{ padding: '8px 14px', borderTop: `1px solid ${EDGE}`, fontSize: 12, color: '#FBBF24' }}>⚠ Le scan quotidien demande la version 6 du programme serveur : il se met à jour tout seul dans l’heure quand aucune session ne tourne (ou redémarre-le).</div>
        )}
        {!routines.some(r => r.def.kind !== 'scan') && (
          <div style={{ padding: '14px', borderTop: `1px solid ${EDGE}`, fontSize: 13, color: MUTED, lineHeight: 1.6 }}>
            Aucune routine. Crée-la depuis un écran de lancement : « Quand et où ? » puis « Tous les jours (routine) » ou « Toutes les X heures (série) ».
          </div>
        )}
        {routines.filter(r => showEnded || !seriesEnded(r)).map(r => {
          const on = r.state.enabled !== false, d = r.def
          // série (« toutes les 3 h, 4 fois ») dont le dernier passage est fait : terminée, plus rien ne partira
          const ended = seriesEnded(r)
          const accounts = d.kind === 'scan' ? (d.opts?.status === false ? 'tous les iPhones (hors jailbreak) : comptes relus, puis stats Instagram' : 'tous les iPhones (hors jailbreak) : comptes relus, stats Instagram, puis statut de chaque compte') : d.phones.map(p => `${p.name} (${p.containers ? `${p.containers.length} compte(s)` : 'tous les comptes'})`).join(' · ')
          const shown = openRoutine === r.id
          return (
            <div key={r.id} style={{ borderTop: `1px solid ${EDGE}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 14px', opacity: on ? 1 : 0.6 }}>
              <span role="button" title={on ? 'Mettre en pause' : 'Reprendre'} onClick={() => void act(r.id, () => setRoutineEnabled(r, !on))}
                style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: on ? 'flex-end' : 'flex-start', width: 38, height: 22, padding: 2, borderRadius: 99, cursor: 'pointer', background: on ? GOLD : 'rgba(255,255,255,0.12)' }}>
                <span style={{ width: 18, height: 18, borderRadius: 99, background: '#fff' }} />
              </span>
              <span role="button" title={shown ? 'Replier' : 'Voir le marché, le dossier, les comptes et les réglages'} onClick={() => setOpenRoutine(shown ? null : r.id)} style={{ flex: '1 1 320px', minWidth: 0, cursor: 'pointer' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>{`${KIND_ICON[d.kind] ?? '☁'} ${ROUTINE_LABEL[d.kind]}${d.kind === 'reel' ? ` · ${d.perAcct ?? 1} par compte` : ''}`}</span>
                  <span title={d.every ? `Passages (heure de Paris) : ${describeSeries(d.every)}` : undefined} style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99, color: GOLD, background: 'rgba(233,196,106,0.12)', border: '1px solid rgba(233,196,106,0.3)' }}>{describeRhythm(d)}</span>
                </span>
                <span data-no-tr style={{ display: 'block', marginTop: 3, fontSize: 12, color: MUTED, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[accounts, d.folder ? `📁 ${d.folder}` : null, r.created_by_name].filter(Boolean).join(' · ')}</span>
                {r.state.lastError && <span data-no-tr style={{ display: 'block', marginTop: 3, fontSize: 12, color: BAD }}>{`⚠ dernier passage : ${r.state.lastError}`}</span>}
              </span>
              <span style={{ flex: 'none', textAlign: 'right', fontSize: 12, color: MUTED, lineHeight: 1.5 }}>
                <span style={{ display: 'block', color: on && !ended ? INK : MUTED, fontWeight: 600 }}>{ended ? 'Série terminée' : on ? (r.state.next ? `Prochain : ${clock(r.state.next)} · ${inTime(r.state.next)}` : 'Prochain : —') : 'En pause'}</span>
                <span style={{ display: 'block', color: DIM }}>{r.state.last ? `Dernier : ${ago(r.state.last)} · ${r.state.fired ?? 0} passage(s)` : 'Jamais lancée'}</span>
              </span>
              <span style={{ flex: 'none', display: 'flex', gap: 6 }}>
                {d.kind === 'scan' && <input type="time" key={`${r.id}-${d.times[0]}`} defaultValue={d.times[0]} disabled={busy === r.id} style={{ ...btn, cursor: 'text', colorScheme: 'dark', width: 92 }}
                  title="Heure du scan (heure de Paris). iRemoTech lit au plus 50 statuts par heure : un scan à 4 h fait trois vagues (4 h, 5 h, 6 h) avant l’arrêt des statuts à 7 h."
                  onBlur={e => { const t = e.target.value; if (t && t !== d.times[0]) void act(r.id, async () => { const out = await setRoutineTime(r, t); toast(out.ok ? `Scan quotidien à ${t} (heure de Paris)` : 'Heure non enregistrée', out.ok ? 'ok' : 'bad') }) }} />}
                {d.kind === 'scan' && d.opts?.status !== false && <label title="Plus aucun statut lancé à partir de cette heure (heure de Paris), pour que les iPhones soient libres quand l’équipe arrive. iRemoTech lit 50 statuts par heure : un scan à 4 h fait trois vagues (4 h, 5 h, 6 h). Les comptes restants passent au scan suivant. Champ vide = pas d’arrêt."
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: MUTED }}>
                  <span>statuts jusqu’à</span>
                  <input type="time" key={`${r.id}-stop-${d.opts?.statusStop ?? SCAN_STATUS_STOP}`} defaultValue={d.opts?.statusStop ?? SCAN_STATUS_STOP} disabled={busy === r.id} style={{ ...btn, cursor: 'text', colorScheme: 'dark', width: 92 }}
                    onBlur={e => { const t = e.target.value; if (t !== (d.opts?.statusStop ?? SCAN_STATUS_STOP)) void act(r.id, async () => { await setRoutineOpt(r, { statusStop: t }); toast(t ? `Statuts lus jusqu’à ${t} (heure de Paris)` : 'Statuts lus sans heure d’arrêt', 'ok') }) }} />
                </label>}
                {d.kind === 'scan' && <button type="button" style={{ ...btn, color: d.opts?.status === false ? MUTED : GOLD }} disabled={busy === r.id}
                  title="Lire aussi le statut Instagram de chaque compte (sain ou non recommandé). iRemoTech pilote l’iPhone environ 2 minutes par compte : pendant ce temps l’iPhone ne fait rien d’autre."
                  onClick={() => void act(r.id, () => setRoutineOpt(r, { status: d.opts?.status === false }))}>{d.opts?.status === false ? '🩺 Statut : non' : '🩺 Statut : oui'}</button>}
                <button type="button" style={{ ...btn, color: shown ? GOLD : MUTED }} onClick={() => setOpenRoutine(shown ? null : r.id)}>{shown ? '▴ Replier' : '▾ Détails'}</button>
                <button type="button" style={btn} disabled={busy === r.id} title="Un passage tout de suite, sans changer le rythme" onClick={() => void act(r.id, async () => { await fireRoutineNow(r); toast('Passage demandé : le serveur le lance dans les 20 secondes', 'ok') })}>▶ Maintenant</button>
                <button type="button" style={{ ...btn, color: BAD }} disabled={busy === r.id} onClick={() => void confirmDialog({ title: 'Supprimer cette routine ?', text: 'Elle ne se lancera plus. Les sessions déjà faites restent dans la liste.', confirmLabel: 'Supprimer', danger: true }).then(y => { if (y) void act(r.id, () => deleteRoutine(r)) })}>✕</button>
              </span>
            </div>
            {shown && <IrtRoutineInfo scope={scope} routine={r} />}
            </div>
          )
        })}
        {routines.some(seriesEnded) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderTop: `1px solid ${EDGE}`, fontSize: 12, color: DIM }}>
            <span>{`✓ ${routines.filter(seriesEnded).length} série(s) terminée(s)`}</span>
            <button type="button" style={{ ...btn, padding: '3px 10px', fontSize: 12 }} onClick={() => setShowEnded(v => !v)}>{showEnded ? 'Masquer' : 'Afficher'}</button>
          </div>
        )}
      </div>
      {list}
      <div style={{ marginTop: 10, fontSize: 12, color: DIM }}>Clique une session pour voir son détail · <span style={{ color: GOLD }}>partagé avec toute l’agence</span></div>
    </div>
  )
}
