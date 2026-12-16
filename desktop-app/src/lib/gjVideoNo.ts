// Numéro d'une vidéo Genjutsu (« <Modèle> 274 ») : jamais deux vidéos différentes sous le même.
//
// Signalé par le propriétaire le 16/12/2026 (capture de la Banque : une pile « char_knz 274 · 58 copies » qui mélange
// plusieurs Reels différents). Deux défauts dans l'ancien calcul du « numéro suivant » :
//   1. plusieurs rendus qui finissent en même temps lisaient chacun le plus grand numéro de la Banque, puis prenaient
//      TOUS « le plus grand + 1 » (la 2e lecture remettait le compteur en arrière) ;
//   2. la base ne rend que 1 000 lignes par lecture : dès qu'une modèle a plus de 1 000 fichiers (vidéos + copies), le
//      plus grand numéro lu n'était plus le vrai, et le même numéro ressortait à chaque ouverture de la page.
// Désormais : un seul calcul à la fois par modèle, lecture par pages jusqu'au bout, et le numéro n'est donné que si
// AUCUN fichier ne le porte déjà (un collègue a pu le prendre entre-temps). Lecture impossible = erreur, jamais « 001 ».
// Pur (la lecture de la Banque est passée en paramètre), testé dans gjVideoNo.test.ts.
export type NoScope = { orgId: string | null; userId: string }
export interface VideoNoIO {
  /** Titres de la Banque de l'espace qui commencent par « <modèle> » : une page, dans un ordre stable. */
  titles(scope: NoScope, model: string, from: number, size: number): Promise<string[]>
  /** Vrai si un fichier porte déjà ce titre, ou en est une version (« <titre> · … »). */
  taken(scope: NoScope, title: string): Promise<boolean>
}
export const videoTitle = (model: string, no: number) => `${model} ${String(no).padStart(3, '0')}`
const escRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Plus grand numéro de vidéo de cette modèle dans une liste de titres (« Modèle 012 · v2 » → 12). Pure. */
export function maxVideoNo(titles: readonly (string | null | undefined)[], model: string): number {
  const re = new RegExp(`^${escRe(model)} (\\d+)`, 'i')
  let max = 0
  for (const t of titles) { const m = re.exec(t ?? ''); if (m) max = Math.max(max, Number(m[1])) }
  return max
}

/** Fabrique le « numéro suivant » : `next(espace, modèle)` renvoie un numéro que personne d'autre n'a. */
export function makeVideoNumbering(io: VideoNoIO, page = 1000): (scope: NoScope, model: string) => Promise<number> {
  const last = new Map<string, number>()
  const queue = new Map<string, Promise<unknown>>()
  const compute = async (scope: NoScope, model: string, key: string): Promise<number> => {
    if (!last.has(key)) {
      let max = 0
      for (let from = 0; from < page * 200; from += page) {
        const t = await io.titles(scope, model, from, page)
        max = Math.max(max, maxVideoNo(t, model))
        if (t.length < page) break
      }
      last.set(key, max)
    }
    let n = (last.get(key) ?? 0) + 1
    for (let i = 0; i < 500 && await io.taken(scope, videoTitle(model, n)); i++) n++
    last.set(key, n)
    return n
  }
  return (scope, model) => {
    const key = `${scope.orgId ?? 'u:' + scope.userId}|${model}`
    // un calcul à la fois par modèle : le suivant attend le numéro du précédent
    const run = () => compute(scope, model, key)
    const p = (queue.get(key) ?? Promise.resolve()).then(run, run)
    queue.set(key, p.catch(() => undefined))
    return p
  }
}
