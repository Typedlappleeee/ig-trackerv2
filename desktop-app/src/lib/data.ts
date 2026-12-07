import { useCallback, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { onlyDevicesRuns } from './runSource'
import {
  supabase,
  type Organization, type OrgMember, type OrgRole, type PermOverrides,
  type ScheduledPost, type PostRun,
} from './supabase'
import type { InfraKey } from './theme'
import { cachedSigned, signPaths } from './signedUrls'
import { isSuperAdminEmail } from './license'
import { nf } from './intlCache'

// ── Séparation des infrastructures ───────────────────────────────────────────
// Les deux infras sont distinctes niveau données. Discriminateur : la colonne
// `geelark_id` de la table `phones`. Un téléphone GeeLark en a un ; un téléphone
// ScaleFlow Cloud (auto-hébergé) n'en a pas. Donc ScaleFlow Cloud n'affiche JAMAIS
// les appareils GeeLark (et vice-versa). Aucune modif de schéma nécessaire.
export function scopeInfra<T>(q: T, infra: InfraKey): T {
  const anyQ = q as any
  return (infra === 'cloud' ? anyQ.is('geelark_id', null) : anyQ.not('geelark_id', 'is', null)) as T
}

const LS_ORG = 'ig-tracker-current-org'
const EMPTY_PERMS: PermOverrides = {}

// ── Solde crédits (porté de electron-app/src/lib/credits.ts) ────────────────────
export async function fetchBalance(userId: string): Promise<number> {
  // Voie fiable : RPC SECURITY DEFINER (contourne la RLS de lecture de user_credits ;
  // sans elle, le solde perso s'affichait à 0 alors que les crédits sont bien à jour).
  try {
    const { data, error } = await supabase.rpc('my_credit_balance')
    if (!error && typeof data === 'number') return data
  } catch { /* RPC pas déployée → lecture directe */ }
  try {
    const { data } = await supabase.from('user_credits').select('balance').eq('user_id', userId).maybeSingle()
    return data?.balance ?? 0
  } catch { return 0 }
}
export async function fetchOrgBalance(orgId: string, ownerUserId?: string): Promise<number> {
  try {
    const { data, error } = await supabase.rpc('get_org_credit_balance', { p_org_id: orgId })
    if (error) throw error
    return typeof data === 'number' ? data : 0
  } catch {
    if (ownerUserId) return fetchBalance(ownerUserId)
    return 0
  }
}

// ── Organisation courante (porté/simplifié de orgContext.tsx) ───────────────────
export interface OrgState {
  currentOrg: Organization | null
  myOrgs: { org: Organization; member: OrgMember }[]
  role: OrgRole | null
  perms: PermOverrides
  loading: boolean
  switchOrg: (id: string | null) => void
  /** Recharge la liste des orgas (après une suppression…), sans écran de chargement. */
  reload: () => Promise<void>
}

export function useOrg(user: User): OrgState {
  const [myOrgs, setMyOrgs] = useState<{ org: Organization; member: OrgMember }[]>([])
  const [currentId, setCurrentId] = useState<string | null>(() => localStorage.getItem(LS_ORG))
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    let members: any[] | null = null
    // Voie rapide : RPC SECURITY DEFINER (contourne les RLS récursives).
    try {
      const rpc: any = await supabase.rpc('get_my_orgs')
      if (!rpc.error && Array.isArray(rpc.data)) {
        members = rpc.data.map((r: { org: unknown; member: Record<string, unknown> }) => ({ ...r.member, organizations: r.org }))
      }
    } catch { /* fallback */ }
    // Fallback : requête directe.
    if (members === null) {
      const r: any = await supabase.from('organization_members').select('*, organizations(*)').eq('user_id', user.id)
      members = r.error ? [] : ((r.data as any[]) ?? [])
    }
    const list = (members ?? [])
      .filter((m: { organizations: Organization | null }) => m.organizations)
      .map((m: OrgMember & { organizations: Organization }) => ({
        org: m.organizations,
        member: { ...m, organizations: undefined, guest: !!m.guest || !m.id } as OrgMember,
      }))
      // Super admin : ses vraies orgas d'abord, puis toutes les autres (A → Z).
      .sort((a: { org: Organization; member: OrgMember }, b: { org: Organization; member: OrgMember }) =>
        Number(!!a.member.guest) - Number(!!b.member.guest) || (a.member.guest ? (a.org.name ?? '').localeCompare(b.org.name ?? '') : 0))
    setMyOrgs(list)
    let effective = localStorage.getItem(LS_ORG)
    if (effective && !list.some((x: { org: Organization }) => x.org.id === effective)) {
      localStorage.removeItem(LS_ORG); effective = null
    }
    // Par défaut : la 1re VRAIE orga (jamais une orga où le super admin n'est qu'invité).
    const firstOwn = list.find((x: { member: OrgMember }) => !x.member.guest)
    if (!effective && firstOwn) {
      effective = firstOwn.org.id; localStorage.setItem(LS_ORG, effective)
    }
    setCurrentId(effective ?? null)
    setLoading(false)
  }, [user.id])

  useEffect(() => { load() }, [load])

  const current = myOrgs.find(x => x.org.id === currentId) ?? null
  const switchOrg = (id: string | null) => {
    if (id) localStorage.setItem(LS_ORG, id); else localStorage.removeItem(LS_ORG)
    setCurrentId(id)
  }
  // Super admin : tous les droits (propriétaire) dans CHAQUE organisation — l'interface montre
  // toute la gestion ; le serveur l'autorise aussi (SQL 20261016b_super_admin_all_orgs).
  const superAdmin = isSuperAdminEmail(user.email)
  return {
    currentOrg: current?.org ?? null,
    myOrgs,
    role: current ? (superAdmin ? 'owner' : current.member.role) : null,
    perms: superAdmin ? EMPTY_PERMS : current?.member.perm_overrides ?? EMPTY_PERMS,
    loading,
    switchOrg,
    reload: () => load(true),
  }
}

// ── Données de l'Accueil (requêtes IDENTIQUES à electron-app/src/pages/Hub.tsx) ──
export interface HubData {
  displayName: string | null
  phoneCount: number
  videoCount: number
  weekPosts: number
  balance: number | null
  upcoming: ScheduledPost[]
  recent: Array<
    | { kind: 'scheduled'; data: ScheduledPost }
    | { kind: 'run'; data: PostRun }
  >
}

export function useHubData(user: User, org: OrgState, infra: InfraKey) {
  const { currentOrg, role, perms, loading: orgLoading } = org
  const [data, setData] = useState<HubData | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

    // 🔒 KPI téléphones : membre restreint à des groupes → on ne compte que ceux-là.
    const restrictedGroups = (role && role !== 'owner' && role !== 'admin' && perms?.phone_groups?.mode === 'allow')
      ? (perms.phone_groups.list ?? [])
      : null

    let phonesQ = currentOrg
      ? supabase.from('phones').select('id', { count: 'exact', head: true }).eq('org_id', currentOrg.id)
      : supabase.from('phones').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('org_id', null)
    phonesQ = scopeInfra(phonesQ, infra)
    if (restrictedGroups) phonesQ = phonesQ.in('group_name', restrictedGroups)

    // Même compte que la Banque : sans la corbeille ni les marqueurs de dossiers vides.
    const bankQ = (currentOrg
      ? supabase.from('content_bank').select('id', { count: 'exact', head: true }).eq('org_id', currentOrg.id)
      : supabase.from('content_bank').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('org_id', null))
      .is('deleted_at', null).or('storage_path.not.is.null,file_url.not.is.null')

    const spQ = (q: any) => currentOrg ? q.eq('org_id', currentOrg.id) : q.eq('user_id', user.id).is('org_id', null)
    const prQ = (q: any) => currentOrg ? q.eq('org_id', currentOrg.id) : q.eq('user_id', user.id).is('org_id', null)

    const balanceP = currentOrg
      ? fetchOrgBalance(currentOrg.id, currentOrg.owner_id)
      : fetchBalance(user.id)

    const [phonesRes, videosRes, weekRes, runsRes, upcomingRes, recentRes, directRunsRes, profileRes, balance] = await Promise.all([
      phonesQ,
      bankQ,
      spQ(supabase.from('scheduled_posts').select('id', { count: 'exact', head: true }))
        .in('status', ['done', 'failed']).gte('created_at', weekAgo),
      onlyDevicesRuns(prQ(supabase.from('post_runs').select('ok_count'))).gte('created_at', weekAgo),   // sans iRemoTech (lib/runSource.ts)
      spQ(supabase.from('scheduled_posts').select('*'))
        .eq('status', 'pending').order('scheduled_at', { ascending: true }).limit(5),
      spQ(supabase.from('scheduled_posts').select('*'))
        .in('status', ['done', 'failed']).order('executed_at', { ascending: false }).limit(8),
      onlyDevicesRuns(prQ(supabase.from('post_runs').select('*'))).order('created_at', { ascending: false }).limit(8),
      supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
      balanceP,
    ])

    const runPosts = ((runsRes.data ?? []) as Array<{ ok_count: number | null }>)
      .reduce((sum, r) => sum + (r.ok_count ?? 0), 0)

    const recentScheduled = ((recentRes.data ?? []) as ScheduledPost[])
      .map(d => ({ kind: 'scheduled' as const, data: d, _date: d.executed_at ?? d.created_at ?? '' }))
    const recentRuns = ((directRunsRes?.data ?? []) as PostRun[])
      .map(d => ({ kind: 'run' as const, data: d, _date: d.created_at ?? '' }))
    const merged = [...recentScheduled, ...recentRuns]
      .sort((a, b) => (b._date ?? '').localeCompare(a._date ?? '')).slice(0, 5)

    setData({
      displayName: (profileRes.data as { display_name?: string } | null)?.display_name ?? null,
      phoneCount: phonesRes.count ?? 0,
      videoCount: videosRes.count ?? 0,
      weekPosts: (weekRes.count ?? 0) + runPosts,
      balance,
      upcoming: (upcomingRes.data ?? []) as ScheduledPost[],
      recent: merged.map(({ kind, data }) => ({ kind, data } as HubData['recent'][number])),
    })
    setLoading(false)
  }, [currentOrg?.id, currentOrg?.owner_id, user.id, role, perms, infra])

  useEffect(() => { if (!orgLoading) load() }, [load, orgLoading])

  // Rafraîchissement LIVE du solde après un post/story/code (event global) — sans
  // recharger tout le hub. Sinon la barre affichait un solde figé → « les crédits
  // ne bougent pas » alors qu'ils sont bien débités/ajoutés en base.
  useEffect(() => {
    const onChange = async () => {
      const b = currentOrg ? await fetchOrgBalance(currentOrg.id, currentOrg.owner_id) : await fetchBalance(user.id)
      setData(d => d ? { ...d, balance: b } : d)
    }
    window.addEventListener('sf-credits-changed', onChange)
    return () => window.removeEventListener('sf-credits-changed', onChange)
  }, [currentOrg?.id, currentOrg?.owner_id, user.id])

  return { data, loading: loading || orgLoading, reload: load }
}

// ── Vignettes de la banque (bucket privé → URLs signées) ─────────────────────
// Le bucket `content` est privé : on ne peut pas afficher les médias/vignettes
// directement, il faut signer les chemins. On signe PAR LOTS de 100 (createSignedUrls
// échoue si on lui passe des centaines de chemins d'un coup). Réutilisé par la
// banque, Reels, Story, Cross et Studio pour que les aperçus s'affichent partout.
export interface BankThumbItem {
  id: string
  thumbnail_url?: string | null
  thumbnail_path?: string | null
  storage_path?: string | null
  file_url?: string | null
}
// Liens PARTAGÉS et gardés (lib/signedUrls) : déjà connus → tout de suite ; seuls les nouveaux
// sont signés. Miniature d'abord ; la vidéo seulement pour ceux qui n'ont pas de miniature.
// Passer la liste AFFICHÉE (pas toute la banque) : on ne signe que ce qui se voit.
export function useBankThumbs(items: BankThumbItem[]) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  useEffect(() => {
    const thumbPaths = items.filter(i => !i.thumbnail_url && i.thumbnail_path).map(i => i.thumbnail_path as string)
    const mediaPaths = items.filter(i => i.storage_path && !i.thumbnail_url && !i.thumbnail_path).map(i => i.storage_path as string)
    const paths = [...new Set([...thumbPaths, ...mediaPaths])]
    if (paths.length === 0) return
    const known: Record<string, string> = {}
    for (const p of paths) { const u = cachedSigned(p); if (u) known[p] = u }
    if (Object.keys(known).length) setThumbs(prev => ({ ...prev, ...known }))
    let cancelled = false
    ;(async () => {
      const merge = (fresh: Record<string, string>) => { if (!cancelled && Object.keys(fresh).length) setThumbs(prev => ({ ...prev, ...fresh })) }
      await signPaths(thumbPaths, merge, () => cancelled)
      await signPaths(mediaPaths, merge, () => cancelled)
    })()
    return () => { cancelled = true }
  }, [items])
  const thumbFor = useCallback((i: BankThumbItem): string | null => {
    if (i.thumbnail_url) return i.thumbnail_url
    if (i.thumbnail_path && thumbs[i.thumbnail_path]) return thumbs[i.thumbnail_path]
    if (i.storage_path && thumbs[i.storage_path]) return thumbs[i.storage_path]
    return null
  }, [thumbs])
  return { thumbFor }
}

// ── Helpers d'affichage ──────────────────────────────────────────────────────
export function firstNameFrom(displayName: string | null, email: string | undefined): string {
  if (displayName && displayName.trim()) return displayName.trim().split(/\s+/)[0]
  const base = (email?.split('@')[0] ?? 'créateur').replace(/[._]/g, ' ')
  return base.charAt(0).toUpperCase() + base.slice(1)
}

export function fmtNumber(n: number): string {
  return n.toLocaleString('fr-FR')
}
/** Nombre court pour les gros chiffres d'affichage : 1,6 M · 84 k. */
export function compact(n: number): string {
  return nf('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

// Libellé d'affichage d'un téléphone : le NOM GeeLark d'abord (beaucoup de comptes
// n'ont pas de @username), le compte IG en secondaire.
export function phoneLabel(p: { phone_name?: string | null; ig_username?: string | null }): string {
  return (p.phone_name && p.phone_name.trim()) || (p.ig_username ? `@${p.ig_username}` : 'Appareil')
}
export function phoneSub(p: { ig_username?: string | null }): string {
  return p.ig_username ? `@${p.ig_username}` : 'sans compte lié'
}

export function fmtTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function fmtDay(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  const today = new Date()
  const isToday = d.toDateString() === today.toDateString()
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  if (isToday) return time
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + time
}

export function phoneCountOf(post: ScheduledPost): number {
  return Array.isArray(post.phones) ? post.phones.length : 0
}
