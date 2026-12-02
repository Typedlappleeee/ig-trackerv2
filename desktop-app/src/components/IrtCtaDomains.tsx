// Domaines des liens CTA, enregistrés UNE fois pour l'espace (demande du propriétaire, 02/12/2026 : « c'est chiant de
// remettre à chaque fois les noms de domaine ») : un domaine par marché (France, USA, Allemagne) + un domaine par
// défaut pour un marché sans domaine. Chaque compte prend le domaine de SON marché (`domainFor`, irtLinks.ts).
// La saisie est gardée ici (champ par champ) et envoyée quand on quitte le champ.
import { useState } from 'react'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import { cleanDomain, type CtaDomain } from '@/lib/irtLinks'
import { toast } from '@/lib/ui'

type Field = 'all' | Market
export default function IrtCtaDomains({ cta, onSave, inputStyle }: {
  cta: CtaDomain
  onSave: (next: { domain: string; domains: Partial<Record<Market, string>> }) => void
  inputStyle: React.CSSProperties
}) {
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({})
  const saved = (f: Field) => f === 'all' ? cta.domain : cta.domains?.[f] ?? ''
  const commit = (f: Field) => {
    const raw = draft[f]
    if (raw == null) return
    setDraft(d => { const n = { ...d }; delete n[f]; return n })
    const d = cleanDomain(raw)
    if (raw.trim() && !d) { toast('Domaine non reconnu : écris-le comme « mon-lien.com ».', 'bad'); return }
    if (d === saved(f)) return
    const domains = { ...(cta.domains ?? {}) }
    if (f !== 'all') { if (d) domains[f] = d; else delete domains[f] }
    onSave({ domain: f === 'all' ? d : cta.domain, domains })
  }
  const fields: { f: Field; label: string }[] = [...MARKETS.map(m => ({ f: m.k as Field, label: m.label })), { f: 'all', label: 'Autres marchés' }]
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 12 }}>
      {fields.map(({ f, label }) => (
        <label key={f} style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 170px', minWidth: 150, maxWidth: 260 }}>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: '#A1A1AA' }}>{label}</span>
          <input value={draft[f] ?? saved(f)} onChange={e => setDraft(d => ({ ...d, [f]: e.target.value }))} onBlur={() => commit(f)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            placeholder={f !== 'all' && cta.domain ? cta.domain : 'mon-lien.com'} data-no-tr
            style={{ ...inputStyle, width: '100%', height: 32, borderColor: saved(f) ? 'rgba(233,196,106,0.45)' : inputStyle.borderColor }} />
        </label>
      ))}
    </div>
  )
}
