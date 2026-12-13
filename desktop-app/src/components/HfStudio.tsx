// STUDIO LIBRE de Genjutsu (super-admin seulement — demande du propriétaire, 13/12/2026 : « une partie admin où je
// peux générer n'importe quel contenu avec n'importe quel Higgsfield, le résultat s'affiche que pour moi ») :
// compte de l'équipe au choix, modèle du catalogue Higgsfield (images ou vidéos), ses réglages, références (photos /
// vidéos du PC), lancement, suivi et résultats rangés dans l'espace PERSONNEL du compte (hfStudio.ts) — jamais dans la
// Banque ni dans les rendus de l'agence. Une génération envoyée n'est jamais relancée seule.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { listCatalog, studioGenerate, studioGenjutsu, studioPoll, studioUploadImage, studioUploadVideo, uploadLocalVideo, buildPrompt, buildDuoPrompt, buildWanPrompt, parseLinks, ENGINE_LABEL, WAN_MAX_S, type GjEngine, type GjModelRef, type HfAccount, type HfCatalogModel } from '@/lib/genjutsuHF'
import { buildStudioParams, cachedStudio, pullStudio, saveStudio, type StudioJob, type StudioKind } from '@/lib/hfStudio'
import { toast, confirmDialog } from '@/lib/ui'
import { dtf } from '@/lib/intlCache'

const ACCENT = '#A855F7', INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#7C7C86', OK = '#86EFAC', BAD = '#FCA5A5'
const EDGE = 'rgba(255,255,255,0.07)', FIELD_BG = '#161618', FIELD_EDGE = 'rgba(255,255,255,0.09)'
const card: CSSProperties = { background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', border: `1px solid ${EDGE}`, borderRadius: 14, padding: 16 }
const field: CSSProperties = { height: 32, padding: '0 10px', borderRadius: 8, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 13, outline: 'none', boxSizing: 'border-box' }
const btn: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 11px', borderRadius: 8, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: '#E4E4E7', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const lbl: CSSProperties = { fontSize: 11.5, fontWeight: 650, color: MUTED, marginBottom: 4 }

interface Ref { id: string; name: string; type: 'image' | 'video'; role: string; preview: string | null }
const defaultRole = (roles: string[], type: 'image' | 'video') => type === 'image'
  ? (['image_references', 'image', 'start_image'].find(r => roles.includes(r)) ?? roles[0] ?? 'image_references')
  : (['video_references', 'video'].find(r => roles.includes(r)) ?? roles[0] ?? 'video_references')
const errText = (e: unknown) => e instanceof Error ? e.message : String(e)

export default function HfStudio({ userId, accounts, account: account0, models = [], teamPresets = [], genPresets = {} }: {
  userId: string; accounts: HfAccount[]; account: string
  /** modèles de référence de l'équipe (mode Genjutsu) : déposées sur le compte choisi si elles viennent d'un autre */
  models?: GjModelRef[]
  teamPresets?: { id: string; name: string; prompt: string }[]
  genPresets?: Record<string, string>
}) {
  const [account, setAccount] = useState(account0 || accounts[0]?.name || '')
  const [kind, setKind] = useState<StudioKind>('genjutsu')
  const [catalog, setCatalog] = useState<HfCatalogModel[] | null>(null)
  const [catErr, setCatErr] = useState<string | null>(null)
  const [modelId, setModelId] = useState('auto')
  const [prompt, setPrompt] = useState('')
  const [aspect, setAspect] = useState('')
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [count, setCount] = useState(1)
  const [extra, setExtra] = useState('')
  const [refs, setRefs] = useState<Ref[]>([])
  const [uploading, setUploading] = useState(0)
  const [sending, setSending] = useState(false)
  const [jobs, setJobs] = useState<StudioJob[]>(() => cachedStudio(userId))
  const [viewer, setViewer] = useState<string | null>(null)
  // ── mode Genjutsu : même système que l'onglet Genjutsu (modèle de référence, vidéo source, moteur, prompt) ──
  const [gjModel, setGjModel] = useState<string>(() => models[0]?.id ?? '')
  const [gjModel2, setGjModel2] = useState<string>('')
  const [duo, setDuo] = useState(false)
  const [source, setSource] = useState('')
  const [srcFile, setSrcFile] = useState<string | null>(null)   // vidéo du PC déposée sur le relais (son nom)
  const [engine, setEngine] = useState<GjEngine>('genjutsu')
  const [res, setRes] = useState('720p')
  const [pmode, setPmode] = useState('auto')                   // 'auto' | 'custom' | 'p:<générateur>' | 'm:<équipe>'
  const [several, setSeveral] = useState(false)
  const [who, setWho] = useState('')
  const [keepText, setKeepText] = useState(true)
  const [modelOutfit, setModelOutfit] = useState(false)
  const [outfitOn, setOutfitOn] = useState(false)
  const [outfit, setOutfit] = useState('')
  const [custom, setCustom] = useState('')
  const [showPrompt, setShowPrompt] = useState(false)
  const vidRef = useRef<HTMLInputElement>(null)
  const outfitTxt = outfitOn && !modelOutfit ? outfit : ''
  const autoPrompt = engine === 'wan' ? buildWanPrompt({ duo, keepText, outfit: outfitTxt, modelOutfit })
    : duo ? buildDuoPrompt({ keepText, outfit: outfitTxt, modelOutfit })
    : buildPrompt({ several, who, keepText, outfit: outfitTxt, modelOutfit })
  const teamPick = pmode.startsWith('m:') ? teamPresets.find(p => p.id === pmode.slice(2)) ?? null : null
  const gjPrompt = pmode === 'auto' ? autoPrompt : pmode === 'custom' ? custom : teamPick ? teamPick.prompt : (genPresets[pmode.slice(2)] ?? autoPrompt)
  useEffect(() => { if (engine === 'wan' && res === '1080p') setRes('720p') }, [engine, res])
  useEffect(() => { if (!gjModel && models[0]) setGjModel(models[0].id) }, [models, gjModel])
  const jobsRef = useRef(jobs); jobsRef.current = jobs
  const fileRef = useRef<HTMLInputElement>(null)

  // catalogue du type choisi, lu par le compte choisi
  useEffect(() => {
    if (!account || kind === 'genjutsu') return
    let alive = true
    setCatalog(null); setCatErr(null)
    listCatalog(account, kind as 'image' | 'video').then(l => { if (alive) { setCatalog(l); if (!l.some(m => m.id === modelId)) setModelId(l[0]?.id ?? 'auto') } }, e => { if (alive) setCatErr(errText(e)) })
    return () => { alive = false }
  }, [account, kind]) // eslint-disable-line react-hooks/exhaustive-deps
  // références déposées sur un compte : à refaire si le compte change
  useEffect(() => { setRefs([]) }, [account])
  // file privée relue au montage
  useEffect(() => { void pullStudio(userId).then(l => { if (l) setJobs(l) }) }, [userId])

  const model = useMemo(() => catalog?.find(m => m.id === modelId) ?? null, [catalog, modelId])
  useEffect(() => { setValues({}); setAspect(a => model?.aspects.includes(a) ? a : (model?.aspects.includes('9:16') ? '9:16' : '')) }, [modelId]) // eslint-disable-line react-hooks/exhaustive-deps

  const update = (id: string, patch: Partial<StudioJob>) => {
    const next = jobsRef.current.map(j => j.id === id ? { ...j, ...patch, upd: Date.now() } : j)
    setJobs(next); void saveStudio(userId, next.filter(j => j.id === id))
  }

  // suivi des générations en cours (reprend tout seul en revenant sur la page : seuls les jobs déjà envoyés sont suivis)
  const running = jobs.filter(j => j.status === 'running' && j.jobIds.length)
  const runKey = running.map(j => j.id).join(',')
  useEffect(() => {
    if (!runKey) return
    let alive = true
    void (async () => {
      while (alive) {
        const list = jobsRef.current.filter(j => j.status === 'running' && j.jobIds.length)
        if (!list.length) break
        for (const j of list) {
          if (!alive) break
          if (Date.now() - j.at > 90 * 60_000) { update(j.id, { status: 'failed', error: 'Toujours en cours après 1 h 30 : regarde l’historique Higgsfield du compte.' }); continue }
          try {
            const st = await studioPoll(j.account, j.kind === 'image' ? 'image' : 'video', j.jobIds)
            if (st.every(s => s.status !== 'running')) {
              const urls = st.flatMap(s => s.urls), why = st.filter(s => s.status === 'failed').map(s => s.reason).filter(Boolean)
              update(j.id, urls.length ? { status: 'done', urls, error: why.length ? why.join(' — ') : null } : { status: 'failed', error: why.join(' — ') || 'échec côté Higgsfield' })
            }
          } catch { /* relais pas joignable : réessayé au tour suivant */ }
        }
        await new Promise(r => setTimeout(r, 3000))
      }
    })()
    return () => { alive = false }
  }, [runKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const addFiles = async (files: FileList | null) => {
    if (!files?.length || !account) return
    for (const f of [...files]) {
      const type: 'image' | 'video' = /^video\//.test(f.type) ? 'video' : 'image'
      setUploading(n => n + 1)
      try {
        const id = type === 'image' ? await studioUploadImage(account, f) : await studioUploadVideo(account, f)
        setRefs(r => [...r, { id, name: f.name, type, role: defaultRole(model?.roles ?? [], type), preview: type === 'image' ? URL.createObjectURL(f) : null }])
      } catch (e) { toast(`${f.name} : ${errText(e)}`, 'bad') } finally { setUploading(n => n - 1) }
    }
  }

  const launch = async () => {
    if (!model || sending) return
    const built = buildStudioParams(model, { prompt, aspect, values, medias: refs.map(r => ({ value: r.id, role: r.role })), extra, count })
    if ('error' in built) { toast(built.error, 'bad'); return }
    setSending(true)
    const job: StudioJob = { id: crypto.randomUUID(), at: Date.now(), upd: Date.now(), account, kind, model: model.id, modelName: model.name, prompt: prompt.trim(), params: Object.fromEntries(Object.entries(built.params).filter(([k]) => k !== 'medias')), refs: refs.length, status: 'running', jobIds: [], urls: [] }
    const withJob = [job, ...jobsRef.current]
    setJobs(withJob); void saveStudio(userId, [job])
    try {
      const r = await studioGenerate(account, kind === 'image' ? 'image' : 'video', built.params)
      update(job.id, r.jobIds.length ? { jobIds: r.jobIds, credits: r.credits } : { status: 'failed', error: r.error ?? 'Higgsfield n’a lancé aucune génération.' })
      if (r.jobIds.length) toast(`Génération lancée${r.credits ? ` · ${r.credits} crédit(s)` : ''}`, 'ok')
    } catch (e) {
      // erreur après l'envoi : peut-être partie (et facturée) — jamais relancée toute seule
      update(job.id, { status: 'failed', error: `${errText(e)} (vérifie l’historique Higgsfield du compte avant de relancer)` })
    } finally { setSending(false) }
  }

  const launchGj = async () => {
    const m = models.find(x => x.id === gjModel), m2 = duo ? models.find(x => x.id === gjModel2 && x.id !== gjModel) ?? null : null
    const src = source.trim()
    if (!m) { toast('Choisis la modèle de référence.', 'bad'); return }
    if (duo && !m2) { toast('Duo : choisis la 2e modèle (à droite).', 'bad'); return }
    if (!src) { toast('Colle le lien d’un reel / TikTok, ou choisis une vidéo du PC.', 'bad'); return }
    if (!gjPrompt.trim()) { toast('Le prompt est vide.', 'bad'); return }
    if (sending) return
    setSending(true)
    const job: StudioJob = { id: crypto.randomUUID(), at: Date.now(), upd: Date.now(), account, kind: 'genjutsu', model: engine, modelName: `${ENGINE_LABEL[engine]} · ${m.name}${m2 ? ` + ${m2.name}` : ''}`, prompt: gjPrompt.trim(), params: { engine, res, source: src, model: m.id, ...(m2 ? { model2: m2.id } : {}), pmode }, refs: m2 ? 2 : 1, status: 'running', jobIds: [], urls: [] }
    setJobs([job, ...jobsRef.current]); void saveStudio(userId, [job])
    try {
      const r = await studioGenjutsu(account, { source: src, model: m, model2: m2, engine, res, prompt: gjPrompt })
      update(job.id, r.jobIds.length ? { jobIds: r.jobIds, credits: r.credits, ...(r.trimmedFrom ? { error: `Vidéo de ${r.trimmedFrom} s coupée à ${WAN_MAX_S} s pour WAN 3.0.` } : {}) } : { status: 'failed', error: r.error ?? 'Higgsfield n’a lancé aucune génération.' })
      if (r.jobIds.length) toast(`Rendu lancé${r.credits ? ` · ${r.credits} crédit(s)` : ''}`, 'ok')
    } catch (e) {
      update(job.id, { status: 'failed', error: `${errText(e)} (vérifie l’historique Higgsfield du compte avant de relancer)` })
    } finally { setSending(false) }
  }
  const pickVideo = async (f: File | undefined) => {
    if (!f) return
    setUploading(n => n + 1)
    try { setSource(await uploadLocalVideo(f)); setSrcFile(f.name) } catch (e) { toast(`${f.name} : ${errText(e)}`, 'bad') } finally { setUploading(n => n - 1) }
  }

  const remove = async (j: StudioJob) => {
    if (!await confirmDialog({ title: 'Retirer ce résultat ?', text: 'Il disparaît de ta liste. Le fichier reste dans l’historique Higgsfield du compte.', confirmLabel: 'Retirer', danger: true })) return
    const next = jobsRef.current.filter(x => x.id !== j.id)
    setJobs(next); void saveStudio(userId, [], [j.id]).then(setJobs)
  }
  const reuse = (j: StudioJob) => {
    if (j.kind === 'genjutsu') {
      const p = j.params as Record<string, string>
      setAccount(j.account); setKind('genjutsu'); setEngine((p.engine as GjEngine) ?? 'genjutsu'); setRes(p.res ?? '720p'); setSource(p.source ?? ''); setSrcFile(null)
      if (p.model) setGjModel(p.model); setDuo(!!p.model2); if (p.model2) setGjModel2(p.model2)
      setCustom(j.prompt); setPmode('custom')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setAccount(j.account); setKind(j.kind); setModelId(j.model); setPrompt(j.prompt)
    const { model: _m, prompt: _p, aspect_ratio, count: c, ...rest } = j.params
    setTimeout(() => { setAspect(String(aspect_ratio ?? '')); setValues(rest); setCount(Number(c) || 1) }, 0)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const params = model?.params ?? []
  const pickModel = (id: string) => {
    if (!duo) { setGjModel(id); return }
    if (id === gjModel) setGjModel(gjModel2 || '')
    else if (id === gjModel2) setGjModel2('')
    else if (!gjModel) setGjModel(id)
    else setGjModel2(id)
  }
  const chk = (on: boolean, set: (v: boolean) => void, label: string, hint?: string) => (
    <label title={hint} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: INK, cursor: 'pointer' }}><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />{label}</label>
  )
  // formulaire du mode Genjutsu — appelé comme une fonction (règle de performance : jamais un composant défini ici)
  const GenjutsuForm = () => (<>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ ...lbl, marginBottom: 0 }}>{duo ? 'Modèles (1 = à gauche, 2 = à droite)' : 'Modèle de référence'}</span>
        {chk(duo, v => { setDuo(v); if (!v) setGjModel2('') }, 'Duo (2 filles)', 'Deux filles dans la vidéo : la modèle 1 remplace celle de gauche, la 2 celle de droite.')}
      </div>
      {!models.length ? <span style={{ fontSize: 12.5, color: DIM }}>Aucune modèle prête : ajoute-en dans l’onglet Genjutsu.</span> : (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {models.map(m => {
            const n = m.id === gjModel ? 1 : duo && m.id === gjModel2 ? 2 : 0
            return (
              <button key={m.id} type="button" onClick={() => pickModel(m.id)} title={m.name}
                style={{ flex: 'none', width: 74, padding: 0, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <span style={{ position: 'relative', width: 66, height: 66, borderRadius: 12, overflow: 'hidden', outline: n ? `2px solid ${ACCENT}` : `1px solid ${EDGE}`, outlineOffset: n ? 1 : 0, background: FIELD_BG }}>
                  {m.photo && <img src={m.photo} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  {n > 0 && <span style={{ position: 'absolute', top: 3, right: 3, minWidth: 18, height: 18, borderRadius: 99, background: ACCENT, color: '#fff', fontSize: 11, fontWeight: 800, display: 'grid', placeItems: 'center' }}>{duo ? n : '✓'}</span>}
                </span>
                <span data-no-tr style={{ fontSize: 11, color: n ? INK : MUTED, maxWidth: 74, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>

    <label style={{ display: 'flex', flexDirection: 'column' }}><span style={lbl}>Vidéo source</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input value={srcFile ? `📁 ${srcFile}` : source} readOnly={!!srcFile} onChange={e => { const l = parseLinks(e.target.value)[0]; setSource(l ?? e.target.value.trim()) }} placeholder="Lien d’un reel Instagram, d’un partage ou d’une vidéo TikTok" data-no-tr style={{ ...field, flex: '1 1 260px' }} />
        {srcFile ? <button type="button" style={btn} onClick={() => { setSrcFile(null); setSource('') }}>✕ Retirer</button>
          : <button type="button" style={btn} onClick={() => vidRef.current?.click()}>📁 Vidéo du PC</button>}
        <input ref={vidRef} type="file" accept="video/*" hidden onChange={e => { void pickVideo(e.target.files?.[0]); e.target.value = '' }} />
      </div></label>

    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
      <label style={{ display: 'flex', flexDirection: 'column' }}><span style={lbl}>Moteur</span>
        <select value={engine} onChange={e => setEngine(e.target.value as GjEngine)} style={field}><option value="genjutsu">Genjutsu</option><option value="wan">WAN 3.0</option></select></label>
      <label style={{ display: 'flex', flexDirection: 'column' }}><span style={lbl}>Résolution</span>
        <select value={res} onChange={e => setRes(e.target.value)} style={field}>{(engine === 'wan' ? ['480p', '720p'] : ['480p', '720p', '1080p']).map(r => <option key={r} value={r}>{r}</option>)}</select></label>
      <label style={{ display: 'flex', flexDirection: 'column', flex: '1 1 220px' }}><span style={lbl}>Prompt</span>
        <select value={pmode} onChange={e => { const v = e.target.value; if (v === 'custom' && pmode !== 'custom') setCustom(gjPrompt); setPmode(v) }} style={field}>
          <option value="auto">Automatique (options ci-dessous)</option>
          {teamPresets.length > 0 && <optgroup label="Presets de l’équipe">{teamPresets.map(p => <option key={p.id} value={`m:${p.id}`} data-no-tr>{p.name}</option>)}</optgroup>}
          {Object.keys(genPresets).length > 0 && <optgroup label="Presets du générateur">{Object.keys(genPresets).map(k => <option key={k} value={`p:${k}`} data-no-tr>{k}</option>)}</optgroup>}
          <option value="custom">Personnalisé</option>
        </select></label>
    </div>
    {engine === 'wan' && <span style={{ fontSize: 12, color: MUTED }}>{`WAN 3.0 : vidéo de ${WAN_MAX_S} s max (plus longue : coupée automatiquement), même durée que la vidéo, 9:16.`}</span>}
    {pmode === 'auto' && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 10, background: '#0D0D0F', border: `1px solid ${EDGE}` }}>
        {!duo && engine === 'genjutsu' && <>
          {chk(several, setSeveral, 'Plusieurs filles dans la vidéo', 'Précise laquelle remplacer.')}
          {several && <input value={who} onChange={e => setWho(e.target.value)} placeholder="on the left, in the red dress" style={{ ...field, width: '100%' }} />}
        </>}
        {chk(keepText, setKeepText, 'Garder les textes écrits de la vidéo', 'Sinon, les textes à l’écran sont retirés.')}
        {chk(modelOutfit, v => { setModelOutfit(v); if (v) setOutfitOn(false) }, 'Prendre la tenue de la modèle', 'Elle garde la tenue de sa photo, pas celle de la vidéo.')}
        {chk(outfitOn, v => { setOutfitOn(v); if (v) setModelOutfit(false) }, 'Autre tenue que la vidéo', 'Décris la tenue voulue (en anglais de préférence).')}
        {outfitOn && <input value={outfit} onChange={e => setOutfit(e.target.value)} placeholder="a black satin mini dress" style={{ ...field, width: '100%' }} />}
      </div>
    )}
    <div>
      <button type="button" onClick={() => setShowPrompt(v => !v)} style={{ background: 'none', border: 'none', padding: 0, color: MUTED, fontSize: 12, cursor: 'pointer' }}>{showPrompt ? '▾ Masquer le prompt' : '▸ Voir le prompt envoyé'}</button>
      {(showPrompt || pmode === 'custom') && (
        <textarea value={gjPrompt} rows={6} data-no-tr spellCheck={false} onChange={e => { setCustom(e.target.value); setPmode('custom') }}
          style={{ ...field, marginTop: 6, width: '100%', height: 'auto', padding: '9px 10px', lineHeight: 1.5, resize: 'vertical', fontSize: 12, fontFamily: 'inherit' }} />
      )}
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <button type="button" disabled={sending || uploading > 0 || !account} onClick={() => void launchGj()}
        style={{ ...btn, height: 36, padding: '0 16px', background: ACCENT, border: 'none', color: '#fff', opacity: sending || uploading > 0 ? 0.6 : 1 }}>
        {sending ? 'Envoi…' : uploading > 0 ? 'Envoi de la vidéo…' : '🌀 Lancer le rendu'}
      </button>
      <span style={{ fontSize: 12, color: DIM }}>Rangé ici seulement : ni Banque, ni rendus de l’équipe, ni spoof.</span>
    </div>
  </>)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 15, fontWeight: 750, color: INK }}>🛡 Studio libre</span>
          <span style={{ fontSize: 12, color: OK, padding: '2px 8px', borderRadius: 99, border: '1px solid rgba(134,239,172,0.35)' }}>🔒 Visible seulement par toi</span>
          <span style={{ fontSize: 12, color: DIM }}>Rien n’est rangé dans la Banque ni montré à l’équipe.</span>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', flexDirection: 'column', flex: '1 1 180px' }}><span style={lbl}>Compte Higgsfield</span>
            <select value={account} onChange={e => setAccount(e.target.value)} style={field}>
              {accounts.map(a => <option key={a.name} value={a.name} data-no-tr>{a.name}{a.credits != null ? ` · ${a.credits} crédits` : ''}</option>)}
            </select></label>
          <label style={{ display: 'flex', flexDirection: 'column', flex: '0 1 140px' }}><span style={lbl}>Type</span>
            <select value={kind} onChange={e => setKind(e.target.value as StudioKind)} style={field}><option value="genjutsu">🌀 Genjutsu</option><option value="image">🖼 Image</option><option value="video">🎬 Vidéo</option></select></label>
          {kind !== 'genjutsu' && <label style={{ display: 'flex', flexDirection: 'column', flex: '2 1 260px' }}><span style={lbl}>{catalog ? `Modèle (${catalog.length})` : 'Modèle'}</span>
            <select value={modelId} disabled={!catalog} onChange={e => setModelId(e.target.value)} style={field}>
              {!catalog && <option>{catErr ? 'Catalogue illisible' : 'Lecture du catalogue…'}</option>}
              {(catalog ?? []).map(m => <option key={m.id} value={m.id} data-no-tr>{m.id === 'auto' ? `Auto (${m.name})` : `${m.name}${m.provider ? ` · ${m.provider}` : ''}`}</option>)}
            </select></label>}
        </div>
        {kind === 'genjutsu' ? GenjutsuForm() : (<>
        {catErr && <span style={{ fontSize: 12.5, color: BAD }}>{catErr}</span>}
        {model && (model.purpose || model.desc) && <span data-no-tr style={{ fontSize: 12, color: DIM, lineHeight: 1.5 }}>{model.desc}{model.purpose ? ` — ${model.purpose}` : ''}</span>}

        <label style={{ display: 'flex', flexDirection: 'column' }}><span style={lbl}>Prompt</span>
          <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={4} placeholder="Décris ce que tu veux générer…" data-no-tr
            style={{ ...field, height: 'auto', padding: '9px 10px', lineHeight: 1.5, resize: 'vertical', fontFamily: 'inherit' }} /></label>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {!!model?.aspects.length && <label style={{ display: 'flex', flexDirection: 'column', minWidth: 110 }}><span style={lbl}>Format</span>
            <select value={aspect} onChange={e => setAspect(e.target.value)} style={field}><option value="">par défaut</option>{model.aspects.map(a => <option key={a} value={a} data-no-tr>{a}</option>)}</select></label>}
          <label style={{ display: 'flex', flexDirection: 'column', width: 90 }} title="Variantes du même prompt (1 à 4), facturées chacune"><span style={lbl}>Variantes</span>
            <input type="number" min={1} max={4} value={count} onChange={e => setCount(Math.max(1, Math.min(4, Number(e.target.value) || 1)))} style={field} /></label>
          {params.map(p => {
            const v = values[p.name], set = (x: unknown) => setValues(o => ({ ...o, [p.name]: x }))
            const title = p.desc ? `${p.desc}${p.def !== undefined ? ` (défaut : ${String(p.def)})` : ''}` : undefined
            return (
              <label key={p.name} title={title} style={{ display: 'flex', flexDirection: 'column', minWidth: p.type === 'bool' ? 0 : 120 }}>
                <span style={lbl} data-no-tr>{p.name}{p.required ? ' *' : ''}</span>
                {p.type === 'bool' ? <input type="checkbox" checked={v === undefined ? p.def === true : v === true} onChange={e => set(e.target.checked)} style={{ height: 32, width: 18 }} />
                  : p.options ? <select value={v === undefined ? '' : String(v)} onChange={e => set(e.target.value)} style={field}><option value="">{p.def !== undefined ? `défaut (${String(p.def)})` : 'par défaut'}</option>{p.options.map(o => <option key={o} value={o} data-no-tr>{o}</option>)}</select>
                  : <input type={p.type === 'number' ? 'number' : 'text'} min={p.min} max={p.max} value={v === undefined ? '' : String(v)} placeholder={p.def !== undefined ? String(p.def) : ''} onChange={e => set(e.target.value)} style={{ ...field, width: p.type === 'number' ? 110 : 180 }} />}
              </label>
            )
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ ...lbl, marginBottom: 0 }}>Références {model?.roles.length ? '' : '(ce modèle n’en prend pas)'}</span>
            <button type="button" style={btn} disabled={!account || !model?.roles.length} onClick={() => fileRef.current?.click()}>＋ Photos / vidéos du PC</button>
            {uploading > 0 && <span style={{ fontSize: 12, color: MUTED }}>{`Envoi de ${uploading} fichier(s)…`}</span>}
            <input ref={fileRef} type="file" multiple accept="image/*,video/*" hidden onChange={e => { void addFiles(e.target.files); e.target.value = '' }} />
          </div>
          {refs.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {refs.map((r, i) => (
                <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 6, borderRadius: 10, border: `1px solid ${EDGE}`, background: FIELD_BG }}>
                  {r.preview ? <img src={r.preview} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 6 }} /> : <span style={{ width: 40, height: 40, display: 'grid', placeItems: 'center', fontSize: 18 }}>🎬</span>}
                  <select value={r.role} onChange={e => setRefs(l => l.map((x, k) => k === i ? { ...x, role: e.target.value } : x))} style={{ ...field, height: 28, fontSize: 12 }}>
                    {[...new Set([r.role, ...(model?.roles ?? [])])].map(o => <option key={o} value={o} data-no-tr>{o}</option>)}
                  </select>
                  <button type="button" onClick={() => setRefs(l => l.filter((_, k) => k !== i))} style={{ ...btn, height: 28, padding: '0 8px' }}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <details>
          <summary style={{ fontSize: 12, color: MUTED, cursor: 'pointer' }}>Paramètres en plus (JSON, pour tout réglage qui n’est pas dans la liste)</summary>
          <textarea value={extra} onChange={e => setExtra(e.target.value)} rows={3} placeholder='{"seed": 42}' data-no-tr
            style={{ ...field, height: 'auto', width: '100%', marginTop: 6, padding: '8px 10px', fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }} />
        </details>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" disabled={!model || sending || uploading > 0 || !account} onClick={() => void launch()}
            style={{ ...btn, height: 36, padding: '0 16px', background: ACCENT, border: 'none', color: '#fff', opacity: !model || sending || uploading > 0 ? 0.6 : 1 }}>
            {sending ? 'Envoi…' : `✨ Générer ${kind === 'image' ? 'l’image' : 'la vidéo'}`}
          </button>
          <span style={{ fontSize: 12, color: DIM }}>Crédits du compte choisi ; le coût réel s’affiche sur le résultat.</span>
        </div>
        </>)}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: INK }}>{`Mes résultats (${jobs.length})`}</span>
        {running.length > 0 && <span style={{ fontSize: 12, color: ACCENT }}>{`${running.length} en cours`}</span>}
      </div>
      {!jobs.length ? <div style={{ ...card, fontSize: 13, color: DIM }}>Aucun résultat pour l’instant.</div> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
          {jobs.map(j => (
            <div key={j.id} style={{ ...card, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {j.status === 'done' && j.urls.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: j.urls.length > 1 ? '1fr 1fr' : '1fr', gap: 4 }}>
                  {j.urls.map(u => j.kind !== 'image'
                    ? <video key={u} src={u} controls playsInline preload="metadata" style={{ width: '100%', borderRadius: 8, background: '#000', aspectRatio: '9 / 16', objectFit: 'contain' }} />
                    : <img key={u} src={u} alt="" loading="lazy" onClick={() => setViewer(u)} style={{ width: '100%', borderRadius: 8, cursor: 'zoom-in', objectFit: 'cover', aspectRatio: '1 / 1' }} />)}
                </div>
              ) : (
                <div style={{ aspectRatio: '1 / 1', borderRadius: 8, background: FIELD_BG, display: 'grid', placeItems: 'center', fontSize: 12.5, color: j.status === 'failed' ? BAD : MUTED, padding: 10, textAlign: 'center' }}>
                  {j.status === 'running' ? (j.jobIds.length ? '⏳ En cours chez Higgsfield…' : '⏳ Envoi…') : `⚠ ${j.error ?? 'Échec'}`}
                </div>
              )}
              <span data-no-tr style={{ fontSize: 12, color: INK, fontWeight: 650 }}>{j.modelName}</span>
              {j.prompt && <span data-no-tr title={j.prompt} style={{ fontSize: 11.5, color: MUTED, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.4 }}>{j.prompt}</span>}
              <span style={{ fontSize: 11, color: DIM }}>{dtf('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(j.at)} · <span data-no-tr>{j.account}</span>{j.credits ? ` · ${j.credits} cr.` : ''}</span>
              {j.status === 'done' && j.error && <span style={{ fontSize: 11, color: BAD }}>{j.error}</span>}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {j.urls.map((u, k) => <a key={u} href={u} target="_blank" rel="noreferrer" style={{ ...btn, height: 26, textDecoration: 'none' }}>{j.urls.length > 1 ? `Ouvrir ${k + 1}` : 'Ouvrir'}</a>)}
                <button type="button" onClick={() => reuse(j)} style={{ ...btn, height: 26 }} title="Remet ce modèle, ce prompt et ces réglages dans le formulaire">Reprendre</button>
                {j.status !== 'running' && <button type="button" onClick={() => void remove(j)} style={{ ...btn, height: 26 }}>Retirer</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {viewer && (
        <div onClick={() => setViewer(null)} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.88)', display: 'grid', placeItems: 'center', padding: 20, cursor: 'zoom-out' }}>
          <img src={viewer} alt="" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 12 }} />
        </div>
      )}
    </div>
  )
}
