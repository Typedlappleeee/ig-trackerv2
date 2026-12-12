// Domaines des liens CTA, enregistrés UNE fois pour l'espace (demande du propriétaire, 02/12/2026 : « c'est chiant de
// remettre à chaque fois les noms de domaine ») : un domaine par marché (France, USA, Allemagne), un domaine pour les
// autres marchés, un domaine par GROUPE d'iPhones (une modèle — 11/12/2026 : « les liens sont par groupe ») et un domaine
// par iPHONE (« ou par tel, je le mets, ça l'assigne direct aux tels ») : on coche des iPhones, on écrit le domaine dans
// « iPhones cochés », il leur est assigné et gardé. Ordre : iPhone → groupe → marché → autres (`domainFor`, irtLinks.ts).
// La saisie est gardée ici, champ par champ, et envoyée quand on quitte le champ.
import { useState } from 'react'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import { cleanDomain, commonPhoneDomain, withPhoneDomain, type CtaDomain } from '@/lib/irtLinks'
import { toast } from '@/lib/ui'

type Field = 'all' | 'phones' | Market | `g:${string}`
type Next = Pick<CtaDomain, 'domain' | 'domains' | 'phones' | 'groups'>
export default function IrtCtaDomains({ cta, checked, groups, onSave, inputStyle }: {
  cta: CtaDomain
  /** groupes d'iPhones de l'espace (une modèle par groupe) : un champ chacun */
  groups: string[]
  /** iPhones cochés à l'étape 1 : le champ « iPhones cochés » leur assigne un domaine */
  checked: string[]
  onSave: (next: Next) => void
  inputStyle: React.CSSProperties
}) {
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({})
  const common = commonPhoneDomain(cta, checked)          // null = les iPhones cochés n'ont pas tous le même
  const isGroup = (f: Field): f is `g:${string}` => f.startsWith('g:')
  const saved = (f: Field) => f === 'all' ? cta.domain : f === 'phones' ? common ?? '' : isGroup(f) ? cta.groups?.[f.slice(2)] ?? '' : cta.domains?.[f as Market] ?? ''
  const commit = (f: Field) => {
    const raw = draft[f]
    if (raw == null) return
    setDraft(d => { const n = { ...d }; delete n[f]; return n })
    const d = cleanDomain(raw)
    if (raw.trim() && !d) { toast('Domaine non reconnu : écris-le comme « mon-lien.com ».', 'bad'); return }
    if (d === saved(f) && !(f === 'phones' && common == null)) return
    const domains = { ...(cta.domains ?? {}) }, grp = { ...(cta.groups ?? {}) }
    if (isGroup(f)) { if (d) grp[f.slice(2)] = d; else delete grp[f.slice(2)] }
    else if (f !== 'all' && f !== 'phones') { if (d) domains[f] = d; else delete domains[f] }
    onSave({ domain: f === 'all' ? d : cta.domain, domains, groups: grp, phones: f === 'phones' ? withPhoneDomain(cta.phones, checked, d) : cta.phones ?? {} })
  }
  const fields: { f: Field; label: string; hold: string }[] = [
    ...groups.map(g => ({ f: `g:${g}` as Field, label: `📁 ${g}`, hold: 'selon le marché' })),
    ...MARKETS.map(m => ({ f: m.k as Field, label: m.label, hold: cta.domain || 'mon-lien.com' })),
    { f: 'all', label: 'Autres marchés', hold: 'mon-lien.com' },
    ...(checked.length ? [{ f: 'phones' as Field, label: `iPhones cochés (${checked.length})`, hold: common == null ? 'pas le même pour tous' : 'selon leur marché' }] : []),
  ]
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 12 }}>
      {fields.map(({ f, label, hold }) => (
        <label key={f} style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 160px', minWidth: 140, maxWidth: 250 }}>
          <span data-no-tr={isGroup(f) || undefined} style={{ fontSize: 11.5, fontWeight: 600, color: f === 'phones' ? '#E9C46A' : '#A1A1AA', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
          <input value={draft[f] ?? saved(f)} onChange={e => setDraft(d => ({ ...d, [f]: e.target.value }))} onBlur={() => commit(f)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            placeholder={hold} title={f === 'phones' ? 'Écris un domaine : il est assigné à tous les iPhones cochés et gardé pour l’équipe. Il passe avant le domaine de leur groupe et de leur marché. Vide = ils reprennent le domaine de leur groupe ou de leur marché.' : isGroup(f) ? 'Domaine des iPhones de ce groupe : il passe avant celui de leur marché. Vide = ils prennent le domaine de leur marché.' : undefined}
            style={{ ...inputStyle, width: '100%', height: 32, borderColor: saved(f) ? 'rgba(233,196,106,0.45)' : inputStyle.borderColor }} />
        </label>
      ))}
    </div>
  )
}
