// Löschkonzept (docs/LOESCHKONZEPT.md): was beim Löschen eines Dokuments oder Kontos mitgeht
// und was regelmäßig automatisch aufgeräumt wird.
import * as merken from './merken.js'
import * as warten from './warten.js'
import fs from 'node:fs'
import path from 'node:path'
import { db, save, person, DATA_DIR } from './store.js'
import { deleteDoc } from './docs.js'
import * as audit from './audit.js'

const APPDATA = path.join(DATA_DIR, 'appdata')
const MEDIA = path.join(DATA_DIR, 'media')
const DOCS = path.join(DATA_DIR, 'docs')
const DAY = 86400000
export const GONE = 'Gelöschte Person'

// Dokument mit allem, was daran hängt: Inhalt, Versionen, App-Vorschau, App-Daten aller Personen, öffentlicher Link
export function deleteDocFully (id) {
  deleteDoc(id)
  fs.rmSync(path.join(APPDATA, `${String(id).replace(/[^a-f0-9]/g, '')}.json`), { force: true })
}

// Konto löschen: Person, ihre Agenten und alle Zugänge; eigene Dokumente werden gelöscht,
// in fremden Dokumenten verschwindet sie aus Mitarbeitenden, App-Daten und Versionsliste.
export function deletePerson (id) {
  const p = person(id)
  if (!p || p.kind !== 'human') return null
  const s = db()
  const agents = Object.values(s.people).filter(a => a.kind === 'agent' && a.principal === id).map(a => a.id)
  const ids = new Set([id, ...agents])
  let docs = 0
  for (const m of Object.values(s.docs)) {
    if (m.owner === id) { deleteDocFully(m.id); docs++; continue }
    if ((m.editors || []).includes(id)) m.editors = m.editors.filter(e => e !== id)
    if (m.pub && ids.has(m.pub.by)) delete m.pub.by
    warten.forget(m, ids)
  }
  // Projekte: eigene verschwinden (übrige Assets anderer bleiben lose erhalten), in fremden fällt die Mitgliedschaft weg
  for (const pr of Object.values(s.projects || {})) {
    if (pr.owner === id) { for (const m of Object.values(s.docs)) if (m.project === pr.id) delete m.project; delete s.projects[pr.id]; continue }
    if ((pr.members || []).includes(id)) pr.members = pr.members.filter(e => e !== id)
    warten.forget(pr, ids)
  }
  for (const key of ['sessions', 'loginLinks', 'codes', 'tokens']) {
    for (const [k, v] of Object.entries(s[key])) if (ids.has(v.personId) || ids.has(v.agentId)) delete s[key][k]
  }
  for (const a of ids) { delete s.people[a]; merken.forget(a) }
  scrubFiles(ids)
  save()
  return { docs, agents: agents.length }
}

// App-Daten und Namen in Versionslisten der verbleibenden Dokumente bereinigen
function scrubFiles (ids) {
  for (const f of safeList(APPDATA)) {
    const file = path.join(APPDATA, f)
    try {
      const all = JSON.parse(fs.readFileSync(file, 'utf8'))
      let hit = false
      for (const i of ids) if (i in all) { delete all[i]; hit = true }
      if (hit) fs.writeFileSync(file, JSON.stringify(all))
    } catch {}
  }
  for (const f of safeList(DOCS).filter(f => f.endsWith('.versions.json'))) {
    const file = path.join(DOCS, f)
    try {
      const list = JSON.parse(fs.readFileSync(file, 'utf8'))
      let hit = false
      for (const v of list) for (const b of v.by || []) if (ids.has(b.id)) { b.id = ''; b.name = GONE; hit = true }
      if (hit) fs.writeFileSync(file, JSON.stringify(list))
    } catch {}
  }
}

const safeList = dir => { try { return fs.readdirSync(dir) } catch { return [] } }

// Bilder, auf die kein Dokument (Inhalt, Versionen) und keine App-Daten mehr verweisen, nach einer Schonfrist löschen
export function pruneMedia (graceDays = 7) {
  const files = safeList(MEDIA).filter(f => /^[a-f0-9]{40}\.\w+$/.test(f))
  if (!files.length) return 0
  const used = new Set()
  const re = /[a-f0-9]{40}\.(?:png|jpe?g|gif|webp)/g
  for (const dir of [DOCS, APPDATA]) {
    for (const f of safeList(dir)) {
      try { for (const m of fs.readFileSync(path.join(dir, f), 'latin1').matchAll(re)) used.add(m[0]) } catch {}
    }
  }
  const cutoff = Date.now() - graceDays * DAY
  let n = 0
  for (const f of files) {
    if (used.has(f)) continue
    try { if (fs.statSync(path.join(MEDIA, f)).mtimeMs < cutoff) { fs.rmSync(path.join(MEDIA, f)); n++ } } catch {}
  }
  return n
}

// Abgelaufene öffentliche Links ganz entfernen (sie gelten ohnehin nicht mehr)
export function pruneLinks (t = Date.now()) {
  let n = 0
  for (const m of Object.values(db().docs)) if (m.pub?.expires && m.pub.expires < t) { delete m.pub; n++ }
  if (n) save()
  return n
}

// Papierkorb: nach TRASH_DAYS (Standard 30, mindestens 1) endgültig löschen
export const TRASH_DAYS = Math.max(1, Number(process.env.TRASH_DAYS) || 30)
export function pruneTrash (days = TRASH_DAYS) {
  const cutoff = Date.now() - days * DAY
  let n = 0
  for (const m of Object.values(db().docs)) if (m.trashed && m.trashed.at < cutoff) { deleteDocFully(m.id); n++ }
  // Projekte im Papierkorb: nur der Projekteintrag geht, die Assets bleiben lose erhalten
  for (const pr of Object.values(db().projects || {})) {
    if (!pr.trashed || pr.trashed.at >= cutoff) continue
    for (const m of Object.values(db().docs)) if (m.project === pr.id) delete m.project
    delete db().projects[pr.id]
    n++
  }
  if (n) save()
  return n
}

// Sicherungen vor einer Formatumstellung und beiseitegelegte beschädigte Dateien nach 30 Tagen löschen, Reste abgebrochener Schreibvorgänge nach einem Tag
export function pruneBackups (days = 30) {
  let n = 0
  for (const f of safeList(DOCS)) {
    const m = /\.(?:defekt|vor-format)-[\d-]*?(\d{13})\.bin$/.exec(f)
    try {
      if (m ? Number(m[1]) < Date.now() - days * DAY : f.endsWith('.tmp') && fs.statSync(path.join(DOCS, f)).mtimeMs < Date.now() - DAY) { fs.rmSync(path.join(DOCS, f)); n++ }
    } catch {}
  }
  return n
}

export function housekeeping () {
  const backups = pruneBackups()
  const trash = pruneTrash()
  const links = pruneLinks()
  const media = pruneMedia()
  const log = audit.prune()
  if (media || log || links || trash) console.log(`Aufräumen: ${trash} Dokumente aus dem Papierkorb, ${media} Bilder, ${log} Protokolleinträge, ${links} abgelaufene Links entfernt`)
  return { trash, media, log, links, backups }
}
// Einmal kurz nach dem Start, danach täglich
setTimeout(housekeeping, 60_000).unref()
setInterval(housekeeping, DAY).unref()
