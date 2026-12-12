// Studio iRemoTech › « Comptes » : tous les comptes Instagram des iPhones, rangés par iPhone, relus depuis iRemoTech
// (scan des comptes, statut à 6 indicateurs, warm-ups) + profil Instagram (photo, publications, abonnés, abonnements).
// Actions : scanner un iPhone, vérifier le statut, lancer un warm-up iRemoTech — à l'unité ou en lot.
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { deviceLabel, isDeviceOn, listJobs, launchAutomation, scanAccountsAndWait, queueAccountScan, type IrtDevice, type IrtJob } from '@/lib/iremotech'
import { switchAccountByVision, detectAccountsByVision, forceCloseForegroundApp, bareLink } from '@/lib/iremotechVision'
import { deviceAccounts, ago, compactNum, fetchProfiles, loadProfileCache, avatarSrc, accountAddedAt, accountFirstSeenAt, connectedFor, loadLiveReads, LIVE_KEY, saveLiveRead, naturalCmp, ageTier, AGE_LABEL, type IgProfile, type AccountView } from '@/lib/irtAccounts'
import { autoLink } from '@/lib/irtLinks'
import { accountMarket, type IrtTeam } from '@/lib/irtTeam'
import { MARKETS, type Market } from '@/lib/captionMarkets'
import { toast, useNarrow } from '@/lib/ui'
import { loadCreatedAccounts } from '@/lib/irtCreatedAccounts'
import CopyIgLink from '@/components/CopyIgLink'
import BioLinkBadge from '@/components/BioLinkBadge'
import type { GmsInfo } from '@/lib/gmsLinks'

const GOLD = '#E9C46A', INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78'
const EDGE = 'rgba(255,255,255,0.07)', FIELD_BG = '#161618', FIELD_EDGE = 'rgba(255,255,255,0.09)'
const btn: CSSProperties = { height: 32, padding: '0 12px', borderRadius: 7, cursor: 'pointer', fontSize: 13, fontWeight: 500, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: '#E4E4E7', whiteSpace: 'nowrap' }
const ghost: CSSProperties = { ...btn, height: 28, padding: '0 10px', fontSize: 12, background: 'transparent' }
const WARMUP_MIN = [5, 7, 10, 15, 20]
const keyOf = (dev: string, u: string) => `${dev}|${u}`
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))


export default function IrtAccounts({ apiKey, devices: devicesIn, known, onScanned, team, onLink, domainOf, bioInfo }: {
  apiKey: string
  /** domaine des liens CTA automatiques (domaine/nomducompte) ; vide = pas de lien automatique */
  /** domaine des liens CTA du compte (celui de son marché) */
  domainOf?: (dev: string, target: string) => string
  /** lien en bio (liens lus sur le profil) et page GetMySocial du lien CTA du compte → pastilles « 🔗 en bio » / « 🌉 Bridge » */
  bioInfo?: (dev: string, target: string) => { bio?: string[] | null; statAt?: string | number | null; mark?: { link: string; at: number } | null; cta?: string | null; gms?: GmsInfo | null }
  /** réglages partagés de l'équipe : marché de chaque iPhone, lien CTA de chaque compte, dernière Story CTA */
  team?: IrtTeam
  /** lien CTA d'un compte modifié (enregistré pour toute l'équipe) */
  onLink?: (dev: string, username: string, url: string) => void
  devices: IrtDevice[]
  /** cibles déjà connues par iPhone (« @nom » détectés par ScaleFlow) */
  known: Record<string, string[]>
  /** scan iRemoTech terminé → comptes trouvés (pour les ajouter comme cibles de posting) */
  onScanned?: (dev: string, accounts: string[], at?: number) => void   // at = heure du scan (absent : lecture faite à l'instant)
}) {
  const [jobs, setJobs] = useState<Record<string, IrtJob[]>>({})
  const [loaded, setLoaded] = useState(false)
  const [profiles, setProfiles] = useState<Record<string, IgProfile>>(() => loadProfileCache())
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [wuMin, setWuMin] = useState(7)
  const [busy, setBusy] = useState<string | null>(null)
  const [scanning, setScanning] = useState<string | null>(null) // iPhone en cours de scan (file un par un)
  // lectures des comptes faites À L'ÉCRAN de l'iPhone par ScaleFlow (quand iRemoTech refuse un scan trop rapproché)
  const [live, setLive] = useState(() => loadLiveReads())
  const saveLive = (dev: string, accounts: string[]) => setLive(saveLiveRead(dev, accounts))
  // lectures faites ailleurs (pendant un posting, une Story…) → liste mise à jour ici aussi
  useEffect(() => {
    const re = () => setLive(loadLiveReads())
    const onStorage = (e: StorageEvent) => { if (e.key === LIVE_KEY) re() }
    window.addEventListener('sf-irt-live', re); window.addEventListener('storage', onStorage)
    return () => { window.removeEventListener('sf-irt-live', re); window.removeEventListener('storage', onStorage) }
  }, [])
  const [devFilter, setDevFilter] = useState('all')
  const [grouped, setGrouped] = useState(true)
  const narrow = useNarrow()   // téléphone : une carte par compte au lieu de la grille de 980 px
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [showEmpty, setShowEmpty] = useState(false)
  const scannedRef = useRef<Record<string, string | null>>({})
  // iPhones dans l'ordre naturel (STEVIE1, STEVIE2… STEVIE10) ; filtre par marché de l'iPhone
  const [mkt, setMkt] = useState<Market | ''>('')
  const devices = useMemo(() => [...devicesIn].sort((a, b) => naturalCmp(deviceLabel(a), deviceLabel(b))), [devicesIn])
  const createdAt = useMemo(() => Object.fromEntries(loadCreatedAccounts().filter(a => a.username).map(a => [a.username!.toLowerCase(), a.at])), [])
  const creds = useMemo(() => Object.fromEntries(loadCreatedAccounts().filter(a => a.username && a.password).map(a => [a.username!.toLowerCase(), a])), [])

  const refreshDev = async (dev: string) => { const j = await listJobs(apiKey, dev, 100); setJobs(m => ({ ...m, [dev]: j })) }

  // 1. Historique iRemoTech de chaque iPhone (n'utilise pas les téléphones)
  useEffect(() => {
    let alive = true
    void (async () => {
      for (const d of devices) { if (!alive) return; await refreshDev(d.public_id); await sleep(150) }
      if (alive) setLoaded(true)
    })()
    return () => { alive = false }
  }, [apiKey, devices.map(d => d.public_id).join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  const view = useMemo(() => Object.fromEntries(devices.map(d => [d.public_id, deviceAccounts(jobs[d.public_id] ?? [], (known[d.public_id] ?? []).filter(c => c.startsWith('@')), live[d.public_id], { shared: true })])), [devices, jobs, known, live])

  // 2. Suivi des jobs en cours (toutes les 20 s)
  useEffect(() => {
    const t = setInterval(() => {
      for (const d of devices) {
        const js = jobs[d.public_id] ?? []
        if (js.some(j => j.status === 'queued' || j.status === 'dispatched')) void refreshDev(d.public_id)
      }
    }, 20_000)
    return () => clearInterval(t)
  }, [devices, jobs]) // eslint-disable-line react-hooks/exhaustive-deps

  // 3. Scan terminé → comptes remontés comme cibles de posting
  useEffect(() => {
    for (const d of devices) {
      const v = view[d.public_id]; if (!v) continue
      const prev = scannedRef.current[d.public_id]
      if (prev !== undefined && v.scannedAt && v.scannedAt !== prev) {
        const accs = (jobs[d.public_id] ?? []).find(j => j.type === 'list_accounts' && j.status === 'completed' && j.finished_at === v.scannedAt)?.result?.accounts as string[] | undefined
        if (accs?.length) { onScanned?.(d.public_id, accs, Date.parse(v.scannedAt)); toast(`${deviceLabel(d)} : ${accs.length} compte(s) trouvé(s)`, 'ok') }
      }
      scannedRef.current[d.public_id] = v.scannedAt
    }
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps

  // 4. Profils Instagram (photo, abonnés…)
  const allUsers = useMemo(() => [...new Set(Object.values(view).flatMap(v => v.accounts.map(a => a.username)))], [view])
  useEffect(() => { if (allUsers.length) void fetchProfiles(allUsers, false, apiKey).then(setProfiles) }, [allUsers.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── actions ──
  const launch = async (dev: string, body: Parameters<typeof launchAutomation>[2], label: string) => {
    const r = await launchAutomation(apiKey, dev, body)
    if (!r.ok) { toast(`${label} : ${r.error}`, 'bad'); return false }
    setJobs(m => ({ ...m, [dev]: [r.job!, ...(m[dev] ?? [])] }))
    return true
  }
  // Scan d'un iPhone, ATTENDU jusqu'à la fin, dans la file commune (jamais deux scans en même temps)
  // pendant « Tout scanner », le bouton affiche l'avancement global (n/N), pas le nom d'un iPhone
  const bulkScan = useRef(false)
  const label = (v: string | null) => { if (!bulkScan.current) setScanning(v) }
  const scanWait = (d: IrtDevice) => queueAccountScan(async () => {
    label(deviceLabel(d))
    const r = await scanAccountsAndWait(apiKey, d.public_id, { onLaunched: j => setJobs(m => ({ ...m, [d.public_id]: [j, ...(m[d.public_id] ?? [])] })) })
    if (r.job) { const job = r.job; setJobs(m => ({ ...m, [d.public_id]: [job, ...(m[d.public_id] ?? []).filter(x => x.job_id !== job.job_id)] })) }
    // iRemoTech refuse (scan trop rapproché) ou échoue → lecture DIRECTE à l'écran de l'iPhone (Profil › liste des comptes)
    if (r.recent || r.job?.status !== 'completed') {
      label(`${deviceLabel(d)} (lecture à l’écran)`)
      const accs = await detectAccountsByVision(apiKey, d.public_id, { log: () => { /* silencieux */ } }).catch(() => null)
      // lecture finie (réussie ou non) : Instagram fermé complètement → l'iPhone n'est pas laissé sur le profil
      await forceCloseForegroundApp(apiKey, d.public_id).catch(() => undefined)
      label(null)
      if (accs && accs.length) { saveLive(d.public_id, accs.map(u => u.toLowerCase())); onScanned?.(d.public_id, accs); return true }
      toast(`${deviceLabel(d)} : comptes non lus à l’écran (Instagram ouvert sur l’iPhone ?)`, 'bad')
      return false
    }
    label(null)
    return r.job?.status === 'completed' ? true : (toast(`${deviceLabel(d)} : ${r.error ?? `scan ${r.job?.status ?? 'refusé'}`}`, 'bad'), false)
  }, d.public_id)
  const scan = async (dev: string) => {
    const d = devices.find(x => x.public_id === dev); if (!d) return
    toast('Scan des comptes lancé : ne touche pas l’iPhone pendant ~30 s', 'info')
    const ok = await scanWait(d)
    if (ok) toast(`${deviceLabel(d)} : comptes relus ✓`, 'ok')
  }
  const scanAll = async () => {
    setBusy('scan')
    const list = devices.filter(isDeviceOn)
    // TOUS les iPhones en même temps (un seul scan à la fois par iPhone)
    bulkScan.current = true
    let done = 0
    setScanning(`0/${list.length} iPhone(s)`)
    const res = await Promise.all(list.map(d => scanWait(d).catch(() => false).then(ok => { done++; setScanning(`${done}/${list.length} iPhone(s)`); return ok })))
    const n = res.filter(Boolean).length
    bulkScan.current = false
    setScanning(null)
    setBusy(null); toast(`${n}/${list.length} iPhone(s) scanné(s)`, n ? 'ok' : 'bad')
  }
  // Chiffres relus sur l'iPhone : bascule sur chaque compte (profil affiché → publications / abonnés / abonnements)
  const readOnPhone = async (d: IrtDevice) => {
    const accs = view[d.public_id]?.accounts ?? []
    if (!accs.length) return
    setBusy('read:' + d.public_id)
    toast(`Lecture des stats sur ${deviceLabel(d)} (${accs.length} compte(s), ~30 s chacun) — ne touche pas l’iPhone`, 'info')
    let n = 0
    for (const a of accs) { if (await switchAccountByVision(apiKey, d.public_id, a.username)) n++; setProfiles(loadProfileCache()) }
    setBusy(null); toast(`${deviceLabel(d)} : stats relues pour ${n}/${accs.length} compte(s)`, n ? 'ok' : 'bad')
  }
  const warm = (dev: string, u: string) => launch(dev, { type: 'warm_up', account: u, session_duration_s: wuMin * 60 }, `@${u}`)
  const bulk = async () => {
    setBusy('warm')
    let n = 0
    for (const k of sel) { const [dev, u] = k.split('|'); if (await warm(dev, u)) n++; await sleep(600) }
    setBusy(null); setSel(new Set())
    toast(`${n} warm-up(s) lancé(s) (${wuMin} min)`, n ? 'ok' : 'bad')
  }

  // ── chiffres + filtres ──
  // marché d'un compte : le sien, sinon celui de son iPhone (choisi, ou deviné d'après le groupe / le nom)
  const mktOf = (d: IrtDevice, a: AccountView) => team ? accountMarket(team, d.public_id, '@' + a.username, deviceLabel(d)) : null
  const flat = devices.flatMap(d => (view[d.public_id]?.accounts ?? []).map(a => ({ d, a }))).filter(x => !mkt || mktOf(x.d, x.a) === mkt)
  const count = (f: (a: AccountView) => boolean) => flat.filter(x => f(x.a)).length
  const stats = { total: flat.length, running: count(a => !!a.running) }
  const qq = q.trim().toLowerCase().replace(/^@/, '')
  const match = (a: AccountView, d?: IrtDevice) => (!qq || a.username.includes(qq) || (profiles[a.username]?.full_name ?? '').toLowerCase().includes(qq)) && (!mkt || !d || mktOf(d, a) === mkt)
  const toggle = (k: string) => setSel(s => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const withAccounts = devices.filter(d => (view[d.public_id]?.accounts ?? []).some(a => !mkt || mktOf(d, a) === mkt))
  const empty = devices.filter(d => !(view[d.public_id]?.accounts.length))
  const shown = (devFilter === 'all' ? withAccounts : withAccounts.filter(d => d.public_id === devFilter))
  const rows = shown.flatMap(d => (view[d.public_id]?.accounts ?? []).filter(a => match(a, d)).map(a => ({ d, a })))
  const allShownKeys = rows.map(r => keyOf(r.d.public_id, r.a.username))
  const allChecked = allShownKeys.length > 0 && allShownKeys.every(k => sel.has(k))

  // colonne iPhone seulement en vue liste (en vue « Par iPhone », le nom est dans l'en-tête du groupe)
  const COLS = grouped ? '28px minmax(200px,1.6fr) 70px 70px 80px minmax(200px,1.4fr) minmax(130px,1fr) 90px' : '28px minmax(180px,1.5fr) minmax(110px,1fr) 70px 70px 80px minmax(200px,1.4fr) minmax(130px,1fr) 90px'
  const cell: CSSProperties = { display: 'flex', alignItems: 'center', minWidth: 0 }
  const th: CSSProperties = { fontSize: 11, fontWeight: 500, color: DIM, textTransform: 'uppercase', letterSpacing: '.04em' }
  const Num = ({ n }: { n: number | null | undefined }) => <span style={{ fontSize: 13.5, fontWeight: 600, color: n == null ? DIM : INK, fontVariantNumeric: 'tabular-nums' }}>{compactNum(n ?? null)}</span>

  // Appelées comme des FONCTIONS ({Row({ d, a })}), jamais en <Row /> : définies dans le composant, chaque affichage en
  // faisait un nouveau type → les 300 lignes (et leurs photos) étaient détruites puis recréées (audit du 07/12/2026)
  const Row = ({ d, a }: { d: IrtDevice; a: AccountView }) => {
    const id = d.public_id, p = profiles[a.username], k = keyOf(id, a.username), on = sel.has(k)
    const pic = avatarSrc(p?.profile_pic, a.username)
    const cr = creds[a.username]
    // NOUVEAU = ajouté sur l'iPhone (ou créé par ScaleFlow) il y a moins de 24 h : on évite d'y poster tout de suite
    // âge : 1re apparition sur l'iPhone (suivi partagé de l'équipe), lecture iRemoTech ou création par ScaleFlow
    // EXACT : apparu entre deux lectures iRemoTech, ou créé par ScaleFlow. La 1re fois vu par ScaleFlow = minimum seulement.
    const tracked = team?.added[`${id}::@${a.username.toLowerCase()}`] ?? 0
    const added = Math.max(accountAddedAt(jobs[id] ?? [], a.username) ?? 0, createdAt[a.username] ?? 0)
    let tier = ageTier(added)
    let isNew = !!tier
    // depuis combien de jours le compte est connecté (exact, sinon « au moins » d'après la plus ancienne lecture)
    const seenMin = [team?.since[`${id}::@${a.username.toLowerCase()}`], tracked, accountFirstSeenAt(jobs[id] ?? [], a.username)].filter((x): x is number => !!x && x > 1)
    const conn = connectedFor(added || null, seenMin.length ? Math.min(...seenMin) : null)
    // badge NEW / < 3 j / < 7 j : aussi d'après la 1re fois vu sur le téléphone (demande du propriétaire)
    if (!tier && conn) { tier = ageTier(Date.now() - conn.days * 86400_000 - 3600_000); isNew = !!tier }
    if (team?.oldAccs.includes(`${id}::@${a.username.toLowerCase()}`) && !added) { tier = null; isNew = false }
    const tkey = `${id}::@${a.username}`
    const link = team?.links[tkey] ?? ''                       // écrit à la main
    const auto = autoLink(domainOf?.(id, '@' + a.username) ?? '', '@' + a.username)       // sinon automatique : domaine du marché/nomducompte
    const story = team?.lastStory[tkey] ?? null
    const storyOn = story != null && Date.now() - story < 24 * 3600_000
    const check = <span onClick={() => toggle(k)} style={{ display: 'grid', placeItems: 'center', width: 18, height: 18, borderRadius: 5, cursor: 'pointer', background: on ? GOLD : 'transparent', border: on ? `1px solid ${GOLD}` : '1px solid rgba(255,255,255,0.2)', color: '#0A0A0B', fontSize: 11, fontWeight: 700 }}>{on ? '✓' : ''}</span>
    const avatar = (
      <span style={{ width: 32, height: 32, borderRadius: 99, flex: 'none', overflow: 'hidden', background: 'linear-gradient(135deg,#8B5CF6,#EC4899)', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 700, fontSize: 13 }}>
            {pic ? <img src={pic} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} /> : a.username[0]?.toUpperCase()}
          </span>
    )
    const nameBlock = (
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <a href={`https://www.instagram.com/${a.username}/`} target="_blank" rel="noreferrer" style={{ fontSize: 13.5, fontWeight: 600, color: INK, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>@{a.username}</a>
              <CopyIgLink name={a.username} />
              {bioInfo && <BioLinkBadge {...bioInfo(id, '@' + a.username)} />}
              {isNew && <span title={`Ajouté ${ago(new Date(added).toISOString())} : évite d’y poster tout de suite`} style={{ flex: 'none', height: 18, padding: '0 6px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', fontSize: 10, fontWeight: 800, letterSpacing: '.04em', background: tier === '1d' ? '#4ADE80' : tier === '3d' ? 'transparent' : 'rgba(161,161,170,0.12)', color: tier === '1d' ? '#04220F' : tier === '3d' ? '#93C5FD' : '#A1A1AA', border: `1px solid ${tier === '1d' ? '#4ADE80' : tier === '3d' ? 'rgba(96,165,250,0.7)' : 'rgba(161,161,170,0.3)'}` }}>{tier === '1d' ? '● NEW < 1 j' : tier === '3d' ? 'NEW < 3 j' : AGE_LABEL[tier!]}</span>}
            </span>
            {conn && <span title={conn.exact ? `Connecté sur l’iPhone depuis ${conn.days} jour(s)` : `Connecté sur l’iPhone depuis au moins ${conn.days} jour(s) (date exacte inconnue)`} style={{ display: 'block', fontSize: 11, color: DIM, whiteSpace: 'nowrap' }}>{`📅 co depuis ${conn.exact ? '' : '≥ '}${conn.days} j`}</span>}
            {cr?.password
              ? <span onClick={() => { try { navigator.clipboard.writeText(`${a.username}:${cr.password}${cr.twofa ? ':' + cr.twofa : ''}`); toast('Identifiants copiés', 'ok') } catch { /* noop */ } }} title="Copier identifiant:mot de passe" style={{ display: 'block', fontSize: 11, color: DIM, fontFamily: "'JetBrains Mono',monospace", cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>🔑 {cr.password}</span>
              : <span style={{ display: 'block', fontSize: 11.5, color: DIM, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.full_name ?? ' '}</span>}
          </span>
    )
    const linkInput = (h: number) => (
          <input key={`${tkey}|${link}|${auto}`} defaultValue={bareLink(link)} placeholder={auto ? `auto : ${auto}` : 'Lien CTA (mon-lien.com)'} title={auto && !link ? 'Lien automatique : domaine + nom du compte. Écris un autre lien seulement si ce compte doit en avoir un différent.' : undefined} disabled={!onLink}
            onBlur={e => { const v = bareLink(e.target.value); e.target.value = v; if (v !== bareLink(link)) onLink?.(id, a.username, v) }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            style={{ height: h, padding: '0 8px', borderRadius: h > 30 ? 9 : 6, flex: h > 30 ? 1 : undefined, border: `1px solid ${FIELD_EDGE}`, background: FIELD_BG, color: INK, fontSize: 12, outline: 'none', minWidth: 0 }} data-no-tr />
    )
    const storyLine = (
          <span style={{ fontSize: 11, color: storyOn ? '#4ADE80' : DIM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {storyOn ? `● Story CTA en ligne · ${ago(new Date(story!).toISOString())}` : story ? `Dernière Story CTA ${ago(new Date(story).toISOString())}` : 'Aucune Story CTA'}
          </span>
    )
    const warmInfo = <span>{a.running === 'warm_up' ? '🔥 warm-up en cours…' : a.warmup ? `🔥 ${a.warmup.seconds ? Math.round(a.warmup.seconds / 60) + ' min' : 'warm-up'} ${ago(a.warmup.at)}` : 'aucun warm-up'}</span>
    const warmBtn = (
          <button style={ghost} disabled={!!a.running} onClick={() => void warm(id, a.username).then(ok => ok && toast(`Warm-up de ${wuMin} min lancé sur @${a.username}`, 'info'))} title={`Warm-up iRemoTech de ${wuMin} min (jetons iRemoTech)`}>🔥 {wuMin}′</button>
    )
    // TÉLÉPHONE : la ligne de 8 colonnes (980 px) devient une carte — compte et chiffres, puis le lien CTA sur toute la largeur
    if (narrow) return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9, padding: '12px', borderTop: `1px solid ${EDGE}`, background: on ? 'rgba(233,196,106,0.05)' : 'transparent' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span onClick={() => toggle(k)} style={{ display: 'grid', placeItems: 'center', width: 36, height: 36, margin: '-4px -6px -4px -8px', flexShrink: 0 }}>{check}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }} data-no-tr>{avatar}{nameBlock}</span>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0, fontSize: 11.5, color: DIM }}>
            {p?.followers != null && <span title="Abonnés">👥 {Num({ n: p.followers })}</span>}
            {p?.media_count != null && <span title="Publications">{`${compactNum(p.media_count)} posts`}</span>}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>{linkInput(40)}{warmBtn}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px 12px', flexWrap: 'wrap', fontSize: 11.5, color: DIM }}>
          {storyLine}
          {warmInfo}
          {!grouped && <span data-no-tr>{deviceLabel(d)}</span>}
        </div>
      </div>
    )
    return (
      <div style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', padding: '8px 14px', borderTop: `1px solid ${EDGE}`, background: on ? 'rgba(233,196,106,0.05)' : 'transparent' }}>
        <span style={cell}>{check}</span>
        <span style={{ ...cell, gap: 10 }} data-no-tr>{avatar}{nameBlock}</span>
        {!grouped && <span style={{ ...cell, fontSize: 12.5, color: MUTED, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} data-no-tr>{deviceLabel(d)}</span>}
        <span style={cell}>{Num({ n: p?.media_count })}</span>
        <span style={cell}>{Num({ n: p?.followers })}</span>
        <span style={cell}>{Num({ n: p?.following })}</span>
        <span style={{ ...cell, flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>{linkInput(26)}{storyLine}</span>
        <span style={{ ...cell, fontSize: 11.5, color: DIM, flexDirection: 'column', alignItems: 'flex-start' }}>{warmInfo}</span>
        <span style={{ ...cell, gap: 6, justifyContent: 'flex-end' }}>{warmBtn}</span>
      </div>
    )
  }

  const GroupHead = ({ d }: { d: IrtDevice }) => {
    const id = d.public_id, v = view[id], closed = collapsed.has(id)
    const n = (v?.accounts ?? []).filter(a => match(a, d)).length
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderTop: `1px solid ${EDGE}`, background: '#0C0C0E', flexWrap: 'wrap' }}>
        <button onClick={() => setCollapsed(c => { const x = new Set(c); if (x.has(id)) x.delete(id); else x.add(id); return x })} style={{ background: 'none', border: 'none', color: MUTED, cursor: 'pointer', fontSize: 12, width: 16, padding: 0 }}>{closed ? '▸' : '▾'}</button>
        <span style={{ width: 7, height: 7, borderRadius: 99, background: isDeviceOn(d) ? '#22C55E' : '#EF4444' }} />
        <span style={{ fontSize: 13, fontWeight: 650, color: INK }} data-no-tr>{deviceLabel(d)}</span>
        <span style={{ fontSize: 12, color: DIM }}>{n} compte{n > 1 ? 's' : ''} · {v?.scanning ? 'scan en cours…' : `scanné ${ago(v?.scannedAt)}`}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button style={ghost} onClick={() => setSel(s => { const x = new Set(s); for (const a of v?.accounts ?? []) x.add(keyOf(id, a.username)); return x })}>Tout cocher</button>
          <button style={ghost} disabled={!!busy || !isDeviceOn(d)} onClick={() => void readOnPhone(d)} title="Ouvre chaque compte sur l’iPhone et lit publications, abonnés et abonnements à l’écran">{busy === 'read:' + id ? 'Lecture…' : '📊 Relire'}</button>
          <button style={ghost} disabled={!!v?.scanning || !isDeviceOn(d)} onClick={() => void scan(id)}>{v?.scanning ? 'Scan…' : '🔄 Scanner'}</button>
        </span>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', padding: '4px 2px' }}>
        {([[stats.total, 'comptes', INK], [stats.running, 'en cours', GOLD], [withAccounts.length, 'iPhones', INK]] as const).map(([n, l, c]) => (
          <span key={l} style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}><b style={{ fontSize: 22, fontWeight: 700, color: c, fontVariantNumeric: 'tabular-nums' }}>{n}</b><span style={{ fontSize: 12.5, color: MUTED }}>{l}</span></span>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un compte…" style={{ ...btn, cursor: 'text', flex: '1 1 200px', minWidth: 0, color: INK, outline: 'none' }} />
        <select value={mkt} onChange={e => setMkt(e.target.value as Market | '')} style={{ ...btn, maxWidth: 170 }} title="Marché du compte : le sien, sinon celui de son iPhone (choisi dans Téléphones, ou deviné d’après son groupe)">
          <option value="">Tous les marchés</option>
          {MARKETS.map(m => <option key={m.k} value={m.k}>{m.label}</option>)}
        </select>
        <select value={devFilter} onChange={e => setDevFilter(e.target.value)} style={{ ...btn, maxWidth: 220 }}>
          <option value="all">Tous les iPhones ({withAccounts.length})</option>
          {withAccounts.map(d => <option key={d.public_id} value={d.public_id}>{deviceLabel(d)} · {view[d.public_id]?.accounts.length ?? 0}</option>)}
        </select>
        <button style={{ ...btn, background: grouped ? 'rgba(255,255,255,0.08)' : FIELD_BG }} onClick={() => setGrouped(g => !g)} title="Regrouper les comptes par iPhone">{grouped ? '▾ Par iPhone' : '☰ Liste'}</button>
        <button style={btn} disabled={!!busy || !devices.length} onClick={() => void scanAll()} title="iRemoTech lit les comptes connectés de chaque iPhone en ligne, tous les iPhones EN MÊME TEMPS (~30 s, ne pas toucher les iPhones)">{busy === 'scan' ? (scanning ? `Scan de ${scanning}…` : 'Scan…') : '🔄 Tout scanner'}</button>
      </div>

      <div style={{ borderRadius: 12, background: '#0F0F11', border: `1px solid ${EDGE}`, overflowX: 'auto' }}>
        <div style={{ minWidth: narrow ? 0 : 980 }}>
          <div style={{ display: narrow ? 'flex' : 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', padding: '10px 14px' }}>
            <span style={cell}><span onClick={() => setSel(s => { const x = new Set(s); if (allChecked) allShownKeys.forEach(k => x.delete(k)); else allShownKeys.forEach(k => x.add(k)); return x })} title="Tout cocher / décocher" style={{ display: 'grid', placeItems: 'center', width: 18, height: 18, borderRadius: 5, cursor: 'pointer', background: allChecked ? GOLD : 'transparent', border: allChecked ? `1px solid ${GOLD}` : '1px solid rgba(255,255,255,0.2)', color: '#0A0A0B', fontSize: 11, fontWeight: 700 }}>{allChecked ? '✓' : ''}</span></span>
            {narrow ? <span style={th}>Tout cocher</span> : <><span style={th}>Compte</span>{!grouped && <span style={th}>iPhone</span>}<span style={th}>Posts</span><span style={th}>Abonnés</span><span style={th}>Abonnem.</span><span style={th}>Lien CTA · Story</span><span style={th}>Activité</span><span /></>}
          </div>
          {!loaded && !rows.length && <div style={{ padding: 16, fontSize: 13, color: MUTED, borderTop: `1px solid ${EDGE}` }}>Lecture de l’historique iRemoTech…</div>}
          {loaded && !rows.length && <div style={{ padding: 16, fontSize: 13, color: MUTED, borderTop: `1px solid ${EDGE}` }}>{flat.length ? 'Aucun compte ne correspond.' : 'Aucun compte connu : « 🔄 Tout scanner » lit les comptes connectés sur tes iPhones.'}</div>}
          {grouped
            ? shown.map(d => {
              const accs = (view[d.public_id]?.accounts ?? []).filter(a => match(a, d))
              if (!accs.length) return null
              return <div key={d.public_id}>{GroupHead({ d })}{!collapsed.has(d.public_id) && accs.map(a => <Fragment key={a.username}>{Row({ d, a })}</Fragment>)}</div>
            })
            : rows.map(({ d, a }) => <Fragment key={keyOf(d.public_id, a.username)}>{Row({ d, a })}</Fragment>)}
        </div>
      </div>

      {loaded && empty.length > 0 && (
        <div style={{ borderRadius: 12, background: '#0F0F11', border: `1px solid ${EDGE}` }}>
          <button onClick={() => setShowEmpty(v => !v)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', background: 'none', border: 'none', cursor: 'pointer', color: MUTED, fontSize: 12.5, textAlign: 'left' }}>
            <span>{showEmpty ? '▾' : '▸'}</span> {empty.length} iPhone{empty.length > 1 ? 's' : ''} sans compte connu
            <span style={{ marginLeft: 'auto', color: DIM }}>« Scanner » pour les lire</span>
          </button>
          {showEmpty && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 14px 12px' }}>
              {empty.map(d => {
                const v = view[d.public_id]
                return <button key={d.public_id} style={ghost} disabled={!!v?.scanning || !isDeviceOn(d)} onClick={() => void scan(d.public_id)} data-no-tr>{v?.scanning ? '⏳ ' : '🔄 '}{deviceLabel(d)}</button>
              })}
            </div>
          )}
        </div>
      )}

      {sel.size > 0 && (
        <div style={{ position: 'sticky', bottom: 12, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: '#18181B', border: `1px solid ${EDGE}`, boxShadow: '0 10px 30px rgba(0,0,0,.45)', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 13, color: INK }}>{sel.size} compte{sel.size > 1 ? 's' : ''} sélectionné{sel.size > 1 ? 's' : ''}</b>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select value={wuMin} onChange={e => setWuMin(Number(e.target.value))} style={{ ...btn, paddingRight: 8 }}>
              {WARMUP_MIN.map(m => <option key={m} value={m}>Warm-up {m} min</option>)}
            </select>
            <button style={{ ...btn, background: GOLD, color: '#0A0A0B', border: 'none', fontWeight: 600 }} disabled={!!busy} onClick={() => void bulk()}>{busy === 'warm' ? 'Lancement…' : '🔥 Lancer les warm-ups'}</button>
            <button style={ghost} onClick={() => setSel(new Set())}>Annuler</button>
          </span>
        </div>
      )}
      <div style={{ fontSize: 11.5, color: DIM, lineHeight: 1.5 }}>
        Comptes et warm-ups : relus depuis l’historique iRemoTech (partagé avec l’équipe) ; la dernière lecture des comptes fait foi (un compte déconnecté disparaît, 5 max par iPhone). Pendant un job, ne touche pas l’iPhone. Les warm-ups consomment des jetons iRemoTech. Posts / abonnés / abonnements : lus sur l’écran de l’iPhone à chaque passage sur le compte (bouton « 📊 Relire »).
      </div>
    </div>
  )
}
