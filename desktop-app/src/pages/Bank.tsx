import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { takeOpenArg, openTool } from '@/lib/openTool'
import { createPortal } from 'react-dom'
import type { CSSProperties } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { dropBroken } from '@/lib/bankIntegrity'
import type { Theme, InfraKey } from '@/lib/theme'
import { Btn, Empty, Icon, Panel, Modal, confirmDialog, promptDialog, Skeleton, FIELD, FIELD_SM, TEXTAREA, Segmented, useNarrow, toast } from '@/lib/ui'
import { PageHeader, UnderlineTabs } from '@/components/Kit'
import type { OrgState } from '@/lib/data'
import { fetchAllRows, useBankUsage, quotaIssue, fmtBytes, videoThumb, isDarkImage, PLAN_LABEL } from '@/lib/bankStorage'
import { cachedSigned, signPaths, signedUrl, forgetSigned } from '@/lib/signedUrls'
import VideoFrame, { Video } from '@/components/VideoFrame'
import { readZip } from '@/lib/zipReader'
import { getPartner, type Partner } from '@/lib/scaleflowLink'
import { PartnerBankModal, SendToPartnerModal } from '@/components/PartnerBank'
import BankSpoof from '@/components/BankSpoof'
import { isHeic, heicToJpeg, sniffHeic } from '@/lib/heic'
import { niceBase, isUglyTitle, allocTitle, prefixFor } from '@/lib/niceTitle'
import PoolManager, { POOL_PREFIX } from '@/components/PoolManager'
import { BankFolderOptions } from '@/components/BankFolderOptions'
import { folderTree, isWithin, parentOf, leafOf, joinPath, normPath, renamedPath, cleanSeg, setFolderFav, setFolderTag, ensureBankFolder } from '@/lib/bankFolders'
import { OTHER_TAG, MODEL_TAG, COMMON_SPACE, stackCopies, baseTitle, proposeModelMoves, MODEL_MARKETS, marketTag, marketsOfTags, parseTemplate, templatePaths, groupModelsByMarket, toggleMarket, marketShows, UNIVERSAL, type ModelMarket } from '@/lib/bankSpaces'
import { loadTeamCache, pullTeam, updateTeam } from '@/lib/irtTeam'
import { isCreator } from '@/lib/teamRoles'
import { mediaKindOf, kindOfFile, extOfPath, isFav, withFav, AUDIO_MIME, AUDIO_EXT, type MediaKind } from '@/lib/mediaKind'
import { isSpoofSeqTag } from '@/lib/spoofUnique'
import { mixedGroups, ownersByImage, planSplit } from '@/lib/bankSplit'

// File System Access API (Chrome/Edge) — type minimal pour l'écriture streaming du ZIP.
type FSHandle = { createWritable: () => Promise<WritableStream> }
type DirHandle = {
  name: string
  getFileHandle: (n: string, o?: { create?: boolean }) => Promise<FSHandle>
  removeEntry: (n: string) => Promise<void>
}

// ── Type ContentItem (sous-ensemble RÉEL de la table `content_bank`, aligné sur
//    electron-app/src/lib/supabase.ts). Lecture seule pour cette passe. ──────────
interface ContentItem {
  id: string
  title: string
  folder: string | null
  file_url: string | null       // chemin local legacy (rows non migrés)
  storage_path: string | null   // objet dans le bucket "content"
  thumbnail_path: string | null // miniature dans le même bucket
  thumbnail_url: string | null  // URL directe éventuelle
  duration: number | null       // secondes
  used_count: number | null     // nb de publications
  notes: string | null
  tags: string[] | null
  description?: string | null   // légende propre au média (pré-remplit le post)
  created_at: string
  deleted_at?: string | null    // corbeille : soft-delete (restaurable 7 j)
}

// Les lignes « sentinelles » matérialisent un dossier vide (aucun média) — on les
// exclut de la grille mais on garde leur nom pour la colonne Dossiers.
const SENTINELS = ['__sf_folder__', '__sf_drive_folder__']
function isSentinel(i: ContentItem): boolean {
  return SENTINELS.includes(i.notes ?? '') && !i.storage_path && !i.file_url
}

// ── Type de média inféré de l'extension (source unique : lib/mediaKind) ────────
type MediaType = MediaKind
const inferType = (i: ContentItem): MediaType => mediaKindOf(i)
// Filtre de type dans la banque unique (une seule liste, on distingue par le filtre + le badge).
type KindFilter = 'all' | MediaKind
// Entrées spéciales de la colonne Dossiers (pas de vrais dossiers).
const SPECIAL_F = new Set(['Tous', 'Jamais publiées', '★ Favoris', 'Publiés', 'Sans dossier'])
const KIND_LABEL: Record<MediaKind, string> = { video: 'VIDÉO', image: 'IMAGE', audio: 'SON' }

// Durée d'un son importé (lue par le navigateur, sans rien envoyer). null si illisible.
function audioDuration(file: Blob): Promise<number | null> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const a = new Audio()
    const done = (d: number | null) => { URL.revokeObjectURL(url); resolve(d) }
    const t = setTimeout(() => done(null), 8000)
    a.preload = 'metadata'
    a.onloadedmetadata = () => { clearTimeout(t); done(isFinite(a.duration) ? Math.round(a.duration) : null) }
    a.onerror = () => { clearTimeout(t); done(null) }
    a.src = url
  })
}

function fmtDuration(s: number | null): string {
  if (!s || s <= 0) return ''
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

// Teinte déterministe par item (portée du prototype _tile) — même id ⇒ même teinte.
const HUES = ['139,92,246', '6,182,212', '236,72,153', '16,185,129', '245,158,11', '99,102,241']
function hueFor(id: string): string {
  let h = 0
  for (let k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) >>> 0
  return HUES[h % HUES.length]
}

type TabKey = 'media' | 'caption' | 'pool'
interface Caption { id: string; title: string | null; content: string; used_count: number | null; created_at: string }
type SortKey = 'recent' | 'name' | 'used'

// ── Case à cocher de vignette (portée du prototype _tile) — cliquable ──────────
function TileCheck({ on, onToggle, accent = '#8B7CF6' }: { on: boolean; onToggle: (e: React.MouseEvent) => void; accent?: string }) {
  return (
    <span
      data-tile-check=""
      onClick={e => { e.stopPropagation(); onToggle(e) }}
      title="Sélectionner · Maj+clic pour sélectionner un intervalle"
      style={{
        position: 'absolute', top: 6, right: 6, display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 18, height: 18, borderRadius: 4, cursor: 'pointer', zIndex: 3,
        background: on ? accent : 'rgba(10,10,11,0.7)',
        border: on ? 'none' : '1px solid rgba(255,255,255,0.22)',
        color: '#fff', fontSize: 11, fontWeight: 600,
      }}>{on ? '✓' : ''}</span>
  )
}

// ── Aperçu vidéo LAZY : on ne monte le <video> QUE lorsque la tuile est visible.
//    Sans ça, chaque vidéo montait un <video> en permanence ; au-delà de ~75 décodages
//    simultanés le navigateur en abandonne → miniatures blanches ET lecture noire
//    (décodeurs saturés). On NE touche PAS à crossOrigin (ça empoisonnait le cache de
//    l'URL → la lecture devenait noire). Hors écran → placeholder. ────────────────────
function useInView(ref: React.RefObject<HTMLElement | null>, rootMargin = '400px'): boolean {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const io = new IntersectionObserver(entries => setInView(!!entries[0]?.isIntersecting), { rootMargin })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, rootMargin])
  return inView
}

// ── Vignette 9/16 (vidéo) ou 4/5 (image). Vraie miniature si dispo, sinon un
//    placeholder à rayures diagonales CSS teinté (aucune image inventée). ────────
function Tile({ item, type, thumb, media, on, theme, onToggle, onOpen, onDragStart, onContextMenu, selecting = false, idx, broken = false, onStale, suspend = false, onFav, showKind = false }: {
  item: ContentItem; type: MediaType; thumb: string | null; media: string | null; on: boolean; theme: Theme; onToggle: (e: React.MouseEvent) => void; onOpen?: () => void; onDragStart?: (e: React.DragEvent) => void; onContextMenu?: (e: React.MouseEvent) => void
  /** Étoile favori (partagée par l'équipe). */
  onFav?: () => void
  /** Badge VIDÉO / IMAGE / SON (vue « Tout »). */
  showKind?: boolean
  selecting?: boolean; idx?: number; broken?: boolean
  /** Le lien n'a pas chargé : on en redemande un neuf (une fois) au lieu de rester sur le repli. */
  onStale?: () => void
  /** Lecteur ouvert : les vignettes ne chargent plus rien (toute la connexion pour la vidéo lue). */
  suspend?: boolean
}) {
  const [failed, setFailed] = useState(false)
  // Nouveau lien → nouvel essai ; 1er échec → lien re-signé ; 2e échec → repli lisible.
  const retried = useRef(false)
  useEffect(() => { setFailed(false) }, [thumb, media])
  const onErr = () => { if (!retried.current && onStale) { retried.current = true; onStale() } else setFailed(true) }
  const ext = ((item.storage_path ?? item.file_url ?? '').split('?')[0].split('.').pop() ?? '').toUpperCase().slice(0, 4)
  const fresh = (item.used_count ?? 0) === 0
  const dur = type !== 'image' ? fmtDuration(item.duration) : ''
  const btnRef = useRef<HTMLButtonElement>(null)
  const inView = useInView(btnRef)
  const onScreen = useInView(btnRef, '0px')   // vidéos : seulement ce qui est à l'écran
  const placeholder: CSSProperties = {
    position: 'absolute', inset: 0,
    background: '#161618',
  }
  // Vignette de repli lisible (jamais un carré vide) : format non lisible par le navigateur
  // (ex. .MOV HEVC d'iPhone), ou fichier introuvable dans le stockage.
  const fallback = (
    <span style={{ ...placeholder, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: broken ? 'repeating-linear-gradient(135deg,#1A1215,#1A1215 8px,#16101299 8px,#16101299 16px)' : `linear-gradient(160deg, rgba(${hueFor(item.id)},0.28), #161618)`, color: broken ? '#F87171' : 'rgba(255,255,255,0.7)' }}>
      <Icon d={broken ? 'M12 9v4|M12 17h.01|M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z' : type === 'video' ? 'M6 4l14 8-14 8V4z' : type === 'audio' ? 'M9 18V5l12-2v13|M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z|M21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z' : 'M3 3h18v18H3z|M21 15l-5-5L5 21'} size={type === 'audio' ? 26 : 18} />
      <span style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '.04em' }}>{broken ? 'Fichier introuvable' : ext || KIND_LABEL[type]}</span>
    </span>
  )
  return (
    <button
      ref={btnRef}
      data-tile-idx={idx}
      // Mode sélection (≥ 1 média coché) : un clic n'importe où sur la vignette la coche.
      onClick={selecting ? onToggle : onOpen}
      onContextMenu={onContextMenu}
      draggable={!selecting}
      onDragStart={onDragStart}
      title={selecting ? 'Clic pour cocher / décocher · glisse pour en cocher plusieurs' : 'Clic pour lire · reste appuyé pour sélectionner · clic droit pour les actions'}
      style={{
        position: 'relative', aspectRatio: type === 'image' ? '4 / 5' : type === 'audio' ? '1 / 1' : '9 / 16', borderRadius: 14, padding: 0,
        cursor: 'pointer', overflow: 'hidden', transition: 'border-color .15s ease, transform .15s ease, box-shadow .15s ease',
        border: `1px solid ${on ? '#A78BFA' : 'rgba(255,255,255,0.07)'}`,
        boxShadow: on ? '0 0 0 2px #A78BFA' : 'none', transform: on ? 'scale(0.97)' : 'none',
        WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none',
        background: '#161618',
      }}
    >
      {broken || failed || type === 'audio' ? fallback : thumb
        ? <img src={thumb} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={onErr} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        : type === 'video'
          // Vidéo sans miniature : sa 1re image, chargée SEULEMENT quand la tuile est à l'écran,
          // puis le téléchargement est coupé (VideoFrame). Le repli (format + icône) reste
          // dessous tant que l'image n'est pas prise : jamais de tuile noire vide.
          ? <>{fallback}{media && <VideoFrame src={media} load={onScreen && !suspend} onError={onErr} />}</>
          : media && inView
            ? <img src={media} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={onErr} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            : <span style={placeholder} />}

      <TileCheck on={on} onToggle={onToggle} accent={theme.accent} />
      {onFav && (
        <span data-tile-check="" role="button" aria-label={isFav(item) ? 'Retirer des favoris' : 'Ajouter aux favoris'} title={isFav(item) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          onClick={e => { e.stopPropagation(); onFav() }}
          style={{ position: 'absolute', top: 30, right: 4, zIndex: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 22, height: 22, borderRadius: 6, cursor: 'pointer', background: 'rgba(10,10,11,0.6)', color: isFav(item) ? '#FBBF24' : 'rgba(255,255,255,0.55)', fontSize: 13 }}>{isFav(item) ? '★' : '☆'}</span>
      )}
      {showKind && (
        <span style={{ position: 'absolute', bottom: 34, left: 8, zIndex: 2, height: 18, padding: '0 6px', display: 'inline-flex', alignItems: 'center', borderRadius: 5, background: 'rgba(10,10,11,0.72)', color: type === 'audio' ? '#6EE7B7' : type === 'image' ? '#93C5FD' : '#E9D5FF', fontSize: 9.5, fontWeight: 700, letterSpacing: '.05em' }}>{KIND_LABEL[type]}</span>
      )}

      {fresh && (
        <span style={{
          position: 'absolute', top: 8, left: 8, display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px', boxSizing: 'border-box', borderRadius: 99,
          background: 'rgba(10,10,11,0.86)', border: '1px solid rgba(74,222,128,0.35)', color: '#4ADE80', fontSize: 10.5, fontWeight: 750, letterSpacing: '.04em',
        }}>NEUF</span>
      )}

      <span style={{
        position: 'absolute', left: 0, right: 0, bottom: 0, padding: '24px 10px 8px',
        display: 'flex', alignItems: 'center', gap: 6,
        background: 'linear-gradient(180deg, transparent, rgba(10,10,11,0.88))',
      }}>
        <span data-no-tr style={{
          flex: 1, minWidth: 0, fontSize: 12, fontWeight: 650, textAlign: 'left',
          color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{item.title}</span>
        {dur && <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', fontVariantNumeric: 'tabular-nums' }}>{dur}</span>}
      </span>
    </button>
  )
}


export default function Bank({ theme, infra, user, org, onNavigate }: {
  theme: Theme; infra: InfraKey; user: User; org: OrgState; onNavigate?: (p: string) => void
}) {
  const { currentOrg } = org
  const [items, setItems] = useState<ContentItem[]>([])
  const [trash, setTrash] = useState<ContentItem[]>([])
  const [showTrash, setShowTrash] = useState(false)
  const [folderNames, setFolderNames] = useState<string[]>([]) // dossiers vides (sentinelles)
  // ── Banque rangée par MODÈLE (lib/bankSpaces) : espace = dossier principal d'une modèle (ou « Commun »)
  const [models, setModels] = useState<string[]>([])
  // La vue « par modèle » est un MODE optionnel : coupé, la Banque est la Banque normale (tous les dossiers, aucun filtre).
  // La modèle / le marché choisis ne sont PAS mémorisés : chaque ouverture de la Banque montre tout.
  const [space, setSpace] = useState<string>('all')
  // DEUX banques distinctes : principale (sans les modèles) / modèles (seulement les modèles)
  const [bankMode, setBankModeState] = useState<'main' | 'models'>(() => { try { return localStorage.getItem('sf-bank-mode') === 'models' ? 'models' : 'main' } catch { return 'main' } })
  const [stackOn, setStackOn] = useState(() => { try { return localStorage.getItem('sf-bank-stack') !== '0' } catch { return true } })
  // COUPÉ par défaut : masquer les publiés faisait croire que des fichiers avaient disparu (vu le 25/11/2026)
  const [hidePosted, setHidePosted] = useState(() => { try { return localStorage.getItem('sf-bank-hideposted2') === '1' } catch { return false } })
  const [openStacks, setOpenStacks] = useState<Set<string>>(new Set())
  const [arrange, setArrange] = useState<{ src: string; model: string; dest: string; on: boolean }[] | null>(null)
  const [modelMkts, setModelMkts] = useState<Record<string, ModelMarket[]>>({})
  const [otherBanks, setOtherBanks] = useState<Set<string>>(new Set())
  // Logo (photo de profil) de chaque dossier / modèle / banque : image dans le stockage, chemin sur sa ligne sentinelle
  const [folderLogos, setFolderLogos] = useState<Record<string, string>>({})
  const logoInput = useRef<HTMLInputElement>(null)
  const logoTarget = useRef<string | null>(null)   // banques « hors modèle » (Telegram…)   // marchés de chaque modèle (tags partagés)
  const [mktF, setMktF] = useState<'all' | ModelMarket>('all')
  const [modelForm, setModelForm] = useState<{ edit: string | null; name: string; mkts: ModelMarket[]; other?: boolean } | null>(null)
  const [sendTo, setSendTo] = useState<{ src: string; model: string; dest: string; merge: boolean } | null>(null)   // « Envoyer vers une modèle »
  const [modelMenu, setModelMenu] = useState(false)
  const [tplOpen, setTplOpen] = useState<string | null>(null)   // texte du template en cours d'édition
  const teamScope = { orgId: currentOrg?.id ?? null, userId: user.id }
  const [bankTpl, setBankTpl] = useState<string[]>(() => loadTeamCache(teamScope).bankTemplate)
  useEffect(() => {
    let a = true
    void pullTeam(teamScope).then(t => { if (t && a) setBankTpl(t.bankTemplate) })
    return () => { a = false }
  }, [currentOrg?.id, user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [favFolders, setFavFolders] = useState<Set<string>>(new Set()) // dossiers épinglés ★ (partagés)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Ouverture depuis un autre outil : { tab: 'video' | 'image' | 'audio' } (ancien format) → banque
  // unique avec le filtre de type correspondant.
  const openArg = useRef(takeOpenArg<{ tab?: string; folder?: string }>('bank'))
  const [tab, setTab] = useState<TabKey>(() => { const t = openArg.current?.tab; return t === 'caption' || t === 'pool' ? t : 'media' })
  const [kindF, setKindFState] = useState<KindFilter>(() => {
    const t = openArg.current?.tab
    if (openArg.current?.folder && !t) return 'all' // ouvert sur un dossier (ex. Téléchargeur Insta) : tous les types visibles
    if (t === 'video' || t === 'image' || t === 'audio') return t
    try { const v = localStorage.getItem('sf-bank-kind'); return v === 'video' || v === 'image' || v === 'audio' ? v : 'all' } catch { return 'all' }
  })
  const setKindF = (k: KindFilter) => { setKindFState(k); try { localStorage.setItem('sf-bank-kind', k) } catch { /* ignore */ } }
  const [captions, setCaptions] = useState<Caption[]>([])
  const [capOpen, setCapOpen] = useState(false)
  const [capTitle, setCapTitle] = useState('')
  const [capContent, setCapContent] = useState('')
  const [savingCap, setSavingCap] = useState(false)
  const [folder, setFolder] = useState<string>(() => openArg.current?.folder || 'Tous') // ouvert sur un dossier depuis un outil (ex. Téléchargeur Insta)
  // Site partenaire relié (Réglages › Intégrations) : sa banque + envoi de mes médias chez lui.
  const [partner, setPartner] = useState<Partner | null>(null)
  const [partnerOpen, setPartnerOpen] = useState(false)
  const [sendIds, setSendIds] = useState<string[] | null>(null)
  useEffect(() => { getPartner(currentOrg?.id ?? null).then(setPartner).catch(() => setPartner(null)) }, [currentOrg?.id])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortKey>('recent')
  const [sel, setSel] = useState<Set<string>>(new Set())

  // ── Chargement (requête IDENTIQUE à electron Bank.tsx : select * scoping org/user) ──
  // Paginé (au-delà de 1000 lignes Supabase coupait en silence → des médias « disparaissaient »),
  // et seule la DERNIÈRE requête compte (changement d'espace perso / organisation en cours).
  const loadSeq = useRef(0)
  // Squelette SEULEMENT au premier chargement d'un espace : après une action (suppression,
  // déplacement, import, Actualiser) la grille reste affichée, sans saut ni rechargement.
  const loadedFor = useRef<string | null>(null)
  const load = useCallback(async () => {
    if (org.loading) return
    const seq = ++loadSeq.current
    const scopeKey = currentOrg?.id ?? `u:${user.id}`
    if (loadedFor.current !== scopeKey) setLoading(true)
    setError(null)
    const make = () => {
      const q = supabase.from('content_bank').select('*').order('created_at', { ascending: false }).order('id')
      return currentOrg ? q.eq('org_id', currentOrg.id) : q.eq('user_id', user.id).is('org_id', null)
    }
    const { data, error: err } = await fetchAllRows<ContentItem>(make)
    if (seq !== loadSeq.current) return
    if (err) { setError('Erreur lors du chargement de la banque.'); setLoading(false); return }
    const rows = data
    setFolderNames(rows.filter(isSentinel).map(r => r.folder ?? r.title).filter((f): f is string => Boolean(f)))
    setFavFolders(new Set(rows.filter(r => isSentinel(r) && isFav(r) && r.folder).map(r => normPath(r.folder as string))))
    {
      const lp = rows.filter(r => isSentinel(r) && r.folder && r.thumbnail_path).map(r => [normPath(r.folder as string), r.thumbnail_path as string] as const)
      if (lp.length) void supabase.storage.from('content').createSignedUrls(lp.map(x => x[1]), 6 * 3600).then(({ data }) => {
        const byPath = new Map((data ?? []).filter(d => d.path && d.signedUrl).map(d => [d.path as string, d.signedUrl as string]))
        setFolderLogos(Object.fromEntries(lp.filter(x => byPath.has(x[1])).map(x => [x[0], byPath.get(x[1])!])))
      })
      else setFolderLogos({})
    }
    setOtherBanks(new Set(rows.filter(r => isSentinel(r) && (r.tags ?? []).includes(OTHER_TAG) && r.folder).map(r => normPath(r.folder as string))))
    setModelMkts(Object.fromEntries(rows.filter(r => isSentinel(r) && (r.tags ?? []).includes(MODEL_TAG) && r.folder).map(r => [normPath(r.folder as string), marketsOfTags(r.tags)])))
    setModels([...new Set(rows.filter(r => isSentinel(r) && (r.tags ?? []).includes(MODEL_TAG) && r.folder).map(r => normPath(r.folder as string)))].sort((a, b) => a === COMMON_SPACE ? 1 : b === COMMON_SPACE ? -1 : a.localeCompare(b, 'fr', { sensitivity: 'base' })))
    // Médias en corbeille (deleted_at) exclus de la banque, listés à part (restaurable 7 j).
    setItems(rows.filter(r => !isSentinel(r) && !r.deleted_at))
    // médias « fantômes » (ligne sans fichier dans le stockage : supprimés, ou restaurés depuis une sauvegarde sans leur
    // fichier) → retirés de la grille et mis à la corbeille, vérifiés en fond
    void dropBroken(rows.filter(r => !isSentinel(r) && !r.deleted_at), n => toast(`${n} média(s) fantôme(s) (fichier absent du stockage) retiré(s) de la Banque → corbeille.`, 'info'))
      .then(ok => { if (seq !== loadSeq.current) return; const keep = new Set(ok.map(r => r.id)); setItems(list => list.filter(x => keep.has(x.id) || !x.storage_path)) }, () => undefined)
    setTrash(rows.filter(r => !isSentinel(r) && !!r.deleted_at).sort((a, b) => (b.deleted_at ?? '').localeCompare(a.deleted_at ?? '')))
    loadedFor.current = scopeKey
    setLoading(false)
  }, [currentOrg?.id, user.id, org.loading])

  useEffect(() => { load() }, [load])
  useEffect(() => { setSel(new Set()) }, [tab, folder, kindF])

  // Favori (étoile) : tag « fav » sur le média, enregistré tout de suite (optimiste).
  async function toggleFav(i: ContentItem) {
    const tags = withFav(i.tags, !isFav(i))
    setItems(list => list.map(x => x.id === i.id ? { ...x, tags } : x))
    const { error: e } = await supabase.from('content_bank').update({ tags }).eq('id', i.id)
    if (e) { setItems(list => list.map(x => x.id === i.id ? { ...x, tags: i.tags } : x)); toast(`Favori non enregistré : ${e.message}`, 'bad') }
  }

  // ── Légendes (caption_bank) ──────────────────────────────────────────────────
  const [poolCount, setPoolCount] = useState(0)
  const loadCaptions = useCallback(async () => {
    const q = currentOrg
      ? supabase.from('caption_bank').select('id,title,content,used_count,created_at').eq('org_id', currentOrg.id)
      : supabase.from('caption_bank').select('id,title,content,used_count,created_at').eq('user_id', user.id).is('org_id', null)
    const { data } = await q.order('created_at', { ascending: false })
    const all = (data ?? []) as Caption[]
    setCaptions(all.filter(c => !(c.title ?? '').startsWith(POOL_PREFIX)))   // les pools ont leur onglet
    setPoolCount(all.length - all.filter(c => !(c.title ?? '').startsWith(POOL_PREFIX)).length)
  }, [currentOrg?.id, user.id])
  useEffect(() => { loadCaptions() }, [loadCaptions])

  async function addCaption() {
    if (!capContent.trim()) return
    setSavingCap(true)
    const { error: err } = await supabase.from('caption_bank').insert({
      user_id: user.id, org_id: currentOrg?.id ?? null,
      title: capTitle.trim() || capContent.trim().slice(0, 40), content: capContent.trim(), used_count: 0,
    })
    setSavingCap(false)
    if (!err) { setCapOpen(false); setCapTitle(''); setCapContent(''); loadCaptions() }
  }
  async function deleteCaption(id: string) {
    await supabase.from('caption_bank').delete().eq('id', id)
    setCaptions(c => c.filter(x => x.id !== id))
  }

  // ── Signatures : bucket privé. On signe les thumbnail_path ET les storage_path
  //    (média source) — mais PAR LOTS de 100 (createSignedUrls échoue si on lui passe
  //    des centaines de chemins d'un coup → c'était la régression des vignettes). On
  //    fusionne les résultats au fur et à mesure. ─────────────────────────────────────
  // URLs valables 6 h et RE-signées toutes les 5 h (avant : 1 h jamais renouvelée → vignettes
  // et lecture vides si l'app restait ouverte). Lot en échec → nouvel essai. Les chemins que
  // le stockage ne connaît pas sont notés « introuvables » (fichier réellement disparu).
  // Liens PARTAGÉS et gardés 6 h (lib/signedUrls) : un fichier déjà signé garde son lien → le
  // navigateur réutilise son cache, rien ne se recharge après une action. Seules les vignettes
  // AFFICHÉES (onglet et dossier ouverts, au fil du défilement) sont signées — voir plus bas.
  const [missing, setMissing] = useState<Set<string>>(new Set())
  const [signTick, setSignTick] = useState(0)
  useEffect(() => { const id = setInterval(() => setSignTick(t => t + 1), 30 * 60_000); return () => clearInterval(id) }, [])

  // Lien qui n'a pas chargé (expiré, coupure) : oublié puis re-signé → la tuile réessaie.
  async function refreshLinks(i: ContentItem) {
    const paths = [i.thumbnail_path, i.storage_path].filter((p): p is string => !!p)
    paths.forEach(forgetSigned)
    await signPaths(paths, fresh => setThumbs(prev => ({ ...prev, ...fresh })))
  }

  function thumbFor(i: ContentItem): string | null {
    if (i.thumbnail_url) return i.thumbnail_url
    if (i.thumbnail_path && thumbs[i.thumbnail_path]) return thumbs[i.thumbnail_path]
    return null
  }
  // URL signée du média source (pour afficher la vidéo/image quand pas de miniature).
  function mediaFor(i: ContentItem): string | null {
    if (i.storage_path && thumbs[i.storage_path]) return thumbs[i.storage_path]
    return i.file_url && /^https?:/i.test(i.file_url) ? i.file_url : null
  }
  // Média VIDE : fichier absent du stockage, ou ancien chemin local (C:\…) jamais migré.
  const isBroken = (i: ContentItem) => (!!i.storage_path && missing.has(i.storage_path)) || (!i.storage_path && !(i.file_url && /^https?:/i.test(i.file_url)))
  const broken = useMemo(() => items.filter(isBroken), [items, missing])
  async function cleanBroken() {
    if (!broken.length) return
    if (!await confirmDialog({ title: `Retirer ${broken.length} fichier(s) vide(s) ?`, text: 'Leur fichier n’existe plus (envoi interrompu ou supprimé). On retire juste ces lignes vides de ta banque.', confirmLabel: 'Nettoyer' })) return
    const ids = broken.map(b => b.id)
    let removed = 0
    for (let k = 0; k < ids.length; k += 200) {
      const part = ids.slice(k, k + 200)
      const r = await scopeQ(supabase.from('content_bank').delete().in('id', part).select('id'))
      if (!r.error) removed += (r.data?.length ?? 0)
      else { const rpc = await supabase.rpc('delete_bank_items', { p_ids: part }); if (!rpc.error) removed += part.length }
    }
    toast(removed ? `${removed} fichier(s) vide(s) retiré(s).` : 'Impossible de retirer ces fichiers (droits insuffisants).', removed ? 'ok' : 'bad')
    load()
  }

  // Périmètre affiché : banque principale = tout SAUF les dossiers des modèles ; banque modèles = la modèle choisie,
  // sinon les modèles du marché choisi, sinon toutes les modèles.
  const spaceOn = bankMode === 'models' && space !== 'all' && models.includes(space)
  const modelRoots = useMemo(() => models.filter(m => m !== COMMON_SPACE), [models])
  // onglet Modèles : UNE modèle à la fois (chaque modèle = sa propre banque), jamais un mélange
  const roots = useMemo(() => spaceOn ? [space] : [], [spaceOn, space])
  useEffect(() => {
    if (bankMode !== 'models' || spaceOn || !modelRoots.length) return
    let last: string | null = null
    try { last = localStorage.getItem('sf-bank-model') } catch { /* noop */ }
    setSpace(last && modelRoots.includes(last) ? last : modelRoots[0]); setFolder('Tous')
  }, [bankMode, spaceOn, modelRoots])
  const inScope = useCallback((path: string | null | undefined) => bankMode === 'main'
    ? !modelRoots.some(m => isWithin(path, m))
    : roots.some(r => isWithin(path, r)), [bankMode, modelRoots, roots])
  const setBankMode = (m: 'main' | 'models') => { setBankModeState(m); setSpace('all'); setMktF('all'); setFolder('Tous'); try { localStorage.setItem('sf-bank-mode', m) } catch { /* noop */ } }
  const mainCount = useMemo(() => items.filter(i => !modelRoots.some(m => isWithin(i.folder, m))).length, [items, modelRoots])

  // Compteurs par type (réels) — même périmètre que la grille.
  const counts = useMemo(() => {
    const c = { video: 0, image: 0, audio: 0 }
    items.forEach(i => { if (inScope(i.folder)) c[inferType(i)]++ })
    return c
  }, [items, inScope])

  // Items du filtre de type actif (banque unique : vidéos, images et sons ensemble).
  const typed = useMemo(() => {
    if (tab !== 'media') return []
    const inSpace = items.filter(i => inScope(i.folder))
    return kindF === 'all' ? inSpace : inSpace.filter(i => inferType(i) === kindF)
  }, [items, tab, kindF, inScope])
  const spaceFolderNames = useMemo(() => folderNames.filter(n => inScope(n)), [folderNames, inScope])

  // Tri des dossiers (nom, plus remplis, plus récents) — mémorisé dans ce navigateur.
  const [folderSort, setFolderSortState] = useState<'name' | 'count' | 'recent'>(() => { try { return (localStorage.getItem('sf-bank-fsort') as 'name' | 'count' | 'recent') || 'name' } catch { return 'name' } })
  const setFolderSort = (v: 'name' | 'count' | 'recent') => { setFolderSortState(v); try { localStorage.setItem('sf-bank-fsort', v) } catch { /* ignore */ } }
  // Dossiers en ARBORESCENCE (chemins « Parent/Enfant », + dossiers vides sentinelles) ;
  // le compte d'un dossier inclut ses sous-dossiers (ouvrir « Genjutsu » montre tout Genjutsu).
  const folders = useMemo(() => {
    const countIn = (f: string) => typed.filter(i => isWithin(i.folder, f)).length
    const lastIn = (f: string) => typed.reduce((m, i) => isWithin(i.folder, f) && i.created_at > m ? i.created_at : m, '')
    const cmp = folderSort === 'count' ? (a: string, b: string) => countIn(b) - countIn(a)
      : folderSort === 'recent' ? (a: string, b: string) => lastIn(b).localeCompare(lastIn(a)) : undefined
    const tree = folderTree([...typed.map(i => i.folder), ...spaceFolderNames], cmp)
    return [
      { n: 'Tous', label: spaceOn ? `Tout ${space}` : 'Tous', c: typed.length, special: false, depth: 0, hasChildren: false },
      ...tree.map(t => ({ n: t.path, label: t.name, c: countIn(t.path), special: false, depth: t.depth, hasChildren: t.hasChildren })),
      { n: 'Jamais publiées', label: 'Jamais publiées', c: typed.filter(i => (i.used_count ?? 0) === 0).length, special: true, depth: 0, hasChildren: false },
      ...(bankMode === 'main' ? [{ n: 'Sans dossier', label: 'Sans dossier', c: typed.filter(i => !i.folder).length, special: true, depth: 0, hasChildren: false }] : []),
      { n: 'Publiés', label: 'Publiés', c: typed.filter(i => (i.used_count ?? 0) > 0).length, special: true, depth: 0, hasChildren: false },
      { n: '★ Favoris', label: 'Favoris', c: typed.filter(isFav).length, special: true, depth: 0, hasChildren: false },
    ]
  }, [typed, spaceFolderNames, folderSort, space, spaceOn, mktF, bankMode])
  // Dossiers repliés (mémorisés dans ce navigateur) : leurs sous-dossiers sont masqués.
  const [collapsed, setCollapsed] = useState<Set<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem('sf-bank-collapsed') || '[]') as string[]) } catch { return new Set() } })
  const toggleCollapsed = (p: string) => setCollapsed(c => {
    const n = new Set(c); if (n.has(p)) n.delete(p); else n.add(p)
    try { localStorage.setItem('sf-bank-collapsed', JSON.stringify([...n])) } catch { /* ignore */ }
    return n
  })
  const visibleFolders = useMemo(() => folders.filter(f => {
    for (let par = parentOf(f.n); par; par = parentOf(par)) if (collapsed.has(par)) return false
    return true
  }), [folders, collapsed])

  // ── Import RÉEL (upload → bucket content → insert content_bank) ──────────────
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const scopeFolder = currentOrg ? `orgs/${currentOrg.id}` : `users/${user.id}`
  const { usage, reload: reloadUsage } = useBankUsage(currentOrg?.id ?? null)

  // Un fichier → bucket content + miniature/durée + ligne content_bank. Renvoie l'erreur, ou null.
  async function uploadOne(file0: File, dest: string | null): Promise<string | null> {
    // HEIC (iPhone) → JPEG automatiquement
    let file = file0
    if (isHeic(file0)) { try { file = await heicToJpeg(file0) } catch { return 'photo HEIC illisible (conversion en JPG impossible)' } }
    const fk = kindOfFile(file) ?? 'video'
    let ext = extOfPath(file.name)
    if (!ext) ext = fk === 'image' ? 'jpg' : fk === 'audio' ? 'mp3' : 'mp4'
    const id = crypto.randomUUID()
    const storagePath = `videos/${scopeFolder}/${id}.${ext}`
    const up = await supabase.storage.from('content').upload(storagePath, file, { contentType: file.type || AUDIO_MIME[ext] || undefined, upsert: false })
    if (up.error) return /row-level security|policy/i.test(up.error.message) ? 'espace plein ou accès refusé' : up.error.message
    // Miniature + durée générées tout de suite (avant : aucune miniature → vignettes vides).
    let thumbPath: string | null = null, duration: number | null = null
    if (fk === 'audio') duration = await audioDuration(file)
    if (fk === 'video') {
      const th = await videoThumb(file)
      if (th) {
        duration = th.duration || null
        const tp = `videos/${scopeFolder}/${id}_thumb.jpg`
        const tu = await supabase.storage.from('content').upload(tp, th.blob, { contentType: 'image/jpeg', upsert: false })
        if (!tu.error) thumbPath = tp
      }
    }
    const ins = await supabase.from('content_bank').insert({
      user_id: user.id, org_id: currentOrg?.id ?? null,
      title: await niceBase({ orgId: currentOrg?.id ?? null, userId: user.id }, file.name.replace(/\.[a-z0-9]+$/i, ''), dest), storage_path: storagePath, thumbnail_path: thumbPath,
      file_url: null, folder: dest, duration, tags: [], notes: null, used_count: 0,
    })
    if (ins.error) {   // ligne refusée → on ne laisse pas un fichier orphelin dans le stockage
      await supabase.storage.from('content').remove([storagePath, ...(thumbPath ? [thumbPath] : [])]).catch(() => {})
      return ins.error.message
    }
    return null
  }

  // Dossier ZIP : ses vidéos/images sont importées directement, rangées dans le dossier de la
  // banque qui porte le nom de LEUR dossier dans le ZIP (sinon le nom du ZIP). Le ZIP est lu
  // morceau par morceau (lib/zipReader) : un seul fichier extrait en mémoire à la fois.
  const ZIP_MEDIA: Record<string, string> = {
    mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo', '3gp': 'video/3gpp',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', gif: 'image/gif', bmp: 'image/bmp',
    ...AUDIO_MIME,
  }
  const isZip = (f: File) => /\.zip$/i.test(f.name) || /zip/i.test(f.type)
  type ImportJob = { name: string; size: number; folder: string | null; get: () => Promise<File> }

  async function importFiles(files: FileList | File[]) {
    const list = Array.from(files)
    if (list.length === 0) return
    // aucun vrai dossier ouvert mais une modèle choisie → dans la modèle (jamais « Sans dossier » par erreur)
    const here = !SPECIAL_F.has(folder) ? folder : spaceOn ? space : null
    const jobs: ImportJob[] = []
    const fails: string[] = []
    const zips: string[] = []
    const zipFolders = new Set<string>()
    for (const f of list) {
      if (!isZip(f)) { jobs.push({ name: f.name, size: f.size, folder: here, get: async () => f }); continue }
      setUploading(`Lecture de « ${f.name} »…`)
      try {
        const base = f.name.replace(/\.zip$/i, '').trim() || 'ZIP'
        let found = 0
        for (const e of await readZip(f)) {
          const parts = e.path.split('/')
          if (e.dir || parts.includes('__MACOSX') || e.name.startsWith('.')) continue   // ._x, .DS_Store
          const type = ZIP_MEDIA[(e.name.split('.').pop() ?? '').toLowerCase()]
          if (!type) continue
          if (e.encrypted) { fails.push(`${e.name} : protégé par mot de passe`); continue }
          let dest = (parts.length > 1 ? parts[parts.length - 2] : base).trim() || base
          if (SPECIAL_F.has(dest)) dest += ' (ZIP)'
          zipFolders.add(dest)
          jobs.push({ name: e.name, size: e.size, folder: dest, get: async () => new File([await e.file()], e.name, { type }) })
          found++
        }
        if (found) zips.push(f.name)
        else fails.push(`${f.name} : aucune vidéo, image ni son dedans`)
      } catch (err) { fails.push(`${f.name} : ${err instanceof Error ? err.message : 'ZIP illisible'}`) }
    }
    if (!jobs.length) {
      setUploading(null)
      if (fails.length) toast(`Rien à importer. ${fails.slice(0, 3).join(' · ')}`, 'bad', 9000)
      return
    }
    // Limite d'espace de l'abonnement (le stockage la vérifie aussi côté serveur) : tailles
    // réelles, y compris celles lues dans le sommaire des ZIP (rien n'est encore extrait).
    const u = await reloadUsage()
    const over = quotaIssue(u, jobs.reduce((s, j) => s + j.size, 0))
    if (over) { setUploading(null); toast(over, 'bad', 9000); return }
    let done = 0, ok = 0
    for (const j of jobs) {
      setUploading(`${j.name} (${++done}/${jobs.length})`)
      try {
        const err = await uploadOne(await j.get(), j.folder)
        if (err) fails.push(`${j.name} : ${err}`); else ok++
      } catch (e) { fails.push(`${j.name} : ${e instanceof Error ? e.message : 'erreur'}`) }
    }
    setUploading(null)
    const failTxt = `${fails.slice(0, 3).join(' · ')}${fails.length > 3 ? '…' : ''}`
    if (zips.length) {
      if (fails.length) toast(`${ok}/${jobs.length} importé(s) depuis ${zips.join(', ')}. Échec : ${failTxt}`, ok ? 'info' : 'bad', 9000)
      else toast(`${ok} fichier(s) importé(s) depuis ${zips.join(', ')}.`, 'ok')
      if (ok && zipFolders.size === 1) setFolder([...zipFolders][0])   // on montre le dossier créé
    } else if (fails.length) toast(`${ok}/${jobs.length} importé(s). Échec : ${failTxt}`, ok ? 'info' : 'bad', 9000)
    else toast(`${ok} fichier(s) importé(s).`, 'ok')
    void reloadUsage()
    load()
  }

  // Glisser-déposer de fichiers depuis le PC → import direct dans la banque.
  const [dragFiles, setDragFiles] = useState(false)

  // ── Suppression (média unitaire ou sélection) + nettoyage du storage ─────────
  const [confirmDel, setConfirmDel] = useState<string[] | null>(null)
  const [deleting, setDeleting] = useState(false)
  // ── Téléchargements ──────────────────────────────────────────────────────────
  // 1 média → fichier direct ; plusieurs → au choix un ZIP ou des fichiers séparés dans un dossier.
  // Noms au format iPhone : vidéos IMG_XXXX.MOV, images IMG_XXXX.JPG (voir fileNameFor).
  // Liens DÉDIÉS (jeton neuf, comme avant le 17 oct.) et fetch sans cache : un téléchargement ne
  // dépend jamais du lien partagé avec la lecture des vidéos ni de ce que le lecteur a chargé.
  async function downloadUrls(targets: ContentItem[]): Promise<Map<string, string>> {
    const out = new Map<string, string>()
    const paths = [...new Set(targets.map(t => t.storage_path).filter((p): p is string => !!p))]
    for (let i = 0; i < paths.length; i += 100) {
      const { data } = await supabase.storage.from('content').createSignedUrls(paths.slice(i, i + 100), 6 * 3600)
      for (const d of data ?? []) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl)
    }
    return out
  }
  const urlOf = (urls: Map<string, string>, it: ContentItem) => (it.storage_path && urls.get(it.storage_path)) || it.file_url || null
  const whyFailed = (e: unknown) => e instanceof TypeError ? 'connexion interrompue' : e instanceof Error ? e.message : String(e)
  // Nom de fichier au format iPhone : IMG_4821.MOV, IMG_4822.JPG… (numéros qui se suivent, départ au
  // hasard, comme une pellicule). Vidéos → .MOV, images → leur extension (JPG/PNG), sons → leur titre.
  // `taken` = un téléchargement : la numérotation continue d'un fichier à l'autre, sans doublon.
  const rollOf = new WeakMap<Set<string>, number>()
  function fileNameFor(it: ContentItem, taken: Set<string>): string {
    const k = inferType(it)
    const realExt = extOfPath(it.storage_path ?? it.file_url ?? '') || (k === 'image' ? 'jpg' : k === 'audio' ? 'mp3' : 'mp4')
    if (k === 'audio') {
      const base = (it.title || 'son').replace(/[^\w.-]+/g, '_')
      let name = `${base}.${realExt}`; let n = 2
      while (taken.has(name)) name = `${base}_${n++}.${realExt}`
      taken.add(name); return name
    }
    const ext = (k === 'video' ? 'mov' : realExt === 'jpeg' || realExt === 'heic' || realExt === 'heif' ? 'jpg' : realExt).toUpperCase()
    let no = rollOf.get(taken) ?? (1000 + Math.floor(Math.random() * 7000))
    let name = `IMG_${String(no).padStart(4, '0')}.${ext}`
    while (taken.has(name)) { no = no >= 9999 ? 1 : no + 1; name = `IMG_${String(no).padStart(4, '0')}.${ext}` }
    rollOf.set(taken, no >= 9999 ? 1 : no + 1)
    taken.add(name); return name
  }

  // Un téléchargement en cours : bouton « Annuler » + avancement en OCTETS et vitesse (Mo/s),
  // mis à jour en continu (avant : le compteur ne bougeait qu'à la fin de chaque fichier).
  const dlAbort = useRef<AbortController | null>(null)
  const [dlBusy, setDlBusy] = useState(false)
  type DlSession = { signal: AbortSignal; count: (b: ReadableStream<Uint8Array>) => ReadableStream<Uint8Array>; end: () => void; bytes: () => number; setPar: (n: number) => void }
  function dlSession(render: (received: string, speed: string, par: number) => string): DlSession {
    const ac = new AbortController(); dlAbort.current = ac; setDlBusy(true)
    let bytes = 0, par = 0
    const samples: [number, number][] = [[Date.now(), 0]]
    const show = () => {
      const now = Date.now(); samples.push([now, bytes])
      while (samples.length > 2 && now - samples[1][0] >= 3000) samples.shift()
      const [t0, b0] = samples[0]
      const rate = now > t0 ? (bytes - b0) / ((now - t0) / 1000) : 0
      setNotice(render(fmtBytes(bytes), `${fmtBytes(rate)}/s`, par))
    }
    show()
    const tick = setInterval(show, 500)
    return {
      signal: ac.signal,
      /** Compte les octets qui passent dans un flux. */
      count: body => body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(c, ctl) { bytes += c.byteLength; ctl.enqueue(c) } }), { signal: ac.signal }),
      end: () => { clearInterval(tick); if (dlAbort.current === ac) dlAbort.current = null; setDlBusy(false) },
      bytes: () => bytes,
      setPar: n => { par = n },
    }
  }

  // Deux routes vers le stockage : l'hôte habituel (passerelle API) et l'hôte DIRECT de Supabase
  // (…storage.supabase.co, recommandé pour les gros fichiers) → deux connexions au lieu d'une.
  // Même lien signé, même service. Si l'hôte direct échoue, on bascule sur l'habituel pour la suite.
  const directOf = (url: string) => /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\//.test(url) ? url.replace(/^https:\/\/([a-z0-9]+)\.supabase\.co\//, 'https://$1.storage.supabase.co/') : null
  async function fetchMedia(url: string, i: number, signal: AbortSignal, route: { direct: boolean }): Promise<Response> {
    const direct = directOf(url)
    if (direct && route.direct && i % 2 === 0) {
      try {
        const r = await fetch(direct, { cache: 'no-store', signal })
        if (r.ok && r.body) return r
        route.direct = false
      } catch (e) { if (signal.aborted) throw e; route.direct = false }
    }
    const r = await fetch(url, { cache: 'no-store', signal })
    if (!r.ok || !r.body) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status })
    return r
  }

  // Un fichier, RÉSISTANT aux gros lots : jusqu'à 4 essais (le stockage refuse parfois une partie des
  // requêtes quand on en lance des centaines : 429 / 5xx / coupure), et une connexion qui ne reçoit
  // plus rien pendant 45 s est coupée puis relancée (avant : elle restait bloquée pour toujours et
  // le téléchargement ne finissait jamais). `consume` lit le flux (blob ou écriture sur disque).
  const STALL_MS = 45_000
  async function grab<T>(url: string, i: number, s: DlSession, route: { direct: boolean }, consume: (body: ReadableStream<Uint8Array>) => Promise<T>): Promise<T> {
    let last: unknown = null
    for (let k = 0; k < 4; k++) {
      if (s.signal.aborted) throw new DOMException('Annulé', 'AbortError')
      if (k) await new Promise(r => setTimeout(r, 1500 * k + Math.random() * 1000))
      const ac = new AbortController(), stop = () => ac.abort()
      s.signal.addEventListener('abort', stop)
      let stalled = false, timer = setTimeout(() => { stalled = true; ac.abort() }, STALL_MS)
      const kick = () => { clearTimeout(timer); timer = setTimeout(() => { stalled = true; ac.abort() }, STALL_MS) }
      try {
        const resp = await fetchMedia(url, i, ac.signal, route)
        kick()
        const body = s.count(resp.body!).pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(c, ctl) { kick(); ctl.enqueue(c) } }), { signal: ac.signal })
        return await consume(body)
      } catch (e) {
        if (s.signal.aborted) throw e
        last = stalled ? new Error('connexion bloquée (plus rien reçu pendant 45 s)') : e
        const st = (e as { status?: number }).status
        if (st && st < 500 && st !== 408 && st !== 429) break   // lien expiré / fichier absent : inutile de réessayer
      } finally { clearTimeout(timer); s.signal.removeEventListener('abort', stop) }
    }
    throw last
  }

  // Parallélisme qui s'ajuste tout seul : 6 au départ ; toutes les 4 s, +4 (jusqu'à 16) tant que
  // la vitesse totale progresse d'au moins 15 % ; on s'arrête dès que ça ne gagne plus.
  function autoLimit(s: DlSession, onGrow: () => void) {
    let limit = 6, last = 0, lastB = s.bytes(), lastT = Date.now(), growing = true
    s.setPar(limit)
    const t = setInterval(() => {
      const now = Date.now(), b = s.bytes(), rate = (b - lastB) / Math.max(0.001, (now - lastT) / 1000)
      lastB = b; lastT = now
      if (!growing || s.signal.aborted) return
      if (limit < 16 && (last === 0 || rate > last * 1.15)) { last = rate; limit = Math.min(16, limit + 4); s.setPar(limit); onGrow() }
      else growing = false
    }, 4000)
    const stop = () => clearInterval(t)
    s.signal.addEventListener('abort', stop)
    return { get: () => limit, stop }
  }

  // Récupère les fichiers EN PARALLÈLE (parallélisme adaptatif, 2 routes), chacun lu EN ENTIER dès
  // qu'il arrive (jamais de réponse laissée ouverte sans être lue : en HTTP/2 elle bloquerait la
  // connexion partagée), et les rend dans l'ordre d'arrivée. Pas plus de fichiers gardés que de
  // téléchargements en cours (Chrome les met sur disque s'ils sont gros).
  async function* fetchAll(targets: ContentItem[], urls: Map<string, string>, s: DlSession, onFail: (it: ContentItem, e: unknown) => void): AsyncGenerator<{ it: ContentItem; blob: Blob }> {
    const ready: { it: ContentItem; blob: Blob }[] = []
    const route = { direct: true }
    let next = 0, active = 0, finished = 0
    let wake: (() => void) | null = null
    const ping = () => { const w = wake; wake = null; w?.() }
    s.signal.addEventListener('abort', ping)
    const start = () => {
      while (!s.signal.aborted && active < lim.get() && next < targets.length && ready.length + active < lim.get()) {
        const i = next++, it = targets[i]; active++
        void (async () => {
          try {
            const url = urlOf(urls, it); if (!url) throw new Error('lien introuvable')
            ready.push({ it, blob: await grab(url, i, s, route, body => new Response(body).blob()) })
          } catch (e) { if (!s.signal.aborted) onFail(it, e) }
          active--; finished++; ping()
        })()
      }
    }
    const lim = autoLimit(s, () => { start(); ping() })
    try {
      start()
      while (!s.signal.aborted && (finished < targets.length || ready.length)) {
        if (ready.length) { const x = ready.shift()!; start(); yield x; continue }
        await new Promise<void>(r => { if (ready.length || finished >= targets.length || s.signal.aborted) r(); else wake = r })
        start()
      }
    } finally { lim.stop() }
  }

  async function downloadMedia(ids: string[]) {
    if (ids.length === 0) return
    if (dlAbort.current) { setNotice('Un téléchargement est déjà en cours — attends la fin ou annule-le.'); return }
    const targets = ids.map(id => items.find(x => x.id === id)).filter((x): x is ContentItem => !!x)
    if (targets.length === 0) return

    // Un seul média → téléchargement direct.
    if (targets.length === 1) {
      const it = targets[0]
      try {
        const url = urlOf(await downloadUrls([it]), it); if (!url) throw new Error('lien introuvable')
        const resp = await fetch(url, { cache: 'no-store' })
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
        const a = document.createElement('a')
        a.href = URL.createObjectURL(await resp.blob())
        a.download = fileNameFor(it, new Set())
        document.body.appendChild(a); a.click(); a.remove()
        setTimeout(() => URL.revokeObjectURL(a.href), 10000)
      } catch (e) { setNotice(`Échec du téléchargement : ${whyFailed(e)}`) }
      return
    }

    // Plusieurs médias → au choix : un ZIP, ou chaque fichier directement dans un dossier du PC.
    setDlChoice(targets)
  }
  const [dlChoice, setDlChoice] = useState<ContentItem[] | null>(null)
  const canPickDir = typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  const lastDlMode = (): 'folder' | 'zip' => { try { return localStorage.getItem('sf-dl-mode') === 'zip' ? 'zip' : 'folder' } catch { return 'folder' } }
  function chooseDl(mode: 'folder' | 'zip') {
    const targets = dlChoice; setDlChoice(null)
    if (!targets) return
    try { localStorage.setItem('sf-dl-mode', mode) } catch { /* ignore */ }
    // Sans choix de dossier (Brave, Firefox, Safari), le navigateur bloque une rafale de fichiers
    // séparés au-delà de quelques-uns : au-delà de 10, on passe automatiquement en ZIP.
    if (mode === 'folder' && !canPickDir && targets.length > 10) {
      setNotice(`${targets.length} fichiers : ton navigateur bloque autant de téléchargements séparés, ils partent dans un ZIP.`)
      void downloadZipOf(targets); return
    }
    void (mode === 'zip' ? downloadZipOf(targets) : canPickDir ? downloadToFolder(targets) : downloadSeparate(targets))
  }

  // Dans un dossier choisi (Chrome, Edge, app PC) : chaque fichier est écrit sur le disque au fil
  // du téléchargement (fetch → pipeTo), rien n'est gardé en mémoire ; parallélisme adaptatif. Un fichier du
  // même nom déjà présent n'est JAMAIS écrasé (_2, _3…) ; un fichier inachevé est supprimé.
  async function downloadToFolder(targets: ContentItem[]) {
    const pick = (window as unknown as { showDirectoryPicker: (o: unknown) => Promise<DirHandle> }).showDirectoryPicker
    let dir: DirHandle
    try { dir = await pick({ id: 'sf-downloads', mode: 'readwrite', startIn: 'downloads' }) }
    catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setNotice(`Impossible d’ouvrir ce dossier : ${whyFailed(e)}`)
      return
    }
    let next = 0, done = 0, ok = 0
    const failed: string[] = []
    let why: string | null = null
    const s = dlSession((received, speed, par) => `Dossier « ${dir.name} » : ${done}/${targets.length} · ${received} reçus · ${speed} · ${par} en parallèle (chaque fichier apparaît quand il est terminé)`)
    try {
      const taken = new Set<string>()
      const exists = async (n: string) => { try { await dir.getFileHandle(n); return true } catch { return false } }
      // Noms réservés d'abord, un par un (pas de doublon entre téléchargements parallèles).
      const names: string[] = []
      for (const it of targets) {
        let name = fileNameFor(it, taken)
        if (await exists(name)) {
          const dot = name.lastIndexOf('.'), base = name.slice(0, dot), ext = name.slice(dot)
          let n = 2
          while (taken.has(`${base}_${n}${ext}`) || await exists(`${base}_${n}${ext}`)) n++
          name = `${base}_${n}${ext}`; taken.add(name)
        }
        names.push(name)
      }
      const urls = await downloadUrls(targets)
      const route = { direct: true }
      const one = async (i: number) => {
        const it = targets[i], name = names[i]
        let created = false
        try {
          const url = urlOf(urls, it); if (!url) throw new Error('lien introuvable')
          const fh = await dir.getFileHandle(name, { create: true }); created = true
          // chaque essai réécrit le fichier depuis le début (createWritable repart d'un fichier vide)
          await grab(url, i, s, route, async body => { await body.pipeTo(await fh.createWritable(), { signal: s.signal }) })
          ok++
        } catch (e) {
          if (!s.signal.aborted) { failed.push(it.title || name); why ??= whyFailed(e) }
          if (created) await dir.removeEntry(name).catch(() => {})   // jamais de fichier à moitié écrit
        }
      }
      // Autant de téléchargements à la fois que le parallélisme adaptatif le permet.
      await new Promise<void>(resolve => {
        let running = 0, over = false
        const lim = autoLimit(s, () => pump())
        const pump = (): void => {
          while (!s.signal.aborted && running < lim.get() && next < targets.length) {
            const i = next++; running++
            void one(i).finally(() => { running--; done++; pump() })
          }
          if (!over && running === 0 && (next >= targets.length || s.signal.aborted)) { over = true; lim.stop(); resolve() }
        }
        s.signal.addEventListener('abort', () => pump())
        pump()
      })
    } finally { s.end() }
    if (s.signal.aborted) setNotice(`Téléchargement annulé — ${ok} fichier(s) déjà enregistré(s) dans « ${dir.name} ».`)
    else if (!failed.length) setNotice(`${ok} fichier(s) enregistré(s) dans « ${dir.name} ».`)
    else setNotice(`${ok} fichier(s) enregistré(s) dans « ${dir.name} » · ${failed.length} échec(s) (${why}) : ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}`)
  }

  // Navigateur sans choix de dossier (Brave, Firefox, Safari) : fichiers séparés vers
  // Téléchargements, 6 récupérés EN PARALLÈLE (avant : un par un → très lent) ; chacun part dès
  // qu'il est prêt.
  async function downloadSeparate(targets: ContentItem[]) {
    const taken = new Set<string>(); let ok = 0
    let why: string | null = null, failed = 0
    const s = dlSession((received, speed, par) => `Téléchargement : ${ok}/${targets.length} · ${received} reçus · ${speed} · ${par} en parallèle`)
    try {
      const urls = await downloadUrls(targets)
      for await (const { it, blob } of fetchAll(targets, urls, s, (_it, e) => { failed++; why ??= whyFailed(e) })) {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = fileNameFor(it, taken)
        document.body.appendChild(a); a.click(); a.remove(); ok++
        setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
      }
    } finally { s.end() }
    if (s.signal.aborted) setNotice(`Téléchargement annulé — ${ok} fichier(s) déjà envoyé(s).`)
    else if (failed) setNotice(`${ok}/${targets.length} fichier(s) envoyé(s) vers ton dossier Téléchargements · échec : ${why ?? '?'}`)
    else setNotice(`${ok} fichier(s) envoyé(s) vers ton dossier Téléchargements.`)
  }

  async function downloadZipOf(targets: ContentItem[]) {
    const zipName = `scaleflow-medias-${new Date().toISOString().slice(0, 10)}.zip`
    // Chrome/Edge : le ZIP est écrit EN FLUX dans le fichier choisi. Partout : 6 vidéos récupérées
    // en parallèle (fetchAll) et ajoutées au ZIP dans l'ordre d'arrivée.
    const picker = (window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<FSHandle> }).showSaveFilePicker
    let handle: FSHandle | null = null
    if (picker) {
      try { handle = await picker({ suggestedName: zipName, types: [{ description: 'Archive ZIP', accept: { 'application/zip': ['.zip'] } }] }) }
      catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return; handle = null }
    }
    let ok = 0, why: string | null = null
    const s = dlSession((received, speed, par) => `ZIP : ${ok}/${targets.length} · ${received} reçus · ${speed} · ${par} en parallèle`)
    try {
      const { downloadZip } = await import('client-zip')
      const urls = await downloadUrls(targets)
      const taken = new Set<string>()
      async function* gen() {
        for await (const { it, blob } of fetchAll(targets, urls, s, (_it, e) => { why ??= whyFailed(e) })) {
          ok++
          yield { name: fileNameFor(it, taken), input: blob }
        }
      }
      const zip = downloadZip(gen())
      if (handle) {
        await zip.body!.pipeTo(await handle.createWritable() as unknown as WritableStream, { signal: s.signal })
      } else {
        // Sans choix d'emplacement (Brave, Firefox, Safari) : ZIP assemblé par le navigateur
        // (gardé sur disque par lui s'il est gros), puis enregistré dans Téléchargements.
        const out = await zip.blob()
        if (!s.signal.aborted && ok) {
          const a = document.createElement('a')
          a.href = URL.createObjectURL(out); a.download = zipName
          document.body.appendChild(a); a.click(); a.remove()
          setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
        }
      }
    } catch (e) { if (!s.signal.aborted) why = whyFailed(e) }
    finally { s.end() }
    if (s.signal.aborted) setNotice('ZIP annulé.')
    else if (ok === 0) setNotice(`Aucun fichier récupéré (${why ?? 'connexion ?'}).`)
    else if (ok < targets.length) setNotice(`ZIP enregistré — ${ok}/${targets.length} fichier(s) · échec : ${why ?? '?'}`)
    else setNotice(`ZIP enregistré — ${ok} fichier(s).`)
  }

  async function deleteMedia(ids: string[]) {
    if (ids.length === 0) return
    setDeleting(true)
    const chunk = <T,>(a: T[], n: number): T[][] => { const o: T[][] = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o }

    // SOFT-DELETE : on met en CORBEILLE (deleted_at) au lieu de supprimer définitivement —
    // restaurable 7 jours, le fichier storage est conservé.
    let deleted = 0; let firstErr: string | null = null
    const nowIso = new Date().toISOString()
    for (const part of chunk(ids, 200)) {
      // Pas de filtre d'espace ici : les droits (RLS) décident déjà qui peut supprimer quoi.
      // Le filtre d'espace faisait échouer en silence les médias rangés dans l'autre espace.
      const { data, error } = await supabase.from('content_bank').update({ deleted_at: nowIso }).in('id', part).select('id')
      if (error) { if (!firstErr) firstErr = error.message } else { deleted += (data?.length ?? 0) }
    }

    setDeleting(false); setConfirmDel(null)
    if (deleted === 0) {
      toast(firstErr
        ? `Suppression impossible : ${firstErr}`
        : "Suppression impossible : ces médias appartiennent à un autre membre (seuls owner / admin peuvent les supprimer).", 'bad', 9000)
      setSel(new Set()); load(); return
    }
    // Retrait immédiat de l'écran, sans attendre le rechargement.
    setItems(cur => cur.filter(i => !ids.includes(i.id)))
    toast(deleted < ids.length
      ? `${deleted}/${ids.length} média(s) → corbeille. Les autres appartiennent à un autre membre.`
      : `${deleted} média(s) → corbeille (restaurable 7 j).`, deleted < ids.length ? 'info' : 'ok')
    setSel(new Set()); load()
  }

  // Corbeille : restaurer (deleted_at = null) ou supprimer DÉFINITIVEMENT (row + fichier).
  // Par lots de 200 (une seule requête avec des milliers d'ids dépasse la taille d'URL et échoue).
  const [trashBusy, setTrashBusy] = useState<string | null>(null)
  const chunkOf = <T,>(a: T[], n: number): T[][] => { const o: T[][] = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o }
  // dest : restaurer dans CE dossier (tout le contenu de la corbeille rangé au même endroit) ; sinon dossier d'origine
  const [trashDest, setTrashDest] = useState('')
  // Filtres de la corbeille par jour (date locale AAAA-MM-JJ) : supprimés tel jour, ajoutés tel jour
  const [trashDelDay, setTrashDelDay] = useState('')
  const [trashAddDay, setTrashAddDay] = useState('')
  const dayOf = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  const tv = trash.filter(t => (!trashDelDay || dayOf(t.deleted_at) === trashDelDay) && (!trashAddDay || dayOf(t.created_at) === trashAddDay))
  const trashDays = (k: 'deleted_at' | 'created_at'): [string, number][] => {
    const m = new Map<string, number>()
    for (const t of trash) { const d = dayOf(t[k]); if (d) m.set(d, (m.get(d) ?? 0) + 1) }
    return [...m.entries()].sort((x, y) => y[0].localeCompare(x[0]))
  }
  async function restoreMedia(ids: string[], dest?: string) {
    if (!ids.length) return
    let done = 0; let firstErr: string | null = null
    const patch: { deleted_at: null; folder?: string } = dest ? { deleted_at: null, folder: dest } : { deleted_at: null }
    if (dest) await ensureBankFolder(bankScope, dest).catch(() => undefined)
    for (const part of chunkOf(ids, 200)) {
      if (ids.length > 200) setTrashBusy(`Restauration… ${done}/${ids.length}`)
      const { data, error } = await supabase.from('content_bank').update(patch).in('id', part).select('id')
      if (error) { firstErr ??= error.message } else done += data?.length ?? 0
    }
    setTrashBusy(null)
    if (!done) toast(`Restauration impossible${firstErr ? ` : ${firstErr}` : ''}`, 'bad')
    else if (ids.length > 1 || dest) toast(dest ? `${done} média(s) restauré(s) dans « ${dest} ».` : `${done} média(s) restauré(s).`, 'ok')
    load()
  }
  async function purgeMedia(list: ContentItem[]) {
    if (!list.length) return
    const goneIds = new Set<string>(); let firstErr: string | null = null
    for (const part of chunkOf(list.map(i => i.id), 200)) {
      if (list.length > 200) setTrashBusy(`Suppression… ${goneIds.size}/${list.length}`)
      const { data, error } = await supabase.from('content_bank').delete().in('id', part).select('id')
      if (error) firstErr ??= error.message
      else ((data ?? []) as { id: string }[]).forEach(r => goneIds.add(r.id))
    }
    // Ne supprime JAMAIS un fichier encore utilisé par un autre média (copie, doublon) :
    // vérifié sur les médias chargés puis en base (même règle que la purge serveur).
    const keep = new Set([...items, ...trash.filter(t => !goneIds.has(t.id))].flatMap(i => [i.storage_path, i.thumbnail_path]).filter(Boolean) as string[])
    const candidates = [...new Set(list.filter(i => goneIds.has(i.id)).flatMap(i => [i.storage_path, i.thumbnail_path]).filter((x): x is string => !!x && !keep.has(x)))]
    for (const part of chunkOf(candidates, 100)) {
      setTrashBusy(`Nettoyage des fichiers… ${goneIds.size}/${list.length}`)
      const [a, b] = await Promise.all([
        supabase.from('content_bank').select('storage_path').in('storage_path', part),
        supabase.from('content_bank').select('thumbnail_path').in('thumbnail_path', part),
      ])
      if (a.error || b.error) continue // doute → on garde les fichiers
      const used = new Set([...(a.data ?? []).map(r => r.storage_path), ...(b.data ?? []).map(r => r.thumbnail_path)])
      const free = part.filter(x => !used.has(x))
      try { if (free.length) await supabase.storage.from('content').remove(free) } catch { /* best-effort */ }
    }
    setTrashBusy(null)
    if (!goneIds.size) toast(`Suppression impossible${firstErr ? ` : ${firstErr}` : ''}`, 'bad')
    else if (list.length > 1) toast(`${goneIds.size} média(s) supprimé(s) définitivement.`, 'ok')
    void reloadUsage()
    load()
  }

  // ── Renommer un média + éditer les tags ──────────────────────────────────────
  const [renameItem, setRenameItem] = useState<ContentItem | null>(null)
  const [renameVal, setRenameVal] = useState('')
  const [tagsVal, setTagsVal] = useState('')
  const [savingRename, setSavingRename] = useState(false)
  // le compteur de copies spoofées (tag « spoofn:N ») n'est pas montré et jamais retiré par cette fenêtre
  function openRename(i: ContentItem) { setRenameItem(i); setRenameVal(i.title); setTagsVal((i.tags ?? []).filter(t => !isSpoofSeqTag(t)).join(', ')) }
  async function saveRename() {
    if (!renameItem) return
    setSavingRename(true)
    const tags = [...tagsVal.split(',').map(t => t.trim()).filter(t => t && !isSpoofSeqTag(t)), ...(renameItem.tags ?? []).filter(isSpoofSeqTag)]
    const { error: err } = await supabase.from('content_bank').update({ title: renameVal.trim() || renameItem.title, tags }).eq('id', renameItem.id)
    setSavingRename(false)
    if (!err) { setRenameItem(null); load() }
    else setNotice(`Échec : ${err.message}`)
  }

  // ── Renommer / supprimer un dossier ──────────────────────────────────────────
  const [folderMenu, setFolderMenu] = useState<string | null>(null)
  const [folderCtx, setFolderCtx] = useState<{ x: number; y: number; name: string } | null>(null)
  const [renameFolderOf, setRenameFolderOf] = useState<string | null>(null)
  const [renameFolderVal, setRenameFolderVal] = useState('')
  const [confirmDelFolder, setConfirmDelFolder] = useState<string | null>(null)
  const [delTyped, setDelTyped] = useState('')   // gros dossier : il faut retaper son nom pour confirmer
  const scopeQ = (qq: any) => currentOrg ? qq.eq('org_id', currentOrg.id) : qq.eq('user_id', user.id).is('org_id', null)
  // Valeurs brutes de « folder » (tous types, corbeille et dossiers vides compris) dans un dossier ou ses sous-dossiers.
  const rawFoldersWithin = (root: string) => {
    const raws = new Set<string>()
    for (const i of [...items, ...trash]) if (i.folder && isWithin(i.folder, root)) raws.add(i.folder)
    for (const n of folderNames) if (isWithin(n, root)) raws.add(n)
    return [...raws]
  }
  // Renommer = changer le nom du dossier ; ses sous-dossiers suivent (« A/B » → « A2/B »).
  async function renameFolder(oldName: string, newName: string) {
    const leaf = cleanSeg(newName)
    const newRoot = leaf ? joinPath(parentOf(oldName), leaf) : ''
    if (!newRoot || newRoot === oldName) { setFolderMenu(null); return }
    for (const raw of rawFoldersWithin(oldName))
      await scopeQ(supabase.from('content_bank').update({ folder: renamedPath(raw, oldName, newRoot) }).eq('folder', raw))
    setFolderMenu(null); if (isWithin(folder, oldName)) setFolder(renamedPath(folder, oldName, newRoot)); load()
  }
  // Glisser un dossier sur un autre : il devient son sous-dossier (sur « Tous » : dossier principal).
  async function moveFolderInto(src: string, target: string | null) {
    if (target && isWithin(target, src)) { toast('Impossible : un dossier ne peut pas aller dans son propre sous-dossier.', 'bad'); return }
    const newRoot = joinPath(target, leafOf(src))
    if (newRoot === src) return
    if (folders.some(f => f.n === newRoot)) { toast(`« ${newRoot.split('/').join(' › ')} » existe déjà.`, 'bad'); return }
    for (const raw of rawFoldersWithin(src))
      await scopeQ(supabase.from('content_bank').update({ folder: renamedPath(raw, src, newRoot) }).eq('folder', raw))
    if (isWithin(folder, src)) setFolder(renamedPath(folder, src, newRoot))
    if (target && collapsed.has(target)) toggleCollapsed(target)
    toast(`Dossier déplacé dans « ${target ? target.split('/').join(' › ') : 'Dossiers'} »`, 'ok'); load()
  }
  async function deleteFolder(name: string) {
    // Ses médias (et ceux de ses sous-dossiers) remontent dans le dossier parent — ou sans dossier.
    const parent = parentOf(name)
    const raws = rawFoldersWithin(name)
    // ANNULATION possible : on garde (dans ce navigateur, 7 jours) le dossier d'origine de chaque média déplacé
    try {
      const moves = [...items, ...trash].filter(i => i.folder && isWithin(i.folder, name)).map(i => [i.id, i.folder as string])
      localStorage.setItem('sf-bank-undo-del', JSON.stringify({ name, at: Date.now(), moves, folders: raws }))
    } catch { /* stockage plein : pas d'annulation */ }
    let upErr: { message: string } | null = null
    // Les SOUS-DOSSIERS sont gardés (ils remontent d'un niveau : « Kenza/Reels/PAP » → « Reels/PAP ») ; seuls les
    // médias posés directement dans le dossier vont dans le parent. Avant (25/11/2026) tout était aplati dans le parent
    // et le rangement de milliers de médias était perdu.
    const lifted = (raw: string) => { const n = normPath(raw); return n === name ? parent : joinPath(parent, n.slice(name.length + 1)) }
    for (const raw of raws) {
      const sub = normPath(raw) !== name
      const { error } = sub
        ? await scopeQ(supabase.from('content_bank').update({ folder: lifted(raw) }).eq('folder', raw))
        : await scopeQ(supabase.from('content_bank').update({ folder: parent }).eq('folder', raw).or('notes.is.null,notes.not.in.("__sf_folder__","__sf_drive_folder__")'))
      if (error) upErr = error
    }
    // Supprime la ligne sentinelle du dossier lui-même (celles des sous-dossiers ont suivi leur nouveau chemin) via la RPC
    // fiable (RLS-proof), fallback DELETE direct si la RPC n'est pas déployée.
    const { data: sentinels } = await scopeQ(supabase.from('content_bank').select('id').eq('folder', name).in('notes', ['__sf_folder__', '__sf_drive_folder__']))
    const sentIds = ((sentinels ?? []) as { id: string }[]).map(r => r.id)
    if (sentIds.length) {
      const { error } = await supabase.rpc('delete_bank_items', { p_ids: sentIds })
      if (error && /PGRST202|not find|schema cache/i.test(error.message)) {
        await scopeQ(supabase.from('content_bank').delete().in('id', sentIds))
      }
    }
    setFolderMenu(null); if (isWithin(folder, name)) setFolder(parent ?? 'Tous')
    if (upErr) setNotice(`Le dossier n'a pas pu être vidé : ${upErr.message} — ces médias appartiennent peut-être à un autre compte.`)
    load()
  }

  // Logo d'un dossier : image réduite à 256 px (JPEG), rangée dans le stockage de l'espace, liée à la ligne du dossier
  async function setFolderLogo(folderPath: string, file: File | null) {
    try {
      let path: string | null = null
      if (file) {
        const bmp = await createImageBitmap(file)
        const side = Math.min(bmp.width, bmp.height), cv = document.createElement('canvas'); cv.width = 256; cv.height = 256
        cv.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256)
        const blob = await new Promise<Blob | null>(res => cv.toBlob(res, 'image/jpeg', 0.88))
        if (!blob) throw new Error('image illisible')
        path = `videos/${scopeFolder}/logos/${crypto.randomUUID()}.jpg`
        const up = await supabase.storage.from('content').upload(path, blob, { contentType: 'image/jpeg', upsert: false })
        if (up.error) throw new Error(up.error.message)
      }
      await ensureBankFolder(bankScope, folderPath)
      const { error } = await scopeQ(supabase.from('content_bank').update({ thumbnail_path: path }).eq('folder', folderPath).in('notes', ['__sf_folder__']))
      if (error) throw new Error(error.message)
      toast(file ? `Logo de « ${leafOf(folderPath)} » enregistré.` : `Logo de « ${leafOf(folderPath)} » retiré.`, 'ok')
      load()
    } catch (e) { toast(`Logo : ${e instanceof Error ? e.message : String(e)}`, 'bad') }
  }
  const pickLogo = (folderPath: string) => { logoTarget.current = folderPath; logoInput.current?.click() }

  // Annuler la dernière suppression de dossier : chaque média retourne dans son dossier d'origine, dossiers recréés
  const [undoDel, setUndoDel] = useState<{ name: string; at: number; moves: [string, string][]; folders: string[] } | null>(null)
  useEffect(() => {
    try { const u = JSON.parse(localStorage.getItem('sf-bank-undo-del') ?? 'null'); if (u && Date.now() - u.at < 7 * 864e5 && Array.isArray(u.moves)) setUndoDel(u) } catch { /* noop */ }
  }, [folderNames.length, items.length])
  async function undoDeleteFolder() {
    const u = undoDel; if (!u) return
    setUndoDel(null)
    const byFolder = new Map<string, string[]>()
    for (const [id, f] of u.moves) { const l = byFolder.get(f); if (l) l.push(id); else byFolder.set(f, [id]) }
    let n = 0
    for (const [f, ids] of byFolder) for (let k = 0; k < ids.length; k += 200) {
      const { error } = await scopeQ(supabase.from('content_bank').update({ folder: f }).in('id', ids.slice(k, k + 200)))
      if (!error) n += Math.min(200, ids.length - k)
    }
    for (const f of u.folders) await ensureBankFolder(bankScope, f)
    try { localStorage.removeItem('sf-bank-undo-del') } catch { /* noop */ }
    toast(`« ${leafOf(u.name)} » restauré : ${n} média(s) remis à leur place.`, 'ok')
    load()
  }

  // ── Espaces par modèle (lib/bankSpaces) ─────────────────────────────────────
  const bankScope = { orgId: currentOrg?.id ?? null, userId: user.id }
  // Nouvelle modèle : son dossier + TOUS les dossiers du template (modifiable, partagé) + ses marchés
  async function createModelSpace(name: string, mkts: ModelMarket[] = [], other = false) {
    const p = cleanSeg(name)
    if (!p) return
    await setFolderTag(bankScope, p, MODEL_TAG, true)
    if (other) await setFolderTag(bankScope, p, OTHER_TAG, true)
    for (const m of mkts) await setFolderTag(bankScope, p, marketTag(m), true)
    if (!other) for (const path of templatePaths(p, bankTpl)) await ensureBankFolder(bankScope, path)
    toast(other ? `Banque « ${p} » créée.` : `Modèle « ${p} » créée avec les dossiers du template.`, 'ok')
    setBankModeState('models'); try { localStorage.setItem('sf-bank-mode', 'models') } catch { /* noop */ }
    await load(); setSpace(p); setFolder('Tous')
  }
  async function saveModelMarkets(model: string, mkts: ModelMarket[]) {
    for (const m of MODEL_MARKETS) await setFolderTag(bankScope, model, marketTag(m.k), mkts.includes(m.k))
    setModelMkts(x => ({ ...x, [model]: mkts }))
  }
  // Template appliqué aux modèles existantes : seuls les dossiers MANQUANTS sont créés (rien n'est déplacé ni supprimé)
  async function applyTemplate(list: string[], tpl = bankTpl) {
    let n = 0
    for (const m of list) for (const path of templatePaths(m, tpl)) if (!folderNames.some(f => normPath(f) === path) && !items.some(i => i.folder && normPath(i.folder) === path)) { await ensureBankFolder(bankScope, path); n++ }
    toast(n ? `${n} dossier(s) ajouté(s) d’après le template.` : 'Toutes les modèles ont déjà les dossiers du template.', 'ok')
    load()
  }
  async function saveTemplate(text: string) {
    const tpl = parseTemplate(text)
    setBankTpl(tpl); setTplOpen(null)
    const r = await updateTeam(teamScope, t => { t.bankTemplate = tpl })
    toast(r.shared ? 'Template enregistré pour toute l’équipe.' : 'Template enregistré sur ce navigateur seulement.', r.shared ? 'ok' : 'bad')
  }
  async function removeModelSpace(name: string) {
    if (!await confirmDialog({ title: `Retirer « ${name} » des modèles ?`, text: 'Le dossier et ses médias restent dans la Banque : il redevient un dossier ordinaire.', confirmLabel: 'Retirer' })) return
    await setFolderTag(bankScope, name, MODEL_TAG, false)
    if (space === name) setSpace('all')
    load()
  }
  // Rangement proposé d'après le nom des dossiers principaux (« kenz 122 » → Kenza/Reels), à valider
  function openArrange() {
    const tops = [...new Set([...items.map(i => i.folder), ...folderNames].filter((f): f is string => !!f).map(f => normPath(f).split('/')[0]))]
    const share = (f: string) => { const l = items.filter(i => isWithin(i.folder, f)); const v = l.filter(i => inferType(i) === 'video').length; return l.length ? v / l.length : 0 }
    const list = proposeModelMoves(tops, models.filter(m => m !== COMMON_SPACE), share).map(m => ({ ...m, on: true }))
    if (!list.length) { toast(models.length ? 'Aucun dossier à ranger : leurs noms ne ressemblent à aucune modèle (déplace-les à la main en les glissant).' : 'Crée d’abord tes modèles (« + Modèle »).', 'bad'); return }
    setArrange(list)
  }
  // Dossiers d'une modèle (elle-même + ses sous-dossiers), pour choisir où envoyer
  const modelFolders = (m: string) => folderTree([...items.map(i => i.folder), ...folderNames].filter(f => f && isWithin(f, m))).map(t => t.path)
  // « Envoyer vers une modèle » : le dossier (et ses sous-dossiers) déplacé dans la modèle ; « fusionner » = son
  // CONTENU va directement dans la destination (ses sous-dossiers deviennent ceux de la destination). Rien n'est supprimé.
  async function sendFolderToModel(src: string, dest: string, merge: boolean) {
    if (isWithin(dest, src)) { toast('Impossible : un dossier ne peut pas aller dans son propre sous-dossier.', 'bad'); return }
    const newRoot = merge ? dest : joinPath(dest, leafOf(src))
    for (const raw of rawFoldersWithin(src)) {
      const target = renamedPath(raw, src, newRoot)
      // la ligne sentinelle du dossier lui-même n'a plus lieu d'être quand on fusionne (la destination existe déjà)
      if (merge && normPath(raw) === src) await scopeQ(supabase.from('content_bank').update({ folder: target }).eq('folder', raw).or('notes.is.null,notes.not.in.("__sf_folder__","__sf_drive_folder__")'))
      else await scopeQ(supabase.from('content_bank').update({ folder: target }).eq('folder', raw))
    }
    if (merge) { const { data } = await scopeQ(supabase.from('content_bank').select('id').eq('folder', src).in('notes', ['__sf_folder__'])); const ids = ((data ?? []) as { id: string }[]).map(x => x.id); if (ids.length) { const { error } = await supabase.rpc('delete_bank_items', { p_ids: ids }); if (error) await scopeQ(supabase.from('content_bank').delete().in('id', ids)) } }
    if (isWithin(folder, src)) setFolder(renamedPath(folder, src, newRoot))
    toast(`« ${leafOf(src)} » envoyé dans « ${dest.split('/').join(' › ')} ».`, 'ok')
    load()
  }
  async function applyArrange() {
    const list = (arrange ?? []).filter(a => a.on)
    setArrange(null)
    for (const a of list) {
      const newRoot = joinPath(a.dest, leafOf(a.src))
      for (const raw of rawFoldersWithin(a.src))
        await scopeQ(supabase.from('content_bank').update({ folder: renamedPath(raw, a.src, newRoot) }).eq('folder', raw))
    }
    toast(`${list.length} dossier(s) rangé(s) dans leur modèle.`, 'ok')
    load()
  }

  // ── Lecteur vidéo (double-clic) + menu contextuel (clic droit) ───────────────
  const [player, setPlayer] = useState<{ id?: string; url: string; title: string; type: MediaType; poster?: string | null } | null>(null)
  const [ctx, setCtx] = useState<{ x: number; y: number; item: ContentItem } | null>(null)
  async function openPlayer(i: ContentItem) {
    const url = (i.storage_path && (thumbs[i.storage_path] || await signedUrl(i.storage_path))) || i.file_url
    if (url) setPlayer({ id: i.id, url, title: i.title, type: inferType(i), poster: thumbFor(i) })
  }
  // Flèches ‹ › (et clavier ← →) : média précédent / suivant dans la liste affichée
  function stepPlayer(d: number) {
    if (!player?.id || shown.length < 2) return
    const k = shown.findIndex(x => x.id === player.id)
    const next = shown[(k + d + shown.length) % shown.length]
    if (next) void openPlayer(next)
  }

  useEffect(() => {
    if (!player) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') stepPlayer(1); else if (e.key === 'ArrowLeft') stepPlayer(-1) }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  })

  // ── Glisser-déposer un média (ou la sélection) dans un dossier ───────────────
  const [dragOver, setDragOver] = useState<string | null>(null)
  async function dropOnFolder(target: string, draggedId: string) {
    const dest = SPECIAL_F.has(target) ? null : target
    if (dest === null) return
    const ids = sel.has(draggedId) ? [...sel] : [draggedId]
    const { error: err } = await supabase.from('content_bank').update({ folder: dest }).in('id', ids)
    setNotice(err ? `Échec : ${err.message}` : `${ids.length} média(s) déplacé(s) vers « ${dest} ».`)
    if (!err) { setSel(new Set()); load() }
  }

  // ── Description (légende propre au média, pré-remplit le post) ────────────────
  const [descItem, setDescItem] = useState<ContentItem | null>(null)
  const [descVal, setDescVal] = useState('')
  const [savingDesc, setSavingDesc] = useState(false)
  function openDesc() {
    const one = items.find(i => sel.has(i.id)); if (!one) return
    setDescItem(one); setDescVal((one as any).description ?? '')
  }
  async function saveDesc() {
    if (!descItem) return
    setSavingDesc(true)
    const { error: err } = await supabase.from('content_bank').update({ description: descVal }).eq('id', descItem.id)
    setSavingDesc(false)
    setNotice(err ? `Échec : ${err.message}` : 'Description enregistrée.')
    if (!err) { setDescItem(null); load() }
  }

  // ── Déplacer (réel) + Remixer (renvoi) ──────────────────────────────────────
  const [moveOpen, setMoveOpen] = useState(false)
  const [spoofIds, setSpoofIds] = useState<string[] | null>(null)   // « Spoofer en copies »
  const [moving, setMoving] = useState(false)
  const [newFolder, setNewFolder] = useState('')
  const [folderModal, setFolderModal] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [folderParent, setFolderParent] = useState<string | null>(null)
  const isRealFolder = (f: string) => !SPECIAL_F.has(f)
  function openNewFolder(parent: string | null) { setFolderName(''); setFolderParent(parent); setFolderModal(true) }
  async function createFolder() {
    const name = cleanSeg(folderName); if (!name) return
    const path = joinPath(folderParent, name)
    await supabase.from('content_bank').insert({
      user_id: user.id, org_id: currentOrg?.id ?? null,
      title: name, folder: path, file_url: null, storage_path: null, thumbnail_path: null,
      duration: null, tags: [], notes: '__sf_folder__',
    })
    if (folderParent && collapsed.has(folderParent)) toggleCollapsed(folderParent)
    setFolderModal(false); setFolderName(''); setFolder(path); load()
  }
  const [notice, setNotice] = useState<string | null>(null)
  const narrow = useNarrow()
  const moveFolders = useMemo(() => folders.filter(f => f.n !== 'Tous' && !f.special), [folders])
  // Destinations HORS de la banque ouverte : depuis « Médias » → les banques des modèles (chaque modèle et ses dossiers) ;
  // depuis une modèle → la banque principale et les autres modèles. Déplacer = changer le chemin du dossier, rien d'autre.
  const otherMoveFolders = useMemo(() => {
    const all = folderTree([...items.map(i => i.folder), ...folderNames])
    const isModelPath = (p: string) => modelRoots.some(m => isWithin(p, m))
    return all.filter(t => bankMode === 'main' ? isModelPath(t.path) : !inScope(t.path))
      .map(t => ({ n: t.path, label: t.name, depth: t.depth, model: isModelPath(t.path) }))
  }, [items, folderNames, modelRoots, bankMode, inScope])

  // « Dupliquer » : copie (fichier + miniature + nouvelle ligne) dans le dossier ; l'original reste.
  const [moveMode, setMoveMode] = useState<'move' | 'copy'>('move')
  async function doCopy(dest: string) {
    setMoving(true)
    let ok = 0
    for (const it of items.filter(x => sel.has(x.id))) {
      try {
        let path: string | null = null, thumb: string | null = it.thumbnail_path ?? null
        if (it.storage_path) {
          const ext = (it.storage_path.match(/\.[a-z0-9]+$/i)?.[0]) ?? ''
          path = `videos/${scopeFolder}/${crypto.randomUUID()}${ext}`
          const c = await supabase.storage.from('content').copy(it.storage_path, path)
          if (c.error) throw new Error(c.error.message)
          if (it.thumbnail_path) {
            const tp = path.replace(/\.[a-z0-9]+$/i, '') + '_thumb.jpg'
            const t = await supabase.storage.from('content').copy(it.thumbnail_path, tp)
            thumb = t.error ? null : tp
          }
        }
        const { error } = await supabase.from('content_bank').insert({
          user_id: user.id, org_id: currentOrg?.id ?? null, title: it.title, storage_path: path, thumbnail_path: thumb,
          file_url: path ? null : it.file_url, folder: dest, duration: it.duration ?? null, tags: it.tags ?? [], notes: null, used_count: 0,
          ...((it as { description?: string | null }).description ? { description: (it as { description?: string | null }).description } : {}),
        })
        if (error) throw new Error(error.message)
        ok++
      } catch (e) { toast(`${it.title} : ${e instanceof Error ? e.message : String(e)}`, 'bad') }
    }
    setMoving(false)
    setMoveOpen(false); setNewFolder(''); setSel(new Set())
    if (ok) toast(`${ok} média(s) dupliqué(s) dans « ${dest} ».`, 'ok')
    load()
  }
  async function doMove(target: string) {
    const dest = normPath(target); if (!dest || sel.size === 0) return
    if (moveMode === 'copy') return doCopy(dest)
    setMoving(true)
    const { error: err } = await supabase.from('content_bank').update({ folder: dest }).in('id', [...sel])
    setMoving(false)
    if (err) { toast(`Échec du déplacement : ${err.message}`, 'bad'); return }
    setMoveOpen(false); setNewFolder(''); toast(`${sel.size} média(s) déplacé(s) vers « ${dest} ».`, 'ok'); setSel(new Set())
    load()
  }

  // Filtrage + tri.
  const ql = q.trim().toLowerCase()
  // Compteurs des onglets Tout / Vidéos / Images / Sons : ceux du DOSSIER ouvert (pas de toute la banque / modèle)
  const folderCounts = useMemo(() => {
    const c = { video: 0, image: 0, audio: 0 }
    for (const i of items) {
      if (!inScope(i.folder)) continue
      const ok = folder === 'Tous' ? true
        : folder === '★ Favoris' ? isFav(i)
        : folder === 'Jamais publiées' ? (i.used_count ?? 0) === 0
        : folder === 'Publiés' ? (i.used_count ?? 0) > 0
        : folder === 'Sans dossier' ? !i.folder
        : isWithin(i.folder, folder)
      if (!ok) continue
      if (hidePosted && folder !== 'Publiés' && folder !== 'Jamais publiées' && (i.used_count ?? 0) > 0) continue
      c[inferType(i)]++
    }
    return c
  }, [items, inScope, folder, hidePosted]) // eslint-disable-line react-hooks/exhaustive-deps
  const shownAll = useMemo(() => {
    let a = typed.filter(i => {
      const fMatch = folder === 'Tous'
        ? true
        : folder === '★ Favoris'
          ? isFav(i)
        : folder === 'Jamais publiées'
          ? (i.used_count ?? 0) === 0
        : folder === 'Publiés'
          ? (i.used_count ?? 0) > 0
        : folder === 'Sans dossier'
          ? !i.folder
          : isWithin(i.folder, folder)
      if (!fMatch) return false
      // médias déjà publiés rangés à part (dossier « Publiés ») sauf si l'option est coupée
      if (hidePosted && folder !== 'Publiés' && folder !== 'Jamais publiées' && (i.used_count ?? 0) > 0) return false
      if (!ql) return true
      return i.title.toLowerCase().includes(ql)
        || (i.tags ?? []).some(t => t.toLowerCase().includes(ql))
    })
    a = [...a].sort((x, y) => {
      if (sort === 'name') return (x.title ?? '').localeCompare(y.title ?? '')
      if (sort === 'used') return (x.used_count ?? 0) - (y.used_count ?? 0)
      return new Date(y.created_at).getTime() - new Date(x.created_at).getTime()
    })
    return a
  }, [typed, folder, ql, sort, hidePosted])
  // Copies spoofées EMPILÉES sous leur original (pile dépliable) : la grille ne montre plus 5 fois la même vidéo
  const stacked = useMemo(() => stackOn && !ql ? stackCopies(shownAll, openStacks) : { list: shownAll, size: new Map<string, number>(), keyOf: new Map<string, string>() }, [shownAll, stackOn, openStacks, ql])
  const shown = stacked.list
  // Vidéos différentes rangées sous le même nom (leurs copies sont mélangées dans une seule pile) : bankSplit.ts
  const mixedPiles = useMemo(() => mixedGroups(shownAll).filter(g => g.copies.length > 0), [shownAll])
  const [splitRun, setSplitRun] = useState<{ done: number; total: number } | null>(null)
  async function splitMixed() {
    if (splitRun || !mixedPiles.length) return
    const groups = mixedPiles
    const names = new Set(items.map(i => (i.title ?? '').trim().toLowerCase()))
    const total = groups.reduce((n, g) => n + g.originals.length + g.copies.length, 0)
    let base = 0, videos = 0, moved = 0, unknown = 0, failed = 0
    setSplitRun({ done: 0, total })
    try {
      for (const g of groups) {
        const owner = await ownersByImage(g, p => signedUrl(p), d => setSplitRun({ done: base + d, total }))
        base += g.originals.length + g.copies.length
        const plan = planSplit(g, owner, t => names.has(t.toLowerCase()))
        for (const r of plan.renames) names.add(r.title.toLowerCase())
        const writes: (() => PromiseLike<{ error: unknown }>)[] = [
          ...plan.renames.map(r => () => supabase.from('content_bank').update({ title: r.title }).eq('id', r.id)),
          ...plan.counters.map(c => () => supabase.from('content_bank').update({ tags: c.tags }).eq('id', c.id)),
        ]
        let k = 0
        await Promise.all(Array.from({ length: Math.min(6, writes.length) }, async () => {
          for (;;) { const w = writes[k++]; if (!w) return; try { if ((await w()).error) failed++ } catch { failed++ } }
        }))
        videos += plan.videos.length; unknown += plan.unknown
        moved += plan.videos.reduce((n, v) => n + v.copies, 0)
      }
    } finally { setSplitRun(null) }
    void load()
    toast(`${videos} vidéo(s) séparée(s) · ${moved} copie(s) rangée(s) avec leur vidéo · ${unknown} non reconnue(s), laissée(s) sous l’ancien nom`, 'ok', 9000)
    if (failed) toast(`${failed} changement(s) de nom refusé(s) par la Banque`, 'bad', 9000)
  }
  const postedHidden = useMemo(() => hidePosted && folder !== 'Publiés' && folder !== 'Jamais publiées' ? typed.filter(i => (i.used_count ?? 0) > 0 && (folder === 'Tous' || folder === '★ Favoris' ? true : isWithin(i.folder, folder))).length : 0, [typed, hidePosted, folder])

  // Affichage PROGRESSIF : 60 vignettes, puis les suivantes en arrivant en bas (avant : les
  // 1 600 d'un coup → défilement saccadé). Uniquement l'onglet / le dossier / la recherche en cours.
  const PAGE = 60
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => { setLimit(PAGE) }, [tab, folder, ql, sort, kindF, space, hidePosted, stackOn, mktF, bankMode])
  const moreRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = moreRef.current; if (!el) return
    const io = new IntersectionObserver(es => { if (es[0]?.isIntersecting) setLimit(l => l + PAGE) }, { rootMargin: '600px' })
    io.observe(el); return () => io.disconnect()
  }, [limit, shown.length])
  const rendered = useMemo(() => shown.slice(0, limit), [shown, limit])

  // Liens des SEULES vignettes affichées : déjà connus → tout de suite ; sinon signés par lots,
  // miniatures d'abord, puis la vidéo des tuiles sans miniature (pour leur 1re image).
  useEffect(() => {
    const thumbPaths = rendered.filter(i => !i.thumbnail_url && i.thumbnail_path).map(i => i.thumbnail_path as string)
    // Vidéos sans miniature d'abord (leur 1re image), puis toutes les autres : le lien est prêt
    // AVANT le clic → la lecture démarre sans aller-retour serveur (ce sont des liens, pas des fichiers).
    const mediaPaths = [
      ...rendered.filter(i => i.storage_path && !i.thumbnail_url && !i.thumbnail_path),
      ...rendered.filter(i => i.storage_path && (i.thumbnail_url || i.thumbnail_path)),
    ].map(i => i.storage_path as string)
    const all = [...thumbPaths, ...mediaPaths]
    if (all.length === 0) return
    const known: Record<string, string> = {}
    for (const p of all) { const u = cachedSigned(p); if (u) known[p] = u }
    setThumbs(prev => { let changed = false; const m = { ...prev }; for (const [p, u] of Object.entries(known)) if (m[p] !== u) { m[p] = u; changed = true } return changed ? m : prev })
    let cancelled = false
    ;(async () => {
      const merge = (fresh: Record<string, string>) => { if (!cancelled && Object.keys(fresh).length) setThumbs(prev => ({ ...prev, ...fresh })) }
      const r1 = await signPaths(thumbPaths, merge, () => cancelled)
      const r2 = await signPaths(mediaPaths, merge, () => cancelled)
      if (cancelled) return
      const lost = [...r1.lost, ...r2.lost], ok = [...r1.ok, ...r2.ok]
      if (lost.length || ok.length) setMissing(prev => { if (lost.every(p => prev.has(p)) && ok.every(p => !prev.has(p))) return prev; const n = new Set(prev); lost.forEach(p => n.add(p)); ok.forEach(p => n.delete(p)); return n })
    })()
    return () => { cancelled = true }
  }, [rendered, signTick])

  // Miniatures NOIRES (ou absentes) des vidéos affichées : refaites en arrière-plan à partir d'une
  // image claire de la vidéo (videoThumb essaie plusieurs instants), puis enregistrées. Une seule
  // vérification par média (mémorisée dans ce navigateur).
  const thumbChecked = useRef<Set<string>>(new Set((() => { try { return JSON.parse(localStorage.getItem('sf-thumb-ok') || '[]') as string[] } catch { return [] } })()))
  const thumbBusy = useRef(false)
  useEffect(() => {
    if (thumbBusy.current) return
    const todo = rendered.filter(i => inferType(i) === 'video' && i.storage_path && !i.thumbnail_url && !thumbChecked.current.has(i.id)
      && thumbs[i.storage_path] && (!i.thumbnail_path || thumbs[i.thumbnail_path]))
    if (!todo.length) return
    thumbBusy.current = true
    ;(async () => {
      for (const i of todo.slice(0, 12)) {
        thumbChecked.current.add(i.id)
        try {
          const cur = i.thumbnail_path ? thumbs[i.thumbnail_path] : null
          if (cur && !(await isDarkImage(cur))) continue
          const th = await videoThumb(thumbs[i.storage_path as string])
          if (!th) continue
          const tp = (i.storage_path as string).replace(/\.[a-z0-9]+$/i, '') + `_thumb_${Date.now()}.jpg`
          const up = await supabase.storage.from('content').upload(tp, th.blob, { contentType: 'image/jpeg', upsert: true })
          if (up.error) continue
          await supabase.from('content_bank').update({ thumbnail_path: tp }).eq('id', i.id)
          const url = URL.createObjectURL(th.blob)
          setThumbs(prev => ({ ...prev, [tp]: url }))
          setItems(prev => prev.map(x => x.id === i.id ? { ...x, thumbnail_path: tp } : x))
        } catch { /* on réessaiera une autre fois */ thumbChecked.current.delete(i.id) }
      }
      try { localStorage.setItem('sf-thumb-ok', JSON.stringify([...thumbChecked.current].slice(-5000))) } catch { /* plein */ }
      thumbBusy.current = false
      setSignTick(t => t)        // relance l'examen s'il en reste
    })()
  }, [rendered, thumbs])

  // Photos HEIC déjà dans la Banque : converties en JPG sur place (en arrière-plan). Repérées par
  // l'extension ET par le contenu (un HEIC renommé .jpg est aussi converti). Le média garde son id,
  // son titre, son dossier et ses compteurs ; l'ancien fichier est remplacé.
  const heicBusy = useRef(false), heicTried = useRef(new Set<string>())
  useEffect(() => {
    if (heicBusy.current || loading) return
    let okSet: Set<string>
    try { okSet = new Set(JSON.parse(localStorage.getItem('sf-heic-ok') || '[]') as string[]) } catch { okSet = new Set() }
    const todo = items.filter(i => i.storage_path && !heicTried.current.has(i.id) && !okSet.has(i.id)
      && (/\.(heic|heif)$/i.test(i.storage_path) || inferType(i) === 'image'))
    if (!todo.length) return
    todo.forEach(i => heicTried.current.add(i.id))        // une tentative par photo et par visite
    heicBusy.current = true
    ;(async () => {
      let ok = 0, announced = false
      const fails: string[] = []
      for (const i of todo) {
        const old = i.storage_path as string
        try {
          const url = await signedUrl(old)
          if (!url) continue
          if (!/\.(heic|heif)$/i.test(old)) {                 // .jpg/.png… : on regarde les premiers octets
            const h = await fetch(url, { headers: { Range: 'bytes=0-15' } })
            if (!h.ok || !sniffHeic(new Uint8Array(await h.arrayBuffer()))) { okSet.add(i.id); continue }
          }
          if (!announced) { announced = true; toast('Conversion des photos HEIC en JPG…', 'info') }
          const r = await fetch(url); if (!r.ok) throw new Error(`lecture impossible (HTTP ${r.status})`)
          const jpg = await heicToJpeg(new File([await r.blob()], 'photo.heic', { type: 'image/heic' }))
          const np = old.replace(/\.[a-z0-9]+$/i, '') + (/\.(heic|heif)$/i.test(old) ? '.jpg' : '_conv.jpg')
          const up = await supabase.storage.from('content').upload(np, jpg, { contentType: 'image/jpeg', upsert: true })
          if (up.error) throw new Error(up.error.message)
          const { error } = await supabase.from('content_bank').update({ storage_path: np }).eq('id', i.id)
          if (error) throw new Error(error.message)
          await supabase.storage.from('content').remove([old])
          setItems(prev => prev.map(x => x.id === i.id ? { ...x, storage_path: np } : x))
          okSet.add(i.id); ok++
        } catch (e) { fails.push(`${i.title} : ${e instanceof Error ? e.message : String(e)}`) }
      }
      try { localStorage.setItem('sf-heic-ok', JSON.stringify([...okSet].slice(-20000))) } catch { /* plein */ }
      if (ok) toast(`${ok} photo(s) HEIC converties en JPG ✓`, 'ok')
      if (fails.length) { toast(`${fails.length} photo(s) HEIC non converties — ${fails[0]}`, 'bad', 12000); console.warn('HEIC non converties', fails) }
      heicBusy.current = false
    })()
  }, [items, loading])

  // Noms techniques (« hf_… », identifiants) → « <Dossier> 012 » (et « · v1 » gardé pour une variante).
  // Une fois, en arrière-plan, sur toute la Banque de l'espace.
  const renameBusy = useRef(false), renameTried = useRef(new Set<string>())
  useEffect(() => {
    if (renameBusy.current || loading) return
    const todo = items.filter(i => !renameTried.current.has(i.id) && isUglyTitle(i.title))
    if (!todo.length) return
    todo.forEach(i => renameTried.current.add(i.id))
    renameBusy.current = true
    ;(async () => {
      const scopeArg = { orgId: currentOrg?.id ?? null, userId: user.id }
      // les variantes d'un même nom technique gardent le même nouveau numéro
      const baseMap = new Map<string, string>()
      let n = 0
      for (const i of todo) {
        const [oldBase, ...rest] = i.title.split(' · ')
        const key = `${i.folder ?? ''}|${oldBase}`
        let nb = baseMap.get(key)
        if (!nb) { nb = await allocTitle(scopeArg, prefixFor(i.folder)); baseMap.set(key, nb) }
        const title = [nb, ...rest].join(' · ')
        const { error } = await supabase.from('content_bank').update({ title }).eq('id', i.id)
        if (!error) { n++; setItems(prev => prev.map(x => x.id === i.id ? { ...x, title } : x)) }
      }
      if (n) toast(`${n} média(s) renommé(s) (noms « hf_… » remplacés)`, 'ok')
      renameBusy.current = false
    })()
  }, [items, loading])

  // Ancre du dernier clic (index dans `shown`) pour la sélection par intervalle (Maj+clic).
  const lastIdxRef = useRef<number | null>(null)
  // Clic simple = bascule 1 vignette. Maj+clic = sélectionne TOUT l'intervalle entre
  // l'ancre (dernière vignette cliquée) et celle-ci (comme sur la plupart des SaaS).
  const toggleAt = (idx: number, id: string, shift: boolean) => {
    setSel(prev => {
      const n = new Set(prev)
      if (shift && lastIdxRef.current !== null) {
        const lo = Math.min(lastIdxRef.current, idx), hi = Math.max(lastIdxRef.current, idx)
        for (let k = lo; k <= hi; k++) { const it = shown[k]; if (it) n.add(it.id) }
      } else {
        if (n.has(id)) n.delete(id); else n.add(id)
      }
      return n
    })
    lastIdxRef.current = idx
  }

  // ── Sélection rapide : appui long, glisser pour cocher, rectangle, raccourcis ──
  const selecting = sel.size > 0
  const gridRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<{ kind: 'press' | 'paint' | 'band'; id?: number; x: number; y: number; mode?: boolean; base?: Set<string>; timer?: number } | null>(null)
  const suppressClick = useRef(false)
  const [band, setBand] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const tileAt = (x: number, y: number): number | null => {
    const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest('[data-tile-idx]') as HTMLElement | null
    return el && gridRef.current?.contains(el) ? Number(el.dataset.tileIdx) : null
  }
  const paint = (idx: number, add: boolean) => {
    const it = shown[idx]; if (!it) return
    setSel(prev => { if (prev.has(it.id) === add) return prev; const n = new Set(prev); if (add) n.add(it.id); else n.delete(it.id); return n })
    lastIdxRef.current = idx
  }
  const endGesture = () => {
    const g = gesture.current
    if (g?.timer) window.clearTimeout(g.timer)
    gesture.current = null
    setBand(null)
    // Le « click » natif suit immédiatement le relâchement : on lève le blocage juste après.
    if (suppressClick.current) window.setTimeout(() => { suppressClick.current = false }, 0)
  }
  const onGridPointerDown = (e: React.PointerEvent) => {
    // Case à cocher et Maj+clic (intervalle) gardent leur comportement habituel.
    if (e.button !== 0 || e.shiftKey && !!(e.target as HTMLElement).closest('[data-tile-idx]') || (e.target as HTMLElement).closest('[data-tile-check]')) return
    const idx = tileAt(e.clientX, e.clientY)
    if (idx === null) {
      // Espace vide de la grille, à la souris : rectangle de sélection.
      if (e.pointerType !== 'mouse') return
      gesture.current = { kind: 'band', x: e.clientX, y: e.clientY, base: e.shiftKey || e.ctrlKey || e.metaKey ? new Set(sel) : new Set() }
      e.preventDefault()
      return
    }
    const id = shown[idx]?.id; if (!id) return
    if (selecting && e.pointerType === 'mouse') {
      // Mode sélection, souris : on coche/décoche tout de suite et on « peint » en glissant.
      const add = !sel.has(id)
      gesture.current = { kind: 'paint', x: e.clientX, y: e.clientY, mode: add, id: idx }
      paint(idx, add); suppressClick.current = true
      e.preventDefault()
      return
    }
    // Appui long (~0,45 s) : sélectionne la vignette puis on peut glisser sur les autres.
    const timer = window.setTimeout(() => {
      const g = gesture.current; if (!g || g.kind !== 'press') return
      const add = !sel.has(id)
      gesture.current = { ...g, kind: 'paint', mode: add }
      paint(idx, add); suppressClick.current = true
      try { navigator.vibrate?.(15) } catch { /* ignore */ }
    }, 450)
    gesture.current = { kind: 'press', x: e.clientX, y: e.clientY, id: idx, timer }
  }
  useEffect(() => {
    const mv = (e: PointerEvent) => { if (gesture.current?.kind === 'band') onGridPointerMove(e as unknown as React.PointerEvent) }
    window.addEventListener('pointermove', mv)
    return () => window.removeEventListener('pointermove', mv)
  })
  const onGridPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current; if (!g) return
    if (g.kind === 'press') {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) endGesture()   // c'est un défilement ou un glisser-déposer
      return
    }
    if (g.kind === 'paint') {
      const idx = tileAt(e.clientX, e.clientY)
      if (idx !== null && idx !== g.id) { g.id = idx; paint(idx, !!g.mode) }
      return
    }
    // Rectangle de sélection
    const x = Math.min(g.x, e.clientX), y = Math.min(g.y, e.clientY), w = Math.abs(e.clientX - g.x), h = Math.abs(e.clientY - g.y)
    if (w < 4 && h < 4) return
    setBand({ x, y, w, h })
    const hit = new Set(g.base)
    gridRef.current?.querySelectorAll<HTMLElement>('[data-tile-idx]').forEach(el => {
      const r = el.getBoundingClientRect()
      if (r.right > x && r.left < x + w && r.bottom > y && r.top < y + h) { const it = shown[Number(el.dataset.tileIdx)]; if (it) hit.add(it.id) }
    })
    setSel(hit)
    suppressClick.current = true
  }
  useEffect(() => {
    const up = () => { if (gesture.current) endGesture() }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  })
  // Pendant un « glisser pour cocher » au doigt, on bloque le défilement de la page.
  useEffect(() => {
    const el = gridRef.current; if (!el) return
    const block = (ev: TouchEvent) => { if (gesture.current?.kind === 'paint') ev.preventDefault() }
    el.addEventListener('touchmove', block, { passive: false })
    return () => el.removeEventListener('touchmove', block)
  })
  // Le clic qui suit un appui long / un glisser ne doit pas re-basculer la vignette.
  const onGridClickCapture = (e: React.MouseEvent) => {
    if (suppressClick.current) { e.stopPropagation(); e.preventDefault(); suppressClick.current = false }
  }
  // Raccourcis clavier : Ctrl/⌘+A, Suppr, Échap (hors champs de saisie et fenêtres).
  useEffect(() => {
    if (tab === 'caption') return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.closest('input,textarea,select,[contenteditable]') || document.querySelector('[role=dialog]'))) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); setSel(new Set(shown.map(m => m.id))) }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) { e.preventDefault(); setConfirmDel([...sel]) }
      else if (e.key === 'Escape' && sel.size) setSel(new Set())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tab, shown, sel])

  // Types présents dans la sélection (Remixer : un seul type, jamais de son).
  const selKinds = useMemo(() => new Set(items.filter(i => sel.has(i.id)).map(inferType)), [items, sel])
  async function setFavMany(ids: string[], on: boolean) {
    const targets = items.filter(i => ids.includes(i.id) && isFav(i) !== on)
    setItems(list => list.map(x => ids.includes(x.id) ? { ...x, tags: withFav(x.tags, on) } : x))
    let failed = 0
    for (const t of targets) { const { error: e } = await supabase.from('content_bank').update({ tags: withFav(t.tags, on) }).eq('id', t.id); if (e) failed++ }
    if (failed) { toast(`${failed} favori(s) non enregistré(s).`, 'bad'); load() }
    else toast(on ? `${targets.length} média(s) ajouté(s) aux favoris.` : `${targets.length} média(s) retiré(s) des favoris.`, 'ok')
  }
  const KIND_FILTERS: { v: KindFilter; l: string }[] = [
    { v: 'all', l: `Tout · ${folderCounts.video + folderCounts.image + folderCounts.audio}` },
    { v: 'video', l: `Vidéos · ${folderCounts.video}` },
    { v: 'image', l: `Images · ${folderCounts.image}` },
    { v: 'audio', l: `Sons · ${folderCounts.audio}` },
  ]

  const isCloud = infra === 'cloud'
  const TABS: { k: TabKey | 'models'; l: string; n: number }[] = [
    { k: 'media', l: 'Médias', n: mainCount },
    { k: 'models', l: 'Modèles', n: items.length - mainCount },
    { k: 'caption', l: 'Légendes', n: captions.length },
    { k: 'pool', l: 'Pools', n: poolCount },
  ]
  const SORTS: { k: SortKey; l: string }[] = [
    { k: 'recent', l: 'Récentes' },
    { k: 'name', l: 'A → Z' },
    { k: 'used', l: 'Moins publiées' },
  ]
  const total = items.length
  const neverPublished = items.filter(i => (i.used_count ?? 0) === 0).length

  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')

  return (
    <div style={{ position: 'relative', animation: 'aIn .3s cubic-bezier(0.16,1,0.3,1) both' }}
      onDragOver={e => { if (hasFiles(e)) { e.preventDefault(); if (!dragFiles) setDragFiles(true) } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragFiles(false) }}
      onDrop={e => {
        if (!hasFiles(e)) return
        e.preventDefault(); setDragFiles(false)
        const files = Array.from(e.dataTransfer.files).filter(f => kindOfFile(f) !== null || isZip(f))
        if (files.length) importFiles(files)
        else toast('Dépose des vidéos, des images, des sons ou un dossier ZIP.', 'info')
      }}>
      {/* Portail vers <body> : le conteneur de la page est animé (transform), un « fixed » rendu
          dedans se plaçait au milieu de la page entière au lieu de l'écran. Fenêtre en haut de
          l'écran ; titre + actions + progression fixes, seule la liste défile. */}
      {showTrash && createPortal(
        <div onClick={() => setShowTrash(false)} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '8vh 20px 20px', boxSizing: 'border-box' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: 'min(680px,96vw)', maxHeight: '84vh', display: 'flex', flexDirection: 'column', borderRadius: 20, background: '#101012', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 40px 100px -24px rgba(0,0,0,0.85)', padding: 20, boxSizing: 'border-box', animation: 'aIn .2s cubic-bezier(0.16,1,0.3,1) both' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, borderRadius: 11, background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.25)', color: '#FCA5A5' }}><Icon d="M3 6h18|M8 6V4h8v2|M6 6l1 14h10l1-14" size={16} /></span>
              <span style={{ fontSize: 16.5, fontWeight: 750, color: '#F4F4F5', letterSpacing: '-0.025em' }}>Corbeille <span style={{ color: '#7C7C86', fontWeight: 600 }}>{tv.length !== trash.length ? `${tv.length} / ${trash.length}` : trash.length}</span></span>
              <button onClick={() => setShowTrash(false)} aria-label="Fermer" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: 99, background: 'rgba(255,255,255,0.04)', border: 'none', color: '#A1A1AA', cursor: 'pointer' }}><Icon d="M18 6L6 18|M6 6l12 12" size={14} /></button>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#8B8B94' }}>Médias supprimés — restaurables 7 jours puis purgés définitivement.</p>
            {/* Filtres par JOUR : supprimés tel jour / ajoutés tel jour → les boutons n'agissent que sur ce qui est filtré */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12.5, color: '#A1A1AA' }}>Supprimés le</span>
              <select value={trashDelDay} onChange={e => setTrashDelDay(e.target.value)} disabled={!!trashBusy} style={{ ...FIELD_SM, minWidth: 150 }}>
                <option value="">Tous les jours</option>
                {trashDays('deleted_at').map(([d, n]) => <option key={d} value={d}>{`${dayLabel(d)} (${n})`}</option>)}
              </select>
              <span style={{ fontSize: 12.5, color: '#A1A1AA' }}>Ajoutés le</span>
              <select value={trashAddDay} onChange={e => setTrashAddDay(e.target.value)} disabled={!!trashBusy} style={{ ...FIELD_SM, minWidth: 150 }}>
                <option value="">Tous les jours</option>
                {trashDays('created_at').map(([d, n]) => <option key={d} value={d}>{`${dayLabel(d)} (${n})`}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <Btn theme={theme} sm tone="primary" label="Tout restaurer" disabled={!!trashBusy || !tv.length} onClick={async () => { await restoreMedia(tv.map(t => t.id)); setShowTrash(false) }} />
              <Btn theme={theme} sm tone="quiet" label="Vider définitivement" disabled={!!trashBusy || !tv.length} onClick={async () => { if (await confirmDialog({ title: `Supprimer DÉFINITIVEMENT les ${tv.length} médias de la corbeille ?`, confirmLabel: 'Vider définitivement', danger: true })) { await purgeMedia(tv); setShowTrash(false) } }} />
              {trashBusy && <span style={{ alignSelf: 'center', fontSize: 12.5, color: '#A78BFA', fontVariantNumeric: 'tabular-nums' }}>{trashBusy}</span>}
            </div>
            {/* Tout restaurer dans UN dossier choisi (au lieu du dossier d'origine de chaque média) */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12.5, color: '#A1A1AA' }}>Tout restaurer dans</span>
              <select value={trashDest} disabled={!!trashBusy || !tv.length} style={{ ...FIELD_SM, minWidth: 220 }}
                onChange={async e => {
                  const v = e.target.value
                  if (v !== '__new__') { setTrashDest(v); return }
                  const n = await promptDialog({ title: 'Nouveau dossier', placeholder: 'Nom du dossier', confirmLabel: 'Choisir' })
                  if (n && n.trim()) setTrashDest(normPath(n.trim()))
                }}>
                <option value="">— choisir un dossier —</option>
                <BankFolderOptions folders={[...new Set([...folderTree([...items.map(i => i.folder), ...folderNames]).map(t => t.path), ...(trashDest ? [trashDest] : [])])]} models={modelRoots} />
                <option value="__new__">+ Nouveau dossier…</option>
              </select>
              <Btn theme={theme} sm tone="primary" label={`Restaurer ${tv.length} ici`} disabled={!!trashBusy || !tv.length || !trashDest}
                onClick={async () => { await restoreMedia(tv.map(t => t.id), trashDest); setShowTrash(false) }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', minHeight: 0, margin: '0 -6px', padding: '0 6px' }}>
              {tv.slice(0, 200).map(t => {
                const days = t.deleted_at ? Math.max(0, 7 - Math.floor((Date.now() - new Date(t.deleted_at).getTime()) / 86400000)) : 7
                return (
                  <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 8px 7px 14px', borderRadius: 12, background: '#151517', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <span data-no-tr style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: '#EDEDEF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                    <span style={{ fontSize: 11.5, color: '#7C7C86', fontVariantNumeric: 'tabular-nums' }}>purge dans {days}j</span>
                    <Btn theme={theme} sm tone="quiet" label="Restaurer" onClick={() => restoreMedia([t.id])} />
                    <button onClick={async () => { if (await confirmDialog({ title: 'Supprimer définitivement ce média ?', confirmLabel: 'Supprimer', danger: true })) purgeMedia([t]) }} title="Supprimer définitivement" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 6, background: 'none', border: 'none', color: '#F87171', fontWeight: 500, fontSize: 16, cursor: 'pointer' }}>×</button>
                  </div>
                )
              })}
              {tv.length > 200 && <span style={{ padding: '8px 4px', fontSize: 12.5, color: '#7C7C86' }}>{`+ ${tv.length - 200} autre(s) — utilise « Tout restaurer » ou « Vider définitivement ».`}</span>}
            </div>
          </div>
        </div>,
        document.body,
      )}
      {dragFiles && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 80, display: 'flex', alignItems: 'center', justifyContent: 'center',
          borderRadius: 8, border: `1px dashed rgba(${theme.tone},0.6)`, background: 'rgba(10,10,11,0.85)', pointerEvents: 'none',
        }}>
          <div style={{ textAlign: 'center', color: '#EDEDEF' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10, color: theme.accentText }}><Icon d="M12 3v12|M7 10l5 5 5-5|M4 21h16" size={24} /></div>
            <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.015em' }}>Dépose pour importer</div>
            <div style={{ fontSize: 13, color: '#8B8B94', marginTop: 4 }}>Vidéos, images, sons ou ZIP{!SPECIAL_F.has(folder) ? ` → dossier « ${folder} »` : spaceOn ? ` → dossier « ${space} »` : ''}</div>
          </div>
        </div>
      )}
      {/* En-tête */}
      <PageHeader title="Banque"
        kicker={loading || total === 0 ? 'Ton contenu' : <>{`${counts.video} vidéo(s) · ${counts.image} image(s) · ${counts.audio} son(s) · ${captions.length} légende(s)`}{neverPublished > 0 && <span style={{ color: '#A78BFA' }}>{` · ${neverPublished} jamais publié(s)`}</span>}</>}
        sub="Toutes tes vidéos, images, sons et légendes, rangés par dossier. Glisse des fichiers (ou un dossier ZIP) n’importe où sur la page pour les importer."

        actions={<>
          {trash.length > 0 && <Btn label={`Corbeille (${trash.length})`} theme={theme} icon="M3 6h18|M8 6V4h8v2|M6 6l1 14h10l1-14" onClick={() => setShowTrash(true)} />}
          {partner && <Btn label={`Banque ${partner.name}`} theme={theme} icon="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7|M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" onClick={() => setPartnerOpen(true)} />}
          <Btn label="Actualiser" theme={theme} icon="M21 2v6h-6|M3 12a9 9 0 0 1 15-6.7L21 8|M3 22v-6h6|M21 12a9 9 0 0 1-15 6.7L3 16" onClick={load} />
          <Btn label={uploading ? uploading : "Importer"} theme={theme} tone="primary" icon="M12 5v14|M5 12h14" disabled={!!uploading} onClick={() => fileRef.current?.click()} />
        </>} />

      {/* Espace utilisé (limite de l'abonnement) + fichiers vides à nettoyer */}
      {(usage || broken.length > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          {usage && (() => {
            const pct = usage.quota ? Math.min(100, Math.round((usage.used / usage.quota) * 100)) : 0
            const col = pct >= 100 ? '#F87171' : pct >= 80 ? '#FBBF24' : theme.accent
            return (
              <div title={usage.quota ? `Abonnement ${PLAN_LABEL[usage.plan] ?? usage.plan} · corbeille comprise` : 'Espace illimité'} style={{ flex: '1 1 280px', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: 16, background: '#0F0F11', border: `1px solid ${pct >= 80 ? col + '66' : 'rgba(255,255,255,0.07)'}` }}>
                <span style={{ display: 'flex', color: col }}><Icon d="M21 5c0 1.7-4 3-9 3S3 6.7 3 5s4-3 9-3 9 1.3 9 3z|M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5|M3 12c0 1.7 4 3 9 3s9-1.3 9-3" size={15} /></span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5 }}>
                    <span style={{ color: '#EDEDEF', fontWeight: 600 }}>{usage.quota ? `${fmtBytes(usage.used)} / ${fmtBytes(usage.quota)}` : `${fmtBytes(usage.used)} · illimité`}</span>
                    <span style={{ color: pct >= 80 ? col : '#71717A' }}>{usage.quota ? (pct >= 100 ? 'Espace plein — envois bloqués' : pct >= 80 ? `${pct} % · bientôt plein` : `${pct} %`) : ''}</span>
                  </span>
                  {usage.quota !== null && <span style={{ height: 7, borderRadius: 99, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${Math.max(2, pct)}%`, background: pct >= 80 ? col : 'linear-gradient(90deg,#8B5CF6,#EC4899)', borderRadius: 99, transition: 'width .4s ease' }} /></span>}
                </span>
              </div>
            )
          })()}
          {broken.length > 0 && (
            <div style={{ flex: '1 1 280px', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 16, background: 'rgba(248,113,113,0.07)', border: '1px solid rgba(248,113,113,0.3)' }}>
              <span style={{ flex: 1, fontSize: 12.5, color: '#FCA5A5' }}>{broken.length} fichier(s) vide(s) : leur fichier n’existe plus.</span>
              <Btn theme={theme} sm tone="danger" label="Nettoyer" onClick={() => void cleanBroken()} />
            </div>
          )}
        </div>
      )}

      <UnderlineTabs<TabKey | 'models'> value={tab === 'media' && bankMode === 'models' ? 'models' : tab}
        onChange={k => { if (k === 'models' || k === 'media') { setTab('media'); setBankMode(k === 'models' ? 'models' : 'main') } else setTab(k); setFolder('Tous') }}
        items={TABS.map(t => ({ k: t.k, l: t.l, n: loading ? undefined : t.n, icon: t.k === 'models' ? 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0' : t.k === 'media' ? 'M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z' : t.k === 'pool' ? 'M4 6h16|M4 12h16|M4 18h10' : 'M4 7V4h16v3|M9 20h6|M12 4v16' }))} />

      <input ref={logoInput} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; const t = logoTarget.current; e.target.value = ''; if (f && t) void setFolderLogo(t, f) }} />
      {tab === 'media' && (mixedPiles.length > 0 || splitRun) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '0 0 12px', padding: '10px 14px', borderRadius: 10, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.3)', fontSize: 13, color: '#FDE68A' }}>
          <span>{splitRun
            ? `Séparation des vidéos… ${splitRun.done} / ${splitRun.total}`
            : `⚠ ${mixedPiles.length} nom(s) porté(s) par plusieurs vidéos différentes : leurs copies sont mélangées dans la même pile.`}</span>
          {!splitRun && (
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}
              title="Chaque vidéo reçoit un nom à elle (« nom (2) », « nom (3) »…) et chaque copie est rangée avec sa vidéo, reconnue à l’image. Une copie qu’on ne reconnaît pas avec certitude reste sous l’ancien nom. Seuls des noms changent : aucun fichier n’est modifié ni supprimé.">
              <Btn theme={theme} sm tone="primary" label="Séparer les vidéos" onClick={() => void splitMixed()} />
            </span>
          )}
        </div>
      )}
      {tab === 'media' && undoDel && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '0 0 12px', padding: '10px 14px', borderRadius: 10, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.3)', fontSize: 13, color: '#FDE68A' }}>
          <span>{`Dossier « ${leafOf(undoDel.name)} » supprimé — ses ${undoDel.moves.length} média(s) n’ont pas été effacés.`}</span>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <Btn theme={theme} sm tone="primary" label="↩ Annuler la suppression" onClick={() => void undoDeleteFolder()} />
            <Btn theme={theme} sm tone="ghost" label="OK" onClick={() => { setUndoDel(null); try { localStorage.removeItem('sf-bank-undo-del') } catch { /* noop */ } }} />
          </span>
        </div>
      )}
      {tab === 'media' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '0 0 12px' }}>
          {/* Onglet Modèles : menu déroulant marché → modèle ; chaque modèle = sa propre banque */}
          {bankMode === 'models' && (() => {
            const hue = (n: string) => [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)
            const flag = (k: ModelMarket) => MODEL_MARKETS.find(x => x.k === k)?.label.split(' ')[0] ?? ''
            const avatar = (m: string, size = 22) => folderLogos[m] ? <img src={folderLogos[m]} alt="" style={{ width: size, height: size, flex: 'none', borderRadius: 99, objectFit: 'cover' }} /> : <span style={{ width: size, height: size, flex: 'none', borderRadius: 99, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.48, fontWeight: 700, color: '#fff', background: `linear-gradient(135deg, hsl(${hue(m)} 70% 62%), hsl(${(hue(m) + 40) % 360} 70% 48%))` }}>{m.slice(0, 1).toUpperCase()}</span>
            const count = (m: string) => items.filter(i => isWithin(i.folder, m)).length
            const real = models.filter(m => m !== COMMON_SPACE)
            const groups = groupModelsByMarket(real, m => modelMkts[m] ?? [], m => otherBanks.has(m))
            const cur = spaceOn ? space : null
            const curMkt = null as null | { label: string }
            const row = (on: boolean): CSSProperties => ({ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 36, padding: '6px 10px', borderRadius: 8, border: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 13, background: on ? 'rgba(139,124,246,0.16)' : 'transparent', color: on ? '#DDD6FE' : '#E4E4E7' })
            const pick = (sp: string) => { setSpace(sp); setFolder('Tous'); setModelMenu(false); try { localStorage.setItem('sf-bank-model', sp) } catch { /* noop */ } }
            return (
              <div style={{ position: 'relative' }}>
                <button type="button" onClick={() => setModelMenu(o => !o)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 10, height: 38, minWidth: 220, padding: '0 12px 0 8px', borderRadius: 10, cursor: 'pointer', background: '#141416', border: `1px solid ${cur || curMkt ? 'rgba(139,124,246,0.55)' : 'rgba(255,255,255,0.1)'}`, color: '#F4F4F5', fontSize: 13.5, fontWeight: 600 }}>
                  {cur ? avatar(cur, 24) : <span style={{ width: 24, height: 24, borderRadius: 99, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#1F1F23', fontSize: 13 }}>{curMkt ? curMkt.label.split(' ')[0] : '🗂'}</span>}
                  <span data-no-tr={cur ? true : undefined} style={{ flex: 1, textAlign: 'left' }}>{cur ?? 'Choisir une modèle'}</span>
                  {cur && (modelMkts[cur] ?? []).length > 0 && <span style={{ fontSize: 12 }}>{(modelMkts[cur] ?? []).map(flag).join('')}</span>}
                  <span style={{ color: '#8B8B94', fontSize: 11, transform: modelMenu ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▼</span>
                </button>
                {modelMenu && <>
                  <div onClick={() => setModelMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 70 }} />
                  <div style={{ position: 'absolute', top: 44, left: 0, zIndex: 71, width: 300, maxHeight: 440, overflowY: 'auto', padding: 6, borderRadius: 12, background: '#161618', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 60px -16px rgba(0,0,0,0.85)' }}>
                    {MODEL_MARKETS.some(mk => real.some(m => (modelMkts[m] ?? []).includes(mk.k))) && (
                      <div style={{ display: 'flex', gap: 4, padding: '2px 4px 6px' }}>
                        {([['all', 'Tous'], ...MODEL_MARKETS.map(m => [m.k, m.label.split(' ')[0]])] as [string, string][]).map(([k, l]) => (
                          <button key={k} type="button" onClick={() => setMktF(k as 'all' | ModelMarket)} style={{ flex: 1, height: 28, borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: 600, background: mktF === k ? 'rgba(139,124,246,0.18)' : '#1C1C1F', color: mktF === k ? '#DDD6FE' : '#A1A1AA' }}>{l}</button>
                        ))}
                      </div>
                    )}
                    {!real.length && <div style={{ padding: '10px', fontSize: 12.5, color: '#8B8B94' }}>Aucune modèle : crée la première ci-dessous.</div>}
                    {groups.filter(g => marketShows(g.label, mktF)).map(g => {
                      return (
                        <div key={g.label} style={{ marginTop: 6 }}>
                          <div style={{ padding: '4px 10px', fontSize: 11.5, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: '#8B8B94' }}>{g.label}</div>
                          {g.models.map(m => (
                            <button key={`${g.label}:${m}`} type="button" onClick={() => pick(m)} onContextMenu={e => { e.preventDefault(); setModelMenu(false); setModelForm({ edit: m, name: m, mkts: modelMkts[m] ?? [] }) }} style={row(cur === m)}>
                              {avatar(m)}<span data-no-tr style={{ flex: 1 }}>{m}</span><span style={{ color: '#6E6E78', fontSize: 12 }}>{count(m)}</span>
                            </button>
                          ))}
                        </div>
                      )
                    })}
                    <div style={{ height: 1, background: 'rgba(255,255,255,0.07)', margin: '6px 4px' }} />
                    <button type="button" onClick={() => { setModelMenu(false); setModelForm({ edit: null, name: '', mkts: mktF === 'all' ? [] : [mktF] }) }} style={row(false)}><span style={{ width: 22, textAlign: 'center' }}>＋</span>Nouvelle modèle</button>
                    <button type="button" onClick={() => { setModelMenu(false); setModelForm({ edit: null, name: '', mkts: [], other: true }) }} style={row(false)}><span style={{ width: 22, textAlign: 'center' }}>📁</span>Nouvelle banque hors modèle (Telegram…)</button>
                    {cur && <button type="button" onClick={() => { setModelMenu(false); setModelForm({ edit: cur, name: cur, mkts: modelMkts[cur] ?? [] }) }} style={row(false)}><span style={{ width: 22, textAlign: 'center' }}>⚙</span>{`Réglages de ${cur}`}</button>}
                    {!isCreator(org.role, org.perms) && <button type="button" onClick={() => { setModelMenu(false); setTplOpen((bankTpl.length ? bankTpl : templatePaths('', []).map(p => p.slice(1))).join('\n')) }} style={row(false)}><span style={{ width: 22, textAlign: 'center' }}>📐</span>Template des dossiers</button>}
                    {real.length > 0 && <button type="button" onClick={() => { setModelMenu(false); openArrange() }} style={row(false)}><span style={{ width: 22, textAlign: 'center' }}>🧭</span>Ranger les dossiers par modèle</button>}
                  </div>
                </>}
              </div>
            )
          })()}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#A1A1AA', cursor: 'pointer' }}>
              <input type="checkbox" checked={stackOn} onChange={e => { setStackOn(e.target.checked); try { localStorage.setItem('sf-bank-stack', e.target.checked ? '1' : '0') } catch { /* noop */ } }} />
              Empiler les copies
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#A1A1AA', cursor: 'pointer' }}>
              <input type="checkbox" checked={hidePosted} onChange={e => { setHidePosted(e.target.checked); try { localStorage.setItem('sf-bank-hideposted2', e.target.checked ? '1' : '0') } catch { /* noop */ } }} />
              Ranger les publiés à part{postedHidden > 0 && <span style={{ color: '#6E6E78' }}>{` (${postedHidden} masqués)`}</span>}
            </label>
          </span>
        </div>
      )}
      {modelForm && (
        <Modal theme={theme} title={modelForm.edit ? `${otherBanks.has(modelForm.edit) ? 'Banque' : 'Modèle'} « ${modelForm.edit} »` : modelForm.other ? 'Nouvelle banque hors modèle' : 'Nouvelle modèle'} onClose={() => setModelForm(null)}>
          {!modelForm.edit && <>
            <div style={{ fontSize: 12.5, color: '#A1A1AA', marginBottom: 6 }}>Nom</div>
            <input autoFocus value={modelForm.name} onChange={e => setModelForm(f => f && { ...f, name: e.target.value })} placeholder={modelForm.other ? 'Telegram' : 'Kenza'} style={{ ...FIELD, width: '100%' }} />
          </>}
          {(() => { const isOther = modelForm.other || (!!modelForm.edit && otherBanks.has(modelForm.edit)); return !isOther && <>
          <div style={{ fontSize: 12.5, color: '#A1A1AA', margin: '12px 0 6px' }}>Marchés (une modèle peut être sur plusieurs)</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {MODEL_MARKETS.map(m => {
              const on = modelForm.mkts.includes(m.k)
              return <button key={m.k} type="button" onClick={() => setModelForm(f => f && { ...f, mkts: toggleMarket(f.mkts, m.k) })}
                style={{ height: 32, padding: '0 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, fontWeight: 600, background: on ? 'rgba(139,124,246,0.16)' : '#161618', color: on ? '#C4B5FD' : '#D4D4D8', border: `1px solid ${on ? 'rgba(139,124,246,0.5)' : 'rgba(255,255,255,0.09)'}` }}>{m.label}</button>
            })}
          </div>
          <div style={{ fontSize: 12, color: '#6E6E78', marginTop: 8 }}>{modelForm.mkts.includes(UNIVERSAL) ? '🌍 Universelle : sur aucun marché en particulier, elle apparaît dans tous les marchés.' : '🌍 Universelle = sur aucun marché en particulier (elle apparaît dans tous les marchés).'}</div>
          {!modelForm.edit && <div style={{ fontSize: 12, color: '#6E6E78', marginTop: 12 }} data-no-tr>{`📁 ${templatePaths(cleanSeg(modelForm.name) || '…', bankTpl).join(' · ')}`}</div>}
          </> })()}
          {modelForm.other && !modelForm.edit && <div style={{ fontSize: 12, color: '#6E6E78', marginTop: 10 }}>Une banque à part, sans marché ni dossiers imposés (Telegram, contenu générique…).</div>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16, flexWrap: 'wrap' }}>
            {modelForm.edit && <Btn theme={theme} sm tone="ghost" label={folderLogos[modelForm.edit] ? '🖼 Changer le logo' : '🖼 Ajouter un logo'} onClick={() => { const m = modelForm.edit!; setModelForm(null); pickLogo(m) }} />}
            {modelForm.edit && !otherBanks.has(modelForm.edit) && <Btn theme={theme} sm tone="ghost" label="Ajouter les dossiers du template" onClick={() => { const m = modelForm.edit!; setModelForm(null); void applyTemplate([m]) }} />}
            {modelForm.edit && <Btn theme={theme} sm tone="danger" label="Retirer des modèles" onClick={() => { const m = modelForm.edit!; setModelForm(null); void removeModelSpace(m) }} />}
            <Btn theme={theme} sm tone="primary" label={modelForm.edit ? 'Enregistrer' : modelForm.other ? 'Créer la banque' : 'Créer la modèle'} disabled={!modelForm.edit && !cleanSeg(modelForm.name)}
              onClick={() => { const f = modelForm; setModelForm(null); if (f.edit) void saveModelMarkets(f.edit, f.mkts); else void createModelSpace(f.name, f.mkts, !!f.other) }} />
          </div>
        </Modal>
      )}
      {sendTo && (
        <Modal theme={theme} title={`Envoyer « ${leafOf(sendTo.src)} » vers une modèle`} onClose={() => setSendTo(null)}>
          <div style={{ fontSize: 12.5, color: '#A1A1AA', marginBottom: 6 }}>Modèle</div>
          <select value={sendTo.model} onChange={e => setSendTo(x => x && { ...x, model: e.target.value, dest: e.target.value })} style={{ ...FIELD, width: '100%' }}>
            {groupModelsByMarket(models, m => modelMkts[m] ?? []).map(g => (
              <optgroup key={g.label} label={g.label}>{g.models.map(m => <option key={`${g.label}:${m}`} value={m} data-no-tr>{m}</option>)}</optgroup>
            ))}
          </select>
          <div style={{ fontSize: 12.5, color: '#A1A1AA', margin: '12px 0 6px' }}>Dans</div>
          <select value={sendTo.dest} onChange={e => setSendTo(x => x && { ...x, dest: e.target.value })} style={{ ...FIELD, width: '100%' }}>
            {modelFolders(sendTo.model).filter(f => !isWithin(f, sendTo.src)).map(f => <option key={f} value={f} data-no-tr>{f.split('/').join(' › ')}</option>)}
          </select>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
            {([[false, `Garder le dossier « ${leafOf(sendTo.src)} » (il devient un sous-dossier)`], [true, 'Fusionner son contenu (ses fichiers et sous-dossiers vont directement dedans)']] as const).map(([v, l]) => (
              <label key={String(v)} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#E4E4E7', cursor: 'pointer' }}>
                <input type="radio" checked={sendTo.merge === v} onChange={() => setSendTo(x => x && { ...x, merge: v })} />{l}
              </label>
            ))}
          </div>
          <div style={{ fontSize: 12, color: '#6E6E78', marginTop: 10 }} data-no-tr>{`→ ${(sendTo.merge ? sendTo.dest : joinPath(sendTo.dest, leafOf(sendTo.src))).split('/').join(' › ')}`}</div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
            <Btn theme={theme} sm tone="ghost" label="Annuler" onClick={() => setSendTo(null)} />
            <Btn theme={theme} sm tone="primary" label="Envoyer" onClick={() => { const x = sendTo; setSendTo(null); void sendFolderToModel(x.src, x.dest, x.merge) }} />
          </div>
        </Modal>
      )}
      {tplOpen !== null && (
        <Modal theme={theme} title="Template des dossiers d’une modèle" onClose={() => setTplOpen(null)}>
          <p style={{ margin: '0 0 8px', fontSize: 12.5, color: '#A1A1AA' }}>Un dossier par ligne, « / » pour un sous-dossier (ex. « Reels/Originaux »). Créés automatiquement pour chaque nouvelle modèle. Partagé avec toute l’équipe.</p>
          <textarea data-no-tr value={tplOpen} onChange={e => setTplOpen(e.target.value)} rows={10} style={{ ...TEXTAREA, width: '100%', fontFamily: "'JetBrains Mono',monospace", fontSize: 12 }} />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, flexWrap: 'wrap' }}>
            <Btn theme={theme} sm tone="ghost" label="Appliquer aux modèles existantes" onClick={() => { const t = tplOpen; void saveTemplate(t).then(() => applyTemplate(models.filter(m => m !== COMMON_SPACE), parseTemplate(t))) }} />
            <Btn theme={theme} sm tone="primary" label="Enregistrer" onClick={() => void saveTemplate(tplOpen)} />
          </div>
        </Modal>
      )}
      {arrange && (
        <Modal theme={theme} title="Ranger par modèle" onClose={() => setArrange(null)}>
          <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#A1A1AA' }}>D’après le nom des dossiers. Décoche ce qui ne va pas, puis valide : les dossiers (et leurs médias) sont déplacés, rien n’est supprimé.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 360, overflowY: 'auto' }}>
            {arrange.map((a, k) => (
              <label key={a.src} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#E4E4E7', cursor: 'pointer' }}>
                <input type="checkbox" checked={a.on} onChange={e => setArrange(l => l && l.map((x, j) => j === k ? { ...x, on: e.target.checked } : x))} />
                <span data-no-tr>{a.src}</span><span style={{ color: '#6E6E78' }}>→</span><span data-no-tr style={{ color: '#C4B5FD' }}>{a.dest.split('/').join(' › ')}</span>
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
            <Btn theme={theme} sm tone="ghost" label="Annuler" onClick={() => setArrange(null)} />
            <Btn theme={theme} sm tone="primary" label={`Ranger ${arrange.filter(a => a.on).length} dossier(s)`} onClick={() => void applyArrange()} />
          </div>
        </Modal>
      )}

      {tab === 'pool' && <PoolManager orgId={currentOrg?.id ?? null} userId={user.id} onChanged={loadCaptions} />}

      {/* Corps : colonne Dossiers + grille */}
      <div style={{ display: tab === 'pool' ? 'none' : 'grid', gridTemplateColumns: narrow ? 'minmax(0,1fr)' : '240px minmax(0,1fr)', gap: 14, alignItems: 'start' }}>
        {/* Dossiers */}
        <Panel theme={theme}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 10px 10px 18px', minHeight: 56, boxSizing: 'border-box',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
          }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: '#F4F4F5', letterSpacing: '-0.02em' }}>Dossiers</span>
            <select value={folderSort} onChange={e => setFolderSort(e.target.value as 'name' | 'count' | 'recent')} title="Trier les dossiers"
              style={{ height: 26, padding: '0 4px', borderRadius: 6, background: '#161618', border: '1px solid rgba(255,255,255,0.09)', color: '#A1A1AA', fontSize: 11.5, cursor: 'pointer' }}>
              <option value="name" style={{ background: '#161618' }}>A → Z</option>
              <option value="count" style={{ background: '#161618' }}>Plus remplis</option>
              <option value="recent" style={{ background: '#161618' }}>Récents</option>
            </select>
            <span style={{ marginLeft: 'auto' }}>
              <Btn theme={theme} sm tone="quiet" icon="M12 5v14|M5 12h14" label="Nouveau dossier" onClick={() => openNewFolder(isRealFolder(folder) ? folder : spaceOn ? space : null)} />
            </span>
          </div>
          <div style={{ padding: 6 }}>
            {visibleFolders.map(f => {
              const on = folder === f.n
              return (
                <button
                  key={f.n}
                  title={f.n}
                  onClick={() => setFolder(f.n)}
                  onContextMenu={e => { if (!SPECIAL_F.has(f.n)) { e.preventDefault(); setFolderCtx({ x: e.clientX, y: e.clientY, name: f.n }) } }}
                  draggable={f.n !== 'Tous' && !f.special}
                  onDragStart={e => { if (f.n !== 'Tous' && !f.special) { e.dataTransfer.setData('text/sf-folder', f.n); e.dataTransfer.effectAllowed = 'move' } }}
                  onDragOver={e => { if (!f.special && (f.n !== 'Tous' || e.dataTransfer.types.includes('text/sf-folder'))) { e.preventDefault(); setDragOver(f.n) } }}
                  onDragLeave={() => setDragOver(d => d === f.n ? null : d)}
                  onDrop={e => {
                    e.preventDefault(); setDragOver(null)
                    const dir = e.dataTransfer.getData('text/sf-folder')
                    if (dir) { void moveFolderInto(dir, f.n === 'Tous' ? null : f.n); return }
                    const id = e.dataTransfer.getData('text/plain'); if (id) dropOnFolder(f.n, id)
                  }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%', height: 36, padding: `0 12px 0 ${6 + f.depth * 16}px`, borderRadius: 10,
                    border: 'none', cursor: 'pointer', textAlign: 'left', boxSizing: 'border-box',
                    outline: dragOver === f.n ? `1px dashed ${theme.selEdge}` : 'none', outlineOffset: -3,
                    background: dragOver === f.n ? theme.selBg : on ? 'rgba(255,255,255,0.08)' : 'transparent', transition: 'background .12s ease',
                  }}
                  onMouseEnter={e => { if (!on) e.currentTarget.style.background = 'rgba(255,255,255,0.03)' }}
                  onMouseLeave={e => { if (dragOver !== f.n) e.currentTarget.style.background = on ? 'rgba(255,255,255,0.06)' : 'transparent' }}
                >
                  {/* chevron : replier / déplier les sous-dossiers */}
                  <span role={f.hasChildren ? 'button' : undefined} aria-label={f.hasChildren ? (collapsed.has(f.n) ? 'Déplier' : 'Replier') : undefined}
                    onClick={e => { if (!f.hasChildren) return; e.stopPropagation(); toggleCollapsed(f.n) }}
                    style={{ width: 14, display: 'flex', justifyContent: 'center', color: '#7C7C86', cursor: f.hasChildren ? 'pointer' : 'inherit', transform: f.hasChildren && !collapsed.has(f.n) ? 'rotate(90deg)' : 'none', transition: 'transform .15s ease', flexShrink: 0 }}>
                    {f.hasChildren && <Icon d="M9 6l6 6-6 6" size={11} sw={2.2} />}
                  </span>
                  {folderLogos[f.n] ? <img src={folderLogos[f.n]} alt="" style={{ width: 18, height: 18, borderRadius: 99, objectFit: 'cover', flex: 'none' }} /> : <span style={{ display: 'flex', color: f.n === '★ Favoris' ? '#FBBF24' : f.special ? '#4ADE80' : on ? theme.accentText : '#71717A' }}>
                    <Icon d={f.n === '★ Favoris' ? 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z' : f.special ? 'M12 2v20|M2 12h20' : 'M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z'} size={13} />
                  </span>}
                  <span style={{
                    flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: on ? 650 : 550,
                    color: on ? '#F4F4F5' : '#A1A1AA',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>{f.label}{models.includes(f.n) && (modelMkts[f.n] ?? []).length > 0 && <span style={{ marginLeft: 6, fontSize: 11 }}>{(modelMkts[f.n] ?? []).map(k => MODEL_MARKETS.find(x => x.k === k)?.label.split(' ')[0] ?? '').join('')}</span>}{favFolders.has(f.n) && <span style={{ color: '#FBBF24', marginLeft: 5 }}>★</span>}</span>
                  <span style={{
                    fontSize: 11.5, fontVariantNumeric: 'tabular-nums',
                    color: on ? '#A1A1AA' : '#5A5A63',
                  }}>{f.c}</span>
                </button>
              )
            })}
          </div>
        </Panel>

        {/* Grille */}
        <Panel theme={theme}>
          {/* Barre d'outils : onglets de type + recherche + tri */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', minHeight: 56, boxSizing: 'border-box',
            borderBottom: '1px solid rgba(255,255,255,0.06)', flexWrap: 'wrap',
          }}>
            <span style={{
              ...FIELD_SM, width: 'auto', display: 'flex', alignItems: 'center', gap: 8, height: 34,
              flex: '0 1 240px', minWidth: 150,
              border: `1px solid ${q ? theme.selEdge : 'rgba(255,255,255,0.09)'}`,
              transition: 'border-color .12s ease',
            }}>
              <span style={{ display: 'flex', color: q ? theme.accentText : '#71717A', flexShrink: 0 }}>
                <Icon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M20 20l-4.35-4.35" size={12} sw={2} />
              </span>
              <input
                type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher…"
                style={{ flex: 1, minWidth: 0, border: 'none', background: 'none', outline: 'none', color: '#EDEDEF', fontSize: 12.5 }}
              />
            </span>

            {tab === 'media' && <Segmented<KindFilter> value={kindF} onChange={k => setKindF(k)} options={KIND_FILTERS} />}
            <Segmented<SortKey> value={sort} onChange={setSort} options={SORTS.map(s => ({ v: s.k, l: s.l }))} />

            {tab !== 'caption' && shown.length > 0 && (() => {
              const allSel = shown.every(m => sel.has(m.id))
              return (
                <button onClick={() => setSel(allSel ? new Set() : new Set(shown.map(m => m.id)))}
                  style={{ marginLeft: 'auto', height: 32, padding: '0 12px', borderRadius: 9, cursor: 'pointer', border: `1px solid ${allSel ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.09)'}`, background: allSel ? 'rgba(255,255,255,0.08)' : '#151517', color: allSel ? '#F4F4F5' : '#A1A1AA', fontSize: 12.5, fontWeight: 650, whiteSpace: 'nowrap' }}>
                  {allSel ? 'Tout désélectionner' : `Tout sélectionner (${shown.length})`}
                </button>
              )
            })()}

            <span style={{ marginLeft: (tab !== 'caption' && shown.length > 0) ? 12 : 'auto', fontSize: 12, color: '#7C7C86', fontVariantNumeric: 'tabular-nums' }}>
              {loading ? <Skeleton w={72} h={10} style={{ display: 'inline-block', verticalAlign: 'middle' }} /> : sel.size ? `${sel.size} sélectionnée${sel.size > 1 ? 's' : ''}` : `${folder.split('/').join(' › ')} · ${shown.length} affichée${shown.length > 1 ? 's' : ''}`}
            </span>
          </div>

          {/* Contenu */}
          {tab === 'caption' ? (
            <div style={{ padding: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, color: '#8B8B94' }}>Des légendes réutilisables pour tes posts et stories.</span>
                <span style={{ marginLeft: 'auto' }}><Btn label="Nouvelle légende" theme={theme} sm tone="primary" icon="M12 5v14|M5 12h14" onClick={() => { setCapTitle(''); setCapContent(''); setCapOpen(true) }} /></span>
              </div>
              {captions.length === 0 ? (
                <Empty icon="M4 7V4h16v3|M9 20h6|M12 4v16" title="Aucune légende" text="Crée des légendes prêtes à coller dans tes publications." action={<Btn label="Nouvelle légende" theme={theme} sm tone="primary" onClick={() => setCapOpen(true)} />} />
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(280px,100%),1fr))', gap: 12 }}>
                  {captions.map(c => (
                    <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 16, borderRadius: 16, background: '#141416', border: '1px solid rgba(255,255,255,0.07)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#EDEDEF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title || 'Légende'}</span>
                        <button onClick={() => deleteCaption(c.id)} title="Supprimer" style={{ marginLeft: 'auto', display: 'flex', width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 6, border: 'none', background: 'transparent', color: '#7C7C86', cursor: 'pointer' }}><Icon d="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6" size={13} /></button>
                      </div>
                      <div style={{ fontSize: 12.5, lineHeight: 1.6, color: '#A1A1AA', whiteSpace: 'pre-wrap', maxHeight: 110, overflow: 'hidden' }}>{c.content}</div>
                      <button onClick={() => { navigator.clipboard?.writeText(c.content); toast('Légende copiée.', 'ok') }} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', borderRadius: 9, border: '1px solid rgba(255,255,255,0.1)', background: '#1A1A1D', color: '#F4F4F5', fontSize: 12.5, fontWeight: 650, cursor: 'pointer' }}><Icon d="M9 9h11v11H9z|M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" size={12} />Copier</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : loading ? (
            <div aria-busy="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gap: 12, padding: 16 }}>
              {Array.from({ length: 10 }, (_, i) => <Skeleton key={i} h={240} r={14} />)}
            </div>
          ) : error ? (
            <div style={{ padding: '40px 16px', textAlign: 'center', fontSize: 13, color: '#F87171' }}>{error}</div>
          ) : total === 0 ? (
            <Empty
              icon="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z"
              title="Importe tes vidéos"
              text="Ta banque est vide. Importe des vidéos et des images pour les réutiliser dans tes posts et tes stories."
              action={<Btn label={uploading ? uploading : "Importer"} theme={theme} tone="primary" icon="M12 5v14|M5 12h14" disabled={!!uploading} onClick={() => fileRef.current?.click()} />}
            />
          ) : shown.length === 0 ? (
            <Empty
              icon="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M8 12h8"
              title="Aucun résultat"
              text="Rien ne correspond à cette recherche."
              action={<Btn label="Réinitialiser" theme={theme} sm onClick={() => { setQ(''); setFolder('Tous') }} />}
            />
          ) : (
            <div ref={gridRef}
              onPointerDown={onGridPointerDown} onPointerMove={onGridPointerMove} onPointerUp={endGesture} onPointerCancel={endGesture} onPointerLeave={e => { if (gesture.current?.kind !== 'band') return; if (e.buttons === 0) endGesture() }}
              onClickCapture={onGridClickCapture}
              onContextMenuCapture={e => { if (suppressClick.current || gesture.current?.kind === 'paint') { e.preventDefault(); e.stopPropagation() } }}
              style={{
              display: 'grid', gridTemplateColumns: `repeat(auto-fill,minmax(${narrow ? 110 : 140}px,1fr))`,
              gap: 12, padding: 16, WebkitUserSelect: 'none', userSelect: 'none',
            }}>
              {rendered.map((i, idx) => (
                // tuiles hors écran ni dessinées ni mises en page (la grille grandit au défilement : des milliers de
                // tuiles en fin de journée) — audit du 07/12/2026
                <div key={i.id} style={{ position: 'relative', minWidth: 0, display: 'grid', contentVisibility: 'auto', containIntrinsicSize: 'auto 300px' }}>
                <Tile
                  key={i.id} idx={idx} selecting={selecting} item={i} type={inferType(i)} showKind={kindF === 'all'} onFav={() => void toggleFav(i)} thumb={thumbFor(i)} media={mediaFor(i)} broken={isBroken(i)}
                  on={sel.has(i.id)} theme={theme} onToggle={(e) => toggleAt(idx, i.id, e.shiftKey)}
                  onDragStart={e => e.dataTransfer.setData('text/plain', i.id)}
                  onOpen={() => openPlayer(i)}
                  onContextMenu={e => { e.preventDefault(); setCtx({ x: e.clientX, y: e.clientY, item: i }) }}
                  onStale={() => void refreshLinks(i)}
                  suspend={!!player}
                />
                {(stacked.size.get(i.id) ?? 0) <= 1 && (i.tags ?? []).includes('spoof-src') && (
                  <span title="Original spoofé : plus aucune copie — sélectionne-le puis « Spoofer en copies »" style={{ position: 'absolute', left: 8, top: 40, zIndex: 3, height: 22, padding: '0 8px', display: 'inline-flex', alignItems: 'center', borderRadius: 99, fontSize: 11, fontWeight: 700, border: '1px solid rgba(251,191,36,0.5)', background: 'rgba(30,22,6,0.85)', color: '#FCD34D' }}>⚠ 0 copie</span>
                )}
                {(stacked.size.get(i.id) ?? 0) > 1 && (() => {
                  const k = stacked.keyOf.get(i.id)!, open = openStacks.has(k), n = stacked.size.get(i.id)!
                  return (
                    <button type="button" title={open ? 'Replier les copies' : 'Voir les copies spoofées'}
                      onClick={e => { e.stopPropagation(); setOpenStacks(o => { const x = new Set(o); if (x.has(k)) x.delete(k); else x.add(k); return x }) }}
                      style={{ position: 'absolute', left: 8, top: 40, zIndex: 3, height: 22, padding: '0 8px', borderRadius: 99, cursor: 'pointer', fontSize: 11, fontWeight: 600, border: '1px solid rgba(255,255,255,0.18)', background: open ? 'rgba(139,124,246,0.85)' : 'rgba(10,10,11,0.78)', color: '#fff', backdropFilter: 'blur(6px)' }}>
                      {open ? `▾ ${n} versions` : n > 2 ? `⧉ ${n - 1} copies` : '⧉ 1 copie'}
                    </button>
                  )
                })()}
                </div>
              ))}
              {limit < shown.length && <div ref={moreRef} style={{ gridColumn: '1 / -1', height: 1 }} />}
            </div>
          )}
        </Panel>
      </div>
      {band && createPortal(<div aria-hidden style={{ position: 'fixed', left: band.x, top: band.y, width: band.w, height: band.h, zIndex: 80, pointerEvents: 'none', borderRadius: 4, border: `1px solid ${theme.accent}`, background: `rgba(${theme.tone},0.12)` }} />, document.body)}

      {/* Barre d'actions groupées (sticky) */}
      {sel.size > 0 && (
        <div style={{
          position: 'sticky', bottom: 14, marginTop: 14, zIndex: 40, display: 'flex',
          alignItems: 'center', gap: 8, padding: '9px 9px 9px 18px', borderRadius: 16,
          background: 'rgba(22,22,24,0.88)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 24px 60px -16px rgba(0,0,0,0.8)', flexWrap: 'wrap',
          animation: 'aPop .22s cubic-bezier(0.16,1,0.3,1) both',
        }}>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#EDEDEF', fontVariantNumeric: 'tabular-nums' }}>{sel.size}</span>
            <span style={{ fontSize: 12.5, fontWeight: 400, color: '#8B8B94' }}>sélectionnée{sel.size > 1 ? 's' : ''}</span>
          </span>
          <span style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.08)', margin: '0 4px' }} />
          <Btn label={isCloud ? 'Publier' : 'Mass Posting'} theme={theme} sm tone="primary" icon="M22 2L11 13|M22 2l-7 20-4-9-9-4 20-7z" onClick={() => onNavigate?.('publish')} />
          {sel.size === 1 && <Btn label="Description" theme={theme} sm icon="M4 7V4h16v3|M9 20h6|M12 4v16" onClick={openDesc} />}
          {selKinds.size === 1 && !selKinds.has('audio') && <Btn label="Remixer" theme={theme} sm icon="M16 3h5v5|M4 20L21 3|M21 16v5h-5|M15 15l6 6" onClick={() => { if (onNavigate) openTool(onNavigate, 'studio', { tool: selKinds.has('image') ? 'imgspoof' : 'remix', ids: [...sel] }) }} />}
          {(() => { const allFav = [...sel].every(id => { const it = items.find(x => x.id === id); return it ? isFav(it) : true }); return <Btn label={allFav ? '☆ Retirer des favoris' : '★ Favoris'} theme={theme} sm onClick={() => void setFavMany([...sel], !allFav)} /> })()}
          <Btn label="Déplacer" theme={theme} sm icon="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z" onClick={() => { setMoveMode('move'); setMoveOpen(true) }} />
          <Btn label="Dupliquer" theme={theme} sm icon="M8 8h12v12H8z|M4 16V4h12" onClick={() => { setMoveMode('copy'); setMoveOpen(true) }} />
          {!selKinds.has('audio') && <Btn label="Spoofer en copies" theme={theme} sm icon="M8 8h12v12H8z|M4 16V4h12|M14 11v6|M11 14h6" onClick={() => setSpoofIds([...sel])} />}
          <Btn label="Télécharger" theme={theme} sm icon="M12 3v12|M7 10l5 5 5-5|M4 21h16" onClick={() => downloadMedia([...sel])} />
          {partner && <Btn label={`Envoyer vers ${partner.name}`} theme={theme} sm icon="M22 2L11 13|M22 2l-7 20-4-9-9-4 20-7z" onClick={() => setSendIds([...sel])} />}
          <Btn label="Supprimer" theme={theme} sm tone="danger" icon="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6" onClick={() => setConfirmDel([...sel])} />
          {(() => {
            // copies empilées : supprime d'un coup TOUTES les copies (« · copie N ») des piles sélectionnées — l'original reste
            const keys = new Set(shownAll.filter(m => sel.has(m.id)).map(m => `${m.folder ?? ''}|${baseTitle(m.title)}`))
            const copies = shownAll.filter(m => keys.has(`${m.folder ?? ''}|${baseTitle(m.title)}`) && / · copie \d+/i.test(m.title ?? '')).map(m => m.id)
            return copies.length > 0 && copies.some(id => !sel.has(id)) ? <Btn label={`Supprimer toutes les copies (${copies.length})`} theme={theme} sm tone="danger" icon="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6" onClick={() => setConfirmDel(copies)} /> : null
          })()}
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            {sel.size < shown.length && <Btn label={`Tout sélectionner (${shown.length})`} theme={theme} sm tone="ghost" onClick={() => setSel(new Set(shown.map(m => m.id)))} />}
            <Btn label="Désélectionner" theme={theme} sm tone="quiet" onClick={() => setSel(new Set())} />
          </span>
          <span style={{ flexBasis: '100%', fontSize: 11.5, color: '#7C7C86' }}>Astuce : clique ou glisse sur les vignettes pour en cocher plusieurs · rectangle sur un espace vide · Ctrl+A tout · Suppr supprime · Échap annule</span>
        </div>
      )}

      {notice && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, padding: '10px 12px', borderRadius: 6, background: '#161618', border: '1px solid rgba(255,255,255,0.09)', fontSize: 12.5, color: '#EDEDEF' }}>
          <span style={{ flex: 1, minWidth: 0 }}>{notice}</span>
          {dlBusy && <Btn theme={theme} sm tone="quiet" label="Annuler" onClick={() => dlAbort.current?.abort()} />}
        </div>
      )}

      {partner && partnerOpen && (
        <PartnerBankModal theme={theme} orgId={currentOrg?.id ?? null} partner={partner} myFolders={folders.filter(f => !f.special && f.n !== 'Tous').map(f => f.n)}
          onImported={load} onClose={() => setPartnerOpen(false)} />
      )}
      {partner && sendIds && (
        <SendToPartnerModal theme={theme} orgId={currentOrg?.id ?? null} partner={partner} ids={sendIds}
          defaultFolder={!SPECIAL_F.has(folder) ? folder : 'ScaleFlow'} onClose={() => setSendIds(null)} />
      )}
      {spoofIds && <BankSpoof theme={theme} orgId={currentOrg?.id ?? null}
        items={spoofIds.map(id => items.find(x => x.id === id)).filter((x): x is ContentItem => !!x).map(x => ({ id: x.id, title: x.title, kind: inferType(x) === 'image' ? 'image' as const : 'video' as const }))}
        folders={folderTree([...items.map(i => i.folder), ...folderNames]).map(t => t.path)} models={modelRoots}
        onClose={() => setSpoofIds(null)} onDone={() => void load()} />}
      {moveOpen && (
        <Modal theme={theme} title={moveMode === 'copy' ? `Dupliquer ${sel.size} média(s)` : `Déplacer ${sel.size} média(s)`} sub={moveMode === 'copy' ? 'Une copie va dans le dossier choisi, l’original reste où il est.' : 'Choisis un dossier ou crée-en un.'} icon="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z"
          onClose={() => setMoveOpen(false)}
          footer={<>
            <Btn theme={theme} tone="quiet" label="Annuler" onClick={() => setMoveOpen(false)} />
            <Btn theme={theme} tone="primary" label={moving ? (moveMode === 'copy' ? 'Duplication…' : 'Déplacement…') : (moveMode === 'copy' ? 'Dupliquer ici' : 'Déplacer ici')} disabled={moving || !newFolder.trim()} onClick={() => doMove(newFolder)} />
          </>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Segmented<'move' | 'copy'> value={moveMode} onChange={setMoveMode} options={[{ v: 'move', l: 'Déplacer' }, { v: 'copy', l: 'Dupliquer' }]} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 340, overflowY: 'auto' }}>
              {moveFolders.map(f => (
                <button key={f.n} title={f.n} onClick={() => doMove(f.n)} disabled={moving} style={{ display: 'flex', alignItems: 'center', gap: 10, width: `calc(100% - ${f.depth * 18}px)`, marginLeft: f.depth * 18, height: 36, padding: '0 12px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)', background: '#161618', color: '#EDEDEF', fontSize: 13, fontWeight: 500, cursor: 'pointer', textAlign: 'left', flexShrink: 0, boxSizing: 'border-box' }}>
                  <span style={{ color: '#8B8B94', display: 'flex' }}><Icon d="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z" size={14} /></span>{f.label}
                </button>
              ))}
              {otherMoveFolders.length > 0 && <div style={{ margin: '10px 0 2px', fontSize: 11.5, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: '#8B8B94' }}>{bankMode === 'main' ? '👤 Banques des modèles' : 'Autres banques'}</div>}
              {otherMoveFolders.map(f => (
                <button key={`o-${f.n}`} title={f.n} onClick={() => doMove(f.n)} disabled={moving} style={{ display: 'flex', alignItems: 'center', gap: 10, width: `calc(100% - ${f.depth * 18}px)`, marginLeft: f.depth * 18, height: 36, padding: '0 12px', borderRadius: 6, border: `1px solid ${f.depth === 0 && f.model ? 'rgba(167,139,250,0.35)' : 'rgba(255,255,255,0.08)'}`, background: '#161618', color: '#EDEDEF', fontSize: 13, fontWeight: f.depth === 0 ? 650 : 500, cursor: 'pointer', textAlign: 'left', flexShrink: 0, boxSizing: 'border-box' }}>
                  <span style={{ color: f.model ? '#A78BFA' : '#8B8B94', display: 'flex' }}><Icon d={f.depth === 0 && f.model ? 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2|M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z' : 'M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z'} size={14} /></span><span data-no-tr>{f.label}</span>
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <input value={newFolder} onChange={e => setNewFolder(e.target.value)} placeholder="Nouveau dossier… (Parent/Sous-dossier possible)" style={{ ...FIELD, flex: 1, minWidth: 0 }} />
            </div>
          </div>
        </Modal>
      )}

      {capOpen && (
        <Modal theme={theme} title="Nouvelle légende" icon="M4 7V4h16v3|M9 20h6|M12 4v16" onClose={() => setCapOpen(false)}
          footer={<>
            <Btn theme={theme} tone="quiet" label="Annuler" onClick={() => setCapOpen(false)} />
            <Btn theme={theme} tone="primary" label={savingCap ? 'Enregistrement…' : 'Enregistrer'} disabled={savingCap || !capContent.trim()} onClick={addCaption} />
          </>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input value={capTitle} onChange={e => setCapTitle(e.target.value)} placeholder="Titre (optionnel)" style={FIELD} />
            <textarea value={capContent} onChange={e => setCapContent(e.target.value)} rows={6} placeholder="Ta légende…" style={{ ...TEXTAREA, lineHeight: 1.6 }} />
          </div>
        </Modal>
      )}

      {/* Menu contextuel (clic droit sur une vignette) — portal pour échapper au transform de page */}
      {ctx && createPortal(
        <>
          <div onClick={() => setCtx(null)} onContextMenu={e => { e.preventDefault(); setCtx(null) }} style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
          <div style={{ position: 'fixed', top: Math.min(ctx.y, window.innerHeight - 230), left: Math.min(ctx.x, window.innerWidth - 190), zIndex: 61, width: 180, borderRadius: 8, overflow: 'hidden', padding: 4, boxSizing: 'border-box', background: '#161618', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 16px 40px -12px rgba(0,0,0,0.7)' }}>
            {[
              { l: 'Lire', d: 'M5 3l14 9-14 9z', fn: () => openPlayer(ctx.item) },
              { l: 'Renommer', d: 'M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z', fn: () => openRename(ctx.item) },
              { l: 'Description', d: 'M4 7V4h16v3|M9 20h6|M12 4v16', fn: () => { setDescItem(ctx.item); setDescVal((ctx.item as any).description ?? '') } },
              { l: 'Déplacer', d: 'M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z', fn: () => { setSel(new Set([ctx.item.id])); setMoveMode('move'); setMoveOpen(true) } },
              { l: 'Dupliquer', d: 'M8 8h12v12H8z|M4 16V4h12', fn: () => { setSel(new Set([ctx.item.id])); setMoveMode('copy'); setMoveOpen(true) } },
              { l: 'Télécharger', d: 'M12 3v12|M7 10l5 5 5-5|M4 21h16', fn: () => downloadMedia([ctx.item.id]) },
            ].map(o => (
              <button key={o.l} onClick={() => { o.fn(); setCtx(null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', borderRadius: 5, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <span style={{ color: '#7C7C86', display: 'flex' }}><Icon d={o.d} size={14} /></span>{o.l}
              </button>
            ))}
            <button onClick={() => { setConfirmDel([ctx.item.id]); setCtx(null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', marginTop: 4, borderRadius: 5, border: 'none', boxShadow: '0 -1px 0 rgba(255,255,255,0.06)', background: 'transparent', color: '#F87171', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <span style={{ display: 'flex' }}><Icon d="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6" size={14} /></span>Supprimer
            </button>
          </div>
        </>,
        document.body,
      )}

      {/* Menu contextuel dossier (clic droit) — portal aussi */}
      {folderCtx && createPortal(
        <>
          <div onClick={() => setFolderCtx(null)} onContextMenu={e => { e.preventDefault(); setFolderCtx(null) }} style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
          <div style={{ position: 'fixed', top: Math.min(folderCtx.y, window.innerHeight - 300), left: Math.min(folderCtx.x, window.innerWidth - 220), zIndex: 61, width: 210, borderRadius: 8, overflow: 'hidden', padding: 4, boxSizing: 'border-box', background: '#161618', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 16px 40px -12px rgba(0,0,0,0.7)' }}>
            <button onClick={() => { openNewFolder(folderCtx.name); setFolderCtx(null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', marginBottom: 4, borderRadius: 5, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <span style={{ color: '#7C7C86', display: 'flex' }}><Icon d="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z|M12 10v6|M9 13h6" size={14} /></span>Nouveau sous-dossier
            </button>
            <button onClick={() => { setRenameFolderOf(folderCtx.name); setRenameFolderVal(leafOf(folderCtx.name)); setFolderCtx(null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', borderRadius: 5, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <span style={{ color: '#7C7C86', display: 'flex' }}><Icon d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z" size={14} /></span>Renommer
            </button>
            <button onClick={() => { const n = folderCtx.name, on = !favFolders.has(n); setFolderCtx(null); setFavFolders(f => { const x = new Set(f); if (on) x.add(n); else x.delete(n); return x }); void setFolderFav({ orgId: currentOrg?.id ?? null, userId: user.id }, n, on).then(() => toast(on ? `« ${leafOf(n)} » épinglé : il apparaît en premier dans les sélecteurs.` : `« ${leafOf(n)} » n’est plus épinglé.`, 'ok')).catch(() => load()) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', borderRadius: 5, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <span style={{ color: '#FBBF24', display: 'flex', width: 14, justifyContent: 'center' }}>{favFolders.has(folderCtx.name) ? '☆' : '★'}</span>{favFolders.has(folderCtx.name) ? 'Retirer des favoris' : 'Épingler en favori'}
            </button>
            {models.includes(folderCtx.name) && (
              <button onClick={() => { const m = folderCtx.name; setFolderCtx(null); setModelForm({ edit: m, name: m, mkts: modelMkts[m] ?? [] }) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', borderRadius: 5, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <span style={{ color: '#A78BFA', display: 'flex', width: 14, justifyContent: 'center' }}>⚙</span>Réglages de la modèle
              </button>
            )}
            {bankMode === 'main' && models.some(m => !isWithin(folderCtx.name, m) || m !== folderCtx.name) && (
              <button onClick={() => { const m0 = models.find(m => m !== COMMON_SPACE && !isWithin(m, folderCtx.name)) ?? models[0]; setSendTo({ src: folderCtx.name, model: m0, dest: m0, merge: false }); setFolderCtx(null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', borderRadius: 5, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <span style={{ color: '#A78BFA', display: 'flex', width: 14, justifyContent: 'center' }}>➜</span>Envoyer vers une modèle
              </button>
            )}
            <button onClick={() => { const n = folderCtx.name; setFolderCtx(null); pickLogo(n) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', borderRadius: 5, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <span style={{ display: 'flex', width: 14, justifyContent: 'center' }}>🖼</span>{folderLogos[folderCtx.name] ? 'Changer le logo' : 'Ajouter un logo'}
            </button>
            {folderLogos[folderCtx.name] && (
              <button onClick={() => { const n = folderCtx.name; setFolderCtx(null); void setFolderLogo(n, null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', borderRadius: 5, border: 'none', background: 'transparent', color: '#EDEDEF', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <span style={{ display: 'flex', width: 14, justifyContent: 'center' }}>✕</span>Retirer le logo
              </button>
            )}
            <button onClick={() => { setConfirmDelFolder(folderCtx.name); setFolderCtx(null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 32, padding: '0 10px', marginTop: 4, borderRadius: 5, border: 'none', boxShadow: '0 -1px 0 rgba(255,255,255,0.06)', background: 'transparent', color: '#F87171', fontSize: 13, fontWeight: 400, cursor: 'pointer', textAlign: 'left' }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <span style={{ display: 'flex' }}><Icon d="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6" size={14} /></span>Supprimer le dossier
            </button>
          </div>
        </>,
        document.body,
      )}

      {confirmDelFolder && (
        <Modal theme={theme} title="Supprimer ce dossier ?" icon="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6" onClose={() => { setConfirmDelFolder(null); setDelTyped('') }}
          footer={(() => {
            const n = items.filter(i => isWithin(i.folder, confirmDelFolder)).length
            const big = n > 50 || models.includes(confirmDelFolder)
            return <><Btn theme={theme} tone="quiet" label="Annuler" onClick={() => { setConfirmDelFolder(null); setDelTyped('') }} /><Btn theme={theme} tone="danger" label="Supprimer le dossier" disabled={big && delTyped.trim() !== leafOf(confirmDelFolder)} onClick={() => { deleteFolder(confirmDelFolder); setConfirmDelFolder(null); setDelTyped('') }} /></>
          })()}>
          <p style={{ margin: 0, fontSize: 13, color: '#A1A1AA', lineHeight: 1.6 }}>
            Le dossier <b style={{ color: '#EDEDEF', fontWeight: 600 }}>{confirmDelFolder.split('/').join(' › ')}</b> sera supprimé, mais <b style={{ color: '#4ADE80', fontWeight: 600 }}>aucun fichier n’est supprimé</b> : ses sous-dossiers sont gardés et remontent d’un niveau, ses fichiers vont {parentOf(confirmDelFolder) ? `dans « ${parentOf(confirmDelFolder)!.split('/').join(' › ')} »` : 'dans « Sans dossier »'}. Un bouton « ↩ Annuler la suppression » apparaîtra ensuite.
          </p>
          {(items.filter(i => isWithin(i.folder, confirmDelFolder)).length > 50 || models.includes(confirmDelFolder)) && <>
            <p style={{ margin: '12px 0 6px', fontSize: 13, color: '#FCA5A5' }}>{`Gros dossier (${items.filter(i => isWithin(i.folder, confirmDelFolder)).length} fichiers) : tape son nom pour confirmer.`}</p>
            <input autoFocus value={delTyped} onChange={e => setDelTyped(e.target.value)} placeholder={leafOf(confirmDelFolder)} style={{ ...FIELD, width: '100%' }} data-no-tr />
          </>}
        </Modal>
      )}

      {renameFolderOf && (
        <Modal theme={theme} title="Renommer le dossier" sub={parentOf(renameFolderOf) ? `Dans « ${parentOf(renameFolderOf)!.split('/').join(' › ')} »` : undefined} onClose={() => setRenameFolderOf(null)}
          footer={<>
            <Btn theme={theme} tone="quiet" label="Annuler" onClick={() => setRenameFolderOf(null)} />
            <Btn theme={theme} tone="primary" label="Renommer" disabled={!renameFolderVal.trim()} onClick={() => { renameFolder(renameFolderOf, renameFolderVal); setRenameFolderOf(null) }} />
          </>}>
          <input autoFocus value={renameFolderVal} onChange={e => setRenameFolderVal(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && renameFolderVal.trim()) { renameFolder(renameFolderOf, renameFolderVal); setRenameFolderOf(null) } }}
            style={FIELD} />
        </Modal>
      )}

      {/* Plusieurs médias : ZIP ou fichiers séparés dans un dossier */}
      {dlChoice && (
        <Modal theme={theme} title={`Télécharger ${dlChoice.length} médias`} sub="Choisis comment les récupérer." icon="M12 3v12|M7 10l5 5 5-5|M4 21h16" onClose={() => setDlChoice(null)} width={460}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {([
              { k: 'folder' as const, t: canPickDir ? 'Dans un dossier' : 'Fichiers séparés',
                d: canPickDir ? 'Chaque vidéo en fichier séparé, enregistrée directement dans le dossier de ton choix.' : 'Chaque vidéo en fichier séparé, dans ton dossier Téléchargements (ton navigateur ne permet pas de choisir le dossier ; il peut demander d’autoriser plusieurs téléchargements).',
                i: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
              { k: 'zip' as const, t: 'Un fichier ZIP', d: 'Tout dans une seule archive .zip.', i: 'M21 8v13H3V8|M1 3h22v5H1z|M10 12h4' },
            ]).map(o => {
              const pref = lastDlMode() === o.k
              return (
                <button key={o.k} type="button" onClick={() => chooseDl(o.k)} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 12, textAlign: 'left', cursor: 'pointer', background: pref ? 'rgba(167,139,250,0.08)' : '#141416', border: `1px solid ${pref ? 'rgba(167,139,250,0.45)' : 'rgba(255,255,255,0.09)'}`, color: '#EDEDEF' }}>
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, borderRadius: 10, flexShrink: 0, background: 'rgba(255,255,255,0.05)', color: theme.accentText }}><Icon d={o.i} size={17} /></span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{o.t}</span>
                    <span style={{ fontSize: 12.5, color: '#8B8B94', lineHeight: 1.45 }}>{o.d}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </Modal>
      )}

      {/* Lecteur vidéo / image */}
      {player && (
        <Modal theme={theme} title={player.title} onClose={() => setPlayer(null)} width={420}>
          {player.type === 'audio'
            ? <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '24px 8px' }}>
                <span style={{ display: 'flex', color: '#6EE7B7' }}><Icon d="M9 18V5l12-2v13|M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z|M21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" size={40} /></span>
                <audio key={player.url} src={player.url} controls autoPlay style={{ width: '100%' }} />
              </div>
            : player.type === 'video'
            // Lecture directe (comme avant) : rien ne se télécharge avant le clic, le lien est déjà
            // prêt ; à la fermeture le téléchargement est coupé (Video).
            ? <Video key={player.url} src={player.url} poster={player.poster ?? undefined} controls autoPlay playsInline style={{ display: 'block', width: '100%', maxHeight: '70vh', borderRadius: 6, background: '#000' }} />
            : <img src={player.url} alt="" style={{ display: 'block', width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 6 }} />}
          {shown.length > 1 && player.id && (() => {
            const k = shown.findIndex(x => x.id === player.id)
            const arrow: CSSProperties = { width: 44, height: 44, borderRadius: 99, border: '1px solid rgba(255,255,255,0.12)', background: '#161618', color: '#F4F4F5', fontSize: 22, lineHeight: 1, cursor: 'pointer', display: 'grid', placeItems: 'center', padding: 0 }
            return (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 12 }}>
                <button type="button" title="Précédent (←)" onClick={() => stepPlayer(-1)} style={arrow}>‹</button>
                <span style={{ fontSize: 12.5, color: '#8B8B94', fontVariantNumeric: 'tabular-nums', minWidth: 60, textAlign: 'center' }}>{`${k + 1} / ${shown.length}`}</span>
                <button type="button" title="Suivant (→)" onClick={() => stepPlayer(1)} style={arrow}>›</button>
              </div>
            )
          })()}
        </Modal>
      )}

      {/* Confirmation de suppression */}
      {confirmDel && (
        <Modal theme={theme} title={`Supprimer ${confirmDel.length} média(s) ?`} sub="Ils vont dans la corbeille : restaurables pendant 7 jours, puis effacés." icon="M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6"
          onClose={() => setConfirmDel(null)}
          footer={<>
            <Btn theme={theme} tone="quiet" label="Annuler" onClick={() => setConfirmDel(null)} />
            <Btn theme={theme} tone="danger" label={deleting ? 'Suppression…' : 'Supprimer'} disabled={deleting} onClick={() => deleteMedia(confirmDel)} />
          </>}>
          <p style={{ margin: 0, fontSize: 13, color: '#A1A1AA', lineHeight: 1.6 }}>Les médias sélectionnés partent dans la corbeille. Tu peux les restaurer pendant 7 jours depuis le bouton « Corbeille ».</p>
        </Modal>
      )}

      {/* Renommer + tags */}
      {renameItem && (
        <Modal theme={theme} title="Renommer" sub={renameItem.title} icon="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z" onClose={() => setRenameItem(null)}
          footer={<>
            <Btn theme={theme} tone="quiet" label="Annuler" onClick={() => setRenameItem(null)} />
            <Btn theme={theme} tone="primary" label={savingRename ? '…' : 'Enregistrer'} disabled={savingRename} onClick={saveRename} />
          </>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: '#8B8B94' }}>Nom</span>
              <input value={renameVal} onChange={e => setRenameVal(e.target.value)} style={FIELD} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: '#8B8B94' }}>Tags (séparés par des virgules)</span>
              <input value={tagsVal} onChange={e => setTagsVal(e.target.value)} placeholder="motivation, produit…" style={FIELD} />
            </label>
          </div>
        </Modal>
      )}

      {folderModal && (
        <Modal theme={theme} title={folderParent ? 'Nouveau sous-dossier' : 'Nouveau dossier'} icon="M4 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4z" onClose={() => setFolderModal(false)}
          footer={<>
            <Btn theme={theme} tone="quiet" label="Annuler" onClick={() => setFolderModal(false)} />
            <Btn theme={theme} tone="primary" label="Créer" disabled={!folderName.trim()} onClick={createFolder} />
          </>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input autoFocus value={folderName} onChange={e => setFolderName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && folderName.trim()) createFolder() }} placeholder="Nom du dossier"
              style={FIELD} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: '#A1A1AA' }}>
              <span style={{ flexShrink: 0 }}>Dans</span>
              <select value={folderParent ?? ''} onChange={e => setFolderParent(e.target.value || null)} style={{ ...FIELD, flex: 1, minWidth: 0, cursor: 'pointer' }}>
                <option value="" style={{ background: '#161618' }}>— Aucun (dossier principal)</option>
                {moveFolders.map(f => <option key={f.n} value={f.n} style={{ background: '#161618' }}>{`${'\u00A0\u00A0\u00A0'.repeat(f.depth)}${f.label}`}</option>)}
              </select>
            </label>
            {folderName.trim() && <span style={{ fontSize: 12, color: '#7C7C86' }}>{`→ ${joinPath(folderParent, folderName).split('/').join(' › ')}`}</span>}
          </div>
        </Modal>
      )}

      {/* Input fichier caché (import réel) */}
      <input ref={fileRef} type="file" accept={`video/*,image/*,audio/*,${AUDIO_EXT.map(e => '.' + e).join(',')},.zip,application/zip,application/x-zip-compressed`} multiple style={{ display: 'none' }}
        onChange={e => { if (e.target.files) importFiles(e.target.files); e.target.value = '' }} />

      {/* Description (légende du média pour le posting) */}
      {descItem && (
        <Modal theme={theme} title="Description du média" sub={descItem.title} icon="M4 7V4h16v3|M9 20h6|M12 4v16"
          onClose={() => setDescItem(null)}
          footer={<>
            <Btn theme={theme} tone="quiet" label="Annuler" onClick={() => setDescItem(null)} />
            <Btn theme={theme} tone="primary" label={savingDesc ? 'Enregistrement…' : 'Enregistrer'} disabled={savingDesc} onClick={saveDesc} />
          </>}>
          <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#8B8B94', lineHeight: 1.55 }}>Cette description pré-remplira la légende quand tu publieras ce média.</p>
          <textarea value={descVal} onChange={e => setDescVal(e.target.value)} rows={6} placeholder="Écris la légende / description…"
            style={{ ...TEXTAREA, lineHeight: 1.6 }} />
        </Modal>
      )}
    </div>
  )
}
