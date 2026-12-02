import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StatBar } from '@/components/CineHero'
import { onlyDevicesRuns } from '@/lib/runSource'
import { PageHeader, UnderlineTabs } from '@/components/Kit'
import type { User } from '@supabase/supabase-js'
import { supabase, type ScheduledPost, type PostRun } from '@/lib/supabase'
import type { Theme, InfraKey } from '@/lib/theme'
import { Btn, Chip, Icon, Panel, Empty, Modal, SkeletonRows, toast } from '@/lib/ui'
import type { OrgState } from '@/lib/data'
import { useConnections } from '@/lib/connections'
import { queryTaskResults } from '@/lib/geelark'
import { counts, runState, relaunchFromDetails, setRelaunch, type HistoryEntry } from '@/lib/runHistory'
import { recoverLast24h } from '@/lib/recoverHistory'

// Libellé du jour d'un run (regroupement de la liste).
function dayLabel(ts: number): string {
  const d = new Date(ts), t = new Date(); t.setHours(0, 0, 0, 0)
  const k = new Date(d); k.setHours(0, 0, 0, 0)
  const diff = Math.round((t.getTime() - k.getTime()) / 86400000)
  if (diff === 0) return 'Aujourd’hui'
  if (diff === 1) return 'Hier'
  const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ── Un « run » unifié (post_runs directs + scheduled_posts exécutés) ────────────
interface AccountResult { name: string; ok: boolean; error?: string; pending?: boolean }
interface RunItem {
  id: string
  ok: number
  total: number
  title: string
  meta: string
  ts: number       // pour tri
  when: string     // libellé relatif
  accounts?: AccountResult[]   // détail par compte (qui a posté, qui a échoué)
  state?: 'running' | 'interrupted'   // run client pas encore conclu (cf. runHistory.ts)
  pending?: number                    // comptes dont le résultat n'est pas encore connu
  recovered?: boolean                 // reconstitué depuis l'historique GeeLark
}

function asArray(v: unknown): any[] {
  if (Array.isArray(v)) return v
  if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p : [] } catch { return [] } }
  return []
}

// « il y a X min / h », « hier HH:MM », date sinon.
function relLabel(iso: string): string {
  const d = new Date(iso); const ms = Date.now() - d.getTime()
  if (isNaN(d.getTime())) return '—'
  const min = Math.floor(ms / 60000)
  if (min < 1) return "à l'instant"
  if (min < 60) return `il y a ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `il y a ${h} h`
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  if (h < 48) return `hier ${time}`
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + time
}

function runMeta(type: string): string {
  if (type === 'tiktok') return 'Mass Posting · TikTok'
  if (type === 'story') return 'Story · Instagram'
  if (type === 'warmup') return 'Warmup'
  if (type === 'mass_posting') return 'Mass Posting · Instagram'
  if (type === 'flow') return 'Flow Builder'
  return 'Publication · Instagram'
}
function schedMeta(p: ScheduledPost): string {
  const base = p.type === 'story' ? 'Story programmée · Instagram' : p.type === 'tiktok' ? 'Publication programmée · TikTok' : 'Publication programmée · Instagram'
  return p.created_by_name ? `${base} · ${p.created_by_name}` : base
}
// Coût crédits d'un run (estimation : story 1/compte, sinon 2/compte).
function runCost(type: string, total: number): number {
  return (type === 'story' ? 1 : 2) * total
}

type Filter = 'all' | 'ok' | 'ko'

export default function Activity({ theme, infra, user, org, onNavigate }: {
  theme: Theme; infra: InfraKey; user: User; org: OrgState; onNavigate?: (p: string) => void
}) {
  const { currentOrg } = org
  const [runs, setRuns] = useState<RunItem[]>([])
  const [kpi, setKpi] = useState({ count7: 0, rate: 0, failed7: 0, credits7: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [detail, setDetail] = useState<RunItem | null>(null)
  const { bearer } = useConnections(user, org)
  // Lignes post_runs brutes : sert à retrouver le résultat des comptes « en attente ».
  const rawRef = useRef<{ id: string; created_at: string; details: HistoryEntry[] }[]>([])
  const [recovering, setRecovering] = useState(false)

  // Relancer : un post programmé échoué repasse en 'pending' (le serveur le relance).
  // Un run client (id 'run-…') ne peut pas être relancé côté serveur → message.
  async function relancer(r: RunItem) {
    if (r.id.startsWith('sched-')) {
      const id = r.id.slice('sched-'.length)
      const { error } = await supabase.from('scheduled_posts').update({ status: 'pending' }).eq('id', id)
      toast(error ? `Échec : ${error.message}` : 'Post remis en file — le serveur relancera les comptes échoués.', error ? 'bad' : 'ok')
      if (!error) load()
    } else {
      // Run lancé depuis l'app : on rouvre le bon composer avec SEULEMENT les comptes échoués.
      const raw = rawRef.current.find(x => 'run-' + x.id === r.id)
      const rl = raw ? relaunchFromDetails(raw.details) : null
      if (rl && onNavigate) { setRelaunch(rl); onNavigate('publish'); return }
      toast('Ce run a été lancé depuis ton PC — relance-le depuis Publication (les runs serveur, eux, sont relançables ici).', 'info', 7000)
    }
  }

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true)
    setError(null)
    const scope = (q: any) => currentOrg ? q.eq('org_id', currentOrg.id) : q.eq('user_id', user.id).is('org_id', null)
    const [prRes, spRes] = await Promise.all([
      // Activité = les lancements des téléphones GeeLark / Cloud ; ceux d'iRemoTech ont leur page (Suivi des comptes)
      onlyDevicesRuns(scope(supabase.from('post_runs').select('id,type,ok_count,err_count,total,created_at,details')))
        .order('created_at', { ascending: false }).limit(100),
      scope(supabase.from('scheduled_posts').select('*'))
        .in('status', ['done', 'failed']).order('executed_at', { ascending: false }).limit(100),
    ])
    if (prRes.error && spRes.error) { setError('Impossible de charger ton activité.'); setLoading(false); return }

    const items: (RunItem & { type: string })[] = []
    const raw: typeof rawRef.current = []
    for (const r of ((prRes.data ?? []) as (PostRun & { details?: unknown })[])) {
      const total = r.total ?? 0
      const ok = r.ok_count ?? 0
      const det = asArray(r.details) as HistoryEntry[]
      raw.push({ id: r.id, created_at: r.created_at, details: det })
      const state = runState(det, new Date(r.created_at).getTime())
      const accounts = det
        .map((d: any) => ({
          name: String(d?.name ?? '—'), ok: !!d?.ok, pending: !!d?.pending,
          error: d?.pending ? (state === 'interrupted' ? 'interrompu (résultat inconnu)' : 'en cours…') : d?.error ? String(d.error) : undefined,
        }))
      items.push({
        id: 'run-' + r.id, type: r.type, ok, total,
        title: `${total} compte${total > 1 ? 's' : ''}`,
        meta: runMeta(r.type), ts: new Date(r.created_at).getTime(), when: relLabel(r.created_at),
        accounts: accounts.length ? accounts : undefined,
        state: state === 'done' ? undefined : state,
        pending: state === 'running' ? det.filter(d => d?.pending).length : 0,
        recovered: det.some(d => d?.recovered),
      })
    }
    rawRef.current = raw
    for (const p of ((spRes.data ?? []) as ScheduledPost[])) {
      const phoneArr = asArray(p.phones)
      const total = phoneArr.length
      const ok = p.status === 'done' ? total : 0
      const ref = p.executed_at ?? p.created_at
      const label = p.caption?.trim() || (p.type === 'story' ? 'Story' : 'Publication')
      // Détail par compte depuis result.details si présent, sinon depuis la liste des
      // comptes (tous OK si done, tous en échec si failed).
      const resDetails = asArray((p.result as any)?.details)
      const nameOf = (ph: any): string => typeof ph === 'string' ? ph : String(ph?.name ?? ph?.phone_name ?? ph?.ig_username ?? ph?.geelark_id ?? '—')
      const accounts: AccountResult[] = resDetails.length
        ? resDetails.map((d: any) => ({ name: String(d?.name ?? '—'), ok: !!d?.ok, error: d?.error ? String(d.error) : undefined }))
        : phoneArr.map(ph => ({ name: nameOf(ph), ok: p.status === 'done', error: p.status === 'done' ? undefined : 'non publié' }))
      items.push({
        id: 'sched-' + p.id, type: p.type ?? 'reels', ok, total,
        title: `${total} compte${total > 1 ? 's' : ''} · ${label}`,
        meta: schedMeta(p), ts: new Date(ref).getTime(), when: relLabel(ref),
        accounts: accounts.length ? accounts : undefined,
      })
    }
    items.sort((a, b) => b.ts - a.ts)

    // KPIs sur 7 jours.
    const weekAgo = Date.now() - 7 * 86400000
    const recent = items.filter(i => i.ts >= weekAgo)
    const okSum = recent.reduce((s, i) => s + i.ok, 0)
    const totSum = recent.reduce((s, i) => s + i.total, 0)
    const failed = recent.reduce((s, i) => s + Math.max(0, i.total - i.ok - (i.pending ?? 0)), 0)
    const credits = recent.reduce((s, i) => s + runCost(i.type, i.total), 0)
    setKpi({
      count7: recent.length,
      rate: totSum ? Math.round((okSum / totSum) * 100) : 0,
      failed7: failed,
      credits7: credits,
    })
    setRuns(items.map(({ type, ...rest }) => ({ ...rest })))
    setLoading(false)
  }, [currentOrg?.id, user.id])

  useEffect(() => { load() }, [load])

  // Comptes « en attente » dont la tâche GeeLark est connue : on va chercher le vrai
  // résultat (/task/query) — utile quand l'onglet a été fermé en plein run.
  const checkedAt = useRef(0)
  useEffect(() => {
    if (!bearer || loading || Date.now() - checkedAt.current < 60_000) return
    const rows = rawRef.current.filter(r => r.details.some(d => d?.pending && d.taskId))
    if (!rows.length) return
    checkedAt.current = Date.now()
    let cancelled = false
    void (async () => {
      try {
        const res = await queryTaskResults(bearer, [...new Set(rows.flatMap(r => r.details.filter(d => d?.pending && d.taskId).map(d => d.taskId!)))])
        let changed = false
        for (const r of rows) {
          let touched = false
          const details = r.details.map(d => {
            const t = d?.pending && d.taskId ? res[d.taskId] : undefined
            if (!t) return d
            if (t.status === 3) { touched = true; return { ...d, ok: true, pending: false } }
            if ([4, 7, 8].includes(t.status)) { touched = true; return { ...d, ok: false, pending: false, error: t.error ?? `statut ${t.status}` } }
            return d
          })
          if (!touched || cancelled) continue
          const c = counts(details)
          const { error } = await supabase.from('post_runs').update({ details, ok_count: c.ok, err_count: c.err }).eq('id', r.id)
          if (!error) changed = true
        }
        if (changed && !cancelled) load(true)
      } catch { /* GeeLark indisponible : on réessaiera au prochain chargement */ }
    })()
    return () => { cancelled = true }
  }, [bearer, loading, runs, load])

  // Récupération des dernières 24 h depuis GeeLark (runs interrompus avant cette
  // mise à jour, jamais enregistrés). Lancée une fois automatiquement par compte.
  const recover = useCallback(async (auto: boolean) => {
    if (!bearer || recovering) return
    setRecovering(true)
    try {
      const r = await recoverLast24h({ bearer, userId: user.id, orgId: currentOrg?.id ?? null })
      if (r.ok && r.runs > 0) { toast(`${r.runs} run(s) des dernières 24 h récupéré(s) depuis GeeLark (${r.tasks} tâche(s)).`, 'ok', 6000); load(true) }
      else if (!auto) toast(r.ok ? 'Rien à récupérer : tout ce que GeeLark a fait ces dernières 24 h est déjà dans l’historique.' : `Récupération impossible : ${r.error}`, r.ok ? 'info' : 'bad', 6000)
    } catch (e) {
      if (!auto) toast(`Récupération impossible : ${e instanceof Error ? e.message : String(e)}`, 'bad', 6000)
    } finally { setRecovering(false) }
  }, [bearer, recovering, user.id, currentOrg?.id, load])
  useEffect(() => {
    if (!bearer) return
    const key = `sf-recover24:${currentOrg?.id ?? user.id}`
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, String(Date.now())) } catch { return }
    void recover(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bearer, currentOrg?.id, user.id])

  // Rafraîchissement live : dès qu'un run est enregistré (post_runs) ou qu'un post
  // programmé passe done/failed (scheduled_posts), on recharge. + repli au refocus.
  useEffect(() => {
    // Limité à MES lignes et regroupé : le serveur met à jour les stories à chaque
    // tick (rafales d'événements) → un seul rechargement silencieux toutes les 1,5 s.
    const filter = currentOrg ? `org_id=eq.${currentOrg.id}` : `user_id=eq.${user.id}`
    let t: ReturnType<typeof setTimeout> | null = null
    const soon = () => { if (t) clearTimeout(t); t = setTimeout(() => load(true), 1500) }
    const ch = supabase.channel('activity-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_runs', filter }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scheduled_posts', filter }, soon)
      .subscribe()
    const onFocus = () => { if (document.visibilityState === 'visible') load(true) }
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('focus', onFocus)
    return () => { if (t) clearTimeout(t); supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onFocus); window.removeEventListener('focus', onFocus) }
  }, [load])

  const filters: { k: Filter; l: string; n: number }[] = useMemo(() => [
    { k: 'all', l: 'Tout', n: runs.length },
    { k: 'ok', l: 'Réussis', n: runs.filter(r => r.total > 0 && r.ok === r.total).length },
    { k: 'ko', l: 'Incomplets', n: runs.filter(r => r.ok < r.total).length },
  ], [runs])

  const shown = useMemo(() => runs.filter(r =>
    filter === 'all' || (filter === 'ok' && r.total > 0 && r.ok === r.total) || (filter === 'ko' && r.ok < r.total)
  ), [runs, filter])

  return (
    <div style={{ animation: 'aIn .3s cubic-bezier(0.16,1,0.3,1) both' }}>
      <PageHeader kicker="Historique" title="Activité" sub="Tous tes runs, du plus récent au plus ancien. Relance les comptes échoués en 1 clic, sans reconstruire la diffusion."
        actions={<Btn theme={theme} icon="M21 2v6h-6|M3 12a9 9 0 0 1 15-6.7L21 8" label={recovering ? 'Récupération…' : 'Récupérer les dernières 24 h'} disabled={!bearer || recovering} onClick={() => recover(false)} />} />

      <StatBar items={[
        { l: 'Runs · 7 jours', v: kpi.count7 },
        { l: 'Taux de succès', v: kpi.count7 ? `${kpi.rate} %` : '—', c: kpi.count7 ? (kpi.rate < 80 ? '#FBBF24' : '#4ADE80') : undefined },
        { l: 'Comptes échoués', v: kpi.failed7, c: kpi.failed7 ? '#FBBF24' : undefined, sub: kpi.failed7 ? <span style={{ color: '#7C7C86' }}>relançables en un clic</span> : <span style={{ color: '#4ADE80' }}>aucun</span>, onClick: kpi.failed7 ? () => setFilter('ko') : undefined },
        { l: 'Crédits · 7 jours', v: kpi.credits7.toLocaleString('fr-FR'), c: '#C4B5FD' },
      ]} />

      <UnderlineTabs<Filter> value={filter} onChange={setFilter} items={filters.map(f => ({ k: f.k, l: f.l, n: f.n }))} />

      <Panel theme={theme}>

        {loading ? (
          <SkeletonRows rows={5} avatar />
        ) : error ? (
          <Empty icon="M12 9v4|M12 17h.01|M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" title="Erreur" text={error} />
        ) : shown.length === 0 ? (
          <Empty icon="M22 12h-4l-3 9L9 3l-3 9H2" title="Aucun run" text="Tes publications et tes runs apparaîtront ici avec leur taux de réussite." />
        ) : shown.map((r, i) => {
          const ok = r.total > 0 && r.ok === r.total
          const pct = r.total ? Math.round((r.ok / r.total) * 100) : 0
          const day = dayLabel(r.ts), prevDay = i ? dayLabel(shown[i - 1].ts) : null
          return (
            <div key={r.id}>
            {day !== prevDay && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 20px 8px', borderTop: i ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>
                <span style={{ fontSize: 13, fontWeight: 750, color: '#F4F4F5', letterSpacing: '-0.01em' }}>{day}</span>
                <span style={{ fontSize: 12, color: '#7C7C86' }}>{shown.filter(x => dayLabel(x.ts) === day).length} run(s)</span>
              </div>
            )}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 14, padding: '10px 20px', minHeight: 62, boxSizing: 'border-box', flexWrap: 'wrap',
              transition: 'background .12s ease',
            }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
              <span style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderRadius: 99, flexShrink: 0,
                background: ok ? 'rgba(74,222,128,0.1)' : 'rgba(251,191,36,0.1)',
                color: ok ? '#4ADE80' : '#FBBF24',
              }}><Icon d={ok ? 'M20 6L9 17l-5-5' : 'M12 7v6|M12 17h.01'} size={16} sw={2.6} /></span>
              <span style={{ flex: '1 1 200px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 650, color: '#F4F4F5', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</span>
                  {r.state === 'running' && <Chip text="En cours" tone="info" />}
                  {r.state === 'interrupted' && <Chip text="Interrompu" tone="warn" />}
                  {r.recovered && <Chip text="Récupéré" />}
                </span>
                <span style={{ fontSize: 12, color: '#7C7C86' }}>{r.meta}</span>
              </span>
              <span style={{ width: 120, display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0 }}>
                <span style={{ display: 'flex', height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden', gap: r.ok && r.ok < r.total ? 2 : 0 }}>
                  <span style={{ display: 'block', height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg,#22C55E,#4ADE80)' }} />
                  {r.total > r.ok && <span style={{ display: 'block', height: '100%', width: `${100 - pct}%`, background: '#E5484D', opacity: r.state === 'running' ? 0.35 : 0.85 }} />}
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: ok ? '#4ADE80' : '#FBBF24', fontFamily: "'JetBrains Mono', monospace" }}>{r.ok}/{r.total}</span>
              </span>
              <span style={{ fontSize: 12, color: '#7C7C86', minWidth: 84, textAlign: 'right', flexShrink: 0 }}>{r.when}</span>
              <span style={{ display: 'flex', justifyContent: 'flex-end', gap: 5, flexShrink: 0, minWidth: 230 }}>
                <Btn theme={theme} sm tone="quiet" icon="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6" label="Détails" onClick={() => setDetail(r)} />
                {!ok && r.state !== 'running' && <Btn theme={theme} sm icon="M21 2v6h-6|M3 12a9 9 0 0 1 15-6.7L21 8" label={`Relancer ${r.total - r.ok}`} onClick={() => relancer(r)} />}
              </span>
            </div>
            </div>
          )
        })}
      </Panel>

      {detail && (
        <Modal theme={theme} title={detail.title} sub={detail.meta} icon="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6"
          onClose={() => setDetail(null)} footer={<Btn theme={theme} tone="quiet" label="Fermer" onClick={() => setDetail(null)} />}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {([['Comptes réussis', `${detail.ok} / ${detail.total}`], ['Taux', `${detail.total ? Math.round((detail.ok / detail.total) * 100) : 0} %`], ['Quand', detail.when], ['Type', detail.meta]] as [string, string][]).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
                <span style={{ color: '#8B8B94' }}>{k}</span><span style={{ fontWeight: 500, color: '#EDEDEF', fontVariantNumeric: 'tabular-nums' }}>{v}</span>
              </div>
            ))}
            <div style={{ marginTop: 4 }}>
              <Chip text={detail.ok === detail.total ? 'Tous publiés' : `${detail.total - detail.ok} échec(s)`} tone={detail.ok === detail.total ? 'ok' : 'warn'} />
            </div>

            {/* Détail par compte : qui a posté, qui a échoué (et pourquoi). */}
            {detail.accounts && detail.accounts.length > 0 && (
              <div style={{ marginTop: 4, borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 500, color: '#8B8B94', marginBottom: 8 }}>
                  Détail par compte
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', maxHeight: 260, overflowY: 'auto', borderRadius: 8, border: '1px solid rgba(255,255,255,0.07)' }}>
                  {[...detail.accounts].sort((a, b) => Number(a.ok) - Number(b.ok)).map((a, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', minHeight: 36, boxSizing: 'border-box', borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, flexShrink: 0, color: a.ok ? '#4ADE80' : '#FBBF24' }}>
                        <Icon d={a.ok ? 'M20 6L9 17l-5-5' : 'M12 9v4|M12 17h.01|M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'} size={11} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 400, color: '#EDEDEF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
                      {!a.ok && <span style={{ fontSize: 11.5, color: '#FBBF24', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.error || 'échec'}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
