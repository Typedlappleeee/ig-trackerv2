// Noms de containers Crane définis par l'utilisateur POUR CHAQUE iPhone iRemoTech.
// Partagés dans l'agence et synchronisés EN TEMPS RÉEL via Supabase (iremotech_device_meta
// .containers, SQL 20261028_irt_containers.sql) ; le localStorage sert de cache immédiat (et
// de repli si le SQL n'est pas encore passé). Utilisés par le Studio iRemoTech et Phone Farm.
import { supabase } from './supabase'

type Scope = { orgId: string | null; userId: string }
let scope: Scope | null = null
const scopeRow = (s: Scope) => s.orgId ? { scope_id: s.orgId, is_org: true } : { scope_id: s.userId, is_org: false }
/** Espace courant (orga ou perso) : les modifications sont envoyées à Supabase pour cet espace. */
export function setContainerScope(orgId: string | null, userId: string): void { scope = { orgId, userId } }

export function loadDevContainers(deviceId: string): string[] {
  try { const raw = localStorage.getItem(`sf-irt-containers:${deviceId}`); const a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a : [] }
  catch { return [] }
}
// Heure (ms) de la dernière écriture de la liste PARTAGÉE de chaque iPhone (colonne updated_at de sa ligne) : une lecture
// des comptes plus ANCIENNE que cette écriture ne doit jamais l'écraser (sinon deux PC se renvoyaient leur version
// toutes les 2 minutes et des comptes apparaissaient / disparaissaient sur toutes les pages — 30/11/2026).
const WRITTEN_AT = new Map<string, number>()
export const containersWrittenAt = (deviceId: string): number => WRITTEN_AT.get(deviceId) ?? 0
const noteWrite = (deviceId: string, at: unknown) => { const t = typeof at === 'number' ? at : Date.parse(String(at ?? '')); if (Number.isFinite(t) && t > (WRITTEN_AT.get(deviceId) ?? 0)) WRITTEN_AT.set(deviceId, t) }
/** Lignes techniques de la table (réglages d'équipe, stats, notes : « __sf_… ») : jamais des iPhones. Pure. */
export const isMetaRow = (deviceId: string) => deviceId.startsWith('__sf_')
function cache(deviceId: string, list: string[]): void {
  try { localStorage.setItem(`sf-irt-containers:${deviceId}`, JSON.stringify(list)) } catch { /* noop */ }
}
// Envoi à Supabase (en arrière-plan) : les autres pages et PC le reçoivent en direct.
function push(deviceId: string, list: string[]): void {
  if (!scope) return
  const now = Date.now()
  noteWrite(deviceId, now)
  void supabase.from('iremotech_device_meta').upsert(
    { ...scopeRow(scope), device_id: deviceId, containers: list, updated_at: new Date(now).toISOString() },
    { onConflict: 'scope_id,device_id' },
  ).then(() => undefined, () => undefined)
}
export function saveDevContainers(deviceId: string, list: string[]): void {
  cache(deviceId, list)
  push(deviceId, list)
}
/** Modifie la liste PARTAGÉE d'un iPhone à partir de sa version EN BASE, relue juste avant (pas de la copie gardée par
 *  la page) : un onglet resté ouvert des jours, dont la mise à jour en direct s'était coupée, réécrivait sa vieille liste
 *  en retirant un seul compte — d'où des comptes partis des iPhones depuis des semaines revenus dans ScaleFlow
 *  (05/12/2026). `fn` renvoie la nouvelle liste, ou null pour ne rien écrire. Renvoie la liste écrite, ou null. */
export async function updateDevContainers(deviceId: string, fn: (cur: string[]) => string[] | null): Promise<string[] | null> {
  let cur = loadDevContainers(deviceId)
  if (scope) {
    const { data, error } = await supabase.from('iremotech_device_meta').select('containers, updated_at').eq('scope_id', scopeRow(scope).scope_id).eq('device_id', deviceId).maybeSingle()
    if (error) return null   // base illisible : on n'écrit rien plutôt qu'une liste périmée
    const row = data as { containers?: unknown; updated_at?: string } | null
    if (Array.isArray(row?.containers)) { cur = row.containers.filter((x): x is string => typeof x === 'string'); noteWrite(deviceId, row.updated_at); cache(deviceId, cur) }
  }
  const next = fn(cur)
  if (!next) return null
  saveDevContainers(deviceId, next)
  return next
}
export function addDevContainer(deviceId: string, name: string): string[] {
  const clean = name.trim()
  if (!clean) return loadDevContainers(deviceId)
  const list = [...new Set([...loadDevContainers(deviceId), clean])]
  saveDevContainers(deviceId, list)
  return list
}
export function removeDevContainer(deviceId: string, name: string): string[] {
  const list = loadDevContainers(deviceId).filter(c => c !== name)
  saveDevContainers(deviceId, list)
  return list
}

/** Récupère les containers de l'espace depuis Supabase et met le cache à jour. La première
 *  fois sur ce navigateur, les containers enregistrés localement auparavant sont ajoutés
 *  (rien n'est perdu) ; ensuite, Supabase fait foi (une suppression ailleurs est suivie).
 *  null = synchro indisponible (SQL pas encore passé) → on reste sur le cache local. */
export async function pullContainers(deviceIds: string[]): Promise<Record<string, string[]> | null> {
  if (!scope) return null
  const { scope_id } = scopeRow(scope)
  const { data, error } = await supabase.from('iremotech_device_meta').select('device_id, containers, updated_at').eq('scope_id', scope_id)
  if (error) return null
  const remote = new Map<string, string[]>()
  for (const r of (data ?? []) as { device_id: string; containers: unknown; updated_at?: string }[]) {
    if (isMetaRow(r.device_id) || !Array.isArray(r.containers)) continue
    remote.set(r.device_id, r.containers.filter((x): x is string => typeof x === 'string'))
    noteWrite(r.device_id, r.updated_at)
  }
  const flag = `sf-irt-containers-synced:${scope_id}`
  let first = false
  try { first = !localStorage.getItem(flag) } catch { /* ignore */ }
  const out: Record<string, string[]> = {}
  for (const id of new Set([...deviceIds, ...remote.keys()])) {
    const r = remote.get(id) ?? []
    const local = loadDevContainers(id)
    const list = first ? [...new Set([...r, ...local])] : r
    out[id] = list
    cache(id, list)
    if (first && list.length !== r.length) push(id, list)   // reprise des containers locaux
  }
  try { localStorage.setItem(flag, '1') } catch { /* ignore */ }
  return out
}

/** Abonnement temps réel : `onChange(deviceId, containers)` à chaque modification dans l'espace. */
export function subscribeContainers(onChange: (deviceId: string, list: string[]) => void): () => void {
  if (!scope) return () => {}
  const { scope_id } = scopeRow(scope)
  // Nom unique : supabase.channel() renvoie le canal existant si le nom est déjà pris
  // (Studio + Phone Farm ouverts → l'un fermerait le canal de l'autre).
  const ch = supabase.channel(`irt-containers-${scope_id}-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'iremotech_device_meta', filter: `scope_id=eq.${scope_id}` }, payload => {
      const row = (payload.new ?? {}) as { device_id?: string; containers?: unknown; updated_at?: string }
      // (les lignes techniques — stats, réglages, notes — changent souvent : jamais prises pour un iPhone)
      if (!row.device_id || isMetaRow(row.device_id) || !Array.isArray(row.containers)) return
      noteWrite(row.device_id, row.updated_at)
      const list = row.containers.filter((x): x is string => typeof x === 'string')
      cache(row.device_id, list)
      onChange(row.device_id, list)
    })
    .subscribe()
  return () => { void supabase.removeChannel(ch) }
}

// Lien CTA de la story, PAR container (mémorisé, comme les liens par compte GeeLark).
export function loadStoryLink(deviceId: string, container: string): string {
  try { return localStorage.getItem(`sf-irt-storylink:${deviceId}:${container}`) ?? '' } catch { return '' }
}
export function saveStoryLink(deviceId: string, container: string, url: string): void {
  try { if (url.trim()) localStorage.setItem(`sf-irt-storylink:${deviceId}:${container}`, url.trim()); else localStorage.removeItem(`sf-irt-storylink:${deviceId}:${container}`) } catch { /* noop */ }
}
