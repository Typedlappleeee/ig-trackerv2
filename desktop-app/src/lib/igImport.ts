// Liens Instagram → médias rangés dans UN dossier de la Banque (photos de référence d'une modèle, `ModelRefs`).
// Même téléchargement que le Téléchargeur Insta du Studio (`downloadIgPost`) ; un post déjà rangé dans CE dossier
// (fichier « Insta <code> ») n'est pas repris.
import { supabase } from './supabase'
import { downloadIgPost, igCodeFromLink } from './igLink'
import { saveOutputToBank } from './studioTools'

export type ImportRow = { link: string; state: 'wait' | 'run' | 'ok' | 'skip' | 'err'; msg?: string }

export async function importIgLinksTo(links: string[], o: { userId: string; orgId: string | null; folder: string; onRow: (i: number, r: Partial<ImportRow>) => void }): Promise<number> {
  let saved = 0
  for (let i = 0; i < links.length; i++) {
    o.onRow(i, { state: 'run' })
    try {
      const code = igCodeFromLink(links[i])
      if (code) {
        const like = `Insta ${code.replace(/[\\%_]/g, m => `\\${m}`)}%`
        let q = supabase.from('content_bank').select('id').ilike('title', like).eq('folder', o.folder).is('deleted_at', null).limit(1)
        q = o.orgId ? q.eq('org_id', o.orgId) : q.eq('user_id', o.userId).is('org_id', null)
        const { data: dup } = await q
        if ((dup ?? []).length) { o.onRow(i, { state: 'skip', msg: 'déjà dans les références' }); continue }
      }
      const post = await downloadIgPost(links[i])
      const base = `Insta ${post.code}`
      let n = 0
      for (const f of post.files) {
        const id = await saveOutputToBank(o.userId, o.orgId, f.bytes, post.files.length > 1 ? `${base} (${f.index + 1})` : base, f.ext, o.folder)
        if (!id) throw new Error('enregistrement dans la Banque refusé')
        n++
      }
      saved += n
      o.onRow(i, { state: 'ok', msg: post.files[0]?.ext === 'mp4' ? 'vidéo' : n > 1 ? `${n} photos` : 'photo' })
    } catch (e) { o.onRow(i, { state: 'err', msg: e instanceof Error ? e.message : String(e) }) }
  }
  return saved
}
