// Banque › Modèles : « Références » de la modèle ouverte (demande du propriétaire, 07/12/2026) — ses comptes Instagram
// de référence (tags `ref:<compte>` de sa ligne sentinelle, partagés dans l'agence) et ses photos de référence (liens
// Instagram collés → dossier `<modèle>/Références`). Accessible aux VA création (Banque seulement).
import { useState } from 'react'
import type { Theme } from '@/lib/theme'
import { Btn, FIELD, toast } from '@/lib/ui'
import { igUsernamesFrom, refFolder } from '@/lib/bankSpaces'
import { igLinksFrom } from '@/lib/igLink'
import { importIgLinksTo, type ImportRow } from '@/lib/igImport'

const OPEN_KEY = 'sf-bank-refs-open'

export default function ModelRefs({ theme, model, refs, refCount, userId, orgId, onAddRefs, onRemoveRef, onOpenFolder, onImported }: {
  theme: Theme; model: string; refs: string[]; refCount: number; userId: string; orgId: string | null
  onAddRefs: (names: string[]) => void; onRemoveRef: (name: string) => void; onOpenFolder: () => void; onImported: () => void
}) {
  const [open, setOpenState] = useState(() => { try { return localStorage.getItem(OPEN_KEY) !== '0' } catch { return true } })
  const setOpen = (v: boolean) => { setOpenState(v); try { localStorage.setItem(OPEN_KEY, v ? '1' : '0') } catch { /* privé */ } }
  const [acc, setAcc] = useState('')
  const [text, setText] = useState('')
  const [rows, setRows] = useState<ImportRow[]>([])
  const [busy, setBusy] = useState(false)
  const names = igUsernamesFrom(acc).filter(n => !refs.includes(n))
  const links = igLinksFrom(text)
  const dest = refFolder(model)

  const addAccounts = () => { if (!names.length) return; onAddRefs(names); setAcc('') }
  const importLinks = async () => {
    if (busy || !links.length) return
    setBusy(true)
    setRows(links.map(link => ({ link, state: 'wait' })))
    const saved = await importIgLinksTo(links, { userId, orgId, folder: dest, onRow: (i, r) => setRows(rs => rs.map((x, k) => k === i ? { ...x, ...r } : x)) })
    setBusy(false)
    if (saved) { toast(`${saved} média(s) rangé(s) dans « ${dest} ».`, 'ok'); setText(''); onImported() }
  }

  const label = { fontSize: 11.5, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase' as const, color: '#8B8B94' }
  return (
    <div style={{ margin: '0 0 12px', borderRadius: 12, border: '1px solid rgba(139,124,246,0.25)', background: 'rgba(139,124,246,0.04)' }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 10px', width: '100%', padding: '11px 14px', border: 'none', background: 'transparent', color: '#EDEDEF', cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ fontSize: 14, fontWeight: 650, whiteSpace: 'nowrap' }}>📌 Références</span>
        <span data-no-tr style={{ fontSize: 13, color: '#C4B5FD', fontWeight: 600 }}>{model}</span>
        <span style={{ fontSize: 12, color: '#8B8B94' }}>{`${refs.length} compte(s) · ${refCount} photo(s) / vidéo(s)`}</span>
        <span style={{ marginLeft: 'auto', color: '#8B8B94', fontSize: 11, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▼</span>
      </button>
      {open && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14, padding: '0 14px 14px' }}>
          {/* comptes Instagram de référence */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <span style={label}>Comptes Instagram de référence</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {!refs.length && <span style={{ fontSize: 12.5, color: '#7C7C86' }}>Aucun compte pour l’instant : ajoute les comptes exemples de cette modèle.</span>}
              {refs.map(n => (
                <span key={n} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, height: 28, padding: '0 4px 0 10px', borderRadius: 99, background: '#141416', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <a href={`https://www.instagram.com/${n}/`} target="_blank" rel="noreferrer noopener" data-no-tr title="Ouvrir sur Instagram"
                    style={{ fontSize: 12.5, fontWeight: 600, color: '#EDEDEF', textDecoration: 'none' }}>{`@${n} ↗`}</a>
                  <button type="button" onClick={() => onRemoveRef(n)} aria-label="Retirer" title="Retirer"
                    style={{ width: 22, height: 22, border: 'none', borderRadius: 99, background: 'transparent', color: '#8B8B94', cursor: 'pointer', fontSize: 13 }}>✕</button>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={acc} onChange={e => setAcc(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addAccounts() }}
                placeholder="@compte ou lien du profil (plusieurs possibles)" style={{ ...FIELD, flex: 1, minWidth: 0 }} />
              <Btn theme={theme} label={names.length > 1 ? `Ajouter (${names.length})` : 'Ajouter'} disabled={!names.length} onClick={addAccounts} />
            </div>
          </div>
          {/* photos de référence */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={label}>Photos de référence</span>
              <span data-no-tr style={{ fontSize: 12, color: '#8B8B94' }}>{`→ ${dest}`}</span>
              <button type="button" onClick={onOpenFolder} style={{ marginLeft: 'auto', border: 'none', background: 'transparent', color: '#C4B5FD', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', padding: 0 }}>{`Ouvrir le dossier (${refCount})`}</button>
            </span>
            <textarea value={text} onChange={e => setText(e.target.value)} disabled={busy} rows={3}
              placeholder={'Liens Instagram (posts photo ou Reels), un par ligne'}
              style={{ ...FIELD, height: 'auto', minHeight: 70, padding: '8px 10px', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: '#7C7C86' }}>{links.length ? `${links.length} lien(s) reconnu(s)` : 'Tu peux aussi glisser des photos dans le dossier ouvert.'}</span>
              <span style={{ marginLeft: 'auto' }}><Btn theme={theme} tone="primary" label={busy ? 'Téléchargement…' : '📥 Ranger dans les références'} disabled={busy || !links.length} onClick={() => void importLinks()} /></span>
            </div>
            {rows.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {rows.map((r, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                    <span style={{ width: 16, textAlign: 'center' }}>{r.state === 'ok' ? '✅' : r.state === 'err' ? '⚠' : r.state === 'skip' ? '↷' : r.state === 'run' ? '⏳' : '·'}</span>
                    <span data-no-tr style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#A1A1AA' }}>{r.link}</span>
                    <span style={{ color: r.state === 'err' ? '#F87171' : '#8B8B94', whiteSpace: 'nowrap' }}>{r.state === 'run' ? 'en cours…' : r.state === 'wait' ? 'en attente' : r.msg}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
