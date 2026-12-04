// « Relancer en Trial » : un Reel qui marche (vue Reels du Suivi des comptes) → copies spoofées dans un dossier de la
// Banque, puis le Posting Reels s'ouvre sur ce dossier, option « Reel d'essai (Trial) » cochée et comptes professionnels
// cochés. Rien n'est publié ici : l'utilisateur relit et lance (sur ce PC ou sur le serveur). Logique : lib/irtTrialPrep.ts.
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { prepareTrialFolder, TRIAL_MAX } from '@/lib/irtTrialPrep'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import { toast } from '@/lib/ui'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.09)', GOLD = '#E9C46A'
const FIELD: CSSProperties = { height: 34, padding: '0 10px', borderRadius: 9, border: `1px solid ${EDGE}`, background: '#161618', color: INK, fontSize: 13 }
const short = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')} M` : n >= 1e3 ? `${Math.round(n / 1e3)} k` : String(n)

export interface TrialReel { code: string; username: string; device: string; views: number; market: Market | null }
export interface TrialAccount { name: string; device: string; phone: string; market?: Market | null; pro?: boolean | null }
type Who = 'market' | 'all' | 'origin'

export default function IrtTrialRelaunch({ scope, reel, accounts, onClose, onReady }: {
  scope: { orgId: string | null; userId: string }; reel: TrialReel; accounts: TrialAccount[]
  onClose: () => void
  /** copies prêtes : dossier de la Banque, comptes à cocher, Reels d'essai par compte */
  onReady: (folder: string, accs: { device: string; name: string }[], perAccount: number) => void
}) {
  const pros = useMemo(() => accounts.filter(a => a.pro === true), [accounts])
  const sameMarket = useMemo(() => reel.market ? pros.filter(a => a.market === reel.market) : [], [pros, reel.market])
  const origin = useMemo(() => accounts.filter(a => a.device === reel.device && a.name.slice(1).toLowerCase() === reel.username.toLowerCase()), [accounts, reel])
  const [who, setWho] = useState<Who>(() => sameMarket.length ? 'market' : 'all')
  const [per, setPer] = useState(1)
  const [busy, setBusy] = useState(false)
  const [lines, setLines] = useState<string[]>([])
  const stop = useRef(false)
  const targets = who === 'market' ? sameMarket : who === 'origin' ? origin : pros
  const posts = targets.length * per, copies = Math.min(TRIAL_MAX, posts)
  const mLabel = reel.market ? MARKETS.find(m => m.k === reel.market)?.label ?? reel.market : null

  const run = async () => {
    if (busy || !copies) return
    setBusy(true); setLines([]); stop.current = false
    try {
      const r = await prepareTrialFolder(scope, reel.code, copies, reel.market, m => setLines(l => [...l.slice(-40), m]), () => stop.current)
      const n = Math.floor(r.ready / per)
      if (!n) { setLines(l => [...l, '⚠ Aucune copie prête : rien n’est ouvert.']); return }
      if (n < targets.length) toast(`${r.ready} copie(s) prête(s) : ${n} compte(s) cochés sur ${targets.length}`, 'bad')
      onReady(r.folder, targets.slice(0, n).map(a => ({ device: a.device, name: a.name })), per)
    } catch (e) {
      setLines(l => [...l, `❌ ${e instanceof Error ? e.message : String(e)}`])
    } finally { setBusy(false) }
  }

  return createPortal(
    <div className="sf-modal-wrap" onClick={() => { if (!busy) onClose() }} style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(0,0,0,0.6)' }}>
      <div className="sf-modal" onClick={e => e.stopPropagation()} style={{ width: 'min(520px, 100%)', maxHeight: '88vh', overflowY: 'auto', borderRadius: 16, border: `1px solid ${EDGE}`, background: '#0E0E10', padding: 18, boxShadow: '0 30px 80px -30px rgba(0,0,0,.9)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: INK }}>🧪 Relancer ce Reel en Reels d’essai</div>
            <div style={{ marginTop: 3, fontSize: 12.5, color: MUTED }}><span data-no-tr>@{reel.username}</span>{` · ${short(reel.views)} vues`}{mLabel ? ` · ${mLabel}` : ''}</div>
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Fermer" style={{ ...FIELD, width: 34, padding: 0, cursor: busy ? 'not-allowed' : 'pointer', color: MUTED }}>✕</button>
        </div>

        <p style={{ margin: '12px 0 14px', fontSize: 12.5, lineHeight: 1.55, color: MUTED }}>
          ScaleFlow reprend la vidéo de ce Reel, en fait une copie spoofée différente pour chaque publication, puis ouvre le Posting avec l’option « Reel d’essai (Trial) » cochée. Rien n’est publié tant que tu n’as pas lancé.
        </p>

        <div className="sf-m-grid2" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 130px', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: DIM }}>Sur quels comptes ?
            <select value={who} disabled={busy} onChange={e => setWho(e.target.value as Who)} style={{ ...FIELD, cursor: 'pointer' }}>
              {reel.market && <option value="market">{`Comptes professionnels du même marché (${sameMarket.length})`}</option>}
              <option value="all">{`Tous les comptes professionnels (${pros.length})`}</option>
              <option value="origin">{`Le compte d’origine seulement (${origin.length})`}</option>
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: DIM }}>Trials par compte
            <input type="number" min={1} max={5} value={per} disabled={busy} onChange={e => setPer(Math.max(1, Math.min(5, Number(e.target.value) || 1)))} style={FIELD} />
          </label>
        </div>

        <div style={{ marginTop: 10, fontSize: 12, lineHeight: 1.5, color: DIM }}>
          {who !== 'origin' && !pros.length
            ? <span style={{ color: '#FCD34D' }}>Aucun compte professionnel connu pour l’instant : le Reel d’essai n’existe que sur un compte professionnel. Passe des comptes en professionnel (Setup compte › « Compte professionnel »), ou attends la lecture du statut Instagram.</span>
            : who === 'origin' && origin[0]?.pro !== true && origin.length > 0
              ? <span style={{ color: '#FCD34D' }}>Ce compte n’est pas marqué professionnel : sans compte professionnel, ScaleFlow ne publiera rien (jamais un Reel normal à la place).</span>
              : posts > TRIAL_MAX
                ? <span style={{ color: '#FCD34D' }}>{`Plafond de ${TRIAL_MAX} copies par préparation : seuls les ${Math.floor(TRIAL_MAX / per)} premiers comptes seront cochés.`}</span>
                : 'Seuls les comptes marqués « PRO » sont proposés. L’option Trial est encore en bêta : commence par quelques comptes.'}
        </div>

        {lines.length > 0 && <div data-no-tr style={{ marginTop: 12, maxHeight: 150, overflowY: 'auto', padding: '9px 11px', borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0A0A0B', fontSize: 12, lineHeight: 1.6, color: '#C8C8CE', whiteSpace: 'pre-wrap' }}>{lines.join('\n')}</div>}

        <div style={{ marginTop: 14, display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {busy
            ? <button onClick={() => { stop.current = true }} style={{ ...FIELD, cursor: 'pointer', color: MUTED }}>Arrêter</button>
            : <button onClick={onClose} style={{ ...FIELD, cursor: 'pointer', color: MUTED }}>Annuler</button>}
          <button onClick={() => void run()} disabled={busy || !copies} style={{ ...FIELD, cursor: busy || !copies ? 'not-allowed' : 'pointer', fontWeight: 700, color: '#0A0A0B', background: GOLD, border: 'none', opacity: busy || !copies ? 0.5 : 1 }}>
            {busy ? 'Préparation…' : `Préparer ${copies} copie(s) et ouvrir le Posting`}
          </button>
        </div>
      </div>
    </div>, document.body)
}
