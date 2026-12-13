import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { paramValue, buildStudioParams, parseStudio, mergeStudio, type StudioJob } from './hfStudio'
import type { HfCatalogModel } from './genjutsuHF'

// modèle tel que le catalogue Higgsfield le décrit (extrait réel de models_explore, 13/12/2026)
const SEEDANCE: HfCatalogModel = {
  id: 'auto', name: 'Seedance 2.5', kind: 'video', provider: 'Bytedance', desc: '', purpose: '',
  params: [
    { name: 'mode', type: 'string', options: ['t2v', 'omni_reference'], def: 't2v' },
    { name: 'duration', type: 'number', min: 4, max: 30, def: 5 },
    { name: 'generate_audio', type: 'bool', def: true },
  ],
  roles: ['start_image', 'image_references', 'video_references'], aspects: ['auto', '16:9', '9:16'],
}
const job = (id: string, at: number, upd: number, extra: Partial<StudioJob> = {}): StudioJob => ({ id, at, upd, account: 'Compte 1', kind: 'image', model: 'auto', modelName: 'X', prompt: '', params: {}, refs: 0, status: 'done', jobIds: ['j'], urls: [], ...extra })

describe('studio libre : paramètres envoyés', () => {
  it('valeurs converties selon le type (vide = rien, nombre borné, booléen)', () => {
    expect(paramValue(SEEDANCE.params[1], '')).toBeUndefined()
    expect(paramValue(SEEDANCE.params[1], '45')).toBe(30)
    expect(paramValue(SEEDANCE.params[1], '2')).toBe(4)
    expect(paramValue(SEEDANCE.params[2], false)).toBe(false)
    expect(paramValue(SEEDANCE.params[0], 'omni_reference')).toBe('omni_reference')
    expect(paramValue({ name: 'colors', type: 'string_array' }, '#ff0000, #00ff00')).toEqual(['#ff0000', '#00ff00'])
  })
  it('modèle, prompt, format connu, réglages, références, variantes et JSON en plus', () => {
    const r = buildStudioParams(SEEDANCE, { prompt: '  une plage  ', aspect: '9:16', values: { duration: '10', mode: '', inconnu: 'x' }, medias: [{ value: 'm1', role: 'image_references' }], extra: '{"seed": 42}', count: 2 })
    expect(r).toEqual({ params: { model: 'auto', prompt: 'une plage', aspect_ratio: '9:16', duration: 10, medias: [{ value: 'm1', role: 'image_references' }], count: 2, seed: 42 } })
  })
  it('format inconnu du modèle ignoré ; JSON faux ou paramètre obligatoire manquant = erreur claire', () => {
    expect(buildStudioParams(SEEDANCE, { prompt: 'x', aspect: '4:5', values: {}, medias: [] })).toEqual({ params: { model: 'auto', prompt: 'x' } })
    expect(buildStudioParams(SEEDANCE, { prompt: 'x', values: {}, medias: [], extra: '{seed' })).toHaveProperty('error')
    expect(buildStudioParams(SEEDANCE, { prompt: 'x', values: {}, medias: [], extra: '[1]' })).toHaveProperty('error')
    const req = { ...SEEDANCE, params: [{ name: 'style_id', type: 'string', required: true }] }
    expect(buildStudioParams(req, { prompt: 'x', values: {}, medias: [] })).toEqual({ error: 'Paramètre obligatoire pour ce modèle : style_id.' })
  })
})

describe('studio libre : rangement privé', () => {
  it('lecture : entrées invalides jetées, plus récentes d’abord', () => {
    expect(parseStudio({ list: [job('a', 1, 1), { id: 3 }, job('b', 5, 5)] }).map(j => j.id)).toEqual(['b', 'a'])
    expect(parseStudio(null)).toEqual([])
  })
  it('fusion : la version la plus récemment modifiée gagne ; une génération retirée ne revient pas', () => {
    const a = [job('x', 1, 1, { status: 'running' })], b = [job('x', 1, 9, { status: 'done', urls: ['https://r/1.png'] }), job('y', 2, 2)]
    const m = mergeStudio(a, b)
    expect(m.map(j => j.id)).toEqual(['y', 'x'])
    expect(m.find(j => j.id === 'x')?.status).toBe('done')
    expect(mergeStudio(a, b, ['y']).map(j => j.id)).toEqual(['x'])
  })
})
