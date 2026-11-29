// iRemoTech : sessions lancées SUR LE SERVEUR (PC éteint) — état, avancement par iPhone, journal en direct, arrêt.
// Visible par toute l'agence (chacun voit les sessions de l'espace, qui les a lancées et où elles en sont). La session
// en cours la plus récente s'ouvre toute seule ; les résultats compte par compte vont aussi dans la page Résultats.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { listServerRuns, fetchServerLogs, cancelServerRun, phoneProgress, type ServerRun, type ServerLog } from '@/lib/irtServer'
import { confirmDialog, toast } from '@/lib/ui'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.07)', OK = '#4ADE80', BAD = '#F87171'
const btn: CSSProperties = { height: 28, padding: '0 10px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 500, background: '#161618', border: '1px solid rgba(255,255,255,0.09)', color: '#E4E4E7' }
const STATUS: Record<ServerRun['status'], { t: string; c: string }> = {
  queued: { t: 'En attente du serveur', c: '#FCD34D' }, running: { t: 'En cours', c: '#60A5FA' }, done: { t: 'Terminée', c: OK },
  failed: { t: 'Interrompue', c: BAD }, cancelled: { t: 'Arrêtée', c: MUTED },
}
const ago = (iso: string) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : new Date(iso).toLocaleDateString() }

export default function IrtServerRuns({ scope, refreshKey, limit = 12, title = '☁ Sessions sur le serveur (PC éteint)' }: { scope: { orgId: string | null; userId: string }; refreshKey: number; limit?: number; title?: string }) {
  const [runs, setRuns] = useState<ServerRun[] | null>([])
  const [open, setOpen] = useState<string | null>(null)
  const picked = useRef(false)          // l'utilisateur a choisi lui-même la session ouverte → plus d'ouverture auto
  const [logs, setLogs] = useState<ServerLog[]>([])
  const [raw, setRaw] = useState(false)
  const lastId = useRef(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    const tick = () => void listServerRuns(scope, limit).then(r => {
      if (!alive) return
      setRuns(r)
      // ouverture auto de la session en cours la plus récente (sinon la dernière lancée il y a moins d'1 h)
      if (!picked.current && r?.length) {
        const live = r.find(x => x.status === 'running' || x.status === 'queued') ?? r.find(x => Date.now() - Date.parse(x.created_at) < 3600_000)
        if (live) setOpen(o => o ?? live.id)
      }
    })
    tick()
    const t = setInterval(tick, 4000)
    return () => { alive = false; clearInterval(t) }
  }, [scope.orgId, scope.userId, refreshKey, limit])

  // journal de la session ouverte, en direct (toutes les 3 s)
  useEffect(() => {
    setLogs([]); lastId.current = 0
    if (!open) return
    let alive = true
    const pull = async () => {
      const rows = await fetchServerLogs(open, lastId.current)
      if (!alive || !rows.length) return
      lastId.current = rows[rows.length - 1].id
      setLogs(l => [...l, ...rows].slice(-3000))
      requestAnimationFrame(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight })
    }
    void pull()
    const t = setInterval(() => void pull(), 3000)
    return () => { alive = false; clearInterval(t) }
  }, [open])

  if (runs === null || !runs.length) return null // tables pas encore créées / aucune session
  const active = runs.filter(r => r.status === 'running' || r.status === 'queued').length
  return (
    <div className="pol-card" style={{ margin: '14px 0', borderRadius: 14, border: `1px solid ${active ? 'rgba(96,165,250,0.3)' : EDGE}`, background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderBottom: `1px solid ${EDGE}` }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>{title}</span>
        {active > 0 && <span className="pol-live" style={{ fontSize: 12, fontWeight: 600, color: '#60A5FA' }}>{`${active} en cours`}</span>}
        <span style={{ marginLeft: 'auto', fontSize: 11.5, color: DIM }}>Résultats compte par compte : page Résultats</span>
      </div>
      {runs.map(r => {
        const st = STATUS[r.status], p = r.progress ?? {}
        const live = r.status === 'running' || r.status === 'queued'
        const total = p.total ?? 0, done = p.done ?? 0, ok = p.ok ?? 0, ko = Math.max(0, done - ok)
        const isOpen = open === r.id
        const phones = isOpen ? phoneProgress(logs.map(l => l.line)) : []
        return (
          <div key={r.id} style={{ borderTop: `1px solid ${EDGE}` }}>
            <div className="pol-row" onClick={() => { picked.current = true; setOpen(isOpen ? null : r.id) }} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '11px 14px', cursor: 'pointer' }}>
              <span className={live ? 'pol-live' : undefined} style={{ width: 9, height: 9, borderRadius: 99, background: st.c, flex: 'none' }} />
              <span style={{ fontSize: 13, color: INK, fontWeight: 600 }} data-no-tr>{r.title ?? 'Session'}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: st.c }}>{r.cancel_requested && r.status === 'running' ? 'Arrêt demandé…' : st.t}</span>
              <span style={{ fontSize: 11.5, color: DIM }} data-no-tr>{[r.created_by_name, ago(r.created_at)].filter(Boolean).join(' · ')}</span>
              <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums', color: MUTED }}>
                  <b style={{ color: OK }}>{`✓ ${ok}`}</b>{ko > 0 && <b style={{ color: BAD, marginLeft: 8 }}>{`✗ ${ko}`}</b>}<span style={{ marginLeft: 8 }}>{`${done}/${total}`}</span>
                </span>
                {live && !r.cancel_requested && <button type="button" style={{ ...btn, color: BAD }} onClick={e => { e.stopPropagation(); void confirmDialog({ title: 'Arrêter cette session ?', text: 'Le post en cours se termine, puis le serveur s’arrête.', confirmLabel: 'Arrêter', danger: true }).then(y => { if (y) void cancelServerRun(r) }) }}>■ Arrêter</button>}
                <span style={{ fontSize: 12, color: DIM }}>{isOpen ? '▴' : '▾'}</span>
              </span>
              {total > 0 && (
                <div style={{ flexBasis: '100%', height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden', display: 'flex' }}>
                  <div style={{ width: `${(ok / total) * 100}%`, background: OK, transition: 'width .6s' }} />
                  <div style={{ width: `${(ko / total) * 100}%`, background: BAD, transition: 'width .6s' }} />
                </div>
              )}
            </div>
            {r.error && <div style={{ padding: '0 14px 10px 33px', fontSize: 12, color: BAD }} data-no-tr>{r.error}</div>}
            {isOpen && (
              <div style={{ padding: '0 14px 14px' }}>
                {phones.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                    {phones.map(ph => (
                      <div key={ph.phone} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 10, background: '#0D0D0F', border: `1px solid ${EDGE}` }}>
                        <span style={{ width: 8, height: 8, borderRadius: 99, flex: 'none', background: ph.finished ? (ph.fail ? '#FBBF24' : OK) : '#60A5FA' }} className={ph.finished ? undefined : 'pol-live'} />
                        <span data-no-tr style={{ fontSize: 12.5, fontWeight: 700, color: INK, minWidth: 90 }}>{ph.phone}</span>
                        <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          <b style={{ color: OK }}>{`✓ ${ph.ok}`}</b>{ph.fail > 0 && <b style={{ color: BAD, marginLeft: 6 }}>{`✗ ${ph.fail}`}</b>}{ph.skipped > 0 && <span style={{ color: MUTED, marginLeft: 6 }}>{`🔎 ${ph.skipped}`}</span>}
                        </span>
                        <span data-no-tr style={{ flex: 1, minWidth: 0, fontSize: 12, color: MUTED, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ph.finished ? 'terminé' : ph.last}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  <button type="button" style={btn} onClick={() => setRaw(v => !v)}>{raw ? 'Masquer le journal' : 'Journal détaillé'}</button>
                  {logs.length > 0 && <button type="button" style={btn} onClick={() => { try { navigator.clipboard.writeText(logs.map(l => l.line).join('\n')); toast('Journal copié : colle-le à Claude ou à l’équipe', 'ok') } catch { toast('Copie impossible', 'bad') } }}>📋 Copier le journal</button>}
                </div>
                {(raw || !phones.length) && (
                  <div ref={box} data-no-tr style={{ maxHeight: 360, overflow: 'auto', padding: 10, borderRadius: 10, background: '#09090A', border: `1px solid ${EDGE}`, fontFamily: "'JetBrains Mono',monospace", fontSize: 11.5, lineHeight: 1.55, color: '#C4C4CC', whiteSpace: 'pre-wrap' }}>
                    {logs.length ? logs.map(l => <div key={l.id}>{l.line}</div>) : <span style={{ color: DIM }}>{r.status === 'queued' ? 'En attente qu’un serveur prenne la session…' : 'Pas encore de journal.'}</span>}
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
