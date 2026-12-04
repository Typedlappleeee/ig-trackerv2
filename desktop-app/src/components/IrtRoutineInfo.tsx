// Fiche d'une routine (page Serveur) — demande du propriétaire, 04/12/2026 : « pouvoir voir les infos des routines, le
// marché lancé, le dossier de posting, les comptes ». Une routine n'affichait que son rythme et une ligne coupée ; ici,
// dépliée : marché des textes, dossier de la Banque (et ce qu'il y reste à publier), comptes iPhone par iPhone, rythme
// ou liste des passages d'une série, réglages. Rien n'est modifié ici. Lecture pure de la recette : lib/irtRoutine.ts.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { routineFacts, routineAccounts, describeRhythm, describeSeries, fmtZoned, type RoutineDef } from '@/lib/irtRoutine'
import { MARKETS } from '@/lib/captionMarkets'
import type { Routine } from '@/lib/irtServer'
import { useNarrow } from '@/lib/ui'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.07)', GOLD = '#E9C46A', WARN = '#FCD34D'
const LABEL: CSSProperties = { flex: '0 0 118px', fontSize: 11.5, fontWeight: 600, letterSpacing: '.03em', textTransform: 'uppercase', color: DIM, paddingTop: 2 }
const CHIP: CSSProperties = { padding: '2px 8px', borderRadius: 7, border: `1px solid ${EDGE}`, background: 'rgba(255,255,255,0.03)', color: '#D4D4D8', fontSize: 12, whiteSpace: 'nowrap' }

/** Médias du dossier encore jamais publiés (ceux qu'un passage peut prendre) ; null = lecture impossible. */
async function folderLeft(scope: { orgId: string | null; userId: string }, def: RoutineDef): Promise<number | null> {
  if (!def.folder) return null
  let q = supabase.from('content_bank').select('id', { count: 'exact', head: true }).eq('folder', def.folder).is('deleted_at', null).or('used_count.is.null,used_count.eq.0')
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
  const [left, setLeft] = useState<number | null | undefined>(undefined)   // undefined = lecture en cours
  useEffect(() => {
    let alive = true
    const devs = d.phones.map(p => p.dev)
    if (devs.length) void supabase.from('iremotech_device_meta').select('device_id,containers').eq('scope_id', scope.orgId ?? scope.userId).in('device_id', devs)
      .then(({ data }) => { if (alive) setCurrent(Object.fromEntries(((data ?? []) as { device_id: string; containers: unknown }[]).map(r => [r.device_id, Array.isArray(r.containers) ? r.containers.filter((x): x is string => typeof x === 'string') : []]))) }, () => undefined)
    void folderLeft(scope, d).then(n => { if (alive) setLeft(n) }, () => { if (alive) setLeft(null) })
    return () => { alive = false }
  }, [routine.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const phones = useMemo(() => routineAccounts(d, current), [d, current])
  const total = phones.reduce((n, p) => n + p.accounts.length, 0)
  const need = total * facts.perAccount   // médias pris à chaque passage
  const passes = left != null && need > 0 ? Math.floor(left / need) : null
  const market = facts.market ? MARKETS.find(m => m.k === facts.market)?.label ?? facts.market : null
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
      {facts.folder && row('Dossier', <>
        <span data-no-tr style={{ fontWeight: 650 }}>{`📁 ${facts.folder}`}</span>
        {left === undefined ? <span style={{ color: DIM }}> · lecture…</span>
          : left === null ? null
          : <span style={{ color: passes === 0 ? WARN : MUTED }}>{d.kind === 'story' ? ` · ${left} copie(s) spoofée(s) jamais publiée(s)` : ` · ${left} média(s) jamais publié(s)`}{need > 0 ? (passes === 0 ? ` : pas assez pour un passage (il en faut ${need})` : ` : de quoi faire ${passes} passage(s) de ${need}`) : ''}</span>}
      </>)}
      {row(d.every ? 'Passages' : 'Rythme', d.every
        ? <><span data-no-tr style={{ fontWeight: 650 }}>{describeSeries(d.every)}</span><span style={{ color: MUTED }}> (heure de Paris)</span></>
        : <span>{describeRhythm(d)}</span>)}
      {d.kind !== 'scan' && row(`Comptes (${total})`, phones.length ? <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {phones.map(p => (
          <span key={p.dev} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <b data-no-tr style={{ fontWeight: 650, minWidth: 96 }}>{p.name}</b>
            {p.all && <span style={{ fontSize: 11.5, color: GOLD }}>tous ses comptes au moment du passage</span>}
            {p.accounts.map(a => <span key={a} data-no-tr style={CHIP}>{a}</span>)}
            {!p.accounts.length && <span style={{ fontSize: 12, color: DIM }}>liste des comptes pas encore lue</span>}
          </span>
        ))}
      </span> : <span style={{ color: MUTED }}>aucun iPhone</span>)}
      {facts.options.length > 0 && row('Réglages', <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{facts.options.map(o => <span key={o} style={CHIP}>{o}</span>)}</span>)}
      {row('Créée', <span style={{ color: MUTED }}>{`le ${fmtZoned(Date.parse(routine.created_at))} · ${routine.state.fired ?? 0} passage(s) fait(s)`}{routine.created_by_name ? <span data-no-tr>{` · ${routine.created_by_name}`}</span> : null}</span>)}
    </div>
  )
}
