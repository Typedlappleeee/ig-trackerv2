// Pastilles « lien en bio » et page GetMySocial d'un compte (demande du propriétaire, 12/12/2026 : « une mention lien
// en bio ou bridge doit se montrer sur les comptes où y a ça ») : « 🔗 en bio » quand le lien CTA du compte est dans sa
// bio Instagram (lu avec ses stats), « 🔗 autre lien » quand la bio a un autre lien, « 🌉 Bridge » quand la page
// GetMySocial du lien est en mode Bridge, « ⚠ page absente » / « ⏸ page en pause » quand le lien ne mène à rien.
// Rien n'est affiché pour ce qui n'a pas encore été lu (stats sans les liens, pas de clé GetMySocial).
import { bioShown } from '@/lib/irtBioLink'
import type { GmsInfo } from '@/lib/gmsLinks'

const chip = (color: string, label: string, title: string, key: string) => (
  <span key={key} title={title} style={{ display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 7px', borderRadius: 99, fontSize: 10.5, fontWeight: 650, color, background: `${color}1A`, border: `1px solid ${color}40`, whiteSpace: 'nowrap', flex: 'none' }}>{label}</span>
)

type Mark = { link: string; at: number } | null | undefined
export default function BioLinkBadge({ bio, statAt, mark, cta, gms }: { bio?: string[] | null; statAt?: string | number | null; mark?: Mark; cta?: string | null; gms?: GmsInfo | null }) {
  const st = bioShown(bio, statAt, mark, cta)
  const out = []
  if (st === 'cta') out.push(chip('#4ADE80', '🔗 en bio', `Le lien CTA du compte est dans sa bio Instagram (${cta})`, 'b'))
  else if (st === 'other') out.push(chip('#FBBF24', '🔗 autre lien', `La bio a un autre lien que le lien CTA : ${(bio ?? []).join(', ')}`, 'b'))
  if (gms === null) out.push(chip('#F87171', '⚠ page absente', `Aucune page GetMySocial à l’adresse ${cta ?? ''} : le lien ne mène à rien`, 'g'))
  else if (gms && !gms.active) out.push(chip('#FBBF24', '⏸ page en pause', 'La page GetMySocial du lien est en pause', 'g'))
  else if (gms?.mode === 'bridge') out.push(chip('#A78BFA', '🌉 Bridge', 'Page GetMySocial du lien en mode Bridge (écran « Continue » avant la page dans Instagram)', 'g'))
  return out.length ? <>{out}</> : null
}

/** Ligne de la fiche d'un compte : état du lien en bio et de sa page, en clair (même quand rien n'est lu). */
export function bioLinkText(bio: string[] | null | undefined, statAt: string | number | null | undefined, mark: Mark, cta: string | null | undefined, gms: GmsInfo | null | undefined): { bio: string; page: string } {
  const st = bioShown(bio, statAt, mark, cta)
  return {
    bio: st === 'cta' ? (mark && (!Array.isArray(bio) || mark.at > (typeof statAt === 'number' ? statAt : Date.parse(String(statAt ?? '')) || 0)) ? '✓ mis en bio par ScaleFlow' : '✓ dans la bio Instagram') : st === 'other' ? `autre lien en bio (${(bio ?? []).join(', ')})` : st === 'none' ? 'aucun lien en bio' : 'pas encore lu (à la prochaine lecture des stats)',
    page: gms === undefined ? 'pas vérifiée' : gms === null ? '⚠ aucune page GetMySocial à cette adresse' : !gms.active ? '⏸ page en pause' : gms.mode === 'bridge' ? '🌉 active, mode Bridge' : `active (${gms.mode || gms.type})`,
  }
}
