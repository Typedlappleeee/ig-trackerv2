// ACCUEIL de ScaleFlow (refonte du 02/12/2026) : la porte d'entrée de tout. En haut, les SERVICES (GeeLark, iRemoTech,
// Blowsome, ScaleFlow Cloud, Pages Facebook) avec leurs chiffres et leurs raccourcis ; en dessous, les OUTILS COMMUNS
// (Banque, Studio, Auto-contenu, Veille, Liens, Genjutsu) qui servent à tous les services ; puis les derniers outils
// utilisés. Un clic sur une page d'un service bascule tout seul dans son espace (lib/spaces.ts).
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import type { OrgState, HubData } from '@/lib/data'
import { fmtNumber, firstNameFrom } from '@/lib/data'
import { INFRAS, type InfraKey, type Theme } from '@/lib/theme'
import type { PageKey } from '@/Shell'
import { Icon, useNarrow } from '@/lib/ui'
import { TOOLS, visibleTools, type Tool } from '@/lib/tools'
import { recentTools } from '@/lib/openTool'
import { ToolTile, ReelsArt, usePhotos, pickerFor, SectionHead, LinkBtn } from '@/pages/Explore'
import { AutoContentArt } from '@/components/ToolArt'
import { useTopReels, sharpest } from '@/components/CineHero'
import { imgFallback } from '@/lib/curated'
import { locale, useLang } from '@/lib/i18n'
import { supabase } from '@/lib/supabase'
import { onlyIrtRuns } from '@/lib/runSource'
import { useConnections } from '@/lib/connections'
import { openTool } from '@/lib/openTool'
import SpaceMark from '@/components/SpaceMark'

const ARROW = 'M5 12h14|M13 6l6 6-6 6'
const KEYFRAMES = `
@keyframes sfhDrift{0%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(4%,6%,0) scale(1.08)}100%{transform:translate3d(0,0,0) scale(1)}}
@keyframes sfhDrift2{0%{transform:translate3d(0,0,0) scale(1.05)}50%{transform:translate3d(-5%,-4%,0) scale(1)}100%{transform:translate3d(0,0,0) scale(1.05)}}
@keyframes sfhRise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes sfhFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@media (prefers-reduced-motion: reduce){.sfh *{animation:none!important;transition:none!important}}
/* TÉLÉPHONE : le texte d'une carte de service prend toute la largeur (l'illustration passe derrière, voilée) */
@media (max-width:759px){
  .sfh-svc{min-height:0!important;border-radius:18px!important}
  .sfh-body{max-width:100%!important;padding:16px 16px 14px!important;gap:10px!important}
  .sfh-fade{background:linear-gradient(90deg,#0E0E10 0%,rgba(14,14,16,.92) 52%,rgba(14,14,16,.74) 100%)!important}
  .sfh-chip{height:34px!important;padding:0 13px!important;font-size:13px!important}
}
.sfh-svc:hover .sfh-ph0{transform:rotate(-13deg) translate(-10px,2px)}
.sfh-svc:hover .sfh-ph1{transform:translateY(-8px)}
.sfh-svc:hover .sfh-ph2{transform:rotate(13deg) translate(10px,2px)}
.sfh-svc:hover .sfh-open{gap:10px}
.sfh-chip:hover{background:rgba(255,255,255,0.1)!important;color:#fff!important}
.sfh-search:hover{border-color:rgba(255,255,255,0.22)!important;background:rgba(20,20,23,0.92)!important}
`

/** iPhones et comptes iRemoTech connus de ce navigateur (listes gardées par la page iRemoTech) ; null = jamais ouvert ici. */
function irtLocal(): { phones: number; accounts: number } | null {
  try {
    let phones = 0, accounts = 0
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k || !k.startsWith('sf-irt-containers:')) continue
      const l = JSON.parse(localStorage.getItem(k) ?? '[]') as unknown
      if (!Array.isArray(l) || !l.length) continue
      phones++; accounts += l.filter(x => typeof x === 'string' && x.startsWith('@')).length
    }
    return phones ? { phones, accounts } : null
  } catch { return null }
}

/** Publications iRemoTech des 7 derniers jours (réussies / ratées), lues dans l'historique — jamais mélangées à GeeLark. */
function useIrtWeek(user: User, org: OrgState, enabled: boolean): { ok: number; failed: number } | null {
  const [v, setV] = useState<{ ok: number; failed: number } | null>(null)
  const orgId = org.currentOrg?.id ?? null
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const since = new Date(Date.now() - 7 * 864e5).toISOString()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q: any = supabase.from('post_runs').select('ok_count,err_count').gte('created_at', since).limit(2000)
    q = orgId ? q.eq('org_id', orgId) : q.eq('user_id', user.id).is('org_id', null)
    void onlyIrtRuns(q).then((r: { data: { ok_count: number | null; err_count: number | null }[] | null }) => {
      if (alive && r.data) setV({ ok: r.data.reduce((n, x) => n + (x.ok_count ?? 0), 0), failed: r.data.reduce((n, x) => n + (x.err_count ?? 0), 0) })
    }, () => undefined)
    return () => { alive = false }
  }, [enabled, orgId, user.id])
  return v
}

interface Svc {
  id: string; space?: InfraKey; name: string; tone: string; color: string; icon: string; tagline: string; badge?: string; big?: boolean
  stats: { v: ReactNode; l: string }[]; links: { l: string; go: () => void }[]; open: () => void; art: 'android' | 'iphone' | 'farm' | 'cloud' | 'page'
}

// ── Illustration : trois téléphones en éventail, écrans = vraies photos de contenu teintées à la couleur du service ──
function Phones({ tone, kind, pick }: { tone: string; kind: Svc['art']; pick: (k: number) => string | null }) {
  const frame = (i: number, cls: string, st: CSSProperties) => {
    const src = pick(i)
    return (
      <span key={i} className={cls} style={{ position: 'absolute', width: 84, height: 172, borderRadius: kind === 'iphone' ? 22 : 16, overflow: 'hidden', background: '#0D0D10', border: '2px solid rgba(255,255,255,0.16)', boxShadow: `0 24px 40px -18px rgba(0,0,0,0.9), 0 0 0 1px rgba(${tone},0.25)`, transition: 'transform .5s cubic-bezier(.2,.8,.2,1)', ...st }}>
        {src && <img src={src} alt="" loading="lazy" onError={imgFallback(i + 3)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
        <span style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, rgba(${tone},0.28), rgba(10,10,11,0.15) 40%, rgba(10,10,11,0.75))`, mixBlendMode: 'normal' }} />
        {kind === 'iphone'
          ? <span style={{ position: 'absolute', top: 7, left: '50%', width: 30, height: 9, marginLeft: -15, borderRadius: 99, background: '#050506' }} />
          : <span style={{ position: 'absolute', top: 7, left: '50%', width: 7, height: 7, marginLeft: -3.5, borderRadius: 99, background: '#050506' }} />}
        <span style={{ position: 'absolute', left: 9, right: 9, bottom: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ width: '62%', height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.75)' }} />
          <span style={{ width: '38%', height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.35)' }} />
        </span>
      </span>
    )
  }
  if (kind === 'farm' || kind === 'cloud') {
    // parc : une grille de petits écrans allumés
    return (
      <span aria-hidden style={{ position: 'absolute', right: -26, top: 16, bottom: 16, width: 168, opacity: 0.7, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7, alignContent: 'center', transform: 'perspective(600px) rotateY(-14deg) rotateX(6deg)' }}>
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} style={{ aspectRatio: '9 / 16', borderRadius: 6, background: `linear-gradient(160deg, rgba(${tone},${0.55 - (i % 4) * 0.08}), rgba(${tone},0.08))`, border: `1px solid rgba(${tone},0.35)`, animation: `sfhFloat ${4 + (i % 3)}s ease-in-out ${-(i % 5) * 0.6}s infinite` }} />
        ))}
      </span>
    )
  }
  if (kind === 'page') {
    return (
      <span aria-hidden style={{ position: 'absolute', right: -34, top: 34, width: 156, opacity: 0.85, borderRadius: 14, overflow: 'hidden', background: '#0F1014', border: `1px solid rgba(${tone},0.4)`, boxShadow: '0 24px 40px -18px rgba(0,0,0,0.9)', transform: 'rotate(4deg)' }}>
        <span style={{ display: 'block', position: 'relative', height: 168 }}>
          {pick(2) && <img src={pick(2)!} alt="" loading="lazy" onError={imgFallback(5)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
          <span style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, rgba(${tone},0.2), rgba(10,10,11,0.7))` }} />
          <span style={{ position: 'absolute', left: '50%', top: '50%', width: 38, height: 38, margin: '-19px 0 0 -19px', borderRadius: 99, background: 'rgba(255,255,255,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0A0A0B' }}><Icon d="M8 5l11 7-11 7V5z" size={15} /></span>
        </span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '10px 11px 12px' }}>
          <span style={{ width: '70%', height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.7)' }} />
          <span style={{ width: '45%', height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.25)' }} />
        </span>
      </span>
    )
  }
  return (
    <span aria-hidden style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 232 }}>
      {frame(0, 'sfh-ph0', { right: 124, top: 40, transform: 'rotate(-9deg)' })}
      {frame(2, 'sfh-ph2', { right: 12, top: 40, transform: 'rotate(9deg)' })}
      {frame(1, 'sfh-ph1', { right: 68, top: 24, zIndex: 2 })}
    </span>
  )
}

function ServiceCard({ s, i, span, pick }: { s: Svc; i: number; span: number; pick: (k: number) => string | null }) {
  const [h, setH] = useState(false)
  return (
    <div className="sfh-svc" role="button" tabIndex={0} onClick={s.open} onKeyDown={e => { if (e.key === 'Enter') s.open() }} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      style={{ position: 'relative', overflow: 'hidden', isolation: 'isolate', gridColumn: `span ${span}`, minHeight: s.big ? 238 : 208, borderRadius: 22, cursor: 'pointer', outline: 'none', background: '#0E0E10',
        border: `1px solid ${h ? `rgba(${s.tone},0.55)` : 'rgba(255,255,255,0.07)'}`, boxShadow: h ? `0 30px 60px -34px rgba(${s.tone},0.75)` : 'none', transform: h ? 'translateY(-3px)' : 'none',
        transition: 'transform .3s cubic-bezier(.2,.8,.2,1), box-shadow .3s ease, border-color .3s ease', animation: `sfhRise .55s ${0.05 + i * 0.06}s cubic-bezier(.2,.8,.2,1) both` }}>
      {/* halo à la couleur du service */}
      <span aria-hidden style={{ position: 'absolute', right: '-12%', top: '-45%', width: 460, height: 460, borderRadius: 999, background: `radial-gradient(circle, rgba(${s.tone},${h ? 0.34 : 0.22}), transparent 62%)`, transition: 'background .3s ease', pointerEvents: 'none' }} />
      <Phones tone={s.tone} kind={s.art} pick={pick} />
      {/* fondu : le texte reste lisible par-dessus l'illustration */}
      <span aria-hidden className="sfh-fade" style={{ position: 'absolute', inset: 0, zIndex: 3, background: s.big ? 'linear-gradient(90deg, #0E0E10 0%, rgba(14,14,16,0.96) 46%, rgba(14,14,16,0) 66%)' : 'linear-gradient(90deg, #0E0E10 0%, rgba(14,14,16,0.95) 55%, rgba(14,14,16,0.25) 100%)', pointerEvents: 'none' }} />
      <div className="sfh-body" style={{ position: 'relative', zIndex: 4, display: 'flex', flexDirection: 'column', gap: 12, height: '100%', boxSizing: 'border-box', padding: s.big ? '22px 24px 20px' : '20px 22px 18px', maxWidth: s.big ? 'calc(100% - 218px)' : '84%' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          {s.space ? <SpaceMark k={s.space} size={38} on /> : <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, borderRadius: 11, flexShrink: 0, color: s.color, background: `rgba(${s.tone},0.14)`, border: `1px solid rgba(${s.tone},0.4)` }}><Icon d={s.icon} size={18} /></span>}
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span data-no-tr style={{ fontSize: s.big ? 21 : 18, fontWeight: 800, letterSpacing: '-0.03em', color: '#F4F4F5' }}>{s.name}</span>
              {s.badge && <span style={{ padding: '2px 7px', borderRadius: 99, fontSize: 10.5, fontWeight: 750, color: s.color, background: `rgba(${s.tone},0.12)`, border: `1px solid rgba(${s.tone},0.35)` }}>{s.badge}</span>}
            </span>
            <span style={{ fontSize: 12.5, color: '#A1A1AA' }}>{s.tagline}</span>
          </span>
        </span>
        {s.stats.length > 0 && (
          <span style={{ display: 'flex', gap: 20, marginTop: 2 }}>
            {s.stats.map(x => (
              <span key={x.l} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <b style={{ fontSize: s.big ? 28 : 22, fontWeight: 900, letterSpacing: '-0.045em', lineHeight: 1, color: '#F4F4F5', fontVariantNumeric: 'tabular-nums' }}>{x.v}</b>
                <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#7C7C86', whiteSpace: 'nowrap' }}>{x.l}</span>
              </span>
            ))}
          </span>
        )}
        <span style={{ flex: 1 }} />
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {s.links.map(l => (
            <button key={l.l} type="button" className="sfh-chip" onClick={e => { e.stopPropagation(); l.go() }}
              style={{ height: 28, padding: '0 11px', borderRadius: 99, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: '#D4D4D8', fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all .15s ease', backdropFilter: 'blur(6px)' }}>{l.l}</button>
          ))}
        </span>
        <span className="sfh-open" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 750, color: s.color, transition: 'gap .2s ease' }}>Ouvrir<Icon d={ARROW} size={13} sw={2.2} /></span>
      </div>
    </div>
  )
}

export default function SfHome({ user, org, data, spaces, isAdmin, canBlowsome, onSpace, onNavigate, onOpenTool }: {
  theme: Theme; user: User; org: OrgState; data: HubData | null; spaces: InfraKey[]; isAdmin: boolean; canBlowsome: boolean
  onSpace: (k: InfraKey) => void; onNavigate: (p: PageKey, space?: InfraKey) => void; onOpenTool: (t: Tool) => void
}) {
  const narrow = useNarrow(760), mid = useNarrow(1180)
  useLang()   // la date suit la langue de l'application
  const photos = usePhotos(user, org)
  const top = sharpest(useTopReels(12), 12)
  const name = firstNameFrom(data?.displayName ?? null, user.email)
  const hour = new Date().getHours()
  const [irt, setIrt] = useState<{ phones: number; accounts: number } | null>(null)
  useEffect(() => { setIrt(irtLocal()) }, [])
  const irtWeek = useIrtWeek(user, org, spaces.includes('iremotech'))
  const conns = useConnections(user, org)
  const [startHidden, setStartHidden] = useState(() => { try { return localStorage.getItem('sf-home-start-hidden') === '1' } catch { return false } })
  const all = useMemo(() => visibleTools('scaleflow', isAdmin), [isAdmin])
  const byId = useMemo(() => new Map(all.map(t => [t.id, t])), [all])
  const recent = useMemo(() => recentTools().map(id => byId.get(id)).filter(Boolean).slice(0, 6) as Tool[], [byId])
  const pick = (off: number) => (k: number) => photos.viral.length ? photos.viral[(off * 3 + k) % photos.viral.length] : null
  const tool = (id: string) => TOOLS.find(t => t.id === id)!
  const go = (p: PageKey, s?: InfraKey) => () => onNavigate(p, s)
  const num = (n: number | null | undefined) => n == null ? '—' : fmtNumber(n)

  // ── Services visibles pour ce compte ──
  const G = INFRAS.geelark, R = INFRAS.iremotech, B = INFRAS.blowsome, C = INFRAS.cloud
  const svcs: Svc[] = [
    ...(spaces.includes('geelark') ? [{
      id: 'geelark', space: 'geelark' as InfraKey, name: G.name, tone: G.tone, color: G.color, icon: G.icon, big: true, art: 'android' as const,
      tagline: 'Téléphones cloud Android : Reels, Stories, TikTok, warmup',
      stats: [{ v: num(data?.phoneCount), l: 'téléphones' }, { v: num(data?.weekPosts), l: 'posts · 7 j' }, { v: num(data?.upcoming.length), l: 'programmés' }],
      links: [{ l: 'Publier', go: go('publish', 'geelark') }, { l: 'Téléphones', go: go('phones') }, { l: 'Programmé', go: go('scheduled') }, { l: 'Warmup', go: go('warmup') }],
      open: () => onSpace('geelark'),
    }] : []),
    ...(spaces.includes('iremotech') ? [{
      id: 'iremotech', space: 'iremotech' as InfraKey, name: R.name, tone: R.tone, color: R.color, icon: R.icon, big: true, art: 'iphone' as const, badge: '🔥 Tendance',
      tagline: 'Vrais iPhones : Reels, Story CTA, warm-up, création de comptes',
      stats: [...(irt ? [{ v: fmtNumber(irt.phones), l: 'iPhones' }, { v: fmtNumber(irt.accounts), l: 'comptes' }] : []), ...(irtWeek ? [{ v: fmtNumber(irtWeek.ok), l: 'publiés · 7 j' }] : [])],
      links: [{ l: 'Suivi des comptes', go: go('irtResultats') }, { l: 'Posting', go: go('irtPosting') }, { l: 'Warm-up', go: go('irtWarmup') }, { l: 'Serveur', go: go('irtServeur') }],
      open: () => onSpace('iremotech'),
    }] : []),
    ...(spaces.includes('blowsome') ? [{
      id: 'blowsome', space: 'blowsome' as InfraKey, name: B.name, tone: B.tone, color: B.color, icon: B.icon, badge: 'VIP', art: 'farm' as const,
      tagline: 'Phone Farm et téléphones DuoPlus',
      stats: [], links: [{ l: 'Phone Farm', go: go('blowParc') }, { l: 'DuoPlus', go: go('blowDuo') }, { l: 'Posting', go: go('publish', 'blowsome') }],
      open: () => onSpace('blowsome'),
    }] : []),
    ...(spaces.includes('cloud') ? [{
      id: 'cloud', space: 'cloud' as InfraKey, name: C.name, tone: C.tone, color: C.color, icon: C.icon, badge: 'Bêta', art: 'cloud' as const,
      tagline: 'Nos appareils, agent natif ScaleFlow',
      stats: [], links: [{ l: 'Mes appareils', go: go('cloud') }, { l: 'Proxies', go: go('proxies') }],
      open: () => onSpace('cloud'),
    }] : []),
    {
      // pas un service de téléphones : publication PAR API sur les Pages (demande du propriétaire, 02/12/2026)
      id: 'facebook', name: 'Reels Facebook', badge: 'API', tone: '24,119,242', color: '#93C5FD', icon: 'M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z', art: 'page' as const,
      tagline: 'Par API, sans téléphone : toutes tes Pages en même temps',
      stats: [], links: [{ l: 'Publier un Reel', go: go('fbReels') }],
      open: go('fbReels'),
    },
  ]
  const bigs = svcs.filter(s => s.big).length, smalls = svcs.length - bigs
  const lastSmall = [...svcs].reverse().find(s => !s.big)
  const spanOf = (s: Svc) => narrow ? 12 : mid ? (s.big ? 12 : smalls % 2 === 1 && s === lastSmall ? 12 : 6) : s.big ? (bigs === 1 ? 8 : 6) : bigs === 1 && smalls === 1 ? 4 : smalls === 1 ? 12 : smalls === 2 ? 6 : 4

  // ── Outils communs ──
  const GJ: Tool = { ...tool('genjutsu'), id: 'genjutsu', label: 'Genjutsu', page: 'blowGenjutsu', gate: undefined }
  const commons: { t: Tool; kicker: string; title: string; text: string; art?: ReactNode; open: () => void }[] = [
    { t: tool('bank-videos'), kicker: 'Contenu', title: 'Banque', text: `Tes vidéos, photos et légendes, rangées par modèle.${data ? ` ${fmtNumber(data.videoCount)} média(s).` : ''}`, open: go('bank') },
    { t: tool('autocontent'), kicker: 'Création', title: 'Auto-contenu', text: 'Une vidéo devient des dizaines de vidéos uniques, texte compris.', art: <AutoContentArt />, open: go('blowContent') },
    { t: tool('remix'), kicker: 'Création', title: 'Studio vidéo', text: 'Remix, spoof, sous-titres, montage, téléchargeur Insta.', open: go('studio') },
    { t: tool('links'), kicker: 'Analyse', title: 'Liens', text: 'Un lien suivi par compte : visites et clics en direct.', open: go('links') },
    ...(canBlowsome || isAdmin ? [{ t: GJ, kicker: 'Création · VIP', title: 'Genjutsu', text: 'Le mouvement d’un Reel viral, rejoué avec tes modèles.', open: go('blowGenjutsu') }] : []),
  ]
  const cols = narrow ? 1 : mid ? 2 : 3
  // rangée incomplète → une dernière tuile « Tous les outils » (jamais de trou dans la grille)
  if (commons.length % cols !== 0) commons.push({ t: tool('remix'), kicker: `${all.length} outils`, title: 'Tous les outils', text: 'Publier, créer, gérer tes comptes, analyser : tout le catalogue.', art: <span style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 90% at 80% 0%, rgba(139,92,246,0.35), transparent 60%), radial-gradient(90% 80% at 0% 100%, rgba(236,72,153,0.22), transparent 60%), #0F0F11' }} />, open: go('explore') })

  const hasService = !!conns.bearer || !!irt
  const hasAccounts = (data?.phoneCount ?? 0) > 0 || (irt?.accounts ?? 0) > 0
  const hasPosts = (data?.weekPosts ?? 0) > 0 || (irtWeek?.ok ?? 0) > 0
  const steps: { done: boolean; t: string; d: string; cta: string; go: () => void }[] = [
    { done: hasService, t: 'Relie un service', d: 'Colle ta clé GeeLark (ou iRemoTech) : ScaleFlow pilote tes téléphones avec.', cta: 'Ouvrir les intégrations', go: () => openTool(onNavigate, 'settings', { tab: 'integrations' }) },
    { done: hasAccounts, t: 'Retrouve tes comptes', d: 'Tes téléphones et leurs comptes Instagram apparaissent tout seuls une fois le service relié.', cta: 'Voir mes téléphones', go: go('phones') },
    { done: (data?.videoCount ?? 0) > 0, t: 'Remplis ta Banque', d: 'Dépose tes vidéos et photos, rangées par modèle : elles servent à tous tes services.', cta: 'Ouvrir la Banque', go: go('bank') },
    { done: !!org.currentOrg, t: 'Invite ton équipe', d: 'Crée ton agence, ajoute tes managers et tes assistants, choisis ce que chacun peut faire.', cta: 'Gérer l’équipe', go: () => openTool(onNavigate, 'settings', { tab: 'team' }) },
    { done: hasPosts, t: 'Publie ton premier post', d: 'Choisis une vidéo, coche des comptes, lance : le suivi se remplit tout seul.', cta: 'Publier', go: go('publish', 'geelark') },
  ]
  const stepsDone = steps.filter(x => x.done).length
  const showStart = !!data && !conns.loading && !startHidden && stepsDone < steps.length
  const hideStart = () => { setStartHidden(true); try { localStorage.setItem('sf-home-start-hidden', '1') } catch { /* stockage plein */ } }

  const chip = (v: ReactNode, l: string, onClick?: () => void) => (
    <button type="button" onClick={onClick} disabled={!onClick} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 7, height: 34, padding: '0 14px', borderRadius: 99, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(17,17,19,0.72)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', cursor: onClick ? 'pointer' : 'default', color: '#A1A1AA', fontSize: 12.5, fontWeight: 600 }}>
      <b style={{ fontSize: 14, fontWeight: 800, color: '#F4F4F5', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{v}</b>{l}
    </button>
  )

  return (
    <div className="sfh" style={{ display: 'flex', flexDirection: 'column', gap: 34 }}>
      <style>{KEYFRAMES}</style>

      {/* ══ En-tête : bonjour, recherche, chiffres ══ */}
      <section style={{ position: 'relative', overflow: 'hidden', isolation: 'isolate', borderRadius: 26, border: '1px solid rgba(255,255,255,0.07)', background: '#09090A', padding: narrow ? '34px 20px 28px' : '54px 48px 44px', textAlign: 'center' }}>
        <span aria-hidden style={{ position: 'absolute', left: '8%', top: '-70%', width: 720, height: 720, borderRadius: 999, background: 'radial-gradient(circle, rgba(139,92,246,0.32), transparent 62%)', animation: 'sfhDrift 14s ease-in-out infinite', pointerEvents: 'none' }} />
        <span aria-hidden style={{ position: 'absolute', right: '4%', top: '-50%', width: 640, height: 640, borderRadius: 999, background: 'radial-gradient(circle, rgba(236,72,153,0.2), transparent 62%)', animation: 'sfhDrift2 18s ease-in-out infinite', pointerEvents: 'none' }} />
        <span aria-hidden style={{ position: 'absolute', left: '36%', bottom: '-95%', width: 620, height: 620, borderRadius: 999, background: 'radial-gradient(circle, rgba(233,196,106,0.13), transparent 62%)', animation: 'sfhDrift 22s ease-in-out infinite', pointerEvents: 'none' }} />
        {/* quadrillage discret, effacé vers les bords */}
        <span aria-hidden style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)', backgroundSize: '44px 44px', maskImage: 'radial-gradient(ellipse 70% 80% at 50% 40%, #000 20%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse 70% 80% at 50% 40%, #000 20%, transparent 75%)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, animation: 'sfhRise .6s cubic-bezier(.2,.8,.2,1) both' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#C4B5FD' }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: '#A78BFA', boxShadow: '0 0 0 4px rgba(167,139,250,.2)' }} />
            <span data-no-tr>{new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          </span>
          <h1 style={{ margin: 0, fontSize: narrow ? 'clamp(32px, 9vw, 44px)' : 'clamp(46px, 4.4vw, 68px)', fontWeight: 850, letterSpacing: '-0.055em', lineHeight: 0.98 }}>
            <span style={{ display: 'block', color: '#F4F4F5' }}>{hour >= 18 || hour < 5 ? 'Bonsoir' : 'Bonjour'} <span data-no-tr>{name}</span>,</span>
            <span style={{ display: 'block', background: 'linear-gradient(90deg,#C4B5FD,#F472B6 55%,#FBBF77)', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>on lance quoi ?</span>
          </h1>
          <button type="button" className="sfh-search" onClick={() => window.dispatchEvent(new Event('sf-palette'))}
            style={{ display: 'flex', alignItems: 'center', gap: 12, width: 'min(560px, 100%)', height: 52, padding: '0 16px 0 18px', marginTop: 4, borderRadius: 15, border: '1px solid rgba(255,255,255,0.13)', background: 'rgba(17,17,19,0.82)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', color: '#8B8B94', fontSize: 15, cursor: 'pointer', textAlign: 'left', boxShadow: '0 20px 50px -24px rgba(0,0,0,0.9)', transition: 'all .18s ease' }}>
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4.35-4.35" /></svg>
            <span style={{ flex: 1 }}>Chercher une page, un outil, un service…</span>
            <span className="sf-m-hide" style={{ display: 'flex', gap: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, color: '#A1A1AA' }}>
              <span style={{ padding: '2px 6px', borderRadius: 5, background: 'rgba(255,255,255,0.08)' }}>Ctrl</span><span style={{ padding: '2px 6px', borderRadius: 5, background: 'rgba(255,255,255,0.08)' }}>K</span>
            </span>
          </button>
          <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            {chip(num(data?.balance), 'crédits', () => onNavigate('pricing'))}
            {chip(num(data?.videoCount), 'médias en Banque', go('bank'))}
            {spaces.includes('geelark') && chip(num(data?.phoneCount), 'téléphones GeeLark', go('phones'))}
            {irt && spaces.includes('iremotech') && chip(fmtNumber(irt.accounts), 'comptes sur iPhone', go('irtResultats'))}
          </span>
        </div>
      </section>

      {/* ══ Pour démarrer (nouvelle agence) ══ */}
      {showStart && (
        <section style={{ borderRadius: 22, border: '1px solid rgba(167,139,250,0.28)', background: 'linear-gradient(180deg, rgba(139,92,246,0.07), #0E0E10 60%)', padding: narrow ? 16 : '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
            <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.03em', color: '#F4F4F5' }}>Pour démarrer</span>
            <span style={{ fontSize: 12.5, fontWeight: 650, color: '#C4B5FD' }}>{stepsDone} / {steps.length}</span>
            <span style={{ flex: '1 1 120px', height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden', maxWidth: 260 }}>
              <span style={{ display: 'block', height: '100%', width: `${Math.round((stepsDone / steps.length) * 100)}%`, borderRadius: 99, background: 'linear-gradient(90deg,#8B5CF6,#EC4899)', transition: 'width .5s cubic-bezier(.2,.8,.2,1)' }} />
            </span>
            <button type="button" onClick={hideStart} style={{ marginLeft: 'auto', padding: '4px 8px', border: 'none', borderRadius: 7, background: 'transparent', color: '#7C7C86', fontSize: 12.5, cursor: 'pointer' }}>Masquer</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(186px, 100%), 1fr))`, gap: 10 }}>
            {steps.map((st, i) => (
              <div key={st.t} style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: '13px 14px', borderRadius: 14, background: st.done ? 'rgba(74,222,128,0.05)' : '#121214', border: `1px solid ${st.done ? 'rgba(74,222,128,0.25)' : 'rgba(255,255,255,0.07)'}` }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 22, height: 22, borderRadius: 99, flexShrink: 0, fontSize: 11.5, fontWeight: 800, color: st.done ? '#0A0A0B' : '#A1A1AA', background: st.done ? '#4ADE80' : 'rgba(255,255,255,0.07)' }}>{st.done ? <Icon d="M20 6L9 17l-5-5" size={12} sw={3} /> : i + 1}</span>
                  <span style={{ fontSize: 13.5, fontWeight: 750, color: st.done ? '#A1A1AA' : '#F4F4F5', textDecoration: st.done ? 'line-through' : 'none' }}>{st.t}</span>
                </span>
                <span style={{ fontSize: 12.5, lineHeight: 1.5, color: '#8B8B94' }}>{st.d}</span>
                {!st.done && <button type="button" onClick={st.go} style={{ alignSelf: 'flex-start', marginTop: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 11px', borderRadius: 9, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.05)', color: '#EDEDEF', fontSize: 12.5, fontWeight: 650, cursor: 'pointer' }}>{st.cta}<Icon d={ARROW} size={12} sw={2.2} /></button>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ══ Services ══ */}
      <section>
        <SectionHead title="Tes services" count={svcs.length} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 14 }}>
          {svcs.map((s, i) => <ServiceCard key={s.id} s={s} i={i} span={spanOf(s)} pick={pick(i + 1)} />)}
        </div>
      </section>

      {/* ══ Outils communs ══ */}
      <section>
        <SectionHead title="Pour tous tes services" right={<LinkBtn label="Tous les outils" onClick={go('explore')} />} />
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 14 }}>
          {commons.map((c, i) => (
            <ToolTile key={c.title} t={c.t} i={i} pick={pickerFor(c.t, i + 2, photos)} art={c.art} onOpen={c.open} kicker={c.kicker} title={c.title} text={c.text} style={{ height: 232 }} />
          ))}
        </div>
      </section>

      {/* ══ Reprendre ══ */}
      {recent.length > 0 && (
        <section>
          <SectionHead title="Reprendre" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {recent.map(t => (
              <button key={t.id} type="button" className="sfh-chip" onClick={() => onOpenTool(t)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 10, height: 46, padding: '0 16px 0 9px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)', background: '#111113', color: '#EDEDEF', fontSize: 13.5, fontWeight: 650, cursor: 'pointer', transition: 'all .15s ease' }}>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, borderRadius: 9, background: `linear-gradient(135deg, ${t.a}, ${t.b})`, color: '#fff' }}><Icon d={t.icon} size={14} /></span>
                {t.label}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
