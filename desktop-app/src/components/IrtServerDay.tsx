// iRemoTech › Serveur : la journée en un coup d'œil. « Aujourd'hui sur le serveur » = une frise de 0 h à 24 h avec ce qui
// a tourné (vert = terminé, rouge = interrompu), ce qui tourne (bleu), ce qui attend ou est programmé (violet) et les
// prochains passages des routines (or). « Pourquoi ça a raté » = les raisons des échecs des dernières 24 h, de la plus
// fréquente à la plus rare, et les iPhones en panne. Calculs : lib/irtServer.ts (`dayPlan`, `failureCauses`, pur, testé).
import React, { useEffect, useState } from 'react'
import { dayPlan, failureCauses, phoneAlerts, type PlanItem, type PlanKind, type Routine, type ServerRun } from '@/lib/irtServer'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.07)', OK = '#4ADE80', BAD = '#F87171', BLUE = '#60A5FA', GOLD = '#E9C46A', VIOLET = '#C4B5FD'
const COLOR: Record<PlanKind, string> = { done: OK, failed: BAD, cancelled: '#71717A', running: BLUE, queued: '#FCD34D', scheduled: VIOLET, routine: GOLD }
const LABEL: Record<PlanKind, string> = { done: 'Terminée', failed: 'Interrompue', cancelled: 'Arrêtée', running: 'En cours', queued: 'En attente du serveur', scheduled: 'Programmée', routine: 'Routine' }
const hm = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
const dur = (ms: number) => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` }
const CARD: React.CSSProperties = { borderRadius: 14, border: `1px solid ${EDGE}`, background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', overflow: 'hidden' }

export function ServerTimeline({ runs, routines, onOpen }: { runs: ServerRun[]; routines: Routine[]; onOpen: (id: string) => void }) {
  // l'heure avance toute seule (la barre « maintenant » et les sessions en cours)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0)
  const dayStart = d0.getTime(), items = dayPlan(runs, routines, now, dayStart)
  const lanes = Math.max(1, ...items.map(i => i.lane + 1))
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - dayStart) / 864e5) * 100))
  const next = items.filter(i => (i.kind === 'scheduled' || i.kind === 'routine') && i.start > now).sort((a, b) => a.start - b.start)[0]
  const tip = (i: PlanItem) => `${i.title} · ${LABEL[i.kind]} · ${i.start === i.end ? hm(i.start) : `${hm(i.start)} → ${hm(i.end)} (${dur(i.end - i.start)})`}${i.done ? ` · ✓ ${i.ok ?? 0} sur ${i.done}` : ''}`
  const ROW = 22

  return (
      <div className="pol-card" style={{ ...CARD, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>🗓 Aujourd’hui sur le serveur</span>
          <span style={{ marginLeft: 'auto', fontSize: 12, color: next ? INK : DIM }}>{next ? <>Prochain lancement : <b style={{ color: COLOR[next.kind] }}>{hm(next.start)}</b> · dans {dur(next.start - now)}</> : 'Rien de prévu d’ici ce soir'}</span>
        </div>
        <div style={{ padding: '4px 14px 12px' }}>
          <div style={{ position: 'relative', height: lanes * ROW + 6, borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: `1px solid ${EDGE}` }}>
            {[3, 6, 9, 12, 15, 18, 21].map(h => <span key={h} style={{ position: 'absolute', top: 0, bottom: 0, left: `${(h / 24) * 100}%`, width: 1, background: 'rgba(255,255,255,0.05)' }} />)}
            {items.map(i => { const c = COLOR[i.kind], point = i.start === i.end, top = 5 + i.lane * ROW
              return point
                ? <span key={i.key} role={i.id ? 'button' : undefined} title={tip(i)} onClick={i.id ? () => onOpen(i.id!) : undefined} style={{ position: 'absolute', top: top + 1, left: `calc(${pct(i.start)}% - 6px)`, width: 12, height: 12, borderRadius: 99, background: c, border: '2px solid #101012', boxShadow: `0 0 0 1px ${c}`, cursor: i.id ? 'pointer' : 'default' }} />
                : <span key={i.key} role="button" title={tip(i)} onClick={() => i.id && onOpen(i.id)} className={i.kind === 'running' ? 'pol-live' : undefined} style={{ position: 'absolute', top, left: `${pct(i.start)}%`, width: `max(8px, ${pct(i.end) - pct(i.start)}%)`, height: 14, borderRadius: 7, background: c, opacity: i.kind === 'cancelled' ? 0.6 : 1, cursor: 'pointer' }} /> })}
            <span title="Maintenant" style={{ position: 'absolute', top: -3, bottom: -3, left: `${pct(now)}%`, width: 2, borderRadius: 2, background: '#fff', boxShadow: '0 0 8px rgba(255,255,255,.7)' }} />
          </div>
          <div style={{ position: 'relative', height: 16, marginTop: 4, fontSize: 10.5, color: DIM, fontVariantNumeric: 'tabular-nums' }}>
            {[0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => <span key={h} style={{ position: 'absolute', whiteSpace: 'nowrap', left: `${(h / 24) * 100}%`, transform: h === 0 ? 'none' : h === 24 ? 'translateX(-100%)' : 'translateX(-50%)' }}>{`${h} h`}</span>)}
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8, fontSize: 11.5, color: MUTED }}>
            {(['done', 'failed', 'running', 'scheduled', 'routine'] as PlanKind[]).map(k => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 9, height: 9, borderRadius: 99, background: COLOR[k] }} />{LABEL[k]}</span>)}
            {!items.length && <span style={{ color: DIM }}>· aucune session aujourd’hui pour l’instant</span>}
            <span style={{ marginLeft: 'auto', color: DIM }}>clique une barre pour ouvrir la session</span>
          </div>
        </div>
      </div>

  )
}

/** « Pourquoi ça a raté » : raisons des échecs des dernières 24 h (la plus fréquente d'abord) et iPhones en panne. */
export function ServerFailures({ runs }: { runs: ServerRun[] }) {
  const now = Date.now()
  const causes = failureCauses(runs, now - 864e5)
  const fails = causes.reduce((n, c) => n + c.n, 0)
  const down = new Map<string, string>()
  for (const r of runs) if (Date.parse(r.started_at ?? r.created_at) >= now - 864e5) for (const a of phoneAlerts(r.progress?.results)) if (!down.has(a.phone)) down.set(a.phone, a.why)
  return (
      <div className="pol-card" style={{ ...CARD, borderColor: fails || down.size ? 'rgba(248,113,113,0.3)' : EDGE, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>🩺 Pourquoi ça a raté</span>
          <span style={{ fontSize: 12, color: DIM }}>24 h</span>
          <span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 700, color: fails ? BAD : OK }}>{fails ? `${fails} échec(s)` : '✓ aucun échec'}</span>
        </div>
        {[...down].map(([phone, why]) => (
          <div key={phone} style={{ padding: '9px 14px', borderTop: `1px solid ${EDGE}`, fontSize: 12.5, fontWeight: 600, color: '#FCA5A5', background: 'rgba(248,113,113,0.07)' }}>🚨 <span data-no-tr>{phone}</span> : {why}</div>
        ))}
        {causes.slice(0, 5).map(c => (
          <div key={c.reason} style={{ display: 'flex', gap: 12, padding: '9px 14px', borderTop: `1px solid ${EDGE}` }}>
            <span style={{ flex: 'none', minWidth: 30, fontSize: 16, fontWeight: 700, color: BAD, fontVariantNumeric: 'tabular-nums' }}>{c.n}</span>
            <span style={{ minWidth: 0 }}>
              <span data-no-tr style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: INK }}>{c.reason}</span>
              <span data-no-tr style={{ display: 'block', fontSize: 11.5, color: DIM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.sample.map(q => q.p ? `${q.n} (${q.p})` : q.n).join(' · ')}{c.n > c.sample.length ? ' …' : ''}</span>
            </span>
          </div>
        ))}
        {causes.length > 5 && <div style={{ padding: '8px 14px', borderTop: `1px solid ${EDGE}`, fontSize: 11.5, color: DIM }}>{`+ ${causes.length - 5} autre(s) raison(s)`}</div>}
        {!fails && !down.size && <div style={{ padding: '12px 14px', borderTop: `1px solid ${EDGE}`, fontSize: 12.5, color: MUTED }}>Toutes les tâches des dernières 24 h ont réussi, ou aucune n’a encore tourné.</div>}
      </div>
  )
}
