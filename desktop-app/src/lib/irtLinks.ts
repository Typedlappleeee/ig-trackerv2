// Liens CTA AUTOMATIQUES (demande du propriétaire, 01/12/2026) : un nom de domaine réglé une fois pour l'espace, et
// chaque compte « @… » reçoit tout seul le lien `domaine/nomducompte` (nom Instagram en minuscules, sans « _ », « . »
// ni autre signe) — les nouveaux comptes aussi, sans rien saisir. Un lien écrit à la main pour un compte reste
// prioritaire. Le domaine est rangé À PART dans la ligne sentinelle `__sf_cta__` de `iremotech_device_meta` (colonne
// `accounts`, aucun SQL) : dans les réglages d'équipe, un ScaleFlow resté sur une ancienne version l'effacerait.

/** Domaine saisi → forme propre : sans « https:// » ni « / » final, hôte en minuscules (« https://Mon-Lien.com/ » →
 *  « mon-lien.com ») ; un chemin est gardé (« mon-lien.com/go »). '' si vide ou si ce n'est pas un domaine. Pure. */
export function cleanDomain(raw: string | null | undefined): string {
  const t = (raw ?? '').trim().replace(/^https?:\/\//i, '').replace(/\s+/g, '').replace(/\/+$/, '')
  if (!t || t.length > 120) return ''
  const i = t.indexOf('/'), host = (i < 0 ? t : t.slice(0, i)).toLowerCase(), path = i < 0 ? '' : t.slice(i)
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host) || !/^[\w\-./]*$/.test(path)) return ''
  return host + path
}
/** Nom d'un compte pour son lien : minuscules, lettres et chiffres seulement (« @Lina.Rose_fr » → « linarosefr »). Pure. */
export function linkSlug(target: string): string {
  return target.replace(/^@/, '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
}
/** Lien automatique d'un compte : `domaine/nomducompte`. '' sans domaine, ou pour un container de jailbreak (« 12 »,
 *  « Default » : pas un compte « @… », son nom Instagram n'est pas connu). Pure. */
export function autoLink(domain: string | null | undefined, target: string): string {
  const d = cleanDomain(domain), s = target.startsWith('@') ? linkSlug(target) : ''
  return d && s ? `${d}/${s}` : ''
}
/** Lien d'un compte : celui écrit à la main, sinon l'automatique, sinon le lien par défaut. Pure. */
export function resolveLink(manual: string | null | undefined, domain: string | null | undefined, target: string, fallback = ''): string {
  return (manual ?? '').trim() || autoLink(domain, target) || fallback.trim()
}

// ── Réglage partagé du domaine (lecture / écriture : irtLinksStore.ts) ───────────────────────────────────────────
export interface CtaDomain { domain: string; at: number; by?: string | null }
/** Lecture brute → réglage propre. Pure. */
export function parseCta(raw: unknown): CtaDomain {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return { domain: cleanDomain(typeof o.domain === 'string' ? o.domain : ''), at: Number(o.at) || 0, by: typeof o.by === 'string' ? o.by.slice(0, 60) : null }
}
