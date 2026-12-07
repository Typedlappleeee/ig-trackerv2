import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { parseLinks, buildPrompt, isDirectVideo, isShareLink, isInstagram, isTikTok, buildWanPrompt, buildDuoPrompt, pickWanId, estimateCredits } from './genjutsuHF'

// prompt WAN par défaut de l'équipe (réglages par défaut : textes gardés, tenue de la vidéo)
const WAN_DEFAULT = `Perform a photorealistic, full-body character replacement in <<<video_1>>>.

Replace ONLY the adult woman with the adult character from <<<image_1>>>, matching her exact facial identity, hair, skin tone, body shape, height and proportions, except for the breast size and shape specified below. This is a complete character replacement, not a face swap.
She has medium-large, full, naturally rounded breasts, regardless of the breast size or shape in either reference source. Keep their anatomy realistic and their size and shape consistent throughout the video.

SOURCE PRIORITY:
- IMAGE = character identity and physical anatomy ONLY, except for the medium-large, rounded breasts specified above.
- VIDEO = everything else, reproduced frame by frame.

STRICT VIDEO FIDELITY:
Preserve the original woman's exact poses, movements, gestures, hand positions, facial expressions, blinks, lip sync, head rotations, body orientation, motion speed and timing.

Match every camera angle precisely. Front remains front, profile remains profile, back remains back. Never reveal a face when the original shows only the back.

CLOTHING:
Copy the original woman's clothing exactly at every frame, including the identical outfit, fabric, fit and coverage, adapted naturally to the new body and medium-large bust. Never add, remove, invent or modify clothing or body coverage. Ignore all clothing from <<<image_1>>>.

UNCHANGED ELEMENTS:
Preserve all other people, background, objects, camera movement, framing, lighting, shadows, colors, original audio and timing.

Preserve every caption character for character, with identical typography, position and timing. Remove only watermarks and logos.

VISUAL QUALITY:
Authentic smartphone footage, natural skin pores, realistic anatomy, seamless lighting, original grain and color grading. No added tattoos.

ABSOLUTE CONSTRAINT:
Change ONLY the woman's physical identity, including the medium-large, naturally rounded breasts specified above. Preserve everything else exactly as recorded. No reinterpretation, no invented details, no temporal inconsistencies.`

describe('Genjutsu — liens collés', () => {
  it('garde les reels Instagram (normalisés, sans doublon) et les fichiers vidéo', () => {
    const l = parseLinks(`https://www.instagram.com/reel/AbC_1-2/?igsh=xyz
      regarde https://instagram.com/p/AbC_1-2/ et https://www.instagram.com/reels/ZZZ9/
      https://www.instagram.com/someone/ https://cdn.exemple.com/v/clip.mp4?sig=1 https://exemple.com/page`)
    expect(l).toEqual([
      'https://www.instagram.com/reel/AbC_1-2/',
      'https://www.instagram.com/reel/ZZZ9/',
      'https://cdn.exemple.com/v/clip.mp4?sig=1',
      'https://exemple.com/page',
    ])
    expect(isDirectVideo('https://cdn.exemple.com/v/clip.mp4?sig=1')).toBe(true)
    expect(isDirectVideo('https://exemple.com/page')).toBe(false)
  })
  it('liens de PARTAGE d’Instagram (« /share/… ») : gardés tels quels, sans doublon, jamais pris pour un code de Reel', () => {
    const l = parseLinks(`https://www.instagram.com/share/BAUeF77JGV
      instagram.com/share/reel/BAabc_12-3/?igsh=xyz
      https://www.instagram.com/share/p/BAzzz99999/
      https://www.instagram.com/share/BAUeF77JGV/
      https://www.instagram.com/reel/DgLWhJctAks/
      https://www.instagram.com/share/`)
    expect(l).toEqual([
      'https://www.instagram.com/share/BAUeF77JGV',
      'https://www.instagram.com/share/reel/BAabc_12-3',     // et non « /reel/BAabc_12-3/ » : ce n'est pas le code du Reel
      'https://www.instagram.com/share/p/BAzzz99999',
      'https://www.instagram.com/reel/DgLWhJctAks/',
    ])
    expect(l.map(isShareLink)).toEqual([true, true, true, false])
    expect(l.every(isInstagram)).toBe(true)
  })
  it('accepte les liens Instagram collés sans « https:// »', () => {
    expect(parseLinks(`instagram.com/reel/AAA111/
      www.instagram.com/reels/BBB222/?igsh=x
      m.instagram.com/p/CCC333
      lea.modele instagram.com/lea.modele/reel/DDD444/
      instagr.am/p/EEE555/
      https://www.instagram.com/reel/AAA111/`)).toEqual([
      'https://www.instagram.com/reel/AAA111/',
      'https://www.instagram.com/reel/BBB222/',
      'https://www.instagram.com/reel/CCC333/',
      'https://www.instagram.com/reel/DDD444/',
      'https://www.instagram.com/reel/EEE555/',
    ])
  })
  it('accepte les vidéos TikTok (liens complets, courts, sans « https:// ») et ignore les profils', () => {
    const l = parseLinks(`https://www.tiktok.com/@modele.demo/video/7300000000000000001?is_from_webapp=1
      tiktok.com/@modele.demo/video/7300000000000000001
      regarde https://vm.tiktok.com/ZMabc123/ et vt.tiktok.com/ZSxyz789
      https://www.tiktok.com/@modele.demo
      https://www.instagram.com/reel/AAA111/`)
    expect(l).toEqual([
      'https://www.tiktok.com/@modele.demo/video/7300000000000000001',
      'https://vm.tiktok.com/ZMabc123/',
      'https://vt.tiktok.com/ZSxyz789/',
      'https://www.instagram.com/reel/AAA111/',
    ])
    expect(l.map(isTikTok)).toEqual([true, true, true, false])
    expect(l.map(isInstagram)).toEqual([false, false, false, true])
  })
})

describe('Genjutsu — prompt automatique', () => {
  it('par défaut : même mouvement, textes retirés, même tenue', () => {
    const p = buildPrompt({ several: false, who: '', keepText: false, outfit: '' })
    expect(p).toContain('@Video 1')
    expect(p).toContain('Replace the woman with @Image 1')
    expect(p).toContain('Remove the caption texts')
    expect(p).toContain('Keep the same outfit as @Video 1.')
  })
  it('options : laquelle remplacer, textes gardés, autre tenue', () => {
    const p = buildPrompt({ several: true, who: 'on the left', keepText: true, outfit: 'a white dress' })
    expect(p).toContain('Replace the woman on the left with @Image 1')
    expect(p).toContain('Keep every other person')
    expect(p).toContain('Keep the on-screen texts')
    expect(p).not.toContain('Remove the caption texts')
    expect(p).toContain('She wears a white dress.')
  })
})

describe('WAN 3.0 + duo', () => {
  it('prompt universel : garde la tenue de la vidéo, image_1 = corps entier', () => {
    const p = buildWanPrompt({ duo: false, keepText: true, outfit: '' })
    expect(p).toBe(WAN_DEFAULT)
    expect(p).not.toContain('<<<image_2>>>')
    const clean = buildWanPrompt({ duo: false, keepText: false, outfit: '' })
    expect(clean).toContain('Remove all captions')
    expect(clean).not.toContain('Preserve every caption')
    const own = buildWanPrompt({ duo: false, keepText: true, outfit: 'a red bikini' })
    expect(own).toContain('She wears a red bikini')
    expect(own).not.toContain('Copy the original woman')
    expect(own).toContain("physical identity and her outfit")
  })
  it('prompt duo : gauche = image_1, droite = image_2', () => {
    const p = buildWanPrompt({ duo: true, keepText: true, outfit: 'a red bikini' })
    expect(p).toContain('<<<image_2>>> defines the full body of the woman on the right')
    expect(p).toContain('both women wear a red bikini')
    expect(p).toContain('keep the captions and on-screen texts')
    expect(buildDuoPrompt({ keepText: false, outfit: '' })).toContain('woman on the right with @Image 2')
  })
  it('identifiant du modèle WAN lu dans le schéma', () => {
    expect(pickWanId('{"enum":["kling3_0","wan2_6","wan3_0","seedance"]}')).toBe('wan3_0')
    expect(pickWanId('models: wan-3.0, veo3')).toBe('wan-3.0')
    expect(pickWanId('rien')).toBe('wan3_0')
  })
  it('estimation : rien avant la 1re mesure', () => { expect(estimateCredits('wan', '480p')).toBeNull() })
})
