// Numéros de copie d'un original de la Banque, JAMAIS repris (voir spoofUnique.ts : même fichier + même numéro = mêmes
// réglages, donc un numéro repris ferait deux copies pareilles). Le plus grand numéro donné est gardé dans un tag
// « spoofn:<N> » de la ligne de l'original : il survit aux copies publiées puis vidées de la corbeille (7 jours).
import { supabase } from './supabase'
import { spoofSeqOf, withSpoofSeq, copyNumber } from './spoofUnique'

export type BankScope = { orgId: string | null; userId: string }
const esc = (t: string) => t.replace(/[\\%_]/g, m => `\\${m}`)
// tableau de textes au format de la base, pour écrire « seulement si les tags n'ont pas bougé »
const pgArray = (a: readonly string[]) => `{${a.map(t => `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')}}`

/** Plus grand numéro de copie encore lisible dans les titres (« <base> · copie N »), corbeille comprise. 0 si aucune. */
export async function topCopyNumber(scope: BankScope, base: string, sep = ' · copie '): Promise<number> {
  try {
    let q = supabase.from('content_bank').select('title').ilike('title', `${esc(base + sep)}%`).limit(1000)
    q = scope.orgId ? q.eq('org_id', scope.orgId) : q.eq('user_id', scope.userId).is('org_id', null)
    const { data } = await q
    return ((data ?? []) as { title: string }[]).reduce((m, r) => Math.max(m, copyNumber(r.title, base, sep) ?? 0), 0)
  } catch { return 0 }
}

/** Réserve `count` numéros de copie pour l'original `id` et renvoie le premier. `floor` = plus grand numéro déjà vu
 *  ailleurs (titres) ; `addTags` = tags à poser dans la même écriture. `saved` faux = compteur non enregistré (ligne
 *  illisible ou écriture refusée) : les numéros partent alors de `floor + 1`, sans mémoire pour la prochaine fois. */
export async function reserveSpoofCopies(id: string, count: number, floor = 0, addTags: string[] = []): Promise<{ first: number; saved: boolean }> {
  const n = Math.max(1, Math.floor(count) || 1)
  let first = floor + 1
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data, error } = await supabase.from('content_bank').select('tags').eq('id', id).maybeSingle()
      if (error || !data) return { first, saved: false }
      const old = ((data as { tags: string[] | null }).tags ?? null)
      const cur = Math.max(spoofSeqOf(old), floor)
      first = cur + 1
      const next = withSpoofSeq([...(old ?? []), ...addTags.filter(t => !(old ?? []).includes(t))], cur + n)
      // deux lancements en même temps sur le même original : l'écriture ne passe que si les tags n'ont pas bougé depuis
      // la lecture (sinon on relit) ; au dernier essai, écriture simple plutôt que rien.
      let q = supabase.from('content_bank').update({ tags: next }).eq('id', id)
      if (attempt < 3) q = old === null ? q.is('tags', null) : q.eq('tags', pgArray(old))
      const { data: done, error: e2 } = await q.select('id')
      if (e2) { if (attempt < 3) continue; return { first, saved: false } }
      if ((done ?? []).length) return { first, saved: true }
    }
  } catch { /* réseau : numéros sans mémoire */ }
  return { first, saved: false }
}

/** Même chose en partant du TITRE de l'original (rendus Genjutsu : l'original est rangé dans la Banque sous ce titre).
 *  Sans original trouvé : numéros d'après les titres seulement (`id` null, `saved` faux). */
export async function reserveForTitle(scope: BankScope, title: string, count: number, sep = ' · copie '): Promise<{ first: number; saved: boolean; id: string | null }> {
  const floor = await topCopyNumber(scope, title, sep)
  try {
    let q = supabase.from('content_bank').select('id').eq('title', title).is('deleted_at', null).order('created_at', { ascending: false }).limit(1)
    q = scope.orgId ? q.eq('org_id', scope.orgId) : q.eq('user_id', scope.userId).is('org_id', null)
    const { data } = await q
    const id = ((data ?? []) as { id: string }[])[0]?.id ?? null
    if (!id) return { first: floor + 1, saved: false, id: null }
    return { ...(await reserveSpoofCopies(id, count, floor)), id }
  } catch { return { first: floor + 1, saved: false, id: null } }
}
