// Page « Références » (espace ScaleFlow, VA création compris — demandes du propriétaire du 07/12/2026) : pour chaque
// modèle de la Banque, ses comptes Instagram exemples et ses liens photos de référence. Rien n'est rangé dans la
// Banque (« met pas dans Banque ») ; les liens Instagram (« c'est surtout par Instagram ») s'affichent en PHOTOS
// (aperçu lu par igPreview, carrousels compris, visionneuse au clic), les autres liens restent une liste.
// Données : lib/modelRefs.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { User } from '@supabase/supabase-js'
import type { Theme } from '@/lib/theme'
import type { OrgState } from '@/lib/data'
import { Btn, Empty, Panel, PanelHead, FIELD, toast, SkeletonRows } from '@/lib/ui'
import { PageHeader } from '@/components/Kit'
import { MODEL_MARKETS, REF_LINKS_MAX, REF_LINK_PREFIX, REF_PREFIX, groupModelsByMarket, igUsernamesFrom, linksFrom } from '@/lib/bankSpaces'
import { GENERAL_REFS, loadModelRefs, updateModelTags, type ModelRef } from '@/lib/modelRefs'
import { igCodeFromLink, igPreview, cachedPreview, igImg, type IgPreview } from '@/lib/igLink'

const LAST_KEY = 'sf-refs-model'
const flag = (m: ModelRef) => m.markets.map(k => MODEL_MARKETS.find(x => x.k === k)?.label.split(' ')[0] ?? '').join('')
/** Libellé court d'un lien : « Instagram · post ABC123 », sinon le site + le chemin. */
function linkLabel(u: string): { site: string; rest: string } {
  const code = igCodeFromLink(u)
  if (code) return { site: 'Instagram', rest: /\/(reels?|tv)\//i.test(u) ? `Reel ${code}` : `post ${code}` }
  try { const x = new URL(u); return { site: x.hostname.replace(/^www\./, ''), rest: decodeURIComponent(x.pathname + x.search).replace(/\/$/, '') || '/' } }
  catch { return { site: u, rest: '' } }
}

/** Photo d'un lien Instagram : aperçu lu quand la case arrive à l'écran (gardé 2 jours), relu une fois si l'image a
 *  expiré. Composant à part entière (jamais défini dans la page : il serait recréé à chaque affichage). */
function RefPhoto({ link, code, busy, onOpen, onRemove }: { link: string; code: string; busy: boolean; onOpen: () => void; onRemove: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  const [prev, setPrev] = useState<IgPreview | null | undefined>(() => cachedPreview(code) ?? undefined)
  const retried = useRef(false)
  useEffect(() => {
    const el = box.current; if (!el || seen) return
    const io = new IntersectionObserver(e => { if (e[0]?.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '300px' })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  useEffect(() => {
    if (!seen || prev !== undefined) return
    let alive = true
    igPreview(code).then(p => { if (alive) setPrev(p) }, () => { if (alive) setPrev(null) })
    return () => { alive = false }
  }, [seen, code, prev])
  const onImgError = () => {
    if (retried.current) { setPrev(null); return }
    retried.current = true
    igPreview(code, true).then(p => setPrev(p ?? null), () => setPrev(null))
  }
  const n = prev ? Math.max(prev.images.length, 1) : 0
  const chip = { position: 'absolute' as const, height: 20, padding: '0 7px', display: 'inline-flex', alignItems: 'center', borderRadius: 99, background: 'rgba(10,10,11,0.82)', color: '#fff', fontSize: 11, fontWeight: 650 }
  return (
    <div ref={box} style={{ position: 'relative', aspectRatio: '4 / 5', borderRadius: 10, overflow: 'hidden', background: '#141416', border: '1px solid rgba(255,255,255,0.08)' }}>
      <button type="button" onClick={onOpen} title={link} data-no-tr
        style={{ position: 'absolute', inset: 0, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
        {prev?.thumb ? <img src={igImg(prev.thumb)} alt="" loading="lazy" onError={onImgError} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          : prev === null ? <span style={{ padding: 8, fontSize: 11.5, color: '#8B8B94', lineHeight: 1.4, textAlign: 'center' }}>{`Aperçu indisponible · ${code}`}</span>
          : <span className="sf-skel" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,#141416,#1c1c20,#141416)' }} />}
      </button>
      {prev && n > 1 && <span style={{ ...chip, left: 6, top: 6 }}>{`⧉ ${n}`}</span>}
      {prev?.video && <span style={{ ...chip, left: 6, top: 6 }}>▶ Reel</span>}
      <button type="button" disabled={busy} onClick={onRemove} aria-label="Retirer" title="Retirer"
        style={{ ...chip, right: 6, top: 6, width: 22, padding: 0, justifyContent: 'center', border: 'none', cursor: 'pointer' }}>✕</button>
    </div>
  )
}

/** Visionneuse : toutes les photos du post (carrousel), flèches / clavier, lien vers Instagram. */
function RefViewer({ link, code, onClose }: { link: string; code: string; onClose: () => void }) {
  const [prev, setPrev] = useState<IgPreview | null | undefined>(() => cachedPreview(code) ?? undefined)
  const [i, setI] = useState(0)
  useEffect(() => { if (prev === undefined) igPreview(code).then(p => setPrev(p), () => setPrev(null)) }, [code, prev])
  const pics = prev ? (prev.images.length ? prev.images : prev.thumb ? [prev.thumb] : []) : []
  const go = (d: number) => setI(k => (pics.length ? (k + d + pics.length) % pics.length : 0))
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const arrow = (d: number, label: string) => pics.length > 1 && (
    <button type="button" onClick={e => { e.stopPropagation(); go(d) }} aria-label={label}
      style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 99, border: '1px solid rgba(255,255,255,0.18)', background: 'rgba(20,20,22,0.85)', color: '#fff', fontSize: 18, cursor: 'pointer' }}>{d < 0 ? '‹' : '›'}</button>
  )
  return createPortal(
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(5,5,6,0.88)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: '100%', minHeight: 0 }}>
        {arrow(-1, 'Photo précédente')}
        <div style={{ display: 'grid', placeItems: 'center', minWidth: 200, minHeight: 200 }}>
          {pics[i] ? <img src={igImg(pics[i])} alt="" style={{ maxWidth: 'min(86vw, 640px)', maxHeight: '74dvh', borderRadius: 12, display: 'block' }} />
            : <span style={{ color: '#A1A1AA', fontSize: 13 }}>{prev === null ? 'Aperçu indisponible (post supprimé ou compte privé).' : 'Chargement…'}</span>}
        </div>
        {arrow(1, 'Photo suivante')}
      </div>
      <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        {pics.length > 1 && <span style={{ fontSize: 12.5, color: '#A1A1AA' }}>{`${i + 1} / ${pics.length}`}</span>}
        {prev?.video && <span style={{ fontSize: 12.5, color: '#A1A1AA' }}>Reel : la vidéo se regarde sur Instagram.</span>}
        <a href={link} target="_blank" rel="noreferrer noopener" style={{ height: 34, padding: '0 14px', display: 'inline-flex', alignItems: 'center', borderRadius: 99, background: '#fff', color: '#0A0A0B', fontSize: 13, fontWeight: 650, textDecoration: 'none' }}>Ouvrir sur Instagram ↗</a>
        <button type="button" onClick={onClose} style={{ height: 34, padding: '0 14px', borderRadius: 99, border: '1px solid rgba(255,255,255,0.2)', background: 'transparent', color: '#fff', fontSize: 13, cursor: 'pointer' }}>Fermer</button>
      </div>
    </div>,
    document.body,
  )
}

export default function ModelRefsPage({ theme, user, org }: { theme: Theme; user: User; org: OrgState; onNavigate?: (p: string) => void }) {
  const scope = useMemo(() => ({ orgId: org.currentOrg?.id ?? null, userId: user.id }), [org.currentOrg?.id, user.id])
  const [list, setList] = useState<ModelRef[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [cur, setCurState] = useState<string>(() => { try { return localStorage.getItem(LAST_KEY) ?? '' } catch { return '' } })
  const setCur = (m: string) => { setCurState(m); try { localStorage.setItem(LAST_KEY, m) } catch { /* privé */ } }
  const load = useCallback(async () => {
    try { setList(await loadModelRefs(scope)); setErr(null) } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setList(l => l ?? []) }
  }, [scope])
  useEffect(() => { void load() }, [load])
  // pas de modèle choisie = références générales (1re de la liste, toujours présente)
  const model = list?.find(m => m.model === cur) ?? list?.[0] ?? null
  const isGeneral = model?.model === GENERAL_REFS

  const [acc, setAcc] = useState('')
  const [links, setLinks] = useState('')
  const [busy, setBusy] = useState(false)
  const newAccs = model ? igUsernamesFrom(acc).filter(n => !model.accounts.includes(n)) : []
  const newLinks = model ? linksFrom(links).filter(l => !model.links.includes(l)) : []
  const [viewer, setViewer] = useState<{ link: string; code: string } | null>(null)
  // liens Instagram = photos ; les autres (Pinterest, Drive…) restent une liste
  const igLinks = model ? [...model.links].reverse().flatMap(u => { const code = igCodeFromLink(u); return code ? [{ u, code }] : [] }) : []
  const otherLinks = model ? [...model.links].reverse().filter(u => !igCodeFromLink(u)) : []
  const removeLink = (u: string) => void change([], [REF_LINK_PREFIX + u], m => ({ ...m, links: m.links.filter(x => x !== u) }))

  // modification affichée tout de suite, puis écrite (une seule écriture) ; relue en cas d'échec
  async function change(add: string[], remove: string[], local: (m: ModelRef) => ModelRef, ok?: string) {
    if (!model || busy) return
    setBusy(true)
    setList(l => (l ?? []).map(x => x.model === model.model ? local(x) : x))
    try { await updateModelTags(scope, model.model, add, remove); if (ok) toast(ok, 'ok') }
    catch (e) { toast(`Échec : ${e instanceof Error ? e.message : String(e)}`, 'bad'); void load() }
    finally { setBusy(false) }
  }
  const addAccounts = () => { if (!newAccs.length) return; void change(newAccs.map(n => REF_PREFIX + n), [], m => ({ ...m, accounts: [...m.accounts, ...newAccs] }), newAccs.length > 1 ? `${newAccs.length} comptes ajoutés.` : `@${newAccs[0]} ajouté.`); setAcc('') }
  const addLinks = () => {
    if (!model || !newLinks.length) return
    const room = Math.max(0, REF_LINKS_MAX - model.links.length), take = newLinks.slice(0, room)
    if (!take.length) { toast(`${REF_LINKS_MAX} liens au maximum par modèle.`, 'bad'); return }
    void change(take.map(l => REF_LINK_PREFIX + l), [], m => ({ ...m, links: [...m.links, ...take] }), `${take.length} lien(s) ajouté(s).`)
    setLinks('')
  }
  const copy = (text: string, done: string) => { void navigator.clipboard.writeText(text).then(() => toast(done, 'ok'), () => toast('Copie impossible.', 'bad')) }

  const groups = useMemo(() => { const ms = (list ?? []).filter(m => m.model !== GENERAL_REFS); return groupModelsByMarket(ms.map(m => m.model), n => ms.find(m => m.model === n)?.markets ?? []) }, [list])
  const general = list?.find(m => m.model === GENERAL_REFS)
  const label = { fontSize: 11.5, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase' as const, color: '#8B8B94' }

  return (
    <div style={{ animation: 'aIn .3s cubic-bezier(0.16,1,0.3,1) both' }}>
      <PageHeader title="Références" sub="Les comptes Instagram exemples et les liens photos de référence, en général ou par modèle." />
      {list === null ? <Panel theme={theme}><SkeletonRows rows={4} /></Panel>
        : !list.length && err ? (
          <Empty icon="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" title="Lecture impossible" text={err} />
        ) : model && <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <span style={label}>Modèle</span>
            <select value={model.model} onChange={e => setCur(e.target.value)} aria-label="Modèle" style={{ ...FIELD, width: 'auto', minWidth: 220, maxWidth: '100%', cursor: 'pointer' }}>
              {general && <option value={GENERAL_REFS}>{`Aucune (général) · ${general.accounts.length} compte(s) · ${general.links.length} lien(s)`}</option>}
              {groups.map(g => (
                <optgroup key={g.label} label={g.label}>
                  {g.models.map(n => { const m = list.find(x => x.model === n)!; return <option key={`${g.label}:${n}`} value={n} data-no-tr>{`${n} · ${m.accounts.length} compte(s) · ${m.links.length} lien(s)`}</option> })}
                </optgroup>
              ))}
            </select>
            {flag(model) && <span style={{ fontSize: 14 }}>{flag(model)}</span>}
            {isGeneral && <span style={{ fontSize: 12, color: '#7C7C86' }}>Références communes, rattachées à aucune modèle.</span>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
            <Panel theme={theme}>
              <PanelHead title="Comptes Instagram exemples" sub={`${model.accounts.length} compte(s)`}
                right={model.accounts.length > 0 ? <Btn theme={theme} sm tone="ghost" label="Copier la liste" onClick={() => copy(model.accounts.map(a => `https://www.instagram.com/${a}/`).join('\n'), 'Comptes copiés.')} /> : undefined} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {!model.accounts.length && <span style={{ fontSize: 12.5, color: '#7C7C86' }}>Aucun compte pour l’instant.</span>}
                  {model.accounts.map(n => (
                    <span key={n} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, height: 30, padding: '0 4px 0 11px', borderRadius: 99, background: '#141416', border: '1px solid rgba(255,255,255,0.1)' }}>
                      <a href={`https://www.instagram.com/${n}/`} target="_blank" rel="noreferrer noopener" data-no-tr title="Ouvrir sur Instagram"
                        style={{ fontSize: 13, fontWeight: 600, color: '#EDEDEF', textDecoration: 'none' }}>{`@${n} ↗`}</a>
                      <button type="button" disabled={busy} onClick={() => void change([], [REF_PREFIX + n], m => ({ ...m, accounts: m.accounts.filter(x => x !== n) }))} aria-label="Retirer" title="Retirer"
                        style={{ width: 24, height: 24, border: 'none', borderRadius: 99, background: 'transparent', color: '#8B8B94', cursor: 'pointer', fontSize: 13 }}>✕</button>
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input value={acc} onChange={e => setAcc(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addAccounts() }}
                    placeholder="@compte ou lien du profil (plusieurs possibles)" style={{ ...FIELD, flex: 1, minWidth: 0 }} />
                  <Btn theme={theme} tone="primary" label={newAccs.length > 1 ? `Ajouter (${newAccs.length})` : 'Ajouter'} disabled={busy || !newAccs.length} onClick={addAccounts} />
                </div>
              </div>
            </Panel>

            <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Panel theme={theme}>
              <PanelHead title="Photos de référence" sub={igLinks.length ? `${igLinks.length} post(s) Instagram${otherLinks.length ? ` · ${otherLinks.length} autre(s) lien(s)` : ''}` : `${model.links.length} lien(s)`}
                right={model.links.length > 0 ? <Btn theme={theme} sm tone="ghost" label="Copier tous les liens" onClick={() => copy(model.links.join('\n'), 'Liens copiés.')} /> : undefined} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
                <textarea value={links} onChange={e => setLinks(e.target.value)} rows={3}
                  placeholder={'Colle les liens des posts Instagram (photos, carrousels, Reels), un par ligne — Pinterest, Drive… marchent aussi'}
                  style={{ ...FIELD, height: 'auto', minHeight: 76, padding: '9px 11px', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: '#7C7C86' }}>{links.trim() ? `${newLinks.length} nouveau(x) lien(s)` : 'Les posts Instagram s’affichent en photos. Rien n’est rangé dans la Banque.'}</span>
                  <span style={{ marginLeft: 'auto' }}><Btn theme={theme} tone="primary" label="Ajouter les liens" disabled={busy || !newLinks.length} onClick={addLinks} /></span>
                </div>
                {igLinks.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: 8 }}>
                    {igLinks.map(({ u, code }) => <RefPhoto key={u} link={u} code={code} busy={busy} onOpen={() => setViewer({ link: u, code })} onRemove={() => removeLink(u)} />)}
                  </div>
                )}
                {otherLinks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', borderRadius: 10, border: '1px solid rgba(255,255,255,0.07)', overflow: 'hidden' }}>
                    {otherLinks.map((u, i) => {
                      const l = linkLabel(u)
                      return (
                        <div key={u} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderTop: i ? '1px solid rgba(255,255,255,0.05)' : 'none', minWidth: 0 }}>
                          <a href={u} target="_blank" rel="noreferrer noopener" data-no-tr title={u}
                            style={{ flex: 1, minWidth: 0, display: 'flex', gap: 6, alignItems: 'baseline', textDecoration: 'none', overflow: 'hidden' }}>
                            <span style={{ fontSize: 12.5, fontWeight: 650, color: '#C4B5FD', whiteSpace: 'nowrap' }}>{l.site}</span>
                            <span style={{ fontSize: 12.5, color: '#D4D4D8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{`${l.rest} ↗`}</span>
                          </a>
                          <button type="button" disabled={busy} onClick={() => removeLink(u)} aria-label="Retirer" title="Retirer"
                            style={{ width: 24, height: 24, flexShrink: 0, border: 'none', borderRadius: 99, background: 'transparent', color: '#8B8B94', cursor: 'pointer', fontSize: 13 }}>✕</button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </Panel>
            </div>
          </div>
          {viewer && <RefViewer link={viewer.link} code={viewer.code} onClose={() => setViewer(null)} />}
        </>}
    </div>
  )
}
