// Bouton « copier le lien du compte » (demande du propriétaire, 08/12/2026 : « un truc direct pour copier le lien du
// compte quand tu cliques sur un compte dans les stats ») : copie https://www.instagram.com/<compte>/ sans ouvrir la
// ligne / la carte sur laquelle il est posé (clic arrêté). Petit carré « ⧉ » par défaut, bouton avec texte si `label`.
import type { CSSProperties, MouseEvent } from 'react'
import { toast } from '@/lib/ui'

/** Lien du profil Instagram d'un compte (« @lina.rose » ou « lina.rose »). Pur. */
export const igProfileUrl = (name: string) => `https://www.instagram.com/${name.trim().replace(/^@/, '')}/`

export default function CopyIgLink({ name, label = false, style }: { name: string; label?: boolean; style?: CSSProperties }) {
  const copy = (e: MouseEvent) => {
    e.preventDefault(); e.stopPropagation()
    void navigator.clipboard.writeText(igProfileUrl(name)).then(() => toast('Lien du compte copié', 'ok'), () => toast('Copie impossible', 'bad'))
  }
  const base: CSSProperties = label
    ? { height: 30, padding: '0 11px', display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)', background: '#141416', color: '#EDEDEF', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }
    : { width: 22, height: 22, flexShrink: 0, display: 'inline-grid', placeItems: 'center', padding: 0, borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)', color: '#A1A1AA', cursor: 'pointer' }
  return (
    <button type="button" onClick={copy} title="Copier le lien du compte" aria-label="Copier le lien du compte" style={{ ...base, ...style }}>
      <svg width={label ? 13 : 12} height={label ? 13 : 12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" />
      </svg>
      {label && 'Copier le lien'}
    </button>
  )
}
