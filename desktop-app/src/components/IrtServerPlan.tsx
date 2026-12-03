// Posts PRÉVUS d'une session serveur (demande du propriétaire, 03/12/2026 : « pouvoir voir les infos de chaque post
// programmé »). Une session affichait son titre (« Reels · 10 iPhone(s) · 250 post(s) ») et, une fois lancée, son
// journal : avant l'heure, rien ne disait QUEL compte publie QUOI. Ici, une ligne par post : iPhone, compte, média de la
// Banque (clic = l'ouvrir), description, lieu ou lien CTA, et son état quand la session a tourné (publié, raté, ignoré).
// Le plan est lourd : lu à l'ouverture de la session seulement (`fetchRunPlan`, gardé en mémoire).
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { supabase } from '@/lib/supabase'
import { fetchRunPlan, planRows, filterPlanRows, type PlanRow, type ServerRun } from '@/lib/irtServer'
import type { ServerPlan } from '@/lib/irtServerSession'
import { toast } from '@/lib/ui'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.07)', OK = '#4ADE80', BAD = '#F87171', GOLD = '#E9C46A'
const btn: CSSProperties = { height: 28, padding: '0 10px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 500, background: '#161618', border: '1px solid rgba(255,255,255,0.09)', color: '#E4E4E7', whiteSpace: 'nowrap' }
const STATE: Record<PlanRow['state'], { t: string; c: string }> = {
  todo: { t: 'à faire', c: MUTED }, ok: { t: '✓ publié', c: OK }, fail: { t: '✗ raté', c: BAD },
  check: { t: '? à vérifier', c: GOLD }, skipped: { t: '🔎 ignoré', c: GOLD },
}
const PAGE = 60

/** Ouvre un média de la Banque dans un nouvel onglet (lien signé valable 10 min). */
async function openMedia(m: PlanRow['media'][number]) {
  let url = m.url
  if (m.path) { const { data } = await supabase.storage.from('content').createSignedUrl(m.path, 600); url = data?.signedUrl ?? url }
  if (url) window.open(url, '_blank', 'noopener')
  else toast('Fichier introuvable dans la Banque (supprimé ?)', 'bad')
}

export default function IrtServerPlan({ run, startOpen }: { run: ServerRun; /** session pas encore lancée : la liste est dépliée d'origine */ startOpen: boolean }) {
  const [plan, setPlan] = useState<ServerPlan | null | undefined>(undefined)   // undefined = lecture en cours
  const [open, setOpen] = useState(startOpen)
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [full, setFull] = useState<Set<string>>(new Set())   // descriptions dépliées
  useEffect(() => {
    if (!open) return
    let alive = true
    setPlan(undefined)
    void fetchRunPlan(run.id).then(p => { if (alive) setPlan(p) }, () => { if (alive) setPlan(null) })
    return () => { alive = false }
  }, [run.id, open])
  const rows = useMemo(() => planRows(plan, run.progress), [plan, run.progress])
  const list = useMemo(() => filterPlanRows(rows, q), [rows, q])
  const count = (s: PlanRow['state']) => rows.filter(r => r.state === s).length
  const scheduled = run.status === 'scheduled' || run.status === 'queued'

  if (!open) return <button type="button" style={{ ...btn, marginBottom: 8 }} onClick={() => setOpen(true)}>📋 Voir les posts prévus</button>
  return (
    <div style={{ marginBottom: 12, borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0D0D0F', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '9px 11px', borderBottom: `1px solid ${EDGE}` }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: INK }}>📋 Posts prévus</span>
        {plan && <span style={{ fontSize: 12, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>
          {`${rows.length} sur ${new Set(rows.map(r => r.dev)).size} iPhone(s)`}
          {!scheduled && <>
            {count('ok') > 0 && <b style={{ color: OK, marginLeft: 8 }}>{`✓ ${count('ok')}`}</b>}
            {count('fail') > 0 && <b style={{ color: BAD, marginLeft: 8 }}>{`✗ ${count('fail')}`}</b>}
            {count('check') > 0 && <b style={{ color: GOLD, marginLeft: 8 }}>{`? ${count('check')}`}</b>}
            {count('skipped') > 0 && <b style={{ color: GOLD, marginLeft: 8 }}>{`🔎 ${count('skipped')}`}</b>}
            {count('todo') > 0 && <span style={{ marginLeft: 8 }}>{`${count('todo')} à faire`}</span>}
          </>}
        </span>}
        <input value={q} onChange={e => { setQ(e.target.value); setShown(PAGE) }} placeholder="Chercher un compte, un iPhone, un média…"
          style={{ ...btn, cursor: 'text', flex: '1 1 180px', minWidth: 0, marginLeft: 'auto', maxWidth: 300 }} />
        <button type="button" style={{ ...btn, color: MUTED }} onClick={() => setOpen(false)}>Replier</button>
      </div>
      {plan === undefined ? <div style={{ padding: 12, fontSize: 12.5, color: MUTED }}>Lecture des posts prévus…</div>
        : !plan || !rows.length ? <div style={{ padding: 12, fontSize: 12.5, color: MUTED }}>Le détail de cette session n’est plus disponible.</div>
        : !list.length ? <div style={{ padding: 12, fontSize: 12.5, color: MUTED }}>Aucun post ne correspond à cette recherche.</div>
        : <>
          {list.slice(0, shown).map((r, i) => {
            const k = `${r.dev}:${r.j}`, st = STATE[r.state], newPhone = i === 0 || list[i - 1].dev !== r.dev
            const text = r.bio ?? r.caption
            return (
              <div key={k}>
                {newPhone && <div data-no-tr style={{ padding: '7px 11px', fontSize: 12, fontWeight: 700, color: INK, background: '#131316', borderTop: i ? `1px solid ${EDGE}` : 'none' }}>
                  {r.phone} <span style={{ fontWeight: 500, color: DIM }}>{`· ${list.filter(x => x.dev === r.dev).length}`}</span>
                </div>}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', padding: '9px 11px', borderTop: `1px solid ${EDGE}`, fontSize: 12.5 }}>
                  <span style={{ flex: 'none', width: 22, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{r.j + 1}</span>
                  <span data-no-tr style={{ flex: '0 0 150px', minWidth: 0, fontWeight: 650, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.account}</span>
                  <span style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {r.media.length > 0 && <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {r.media.map(m => <button key={m.id} type="button" data-no-tr title="Ouvrir ce média de la Banque" onClick={() => void openMedia(m)}
                        style={{ maxWidth: '100%', padding: '2px 8px', borderRadius: 7, border: `1px solid ${EDGE}`, background: 'rgba(255,255,255,0.03)', color: '#D4D4D8', fontSize: 12, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{`▶ ${m.title}`}</button>)}
                    </span>}
                    {text && <span data-no-tr title={full.has(k) ? undefined : 'Cliquer pour tout lire'} onClick={() => setFull(f => { const n = new Set(f); n.has(k) ? n.delete(k) : n.add(k); return n })}
                      style={{ color: MUTED, lineHeight: 1.45, whiteSpace: 'pre-wrap', cursor: 'pointer', ...(full.has(k) ? {} : { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' }) }}>{text}</span>}
                    {(r.location || r.link) && <span style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', fontSize: 12, color: DIM }}>
                      {r.location && <span data-no-tr>{`📍 ${r.location}`}</span>}
                      {r.link && <span data-no-tr style={{ color: GOLD, overflow: 'hidden', textOverflow: 'ellipsis' }}>{`🔗 ${r.link}`}</span>}
                    </span>}
                    {r.error && <span data-no-tr style={{ fontSize: 12, color: r.state === 'check' ? GOLD : '#FCA5A5' }}>{r.error}</span>}
                  </span>
                  <span style={{ flex: 'none', height: 22, padding: '0 8px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', fontSize: 11.5, fontWeight: 700, color: st.c, background: `${st.c}1A`, border: `1px solid ${st.c}33` }}>{scheduled && r.state === 'todo' ? 'programmé' : st.t}</span>
                </div>
              </div>
            )
          })}
          {list.length > shown && <div style={{ padding: 10, borderTop: `1px solid ${EDGE}`, textAlign: 'center' }}>
            <button type="button" style={btn} onClick={() => setShown(n => n + 120)}>{`Afficher plus (${list.length - shown} de plus)`}</button>
          </div>}
        </>}
    </div>
  )
}
