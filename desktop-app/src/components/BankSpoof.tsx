// Banque › « Spoofer en copies » : chaque média choisi (photo ou vidéo) est dupliqué en N versions
// uniques par le serveur (/api/v1/tools/spoof : léger recadrage, empreinte, métadonnées d'origine
// effacées, appareil + GPS réécrits). Les copies arrivent dans le dossier de l'original, ou dans un autre dossier choisi
// (existant ou nouveau). L'original n'est jamais touché.
import { BankFolderOptions } from '@/components/BankFolderOptions'
import { spoofSeedFor, type SpoofKind } from '@/lib/spoofUnique'
import { reserveSpoofCopies, topCopyNumber } from '@/lib/spoofSeq'
import { useRef, useState } from 'react'
import type { Theme } from '@/lib/theme'
import { supabase } from '@/lib/supabase'
import { Btn, Modal, FIELD, toast } from '@/lib/ui'
import { SPOOF_DEVICES } from '@/lib/studioTools'
import { GPS_CITIES } from '@/lib/gps'
import { API_ORIGIN, freshAccessToken } from '@/lib/scaleflowLink'

const PARALLEL = 8 // copies traitées en même temps (chaque requête = une instance serveur à part)
const MAX_COPIES = 20
const DEVICES = SPOOF_DEVICES.filter(d => d.k !== 'none')
const read = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* bloqué */ } }

/** Média à spoofer ; `kind` dit si c'est une photo (les réglages d'une photo et d'une vidéo ne se choisissent pas pareil). */
export type SpoofItem = { id: string; title: string; kind?: SpoofKind }
/** Une tâche par copie ; appareil tiré au hasard par copie quand « Aléatoire » est choisi. */
export function planSpoofCopies<T>(items: T[], count: number, device: string, rand = Math.random, first: (item: T) => number = () => 1): { item: T; n: number; device: string }[] {
  const c = Math.max(1, Math.min(MAX_COPIES, Math.floor(count) || 1))
  // `first` = 1er numéro libre de cet original : un numéro de copie n'est jamais repris (il fixe les réglages de la copie)
  return items.flatMap(item => Array.from({ length: c }, (_, i) => ({ item, n: Math.max(1, Math.floor(first(item)) || 1) + i, device: device === 'random' ? DEVICES[Math.floor(rand() * DEVICES.length)].k : device })))
}

export default function BankSpoof({ theme, items, orgId, onClose, onDone, folders = [], models = [] }: {
  theme: Theme; items: SpoofItem[]; orgId: string | null; onClose: () => void; onDone: () => void
  /** dossiers de la Banque (chemins « Parent/Enfant ») proposés comme destination des copies */
  folders?: string[]
  models?: string[]
}) {
  // '' = même dossier que l'original ; '+' = nouveau dossier (saisi) ; sinon chemin d'un dossier existant
  const [dest, setDest] = useState(() => read('sf-bank-spoof-dest', ''))
  const [newDest, setNewDest] = useState('')
  const target = dest === '+' ? newDest.trim() : dest
  const [count, setCount] = useState(() => read('sf-bank-spoof-n', '5'))
  const [device, setDevice] = useState(() => read('sf-bank-spoof-device', 'random'))
  const [gps, setGps] = useState(() => read('sf-bank-spoof-gps', 'france'))
  const [run, setRun] = useState<{ done: number; failed: number; total: number; error?: string; broken?: string[] } | null>(null)
  // journal ligne par ligne (une ligne par copie) — copiable
  const journal = useRef<string[]>([])
  // copies ratées de la dernière série (hors originaux cassés) : « Refaire les N copies ratées » ne relance qu'elles
  const failedJobs = useRef<{ item: SpoofItem; n: number; device: string }[]>([])
  const stop = useRef(false)
  const n = Math.max(1, Math.min(MAX_COPIES, Number(count) || 1))
  const running = !!run && run.done + run.failed < run.total

  async function launch(retry?: { item: SpoofItem; n: number; device: string }[]) {
    if (dest === '+' && !newDest.trim()) { toast('Donne un nom au nouveau dossier', 'bad'); return }
    write('sf-bank-spoof-n', String(n)); write('sf-bank-spoof-device', device); write('sf-bank-spoof-gps', gps); write('sf-bank-spoof-dest', dest === '+' ? '' : dest)
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { toast('Session expirée : reconnecte-toi', 'bad'); return }
    // Numéros de copie jamais repris pour un même original (ils fixent les réglages de chaque copie : deux copies d'un
    // même fichier ne sont jamais pareilles — spoofUnique.ts). La même écriture marque l'original « source de spoof » :
    // la Story CTA ne le publiera jamais (seulement ses copies).
    let jobs = retry
    if (!jobs) {
      const scope = { orgId, userId: session.user.id }
      const firstOf = new Map<string, number>()
      // originaux du MÊME nom : l'un après l'autre, numéros à la suite (jamais deux « copie 3 » sous un même nom)
      const sameName = new Map<string, SpoofItem[]>()
      for (const it of items) { const g = sameName.get(it.title); if (g) g.push(it); else sameName.set(it.title, [it]) }
      const groups = [...sameName.values()]
      let k = 0
      await Promise.all(Array.from({ length: Math.min(6, groups.length) }, async () => {
        for (;;) {
          const g = groups[k++]
          if (!g) return
          let floor = await topCopyNumber(scope, g[0].title)
          for (const it of g) {
            const first = (await reserveSpoofCopies(it.id, n, floor, ['spoof-src'])).first
            firstOf.set(it.id, first); floor = first + n - 1
          }
        }
      }))
      jobs = planSpoofCopies(items, n, device, Math.random, it => firstOf.get(it.id) ?? 1)
    }
    failedJobs.current = []
    let done = 0, failed = 0, next = 0, lastErr = ''
    const broken = new Map<string, string>()   // id de l'original → titre : fichier absent du stockage
    const now = () => new Date().toLocaleTimeString('fr-FR')
    journal.current = [retry ? `${now()} ▶ Copies ratées refaites : ${jobs.length} · GPS ${gps}${target ? ` · dossier « ${target} »` : ''}` : `${now()} ▶ Spoofer en copies : ${items.length} média(s) × ${n} copie(s) · appareil ${device} · GPS ${gps}${target ? ` · dossier « ${target} »` : ''}`]
    stop.current = false
    setRun({ done, failed, total: jobs.length })
    const worker = async () => {
      for (;;) {
        const j = jobs[next++]
        if (!j || stop.current) return
        // original déjà reconnu cassé (fichier absent) : ses autres copies sont sautées, sans nouvel essai
        if (broken.has(j.item.id)) { failed++; journal.current.push(`${now()} ⏭ ${j.item.title} · copie ${j.n} : original cassé, sautée`); setRun({ done, failed, total: jobs.length, error: lastErr || undefined, broken: [...broken.values()] }); continue }
        // 504 / 502 / coupure réseau (traitement serveur trop long, serveur saturé) → 2 nouveaux essais espacés
        let ok = false, err = '', renew = false
        for (let attempt = 0; attempt < 3 && !ok && !stop.current; attempt++) {
          if (attempt) await new Promise(res => setTimeout(res, renew ? 500 : 4000 * attempt))
          try {
            const token = await freshAccessToken(renew)
            if (!token) { err = 'session expirée : reconnecte-toi'; break }
            const r = await fetch(`${API_ORIGIN}/api/v1/tools/spoof`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ file_id: j.item.id, org_id: orgId, device: j.device, gps, intensity: 'normal', seed: spoofSeedFor(j.item.title, j.n, j.item.kind ?? 'video'), title: `${j.item.title} · copie ${j.n}`, ...(target ? { folder: target } : {}) }),
            })
            const b = await r.json().catch(() => null) as { ok?: boolean; error?: string; code?: string } | null
            if (b?.ok) ok = true
            else if (b?.code === 'file_missing' || b?.code === 'file_not_found') { broken.set(j.item.id, j.item.title); err = b.error ?? 'fichier absent'; break }
            else if (r.status === 401) { err = b?.error ?? 'session refusée'; renew = true }   // jeton expiré : renouvelé puis nouvel essai
            else { err = b?.error ?? (r.status === 504 ? 'HTTP 504 : traitement serveur trop long' : `HTTP ${r.status}`); if (![502, 503, 504, 500].includes(r.status) && b) break }
          } catch (e) { err = e instanceof Error ? e.message : String(e) }
        }
        if (ok) done++; else { failed++; lastErr = err; if (!broken.has(j.item.id)) failedJobs.current.push(j) }
        journal.current.push(`${now()} ${ok ? '✓' : '✗'} ${j.item.title} · copie ${j.n}${ok ? '' : ` : ${err}`}`)
        setRun({ done, failed, total: jobs.length, error: lastErr || undefined, broken: [...broken.values()] })
      }
    }
    await Promise.all(Array.from({ length: Math.min(PARALLEL, jobs.length) }, worker))
    journal.current.push(`${now()} ■ Terminé : ${done} copie(s) créée(s), ${failed} échec(s)${broken.size ? ` · originaux cassés : ${[...broken.values()].join(', ')}` : ''}`)
    setRun({ done, failed, total: jobs.length, error: lastErr || undefined, broken: [...broken.values()] })
    onDone()
    toast(failed ? `${done} copie(s) créée(s), ${failed} échec(s)` : target ? `${done} copie(s) créée(s) dans « ${target} »` : `${done} copie(s) créée(s) dans la Banque`, failed ? 'bad' : 'ok')
  }

  const total = items.length * n
  return (
    <Modal theme={theme} title={`Spoofer en copies (${items.length} média${items.length > 1 ? 's' : ''})`}
      sub="Chaque copie est unique (recadrage léger, empreinte, appareil et GPS réécrits). Choisis le dossier où ranger les copies : l’original ne bouge pas."
      icon="M8 8h12v12H8z|M4 16V4h12"
      onClose={() => { stop.current = true; onClose() }}
      footer={<>
        {run && <Btn theme={theme} tone="quiet" label="Copier le journal" onClick={() => { try { navigator.clipboard.writeText(journal.current.join('\n')); toast('Journal copié', 'ok') } catch { toast('Copie impossible', 'bad') } }} />}
        <Btn theme={theme} tone="quiet" label={running ? 'Arrêter' : 'Fermer'} onClick={() => { stop.current = true; if (!running) onClose() }} />
        {!running && failedJobs.current.length > 0 && <Btn theme={theme} tone="quiet" label={`Refaire les ${failedJobs.current.length} copie(s) ratée(s)`} onClick={() => void launch([...failedJobs.current])} />}
        <Btn theme={theme} tone="primary" label={running ? 'En cours…' : `Créer ${total} copie(s)`} disabled={running} onClick={() => void launch()} />
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: '#A1A1AA' }}>
          Nombre de copies par média (1 à {MAX_COPIES})
          <input type="number" min={1} max={MAX_COPIES} value={count} disabled={running} onChange={e => setCount(e.target.value)} style={{ ...FIELD, width: 120 }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: '#A1A1AA' }}>
          Dossier des copies
          <select value={dest} disabled={running} onChange={e => setDest(e.target.value)} style={FIELD}>
            <option value="">Même dossier que l’original</option>
            <BankFolderOptions folders={folders} models={models} />
            <option value="+">＋ Nouveau dossier…</option>
          </select>
          {dest === '+' && <input value={newDest} disabled={running} onChange={e => setNewDest(e.target.value)} placeholder="Nom du dossier (ex. Copies/Kenza)" style={FIELD} />}
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: '#A1A1AA' }}>
          Appareil écrit dans les copies
          <select value={device} disabled={running} onChange={e => setDevice(e.target.value)} style={FIELD}>
            <option value="random">Aléatoire (un appareil différent par copie)</option>
            {DEVICES.map(d => <option key={d.k} value={d.k}>{d.label}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: '#A1A1AA' }}>
          Position GPS
          <select value={gps} disabled={running} onChange={e => setGps(e.target.value)} style={FIELD}>
            {GPS_CITIES.map(c => <option key={c.k} value={c.k}>{c.label}</option>)}
          </select>
        </label>
        {run && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,.08)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${Math.round((run.done + run.failed) / run.total * 100)}%`, background: theme.accent, transition: 'width .3s' }} />
            </div>
            <span style={{ fontSize: 12.5, color: '#A1A1AA', fontVariantNumeric: 'tabular-nums' }}>{run.done} / {run.total} copie(s) créée(s){run.failed ? ` · ${run.failed} échec(s)` : ''}</span>
            {run.error && <span data-no-tr style={{ fontSize: 12, color: '#F87171' }}>{run.error}</span>}
            {!!run.broken?.length && <span style={{ fontSize: 12, color: '#FCA5A5' }}>{`⚠ ${run.broken.length} original(aux) cassé(s) — fichier absent du stockage, copies impossibles (à supprimer ou remplacer) : `}<span data-no-tr>{run.broken.join(' · ')}</span></span>}
          </div>
        )}
      </div>
    </Modal>
  )
}
