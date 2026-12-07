// Page « Références » (espace ScaleFlow, VA création compris — demandes du propriétaire du 07/12/2026) : pour chaque
// modèle de la Banque, ses comptes Instagram exemples et ses liens photos de référence. Les liens restent des liens :
// rien n'est téléchargé ni rangé dans la Banque (« met pas dans Banque »). Données : lib/modelRefs.ts.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import type { Theme } from '@/lib/theme'
import type { OrgState } from '@/lib/data'
import { Btn, Empty, Panel, PanelHead, FIELD, toast, SkeletonRows } from '@/lib/ui'
import { PageHeader } from '@/components/Kit'
import { MODEL_MARKETS, REF_LINKS_MAX, REF_LINK_PREFIX, REF_PREFIX, groupModelsByMarket, igUsernamesFrom, linksFrom } from '@/lib/bankSpaces'
import { GENERAL_REFS, loadModelRefs, updateModelTags, type ModelRef } from '@/lib/modelRefs'
import { igCodeFromLink } from '@/lib/igLink'

const LAST_KEY = 'sf-refs-model'
const flag = (m: ModelRef) => m.markets.map(k => MODEL_MARKETS.find(x => x.k === k)?.label.split(' ')[0] ?? '').join('')
/** Libellé court d'un lien : « Instagram · post ABC123 », sinon le site + le chemin. */
function linkLabel(u: string): { site: string; rest: string } {
  const code = igCodeFromLink(u)
  if (code) return { site: 'Instagram', rest: /\/(reels?|tv)\//i.test(u) ? `Reel ${code}` : `post ${code}` }
  try { const x = new URL(u); return { site: x.hostname.replace(/^www\./, ''), rest: decodeURIComponent(x.pathname + x.search).replace(/\/$/, '') || '/' } }
  catch { return { site: u, rest: '' } }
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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14, alignItems: 'start' }}>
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

            <Panel theme={theme}>
              <PanelHead title="Liens photos de référence" sub={`${model.links.length} lien(s)`}
                right={model.links.length > 0 ? <Btn theme={theme} sm tone="ghost" label="Copier tous les liens" onClick={() => copy(model.links.join('\n'), 'Liens copiés.')} /> : undefined} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
                <textarea value={links} onChange={e => setLinks(e.target.value)} rows={3}
                  placeholder={'Colle les liens (Instagram, Pinterest, Drive…), un par ligne'}
                  style={{ ...FIELD, height: 'auto', minHeight: 76, padding: '9px 11px', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: '#7C7C86' }}>{links.trim() ? `${newLinks.length} nouveau(x) lien(s)` : 'Les liens restent des liens : rien n’est téléchargé.'}</span>
                  <span style={{ marginLeft: 'auto' }}><Btn theme={theme} tone="primary" label="Ajouter les liens" disabled={busy || !newLinks.length} onClick={addLinks} /></span>
                </div>
                {model.links.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', borderRadius: 10, border: '1px solid rgba(255,255,255,0.07)', overflow: 'hidden' }}>
                    {[...model.links].reverse().map((u, i) => {
                      const l = linkLabel(u)
                      return (
                        <div key={u} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderTop: i ? '1px solid rgba(255,255,255,0.05)' : 'none', minWidth: 0 }}>
                          <a href={u} target="_blank" rel="noreferrer noopener" data-no-tr title={u}
                            style={{ flex: 1, minWidth: 0, display: 'flex', gap: 6, alignItems: 'baseline', textDecoration: 'none', overflow: 'hidden' }}>
                            <span style={{ fontSize: 12.5, fontWeight: 650, color: '#C4B5FD', whiteSpace: 'nowrap' }}>{l.site}</span>
                            <span style={{ fontSize: 12.5, color: '#D4D4D8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{`${l.rest} ↗`}</span>
                          </a>
                          <button type="button" disabled={busy} onClick={() => void change([], [REF_LINK_PREFIX + u], m => ({ ...m, links: m.links.filter(x => x !== u) }))} aria-label="Retirer" title="Retirer"
                            style={{ width: 24, height: 24, flexShrink: 0, border: 'none', borderRadius: 99, background: 'transparent', color: '#8B8B94', cursor: 'pointer', fontSize: 13 }}>✕</button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </Panel>
          </div>
        </>}
    </div>
  )
}
