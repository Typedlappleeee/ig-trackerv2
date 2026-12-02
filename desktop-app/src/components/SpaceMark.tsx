// Marque d'un espace (barre des espaces, en-tête du menu, accueil) : le logo ScaleFlow, les vrais logos de GeeLark et
// d'iRemoTech (demande du propriétaire, 02/12/2026), et pour Blowsome / ScaleFlow Cloud une simple initiale — pas de
// pictogramme tant que leur logo n'est pas fourni. Les logos sont dans public/brands/.
import { INFRAS, type InfraKey } from '@/lib/theme'

const BRAND = (f: string) => `${import.meta.env.BASE_URL}brands/${f}`

export default function SpaceMark({ k, size = 40, on = false }: { k: InfraKey; size?: number; on?: boolean }) {
  const o = INFRAS[k], r = Math.round(size * 0.3)
  const ring = on ? `0 0 0 2px #070708, 0 0 0 3.5px rgba(${o.tone},0.85)` : 'none'
  const base = { width: size, height: size, borderRadius: r, flexShrink: 0, boxSizing: 'border-box' as const, transition: 'box-shadow .2s ease, opacity .2s ease', boxShadow: ring }
  if (k === 'scaleflow') {
    return (
      <span style={{ ...base, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: size * 0.125, background: 'linear-gradient(135deg,#8B7CF6,#6D5AE6)', boxShadow: on ? `${ring}, 0 10px 24px -8px rgba(124,98,232,0.9)` : '0 6px 16px -8px rgba(124,98,232,0.7)' }}>
        <span style={{ width: size * 0.43, height: Math.max(2, size * 0.085), borderRadius: 99, background: '#fff', transform: 'skewX(-14deg)' }} />
        <span style={{ width: size * 0.43, height: Math.max(2, size * 0.085), borderRadius: 99, background: '#fff', transform: 'skewX(14deg)' }} />
      </span>
    )
  }
  if (k === 'veille') {
    return (
      <span style={{ ...base, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', background: 'linear-gradient(135deg,#8B5CF6,#EC4899)', opacity: on ? 1 : 0.85 }}>
        <svg viewBox="0 0 24 24" width={size * 0.5} height={size * 0.5} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12h4l3-9 6 18 3-9h4" /></svg>
      </span>
    )
  }
  if (k === 'geelark') return <img src={BRAND('geelark.webp')} alt="" draggable={false} style={{ ...base, display: 'block', objectFit: 'cover', opacity: on ? 1 : 0.82 }} />
  if (k === 'iremotech') {
    return (
      <span style={{ ...base, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff', opacity: on ? 1 : 0.86, overflow: 'hidden' }}>
        <img src={BRAND('iremotech.svg')} alt="" draggable={false} style={{ width: '104%', height: '104%', objectFit: 'contain' }} />
      </span>
    )
  }
  // Blowsome, ScaleFlow Cloud : initiale à la couleur de l'espace (logo à venir)
  return (
    <span data-no-tr style={{ ...base, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.round(size * 0.42), fontWeight: 800, letterSpacing: '-0.03em', color: on ? o.color : '#A1A1AA', background: on ? `rgba(${o.tone},0.16)` : 'rgba(255,255,255,0.04)', border: `1px solid ${on ? `rgba(${o.tone},0.5)` : 'rgba(255,255,255,0.08)'}` }}>
      {o.short.charAt(0)}
    </span>
  )
}
