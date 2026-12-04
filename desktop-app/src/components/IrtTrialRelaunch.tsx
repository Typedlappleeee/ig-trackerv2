// « Reposter en Trial » : bouton d'un Reel de la vue Reels (Suivi des comptes). Demande du propriétaire (04/12/2026) :
// « ça affiche le compte et un bouton "reposter ce reels en trials", ça reposte sur le compte en trials, et pouvoir
// choisir le nombre de trials ». Une petite fenêtre : le compte du Reel (par défaut), le nombre de trials, où lancer ;
// le bouton prépare les copies spoofées (lib/irtTrialPrep.ts) puis LANCE le posting en Reel d'essai. Sans compte
// professionnel, ScaleFlow ne publie rien (jamais un Reel normal à la place).
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { prepareTrialFolder, TRIAL_MAX } from '@/lib/irtTrialPrep'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import { toast } from '@/lib/ui'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.09)', GOLD = '#E9C46A', WARN = '#FCD34D'
const FIELD: CSSProperties = { height: 34, padding: '0 10px', borderRadius: 9, border: `1px solid ${EDGE}`, background: '#161618', color: INK, fontSize: 13 }
const short = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')} M` : n >= 1e3 ? `${Math.round(n / 1e3)} k` : String(n)
export const TRIALS_PER_ACCOUNT_MAX = 10

export interface TrialReel { code: string; username: string; device: string; views: number; market: Market | null }
export interface TrialAccount { name: string; device: string; phone: string; market?: Market | null; pro?: boolean | null }
type Who = 'origin' | 'market' | 'all'

export default function IrtTrialRelaunch({ scope, reel, accounts, onClose, onReady, canServer, defaultWhere, captionHint }: {
  scope: { orgId: string | null; userId: string }; reel: TrialReel; accounts: TrialAccount[]
  onClose: () => void
  /** copies prêtes → le posting part : dossier de la Banque, comptes, trials par compte, où le lancer */
  onReady: (folder: string, accs: { device: string; name: string }[], perAccount: number, where: 'pc' | 'server', proFirst: boolean) => void
  canServer: boolean; defaultWhere: 'pc' | 'server'
  /** description des posts, telle que réglée dans le Posting (rappel affiché) */
  captionHint: string
}) {
  const origin = useMemo(() => accounts.filter(a => a.device === reel.device && a.name.slice(1).toLowerCase() === reel.username.toLowerCase()), [accounts, reel])
  const pros = useMemo(() => accounts.filter(a => a.pro === true), [accounts])
  const sameMarket = useMemo(() => reel.market ? pros.filter(a => a.market === reel.market) : [], [pros, reel.market])
  const [who, setWho] = useState<Who>('origin')
  const [per, setPer] = useState(() => { try { return Math.max(1, Math.min(TRIALS_PER_ACCOUNT_MAX, Number(localStorage.getItem('sf-irt-trial-n')) || 3)) } catch { return 3 } })
  const [where, setWhere] = useState<'pc' | 'server'>(canServer ? defaultWhere : 'pc')
  const [proFirst, setProFirst] = useState(true)   // passer d'abord le compte en professionnel s'il ne l'est pas
  const [busy, setBusy] = useState(false)
  const [lines, setLines] = useState<string[]>([])
  const stop = useRef(false)
  const targets = who === 'market' ? sameMarket : who === 'all' ? pros : origin
  const posts = targets.length * per, copies = Math.min(TRIAL_MAX, posts)
  const mLabel = reel.market ? MARKETS.find(m => m.k === reel.market)?.label ?? reel.market : null
  const notPro = who === 'origin' && origin[0]?.pro === false     // statut lu : compte personnel → rien ne serait publié
  const unknownPro = who === 'origin' && origin.length > 0 && origin[0].pro == null
  const blocked = !copies || (notPro && !proFirst)

  const run = async () => {
    if (busy || blocked) return
    setBusy(true); setLines([]); stop.current = false
    try { localStorage.setItem('sf-irt-trial-n', String(per)) } catch { /* noop */ }
    try {
      const r = await prepareTrialFolder(scope, reel.code, copies, reel.market, m => setLines(l => [...l.slice(-40), m]), () => stop.current)
      if (stop.current) { setLines(l => [...l, '⏹ Arrêté : rien n’est lancé.']); return }
      const n = Math.floor(r.ready / per)
      if (!n) { setLines(l => [...l, '⚠ Pas assez de copies prêtes : rien n’est lancé.']); return }
      if (n < targets.length) toast(`${r.ready} copie(s) prête(s) : ${n} compte(s) lancé(s) sur ${targets.length}`, 'bad')
      onReady(r.folder, targets.slice(0, n).map(a => ({ device: a.device, name: a.name })), per, where, proFirst)
    } catch (e) {
      setLines(l => [...l, `❌ ${e instanceof Error ? e.message : String(e)}`])
    } finally { setBusy(false) }
  }

  const note = who === 'origin' && !origin.length ? <span style={{ color: WARN }}>Ce compte n’est plus dans la liste des comptes de ScaleFlow : choisis d’autres comptes.</span>
    : (notPro || unknownPro) && proFirst ? <span>Ce compte sera d’abord passé en compte professionnel s’il ne l’est pas, puis le Reel sera reposté.</span>
    : notPro ? <span style={{ color: WARN }}>Ce compte n’est pas professionnel : le Reel d’essai n’existe que sur un compte professionnel. Coche la case ci-dessus pour le passer en professionnel avant.</span>
    : unknownPro ? <span style={{ color: WARN }}>On ne sait pas encore si ce compte est professionnel (statut pas lu). S’il ne l’est pas, ScaleFlow ne publiera rien — jamais un Reel normal à la place.</span>
    : who !== 'origin' && !targets.length ? <span style={{ color: WARN }}>Aucun compte professionnel connu pour l’instant dans ce choix.</span>
    : posts > TRIAL_MAX ? <span style={{ color: WARN }}>{`Plafond de ${TRIAL_MAX} copies par lancement : seuls les ${Math.floor(TRIAL_MAX / per)} premiers comptes seront lancés.`}</span>
    : null

  return createPortal(
    <div className="sf-modal-wrap" onClick={() => { if (!busy) onClose() }} style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(0,0,0,0.6)' }}>
      <div className="sf-modal" onClick={e => e.stopPropagation()} style={{ width: 'min(480px, 100%)', maxHeight: '88vh', overflowY: 'auto', borderRadius: 16, border: `1px solid ${EDGE}`, background: '#0E0E10', boxShadow: '0 30px 80px -30px rgba(0,0,0,.9)' }}>
       {/* marge intérieure dans un bloc à part : sur téléphone la fenêtre devient une feuille du bas (`.sf-modal`) */}
       <div style={{ padding: '18px 18px calc(18px + env(safe-area-inset-bottom))' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: INK }}>🧪 Reposter ce Reel en Trial</div>
            <div style={{ marginTop: 3, fontSize: 12.5, color: MUTED }}><span data-no-tr>@{reel.username}</span>{` · ${short(reel.views)} vues`}{mLabel ? ` · ${mLabel}` : ''}</div>
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Fermer" style={{ ...FIELD, width: 34, padding: 0, cursor: busy ? 'not-allowed' : 'pointer', color: MUTED }}>✕</button>
        </div>

        <div className="sf-m-grid2" style={{ marginTop: 14, display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr)', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: DIM }}>Nombre de trials
            <input type="number" min={1} max={TRIALS_PER_ACCOUNT_MAX} value={per} disabled={busy} onChange={e => setPer(Math.max(1, Math.min(TRIALS_PER_ACCOUNT_MAX, Number(e.target.value) || 1)))} style={{ ...FIELD, fontSize: 15, fontWeight: 700 }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: DIM }}>Sur quel compte ?
            <select value={who} disabled={busy} onChange={e => setWho(e.target.value as Who)} style={{ ...FIELD, cursor: 'pointer' }}>
              <option value="origin" data-no-tr>{`@${reel.username}`}</option>
              {reel.market && <option value="market">{`Tous les comptes pros du même marché (${sameMarket.length})`}</option>}
              <option value="all">{`Tous les comptes pros (${pros.length})`}</option>
            </select>
          </label>
        </div>
        {canServer && <label style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: DIM }}>Où lancer ?
          <select value={where} disabled={busy} onChange={e => setWhere(e.target.value as 'pc' | 'server')} style={{ ...FIELD, cursor: 'pointer' }}>
            <option value="pc">Sur ce PC, maintenant (ScaleFlow doit rester ouvert)</option>
            <option value="server">Sur le serveur, maintenant (PC éteint possible)</option>
          </select>
        </label>}

        <label style={{ marginTop: 11, display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: INK, cursor: busy ? 'not-allowed' : 'pointer' }}>
          <input type="checkbox" checked={proFirst} disabled={busy} onChange={e => setProFirst(e.target.checked)} />💼 Passer le compte en pro avant, s’il ne l’est pas
        </label>

        <div style={{ marginTop: 9, fontSize: 12, lineHeight: 1.55, color: DIM }}>
          {who === 'origin' ? `Le Reel est reposté ${per} fois sur ce compte en Reel d’essai, avec une copie différente à chaque fois.` : `Chaque compte reposte le Reel ${per} fois en Reel d’essai, avec une copie différente à chaque fois.`}
          {' '}<span>Description des posts, comme réglée dans le Posting :</span>{' '}<span data-no-tr>{captionHint}</span>.
        </div>
        {note && <div style={{ marginTop: 8, fontSize: 12, lineHeight: 1.5 }}>{note}</div>}

        {lines.length > 0 && <div data-no-tr style={{ marginTop: 12, maxHeight: 150, overflowY: 'auto', padding: '9px 11px', borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0A0A0B', fontSize: 12, lineHeight: 1.6, color: '#C8C8CE', whiteSpace: 'pre-wrap' }}>{lines.join('\n')}</div>}

        <div style={{ marginTop: 14, display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {busy
            ? <button onClick={() => { stop.current = true }} style={{ ...FIELD, cursor: 'pointer', color: MUTED }}>Arrêter</button>
            : <button onClick={onClose} style={{ ...FIELD, cursor: 'pointer', color: MUTED }}>Annuler</button>}
          <button onClick={() => void run()} disabled={busy || blocked} style={{ ...FIELD, cursor: busy || blocked ? 'not-allowed' : 'pointer', fontWeight: 700, color: '#0A0A0B', background: GOLD, border: 'none', opacity: busy || blocked ? 0.5 : 1 }}>
            {busy ? 'Préparation des copies…' : who === 'origin' ? `Reposter ${per} fois en Trial` : `Reposter en Trial sur ${Math.min(targets.length, Math.floor(TRIAL_MAX / per))} compte(s)`}
          </button>
        </div>
       </div>
      </div>
    </div>, document.body)
}
