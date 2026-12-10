// Page « Presets » d'iRemoTech — demande du propriétaire, 05/12/2026 : « une page exprès pour faire tes presets : sur tous
// les tels d'un certain groupe sauf les nouveaux de 24 h, ça poste x fois x temps en prenant les fichiers de x et sur le
// marché x ». Un preset se crée une fois (iPhones visés, dossier, marché, posts par compte, rythme) et se lance d'un
// clic : il devient une routine du serveur (PC éteint), suivie dans Serveur. Règles pures : lib/irtPresets.ts.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { MARKETS, marketPrompt, type Market } from '@/lib/captionMarkets'
import { ctaPrompt } from '@/lib/ctaMarkets'
import { loadBankSummary } from '@/lib/flowEngine'
import { BankFolderOptions, useBankModels } from '@/components/BankFolderOptions'
import { saveRoutine } from '@/lib/irtServer'
import { describeSeries, SERIES_MAX, type RoutineDef } from '@/lib/irtRoutine'
import { blankPreset, presetPhones, presetIssues, presetToRoutine, presetSeries, describeRepeat, presetGroups, presetFolderFor, type PostingPreset, type PresetPhone } from '@/lib/irtPresets'
import { cachedPresets, pullPresets, savePreset, deletePreset } from '@/lib/irtPresetStore'
import { bestTargets, prepareBestTrials } from '@/lib/irtBestTrials'
import type { IgStat } from '@/lib/irtStats'
import { toast, confirmDialog } from '@/lib/ui'

const INK = '#EDEDEF', MUTED = '#8B8B94', DIM = '#6E6E78', EDGE = 'rgba(255,255,255,0.08)', GOLD = '#E9C46A', BAD = '#F87171', WARN = '#FCD34D'
const CARD: CSSProperties = { border: `1px solid ${EDGE}`, borderRadius: 14, background: 'rgba(255,255,255,0.02)' }
const BTN: CSSProperties = { height: 34, padding: '0 13px', borderRadius: 9, border: `1px solid ${EDGE}`, background: 'rgba(255,255,255,0.04)', color: INK, fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const GOLD_BTN: CSSProperties = { ...BTN, color: '#1a1405', background: GOLD, borderColor: GOLD }
const INP: CSSProperties = { boxSizing: 'border-box', height: 36, width: '100%', padding: '0 11px', borderRadius: 9, border: `1px solid ${EDGE}`, background: '#0E0E10', color: INK, fontSize: 13.5, outline: 'none', colorScheme: 'dark' }
const OPT: CSSProperties = { background: '#0E0E10', color: INK }
const CHIP: CSSProperties = { padding: '2px 9px', borderRadius: 99, border: `1px solid ${EDGE}`, background: 'rgba(255,255,255,0.03)', color: '#D4D4D8', fontSize: 12, whiteSpace: 'nowrap' }
const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const mLabel = (m: Market) => MARKETS.find(x => x.k === m)?.label ?? m

type StoryCtx = Omit<NonNullable<RoutineDef['story']>, 'links' | 'defaultLink' | 'texts'>

export default function IrtPresets({ scope, byName, phones, groups, igstats, marketOf, storyCtx, serverN, onLaunched, onOpenServer }: {
  scope: { orgId: string | null; userId: string }; byName: string | null
  phones: PresetPhone[]; groups: string[]
  /** stats Instagram des comptes (leurs Reels les plus vus) et marché de chaque compte : Trials des meilleures vidéos */
  igstats: Record<string, IgStat>; marketOf: (dev: string, account: string) => Market | null
  /** domaines des liens CTA et marchés des iPhones / comptes (Story CTA) */
  storyCtx: () => StoryCtx
  serverN: number | null   // serveurs en ligne (null = pas encore lu)
  onLaunched: () => void; onOpenServer: () => void
}) {
  const [list, setList] = useState<PostingPreset[]>(() => cachedPresets(scope))
  const [draft, setDraft] = useState<PostingPreset | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [prep, setPrep] = useState<{ id: string; done: number; total: number } | null>(null)   // copies de Trials en préparation
  const [folders, setFolders] = useState<string[]>([])
  const models = useBankModels(scope)
  useEffect(() => {
    let alive = true
    const pull = () => void pullPresets(scope).then(l => { if (alive && l) setList(l) }, () => undefined)
    pull()
    const t = setInterval(pull, 60_000)
    void loadBankSummary(scope).then(s => { if (alive) setFolders(s.folders.map(f => f.name).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))) }, () => undefined)
    return () => { alive = false; clearInterval(t) }
  }, [scope.orgId, scope.userId]) // eslint-disable-line react-hooks/exhaustive-deps

  const targetLabel = (p: PostingPreset) => p.target.mode === 'all' ? 'tous les iPhones' : p.target.mode === 'group' ? `groupe ${p.target.group || '—'}` : `marché ${mLabel(p.target.market ?? 'fr')}`
  // comptes visés aujourd'hui : ceux de moins de 24 h (`fresh`) sont comptés à part, ils ne recevront rien
  const reach = (p: PostingPreset) => { const l = presetPhones(p, phones); const fresh = l.reduce((s, d) => s + (d.fresh ?? 0), 0); return { n: l.length, accounts: l.reduce((s, d) => s + d.accounts, 0) - fresh, fresh } }
  // dossier(s) en clair : « Kenza → Kenza/Reels, Zoé → Zoé/Reels » quand chaque groupe a le sien
  const folderText = (p: PostingPreset) => {
    if (!p.perGroup) return `Dossier « ${p.folder} »`
    const gs = presetGroups(p, phones)
    return `Dossiers : ${gs.map(g => `${g.group ?? 'sans groupe'} → « ${presetFolderFor(p, g.group)} »`).join(', ')}`
  }
  const NEW_RULE = 'Toujours appliqué : un compte ajouté sur un iPhone depuis moins de 24 h (compte tout neuf, ou iPhone tout neuf) ne reçoit rien.'

  const save = async () => {
    if (!draft) return
    const issues = presetIssues(draft, phones).filter(m => !/^Aucun iPhone/.test(m))   // un groupe vide aujourd'hui peut se remplir demain
    if (issues.length) { toast(issues[0], 'bad'); return }
    setBusy('save')
    const out = await savePreset(scope, draft, byName)
    setBusy(null); setList(out.list); setDraft(null)
    toast(out.shared ? `Preset « ${draft.name.trim()} » enregistré pour toute l’équipe` : 'Preset gardé sur ce navigateur seulement (envoi impossible)', out.shared ? 'ok' : 'bad')
  }
  const launch = async (p: PostingPreset) => {
    const now = Date.now()
    const built = presetToRoutine(p, phones, now, { captionPrompt: marketPrompt(p.market), ctaPrompt: ctaPrompt(p.market), story: p.kind === 'story' ? storyCtx() : undefined })
    if (!built.def) { toast(built.error ?? 'Preset incomplet', 'bad'); return }
    const r = reach(p), series = presetSeries(p.repeat, now)
    // Trials des meilleures vidéos : les copies spoofées se préparent ICI (le serveur ne sait pas reprendre une vidéo sur
    // Instagram), avant de programmer le lancement
    const targets = p.kind === 'trial' ? bestTargets(presetPhones(p, phones).flatMap(d => (d.names ?? []).map(a => ({ account: a, market: marketOf(d.dev, a) ?? p.market }))), igstats, p.top, p.minViews, p.perAcct) : []
    if (p.kind === 'trial' && !targets.length) { toast(`Aucun compte visé n’a de Reel à ${p.minViews} vues ou plus : rien à reposter en Trial`, 'bad'); return }
    const trialAccounts = new Set(targets.map(t => t.account)).size, copies = targets.reduce((n, t) => n + t.wanted, 0)
    const when = p.repeat.mode === 'daily' ? describeRepeat(p.repeat) : p.repeat.mode === 'once' ? 'une fois, tout de suite' : `${series ? describeSeries(series) : describeRepeat(p.repeat)} (heure de Paris)`
    const yes = await confirmDialog({
      title: `Lancer « ${p.name} » ?`,
      text: p.kind === 'trial'
        ? `${p.perAcct} Trial(s) par compte sur ${trialAccounts} compte(s) qui ont un Reel à ${p.minViews} vues ou plus (${targetLabel(p)}, ${r.n} iPhone(s)), sauf les comptes ajoutés depuis moins de 24 h. ScaleFlow prépare d’abord ${copies} copie(s) de ${targets.length} vidéo(s) : garde cette page ouverte pendant la préparation. Passages : ${when}.${serverN === 0 ? ' Aucun serveur en ligne pour l’instant : le lancement attendra qu’un serveur démarre.' : ''}`
        : `${p.kind === 'story' ? 'Story CTA' : `${p.perAcct} Reel(s) par compte`} sur ${r.n} iPhone(s), environ ${r.accounts} compte(s) (${targetLabel(p)}), sauf les comptes ajoutés depuis moins de 24 h. ${folderText(p)}, marché ${mLabel(p.market)}. Passages : ${when}.${serverN === 0 ? ' Aucun serveur en ligne pour l’instant : le lancement attendra qu’un serveur démarre.' : ''}`,
      confirmLabel: 'Lancer',
    })
    if (!yes) return
    setBusy(p.id)
    if (p.kind === 'trial') {
      setPrep({ id: p.id, done: 0, total: targets.length })
      const res = await prepareBestTrials(scope, targets, (done, total) => setPrep({ id: p.id, done, total }))
      setPrep(null)
      if (!res.ready) { setBusy(null); toast(`Aucune copie de Trial n’a pu être préparée (${res.failed[0]?.why ?? 'erreur'}) : rien n’est lancé`, 'bad'); return }
      if (res.failed.length) toast(`${res.failed.length} vidéo(s) sans copie prête (${res.failed[0].why}) : leurs comptes seront laissés de côté`, 'bad')
    }
    const out = await saveRoutine(scope, built.def, byName)
    setBusy(null)
    if (!out.ok) { toast(`Lancement impossible : ${out.error ?? 'erreur'}`, 'bad'); return }
    toast(p.repeat.mode === 'daily' ? `Routine créée : ${describeRepeat(p.repeat)} (heure de Paris)` : 'Lancement envoyé au serveur : suis-le dans l’onglet Serveur', 'ok')
    onLaunched()
  }
  const remove = async (p: PostingPreset) => {
    if (!await confirmDialog({ title: `Supprimer le preset « ${p.name} » ?`, text: 'Les lancements déjà faits ne sont pas touchés.', confirmLabel: 'Supprimer', danger: true })) return
    setBusy(p.id); const out = await deletePreset(scope, p.id); setBusy(null); setList(out.list)
  }

  const field = (label: string, body: ReactNode, hint?: string) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: '.03em', textTransform: 'uppercase', color: DIM }}>{label}</span>
      {body}
      {hint && <span style={{ fontSize: 12, color: DIM, lineHeight: 1.45 }}>{hint}</span>}
    </label>
  )
  const draftReach = useMemo(() => draft ? reach(draft) : null, [draft, phones]) // eslint-disable-line react-hooks/exhaustive-deps
  const draftGroups = useMemo(() => draft ? presetGroups(draft, phones) : [], [draft, phones])
  const folderSelect = (value: string, onPick: (f: string) => void, empty: string) => (
    <select value={value} onChange={e => onPick(e.target.value)} style={{ ...INP, cursor: 'pointer' }}>
      <option value="" style={OPT}>{empty}</option>
      {value && !folders.includes(value) && <option value={value} style={OPT} data-no-tr>{value}</option>}
      <BankFolderOptions folders={folders} models={models} optStyle={OPT} />
    </select>
  )
  const set = (patch: Partial<PostingPreset>) => setDraft(d => d ? { ...d, ...patch } : d)
  const setRepeat = (patch: Partial<PostingPreset['repeat']>) => setDraft(d => d ? { ...d, repeat: { ...d.repeat, ...patch } } : d)
  const setOpts = (patch: Partial<PostingPreset['opts']>) => setDraft(d => d ? { ...d, opts: { ...d.opts, ...patch } } : d)
  const check = (label: string, on: boolean, toggle: () => void) => (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: INK, cursor: 'pointer' }}>
      <input type="checkbox" checked={on} onChange={toggle} style={{ accentColor: GOLD, width: 15, height: 15 }} />{label}
    </label>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ flex: '1 1 320px', minWidth: 0, fontSize: 13, color: MUTED, lineHeight: 1.55 }}>
          Un preset garde une façon de poster : quels iPhones, quel dossier, quel marché, combien de posts et à quel rythme. Tu le lances d’un clic ; il tourne sur le serveur, PC éteint.
        </span>
        {!draft && <button type="button" style={GOLD_BTN} onClick={() => setDraft(blankPreset(newId()))}>＋ Nouveau preset</button>}
      </div>

      {draft && (
        <div style={{ ...CARD, padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: INK }}>{list.some(x => x.id === draft.id) ? 'Modifier le preset' : 'Nouveau preset'}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
            {field('Nom', <input value={draft.name} onChange={e => set({ name: e.target.value })} placeholder="ex. Reels France du soir" maxLength={80} style={INP} />)}
            {field('Quoi', <select value={draft.kind} onChange={e => set({ kind: e.target.value === 'story' ? 'story' : e.target.value === 'trial' ? 'trial' : 'reel' })} style={{ ...INP, cursor: 'pointer' }}>
              <option value="reel" style={OPT}>🎬 Reels</option>
              <option value="story" style={OPT}>🔗 Story CTA</option>
              <option value="trial" style={OPT}>🧪 Trials des meilleures vidéos</option>
            </select>, draft.kind === 'trial' ? 'Pas de dossier : chaque compte reposte en Reel d’essai ses propres Reels les plus vus.' : undefined)}
            {field('Sur quels iPhones', <select value={draft.target.mode === 'group' ? `g:${draft.target.group ?? ''}` : draft.target.mode === 'market' ? `m:${draft.target.market}` : 'all'}
              onChange={e => { const v = e.target.value; set({ target: v.startsWith('g:') ? { mode: 'group', group: v.slice(2) } : v.startsWith('m:') ? { mode: 'market', market: v.slice(2) as Market } : { mode: 'all' } }) }} style={{ ...INP, cursor: 'pointer' }}>
              <option value="all" style={OPT}>Tous les iPhones</option>
              {groups.length > 0 && <optgroup label="Un groupe" style={OPT}>{groups.map(g => <option key={g} value={`g:${g}`} style={OPT} data-no-tr>{g}</option>)}</optgroup>}
              <optgroup label="Un marché" style={OPT}>{MARKETS.map(m => <option key={m.k} value={`m:${m.k}`} style={OPT}>{m.label}</option>)}</optgroup>
            </select>, draftReach ? `${draftReach.n} iPhone(s), environ ${draftReach.accounts} compte(s) aujourd’hui.${draftReach.fresh ? ` ${draftReach.fresh} compte(s) de moins de 24 h laissé(s) de côté.` : ''}` : undefined)}
            {draft.kind !== 'trial' && field('Dossier de la Banque', <select value={draft.perGroup ? 'group' : 'one'} onChange={e => set({ perGroup: e.target.value === 'group' })} style={{ ...INP, cursor: 'pointer' }}>
              <option value="one" style={OPT}>Un seul dossier pour tous</option>
              <option value="group" style={OPT}>Un dossier par groupe d’iPhones</option>
            </select>, draft.perGroup ? 'Chaque iPhone prend les vidéos du dossier de son groupe : 2 modèles sur le même marché ne se mélangent pas.' : undefined)}
            {draft.kind !== 'trial' && field(draft.perGroup ? 'Dossier par défaut' : 'Dossier', folderSelect(draft.folder, f => set({ folder: f }), draft.perGroup ? 'Aucun (chaque groupe a le sien)' : 'Choisir un dossier…'),
              draft.perGroup ? 'Pour les iPhones sans groupe, ou un groupe sans dossier.' : draft.kind === 'story' ? 'Seules les copies spoofées du dossier sont publiées en Story.' : 'Chaque passage prend des vidéos jamais publiées du dossier.')}
            {field(draft.kind === 'story' ? 'Marché des textes CTA' : 'Marché des descriptions', <select value={draft.market} onChange={e => set({ market: e.target.value as Market })} style={{ ...INP, cursor: 'pointer' }}>
              {MARKETS.map(m => <option key={m.k} value={m.k} style={OPT}>{m.label}</option>)}
            </select>)}
            {draft.kind === 'reel' && field('Posts par compte, à chaque passage', <input type="number" min={1} max={20} value={draft.perAcct} onChange={e => set({ perAcct: Math.max(1, Math.min(20, Math.round(Number(e.target.value) || 1))) })} style={INP} />)}
            {draft.kind === 'trial' && field('Trials par compte, à chaque passage', <input type="number" min={1} max={10} value={draft.perAcct} onChange={e => set({ perAcct: Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 1))) })} style={INP} />)}
            {draft.kind === 'trial' && field('Parmi ses meilleures vidéos', <select value={draft.top} onChange={e => set({ top: Number(e.target.value) || 1 })} style={{ ...INP, cursor: 'pointer' }}>
              <option value={1} style={OPT}>Sa vidéo la plus vue</option>
              <option value={2} style={OPT}>Ses 2 vidéos les plus vues</option>
              <option value={3} style={OPT}>Ses 3 vidéos les plus vues</option>
            </select>, 'Parmi les 12 derniers Reels de chaque compte.')}
            {draft.kind === 'trial' && field('Vues minimum', <input type="number" min={0} step={500} value={draft.minViews} onChange={e => set({ minViews: Math.max(0, Math.round(Number(e.target.value) || 0)) })} style={INP} />, 'Un compte sans Reel à ce niveau ne reposte rien.')}
            {field('Rythme', <select value={draft.repeat.mode} onChange={e => setRepeat({ mode: e.target.value as PostingPreset['repeat']['mode'] })} style={{ ...INP, cursor: 'pointer' }}>
              <option value="once" style={OPT}>Une fois, tout de suite</option>
              <option value="every" style={OPT}>Toutes les X heures, N fois</option>
              <option value="daily" style={OPT}>Tous les jours (routine)</option>
            </select>)}
            {draft.repeat.mode === 'every' && field('Toutes les (heures)', <input type="number" min={0.5} max={24} step={0.5} value={draft.repeat.hours} onChange={e => setRepeat({ hours: Math.max(0.5, Math.min(24, Number(e.target.value) || 3)) })} style={INP} />)}
            {draft.repeat.mode === 'every' && field('Nombre de passages', <input type="number" min={1} max={SERIES_MAX} value={draft.repeat.count} onChange={e => setRepeat({ count: Math.max(1, Math.min(SERIES_MAX, Math.round(Number(e.target.value) || 1))) })} style={INP} />)}
            {draft.repeat.mode === 'every' && field('Premier passage', <input type="time" value={draft.repeat.start} onChange={e => setRepeat({ start: e.target.value })} style={INP} />, 'Heure de Paris. Vide = dès que tu lances le preset.')}
            {draft.repeat.mode === 'daily' && field('Heures', <input value={draft.repeat.times} onChange={e => setRepeat({ times: e.target.value })} placeholder="14:00, 19:30" style={INP} />, 'Heure de Paris, séparées par des virgules.')}
          </div>
          {draft.kind !== 'trial' && draft.perGroup && draftGroups.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
              {draftGroups.filter(g => g.group).map(g => <div key={g.group!} style={{ display: 'contents' }}>{field(`📁 Groupe ${g.group} · ${g.n} iPhone(s)`, folderSelect(draft.folders[g.group!] ?? '', f => set({ folders: { ...draft.folders, [g.group!]: f } }), draft.folder ? `Dossier par défaut (${draft.folder})` : 'Choisir un dossier…'))}</div>)}
            </div>
          )}
          {draft.kind !== 'trial' && !draft.perGroup && draftGroups.length > 1 && (
            <div style={{ fontSize: 12.5, color: WARN, lineHeight: 1.5 }}>
              {`⚠ Ces iPhones sont dans ${draftGroups.length} groupes (${draftGroups.map(g => `${g.group ?? 'sans groupe'} · ${g.n}`).join(', ')}) : ils recevront tous les vidéos du même dossier. Choisis « Un dossier par groupe d’iPhones » si ce sont des modèles différentes.`}
            </div>
          )}
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
            <label title={NEW_RULE} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: INK }}>
              <input type="checkbox" checked readOnly disabled style={{ accentColor: GOLD, width: 15, height: 15 }} />🆕 Sauf les comptes de moins de 24 h<span style={{ color: DIM }}>(toujours)</span>
            </label>
            {draft.kind !== 'story' && check('Nouvelle IP avant chaque compte', draft.opts.airplaneOn, () => setOpts({ airplaneOn: !draft.opts.airplaneOn }))}
            {check('iPhones en même temps', draft.opts.parallel, () => setOpts({ parallel: !draft.opts.parallel }))}
            {draft.kind !== 'story' && check('Lieu du marché', draft.opts.location, () => setOpts({ location: !draft.opts.location }))}
            {draft.kind === 'reel' && check('Reel d’essai (Trial)', draft.opts.trial, () => setOpts({ trial: !draft.opts.trial }))}
            {draft.kind === 'reel' && check('Retirer la vidéo de la Banque après publication', draft.opts.trash, () => setOpts({ trash: !draft.opts.trash }))}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: INK }}>
              Pause entre deux posts
              <input type="number" min={1} max={30} value={draft.opts.gapMin} onChange={e => setOpts({ gapMin: Math.max(1, Math.min(30, Math.round(Number(e.target.value) || 3))) })} style={{ ...INP, width: 70 }} />
              min
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <button type="button" style={BTN} onClick={() => setDraft(null)}>Annuler</button>
            <button type="button" style={GOLD_BTN} disabled={busy === 'save'} onClick={() => void save()}>Enregistrer le preset</button>
          </div>
        </div>
      )}

      {!list.length && !draft && (
        <div style={{ ...CARD, padding: 22, textAlign: 'center', color: MUTED, fontSize: 13.5, lineHeight: 1.6 }}>
          Aucun preset pour l’instant. Crée le premier : par exemple « tous les iPhones du groupe Modèle 1, 1 Reel par compte, toutes les 3 heures, 4 fois ».
        </div>
      )}

      {list.map(p => {
        const r = reach(p), issues = presetIssues(p, phones)
        return (
          <div key={p.id} style={{ ...CARD, padding: '13px 15px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', opacity: busy === p.id ? 0.6 : 1 }}>
            <div style={{ flex: '1 1 340px', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span data-no-tr style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{p.name}</span>
                <span style={{ ...CHIP, color: GOLD, borderColor: 'rgba(233,196,106,0.3)', background: 'rgba(233,196,106,0.1)' }}>{p.kind === 'story' ? '🔗 Story CTA' : p.kind === 'trial' ? `🧪 ${p.perAcct} Trial(s) par compte` : `🎬 ${p.perAcct} Reel(s) par compte`}</span>
                <span style={CHIP}>{describeRepeat(p.repeat)}</span>
              </div>
              <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12.5, color: MUTED }}>
                <span style={CHIP}>{`📱 ${targetLabel(p)} · ${r.n} iPhone(s), ~${r.accounts} compte(s)`}</span>
                <span title={NEW_RULE} style={CHIP}>{r.fresh ? `🆕 sauf ${r.fresh} compte(s) de moins de 24 h` : '🆕 sauf les comptes de moins de 24 h'}</span>
                {p.kind === 'trial' ? <span style={CHIP}>{`meilleures vidéos du compte · ${p.minViews} vues ou plus`}</span>
                  : p.perGroup ? <span title={folderText(p)} style={CHIP}>{`📁 un dossier par groupe (${presetGroups(p, phones).length})`}</span>
                  : <span data-no-tr style={CHIP}>{`📁 ${p.folder || '—'}`}</span>}
                <span style={CHIP}>{mLabel(p.market)}</span>
                {p.by && <span data-no-tr style={{ color: DIM }}>{p.by}</span>}
              </div>
              {issues.length > 0 && <div style={{ marginTop: 6, fontSize: 12.5, color: WARN }}>{`⚠ ${issues[0]}`}</div>}
              {prep?.id === p.id && <div style={{ marginTop: 6, fontSize: 12.5, color: GOLD }}>{`🧬 Préparation des copies : ${prep.done} / ${prep.total} vidéo(s)… garde cette page ouverte`}</div>}
            </div>
            <div style={{ flex: 'none', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" style={GOLD_BTN} disabled={busy === p.id || issues.length > 0} onClick={() => void launch(p)}>▶ Lancer</button>
              <button type="button" style={BTN} onClick={() => setDraft({ ...p })}>Modifier</button>
              <button type="button" style={BTN} title="Créer un preset à partir de celui-ci" onClick={() => setDraft({ ...p, id: newId(), name: `${p.name} (copie)` })}>Dupliquer</button>
              <button type="button" style={{ ...BTN, color: BAD }} onClick={() => void remove(p)}>✕</button>
            </div>
          </div>
        )
      })}

      {list.length > 0 && (
        <div style={{ fontSize: 12.5, color: DIM, lineHeight: 1.5 }}>
          Un lancement devient une série ou une routine du serveur : tu la suis, tu la mets en pause ou tu l’arrêtes dans{' '}
          <span role="button" onClick={onOpenServer} style={{ color: GOLD, cursor: 'pointer', fontWeight: 600 }}>Serveur</span>.
        </div>
      )}
    </div>
  )
}
