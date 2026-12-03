import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Theme, InfraKey } from '@/lib/theme'
import { Btn, Empty, FIELD, Icon, Panel, Segmented, Skeleton, Modal, SkeletonRows, toast, confirmDialog, useNarrow } from '@/lib/ui'
import { PageHeader } from '@/components/Kit'
import { StatBar } from '@/components/CineHero'
import { openTool } from '@/lib/openTool'
import { fetchAllRows } from '@/lib/bankStorage'
import type { OrgState } from '@/lib/data'
import { fmtNumber, scopeInfra } from '@/lib/data'
import { deriveHealth } from '@/lib/health'
import { fetchAllPhones, geelarkStatusLabel, stopPhones } from '@/lib/geelark'
import { releasePhone, isPhoneOn, onWatchguard } from '@/lib/phoneWatch'
import { useConnections } from '@/lib/connections'

// ── Type Phone (sous-ensemble réel de la table `phones`, aligné sur
//    electron-app/src/lib/supabase.ts). Lecture seule pour cette passe. ──────────
interface Phone {
  id: string
  phone_name: string
  ig_username: string | null
  ig_status: string | null
  group_name: string | null
  status: string
  total_views: number | null
  pp_url: string | null
  last_post_at: string | null
  account_state: string | null
  geelark_id: string | null
  link: string | null
}

// La santé est dérivée honnêtement dans src/lib/health.ts (partagé avec l'écran Santé).

const STATUS_LABEL: Record<string, string> = {
  online: 'En ligne', warming: 'Warmup', limited: 'Limité', offline: 'Hors ligne', error: 'Erreur',
}
// La fabrique StatusDot attend 'warmup' pour l'animation (la DB stocke 'warming').
function dotKind(status: string): string {
  return status === 'warming' ? 'warmup' : status
}

function fmtViews(n: number | null): string {
  if (!n) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)} K`
  return String(n)
}

const COLS = '30px 30px minmax(0,1.4fr) 130px 120px 120px'

const POWER_ICON = 'M18.36 6.64a9 9 0 1 1-12.73 0|M12 2v10'

// Bouton d'alimentation en tête de ligne : vert = allumé (clic → éteindre), gris = éteint.
function PowerBtn({ on, busy, onClick }: { on: boolean; busy: boolean; onClick: () => void }) {
  const [hover, setHover] = useState(false)
  const color = busy ? '#A1A1AA' : !on ? '#5A5A63' : hover ? '#F87171' : '#4ADE80'
  return (
    <button
      type="button" disabled={!on || busy}
      title={busy ? 'Extinction…' : on ? 'Éteindre le téléphone' : 'Téléphone éteint'}
      aria-label={on ? 'Éteindre le téléphone' : 'Téléphone éteint'}
      onClick={e => { e.stopPropagation(); onClick() }}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, padding: 0,
        borderRadius: 6, cursor: on && !busy ? 'pointer' : 'default', color,
        background: on && hover && !busy ? 'rgba(248,113,113,0.08)' : 'transparent',
        border: `1px solid ${on && !busy ? (hover ? 'rgba(248,113,113,0.35)' : 'rgba(74,222,128,0.25)') : 'rgba(255,255,255,0.07)'}`,
        transition: 'color .12s ease, border-color .12s ease, background .12s ease',
        animation: busy ? 'aPulse 1s ease-in-out infinite' : undefined,
      }}
    ><Icon d={POWER_ICON} size={12} sw={2} /></button>
  )
}


// ── Case à cocher (portée du prototype) ────────────────────────────────────────
function Check({ on, mid, accent, onClick }: { on: boolean; mid?: boolean; accent?: string; onClick: () => void }) {
  return (
    <span
      onClick={e => { e.stopPropagation(); onClick() }}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 15, height: 15, borderRadius: 4, cursor: 'pointer', flexShrink: 0, boxSizing: 'border-box',
        background: on || mid ? (accent || '#8B7CF6') : 'transparent',
        border: on || mid ? 'none' : '1px solid rgba(255,255,255,0.18)',
        color: '#fff', fontSize: 11, fontWeight: 600, transition: 'background .12s ease, border-color .12s ease',
      }}
    >{mid ? '–' : on ? '✓' : ''}</span>
  )
}

const TH: CSSProperties = {
  fontSize: 11, fontWeight: 500, color: '#7C7C86',
}

function ctaKey(p: { geelark_id: string | null; id: string }): string { return `sf-story-link-${p.geelark_id ?? p.id}` }

export default function Phones({ theme, infra, user, org, isSuperAdmin, onNavigate }: {
  theme: Theme; infra: InfraKey; user: User; org: OrgState; isSuperAdmin?: boolean; onNavigate?: (p: string) => void
}) {
  const { currentOrg, role, perms } = org
  const narrow = useNarrow()   // téléphone : pas de colonne « Groupe », bouton Réglages en icône → tout tient sans défiler de côté
  const cols = narrow ? '30px 24px minmax(0,1fr) auto 34px' : COLS
  const [phones, setPhones] = useState<Phone[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'on' | 'off' | 'risk'>('all')
  const [group, setGroup] = useState('Tous')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [createOpen, setCreateOpen] = useState(false)
  const [settingsPhone, setSettingsPhone] = useState<Phone | null>(null)
  const [groupModal, setGroupModal] = useState(false)
  const [confirmDel, setConfirmDel] = useState<string[] | null>(null)
  const [deleting, setDeleting] = useState(false)
  const conns = useConnections(user, org)
  const bearer = conns.bearer
  const [syncing, setSyncing] = useState(false)

  // Statut RÉEL chez GeeLark (geelark_id → 0 allumé, 1 éteint, 2 démarrage, 3 arrêt) :
  // la colonne `phones.status` n'est mise à jour qu'à la synchro, trop vieille pour
  // savoir quel téléphone consomme maintenant.
  const [live, setLive] = useState<Map<string, number>>(new Map())
  const [stopping, setStopping] = useState<Set<string>>(new Set())
  const [serverLate, setServerLate] = useState(false)
  const refreshLive = useCallback(async () => {
    if (!bearer || infra === 'cloud') return
    try { setLive(new Map((await fetchAllPhones(bearer)).map(p => [String(p.id), Number(p.status)]))) } catch { /* garde le dernier état */ }
  }, [bearer, infra])
  useEffect(() => {
    void refreshLive()
    const iv = setInterval(() => { if (document.visibilityState === 'visible') void refreshLive() }, 30_000)
    return () => clearInterval(iv)
  }, [refreshLive])
  useEffect(() => onWatchguard(r => setServerLate(r.serverLate)), [])

  const stopGeelark = useCallback(async (gids: string[]) => {
    const ids = [...new Set(gids)]
    if (!bearer || ids.length === 0) return
    setStopping(prev => new Set([...prev, ...ids]))
    try {
      await stopPhones(bearer, ids)
      await Promise.all(ids.map(id => releasePhone(id)))
      setLive(prev => { const n = new Map(prev); ids.forEach(id => n.set(id, 3)); return n })
      toast(ids.length > 1 ? `${ids.length} téléphones éteints` : 'Téléphone éteint', 'ok')
      setTimeout(() => { void refreshLive() }, 8000)
    } catch (e) {
      toast(`Impossible d'éteindre : ${e instanceof Error ? e.message : String(e)}`, 'bad')
    } finally {
      setStopping(prev => { const n = new Set(prev); ids.forEach(id => n.delete(id)); return n })
    }
  }, [bearer, refreshLive])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    // 🔒 Membre restreint à des groupes → on ne charge que ceux-là (même règle que data.ts).
    const restrictedGroups = (role && role !== 'owner' && role !== 'admin' && perms?.phone_groups?.mode === 'allow')
      ? (perms.phone_groups.list ?? [])
      : null
    // Paginé : Supabase plafonne à 1 000 lignes par requête (offres à téléphones illimités).
    const make = () => {
      let query = supabase
        .from('phones')
        .select('id,phone_name,ig_username,ig_status,group_name,status,total_views,pp_url,last_post_at,account_state,geelark_id,link')
        .order('phone_name').order('id')
      query = currentOrg
        ? query.eq('org_id', currentOrg.id)
        : query.eq('user_id', user.id).is('org_id', null)
      query = scopeInfra(query, infra)
      if (restrictedGroups) query = query.in('group_name', restrictedGroups)
      return query
    }
    const { data, error: err } = await fetchAllRows<Phone>(make)
    if (err) { setError('Erreur de chargement des appareils.'); setPhones([]) }
    else setPhones((data ?? []) as Phone[])
    setLoading(false)
  }, [currentOrg?.id, user.id, role, perms, infra])

  useEffect(() => { load() }, [load])

  // VRAIE synchro GeeLark : récupère la liste chez GeeLark, SUPPRIME les téléphones
  // absents (supprimés côté GeeLark), puis upsert (RPC qui préserve ig_username/liens).
  const syncFromGeelark = useCallback(async () => {
    if (syncing) return
    if (!bearer) { setError('Token GeeLark manquant — configure-le dans Réglages → Intégrations.'); return }
    setSyncing(true); setError(null)
    try {
      const items = await fetchAllPhones(bearer)
      const rows = items.map(p => ({
        user_id: user.id,
        org_id: currentOrg?.id ?? null,
        geelark_id: p.id,
        serial_no: p.serialNo ?? null,
        phone_name: p.serialName ?? p.name ?? p.serialNo ?? p.id ?? 'Phone inconnu',
        group_name: p.group?.name ?? p.groupName ?? null,
        status: geelarkStatusLabel(p.status),
        remark: p.remark ?? null,
        synced_at: new Date().toISOString(),
      }))
      const currentIds = new Set(rows.map(r => r.geelark_id))
      // Prune : supprime les téléphones GeeLark locaux absents de GeeLark.
      const existQ = () => { const q = supabase.from('phones').select('id,geelark_id').not('geelark_id', 'is', null).order('id'); return currentOrg ? q.eq('org_id', currentOrg.id) : q.eq('user_id', user.id).is('org_id', null) }
      const { data: existing } = await fetchAllRows<{ id: string; geelark_id: string | null }>(existQ)
      const toDelete = existing.filter(p => p.geelark_id && !currentIds.has(p.geelark_id)).map(p => p.id)
      for (let i = 0; i < toDelete.length; i += 200) await supabase.from('phones').delete().in('id', toDelete.slice(i, i + 200))
      // Upsert via RPC (préserve les champs utilisateur : ig_username, liens…).
      if (rows.length > 0) {
        const { error: rpcErr } = await supabase.rpc('sync_geelark_phones', { p_rows: rows, p_org_id: currentOrg?.id ?? null })
        if (rpcErr) throw new Error(rpcErr.message)
      }
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de synchronisation GeeLark.')
    }
    setSyncing(false)
  }, [syncing, bearer, user.id, currentOrg, load])

  // Retire des téléphones de ScaleFlow (ligne DB). N'agit PAS sur GeeLark : le tel
  // reste chez GeeLark, il disparaît juste de l'app (re-synchro possible ensuite).
  async function deletePhones(ids: string[]) {
    if (ids.length === 0) return
    setDeleting(true)
    let err: { message: string } | null = null
    for (let i = 0; i < ids.length && !err; i += 200) err = (await supabase.from('phones').delete().in('id', ids.slice(i, i + 200))).error
    setDeleting(false); setConfirmDel(null)
    if (err) { setError(`Suppression échouée : ${err.message}`); return }
    setSel(new Set()); load()
  }

  // Rows enrichies d'un score de santé dérivé (déterministe).
  const rows = useMemo(() => phones.map(p => {
    const st = p.geelark_id != null ? live.get(String(p.geelark_id)) : undefined
    const status = st === undefined ? p.status : isPhoneOn(st) ? (p.status === 'warming' ? 'warming' : 'online') : 'offline'
    return { ...p, status, powered: st === undefined ? p.status === 'online' || p.status === 'warming' : isPhoneOn(st), health: deriveHealth(p) }
  }), [phones, live])
  const poweredIds = rows.filter(p => p.powered && p.geelark_id).map(p => String(p.geelark_id))
  const stopAll = async () => {
    const ok = await confirmDialog({
      title: `Éteindre ${poweredIds.length} téléphone(s) ?`,
      text: 'Les tâches en cours sur ces téléphones seront interrompues.',
      confirmLabel: 'Tout éteindre', danger: true,
    })
    if (ok) await stopGeelark(poweredIds)
  }

  const groups = useMemo(() => {
    const s = new Set<string>()
    rows.forEach(p => { if (p.group_name) s.add(p.group_name) })
    return ['Tous', ...[...s].sort((a, b) => a.localeCompare(b))]
  }, [rows])

  const ql = q.trim().toLowerCase()
  const shown = useMemo(() => rows.filter(p =>
    (filter === 'all'
      || (filter === 'on' && p.status === 'online')
      || (filter === 'off' && p.status === 'offline')
      || (filter === 'risk' && p.health < 70))
    && (group === 'Tous' || p.group_name === group)
    && (!ql || p.phone_name.toLowerCase().includes(ql) || (p.ig_username ?? '').toLowerCase().includes(ql))
  ), [rows, filter, group, ql])

  const selSet = sel
  const allOn = shown.length > 0 && shown.every(p => selSet.has(p.id))
  const someOn = !allOn && shown.some(p => selSet.has(p.id))

  const toggle = (id: string) => setSel(prev => {
    const n = new Set(prev)
    if (n.has(id)) n.delete(id); else n.add(id)
    return n
  })
  const toggleAll = () => setSel(allOn ? new Set() : new Set(shown.map(p => p.id)))

  // KPI (valeurs réelles)
  const total = rows.length
  const online = rows.filter(p => p.status === 'online').length
  const offline = rows.filter(p => p.status === 'offline').length
  const atRisk = rows.filter(p => p.health < 70).length

  const el = '…'
  const isCloud = infra === 'cloud'
  const title = isCloud ? 'Mes appareils' : 'Téléphones GeeLark'
  const sub = isCloud
    ? 'Tes appareils cloud : statut, vues et actions. Le détail de santé par compte est dans « Santé des comptes ».'
    : 'Tes cloud phones GeeLark : statut, vues et actions. Le détail de santé par compte est dans « Santé des comptes ».'

  const FILTERS: { k: typeof filter; l: string; n: number }[] = [
    { k: 'all', l: 'Tous', n: total },
    { k: 'on', l: 'En ligne', n: online },
    { k: 'off', l: 'Hors ligne', n: offline },
    { k: 'risk', l: 'À risque', n: atRisk },
  ]

  return (
    <div style={{ animation: 'aIn .3s cubic-bezier(0.16,1,0.3,1) both' }}>
      {/* En-tête */}
      <PageHeader image="site/gl-phones.webp" kicker={loading ? '…' : `${fmtNumber(total)} appareil${total > 1 ? 's' : ''} · ${fmtNumber(online)} en ligne`} title={title} sub={sub} actions={isCloud
        ? <Btn label="Créer un appareil" theme={theme} tone="primary" icon="M12 5v14|M5 12h14" onClick={() => setCreateOpen(true)} />
        : <Btn label={syncing ? 'Synchro…' : 'Sync GeeLark'} theme={theme} tone="primary" disabled={syncing} icon="M21 2v6h-6|M3 12a9 9 0 0 1 15-6.7L21 8|M3 22v-6h6|M21 12a9 9 0 0 1-15 6.7L3 16" onClick={syncFromGeelark} />} />

      {isSuperAdmin && serverLate && (
        <div style={{ marginBottom: 14, padding: '12px 14px', borderRadius: 14, background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.28)', fontSize: 13, color: '#FBBF24' }}>
          Le garde-fou serveur ne répond pas (téléphones éteints par l’app à sa place) : redéploie la fonction run-scheduled-posts et vérifie son cron.
        </div>
      )}

      {/* Chiffres (cliquables : filtrent la liste) */}
      <StatBar items={[
        { l: 'Total', v: loading ? el : fmtNumber(total), sub: <span style={{ color: '#7C7C86' }}>{filter === 'all' ? 'affichés' : 'voir tout'}</span>, onClick: () => setFilter('all') },
        { l: 'En ligne', v: loading ? el : fmtNumber(online), c: '#4ADE80', sub: <span style={{ color: '#7C7C86' }}>allumés maintenant</span>, onClick: () => setFilter('on') },
        { l: 'Hors ligne', v: loading ? el : fmtNumber(offline), c: '#A1A1AA', sub: <span style={{ color: '#7C7C86' }}>éteints</span>, onClick: () => setFilter('off') },
        { l: 'À risque', v: loading ? el : fmtNumber(atRisk), c: atRisk > 0 ? '#F87171' : '#F4F4F5', sub: loading ? undefined : <span style={{ color: atRisk > 0 ? '#F87171' : '#4ADE80' }}>{atRisk > 0 ? 'santé sous 70 · à vérifier' : 'tout va bien'}</span>, onClick: () => setFilter('risk') },
      ]} />

      <Panel theme={theme}>
        {/* Barre d'outils : recherche + groupe + pills */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px',
          borderBottom: '1px solid rgba(255,255,255,0.06)', flexWrap: 'wrap',
        }}>
          <span style={{
            display: 'flex', alignItems: 'center', gap: 8, height: 36, boxSizing: 'border-box',
            padding: '0 12px', borderRadius: 10, flex: 1, minWidth: 180, maxWidth: 320,
            border: `1px solid ${q ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.09)'}`,
            background: '#141416', transition: 'border-color .12s ease',
          }}>
            <span style={{ display: 'flex', color: q ? '#A1A1AA' : '#71717A' }}>
              <Icon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M20 20l-4.35-4.35" size={13} sw={2} />
            </span>
            <input
              type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un téléphone ou un @…"
              style={{ flex: 1, minWidth: 0, border: 'none', background: 'none', outline: 'none', color: '#EDEDEF', fontSize: 13 }}
            />
          </span>

          {/* Groupe */}
          <select
            value={group} onChange={e => setGroup(e.target.value)}
            style={{
              ...FIELD, width: 'auto', maxWidth: '100%', cursor: 'pointer',
              border: `1px solid ${group !== 'Tous' ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.09)'}`,
              color: group !== 'Tous' ? '#EDEDEF' : '#A1A1AA',
            }}
          >
            {groups.map(g => <option key={g} value={g} style={{ background: '#161618', color: '#EDEDEF' }}>{g === 'Tous' ? 'Tous les groupes' : g}</option>)}
          </select>

          {/* Pills */}
          <Segmented value={filter} onChange={setFilter} options={FILTERS.map(f => ({ v: f.k, l: f.l, n: f.n }))} />

          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
            {!isCloud && poweredIds.length > 0 && (
              <Btn theme={theme} sm tone="danger" icon={POWER_ICON} label={`Tout éteindre (${poweredIds.length})`} onClick={stopAll} />
            )}
            <span style={{ fontSize: 12, color: '#7C7C86', fontVariantNumeric: 'tabular-nums' }}>
              {loading ? <Skeleton w={40} h={10} style={{ display: 'inline-block' }} /> : `${shown.length} / ${total}`}
            </span>
          </span>
        </div>

        {/* En-tête de table + corps : défilement horizontal sur mobile (colonnes fixes). */}
        <div style={{ overflowX: 'auto' }}><div style={{ minWidth: !narrow && !loading && !error && shown.length > 0 ? 680 : undefined }}>
        <div style={{
          display: 'grid', gridTemplateColumns: cols, gap: narrow ? 8 : 10, alignItems: 'center',
          padding: narrow ? '0 10px' : '0 18px', height: 38, borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}>
          <span />
          <span><Check on={allOn} mid={someOn} accent={theme.accent} onClick={toggleAll} /></span>
          <span style={TH}>Compte</span>
          {!narrow && <span style={TH}>Groupe</span>}
          <span style={TH}>Statut</span>
          <span style={{ ...TH, textAlign: 'right' }} />
        </div>

        {/* Corps */}
        {loading ? (
          <SkeletonRows rows={6} avatar />
        ) : error ? (
          <div style={{ padding: '40px 16px', textAlign: 'center', fontSize: 13, color: '#F87171' }}>{error}</div>
        ) : total === 0 ? (
          <Empty
            icon="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z|M12 18h.01"
            title="Aucun appareil"
            text={isCloud
              ? 'Aucun appareil pour le moment. Crée ton premier appareil cloud pour commencer.'
              : 'Aucun téléphone pour le moment. Connecte GeeLark et synchronise pour importer tes cloud phones.'}
            action={<Btn label={isCloud ? 'Créer un appareil' : (syncing ? 'Synchro…' : 'Sync GeeLark')} theme={theme} tone="primary" disabled={!isCloud && syncing} onClick={isCloud ? () => setCreateOpen(true) : syncFromGeelark} />}
          />
        ) : shown.length === 0 ? (
          <Empty
            icon="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M8 12h8"
            title="Aucun résultat"
            text="Aucun appareil ne correspond à ce filtre."
            action={<Btn label="Réinitialiser" theme={theme} sm onClick={() => { setQ(''); setFilter('all'); setGroup('Tous') }} />}
          />
        ) : (
          <div>
            {shown.map((p, i) => {
              const on = selSet.has(p.id)
              return (
                <div
                  key={p.id}
                  onClick={() => toggle(p.id)}
                  style={{
                    display: 'grid', gridTemplateColumns: cols, gap: narrow ? 8 : 10, alignItems: 'center',
                    padding: narrow ? '0 10px' : '0 18px', minHeight: 60, boxSizing: 'border-box', fontSize: 13, cursor: 'pointer',
                    borderBottom: i < shown.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                    background: on ? 'rgba(255,255,255,0.04)' : 'transparent',
                    transition: 'background .12s ease',
                  }}
                  onMouseEnter={e => { if (!on) e.currentTarget.style.background = 'rgba(255,255,255,0.02)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = on ? 'rgba(255,255,255,0.04)' : 'transparent' }}
                >
                  <span>{!isCloud && p.geelark_id && (
                    <PowerBtn on={p.powered} busy={stopping.has(String(p.geelark_id))} onClick={() => stopGeelark([String(p.geelark_id)])} />
                  )}</span>
                  <span><Check on={on} accent={theme.accent} onClick={() => toggle(p.id)} /></span>

                  {/* Appareil : avatar + NOM DU TÉLÉPHONE (GeeLark) en avant + @compte en dessous */}
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span style={{ padding: 2, borderRadius: 99, flexShrink: 0, background: p.status === 'online' ? 'linear-gradient(135deg,#4ADE80,#22D3EE)' : 'rgba(255,255,255,0.1)' }}>
                      {p.pp_url ? (
                        <img src={p.pp_url} alt="" referrerPolicy="no-referrer" style={{ display: 'block', width: 34, height: 34, borderRadius: 99, objectFit: 'cover', border: '2px solid #0F0F11' }} />
                      ) : (
                        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderRadius: 99, boxSizing: 'border-box', background: '#1A1A1D', border: '2px solid #0F0F11', fontSize: 13, fontWeight: 700, color: '#A1A1AA' }}>{(p.phone_name || p.ig_username || '?').charAt(0).toUpperCase()}</span>
                      )}
                    </span>
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                      <span style={{ fontSize: 14, fontWeight: 650, color: '#F4F4F5', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.phone_name || 'Appareil'}
                      </span>
                      <span style={{ fontSize: 11.5, color: '#7C7C86', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.ig_username ? `@${p.ig_username}` : 'sans compte lié'}
                      </span>
                    </span>
                  </span>

                  {/* Groupe */}
                  {!narrow && <span style={{ fontSize: 12, color: '#A1A1AA', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.group_name ?? <span style={{ color: '#7C7C86' }}>—</span>}
                  </span>}

                  {/* Statut */}
                  <span>
                    {(() => { const c = p.status === 'online' ? '#4ADE80' : p.status === 'warming' ? '#A78BFA' : p.status === 'limited' ? '#FBBF24' : p.status === 'error' ? '#F87171' : '#A1A1AA'; return (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 24, padding: '0 10px', borderRadius: 99, background: `${c}14`, border: `1px solid ${c}33`, color: c, fontSize: 12, fontWeight: 650, whiteSpace: 'nowrap' }}>
                        <span style={{ width: 6, height: 6, borderRadius: 99, background: c, boxShadow: p.status === 'online' ? `0 0 6px ${c}` : 'none' }} />{STATUS_LABEL[p.status] ?? p.status}
                      </span>
                    ) })()}
                  </span>

                  {/* Actions : GeeLark sert à l'automatisation — pas de démarrage manuel. */}
                  <span style={{ display: 'flex', justifyContent: 'flex-end', gap: 5 }} onClick={e => e.stopPropagation()}>
                    <Btn theme={theme} sm tone="quiet" icon="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M4 12h2|M18 12h2|M12 4v2|M12 18v2" label={narrow ? undefined : 'Réglages'} onClick={() => setSettingsPhone(p)} />
                  </span>
                </div>
              )
            })}
          </div>
        )}
        </div></div>
      </Panel>

      {/* Barre d'actions groupées */}
      {sel.size > 0 && (
        <div style={{
          position: 'sticky', bottom: 16, marginTop: 16, display: 'flex',
          alignItems: 'center', gap: 8, padding: '9px 10px 9px 18px', borderRadius: 16,
          background: 'rgba(22,22,24,0.88)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 24px 60px -16px rgba(0,0,0,0.8)', flexWrap: 'wrap',
          animation: 'aPop .22s cubic-bezier(0.16,1,0.3,1) both',
        }}>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#EDEDEF', fontVariantNumeric: 'tabular-nums' }}>{sel.size}</span>
            <span style={{ fontSize: 12, fontWeight: 500, color: '#A1A1AA' }}>sélectionné{sel.size > 1 ? 's' : ''}</span>
          </span>
          <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.08)', margin: '0 2px' }} />
          <Btn label="Publier" theme={theme} sm tone="primary" icon="M22 2L11 13|M22 2l-7 20-4-9-9-4 20-7z" onClick={() => onNavigate?.('publish')} />
          <Btn label="Chauffer" theme={theme} sm icon="M12 2c0 6-5 8-5 13a5 5 0 0 0 10 0c0-5-5-7-5-13z" onClick={() => onNavigate && openTool(onNavigate, 'warmup', { tab: 'warm', phones: [...sel] })} />
          <Btn label="Groupe" theme={theme} sm icon="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z" onClick={() => setGroupModal(true)} />
          {!isCloud && (() => {
            const ids = rows.filter(p => sel.has(p.id) && p.powered && p.geelark_id).map(p => String(p.geelark_id))
            return ids.length > 0 ? <Btn label={`Éteindre (${ids.length})`} theme={theme} sm icon={POWER_ICON} onClick={() => stopGeelark(ids)} /> : null
          })()}
          {!isCloud && <Btn label="Retirer" theme={theme} sm tone="danger" icon="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6" onClick={() => setConfirmDel([...sel])} />}
          <span style={{ marginLeft: 'auto' }}>
            <Btn label="Tout désélectionner" theme={theme} sm tone="quiet" onClick={() => setSel(new Set())} />
          </span>
        </div>
      )}

      {createOpen && (
        <Modal theme={theme} title={infra === 'cloud' ? 'Créer un appareil ScaleFlow Cloud' : 'Ajouter un téléphone GeeLark'}
          icon="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z|M12 18h.01"
          onClose={() => setCreateOpen(false)}
          footer={infra === 'cloud'
            ? <Btn theme={theme} tone="quiet" label="Fermer" onClick={() => setCreateOpen(false)} />
            : <><Btn theme={theme} tone="quiet" label="Fermer" onClick={() => setCreateOpen(false)} /><Btn theme={theme} tone="primary" label="Synchroniser" onClick={() => { setCreateOpen(false); load() }} /></>}>
          {infra === 'cloud' ? (
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: '#A1A1AA' }}>
              Les appareils ScaleFlow Cloud tournent sur <b>tes propres serveurs</b> auto-hébergés. Le provisionnement automatique arrive avec l'infra Cloud — pour l'instant, ajoute tes appareils côté GeeLark et bascule d'infra pour les gérer.
            </p>
          ) : (
            <div style={{ fontSize: 13, lineHeight: 1.6, color: '#A1A1AA' }}>
              <p style={{ margin: '0 0 10px' }}>Les téléphones sont créés dans ton <b>tableau de bord GeeLark</b> (cloud phones). Une fois créés :</p>
              <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>Crée / loue tes cloud phones sur geelark.com</li>
                <li>Assure-toi que ton token GeeLark est configuré (Réglages → Intégrations)</li>
                <li>Clique <b>Synchroniser</b> ci-dessous — ils apparaîtront ici</li>
              </ol>
            </div>
          )}
        </Modal>
      )}

      {settingsPhone && (
        <PhoneSettings theme={theme} phone={settingsPhone} groups={groups.filter(g => g !== 'Tous')}
          onClose={() => setSettingsPhone(null)}
          onSaved={() => { setSettingsPhone(null); load() }} />
      )}

      {confirmDel && (
        <Modal theme={theme} title={`Retirer ${confirmDel.length} téléphone(s) ?`}
          icon="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6" onClose={() => setConfirmDel(null)}
          footer={<>
            <Btn theme={theme} tone="quiet" label="Annuler" onClick={() => setConfirmDel(null)} />
            <Btn theme={theme} tone="danger" label={deleting ? 'Suppression…' : 'Retirer'} disabled={deleting} onClick={() => deletePhones(confirmDel)} />
          </>}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: '#A1A1AA' }}>
            Ces téléphones sont retirés de <b>ScaleFlow</b> uniquement. Ils <b>restent dans ton compte GeeLark</b> — un « Sync GeeLark » les ferait réapparaître. Les @comptes/liens associés dans l'app seront perdus.
          </p>
        </Modal>
      )}

      {groupModal && (
        <GroupAssign theme={theme} count={sel.size} groups={groups.filter(g => g !== 'Tous')}
          onClose={() => setGroupModal(false)}
          onApply={async (name) => {
            const ids = [...sel]
            let err: string | null = null
            for (let i = 0; i < ids.length; i += 200) {
              const { error } = await supabase.from('phones').update({ group_name: name || null }).in('id', ids.slice(i, i + 200))
              if (error) { err = error.message; break }
            }
            if (err) toast(`Groupe non appliqué : ${err}`, 'bad')
            else toast(name ? `${ids.length} téléphone(s) → groupe « ${name} ».` : `${ids.length} téléphone(s) retiré(s) de leur groupe.`, 'ok')
            setGroupModal(false); setSel(new Set()); load()
          }} />
      )}
    </div>
  )
}

// ── Réglages d'un appareil : @compte, groupe, et lien CTA (sticker story) ──────
function PhoneSettings({ theme, phone, groups, onClose, onSaved }: {
  theme: Theme; phone: Phone; groups: string[]; onClose: () => void; onSaved: () => void
}) {
  const [username, setUsername] = useState(phone.ig_username ?? '')
  const [grp, setGrp] = useState(phone.group_name ?? '')
  // Lien CTA : source de vérité = colonne DB `phones.link` (persiste entre appareils
  // et membres) ; localStorage n'est qu'un miroir pour le pré-remplissage de l'onglet Story.
  const [cta, setCta] = useState<string>(() => {
    if (phone.link) return phone.link
    try { return localStorage.getItem(ctaKey(phone)) ?? '' } catch { return '' }
  })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function save() {
    setSaving(true); setErr(null)
    const link = cta.trim() || null
    const { error } = await supabase.from('phones').update({
      ig_username: username.trim() || null,
      group_name: grp.trim() || null,
      link,
    }).eq('id', phone.id)
    if (error) { setErr(error.message); setSaving(false); return }
    try { if (link) localStorage.setItem(ctaKey(phone), link); else localStorage.removeItem(ctaKey(phone)) } catch { /* ignore */ }
    setSaving(false); onSaved()
  }

  const lbl: CSSProperties = { fontSize: 12, fontWeight: 500, color: '#8B8B94', marginBottom: 6, display: 'block' }
  const inp: CSSProperties = FIELD

  return (
    <Modal theme={theme} title={phone.phone_name || 'Appareil'} sub="Compte, groupe et lien CTA de la story"
      icon="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M4 12h2|M18 12h2|M12 4v2|M12 18v2" onClose={onClose} width={480}
      footer={<>
        <Btn theme={theme} tone="quiet" label="Annuler" onClick={onClose} />
        <Btn theme={theme} tone="primary" label={saving ? 'Enregistrement…' : 'Enregistrer'} disabled={saving} onClick={save} />
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label style={lbl}>Compte Instagram (@)</label>
          <input value={username} onChange={e => setUsername(e.target.value)} placeholder="mon.compte" style={inp} />
        </div>
        <div>
          <label style={lbl}>Groupe</label>
          <input value={grp} onChange={e => setGrp(e.target.value)} placeholder="ex. Luna-Posting" list="phone-groups" style={inp} />
          <datalist id="phone-groups">{groups.map(g => <option key={g} value={g} />)}</datalist>
        </div>
        <div>
          <label style={lbl}>Lien CTA (sticker story)</label>
          <input value={cta} onChange={e => setCta(e.target.value)} placeholder="https://mon-lien.com" style={inp} />
          <p style={{ margin: '6px 0 0', fontSize: 12, color: '#7C7C86', lineHeight: 1.5 }}>Le lien utilisé pour le sticker de cet appareil quand tu postes une story. Pré-rempli automatiquement dans l'onglet Story.</p>
        </div>
        {err && <p style={{ margin: 0, fontSize: 12, color: '#F87171' }}>{err}</p>}
      </div>
    </Modal>
  )
}

// ── Assignation de groupe en masse ────────────────────────────────────────────
function GroupAssign({ theme, count, groups, onClose, onApply }: {
  theme: Theme; count: number; groups: string[]; onClose: () => void; onApply: (name: string) => void
}) {
  const [name, setName] = useState('')
  const inp: CSSProperties = FIELD
  return (
    <Modal theme={theme} title="Assigner un groupe" sub={`${count} appareil${count > 1 ? 's' : ''} sélectionné${count > 1 ? 's' : ''}`}
      icon="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z" onClose={onClose} width={440}
      footer={<>
        <Btn theme={theme} tone="quiet" label="Annuler" onClick={onClose} />
        <Btn theme={theme} tone="primary" label="Appliquer" onClick={() => onApply(name.trim())} />
      </>}>
      <label style={{ fontSize: 12, fontWeight: 500, color: '#8B8B94', marginBottom: 6, display: 'block' }}>Nom du groupe</label>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="ex. Luna-Posting (vide = retirer du groupe)" list="grp-list" style={inp} autoFocus />
      <datalist id="grp-list">{groups.map(g => <option key={g} value={g} />)}</datalist>
    </Modal>
  )
}
