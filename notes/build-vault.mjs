#!/usr/bin/env node
// Coffre Obsidian de ScaleFlow : fabrique notes/ScaleFlow/ à partir de CLAUDE.md.
// Lancer depuis la racine du dépôt : node notes/build-vault.mjs
// Le dossier notes/ScaleFlow/ est EFFACÉ puis refait à chaque fois : ne rien y écrire à la main
// (les notes perso vont ailleurs dans notes/).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'notes', 'ScaleFlow')
const src = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8').replace(/\r\n/g, '\n')
const lines = src.split('\n')

// ---------- 1. Découpage ----------
// Une note par titre ## / ###, une note par paragraphe qui commence par **Titre**,
// une note par puce « - **Titre** » longue (> 300 caractères).
const units = [] // { title, heading, body, kind }
let h2 = '', h3 = '', cur = null
const heading = () => h3 || h2
const startHeadingUnit = title => { cur = { title, heading: title, body: [], kind: 'section', children: [] }; units.push(cur) }

for (let i = 0; i < lines.length; i++) {
  const l = lines[i]
  const m = /^(#{1,3})\s+(.*)$/.exec(l)
  if (m) {
    if (m[1].length === 1) { if (m[2] !== 'CLAUDE.md') { h2 = m[2]; h3 = ''; startHeadingUnit(m[2]) } else cur = null; continue }
    if (m[1].length === 2) { h2 = m[2]; h3 = ''; startHeadingUnit(m[2]); continue }
    h3 = m[2]; startHeadingUnit(m[2]); continue
  }
  const bold = /^\*\*(.+?)\*\*/.exec(l)
  const bullet = /^- \*\*(.+?)\*\*/.exec(l)
  if (cur && bold && l.length > 300) {
    const u = { title: bold[1], heading: heading(), body: [l], kind: 'para', parent: cur }
    units.push(u); cur.children.push(u); continue
  }
  if (cur && bullet && l.length > 300) {
    const u = { title: bullet[1], heading: heading(), body: [l.replace(/^- /, '')], kind: 'bullet', parent: cur }
    units.push(u); cur.children.push(u); continue
  }
  if (cur) cur.body.push(l)
}

// ---------- 2. Titres courts et uniques ----------
function shortTitle(t) {
  let s = t.replace(/`/g, '').replace(/\*\*/g, '')
  const cut = s.search(/\s\((?!s\))|\s:\s«|\s—\s(?:demande|signalé)/)
  if (cut >= 8) s = s.slice(0, cut)
  s = s.replace(/[\\/:*?"<>|#^[\]]/g, '-').replace(/\s+/g, ' ').trim().replace(/[\s,.;:–—-]+$/, '')
  // Plus de MAJUSCULES criées dans les titres (sigles gardés), préfixe de la rubrique retiré.
  const SIGLES = new Set(['CTA', 'API', 'IP', 'JB', 'PC', 'ADB', 'RPA', 'CORS', 'WAN', 'SQL', 'VA', 'OCR', 'IA', 'CRM', 'MCP', 'RTI', 'URL', 'UX', 'UI'])
  const PROPRES = { PARIS: 'Paris' }
  s = s.replace(/(?<![A-Za-zÀ-ÿ])[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ]+(?![a-zà-ÿ])/g, w => SIGLES.has(w) ? w : (PROPRES[w] ?? w.toLowerCase()))
  s = s.replace(/^(iRemoTech|Banque|Genjutsu)\s+—\s+/, '')
  if (/^[a-zà-ÿ][a-zà-ÿ]/.test(s)) s = s.charAt(0).toUpperCase() + s.slice(1)
  if (s.length > 46) s = s.slice(0, 46).replace(/\s+\S*$/, '').replace(/[\s,.;:–—-]+$/, '') + '…'
  return s || 'Sans titre'
}
const used = new Map()
for (const u of units) {
  let s = shortTitle(u.title)
  const n = (used.get(s.toLowerCase()) || 0) + 1
  used.set(s.toLowerCase(), n)
  u.name = n > 1 ? `${s} (${n})` : s
}
const RENAME = { Genjutsu: 'Onglet Genjutsu', Story: 'Tâche automatique de type Story', Menu: 'Menu (Shell)', Accueil: 'Accueil ScaleFlow', 'Concurrency': 'Concurrency (GeeLark)' }
for (const u of units) if (RENAME[u.name]) u.name = RENAME[u.name]
// Titres de section trop vagues : on y ajoute leur rubrique parente.
for (const u of units) if (u.kind === 'section' && u.name === 'Implémentation') u.name = 'Crédits — implémentation'

// ---------- 3. Rubriques (dossiers) ----------
const RUBRIQUES = [
  ['Genjutsu', /genjutsu|higgsfield/i],
  ['Banque', /^banque|références|r[ée]f[ée]rences des mod/i],
  ['iRemoTech', /iremotech|story cta|trial|winner|routine|preset|série|statut instagram|lien en bio|liens cta|mode avion|interrupteurs|comptes frères|profil d.instagram|heures programmées|compte professionnel|passer en pro|copier le lien|compte derrière|api des stats|listes gardées/i],
  ['Autres services', /duoplus|reels facebook|scaleflow link|sous-titres/i],
  ['Équipe & rôles', /va création|inviter un membre|voir l.appli comme|orgs & permissions/i],
]
function rubriqueOf(u) {
  const t = u.title + ' ' + u.name
  for (const [r, re] of RUBRIQUES) if (re.test(t)) return r
  const h = u.heading
  if (/^Espaces/.test(h)) return 'Espaces & interface'
  if (/Posting execution|Server.side|Règles métier|Système de crédits|Coûts des actions|Tâches automatiques|Implémentation|Exécution serveur des Stories|GeeLark API|Media upload/i.test(h + ' ' + u.name)) return 'GeeLark'
  return 'Architecture'
}
for (const u of units) u.rub = rubriqueOf(u)
// Une section vide (tout est parti dans ses sous-notes) reste comme sommaire.
const RUB_ORDER = ['Architecture', 'Espaces & interface', 'iRemoTech', 'Genjutsu', 'Banque', 'GeeLark', 'Équipe & rôles', 'Autres services']
const RUB_INFO = {
  Architecture: 'Comment l’app est construite : PC + web, Supabase, Vercel, conventions, traductions, notes de mise à jour.',
  'Espaces & interface': 'Espaces (ScaleFlow, services), navigation, accueil, Veille, téléphone, performance, liens par page.',
  iRemoTech: 'Automatisation des iPhones : posting, Story CTA, setup, lien en bio, serveur, routines, presets, Suivi des comptes, stats.',
  Genjutsu: 'Rendus Higgsfield (Genjutsu, WAN, studio libre), modèles, presets de prompt.',
  Banque: 'Banque de contenus : modèles, dossiers, spoof, Références.',
  GeeLark: 'Téléphones cloud GeeLark : posting, stories, tâches automatiques, crédits, serveur Supabase.',
  'Équipe & rôles': 'Agence, rôles, VA création, invitations, aperçu « Voir l’appli comme… ».',
  'Autres services': 'DuoPlus, Reels Facebook, API publique ScaleFlow Link, sous-titres.',
}

// ---------- 4. Liens entre notes ----------
const FILE_RE = /[\w./-]+\.(?:tsx?|mjs|cjs|js|sql|json|html|ps1|sh)\b/g
const idsOf = text => {
  const out = new Set()
  for (const m of text.matchAll(/`([^`\n]{3,80})`/g)) out.add(m[1].trim())
  return out
}
for (const u of units) {
  u.text = u.body.join('\n').trim()
  u.ids = idsOf(u.text)
  u.files = new Set([...u.text.matchAll(FILE_RE)].map(m => m[0].replace(/^\.?\//, '')).filter(f => !/^\d/.test(f) && !/\.(?:com|net|io|ai|fr|app)\//.test(f) && !/^scratchpad\//.test(f)))
}
// Vrais chemins du dépôt : un nom cité seul (« App.tsx ») ou en partie (« src/lib/x.ts ») est rattaché au fichier qui existe.
const repoFiles = []
const SKIP = new Set(['node_modules', 'dist', 'dist-electron', 'release', '.git', '.harness', 'ScaleFlow'])
;(function walk(dir, rel) {
  let ents = []
  try { ents = readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of ents) {
    if (SKIP.has(e.name)) continue
    if (e.isDirectory()) walk(join(dir, e.name), rel ? rel + '/' + e.name : e.name)
    else repoFiles.push(rel ? rel + '/' + e.name : e.name)
  }
})(ROOT, '')
const realPath = f => {
  const hits = repoFiles.filter(r => r === f || r.endsWith('/' + f))
  if (hits.length === 1) return hits[0]
  const dm = hits.filter(h => h.startsWith('desktop-app/'))
  return dm.length === 1 ? dm[0] : f
}
for (const u of units) u.files = new Set([...u.files].map(realPath))
const full = new Map()
for (const u of units) for (const f of u.files) if (f.includes('/')) { const b = f.slice(f.lastIndexOf('/') + 1); if (!full.has(b)) full.set(b, new Set()); full.get(b).add(f) }
const longest = set => [...set].sort((a, b) => b.length - a.length)[0]
for (const u of units) u.files = new Set([...u.files].map(f => (!f.includes('/') && full.has(f) && full.get(f).size === 1) ? longest(full.get(f)) : f))
for (const u of units) { const fs = [...u.files]; u.files = new Set(fs.filter(f => !fs.some(g => g !== f && g.endsWith('/' + f)))) }
const freq = new Map()
for (const u of units) for (const id of u.ids) freq.set(id, (freq.get(id) || 0) + 1)
const tooCommon = id => (freq.get(id) || 0) > Math.max(6, units.length * 0.2)
for (const u of units) {
  const scored = []
  for (const v of units) {
    if (v === u) continue
    let s = 0
    for (const id of u.ids) if (v.ids.has(id) && !tooCommon(id)) s++
    if (v.rub === u.rub) s += 0.5
    if (s >= 2) scored.push([s, v])
  }
  scored.sort((a, b) => b[0] - a[0])
  u.related = scored.slice(0, 4).map(x => x[1])
}

// ---------- 5. Demandes du propriétaire (frise) ----------
const asks = []
const ASK_RE = /demandes? du propriétaire(?: du)?,?\s*(\d{2}\/\d{2}\/\d{4})\s*:\s*« ([^»]{3,300}) »/g
for (const u of units) for (const m of u.text.matchAll(ASK_RE)) asks.push({ date: m[1], quote: m[2].trim(), note: u.name })
const dkey = d => d.split('/').reverse().join('')
asks.sort((a, b) => dkey(b.date).localeCompare(dkey(a.date)))

// ---------- 5 bis. Mécanismes : identifiants cités entre `…` (fonctions, lignes sentinelles, réglages) ----------
const GENERIC = new Set(['null', 'true', 'false', 'over', 'pending', 'status', 'stats', 'queued', 'scheduled', 'failed', 'cancelled', 'deleted', 'routine', 'running', 'done', 'image', 'video', 'link', 'reel', 'story', 'setup', 'warmup', 'scan', 'carousel', 'space', 'folder', 'title', 'type', 'name', 'action', 'details', 'error', 'ok'])
const isMech = id => id.length >= 4 && id.length <= 48 && !/\s/.test(id) && !FILE_RE.test(id) && /[A-Za-z]/.test(id) && !GENERIC.has(id.toLowerCase()) && !/^https?:/.test(id)
FILE_RE.lastIndex = 0
const mechUnits = new Map()
for (const u of units) for (const id of u.ids) { FILE_RE.lastIndex = 0; if (!isMech(id)) continue; if (!mechUnits.has(id)) mechUnits.set(id, new Set()); mechUnits.get(id).add(u) }
const tagOf = id => { const t = id.replace(/[^A-Za-z0-9_/-]+/g, '_').replace(/^[_/-]+|[_/-]+$/g, ''); return /[A-Za-z]/.test(t) ? t : '' }

// ---------- 6. Écriture ----------
if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const link = u => `[[${u.name}]]`
const write = (rel, content) => { const p = join(OUT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, content) }
const header = (tags, extra = '') => `---\ntags: [${tags.join(', ')}]\nsource: CLAUDE.md${extra}\n---\n`

for (const u of units) {
  const mtags = [...u.ids].filter(id => mechUnits.has(id)).map(tagOf).filter(Boolean).slice(0, 40)
  const parts = [header([slug(u.rub), ...new Set(mtags)]), `# ${u.name}\n`]
  if (u.text) parts.push(u.text + '\n')
  const kids = (u.children || []).filter(c => c.rub === u.rub)
  if (kids.length) parts.push('## Sous-notes\n\n' + kids.map(c => `- ${link(c)}`).join('\n') + '\n')
  const links = [`- Rubrique : [[${u.rub}]]`]
  if (u.parent && u.parent.rub === u.rub) links.push(`- Dans : ${link(u.parent)}`)
  if (u.related.length) links.push(`- Voir aussi : ${u.related.map(link).join(' · ')}`)
  if (u.files.size) links.push(`- Fichiers : ${[...u.files].slice(0, 12).map(f => '`' + f + '`').join(', ')}`)
  parts.push('## Liens\n\n' + links.join('\n') + '\n')
  write(join(u.rub, u.name + '.md'), parts.join('\n'))
}

const byRub = new Map(RUB_ORDER.map(r => [r, []]))
for (const u of units) (byRub.get(u.rub) || byRub.set(u.rub, []).get(u.rub)).push(u)
for (const [r, list] of byRub) {
  if (!list.length) continue
  const tops = list.filter(u => !u.parent || u.parent.rub !== r)
  const body = [header(['scaleflow', 'sommaire']), `# ${r}\n`, `${RUB_INFO[r] || ''}\n`, '## Notes\n']
  for (const u of tops) {
    body.push(`- ${link(u)}`)
    for (const c of (u.children || []).filter(c => c.rub === r)) body.push(`  - ${link(c)}`)
  }
  body.push('\n← [[🏠 Accueil]]\n')
  write(r + '.md', body.join('\n'))
}

// Fichiers du code → notes
const fileMap = new Map()
for (const u of units) for (const f of u.files) { if (!fileMap.has(f)) fileMap.set(f, new Set()); fileMap.get(f).add(u) }
const byDir = new Map()
for (const f of [...fileMap.keys()].sort()) { const d = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '(racine)'; if (!byDir.has(d)) byDir.set(d, []); byDir.get(d).push(f) }
const fparts = [header(['scaleflow', 'code']), '# Fichiers du code\n', 'Chaque fichier cité dans la doc, avec les notes qui en parlent.\n']
for (const [d, fs] of [...byDir].sort((a, b) => a[0].localeCompare(b[0]))) {
  fparts.push(`## ${d}\n`)
  for (const f of fs) fparts.push(`- \`${f}\` — ${[...fileMap.get(f)].slice(0, 6).map(link).join(' · ')}`)
  fparts.push('')
}
fparts.push('← [[🏠 Accueil]]\n')
write('Fichiers du code.md', fparts.join('\n'))

// Demandes du propriétaire
const aparts = [header(['scaleflow', 'demandes']), '# Demandes du propriétaire\n', 'Les demandes citées dans la doc, de la plus récente à la plus ancienne.\n']
let lastDate = ''
for (const a of asks) {
  if (a.date !== lastDate) { aparts.push(`\n## ${a.date}\n`); lastDate = a.date }
  aparts.push(`- « ${a.quote} » → [[${a.note}]]`)
}
aparts.push('\n← [[🏠 Accueil]]\n')
write('Demandes du propriétaire.md', aparts.join('\n'))

// Accueil
const intro = units.find(u => u.name === 'ScaleFlow' && u.kind === 'para') || units.find(u => /What this is/.test(u.title))
const home = [header(['scaleflow', 'accueil']), '# 🏠 ScaleFlow\n',
  'Toute la doc de ScaleFlow, rangée par rubrique. Ouvre la **vue graphique** (Ctrl/Cmd + G) pour voir comment tout est relié.\n',
  '## Rubriques\n',
  ...RUB_ORDER.filter(r => byRub.get(r)?.length).map(r => `- [[${r}]] — ${byRub.get(r).length} notes · ${RUB_INFO[r]}`),
  '',
  '## Index\n',
  `- [[Demandes du propriétaire]] — ${asks.length} demandes, par date`,
  `- [[Fichiers du code]] — ${fileMap.size} fichiers et les notes qui en parlent`,
  existsSync(join(ROOT, 'notes', 'veille-comptes-par-marche.md')) ? '- [[veille-comptes-par-marche]] — comptes de veille par marché' : null,
  '',
  intro ? `## En bref\n\n${intro.text}\n` : null,
  '---',
  `Généré à partir de \`CLAUDE.md\` par \`node notes/build-vault.mjs\` (${units.length} notes). Ce dossier est refait à chaque fois : écris tes notes perso ailleurs dans \`notes/\`.\n`,
]
write('🏠 Accueil.md', home.filter(x => x !== null).join('\n'))

const COLORS = {
  iRemoTech: 0xE9C46A, Genjutsu: 0x9B5DE5, Banque: 0x2A9D8F, GeeLark: 0x3A86FF,
  'Espaces & interface': 0xF15BB5, Architecture: 0x8D99AE, 'Équipe & rôles': 0xFB8500, 'Autres services': 0x06D6A0,
}

// ---------- 7. Notes « Code » et « Demandes » (satellites du graphe) ----------
const codeName = new Map()
{
  const byBase = new Map()
  for (const f of fileMap.keys()) { const b = f.slice(f.lastIndexOf('/') + 1); byBase.set(b, (byBase.get(b) || 0) + 1) }
  const clean = t => t.replace(/[\\/:*?"<>|#^[\]]/g, '-')
  for (const f of fileMap.keys()) {
    const parts = f.split('/'); const b = parts[parts.length - 1]
    codeName.set(f, clean(byBase.get(b) > 1 && parts.length > 1 ? `${parts[parts.length - 2]} › ${b}` : b))
  }
}
const codeDir = f => f.includes('/') ? f.slice(0, f.lastIndexOf('/')).split('/').join(' › ') : 'racine'
for (const [f, us] of fileMap) {
  write(join('Code', codeDir(f), codeName.get(f) + '.md'), [header(['scaleflow', 'code']), `# ${codeName.get(f)}\n`, `Fichier \`${f}\`\n`,
    '## Notes qui en parlent\n', ...[...us].map(u => `- ${link(u)}`), '\n← [[Fichiers du code]]\n'].join('\n'))
}
const askName = new Map()
{
  const usedA = new Set()
  for (const a of asks) {
    const iso = a.date.split('/').reverse().join('-')
    let q = a.quote.replace(/[\\/:*?"<>|#^[\]]/g, '-').replace(/\s+/g, ' ')
    if (q.length > 42) q = q.slice(0, 42).replace(/\s+\S*$/, '') + '…'
    let n = `${iso} — ${q}`, k = 2
    while (usedA.has(n.toLowerCase())) n = `${iso} — ${q} (${k++})`
    usedA.add(n.toLowerCase()); askName.set(a, n)
    write(join('Demandes', n + '.md'), [header(['scaleflow', 'demande']), `# Demande du ${a.date}\n`, `> « ${a.quote} »\n`, `Fait dans : [[${a.note}]]\n`, '← [[Demandes du propriétaire]]\n'].join('\n'))
  }
}

// ---------- 8. « Cerveau ScaleFlow.html » : le graphe en page web (ouvrir d'un double-clic) ----------
{
  const plain = t => t.replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim()
  const nodes = [], links = [], idOf = new Map()
  const add = (key, name, group, path, text) => { idOf.set(key, nodes.length); nodes.push({ id: nodes.length, name, group, path, text }) }
  add('home', '🏠 Accueil', 'accueil', '🏠 Accueil', 'Le sommaire du cerveau de ScaleFlow.')
  for (const r of RUB_ORDER) if (byRub.get(r)?.length) { add('rub:' + r, r, r, r, RUB_INFO[r] || ''); nodes[nodes.length - 1].rub = r }
  for (const u of units) { add(u, u.name, u.rub, `${u.rub}/${u.name}`, plain(u.text).slice(0, 520)); nodes[nodes.length - 1].rub = u.rub }
  const hex6 = n => '#' + n.toString(16).padStart(6, '0')
  const tint = h => { const n = parseInt(h.slice(1), 16); const m = c => Math.round(c + (255 - c) * 0.18); return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(m).map(v => v.toString(16).padStart(2, '0')).join('') }
  for (const [f, us] of fileMap) {
    const cnt = new Map(); for (const u of us) cnt.set(u.rub, (cnt.get(u.rub) || 0) + 1)
    const top = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0]
    add('f:' + f, codeName.get(f), 'code', `Code/${codeDir(f)}/${codeName.get(f)}`, `${f}\nUtilisé dans : ${[...us].map(u => u.name).join(' · ')}`)
    nodes[nodes.length - 1].c = tint(hex6(COLORS[top] ?? 0x4CC9F0)); nodes[nodes.length - 1].rub = top; nodes[nodes.length - 1].near = idOf.get([...us][0])
  }
  for (const a of asks) { const u0 = units.find(x => x.name === a.note); add(a, askName.get(a), 'demande', `Demandes/${askName.get(a)}`, `« ${a.quote} » (${a.date})`); nodes[nodes.length - 1].rub = u0?.rub; nodes[nodes.length - 1].near = u0 ? idOf.get(u0) : undefined }
  for (const [id, us] of mechUnits) {
    const cnt = new Map(); for (const u of us) cnt.set(u.rub, (cnt.get(u.rub) || 0) + 1)
    const top = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0]
    add('m:' + id, id, 'concept', null, `Mécanisme cité dans : ${[...us].map(u => u.name).join(' · ')}`)
    nodes[nodes.length - 1].c = tint(hex6(COLORS[top] ?? 0x9B5DE5)); nodes[nodes.length - 1].rub = top; nodes[nodes.length - 1].near = idOf.get([...us][0])
  }
  const seen = new Set()
  const L = (a, b) => { const x = idOf.get(a), y = idOf.get(b); if (x == null || y == null || x === y) return; const k = x < y ? x + ':' + y : y + ':' + x; if (seen.has(k)) return; seen.add(k); links.push({ source: x, target: y }) }
  for (const r of RUB_ORDER) L('home', 'rub:' + r)
  for (const u of units) {
    if (u.parent && u.parent.rub === u.rub) L(u, u.parent); else L(u, 'rub:' + u.rub)
    for (const v of u.related) L(u, v)
  }
  for (const [f, us] of fileMap) for (const u of us) L('f:' + f, u)
  for (const a of asks) { const u = units.find(x => x.name === a.note); if (u) L(a, u) }
  for (const [id, us] of mechUnits) for (const u of us) L('m:' + id, u)
  // ---------- Le reste du cerveau : autres projets, souvenirs de travail (commits), conversations ----------
  const rubOfPath = p => {
    if (/^dreamymeow\//.test(p)) return 'p:dreamymeow'
    if (/^website\//.test(p)) return 'p:website'
    if (/^selfhost\//.test(p)) return 'p:selfhost'
    if (/^(main|app|make_icon)\.py$|^templates\//.test(p)) return 'p:igtracker'
    if (/^notes\//.test(p)) return 't:Second cerveau'
    if (/genjutsu|hfStudio|HfStudio|gj[A-Z]/i.test(p)) return 'Genjutsu'
    if (/irt|iremotech|BlowAutoPilot|irt-worker/i.test(p)) return 'iRemoTech'
    if (/bank/i.test(p)) return 'Banque'
    if (/geelark|MassPosting|StoryLink|Warmup|run-scheduled|Tasks|Scheduled/i.test(p)) return 'GeeLark'
    if (/duoplus|\/fb\.js|FbComposer|\/v1\.js|\/link\.js|Subtitles/i.test(p)) return 'Autres services'
    if (/teamRoles|rolePreview|Settings|invite/i.test(p)) return 'Équipe & rôles'
    if (/Shell|App\.tsx|SfHome|Viral|Landing|Intro|mobile|spaces|pageLink/i.test(p)) return 'Espaces & interface'
    return 'Architecture'
  }
  const EXTRA_COL = {
    'p:dreamymeow': '#FF8FAB', 'p:website': '#FFD166', 'p:selfhost': '#90E0EF', 'p:igtracker': '#ADB5BD',
    't:Contenu & IA': '#FF9E00', 't:Vie perso': '#FF5D8F', 't:PC & Windows': '#8D99AE', 't:Organisation': '#B8F2E6', 't:Divers': '#CDB4DB', 't:Second cerveau': '#C77DFF',
  }
  const colOfRub = r => EXTRA_COL[r] || hex6(COLORS[r] ?? 0x8D99AE)
  const hubOfRub = r => r.startsWith('p:') || r.startsWith('t:') ? r : 'rub:' + r
  const PROJ = {
    'p:dreamymeow': ['Dreamymeow', 'Site Dreamymeow : comptes, licences, banque de vidéos.'],
    'p:website': ['Site vitrine', 'Le site web (Vite + Tailwind).'],
    'p:selfhost': ['Téléphones maison', 'Cloud phones maison branchés sur ScaleFlow.'],
    'p:igtracker': ['IG Tracker (ancien)', 'L’ancien tableau de bord Python, avant ScaleFlow.'],
  }
  for (const [k, [name, txt]] of Object.entries(PROJ)) { add(k, name, 'projet', null, txt); Object.assign(nodes[nodes.length - 1], { rub: k, hub: true, c: EXTRA_COL[k] }) }
  for (const t of ['Contenu & IA', 'Vie perso', 'PC & Windows', 'Organisation', 'Second cerveau', 'Divers']) {
    add('t:' + t, t, 'sujet', null, `Sujet de conversation : ${t}`); Object.assign(nodes[nodes.length - 1], { rub: 't:' + t, hub: true, c: EXTRA_COL['t:' + t] })
  }
  L('home', 't:Second cerveau')
  let repoFilesList = []
  try { repoFilesList = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(Boolean) } catch {}
  for (const f of repoFilesList) {
    const r = rubOfPath(f); if (!r.startsWith('p:')) continue
    if (/\/(vendor|ffmpeg|public)\/|package-lock|\.(png|jpe?g|webp|ico|svg|wasm)$/.test(f)) continue
    add('pf:' + f, f.slice(f.lastIndexOf('/') + 1), 'projet', null, f); Object.assign(nodes[nodes.length - 1], { rub: r, c: tint(EXTRA_COL[r]) })
    nodes[nodes.length - 1].near = idOf.get(r); L('pf:' + f, r)
  }
  // Souvenirs de travail : chaque commit, relié aux fichiers qu'il a touchés
  let commits = []
  try {
    const raw = execSync('git log --no-merges --date=short --format=%x1e%h%x1f%ad%x1f%s --name-only', { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 << 20 })
    commits = raw.split('\x1e').filter(Boolean).map(b => { const [head, ...rest] = b.split('\n'); const [h, date, subj] = head.split('\x1f'); return { h, date, subj, files: rest.map(x => x.trim()).filter(Boolean) } })
  } catch {}
  for (const c of commits) {
    // Zone du souvenir : d'abord le sujet du commit, sinon les fichiers touchés (hors fichiers touchés à chaque fois)
    const cnt = new Map(); for (const f of c.files) { if (/i18n|changelog|CLAUDE\.md|package(-lock)?\.json|\.test\.|^notes\/ScaleFlow/.test(f)) continue; const r = rubOfPath(f); cnt.set(r, (cnt.get(r) || 0) + 1) }
    const SUBJ = [[/cerveau|obsidian|coffre/i, 't:Second cerveau'], [/dreamy/i, 'p:dreamymeow'], [/genjutsu|higgsfield|studio libre/i, 'Genjutsu'], [/banque|bank|spoof/i, 'Banque'], [/irt|iremotech|iphone|story cta|posting|routine|preset|serveur|lien en bio|suivi|trial|winner|mode avion|statut|scan/i, 'iRemoTech'], [/geelark|mass ?posting|warm-?up|watchguard/i, 'GeeLark'], [/duoplus|facebook|reels fb|scaleflow link|sous-titres|subtitles/i, 'Autres services'], [/équipe|rôle|va création|invit|aperçu/i, 'Équipe & rôles'], [/veille|accueil|menu|espace|landing|page publique|mobile|téléphone|intro|navigation/i, 'Espaces & interface']]
    const r = SUBJ.find(([re]) => re.test(c.subj))?.[1] || [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Architecture'
    const nm = c.subj.length > 70 ? c.subj.slice(0, 70).replace(/\s+\S*$/, '') + '…' : c.subj
    add('k:' + c.h, nm, 'souvenir', null, `Commit du ${c.date.split('-').reverse().join('/')} · ${c.files.length} fichier(s)\n${c.files.slice(0, 10).join('\n')}`)
    Object.assign(nodes[nodes.length - 1], { rub: r, c: tint(colOfRub(r)), date: c.date })
    let n = 0; for (const f of c.files) if (idOf.has('f:' + f) && n < 5) { L('k:' + c.h, 'f:' + f); n++ }
    if (!n) L('k:' + c.h, hubOfRub(r))
  }
  // Conversations avec Claude : seulement la date et le sujet (notes/souvenirs.json, jamais le texte)
  let convo = []
  try { convo = JSON.parse(readFileSync(join(ROOT, 'notes', 'souvenirs.json'), 'utf8')).list || [] } catch {}
  const TOPIC_HUB = { iRemoTech: 'rub:iRemoTech', Genjutsu: 'rub:Genjutsu', Banque: 'rub:Banque', GeeLark: 'rub:GeeLark', Dreamymeow: 'p:dreamymeow', ScaleFlow: 'home' }
  const unitNamed = re => units.find(u => re.test(u.name))
  const linkBio = unitNamed(/^Lien en bio$/), veille = unitNamed(/^Veille de contenu/)
  convo.forEach((m, i) => {
    let hub = TOPIC_HUB[m.topic] || ('t:' + m.topic)
    if (m.topic === 'Lien en bio & CTA') hub = linkBio || 'rub:iRemoTech'
    if (m.topic === 'Veille') hub = veille || 'rub:Espaces & interface'
    if (!idOf.has(hub)) hub = 't:Divers'
    const hn = nodes[idOf.get(hub)]
    const when = m.at ? `${m.at.slice(8, 10)}/${m.at.slice(5, 7)} ${m.at.slice(11, 16)}` : ''
    add('c:' + i, `Conversation · ${when}`, 'conversation', null, `Message à Claude du ${when} · sujet : ${m.topic}`)
    const r = hn.rub || 'Architecture'
    Object.assign(nodes[nodes.length - 1], { rub: r, c: tint(colOfRub(r)), date: m.at.slice(0, 10) })
    L('c:' + i, hub)
  })
  const hex = n => '#' + n.toString(16).padStart(6, '0')
  const groups = { accueil: { label: '🏠 Accueil', color: '#EF476F' } }
  for (const r of RUB_ORDER) groups[r] = { label: r, color: hex(COLORS[r] ?? 0x8D99AE) }
  groups.code = { label: 'Code', color: '#4CC9F0' }
  groups.demande = { label: 'Demandes', color: '#F8F9FA' }
  groups.concept = { label: 'Mécanismes', color: '#C77DFF' }
  groups.projet = { label: 'Autres projets', color: '#FF8FAB' }
  groups.sujet = { label: 'Sujets perso', color: '#FF9E00' }
  groups.souvenir = { label: 'Souvenirs de travail', color: '#9FB4FF' }
  groups.conversation = { label: 'Conversations', color: '#FFD6A5' }
  // Lignes de code du dépôt (hors notes, images, bibliothèques) : le cortex du cerveau 3D a un point par ligne.
  let codeLines = 0
  for (const f of repoFilesList) {
    if (/^notes\/|package-lock|\.(png|jpe?g|webp|ico|svg|wasm|woff2?|ttf|mp4|mp3|pdf|gif|icns|zip)$|\/vendor\/|^dreamymeow\/ffmpeg/.test(f)) continue
    try { const t = readFileSync(join(ROOT, f), 'utf8'); let n = 0; for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 10) n++; codeLines += n } catch {}
  }
  const data = JSON.stringify({ codeLines, nodes, links, groups, regionColors: Object.fromEntries([...RUB_ORDER.map(r => [r, colOfRub(r)]), ...Object.entries(EXTRA_COL)]), vault: 'notes', built: new Date().toISOString().slice(0, 10) }).replace(/</g, '\\u003c')
  // 3D (page principale) et 2D (repli, appareils sans WebGL)
  const fill = (tpl, out) => writeFileSync(join(ROOT, 'notes', out), readFileSync(join(ROOT, 'notes', tpl), 'utf8').replace('/*DATA*/null', () => data))
  fill('brain3d-template.html', 'Cerveau ScaleFlow.html')
  fill('brain-template.html', 'Cerveau ScaleFlow 2D.html')
}

// Réglages de la vue graphique du coffre (notes/.obsidian/graph.json, versionné).
const graph = {
  'collapse-filter': true,
  search: '-file:"Fichiers du code" -file:"Demandes du propriétaire" -path:SCALEFLOW1',
  showTags: true, showAttachments: false, hideUnresolved: true, showOrphans: true,
  'collapse-color-groups': true,
  colorGroups: [
    { query: 'file:"🏠 Accueil"', color: { a: 1, rgb: 0xEF476F } },
    { query: 'path:"ScaleFlow/Code"', color: { a: 1, rgb: 0x4CC9F0 } },
    { query: 'path:"ScaleFlow/Demandes"', color: { a: 1, rgb: 0xF8F9FA } },
    ...RUB_ORDER.map(r => ({ query: `path:"ScaleFlow/${r}"`, color: { a: 1, rgb: COLORS[r] ?? 0x8D99AE } })),
  ],
  'collapse-display': true, showArrow: false, textFadeMultiplier: 2, nodeSizeMultiplier: 1.15, lineSizeMultiplier: 0.45,
  'collapse-forces': true, centerStrength: 0.55, repelStrength: 12, linkStrength: 0.8, linkDistance: 90, scale: 0.5, close: true,
}
mkdirSync(join(ROOT, 'notes', '.obsidian'), { recursive: true })
writeFileSync(join(ROOT, 'notes', '.obsidian', 'graph.json'), JSON.stringify(graph, null, 2) + '\n')
writeFileSync(join(ROOT, 'notes', '.obsidian', 'appearance.json'), JSON.stringify({ theme: 'obsidian', accentColor: '#9B5DE5', enabledCssSnippets: ['scaleflow-neon'] }, null, 2) + '\n')

console.log(`${units.length} notes · ${asks.length} demandes · ${fileMap.size} fichiers → notes/ScaleFlow/`)
