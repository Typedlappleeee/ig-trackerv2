// Fiche d'une routine (page Serveur) — demande du propriétaire, 04/12/2026 : « pouvoir voir les infos des routines, le
// marché lancé, le dossier de posting, les comptes ». Une routine n'affichait que son rythme et une ligne coupée ; ici,
// dépliée : marché des textes, dossier de la Banque (et ce qu'il y reste à publier), comptes iPhone par iPhone, rythme
// ou liste des passages d'une série, réglages. Rien n'est modifié ici. Lecture pure de la recette : lib/irtRoutine.ts.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { routineFacts, routineAccounts, describeRhythm, describeSeries, fmtZoned, type RoutineDef } from '@/lib/irtRoutine'
import { MARKETS } from '@/lib/captionMarkets'
import { listRoutineRuns, fetchAllServerLogs, runDiagnostic, failureCauses, type Routine, type ServerRun } from '@/lib/irtServer'
import { toast, useNarrow } from '@/lib/ui'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.07)', GOLD = '#E9C46A', WARN = '#FCD34D'
const LABEL: CSSProperties = { flex: '0 0 118px', fontSize: 11.5, fontWeight: 600, letterSpacing: '.03em', textTransform: 'uppercase', color: DIM, paddingTop: 2 }
const CHIP: CSSProperties = { padding: '2px 8px', borderRadius: 7, border: `1px solid ${EDGE}`, background: 'rgba(255,255,255,0.03)', color: '#D4D4D8', fontSize: 12, whiteSpace: 'nowrap' }

/** Médias du dossier encore jamais publiés (ceux qu'un passage peut prendre) ; null = lecture impossible. */
async function folderLeft(scope: { orgId: string | null; userId: string }, def: RoutineDef, folder: string): Promise<number | null> {
  if (!folder) return null
  let q = supabase.from('content_bank').select('id', { count: 'exact', head: true }).eq('folder', folder).is('deleted_at', null).or('used_count.is.null,used_count.eq.0')
  if (def.kind === 'story') q = q.ilike('title', '% · copie %')   // Story CTA : seules les copies spoofées sont publiées
  q = scope.orgId ? q.eq('org_id', scope.orgId) : q.eq('user_id', scope.userId).is('org_id', null)
  const { count, error } = await q
  return error ? null : count ?? 0
}

export default function IrtRoutineInfo({ scope, routine }: { scope: { orgId: string | null; userId: string }; routine: Routine }) {
  const d = routine.def
  const narrow = useNarrow()
  const facts = useMemo(() => routineFacts(d), [d])
  const [current, setCurrent] = useState<Record<string, string[]>>({})
  const [left, setLeft] = useState<Record<string, number | null> | undefined>(undefined)   // par dossier ; undefined = lecture en cours
  const [runs, setRuns] = useState<ServerRun[] | null>(null)   // derniers passages de la routine (null = lecture en cours)
  const [openPass, setOpenPass] = useState<string | null>(null)
  const [diag, setDiag] = useState<Record<string, string>>({})      // diagnostic (journal) de chaque passage ouvert
  useEffect(() => {
    let alive = true
    const devs = d.phones.map(p => p.dev)
    if (devs.length) void supabase.from('iremotech_device_meta').select('device_id,containers').eq('scope_id', scope.orgId ?? scope.userId).in('device_id', devs)
      .then(({ data }) => { if (alive) setCurrent(Object.fromEntries(((data ?? []) as { device_id: string; containers: unknown }[]).map(r => [r.device_id, Array.isArray(r.containers) ? r.containers.filter((x): x is string => typeof x === 'string') : []]))) }, () => undefined)
    void Promise.all(facts.folders.map(f => folderLeft(scope, d, f.folder).catch(() => null))).then(ns => { if (alive) setLeft(Object.fromEntries(facts.folders.map((f, i) => [f.folder, ns[i]]))) }, () => { if (alive) setLeft({}) })
    void listRoutineRuns(scope, routine.id).then(r => { if (alive) setRuns(r) }, () => { if (alive) setRuns([]) })
    return () => { alive = false }
  }, [routine.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const phones = useMemo(() => routineAccounts(d, current), [d, current])
  const total = phones.reduce((n, p) => n + p.accounts.length, 0)
  // dossier de chaque iPhone (un dossier par groupe : plusieurs) → médias pris dans chaque dossier à chaque passage
  const folderOfDev = (dev: string) => (d.phones.find(p => p.dev === dev)?.folder || d.folder || '').trim()
  const needOf = (folder: string) => phones.filter(p => folderOfDev(p.dev) === folder).reduce((n, p) => n + p.accounts.length, 0) * facts.perAccount
  const market = facts.market ? MARKETS.find(m => m.k === facts.market)?.label ?? facts.market : null
  const showJournal = (r: ServerRun) => {
    if (openPass === r.id) { setOpenPass(null); return }
    setOpenPass(r.id)
    if (diag[r.id]) return
    setDiag(m => ({ ...m, [r.id]: 'Lecture du journal…' }))
    void fetchAllServerLogs(r.id).then(lines => setDiag(m => ({ ...m, [r.id]: runDiagnostic(r, lines) })), () => setDiag(m => ({ ...m, [r.id]: 'Journal illisible.' })))
  }
  const STATUS: Record<string, string> = { scheduled: 'programmée', queued: 'en attente', running: 'en cours', done: 'terminée', failed: 'interrompue', cancelled: 'arrêtée' }
  const row = (label: string, body: ReactNode) => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap', padding: '8px 0', borderTop: `1px solid ${EDGE}` }}>
      <span style={LABEL}>{label}</span>
      <span style={{ flex: '1 1 260px', minWidth: 0, fontSize: 12.5, lineHeight: 1.55, color: INK }}>{body}</span>
    </div>
  )

  return (
    <div style={{ padding: narrow ? '2px 12px 10px' : '2px 14px 10px 64px', background: '#0D0D0F' }}>
      {d.kind !== 'warmup' && d.kind !== 'scan' && row('Marché', market
        ? <><b style={{ fontWeight: 650 }}>{market}</b><span style={{ color: MUTED }}>{` · ${facts.text}`}</span></>
        : <span style={{ color: MUTED }}>{facts.text}</span>)}
      {d.kind === 'warmup' && row('Warm-up', <span>{facts.text}</span>)}
      {facts.link && row('Lien CTA', <span data-no-tr style={{ color: GOLD }}>{facts.link}</span>)}
      {facts.folders.length > 0 && row(facts.folders.length > 1 ? `Dossiers (${facts.folders.length})` : 'Dossier', <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {facts.folders.map(f => {
          const n = left?.[f.folder], need = needOf(f.folder), passes = n != null && need > 0 ? Math.floor(n / need) : null
          return <span key={f.folder}>
            <span data-no-tr style={{ fontWeight: 650 }}>{`📁 ${f.folder}`}</span>
            {facts.folders.length > 1 && <span style={{ color: DIM }}>{` · ${f.phones} iPhone(s)`}</span>}
            {left === undefined ? <span style={{ color: DIM }}> · lecture…</span>
              : n == null ? null
              : <span style={{ color: passes === 0 ? WARN : MUTED }}>{d.kind === 'story' ? ` · ${n} copie(s) spoofée(s) jamais publiée(s)` : ` · ${n} média(s) jamais publié(s)`}{need > 0 ? (passes === 0 ? ` : pas assez pour un passage (il en faut ${need})` : ` : de quoi faire ${passes} passage(s) de ${need}`) : ''}</span>}
          </span>
        })}
      </span>)}
      {row(d.every ? 'Passages' : 'Rythme', d.every
        ? <><span data-no-tr style={{ fontWeight: 650 }}>{describeSeries(d.every)}</span><span style={{ color: MUTED }}> (heure de Paris)</span></>
        : <span>{describeRhythm(d)}</span>)}
      {d.kind !== 'scan' && row(`Comptes (${total})`, phones.length ? <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {phones.map(p => (
          <span key={p.dev} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <b data-no-tr style={{ fontWeight: 650, minWidth: 96 }}>{p.name}</b>
            {facts.folders.length > 1 && folderOfDev(p.dev) && <span data-no-tr style={{ fontSize: 11.5, color: MUTED }}>{`📁 ${folderOfDev(p.dev)}`}</span>}
            {p.all && <span style={{ fontSize: 11.5, color: GOLD }}>tous ses comptes au moment du passage</span>}
            {p.accounts.map(a => <span key={a} data-no-tr style={CHIP}>{a}</span>)}
            {!p.accounts.length && <span style={{ fontSize: 12, color: DIM }}>liste des comptes pas encore lue</span>}
            {p.dropped.map(x => <span key={x} title="Compte choisi à la création de la routine, plus sur cet iPhone : le passage l’ignore (aucun autre compte ne le remplace)" style={{ fontSize: 11.5, color: WARN }}><span data-no-tr style={{ textDecoration: 'line-through' }}>{x}</span>{' plus sur l’iPhone'}</span>)}
          </span>
        ))}
      </span> : <span style={{ color: MUTED }}>aucun iPhone</span>)}
      {facts.options.length > 0 && row('Réglages', <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{facts.options.map(o => <span key={o} style={CHIP}>{o}</span>)}</span>)}
      {row(`Passages (${runs?.length ?? '…'})`, runs === null ? <span style={{ color: DIM }}>lecture…</span>
        : !runs.length ? <span style={{ color: MUTED }}>aucun passage pour l’instant</span>
        : <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {runs.map(r => {
            const res = r.progress?.results ?? [], ok = res.filter(x => x.ok).length, ko = res.length - ok
            const why = failureCauses([r], 0).slice(0, 2)
            return <span key={r.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <b data-no-tr style={{ fontWeight: 650, minWidth: 96 }}>{fmtZoned(Date.parse(r.started_at ?? r.created_at))}</b>
                <span style={CHIP}>{STATUS[r.status] ?? r.status}</span>
                <span style={{ color: ko ? WARN : MUTED }}>{`${ok} ✓${ko ? ` · ${ko} ✗` : ''} / ${r.progress?.total ?? res.length}`}</span>
                {why.map(c => <span key={c.reason} data-no-tr style={{ fontSize: 11.5, color: MUTED }}>{`${c.n} × ${c.reason}`}</span>)}
                <button type="button" onClick={() => showJournal(r)} style={{ ...CHIP, cursor: 'pointer', color: GOLD }}>{openPass === r.id ? 'Masquer le journal' : 'Journal'}</button>
              </span>
              {openPass === r.id && <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span data-no-tr style={{ display: 'block', maxHeight: 280, overflow: 'auto', padding: 10, borderRadius: 10, background: '#09090A', border: `1px solid ${EDGE}`, fontFamily: "'JetBrains Mono',monospace", fontSize: 11.5, lineHeight: 1.55, color: '#C4C4CC', whiteSpace: 'pre-wrap' }}>{diag[r.id] ?? ''}</span>
                {diag[r.id] && !/^Lecture/.test(diag[r.id]) && <button type="button" onClick={() => { void Promise.resolve().then(() => navigator.clipboard.writeText(diag[r.id])).then(() => toast('Diagnostic copié : colle-le à Claude ou à l’équipe', 'ok'), () => toast('Copie impossible', 'bad')) }} style={{ ...CHIP, cursor: 'pointer', alignSelf: 'flex-start' }}>📋 Copier le diagnostic</button>}
              </span>}
            </span>
          })}
        </span>)}
      {row('Créée', <span style={{ color: MUTED }}>{`le ${fmtZoned(Date.parse(routine.created_at))} · ${routine.state.fired ?? 0} passage(s) fait(s)`}{routine.created_by_name ? <span data-no-tr>{` · ${routine.created_by_name}`}</span> : null}</span>)}
    </div>
  )
}
