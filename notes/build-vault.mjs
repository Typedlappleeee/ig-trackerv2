#!/usr/bin/env node
// Coffre Obsidian de ScaleFlow : fabrique notes/ScaleFlow/ à partir de CLAUDE.md.
// Lancer depuis la racine du dépôt : node notes/build-vault.mjs
// Le dossier notes/ScaleFlow/ est EFFACÉ puis refait à chaque fois : ne rien y écrire à la main
// (les notes perso vont ailleurs dans notes/).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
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
    nodes[nodes.length - 1].c = tint(hex6(COLORS[top] ?? 0x4CC9F0)); nodes[nodes.length - 1].rub = top
  }
  for (const a of asks) { add(a, askName.get(a), 'demande', `Demandes/${askName.get(a)}`, `« ${a.quote} » (${a.date})`); nodes[nodes.length - 1].rub = units.find(x => x.name === a.note)?.rub }
  for (const [id, us] of mechUnits) {
    const cnt = new Map(); for (const u of us) cnt.set(u.rub, (cnt.get(u.rub) || 0) + 1)
    const top = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0]
    add('m:' + id, id, 'concept', null, `Mécanisme cité dans : ${[...us].map(u => u.name).join(' · ')}`)
    nodes[nodes.length - 1].c = tint(hex6(COLORS[top] ?? 0x9B5DE5)); nodes[nodes.length - 1].rub = top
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
  const hex = n => '#' + n.toString(16).padStart(6, '0')
  const groups = { accueil: { label: '🏠 Accueil', color: '#EF476F' } }
  for (const r of RUB_ORDER) groups[r] = { label: r, color: hex(COLORS[r] ?? 0x8D99AE) }
  groups.code = { label: 'Code', color: '#4CC9F0' }
  groups.demande = { label: 'Demandes', color: '#F8F9FA' }
  groups.concept = { label: 'Mécanismes', color: '#C77DFF' }
  const data = JSON.stringify({ nodes, links, groups, vault: 'notes', built: new Date().toISOString().slice(0, 10) }).replace(/</g, '\\u003c')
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
