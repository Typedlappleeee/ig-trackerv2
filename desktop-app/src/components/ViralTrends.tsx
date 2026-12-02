// Veille de contenu › Tendances : ce qui marche chez les comptes suivis, d'après les Reels déjà relevés.
// `InsightCards` = les 3 chiffres clés (aussi sur « À la une ») ; `ViralTrends` = la page complète (créneaux jour × heure,
// durées, hashtags). Calculs : lib/viralInsights.ts (purs, testés). Aucune requête.
import { useMemo, type ReactNode } from 'react'
import { DAYS, DAYS_LONG, SLOTS, slotGrid, durationBuckets, topHashtags, hitRate, type InsightReel } from '@/lib/viralInsights'
import { compact } from '@/lib/data'

const V = '#A78BFA', GRAD = 'linear-gradient(135deg,#8B5CF6,#EC4899)'
const CARD: React.CSSProperties = { borderRadius: 20, background: '#0F0F11', border: '1px solid rgba(255,255,255,0.07)', padding: 18, minWidth: 0 }
const x = (s: number) => `×${s >= 10 ? Math.round(s) : s.toFixed(1).replace('.', ',')}`

function Head({ kicker, title, sub }: { kicker: string; title: ReactNode; sub?: ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <span style={{ display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: V }}>● {kicker}</span>
      <span style={{ display: 'block', marginTop: 6, fontSize: 19, fontWeight: 850, letterSpacing: '-0.035em', color: '#F4F4F5' }}>{title}</span>
      {sub && <span style={{ display: 'block', marginTop: 5, fontSize: 12.5, lineHeight: 1.5, color: '#8B8B94' }}>{sub}</span>}
    </div>
  )
}

/** Les 3 chiffres clés : meilleur créneau, durée qui marche, part des Reels qui explosent. */
export function InsightCards({ reels, onMore }: { reels: InsightReel[]; onMore?: () => void }) {
  const g = useMemo(() => slotGrid(reels), [reels])
  const d = useMemo(() => durationBuckets(reels), [reels])
  const h = useMemo(() => hitRate(reels), [reels])
  const card = (kicker: string, big: ReactNode, sub: ReactNode, glow: string) => (
    <div style={{ ...CARD, position: 'relative', overflow: 'hidden', isolation: 'isolate', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span aria-hidden style={{ position: 'absolute', zIndex: -1, right: -60, top: -80, width: 220, height: 220, borderRadius: 999, background: `radial-gradient(circle, ${glow}, transparent 65%)`, pointerEvents: 'none' }} />
      <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.09em', textTransform: 'uppercase', color: '#8B8B94' }}>{kicker}</span>
      <span style={{ fontSize: 26, fontWeight: 900, letterSpacing: '-0.045em', lineHeight: 1.05, color: '#F4F4F5' }}>{big}</span>
      <span style={{ fontSize: 12.5, lineHeight: 1.5, color: '#A1A1AA' }}>{sub}</span>
    </div>
  )
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 14 }}>
      {card('Meilleur créneau',
        g.best ? <>{DAYS_LONG[g.best.day]} <span style={{ color: '#7C7C86' }}>·</span> <span style={{ background: GRAD, WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>{SLOTS[g.best.slot]}</span></> : '—',
        g.best ? <>{x(g.best.score)} la normale sur {g.best.n} Reels publiés à ce moment-là (heure de Paris).</> : 'Pas encore assez de Reels pour dégager un créneau.',
        'rgba(139,92,246,0.28)')}
      {card('Durée qui marche',
        d.best ? d.best.label : '—',
        d.best ? <>{x(d.best.score)} la normale sur {d.best.n} Reels de cette durée.</> : 'La durée est connue pour trop peu de Reels pour l’instant.',
        'rgba(236,72,153,0.22)')}
      {card('Reels qui explosent',
        h.n ? <>{Math.round(h.rate * 100)} <span style={{ fontSize: 17, color: '#A1A1AA' }}>%</span></> : '—',
        h.n ? <>{h.hits} Reel(s) sur {h.n} font au moins ×3 la normale de leur compte.{onMore && <> <button type="button" onClick={onMore} style={{ padding: 0, border: 'none', background: 'transparent', color: '#C4B5FD', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>Voir les tendances →</button></>}</> : 'Aucun Reel sur la période.',
        'rgba(251,191,119,0.18)')}
    </div>
  )
}

export default function ViralTrends({ reels, period }: { reels: InsightReel[]; period: string }) {
  const g = useMemo(() => slotGrid(reels), [reels])
  const d = useMemo(() => durationBuckets(reels), [reels])
  const tags = useMemo(() => topHashtags(reels, 18), [reels])
  const dMax = Math.max(0.1, ...d.buckets.map(b => b.n >= 2 ? b.score : 0))
  const tMax = Math.max(1, ...tags.map(t => t.n))
  if (!reels.length) return <div style={{ ...CARD, textAlign: 'center', color: '#8B8B94', fontSize: 13.5, padding: 36 }}>Aucun Reel sur la période choisie : élargis la période ou le pays.</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <InsightCards reels={reels} />

      {/* Créneaux : jour × tranche de 3 h */}
      <section style={CARD}>
        <Head kicker={`Créneaux · ${period}`} title="Quand publient ceux qui percent"
          sub={<>Chaque case = les Reels publiés ce jour-là à cette heure (heure de Paris). Plus la case est claire, plus ces Reels ont dépassé la normale de leur compte. {g.total} Reel(s) analysé(s).</>} />
        <div style={{ overflowX: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '44px repeat(8, minmax(58px, 1fr))', gap: 5, minWidth: 560 }}>
            <span />
            {SLOTS.map(s => <span key={s} data-no-tr style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#7C7C86', paddingBottom: 2 }}>{s}</span>)}
            {g.cells.map((row, day) => [
              <span key={`d${day}`} style={{ display: 'flex', alignItems: 'center', fontSize: 12, fontWeight: 700, color: '#A1A1AA' }}>{DAYS[day]}</span>,
              ...row.map((c, slot) => {
                const best = !!g.best && g.best.day === day && g.best.slot === slot
                const a = c.n >= 2 && g.max > 0 ? 0.1 + 0.62 * Math.sqrt(Math.min(1, c.score / g.max)) : 0   // racine : les cases moyennes restent lisibles à côté d'un record
                return (
                  <span key={`${day}-${slot}`} title={c.n ? `${DAYS_LONG[day]} ${SLOTS[slot]} · ${c.n} Reel(s) · ${x(c.score)} la normale (médiane) · ${compact(c.views)} vues (médiane)` : `${DAYS_LONG[day]} ${SLOTS[slot]} · aucun Reel`}
                    style={{ height: 38, borderRadius: 9, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, cursor: 'default',
                      background: best ? GRAD : c.n >= 2 ? `rgba(167,139,250,${a})` : c.n === 1 ? 'rgba(255,255,255,0.045)' : '#131315',
                      border: best ? 'none' : `1px solid ${c.n ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)'}`, boxShadow: best ? '0 8px 22px -8px rgba(236,72,153,0.7)' : 'none' }}>
                    {c.n >= 2 && <b data-no-tr style={{ fontSize: 12, fontWeight: 850, color: '#fff', lineHeight: 1 }}>{x(c.score)}</b>}
                    {c.n > 0 && <span data-no-tr style={{ fontSize: 9.5, fontWeight: 600, color: best ? 'rgba(255,255,255,0.85)' : c.n >= 2 ? 'rgba(255,255,255,0.6)' : '#5A5A63', lineHeight: 1 }}>{c.n}</span>}
                  </span>
                )
              }),
            ])}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginTop: 12, fontSize: 11.5, color: '#7C7C86' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 14, borderRadius: 4, background: GRAD }} />meilleur créneau</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 14, borderRadius: 4, background: 'rgba(167,139,250,0.55)' }} />au-dessus de la normale</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 14, borderRadius: 4, background: 'rgba(255,255,255,0.045)', border: '1px solid rgba(255,255,255,0.06)' }} />1 seul Reel (pas de conclusion)</span>
          <span>Le petit chiffre = nombre de Reels.</span>
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', gap: 16 }}>
        {/* Durées */}
        <section style={CARD}>
          <Head kicker={`Durée · ${period}`} title="La durée qui marche" sub={d.total ? `${d.total} Reel(s) dont la durée est connue.` : 'La durée n’est pas encore connue pour ces Reels (elle arrive avec le prochain relevé).'} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {d.buckets.map(b => {
              const best = d.best?.label === b.label, ok = b.n >= 2
              return (
                <div key={b.label} style={{ display: 'grid', gridTemplateColumns: '96px 1fr 104px', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12.5, fontWeight: best ? 800 : 600, color: best ? '#F4F4F5' : '#A1A1AA' }}>{b.label}</span>
                  <span style={{ height: 12, borderRadius: 99, background: '#151517', overflow: 'hidden' }}>
                    <span style={{ display: 'block', height: '100%', width: `${ok ? Math.max(4, Math.round((b.score / dMax) * 100)) : 0}%`, borderRadius: 99, background: best ? GRAD : 'rgba(167,139,250,0.5)', transition: 'width .5s cubic-bezier(.2,.8,.2,1)' }} />
                  </span>
                  <span data-no-tr style={{ textAlign: 'right', fontSize: 12, color: '#8B8B94', fontVariantNumeric: 'tabular-nums' }}>{ok ? <b style={{ color: '#EDEDEF' }}>{x(b.score)}</b> : '—'} · {b.n}</span>
                </div>
              )
            })}
          </div>
          <div style={{ marginTop: 12, fontSize: 11.5, color: '#7C7C86' }}>×normale médiane · nombre de Reels. Une tranche avec moins de 2 Reels n’est pas notée.</div>
        </section>

        {/* Hashtags */}
        <section style={CARD}>
          <Head kicker={`Hashtags · ${period}`} title="Les hashtags qui reviennent" sub="Ceux qu’utilisent les comptes suivis, avec la ×normale moyenne des Reels qui les portent." />
          {tags.length === 0 ? <div style={{ fontSize: 13, color: '#7C7C86' }}>Aucun hashtag dans les légendes de ces Reels.</div> : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {tags.map(t => {
                const w = t.n / tMax
                return (
                  <span key={t.tag} data-no-tr title={`${t.n} Reel(s) · ${x(t.score)} la normale en moyenne · ${compact(t.views)} vues cumulées`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 30, padding: '0 11px', borderRadius: 99, fontSize: 12 + Math.round(w * 2), fontWeight: 650, color: '#EDEDEF', background: `rgba(167,139,250,${0.07 + 0.2 * w})`, border: `1px solid rgba(167,139,250,${0.18 + 0.35 * w})` }}>
                    {t.tag}
                    <span style={{ fontSize: 11, fontWeight: 800, color: t.score >= 3 ? '#F9A8D4' : '#A1A1AA' }}>{x(t.score)}</span>
                    <span style={{ fontSize: 10.5, color: '#7C7C86' }}>{t.n}</span>
                  </span>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
