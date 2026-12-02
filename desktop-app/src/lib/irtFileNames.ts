// Nom des fichiers envoyés sur les iPhones (demande du propriétaire, 02/12/2026 : « que toutes les copies aient un nom
// différent et cohérent au niveau d'Insta, que rien ne se ressemble »). Avant, le fichier gardait le titre de la Banque
// (« kenz 127 · v1 · copie 2.mp4 ») : même schéma sur tous les comptes, avec « copie » écrit dedans. Désormais un nom
// comme sorti d'un iPhone : IMG_ + 4 chiffres au hasard + la vraie extension en majuscules (IMG_4821.MP4, IMG_0937.JPG),
// jamais deux fois le même numéro pendant la session ; les photos d'un même post se suivent (comme une rafale), la plus
// récente avec le plus grand numéro. Le titre dans la Banque ne change pas (il sert à reconnaître les copies).

const EXT: Record<string, string> = { mp4: 'MP4', m4v: 'MP4', mov: 'MOV', jpg: 'JPG', jpeg: 'JPG', png: 'PNG', heic: 'HEIC', webp: 'WEBP', webm: 'WEBM' }

/** Extension réelle du fichier, en majuscules comme sur un iPhone (JPEG → JPG) ; inconnue → MP4 ou JPG. Pure. */
export function phoneExt(src: string | null | undefined, video: boolean): string {
  const e = ((src ?? '').toLowerCase().split(/[?#]/)[0].split('/').pop() ?? '').split('.')
  return (e.length > 1 && EXT[e[e.length - 1]]) || (video ? 'MP4' : 'JPG')
}

const used = new Set<number>()
/** Noms des fichiers d'un post, dans l'ORDRE D'ENVOI (le 1er envoyé = le plus ancien = le plus petit numéro) : IMG_xxxx
 *  au hasard, numéros qui se suivent, jamais réutilisés pendant la session. */
export function phoneFileNames(files: { src: string | null | undefined; video: boolean }[], rnd: () => number = Math.random): string[] {
  const n = Math.max(1, files.length)
  const free = (b: number) => !Array.from({ length: n }, (_, i) => b + i).some(x => used.has(x))
  const span = 9999 - 1000 - n
  let base = 1000 + Math.floor(rnd() * span)
  for (let tries = 0; tries < 20 && !free(base); tries++) base = 1000 + Math.floor(rnd() * span)
  // hasard qui retombe toujours sur un numéro pris : le suivant de libre
  for (let k = 0; k < span && !free(base); k++) base = 1000 + ((base - 1000 + 1) % span)
  return files.map((f, i) => { used.add(base + i); return `IMG_${String(base + i).padStart(4, '0')}.${phoneExt(f.src, f.video)}` })
}
/** Même nom avec une autre extension (photo réencodée en JPEG, vidéo aux métadonnées réécrites en MP4). Pure. */
export const withExt = (name: string, ext: string) => name.replace(/\.[A-Za-z0-9]+$/, `.${ext}`)
export function resetPhoneNames() { used.clear() }
