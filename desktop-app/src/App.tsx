import { lazy, Suspense, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { themeFor, type InfraKey } from '@/lib/theme'
import { useOrg, useHubData, firstNameFrom } from '@/lib/data'
import { useLicense } from '@/lib/license'
import Shell, { type PageKey } from '@/Shell'
import Home from '@/pages/Home'
import { setLeaseOwner, runClientWatchguard } from '@/lib/phoneWatch'
import { fetchAllPhones, stopPhones } from '@/lib/geelark'
import { useConnections } from '@/lib/connections'
import RunWidget from '@/components/RunWidget'
import LaunchSpotlight, { spotlightSeen } from '@/components/LaunchSpotlight'
import { openTool } from '@/lib/openTool'
import type { Tool } from '@/lib/tools'
import Placeholder, { type PlaceholderSpec } from '@/pages/Placeholder'
import LicenseGate from '@/pages/LicenseGate'
import Auth, { type AuthMode } from '@/pages/Auth'
import ComingSoon from '@/components/ComingSoon'
import { Btn, Toaster, DialogHost } from '@/lib/ui'
import { isReleased, releaseLabel } from '@/lib/releases'
import { LangSwitch } from '@/components/AppUpdate'

// Sélecteur FR / EN flottant pour les écrans hors application (accueil public, licence).
function FloatingLang() {
  return <div style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 200, padding: 4, borderRadius: 10, background: 'rgba(12,12,18,0.85)', border: '1px solid rgba(255,255,255,0.08)', backdropFilter: 'blur(8px)' }}><LangSwitch theme={themeFor('geelark')} /></div>
}

// Pages chargées À LA DEMANDE : le premier écran ne télécharge plus toute l'app
// (Bank, Studio, iRemoTech, composers… ne sont récupérés que quand on les ouvre).
const BlowsomeHome = lazy(() => import('@/pages/BlowsomeHome'))
const BlowParc = lazy(() => import('@/pages/BlowsomePages').then(m => ({ default: m.BlowParc })))
const DuoPlus = lazy(() => import('@/pages/DuoPlus'))
const BlowContent = lazy(() => import('@/pages/BlowsomePages').then(m => ({ default: m.BlowContent })))
import ErrorBoundary from '@/components/ErrorBoundary'
const BlowAutoPilot = lazy(() => import('@/pages/BlowAutoPilot').then(m => ({ default: m.BlowAutoPilot })))
const Phones = lazy(() => import('@/pages/Phones'))
const Bank = lazy(() => import('@/pages/Bank'))
const Proxies = lazy(() => import('@/pages/Proxies'))
const Activity = lazy(() => import('@/pages/Activity'))
const Health = lazy(() => import('@/pages/Health'))
const Recipes = lazy(() => import('@/pages/Recipes'))
const Publish = lazy(() => import('@/pages/Publish'))
const Warmup = lazy(() => import('@/pages/Warmup'))
const FlowBuilder = lazy(() => import('@/pages/FlowBuilder'))
const Studio = lazy(() => import('@/pages/Studio'))
const Connections = lazy(() => import('@/pages/Connections'))
const Automation = lazy(() => import('@/pages/Automation'))
const Flows = lazy(() => import('@/pages/Flows'))
const Settings = lazy(() => import('@/pages/Settings'))
const SiteLanding = lazy(() => import('@/pages/SiteLanding').then(m => ({ default: m.SiteLanding })))
const Admin = lazy(() => import('@/pages/Admin'))
const Scheduled = lazy(() => import('@/pages/Scheduled'))
const Links = lazy(() => import('@/pages/Links'))
const ViralWatch = lazy(() => import('@/pages/ViralWatch'))
const Genjutsu = lazy(() => import('@/pages/Genjutsu'))
const GenjutsuVip = lazy(() => import('@/pages/GenjutsuVip'))
const Explore = lazy(() => import('@/pages/Explore'))
const Pricing = lazy(() => import('@/pages/Pricing'))
// Annonce de lancement des Liens (bandeau en haut de chaque page) — passer à false pour la retirer.
const SHOW_LINKS_LAUNCH = true

// Repli pendant le chargement d'une page (bref, discret, sans saut de mise en page).
function PageLoader() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 280 }}>
      <div style={{ width: 22, height: 22, borderRadius: '50%', border: '2px solid rgba(139,92,246,0.25)', borderTopColor: '#A78BFA', animation: 'aSpin 0.7s linear infinite' }} />
    </div>
  )
}

// Spécifications des écrans encore en placeholder (gabarit PageHead + état vide).
const SPECS: Partial<Record<PageKey, PlaceholderSpec>> = {
  cloud: { title: 'Mes appareils', sub: 'Tes appareils cloud ScaleFlow, démarrés en 3,2 s, sans quota.', icon: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z|M12 18h.01', emptyTitle: 'Bientôt disponible', emptyText: 'La gestion des appareils cloud arrive ici. Cet écran sera branché prochainement.' },
  phones: { title: 'Téléphones GeeLark', sub: 'Tes cloud phones GeeLark et leur santé.', icon: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z|M12 18h.01', emptyTitle: 'À brancher', emptyText: 'La liste des téléphones, la recherche et les actions groupées seront ajoutées ensuite.' },
  proxies: { title: 'Proxies', sub: 'Rotation d’IP et proxies attribués à tes appareils.', icon: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M2 12h20|M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20z', emptyTitle: 'À brancher', emptyText: 'La configuration des proxies et de la rotation sera ajoutée ensuite.' },
  bank: { title: 'Banque', sub: 'Tes vidéos et images prêtes à publier.', icon: 'M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z', emptyTitle: 'À brancher', emptyText: 'La banque de contenu (dossiers, import, sélection) sera ajoutée ensuite.' },
  activity: { title: 'Activité', sub: 'Historique de tes publications et de tes runs.', icon: 'M22 12h-4l-3 9L9 3l-3 9H2', emptyTitle: 'À brancher', emptyText: 'Le journal d’activité détaillé sera ajouté ensuite.' },
  flows: { title: 'Automatisation', sub: 'Tes tâches automatiques et posts programmés.', icon: 'M12 8V4H8|M4 4h16v16H4z|M9 16h6', emptyTitle: 'À brancher', emptyText: 'La création de flux et de tâches récurrentes sera ajoutée ensuite.' },
  recipes: { title: 'Mes séquences', sub: 'Tes séquences multi-étapes réutilisables.', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|M9 15h6', emptyTitle: 'À brancher', emptyText: 'La bibliothèque de séquences sera ajoutée ensuite.' },
  publish: { title: 'Publication', sub: 'Publier des Reels et des Stories sur tes comptes.', icon: 'M22 2L11 13|M22 2l-7 20-4-9-9-4 20-7z', emptyTitle: 'À brancher', emptyText: 'Les formats de publication seront ajoutés ensuite.' },
  automation: { title: 'Automatisation', sub: 'Programmer et automatiser tes publications.', icon: 'M8 2v4M16 2v4|M3 10h18|M5 21h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z', emptyTitle: 'À brancher', emptyText: 'Le calendrier et les tâches automatiques seront ajoutés ensuite.' },
  warmup: { title: 'Warmup', sub: 'Chauffer tes comptes pour réduire les blocages.', icon: 'M12 2c0 6-5 8-5 13a5 5 0 0 0 10 0c0-5-5-7-5-13z', emptyTitle: 'À brancher', emptyText: 'Le warmup des comptes sera ajouté ensuite.' },
  studio: { title: 'Studio vidéo', sub: 'Remixer et transformer tes vidéos.', icon: 'm22 8-6 4 6 4V8Z|M14 6H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2Z', emptyTitle: 'À brancher', emptyText: 'Les outils vidéo (remix, spoof, sous-titres) seront ajoutés ensuite.' },
  insights: { title: 'Performances', sub: 'Tes vues, ta croissance et tes tendances.', icon: 'M3 3v18h18|M7 15l4-6 4 3 5-8', emptyTitle: 'En développement', emptyText: 'Cette section arrive bientôt — on la rebranche après les stats Meta officielles.' },
  health: { title: 'Santé des comptes', sub: 'Le risque par compte : âge, cadence, blocages.', icon: 'M12 21s-8-4.5-8-11a5 5 0 0 1 8-3 5 5 0 0 1 8 3c0 6.5-8 11-8 11z|M9 12h2l1-2 1 4 1-2h2', emptyTitle: 'À brancher', emptyText: 'Le score de santé par compte sera ajouté ensuite.' },
  settings: { title: 'Réglages', sub: 'Ton compte, ton organisation et tes préférences.', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V15z', emptyTitle: 'À brancher', emptyText: 'Les réglages du compte et de l’organisation seront ajoutés ensuite.' },
}

function Loader() {
  return (
    <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0B0B0F' }}>
      <div style={{ width: 24, height: 24, borderRadius: '50%', border: '2px solid rgba(139,92,246,0.25)', borderTopColor: '#A78BFA', animation: 'aSpin 0.7s linear infinite' }} />
    </div>
  )
}

// Mode de l'écran de connexion demandé par l'URL (?auth=login|signup|reset).
function authFromUrl(): AuthMode | null {
  try {
    const a = new URLSearchParams(window.location.search).get('auth')
    if (!a) return null
    return a === 'signup' ? 'signup' : a === 'reset' ? 'reset' : a === 'forgot' ? 'forgot' : 'login'
  } catch { return null }
}
const cleanAuthUrl = () => { try { if (/[?&]auth=/.test(window.location.search) || window.location.hash.includes('access_token')) history.replaceState(null, '', window.location.pathname) } catch { /* ignore */ } }

export default function App() {
  const [checking, setChecking] = useState(true)
  const [user, setUser] = useState<User | null>(null)
  const [auth, setAuth] = useState<AuthMode | null>(authFromUrl)
  // Retour du lien « mot de passe oublié » : on garde l'écran « Nouveau mot de passe ».
  const [recovery, setRecovery] = useState(() => authFromUrl() === 'reset')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      setChecking(false)
    })
    // Connexion (mot de passe, Google, lien email), déconnexion, réinitialisation.
    const { data: sub } = supabase.auth.onAuthStateChange((ev, session) => {
      if (ev === 'PASSWORD_RECOVERY') { setRecovery(true); setAuth('reset') }
      setUser(session?.user ?? null)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (checking) return <Loader />
  if (recovery && user) return <><Auth initial="reset" onDone={() => { setRecovery(false); setAuth(null); cleanAuthUrl() }} /><FloatingLang /></>
  // Pas connecté → devanture publique ; « Commencer » ouvre l'écran de connexion.
  if (!user) {
    if (auth) return <><Auth initial={auth === 'reset' ? 'login' : auth} onDone={cleanAuthUrl} /><FloatingLang /></>
    return <Suspense fallback={<Loader />}><SiteLanding onStudio={() => setAuth('login')} /><FloatingLang /></Suspense>
  }
  return <AppInner user={user} />
}

function AppInner({ user }: { user: User }) {
  // On ouvre sur l'infra GeeLark : c'est là que sont tes données aujourd'hui.
  // ScaleFlow Cloud (auto-hébergé) reste vide tant que tu n'as pas branché tes serveurs.
  const [infra, setInfra] = useState<InfraKey>('geelark')
  // L'app s'ouvre sur l'Explorer (tous les outils, visuels « wow ») ; le tableau de bord est à côté.
  const [page, setPage] = useState<PageKey>('explore')
  // Écran « Nouveautés » : s'ouvre une fois à l'arrivée sur l'accueil, puis via la bannière.
  const [spot, setSpot] = useState(() => !spotlightSeen())
  // Ouvre un outil précis du catalogue (Explorer, accueil) : bon onglet / format.
  const openT = (t: Tool) => openTool(setPage, t.page, t.arg, t.id)
  const org = useOrg(user)
  const license = useLicense(user, org)
  const { data, loading, reload } = useHubData(user, org, infra)
  const theme = themeFor(infra)

  // Baux anti-coût des téléphones (phoneWatch) : inscrits au nom de l'utilisateur / org courants.
  useEffect(() => { setLeaseOwner({ userId: user.id, orgId: org.currentOrg?.id ?? null }) }, [user.id, org.currentOrg?.id])

  // Watchguard client (toutes les 2 min tant que l'app est ouverte) : tout téléphone
  // allumé reçoit un bail de 10 min, et s'il dépasse sans que le serveur l'éteigne,
  // l'app l'éteint elle-même. Le serveur fait la même chose app fermée.
  const { bearer } = useConnections(user, org)
  useEffect(() => {
    if (!bearer) return
    let stop = false
    const tick = () => { if (!stop) void runClientWatchguard({ listPhones: () => fetchAllPhones(bearer), stopPhones: ids => stopPhones(bearer, ids) }).catch(() => {}) }
    const first = setTimeout(tick, 15_000)
    const iv = setInterval(tick, 2 * 60_000)
    return () => { stop = true; clearTimeout(first); clearInterval(iv) }
  }, [bearer])

  // Garde-fou : si l'accès Blowsome n'est pas (ou plus) accordé, on ne reste jamais
  // sur cette infra VIP — retour GeeLark. (Même logique de porte que le web.)
  useEffect(() => {
    // Cloud, Blowsome ET iRemoTech sont réservés au rôle Blowsome (ou admin) : sinon → GeeLark.
    if ((infra === 'blowsome' || infra === 'cloud' || infra === 'iremotech') && !license.loading && !license.blowsome && !license.isSuperAdmin) setInfra('geelark')
  }, [infra, license.loading, license.blowsome, license.isSuperAdmin])

  // Le mot de passe du générateur Genjutsu n'est plus gardé dans le navigateur (mémoire seulement) :
  // on efface celui qu'une ancienne version y avait posé.
  useEffect(() => { try { localStorage.removeItem('motDePasse') } catch { /* ignore */ } }, [])

  async function signOut() {
    await supabase.auth.signOut()
    localStorage.removeItem('sb-fvmkmkspfksscgqyvysl-auth-token')
    location.replace('./index.html?auth=login')
  }

  // Porte de licence : connecté mais sans licence valide → écran d'activation, pas
  // d'accès à l'app (comme l'ancien web). On attend la fin du check pour ne pas
  // afficher la porte pendant le chargement. Fail-open géré dans checkLicense.
  if (!license.loading && !license.valid) {
    return <><LicenseGate user={user} expired={license.expired} onActivated={() => window.location.reload()} onSignOut={signOut} /><FloatingLang /></>
  }

  const userName = firstNameFrom(data?.displayName ?? null, user.email)
  const orgName = org.currentOrg?.name ?? 'Espace perso'
  const roleLabel = org.role ? org.role.charAt(0).toUpperCase() + org.role.slice(1) : ''

  const IRT_TAB = { irtHome: 'home', irtSetup: 'setup', irtPhones: 'phones', irtIgAccounts: 'igaccounts', irtPosting: 'posting', irtStory: 'story', irtWarmup: 'warmup', irtAccount: 'account', irtComptes: 'comptes', irtResultats: 'resultats', irtServeur: 'serveur' } as const
  const IRT_PAGE = { home: 'irtHome', setup: 'irtSetup', phones: 'irtPhones', igaccounts: 'irtIgAccounts', posting: 'irtPosting', story: 'irtStory', warmup: 'irtWarmup', account: 'irtAccount', comptes: 'irtComptes', resultats: 'irtResultats', serveur: 'irtServeur' } as const

  const content = infra === 'iremotech'
    ? <ErrorBoundary name="iRemoTech" resetPrefix="sf-irt-"><BlowAutoPilot user={user} org={org}
        tab={(IRT_TAB as Record<string, (typeof IRT_TAB)[keyof typeof IRT_TAB]>)[page] ?? 'home'}
        onTab={(t) => setPage(IRT_PAGE[t] as PageKey)} /></ErrorBoundary>
    : infra === 'blowsome'
    ? (page === 'blowParc' ? <BlowParc user={user} org={org} />
      : page === 'blowAuto' ? <ErrorBoundary name="iRemoTech" resetPrefix="sf-irt-"><BlowAutoPilot user={user} org={org} /></ErrorBoundary>
      : page === 'blowContent' ? <BlowContent user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />
      : page === 'blowTools' ? <Studio theme={theme} infra={infra} user={user} org={org} />
      : page === 'blowGenjutsu' ? <GenjutsuVip user={user} org={org} isSuperAdmin={license.isSuperAdmin} />
      : page === 'blowDuo' ? <DuoPlus theme={theme} user={user} org={org} />
      : page === 'publish' ? <Publish theme={theme} infra={infra} user={user} org={org} isSuperAdmin={license.isSuperAdmin} onNavigate={(p) => setPage(p as PageKey)} />
      : page === 'bank' ? <Bank theme={theme} infra={infra} user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />
      : page === 'insights' ? <Placeholder theme={theme} spec={SPECS.insights!} />
      : <BlowsomeHome user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />)
    : page === 'hub'
    ? <Home theme={theme} infra={infra} user={user} org={org} data={data} loading={loading} reload={reload} onNavigate={setPage} onOpenTool={openT} isAdmin={license.isSuperAdmin} />
    : (page === 'cloud' || page === 'phones')
      ? <Phones theme={theme} infra={infra} user={user} org={org} isSuperAdmin={license.isSuperAdmin} onNavigate={(p) => setPage(p as PageKey)} />
      : page === 'bank'
        ? <Bank theme={theme} infra={infra} user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />
        : page === 'proxies'
        ? <Proxies theme={theme} infra={infra} user={user} org={org} />
        : page === 'activity'
        ? <Activity theme={theme} infra={infra} user={user} org={org} onNavigate={p => setPage(p as PageKey)} />
        : page === 'health'
        ? <Health theme={theme} infra={infra} user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />
        : page === 'recipes'
        ? <Recipes theme={theme} infra={infra} user={user} org={org} />
        : page === 'publish'
        ? <Publish theme={theme} infra={infra} user={user} org={org} isSuperAdmin={license.isSuperAdmin} onNavigate={(p) => setPage(p as PageKey)} />
        : page === 'warmup'
        ? <Warmup theme={theme} infra={infra} user={user} org={org} isSuperAdmin={license.isSuperAdmin} />
        : page === 'flowBuilder'
        ? (isReleased('flowBuilder') || license.isSuperAdmin
          ? <FlowBuilder theme={theme} infra={infra} user={user} org={org} />
          : <ComingSoon theme={theme} icon="M5 3h4v4H5z|M15 17h4v4h-4z|M7 7v4a2 2 0 0 0 2 2h6a2 2 0 0 1 2 2v2"
              badge={`Sortie le ${releaseLabel('flowBuilder')}`} title="Flow Builder arrive bientôt"
              text={<>Construis tes automatisations bloc par bloc — connexion, pseudo, photo, bio, chauffe, posts, stories, pauses — et lance-les sur tous tes comptes en un clic. Disponible le <b style={{ color: '#E4E4E7' }}>{releaseLabel('flowBuilder')}</b>.</>}
              action={<Btn theme={theme} tone="ghost" label="Aller à la publication" onClick={() => setPage('publish')} />} />)
        : page === 'studio'
        ? <Studio theme={theme} infra={infra} user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />
        : page === 'blowContent'
        ? <BlowContent user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />
        : page === 'scheduled'
        ? <Scheduled theme={theme} infra={infra} user={user} org={org} />
        : page === 'pricing'
        ? <Pricing theme={theme} org={org} />
        : page === 'explore'
        ? <Explore theme={theme} infra={infra} isAdmin={license.isSuperAdmin} onOpen={openT} user={user} org={org} />
        : page === 'viral'
        ? <ViralWatch theme={theme} user={user} org={org} isAdmin={license.isSuperAdmin} onNavigate={(p) => setPage(p as PageKey)} />
        : page === 'blowGenjutsu' && (license.blowsome || license.isSuperAdmin)   // Genjutsu (générateur) : accès Blowsome
        ? <GenjutsuVip user={user} org={org} isSuperAdmin={license.isSuperAdmin} />
        : page === 'genjutsu' && license.isSuperAdmin   // ancienne version interne : admins uniquement
        ? <Genjutsu theme={theme} user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />
        : page === 'links'
        ? <Links theme={theme} user={user} org={org} />
        : page === 'insights'
        ? <Placeholder theme={theme} spec={SPECS.insights!} />
        : page === 'connections'
        ? <Connections theme={theme} infra={infra} user={user} org={org} />
        : page === 'flows'
        ? <Flows theme={theme} infra={infra} user={user} org={org} onNavigate={(p) => setPage(p as PageKey)} />
        : page === 'automation'
        ? <Automation theme={theme} infra={infra} user={user} org={org} />
        : page === 'admin'
        ? (license.isSuperAdmin ? <Admin theme={theme} user={user} org={org} /> : <Home theme={theme} infra={infra} user={user} org={org} data={data} loading={loading} reload={reload} onNavigate={setPage} onOpenTool={openT} isAdmin={license.isSuperAdmin} />)
        : page === 'settings'
        ? <Settings theme={theme} user={user} org={org} onSignOut={signOut} onNavigate={(p) => setPage(p as PageKey)} />
        : <Placeholder theme={theme} spec={SPECS[page] ?? SPECS.settings!} />

  return (
    <Shell
      theme={theme} infra={infra} setInfra={setInfra}
      page={page} setPage={setPage}
      userName={userName} orgName={orgName} role={roleLabel}
      balance={data?.balance ?? null}
      phoneCount={data?.phoneCount ?? null}
      videoCount={data?.videoCount ?? null}
      canBlowsome={license.blowsome}
      isAdmin={license.isSuperAdmin}
      orgs={org.myOrgs.map(o => ({ id: o.org.id, name: o.org.name, guest: !!o.member.guest }))}
      currentOrgId={org.currentOrg?.id ?? null}
      onSwitchOrg={org.switchOrg}
      onSignOut={signOut}
    >
      {/* Annonce des nouveautés (Liens + Veille Reels) : reste affichée tant que SHOW_LINKS_LAUNCH est vrai. */}
      {/* Nouveautés : seulement sur l'accueil, en bandeau compact. */}
      {SHOW_LINKS_LAUNCH && page === 'hub' && (
        <div style={{ position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16, padding: '14px 18px', borderRadius: 18, background: '#0C0C0D', border: '1px solid rgba(167,139,250,0.35)', flexWrap: 'wrap', boxShadow: '0 0 0 1px rgba(167,139,250,0.08), 0 20px 50px -30px rgba(139,92,246,.6)' }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#A78BFA', padding: '5px 9px', borderRadius: 7, border: '1px solid rgba(167,139,250,0.4)', background: 'rgba(167,139,250,0.08)' }}>✦ Nouveautés</span>
          <span style={{ flex: 1, minWidth: 220, fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em', textTransform: 'uppercase', color: '#F4F4F5' }}>Liens ScaleFlow · Veille Reels · TikTok <span style={{ color: '#7C7C86' }}>· nouvelle interface</span></span>
          <Btn theme={theme} label="Voir les nouveautés" onClick={() => setSpot(true)} />
        </div>
      )}
      <Suspense fallback={<PageLoader />}>{content}</Suspense>
      {spot && (page === 'hub' || page === 'explore') && <LaunchSpotlight onClose={() => setSpot(false)} onNavigate={p => setPage(p)} />}
      <RunWidget theme={theme} />
      <Toaster />
      <DialogHost theme={theme} />
    </Shell>
  )
}
