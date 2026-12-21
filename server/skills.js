// Skills: Inhalt (SKILL.md im Text des Raums, weitere Dateien in sfiles), Prüfsumme, Freigabe (Vier-Augen),
// ZIP-Import/-Export. Geprüft ist ein Skill, wenn Besitzer:in und ein Admin dieselbe Fassung freigegeben haben;
// sonst ist er nutzbar, aber als ungeprüft gekennzeichnet. Die zuletzt geprüfte Fassung wird aufbewahrt.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import * as docs from './docs.js'
import { db, save, now, person, principalOf, isPeopleAdmin, domainOf, DATA_DIR } from './store.js'
import { checkPath, checkSkill, isBinary, fileBytes, skillInfo, reviewStatus, slug, MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES } from '../shared/skillmodel.js'

const DIR = path.join(DATA_DIR, 'skills')
fs.mkdirSync(DIR, { recursive: true })

// ---------- Inhalt ----------
export const filesOf = room => room.sfiles.toJSON()
export const contentOf = room => ({ md: room.text.toString(), files: filesOf(room) })
// Prüfsumme über SKILL.md und alle Dateien (sortiert), unabhängig von der Reihenfolge im Speicher
export function hashOf ({ md, files }) {
  const h = crypto.createHash('sha256')
  h.update('SKILL.md\0' + md + '\0')
  for (const p of Object.keys(files || {}).sort()) { const v = files[p]; h.update(p + '\0' + (isBinary(v) ? 'b64:' + v.base64 : String(v)) + '\0') }
  return h.digest('hex')
}

// Dateien ändern: ops [{op:'set', path, content | base64, type?}, {op:'remove', path}, {op:'rename', path, to}]. Alles oder nichts.
export function applyFileOps (files, ops) {
  const next = Object.assign(Object.create(null), files)
  const changed = Object.create(null)
  const removed = new Set()
  for (const o of ops || []) {
    if (o.op === 'set') {
      const p = checkPath(o.path)
      const v = typeof o.base64 === 'string' ? { base64: o.base64.replace(/\s+/g, ''), type: String(o.type || 'application/octet-stream').slice(0, 100) } : String(o.content ?? '')
      if (fileBytes(v) > MAX_FILE_BYTES) throw new Error(`${p} ist zu groß (höchstens ${MAX_FILE_BYTES / 1024 / 1024} MB je Datei).`)
      next[p] = v; changed[p] = v; removed.delete(p)
    } else if (o.op === 'remove') {
      const p = checkPath(o.path)
      if (!(p in next)) throw new Error(`Datei ${p} gibt es nicht.`)
      delete next[p]; delete changed[p]; removed.add(p)
    } else if (o.op === 'rename') {
      const p = checkPath(o.path); const to = checkPath(o.to)
      if (!(p in next)) throw new Error(`Datei ${p} gibt es nicht.`)
      if (to in next) throw new Error(`Datei ${to} gibt es schon.`)
      next[to] = next[p]; changed[to] = next[p]; delete next[p]; delete changed[p]; removed.add(p); removed.delete(to)
    } else throw new Error(`Unbekannte Operation ${o.op} (set, remove, rename).`)
  }
  if (Object.keys(next).length > MAX_FILES) throw new Error(`Zu viele Dateien (höchstens ${MAX_FILES}).`)
  const total = Object.values(next).reduce((s, v) => s + fileBytes(v), 0)
  if (total > MAX_TOTAL_BYTES) throw new Error(`Der Skill wird zu groß (höchstens ${MAX_TOTAL_BYTES / 1e6} MB).`)
  return { next: { ...next }, changed: { ...changed }, removed: [...removed] }
}
export function writeFiles (room, actor, ops) {
  const r = applyFileOps(filesOf(room), ops)
  room.doc.transact(() => {
    for (const p of r.removed) room.sfiles.delete(p)
    for (const [p, v] of Object.entries(r.changed)) room.sfiles.set(p, v)
  }, { actor: actor.id })
  docs.snapshot(room.id, actor)
  return r.next
}

// ---------- ZIP ----------
const TEXT_EXT = /\.(md|markdown|txt|json|ya?ml|toml|csv|tsv|xml|html?|css|js|mjs|cjs|ts|tsx|jsx|py|sh|bash|zsh|rb|pl|ps1|sql|ini|cfg|conf|env\.example|svg|tex|r|go|rs|java|kt|swift|c|h|cpp|hpp)$/i
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ttf: 'font/ttf', otf: 'font/otf', woff2: 'font/woff2', zip: 'application/zip' }
function decodeFile (p, bytes) {
  if (TEXT_EXT.test(p) || !/\.[a-z0-9]+$/i.test(p)) {
    try {
      const s = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      if (!s.includes('\0')) return s
    } catch {}
  }
  return { base64: Buffer.from(bytes).toString('base64'), type: MIME[p.split('.').pop().toLowerCase()] || 'application/octet-stream' }
}
const SKIP = p => /(^|\/)(\.DS_Store|__MACOSX|Thumbs\.db|\.git|node_modules|__pycache__)(\/|$)/.test(p) || /(^|\/)\.collabhub\.json$/.test(p)

// ZIP (oder .skill) lesen: SKILL.md im Wurzelordner oder in genau einem Unterordner
export function fromZip (buf) {
  let total = 0; let count = 0
  let entries
  try {
    entries = unzipSync(new Uint8Array(buf), {
      filter: f => {
        if (f.name.endsWith('/') || SKIP(f.name)) return false
        count++; total += f.originalSize
        if (count > MAX_FILES + 1) throw new Error(`Zu viele Dateien im Archiv (höchstens ${MAX_FILES}).`)
        if (f.originalSize > MAX_FILE_BYTES || total > MAX_TOTAL_BYTES) throw new Error(`Das Archiv ist zu groß (höchstens ${MAX_FILE_BYTES / 1024 / 1024} MB je Datei, ${MAX_TOTAL_BYTES / 1e6} MB insgesamt).`)
        return true
      }
    })
  } catch (e) { throw new Error(/zu (groß|viele)/.test(e.message) ? e.message : 'Das Archiv ließ sich nicht lesen (ZIP erwartet).') }
  const names = Object.keys(entries)
  const main = names.filter(n => /(^|\/)SKILL\.md$/.test(n)).sort((a, b) => a.split('/').length - b.split('/').length)[0]
  if (!main) throw new Error('Im Archiv fehlt SKILL.md.')
  const root = main.slice(0, -'SKILL.md'.length)
  const files = Object.create(null)
  for (const n of names) {
    if (n === main || !n.startsWith(root)) continue
    const p = checkPath(n.slice(root.length))
    files[p] = decodeFile(p, entries[n])
  }
  const md = strFromU8(entries[main])
  const folder = root.replace(/\/$/, '').split('/').pop() || ''
  return { md, files: { ...files }, folder }
}
export function toZip ({ md, files }, folder) {
  const dir = slug(folder) || 'skill'
  const tree = { [`${dir}/SKILL.md`]: strToU8(md) }
  for (const [p, v] of Object.entries(files || {})) tree[`${dir}/${p}`] = isBinary(v) ? new Uint8Array(Buffer.from(v.base64, 'base64')) : strToU8(String(v))
  return Buffer.from(zipSync(tree, { level: 6 }))
}

// ---------- Freigabe ----------
const approvedFile = id => path.join(DIR, `${String(id).replace(/[^a-z0-9]/gi, '')}.json`)
export function approved (id) { try { return JSON.parse(fs.readFileSync(approvedFile(id), 'utf8')) } catch { return null } }
export function statusOf (meta, room = docs.getRoom(meta.id)) {
  const hash = hashOf(contentOf(room))
  const ap = approved(meta.id)
  return { hash, ...reviewStatus(meta.skillReview, ap && { hash: ap.hash, at: ap.at }, hash), review: meta.skillReview?.hash === hash ? meta.skillReview : null, approvedAt: ap?.at || null }
}
// Wer darf in welcher Rolle freigeben? Menschen mit Zugriff: die Besitzer:in als Besitzer:in,
// Admins (bei Org-Admins aus derselben Domain wie die Besitzer:in) als Admin, nie beides dieselbe Person.
export function rolesFor (me, meta) {
  if (!me || me.kind !== 'human' || !docs.canAccess(me, meta)) return []
  const roles = []
  if (meta.owner === me.id) roles.push('owner')
  const owner = person(meta.owner)
  if (meta.owner !== me.id && isPeopleAdmin(me) && (me.admin || domainOf(me) === domainOf(owner))) roles.push('admin')
  return roles
}
// Fassung mit Prüfsumme hash freigeben (role: owner|admin) oder Freigabe zurückziehen (revoke)
export function approve (me, meta, { hash, role, revoke = false }) {
  if (!meta || !Object.hasOwn(docs.allMeta(), meta.id) || docs.getMeta(meta.id) !== meta) throw new Error('Nicht gefunden.')
  if (role !== 'owner' && role !== 'admin') throw new Error('Unbekannte Rolle.')
  if (!rolesFor(me, meta).includes(role)) throw new Error(role === 'admin' ? 'Nur ein Admin (nicht die Besitzer:in selbst) kann als zweite Person freigeben.' : 'Nur die Besitzer:in kann so freigeben.')
  const room = docs.getRoom(meta.id)
  const c = contentOf(room)
  const cur = hashOf(c)
  if (hash !== cur) throw new Error('Der Skill wurde inzwischen geändert. Bitte die aktuelle Fassung ansehen und erneut freigeben.')
  if (!revoke && checkSkill(c.md, c.files).some(w => w.level === 'fehler')) throw new Error('Die Prüfliste enthält Fehler. Erst beheben, dann freigeben.')
  const old = meta.skillReview?.hash === cur ? meta.skillReview : {}
  const entry = revoke ? null : { id: me.id, name: me.name, at: now() }
  const r = { hash: cur, owner: role === 'owner' ? entry : old.owner || null, admin: role === 'admin' ? entry : old.admin || null }
  meta.skillReview = r
  save()
  if (r.owner && r.admin) {
    fs.writeFileSync(approvedFile(meta.id), JSON.stringify({ hash: cur, at: now(), by: [r.owner, r.admin], md: c.md, files: c.files }))
    docs.snapshot(meta.id, me, 'Geprüft')
  }
  return statusOf(meta, room)
}

// ---------- Katalog ----------
// Fassung zum Ausliefern: geprüft = zuletzt geprüfte Fassung (falls es eine gibt), aktuell = Arbeitsstand
export function delivery (meta, fassung = 'geprueft') {
  const room = docs.getRoom(meta.id)
  const st = statusOf(meta, room)
  const ap = approved(meta.id)
  if (fassung !== 'aktuell' && ap && st.status !== 'geprueft') {
    return { md: ap.md, files: ap.files, hash: ap.hash, status: 'geprueft', label: 'Geprüft', fassung: 'geprueft', hinweis: 'Zuletzt geprüfte Fassung. Der Arbeitsstand ist neuer und noch ungeprüft.', geprueftAm: ap.at }
  }
  return { ...contentOf(room), hash: st.hash, status: st.status, label: st.label, fassung: st.status === 'geprueft' ? 'geprueft' : 'aktuell', hinweis: st.text, geprueftAm: st.approvedAt }
}
// ---------- Skills am Projekt ----------
// Das Projekt verweist auf Skills (pr.skills), sie bleiben, wo sie sind. Sicherheit zuerst (Jan 21.12.):
// - verknüpfen darf nur, wem das Projekt gehört, und nur eigene Skills oder solche, die fürs ganze Team geteilt sind
//   (sonst würde das Projekt Zugriff weitergeben, den die Besitzer:in des Skills nicht gegeben hat);
// - Mitglieder ohne eigenen Zugriff bekommen über das Projekt nur die geprüfte Fassung, nur lesend;
//   ein Skill ohne geprüfte Fassung kommt bei ihnen nicht an.
// Die Regel wird bei jedem Zugriff neu geprüft: Teilt die Besitzer:in den Skill nicht mehr, wirkt der Verweis nicht mehr.
export const isSkill = meta => !!meta && !meta.trashed && docs.kindOf(meta) === 'skill'
export const linkable = (pr, meta) => !!pr && isSkill(meta) && (meta.owner === pr.owner || !!meta.team)
const projectsAll = () => Object.values(db().projects || {})
// Projekte, über die actor den Skill bekommt (Mitglied, Verweis gültig)
export function viaProjects (actor, meta) {
  const p = principalOf(actor)
  if (!p || !isSkill(meta)) return []
  return projectsAll().filter(pr => (pr.skills || []).includes(meta.id) && docs.projectMember(p, pr) && linkable(pr, meta))
}
// 'voll' (eigener Zugriff), 'projekt' (nur geprüfte Fassung, lesend) oder null
export function access (actor, meta) {
  if (!isSkill(meta)) return null
  if (docs.canAccess(actor, meta)) return 'voll'
  return viaProjects(actor, meta).length && approved(meta.id) ? 'projekt' : null
}
// Gültig verknüpfte Skills eines Projekts (für Projektseite und project_get)
export function ofProject (pr) {
  return (pr.skills || []).map(id => docs.getMeta(id)).filter(m => linkable(pr, m))
}
// Was actor über Projekte zusätzlich bekommt (ohne eigene Skills)
function projectSkills (actor) {
  const p = principalOf(actor)
  if (!p) return []
  const out = new Map()
  for (const pr of projectsAll()) {
    if (!(pr.skills || []).length || !docs.projectMember(p, pr)) continue
    for (const m of ofProject(pr)) if (!docs.canAccess(actor, m) && approved(m.id)) out.set(m.id, m)
  }
  return [...out.values()]
}

export function list (actor, { nurGeprueft = false, projekt = null } = {}) {
  const out = []
  const own = docs.listDocs(actor).filter(m => docs.kindOf(m) === 'skill')
  const inProject = projekt ? new Set(ofProject(projekt).map(m => m.id)) : null
  for (const meta of [...own, ...projectSkills(actor)]) {
    if (inProject && !inProject.has(meta.id)) continue
    const viaProjekt = !docs.canAccess(actor, meta)
    const d = delivery(meta)
    if (nurGeprueft && d.status !== 'geprueft') continue
    const info = skillInfo(d.md)
    out.push({ id: meta.id, titel: meta.title, name: info.name, description: info.description, status: d.status, fassung: d.fassung, hash: d.hash, dateien: Object.keys(d.files).length, besitzer: person(meta.owner)?.name || '', geaendert: meta.updated, ...(viaProjekt ? { ueber_projekt: viaProjects(actor, meta).map(pr => pr.title) } : {}) })
  }
  return out
}
// Skill per ID oder name finden (nur zugängliche)
export function find (actor, ref) {
  const r = String(ref || '').trim()
  const byId = docs.getMeta(r)
  if (byId && access(actor, byId)) return byId
  const named = m => skillInfo(access(actor, m) === 'projekt' ? delivery(m).md : docs.getRoom(m.id).text.toString()).name === r
  const own = docs.listDocs(actor).filter(m => docs.kindOf(m) === 'skill' && named(m))
  const hits = own.length ? own : projectSkills(actor).filter(named)
  if (hits.length > 1) {
    const checked = hits.filter(m => delivery(m).status === 'geprueft')
    if (checked.length === 1) return checked[0]
  }
  return hits[0] || null
}

