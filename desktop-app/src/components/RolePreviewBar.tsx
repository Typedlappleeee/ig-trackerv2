// Bandeau de l'aperçu « Voir comme… » (lib/rolePreview.ts) : rôle affiché, changement de rôle, sortie.
import { createPortal } from 'react-dom'
import { PREVIEW_ROLES, previewUsable, type PreviewRole } from '@/lib/rolePreview'

export default function RolePreviewBar({ role, hasOrg, onChange, onExit }: { role: PreviewRole; hasOrg: boolean; onChange: (r: PreviewRole) => void; onExit: () => void }) {
  return createPortal(
    <div role="status" style={{
      position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(var(--sf-bottom, 0px) + 14px)', zIndex: 130,
      display: 'flex', alignItems: 'center', gap: 8, padding: '6px 6px 6px 12px', borderRadius: 99, maxWidth: 'calc(100vw - 24px)', boxSizing: 'border-box',
      background: '#1C1830', border: '1px solid rgba(167,139,250,0.55)', boxShadow: '0 14px 40px -10px rgba(0,0,0,0.85)',
    }}>
      <span title="Aperçu de l’interface comme ce rôle la voit. Les données et les droits de la base restent ceux de ton compte."
        style={{ fontSize: 12.5, fontWeight: 650, color: '#C4B5FD', whiteSpace: 'nowrap', cursor: 'help' }}>👁 Vu comme</span>
      <select value={role} onChange={e => onChange(e.target.value as PreviewRole)} aria-label="Rôle affiché"
        style={{ height: 30, minWidth: 0, maxWidth: 'min(250px, 38vw)', padding: '0 8px', borderRadius: 99, border: '1px solid rgba(255,255,255,0.12)', background: '#111113', color: '#EDEDEF', fontSize: 13, cursor: 'pointer' }}>
        {PREVIEW_ROLES.map(r => <option key={r.k} value={r.k} disabled={!previewUsable(r.k, hasOrg)}>{r.l}</option>)}
      </select>
      <button type="button" onClick={onExit}
        style={{ height: 30, padding: '0 12px', borderRadius: 99, border: 'none', background: '#A78BFA', color: '#0B0B0D', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>Quitter l’aperçu</button>
    </div>,
    document.body,
  )
}
