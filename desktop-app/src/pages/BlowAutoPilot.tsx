// ── iRemoTech — Studio d'automatisation (vrais iPhones) ──────────────────────
// Chaque onglet suit les mêmes étapes numérotées : 1 · Où ? (cartes iPhones + containers, « Détecter »)
// → 2 · Quoi ? (contenu / numéro) → n · Lancer (résumé, options, bouton), puis une progression par container.
//   • Téléphones : choisir les iPhones + gérer/cocher leurs containers Crane
//   • Posting    : pool de vidéos → chaque container publie un Reel (vision)
//   • Story      : pool de photos + lien CTA par container → Story (vision)
//   • Compte     : création de compte IG (pays UK/USA + numéro/SMS 5sim)
// La sélection téléphones/containers est PARTAGÉE entre les onglets.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useIrtVisible } from '@/lib/irtVisible'
import type { CSSProperties, ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { OrgState } from '@/lib/data'
import { useIremotech, listDevices, fetchUsage, uploadMedia, lastUploadError, isDeviceOn, deviceLabel, type IrtDevice, type IrtUsage } from '@/lib/iremotech'
import { POLISH_CSS } from '@/lib/polish'
import { PHONE_DOWN, NO_PRO } from '@/lib/irtServerSession'
import { phoneState, onAccountsSeen, linkNotAllowed, LINK_NOT_ALLOWED_MSG, selectContainerByVision, openTargetByVision, detectAccountsByVision, sameUsername, postReelByVision, postStoryByVision, postCarouselByVision, CAROUSEL_MAX, disableAutoCorrect, airplaneReset, warmupEditsByVision, recalibrateTouch, createInstagramAccountByVision, isSignupScreen, detectContainersByVision, enterSmsCodeByVision, warmupByVision, completeSignupByVision, requestSmsIfWhatsApp, forceCloseForegroundApp, logoutToSignupByVision, containerAccountByVision, setupProfileByVision, switchToProByVision, touchBroken, claudeCleanup, resetPublishFlag, publishTapped, targetNotInList, photoBlocked, PHOTO_BLOCKED_MSG, closestUsername, usernameDistance } from '@/lib/iremotechVision'
import { addCreatedAccount, loadCreatedAccounts, removeCreatedAccount, clearCreatedAccounts, type CreatedAccount } from '@/lib/irtCreatedAccounts'
import { addWarmupSession } from '@/lib/irtWarmupHistory'
import { loadContStates, setContState, containersToFill, type ContStateMap } from '@/lib/irtContState'
import { fivesimBuy, fivesimWaitCode, fivesimFinish, fivesimCancel, localPhone } from '@/lib/fivesim'
import { herosmsBuy, herosmsWaitCode, herosmsFinish, herosmsCancel, herosmsPing, herosmsProbe, herosmsOffers } from '@/lib/herosms'
import { smspoolBuy, smspoolWaitCode, smspoolFinish, smspoolCancel, smspoolPing, smspoolPrice } from '@/lib/smspool'
import IrtAccounts from '@/components/IrtAccounts'
import { CrmInbox } from '@/components/IrtCrm'
import IrtDayReport from '@/components/IrtDayReport'
import { buildRows, inSegment, SEGMENTS, type SegKey } from '@/lib/irtCrm'
import IrtResults from '@/components/IrtResults'
import IrtServerRuns from '@/components/IrtServerRuns'
import IrtPresets from '@/components/IrtPresets'
import { enqueueServerRun, serversOnline, saveRoutine } from '@/lib/irtServer'
import { cleanTimes, describeRhythm, type RoutineDef, PARIS, parisInputToUtc, fmtZoned, sameClockAsParis, browserTz, makeSeries, describeSeries, SERIES_MAX } from '@/lib/irtRoutine'
import { locToServer, planTitle, type ServerPlan } from '@/lib/irtServerSession'
import { noteSeenRead, pullSeenState } from '@/lib/irtSeenStore'
import { seenKey, emptySeen, noteRead, type SeenState } from '@/lib/irtSeen'
import { pick } from '@/lib/i18n'
import { proOf, type ProMarks } from '@/lib/irtPro'
import { updateRepostState, dueToday, findWinner, recordRepost, stopWinner, setRepostEnabled, userOf, COPY_STOCK, WINNERS_ROOT, type RepostState } from '@/lib/irtWinnerRepost'
import { cachedReposts, pullReposts, saveReposts, readyCopies } from '@/lib/irtRepostStore'
import IrtTrialRelaunch, { type TrialReel } from '@/components/IrtTrialRelaunch'
import { prepareTrialFolder } from '@/lib/irtTrialPrep'
import { cachedProMarks, pullProMarks, saveProMark } from '@/lib/irtProStore'
import { cachedBioMarks, pullBioMarks, saveBioMark } from '@/lib/irtBioStore'
import { eligible, harvestGate, gateTargets, gateNote, gateNoneLog, gateUser, type StoryGate } from '@/lib/irtStoryGate'
import { cachedGate, pullGate, saveGate } from '@/lib/irtStoryGateStore'
import type { BioMarks } from '@/lib/irtBioLink'
import { fetchGms, gmsOf, type GmsMap } from '@/lib/gmsLinks'
import { bioLinkKey } from '@/lib/irtBioLink'
import { isJunkUsername, deviceAccounts, irtScannedAccounts, reconcileWithIrt, scanDue, scanDrift, refineDrift, recalSeen, naturalCmp, ageTier, AGE_LABEL, newAddedEntries, accountAddedAt, accountFirstSeenAt, connectedFor, loadLiveReads, LIVE_KEY, latestAccounts, saveLiveRead, acceptSeenRead, type AgeTier, latestRead, readToApply } from '@/lib/irtAccounts'
import { loadTeamCache, pullTeam, updateTeam, teamMarketOf, teamGroups, type IrtTeam, phoneMarket, accountMarket, setGroupKeepMarket } from '@/lib/irtTeam'
import { autoLink, domainFor, hasDomain, type CtaDomain } from '@/lib/irtLinks'
import IrtCtaDomains from '@/components/IrtCtaDomains'
import { cachedCta, pullCta, saveCta } from '@/lib/irtLinksStore'
import { mergeStatus, statusFromJobs, statusView, statusLine, STATUS_FAIL, type IgStatusRaw } from '@/lib/irtIgStatus'
import type { StatusRun } from '@/components/IrtCrm'
import { cachedIgStatus, pullIgStatus } from '@/lib/irtIgStatusStore'
import { setVisionBrain, setVisionBrainClaude } from '@/lib/visionBrain'
import { runImageSpoof, runVideoMetaSpoof, SPOOF_DEVICES } from '@/lib/studioTools'
import { API_ORIGIN, freshAccessToken } from '@/lib/scaleflowLink'
import { generatePfp } from '@/lib/pfpGenerator'
import { generateBios } from '@/lib/bioMarkets'
import { generateMarketCtas, ctaPrompt, saveCtaPrompt, DEFAULT_CTA_PROMPTS } from '@/lib/ctaMarkets'
import { MARKETS, DEFAULT_PROMPTS, marketPrompt, saveMarketPrompt, generateMarketCaptions, topUpReserve, loadTargetMarket, saveTargetMarket, countByMarket, pickCity, type Market } from '@/lib/captionMarkets'
import { useConnections } from '@/lib/connections'
import { startIrtLog, loadIrtResults, aggregateResults, startOfToday, shortNum, type IrtResultEntry } from '@/lib/irtResults'
import { isSpoofCopy } from '@/lib/bankSpaces'
import { fetchIgStats, staleAccounts, recentlyTried, triedAt, doubtfulMissing, hasRecentMissing, checkStatsHealth, hikerDownSince, mergeStats, loadStatsCache, pullIgStats, saveIgStats, liveViral, type IgStat, type StatsApi } from '@/lib/irtStats'
import { listJobs, scanAccountsAndWait, queueAccountScan, stopDevices, releaseDevices, accountStatusAndWait, type IrtJob } from '@/lib/iremotech'
import { claudeStatus } from '@/lib/claude'
import { loadDevContainers, saveDevContainers, updateDevContainers, addDevContainer, removeDevContainer, loadStoryLink, saveStoryLink, setContainerScope, pullContainers, subscribeContainers, containersWrittenAt } from '@/lib/irtContainers'
import { startRun, cancelRun } from '@/lib/runStore'
import { folderMedia, isStoryOnlyFolder, loadBankSummary, type BankSummary } from '@/lib/flowEngine'
import BankPicker, { type PickerResult } from '@/components/BankPicker'
import { themeFor } from '@/lib/theme'
import { confirmDialog, toast } from '@/lib/ui'
import IrtKeyForm from '@/components/IrtKeyForm'
import { UnderlineTabs } from '@/components/Kit'
import { createStatusGate, accountLimited, fmtWait, STATUS_AGENCY_PER_HOUR } from '@/lib/irtStatusGate'
import { phoneFileNames, withExt } from '@/lib/irtFileNames'
// lectures de statut lancées depuis ce PC : au plus 48 par heure (iRemoTech : 50 comptes par heure pour l'agence)
const pcStatusGate = createStatusGate()

const BLOW_THEME = themeFor('blowsome')

// Style « SaaS épuré » : surfaces plates neutres ; l'or iRemoTech reste un accent discret
// (sélection, cases cochées, interrupteurs, petites pastilles).
const GOLD = '#E9C46A', INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#7C7C86'
const EDGE = 'rgba(255,255,255,0.07)', FIELD_EDGE = 'rgba(255,255,255,0.09)', FIELD_BG = '#161618'
const MONO = "'JetBrains Mono',monospace"
const SEL_BG = 'rgba(255,255,255,0.07)', SEL_EDGE = 'rgba(233,196,106,0.45)'
type VidRef = { id: string; title: string; storage_path: string | null; file_url: string | null; used_count?: number }
export type IrtTab = 'home' | 'setup' | 'phones' | 'igaccounts' | 'posting' | 'story' | 'warmup' | 'account' | 'comptes' | 'resultats' | 'serveur' | 'presets'

const card: CSSProperties = { background: 'linear-gradient(180deg, #131316 0%, #101012 100%)', border: `1px solid ${EDGE}`, borderRadius: 14, padding: 18, marginBottom: 14, boxShadow: '0 1px 0 rgba(255,255,255,0.03) inset, 0 12px 32px -22px rgba(0,0,0,0.9)' }
// Boutons alignés sur <Btn> (lib/ui) : ghost = bordé neutre, `gold` = primaire clair.
const btn: CSSProperties = { height: 32, padding: '0 12px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: '#E4E4E7', whiteSpace: 'nowrap' }
const gold: CSSProperties = { ...btn, background: '#EDEDEF', color: '#0A0A0B', border: '1px solid #EDEDEF' }
const inp: CSSProperties = { height: 32, padding: '0 10px', borderRadius: 8, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK, fontSize: 13, outline: 'none', boxSizing: 'border-box' }
// mini-étiquette d'état dans une pastille de compte (NEW, SETUP, CTA, REEL ×2…)
// NEW « moins de 24 h » = vert PLEIN avec un point (vraiment tout récent) ; NEW « moins de 3 jours » = bleu en simple
// contour : les deux niveaux se distinguent d'un coup d'œil (demande du propriétaire, 30/11/2026)
const NEW_1D: CSSProperties = { color: '#04220F', background: '#4ADE80', boxShadow: '0 0 0 2px rgba(74,222,128,0.25)' }
const NEW_3D: CSSProperties = { color: '#93C5FD', background: 'transparent', boxShadow: 'inset 0 0 0 1px rgba(96,165,250,0.7)' }
const TAG: CSSProperties = { display: 'inline-flex', alignItems: 'center', height: 16, padding: '0 5px', borderRadius: 4, fontSize: 9.5, fontWeight: 800, letterSpacing: '.04em', whiteSpace: 'nowrap' }
const lbl: CSSProperties = { fontSize: 12, fontWeight: 500, color: MUTED }
const seg: CSSProperties = { display: 'inline-flex', gap: 2, padding: 3, borderRadius: 10, background: '#111113', border: `1px solid ${EDGE}` }
const pill: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 7, height: 28, padding: '0 11px', borderRadius: 99, background: '#141416', border: `1px solid ${EDGE}`, fontSize: 12.5, color: '#C4C4CC', fontVariantNumeric: 'tabular-nums' }
const logBox: CSSProperties = { padding: 12, borderRadius: 10, background: '#0D0D0F', border: `1px solid ${EDGE}`, overflowY: 'auto', fontFamily: MONO, fontSize: 11, lineHeight: 1.6, color: '#A1A1AA', whiteSpace: 'pre-wrap' }

/** Lignes de progression tirées du journal : `[iPhone·container] message` → statut + dernière étape. */
export function progressRows(logs: string[]): { tag: string; state: 'run' | 'ok' | 'fail' | 'skip'; last: string }[] {
  const m = new Map<string, { state: 'run' | 'ok' | 'fail' | 'skip'; last: string }>()
  for (const raw of logs) {
    const line = raw.replace(/^\n+/, '')
    const t = line.match(/^\[([^\]]+)\]\s*(.*)$/)
    if (!t) continue
    const [, tag, msg] = t
    const retry = /nouvel essai|on recommence|→ page suivante/i.test(msg)
    const state = retry ? 'run' : /✅|✓/.test(msg) ? 'ok' : /⏭.*(passé|déjà connecté)/i.test(msg) ? 'skip' : /✗|❌/.test(msg) ? 'fail' : (m.get(tag)?.state === 'run' || !m.has(tag) ? 'run' : m.get(tag)!.state)
    m.set(tag, { state, last: msg.replace(/^[^\p{L}\d«(]+/u, '').slice(0, 140) })
  }
  return [...m.entries()].map(([tag, v]) => ({ tag, ...v }))
}

function H({ title, sub, right, image }: { title: string; sub?: string; right?: ReactNode; image?: string }) {
  if (image) return (
    <div className="sf-hero" style={{ position: 'relative', overflow: 'hidden', isolation: 'isolate', borderRadius: 18, border: '1px solid rgba(255,255,255,0.08)', minHeight: 150, display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', padding: '22px 26px', marginBottom: 18, background: '#0E0E10' }}>
      <img src={`${import.meta.env.BASE_URL}${image.replace(/^\//, '')}`} alt="" aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -2, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '60% 50%' }} />
      <span aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -1, background: 'linear-gradient(90deg, rgba(10,10,11,.95) 0%, rgba(10,10,11,.8) 42%, rgba(10,10,11,.3) 80%, rgba(10,10,11,.45) 100%)' }} />
      <div className="sf-hero-txt" style={{ flex: 1, minWidth: 0, maxWidth: 680 }}>
        <div className="sf-m-hide" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 7px', borderRadius: 4, background: 'rgba(24,24,27,.8)', border: '1px solid rgba(255,255,255,0.1)', color: GOLD, fontSize: 11.5, fontWeight: 600, marginBottom: 10 }}>iRemoTech · Studio</div>
        <h1 style={{ margin: 0, fontSize: 'clamp(28px, 3.4vw, 40px)', fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.05, color: '#F4F4F5' }}>{title}</h1>
        {sub && <p className="sf-m-hide" style={{ margin: '8px 0 0', fontSize: 14.5, color: '#C4C4CC', lineHeight: 1.5 }}>{sub}</p>}
      </div>
      {right}
    </div>
  )
  return (
    <div className="sf-hero sf-hero-plain" style={{ display: 'flex', alignItems: 'flex-end', gap: 12, marginBottom: 22, flexWrap: 'wrap' }}>
      <div className="sf-hero-txt" style={{ flex: 1, minWidth: 0 }}>
        <div className="sf-m-hide" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 7px', borderRadius: 4, background: '#18181B', border: '1px solid rgba(255,255,255,0.08)', color: GOLD, fontSize: 11.5, fontWeight: 600, marginBottom: 10 }}>iRemoTech · Studio</div>
        <h1 style={{ margin: 0, fontSize: 'clamp(28px, 3.2vw, 38px)', fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.05, color: '#F4F4F5' }}>{title}</h1>
        {sub && <p className="sf-m-hide" style={{ margin: '8px 0 0', fontSize: 14.5, color: '#8B8B94', lineHeight: 1.5, maxWidth: 720 }}>{sub}</p>}
      </div>
      {right}
    </div>
  )
}
function Toggle({ on, onClick, label, sub }: { on: boolean; onClick: () => void; label: string; sub?: string }) {
  return (
    <div onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 11, cursor: 'pointer', padding: '11px 13px', borderRadius: 10, background: on ? 'rgba(233,196,106,0.05)' : 'rgba(255,255,255,0.015)', border: `1px solid ${on ? 'rgba(233,196,106,0.28)' : EDGE}`, transition: 'background .15s, border-color .15s' }} className="pol-row">
      <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: on ? 'flex-end' : 'flex-start', width: 38, height: 22, padding: 2, borderRadius: 99, background: on ? GOLD : 'rgba(255,255,255,0.12)', transition: 'background .15s' }}>
        <span style={{ width: 18, height: 18, borderRadius: 99, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.4)' }} />
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 500, color: INK }}>{label}</span>
        {sub && <span style={{ display: 'block', fontSize: 12, color: MUTED, marginTop: 2 }}>{sub}</span>}
      </span>
    </div>
  )
}

/** Même contenu (petits objets : liste des iPhones, comptes, liens). */
const sameJson = (a: unknown, b: unknown) => { try { return JSON.stringify(a) === JSON.stringify(b) } catch { return false } }
export function BlowAutoPilot({ user, org, tab, onTab, isSuperAdmin = false }: { user: User; org: OrgState; tab?: IrtTab; onTab?: (t: IrtTab) => void; /** admin ScaleFlow : seul à pouvoir cacher un Reel de la vue Reels */ isSuperAdmin?: boolean }) {
  const { currentOrg } = org
  const irt = useIremotech(user, org)
  setContainerScope(currentOrg?.id ?? null, user.id)   // containers partagés de l'espace courant
  // Onglet contrôlé par la nav de l'infra (tab/onTab) ; sinon état interne (mode autonome).
  const [localTab, setLocalTab] = useState<IrtTab>('phones')
  const curTab = onTab ? (tab ?? 'phones') : localTab
  const goTab = (t: IrtTab) => { if (onTab) onTab(t); else setLocalTab(t) }
  const [devices, setDevices] = useState<IrtDevice[]>([])
  const [usage, setUsage] = useState<IrtUsage | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const [sel, setSel] = useState<Set<string>>(new Set())            // téléphones sélectionnés
  const [conts, setConts] = useState<Record<string, string[]>>({})   // containers connus par téléphone
  // comptes des iPhones lus une 1re fois (ils arrivent APRÈS la liste des iPhones : sans ce repère, la page affichait
  // « 0 compte » puis les vrais chiffres 2 secondes plus tard)
  const [contsReady, setContsReady] = useState(false)
  const [selConts, setSelConts] = useState<Record<string, Set<string>>>({}) // containers cochés par téléphone
  // Échecs du dernier lancement (compte par iPhone) → bouton « Relancer les échecs » (relance SEULEMENT ceux-là)
  const [lastFail, setLastFail] = useState<{ kind: 'reel' | 'story' | 'carousel' | 'setup'; map: Record<string, string[]> } | null>(null)
  const [newC, setNewC] = useState<Record<string, string>>({})       // saisie « ajouter container »

  const [reelPool, setReelPool] = useState<VidRef[]>([])   // pool vidéos (Posting)
  const [storyPool, setStoryPool] = useState<VidRef[]>([]) // pool photos (Story)
  const [photoPool, setPhotoPool] = useState<VidRef[]>([]) // pool photos (Posting › Carrousel)
  const [picker, setPicker] = useState<null | 'reel' | 'story' | 'storyVid' | 'photo'>(null)
  // Posting : Reel (vidéo) ou Carrousel photo (post feed de N photos)
  // Posting = un seul onglet, sous-onglets Reels / Carrousel / Story CTA (comme le Posting GeeLark)
  const [storySub, setStorySub] = useState(false)
  const [postType, setPostTypeS] = useState<'reel' | 'carousel'>(() => { try { return localStorage.getItem('sf-irt-post-type') === 'carousel' ? 'carousel' : 'reel' } catch { return 'reel' } })
  const setPostType = (v: 'reel' | 'carousel') => { setPostTypeS(v); try { localStorage.setItem('sf-irt-post-type', v) } catch { /* ignore */ } }
  const [carCount, setCarCountS] = useState<number>(() => { try { const n = Number(localStorage.getItem('sf-irt-car-count')); return n >= 2 && n <= CAROUSEL_MAX ? n : 3 } catch { return 3 } })
  const setCarCount = (n: number) => { setCarCountS(n); try { localStorage.setItem('sf-irt-car-count', String(n)) } catch { /* ignore */ } }
  const [carMusic, setCarMusicS] = useState<boolean>(() => { try { return localStorage.getItem('sf-irt-car-music') !== '0' } catch { return true } })
  const setCarMusic = (v: boolean) => { setCarMusicS(v); try { localStorage.setItem('sf-irt-car-music', v ? '1' : '0') } catch { /* ignore */ } }
  // Source des médias : choix à la main (pool) ou un DOSSIER de la Banque, lu au lancement
  // (les vidéos ajoutées depuis sont prises). Retenu par onglet.
  type Src = { mode: 'pick' | 'folder'; folder: string }
  type SrcKey = 'reel' | 'story' | 'photo'
  const loadSrc = (k: SrcKey): Src => {
    try { const v = JSON.parse(localStorage.getItem(`sf-irt-src-${k}`) ?? 'null'); if (v && (v.mode === 'pick' || v.mode === 'folder')) return { mode: v.mode, folder: String(v.folder ?? '') } } catch { /* ignore */ }
    return { mode: 'pick', folder: '' }
  }
  const [reelSrc, setReelSrc] = useState<Src>(() => loadSrc('reel'))
  const [storySrc, setStorySrc] = useState<Src>(() => loadSrc('story'))
  const [photoSrc, setPhotoSrc] = useState<Src>(() => loadSrc('photo'))
  const setSrc = (k: SrcKey, v: Src) => { (k === 'story' ? setStorySrc : k === 'photo' ? setPhotoSrc : setReelSrc)(v); try { localStorage.setItem(`sf-irt-src-${k}`, JSON.stringify(v)) } catch { /* ignore */ } }
  const [bankSum, setBankSum] = useState<BankSummary | null>(null)
  const [captionPool, setCaptionPool] = useState('')
  // Description : mes légendes (une par ligne) OU générées par l'IA selon le marché (prompt FR / US / DE)
  const [capMode, setCapMode] = useState<'pool' | 'ai'>(() => { try { return localStorage.getItem('sf-irt-cap-mode') === 'ai' ? 'ai' : 'pool' } catch { return 'pool' } })
  const [capMarket, setCapMarket] = useState<Market>(() => { try { const v = localStorage.getItem('sf-irt-cap-market'); return v === 'us' || v === 'de' ? v : 'fr' } catch { return 'fr' } })
  const [capPreview, setCapPreview] = useState<string[]>([])
  // Story CTA : textes du sticker générés par IA (prompt du marché) ou pris dans le pool
  const [ctaMode, setCtaMode] = useState<'pool' | 'ai'>(() => { try { return localStorage.getItem('sf-irt-cta-mode') === 'ai' ? 'ai' : 'pool' } catch { return 'pool' } })
  const [ctaPreview, setCtaPreview] = useState<string[]>([])
  const [ctaBusy, setCtaBusy] = useState(false)
  const [ctaPromptOpen, setCtaPromptOpen] = useState(false)
  const [ctaDraft, setCtaDraft] = useState('')
  const [capBusy, setCapBusy] = useState(false)
  const [promptOpen, setPromptOpen] = useState(false)
  const [promptDraft, setPromptDraft] = useState('')
  // Journaux des lancements : gardés dans le navigateur (20 derniers) pour savoir APRÈS COUP pourquoi un post a échoué
  const [runHistory, setRunHistory] = useState<{ at: number; title: string; logs: string[] }[]>(() => { try { return JSON.parse(localStorage.getItem('sf-irt-run-logs') ?? '[]') } catch { return [] } })
  const wasRunning = useRef(false)
  // localisation selon le marché du compte (une grande ville du pays, au hasard) sur les Reels / carrousels
  // Session de publication par iPhone : N posts max, et au moins X min entre deux posts passées à scroller
  // (enchaîner les posts sans activité = comportement de robot)
  const [sessMax, setSessMax] = useState(() => { try { return Math.max(1, Math.min(50, Number(localStorage.getItem('sf-irt-sess-max')) || 1)) } catch { return 1 } }) // 1 par défaut (demande de l'équipe)
  const [gapMin, setGapMin] = useState(() => { try { return Math.max(1, Math.min(30, Number(localStorage.getItem('sf-irt-gap-min')) || 3)) } catch { return 3 } }) // 3 min de scroll par défaut
  const [gapScroll, setGapScroll] = useState(() => { try { return localStorage.getItem('sf-irt-gap-scroll') !== '0' } catch { return true } })
  // Story CTA : chaque photo du dossier sert UNE fois (supprimée de la Banque après publication) + métadonnées uniques
  // Reels / carrousels : média supprimé de la Banque une fois publié (décoché par défaut)
  // publié = retiré de la Banque (corbeille, 7 j) — ACTIVÉ par défaut (demande de l'équipe, 25/11/2026)
  // (état déclaré ICI, en haut, avec les autres : un useState placé après un « return » fait planter la page — React #310)
  // Comptes en pastilles COMPACTES dans les écrans de lancement (avec 300 comptes la liste était interminable) : NEW,
  // 🎬 n, 🔗, ⚠ — le détail en toutes lettres au survol, ou avec « Détails »
  const [chipDense, setChipDense] = useState(() => { try { return localStorage.getItem('sf-irt-chip-dense') !== '0' } catch { return true } })
  // Story CTA : liste « lien de chaque compte » dépliée ou non (null = automatique : dépliée seulement s'il manque un lien)
  const [linksOpen, setLinksOpen] = useState<boolean | null>(null)
  // iPhones en panne pendant un lancement sur ce PC (hors ligne, verrouillé) : alerte rouge qui reste affichée
  const [phoneIssues, setPhoneIssues] = useState<{ name: string; why: string }[]>([])
  const phoneDown = (name: string, why: string) => { setPhoneIssues(l => l.some(x => x.name === name) ? l : [...l, { name, why }]); toast(`🚨 ${name} : ${why}`, 'bad') }
  // Reel d'essai (« Trial ») : montré d'abord aux non-abonnés — compte professionnel requis, sinon rien n'est publié
  const [reelTrial, setReelTrial] = useState(() => { try { return localStorage.getItem('sf-irt-reel-trial') === '1' } catch { return false } })
  const [reelOnce, setReelOnce] = useState(() => { try { return localStorage.getItem('sf-irt-reel-once2') !== '0' } catch { return true } })
  const [storyUnique, setStoryUnique] = useState(() => { try { return localStorage.getItem('sf-irt-story-unique') !== '0' } catch { return true } })
  // Setup compte : photo de profil générée + bio selon le marché du compte
  const [setupPfp, setSetupPfp] = useState(true)
  const [setupBio, setSetupBio] = useState(true)
  const [setupPro, setSetupPro] = useState(false)   // setup : passer le compte en compte professionnel (Creator)
  const [setupLink, setSetupLink] = useState(false) // setup : lien CTA du compte ajouté dans les liens du profil (lien en bio)
  const [setupLinkReplace, setSetupLinkReplace] = useState(false) // … en remplaçant un autre lien déjà en bio
  const [trialReel, setTrialReel] = useState<TrialReel | null>(null)   // Reel gagnant à relancer en Reels d'essai (fenêtre ouverte)
  const [capLocation, setCapLocation] = useState(() => { try { return localStorage.getItem('sf-irt-cap-location') !== '0' } catch { return true } })
  // marché de chaque compte (`${dev}::${cible}`) ; absent = marché par défaut (capMarket)
  // Réglages PARTAGÉS dans l'espace (groupes, marché par iPhone / compte, liens CTA, pool de textes CTA) : lib/irtTeam
  const teamScope = { orgId: currentOrg?.id ?? null, userId: user.id }
  const [team, setTeam] = useState<IrtTeam>(() => loadTeamCache(teamScope))
  // type de l'iPhone : marqué « Jailbreak » à la main par l'équipe (prioritaire), sinon déduit de sa liste
  const kindOf = (dev: string): 'normal' | 'jb' | null => team.jb.includes(dev) ? 'jb' : phoneKind(conts[dev])
  // Données PRÊTES : réglages d'équipe, stats et résultats lus une 1re fois dans l'espace partagé. Avant, les chiffres
  // s'affichaient avec ce que le navigateur avait gardé, puis changeaient 2 secondes plus tard (« les stats bug »,
  // demande du 30/11/2026) → tant que ce n'est pas prêt, les écrans montrent un chargement, pas des chiffres provisoires.
  const [teamReady, setTeamReady] = useState(false)
  useEffect(() => {
    let alive = true
    setTeam(loadTeamCache(teamScope))
    // même objet quand rien n'a changé (sinon tous les calculs des comptes repartaient chaque minute)
    const pull = () => void pullTeam(teamScope).then(t => { if (!alive) return; if (t) setTeam(cur => sameJson(cur, t) ? cur : t); setTeamReady(true) }, () => { if (alive) setTeamReady(true) })
    pull()
    const t = setInterval(pull, 60_000)
    const slow = setTimeout(() => { if (alive) setTeamReady(true) }, 6_000)   // réseau lent : on n'attend pas sans fin
    return () => { alive = false; clearInterval(t); clearTimeout(slow) }
  }, [currentOrg?.id, user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // Liens CTA AUTOMATIQUES (demande du propriétaire, 01/12/2026) : un domaine réglé une fois pour l'espace, et chaque
  // compte « @… » a tout seul le lien `domaine/nomducompte` — les nouveaux comptes aussi. Rangé à part (irtLinksStore).
  const [cta, setCta] = useState(() => cachedCta(teamScope))
  useEffect(() => {
    let alive = true
    const pull = () => void pullCta(teamScope).then(c => { if (alive && c) setCta(cur => sameJson(cur, c) ? cur : c) }, () => undefined)
    pull(); const t = setInterval(pull, 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [currentOrg?.id, user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // domaines des liens CTA : un par marché + un par défaut, enregistrés une fois pour l'équipe ; chaque compte prend
  // celui de SON marché (le sien, sinon celui de son iPhone)
  const anyDomain = hasDomain(cta)
  const domainOf = (dev: string, c: string) => { const x = devices.find(d => d.public_id === dev); return domainFor(cta, accountMarket(team, dev, c, x ? deviceLabel(x) : null), dev, team.groups[dev]) }
  const saveDomains = (next: Pick<CtaDomain, 'domain' | 'domains' | 'phones' | 'groups'>) => {
    setCta(c => ({ ...c, ...next, at: Date.now() }))
    void saveCta(teamScope, next, myName).then(r => { setCta(r.cta); toast(r.shared ? (hasDomain(r.cta) ? 'Domaines des liens enregistrés pour toute l’équipe' : 'Liens automatiques coupés') : 'Enregistré sur ce navigateur seulement (synchro équipe indisponible).', r.shared ? 'ok' : 'bad') })
  }
  const editTeam = (change: (t: IrtTeam) => void) => {
    setTeam(t => { const n = structuredClone(t); change(n); return n })
    void updateTeam(teamScope, change).then(r => { setTeam(r.team); if (!r.shared) toast('Enregistré sur ce navigateur seulement (synchro équipe indisponible).', 'bad') })
  }
  // Stats Instagram (HikerAPI) de chaque compte « @… » : relues au plus 1 fois / 24 h (au chargement, après chaque détection
  // des comptes) et à la demande ; partagées dans l'agence (team.igstats)
  const statsBusy = useRef(false)
  // stats partagées dans une ligne À PART (les anciennes versions de ScaleFlow ne peuvent plus les effacer)
  const [igstats, setIgstats] = useState<Record<string, IgStat>>(() => mergeStats(team.igstats, loadStatsCache(teamScope)))
  const igRef = useRef(igstats); igRef.current = igstats
  const [statsReady, setStatsReady] = useState(false)
  // relecture des stats en cours (automatique ou à la demande) : affichée, pour que les chiffres qui bougent s'expliquent
  const [statsProg, setStatsProg] = useState<{ done: number; total: number } | null>(null)
  useEffect(() => {
    let alive = true
    // FUSION, jamais de remplacement : une lecture partagée plus ancienne que ce qui est déjà à l'écran (stats qu'on
    // vient de lire, pas encore enregistrées) ne fait pas revenir les chiffres en arrière
    const merge = (st: Record<string, IgStat>) => { if (alive) setIgstats(cur => mergeStats(cur, st)) }
    const pull = () => void pullIgStats(teamScope).then(st => {
      if (!alive) return
      setStatsReady(true)
      if (!st) return
      // reprise des stats encore rangées dans les réglages d'équipe (ancien emplacement), une fois
      const old = teamRef.current.igstats
      const missing = Object.fromEntries(Object.entries(old).filter(([k, v]) => !st[k] || Date.parse(v.at) > Date.parse(st[k].at)))
      if (Object.keys(missing).length) void saveIgStats(teamScope, missing).then(merge)
      else merge(st)
    }, () => { if (alive) setStatsReady(true) })
    // relue toutes les 5 min, et seulement quand iRemoTech est à l'écran (ligne de 1 à 2 Mo) ; aussitôt au retour
    pull(); const t = setInterval(() => { if (onScreenRef.current && document.visibilityState === 'visible') pull() }, 5 * 60_000)
    // réseau lent : au bout de 6 s on affiche ce qu'on a (cache du navigateur) plutôt qu'un chargement sans fin
    const slow = setTimeout(() => { if (alive) setStatsReady(true) }, 6_000)
    return () => { alive = false; clearInterval(t); clearTimeout(slow) }
  }, [currentOrg?.id, user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // Statut Instagram des comptes (lu chaque matin par le scan du serveur, rangé pour tout l'espace) : la page ne fait que
  // le LIRE — cache du navigateur tout de suite, puis la ligne partagée ; fusion « la lecture la plus récente gagne »
  const [igStatusShared, setIgStatusShared] = useState<Record<string, IgStatusRaw>>(() => cachedIgStatus(teamScope))
  const [statusReady, setStatusReady] = useState(false)
  // comptes passés en professionnel par ScaleFlow (Setup) : affichés « PRO » sans attendre le prochain statut Instagram
  const [proMarks, setProMarks] = useState<ProMarks>(() => cachedProMarks(teamScope))
  // liens mis en bio par ScaleFlow (pastille « 🔗 en bio » tout de suite, sans attendre les stats)
  const [bioMarks, setBioMarks] = useState<BioMarks>(() => cachedBioMarks(teamScope))
  // pages GetMySocial des liens CTA (existe / Bridge), lues par le relais ; null = pas lues (pas de clé GetMySocial…)
  const [gms, setGms] = useState<GmsMap | null>(null)
  const gmsRead = useRef<{ sig: string; at: number }>({ sig: '', at: 0 })
  // winners repostés chaque jour, en premier, tant qu'ils marchent (état partagé de l'espace — irtWinnerRepost.ts)
  const [repostState, setRepostState] = useState<RepostState>(() => cachedReposts(teamScope))
  const [driftOpen, setDriftOpen] = useState(false)   // détail du bandeau « Liste des comptes pas à jour » (Suivi)
  const [seenSt, setSeenSt] = useState<SeenState | null>(null)   // comptes vus à l'écran (ligne partagée __sf_seen__)
  const autoSynced = useRef(new Map<string, number>())   // « iPhone:heure de la lecture » → fois recalé tout seul (3 au plus par lecture)
  const repostRef = useRef(repostState); repostRef.current = repostState
  // Story CTA réservée aux comptes éligibles : réglage commun à l'espace + comptes éligibles à vie (irtStoryGate.ts)
  const [storyGate, setStoryGate] = useState<StoryGate>(() => cachedGate(teamScope))
  const gateRef = useRef(storyGate); gateRef.current = storyGate
  const editGate = (fn: (g: StoryGate) => StoryGate) => { const g = fn(gateRef.current); setStoryGate(g); void saveGate(teamScope, g).then(x => setStoryGate(prev => sameJson(prev, x) ? prev : x)) }
  useEffect(() => {
    let alive = true
    const pull = () => void pullReposts(teamScope).then(st => { if (alive && st) setRepostState(st) }, () => undefined)
    pull(); const t = setInterval(pull, 5 * 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [currentOrg?.id, user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const editReposts = (fn: (st: RepostState) => RepostState) => { const st = fn(repostRef.current); setRepostState(st); void saveReposts(teamScope, st).then(setRepostState) }
  useEffect(() => {
    let alive = true
    const pull = () => {
      void pullProMarks(teamScope).then(m => { if (alive && m) setProMarks(m) }, () => undefined)
      void pullBioMarks(teamScope).then(m => { if (alive && m) setBioMarks(prev => sameJson(prev, m) ? prev : m) }, () => undefined)
      void pullGate(teamScope).then(g => { if (alive && g) setStoryGate(prev => sameJson(prev, g) ? prev : g) }, () => undefined)
    }
    pull(); const t = setInterval(pull, 5 * 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [currentOrg?.id, user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // un compte qui vient de faire un Reel au seuil est noté éligible pour toujours (les stats ne gardent que 12 Reels)
  useEffect(() => {
    const g = harvestGate(gateRef.current, igstats, Date.now())
    if (g !== gateRef.current) { gateRef.current = g; setStoryGate(g); void saveGate(teamScope, g).then(x => setStoryGate(prev => sameJson(prev, x) ? prev : x)) }
  }, [igstats]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let alive = true
    const pull = () => void pullIgStatus(teamScope).then(st => { if (!alive) return; setStatusReady(true); if (st) setIgStatusShared(cur => mergeStatus(cur, st)) }, () => { if (alive) setStatusReady(true) })
    pull(); const t = setInterval(pull, 5 * 60_000)
    const slow = setTimeout(() => { if (alive) setStatusReady(true) }, 6_000)
    return () => { alive = false; clearInterval(t); clearTimeout(slow) }
  }, [currentOrg?.id, user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const teamRef = useRef(team); teamRef.current = team
  const healthAt = useRef(0)   // dernier contrôle du solde des API de stats (gratuit, au plus toutes les 30 min)
  const refreshIgStats = async (force = false, only?: string[], api: StatsApi = 'hiker'): Promise<number> => {
    if (!irt.key || statsBusy.current) return 0
    // iPhones jailbreak exclus des stats (demande du 27/11/2026)
    const all = (only ?? Object.entries(conts).filter(([d]) => kindOf(d) !== 'jb').flatMap(([, l]) => l)).filter(c => c.startsWith('@'))
    // relit d'abord les stats PARTAGÉES : un compte déjà lu par un collègue (autre PC) aujourd'hui n'est pas relu
    if (!force) { const st = await pullIgStats(teamScope).catch(() => null); if (st) { igRef.current = mergeStats(igRef.current, st); setIgstats(cur => mergeStats(cur, st)) } }
    // Des « introuvables » lus ces dernières 24 h ? On demande au relais si HikerAPI a encore du crédit (gratuit, au plus
    // toutes les 30 min) : un solde épuisé était lu « compte introuvable » (25/12/2026, les 110 comptes d'un coup).
    if (!force && api === 'hiker' && hasRecentMissing(all, igRef.current) && Date.now() - healthAt.current > 30 * 60_000) { healthAt.current = Date.now(); await checkStatsHealth(irt.key) }
    // … ceux lus AVANT le début de la panne sont relus (par Trendlytic, puisque HikerAPI est à sec), même s'ils viennent
    // d'être essayés ; après un essai raté, pas plus d'une fois par 30 min
    const down = hikerDownSince(), nowMs = Date.now()
    const doubt = force ? [] : doubtfulMissing(all, igRef.current, down).filter(u => { const t = triedAt(u); return !t || t < down || nowMs - t > 30 * 60_000 })
    const todo = [...new Set([...staleAccounts(all, igRef.current, nowMs, force).filter(u => force || !recentlyTried(u)), ...doubt])]
    if (!todo.length) return 0
    statsBusy.current = true
    let done = 0
    setStatsProg({ done: 0, total: todo.length })
    // enregistrées par paquets de 40 comptes (avant : la ligne partagée entière — 1 à 2 Mo — relue et réécrite tous les
    // 8 comptes, ~38 fois pour 300 comptes — audit du 07/12/2026)
    let pending: Record<string, IgStat> = {}, nb = 0
    const flush = () => {
      if (!Object.keys(pending).length) return
      const b = pending; pending = {}
      void saveIgStats(teamScope, b).then(st => setIgstats(cur => mergeStats(cur, st)))
    }
    try {
      await fetchIgStats(irt.key, todo, (batch, asked) => {
        done = Math.min(todo.length, done + asked); setStatsProg({ done, total: todo.length })
        setIgstats(cur => mergeStats(cur, batch))
        Object.assign(pending, batch); if (++nb % 5 === 0) flush()
      }, api)
    } finally { flush(); statsBusy.current = false; setStatsProg(null) }
    return todo.length
  }
  const contsCount = Object.values(conts).flat().filter(c => c.startsWith('@')).length
  useEffect(() => {
    if (!irt.key || !contsCount) return
    const t = setTimeout(() => void refreshIgStats(false), 8_000)
    const h = setInterval(() => void refreshIgStats(false), 30 * 60_000)
    const vis = () => { if (document.visibilityState === 'visible') void refreshIgStats(false) }
    document.addEventListener('visibilitychange', vis)
    return () => { clearTimeout(t); clearInterval(h); document.removeEventListener('visibilitychange', vis) }
  }, [irt.key, contsCount]) // eslint-disable-line react-hooks/exhaustive-deps
  // Âge d'un compte / container : la date la plus récente connue parmi 1re apparition suivie par ScaleFlow, lecture
  // iRemoTech (list_accounts : 1re lecture qui le contient) et création par ScaleFlow (comptes créés, containers compris)
  // Depuis combien de jours le compte est connecté : date exacte (création ScaleFlow / apparition entre deux lectures /
  // 1re apparition suivie) sinon minimum (plus ancienne lecture iRemoTech qui le contient, gardé pour l'agence)
  // Résultats GARDÉS (audit du 07/12/2026) : ces fonctions étaient appelées ~10 fois par compte à chaque affichage
  // (300 comptes → ~3000 recherches dans les comptes créés et les lectures iRemoTech, 100 à 400 ms par affichage).
  // Le cache repart à zéro quand une de leurs données change, et toutes les 10 min (les « jours » avancent).
  const ageMemo = useRef<{ deps: unknown[]; map: Map<string, unknown> }>({ deps: [], map: new Map() })
  const memoAcct = <T,>(k: string, f: () => T): T => {
    const deps = [createdAccts, irtJobs, team, capMarket, Math.floor(Date.now() / 600_000)]
    const m = ageMemo.current
    if (deps.some((d, i) => d !== m.deps[i])) { m.deps = deps; m.map = new Map() }
    if (m.map.has(k)) return m.map.get(k) as T
    const v = f(); m.map.set(k, v); return v
  }
  const connOf = (dev: string, c: string) => memoAcct(`c\u0000${dev}\u0000${c}`, () => connRaw(dev, c))
  const connRaw = (dev: string, c: string) => {
    if (c.startsWith('@')) {
      const u = c.slice(1).toLowerCase(), k = `${dev}::@${u}`
      // EXACT seulement : créé par ScaleFlow, ou apparu entre deux lectures iRemoTech. La 1re fois que ScaleFlow le voit
      // n'est qu'un MINIMUM (un vieux compte vu pour la 1re fois aujourd'hui n'est pas « nouveau » — vu le 26/11/2026)
      const created = createdAccts.find(a => a.ok && a.username?.toLowerCase() === u)?.at ?? 0
      const exact = Math.max(created, accountAddedAt(irtJobs[dev] ?? [], u) ?? 0) || null
      const seen = [team.since[k], team.added[k], accountFirstSeenAt(irtJobs[dev] ?? [], u)].filter((x): x is number => !!x && x > 1)
      return connectedFor(exact, seen.length ? Math.min(...seen) : null)
    }
    const made = createdAccts.filter(a => a.ok && a.device === dev && a.container === c).reduce((m, a) => Math.max(m, a.at), 0)
    return connectedFor(made || null, null)
  }
  const ageOf = (dev: string, c: string): AgeTier | null => memoAcct(`a\u0000${dev}\u0000${c}`, () => ageRaw(dev, c))
  const ageRaw = (dev: string, c: string): AgeTier | null => {
    if (c.startsWith('@')) {
      // badge d'âge (🆕 < 1 j…) : d'après le nombre de jours affiché (date exacte, sinon 1re fois vu sur le téléphone) ;
      // jamais pour un compte marqué « déjà là avant » par l'équipe
      if (team.oldAccs.includes(`${dev}::${c.toLowerCase()}`)) return null
      const cf = connOf(dev, c)
      return cf ? ageTier(Date.now() - cf.days * 86400_000 - 3600_000) : null
    }
    const made = createdAccts.filter(a => a.ok && a.device === dev && a.container === c).reduce((m, a) => Math.max(m, a.at), 0)
    return ageTier(made)
  }

  // marché de chaque compte (`${dev}::${cible}`) ; absent = marché de l'iPhone, sinon marché par défaut (capMarket)
  const marketOf = (dev: string, c: string): Market => memoAcct(`m\u0000${dev}\u0000${c}`, () => team.acctMarkets[`${dev}::${c}`] ?? loadTargetMarket(dev, c) ?? teamMarketOf(team, dev, c, capMarket))
  const setTargetMarket = (dev: string, c: string, m: Market | null) => { saveTargetMarket(dev, c, m); editTeam(t => { if (m) t.acctMarkets[`${dev}::${c}`] = m; else delete t.acctMarkets[`${dev}::${c}`] }) }
  const setPhoneMarket = (dev: string, m: Market | null) => editTeam(t => { if (m) t.markets[dev] = m; else delete t.markets[dev] })
  const setPhoneJb = (dev: string, on: boolean) => editTeam(t => { t.jb = on ? [...new Set([...t.jb, dev])] : t.jb.filter(x => x !== dev) })
  // changer le groupe d'un iPhone ne lui retire jamais son marché (marché deviné d'après l'ancien groupe → figé)
  const labelOfDev = (dev: string) => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : null }
  const setPhoneGroup = (dev: string, g: string) => editTeam(t => setGroupKeepMarket(t, dev, g, labelOfDev(dev)))
  const createGroup = (name: string) => { const g = name.trim(); if (g) editTeam(t => { if (!t.groupNames.includes(g)) t.groupNames.push(g) }) }
  const deleteGroup = (g: string) => editTeam(t => { t.groupNames = t.groupNames.filter(x => x !== g); for (const [d, x] of Object.entries(t.groups)) if (x === g) setGroupKeepMarket(t, d, null, labelOfDev(d)) })
  const [newGroup, setNewGroup] = useState<string | null>(null)   // champ « Créer un groupe » ouvert
  const pendingGroupPhone = useRef<string | null>(null)            // iPhone à mettre dans le groupe qu'on crée
  const submitNewGroup = (name: string) => { const g = name.trim(); if (g) { createGroup(g); if (pendingGroupPhone.current) setPhoneGroup(pendingGroupPhone.current, g) } pendingGroupPhone.current = null; setNewGroup(null) }
  // Posting Reels SUR LE SERVEUR (PC éteint) : la session est envoyée dans la file au lieu de tourner dans cette page.
  // Case « ☁ Sur le serveur » : Reels, carrousel, Story CTA, setup et warm-up (réaffichée le 29/11/2026, demande du propriétaire).
  const SERVER_MODE_VISIBLE = true
  const [serverModeRaw, setServerModeS] = useState(() => { try { return localStorage.getItem('sf-irt-server-mode') === '1' } catch { return false } })
  const serverMode = SERVER_MODE_VISIBLE && serverModeRaw
  const setServerMode = (v: boolean) => { setServerModeS(v); try { localStorage.setItem('sf-irt-server-mode', v ? '1' : '0') } catch { /* noop */ } }
  // dernier nombre connu gardé : pas de « Aucun serveur en ligne » affiché une seconde à chaque ouverture de page
  const [serverN, setServerNS] = useState<number | null>(() => { try { const v = localStorage.getItem('sf-irt-server-n'); return v == null ? null : Number(v) } catch { return null } })
  const setServerN = (n: number | null) => { setServerNS(n); try { if (n == null) localStorage.removeItem('sf-irt-server-n'); else localStorage.setItem('sf-irt-server-n', String(n)) } catch { /* noop */ } }
  const [srvRefresh, setSrvRefresh] = useState(0)
  /** Envoie un plan au serveur (file irt_server_runs) et l'écrit au journal. */
  // ⏰ Programmer : date et heure (locales) du lancement sur le serveur ; vide = tout de suite
  const [serverAt, setServerAt] = useState('')
  // heure saisie = heure de PARIS, quel que soit le réglage de l'ordinateur (un VA à l'étranger programmait à son heure)
  const serverAtMs = parisInputToUtc(serverAt)
  const serverAtDate = serverAtMs != null && serverAtMs > Date.now() + 30_000 ? new Date(serverAtMs) : null
  const myTz = browserTz()
  const myName = (user.user_metadata?.full_name as string | undefined) ?? user.email?.split('@')[0] ?? null
  // 🔁 Répéter : la session devient une ROUTINE du serveur (mêmes réglages, relancée toute seule aux heures choisies)
  const [repeatOn, setRepeatOn] = useState(false)
  const [repeatTimes, setRepeatTimes] = useState(() => { try { return localStorage.getItem('sf-irt-repeat-times') ?? '14:00' } catch { return '14:00' } })
  const [repeatDays, setRepeatDays] = useState<number[]>([])
  const repeatClean = cleanTimes(repeatTimes.split(/[,;\s]+/))
  // ⏱ SÉRIE : « à partir de 14 h, un passage toutes les 3 h, 4 fois » (demande du propriétaire, 04/12/2026) — une routine
  // du serveur qui s'arrête toute seule après le dernier passage
  const [everyOn, setEveryOn] = useState(false)
  const [everyTime, setEveryTime] = useState(() => { try { return localStorage.getItem('sf-irt-every-time') ?? '14:00' } catch { return '14:00' } })
  const [everyHours, setEveryHours] = useState(() => { try { return Math.max(0.5, Math.min(24, Number(localStorage.getItem('sf-irt-every-h')) || 3)) } catch { return 3 } })
  const [everyCount, setEveryCount] = useState(() => { try { return Math.max(1, Math.min(SERIES_MAX, Number(localStorage.getItem('sf-irt-every-n')) || 4)) } catch { return 4 } })
  const series = makeSeries(everyTime, everyHours, everyCount, Date.now())
  /** Enregistre la routine ou la série (au lieu de lancer). Renvoie false si elle n'a pas pu être créée. */
  const saveAsRoutine = async (def: Omit<RoutineDef, 'routine' | 'times' | 'days' | 'tz'>, push: (m: string) => void): Promise<boolean> => {
    if (everyOn) {
      const every = makeSeries(everyTime, everyHours, everyCount, Date.now())
      if (!every) { push('⚠ Série : heure de départ, intervalle ou nombre de fois à revoir.'); return false }
      const full: RoutineDef = { routine: true, times: [], days: [], tz: PARIS, every, ...def }
      const r = await saveRoutine({ orgId: currentOrg?.id ?? null, userId: user.id }, full, myName)
      push(r.ok ? `⏱ Série créée : ${every.count} passage(s), ${describeSeries(every)} (heure de Paris) — suis-la dans l’onglet Serveur.` : `⚠ Série non créée : ${r.error}`)
      if (r.ok) { try { localStorage.setItem('sf-irt-every-time', everyTime); localStorage.setItem('sf-irt-every-h', String(everyHours)); localStorage.setItem('sf-irt-every-n', String(everyCount)) } catch { /* noop */ } setEveryOn(false); setSrvRefresh(n => n + 1) }
      return r.ok
    }
    const full: RoutineDef = { routine: true, times: repeatClean, days: repeatDays, tz: PARIS, ...def }   // heures = heure de Paris pour tous
    const r = await saveRoutine({ orgId: currentOrg?.id ?? null, userId: user.id }, full, myName)
    push(r.ok ? `🔁 Routine créée : ${describeRhythm(full)}. Prochain passage le ${new Date(r.next!).toLocaleString()} — gère-la dans l’onglet Serveur.` : `⚠ Routine non créée : ${r.error}`)
    if (r.ok) { try { localStorage.setItem('sf-irt-repeat-times', repeatTimes) } catch { /* noop */ } setRepeatOn(false); setSrvRefresh(n => n + 1) }
    return r.ok
  }
  /** iPhones de la routine : tous les comptes de l'iPhone cochés = « tous les comptes » (suivra les comptes ajoutés plus tard). */
  const routinePhones = (sel: Set<string>, selConts: Record<string, Set<string>>) => [...sel].map(dev => {
    const all = conts[dev] ?? [], picked = [...(selConts[dev] ?? [])]
    return { dev, name: (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })(), containers: picked.length && picked.length === all.length ? null : picked }
  }).filter(p => p.containers === null || p.containers.length)
  const sendToServer = async (plan: ServerPlan, push: (m: string) => void, now = false) => {
    const title = planTitle(plan)
    const at = !now && laterOn ? serverAtDate : null
    const r = await enqueueServerRun({ orgId: currentOrg?.id ?? null, userId: user.id }, plan, title, myName, at)
    push(!r.ok ? `⚠ Envoi au serveur impossible : ${r.error}` : at ? `⏰ Session programmée pour le ${at.toLocaleString()} : ${title}. Le serveur la lancera tout seul, tu peux fermer ScaleFlow.` : `☁ Session envoyée au serveur : ${title}. Tu peux fermer ScaleFlow et éteindre ce PC — le journal s’affiche ci-dessous.`)
    if (r.ok) setServerAt('')
    if (r.ok && !serverN) push('⚠ Aucun serveur en ligne pour l’instant : la session attendra qu’un serveur démarre.')
    setSrvRefresh(n => n + 1)
  }
  // « Quand et où ? » : UN choix parmi quatre (au lieu d'un interrupteur + des options empilées) ; seul le réglage du
  // choix retenu s'affiche dessous
  const [laterOn, setLaterOn] = useState(false)
  const launchMode: 'pc' | 'now' | 'later' | 'repeat' | 'every' = !serverMode ? 'pc' : everyOn ? 'every' : repeatOn ? 'repeat' : laterOn ? 'later' : 'now'
  const setLaunchMode = (m: typeof launchMode) => { setServerMode(m !== 'pc'); setRepeatOn(m === 'repeat'); setLaterOn(m === 'later'); setEveryOn(m === 'every') }
  const serverToggle = SERVER_MODE_VISIBLE && serverN !== null
    ? <div style={{ marginBottom: 12 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12.5, fontWeight: 600, color: MUTED }}>Quand et où ?
          <select value={launchMode} onChange={e => setLaunchMode(e.target.value as typeof launchMode)} style={{ ...inp, height: 34, minWidth: 260, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: launchMode === 'pc' ? INK : GOLD, borderColor: launchMode === 'pc' ? FIELD_EDGE : 'rgba(233,196,106,0.5)' }}>
            <option value="pc" style={{ background: FIELD_BG, color: INK }}>💻 Maintenant, sur ce PC</option>
            <option value="now" style={{ background: FIELD_BG, color: INK }}>☁ Maintenant, sur le serveur</option>
            <option value="later" style={{ background: FIELD_BG, color: INK }}>⏰ Plus tard, sur le serveur</option>
            <option value="every" style={{ background: FIELD_BG, color: INK }}>⏱ Toutes les X heures (série)</option>
            <option value="repeat" style={{ background: FIELD_BG, color: INK }}>🔁 Tous les jours (routine)</option>
          </select>
          <span style={{ fontWeight: 400, color: DIM }}>{launchMode === 'pc' ? 'ScaleFlow doit rester ouvert' : launchMode === 'now' ? 'tu peux fermer ScaleFlow' : launchMode === 'later' ? 'à la date et l’heure de ton choix' : launchMode === 'every' ? 'un nombre de passages fixé, puis ça s’arrête' : 'se répète toute seule'}</span>
        </label>
        {launchMode !== 'pc' && !serverN && <div style={{ marginTop: 8, fontSize: 12, color: '#FCD34D' }}>Aucun serveur en ligne pour l’instant : la session attendra qu’un serveur démarre.</div>}
        {launchMode === 'later' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 8, padding: '10px 13px', borderRadius: 10, border: `1px solid ${serverAtDate ? 'rgba(196,181,253,0.4)' : EDGE}`, background: 'rgba(255,255,255,0.015)' }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: INK }}>Le</span>
            <input type="datetime-local" value={serverAt} onChange={e => setServerAt(e.target.value)} style={{ ...inp, colorScheme: 'dark' }} />
            <span style={{ fontSize: 12, fontWeight: 600, color: GOLD }}>heure de Paris</span>
            <span style={{ fontSize: 12, color: serverAt && !serverAtDate ? '#F87171' : MUTED }}>{serverAtDate ? `Le serveur lancera la session le ${fmtZoned(serverAtDate.getTime())} (heure de Paris).` : serverAt ? 'Cette date est déjà passée : la session partira tout de suite.' : 'Choisis la date et l’heure du lancement.'}</span>
            {serverAtDate && !sameClockAsParis(serverAtDate.getTime(), myTz) && <span style={{ fontSize: 12, color: '#FBBF24' }}>{`Ton ordinateur n’est pas à l’heure de Paris : chez toi, il sera ${fmtZoned(serverAtDate.getTime(), myTz)}.`}</span>}
          </div>
        )}
        {launchMode === 'every' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 8, padding: '10px 13px', borderRadius: 10, border: '1px solid rgba(233,196,106,0.35)', background: 'rgba(233,196,106,0.04)' }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: INK }}>À partir de</span>
            <input type="time" value={everyTime} onChange={e => setEveryTime(e.target.value)} style={{ ...inp, colorScheme: 'dark', width: 112 }} />
            <span style={{ fontSize: 12, fontWeight: 600, color: GOLD }}>heure de Paris</span>
            <span style={{ fontSize: 13, fontWeight: 500, color: INK }}>toutes les</span>
            <input type="number" min={0.5} max={24} step={0.5} value={everyHours} onChange={e => setEveryHours(Math.max(0.5, Math.min(24, Number(e.target.value) || 1)))} style={{ ...inp, width: 68 }} />
            <span style={{ fontSize: 13, fontWeight: 500, color: INK }}>h,</span>
            <input type="number" min={1} max={SERIES_MAX} value={everyCount} onChange={e => setEveryCount(Math.max(1, Math.min(SERIES_MAX, Math.floor(Number(e.target.value)) || 1)))} style={{ ...inp, width: 68 }} />
            <span style={{ fontSize: 13, fontWeight: 500, color: INK }}>fois</span>
            <span style={{ flexBasis: '100%', fontSize: 12, lineHeight: 1.5, color: series ? MUTED : '#F87171' }}>
              {series ? <>{`${series.count} passage(s) : `}<b data-no-tr style={{ color: INK, fontWeight: 600 }}>{describeSeries(series)}</b>{' (heure de Paris). À chaque passage, des vidéos jamais publiées du dossier ; après le dernier, la série s’arrête toute seule.'}</> : 'Choisis l’heure du premier passage, ex. 14:00.'}
            </span>
          </div>
        )}
        {launchMode === 'repeat' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 8, padding: '10px 13px', borderRadius: 10, border: '1px solid rgba(233,196,106,0.35)', background: 'rgba(233,196,106,0.04)' }}>
            <span style={{ display: 'inline-flex', gap: 3 }}>
              {([[1, 'L'], [2, 'M'], [3, 'M'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']] as [number, string][]).map(([d, l]) => { const on = !repeatDays.length || repeatDays.includes(d)
                return <button key={d} type="button" title="Jours du passage (tous = tous les jours)" onClick={() => setRepeatDays(cur => { const base = cur.length ? cur : [0, 1, 2, 3, 4, 5, 6]; const n = base.includes(d) ? base.filter(x => x !== d) : [...base, d]; return n.length === 7 || !n.length ? [] : n })}
                  style={{ width: 26, height: 26, borderRadius: 7, cursor: 'pointer', fontSize: 11.5, fontWeight: 700, border: `1px solid ${on ? 'rgba(233,196,106,0.5)' : FIELD_EDGE}`, background: on ? 'rgba(233,196,106,0.16)' : FIELD_BG, color: on ? GOLD : MUTED }}>{l}</button> })}
            </span>
            <span style={{ fontSize: 12.5, color: MUTED }}>à</span>
            <input value={repeatTimes} onChange={e => setRepeatTimes(e.target.value)} placeholder="14:00, 19:30" style={{ ...inp, width: 150 }} />
            <span style={{ fontSize: 12, fontWeight: 600, color: GOLD }}>heure de Paris</span>
            <span style={{ fontSize: 12, color: repeatClean.length ? MUTED : '#F87171' }}>{repeatClean.length ? `${describeRhythm({ times: repeatClean, days: repeatDays })} · vidéos jamais publiées du dossier à chaque passage.` : 'Écris au moins une heure, ex. 14:00 (plusieurs : 14:00, 19:30).'}</span>
          </div>
        )}
      </div>
    : null
  const onServer = serverMode && serverN !== null
  const serverRuns = SERVER_MODE_VISIBLE ? <IrtServerRuns scope={{ orgId: currentOrg?.id ?? null, userId: user.id }} refreshKey={srvRefresh} limit={4} byName={myName} onOpenServer={onTab ? () => onTab('serveur') : undefined} /> : null
  const [grpFilter, setGrpFilter] = useState('')   // '' = tous les groupes
  const [mktFilter, setMktFilter] = useState<Market | ''>('')
  const [storyLink, setStoryLink] = useState('')               // lien CTA par défaut (Story)
  const [storyLinks, setStoryLinks] = useState<Record<string, string>>({}) // lien PAR container : `${dev}::${c}`
  const linkKey = (dev: string, c: string) => `${dev}::${c}`
  const setLink = (dev: string, c: string, raw: string) => {
    const url = raw.replace(/^\s*https?:\/\//i, '')   // jamais de « https:// » dans un lien CTA
    setStoryLinks(m => ({ ...m, [linkKey(dev, c)]: url })); saveStoryLink(dev, c, url)
    // partagé avec l'équipe (enregistré quand on arrête de taper)
    clearTimeout(linkTimers.current[linkKey(dev, c)])
    linkTimers.current[linkKey(dev, c)] = setTimeout(() => editTeam(t => { if (url.trim()) t.links[linkKey(dev, c)] = url.trim(); else delete t.links[linkKey(dev, c)] }), 800)
  }
  const linkTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  // lien écrit À LA MAIN pour le compte (champ de saisie) …
  const manualLinkOf = (dev: string, c: string) => (storyLinks[linkKey(dev, c)] ?? team.links[linkKey(dev, c)] ?? '').replace(/^\s*https?:\/\//i, '')
  // … et lien UTILISÉ : celui écrit à la main, sinon l'automatique `domaine/nomducompte`
  const linkOf = (dev: string, c: string) => manualLinkOf(dev, c) || autoLink(domainOf(dev, c), c)
  // comptes remis en lien automatique : leurs liens écrits à la main sont effacés (une seule écriture partagée)
  const resetLinksToAuto = (list: { dev: string; c: string }[]) => {
    const keys = list.filter(x => manualLinkOf(x.dev, x.c) && autoLink(domainOf(x.dev, x.c), x.c)).map(x => linkKey(x.dev, x.c))
    if (!keys.length) return
    for (const k of keys) clearTimeout(linkTimers.current[k])
    setStoryLinks(m => ({ ...m, ...Object.fromEntries(keys.map(k => [k, ''])) }))
    for (const x of list) if (keys.includes(linkKey(x.dev, x.c))) saveStoryLink(x.dev, x.c, '')
    editTeam(t => { for (const k of keys) delete t.links[k] })
  }

  // les 3 options des écrans de lancement sont cochées par défaut (demande du propriétaire, 01/12/2026)
  const [airplaneOn, setAirplaneOn] = useState(true)
  const [uniqueUse, setUniqueUse] = useState(true)
  const [parallel, setParallel] = useState(true)
  const [sim5Key, setSim5Key] = useState(() => { try { return localStorage.getItem('sf-5sim-key') ?? '' } catch { return '' } })
  const [heroKey, setHeroKey] = useState(() => { try { return localStorage.getItem('sf-herosms-key') ?? '' } catch { return '' } })
  const [smsProvider, setSmsProvider] = useState<'5sim' | 'herosms' | 'smspool'>(() => { try { return (localStorage.getItem('sf-sms-provider') as '5sim' | 'herosms' | 'smspool') || '5sim' } catch { return '5sim' } })
  const [smspoolKey, setSmspoolKey] = useState(() => { try { return localStorage.getItem('sf-smspool-key') ?? '' } catch { return '' } })
  const [smspoolMax, setSmspoolMax] = useState('1')             // plafond prix SMSPool ($) — USA ≈ 0,42 $
  const [smspoolPriceShown, setSmspoolPriceShown] = useState<string | null>(null)
  const [acctCountry, setAcctCountry] = useState<'uk' | 'usa'>('usa')
  // création « tout auto » : détecter les containers des iPhones choisis puis remplir ceux sans compte
  const [autoDetect, setAutoDetect] = useState(() => { try { return localStorage.getItem('sf-irt-auto-detect') !== '0' } catch { return true } })
  // iPhones en cours de détection : PLUSIEURS à la fois (demande du propriétaire, 30/11/2026 — avant, un seul iPhone à la
  // fois et tous les autres boutons « Détecter » étaient grisés)
  const [detecting, setDetecting] = useState<Set<string>>(new Set())
  const detectN = useRef(0)
  // essais max par container avant de passer au suivant (le numéro d'un essai raté est annulé → remboursé)
  const [acctTries, setAcctTries] = useState(() => { try { return Math.max(1, Math.min(10, Number(localStorage.getItem('sf-irt-acct-tries')) || 3)) } catch { return 3 } })
  // Boucle (iPhones JB) : dans un container, compte créé → déconnexion → nouveau compte, avec garde-fous
  const lsNum = (k: string, d: number, lo: number, hi: number) => { try { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) && v >= lo && v <= hi && localStorage.getItem(k) !== null ? v : d } catch { return d } }
  const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* noop */ } }
  const [acctLoop, setAcctLoop] = useState(() => { try { return localStorage.getItem('sf-irt-acct-loop') === '1' } catch { return false } })
  const [loopMax, setLoopMax] = useState(() => lsNum('sf-irt-loop-max', 3, 1, 20))           // comptes max par container
  const [loopPause, setLoopPause] = useState(() => lsNum('sf-irt-loop-pause', 5, 1, 60))     // minutes entre deux comptes
  const [loopBudget, setLoopBudget] = useState(() => { try { return localStorage.getItem('sf-irt-loop-budget') ?? '' } catch { return '' } }) // $ max de numéros
  const [loopLogoutExisting, setLoopLogoutExisting] = useState(() => { try { return localStorage.getItem('sf-irt-loop-logout-existing') === '1' } catch { return false } })
  const [heroOffers, setHeroOffers] = useState<{ price: number; count: number }[]>([]) // paliers de prix HeroSMS
  const [heroPrice, setHeroPrice] = useState<number | null>(null)                       // prix exact choisi (null = auto)
  const [offersLoading, setOffersLoading] = useState(false)
  const [showAllPrices, setShowAllPrices] = useState(false)
  // Warm-up
  const [wPreset, setWPreset] = useState<'careful' | 'balanced' | 'aggressive' | 'custom'>('balanced')
  const [wDurMin, setWDurMin] = useState(8)     // minutes (custom)
  const [wDurMax, setWDurMax] = useState(12)
  const [wLikePct, setWLikePct] = useState(5)   // %
  const [wCommentPct, setWCommentPct] = useState(0)
  const [wComments, setWComments] = useState('')
  const [createdAccts, setCreatedAccts] = useState<CreatedAccount[]>(() => loadCreatedAccounts())
  // Date d'ajout de chaque compte « @… » sur son iPhone (partagée dans l'agence) : 1re fois vu par ScaleFlow, ou date connue
  // (compte créé par ScaleFlow) ; au 1er suivi d'un iPhone, ses comptes déjà là sont marqués « anciens »
  useEffect(() => {
    const created = Object.fromEntries(createdAccts.filter(a => a.username).map(a => [a.username!.toLowerCase(), a.at]))
    const add: Record<string, number> = {}
    // 1re fois vu par ScaleFlow (minimum « connecté au moins depuis ») : maintenant, ou la date de création si connue
    for (const [dev, list] of Object.entries(conts)) for (const c of list.filter(x => x.startsWith('@'))) {
      const k = `${dev}::${c.toLowerCase()}`
      if (!team.added[k] || team.added[k] <= 1) add[k] = created[c.slice(1).toLowerCase()] ?? Date.now()
    }
    if (Object.keys(add).length) editTeam(t => { t.added = { ...t.added, ...add } })
  }, [conts, createdAccts]) // eslint-disable-line react-hooks/exhaustive-deps
  const [contStates, setContStates] = useState<ContStateMap>(() => loadContStates()) // ce qu'il y a VRAIMENT dans chaque container (lu à l'écran)
  const [checking, setChecking] = useState(false)
  const [acctSearch, setAcctSearch] = useState('')
  const [acctFilter, setAcctFilter] = useState<'all' | 'ok' | 'ko'>('all')
  const [acctLogOpen, setAcctLogOpen] = useState<number | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [pickQ, setPickQ] = useState('')
  const [irtJobs, setIrtJobs] = useState<Record<string, IrtJob[]>>({})
  // statut de chaque compte : la ligne partagée, complétée par l'historique iRemoTech si une lecture y est plus récente
  const igStatus = useMemo(() => Object.values(irtJobs).reduce((st, js) => mergeStatus(st, statusFromJobs(js)), igStatusShared), [igStatusShared, irtJobs])
  // lecture du statut À LA DEMANDE (Suivi des comptes) : état de chaque compte demandé, clé « iPhone::@compte »
  const [statusRun, setStatusRun] = useState<StatusRun>({})
  // « connecté au moins depuis » : plus ancienne lecture iRemoTech qui contient le compte, gardée pour toute l'agence
  // (l'historique iRemoTech ne garde que les derniers jobs)
  useEffect(() => {
    const upd: Record<string, number> = {}
    for (const [dev, list] of Object.entries(conts)) for (const c of list.filter(x => x.startsWith('@'))) {
      const u = c.slice(1).toLowerCase(), k = `${dev}::@${u}`
      const t = accountFirstSeenAt(irtJobs[dev] ?? [], u)
      if (t && (!team.since[k] || t < team.since[k] - 60_000)) upd[k] = t
    }
    if (Object.keys(upd).length) editTeam(t => { t.since = { ...t.since, ...upd } })
  }, [conts, irtJobs]) // eslint-disable-line react-hooks/exhaustive-deps
  // Cerveau vision des automatisations = clé Groq de l'espace (Réglages › IA)
  const conns = useConnections(user, org)
  useEffect(() => { setVisionBrain(conns.groq) }, [conns.groq])
  // Textes générés (descriptions, bios, CTA) : Claude si configuré sur le serveur, sinon la clé Groq
  const [claudeOn, setClaudeOn] = useState(false)
  const [claudeModel, setClaudeModel] = useState<string | null>(null)
  // Claude configuré → c'est aussi LUI le « cerveau » des automatisations (écran inconnu, erreur), Groq en secours
  useEffect(() => { void claudeStatus().then(st => { setClaudeOn(st.enabled); setClaudeModel(st.model); setVisionBrainClaude(st.enabled) }) }, [])
  const aiOn = !!conns.groq || claudeOn
  // quelle IA écrit les textes (visible sans rien lancer)
  const aiBadge = <span title="IA utilisée pour écrire les textes" style={{ fontSize: 11.5, fontWeight: 600, padding: '2px 8px', borderRadius: 99, background: claudeOn ? 'rgba(217,119,87,0.14)' : 'rgba(255,255,255,0.06)', color: claudeOn ? '#E8A07E' : '#A1A1AA', whiteSpace: 'nowrap' }} data-no-tr>{claudeOn ? `🧠 Claude (${claudeModel ?? '?'})` : conns.groq ? '🧠 Groq' : '🧠 aucune IA'}</span>
  // Descriptions préparées à l'avance (réserve par marché) dès que l'onglet est ouvert en mode « Description auto »
  useEffect(() => {
    if (capMode !== 'ai' || !aiOn) return
    // SEULEMENT le(s) marché(s) du dernier posting (posting allemand → descriptions allemandes uniquement)
    let used: Market[] = []
    try { used = (JSON.parse(localStorage.getItem('sf-cap-last-markets') ?? '[]') as string[]).filter((m): m is Market => m === 'fr' || m === 'us' || m === 'de') } catch { /* noop */ }
    const t = setTimeout(() => { for (const m of used) void topUpReserve(conns.groq, m) }, 4000)
    return () => clearTimeout(t)
  }, [capMode, conns.groq, claudeOn])
  const [showEmptyPhones, setShowEmptyPhones] = useState(false)
  const [importText, setImportText] = useState('')
  const [showLog, setShowLog] = useState(false)   // journal détaillé déplié
  const [keyOpen, setKeyOpen] = useState(false)   // formulaire de la clé iRemoTech

  const [running, setRunning] = useState(false)
  // Résultats des automatisations (page « Résultats ») affichés sur chaque compte de TOUTES les sélections :
  // setup fait, Story CTA / Reels / carrousels / warm-up du jour. Relus chaque minute et après un lancement.
  const [resEntries, setResEntries] = useState<IrtResultEntry[]>([])
  const [resReady, setResReady] = useState(false)
  useEffect(() => {
    let alive = true
    // 90 jours de résultats : relus toutes les 3 min quand iRemoTech est à l'écran (avant : chaque minute, même caché),
    // et le même tableau gardé quand rien n'a changé
    const load = () => void loadIrtResults(teamScope, Date.now() - 90 * 864e5).then(e => { if (alive) { setResEntries(cur => sameJson(cur, e) ? cur : e); setResReady(true) } }, () => { if (alive) setResReady(true) })
    load(); const t = setInterval(() => { if (onScreenRef.current && document.visibilityState === 'visible') load() }, 3 * 60_000)
    const slow = setTimeout(() => { if (alive) setResReady(true) }, 6_000)   // réseau lent : on n'attend pas sans fin
    return () => { alive = false; clearInterval(t); clearTimeout(slow) }
  }, [teamScope.orgId, user.id, running]) // eslint-disable-line react-hooks/exhaustive-deps
  // tout ce qui sert aux chiffres est arrivé une 1re fois (iPhones, réglages d'équipe, stats partagées, résultats)
  const dataReady = statsReady && resReady && teamReady && statusReady && (!irt.key || contsReady)
  type DriftRow = { dev: string; name: string; at: number; gone: string[]; added: string[]; next: string[] }
  const driftFns = useRef<{ listDrift: () => DriftRow[]; syncListsFromIrt: (dr: DriftRow[], auto?: boolean) => void } | null>(null)
  // AUTOMATIQUE (demande du propriétaire, 05/12/2026 : « ça retire juste les comptes qui ne sont pas au dernier scan ») :
  // la dernière lecture iRemoTech de chaque iPhone normal fait foi — comptes absents retirés, nouveaux ajoutés — une seule
  // fois par lecture et par iPhone (si quelque chose réécrit l'ancienne liste ensuite, le bandeau reste pour le faire à la
  // main au lieu de se renvoyer la liste en boucle) ; jamais quand un compte « parti » a été VU à l'écran après cette
  // lecture (état de l'iPhone qui a changé depuis : le bandeau le laisse décider), jamais pendant une automatisation.
  useEffect(() => {
    let alive = true
    // ligne illisible : comme « aucun compte vu » (sinon la mise à jour automatique ne partirait jamais)
    const tick = () => void pullSeenState(teamScope).then(st => { if (alive) setSeenSt(cur => st ?? cur ?? emptySeen()) }, () => { if (alive) setSeenSt(cur => cur ?? emptySeen()) })
    tick()
    const t = setInterval(tick, 5 * 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [currentOrg?.id, user.id])
  useEffect(() => {
    if (!dataReady || !seenSt || running) return
    const f = driftFns.current
    if (!f) return
    // 3 fois au plus par lecture : si une vieille liste est réécrite ensuite (onglet resté sur une ancienne version), elle est
    // recalée à nouveau, sans se renvoyer la liste sans fin
    // (ce qui a été lu à l'écran APRÈS la lecture iRemoTech est déjà écarté compte par compte : `refineDrift` dans listDrift)
    const dr = f.listDrift().filter(d => (autoSynced.current.get(`${d.dev}:${d.at}`) ?? 0) < 3)
    if (!dr.length) return
    for (const d of dr) autoSynced.current.set(`${d.dev}:${d.at}`, (autoSynced.current.get(`${d.dev}:${d.at}`) ?? 0) + 1)
    f.syncListsFromIrt(dr, true)
  }, [dataReady, seenSt, running, irtJobs, conts]) // eslint-disable-line react-hooks/exhaustive-deps
  const res90 = useMemo(() => new Map(aggregateResults(resEntries).map(a => [a.key, a])), [resEntries])
  // « du jour » = depuis minuit : Reels / CTA / échec repartent de zéro chaque jour (recalculé à chaque relecture, 1 / min)
  const res24 = useMemo(() => new Map(aggregateResults(resEntries, startOfToday()).map(a => [a.key, a])), [resEntries])
  const resOf = (dev: string, c: string) => ({ all: res90.get(`${dev}::${c.toLowerCase()}`), day: res24.get(`${dev}::${c.toLowerCase()}`) })
  const [runId, setRunId] = useState<string | null>(null)
  // Journal de la dernière session GARDÉ dans le navigateur (relu après un rafraîchissement → « 📋 Copier le journal »)
  const [logs, setLogsRaw] = useState<string[]>(() => { try { const a = JSON.parse(localStorage.getItem('sf-irt-last-log') ?? '[]'); return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : [] } catch { return [] } })
  // JOURNAL REGROUPÉ (audit du 07/12/2026 : « beaucoup de crash / la page ne répond pas ») : chaque ligne de chaque iPhone
  // refaisait tout l'affichage de l'espace (300 comptes, même caché derrière une autre page) → navigateur saturé pendant
  // les automatisations. Les lignes s'accumulent et s'affichent par paquets : 0,7 s quand iRemoTech est à l'écran, 4 s
  // sinon. `setLogs` garde l'ordre : un remplacement efface les lignes en attente, un ajout passe après elles.
  const irtOnScreen = useIrtVisible()
  const onScreenRef = useRef(irtOnScreen); onScreenRef.current = irtOnScreen
  // Pages GetMySocial des liens CTA (demande du propriétaire, 12/12/2026 : « vérifier que le lien est bien », « bridge doit
  // se montrer sur les comptes où y a ça ») : relues toutes les 30 min, ou quand la liste des liens change, et seulement
  // quand iRemoTech est à l'écran. Sans clé GetMySocial sur Vercel : rien n'est affiché, rien n'est bloqué.
  useEffect(() => {
    if (!irt.key || !dataReady || !irtOnScreen) return
    const links = [...new Set(devices.filter(d => kindOf(d.public_id) !== 'jb').flatMap(d => (conts[d.public_id] ?? []).filter(c => c.startsWith('@')).map(c => bioLinkKey(linkOf(d.public_id, c))).filter(Boolean)))].sort()
    const sig = links.join('|')
    const tick = () => {
      if (document.hidden || (gmsRead.current.sig === sig && Date.now() - gmsRead.current.at < 30 * 60_000)) return
      gmsRead.current = { sig, at: Date.now() }
      void fetchGms(irt.key!, links).then(r => { if (r.ok) setGms(prev => sameJson(prev, r.links) ? prev : r.links) })
    }
    tick(); const t = setInterval(tick, 5 * 60_000)
    return () => clearInterval(t)
  }, [irt.key, dataReady, irtOnScreen, devices, conts, team, cta]) // eslint-disable-line react-hooks/exhaustive-deps
  const logBuf = useRef<string[]>([])
  const logTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flushLogs = useCallback(() => {
    if (logTimer.current) { clearTimeout(logTimer.current); logTimer.current = null }
    const add = logBuf.current
    if (!add.length) return
    logBuf.current = []
    setLogsRaw(l => { const n = l.concat(add); return n.length > 1500 ? n.slice(-1500) : n })
  }, [])
  const setLogs = useCallback((v: string[] | ((l: string[]) => string[])) => {
    if (typeof v === 'function') { flushLogs(); setLogsRaw(v) }
    else { logBuf.current = []; if (logTimer.current) { clearTimeout(logTimer.current); logTimer.current = null } setLogsRaw(v) }
  }, [flushLogs])
  useEffect(() => { if (irtOnScreen) flushLogs() }, [irtOnScreen, flushLogs])
  useEffect(() => () => { if (logTimer.current) clearTimeout(logTimer.current) }, [])
  useEffect(() => {
    const t = setTimeout(() => { try { localStorage.setItem('sf-irt-last-log', JSON.stringify(logs.slice(-1500))) } catch { /* plein */ } }, 1500)
    return () => clearTimeout(t)
  }, [logs])

  // iPhones + containers. `quiet` = actualisation automatique (pas d'écran de chargement).
  // Les containers viennent de Supabase (partagés dans l'agence) ; null = SQL pas passé.
  const [syncOff, setSyncOff] = useState(false)
  const load = useCallback((quiet = false) => {
    if (!irt.key) return
    if (!quiet) { setLoading(true); setErr(null) }
    Promise.all([listDevices(irt.key), quiet ? Promise.resolve(undefined) : fetchUsage(irt.key)])
      .then(async ([d, u]) => {
        d = [...d].sort((a, b) => naturalCmp(deviceLabel(a), deviceLabel(b))) // STEVIE1, STEVIE2… STEVIE10 partout
        // mêmes objets quand rien n'a changé : sinon chaque relecture (15 s) relançait les calculs et minuteries qui en
        // dépendent (le scan automatique des comptes n'arrivait jamais à son 1er passage — audit du 07/12/2026)
        setDevices(prev => sameJson(prev, d) ? prev : d); if (u !== undefined) setUsage(u)
        const remote = await pullContainers(d.map(x => x.public_id)).catch(() => null)
        setSyncOff(remote === null)
        const c: Record<string, string[]> = {}
        const sl: Record<string, string> = {}
        for (const dev of d) {
          const list = remote?.[dev.public_id] ?? loadDevContainers(dev.public_id)
          c[dev.public_id] = list
          for (const name of list) { const v = loadStoryLink(dev.public_id, name); if (v) sl[`${dev.public_id}::${name}`] = v }
        }
        setConts(prev => sameJson(prev, c) ? prev : c)
        setStoryLinks(prev => { const n = quiet ? { ...sl, ...prev } : sl; return sameJson(prev, n) ? prev : n })
        setContsReady(true)
      })
      .catch(e => { setContsReady(true); if (!quiet) setErr(e instanceof Error ? e.message : 'Connexion iRemoTech échouée') })
      .finally(() => { if (!quiet) setLoading(false) })
  }, [irt.key, currentOrg?.id, user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  // TEMPS RÉEL : containers modifiés ailleurs (autre PC, autre membre) → mis à jour aussitôt.
  useEffect(() => subscribeContainers((dev, list) => setConts(c => ({ ...c, [dev]: list }))), [currentOrg?.id, user.id])
  // Liste et état des iPhones actualisés toutes les 15 s (page visible), et au retour sur
  // l'onglet — en pause pendant une automatisation (débit iRemoTech réservé aux actions).
  const runningRef = useRef(false)
  runningRef.current = running
  useEffect(() => { if (irtOnScreen && irt.key && !runningRef.current) load(true) }, [irtOnScreen]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!irt.key) return
    // pas quand iRemoTech est caché derrière un autre espace : relu dès qu'il revient à l'écran
    const tick = () => { if (document.visibilityState === 'visible' && onScreenRef.current && !runningRef.current) load(true) }
    const t = setInterval(tick, 15_000)
    window.addEventListener('focus', tick)
    return () => { clearInterval(t); window.removeEventListener('focus', tick) }
  }, [irt.key, load])
  const bankScope = { orgId: currentOrg?.id ?? null, userId: user.id }
  // Winners : repérés / jugés à chaque relecture des stats (comptes « @… » des iPhones normaux), puis copies préparées en
  // tâche de fond dans « Winners/<code> » (3 d'avance, refaites quand il en reste moins de 2 ; un PC à la fois par winner)
  useEffect(() => {
    if (!dataReady || !repostState.enabled) return
    const users = Object.entries(conts).filter(([d]) => !teamRef.current.jb.includes(d)).flatMap(([, l]) => l.filter(c => c.startsWith('@')))
    if (!users.length) return
    const { state, changed } = updateRepostState(repostRef.current, igstats, users, Date.now())
    if (changed) { setRepostState(state); void saveReposts(teamScope, state).then(setRepostState) }
  }, [dataReady, igstats, conts, repostState.enabled]) // eslint-disable-line react-hooks/exhaustive-deps
  const prepBusy = useRef(false)
  const activeWinners = Object.entries(repostState.winners).filter(([, w]) => w.status === 'active').map(([u, w]) => `${u}:${w.code}`).join(',')
  useEffect(() => {
    if (!dataReady || !repostState.enabled || !activeWinners || prepBusy.current) return
    prepBusy.current = true
    void (async () => {
      try {
        for (const [u, w] of Object.entries(repostRef.current.winners)) {
          if (w.status !== 'active' || (w.prepAt && Date.now() - w.prepAt < 20 * 60_000)) continue
          if ((await readyCopies(bankScope, w.code)).length >= 2) continue
          editReposts(st => st.winners[u] ? { ...st, winners: { ...st.winners, [u]: { ...st.winners[u], prepAt: Date.now() } } } : st)
          const dev = Object.entries(contsRef2.current).find(([, l]) => l.some(c => c.toLowerCase() === `@${u}`))?.[0]
          try { await prepareTrialFolder(bankScope, w.code, COPY_STOCK, dev ? marketOf(dev, `@${u}`) : null, () => undefined, () => false, WINNERS_ROOT) } catch { /* Reel introuvable : réessayé plus tard */ }
        }
      } finally { prepBusy.current = false }
    })()
  }, [dataReady, repostState.enabled, activeWinners]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if ((curTab === 'posting' && !storySub && (postType === 'carousel' ? photoSrc : reelSrc).mode === 'folder') || ((curTab === 'story' || storySub) && storySrc.mode === 'folder'))
      loadBankSummary(bankScope).then(setBankSum).catch(() => setBankSum(null))
  }, [curTab, storySub, reelSrc.mode, storySrc.mode, photoSrc.mode, postType, currentOrg?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // Après une publication réussie : +1 au compteur du média (« Jamais publiées » / tri
  // « Moins publiées » de la Banque ; le mode dossier prend ainsi des vidéos fraîches).
  // Story CTA : quand la DERNIÈRE copie spoofée d'une photo vient d'être publiée, on le DIT au journal, sans rien créer.
  // Avant, de nouvelles copies étaient refaites toutes seules (jusqu'à 10 par original) — retiré à la demande du
  // propriétaire (15/12/2026 : « ça fait full copie, ça doit faire des copies que quand je spoof ») : une copie ne se
  // crée plus que par un spoof lancé à la main (Banque « Spoofer en copies », Studio, Genjutsu, Trials).
  async function warnIfNoCopyLeft(copy: VidRef, log: (m: string) => void) {
    try {
      const base = copy.title.split(' · ')[0].trim()
      const esc = (t: string) => t.replace(/[\\%_]/g, m => `\\${m}`)
      const scoped = <Q extends { eq: (c: string, v: string) => Q; is: (c: string, v: null) => Q }>(q: Q) => bankScope.orgId ? q.eq('org_id', bankScope.orgId) : q.eq('user_id', bankScope.userId).is('org_id', null)
      const { data: left } = await scoped(supabase.from('content_bank').select('id').ilike('title', `${esc(base)} · copie%`).is('deleted_at', null).limit(1))
      if (!(left ?? []).length) log(`🧬 plus de copie pour « ${base} » : refais des copies dans la Banque (Spoofer en copies)`)
    } catch { /* best-effort */ }
  }
  async function bumpUsed(id: string) {
    try {
      const { data } = await supabase.from('content_bank').select('used_count').eq('id', id).maybeSingle()
      await supabase.from('content_bank').update({ used_count: ((data as { used_count: number | null } | null)?.used_count ?? 0) + 1 }).eq('id', id)
    } catch { /* best-effort */ }
  }
  // Choix de la source (à la main / dossier de la Banque) pour Posting et Story.
  const sourceRow = (k: SrcKey) => {
    const src = k === 'story' ? storySrc : k === 'photo' ? photoSrc : reelSrc
    const img = k !== 'reel'
    const folders = (bankSum?.folders ?? []).filter(f => (img ? f.image : f.video) > 0 || f.name === src.folder)
    return (
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        <div style={{ display: 'inline-flex', padding: 2, borderRadius: 7, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}` }}>
          {(['pick', 'folder'] as const).map(m => (
            <button key={m} type="button" onClick={() => setSrc(k, { ...src, mode: m })}
              style={{ height: 26, padding: '0 10px', borderRadius: 5, border: src.mode === m ? `1px solid ${SEL_EDGE}` : '1px solid transparent', cursor: 'pointer', fontSize: 12.5, fontWeight: 500, background: src.mode === m ? SEL_BG : 'transparent', color: src.mode === m ? INK : MUTED }}>
              {m === 'pick' ? 'À la main' : 'Dossier de la Banque'}
            </button>
          ))}
        </div>
        {src.mode === 'folder' && (
          <select value={src.folder} onChange={e => setSrc(k, { mode: 'folder', folder: e.target.value })} style={{ ...inp, height: 30, minWidth: 220, cursor: 'pointer' }}>
            <option value="" style={{ background: FIELD_BG }}>{bankSum ? 'Choisir un dossier…' : 'Chargement des dossiers…'}</option>
            {folders.map(f => <option key={f.name} value={f.name} data-no-tr style={{ background: FIELD_BG }}>{`${f.name} · ${img ? f.image : f.video}`}</option>)}
          </select>
        )}
      </div>
    )
  }

  const budget = usage?.actions ?? { remaining: usage?.remaining, budget: usage?.budget }

  const togglePhone = (id: string) => setSel(s => { const n = new Set(s); if (n.has(id)) { n.delete(id); setSelConts(sc => ({ ...sc, [id]: new Set() })) } else { n.add(id); setSelConts(sc => ({ ...sc, [id]: new Set(conts[id] ?? []) })) } return n })
  // Faux comptes (« @e1notification », « @e3likesand4more »… = lignes sous un compte) : retirés et réenregistrés
  // (retrait fait sur la liste EN BASE, relue juste avant : jamais une vieille copie de la page réécrite pour toute l'équipe)
  useEffect(() => {
    for (const [dev, list] of Object.entries(conts)) {
      if (!list.some(c => c.startsWith('@') && isJunkUsername(c))) continue
      const clean = list.filter(c => !(c.startsWith('@') && isJunkUsername(c)))
      setConts(cc => ({ ...cc, [dev]: clean }))
      setSelConts(sc => sc[dev] ? { ...sc, [dev]: new Set([...sc[dev]].filter(c => clean.includes(c))) } : sc)
      void updateDevContainers(dev, cur => { const c = cur.filter(x => !(x.startsWith('@') && isJunkUsername(x))); return c.length !== cur.length ? c : null })
    }
  }, [conts])
  // Comptes déjà lus par iRemoTech (list_accounts) → cibles « @nom » de l'iPhone, sans passer par la vision.
  // Corrige aussi les listes douteuses (faux « Jailbreak ») ; un jailbreak vérifié (« Default ») n'est jamais touché.
  // UNE SEULE SOURCE pour toute l'appli : la lecture la plus RÉCENTE de chaque iPhone (scan iRemoTech ou lecture à l'écran)
  // donne EXACTEMENT ses comptes « @… » dans le Posting, la Story, le warm-up, le setup… (un compte non détecté est retiré
  // de la liste et de la sélection) — comme l'onglet Comptes IG. Containers d'un jailbreak jamais touchés.
  const [liveTick, setLiveTick] = useState(0)
  // Pendant chaque automatisation (posting, Story CTA, setup, warm-up…), la liste des comptes ouverte pour basculer est
  // lue au passage → comptes mis à jour partout sans scan (retrait d'un compte confirmé par 2 lectures identiques)
  const contsRef2 = useRef(conts); contsRef2.current = conts
  const seenPending = useRef<Record<string, string[] | null>>({})
  const seenScope = useRef(teamScope); seenScope.current = teamScope
  useEffect(() => onAccountsSeen((dev, seen) => {
    const all = contsRef2.current[dev] ?? []
    const cur = all.filter(c => c.startsWith('@'))
    if (teamRef.current.jb.includes(dev) || phoneKind(contsRef2.current[dev]) === 'jb') return
    // noms tronqués par la lecture à l'écran (« lucia. » pour « lucia.hhjolii ») recalés sur les comptes connus de
    // l'iPhone (sa liste + la dernière lecture iRemoTech) : un nom tronqué n'entre plus dans la liste
    seen = recalSeen(seen, [...cur, ...irtScannedAccounts(jobsRef.current[dev] ?? [])])
    if (!seen.length) return
    const full = seen.length >= 2
    setSeenSt(st => st ? noteRead(st, dev, all, seen, Date.now(), full, sameUsername) : st)   // vu tout de suite par le recalage automatique
    const r = acceptSeenRead(cur, seen, seenPending.current[dev] ?? null)
    seenPending.current[dev] = r.pending
    if (r.apply) saveLiveRead(dev, r.apply)   // → évènement « sf-irt-live » : Comptes IG, Posting, Story… mis à jour
    // compte plus détecté sur cet iPhone depuis 48 h (lectures du PC et du serveur notées au même endroit) → retiré
    void noteSeenRead(seenScope.current, dev, all, seen, full, sameUsername).then(async out => {
      if (!out?.gone.length) return
      // retrait fait sur la liste EN BASE relue juste avant (pas sur la copie de la page, peut-être périmée)
      const next = await updateDevContainers(dev, cur => { const n = cur.filter(c => !out.gone.includes(c)); return n.length !== cur.length && n.some(c => c.startsWith('@')) ? n : null })
      if (!next) return
      setConts(c => ({ ...c, [dev]: next }))
      setSelConts(sc => sc[dev] ? { ...sc, [dev]: new Set([...sc[dev]].filter(c => next.includes(c))) } : sc)
      setLogs(l => [...l.slice(-1500), `🧹 ${out.gone.join(', ')} : plus détecté sur son iPhone depuis 48 h → retiré de la liste des comptes`])
    })
  }), [])
  useEffect(() => {
    // seulement la clé des lectures à l'écran (avant : TOUTE écriture d'un autre onglet refaisait la page entière)
    const bump = () => setLiveTick(n => n + 1)
    const onStorage = (e: StorageEvent) => { if (e.key === LIVE_KEY) bump() }
    window.addEventListener('sf-irt-live', bump); window.addEventListener('storage', onStorage)
    return () => { window.removeEventListener('sf-irt-live', bump); window.removeEventListener('storage', onStorage) }
  }, [])
  useEffect(() => {
    const live = loadLiveReads()
    for (const dev of new Set([...Object.keys(irtJobs), ...Object.keys(live)])) {
      if (kindOf(dev) === 'jb') continue
      // seulement une lecture PLUS RÉCENTE que la dernière écriture de la liste partagée (sinon deux PC se renvoyaient leur
      // version toutes les 2 minutes, et un « Détecter » ou un compte retiré à la main était annulé)
      const next = readToApply(contsRef2.current[dev] ?? [], latestRead(irtJobs[dev] ?? [], live[dev]), containersWrittenAt(dev))
      if (!next) continue
      saveDevContainers(dev, next); setConts(c => ({ ...c, [dev]: next }))
      setSelConts(sc => sc[dev] ? { ...sc, [dev]: new Set([...sc[dev]].filter(c => next.includes(c))) } : sc)
    }
  }, [irtJobs, liveTick]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!['posting', 'story', 'setup', 'warmup', 'presets'].includes(curTab) || !SERVER_MODE_VISIBLE) return
    let alive = true
    const tick = () => void serversOnline().then(n => { if (alive) setServerN(n) })
    tick()
    const t = setInterval(tick, 30_000)
    return () => { alive = false; clearInterval(t) }
  }, [curTab])
  // Lecture AUTOMATIQUE des comptes : iRemoTech relit les comptes connectés de chaque iPhone normal (list_accounts,
  // 1 action du quota) dès que la dernière lecture a plus de 12 h — donc au moins 2 fois par jour tant que ScaleFlow
  // est ouvert. Un compte déconnecté disparaît de la liste (reconcileWithIrt). Jamais pendant une automatisation.
  // (Le statut Instagram des comptes, lui, est lu par le scan quotidien du SERVEUR — `statusPhone` — jamais par la page.)
  const [autoStatus, setAutoStatus] = useState(() => { try { return localStorage.getItem('sf-irt-autoscan') !== '0' } catch { return true } })
  const jobsRef = useRef(irtJobs); jobsRef.current = irtJobs
  const contsRef = useRef(conts); contsRef.current = conts
  useEffect(() => {
    if (!irt.key || !autoStatus || !devices.length) return
    const key = irt.key
    let alive = true
    const tick = async () => {
      if (runningRef.current) return
      const left = usage?.actions?.remaining ?? usage?.remaining
      if (typeof left === 'number' && left < 50) return // quota d'actions presque épuisé : on garde le reste pour les publications
      for (const d of devices) {
        if (!alive || runningRef.current) return
        const dev = d.public_id
        if (!isDeviceOn(d) || kindOf(dev) === 'jb') continue // jailbreak : iRemoTech ne voit que le container ouvert
        const jobs = jobsRef.current[dev]
        if (!jobs) continue
        const tk = `sf-irt-autoscan:${dev}`
        let tried = 0
        try { tried = Number(localStorage.getItem(tk)) || 0 } catch { /* noop */ }
        if (!scanDue(jobs, Date.now(), tried)) continue
        try { localStorage.setItem(tk, String(Date.now())) } catch { /* noop */ }
        // iPhones en parallèle (un seul scan à la fois par iPhone)
        void queueAccountScan(() => scanAccountsAndWait(key, dev), dev).then(r => { if (r?.job && alive) { const job = r.job; setIrtJobs(m => ({ ...m, [dev]: [job, ...(m[dev] ?? []).filter(x => x.job_id !== job.job_id)] })) } }).catch(() => null)
      }
    }
    const first = setTimeout(() => void tick(), 45_000)
    const t = setInterval(() => void tick(), 15 * 60_000)
    return () => { alive = false; clearTimeout(first); clearInterval(t) }
  }, [irt.key, autoStatus, devices, usage]) // eslint-disable-line react-hooks/exhaustive-deps
  // Historique iRemoTech (lectures des comptes, warm-ups) relu toutes les 2 min
  useEffect(() => {
    if (!irt.key || !devices.length) return
    let alive = true
    const key = irt.key
    // tout est relu PUIS appliqué en une fois, et seulement si quelque chose a changé (avant : un affichage complet de
    // la page par iPhone, ~60 de suite toutes les 2 min — audit du 07/12/2026)
    const sig = (l: IrtJob[] | undefined) => (l ?? []).map(x => `${x.job_id}:${x.status}`).join(',')
    const pull = async () => {
      const got: Record<string, IrtJob[]> = {}
      for (const d of devices) { if (!alive) return; got[d.public_id] = await listJobs(key, d.public_id, 100); await sleep(150) }
      if (!alive) return
      setIrtJobs(m => {
        const changed = Object.entries(got).filter(([dev, l]) => sig(l) !== sig(m[dev]))
        return changed.length ? { ...m, ...Object.fromEntries(changed) } : m
      })
    }
    void pull()
    const t = setInterval(() => void pull(), 120_000)
    return () => { alive = false; clearInterval(t) }
  }, [irt.key, devices.map(d => d.public_id).join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  // Détecte les containers Crane d'un iPhone (sélecteur lu à l'écran) et remplace sa liste.
  const detectConts = async (dev: string, log: (m: string) => void, stop?: () => boolean): Promise<string[] | null> => {
    if (!irt.key) return null
    const key = irt.key
    const readAccounts = async () => {
      const accts = await detectAccountsByVision(key, dev, { log, shouldStop: stop })
      // orthographe exacte reprise des « Comptes créés » quand l'OCR a mal lu un caractère (5↔s, 0↔o…)
      const known = loadCreatedAccounts().map(a => a.username).filter((u): u is string => !!u)
      return accts ? accts.map(u => '@' + (closestUsername(known, k => usernameDistance(k, u)) ?? u)) : null
    }
    // Type déjà connu → directement la bonne méthode ; sinon (1re détection) containers Crane puis comptes.
    const kind = kindOf(dev)
    let list: string[] | null
    if (kind === 'normal') { log('📱 iPhone normal : lecture des comptes Instagram connectés…'); list = await readAccounts() }
    else {
      list = await detectContainersByVision(key, dev, { log, shouldStop: stop })
      if (!list) { log('↪ Pas de sélecteur Crane : iPhone normal → lecture des comptes Instagram connectés…'); list = await readAccounts() }
    }
    if (list?.length) {
      // lecture à l'écran d'un iPhone normal : notée (comptes vus, comptes de l'ancienne liste qui manquent) pour que le
      // recalage sur la lecture iRemoTech de la nuit n'annule pas cette détection plus récente
      if (list.every(c => c.startsWith('@'))) {
        const before = contsRef2.current[dev] ?? [], read = list.map(c => c.slice(1)), at = Date.now()
        setSeenSt(st => noteRead(noteRead(st ?? emptySeen(), dev, before, read, at, true, sameUsername), dev, list, read, at, true, sameUsername))
        void noteSeenRead(seenScope.current, dev, [...new Set([...before, ...list])], read, true, sameUsername)
      }
      saveDevContainers(dev, list); setConts(c => ({ ...c, [dev]: list })); setSelConts(sc => ({ ...sc, [dev]: new Set(list) }))
    }
    return list
  }
  const detectOne = async (dev: string) => {
    if (running || detecting.has(dev)) return
    const name = (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })()
    if (detectN.current++ === 0) setLogs([])   // journal remis à zéro seulement quand aucune autre détection ne tourne
    setDetecting(s => new Set(s).add(dev))
    try {
    const list = await detectConts(dev, m => push(`[${name}] ${m}`)).catch(e => { push(`[${name}] ⚠ ${e instanceof Error ? e.message : String(e)}`); return null })
    if (!list) push(`[${name}] ✗ ni containers ni comptes détectés`)
    // iPhone normal : iRemoTech relit aussi les comptes, pour que sa liste (qui fait foi) soit à jour tout de suite
    else if (irt.key && phoneKind(list) === 'normal' && !team.jb.includes(dev)) { const key = irt.key; void queueAccountScan(() => scanAccountsAndWait(key, dev), dev).then(r => { if (r.job) { const job = r.job; setIrtJobs(m => ({ ...m, [dev]: [job, ...(m[dev] ?? []).filter(x => x.job_id !== job.job_id)] })) } }).catch(() => null) }
    else push(`[${name}] ✓ ${list.length} ${phoneKind(list) === 'normal' ? 'compte(s)' : 'container(s)'} détecté(s)`)
    } finally { detectN.current--; setDetecting(s => { const n = new Set(s); n.delete(dev); return n }) }
  }
  // Plusieurs iPhones d'un coup : 4 en même temps (chaque détection lit l'écran de son iPhone ; plus, la lecture ralentit)
  const detectMany = async (ids: string[]) => {
    const queue = ids.filter(id => !detecting.has(id))
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => { for (;;) { const id = queue.shift(); if (!id) return; await detectOne(id) } }))
  }
  // Ouvre chaque container et lit ce qu'il contient VRAIMENT (vide / @compte / bloqué) : la liste « Comptes créés »
  // ne dit que ce que ScaleFlow a créé (un compte peut avoir été déconnecté ou ajouté à la main).
  const scanContainers = async (dev: string, list: string[], log: (m: string) => void, stop?: () => boolean): Promise<ContStateMap[string]> => {
    const key = irt.key
    const out: ContStateMap[string] = {}
    if (!key) return out
    const known = loadCreatedAccounts().map(a => a.username).filter((u): u is string => !!u)
    for (const c of list.filter(x => !x.startsWith('@'))) {
      if (stop?.()) break
      const look = () => containerAccountByVision(key, dev, c, known, { log: () => { /* détails masqués */ }, shouldStop: stop }).catch(() => ({ state: 'unknown' as const }))
      let r = await look()
      if (r.state === 'unknown' && !stop?.()) r = await look() // icône / profil mal lus une fois → 2e essai
      const all = setContState(dev, c, r); setContStates(all); out[c] = all[dev][c]
      log(`   container ${c} : ${r.state === 'account' ? `@${r.username ?? '?'}` : r.state === 'empty' ? 'vide' : r.state === 'blocked' ? '🤖 bloqué (vérification humaine)' : 'illisible'}`)
    }
    return out
  }
  const checkPhones = async () => {
    if (running || detecting.size || checking) return
    const devs = [...sel].filter(d => kindOf(d) !== 'normal' && (conts[d] ?? []).length)
    if (!devs.length) { setLogs(['⚠ Choisis au moins un iPhone jailbreaké dont les containers sont détectés.']); return }
    setChecking(true); setLogs([])
    for (const dev of devs) {
      const name = (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })()
      push(`🔎 [${name}] vérification des containers à l’écran…`)
      const r = await scanContainers(dev, conts[dev] ?? [], m => push(`[${name}]${m}`))
      const v = Object.values(r)
      push(`[${name}] ✔ ${v.filter(x => x.state === 'account').length} avec un compte · ${v.filter(x => x.state === 'empty').length} vide(s)${v.some(x => x.state === 'blocked') ? ` · ${v.filter(x => x.state === 'blocked').length} bloqué(s)` : ''}`)
    }
    setChecking(false)
  }
  // sélection « au pinceau » des comptes : appui maintenu sur un compte puis glisser → même action sur chaque compte survolé
  const contPaint = useRef<boolean | null>(null)
  const contOrder = useRef<[string, string][]>([])        // comptes affichés, dans l'ordre (Maj + clic = plage)
  const contAnchor = useRef<[string, string] | null>(null)
  useEffect(() => { const up = () => { contPaint.current = null }; window.addEventListener('mouseup', up); return () => window.removeEventListener('mouseup', up) }, [])
  const setCont = (dev: string, name: string, on: boolean) => {
    setSelConts(sc => {
      const cur = new Set(sc[dev] ?? [])
      if (on) cur.add(name); else cur.delete(name)
      setSel(s => { const n = new Set(s); if (cur.size) n.add(dev); else n.delete(dev); return n })
      return { ...sc, [dev]: cur }
    })
  }
  const toggleCont = (dev: string, name: string) => {
    const cur = new Set(sel.has(dev) ? (selConts[dev] ?? []) : [])
    if (cur.has(name)) cur.delete(name); else cur.add(name)
    setSelConts(sc => ({ ...sc, [dev]: cur }))
    setSel(s => { const n = new Set(s); if (cur.size) n.add(dev); else n.delete(dev); return n })
  }
  const addC = (dev: string) => {
    const name = (newC[dev] ?? '').trim(); if (!name) return
    const list = addDevContainer(dev, name)
    setConts(c => ({ ...c, [dev]: list }))
    setSelConts(sc => ({ ...sc, [dev]: new Set([...(sc[dev] ?? []), name]) }))
    setNewC(v => ({ ...v, [dev]: '' }))
  }
  const removeC = (dev: string, name: string) => {
    const list = removeDevContainer(dev, name)
    setConts(c => ({ ...c, [dev]: list }))
    setSelConts(sc => { const cur = new Set(sc[dev] ?? []); cur.delete(name); return { ...sc, [dev]: cur } })
  }

  async function applyPicker(r: PickerResult) {
    const which = picker
    setPicker(null)
    if (!which || (r.kind !== 'videos' && r.kind !== 'images') || r.ids.length === 0) return
    const scope = (q: any) => currentOrg ? q.eq('org_id', currentOrg.id) : q.eq('user_id', user.id).is('org_id', null)
    const { data } = await scope(supabase.from('content_bank').select('id,title,storage_path,file_url')).in('id', r.ids)
    const vids = (data ?? []) as VidRef[]
    const set = which === 'story' || which === 'storyVid' ? setStoryPool : which === 'photo' ? setPhotoPool : setReelPool
    set(p => { const ex = new Set(p.map(v => v.id)); return [...p, ...vids.filter(v => !ex.has(v.id))] })
  }
  function mediaFilename(v: VidRef, kind: 'reel' | 'story' | 'carousel'): string {
    const src = (v.storage_path ?? v.file_url ?? '').toLowerCase()
    const ext = (src.split('.').pop() || '').replace(/[^a-z0-9]/g, '')
    const good = ['mp4', 'mov', 'jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext) ? ext : (kind === 'reel' ? 'mp4' : 'jpg')
    return (v.title || 'media') + '.' + good
  }
  // Octets → iPhone : dépôt temporaire dans le stockage (lien signé 10 min), envoi iRemoTech, puis suppression.
  async function uploadBytesToPhone(key: string, dev: string, bytes: Uint8Array, filename: string): Promise<boolean> {
    const isVid = /\.(mp4|mov)$/i.test(filename), type = isVid ? 'video/mp4' : 'image/jpeg'
    const path = `tmp/irt/${user.id}/${crypto.randomUUID()}.${isVid ? 'mp4' : 'jpg'}`
    const up = await supabase.storage.from('content').upload(path, new Blob([bytes as BlobPart], { type }), { contentType: type, upsert: false })
    if (up.error) return false
    try {
      const { data } = await supabase.storage.from('content').createSignedUrl(path, 600)
      return !!data?.signedUrl && await uploadMedia(key, dev, data.signedUrl, filename)
    } finally { void supabase.storage.from('content').remove([path]) }
  }
  const imgName = () => phoneFileNames([{ src: null, video: false }])[0]   // photo de profil : IMG_xxxx.JPG jamais réutilisé
  async function signedUrlFor(v: VidRef): Promise<string | undefined> {
    if (v.storage_path) { const { data } = await supabase.storage.from('content').createSignedUrl(v.storage_path, 3600); return data?.signedUrl ?? undefined }
    return v.file_url ?? undefined
  }

  // Container supprimé ailleurs (temps réel) → retiré de la sélection.
  useEffect(() => setSelConts(sc => {
    let changed = false
    const n: typeof sc = {}
    for (const [dev, set] of Object.entries(sc)) {
      const list = conts[dev]
      const ok = list ? new Set([...set].filter(c => list.includes(c))) : set
      if (ok.size !== set.size) changed = true
      n[dev] = ok
    }
    return changed ? n : sc
  }), [conts])
  const totalJobs = [...sel].reduce((n, d) => n + (selConts[d]?.size ?? 0), 0)
  const selAll = sel, selContsAll = selConts
  // cibles d'un lancement : la sélection, ou seulement les comptes indiqués (« Relancer les échecs »)
  const targetsOf = (only?: Record<string, string[]>) => only
    ? { sel: new Set(Object.keys(only)), selConts: Object.fromEntries(Object.entries(only).map(([d, l]) => [d, new Set(l)])) as Record<string, Set<string>> }
    : { sel: selAll, selConts: selContsAll }
  const failMap = (f: Record<string, Set<string>>) => Object.fromEntries(Object.entries(f).filter(([, v]) => v.size).map(([d, v]) => [d, [...v]]))
  const captions = captionPool.split('\n').map(s => s.trim()).filter(Boolean)
  const push = (m: string) => {
    logBuf.current.push(m)
    if (!logTimer.current) logTimer.current = setTimeout(flushLogs, onScreenRef.current ? 700 : 4000)
  }
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

  // ── Posting (Reel) / Story — flow unifié ────────────────────────────────────
  /** `over` = lancement DIRECT depuis un Reel (« Reposter en Trial ») : dossier, option Trial, posts par compte et lieu
   *  d'exécution imposés pour ce lancement seulement, sans toucher aux réglages du Posting ; jamais une routine. */
  async function run(kind: 'reel' | 'story' | 'carousel', only?: Record<string, string[]>, over?: { folder: string; trial: boolean; perAcct: number; where: 'pc' | 'server'; proFirst?: boolean }) {
    if (!irt.key || running) return
    const trialOn = over ? over.trial : reelTrial
    const proFirst = kind === 'reel' && trialOn && !!over?.proFirst   // Reel d'essai : passer d'abord le compte en pro s'il ne l'est pas
    // Marché des descriptions et du lieu : celui choisi dans l'écran Posting pour un lancement normal (un posting = un
    // marché) ; pour un lancement DIRECT depuis un Reel (« Reposter en Trial »), celui de CHAQUE compte — le sien, sinon
    // celui de son iPhone (vu le 04/12/2026 : un compte USA allait recevoir une description du marché France)
    const capOf = (dev: string, c: string): Market => over ? marketOf(dev, c) : capMarket
    const onSrv = over ? over.where === 'server' : serverMode
    let { sel, selConts } = targetsOf(only)
    // Story CTA réservée aux comptes éligibles (règle de l'espace) : les autres sont laissés de côté, dits au journal.
    // Une routine fait ce tri à CHAQUE passage, sur le serveur (buildRoutinePlan) : rien à trier ici pour elle.
    const gateHeld: string[] = []
    if (kind === 'story' && storyGate.on && !(!over && serverMode && (repeatOn || everyOn))) {
      const s2 = new Set<string>(), c2: Record<string, Set<string>> = {}
      for (const dev of sel) {
        const { keep, held } = gateTargets(storyGate, [...(selConts[dev] ?? [])], u => igstats[u])
        gateHeld.push(...held)
        if (keep.length) { s2.add(dev); c2[dev] = new Set(keep) }
      }
      if (!s2.size && gateHeld.length) { setLogs([gateNoneLog(gateHeld.length, storyGate.min)]); return }
      sel = s2; selConts = c2
    }
    const totalJobs = [...sel].reduce((n, d) => n + (selConts[d]?.size ?? 0), 0)
    const failed: Record<string, Set<string>> = {}
    const fail = (dev: string, c: string) => { (failed[dev] ??= new Set()).add(c) }
    const src = over ? { mode: 'folder' as const, folder: over.folder } : kind === 'story' ? storySrc : kind === 'carousel' ? photoSrc : reelSrc
    let pool: VidRef[] = kind === 'story' ? storyPool : kind === 'carousel' ? photoPool : reelPool
    const isImg = kind !== 'reel'
    const perPost = kind === 'carousel' ? carCount : 1
    const perAcct = over ? over.perAcct : kind === 'story' ? 1 : sessMax // posts par compte (session) ; une seule Story CTA par compte
    if (totalJobs === 0) { setLogs(['⚠ Sélectionne au moins un container (onglet Téléphones).']); return }
    if (src.mode === 'folder' && !src.folder) { setLogs(['⚠ Choisis un dossier de la Banque.']); return }
    if (src.mode === 'pick' && pool.length === 0) { setLogs([`⚠ Ajoute au moins ${isImg ? 'une photo' : 'une vidéo'} au pool.`]); return }
    if (src.mode === 'pick' && pool.length < perPost) { setLogs([`⚠ Un carrousel de ${perPost} photos demande au moins ${perPost} photos dans le pool (${pool.length} actuellement).`]); return }
    if (kind === 'story') {
      const missing = [...sel].flatMap(dev => [...(selConts[dev] ?? [])].filter(c => !(linkOf(dev, c) || storyLink.trim())))
      if (missing.length) { setLogs([`⚠ ${missing.length} container(s) sans lien CTA — mets un lien par container ou un lien par défaut.`]); return }
    }
    if (!over && serverMode && (repeatOn || everyOn)) {
      if (kind === 'carousel') { setLogs(['⚠ « Répéter » ne gère pas encore le carrousel : Reels, Story CTA ou warm-up.']); return }
      if (src.mode !== 'folder') { setLogs(['⚠ « Répéter » a besoin d’un dossier de la Banque comme source (pas le pool à la main) : chaque passage y prend des vidéos jamais publiées.']); return }
      if (!everyOn && !repeatClean.length) { setLogs(['⚠ « Répéter » : écris au moins une heure, ex. 14:00.']); return }
      if (everyOn && !series) { setLogs(['⚠ Série : choisis l’heure du premier passage, ex. 14:00.']); return }
      if (kind !== 'story' && capMode !== 'ai' && !captions.length) { setLogs(['⚠ « Répéter » : écris au moins une légende, ou passe la description en « Auto par marché ».']); return }
      setLogs([])
      const links: Record<string, string> = {}
      if (kind === 'story') for (const dev of sel) for (const c of selConts[dev] ?? []) { const l = manualLinkOf(dev, c); if (l) links[`${dev}::${c}`] = l }
      await saveAsRoutine({
        kind, phones: routinePhones(sel, selConts), folder: src.folder, perAcct,
        opts: { airplaneOn, gapMin, gapScroll, parallel, storyUnique, trash: kind === 'story' ? false : reelOnce, trial: kind === 'reel' && reelTrial },
        ...(kind === 'story'
          ? { story: { links, defaultLink: storyLink.trim(), domain: cta.domain, domains: cta.domains, phoneDomains: Object.fromEntries(Object.entries(cta.phones ?? {}).filter(([k]) => sel.has(k))), groupDomains: cta.groups ?? {}, phoneGroups: Object.fromEntries(Object.entries(team.groups).filter(([k]) => sel.has(k))), markets: Object.fromEntries([...sel].map(dev => { const x = devices.find(d => d.public_id === dev); return [dev, phoneMarket(team, dev, x ? deviceLabel(x) : null).market] as const }).filter((e): e is readonly [string, Market] => !!e[1])), acctMarkets: Object.fromEntries(Object.entries(team.acctMarkets).filter(([k]) => sel.has(k.split('::')[0]))), texts: ctaMode === 'ai' ? { mode: 'ai' as const, market: capMarket, prompt: ctaPrompt(capMarket) } : { mode: 'list' as const, list: captions } } }
          : { captions: capMode === 'ai' ? { mode: 'ai' as const, market: capMarket, prompt: marketPrompt(capMarket), location: capLocation } : { mode: 'list' as const, list: captions } }),
      }, m => setLogs(l => [...l, m]))
      return
    }
    setRunning(true); setLogs([])
    const key = irt.key
    if (src.mode === 'folder') {
      // Story CTA : photos ET vidéos du dossier (même enchaînement sur l'iPhone : galerie, éditeur, sticker lien)
      // seulement les médias DU dossier choisi, jamais ceux de ses sous-dossiers (demande du propriétaire, 29/11/2026 :
      // sinon les vidéos CTA / PDP rangées dans un sous-dossier partaient en Reels)
      try { pool = await folderMedia(bankScope, src.folder, kind === 'story' ? 'any' : isImg ? 'image' : 'video', true) }
      catch (e) { setLogs([`⚠ Banque : ${e instanceof Error ? e.message : String(e)}`]); setRunning(false); return }
      // Reels / carrousels : jamais les médias des sous-dossiers Story CTA / photos de profil (« CTA », « PDP »…)
      if (kind !== 'story') {
        const before = pool.length
        pool = pool.filter(v => !isStoryOnlyFolder((v as { folder?: string | null }).folder, src.folder))
        if (pool.length < before) setLogs(l => [...l, `🚫 ${before - pool.length} média(s) des sous-dossiers CTA / Story / photo de profil écarté(s) : jamais publiés en ${kind === 'carousel' ? 'carrousel' : 'Reel'}`])
      }
      if (!pool.length) { setLogs([kind === 'story' ? `⚠ Le dossier « ${src.folder} » ne contient aucune photo ni vidéo.` : isImg ? `⚠ Le dossier « ${src.folder} » ne contient aucune photo.` : `⚠ Le dossier « ${src.folder} » ne contient aucune vidéo.`]); setRunning(false); return }
      if (pool.length < perPost) { setLogs([`⚠ Le dossier « ${src.folder} » n’a que ${pool.length} photo(s) : il en faut ${perPost} par carrousel.`]); setRunning(false); return }
    }

    const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[b[i], b[j]] = [b[j], b[i]] } return b }
    // Dossier : les MOINS publiées d'abord (au hasard entre égales), sans doublon tant que le
    // dossier n'est pas épuisé. Pool manuel : comme avant (Usage unique ou hasard).
    const byUse = () => shuffle(pool).sort((x, y) => (y.used_count ?? 0) - (x.used_count ?? 0))   // pop() → la moins publiée
    // Reels / carrousels : JAMAIS deux fois la même vidéo (demande de l'équipe) — dossier : uniquement les médias jamais
    // publiés ; dans un lancement, aucun média repris. Pas assez de médias → rien n'est lancé.
    const noRepeat = kind !== 'story'
    // Story CTA : SEULES les copies spoofées (« photo · copie N ») sont publiées, puis consommées. Un original — toute
    // photo qui n'est pas une copie, même sans aucune copie — n'est JAMAIS publié ni supprimé (demande du propriétaire,
    // 30/11/2026). Pas de copie → rien n'est lancé pour cette photo : « Spoofer en copies » dans la Banque.
    if (kind === 'story') {
      const before = pool.length
      pool = pool.filter(v => isSpoofCopy(v.title))
      if (pool.length < before) setLogs(l => [...l, `🛡 ${before - pool.length} original(aux) laissé(s) de côté : seules les copies spoofées sont publiées, un original n’est jamais publié ni supprimé`])
      if (!pool.length) { setLogs([`⚠ Aucune copie spoofée à publier : ${src.mode === 'folder' ? `le dossier « ${src.folder} »` : 'ta sélection'} ne contient que des originaux. Ouvre la Banque, sélectionne les photos puis « Spoofer en copies ».`]); setRunning(false); return }
    }
    // 🔁 Winners : le PREMIER post de la journée d'un compte qui a un winner actif = une copie spoofée de ce winner (Reels
    // seulement, jamais pour un lancement direct « Reposter en Trial ») ; la session garde ses réglages (description, Trial…)
    const winFor: Record<string, { user: string; code: string; views: number; copy: VidRef }> = {}
    if (kind === 'reel' && !over && repostRef.current.enabled) {
      const now0 = Date.now(), taken = new Set<string>()
      for (const dev of sel) for (const c of selConts[dev] ?? []) {
        if (!c.startsWith('@')) continue
        const w = dueToday(repostRef.current, c, now0)
        if (!w) continue
        let copies = await readyCopies(bankScope, w.code, taken)
        if (!copies.length) {
          push(`🔁 Winner de ${c} : préparation d’une copie…`)
          try { await prepareTrialFolder(bankScope, w.code, COPY_STOCK, marketOf(dev, c), m => push(`   ${m}`), () => false, WINNERS_ROOT) } catch (e) { push(`   ⚠ ${e instanceof Error ? e.message : String(e)}`) }
          copies = await readyCopies(bankScope, w.code, taken)
        }
        const copy = copies[0]
        if (!copy) { push(`⚠ Winner de ${c} : aucune copie prête → post normal`); continue }
        taken.add(copy.id)
        winFor[`${dev}::${c}`] = { user: userOf(c), code: w.code, views: w.views, copy: { id: copy.id, title: copy.title, storage_path: copy.storage_path, file_url: copy.file_url, used_count: copy.used_count ?? 0 } }
      }
      const wins = Object.entries(winFor)
      if (wins.length) push(`🔁 ${wins.length} winner(s) reposté(s) en premier aujourd’hui : ${wins.map(([k, w]) => `${k.split('::')[1]} (${shortNum(w.views)} vues)`).join(', ')}`)
    }
    const winJobs = Object.keys(winFor).length
    if (noRepeat) {
      // pool choisi à la main : compteurs RELUS en base (le pool gardé dans le navigateur avait de vieux compteurs, et des
      // vidéos depuis publiées / mises à la corbeille)
      if (src.mode === 'pick') {
        const ids = [...new Set(pool.map(v => v.id))], fresh = new Map<string, VidRef & { deleted_at?: string | null; folder?: string | null }>()
        for (let i = 0; i < ids.length; i += 300) {
          const { data } = await supabase.from('content_bank').select('id,title,storage_path,file_url,used_count,deleted_at,folder').in('id', ids.slice(i, i + 300))
          for (const r of (data ?? []) as (VidRef & { deleted_at?: string | null; folder?: string | null })[]) fresh.set(r.id, r)
        }
        if (fresh.size) pool = pool.map(v => fresh.get(v.id) ?? v).filter(v => !(v as { deleted_at?: string | null }).deleted_at)
        // pool choisi à la main (ex. « Tout ajouter » sur toute la Banque) : jamais les médias des dossiers CTA / Story / PDP
        const beforeCta = pool.length
        pool = pool.filter(v => !isStoryOnlyFolder((v as { folder?: string | null }).folder, ''))
        if (pool.length < beforeCta) setLogs(l => [...l, `🚫 ${beforeCta - pool.length} média(s) des dossiers CTA / Story / photo de profil écarté(s) : jamais publiés en ${kind === 'carousel' ? 'carrousel' : 'Reel'}`])
      }
      const totalPicked = pool.length, usedPicked = pool.filter(v => (v.used_count ?? 0) > 0).length
      // déjà publiées (avant que la suppression auto existe, ou par un autre outil) : mises à la corbeille maintenant,
      // originaux compris (demande du propriétaire, 28/11/2026 : un média publié est consommé, quel qu'il soit)
      if (reelOnce) {
        const stale = pool.filter(v => (v.used_count ?? 0) > 0).map(v => v.id)
        for (let i = 0; i < stale.length; i += 200) { try { await supabase.from('content_bank').update({ deleted_at: new Date().toISOString() }).in('id', stale.slice(i, i + 200)) } catch { /* noop */ } }
        if (stale.length) setLogs(l => [...l, `🗑 ${stale.length} ${isImg ? 'photo(s)' : 'vidéo(s)'} déjà publiée(s) retirée(s) de la Banque (corbeille, 7 j)`])
      }
      // dossier OU pool choisi à la main : seulement les médias jamais publiés (le texte de l'écran le promet)
      pool = pool.filter(v => (v.used_count ?? 0) === 0)
      pool = pool.filter((v, i, a) => a.findIndex(x => x.id === v.id) === i)
      const need = totalJobs * perAcct * perPost - winJobs   // les posts de winners ne prennent rien dans le dossier
      if (pool.length < need) {
        setLogs([`⚠ Il faut ${need} ${isImg ? 'photo(s)' : 'vidéo(s)'} différente(s) jamais publiée(s), ${src.mode === 'folder' ? `le dossier « ${src.folder} » n’en a que ${pool.length}` : `le pool n’en a que ${pool.length}`} (jamais deux fois le même média). Ajoute des médias ou réduis le nombre de posts.`, `   ${totalPicked} ${isImg ? 'photo(s)' : 'vidéo(s)'} dans ${src.mode === 'folder' ? 'le dossier' : 'le pool'}, dont ${usedPicked} déjà publiée(s) — astuce : « Spoofer en copies » sur les vidéos déjà publiées crée de nouvelles copies jamais publiées.`])
        setRunning(false); return
      }
    }
    const queued = src.mode === 'folder' || uniqueUse || noRepeat
    let vidQueue = noRepeat ? shuffle(pool) : src.mode === 'folder' ? byUse() : uniqueUse ? shuffle(pool) : []
    let capQueue = uniqueUse ? shuffle(captions) : []
    // Description auto par marché : une description DIFFÉRENTE par publication, générée avant le lancement.
    // Chaque compte a son marché (FR / US / DE) → descriptions générées par marché, puis distribuées compte par compte.
    const aiCaps: Record<Market, string[]> = { fr: [], us: [], de: [] }
    if (kind !== 'story' && capMode === 'ai') {
      // Posting : UN seul marché pour tous les comptes = celui choisi (posting allemand → descriptions allemandes)
      const need = countByMarket([...sel].flatMap(dev => [...(selConts[dev] ?? [])].flatMap(c => Array.from({ length: perAcct }, () => capOf(dev, c)))), capMarket)
      // tous les marchés EN MÊME TEMPS (réserve préparée en fond d'abord, puis Groq)
      const todo = MARKETS.map(x => x.k).filter(m => need[m])
      const res = await Promise.allSettled(todo.map(m => {
        const label = MARKETS.find(x => x.k === m)?.label ?? m
        push(`✍️ Génération de ${need[m]} description(s) — ${label}…`)
        return generateMarketCaptions(conns.groq, m, need[m], msg => push(`${msg} · ${label}`)).then(c => { aiCaps[m] = shuffle(c) })
      }))
      const bad = res.findIndex(x => x.status === 'rejected')
      if (bad >= 0) {
        const label = MARKETS.find(x => x.k === todo[bad])?.label ?? todo[bad], e = (res[bad] as PromiseRejectedResult).reason
        push(`⚠ Descriptions ${label} : ${e instanceof Error ? e.message : String(e)} → rien n’est lancé.`); setRunning(false); return
      }
      // la réserve se reremplit en fond pour le prochain lancement
      try { localStorage.setItem('sf-cap-last-markets', JSON.stringify(todo)) } catch { /* noop */ }
      for (const m of todo) void topUpReserve(conns.groq, m)
    }
    // Story CTA en mode IA : un texte DIFFÉRENT par compte, avec le prompt CTA du marché choisi
    let aiCtas: string[] = []
    if (kind === 'story' && ctaMode === 'ai') {
      const n = [...sel].reduce((k, d) => k + (selConts[d]?.size ?? 0), 0)
      const label = MARKETS.find(x => x.k === capMarket)?.label ?? capMarket
      push(`✍️ Génération de ${n} texte(s) CTA — ${label}…`)
      try { aiCtas = shuffle(await generateMarketCtas(conns.groq, capMarket, n, msg => push(msg))) }
      catch (e) { push(`⚠ Textes CTA : ${e instanceof Error ? e.message : String(e)} → rien n’est lancé.`); setRunning(false); return }
    }
    const aiAll: Record<Market, string[]> = { fr: [...aiCaps.fr], us: [...aiCaps.us], de: [...aiCaps.de] }
    const pickVid = (): VidRef => { if (queued) { if (!vidQueue.length && !noRepeat) vidQueue = src.mode === 'folder' ? byUse() : shuffle(pool); return vidQueue.pop()! } return pool[Math.floor(Math.random() * pool.length)] }
    // Même vidéo d'origine = même titre avant « · » (« kenz 122 », « kenz 122 · v1 », « kenz 122 · copie 2 ») :
    // un compte ne reçoit jamais deux versions de la même vidéo dans un lancement.
    const baseOf = (v: VidRef) => (v.title || v.id).split(' · ')[0].trim().toLowerCase()
    // vidéos d'origine déjà publiées par chaque compte, TOUS lancements confondus (réglages partagés de l'équipe) :
    // un compte ne reçoit jamais une autre copie spoofée d'une vidéo qu'il a déjà postée
    const basesBy: Record<string, Set<string>> = Object.fromEntries(Object.entries(team.posted).map(([k, v]) => [k, new Set(v)]))
    // Carrousel : N photos DIFFÉRENTES par post (dans l'ordre du tirage)
    const pickSet = (n: number, owner = ''): VidRef[] => {
      const out: VidRef[] = []
      const used = basesBy[owner] ?? (basesBy[owner] = new Set())
      for (let guard = 0; out.length < n && guard < n * 20; guard++) {
        let v: VidRef | undefined
        if (noRepeat) {
          let i = vidQueue.length - 1
          while (i >= 0 && used.has(baseOf(vidQueue[i]))) i--
          v = i >= 0 ? vidQueue.splice(i, 1)[0] : vidQueue.pop() // plus aucune autre vidéo d'origine : on prend quand même un média jamais publié
        } else v = pickVid()
        if (!v) break
        if (!out.some(x => x.id === v!.id)) { out.push(v); used.add(baseOf(v)) }
      }
      return out
    }
    const pickCap = (dev: string, c: string): string => {
      if (kind === 'story' && ctaMode === 'ai') return aiCtas.pop() ?? ''
      if (kind !== 'story' && capMode === 'ai') { const m = capOf(dev, c); if (!aiCaps[m].length) aiCaps[m] = shuffle(aiAll[m]); return aiCaps[m].pop() ?? '' }
      if (!captions.length) return ''
      if (uniqueUse) { if (!capQueue.length) capQueue = shuffle(captions); return capQueue.pop()! }
      return captions[Math.floor(Math.random() * captions.length)]
    }

    const winUsed = new Set<string>()   // le winner ne prend que le 1er post du compte
    const byPhone = [...sel].map(dev => ({
      dev,
      name: (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })(),
      // Session = N posts PAR COMPTE (chaque compte coché publie N fois d'affilée, scroll entre deux posts)
      jobs: [...(selConts[dev] ?? [])].flatMap(container => Array.from({ length: perAcct }, () => container)).map(container => { const wk = `${dev}::${container}`, wn = winFor[wk] && !winUsed.has(wk) ? winFor[wk] : null; if (wn) winUsed.add(wk); const vids = wn ? [wn.copy] : pickSet(perPost, wk); return { container, vid: vids[0], vids, caption: pickCap(dev, container), location: kind !== 'story' && capMode === 'ai' && capLocation ? pickCity(capOf(dev, container)) : undefined, link: linkOf(dev, container) || storyLink.trim() } }),
    })).filter(p => p.jobs.length)

    // winners repostés aujourd'hui : notés dès le lancement (une fois par jour et par compte, quelle que soit la session)
    if (winJobs) editReposts(st => Object.entries(winFor).reduce((acc, [k, w]) => recordRepost(acc, w.user, k.split('::')[0], Date.now()), st))
    if (gateHeld.length) push(gateNote(gateHeld, storyGate.min))
    // ☁ Sur le serveur : la session part dans la file, un serveur ScaleFlow la fait tourner (ce PC peut être éteint)
    if (onSrv) {
      const plan: ServerPlan = {
        kind,
        opts: { airplaneOn, gapMin, gapScroll, parallel, carMusic, storyUnique, trash: kind === 'story' ? false : reelOnce, trial: kind === 'reel' && trialOn, ...(proFirst ? { proFirst: true } : {}) },
        phones: byPhone.map(p => ({ dev: p.dev, name: p.name, jobs: p.jobs.map(j => ({
          container: j.container, caption: j.caption, location: locToServer(j.location), ...(kind === 'story' ? { link: j.link } : {}),
          vids: j.vids.map(v => ({ id: v.id, title: v.title, filename: mediaFilename(v, kind), storage_path: v.storage_path, file_url: v.file_url })),
        })) })),
      }
      await sendToServer(plan, push, !!over)
      setRunning(false)
      return
    }
    push(`▶ ${kind === 'story' ? 'Story' : kind === 'carousel' ? `Carrousel (${perPost} photos)` : 'Posting'} : ${byPhone.length} iPhone(s) · ${totalJobs} publication(s)${airplaneOn || kind === 'story' ? ' · rotation avion' : ''}${parallel ? ' · parallèle' : ' · série'}`)
    if (src.mode === 'folder') push(kind === 'story' ? `📁 « ${src.folder} » : ${pool.length} média(s)` : isImg ? `📁 « ${src.folder} » : ${pool.length} photo(s)` : `📁 « ${src.folder} » : ${pool.length} vidéo(s)`)
    const R = startRun('farm', `iRemoTech ${kind} · ${byPhone.length} tel × ${totalJobs * perAcct}`, totalJobs * perAcct)
    setRunId(R.id)
    const L = startIrtLog(teamScope, kind === 'story' ? 'story' : kind === 'carousel' ? 'carousel' : 'reel', { trial: kind === 'reel' && trialOn }) // page « Résultats » (Reel d'essai marqué : pas vérifiable sur le profil)

    const runPhone = async (p: typeof byPhone[number]) => {
      const tag = `[${p.name}]`
      const hooks = (m: string) => push(`${tag} ${m}`)
      // iPhone hors ligne chez iRemoTech ou resté verrouillé : sauté TOUT DE SUITE (sinon chaque compte perd ~5 minutes)
      { const ps = await phoneState(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() }); if (ps !== 'ok') { phoneDown(p.name, PHONE_DOWN[ps]); for (const job of p.jobs) { fail(p.dev, job.container); R.tick(false); L.rec(p.dev, p.name, job.container, false, PHONE_DOWN[ps]) } return } }
      await recalibrateTouch(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() })
      // écran mort (touches non reçues) : iPhone sauté tout de suite au lieu de rater chaque compte un par un
      if (await touchBroken(key, p.dev, { log: hooks })) { for (const job of p.jobs) { fail(p.dev, job.container); R.tick(false); L.rec(p.dev, p.name, job.container, false, 'écran de l’iPhone ne répond pas aux touches') } return }
      // Correction automatique du clavier iOS coupée une fois par iPhone (sinon légendes / textes français déformés)
      const acKey = `sf-irt-kbclean2-${p.dev}` // v2 : correction + majuscule automatiques
      let acDone = false
      try { acDone = localStorage.getItem(acKey) === '1' } catch { /* ignore */ }
      if (!acDone && await disableAutoCorrect(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() })) { try { localStorage.setItem(acKey, '1') } catch { /* ignore */ } }
      let stayedIn: string | null = null // compte resté ouvert dans Instagram après son post (session)
      let cleaned = false // Instagram vient d'être fermé après un post raté (pas besoin de le refermer)
      const unreachable = new Set<string>() // comptes non atteints : leurs autres posts sont sautés (pas 5 essais inutiles)
      const notFound = new Set<string>()    // comptes ABSENTS de la liste de l'iPhone (déconnectés / bannis) : « introuvable », pas un échec
      const proChecked = new Set<string>(), noPro = new Set<string>()   // Reel d'essai : comptes vérifiés / passage en pro raté
      for (const [ji, job] of p.jobs.entries()) {
        if (R.isCancelled()) break
        if (notFound.has(job.container)) { R.skip(); continue }
        if (noPro.has(job.container)) { fail(p.dev, job.container); R.tick(false); L.rec(p.dev, p.name, job.container, false, NO_PRO); continue }
        if (unreachable.has(job.container)) { push(`${tag} ⏭ « ${job.container} » sauté (compte non atteint plus tôt dans la session)`); fail(p.dev, job.container); R.tick(false); L.rec(p.dev, p.name, job.container, false, 'compte non atteint (sauté)'); continue }
        push(`\n${tag} 📦 ${job.container.startsWith('@') ? 'compte' : 'container'} « ${job.container} » · ${job.vids.map(v => v.title).join(' + ')}`)
        // Même compte que le post d'avant (session) : on est encore dans Instagram → ni mode avion, ni réouverture
        const sameAcct = stayedIn === job.container
        if (!sameAcct) {
          // Changement de compte : on QUITTE Instagram, puis nouvelle IP (mode avion), puis on rouvre sur le compte suivant
          if (ji > 0 && job.container.startsWith('@') && !cleaned) { push(`${tag} 🚪 fin du compte précédent → Instagram fermé`); await forceCloseForegroundApp(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() }) }
          cleaned = false
          // Story CTA : nouvelle IP avant CHAQUE compte, toujours (demande du propriétaire, non désactivable)
          if ((airplaneOn || kind === 'story') && !await airplaneReset(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() })) {
            // iPhone resté en mode avion : plus aucun post possible → arrêté avec une raison claire (même règle que le serveur)
            phoneDown(p.name, PHONE_DOWN.airplane)
            for (const j of p.jobs.slice(ji)) { if (notFound.has(j.container)) { R.skip(); continue } fail(p.dev, j.container); R.tick(false); L.rec(p.dev, p.name, j.container, false, PHONE_DOWN.airplane) }
            break
          }
          // « @nom » = compte d'un iPhone non jailbreaké (bascule de compte) ; sinon container Crane (+ échauffement Edits)
          if (!job.container.startsWith('@')) await warmupEditsByVision(key, p.dev, job.container, { log: hooks, shouldStop: () => R.isCancelled() })
          let ok = await openTargetByVision(key, p.dev, job.container, { log: hooks, shouldStop: () => R.isCancelled() })
          // compte non atteint : l'IA remet l'écran au propre, puis 2e essai
          if (!ok && !R.isCancelled() && !targetNotInList(p.dev) && await claudeCleanup(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() })) ok = await openTargetByVision(key, p.dev, job.container, { log: hooks, shouldStop: () => R.isCancelled() })
          // compte prévu absent de l'iPhone : IGNORÉ, jamais remplacé par un autre compte (demande du propriétaire,
          // 05/12/2026 : on ne poste jamais sur un compte qui n'a pas été sélectionné) — même règle que le serveur
          if (!ok && targetNotInList(p.dev) && !R.isCancelled()) {
            const left = p.jobs.slice(ji).filter(j => j.container === job.container).length
            push(`${tag} 🔎 compte « ${job.container} » introuvable sur cet iPhone → ${left} post(s) ignoré(s), pas compté(s) comme échec`)
            notFound.add(job.container); R.skip(); stayedIn = null; continue
          }
          if (!ok) { push(`${tag} ⏭ ${job.container.startsWith('@') ? 'compte' : 'container'} « ${job.container} » non atteint → suivant`); push(`${tag} 🧹 post raté → posting annulé, Instagram fermé (reprise propre)`); await forceCloseForegroundApp(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() }); cleaned = true; unreachable.add(job.container); fail(p.dev, job.container); R.tick(false); L.rec(p.dev, p.name, job.container, false, 'compte non atteint'); stayedIn = null
            // compte non atteint parce que l'iPhone est tombé (hors ligne, redémarré → écran de verrouillage) : on arrête là
            const ps = await phoneState(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() })
            if (ps !== 'ok') { phoneDown(p.name, PHONE_DOWN[ps]); for (const j of p.jobs.slice(p.jobs.indexOf(job) + 1)) { fail(p.dev, j.container); R.tick(false); L.rec(p.dev, p.name, j.container, false, PHONE_DOWN[ps]) } break }
            continue }
          await sleep(1200)
          // Reel d'essai : le compte est d'abord passé en professionnel s'il ne l'est pas (une fois par compte, même
          // enchaînement que sur le serveur). Passage raté → posts de ce compte comptés ratés, rien n'est publié.
          if (proFirst && job.container.startsWith('@') && !proChecked.has(job.container)) {
            proChecked.add(job.container)
            if (await switchToProByVision(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() }) === 'fail') {
              push(`${tag} ⏭ « ${job.container} » : ${NO_PRO} → Reel d’essai impossible, compte sauté`)
              await forceCloseForegroundApp(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() }); cleaned = true; noPro.add(job.container); stayedIn = null
              fail(p.dev, job.container); R.tick(false); L.rec(p.dev, p.name, job.container, false, NO_PRO); continue
            }
            void saveProMark(teamScope, job.container).then(setProMarks)
          }
        }
        stayedIn = null
        const nextSame = p.jobs[ji + 1]?.container === job.container
        // Entre deux posts DU MÊME COMPTE : au moins `gapMin` min à scroller sur ce compte (activité naturelle), puis
        // retour au fil d'accueil pour le « + ». Pas de scroll avant le 1er post d'un compte (on vient d'y basculer).
        if (sameAcct) {
          // durée ALÉATOIRE à chaque post : entre 80 % et 180 % du réglage, jamais moins d'1 min (rythme humain)
          const ms = Math.max(60_000, gapMin * 60_000 * (0.8 + Math.random()))
          if (gapScroll) {
            push(`${tag} 📱 ${Math.round(ms / 6000) / 10} min de scroll avant le post…`)
            try { const w = await warmupByVision(key, p.dev, { minMs: ms, maxMs: ms, likeRate: 0.03, commentRate: 0, keepApp: true }, { log: () => { /* silencieux */ }, shouldStop: () => R.isCancelled() }); if (w) push(`${tag}    ✓ scroll fini (Instagram resté ouvert) : ${w.reels ?? 0} reel(s) vu(s), ${w.likes ?? 0} like(s)`) } catch { /* noop */ }
          } else { push(`${tag} ⏳ pause ${Math.round(ms / 6000) / 10} min avant le post…`); const end = Date.now() + ms; while (Date.now() < end && !R.isCancelled()) await sleep(1000) }
          if (R.isCancelled()) break
        }
        // Carrousel : photos injectées dans l'ordre INVERSE (la 1re du carrousel = la plus récente, pré-cochée n°1)
        let injected = true
        let injectWhy = ''
        // fichier absent de la Banque (supprimé du stockage) : la vidéo est REMPLACÉE par une autre du pool (2 fois max)
        // au lieu de rater le post (vu le 27/11/2026 : « kenz 120 · v1 » introuvable → post perdu)
        for (let swap = 0; swap < 3; swap++) {
        injected = true; injectWhy = ''
        let missing = false
        // nom de fichier comme sorti d'un iPhone (IMG_4821.MP4), jamais le titre de la Banque (« … · copie 2 »)
        const names = phoneFileNames([...job.vids].reverse().map(v => ({ src: v.storage_path ?? v.file_url, video: kind === 'reel' })))
        for (const [i, v] of [...job.vids].reverse().entries()) {
          const url = await signedUrlFor(v)
          if (!url) { injected = false; missing = true; injectWhy = `fichier « ${v.title} » absent du stockage de la Banque`; break }
          push(`${tag} ⬆ injection ${job.vids.length > 1 ? `de la photo ${job.vids.length - i}/${job.vids.length}` : 'du média'}…`)
          if (kind === 'story' && storyUnique) {
            // métadonnées uniques : photo = micro-recadrage + EXIF réécrit (comme « Spoof image ») ; vidéo = métadonnées
            // effacées puis appareil + date réécrits, sans réencodage — iPhone au hasard dans les deux cas
            const isVid = /\.(mp4|mov|m4v|webm)$/i.test(v.storage_path ?? v.file_url ?? '')
            try {
              const src = new Uint8Array(await (await fetch(url)).arrayBuffer())
              const iphones = SPOOF_DEVICES.filter(d => /iphone/i.test(d.k))
              const device = iphones[Math.floor(Math.random() * iphones.length)]?.k ?? null
              const spoofed = isVid ? await runVideoMetaSpoof(src, { device }) : await runImageSpoof(src, { seed: Math.random() * 1e6, intensity: 'subtle', device })
              if (!await uploadBytesToPhone(key, p.dev, spoofed, withExt(names[i], isVid ? 'MP4' : 'JPG'))) { injected = false; break }
              continue
            } catch { push(`${tag}    (métadonnées uniques impossibles sur ce fichier → original)`) }
          }
          if (!await uploadMedia(key, p.dev, url, names[i])) {
            injected = false
            const e = lastUploadError(p.dev) ?? ''
            missing = /fetch média 4\d\d/.test(e)
            injectWhy = missing ? `fichier « ${v.title} » introuvable dans la Banque (supprimé ?)` : `envoi refusé par iRemoTech${e ? ` (${e})` : ''}`
            break
          }
          if (job.vids.length > 1) await sleep(2500) // dates distinctes → ordre de la galerie garanti
        }
        if (injected || !missing || job.vids.length !== 1) break
        const alt = pickSet(1, `${p.dev}::${job.container}`)[0]
        if (!alt) break
        push(`${tag} 🔁 ${injectWhy} → remplacé par « ${alt.title} »`)
        job.vids = [alt]; job.vid = alt
        }
        if (!injected) { push(`${tag} ❌ ${injectWhy || 'média introuvable ou injection refusée'} → suivant`); push(`${tag} 🧹 post raté → posting annulé, Instagram fermé (reprise propre)`); await forceCloseForegroundApp(key, p.dev, { log: hooks, shouldStop: () => R.isCancelled() }); cleaned = true; fail(p.dev, job.container); R.tick(false); L.rec(p.dev, p.name, job.container, false, injectWhy || 'média introuvable / injection refusée'); continue }
        push(`${tag} ⏳ 10 s (indexation)…`)
        await sleep(10000)
        const vh = { log: hooks, shouldStop: () => R.isCancelled() }
        // une erreur inattendue pendant le post = post raté (jamais toute la session de l'iPhone arrêtée)
        let posted = false
        const doPost = async () => {
          resetPublishFlag(p.dev)
          try {
            return kind === 'story'
              ? await postStoryByVision(key, p.dev, { link: job.link, caption: job.caption, media: job.vids[0] && /\.(mp4|mov|m4v|webm)$/i.test(job.vids[0].storage_path ?? job.vids[0].file_url ?? '') ? 'video' : 'photo' }, vh)
              : kind === 'carousel'
                ? await postCarouselByVision(key, p.dev, { count: job.vids.length, caption: job.caption, music: carMusic, location: job.location, stay: nextSame }, vh)
                : await postReelByVision(key, p.dev, { caption: job.caption, location: job.location, stay: nextSame, trial: trialOn }, vh)
          } catch (e) { push(`${tag} ❌ erreur inattendue : ${e instanceof Error ? e.message : String(e)}`); return false }
        }
        posted = await doPost()
        // ÉCHEC AVANT le bouton de publication (Share / flèche jamais touchés) : l'IA remet l'écran au propre, on rouvre le
        // compte et on retente UNE fois (la vidéo injectée est toujours la plus récente). Après Share : jamais (double post).
        // (jamais quand Instagram refuse le sticker lien sur ce compte : le 2e essai ratait pareil)
        if (!posted && !R.isCancelled() && !publishTapped(p.dev) && !(kind === 'story' && linkNotAllowed(p.dev)) && await claudeCleanup(key, p.dev, vh)) {
          push(`${tag} 🔁 2e essai du post (rien n’avait été publié)`)
          if (await openTargetByVision(key, p.dev, job.container, vh)) { await sleep(1200); posted = await doPost() }
        }
        if (posted && nextSame && kind !== 'story') stayedIn = job.container
        push(posted ? `${tag} ✅ « ${job.container} » publié` : `${tag} ⚠ « ${job.container} » interrompu`)
        // Post RATÉ : on abandonne ce post (jamais retenté) et on ferme Instagram TOUT DE SUITE → le post suivant repart
        // d'un Instagram propre (réouvert, compte vérifié), au lieu de continuer depuis un écran inconnu.
        if (!posted && !R.isCancelled()) {
          push(`${tag} 🧹 post raté → posting annulé, Instagram fermé (reprise propre)`)
          await forceCloseForegroundApp(key, p.dev, vh)
          stayedIn = null; cleaned = true
        }
        if (posted) for (const v of job.vids) void bumpUsed(v.id)
        // Story CTA publiée : date gardée pour toute l'équipe (liste des comptes : « Story CTA en ligne · il y a 2 h »)
        if (posted && kind === 'story') editTeam(t => { t.lastStory[`${p.dev}::${job.container}`] = Date.now() })
        // Reel / carrousel publié : ses vidéos d'origine retenues pour ce compte (jamais une autre copie plus tard)
        if (posted && kind !== 'story') { const own = `${p.dev}::${job.container}`, b = job.vids.map(baseOf); editTeam(t => { t.posted[own] = [...new Set([...(t.posted[own] ?? []), ...b])].slice(-200) }) }
        // Story CTA : une COPIE spoofée publiée est consommée (corbeille, récupérable 7 j) → le compteur « N copies »
        // de l'original baisse ; quand il n'y en a plus, on le dit au journal (plus de copie refaite toute seule)
        if (posted && kind === 'story') for (const v of job.vids) if (isSpoofCopy(v.title)) {
          try { await supabase.from('content_bank').update({ deleted_at: new Date().toISOString() }).eq('id', v.id); push(`${tag} 🧬 copie « ${v.title} » consommée (corbeille)`); void warnIfNoCopyLeft(v, m => push(`${tag} ${m}`)) } catch { /* noop */ }
        }
        // Reels / carrousels : média supprimé de la Banque une fois publié (option)
        if (posted && kind !== 'story' && reelOnce) for (const v of job.vids) {
          try { await supabase.from('content_bank').update({ deleted_at: new Date().toISOString() }).eq('id', v.id); push(`${tag} 🗑 « ${v.title} » publié → retiré de la Banque (corbeille, 7 j)`) } catch { /* noop */ }
        }
        if (!posted) fail(p.dev, job.container)
        R.tick(posted)
        // Instagram ne voit pas les photos de l'iPhone (galerie restée vide 2 fois de suite) : chaque post suivant raterait
        // pareil → l'iPhone s'arrête là, avec la raison en clair et l'alerte rouge (même règle que sur le serveur)
        const blocked = !posted && kind !== 'story' && photoBlocked(p.dev)
        if (!R.isCancelled() || posted) L.rec(p.dev, p.name, job.container, posted, posted ? undefined : blocked ? PHOTO_BLOCKED_MSG : kind === 'story' && linkNotAllowed(p.dev) ? LINK_NOT_ALLOWED_MSG : 'publication interrompue')
        if (blocked && !R.isCancelled()) {
          push(`${tag} 🚨 ${PHOTO_BLOCKED_MSG} → posts suivants de cet iPhone arrêtés`)
          phoneDown(p.name, PHOTO_BLOCKED_MSG)
          for (const j of p.jobs.slice(p.jobs.indexOf(job) + 1)) { fail(p.dev, j.container); R.tick(false); L.rec(p.dev, p.name, j.container, false, PHOTO_BLOCKED_MSG) }
          break
        }
      }
    }

    // Annuler = arrêt IMMÉDIAT : plus aucune action envoyée aux iPhones de ce lancement (sinon chaque iPhone finissait son
    // étape en cours, plusieurs minutes d'« Annulation… »)
    const devs = byPhone.map(p => p.dev)
    releaseDevices(devs)
    const watch = setInterval(() => { if (R.isCancelled()) stopDevices(devs) }, 500)
    try {
      if (parallel) await Promise.all(byPhone.map(p => runPhone(p).catch(() => undefined)))
      else for (const p of byPhone) { if (R.isCancelled()) break; await runPhone(p).catch(() => undefined) }
    } finally { clearInterval(watch); releaseDevices(devs) }
    setLastFail({ kind, map: failMap(failed) })
    void L.finish()
    R.finish()
    push(R.isCancelled() ? '⏹ Arrêté.' : '✔ Terminé — toutes les publications traitées.')
    setRunning(false); setRunId(null)
    void fetchUsage(key).then(u => { if (u) setUsage(u) }) // crédits iRemoTech restants à jour
  }

  // ── Setup compte : photo de profil générée (unique) + bio selon le marché, compte par compte ──────────────────
  /** `over` = lancement DIRECT (« 💼 Passer en pro » d'un compte du Suivi) : cases imposées pour ce lancement seulement,
   *  sans toucher à l'écran Setup ; sur le serveur, la session part tout de suite (jamais « Plus tard »). */
  async function runSetup(only?: Record<string, string[]>, over?: { pfp: boolean; bio: boolean; pro: boolean; link?: boolean }) {
    const key = irt.key
    if (!key || running) return
    const doPfp = over ? over.pfp : setupPfp, doBio = over ? over.bio : setupBio, doPro = over ? over.pro : setupPro
    const doLink = over ? !!over.link : setupLink, linkReplace = !over && setupLinkReplace
    const { sel, selConts } = targetsOf(only)
    const failed: Record<string, Set<string>> = {}
    const fail = (dev: string, c: string) => { (failed[dev] ??= new Set()).add(c) }
    if (!doPfp && !doBio && !doPro && !doLink) { setLogs(['⚠ Coche au moins « Photo de profil », « Bio », « Lien en bio » ou « Compte professionnel ».']); return }
    const byPhone = [...sel].map(dev => ({ dev, name: (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })(), targets: [...(selConts[dev] ?? [])] })).filter(p => p.targets.length)
    const total = byPhone.reduce((n, p) => n + p.targets.length, 0)
    if (!total) { setLogs(['⚠ Choisis au moins un compte (étape 1).']); return }
    setRunning(true); setLogs([])
    const R = startRun('farm', `Setup compte · ${total}`, total); setRunId(R.id)
    const L = startIrtLog(teamScope, 'setup')
    // lien en bio : la page du lien doit EXISTER chez GetMySocial (et être active) — sinon le lien mènerait à une page
    // vide ; sans clé GetMySocial sur Vercel, on ne peut pas vérifier et on fait comme avant
    const noPage = new Set<string>()
    if (doLink) {
      const links = byPhone.flatMap(p => p.targets.map(c => linkOf(p.dev, c))).filter(Boolean)
      const pg = await fetchGms(key, links)
      if (pg.ok) {
        setGms(prev => ({ ...(prev ?? {}), ...pg.links }))
        for (const l of links) { const i = pg.links[bioLinkKey(l)]; if (i === null || i?.active === false) noPage.add(bioLinkKey(l)) }
        if (noPage.size) push(`⚠ ${noPage.size} lien(s) sans page GetMySocial active (${[...noPage].slice(0, 6).join(', ')}${noPage.size > 6 ? '…' : ''}) → pas mis en bio`)
      } else if (pg.error !== 'no_key') push(`⚠ Pages GetMySocial non vérifiées (${pg.error}) → liens mis en bio sans vérification`)
    }
    const usableLink = (dev: string, c: string) => { const l = linkOf(dev, c); return l && !noPage.has(bioLinkKey(l)) ? l : '' }
    // bios générées d'avance, par marché (une différente par compte)
    const bios: Record<Market, string[]> = { fr: [], us: [], de: [] }
    if (doBio) {
      const need = countByMarket(byPhone.flatMap(p => p.targets.map(c => marketOf(p.dev, c))), capMarket)
      for (const m of MARKETS.map(x => x.k)) {
        if (!need[m]) continue
        push(`✍️ Génération de ${need[m]} bio(s) — ${MARKETS.find(x => x.k === m)?.label}…`)
        try { bios[m] = await generateBios(conns.groq, m, need[m]) } catch (e) { push(`⚠ Bios : ${e instanceof Error ? e.message : String(e)} → rien n’est lancé.`); R.finish(); setRunning(false); setRunId(null); return }
      }
    }
    // ☁ Sur le serveur : bios déjà générées, la photo de profil est dessinée par le serveur
    if (serverMode) {
      const plan: ServerPlan = {
        kind: 'setup', opts: { airplaneOn: false, gapMin: 0, gapScroll: false, parallel, setupPfp: doPfp, setupPro: doPro, setupLink: doLink, setupLinkReplace: linkReplace },
        phones: byPhone.map(p => ({ dev: p.dev, name: p.name, jobs: p.targets.map(c => ({ container: c, vids: [], caption: '', bio: doBio ? (bios[marketOf(p.dev, c)].shift() ?? null) : null, ...(doLink ? { link: usableLink(p.dev, c) } : {}) })) })),
      }
      await sendToServer(plan, push, !!over)
      R.finish(); setRunning(false); setRunId(null)
      return
    }
    let ok = 0
    const runPhone = async (p: typeof byPhone[number]) => {
      const tag = `[${p.name}]`
      const hooks = { log: (m: string) => push(`${tag} ${m}`), shouldStop: () => R.isCancelled() }
      await recalibrateTouch(key, p.dev, hooks)
      if (await touchBroken(key, p.dev, hooks)) { for (const c of p.targets) { fail(p.dev, c); R.tick(false); L.rec(p.dev, p.name, c, false, 'écran de l’iPhone ne répond pas aux touches') } return }
      for (const c of p.targets) {
        if (R.isCancelled()) break
        push(`\n${tag} 🪪 ${c}`)
        let reached = await openTargetByVision(key, p.dev, c, hooks)
        if (!reached && !R.isCancelled() && !targetNotInList(p.dev) && await claudeCleanup(key, p.dev, hooks)) reached = await openTargetByVision(key, p.dev, c, hooks)
        if (!reached && targetNotInList(p.dev) && !R.isCancelled()) { push(`${tag} 🔎 compte « ${c} » introuvable sur cet iPhone → ignoré, pas compté comme échec`); await forceCloseForegroundApp(key, p.dev, hooks); R.skip(); continue }
        if (!reached) { push(`${tag} ⏭ ${c} non atteint`); fail(p.dev, c); await forceCloseForegroundApp(key, p.dev, hooks); R.tick(false); L.rec(p.dev, p.name, c, false, 'compte non atteint'); continue }
        if (doPfp) {
          const { bytes } = await generatePfp()
          push(`${tag} 🎨 photo de profil générée → envoi sur l’iPhone`)
          if (!await uploadBytesToPhone(key, p.dev, bytes, imgName())) { push(`${tag} ❌ envoi de la photo refusé`); fail(p.dev, c); R.tick(false); L.rec(p.dev, p.name, c, false, 'envoi de la photo refusé'); continue }
          await sleep(9000)
        }
        const m = marketOf(p.dev, c)
        const bio = doBio ? bios[m].shift() : undefined
        // lien en bio = le lien CTA du compte (écrit à la main, sinon domaine/nomducompte) ; aucun lien → rien n'est tapé
        const link = doLink ? usableLink(p.dev, c) : ''
        if (doLink && !link) push(`${tag} ⚠ ${c} : ${linkOf(p.dev, c) ? 'aucune page GetMySocial active pour son lien' : 'pas de lien CTA (aucun domaine réglé pour ce compte)'} → lien en bio non fait`)
        // ni photo, ni bio, ni lien demandés (passage en pro seul) : la page « Edit profile » n'est pas ouverte
        const r = doPfp || bio || link ? await setupProfileByVision(key, p.dev, { pfp: doPfp, bio, link: link || undefined, linkReplace }, hooks) : { pfp: null, bio: null, link: null }
        if (doLink && !link) r.link = false
        // partie ratée (photo, bio et/ou lien) : l'IA remet l'écran au propre, on rouvre le compte et on refait SEULEMENT ce qui manque
        if (((doPfp && r.pfp === false) || (bio && r.bio === false) || (link && r.link === false)) && !R.isCancelled() && await claudeCleanup(key, p.dev, hooks)) {
          push(`${tag} 🔁 2e essai du setup (${[doPfp && r.pfp === false ? 'photo' : '', bio && r.bio === false ? 'bio' : '', link && r.link === false ? 'lien' : ''].filter(Boolean).join(' + ')})`)
          if (await openTargetByVision(key, p.dev, c, hooks)) {
            const r2 = await setupProfileByVision(key, p.dev, { pfp: doPfp && r.pfp === false, bio: r.bio === false ? bio : undefined, link: link && r.link === false ? link : undefined, linkReplace }, hooks)
            if (r.pfp === false && r2.pfp) r.pfp = true
            if (r.bio === false && r2.bio) r.bio = true
            if (r.link === false && r2.link) r.link = true
          }
        }
        // compte professionnel (Creator) : après la photo et la bio (même enchaînement que sur le serveur)
        let pro: boolean | null = null
        if (doPro && !R.isCancelled()) {
          const sp = await switchToProByVision(key, p.dev, hooks)
          pro = sp !== 'fail'
          if (pro && c.startsWith('@')) void saveProMark(teamScope, c).then(setProMarks)
        }
        const good = (r.pfp ?? true) && (r.bio ?? true) && (r.link ?? true) && (pro ?? true)
        if (good) ok++
        push(`${tag} ${good ? '✅' : '⚠'} ${c} : photo ${r.pfp == null ? '—' : r.pfp ? '✓' : '✗'} · bio ${r.bio == null ? '—' : r.bio ? '✓' : '✗'}${doLink ? ` · lien ${r.link == null ? '—' : r.link ? '✓' : '✗'}` : ''}${doPro ? ` · pro ${pro == null ? '—' : pro ? '✓' : '✗'}` : ''}`)
        if (!good) fail(p.dev, c)
        // setup raté : Instagram fermé → le compte suivant repart d'un écran propre (comme le posting)
        if (!good && !R.isCancelled()) { push(`${tag} 🧹 setup raté → Instagram fermé (reprise propre)`); await forceCloseForegroundApp(key, p.dev, hooks) }
        R.tick(good)
        L.rec(p.dev, p.name, c, good, good ? undefined : `photo ${r.pfp === false ? '✗' : '✓'} · bio ${r.bio === false ? '✗' : '✓'}${doLink ? ` · lien ${r.link === false ? (link ? '✗' : linkOf(p.dev, c) ? 'aucune page GetMySocial' : 'aucun lien CTA') : '✓'}` : ''}${doPro ? ` · pro ${pro === false ? '✗' : '✓'}` : ''}`)
        // lien mis en bio : marqué pour l'équipe TOUT DE SUITE (pastille « 🔗 en bio »), puis profil relu
        if (link && r.link && c.startsWith('@')) { void saveBioMark(teamScope, c, link).then(setBioMarks); void refreshIgStats(true, [c]) }
      }
    }
    // Annuler = arrêt IMMÉDIAT : plus aucune action envoyée aux iPhones de ce lancement (sinon chaque iPhone finissait son
    // étape en cours, plusieurs minutes d'« Annulation… »)
    const devs = byPhone.map(p => p.dev)
    releaseDevices(devs)
    const watch = setInterval(() => { if (R.isCancelled()) stopDevices(devs) }, 500)
    try {
      if (parallel) await Promise.all(byPhone.map(p => runPhone(p).catch(() => undefined)))
      else for (const p of byPhone) { if (R.isCancelled()) break; await runPhone(p).catch(() => undefined) }
    } finally { clearInterval(watch); releaseDevices(devs) }
    setLastFail({ kind: 'setup', map: failMap(failed) })
    void L.finish()
    R.finish(); push(`\n${R.isCancelled() ? '⏹ Arrêté.' : '✔ Terminé.'} ${ok}/${total} compte(s) mis en place.`); setRunning(false); setRunId(null)
  }

  // ── Création de compte (UK/USA + 5sim) ──────────────────────────────────────
  async function createAccounts() {
    const key = irt.key
    if (!key || running) return
    let jobs = [...sel].flatMap(dev => [...(selConts[dev] ?? new Set())].filter(c => !c.startsWith('@')).map(c => ({ dev, c })))
    if (!autoDetect && jobs.length === 0) { setLogs(['⚠ Coche au moins un container (onglet Téléphones).']); return }
    if (autoDetect && !sel.size) { setLogs(['⚠ Choisis au moins un iPhone.']); return }
    // Config pays : identifiants propres à chaque fournisseur SMS.
    //  - 5sim : simCountry (nom), operator ; HeroSMS : heroCountry (id SMS-Activate : USA=187, UK=16).
    //  - USA : opérateur « textnow » (priorisé), on prend le numéro le PLUS CHER dispo.
    const CFG = acctCountry === 'usa'
      ? { label: /states/i, countryY: 0.37, simCountry: 'usa', operator: 'textnow', heroCountry: 187, smspoolCountry: 'United States', dial: '1', name: 'United States' }
      : { label: /kingdom/i, countryY: 0.29, simCountry: 'england', operator: 'any', heroCountry: 16, smspoolCountry: 'United Kingdom', dial: '44', name: 'United Kingdom' }

    // Fournisseur SMS actif (clé + fonctions unifiées buy/wait/finish/cancel). order.id peut être
    // un entier (HeroSMS/5sim) ou une chaîne (SMSPool : order_id alphanumérique).
    const usingHero = smsProvider === 'herosms'
    const usingPool = smsProvider === 'smspool'
    const smsKey = usingHero ? heroKey : usingPool ? smspoolKey : sim5Key
    const provName = usingHero ? 'HeroSMS' : usingPool ? 'SMSPool' : '5sim'
    const poolMax = (() => { const n = parseFloat(smspoolMax); return Number.isFinite(n) && n > 0 ? n : undefined })()
    // HeroSMS : prix choisi dans l'UI → palier exact ; sinon le PLUS CHER (pick 'high'). Opérateur
    // = CFG.operator (USA=textnow). SMSPool : achat au prix courant plafonné à « Prix max ».
    const buyNumber = () => usingHero
      ? herosmsBuy(heroKey, { country: CFG.heroCountry, service: 'ig', operator: CFG.operator, priceMin: heroPrice ?? 0.20, priceMax: heroPrice ?? 5.00, pick: 'high', onLog: (m: string) => push(m) })
      : usingPool
        ? smspoolBuy(smspoolKey, { country: CFG.smspoolCountry, service: 'Instagram', maxPrice: poolMax, onLog: (m: string) => push(m) })
        : fivesimBuy(sim5Key, { country: CFG.simCountry, operator: CFG.operator, product: 'instagram' })
    const waitCode = (id: string | number, maxMs: number) => usingHero
      ? herosmsWaitCode(heroKey, Number(id), { onLog: (m: string) => push(m), shouldStop: () => R.isCancelled(), maxMs })
      : usingPool
        ? smspoolWaitCode(smspoolKey, String(id), { onLog: (m: string) => push(m), shouldStop: () => R.isCancelled(), maxMs })
        : fivesimWaitCode(sim5Key, Number(id), { onLog: (m: string) => push(m), shouldStop: () => R.isCancelled(), maxMs })
    const cancelNum = (id: string | number) => usingHero ? herosmsCancel(heroKey, Number(id)) : usingPool ? smspoolCancel(smspoolKey, String(id)) : fivesimCancel(sim5Key, Number(id))
    const finishNum = (id: string | number) => usingHero ? herosmsFinish(heroKey, Number(id)) : usingPool ? smspoolFinish(smspoolKey, String(id)) : fivesimFinish(sim5Key, Number(id))

    // Boucle : seulement avec un fournisseur SMS (sans numéro, le flow s'arrête au choix du pays).
    const loopOn = acctLoop && !!smsKey
    const perCont = loopOn ? loopMax : 1
    const budget = (() => { const n = parseFloat(loopBudget.replace(',', '.')); return loopOn && Number.isFinite(n) && n > 0 ? n : null })()
    let spent = 0 // $ des numéros consommés (les numéros annulés sont remboursés)
    setRunning(true); setLogs([])
    // Tout auto : on lit les containers de chaque iPhone, on VÉRIFIE à l'écran ce que chacun contient, puis on remplit les vides.
    if (autoDetect) {
      const next: { dev: string; c: string }[] = []
      for (const dev of sel) {
        const name = (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })()
        push(`🔍 [${name}] détection des containers…`)
        const list = await detectConts(dev, m => push(`[${name}] ${m}`)).catch(() => null) ?? (conts[dev] ?? [])
        if (list.some(c => c.startsWith('@'))) { push(`[${name}] ⏭ iPhone non jailbreaké (comptes, pas de containers) : pas de création ici`); continue }
        // On VÉRIFIE à l'écran chaque container (pas la liste « Comptes créés », qui peut être périmée).
        push(`[${name}] 🔎 vérification à l’écran de ${list.length} container(s)…`)
        const seen = await scanContainers(dev, list, m => push(`[${name}]${m}`))
        const todo = containersToFill(list, seen, loopOn && loopLogoutExisting)
        push(`[${name}] ${list.length} container(s) : ${Object.values(seen).filter(x => x.state === 'account').length} avec un compte, ${Object.values(seen).filter(x => x.state === 'empty').length} vide(s) → ${todo.length} à remplir`)
        next.push(...todo.map(c => ({ dev, c })))
      }
      jobs = next
      if (!jobs.length) { push('✔ Rien à faire : tous les containers ont déjà un compte.'); setRunning(false); return }
    }
    const R = startRun('farm', `Création compte ${CFG.name} · ${jobs.length * perCont}`, jobs.length * perCont); setRunId(R.id)
    const byPhone = [...new Set(jobs.map(j => j.dev))].map(dev => ({ dev, conts: jobs.filter(j => j.dev === dev).map(j => j.c) }))
    push(`▶ Création de compte (${CFG.name})${smsKey ? ` + numéro ${provName}` : ' (test, sans numéro)'} : ${jobs.length} container(s) sur ${byPhone.length} iPhone(s)${parallel && byPhone.length > 1 ? ' · iPhones en parallèle' : ''} · ${acctTries} essai(s) max par container`)
    if (loopOn) push(`🔁 Boucle : jusqu’à ${loopMax} compte(s) par container (déconnexion entre chaque) · pause ~${loopPause} min${budget != null ? ` · budget numéros ${budget}$` : ''}${loopLogoutExisting ? ' · le compte déjà présent est aussi déconnecté' : ''} · arrêt de l’iPhone au 1er refus ou captcha`)
    const tally = { ok: 0, skip: 0, fail: 0 }

    // Un container : vérifie qu'il est vierge AVANT d'acheter un numéro, puis jusqu'à `acctTries` cycles complets.
    // logoutFirst : container déjà connecté → déconnexion puis « Create new account » (mode boucle).
    // halt : refus / captcha d'Instagram ou budget atteint → la boucle s'arrête sur cet iPhone.
    const createOne = async (dev: string, c: string, logoutFirst = false): Promise<{ r: 'ok' | 'skip' | 'fail'; halt?: 'captcha' | 'refused' | 'budget' }> => {
      const devName = (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })()
      const tag = `[${devName}·${c}]`
      const acctLog: string[] = []
      const hooks = { log: (m: string) => { push(`${tag} ${m}`); acctLog.push(m) }, shouldStop: () => R.isCancelled() }
      // Sans numéro (test) : cycle unique.
      if (!smsKey) {
        await recalibrateTouch(key, dev, hooks)
        await airplaneReset(key, dev, hooks) // toujours : nouvelle IP avant CHAQUE container (création de comptes)
        const opened = await selectContainerByVision(key, dev, c, hooks)
        if (!opened) { push(`${tag} ⏭ container non atteint`); return { r: 'fail' } }
        await sleep(1500)
        const r = await createInstagramAccountByVision(key, dev, { countryLabel: CFG.label, countryY: CFG.countryY }, hooks)
        push(`${tag} ${r.ok ? '✓' : '✗'} étape: ${r.stage}`); return { r: r.ok ? 'ok' : 'fail' }
      }

      // Avec numéro : CYCLE COMPLET (container → vérif « vierge » → numéro → inscription entière), au plus
      // `acctTries` fois. Un WATCHDOG « bloqué > 60s » (aucun log de progression = écran figé) OU l'absence de
      // code sous 60s OU un échec d'étape → on ANNULE le numéro (remboursé) et on recommence de 0.
      let success = false
      let resultOrder: { id: string | number; phone: string; price?: number } | null = null
      let creds: { username: string; password: string; fullName: string } | undefined
      let halt: 'captcha' | 'refused' | 'budget' | undefined
      for (let cycle = 0; !success && cycle < acctTries && !R.isCancelled(); cycle++) {
        if (cycle > 0) push(`${tag} 🔄 nouvel essai (${cycle + 1}/${acctTries})…`)
        let lastBeat = Date.now(); let stuck = false
        const wd = setInterval(() => { if (Date.now() - lastBeat > 60_000) stuck = true }, 3000)
        const chooks = { log: (m: string) => { push(`${tag} ${m}`); acctLog.push(m); lastBeat = Date.now() }, shouldStop: () => R.isCancelled() || stuck }
        let order: { id: string | number; phone: string; price?: number } | null = null
        try {
          await recalibrateTouch(key, dev, chooks)
          await airplaneReset(key, dev, chooks) // toujours, avant chaque container
          const opened = await selectContainerByVision(key, dev, c, chooks)
          if (!opened) { push(`${tag} ⏭ container non atteint → nouvel essai`); continue }
          await sleep(1500)
          // Jamais de numéro acheté pour un container qui n'est pas sur l'écran d'inscription.
          if (!await isSignupScreen(key, dev, chooks)) {
            if (logoutFirst) {
              if (!await logoutToSignupByVision(key, dev, chooks)) { push(`${tag} ⚠ déconnexion / « Create new account » non abouti → nouvel essai`); continue }
            } else if (cycle === 0) { push(`${tag} ⏭ pas d'écran « Join Instagram » : container déjà connecté → passé (aucun numéro acheté)`); if (contStates[dev]?.[c]?.state !== 'account') setContStates(setContState(dev, c, { state: 'account' })); return { r: 'skip' } }
            else { push(`${tag} ⚠ écran d'inscription introuvable → nouvel essai`); continue }
          }
          if (budget != null && spent >= budget) { push(`${tag} 💰 budget numéros atteint (${spent.toFixed(2)}$ / ${budget}$) → arrêt`); halt = 'budget'; break }
          push(`${tag} 🛒 achat d'un numéro ${CFG.name} (${provName})…`)
          order = await buyNumber()
          push(`${tag} 📞 numéro : ${order.phone}${order.price != null ? ` · ${order.price}$` : ''}${usingHero && acctCountry === 'usa' ? ' · textnow' : ''}`)
          const num = localPhone(order.phone, CFG.dial)
          const r = await createInstagramAccountByVision(key, dev, { countryLabel: CFG.label, countryY: CFG.countryY, phoneNumber: num }, chooks)
          if (stuck) { push(`${tag} ⏱ bloqué > 60s → nouvel essai`); continue }
          if (r.stage !== 'number_submitted') { push(`${tag} ✗ échec avant SMS (étape ${r.stage}) → nouvel essai`); continue }
          // Numéro soumis : on laisse un peu de temps à IG (bascule écran code + envoi du SMS)
          // avant d'attendre le code. Si IG envoie par WhatsApp → forcer la bascule en SMS.
          await sleep(3000)
          await requestSmsIfWhatsApp(key, dev, chooks)
          const code = await waitCode(order.id, 60_000)
          if (!code) { push(`${tag} ⏱ pas de code sous 60s → fermeture d'Instagram, nouvel essai`); await forceCloseForegroundApp(key, dev, chooks); continue }
          const okCode = await enterSmsCodeByVision(key, dev, code, chooks)
          try { await finishNum(order.id) } catch { /* noop */ }
          spent += order.price ?? 0
          resultOrder = order; order = null // numéro consommé (finishNum) → plus d'annulation
          if (!okCode) { push(`${tag} ⚠ code non validé → nouvel essai`); continue }
          const done = await completeSignupByVision(key, dev, chooks, { container: c })
          creds = done.creds
          if (stuck) { push(`${tag} ⏱ bloqué > 60s pendant l'inscription → nouvel essai`); continue }
          if (done.ok) { success = true; push(`${tag} ✅ compte créé`) }
          else if (done.captcha) { push(`${tag} 🤖 vérification humaine demandée par Instagram (compte @${done.creds?.username ?? '?'} en attente) → container suivant`); halt = 'captcha'; break }
          else if (done.refused) { push(`${tag} ⛔ refus d'Instagram : pas de nouvel essai sur ce container (un autre numéro serait gaspillé) → container suivant`); halt = 'refused'; break }
          else push(`${tag} ⚠ inscription incomplète → nouvel essai`)
        } catch (e) {
          push(`${tag} ⚠ ${stuck ? 'bloqué > 60s' : (e instanceof Error ? e.message : String(e))} → nouvel essai`)
        } finally {
          clearInterval(wd)
          if (order) { try { await cancelNum(order.id) } catch { /* noop */ } } // numéro acheté non finalisé → annuler
        }
      }
      if (halt === 'budget') return { r: 'fail', halt }
      if (!success) push(`${tag} ✗ compte non créé${R.isCancelled() ? ' (arrêté)' : halt ? '' : ` après ${acctTries} essai(s) → container suivant`}`)
      // Enregistre le compte (identifiants + numéro + logs) → catégorie « Comptes créés ».
      addCreatedAccount({ at: Date.now(), device: dev, deviceName: devName, container: c, username: creds?.username, password: creds?.password, fullName: creds?.fullName, phone: resultOrder?.phone, provider: provName, price: resultOrder?.price, country: CFG.name, ok: success, log: acctLog })
      setCreatedAccts(loadCreatedAccounts())
      if (success) setContStates(setContState(dev, c, { state: 'account', username: creds?.username }))
      else if (halt === 'captcha') setContStates(setContState(dev, c, { state: 'blocked', username: creds?.username }))
      return { r: success ? 'ok' : 'fail', halt }
    }

    // Chaque iPhone enchaîne SES containers ; les iPhones tournent en même temps si « en parallèle ».
    let budgetHit = false
    const pause = async (min: number) => { const end = Date.now() + min * 60_000; while (Date.now() < end && !R.isCancelled()) await sleep(1000) }
    const runPhone = async (p: { dev: string; conts: string[] }) => {
      const devName = (() => { const x = devices.find(d => d.public_id === p.dev); return x ? deviceLabel(x) : p.dev })()
      phone: for (const c of p.conts) {
        for (let n = 0; n < perCont; n++) {
          if (R.isCancelled() || budgetHit) break phone
          if (n > 0) push(`[${devName}·${c}] 🔁 compte ${n + 1}/${perCont} dans ce container`)
          const { r, halt } = await createOne(p.dev, c, loopOn && (n > 0 || loopLogoutExisting))
          tally[r]++; R.tick(r !== 'fail')
          if (halt === 'budget') { budgetHit = true; break phone }
          if (halt) { push(`[${devName}] ⏹ ${halt === 'captcha' ? 'captcha' : 'refus'} d’Instagram : cet iPhone est repéré → boucle arrêtée sur cet iPhone`); break phone }
          if (r !== 'ok') break // container passé ou échec : on ne réessaie pas en boucle
          if (n < perCont - 1) {
            const m = Math.round(loopPause * (0.7 + Math.random() * 0.6) * 10) / 10
            push(`[${devName}·${c}] ⏳ pause ${m} min avant le compte suivant…`)
            await pause(m)
          }
        }
      }
    }
    // Annuler = arrêt IMMÉDIAT : plus aucune action envoyée aux iPhones de ce lancement (sinon chaque iPhone finissait son
    // étape en cours, plusieurs minutes d'« Annulation… »)
    const devs = byPhone.map(p => p.dev)
    releaseDevices(devs)
    const watch = setInterval(() => { if (R.isCancelled()) stopDevices(devs) }, 500)
    try {
      if (parallel) await Promise.all(byPhone.map(p => runPhone(p).catch(() => undefined)))
      else for (const p of byPhone) { if (R.isCancelled()) break; await runPhone(p).catch(() => undefined) }
    } finally { clearInterval(watch); releaseDevices(devs) }
    push(`\n📊 ${tally.ok} compte(s) créé(s) · ${tally.skip} container(s) déjà connecté(s) · ${tally.fail} échec(s)${loopOn ? ` · ${spent.toFixed(2)}$ de numéros` : ''}`)
    R.finish(); push(R.isCancelled() ? '⏹ Arrêté.' : '✔ Terminé.'); setRunning(false); setRunId(null)
  }

  // Réglages warm-up dérivés du preset (comme l'outil : Careful/Balanced/Aggressive).
  function warmupCfg(): { minMs: number; maxMs: number; likeRate: number; commentRate: number; comments: string[] } {
    const comments = wComments.split('\n').map(s => s.trim()).filter(Boolean)
    if (wPreset === 'careful')    return { minMs: 5 * 60_000, maxMs: 8 * 60_000, likeRate: 0.02, commentRate: 0, comments }
    if (wPreset === 'balanced')   return { minMs: 8 * 60_000, maxMs: 12 * 60_000, likeRate: 0.05, commentRate: 0, comments }
    if (wPreset === 'aggressive') return { minMs: 12 * 60_000, maxMs: 15 * 60_000, likeRate: 0.12, commentRate: 0, comments }
    // custom
    const lo = Math.max(1, Math.min(15, wDurMin)), hi = Math.max(lo, Math.min(15, wDurMax))
    return { minMs: lo * 60_000, maxMs: hi * 60_000, likeRate: wLikePct / 100, commentRate: (comments.length ? wCommentPct : 0) / 100, comments }
  }

  // Warm-up par conteneur, avec rotation d'IP (mode avion) entre chaque — ce que
  // l'outil externe ne fait pas.
  async function runWarmup() {
    if (!irt.key || running) return
    const key = irt.key
    const cfg = warmupCfg()
    const byPhone = [...sel].map(dev => ({
      dev, name: (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })(),
      conts: [...(selConts[dev] ?? new Set())],
    })).filter(p => p.conts.length)
    if (byPhone.length === 0) { setLogs(['⚠ Coche au moins un conteneur (sélecteur en haut).']); return }
    setRunning(true); setLogs([])
    const total = byPhone.reduce((n, p) => n + p.conts.length, 0)
    const R = startRun('farm', `Warm-up iRemoTech · ${total} compte(s)`, total); setRunId(R.id)
    const L = startIrtLog(teamScope, 'warmup')
    if (serverMode && (repeatOn || everyOn)) {
      R.finish(); setRunning(false); setRunId(null)
      if (!everyOn && !repeatClean.length) { setLogs(['⚠ « Répéter » : écris au moins une heure, ex. 14:00.']); return }
      if (everyOn && !series) { setLogs(['⚠ Série : choisis l’heure du premier passage, ex. 14:00.']); return }
      const selM: Record<string, Set<string>> = Object.fromEntries(byPhone.map(p => [p.dev, new Set(p.conts)]))
      await saveAsRoutine({ kind: 'warmup', phones: routinePhones(new Set(byPhone.map(p => p.dev)), selM), opts: { airplaneOn, gapMin: 0, gapScroll: false, parallel, warmup: cfg } }, m => setLogs(l => [...l, m]))
      return
    }
    if (serverMode) {
      const plan: ServerPlan = {
        kind: 'warmup', opts: { airplaneOn, gapMin: 0, gapScroll: false, parallel, warmup: cfg },
        phones: byPhone.map(p => ({ dev: p.dev, name: p.name, jobs: p.conts.map(c => ({ container: c, vids: [], caption: '' })) })),
      }
      await sendToServer(plan, push)
      R.finish(); setRunning(false); setRunId(null)
      return
    }
    push(`▶ Warm-up (${wPreset}) : ${byPhone.length} iPhone(s) · ${total} compte(s)${airplaneOn ? ' · rotation avion' : ''}${parallel ? ' · parallèle' : ' · série'}`)

    const runPhone = async (p: typeof byPhone[number]) => {
      const tag = `[${p.name}]`
      const hooks = { log: (m: string) => push(`${tag} ${m}`), shouldStop: () => R.isCancelled() }
      await recalibrateTouch(key, p.dev, hooks)
      if (await touchBroken(key, p.dev, hooks)) { for (const c of p.conts) { R.tick(false); L.rec(p.dev, p.name, c, false, 'écran de l’iPhone ne répond pas aux touches') } return }
      for (const c of p.conts) {
        if (R.isCancelled()) break
        push(`\n${tag} 🔥 conteneur « ${c} »`)
        if (airplaneOn) await airplaneReset(key, p.dev, hooks)
        let opened = await openTargetByVision(key, p.dev, c, hooks)
        if (!opened && !R.isCancelled() && !targetNotInList(p.dev) && await claudeCleanup(key, p.dev, hooks)) opened = await openTargetByVision(key, p.dev, c, hooks)
        if (!opened && targetNotInList(p.dev) && !R.isCancelled()) { push(`${tag} 🔎 compte « ${c} » introuvable sur cet iPhone → ignoré, pas compté comme échec`); R.skip(); continue }
        if (!opened) { push(`${tag} ⏭ conteneur non atteint`); R.tick(false); L.rec(p.dev, p.name, c, false, 'compte non atteint'); continue }
        await sleep(1200)
        const started = Date.now()
        let res
        try { res = await warmupByVision(key, p.dev, cfg, hooks) } catch (e) { push(`${tag} ✗ ${e instanceof Error ? e.message : String(e)}`) }
        const durationSec = Math.round((Date.now() - started) / 1000)
        const result: 'completed' | 'stopped' | 'failed' = res?.ok ? (R.isCancelled() ? 'stopped' : 'completed') : 'failed'
        addWarmupSession({ at: Date.now(), device: p.dev, deviceName: p.name, container: c, durationSec, reels: res?.reels ?? 0, likes: res?.likes ?? 0, comments: res?.comments ?? 0, result })
        R.tick(!!res?.ok)
        L.rec(p.dev, p.name, c, !!res?.ok, res?.ok ? undefined : 'warm-up interrompu')
      }
    }

    // Annuler = arrêt IMMÉDIAT : plus aucune action envoyée aux iPhones de ce lancement (sinon chaque iPhone finissait son
    // étape en cours, plusieurs minutes d'« Annulation… »)
    const devs = byPhone.map(p => p.dev)
    releaseDevices(devs)
    const watch = setInterval(() => { if (R.isCancelled()) stopDevices(devs) }, 500)
    try {
      if (parallel) await Promise.all(byPhone.map(p => runPhone(p).catch(() => undefined)))
      else for (const p of byPhone) { if (R.isCancelled()) break; await runPhone(p).catch(() => undefined) }
    } finally { clearInterval(watch); releaseDevices(devs) }
    void L.finish()
    R.finish(); push(R.isCancelled() ? '⏹ Arrêté.' : '✔ Warm-up terminé.'); setRunning(false); setRunId(null)
  }

  // (AVANT tout retour anticipé : un hook placé après faisait planter la page — écran noir — au chargement de la clé)
  // fin d'un lancement → journal complet enregistré (titre = 1re ligne utile)
  useEffect(() => {
    // + les lignes encore en attente d'affichage (journal regroupé) : la dernière ligne « terminé » en fait partie
    const all = logBuf.current.length ? logs.concat(logBuf.current) : logs
    if (!running) flushLogs()
    if (wasRunning.current && !running && all.length) {
      const title = (all.find(l => /^▶|^✍️|^🔍|^🔎/.test(l.trim())) ?? all[0] ?? 'Lancement').trim().slice(0, 90)
      const entry = { at: Date.now(), title, logs: all.slice(-800) }
      setRunHistory(h => { const n = [entry, ...h].slice(0, 20); try { localStorage.setItem('sf-irt-run-logs', JSON.stringify(n)) } catch { try { localStorage.setItem('sf-irt-run-logs', JSON.stringify(n.slice(0, 5))) } catch { /* plein */ } } return n })
    }
    wasRunning.current = running
  }, [running]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!irt.key) {
    return (
      <div>
        <H title="Studio iRemoTech" image="site/irt-home.webp" />
        {irt.loading
          ? <div style={{ ...card, textAlign: 'center', color: MUTED, fontSize: 13 }}>Chargement…</div>
          : <div style={card}><div style={{ fontSize: 15, fontWeight: 700, color: INK, marginBottom: 10 }}>Relier iRemoTech</div><IrtKeyForm orgId={currentOrg?.id ?? null} userId={user.id} onSaved={irt.reload} /></div>}
      </div>
    )
  }

  // Étape 1 de chaque onglet : les iPhones en CARTES (statut, containers à cocher, Détecter/Tout/Aucun).
  // Cocher un iPhone coche tous ses containers ; on décoche ensuite ceux qu'on ne veut pas.
  const onlineN = devices.filter(isDeviceOn).length
  const phonePicker = (opts?: { manage?: boolean; jbOnly?: boolean }) => (
    <Step n={opts?.manage ? 0 : 1} title={opts?.manage ? 'iPhones et comptes' : 'Où ?'} sub={opts?.manage ? 'Une carte par iPhone : son groupe, son marché, ses comptes. « Détecter » relit les comptes directement sur l’iPhone.' : totalJobs ? `${sel.size} iPhone${sel.size > 1 ? 's' : ''} · ${targetsSummary([...sel].flatMap(d => [...(selConts[d] ?? [])]))} sélectionné(s)` : 'Choisis les iPhones et leurs comptes / containers'}
      right={<span style={{ display: 'flex', gap: 6 }}>
        <button style={{ ...btn, height: 28, fontSize: 12 }} disabled={loading} title={`Clé iRemoTech utilisée : …${(irt.key ?? '').slice(-4)}`} onClick={() => { void load(false); void refreshIgStats(false) }}>{loading ? '…' : '↻'}</button>
        <button style={{ ...btn, height: 28, fontSize: 12 }} disabled={!devices.length} onClick={() => { const on = devices.filter(isDeviceOn).map(d => d.public_id); setSel(new Set(on)); setSelConts(sc => { const n = { ...sc }; for (const id of on) n[id] = new Set(conts[id] ?? []); return n }) }}>Tous les iPhones en ligne</button>
        {sel.size > 0 && <button style={{ ...btn, height: 28, fontSize: 12 }} onClick={() => { setSel(new Set()); setSelConts({}) }}>Effacer</button>}
      </span>}>
      {keyOpen && <div style={{ marginBottom: 12, padding: 12, borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10' }}>
        <div style={{ fontSize: 12, color: MUTED, lineHeight: 1.5, marginBottom: 10 }}>{devices.length} iPhone(s) sur la clé <span data-no-tr style={{ fontFamily: MONO }}>…{(irt.key ?? '').slice(-4)}</span>. La liste est actualisée toutes les 15 s. Si un iPhone manque, vérifie qu’il est rattaché à cette clé dans le tableau de bord iRemoTech (API Access), ou mets une clé plus récente.</div>
        <IrtKeyForm orgId={currentOrg?.id ?? null} userId={user.id} current={irt.key} onSaved={() => { setKeyOpen(false); irt.reload() }} onCancel={() => setKeyOpen(false)} /></div>}
      {devices.length === 0 && !loading && <div style={{ fontSize: 13, color: MUTED }}>Aucun iPhone trouvé sur ta clé iRemoTech.</div>}
      {syncOff && devices.length > 0 && (
        <div style={{ marginBottom: 10, fontSize: 12, color: '#FBBF24', lineHeight: 1.5 }}>
          ⚠ Containers enregistrés sur ce navigateur seulement : colle le SQL <code>20261028_irt_containers.sql</code> dans Supabase pour les partager en temps réel.
        </div>
      )}
      {(() => {
        const base = devices.filter(d => !opts?.jbOnly || kindOf(d.public_id) !== 'normal')
        const qq = pickQ.trim().toLowerCase().replace(/^@/, '')
        const hit = (d: IrtDevice) => (!qq || deviceLabel(d).toLowerCase().includes(qq) || (conts[d.public_id] ?? []).some(c => c.toLowerCase().replace(/^@/, '').includes(qq)))
          && (!grpFilter || (grpFilter === '∅' ? !team.groups[d.public_id] : team.groups[d.public_id] === grpFilter))
          && (!mktFilter || phoneMarket(team, d.public_id, deviceLabel(d)).market === mktFilter)
        // par groupe, puis dans l'ordre naturel des noms (STEVIE1, STEVIE2… STEVIE10)
        const byGroup = (a: IrtDevice, b: IrtDevice) => (team.groups[a.public_id] ?? '\uffff').localeCompare(team.groups[b.public_id] ?? '\uffff', 'fr', { numeric: true }) || naturalCmp(deviceLabel(a), deviceLabel(b))
        const groups = teamGroups(team)
        const filled = base.filter(d => (conts[d.public_id] ?? []).length > 0 && hit(d))
        const emptyN = base.filter(d => !(conts[d.public_id] ?? []).length).length
        const list = [...filled, ...(showEmptyPhones || opts?.manage ? base.filter(d => !(conts[d.public_id] ?? []).length && hit(d)) : [])].sort(byGroup)
        const pickAll = (ids: string[]) => { setSel(new Set(ids)); setSelConts(sc => { const n = { ...sc }; for (const id of ids) n[id] = new Set(conts[id] ?? []); return n }) }
        // tous les comptes d'un iPhone SAUF les NEW de moins de 24 h (rien à y poster le 1er jour)
        const notNew = (id: string) => (conts[id] ?? []).filter(c => ageOf(id, c) !== '1d')
        const newN = (id: string) => (conts[id] ?? []).length - notNew(id).length
        const pickAllNoNew = (ids: string[]) => {
          const keep = ids.filter(id => notNew(id).length > 0)
          setSel(new Set(keep)); setSelConts(sc => { const n = { ...sc }; for (const id of ids) n[id] = new Set(notNew(id)); return n })
        }
        const pickPhoneNoNew = (id: string) => { setSel(s => new Set([...s, id])); setSelConts(sc => ({ ...sc, [id]: new Set(notNew(id)) })) }
        // « Cocher d'un clic » : les comptes d'un segment du suivi (sans Reel aujourd'hui, sans Story CTA, inactifs, winners),
        // parmi les iPhones affichés — même calcul que Résultats › Comptes (lib/irtCrm.ts)
        const quickRows = opts?.manage ? [] : buildRows(
          filled.filter(d => kindOf(d.public_id) !== 'jb').flatMap(d => (conts[d.public_id] ?? []).filter(c => c.startsWith('@')).map(c => { const t = ageOf(d.public_id, c); return { name: c, device: d.public_id, phone: deviceLabel(d), isNew: t === '1d' || t === '3d', fresh: t === '1d', ...(() => { const u = c.slice(1).toLowerCase(), ig = statusView(igStatus[u]); return { ig, pro: proOf(ig, proMarks[u]) } })() } })),
          { stats: igstats, sfReels: new Map([...res24].map(([k, a]) => [k, a.by.reel.ok + a.by.carousel.ok] as [string, number])),
            ctaDone: new Set([...[...res24].filter(([, a]) => a.by.story.ok > 0).map(([k]) => k), ...Object.entries(team.lastStory).filter(([, at]) => at >= startOfToday()).map(([k]) => { const i = k.indexOf('::'); return i < 0 ? k : `${k.slice(0, i)}::${k.slice(i + 2).toLowerCase()}` })]),
            sfLast: new Map([...res90].map(([k, a]) => [k, Math.max(a.by.reel.lastOk ?? 0, a.by.carousel.lastOk ?? 0)] as [string, number]).filter(e => e[1] > 0)) })
        const pickSeg = (k: SegKey) => {
          const by: Record<string, Set<string>> = {}
          for (const r of quickRows) if (inSegment(r, k)) (by[r.device] ??= new Set()).add(r.name)
          setSel(new Set(Object.keys(by))); setSelConts(by)
        }
        // Âge des comptes : ajoutés il y a < 1 j / < 3 j / < 7 j, ou plus anciens (les plus sûrs pour poster)
        const ageAccs = opts?.manage ? [] : filled.flatMap(d => (conts[d.public_id] ?? []).map(c => ({ id: d.public_id, c, t: ageOf(d.public_id, c) })))
        const AGES: { k: string; label: string; f: (t: AgeTier | null) => boolean }[] = [
          { k: 'old', label: 'Comptes de plus de 7 jours', f: t => !t }, { k: '7d', label: 'Comptes de moins de 7 jours', f: t => !!t },
          { k: '3d', label: 'Nouveaux, moins de 3 jours', f: t => t === '1d' || t === '3d' }, { k: '1d', label: 'Nouveaux, moins de 24 h', f: t => t === '1d' },
        ]
        const onlineIds = list.filter(isDeviceOn).map(d => d.public_id)
        const doCheck = (v: string) => {
          if (v === 'all') pickAll(onlineIds)
          else if (v === 'allNoNew') pickAllNoNew(onlineIds)
          else if (v === 'none') { setSel(new Set()); setSelConts({}) }
          else if (v.startsWith('seg:')) pickSeg(v.slice(4) as SegKey)
          else if (v.startsWith('age:')) {
            const g = AGES.find(x => x.k === v.slice(4)); if (!g) return
            const by: Record<string, Set<string>> = {}
            for (const x of ageAccs) if (g.f(x.t)) (by[x.id] ??= new Set()).add(x.c)
            setSel(new Set(Object.keys(by))); setSelConts(by)
          }
        }
        // comptes cochés : badge NEW retiré (« déjà là avant », réglage partagé de l'équipe) ou remis
        const checkedKeys = [...sel].flatMap(d => [...(selConts[d] ?? [])].filter(c => c.startsWith('@')).map(c => `${d}::${c.toLowerCase()}`))
        const toOld = checkedKeys.filter(k => !team.oldAccs.includes(k)), toNew = checkedKeys.filter(k => team.oldAccs.includes(k))
        const detIds = (opts?.manage ? list : list.filter(d => sel.has(d.public_id))).filter(isDeviceOn).map(d => d.public_id)
        const detBusy = detIds.filter(id => detecting.has(id)).length
        const doMore = (v: string) => {
          if (v === 'key') setKeyOpen(o => !o)
          else if (v === 'dense') setChipDense(x => { try { localStorage.setItem('sf-irt-chip-dense', x ? '0' : '1') } catch { /* noop */ } return !x })
          else if (v === 'empty') setShowEmptyPhones(x => !x)
          else if (v === 'detect') void detectMany(detIds)
          else if (v === 'old') editTeam(t => { t.oldAccs = [...new Set([...t.oldAccs, ...toOld])] })
          else if (v === 'new') editTeam(t => { t.oldAccs = t.oldAccs.filter(k => !toNew.includes(k)) })
          else if (v === 'delgroup') void confirmDialog({ title: `Supprimer le groupe « ${grpFilter} » ?`, text: 'Les iPhones du groupe passent « Sans groupe » (rien d’autre n’est touché).', confirmLabel: 'Supprimer', danger: true }).then(ok => { if (ok) { deleteGroup(grpFilter); setGrpFilter('') } })
          else if (v.startsWith('grp:')) { const g = v.slice(4), ids = [...sel]; editTeam(t => { for (const d of ids) setGroupKeepMarket(t, d, g === '∅' ? null : g, labelOfDev(d)) }); toast(`${ids.length} iPhone(s) → ${g === '∅' ? 'sans groupe' : g}`, 'ok') }
        }
        const MENU: CSSProperties = { ...inp, height: 32, fontSize: 12.5, cursor: 'pointer', maxWidth: 210, flex: '0 1 auto' }
        const MENU_ON: CSSProperties = { color: GOLD, borderColor: 'rgba(233,196,106,0.45)', background: 'rgba(233,196,106,0.1)' }
        const OPT: CSSProperties = { background: FIELD_BG, color: INK }
        return (<>
          {/* UNE ligne : recherche + menus déroulants (demande du propriétaire, 30/11/2026 : « trop de détails » — avant, quatre
              rangées de boutons : filtres, âge des comptes, groupes, marchés) */}
          <div className="sf-m-grid2" style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={pickQ} onChange={e => setPickQ(e.target.value)} placeholder="Rechercher un iPhone ou un compte…" style={{ ...inp, flex: '1 1 200px', minWidth: 0 }} />
            <select value={grpFilter} title="Groupe d’iPhones" onChange={e => { if (e.target.value === '＋') setNewGroup(''); else setGrpFilter(e.target.value) }} style={{ ...MENU, ...(grpFilter ? MENU_ON : {}) }}>
              <option value="" style={OPT}>Tous les groupes</option>
              {groups.map(g => <option key={g} value={g} style={OPT} data-no-tr>{`📁 ${g} · ${devices.filter(d => team.groups[d.public_id] === g).length}`}</option>)}
              {groups.length > 0 && <option value="∅" style={OPT}>Sans groupe</option>}
              <option value="＋" style={OPT}>＋ Créer un groupe…</option>
            </select>
            <select value={mktFilter} title="Marché de l’iPhone" onChange={e => setMktFilter(e.target.value as Market | '')} style={{ ...MENU, ...(mktFilter ? MENU_ON : {}) }}>
              <option value="" style={OPT}>Tous les marchés</option>
              {MARKETS.map(m => <option key={m.k} value={m.k} style={OPT}>{m.label}</option>)}
            </select>
            {!opts?.manage && (
              <select value="" disabled={running} title="Coche exactement les comptes de ce cas, parmi les iPhones affichés" onChange={e => { doCheck(e.target.value); e.target.value = '' }} style={{ ...MENU, color: GOLD, borderColor: 'rgba(233,196,106,0.4)' }}>
                <option value="" style={OPT}>☑ Cocher…</option>
                <option value="all" style={OPT}>{`Tous les iPhones en ligne affichés (${onlineIds.length})`}</option>
                <option value="allNoNew" style={OPT}>{`Tous, sauf les NEW de moins de 24 h (${onlineIds.reduce((n, id) => n + notNew(id).length, 0)} comptes)`}</option>
                {quickRows.length > 0 && <optgroup label="Selon le suivi des comptes" style={OPT}>
                  {(['noreel', 'nocta', 'idle', 'winner', 'pro', 'notpro'] as SegKey[]).map(k => { const sg = SEGMENTS.find(x => x.k === k)!, n = quickRows.filter(r => inSegment(r, k)).length
                    return <option key={k} value={`seg:${k}`} disabled={!n} style={OPT}>{sg.icon} {sg.label} ({n})</option> })}
                </optgroup>}
                {ageAccs.length > 0 && <optgroup label="Selon l’âge du compte" style={OPT}>
                  {AGES.map(g => { const n = ageAccs.filter(x => g.f(x.t)).length; return <option key={g.k} value={`age:${g.k}`} disabled={!n} style={OPT}>{g.label} ({n})</option> })}
                </optgroup>}
                <option value="none" style={OPT}>Tout décocher</option>
              </select>
            )}
            {opts?.manage && <button style={{ ...btn, height: 32, fontSize: 12, color: GOLD, borderColor: 'rgba(233,196,106,0.45)', background: 'rgba(233,196,106,0.1)' }} disabled={running || !detIds.length || detBusy === detIds.length}
              title="Relit les comptes ou containers de ces iPhones, 4 iPhones en même temps" onClick={() => void detectMany(detIds)}>{detBusy ? `Détection… ${detIds.length - detBusy}/${detIds.length}` : `🔍 Tout détecter (${detIds.length})`}</button>}
            <select value="" title="Autres actions" onChange={e => { doMore(e.target.value); e.target.value = '' }} style={{ ...MENU, maxWidth: 110 }}>
              <option value="" style={OPT}>⋯ Plus</option>
              {!opts?.manage && <option value="dense" style={OPT}>{chipDense ? 'Afficher les détails sur les comptes' : 'Revenir à l’affichage compact'}</option>}
              {!opts?.manage && emptyN > 0 && <option value="empty" style={OPT}>{showEmptyPhones ? `Masquer les iPhones pas encore détectés (${emptyN})` : `Afficher les iPhones pas encore détectés (${emptyN})`}</option>}
              {!opts?.manage && detIds.length > 0 && <option value="detect" style={OPT} disabled={running || detBusy === detIds.length}>{`🔍 Relire les iPhones cochés (${detIds.length})`}</option>}
              {toOld.length > 0 && <option value="old" style={OPT}>{`Retirer le badge NEW des comptes cochés (${toOld.length})`}</option>}
              {toNew.length > 0 && <option value="new" style={OPT}>{`Remettre le badge NEW aux comptes cochés (${toNew.length})`}</option>}
              {sel.size > 0 && groups.length > 0 && <optgroup label={`Ranger les ${sel.size} iPhone(s) cochés dans…`} style={OPT}>
                {groups.map(g => <option key={g} value={`grp:${g}`} style={OPT} data-no-tr>{`📁 ${g}`}</option>)}
                <option value="grp:∅" style={OPT}>Sans groupe</option>
              </optgroup>}
              {opts?.manage && grpFilter && grpFilter !== '∅' && <option value="delgroup" style={OPT}>Supprimer le groupe affiché</option>}
              <option value="key" style={OPT}>⚙ Clé iRemoTech · un iPhone manque ?</option>
            </select>
            {detecting.size > 0 && !opts?.manage && <span className="pol-live" style={{ fontSize: 12, color: GOLD }}>{`Détection… ${detecting.size} iPhone(s)`}</span>}
            {newGroup !== null && (
              <span style={{ display: 'inline-flex', gap: 4 }}>
                <input autoFocus value={newGroup} onChange={e => setNewGroup(e.target.value)} placeholder="Nom du groupe" onKeyDown={e => { if (e.key === 'Enter') submitNewGroup(newGroup); if (e.key === 'Escape') { pendingGroupPhone.current = null; setNewGroup(null) } }} style={{ ...inp, width: 150, height: 32, fontSize: 12 }} />
                <button style={{ ...btn, height: 32, fontSize: 12 }} disabled={!newGroup.trim()} onClick={() => submitNewGroup(newGroup)}>Créer</button>
                <button style={{ ...btn, height: 32, fontSize: 12 }} onClick={() => { pendingGroupPhone.current = null; setNewGroup(null) }}>×</button>
              </span>
            )}
          </div>
          {opts?.manage && <div style={{ fontSize: 12, color: DIM, marginBottom: 12 }}>Groupe et marché de chaque iPhone : partagés avec toute l’équipe. Le marché de l’iPhone sert aux descriptions, à la localisation et aux bios de ses comptes (sauf marché propre à un compte).</div>}
          {!list.length && <div style={{ fontSize: 13, color: MUTED, padding: '6px 2px' }}>{base.length ? 'Aucun iPhone ne correspond. Détecte les comptes / containers dans « Téléphones » ou « Comptes Instagram ».' : 'Aucun iPhone.'}</div>}
      <div style={opts?.manage ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 460px), 1fr))', gap: 12, alignItems: 'start' } : { display: 'flex', flexDirection: 'column', borderRadius: 10, border: list.length ? `1px solid ${EDGE}` : 'none', overflow: 'hidden' }}>
        {(() => { contOrder.current = list.flatMap(d => (conts[d.public_id] ?? []).map(c => [d.public_id, c] as [string, string])); return null })()}
        {list.map(d => {
          const id = d.public_id, on = sel.has(id), live = isDeviceOn(d)
          const list = conts[id] ?? [], picked = selConts[id] ?? new Set<string>()
          const kind = kindOf(id), unit = kind === 'normal' ? 'compte' : 'container'
          return (
            <div key={id} className={opts?.manage ? 'pol-card' : 'pol-row'} style={opts?.manage
              ? { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gridTemplateAreas: '"head detect" "sets sets" "chips chips" "add add"', gap: 10, alignItems: 'center', padding: 14, borderRadius: 14, border: `1px solid ${on ? 'rgba(233,196,106,0.45)' : EDGE}`, background: on ? 'rgba(233,196,106,0.04)' : '#0E0E10', opacity: live || on ? 1 : 0.6 }
              : { borderTop: `1px solid ${EDGE}`, background: on ? 'rgba(233,196,106,0.05)' : '#0E0E10', boxShadow: on ? 'inset 3px 0 0 #E9C46A' : 'none', padding: '12px 14px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 8, opacity: live || on ? 1 : 0.6 }}>
              <div onClick={() => togglePhone(id)} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', flex: chipDense && !opts?.manage ? '0 0 250px' : '0 1 440px', minWidth: chipDense && !opts?.manage ? 200 : 240, flexWrap: 'wrap', rowGap: 6, ...(opts?.manage ? { gridArea: 'head', minWidth: 0 } : {}) }}>
                <span title={on ? 'Tout décocher' : 'Tout cocher'} style={{ display: 'grid', placeItems: 'center', width: 18, height: 18, borderRadius: 5, background: on ? GOLD : 'transparent', color: '#0A0A0B', fontSize: 11, fontWeight: 700, border: on ? `1px solid ${GOLD}` : '1px solid rgba(255,255,255,0.2)', flex: 'none' }}>{on ? (list.length && picked.size < list.length ? '–' : '✓') : ''}</span>
                <span style={{ minWidth: 140, flex: '1 1 auto' }}>
                  <span title={deviceLabel(d)} style={{ display: 'block', fontSize: 14, fontWeight: 600, color: INK, whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.25 }}>{deviceLabel(d)}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: MUTED, whiteSpace: 'nowrap' }}>
                    <span style={{ width: 7, height: 7, borderRadius: 99, background: live ? '#22C55E' : '#EF4444', boxShadow: live ? '0 0 6px rgba(34,197,94,.55)' : 'none' }} />
                    {live ? 'En ligne' : 'Hors ligne'} · {list.length ? `${picked.size}/${list.length} ${unit}${list.length > 1 ? 's' : ''}` : 'pas encore détecté'}
                  </span>
                </span>
                {!kind && list.length > 0 && <span title="Type pas sûr (ancienne détection ou saisie à la main) : clique ↻ pour relire l’iPhone" style={{ flex: 'none', height: 22, padding: '0 8px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', fontSize: 11, fontWeight: 600, background: 'rgba(251,191,36,0.1)', color: '#FCD34D', border: '1px solid rgba(251,191,36,0.3)' }}>❓ À vérifier</span>}
                {kind && !(kind === 'normal' && chipDense && !opts?.manage) && <span title={kind === 'normal' ? 'iPhone normal : plusieurs comptes connectés dans Instagram' : 'iPhone jailbreaké : un compte par container Crane'} style={{ flex: 'none', height: 22, padding: '0 8px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', fontSize: 11, fontWeight: 600, background: kind === 'normal' ? 'rgba(96,165,250,0.12)' : 'rgba(233,196,106,0.12)', color: kind === 'normal' ? '#93C5FD' : GOLD, border: `1px solid ${kind === 'normal' ? 'rgba(96,165,250,0.3)' : 'rgba(233,196,106,0.3)'}` }}>{kind === 'normal' ? '📱 iPhone normal' : '🔓 Jailbreak'}</span>}
                {!opts?.manage && team.groups[id] && <span style={{ flex: 'none', fontSize: 11, color: MUTED }} data-no-tr>📁 {team.groups[id]}</span>}
                {!opts?.manage && team.markets[id] && <span style={{ flex: 'none', fontSize: 12 }} title={MARKETS.find(m => m.k === team.markets[id])?.label}>{MARKETS.find(m => m.k === team.markets[id])?.label.split(' ')[0]}</span>}
                {!opts?.manage && newN(id) > 0 && notNew(id).length > 0 && (
                  <button type="button" disabled={running} title={`Coche tous les comptes de cet iPhone sauf les ${newN(id)} NEW de moins de 24 h`}
                    onClick={e => { e.stopPropagation(); pickPhoneNoNew(id) }}
                    style={{ flex: 'none', height: 24, padding: '0 9px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, cursor: 'pointer', color: GOLD, background: 'rgba(233,196,106,0.08)', border: '1px solid rgba(233,196,106,0.35)' }}>☑ Sauf NEW</button>
                )}
              </div>
              {opts?.manage && (
                <div className="sf-m-grid2" style={{ gridArea: 'sets', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.02)', border: `1px solid ${EDGE}` }} onClick={e => e.stopPropagation()}>
                  <select value={team.groups[id] ?? ''} onChange={e => { if (e.target.value === '＋') { pendingGroupPhone.current = id; setNewGroup('') } else setPhoneGroup(id, e.target.value) }} style={{ ...inp, height: 28, fontSize: 12, cursor: 'pointer', maxWidth: 160 }}>
                    <option value="" style={{ background: FIELD_BG }}>📁 Sans groupe</option>
                    {teamGroups(team).map(g => <option key={g} value={g} style={{ background: FIELD_BG }}>📁 {g}</option>)}
                    <option value="＋" style={{ background: FIELD_BG }}>＋ Nouveau groupe…</option>
                  </select>
                  <select value={team.jb.includes(id) ? 'jb' : ''} onChange={e => setPhoneJb(id, e.target.value === 'jb')} title="Type de l’iPhone : la détection auto peut se tromper sur un jailbreak (iRemoTech ne voit que le compte du container ouvert)" style={{ ...inp, height: 28, fontSize: 12, cursor: 'pointer' }}>
                    <option value="" style={{ background: FIELD_BG }}>Type : auto</option>
                    <option value="jb" style={{ background: FIELD_BG }}>🔓 Jailbreak</option>
                  </select>
                  <select value={team.markets[id] ?? ''} onChange={e => setPhoneMarket(id, (e.target.value || null) as Market | null)} style={{ ...inp, height: 28, fontSize: 12, cursor: 'pointer' }}>
                    <option value="" style={{ background: FIELD_BG }}>{(() => { const g = phoneMarket(team, id, deviceLabel(d)); return g.auto && g.market ? `Auto : ${MARKETS.find(m => m.k === g.market)?.label}` : 'Marché…' })()}</option>
                    {MARKETS.map(m => <option key={m.k} value={m.k} style={{ background: FIELD_BG }}>{m.label}</option>)}
                  </select>
                </div>
              )}
              {list.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, flex: '1 1 320px', minWidth: 0, ...(opts?.manage ? { gridArea: 'chips' } : {}) }}>
                  {list.map(c => {
                    const cp = on && picked.has(c), dense = chipDense && !opts?.manage
                    return (
                      <span key={c} className="pol-chip" style={{ display: 'inline-flex', alignItems: 'center', height: 30, borderRadius: 99, fontSize: 12.5, fontWeight: 600, background: cp ? 'rgba(233,196,106,0.14)' : FIELD_BG, color: cp ? '#F3D48A' : '#D4D4D8', border: `1px solid ${cp ? 'rgba(233,196,106,0.55)' : FIELD_EDGE}`, fontVariantNumeric: 'tabular-nums', userSelect: 'none' }}>
                        <span onMouseDown={e => { if (e.button !== 0) return; e.preventDefault()
                          // Maj + clic : coche tous les comptes entre le dernier cliqué et celui-ci (même sur plusieurs iPhones)
                          const ord = contOrder.current, a = contAnchor.current ? ord.findIndex(([d, x]) => d === contAnchor.current![0] && x === contAnchor.current![1]) : -1, b = ord.findIndex(([d, x]) => d === id && x === c)
                          contAnchor.current = [id, c]
                          if (e.shiftKey && a >= 0 && b >= 0) { const r = ord.slice(Math.min(a, b), Math.max(a, b) + 1); for (const d of new Set(r.map(([d]) => d))) if (!sel.has(d)) setSelConts(sc => ({ ...sc, [d]: new Set() })); for (const [d, x] of r) setCont(d, x, true); return }
                          const v = !(on && picked.has(c)); contPaint.current = v; if (!on) setSelConts(sc => ({ ...sc, [id]: new Set() })); setCont(id, c, v) }}
                          onMouseEnter={() => { if (contPaint.current === null) return; if (!on && contPaint.current) setSelConts(sc => ({ ...sc, [id]: new Set() })); if (on || contPaint.current) setCont(id, c, contPaint.current) }}
                          onClick={e => { if (e.detail === 0) toggleCont(id, c) }} style={{ cursor: 'pointer', padding: '0 11px 0 5px', display: 'inline-flex', alignItems: 'center', gap: 6 }} data-no-tr>
                          <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 800, background: cp ? GOLD : 'rgba(255,255,255,0.06)', color: cp ? '#0A0A0B' : 'transparent', border: cp ? 'none' : '1px solid rgba(255,255,255,0.14)' }}>✓</span>{c}
                          {(() => { const cf = connOf(id, c)
                            const isOld = team.oldAccs.includes(`${id}::${c.toLowerCase()}`)
                            if (isOld && !cf?.exact) return <span title="Marqué « déjà là avant » par l’équipe" style={{ fontSize: 10.5, fontWeight: 600, color: DIM }}>ancien</span>
                            if (!cf) return null
                            const t = ageOf(id, c)
                            const col = t === '1d' ? '#4ADE80' : t === '3d' ? '#60A5FA' : t === '7d' ? '#D4D4D8' : DIM
                            const txt = `${cf.exact ? '' : '≥ '}${cf.days} j`
                            const isNewB = t === '1d' || t === '3d'
                            return <span title={cf.exact ? `Connecté sur l’iPhone depuis ${cf.days} jour(s)` : `Connecté sur l’iPhone depuis au moins ${cf.days} jour(s) (date exacte inconnue)`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              {isNewB && <span title={t === '1d' ? 'Ajouté il y a moins de 24 h' : 'Ajouté il y a moins de 3 jours'} style={{ ...TAG, ...(t === '1d' ? NEW_1D : NEW_3D) }}>{dense ? (t === '1d' ? '● NEW 24 h' : 'NEW 3 j') : t === '1d' ? '● NEW < 1 j' : 'NEW < 3 j'}</span>}
                              {!dense && <span style={{ fontSize: 10.5, fontWeight: 600, color: isNewB ? DIM : col }}>{txt}</span>}</span> })()}
                          {(() => { if (opts?.manage) return null
                            const { all, day } = resOf(id, c)
                            const story = Math.max(day?.by.story.lastOk ?? 0, (team.lastStory[`${id}::${c}`] ?? 0) >= startOfToday() ? team.lastStory[`${id}::${c}`] : 0)
                            const b: [string, string, string][] = []
                            const today: string[] = []
                            if (story) today.push('CTA ✓')
                            if (day?.by.reel.ok) today.unshift(`${day.by.reel.ok} Reel${day.by.reel.ok > 1 ? 's' : ''}`)
                            if (day?.by.carousel.ok) today.push(`${day.by.carousel.ok} carr.`)
                            void all
                            const ig = c.startsWith('@') ? igstats[c.slice(1).toLowerCase()] : undefined
                            const hot = liveViral(ig)[0]
                            if (hot) b.push([`🚀 ${hot.views >= 999_500 ? shortNum(hot.views) : `${Math.round(hot.views / 1000)}k`}`, `Reel à ${hot.views.toLocaleString('fr-FR')} vues publié ces 48 h`, '#F472B6'])
                            // échec du jour = raté aujourd'hui et pas réussi depuis
                            const errs = day ? (['reel', 'story', 'carousel', 'setup', 'warmup'] as const).filter(k => day.by[k].err > 0 && (day.by[k].lastErr ?? 0) > (day.by[k].lastOk ?? 0)).length : 0
                            if (errs) b.push([dense ? '⚠' : 'ÉCHEC', 'Échec aujourd’hui (détail dans le suivi des comptes)', '#F87171'])
                            // compact : 🎬 2 (Reels du jour) · 🖼 1 (carrousels) · 🔗 (Story CTA faite) ; le détail en toutes lettres au survol
                            const short = [day?.by.reel.ok ? `🎬 ${day.by.reel.ok}` : '', day?.by.carousel.ok ? `🖼 ${day.by.carousel.ok}` : '', story ? '🔗' : ''].filter(Boolean)
                            return <>{today.length > 0 && <span data-no-tr={dense ? true : undefined} title={dense ? `Aujourd’hui : ${today.join(' · ')}` : 'Publié par ScaleFlow aujourd’hui (remis à zéro chaque jour à minuit)'} style={{ fontSize: 10.5, fontWeight: 600, color: '#86EFAC', whiteSpace: 'nowrap' }}>{dense ? short.join(' ') : today.join(' · ')}</span>}{b.map(([t, title, col]) => <span key={t} title={title} style={{ ...TAG, color: col, background: `${col}1F` }}>{t}</span>)}</>
                          })()}
                          {(() => { const cs = contStates[id]?.[c]; if (!cs || c.startsWith('@')) return null
                            return <span title={`Vérifié à l’écran le ${new Date(cs.at).toLocaleString()}`} style={{ fontSize: 11, fontWeight: 500, color: cs.state === 'account' ? '#86EFAC' : cs.state === 'empty' ? DIM : cs.state === 'blocked' ? '#F87171' : DIM }}>
                              {cs.state === 'account' ? `· @${cs.username ?? '?'}` : cs.state === 'empty' ? '· vide' : cs.state === 'blocked' ? '· 🤖' : '· ?'}
                            </span> })()}
                        </span>
                        {opts?.manage && <span onClick={() => removeC(id, c)} title="Retirer" style={{ cursor: 'pointer', color: DIM, padding: '0 8px 0 0', fontSize: 14 }}>×</span>}
                      </span>
                    )
                  })}
                </div>
              ) : <div style={{ fontSize: 12.5, color: MUTED, flex: '1 1 320px', ...(opts?.manage ? { gridArea: 'chips', padding: '10px 12px', borderRadius: 10, border: `1px dashed ${FIELD_EDGE}` } : {}) }}>Pas encore détecté : « 🔍 Détecter » lit les containers (jailbreak) ou les comptes Instagram (iPhone normal).</div>}
              {!opts?.manage && list.length > 0 && (
                <button style={{ ...btn, height: 28, fontSize: 13, padding: '0 9px', marginLeft: 'auto' }} disabled={running || detecting.has(id) || !live} title="Relire les comptes / containers de cet iPhone (un compte ajouté ? clique ici)" onClick={() => void detectOne(id)}>{detecting.has(id) ? '…' : '↻'}</button>
              )}
              {(opts?.manage || !list.length) && (
                <button style={{ ...btn, height: 30, fontSize: 12, padding: '0 12px', marginLeft: 'auto', ...(opts?.manage ? { gridArea: 'detect', marginLeft: 0, color: GOLD, borderColor: 'rgba(233,196,106,0.4)', background: 'rgba(233,196,106,0.1)' } : {}) }} disabled={running || detecting.has(id) || !live} title={kind === 'normal' ? 'Ouvre Instagram → Profil → liste des comptes, et lit les comptes connectés' : 'Lit les containers Crane (ou, sur un iPhone normal, les comptes Instagram connectés)'} onClick={() => void detectOne(id)}>{detecting.has(id) ? 'Détection…' : '🔍 Détecter'}</button>
              )}
              {opts?.manage && (
                <div style={{ gridArea: 'add', display: 'flex', gap: 6 }}>
                  <input value={newC[id] ?? ''} onChange={e => setNewC(v => ({ ...v, [id]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') addC(id) }} placeholder={kind === 'normal' ? 'Ajouter à la main (ex. @compte)' : 'Ajouter à la main (ex. 6, ou @compte)'} style={{ ...inp, height: 28, flex: 1, minWidth: 0, fontSize: 12 }} />
                  <button style={{ ...btn, height: 28, fontSize: 12 }} onClick={() => addC(id)}>Ajouter</button>
                </div>
              )}
            </div>
          )
        })}
      </div>
        </>)
      })()}
    </Step>
  )

  // Progression : une ligne par iPhone/container (statut + dernière étape), journal détaillé repliable.
  // Comptes suivis par les managers (iPhones normaux seulement) : la même liste pour Résultats et pour l'accueil
  const followedAccounts = () => devices.filter(d => kindOf(d.public_id) !== 'jb').flatMap(d => (conts[d.public_id] ?? []).filter(c => c.startsWith('@')).map(c => {
    const cf = connOf(d.public_id, c), t = ageOf(d.public_id, c)
    return { name: c, device: d.public_id, phone: deviceLabel(d), group: team.groups[d.public_id] ?? null, days: cf?.days ?? null, exact: !!cf?.exact, isNew: t === '1d' || t === '3d', fresh: t === '1d', market: accountMarket(team, d.public_id, c, deviceLabel(d)), ctaLink: linkOf(d.public_id, c), ctaManual: manualLinkOf(d.public_id, c), gms: gmsOf(gms, linkOf(d.public_id, c)), bioMark: bioMarks[c.slice(1).toLowerCase()] ?? null, ...(() => { const u = c.slice(1).toLowerCase(), ig = statusView(igStatus[u]); return { ig, pro: proOf(ig, proMarks[u]) } })() }
  }))
  // Liste des comptes de ScaleFlow comparée à la DERNIÈRE lecture iRemoTech de chaque iPhone normal (demande du
  // propriétaire, 05/12/2026 : « trop de comptes périmés et pas les nouveaux comptes ajoutés ») : bandeau du Suivi des
  // comptes + « Mettre à jour » (la lecture iRemoTech fait foi ; stats des nouveaux comptes lues tout de suite)
  // Une lecture À L'ÉCRAN plus récente que la lecture iRemoTech passe avant elle, compte par compte (`refineDrift`) : un
  // compte ajouté en journée et lu par « Détecter » n'est plus retiré, un compte que l'écran n'a pas trouvé n'est pas remis.
  const listDrift = () => devices.filter(d => kindOf(d.public_id) !== 'jb').flatMap(d => {
    const cur = conts[d.public_id] ?? []
    const raw = scanDrift(cur, irtJobs[d.public_id] ?? [], Date.now())
    const r = raw && seenSt ? refineDrift(cur, raw, a => seenSt.seen[seenKey(d.public_id, a)] ?? 0, a => seenSt.miss[seenKey(d.public_id, a)] ?? 0) : raw
    return r ? [{ dev: d.public_id, name: deviceLabel(d), ...r }] : []
  })
  const syncListsFromIrt = (dr: ReturnType<typeof listDrift>, auto = false) => {
    if (!dr.length) return
    for (const d of dr) saveDevContainers(d.dev, d.next)
    setConts(c => { const n = { ...c }; for (const d of dr) n[d.dev] = d.next; return n })
    setSelConts(sc => { const n = { ...sc }; for (const d of dr) if (n[d.dev]) n[d.dev] = new Set([...n[d.dev]].filter(c => d.next.includes(c))); return n })
    const added = dr.flatMap(d => d.added), gone = dr.flatMap(d => d.gone)
    setLogs(l => [...l.slice(-1500), `🔄 Liste des comptes recalée sur iRemoTech${auto ? ' (automatique)' : ''} : ${added.length} ajouté(s)${added.length ? ` (${added.join(', ')})` : ''}, ${gone.length} retiré(s)${gone.length ? ` (${gone.join(', ')})` : ''}`])
    if (added.length) void refreshIgStats(false, added)
    toast(`Liste des comptes à jour : ${added.length} ajouté(s), ${gone.length} retiré(s)`, 'ok')
    setDriftOpen(false)
  }
  driftFns.current = { listDrift, syncListsFromIrt }
  // « Avant de lancer » : ce qui ferait rater ou gêner le lancement, vu AVANT de cliquer (comptes tout neufs, déjà
  // publiés aujourd'hui, sans lien CTA, iPhone hors ligne, pas assez de médias). `bad` = le lancement en sera amputé.
  const preflight = (kind: 'reel' | 'carousel' | 'story' | 'warmup'): { tone: 'warn' | 'bad'; text: string }[] => {
    const out: { tone: 'warn' | 'bad'; text: string }[] = []
    const picked = [...sel].flatMap(d => [...(selConts[d] ?? [])].map(c => ({ d, c })))
    if (!picked.length) return out
    const off = [...sel].filter(d => (selConts[d]?.size ?? 0) > 0 && !devices.some(x => x.public_id === d && isDeviceOn(x))).length
    if (off) out.push({ tone: 'bad', text: `${off} iPhone(s) hors ligne : leurs comptes ne seront pas faits` })
    if (kind !== 'warmup') {
      const fresh = picked.filter(x => ageOf(x.d, x.c) === '1d').length, young = picked.filter(x => ageOf(x.d, x.c) === '3d').length
      if (fresh) out.push({ tone: 'warn', text: `${fresh} compte(s) de moins de 24 h coché(s) : mieux vaut attendre avant d’y publier` })
      else if (young) out.push({ tone: 'warn', text: `${young} compte(s) de moins de 3 jours coché(s)` })
    }
    if (kind === 'reel' || kind === 'carousel') {
      const done = picked.filter(x => (resOf(x.d, x.c).day?.by[kind].ok ?? 0) > 0).length
      if (done) out.push({ tone: 'warn', text: kind === 'reel' ? `${done} compte(s) ont déjà publié un Reel aujourd’hui` : `${done} compte(s) ont déjà publié un carrousel aujourd’hui` })
      const need = picked.length * sessMax * (kind === 'carousel' ? carCount : 1)
      const src = kind === 'carousel' ? photoSrc : reelSrc, pool = kind === 'carousel' ? photoPool : reelPool
      const have = src.mode === 'pick' ? (pool.length || null) : src.folder ? (() => { const f = bankSum?.folders.find(x => x.name === src.folder); return f ? (kind === 'carousel' ? f.image : f.video) : null })() : null
      if (have != null && have < need) out.push({ tone: 'bad', text: kind === 'carousel' ? `Il faut ${need} photo(s) différentes, il n’y en a que ${have}` : `Il faut ${need} vidéo(s) différentes, il n’y en a que ${have}` })
    }
    if (kind === 'story') {
      const noLink = picked.filter(x => !(linkOf(x.d, x.c) || storyLink.trim())).length
      if (noLink) out.push({ tone: 'bad', text: `${noLink} compte(s) sans lien CTA` })
      const done = picked.filter(x => (resOf(x.d, x.c).day?.by.story.ok ?? 0) > 0 || (team.lastStory[`${x.d}::${x.c}`] ?? 0) >= startOfToday()).length
      if (done) out.push({ tone: 'warn', text: `${done} compte(s) ont déjà une Story CTA aujourd’hui` })
    }
    return out
  }
  // Depuis le suivi des comptes : les comptes choisis sont cochés dans l'écran de lancement, prêt à lancer
  // Statut Instagram lu À LA DEMANDE (fiche du compte ou comptes cochés dans Suivi des comptes) : même lecture que le
  // scan de 6 h 30 (automation iRemoTech `account_status`), un compte après l'autre par iPhone, iPhones en parallèle.
  // iRemoTech pilote l'iPhone ~2 min par compte : rien ne doit y toucher pendant ce temps. Le résultat arrive dans
  // l'historique iRemoTech, donc chez tous les collègues au prochain rafraîchissement (2 min).
  const readStatusNow = (accs: { device: string; name: string }[]) => {
    const key = irt.key
    if (!key) { toast('Clé iRemoTech absente', 'bad'); return }
    if (runningRef.current) { toast('Une automatisation tourne sur ce PC : lance la lecture du statut après', 'bad'); return }
    const k = (d: string, n: string) => `${d}::${n.toLowerCase()}`
    const todo = accs.filter(a => a.name.startsWith('@') && !['wait', 'run'].includes(statusRun[k(a.device, a.name)]?.s ?? ''))
    if (!todo.length) return
    setStatusRun(m => ({ ...m, ...Object.fromEntries(todo.map(a => [k(a.device, a.name), { s: 'wait' as const }])) }))
    toast(`Lecture du statut de ${todo.length} compte(s) : environ 2 min par compte, ne touche pas aux iPhones concernés`, 'ok')
    const byDev = new Map<string, string[]>()
    for (const a of todo) byDev.set(a.device, [...(byDev.get(a.device) ?? []), a.name])
    const jobsNow = irtJobs
    pcStatusGate.seed(Object.values(jobsNow).flat())
    pcStatusGate.onWait = ms => toast(`Limite iRemoTech : ${STATUS_AGENCY_PER_HOUR} comptes par heure pour toute l’agence → prochaine lecture dans ${fmtWait(ms)}`, 'ok')
    for (const [dev, names] of byDev) void (async () => {
      for (const name of names) {
        const id = k(dev, name), u = name.slice(1).toLowerCase()
        let token = await pcStatusGate.take(() => false)
        setStatusRun(m => ({ ...m, [id]: { s: 'run' } }))
        let res: { s: 'ok' | 'err'; msg: string; url?: string }
        try {
          let r = await accountStatusAndWait(key, dev, u)
          // refus « limite de l'agence » (50 comptes par heure) : attente puis le même compte est relu (3 fois au plus) ;
          // refus parce que CE compte a été lu il y a moins de 30 min : « lu trop récemment »
          const mine = accountLimited(jobsNow[dev] ?? [], u, Date.now())
          for (let waits = 0; r.recent && !mine && waits < 3; waits++) {
            if (token != null) pcStatusGate.release(token)   // un refus ne compte pas chez iRemoTech
            pcStatusGate.pause(r.retryAfter)
            setStatusRun(m => ({ ...m, [id]: { s: 'wait', msg: `limite iRemoTech atteinte (${STATUS_AGENCY_PER_HOUR} comptes par heure pour l’agence) : relu dans ${fmtWait((r.retryAfter ?? 600) * 1000)}` } }))
            token = await pcStatusGate.take(() => false)
            setStatusRun(m => ({ ...m, [id]: { s: 'run' } }))
            r = await accountStatusAndWait(key, dev, u)
          }
          if (r.recent && token != null) pcStatusGate.release(token)
          const st = r.job?.status === 'completed' ? Object.values(statusFromJobs([r.job]))[0] : undefined
          if (r.job) { const job = r.job; setIrtJobs(m => ({ ...m, [dev]: [job, ...(m[dev] ?? []).filter(x => x.job_id !== job.job_id)] })) }
          const reason = String(r.job?.failure?.reason ?? '')
          res = st ? { s: 'ok', msg: statusLine(st) }
            : r.recent ? { s: 'err', msg: mine ? 'lu il y a moins de 30 min : iRemoTech refuse une nouvelle lecture, réessaie plus tard' : `limite iRemoTech (${STATUS_AGENCY_PER_HOUR} comptes par heure pour l’agence) : réessaie plus tard` }
            : r.code === 'account_not_found' ? { s: 'err', msg: 'pas enregistré sur cet iPhone dans le tableau de bord iRemoTech (ou sous un autre nom)', url: String(devices.find(d => d.public_id === dev)?.dashboard_url ?? '') || undefined }
            : r.busy ? { s: 'err', msg: 'pas fini à temps : iPhone utilisé pendant la lecture ?' }
            : { s: 'err', msg: r.job ? STATUS_FAIL[reason] ?? (reason || r.job.status) : r.error ?? 'sans réponse' }
        } catch (e) { res = { s: 'err', msg: e instanceof Error ? e.message : String(e) } }
        setStatusRun(m => ({ ...m, [id]: res }))
        toast(`${name} : ${res.msg}`, res.s === 'ok' ? 'ok' : 'bad')
      }
    })()
  }
  const launchOn = (kind: 'reel' | 'story' | 'warmup' | 'pro' | 'link', accs: { device: string; name: string }[]) => {
    const by: Record<string, Set<string>> = {}
    for (const a of accs) (by[a.device] ??= new Set()).add(a.name)
    // « 💼 Passer en pro » (fiche d'un compte, comptes cochés du Suivi) : lancé TOUT DE SUITE, sans changer d'écran —
    // seul le type du compte est touché (ni photo ni bio) ; sur ce PC, ou sur le serveur si c'est le réglage courant
    if (kind === 'pro') {
      if (running) { toast('Une automatisation tourne déjà sur ce PC : relance le passage en pro après', 'bad'); return }
      toast(serverMode ? `💼 Passage en compte professionnel envoyé au serveur pour ${accs.length} compte(s) : le badge PRO s’affiche dès que c’est fait` : `💼 Passage en compte professionnel lancé sur ce PC pour ${accs.length} compte(s) : le badge PRO s’affiche dès que c’est fait`, 'ok')
      void runSetup(Object.fromEntries(Object.entries(by).map(([d, v]) => [d, [...v]])), { pfp: false, bio: false, pro: true })
      return
    }
    // « 🔗 Lien en bio » (fiche d'un compte, comptes cochés du Suivi) : même principe, seul le lien CTA du compte est ajouté
    // dans les liens du profil (rien n'est fait s'il y est déjà ; un autre lien n'est jamais retiré depuis ce bouton)
    if (kind === 'link') {
      if (running) { toast('Une automatisation tourne déjà sur ce PC : relance le lien en bio après', 'bad'); return }
      const none = accs.filter(a => !linkOf(a.device, a.name))
      if (none.length === accs.length) { toast('Aucun lien CTA pour ces comptes : règle d’abord le domaine des liens (écran Story CTA)', 'bad'); return }
      toast(`🔗 Lien en bio ${serverMode ? 'envoyé au serveur' : 'lancé sur ce PC'} pour ${accs.length - none.length} compte(s)${none.length ? ` (${none.length} sans lien CTA)` : ''}`, 'ok')
      void runSetup(Object.fromEntries(Object.entries(by).map(([d, v]) => [d, [...v]])), { pfp: false, bio: false, pro: false, link: true })
      return
    }
    setSel(new Set(Object.keys(by))); setSelConts(by)
    if (kind === 'warmup') goTab('warmup'); else { setStorySub(kind === 'story'); goTab('posting') }
    toast(`${accs.length} compte(s) coché(s) : vérifie les réglages puis lance`, 'ok')
  }
  // « Reposter en Trial » (bouton d'un Reel, vue Reels) : les copies sont prêtes dans leur dossier → le posting part TOUT
  // DE SUITE sur les comptes choisis (le compte du Reel par défaut), option Trial imposée pour ce lancement seulement ;
  // les réglages du Posting (description, pause entre deux posts, options) servent tels quels, sans être modifiés.
  const trialReady = (folder: string, accs: { device: string; name: string }[], per: number, where: 'pc' | 'server') => {
    const by: Record<string, Set<string>> = {}, only: Record<string, string[]> = {}
    for (const a of accs) { (by[a.device] ??= new Set()).add(a.name); (only[a.device] ??= []).push(a.name) }
    setTrialReel(null)
    setSel(new Set(Object.keys(by))); setSelConts(by)
    setPostTypeS('reel'); setStorySub(false); goTab('posting')   // le journal du lancement est sur l'écran Posting
    void run('reel', only, { folder, trial: true, perAcct: per, where })
  }
  const LogPanel = () => {
    if (!logs.length && !running) return runHistory.length ? (
      <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12.5, color: MUTED }}>📜 Journaux des lancements précédents</span>
        <select onChange={e => { const h = runHistory[Number(e.target.value)]; if (h) { setLogs(h.logs); setShowLog(true) } }} defaultValue="" style={{ ...inp, height: 30, maxWidth: 360, cursor: 'pointer' }}>
          <option value="" disabled>Choisir un lancement…</option>
          {runHistory.map((h, i) => <option key={h.at} value={i} style={{ background: FIELD_BG }}>{new Date(h.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {h.title}</option>)}
        </select>
      </div>
    ) : null
    const rows = progressRows(logs)
    return (
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: rows.length ? 12 : 6 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: INK }}>{running ? 'En cours' : 'Terminé'}</span>
          {rows.length > 0 && <span style={{ fontSize: 12.5, color: MUTED }}>{rows.filter(r => r.state === 'ok').length} réussi(s) · {rows.filter(r => r.state === 'fail').length} échec(s){rows.some(r => r.state === 'skip') ? ` · ${rows.filter(r => r.state === 'skip').length} passé(s)` : ''}</span>}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button style={{ ...btn, height: 28, fontSize: 12 }} onClick={() => setShowLog(v => !v)}>{showLog ? 'Masquer le journal' : 'Journal détaillé'}</button>
            {running && runId && <button style={{ ...btn, height: 28, fontSize: 12, background: 'rgba(239,68,68,0.08)', color: '#F87171', borderColor: 'rgba(239,68,68,0.2)' }} onClick={() => cancelRun(runId)}>■ Arrêter</button>}
            {/* copiable À TOUT MOMENT, même pendant un lancement */}
            <button style={{ ...btn, height: 28, fontSize: 12 }} disabled={!logs.length} onClick={() => { try { navigator.clipboard.writeText(logs.join('\n')); toast('Journal copié : colle-le à Claude ou à l’équipe', 'ok') } catch { toast('Copie impossible', 'bad') } }}>📋 Copier le journal</button>
            {!running && lastFail && (() => {
              const n = Object.values(lastFail.map).reduce((k, l) => k + l.length, 0)
              if (!n) return null
              const relaunch = () => { const only = lastFail.map; lastFail.kind === 'setup' ? void runSetup(only) : void run(lastFail.kind, only) }
              return <button style={{ ...btn, height: 28, fontSize: 12, background: 'rgba(233,196,106,0.12)', color: GOLD, borderColor: 'rgba(233,196,106,0.4)' }} title={Object.entries(lastFail.map).map(([d, l]) => `${(() => { const x = devices.find(z => z.public_id === d); return x ? deviceLabel(x) : d })()} : ${l.join(', ')}`).join('\n')} onClick={relaunch}>{`🔁 Relancer les ${n} échec(s)`}</button>
            })()}
            {!running && <button style={{ ...btn, height: 28, fontSize: 12 }} onClick={() => setLogs([])}>Effacer</button>}
          </span>
        </div>
        {rows.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {rows.map(r => (
              <div key={r.tag} className="pol-row" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 10, background: '#0D0D0F', border: `1px solid ${r.state === 'fail' ? 'rgba(239,68,68,0.25)' : r.state === 'ok' ? 'rgba(34,197,94,0.18)' : EDGE}` }}>
                <span style={{ flex: 'none', width: 9, height: 9, borderRadius: 99, background: r.state === 'ok' ? '#22C55E' : r.state === 'fail' ? '#EF4444' : r.state === 'skip' ? '#7C7C86' : GOLD, animation: r.state === 'run' && running ? 'aPulse 1.4s ease-in-out infinite' : 'none' }} />
                <span data-no-tr style={{ flex: 'none', minWidth: 130, fontSize: 13, fontWeight: 600, color: INK }}>{r.tag}</span>
                <span data-no-tr style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: MUTED, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.last}</span>
              </div>
            ))}
          </div>
        )}
        {(showLog || !rows.length) && <div data-no-tr style={{ ...logBox, maxHeight: 320, marginTop: rows.length ? 10 : 0 }}>{logs.join('\n') || 'En cours…'}</div>}
      </div>
    )
  }

  const TAB_TITLE: Record<IrtTab, { title: string; sub: string }> = {
    setup: { title: 'Setup compte', sub: 'Photo de profil unique (générateur rose) et bio selon le marché de chaque compte, posées directement sur l’iPhone.' },
    home: { title: 'Accueil', sub: 'Ce qu’il y a à traiter aujourd’hui, tes marchés et tes lancements en un coup d’œil.' },
    phones: { title: 'Mes iPhones', sub: 'Tes iPhones iRemoTech : containers Crane (jailbreak) ou comptes Instagram connectés (iPhone normal). « Détecter » les lit directement sur l’iPhone.' },
    posting: { title: 'Posting', sub: 'Reels, carrousels photo ou Story CTA : choisis où, quoi, et lance. Chaque compte publie à son tour.' },
    story: { title: 'Posting', sub: 'Reels, carrousels photo ou Story CTA : choisis où, quoi, et lance. Chaque compte publie à son tour.' },
    warmup: { title: 'Warm-up', sub: 'Fais vivre tes comptes comme un humain, container par container.' },
    account: { title: 'Créer des comptes', sub: 'Un compte Instagram dans chaque container vide, numéro et code SMS automatiques.' },
    igaccounts: { title: 'Comptes Instagram', sub: 'Tous les comptes de tes iPhones, relus depuis iRemoTech : statut, publications, abonnés, warm-ups. Vérifie et chauffe en un clic.' },
    resultats: { title: 'Suivi des comptes', sub: 'Ce qu’il y a à faire sur chaque compte, les Reels qui marchent et le détail des automatisations.' },
    serveur: { title: 'Serveur', sub: 'Tes automatisations qui tournent PC éteint : serveurs, sessions en cours et programmées, résultats et relances.' },
    comptes: { title: 'Comptes créés', sub: 'Identifiants, numéros et historique des comptes créés depuis ScaleFlow.' },
    presets: { title: 'Presets', sub: 'Tes façons de poster, gardées une fois pour toutes : iPhones, dossier, marché, rythme. Un clic pour lancer.' },
  }
  // Bannière photo de chaque onglet (images générées, public/site/irt-*.webp)
  const TAB_IMAGE: Record<IrtTab, string> = {
    home: 'site/irt-home.webp', phones: 'site/irt-phones.webp', igaccounts: 'site/irt-phones.webp', posting: 'site/irt-posting.webp',
    story: 'site/irt-story.webp', warmup: 'site/irt-warmup.webp', account: 'site/irt-account.webp', comptes: 'site/irt-account.webp', resultats: 'site/irt-posting.webp', serveur: 'site/irt-home.webp', setup: 'site/irt-setup.webp', presets: 'site/irt-posting.webp',
  }
  const TABS: { k: IrtTab; label: string; icon: string }[] = [
    { k: 'home', label: 'Accueil', icon: '🏠' },
    { k: 'phones', label: 'Téléphones', icon: '📱' },
    { k: 'igaccounts', label: 'Comptes', icon: '👥' },
    { k: 'posting', label: 'Posting', icon: '🎬' },
    { k: 'setup', label: 'Setup compte', icon: '🪪' },
    { k: 'warmup', label: 'Warm-up', icon: '🔥' },
    { k: 'account', label: 'Création de compte', icon: '🆕' },
    { k: 'comptes', label: 'Comptes créés', icon: '🆕' },
    { k: 'resultats', label: 'Résultats', icon: '📊' },
    { k: 'serveur', label: 'Serveur', icon: '☁' },
    { k: 'presets', label: 'Presets', icon: '🧩' },
  ]

  return (
    <div className="sf-pol" style={{ animation: 'aIn .3s cubic-bezier(0.16,1,0.3,1) both', ['--pol' as string]: GOLD, ['--pol-soft' as string]: 'rgba(233,196,106,0.16)', ['--pol-glow' as string]: 'rgba(233,196,106,0.55)' } as CSSProperties}>
      <style>{POLISH_CSS}</style>
      <H title={TAB_TITLE[curTab].title} sub={TAB_TITLE[curTab].sub} image={TAB_IMAGE[curTab === 'posting' && storySub ? 'story' : curTab]}
        right={<span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span style={pill}><span style={{ width: 7, height: 7, borderRadius: 99, background: onlineN ? '#22C55E' : '#EF4444' }} />{onlineN}/{devices.length} iPhone{devices.length > 1 ? 's' : ''} en ligne</span>
          {usage?.billing?.free_remaining_today?.actions != null && <span style={pill} title="Actions gratuites restantes aujourd’hui (iRemoTech)">⚡ {usage.billing.free_remaining_today.actions.toLocaleString('fr-FR')} actions gratuites</span>}
          {usage?.billing?.cap_micros != null && <span style={pill} title="Dépensé ce mois / plafond (iRemoTech)">💳 {((usage.billing.spent_micros ?? 0) / 1e6).toFixed(2)} / {(usage.billing.cap_micros / 1e6).toFixed(0)} $</span>}
          {budget?.budget != null && <span style={pill} title="Quota iRemoTech du jour">{budget.remaining ?? '—'} / {budget.budget} actions restantes</span>}
        </span>} />

      {/* Barre d'onglets (mode autonome ; en infra, la nav de gauche gère les onglets) */}
      {!onTab && (
        <div style={{ ...seg, display: 'flex', flexWrap: 'wrap', width: 'fit-content', maxWidth: '100%', marginBottom: 16 }}>
          {TABS.map(t => {
            const on = curTab === t.k
            return (
              <button key={t.k} onClick={() => goTab(t.k)} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 30, padding: '0 12px', borderRadius: 5, cursor: 'pointer', fontSize: 13, fontWeight: 500, background: on ? 'rgba(255,255,255,0.08)' : 'transparent', color: on ? INK : MUTED, border: 'none' }}>
                <span>{t.icon}</span>{t.label}
                {t.k === 'phones' && totalJobs > 0 && <span style={{ fontSize: 11, fontWeight: 500, padding: '0 6px', borderRadius: 4, background: '#18181B', border: '1px solid rgba(255,255,255,0.08)', color: GOLD, fontVariantNumeric: 'tabular-nums' }}>{totalJobs}</span>}
              </button>
            )
          })}
        </div>
      )}

      {err &&<div style={{ ...card, color: '#F87171', fontSize: 13, textAlign: 'center' }}>{err}</div>}
      {loading && <div style={{ ...card, color: MUTED, fontSize: 13, textAlign: 'center' }}>Connexion à iRemoTech…</div>}

      {/* ─────────────── ONGLET TÉLÉPHONES (gestion complète) ─────────────── */}
      {curTab === 'home' && (() => {
        const accs = devices.flatMap(d => deviceAccounts(irtJobs[d.public_id] ?? [], (conts[d.public_id] ?? []).filter(c => c.startsWith('@')), null, { shared: true }).accounts)
        const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12, marginBottom: 18 }
        // tuiles « Que veux-tu faire ? » : une action = une grosse carte cliquable avec sa phrase d'explication
        const tile = (go: IrtTab, icon: string, title: string, sub: string, story = false) => (
          <div key={title} role="button" className="pol-card pol-tile" onClick={() => { if (go === 'posting') setStorySub(story); goTab(go) }}
            style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '15px 16px', borderRadius: 14, cursor: 'pointer', background: 'linear-gradient(180deg, #151518 0%, #101012 100%)', border: `1px solid ${EDGE}`, boxShadow: '0 12px 30px -24px rgba(0,0,0,.9)' }}>
            <span aria-hidden="true" style={{ flex: 'none', width: 42, height: 42, borderRadius: 12, display: 'grid', placeItems: 'center', fontSize: 20, background: 'linear-gradient(180deg, rgba(233,196,106,0.2), rgba(233,196,106,0.06))', border: '1px solid rgba(233,196,106,0.3)' }}>{icon}</span>
            <span style={{ minWidth: 0, flex: 1 }}>
              <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700, color: INK, letterSpacing: '-0.01em' }}>{title}</span>
              <span style={{ display: 'block', fontSize: 12, color: MUTED, marginTop: 2, lineHeight: 1.4 }}>{sub}</span>
            </span>
            <span aria-hidden="true" style={{ flex: 'none', color: DIM, fontSize: 16 }}>›</span>
          </div>
        )
        // chiffres du jour (comptes des iPhones normaux, stats Instagram relues chaque jour)
        const mine = Object.entries(conts).filter(([d]) => kindOf(d) !== 'jb').flatMap(([, l]) => l).filter(c => c.startsWith('@')).map(c => igstats[c.slice(1).toLowerCase()]).filter(Boolean)
        const read = mine.filter(x => !x.missing)
        const sum = (f: (x: IgStat) => number) => read.reduce((n, x) => n + f(x), 0)
        const big = shortNum
        const ctaN = read.filter(x => x.storyLink).length
        // chiffres affichés seulement quand les données partagées sont arrivées (jamais un chiffre provisoire qui change)
        const kpi = (label: string, v: React.ReactNode, sub: string, color = INK, go?: IrtTab, bar?: number, ready = dataReady) => (
          <div key={label} className="pol-card" role={go ? 'button' : undefined} onClick={go ? () => goTab(go) : undefined} style={{ minWidth: 0, padding: '14px 16px', borderRadius: 14, cursor: go ? 'pointer' : 'default', background: 'linear-gradient(180deg, #141417 0%, #101012 100%)', border: `1px solid ${EDGE}` }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: MUTED, letterSpacing: '.02em' }}>{label}</div>
            <div style={{ marginTop: 6, fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1, color: ready ? color : DIM, fontVariantNumeric: 'tabular-nums' }}>{ready ? v : '…'}</div>
            {bar != null && <div style={{ marginTop: 8, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}><div style={{ width: `${ready ? Math.round(Math.max(0, Math.min(1, bar)) * 100) : 0}%`, height: '100%', borderRadius: 99, background: color }} /></div>}
            <div style={{ marginTop: 6, fontSize: 11.5, color: DIM }}>{ready ? sub : 'chargement…'}</div>
          </div>
        )
        const head = (t: string) => <div style={{ fontSize: 13, fontWeight: 700, color: INK, margin: '6px 0 10px' }}>{t}</div>
        const followed = followedAccounts()
        return (<>
          <IrtDayReport compact scope={teamScope} loading={!dataReady} reading={statsProg} accounts={followed} igstats={igstats} entries={resEntries} lastStory={team.lastStory}
            onOpen={() => { try { localStorage.setItem('sf-irt-res-view', JSON.stringify('day')) } catch { /* noop */ } goTab('resultats') }} />
          <CrmInbox scope={teamScope} loading={!dataReady} reading={statsProg} accounts={followed} igstats={igstats} entries={resEntries} phonesDown={devices.length - onlineN} onPhones={() => goTab('phones')}
            onOpen={(seg, market) => { try { localStorage.setItem('sf-irt-crm-seg', seg); localStorage.setItem('sf-irt-res-view', JSON.stringify('crm')); localStorage.setItem('sf-irt-res-mkt', JSON.stringify(market ?? '')) } catch { /* noop */ } goTab('resultats') }} />
          {head('Aujourd’hui')}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 20 }}>
            {kpi('iPhones en ligne', <>{onlineN}<span style={{ fontSize: 15, color: DIM, fontWeight: 500 }}> / {devices.length}</span></>, teamGroups(team).length ? `${teamGroups(team).length} groupe(s)` : 'aucun groupe', onlineN === devices.length && devices.length ? '#4ADE80' : GOLD, 'phones', devices.length ? onlineN / devices.length : 0, dataReady || devices.length > 0)}
            {kpi('Comptes Instagram', accs.length, `${createdAccts.filter(a => a.ok).length} créé(s) par ScaleFlow`, INK, 'igaccounts')}
            {kpi('Abonnés (total)', read.length ? big(sum(x => x.followers ?? 0)) : '—', read.length ? `${read.length} compte(s) avec des stats` : 'stats pas encore relues', INK, 'resultats')}
            {kpi('Reels publiés (24 h)', read.length ? sum(x => x.reels24 ?? 0) : '—', read.length ? `${big(sum(x => x.views24 ?? 0))} vues` : 'vus sur Instagram', '#4ADE80', 'resultats')}
            {kpi('Story CTA en ligne', read.length ? <>{ctaN}<span style={{ fontSize: 15, color: DIM, fontWeight: 500 }}> / {read.length}</span></> : '—', read.length ? (read.length - ctaN ? `${read.length - ctaN} à faire` : 'toutes faites') : 'avec le lien', ctaN === read.length && read.length ? '#4ADE80' : GOLD, 'resultats', read.length ? ctaN / read.length : undefined)}
            {kpi('🚀 Viraux (48 h)', read.filter(x => liveViral(x).length).length, 'Reel ≥ 5 000 vues', '#F472B6', 'resultats')}
          </div>
          {head('Lancer une action')}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 10, marginBottom: 20 }}>
            {tile('posting', '🎬', 'Publier des Reels', 'Reels ou carrousels photo sur tes comptes, chacun à son tour.')}
            {tile('posting', '🔗', 'Story CTA', 'Une Story avec le lien de chaque compte, sticker placé tout seul.', true)}
            {tile('setup', '🪪', 'Mettre en place un compte', 'Photo de profil unique et bio selon le marché.')}
            {tile('warmup', '🔥', 'Faire un warm-up', 'Tes comptes scrollent comme un humain pour rester crédibles.')}
            {tile('account', '🆕', 'Créer des comptes', 'Un compte dans chaque container vide, numéro et SMS automatiques.')}
            {tile('resultats', '👥', 'Suivre mes comptes', 'Ce qu’il y a à faire sur chaque compte, les winners et les résultats.')}
            {SERVER_MODE_VISIBLE && tile('serveur', '☁', 'Serveur (PC éteint)', 'Sessions en cours et programmées, charge du serveur, relances.')}
            {SERVER_MODE_VISIBLE && tile('presets', '🧩', 'Presets', 'Tes façons de poster gardées : iPhones, dossier, marché, rythme. Un clic pour lancer.')}
            {tile('phones', '📱', 'Mes iPhones', 'Détecter les comptes, ranger par groupe et par marché.')}
          </div>
          {serverRuns}
          <div style={{ fontSize: 13, fontWeight: 700, color: INK, margin: '4px 0 10px' }}>Crédits iRemoTech{usage?.billing?.period ? <span style={{ color: DIM, fontWeight: 500 }}> · {usage.billing.period}</span> : null}</div>
          {(() => {
            const bl = usage?.billing, free = bl?.free_remaining_today
            const $ = (m?: number) => m == null ? '—' : `${(m / 1e6).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`
            const n = (v?: number) => v == null ? '—' : v.toLocaleString('fr-FR')
            const gb = (v?: number) => v == null ? '—' : `${(v / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go`
            const capPct = bl?.cap_micros ? Math.max(0, Math.min(100, (((bl.spent_micros ?? 0) + (bl.reserved_micros ?? 0)) / bl.cap_micros) * 100)) : null
            const used = (b?: { used?: number; budget?: number | null; remaining?: number | null; unlimited?: boolean }) => !b ? '—' : b.unlimited || b.budget == null ? `${n(b.used)} utilisées` : `${n(b.remaining ?? (b.budget - (b.used ?? 0)))} / ${n(b.budget)}`
            const box = (label: string, big: string, small?: string, pct?: number | null) => (
              <div key={label} style={{ ...card, margin: 0 }}>
                <div style={{ fontSize: 12, color: MUTED }}>{label}</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: pct != null && pct > 85 ? '#F87171' : INK, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{big}</div>
                {small && <div style={{ fontSize: 11.5, color: DIM, marginTop: 2 }}>{small}</div>}
                {pct != null && <div style={{ height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.07)', marginTop: 8, overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: pct > 85 ? '#F87171' : GOLD }} /></div>}
              </div>
            )
            if (!usage) return <div style={{ ...card, color: MUTED, fontSize: 12.5 }}>Crédits indisponibles pour le moment.</div>
            return (<>
              <div style={grid}>
                {bl && box('💳 Dépensé ce mois', $(bl.spent_micros), `plafond ${$(bl.cap_micros)}${bl.reserved_micros ? ` · ${$(bl.reserved_micros)} réservés` : ''}${bl.resets_at ? ` · repart le ${new Date(bl.resets_at).toLocaleDateString('fr-FR')}` : ''}`, capPct)}
                {free && box('⚡ Actions gratuites restantes', n(free.actions), 'aujourd’hui')}
                {free && box('🎞 Images gratuites restantes', n(free.frames), 'captures + vidéo en direct, aujourd’hui')}
                {free && box('⬆ Envois gratuits restants', gb(free.upload_bytes), 'aujourd’hui')}
                {(() => {
                  // Jetons : l'API iRemoTech ne donne pas le solde → warm-ups lancés via l'API ce mois-ci (ce qui consomme les jetons)
                  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0)
                  const wu = Object.values(irtJobs).flat().filter(j => j.type === 'warm_up' && j.status === 'completed' && Date.parse(j.created_at) >= m0.getTime())
                  const sec = wu.reduce((t, j) => t + (Number(j.result?.session_duration_s) || 0), 0)
                  return box('🪙 Warm-ups (jetons) ce mois', String(wu.length), `${Math.round(sec / 60)} min de session · solde de jetons : voir le tableau de bord iRemoTech (pas dans l’API)`)
                })()}
              </div>
              <div style={{ fontSize: 12, color: DIM, margin: '-6px 0 18px' }}>
                Utilisé aujourd’hui : {used(usage.actions)} actions · {used(usage.snapshots)} captures · {used(usage.active_minutes)} minutes · {used(usage.uploads)} envois{usage.resets_at ? ` · compteurs remis à zéro à ${new Date(usage.resets_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}
              </div>
            </>)
          })()}
          <div><button style={{ ...btn, height: 30, fontSize: 12 }} onClick={() => irt.key && void fetchUsage(irt.key).then(u => { if (u) setUsage(u) })}>↻ Actualiser les crédits</button></div>
        </>)
      })()}
      {curTab === 'setup' && (<>
        {phonePicker()}
        <div style={card}>
          <StepHead n={2} title="Quoi mettre en place ?" sub="Pour chaque compte coché : une photo de profil unique créée par le générateur (dégradé rose, paillettes, cœurs) et une bio de 3 lignes générée avec le prompt de SON marché." />
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: INK, cursor: 'pointer' }}><input type="checkbox" checked={setupPfp} disabled={running} onChange={e => setSetupPfp(e.target.checked)} />🎨 Photo de profil unique</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: INK, cursor: 'pointer' }}><input type="checkbox" checked={setupBio} disabled={running} onChange={e => setSetupBio(e.target.checked)} />✏️ Bio selon le marché</label>
            <label title="Ajoute le lien CTA de chaque compte (domaine/nomducompte, ou le lien écrit à la main) dans les liens de son profil Instagram. Rien n’est fait si le lien y est déjà. Un compte sans lien CTA est laissé de côté." style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: INK, cursor: 'pointer' }}><input type="checkbox" checked={setupLink} disabled={running} onChange={e => setSetupLink(e.target.checked)} />🔗 Lien en bio</label>
            {setupLink && <label title="Si le profil a déjà un AUTRE lien (ancien domaine…), il est remplacé par le lien CTA du compte. Sans cette case, le lien CTA est ajouté en plus et l’autre lien reste." style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: DIM, cursor: 'pointer' }}><input type="checkbox" checked={setupLinkReplace} disabled={running} onChange={e => setSetupLinkReplace(e.target.checked)} />Remplacer un autre lien déjà en bio</label>}
            <label title="Passe chaque compte coché en compte professionnel (type Creator, catégorie « Digital creator ») : nécessaire pour le Reel d’essai (Trial). Un compte déjà professionnel n’est pas touché. Bêta : commence par un ou deux comptes." style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: INK, cursor: 'pointer' }}><input type="checkbox" checked={setupPro} disabled={running} onChange={e => setSetupPro(e.target.checked)} />💼 Compte professionnel <span style={{ fontSize: 10.5, fontWeight: 700, color: GOLD, padding: '1px 6px', borderRadius: 99, border: '1px solid rgba(233,196,106,0.4)' }}>bêta</span></label>
          </div>
          {setupBio && (<>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
              <span style={{ fontSize: 12, color: MUTED }}>Marché</span>
              {MARKETS.map(m => (
                <button key={m.k} disabled={running} onClick={() => { setCapMarket(m.k); try { localStorage.setItem('sf-irt-cap-market', m.k) } catch { /* noop */ } }}
                  style={{ ...btn, height: 32, background: capMarket === m.k ? 'rgba(233,196,106,0.14)' : FIELD_BG, color: capMarket === m.k ? GOLD : INK, borderColor: capMarket === m.k ? 'rgba(233,196,106,0.45)' : FIELD_EDGE }}>{m.label}</button>
              ))}
            </div>
            {totalJobs > 0 && (
              <div style={{ marginTop: 10, borderRadius: 8, border: `1px solid ${EDGE}`, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: '#111113', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: INK }}>Marché de chaque compte</span>
                  <span style={{ marginLeft: 'auto', fontSize: 11.5, color: DIM }}>Tous en</span>
                  {MARKETS.map(m => <button key={m.k} disabled={running} onClick={() => { for (const dev of sel) for (const c of selConts[dev] ?? []) setTargetMarket(dev, c, m.k) }} style={{ ...btn, height: 26, fontSize: 11.5, padding: '0 8px' }}>{m.label.split(' ')[0]}</button>)}
                </div>
                <div style={{ maxHeight: 260, overflowY: 'auto' }}>
                  {[...sel].flatMap(dev => [...(selConts[dev] ?? [])].map(c => ({ dev, c }))).map(({ dev, c }) => {
                    const own = team.acctMarkets[`${dev}::${c}`] ?? loadTargetMarket(dev, c)
                    const name = (() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })()
                    return (
                      <div key={`${dev}::${c}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderTop: `1px solid ${EDGE}` }}>
                        <span data-no-tr style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c}<span style={{ color: DIM }}> · {name}</span></span>
                        {MARKETS.map(m => {
                          const on = (own ?? capMarket) === m.k
                          return <button key={m.k} disabled={running} onClick={() => setTargetMarket(dev, c, own === m.k ? null : m.k)}
                            style={{ height: 26, width: 34, borderRadius: 6, cursor: 'pointer', fontSize: 14, border: `1px solid ${on ? (own ? 'rgba(233,196,106,0.55)' : 'rgba(255,255,255,0.18)') : 'transparent'}`, background: on ? (own ? 'rgba(233,196,106,0.14)' : 'rgba(255,255,255,0.05)') : 'transparent', opacity: on ? 1 : 0.45 }}>{m.label.split(' ')[0]}</button>
                        })}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </>)}
          <div style={{ fontSize: 11.5, color: aiOn || !setupBio ? DIM : '#FCD34D', marginTop: 10 }}>
            {aiBadge} {setupBio && !aiOn ? 'Il faut une clé Groq (Réglages › Intégrations) pour générer les bios.' : 'Chaque compte reçoit une bio dans la langue de son marché. Ces marchés servent aussi aux descriptions du Posting.'}
          </div>
        </div>
        <LaunchBar n={3} summary={totalJobs ? `${totalJobs} compte${totalJobs > 1 ? 's' : ''} à mettre en place` : 'Choisis des comptes à l’étape 1'} options={<>{serverToggle}<OptionsCard {...{ airplaneOn, setAirplaneOn, uniqueUse, setUniqueUse, parallel, setParallel }} /></>} label={onServer ? `Envoyer ${totalJobs} compte(s) au serveur` : `Mettre en place ${totalJobs} compte(s)`} disabled={!totalJobs || running || (!setupPfp && !setupBio && !setupPro && !setupLink)} running={running} onClick={() => void runSetup()} />
        {serverRuns}
        {LogPanel()}
      </>)}
      {curTab === 'phones' && (<>
        {phonePicker({ manage: true })}
        {sel.size > 0 && (
          <div style={{ ...card, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: MUTED, alignSelf: 'center', marginRight: 'auto' }}>Ta sélection te suit dans chaque onglet.</span>
            <button style={gold} onClick={() => goTab('posting')}>Publier des Reels →</button>
            <button style={btn} onClick={() => goTab('story')}>Stories →</button>
            <button style={btn} onClick={() => goTab('warmup')}>Warm-up →</button>
            <button style={btn} onClick={() => goTab('account')}>Créer des comptes →</button>
          </div>
        )}
      </>)}

      {/* ─────────────── ONGLET POSTING ─────────────── */}
      {phoneIssues.length > 0 && (
        <div style={{ margin: '0 0 14px', padding: '11px 14px', borderRadius: 12, border: '1px solid rgba(248,113,113,0.5)', background: 'rgba(248,113,113,0.1)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 20, lineHeight: 1.1 }}>🚨</span>
          <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#FCA5A5', lineHeight: 1.6 }}>
            <div style={{ fontWeight: 700, color: '#FECACA' }}>{phoneIssues.length > 1 ? `Problème sur ${phoneIssues.length} iPhones : leurs comptes n’ont pas été faits` : 'Problème sur un iPhone : ses comptes n’ont pas été faits'}</div>
            {phoneIssues.map(x => <div key={x.name}><b data-no-tr>{x.name}</b> : {x.why}</div>)}
          </div>
          <button onClick={() => setPhoneIssues([])} title="Fermer" style={{ border: 'none', background: 'transparent', color: '#FCA5A5', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>✕</button>
        </div>
      )}
      {curTab === 'serveur' && <IrtServerRuns full scope={{ orgId: currentOrg?.id ?? null, userId: user.id }} refreshKey={srvRefresh} byName={myName} onNewRoutine={() => { setLaunchMode('repeat'); setStorySub(false); goTab('posting') }} />}
      {curTab === 'presets' && <IrtPresets scope={teamScope} byName={myName} serverN={serverN}
        phones={devices.map(d => ({ dev: d.public_id, name: deviceLabel(d), group: team.groups[d.public_id] ?? null, market: phoneMarket(team, d.public_id, deviceLabel(d)).market, jb: kindOf(d.public_id) === 'jb', accounts: (conts[d.public_id] ?? []).filter(c => c.startsWith('@')).length, fresh: (conts[d.public_id] ?? []).filter(c => c.startsWith('@') && ageOf(d.public_id, c) === '1d').length, names: (conts[d.public_id] ?? []).filter(c => c.startsWith('@') && ageOf(d.public_id, c) !== '1d') }))}
        igstats={igstats} marketOf={(dev, c) => marketOf(dev, c)}
        groups={teamGroups(team)}
        storyCtx={() => ({ domain: cta.domain, domains: cta.domains, phoneDomains: cta.phones ?? {}, groupDomains: cta.groups ?? {}, phoneGroups: team.groups, markets: Object.fromEntries(devices.map(d => [d.public_id, phoneMarket(team, d.public_id, deviceLabel(d)).market] as const).filter((e): e is readonly [string, Market] => !!e[1])), acctMarkets: team.acctMarkets })}
        onLaunched={() => setSrvRefresh(n => n + 1)} onOpenServer={() => goTab('serveur')} />}
      {curTab === 'resultats' && dataReady && (() => {
        const dr = listDrift()
        if (!dr.length) return null
        const gone = dr.reduce((n, d) => n + d.gone.length, 0), added = dr.reduce((n, d) => n + d.added.length, 0)
        const at = Math.max(...dr.map(d => d.at))
        const parts = [gone ? `${gone} compte(s) ne sont plus sur leur iPhone` : '', added ? `${added} nouveau(x) compte(s) pas encore suivi(s)` : ''].filter(Boolean).join(' · ')
        return <div style={{ margin: '0 0 14px', padding: '12px 14px', borderRadius: 12, border: '1px solid rgba(252,211,77,0.35)', background: 'rgba(252,211,77,0.06)' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ flex: '1 1 320px', minWidth: 0, fontSize: 13, color: INK, lineHeight: 1.5 }}>
              <b style={{ fontWeight: 700 }}>⚠ Liste des comptes pas à jour</b>{` — ${parts}`}
              <span style={{ color: MUTED }}>{` (d’après la dernière lecture iRemoTech, le ${fmtZoned(at)})`}</span>
            </span>
            <button style={btn} onClick={() => setDriftOpen(o => !o)}>{driftOpen ? 'Masquer' : 'Détails'}</button>
            <button style={gold} onClick={() => syncListsFromIrt(dr)}>Mettre à jour</button>
          </div>
          {driftOpen && <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, lineHeight: 1.5 }}>
            {dr.map(d => <div key={d.dev} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <b data-no-tr style={{ minWidth: 110, color: INK }}>{d.name}</b>
              {d.added.length > 0 && <span data-no-tr style={{ color: '#4ADE80' }}>{`+ ${d.added.join(', ')}`}</span>}
              {d.gone.length > 0 && <span data-no-tr style={{ color: '#F87171' }}>{`− ${d.gone.join(', ')}`}</span>}
            </div>)}
          </div>}
        </div>
      })()}
      {curTab === 'resultats' && <IrtResults scope={teamScope} igstats={igstats} loading={!dataReady} reading={statsProg}
        canHideReels={isSuperAdmin}
        hideDevices={new Set(devices.filter(d => kindOf(d.public_id) === 'jb').map(d => d.public_id))}
        accounts={followedAccounts()} entries90={resEntries} lastStory={team.lastStory} byName={myName} onLaunch={launchOn} onLink={setLink} onStatus={irt.key ? readStatusNow : undefined} statusRun={statusRun}
        onRefreshStats={(only, api) => refreshIgStats(true, only, api)} onTrial={running ? undefined : setTrialReel}
        reposting={!repostState.enabled ? undefined : Object.fromEntries(Object.values(repostState.winners).map(w => [w.code, { n: w.reposts.filter(e => !e.lost).length, done: w.status === 'done' }]))}
        repostOf={u => repostState.enabled ? repostState.winners[u] : undefined} onStopRepost={u => { editReposts(st => stopWinner(st, u, Date.now())); toast('Reposts du winner arrêtés', 'ok') }} />}
      {trialReel && <IrtTrialRelaunch scope={bankScope} reel={trialReel} accounts={followedAccounts()} onClose={() => setTrialReel(null)} onReady={trialReady}
        canServer={SERVER_MODE_VISIBLE} defaultWhere={serverMode ? 'server' : 'pc'}
        captionHint={capMode === 'ai' ? pick({ fr: 'automatique, dans le marché de chaque compte (celui de son iPhone)', en: 'automatic, in each account’s market (its iPhone’s)' }) : captions.length ? pick({ fr: `${captions.length} légende(s) de ta liste`, en: `${captions.length} caption(s) from your list` }) : pick({ fr: 'aucune', en: 'none' })} />}
      {curTab === 'igaccounts' && irt.key && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '0 0 12px', padding: '10px 12px', borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10' }}>
          <Toggle on={autoStatus} onClick={() => { const v = !autoStatus; setAutoStatus(v); try { localStorage.setItem('sf-irt-autoscan', v ? '1' : '0') } catch { /* noop */ } }}
            label="Détection automatique des comptes" sub="iRemoTech relit les comptes connectés de chaque iPhone toutes les 12 h (2 fois par jour minimum) : un compte déconnecté disparaît, 5 comptes max par iPhone. 1 action du quota par iPhone, jamais pendant une publication, seulement quand ScaleFlow est ouvert." />
        </div>
      )}
      {curTab === 'igaccounts' && irt.key && (
        <IrtAccounts apiKey={irt.key} devices={devices} known={conts} team={team} domainOf={domainOf} bioInfo={(dev, c) => { const l = linkOf(dev, c), u = c.slice(1).toLowerCase(); return { bio: igstats[u]?.bio, statAt: igstats[u]?.at, mark: bioMarks[u], cta: l, gms: gmsOf(gms, l) } }} onLink={(dev, u, url) => setLink(dev, '@' + u, url)}
          onScanned={(dev, accs, at) => {
            // iPhone normal (ou pas encore détecté) : les comptes trouvés par iRemoTech deviennent ses cibles « @nom »
            if (kindOf(dev) === 'jb') return
            // scan plus ANCIEN que la dernière écriture de la liste partagée (lecture plus récente ailleurs) : on n'y touche pas
            if (at && Number.isFinite(at) && at <= containersWrittenAt(dev)) return
            // la lecture fait foi : EXACTEMENT les comptes détectés (un compte non détecté est retiré de la liste et de la
            // sélection), les containers éventuels gardés
            const read = [...new Set(accs.filter(u => !isJunkUsername(u)).map(u => '@' + u.replace(/^@/, '').toLowerCase()))]
            if (!read.length) return
            const list = [...(conts[dev] ?? []).filter(c => !c.startsWith('@')), ...read]
            saveDevContainers(dev, list); setConts(c => ({ ...c, [dev]: list }))
            setSelConts(sc => sc[dev] ? { ...sc, [dev]: new Set([...sc[dev]].filter(c => list.includes(c))) } : sc)
            void refreshIgStats(false, read)   // stats Instagram des comptes détectés (si > 24 h)
          }} />
      )}
      {(curTab === 'posting' || curTab === 'story') && (
        <UnderlineTabs<'reel' | 'carousel' | 'story'> value={curTab === 'story' || storySub ? 'story' : postType}
          onChange={k => { if (running) return; if (k === 'story') setStorySub(true); else { setStorySub(false); setPostType(k); if (curTab === 'story') goTab('posting') } }}
          items={[{ k: 'reel', l: '🎬 Reels' }, { k: 'carousel', l: '🖼 Carrousel' }, { k: 'story', l: '📸 Story CTA' }]} />
      )}
      {curTab === 'posting' && !storySub && (<>
        {phonePicker()}
        <div style={card}>
          <StepHead n={2} title={postType === 'carousel' ? 'Quelles photos ?' : 'Quelles vidéos ?'} sub={postType === 'carousel' ? `Chaque container coché publie un carrousel de ${carCount} photos différentes, et une légende de la liste.` : 'Chaque container coché publie un Reel avec une vidéo tirée au hasard, et une légende de la liste.'} />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
            {postType === 'carousel' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: INK }}>
                Photos par post
                <select value={carCount} onChange={e => setCarCount(Number(e.target.value))} style={{ ...inp, height: 30, width: 64, cursor: 'pointer' }}>
                  {Array.from({ length: CAROUSEL_MAX - 1 }, (_, i) => i + 2).map(n => <option key={n} value={n} style={{ background: FIELD_BG }}>{n}</option>)}
                </select>
              </label>
            )}
            {postType === 'carousel' && (
              <label title="Musique suggérée par Instagram (sinon un des 1ers morceaux « Pour toi »). Si aucune musique ne peut être ajoutée, le post n’est pas publié." style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: INK, cursor: 'pointer' }}>
                <input type="checkbox" checked={carMusic} onChange={e => setCarMusic(e.target.checked)} />
                🎵 Musique (obligatoire)
              </label>
            )}
          </div>
          {postType === 'carousel' ? (<>
            {sourceRow('photo')}
            {photoSrc.mode === 'folder' && <p style={{ margin: '0 0 12px', fontSize: 12, color: MUTED }}>Au lancement, toutes les photos du dossier sont prises (y compris les nouvelles) : les moins publiées passent en premier, sans doublon.</p>}
            {photoSrc.mode === 'pick' && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
              <button style={gold} onClick={() => setPicker('photo')}>+ Ajouter des photos</button>
              <span style={{ fontSize: 12, color: MUTED }}>{photoPool.length} photo(s) dans le pool</span>
              {photoPool.length > 0 && <button style={btn} onClick={() => setPhotoPool([])}>Vider</button>}
            </div>}
            {photoSrc.mode === 'pick' && photoPool.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {photoPool.map(v => (
                  <span key={v.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px', borderRadius: 5, fontSize: 12, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK }}>
                    🖼 {v.title.slice(0, 26)}
                    <span onClick={() => setPhotoPool(p => p.filter(x => x.id !== v.id))} title="Retirer" style={{ cursor: 'pointer', color: '#F87171', fontWeight: 500 }}>×</span>
                  </span>
                ))}
              </div>
            )}
          </>) : (<>
            {sourceRow('reel')}
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 12px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: INK, cursor: 'pointer' }}>
                <input type="checkbox" checked={reelOnce} disabled={running} onChange={e => { setReelOnce(e.target.checked); try { localStorage.setItem('sf-irt-reel-once2', e.target.checked ? '1' : '0') } catch { /* noop */ } }} />
                🗑 Retirer de la Banque après publication <Hint t="La vidéo publiée part à la corbeille de la Banque, récupérable 7 jours." />
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: INK, cursor: 'pointer' }}>
                <input type="checkbox" checked={reelTrial} disabled={running} onChange={e => { setReelTrial(e.target.checked); try { localStorage.setItem('sf-irt-reel-trial', e.target.checked ? '1' : '0') } catch { /* noop */ } }} />
                🧪 Reel d’essai (Trial) <Hint t="Bêta. Le Reel est montré d’abord aux non-abonnés. Compte professionnel requis : sans l’interrupteur « Trial », rien n’est publié." />
              </label>
              {reelSrc.mode === 'folder' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: MUTED }}>Vidéos jamais publiées du dossier <Hint t="Au lancement, seules les vidéos du dossier JAMAIS publiées sont prises (y compris les nouvelles), chacune une seule fois, et jamais deux versions d’une même vidéo sur un compte." /></span>}
            </div>
            {postType === 'reel' && (() => {
              // Winners reposts : case bien visible, DÉSACTIVÉE par défaut (demande du propriétaire, 04/12/2026)
              const on = repostState.enabled, now0 = Date.now()
              const picked = [...sel].flatMap(dev => [...(selConts[dev] ?? [])].filter(c => c.startsWith('@')))
              const due = on
                ? picked.map(c => ({ c, w: dueToday(repostState, c, now0) })).flatMap(x => x.w ? [{ c: x.c, views: x.w.views }] : [])
                : picked.map(c => ({ c, w: findWinner(igstats[userOf(c)], now0, new Set(repostState.done[userOf(c)] ?? [])) })).flatMap(x => x.w ? [{ c: x.c, views: x.w.views }] : [])
              return <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', margin: '0 0 14px', padding: '12px 14px', borderRadius: 12, cursor: running ? 'not-allowed' : 'pointer', border: on ? `1px solid ${GOLD}` : '1px dashed rgba(233,196,106,0.45)', background: on ? 'rgba(233,196,106,0.09)' : 'rgba(233,196,106,0.03)' }}>
                <input type="checkbox" checked={on} disabled={running} onChange={e => { const v = e.target.checked; editReposts(st => setRepostEnabled(st, v, Date.now())) }} style={{ width: 18, height: 18, marginTop: 1, accentColor: GOLD, cursor: 'inherit', flex: '0 0 auto' }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <b style={{ fontSize: 14, fontWeight: 700, color: INK }}>🔁 Reposter les winners en premier</b>
                    <span style={{ padding: '1px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, color: on ? '#0A0A0B' : MUTED, background: on ? GOLD : 'rgba(255,255,255,0.06)' }}>{on ? 'Activé' : 'Désactivé'}</span>
                  </span>
                  <span style={{ display: 'block', marginTop: 4, fontSize: 12.5, lineHeight: 1.5, color: MUTED }}>Un Reel à 50 000 vues ou plus devient le winner du compte : chaque jour, son premier post est une copie de ce Reel, tant qu’il marche. Pas de winner à 50 000 vues → le compte poste normalement. Réglage commun à toute l’équipe, routines comprises.</span>
                  {due.length > 0 && <span style={{ display: 'block', marginTop: 6, fontSize: 12.5, lineHeight: 1.5, color: on ? GOLD : INK }}>
                    {on ? `${due.length} compte(s) coché(s) reposteront d’abord leur winner aujourd’hui : ` : `${due.length} compte(s) coché(s) ont un winner : `}<span data-no-tr>{due.map(x => `${x.c} (${shortNum(x.views)} vues)`).join(', ')}</span>
                  </span>}
                  {on && !due.length && picked.length > 0 && <span style={{ display: 'block', marginTop: 6, fontSize: 12.5, color: DIM }}>Aucun compte coché n’a de winner à reposter aujourd’hui : posts normaux.</span>}
                </span>
              </label>
            })()}
            {reelSrc.mode === 'pick' && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
              <button style={gold} onClick={() => setPicker('reel')}>+ Ajouter des vidéos</button>
              <span style={{ fontSize: 12, color: MUTED }}>{reelPool.length} vidéo(s) dans le pool</span>
              {reelPool.length > 0 && <button style={btn} onClick={() => setReelPool([])}>Vider</button>}
            </div>}
            {reelSrc.mode === 'pick' && reelPool.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {reelPool.map(v => (
                  <span key={v.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px', borderRadius: 5, fontSize: 12, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK }}>
                    🎞 {v.title.slice(0, 26)}
                    <span onClick={() => setReelPool(p => p.filter(x => x.id !== v.id))} title="Retirer" style={{ cursor: 'pointer', color: '#F87171', fontWeight: 500 }}>×</span>
                  </span>
                ))}
              </div>
            )}
          </>)}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '0 0 8px' }}>
            <span style={{ ...lbl, margin: 0 }}>Description</span>
            <div style={{ ...seg }}>
              {([['pool', '✍️ Mes légendes'], ['ai', '🤖 Auto par marché']] as const).map(([k, l]) => (
                <button key={k} disabled={running} onClick={() => { setCapMode(k); try { localStorage.setItem('sf-irt-cap-mode', k) } catch { /* noop */ } }} style={{ height: 28, padding: '0 12px', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12.5, fontWeight: 500, background: capMode === k ? 'rgba(255,255,255,0.08)' : 'transparent', color: capMode === k ? INK : MUTED }}>{l}</button>
              ))}
            </div>
          </div>
          {capMode === 'pool' ? (<>
            <div style={{ fontSize: 11.5, color: DIM, margin: '0 0 6px' }}>Une par ligne, tirées au hasard.</div>
            <textarea value={captionPool} onChange={e => setCaptionPool(e.target.value)} rows={3} placeholder={'Ma légende 1\nMa légende 2\n…'} style={{ ...inp, width: '100%', height: 'auto', minHeight: 60, padding: 10, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6 }} />
          </>) : (<>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: MUTED }}>Marché</span>
              <select value={capMarket} disabled={running} onChange={e => { const m = e.target.value as Market; setCapMarket(m); setCapPreview([]); setPromptOpen(false); try { localStorage.setItem('sf-irt-cap-market', m) } catch { /* noop */ } }} style={{ ...inp, height: 32, cursor: 'pointer', color: GOLD, borderColor: 'rgba(233,196,106,0.45)' }}>
                {MARKETS.map(m => <option key={m.k} value={m.k} style={{ background: FIELD_BG, color: INK }}>{m.label}</option>)}
              </select>
              {aiOn && <Hint t="Au lancement, chaque compte reçoit une description de Reel différente, toutes dans la langue du marché choisi ici (même marché pour tous les comptes du posting)." />}
              <button style={{ ...btn, height: 32, marginLeft: 'auto' }} disabled={capBusy || !aiOn} onClick={async () => {
                setCapBusy(true)
                try { setCapPreview(await generateMarketCaptions(conns.groq, capMarket, 5, undefined, { useCache: false })) } catch (e) { toast(`Descriptions : ${e instanceof Error ? e.message : String(e)}`, 'bad') }
                setCapBusy(false)
              }}>{capBusy ? 'Génération…' : '👀 Aperçu (5)'}</button>
              <button style={{ ...btn, height: 32 }} onClick={() => { setPromptDraft(marketPrompt(capMarket)); setPromptOpen(o => !o) }}>✏️ Prompt</button>
            </div>
            <div style={{ fontSize: 11.5, color: aiOn ? DIM : '#FCD34D', margin: '8px 0 0' }}>
              {aiBadge} {aiOn ? 'Une description différente par compte.' : 'Il faut une clé Groq (Réglages › Intégrations) pour générer les descriptions.'}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12.5, color: INK, cursor: 'pointer' }}>
              <input type="checkbox" checked={capLocation} disabled={running} onChange={e => { setCapLocation(e.target.checked); try { localStorage.setItem('sf-irt-cap-location', e.target.checked ? '1' : '0') } catch { /* noop */ } }} />
              📍 Localisation selon le marché <Hint t="Une grande ville du pays du marché, au hasard : Paris, Lyon… · Miami, Los Angeles… · Berlin, Munich…" />
            </label>
            {promptOpen && (
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <textarea data-no-tr value={promptDraft} onChange={e => setPromptDraft(e.target.value)} rows={10} style={{ ...inp, width: '100%', height: 'auto', padding: 10, resize: 'vertical', fontFamily: MONO, fontSize: 11.5, lineHeight: 1.5 }} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={{ ...btn, height: 30, background: GOLD, color: '#0A0A0B', border: 'none', fontWeight: 600 }} onClick={() => { saveMarketPrompt(capMarket, promptDraft); setPromptOpen(false); setCapPreview([]); toast('Prompt enregistré pour ce marché', 'ok') }}>Enregistrer</button>
                  <button style={{ ...btn, height: 30 }} onClick={() => { setPromptDraft(DEFAULT_PROMPTS[capMarket]); saveMarketPrompt(capMarket, null); toast('Prompt d’origine remis', 'ok') }}>Remettre l’original</button>
                </div>
              </div>
            )}
            {capPreview.length > 0 && (
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {capPreview.map((c, i) => <div key={i} data-no-tr style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, lineHeight: 1.5, color: '#D4D4D8', padding: '8px 10px', borderRadius: 7, background: '#111113', border: `1px solid ${EDGE}` }}>{c}</div>)}
              </div>
            )}
          </>)}
        </div>
        <div style={{ ...card, display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: INK }}>⏱ Session</span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: MUTED }}>Posts par compte
            <input type="number" min={1} max={50} value={sessMax} disabled={running} onChange={e => { const v = Math.max(1, Math.min(50, Number(e.target.value) || 1)); setSessMax(v); try { localStorage.setItem('sf-irt-sess-max', String(v)) } catch { /* noop */ } }} style={{ width: 56, height: 30, borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)', background: '#0D0D0F', color: INK, textAlign: 'center' }} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: MUTED }} title="Entre deux posts du même compte : pause de cette durée environ (aléatoire)">Pause entre 2 posts (min)
            <input type="number" min={1} max={30} value={gapMin} disabled={running} onChange={e => { const v = Math.max(1, Math.min(30, Number(e.target.value) || 1)); setGapMin(v); try { localStorage.setItem('sf-irt-gap-min', String(v)) } catch { /* noop */ } }} style={{ width: 56, height: 30, borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)', background: '#0D0D0F', color: INK, textAlign: 'center' }} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: INK, cursor: 'pointer' }}>
            <input type="checkbox" checked={gapScroll} disabled={running} onChange={e => { setGapScroll(e.target.checked); try { localStorage.setItem('sf-irt-gap-scroll', e.target.checked ? '1' : '0') } catch { /* noop */ } }} />
            📱 Scroller pendant la pause <Hint t="Activité naturelle sur le compte avant son post : évite le flag robot." />
          </label>
        </div>
        <LaunchBar n={3} summary={totalJobs ? `${totalJobs} ${postType === 'carousel' ? `carrousel${totalJobs > 1 ? 's' : ''} de ${carCount} photos` : `Reel${totalJobs > 1 ? 's' : ''}`} (${targetsSummary([...sel].flatMap(d => [...(selConts[d] ?? [])]))}) sur ${sel.size} iPhone${sel.size > 1 ? 's' : ''}` : 'Choisis des comptes ou containers à l’étape 1'} options={<>{serverToggle}<OptionsCard {...{ airplaneOn, setAirplaneOn, uniqueUse, setUniqueUse, parallel, setParallel }} /></>} label={postType === 'carousel' ? (onServer ? `Envoyer ${totalJobs * sessMax} carrousel(s) au serveur` : `Lancer ${totalJobs * sessMax} carrousel(s)`) : onServer && everyOn ? '⏱ Créer la série' : onServer && repeatOn ? '🔁 Créer la routine' : onServer ? `Envoyer ${totalJobs * sessMax} Reel(s) au serveur` : `Lancer ${totalJobs * sessMax} Reel(s)`} disabled={!totalJobs || (postType === 'carousel' ? (photoSrc.mode === 'folder' ? !photoSrc.folder : photoPool.length < carCount) : (reelSrc.mode === 'folder' ? !reelSrc.folder : !reelPool.length)) || running} running={running} onClick={() => run(postType === 'carousel' ? 'carousel' : 'reel')} checks={preflight(postType === 'carousel' ? 'carousel' : 'reel')} />
        {LogPanel()}
        {serverRuns}
      </>)}

      {/* ─────────────── ONGLET STORY ─────────────── */}
      {(curTab === 'story' || (curTab === 'posting' && storySub)) && (<>
        {phonePicker()}
        <div style={card}>
          <StepHead n={2} title="Quelles photos et quel lien ?" sub="Chaque container publie une Story avec une photo tirée au hasard et son lien sticker." />
          {sourceRow('story')}
          {storySrc.mode === 'folder' && <p style={{ margin: '0 0 12px', fontSize: 12, color: MUTED }}>Au lancement, toutes les copies du dossier sont prises (y compris les nouvelles) : les moins publiées passent en premier, sans doublon.</p>}
          <p style={{ margin: '0 0 12px', fontSize: 12, color: MUTED }}>🛡 Seules les copies spoofées (« photo · copie 1 »…) sont publiées, puis mises à la corbeille (7 jours). Un original n’est jamais publié ni supprimé : sans copie, la photo est laissée de côté. Quand la dernière copie est publiée, le journal le dit : refais des copies dans la Banque (« Spoofer en copies »).</p>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', margin: '0 0 12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: INK, cursor: 'pointer' }}>
              <input type="checkbox" checked={storyUnique} disabled={running} onChange={e => { setStoryUnique(e.target.checked); try { localStorage.setItem('sf-irt-story-unique', e.target.checked ? '1' : '0') } catch { /* noop */ } }} />
              🧬 Métadonnées uniques <span style={{ color: DIM, fontSize: 11.5 }}>(chaque photo ou vidéo envoyée est rendue unique : photo = micro-recadrage + EXIF d’iPhone, vidéo = métadonnées d’iPhone réécrites)</span>
            </label>
          </div>
          {storySrc.mode === 'pick' && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
            <button style={gold} onClick={() => setPicker('story')}>+ Ajouter des photos</button>
            <button style={gold} onClick={() => setPicker('storyVid')}>+ Ajouter des vidéos</button>
            <span style={{ fontSize: 12, color: MUTED }}>{storyPool.length} média(s) dans le pool</span>
            {storyPool.length > 0 && <button style={btn} onClick={() => setStoryPool([])}>Vider</button>}
          </div>}
          {storySrc.mode === 'pick' && storyPool.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {storyPool.map(v => (
                <span key={v.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px', borderRadius: 5, fontSize: 12, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK }}>
                  🖼 {v.title.slice(0, 26)}
                  <span onClick={() => setStoryPool(p => p.filter(x => x.id !== v.id))} title="Retirer" style={{ cursor: 'pointer', color: '#F87171', fontWeight: 500 }}>×</span>
                </span>
              ))}
            </div>
          )}
          {/* Story CTA réservée aux comptes éligibles : réglage commun à l'espace (routines et presets compris) — irtStoryGate.ts */}
          {(() => {
            const on = storyGate.on
            const picked = [...sel].flatMap(d => [...(selConts[d] ?? [])]).filter(c => c.startsWith('@'))
            const okN = picked.filter(c => eligible(storyGate, c, igstats[gateUser(c)])).length
            return <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', margin: '0 0 14px', padding: '12px 14px', borderRadius: 12, border: on ? `1px solid ${GOLD}` : '1px dashed rgba(233,196,106,0.45)', background: on ? 'rgba(233,196,106,0.09)' : 'rgba(233,196,106,0.03)' }}>
              <input type="checkbox" id="sf-story-gate" checked={on} disabled={running} onChange={e => { const v = e.target.checked; editGate(g => ({ ...g, on: v, at: Date.now() })) }} style={{ width: 18, height: 18, marginTop: 1, accentColor: GOLD, cursor: running ? 'not-allowed' : 'pointer', flex: '0 0 auto' }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <label htmlFor="sf-story-gate" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', cursor: running ? 'not-allowed' : 'pointer' }}>
                  <b style={{ fontSize: 14, fontWeight: 700, color: INK }}>✅ Story CTA seulement sur les comptes éligibles</b>
                  <span style={{ padding: '1px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, color: on ? '#0A0A0B' : MUTED, background: on ? GOLD : 'rgba(255,255,255,0.06)' }}>{on ? 'Activé' : 'Désactivé'}</span>
                </label>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6, fontSize: 12.5, lineHeight: 1.5, color: MUTED }}>
                  <span>Un compte devient éligible dès qu’un de ses Reels atteint</span>
                  <input type="number" min={1} step={100} key={storyGate.min} defaultValue={storyGate.min} disabled={running} aria-label="Vues minimum d’un Reel pour rendre le compte éligible"
                    onBlur={e => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v !== storyGate.min) editGate(g => ({ ...g, min: v, at: Date.now() })); else e.target.value = String(storyGate.min) }}
                    style={{ ...inp, width: 92, height: 28 }} />
                  <span>vues, et il le reste à vie.</span>
                  <Hint t="Tant qu’un compte n’a pas fait un Reel à ce nombre de vues, il ne reçoit pas de Story CTA : il est laissé de côté et le journal le dit. Dès qu’un de ses Reels atteint le seuil, il est noté éligible pour toujours, même si ce Reel sort ensuite de ses derniers posts. Réglage commun à toute l’équipe : il vaut aussi pour les routines et les presets du serveur. Un container de jailbreak, sans nom de compte, n’est pas filtré." />
                </span>
                {picked.length > 0 && <span style={{ display: 'block', marginTop: 6, fontSize: 12.5, lineHeight: 1.5, color: on ? GOLD : INK }}>
                  {on ? `${okN} compte(s) coché(s) sur ${picked.length} recevront la Story CTA` : `${okN} compte(s) coché(s) sur ${picked.length} sont éligibles`}
                </span>}
              </span>
            </div>
          })()}
          {/* Liens automatiques : un domaine réglé une fois → chaque compte a domaine/nomducompte, nouveaux comptes compris */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 6px' }}>
            <span style={{ ...lbl, margin: 0 }}>Domaines des liens CTA, par groupe et par marché</span>
            <Hint t="Écris une fois le domaine de chaque marché : il est enregistré pour toute l’équipe. Chaque compte reçoit tout seul son lien, domaine/nomducompte (son nom Instagram en minuscules, sans point, tiret bas ni autre signe). Les nouveaux comptes aussi, sans rien saisir. Un domaine par groupe (📁, une modèle) passe avant celui du marché : deux modèles du même marché ont chacune leurs liens. Pour un domaine propre à certains iPhones : coche-les, puis écris-le dans « iPhones cochés » ; il leur reste assigné et passe avant tout le reste. « Autres marchés » sert aux comptes dont le marché n’a pas de domaine. Un lien écrit à la main pour un compte reste prioritaire." />
            <span style={{ fontSize: 12, color: anyDomain ? GOLD : DIM }}>{anyDomain ? '→ domaine de l’iPhone, du groupe ou du marché/nomducompte pour chaque compte' : 'vide : pas de lien automatique'}</span>
          </div>
          <IrtCtaDomains cta={cta} checked={[...sel]} groups={teamGroups(team)} onSave={saveDomains} inputStyle={inp} />
          <div style={{ ...lbl, margin: '0 0 6px' }}>{anyDomain ? 'Lien CTA par défaut (containers sans nom de compte)' : 'Lien CTA par défaut'}</div>
          <input value={storyLink} onChange={e => setStoryLink(e.target.value.replace(/^\s*https?:\/\//i, ''))} placeholder="mon-lien.com" data-no-tr style={{ ...inp, width: '100%', height: 32, marginBottom: 12 }} />
          {totalJobs > 0 && (() => {
            const picked = [...sel].flatMap(dev => [...(selConts[dev] ?? [])].map(c => ({ dev, c })))
            const byHand = picked.filter(x => manualLinkOf(x.dev, x.c) && autoLink(domainOf(x.dev, x.c), x.c))
            // résumé au lieu de 300 lignes : la liste ne s'ouvre toute seule que s'il manque un lien (ou sans domaine)
            const handN = picked.filter(x => manualLinkOf(x.dev, x.c)).length
            const autoN = picked.filter(x => !manualLinkOf(x.dev, x.c) && autoLink(domainOf(x.dev, x.c), x.c)).length
            const noLink = picked.filter(x => !linkOf(x.dev, x.c) && !storyLink.trim()).length
            const open = linksOpen ?? (!anyDomain || noLink > 0)
            return (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '0 0 8px' }}>
                  <span style={{ ...lbl, margin: 0 }}>Lien CTA de chaque compte</span>
                  <Hint t="Vide = lien automatique (domaine/nomducompte), sinon le lien par défaut. Écris un lien pour un compte seulement s’il doit être différent : il est enregistré pour toute l’équipe." />
                  {autoN > 0 && <span style={{ fontSize: 12, color: GOLD }}>{`${autoN} automatique(s)`}</span>}
                  {handN > 0 && <span style={{ fontSize: 12, color: MUTED }}>{`${handN} écrit(s) à la main`}</span>}
                  {noLink > 0 && <span style={{ fontSize: 12, fontWeight: 600, color: '#F87171' }}>{`${noLink} sans lien`}</span>}
                  <button type="button" style={{ ...btn, height: 26, fontSize: 12, marginLeft: 'auto' }} onClick={() => setLinksOpen(!open)}>{open ? 'Replier ▴' : 'Voir / modifier ▾'}</button>
                  {byHand.length > 0 && <button type="button" style={{ ...btn, height: 26, fontSize: 12 }} title="Efface les liens écrits à la main de ces comptes : ils reprennent le lien automatique"
                    onClick={() => void confirmDialog({ title: `Remettre ${byHand.length} compte(s) en lien automatique ?`, text: 'Leurs liens écrits à la main sont effacés pour toute l’équipe ; ils prennent le lien domaine/nomducompte.', confirmLabel: 'Remettre en automatique' }).then(ok => { if (ok) resetLinksToAuto(byHand) })}>{`↺ Tout en automatique (${byHand.length})`}</button>}
                </div>
                {open && <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {picked.map(({ dev, c }) => { const auto = autoLink(domainOf(dev, c), c); return (
                    <div key={`${dev}::${c}`} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{ minWidth: 130, fontSize: 12.5, fontWeight: 500, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{(() => { const x = devices.find(d => d.public_id === dev); return x ? deviceLabel(x) : dev })()} · {c}</span>
                      <input value={manualLinkOf(dev, c)} onChange={e => setLink(dev, c, e.target.value)} placeholder={auto ? `auto : ${auto}` : storyLink.trim() ? `défaut : ${storyLink.trim()}` : 'mon-lien.com/compte'} style={{ ...inp, flex: 1, height: 32, fontSize: 12 }} />
                    </div>
                  ) })}
                </div>}
              </>
            )
          })()}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '14px 0 8px' }}>
            <span style={{ ...lbl, margin: 0 }}>Texte du sticker</span>
            <div style={{ display: 'inline-flex', padding: 2, borderRadius: 7, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}` }}>
              {([['pool', 'Mes textes'], ['ai', '✨ IA (prompt CTA du marché)']] as const).map(([k, l]) => (
                <button key={k} disabled={running} onClick={() => { setCtaMode(k); try { localStorage.setItem('sf-irt-cta-mode', k) } catch { /* noop */ } }} style={{ height: 26, padding: '0 10px', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 500, background: ctaMode === k ? 'rgba(255,255,255,0.08)' : 'transparent', color: ctaMode === k ? INK : MUTED }}>{l}</button>
              ))}
            </div>
          </div>
          {ctaMode === 'ai' && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: MUTED }}>Marché</span>
                {MARKETS.map(m => (
                  <button key={m.k} disabled={running} onClick={() => { setCapMarket(m.k); setCtaPreview([]); setCtaPromptOpen(false); try { localStorage.setItem('sf-irt-cap-market', m.k) } catch { /* noop */ } }}
                    style={{ ...btn, height: 30, background: capMarket === m.k ? 'rgba(233,196,106,0.14)' : FIELD_BG, color: capMarket === m.k ? GOLD : INK, borderColor: capMarket === m.k ? 'rgba(233,196,106,0.45)' : FIELD_EDGE }}>{m.label}</button>
                ))}
                <button style={{ ...btn, height: 30, marginLeft: 'auto' }} disabled={ctaBusy || !aiOn} onClick={async () => {
                  setCtaBusy(true)
                  try { setCtaPreview(await generateMarketCtas(conns.groq, capMarket, 8, undefined, { useCache: false })) } catch (e) { toast(`Textes CTA : ${e instanceof Error ? e.message : String(e)}`, 'bad') }
                  setCtaBusy(false)
                }}>{ctaBusy ? 'Génération…' : '👀 Aperçu (8)'}</button>
                <button style={{ ...btn, height: 30 }} onClick={() => { setCtaDraft(ctaPrompt(capMarket)); setCtaPromptOpen(o => !o) }}>✏️ Prompt</button>
              </div>
              <div style={{ fontSize: 11.5, color: aiOn ? DIM : '#FCD34D', marginTop: 6 }}>
                {aiBadge} {aiOn ? 'Au lancement, chaque compte reçoit un texte CTA différent (2 à 6 mots, ❤️ 💕 💗), généré avec le prompt CTA du marché choisi.' : 'Il faut une clé Groq (Réglages › Intégrations) pour générer les textes CTA.'}
              </div>
              {ctaPromptOpen && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <textarea data-no-tr value={ctaDraft} onChange={e => setCtaDraft(e.target.value)} rows={10} style={{ ...inp, width: '100%', height: 'auto', padding: 10, resize: 'vertical', fontFamily: MONO, fontSize: 11.5, lineHeight: 1.5 }} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button style={{ ...btn, height: 30, background: GOLD, color: '#0A0A0B', border: 'none', fontWeight: 600 }} onClick={() => { saveCtaPrompt(capMarket, ctaDraft); setCtaPromptOpen(false); setCtaPreview([]); toast('Prompt CTA enregistré pour ce marché', 'ok') }}>Enregistrer</button>
                    <button style={{ ...btn, height: 30 }} onClick={() => { setCtaDraft(DEFAULT_CTA_PROMPTS[capMarket]); saveCtaPrompt(capMarket, null); toast('Prompt CTA d’origine remis', 'ok') }}>Remettre l’original</button>
                  </div>
                </div>
              )}
              {ctaPreview.length > 0 && (
                <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ctaPreview.map(t => <span key={t} data-no-tr style={{ height: 26, display: 'inline-flex', alignItems: 'center', padding: '0 9px', borderRadius: 6, fontSize: 12.5, background: FIELD_BG, border: `1px solid ${FIELD_EDGE}`, color: INK }}>{t}</span>)}
                </div>
              )}
            </div>
          )}
          {ctaMode === 'pool' && <>
          <div style={{ ...lbl, margin: '0 0 6px' }}>Textes sticker (une par ligne, au hasard — optionnel)</div>
          <textarea value={captionPool} onChange={e => setCaptionPool(e.target.value)} rows={2} placeholder={'Texte 1\nTexte 2\n…'} style={{ ...inp, width: '100%', height: 'auto', minHeight: 46, padding: 10, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6 }} />
          {(() => {
            const lines = captionPool.split('\n').map(x => x.trim()).filter(Boolean)
            const fresh = lines.filter(x => !team.ctaTexts.includes(x))
            const add = (t: string) => setCaptionPool(p => p.split('\n').map(x => x.trim()).includes(t) ? p : (p.trim() ? `${p.trimEnd()}\n${t}` : t))
            return (
              <div style={{ marginTop: 8, padding: 10, borderRadius: 9, border: `1px solid ${EDGE}`, background: '#0E0E10' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: team.ctaTexts.length ? 8 : 0 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: INK }}>💬 Pool de textes CTA de l’équipe ({team.ctaTexts.length})</span>
                  <span style={{ fontSize: 11.5, color: DIM }}>clique un texte pour l’ajouter</span>
                  <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                    {team.ctaTexts.length > 0 && <button style={{ ...btn, height: 26, fontSize: 11.5 }} disabled={running} onClick={() => setCaptionPool(team.ctaTexts.join('\n'))}>Tout utiliser</button>}
                    <button style={{ ...btn, height: 26, fontSize: 11.5 }} disabled={running || !fresh.length} onClick={() => editTeam(t => { t.ctaTexts = [...t.ctaTexts, ...fresh] })} title="Enregistre les textes ci-dessus dans le pool partagé">💾 Enregistrer {fresh.length ? `(${fresh.length})` : ''}</button>
                  </span>
                </div>
                {team.ctaTexts.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {team.ctaTexts.map(t => (
                      <span key={t} style={{ display: 'inline-flex', alignItems: 'center', maxWidth: 320, height: 26, borderRadius: 6, fontSize: 12, background: lines.includes(t) ? 'rgba(233,196,106,0.14)' : FIELD_BG, color: lines.includes(t) ? GOLD : '#A1A1AA', border: `1px solid ${lines.includes(t) ? 'rgba(233,196,106,0.45)' : FIELD_EDGE}` }}>
                        <span onClick={() => !running && add(t)} data-no-tr style={{ cursor: 'pointer', padding: '0 8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t}</span>
                        <span onClick={() => editTeam(x => { x.ctaTexts = x.ctaTexts.filter(y => y !== t) })} title="Retirer du pool" style={{ cursor: 'pointer', color: DIM, padding: '0 7px 0 0' }}>×</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })()}
          </>}
        </div>
        <LaunchBar n={3} summary={totalJobs ? `${totalJobs} Stor${totalJobs > 1 ? 'ies' : 'y'} sur ${sel.size} iPhone${sel.size > 1 ? 's' : ''}` : 'Choisis des comptes ou containers à l’étape 1'} options={<>{serverToggle}<OptionsCard {...{ airplaneOn, setAirplaneOn, uniqueUse, setUniqueUse, parallel, setParallel }} storyAirplane /></>} label={onServer && everyOn ? '⏱ Créer la série' : onServer && repeatOn ? '🔁 Créer la routine' : onServer ? `Envoyer ${totalJobs} Story(s) au serveur` : `Lancer ${totalJobs} Story(s)`} disabled={!totalJobs || (storySrc.mode === 'folder' ? !storySrc.folder : !storyPool.length) || running} running={running} onClick={() => run('story')} checks={preflight('story')} />
        {serverRuns}
        {LogPanel()}
      </>)}

      {/* ─────────────── ONGLET WARM-UP ─────────────── */}
      {curTab === 'warmup' && (<>
        {phonePicker()}
        <div style={card}>
          <StepHead n={2} title="Quel warm-up ?" sub="Chaque compte scrolle des Reels comme un humain (regarde, like parfois), un container après l’autre." />

          <div style={{ ...lbl, marginBottom: 7 }}>Intensité</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
            {([['careful', 'Careful', '5–8 min · 2%'], ['balanced', 'Balanced', '8–12 min · 5%'], ['aggressive', 'Aggressive', '12–15 min · 12%'], ['custom', 'Custom', 'sur mesure']] as const).map(([k, l, sub]) => (
              <button key={k} onClick={() => setWPreset(k)} style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start', padding: '8px 12px', borderRadius: 6, cursor: 'pointer', background: wPreset === k ? SEL_BG : FIELD_BG, color: wPreset === k ? INK : '#A1A1AA', border: `1px solid ${wPreset === k ? SEL_EDGE : FIELD_EDGE}` }}>
                <span style={{ fontSize: 13, fontWeight: 500 }}>{l}</span>
                <span style={{ fontSize: 11.5, color: MUTED }}>{sub}</span>
              </button>
            ))}
          </div>

          {wPreset === 'custom' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginBottom: 6 }}>
              <label style={{ fontSize: 12, color: MUTED }}>Durée min (min)
                <input type="number" min={1} max={15} value={wDurMin} onChange={e => setWDurMin(+e.target.value)} style={{ ...inp, width: '100%', height: 32, marginTop: 4 }} /></label>
              <label style={{ fontSize: 12, color: MUTED }}>Durée max (min)
                <input type="number" min={1} max={15} value={wDurMax} onChange={e => setWDurMax(+e.target.value)} style={{ ...inp, width: '100%', height: 32, marginTop: 4 }} /></label>
              <label style={{ fontSize: 12, color: MUTED }}>Taux de like (%)
                <input type="number" min={0} max={100} value={wLikePct} onChange={e => setWLikePct(+e.target.value)} style={{ ...inp, width: '100%', height: 32, marginTop: 4 }} /></label>
              <label style={{ fontSize: 12, color: MUTED }}>Taux de comment (%)
                <input type="number" min={0} max={100} value={wCommentPct} onChange={e => setWCommentPct(+e.target.value)} style={{ ...inp, width: '100%', height: 32, marginTop: 4 }} /></label>
            </div>
          )}
          {wPreset === 'custom' && (
            <>
              <div style={{ ...lbl, margin: '10px 0 6px' }}>Commentaires (un par ligne, au hasard — laisse vide pour ne pas commenter)</div>
              <textarea value={wComments} onChange={e => setWComments(e.target.value)} rows={2} placeholder={'🔥\ntrop bien\n😍'} style={{ ...inp, width: '100%', height: 'auto', minHeight: 46, padding: 10, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6 }} />
            </>
          )}
          <p style={{ margin: '8px 0 0', fontSize: 11, color: DIM }}>Chaque session est aléatoire (durée, temps de visionnage, reels likés) pour rester crédible.</p>
        </div>
        <LaunchBar n={3} summary={totalJobs ? `${totalJobs} compte${totalJobs > 1 ? 's' : ''} à chauffer sur ${sel.size} iPhone${sel.size > 1 ? 's' : ''}` : 'Choisis des comptes ou containers à l’étape 1'} options={<>{serverToggle}<OptionsCard {...{ airplaneOn, setAirplaneOn, uniqueUse, setUniqueUse, parallel, setParallel }} accountMode /></>} label={onServer && everyOn ? '⏱ Créer la série' : onServer && repeatOn ? '🔁 Créer la routine' : onServer ? `Envoyer le warm-up au serveur (${totalJobs})` : `Lancer le warm-up (${totalJobs})`} disabled={!totalJobs || running} running={running} onClick={runWarmup} checks={preflight('warmup')} />
        {serverRuns}
        {LogPanel()}
      </>)}

      {/* ─────────────── ONGLET CRÉATION DE COMPTE ─────────────── */}
      {curTab === 'account' && (<>
        {phonePicker({ jbOnly: true })}
        <div style={card}>
          <StepHead n={2} title="Quel numéro ?" sub="Pour chaque container vierge : un numéro acheté, le code SMS saisi tout seul, puis le compte rempli jusqu’au bout." />

          <div style={{ ...lbl, marginBottom: 7 }}>Pays du numéro</div>
          <div style={{ ...seg, marginBottom: 14 }}>
            {(['uk', 'usa'] as const).map(k => (
              <button key={k} onClick={() => setAcctCountry(k)} style={{ height: 28, padding: '0 12px', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12.5, fontWeight: 500, background: acctCountry === k ? 'rgba(255,255,255,0.08)' : 'transparent', color: acctCountry === k ? INK : MUTED }}>
                {k === 'uk' ? '🇬🇧 United Kingdom' : '🇺🇸 United States'}
              </button>
            ))}
          </div>

          <div style={{ ...lbl, marginBottom: 7 }}>Fournisseur de numéro</div>
          <div style={{ ...seg, marginBottom: 12 }}>
            {(['herosms', 'smspool', '5sim'] as const).map(p => (
              <button key={p} onClick={() => { setSmsProvider(p); try { localStorage.setItem('sf-sms-provider', p) } catch { /* noop */ } }} style={{ height: 28, padding: '0 12px', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12.5, fontWeight: 500, background: smsProvider === p ? 'rgba(255,255,255,0.08)' : 'transparent', color: smsProvider === p ? INK : MUTED }}>
                {p === 'herosms' ? 'HeroSMS' : p === 'smspool' ? 'SMSPool' : '5sim'}
              </button>
            ))}
          </div>

          {smsProvider === 'herosms' ? (
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input value={heroKey} onChange={e => { const v = e.target.value.trim(); setHeroKey(v); try { localStorage.setItem('sf-herosms-key', v) } catch { /* noop */ } }}
                placeholder="Token HeroSMS (numéro + code SMS auto)" type="password"
                style={{ ...inp, flex: 1 }} />
              <button style={{ ...btn, height: 32, padding: '0 14px' }} disabled={!heroKey || running}
                onClick={async () => {
                  setLogs(['🔑 Test d’authentification HeroSMS (matrice)…'])
                  const r = await herosmsProbe(heroKey)
                  for (const x of r.results) push(`${x.good ? '✅' : '✗'} ${x.label} — ${x.status} — ${x.snippet}`)
                  push(r.ok ? '➡️ Une combinaison marche — envoie-moi la ligne ✅.' : '➡️ Aucune combinaison acceptée — clé/compte à vérifier côté HeroSMS.')
                }}>Tester la clé</button>
            </div>
          ) : smsProvider === 'smspool' ? (
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input value={smspoolKey} onChange={e => { const v = e.target.value.trim(); setSmspoolKey(v); try { localStorage.setItem('sf-smspool-key', v) } catch { /* noop */ } }}
                placeholder="Clé API SMSPool (numéro + code SMS auto)" type="password"
                style={{ ...inp, flex: 1 }} />
              <button style={{ ...btn, height: 32, padding: '0 14px' }} disabled={!smspoolKey || running}
                onClick={async () => {
                  setLogs(['🔑 Test de la clé SMSPool…'])
                  const r = await smspoolPing(smspoolKey)
                  push(r.ok ? `✅ Clé OK — solde ${r.balance ?? '?'}$` : `✗ ${r.error ?? 'clé refusée'}`)
                }}>Tester la clé</button>
            </div>
          ) : (
            <input value={sim5Key} onChange={e => { setSim5Key(e.target.value); try { localStorage.setItem('sf-5sim-key', e.target.value) } catch { /* noop */ } }}
              placeholder="Token 5sim (numéro + code SMS auto)" type="password"
              style={{ ...inp, width: '100%', height: 32, marginBottom: 8 }} />
          )}
          {smsProvider === 'smspool' && (
            <div style={{ marginTop: 10, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ ...lbl }}>Prix max $</span>
              <input value={smspoolMax} onChange={e => setSmspoolMax(e.target.value.replace(',', '.'))} inputMode="decimal"
                style={{ ...inp, width: 90, height: 32 }} placeholder="1" />
              <button style={{ ...btn, height: 30, padding: '0 12px' }} disabled={!smspoolKey}
                onClick={async () => {
                  setSmspoolPriceShown('…')
                  const p = await smspoolPrice(smspoolKey, acctCountry === 'usa' ? 'United States' : 'United Kingdom', 'Instagram')
                  setSmspoolPriceShown(p != null ? `${p}$` : 'indispo')
                }}>Prix actuel</button>
              {smspoolPriceShown && <span style={{ fontSize: 12, color: smspoolPriceShown === 'indispo' ? '#F87171' : '#A1A1AA', fontVariantNumeric: 'tabular-nums' }}>prix actuel : {smspoolPriceShown}</span>}
            </div>
          )}
          {smsProvider === 'herosms' && (
            <div style={{ marginTop: 10, marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
                <span style={{ ...lbl }}>Prix du numéro</span>
                <button style={{ ...btn, height: 28, padding: '0 12px' }} disabled={!heroKey || offersLoading}
                  onClick={async () => {
                    setOffersLoading(true)
                    try {
                      const list = await herosmsOffers(heroKey, acctCountry === 'usa' ? 187 : 16)
                      setHeroOffers(list)
                      if (!list.length) push('⚠ Aucun prix renvoyé par HeroSMS (liste dispo côté web).')
                    } finally { setOffersLoading(false) }
                  }}>{offersLoading ? 'Chargement…' : 'Charger les prix'}</button>
                {heroOffers.length > 0 && (
                  <label style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: MUTED, cursor: 'pointer' }}>
                    <input type="checkbox" checked={showAllPrices} onChange={e => setShowAllPrices(e.target.checked)} /> tout voir
                  </label>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button onClick={() => setHeroPrice(null)} style={{ height: 28, padding: '0 10px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 500, fontVariantNumeric: 'tabular-nums', background: heroPrice === null ? SEL_BG : FIELD_BG, border: `1px solid ${heroPrice === null ? SEL_EDGE : FIELD_EDGE}`, color: heroPrice === null ? INK : '#A1A1AA' }}>Auto (moins cher)</button>
                {heroOffers.filter(o => showAllPrices || o.price >= 0.20).map(o => (
                  <button key={o.price} onClick={() => setHeroPrice(o.price)} style={{ height: 28, padding: '0 10px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 500, fontVariantNumeric: 'tabular-nums', background: heroPrice === o.price ? SEL_BG : FIELD_BG, border: `1px solid ${heroPrice === o.price ? SEL_EDGE : FIELD_EDGE}`, color: heroPrice === o.price ? INK : '#A1A1AA' }}>
                    {o.price.toFixed(2)}$ · {o.count} dispo
                  </button>
                ))}
                {heroOffers.length > 0 && !showAllPrices && !heroOffers.some(o => o.price >= 0.20) && (
                  <span style={{ fontSize: 11.5, color: MUTED, alignSelf: 'center' }}>Aucun palier ≥ 0,20 $ — coche « tout voir ».</span>
                )}
              </div>
            </div>
          )}
          <p style={{ margin: 0, fontSize: 11.5, color: MUTED }}>
            {(smsProvider === 'herosms' ? heroKey : smsProvider === 'smspool' ? smspoolKey : sim5Key)
              ? <>✓ {smsProvider === 'herosms' ? 'HeroSMS' : smsProvider === 'smspool' ? 'SMSPool' : '5sim'} branché : achète un numéro {acctCountry === 'usa' ? '🇺🇸' : '🇬🇧'}, le saisit, attend le SMS et rentre le code.</>
              : <>Sans token : le flow va jusqu'au choix du pays (test) puis s'arrête.</>}
          </p>
        </div>
        <div style={card}>
          <StepHead n={3} title="Quels containers ?" sub="Chaque iPhone jailbreaké enchaîne ses containers : un compte, puis le suivant, jusqu’au dernier. Un container déjà connecté est passé sans acheter de numéro. Les iPhones normaux (comptes) ne servent pas à la création." />
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: '1 1 320px' }}>
              <Toggle on={autoDetect} onClick={() => { if (running) return; const v = !autoDetect; setAutoDetect(v); try { localStorage.setItem('sf-irt-auto-detect', v ? '1' : '0') } catch { /* noop */ } }}
                label="Tout auto (recommandé)" sub="ScaleFlow détecte les containers de chaque iPhone puis remplit ceux qui n’ont pas de compte" />
            </div>
            {!autoDetect && <button style={{ ...btn, height: 30, padding: '0 12px' }} disabled={running || !sel.size} onClick={() => {
              setSelConts(sc => { const n = { ...sc }; for (const d of sel) n[d] = new Set(containersToFill((conts[d] ?? []).filter(c => !c.startsWith('@')), contStates[d], false)); return n })
            }} title="D’après la dernière vérification à l’écran (🔎 Vérifier)">Cocher les containers vides</button>}
            <button style={{ ...btn, height: 30, padding: '0 12px' }} disabled={running || checking || detecting.size > 0 || !sel.size} onClick={() => void checkPhones()}
              title="Ouvre chaque container des iPhones choisis et lit ce qu’il contient vraiment (vide / @compte), sans rien acheter">{checking ? 'Vérification…' : '🔎 Vérifier les containers'}</button>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: MUTED }}>
              Essais max par container
              <input type="number" min={1} max={10} value={acctTries} disabled={running} onChange={e => { const v = Math.max(1, Math.min(10, Number(e.target.value) || 1)); setAcctTries(v); try { localStorage.setItem('sf-irt-acct-tries', String(v)) } catch { /* noop */ } }}
                style={{ width: 56, height: 30, borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)', background: '#0D0D0F', color: INK, textAlign: 'center' }} />
            </label>
          </div>
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${EDGE}` }}>
            <Toggle on={acctLoop} onClick={() => { if (running) return; const v = !acctLoop; setAcctLoop(v); lsSet('sf-irt-acct-loop', v ? '1' : '0') }}
              label="🔁 Boucle : créer → se déconnecter → recréer" sub="Dans chaque container : un compte, déconnexion (Profil › ☰ › Log out), « Create new account », compte suivant. S’arrête seul sur l’iPhone au premier refus ou captcha d’Instagram." />
            {acctLoop && (
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: MUTED }}>
                  Comptes max par container
                  <input type="number" min={1} max={20} value={loopMax} disabled={running} onChange={e => { const v = Math.max(1, Math.min(20, Number(e.target.value) || 1)); setLoopMax(v); lsSet('sf-irt-loop-max', String(v)) }} style={{ width: 56, height: 30, borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)', background: '#0D0D0F', color: INK, textAlign: 'center' }} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: MUTED }}>
                  Pause entre deux comptes (min)
                  <input type="number" min={1} max={60} value={loopPause} disabled={running} onChange={e => { const v = Math.max(1, Math.min(60, Number(e.target.value) || 1)); setLoopPause(v); lsSet('sf-irt-loop-pause', String(v)) }} style={{ width: 56, height: 30, borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)', background: '#0D0D0F', color: INK, textAlign: 'center' }} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: MUTED }}>
                  Budget numéros max ($)
                  <input type="text" inputMode="decimal" placeholder="illimité" value={loopBudget} disabled={running} onChange={e => { setLoopBudget(e.target.value); lsSet('sf-irt-loop-budget', e.target.value) }} style={{ width: 80, height: 30, borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)', background: '#0D0D0F', color: INK, textAlign: 'center' }} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: MUTED, cursor: 'pointer' }}>
                  <input type="checkbox" checked={loopLogoutExisting} disabled={running} onChange={e => { setLoopLogoutExisting(e.target.checked); lsSet('sf-irt-loop-logout-existing', e.target.checked ? '1' : '0') }} />
                  Déconnecter aussi le compte déjà présent
                </label>
                <p style={{ margin: 0, fontSize: 11.5, color: DIM, flexBasis: '100%' }}>Chaque compte est rangé dans « Comptes créés » (identifiant + mot de passe) avant d’être déconnecté. Mode avion (nouvelle IP) avant chaque compte.{loopLogoutExisting ? ' ⚠ Le compte déjà connecté dans un container sera déconnecté : vérifie que tu as ses identifiants.' : ''}</p>
              </div>
            )}
          </div>
        </div>
        <LaunchBar n={4} summary={autoDetect ? (sel.size ? `${sel.size} iPhone${sel.size > 1 ? 's' : ''} : détection des containers puis un compte dans chaque container vide` : 'Choisis des iPhones à l’étape 1') : totalJobs ? `${totalJobs} compte${totalJobs > 1 ? 's' : ''} à créer` : 'Choisis des comptes ou containers à l’étape 1'} options={<OptionsCard {...{ airplaneOn, setAirplaneOn, uniqueUse, setUniqueUse, parallel, setParallel }} accountMode forceAirplane />} label={autoDetect ? `Détecter et remplir les containers (${sel.size} iPhone${sel.size > 1 ? 's' : ''})${acctLoop && (smsProvider === 'herosms' ? heroKey : smsProvider === 'smspool' ? smspoolKey : sim5Key) ? ` · boucle ×${loopMax}` : ''}` : (smsProvider === 'herosms' ? heroKey : smsProvider === 'smspool' ? smspoolKey : sim5Key) ? (acctLoop ? `Créer jusqu’à ${totalJobs * loopMax} compte(s) en boucle` : `Créer ${totalJobs} compte(s)`) : `Tester le flow (${totalJobs})`} disabled={(autoDetect ? !sel.size : !totalJobs) || running || !!detecting} running={running} onClick={createAccounts} />
        {LogPanel()}
        {createdAccts.length > 0 && (
          <div style={card}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: INK }}>✅ Comptes créés ({createdAccts.length})</span>
              <button style={{ ...btn, marginLeft: 'auto', height: 28 }} onClick={() => { const t = createdAccts.map(a => `${a.username ?? '?'}\t${a.password ?? ''}\t${a.phone ?? ''}`).join('\n'); try { navigator.clipboard.writeText(t) } catch { /* noop */ } }}>Copier tout</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
              {createdAccts.map(a => (
                <div key={a.at} style={{ padding: 10, borderRadius: 6, background: 'transparent', border: `1px solid ${a.ok ? EDGE : 'rgba(248,113,113,0.25)'}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: a.ok ? INK : '#F87171' }}>@{a.username ?? '—'}</span>
                    <span style={{ fontSize: 12, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{new Date(a.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    <span style={{ marginLeft: 'auto', fontSize: 11.5, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{a.country}{a.price != null ? ` · ${a.price}$` : ''}</span>
                    <button onClick={() => { removeCreatedAccount(a.at); setCreatedAccts(loadCreatedAccounts()) }} title="Retirer" style={{ cursor: 'pointer', background: 'none', border: 'none', color: '#F87171', fontWeight: 500, fontSize: 15 }}>×</button>
                  </div>
                  <div style={{ marginTop: 4, display: 'flex', gap: 14, flexWrap: 'wrap', fontFamily: MONO, fontSize: 11, color: INK }}>
                    <span>🔑 {a.password ?? '—'}</span>
                    <span>📞 {a.phone ?? '—'}</span>
                    {a.fullName && <span style={{ color: MUTED }}>{a.fullName}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </>)}

      {curTab === 'comptes' && (() => {
        const q = acctSearch.trim().toLowerCase()
        const filtered = createdAccts.filter(a => {
          if (acctFilter === 'ok' && !a.ok) return false
          if (acctFilter === 'ko' && a.ok) return false
          if (!q) return true
          return [a.username, a.phone, a.fullName, a.country].some(v => (v ?? '').toString().toLowerCase().includes(q))
        })
        const okN = createdAccts.filter(a => a.ok).length
        const koN = createdAccts.length - okN
        const fmt = (t: number) => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
        // Format compact « username:password[:2fa] » (collé) pour copier-coller / import en masse.
        const line = (a: CreatedAccount) => `${a.username ?? ''}:${a.password ?? ''}${a.twofa ? `:${a.twofa}` : ''}`
        const copyAll = () => { try { navigator.clipboard.writeText(filtered.map(line).join('\n')) } catch { /* noop */ } }
        const exportCsv = () => {
          const head = ['username', 'password', '2fa', 'fullName', 'phone', 'provider', 'price', 'country', 'statut', 'date']
          const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
          const rows = filtered.map(a => [a.username, a.password, a.twofa, a.fullName, a.phone, a.provider, a.price, a.country, a.ok ? 'cree' : 'echec', new Date(a.at).toISOString()].map(esc).join(','))
          const csv = head.join(',') + '\n' + rows.join('\n')
          const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
          const el = document.createElement('a'); el.href = url; el.download = `comptes-ig-${new Date().toISOString().slice(0, 10)}.csv`; el.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
        }
        return (<>
          <div style={card}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: INK }}>👤 Comptes créés</div>
              <div style={{ display: 'flex', gap: 14, marginLeft: 'auto', fontSize: 12 }}>
                <span style={{ color: MUTED }}>Total <b style={{ color: INK }}>{createdAccts.length}</b></span>
                <span style={{ color: '#4ADE80' }}>Réussis <b>{okN}</b></span>
                <span style={{ color: '#F87171' }}>Échoués <b>{koN}</b></span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <input value={acctSearch} onChange={e => setAcctSearch(e.target.value)} placeholder="Rechercher (identifiant, numéro, nom…)" style={{ ...inp, flex: 1, minWidth: 220 }} />
              <div style={{ ...seg }}>
                {([['all', 'Tous'], ['ok', 'Réussis'], ['ko', 'Échoués']] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setAcctFilter(k)} style={{ height: 28, padding: '0 12px', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12.5, fontWeight: 500, background: acctFilter === k ? 'rgba(255,255,255,0.08)' : 'transparent', color: acctFilter === k ? INK : MUTED }}>{l}</button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <button style={{ ...btn, height: 32 }} onClick={() => setImportOpen(o => !o)}>＋ Importer des comptes</button>
            {createdAccts.length > 0 && (<>
                <button style={{ ...btn, height: 32 }} onClick={copyAll}>Copier tout ({filtered.length})</button>
                <button style={{ ...btn, height: 32 }} onClick={exportCsv}>Exporter CSV</button>
                <button style={{ ...btn, height: 32, background: 'rgba(239,68,68,0.08)', color: '#F87171', borderColor: 'rgba(239,68,68,0.2)' }} onClick={async () => { if (await confirmDialog({ title: 'Vider TOUS les comptes enregistrés ? (irréversible)', confirmLabel: 'Vider', danger: true })) { clearCreatedAccounts(); setCreatedAccts([]) } }}>Vider</button>
            </>)}
            </div>
            {importOpen && (
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <textarea value={importText} onChange={e => setImportText(e.target.value)} rows={4} placeholder={'Un compte par ligne : identifiant:motdepasse (ou identifiant:motdepasse:clé2FA)'} style={{ ...inp, height: 'auto', padding: 10, fontFamily: MONO, fontSize: 12.5, resize: 'vertical' }} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={{ ...btn, height: 32, background: GOLD, color: '#0A0A0B', border: 'none', fontWeight: 600 }} onClick={() => {
                    const rows = parseAccountLines(importText)
                    rows.forEach((r, i) => addCreatedAccount({ at: Date.now() + i, device: '', deviceName: 'Importé', container: '—', username: r.username, password: r.password, twofa: r.twofa, ok: true }))
                    setCreatedAccts(loadCreatedAccounts()); setImportText(''); setImportOpen(false)
                    toast(rows.length ? `${rows.length} compte(s) importé(s)` : 'Aucune ligne valide (identifiant:motdepasse)', rows.length ? 'ok' : 'bad')
                  }}>Importer</button>
                  <button style={{ ...btn, height: 32 }} onClick={() => setImportOpen(false)}>Annuler</button>
                </div>
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <div style={{ ...card, textAlign: 'center', color: MUTED, fontSize: 13 }}>
              {createdAccts.length === 0 ? <>Aucun compte créé pour l’instant.{' '}<button style={{ ...btn, height: 28, fontSize: 12, marginLeft: 8 }} onClick={() => goTab('account')}>Créer des comptes →</button></> : 'Aucun compte ne correspond à ta recherche.'}
            </div>
          ) : (() => {
            const th: React.CSSProperties = { textAlign: 'left', padding: '10px 14px', fontSize: 11, fontWeight: 500, color: DIM, borderBottom: '1px solid rgba(255,255,255,0.06)', whiteSpace: 'nowrap' }
            const td: React.CSSProperties = { height: 46, padding: '0 14px', borderBottom: '1px solid rgba(255,255,255,0.05)', verticalAlign: 'middle', whiteSpace: 'nowrap' }
            return (
              <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
                  <thead>
                    <tr>
                      <th style={th}>Identifiant</th>
                      <th style={th}>Mot de passe</th>
                      <th style={th}>Statut</th>
                      <th style={th}>Numéro</th>
                      <th style={th}>Date</th>
                      <th style={{ ...th, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(a => (
                      <Fragment key={a.at}>
                        <tr>
                          <td data-no-tr style={{ ...td, fontSize: 13, fontWeight: 600, color: INK, cursor: 'pointer' }} title="Cliquer pour copier l’identifiant"
                            onClick={() => { try { navigator.clipboard.writeText(a.username ?? ''); toast('Identifiant copié', 'ok') } catch { /* noop */ } }}>
                            @{a.username ?? '?'}
                          </td>
                          <td data-no-tr style={{ ...td, fontFamily: MONO, fontSize: 12.5, color: '#D4D4D8', cursor: 'pointer' }} title="Cliquer pour copier le mot de passe"
                            onClick={() => { try { navigator.clipboard.writeText(a.password ?? ''); toast('Mot de passe copié', 'ok') } catch { /* noop */ } }}>
                            {a.password ?? '?'}{a.twofa ? <span style={{ marginLeft: 8, fontSize: 10.5, color: GOLD }} title={`Clé 2FA : ${a.twofa}`}>2FA</span> : null}
                          </td>
                          <td style={td}><span style={{ fontSize: 11, fontWeight: 500, padding: '2px 7px', borderRadius: 4, background: '#18181B', border: '1px solid rgba(255,255,255,0.08)', color: a.ok ? '#4ADE80' : '#F87171' }}>{a.ok ? 'CRÉÉ' : 'ÉCHEC'}</span></td>
                          <td data-no-tr style={{ ...td, fontSize: 12, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>{a.phone ?? '—'}{a.country ? <span style={{ color: DIM }}> · {a.country}{a.price != null ? ` · ${a.price}$` : ''}</span> : null}</td>
                          <td style={{ ...td, fontSize: 12, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{fmt(a.at)}</td>
                          <td style={{ ...td, textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button style={{ ...btn, height: 26, fontSize: 11, padding: '0 10px' }} onClick={() => { try { navigator.clipboard.writeText(line(a)) } catch { /* noop */ } }}>Copier</button>
                              {a.log && a.log.length > 0 && <button style={{ ...btn, height: 26, fontSize: 11, padding: '0 10px' }} onClick={() => setAcctLogOpen(acctLogOpen === a.at ? null : a.at)}>Log</button>}
                              <button style={{ ...btn, height: 26, fontSize: 11, padding: '0 10px', background: 'rgba(239,68,68,0.08)', color: '#F87171', borderColor: 'rgba(239,68,68,0.2)' }} onClick={() => { removeCreatedAccount(a.at); setCreatedAccts(loadCreatedAccounts()) }}>×</button>
                            </div>
                          </td>
                        </tr>
                        {acctLogOpen === a.at && a.log && (
                          <tr>
                            <td colSpan={6} style={{ padding: '0 14px 10px' }}>
                              <div style={{ ...logBox, maxHeight: 240 }}>{a.log.join('\n')}</div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          })()}
        </>)
      })()}

      {picker && (
        <BankPicker theme={BLOW_THEME} user={user} org={org} kind={picker === 'reel' || picker === 'storyVid' ? 'videos' : 'images'} multi
          title={picker === 'reel' || picker === 'storyVid' ? 'Ajouter des vidéos au pool' : 'Ajouter des photos au pool'} onClose={() => setPicker(null)} onApply={applyPicker} />
      )}
    </div>
  )
}

// Options d'un lancement : interrupteurs compacts, posés dans la barre « Lancer ».
/** Lignes « identifiant:motdepasse[:clé2FA] » → comptes (lignes invalides ignorées, @ retiré). */
export function parseAccountLines(text: string): { username: string; password: string; twofa?: string }[] {
  return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).flatMap(l => {
    const [u, p, ...rest] = l.split(':')
    const username = (u ?? '').trim().replace(/^@/, '').toLowerCase()
    const password = (p ?? '').trim()
    if (!/^[a-z0-9._]{1,30}$/.test(username) || !password) return []
    const twofa = rest.join(':').replace(/\s+/g, '').toUpperCase()
    return [{ username, password, ...(twofa ? { twofa } : {}) }]
  })
}

/** Type d'iPhone déduit des cibles détectées : comptes « @nom » = iPhone normal, containers Crane = jailbreak. */
/** Type d'iPhone d'après sa liste : « @comptes » = normal ; « Default » présent = jailbreak (le sélecteur Crane a
 *  VRAIMENT été lu : il a toujours « Default »). Des noms sans « @ » ni « Default » (vieille détection, saisie à la
 *  main) ne prouvent rien → null (« À vérifier »), au lieu d'un faux « Jailbreak ». */
export function phoneKind(list: string[] | undefined): 'normal' | 'jb' | null {
  if (!list?.length) return null
  if (list.every(c => c.startsWith('@'))) return 'normal'
  return list.some(c => /^default$/i.test(c.trim())) ? 'jb' : null
}
/** « 3 containers · 2 comptes » selon les cibles cochées. */
export function targetsSummary(targets: string[]): string {
  const acc = targets.filter(c => c.startsWith('@')).length, ct = targets.length - acc
  const parts = [ct ? `${ct} container${ct > 1 ? 's' : ''}` : '', acc ? `${acc} compte${acc > 1 ? 's' : ''}` : ''].filter(Boolean)
  return parts.join(' · ')
}

function OptionsCard({ airplaneOn, setAirplaneOn, uniqueUse, setUniqueUse, parallel, setParallel, accountMode, forceAirplane, storyAirplane }: {
  airplaneOn: boolean; setAirplaneOn: (f: (v: boolean) => boolean) => void
  uniqueUse: boolean; setUniqueUse: (f: (v: boolean) => boolean) => void
  parallel: boolean; setParallel: (f: (v: boolean) => boolean) => void
  accountMode?: boolean
  forceAirplane?: boolean
  storyAirplane?: boolean
}) {
  const sum = [parallel ? 'iPhones en même temps' : 'un iPhone à la fois', storyAirplane || forceAirplane || airplaneOn ? 'nouvelle IP entre chaque compte' : 'sans changement d’IP', ...(!accountMode && uniqueUse ? ['chaque média une seule fois'] : [])]
  return (
    <details className="pol-opts">
      <summary style={{ cursor: 'pointer', listStyle: 'none', display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 10, border: `1px solid ${EDGE}`, background: 'rgba(255,255,255,0.015)', fontSize: 12.5, color: MUTED }}>
        <span style={{ fontWeight: 600, color: INK }}>⚙ Options</span>
        <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sum.join(' · ')}</span>
        <span style={{ color: DIM }}>modifier ▾</span>
      </summary>
      <div style={{ marginTop: 8 }}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 8 }}>
        <Toggle on={parallel} onClick={() => setParallel(v => !v)} label="iPhones en même temps" sub="Beaucoup plus rapide avec plusieurs iPhones" />
        {storyAirplane
          ? <Toggle on onClick={() => {}} label="Nouvelle IP avant chaque compte" sub="Mode avion toujours activé pour les Stories CTA" />
          : forceAirplane
          ? <Toggle on onClick={() => {}} label="Nouvelle IP avant chaque container" sub="Mode avion toujours activé pour la création" />
          : <Toggle on={airplaneOn} onClick={() => setAirplaneOn(v => !v)} label="Nouvelle IP entre chaque compte" sub="Mode avion entre deux containers" />}
        {!accountMode && <Toggle on={uniqueUse} onClick={() => setUniqueUse(v => !v)} label="Chaque média une seule fois" sub="Pas de doublon tant qu’il en reste" />}
      </div>
        </div>
    </details>
  )
}

// Étape finale : résumé + options + vérifications + gros bouton. Tant que cette étape est plus bas que l'écran, une barre
// reste visible en bas (résumé + bouton) : avec beaucoup d'iPhones, on lance sans redescendre toute la page. La barre est
// rendue dans <body> (portail) — dans l'application, un bloc parent animé décale tout élément « fixed ».
function LaunchBar({ n, summary, options, label, disabled, running, onClick, checks }: { n: number; summary: string; options?: ReactNode; label: string; disabled: boolean; running: boolean; onClick: () => void; checks?: { tone: 'warn' | 'bad'; text: string }[] }) {
  const visible = useIrtVisible()   // iRemoTech gardé en arrière-plan (autre espace ouvert) : pas de barre flottante
  const ref = useRef<HTMLDivElement>(null)
  const [away, setAway] = useState(false)
  const [box, setBox] = useState<{ left: number; width: number } | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const measure = () => { const r = el.getBoundingClientRect(); if (r.width) setBox({ left: r.left, width: r.width }) }
    const io = new IntersectionObserver(([e]) => { setAway(!e.isIntersecting && e.boundingClientRect.top > 0); measure() }, { threshold: 0.05 })
    io.observe(el); measure()
    window.addEventListener('resize', measure)
    return () => { io.disconnect(); window.removeEventListener('resize', measure) }
  }, [])
  const bad = (checks ?? []).some(c => c.tone === 'bad'), warnCol = bad ? '#F87171' : '#FBBF24'
  const cta = (h: number) => (
    <button className="pol-cta" style={{ ...gold, height: h, padding: '0 26px', borderRadius: 11, fontSize: 14.5, fontWeight: 700, letterSpacing: '-0.01em', background: disabled ? '#2A2A2E' : 'linear-gradient(180deg, #F3D48A 0%, #E2B855 100%)', borderColor: disabled ? '#2A2A2E' : '#E9C46A', color: disabled ? MUTED : '#0A0A0B', whiteSpace: 'nowrap' }} disabled={disabled} onClick={onClick}>
      {running ? <span className="pol-live">En cours…</span> : `▶ ${label}`}
    </button>
  )
  return (<>
    <div ref={ref} style={{ ...card, border: '1px solid rgba(233,196,106,0.28)', background: 'linear-gradient(180deg, rgba(233,196,106,0.06) 0%, #111113 55%)' }}>
      <StepHead n={n} title="Lancer" sub={summary} />
      {options}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap', marginTop: 14 }}>
        {!disabled && checks && (checks.length ? (
          <details style={{ flex: '1 1 320px', minWidth: 0, fontSize: 12.5 }}>
            <summary style={{ cursor: 'pointer', listStyle: 'none', display: 'inline-flex', alignItems: 'center', gap: 8, height: 44, color: warnCol, fontWeight: 600 }}>{`⚠ ${checks.length} point(s) à vérifier avant de lancer`}<span style={{ fontWeight: 400, color: DIM }}>voir ▾</span></summary>
            <div style={{ marginTop: 2, padding: '8px 12px', borderRadius: 10, border: `1px solid ${EDGE}`, background: '#0E0E10', lineHeight: 1.7 }}>
              {checks.map((c, i) => <div key={i} style={{ color: c.tone === 'bad' ? '#FCA5A5' : '#FCD34D' }}>{c.tone === 'bad' ? '✗' : '⚠'} {c.text}</div>)}
            </div>
          </details>
        ) : <span style={{ flex: '1 1 200px', display: 'inline-flex', alignItems: 'center', height: 44, fontSize: 12.5, fontWeight: 600, color: '#86EFAC' }}>✓ Tout est prêt</span>)}
        <span style={{ marginLeft: 'auto' }}>{cta(44)}</span>
      </div>
    </div>
    {visible && away && !disabled && !running && box && typeof document !== 'undefined' && createPortal(
      <div style={{ position: 'fixed', left: box.left, width: box.width, bottom: 'calc(14px + var(--sf-bottom, 0px))', zIndex: 180, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 12, padding: '9px 10px 9px 16px', borderRadius: 14, border: '1px solid rgba(233,196,106,0.5)', background: 'rgba(22,20,14,0.96)', boxShadow: '0 18px 44px -14px rgba(0,0,0,.95)', backdropFilter: 'blur(8px)' }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: '#EDEDEF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{summary}</span>
        {checks && checks.length > 0 && <span style={{ flex: 'none', fontSize: 12, fontWeight: 600, color: warnCol }}>{`⚠ ${checks.length} à vérifier`}</span>}
        <button style={{ ...btn, flex: 'none', height: 36 }} onClick={() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Réglages ↓</button>
        {cta(38)}
      </div>, document.body)}
  </>)
}

/** « ⓘ » : l'explication s'affiche au survol au lieu d'allonger l'écran (demande du propriétaire : « trop de détails »). */
function Hint({ t }: { t: string }) {
  return <span title={t} aria-label={t} style={{ display: 'inline-grid', placeItems: 'center', width: 16, height: 16, borderRadius: 99, fontSize: 10.5, fontWeight: 700, color: '#A1A1AA', border: '1px solid rgba(255,255,255,0.18)', cursor: 'help', flex: 'none' }}>i</span>
}
function StepHead({ n, title, sub, right }: { n: number; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
      <span style={{ flex: 'none', display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: 9, background: 'linear-gradient(180deg, rgba(233,196,106,0.22), rgba(233,196,106,0.08))', color: GOLD, fontSize: 13, fontWeight: 800, border: '1px solid rgba(233,196,106,0.38)', boxShadow: '0 4px 14px -6px rgba(233,196,106,0.5)' }}>{n || '📱'}</span>
      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: INK, letterSpacing: '-0.02em' }}>{title}</div>
        {sub && <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 1.45 }}>{sub}</div>}
      </div>
      {right}
    </div>
  )
}
function Step({ n, title, sub, right, children }: { n: number; title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return <div className="pol-card" style={card}><StepHead n={n} title={title} sub={sub} right={right} />{children}</div>
}
