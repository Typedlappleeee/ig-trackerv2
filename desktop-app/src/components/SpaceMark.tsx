// Marque d'un espace (barre des espaces, en-tête du menu, accueil) : le logo ScaleFlow, les vrais logos de GeeLark,
// d'iRemoTech et de Blowsome (la rose, fournie par le propriétaire le 02/12/2026). Veille et ScaleFlow Cloud sont de la
// FAMILLE ScaleFlow (« faut qu'il y ait un rapport avec ScaleFlow ») : les deux barres du logo dans un œil (Veille) ou
// dans un téléphone (Cloud). Les logos sont dans public/brands/.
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
  // Veille : l'œil dont la pupille est le logo ScaleFlow (dessiné avec Higgsfield à partir du logo, 02/12/2026)
  if (k === 'veille') return <img src={BRAND('veille.webp')} alt="" draggable={false} style={{ ...base, display: 'block', objectFit: 'cover', opacity: on ? 1 : 0.86, boxShadow: on ? `${ring}, 0 10px 24px -8px rgba(236,72,153,0.8)` : 'none' }} />
  if (k === 'geelark') return <img src={BRAND('geelark.webp')} alt="" draggable={false} style={{ ...base, display: 'block', objectFit: 'cover', opacity: on ? 1 : 0.82 }} />
  if (k === 'iremotech') {
    return (
      <span style={{ ...base, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff', opacity: on ? 1 : 0.86, overflow: 'hidden' }}>
        <img src={BRAND('iremotech.svg')} alt="" draggable={false} style={{ width: '104%', height: '104%', objectFit: 'contain' }} />
      </span>
    )
  }
  if (k === 'blowsome') {
    return (
      <span style={{ ...base, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff', opacity: on ? 1 : 0.86, overflow: 'hidden' }}>
        <img src={BRAND('blowsome.webp')} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </span>
    )
  }
  // ScaleFlow Cloud : les deux barres du logo ScaleFlow à l'écran d'un téléphone, aux couleurs du Cloud
  return (
    <span style={{ ...base, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg,#7C6CF0 0%,#22B8E0 70%,#22D3EE 100%)', opacity: on ? 1 : 0.85, boxShadow: on ? `${ring}, 0 10px 24px -8px rgba(34,184,224,0.85)` : 'none' }}>
      <svg viewBox="0 0 40 40" width={size} height={size} fill="none" aria-hidden>
        <rect x="11.6" y="5.6" width="16.8" height="28.8" rx="4.6" fill="rgba(7,7,8,0.22)" stroke="#fff" strokeWidth="2.1" />
        <path d="M18 9.4h4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
        <path d="M16.3 18.6h8.2" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" transform="skewX(-14) translate(4.6 0)" />
        <path d="M16.3 23.6h8.2" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" transform="skewX(14) translate(-5.9 0)" />
      </svg>
    </span>
  )
}
