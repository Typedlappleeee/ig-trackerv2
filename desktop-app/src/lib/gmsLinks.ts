// Pages GetMySocial des liens CTA (demande du propriétaire, 12/12/2026 : « vérifier que le lien est bien » et « bridge
// doit se montrer sur les comptes où y a ça ») : lues par le relais `/api/iremotech` op `gms` (clé GetMySocial en
// variable Vercel `GETMYSOCIAL_KEY`, jamais dans le navigateur ; lecture seule). null pour un lien = aucune page
// GetMySocial à cette adresse : ce lien n'est jamais mis en bio.
import { bioLinkKey } from './irtBioLink'

export interface GmsInfo { type: string; mode: string; active: boolean }
export type GmsMap = Record<string, GmsInfo | null>

export async function fetchGms(apiKey: string, links: string[]): Promise<{ ok: true; links: GmsMap } | { ok: false; error: string }> {
  const list = [...new Set(links.map(bioLinkKey).filter(Boolean))]
  if (!list.length) return { ok: true, links: {} }
  try {
    const r = await fetch('/api/iremotech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'gms', apiKey, links: list }), signal: AbortSignal.timeout(60_000) })
    const j = await r.json() as { ok?: boolean; links?: GmsMap; error?: string }
    return j.ok && j.links ? { ok: true, links: j.links } : { ok: false, error: j.error ?? `relais ${r.status}` }
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) } }
}

/** Page du lien dans ce qui a été lu : infos, null = aucune page, undefined = pas lu (clé absente, lien pas demandé). Pure. */
export function gmsOf(map: GmsMap | null | undefined, link: string | null | undefined): GmsInfo | null | undefined {
  if (!map || !link) return undefined
  const k = bioLinkKey(link)
  return k in map ? map[k] : undefined
}
