// Dokumente: Yjs-Räume mit Live-Sync (y-websocket-Protokoll), Rechte, Versionen, Kommentare und Agenten-Präsenz.
import * as vorschlag from '../shared/vorschlag.js'
import { normalizeTheme } from '../shared/theme.js'
import fs from 'node:fs'
import path from 'node:path'
import * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as encoding from 'lib0/encoding'
import * as decoding from 'lib0/decoding'
import { db, save, newId, now, person, principalOf, DATA_DIR } from './store.js'
import { order, decodeCursor, encodeCursor } from '../shared/page.js'
import { orderedRecords, showValue } from '../shared/dbmodel.js'
import { boardText, restoreBoard } from '../shared/boardmodel.js'
import { plainText } from '../shared/lehrmodel.js'
import { MSG_TITEL } from '../shared/titel.js'
import { klasseOf } from '../shared/klassifizierung.js'
import { jubilaeumAn } from '../shared/presenton/jubilaeum.js'
import { deckText, cleanSlide, slideTexts, DEFAULT_TEMPLATE, TEMPLATE_ID } from '../shared/presenton/model.js'

const DOCS = path.join(DATA_DIR, 'docs')
const MSG_SYNC = 0
const MSG_AWARENESS = 1
const rooms = new Map()

// ---------- Rechte ----------
export function canAccess (actor, meta) {
  const p = principalOf(actor)
  if (!p || !meta || meta.trashed) return false // Papierkorb: für niemanden mehr erreichbar, nur wiederherstellbar
  return meta.team || meta.owner === p.id || (meta.editors || []).includes(p.id) || inProject(p, meta.project)
}
// Projekte: wer Mitglied eines Projekts ist, darf an alle Dokumente darin (Rechte werden geerbt).
// Ein Projekt im Papierkorb vererbt nichts mehr; die eigenen Rechte am Dokument bleiben.
export const projectMember = (p, pr) => !!p && !!pr && !pr.trashed && (pr.team || pr.owner === p.id || (pr.members || []).includes(p.id))
const inProject = (p, pid) => typeof pid === 'string' && Object.hasOwn(db().projects || {}, pid) && projectMember(p, db().projects[pid])
export const isOwner = (actor, meta) => principalOf(actor)?.id === meta.owner
export const listDocs = actor => Object.values(db().docs).filter(m => canAccess(actor, m)).sort((a, b) => b.updated - a.updated)
// Nur eigene Einträge (kein __proto__ o. Ä. aus der Adresse)
export const allMeta = () => db().docs
export const getMeta = id => (typeof id === 'string' && Object.hasOwn(db().docs, id) ? db().docs[id] : undefined)

// Volltextsuche über alles, worauf actor Zugriff hat (Titel und Inhalt, ohne Groß-/Kleinschreibung),
// zuletzt geänderte zuerst. Für MCP search und die Suche in der Oberfläche (#1).
export function searchDocs (actor, query, { kind, limit = 25, cursor } = {}) {
  const q = String(query || '').trim().toLowerCase()
  if (q.length < 2) return { hits: [], next: null }
  const n = Math.max(1, Math.min(200, Number(limit) || 25))
  const after = decodeCursor(cursor)
  const all = listDocs(actor).filter(m => !kind || kindOf(m) === kind).sort(order)
  const hits = []
  let next = null
  for (const m of all) {
    if (after && order(m, after) <= 0) continue
    if (hits.length >= n) { next = encodeCursor(hits.at(-1)._m); break }
    const inTitle = String(m.title || '').toLowerCase().includes(q)
    let text = ''
    try { text = docText(getRoom(m.id)) } catch {}
    const i = text.toLowerCase().indexOf(q)
    if (!inTitle && i < 0) continue
    const snip = i < 0 ? '' : (i > 60 ? '…' : '') + text.slice(Math.max(0, i - 60), i + q.length + 80).replace(/\s+/g, ' ') + '…'
    hits.push({ id: m.id, art: kindOf(m), titel: m.title, ausschnitt: snip, _m: m })
  }
  return { hits: hits.map(({ _m, ...h }) => h), next }
}

// Inhalt als reiner Text (Suche, Kurzfassung in Projekten)
export function docText (room) {
  let text = ''
  if (room.kind === 'sheet') text = Object.entries(room.cells.toJSON()).map(([k, v]) => `${k}: ${v}`).join(' · ')
  else if (room.kind === 'db') { const fs = room.fields.toArray(); text = orderedRecords(room.records.toJSON()).map(r => fs.map(f => showValue(f, r[f.id], personNames())).filter(Boolean).join(' – ') + (r._page ? ' – ' + r._page : '')).join(' · ') }
  else if (room.kind === 'board') text = boardText(room.board.toJSON())
  else if (room.kind === 'skill') text = [room.text.toString(), ...Object.entries(room.sfiles.toJSON()).map(([p, v]) => typeof v === 'string' ? `${p}: ${v}` : p)].join(' · ')
  else if (room.kind === 'einheit') text = plainText(room.lmeta.toJSON(), room.litems.toArray().map(m => m.toJSON()))
  else if (room.kind === 'presenton') text = deckText(room.pslides.toArray().map(m => m.toJSON()))
  else if (room.kind === 'slides') text = room.slides.toArray().map((sl, i) => `Folie ${i + 1}: ${[sl.get('title'), sl.get('body'), sl.get('body2'), sl.get('notes')].filter(Boolean).join(' – ')}`).join(' · ')
  else text = room.text.toString()
  return text
}

export const KINDS = {
  text: { label: 'Text', plural: 'Texte', icon: '¶' },
  sheet: { label: 'Tabelle', plural: 'Tabellen', icon: '▦' },
  slides: { label: 'Folien', plural: 'Folien', icon: '▭' },
  app: { label: 'App', plural: 'Apps', icon: '⧉' },
  db: { label: 'Datenbank', plural: 'Datenbanken', icon: '☷' },
  einheit: { label: 'Lerneinheit', plural: 'Lerneinheiten', icon: '✎' },
  board: { label: 'Whiteboard', plural: 'Whiteboards', icon: '✐' },
  presenton: { label: 'Präsentation', plural: 'Präsentationen', icon: '◩' },
  skill: { label: 'Skill', plural: 'Skills', icon: '✧' }
}
export const kindOf = meta => (meta && KINDS[meta.kind] ? meta.kind : 'text')

// Inhalt eines Raums als Zeichenkette (für Versionen und zum Lesen)
export function serialize (room) {
  if (room.kind === 'sheet') {
    const cells = room.cells.toJSON()
    if (room.views.length) cells.__views = room.views.toArray()
    if (room.selects.size) cells.__selects = room.selects.toJSON()
    if (room.formats.size) cells.__formats = room.formats.toJSON()
    return JSON.stringify(cells)
  }
  if (room.kind === 'slides') return JSON.stringify(room.slides.toArray().map(m => m.toJSON()))
  if (room.kind === 'presenton') return JSON.stringify(deckOf(room))
  if (room.kind === 'db') return JSON.stringify({ fields: room.fields.toArray(), records: room.records.toJSON() })
  if (room.kind === 'board') return JSON.stringify({ elements: room.board.toJSON(), files: room.bfiles.toJSON() })
  if (room.kind === 'einheit') return JSON.stringify({ meta: room.lmeta.toJSON(), items: room.litems.toArray().map(m => m.toJSON()) })
  if (room.kind === 'skill') return JSON.stringify({ md: room.text.toString(), files: room.sfiles.toJSON() })
  return room.text.toString()
}
// Setzt den Inhalt aus serialize() zurück
export function restoreContent (room, data, origin) {
  room.doc.transact(() => {
    if (room.kind === 'sheet') {
      const cells = JSON.parse(data || '{}')
      const views = Array.isArray(cells.__views) ? cells.__views : []
      for (const [map, key] of [[room.selects, '__selects'], [room.formats, '__formats']]) {
        const next = cells[key] && typeof cells[key] === 'object' ? cells[key] : {}
        for (const k of [...map.keys()]) if (!(k in next)) map.delete(k)
        for (const [k, v] of Object.entries(next)) if (JSON.stringify(map.get(k)) !== JSON.stringify(v)) map.set(k, v)
      }
      delete cells.__views; delete cells.__selects; delete cells.__formats
      if (JSON.stringify(room.views.toArray()) !== JSON.stringify(views)) { room.views.delete(0, room.views.length); room.views.push(views) }
      for (const k of [...room.cells.keys()]) if (!(k in cells)) room.cells.delete(k)
      for (const [k, v] of Object.entries(cells)) if (room.cells.get(k) !== v) room.cells.set(k, v)
    } else if (room.kind === 'db') {
      let d = {}; try { d = JSON.parse(data || '{}') } catch {}
      room.fields.delete(0, room.fields.length)
      room.fields.push(Array.isArray(d.fields) ? d.fields : [])
      for (const k of [...room.records.keys()]) room.records.delete(k)
      for (const [id, r] of Object.entries(d.records || {})) room.records.set(id, recordMap(r))
    } else if (room.kind === 'board') {
      let d = {}; try { d = JSON.parse(data || '{}') } catch {}
      for (const [id, e] of Object.entries(restoreBoard(room.board.toJSON(), d.elements || {}))) room.board.set(id, e)
      for (const [id, f] of Object.entries(d.files || {})) if (!room.bfiles.has(id)) room.bfiles.set(id, f)
    } else if (room.kind === 'einheit') {
      let d = {}; try { d = JSON.parse(data || '{}') } catch {}
      for (const k of [...room.lmeta.keys()]) room.lmeta.delete(k)
      for (const [k, v] of Object.entries(d.meta || {})) if (v !== undefined && v !== null) room.lmeta.set(k, v)
      room.litems.delete(0, room.litems.length)
      room.litems.push((Array.isArray(d.items) ? d.items : []).map(recordMap))
    } else if (room.kind === 'skill') {
      // Skill: SKILL.md im Text, weitere Dateien in sfiles; reiner Text (alte Fassung, Import) = nur SKILL.md
      let d; try { d = JSON.parse(data || '') } catch {}
      if (!d || typeof d !== 'object' || typeof d.md !== 'string') d = { md: String(data || ''), files: {} }
      if (room.text.toString() !== d.md) { room.text.delete(0, room.text.length); room.text.insert(0, d.md) }
      const files = d.files && typeof d.files === 'object' ? d.files : {}
      for (const k of [...room.sfiles.keys()]) if (!(k in files)) room.sfiles.delete(k)
      for (const [k, v] of Object.entries(files)) if (JSON.stringify(room.sfiles.get(k)) !== JSON.stringify(v)) room.sfiles.set(k, v)
    } else if (room.kind === 'presenton') {
      let d = {}; try { d = JSON.parse(data || '{}') } catch {}
      const template = TEMPLATE_ID.test(d.template || '') ? d.template : DEFAULT_TEMPLATE
      if (room.pmeta.get('template') !== template) room.pmeta.set('template', template)
      // Klassifizierung nur setzen, wenn der Stand eine hat: eine ältere Fassung hebt die Einstufung nie auf
      if (klasseOf(d.klasse)) room.pmeta.set('klasse', d.klasse)
      if (jubilaeumAn(room.pmeta.get('jubilaeum')) !== jubilaeumAn(d.jubilaeum)) room.pmeta.set('jubilaeum', jubilaeumAn(d.jubilaeum))
      room.pslides.delete(0, room.pslides.length)
      room.pslides.push((Array.isArray(d.slides) ? d.slides : []).map(s => recordMap(cleanSlide(s))))
    } else if (room.kind === 'slides') {
      room.slides.delete(0, room.slides.length)
      room.slides.push(JSON.parse(data || '[]').map(slideMap))
    } else {
      room.text.delete(0, room.text.length)
      room.text.insert(0, data || '')
    }
  }, origin)
}
// Präsentation (Presenton) als { template, slides }
export const deckOf = room => ({ template: room.pmeta.get('template') || DEFAULT_TEMPLATE, ...(klasseOf(room.pmeta.get('klasse')) ? { klasse: room.pmeta.get('klasse') } : {}), ...(jubilaeumAn(room.pmeta.get('jubilaeum')) ? {} : { jubilaeum: false }), slides: room.pslides.toArray().map(m => m.toJSON()) })
export function recordMap (obj) {
  const m = new Y.Map()
  for (const [k, v] of Object.entries(obj || {})) if (v !== null && v !== undefined) m.set(k, v)
  return m
}
const personNames = () => Object.fromEntries(Object.values(db().people).map(p => [p.id, p.name]))
export { personNames }
export function slideMap (obj) {
  const m = new Y.Map()
  for (const [k, v] of Object.entries({ id: newId(), layout: 'text', title: '', body: '', notes: '', ...obj })) m.set(k, v)
  return m
}

export function createDoc (actor, title, initial = '', kind = 'text') {
  const owner = principalOf(actor)
  const id = newId()
  if (!KINDS[kind]) kind = 'text'
  db().docs[id] = { id, kind, title: title || 'Ohne Titel', owner: owner.id, team: false, editors: [], created: now(), updated: now() }
  save()
  const room = getRoom(id)
  if (initial) restoreContent(room, typeof initial === 'string' ? initial : JSON.stringify(initial), { actor: actor.id })
  addVersion(room, [actor.id], 'Angelegt')
  return db().docs[id]
}

// Kopie als Vorlage (Blaupause): Inhalt ja, App-Daten, Kommentare und Freigaben nein
export function copyDoc (actor, id, title) {
  const src = db().docs[id]
  const room = getRoom(id)
  let data = serialize(room)
  if (room.kind === 'slides') data = JSON.stringify(JSON.parse(data).map(({ id: _, ...s }) => s))
  const meta = createDoc(actor, title, data, kindOf(src))
  if (room.kind === 'slides' && room.theme.size) setTheme(meta.id, actor, room.theme.toJSON())
  meta.copiedFrom = id
  if (src.policy) meta.policy = { ...src.policy }
  save()
  return meta
}

// Design eines Foliensatzes setzen (geprüft); Rückgabe: vollständiges Design
export function setTheme (id, actor, theme) {
  const room = getRoom(id)
  const n = normalizeTheme(theme)
  room.doc.transact(() => { for (const [k, v] of Object.entries(n)) room.theme.set(k, v) }, { actor: actor.id })
  return n
}
export const themeOf = id => normalizeTheme(getRoom(id).theme.toJSON())

// Papierkorb (Soft Delete): Dokument bleibt gespeichert, ist aber unsichtbar und gesperrt,
// bis die besitzende Person es wiederherstellt oder es nach TRASH_DAYS endgültig gelöscht wird.
export function trashDoc (id, actor) {
  const meta = db().docs[id]
  if (!meta || meta.trashed) return false
  const room = rooms.get(id)
  if (room) { clearTimeout(room.saveTimer); persist(room); for (const c of room.conns.keys()) c.close(4404, 'Im Papierkorb'); rooms.delete(id) }
  meta.trashed = { at: now(), by: principalOf(actor)?.id || '' }
  save()
  return true
}
export function restoreDoc (id) {
  const meta = db().docs[id]
  if (!meta?.trashed) return false
  delete meta.trashed
  meta.updated = now()
  save()
  return true
}
export const listTrash = actor => Object.values(db().docs).filter(m => m.trashed && m.owner === principalOf(actor)?.id).sort((a, b) => b.trashed.at - a.trashed.at)

export function deleteDoc (id) {
  const room = rooms.get(id)
  if (room) { clearTimeout(room.saveTimer); room.deleted = true; for (const c of room.conns.keys()) c.close(4404, 'gelöscht'); rooms.delete(id) }
  for (const f of [`${id}.bin`, `${id}.versions.json`]) fs.rmSync(path.join(DOCS, f), { force: true })
  fs.rmSync(path.join(DATA_DIR, 'appshots', `${String(id).replace(/[^a-z0-9]/gi, '')}.json`), { force: true })
  delete db().docs[id]
  save()
}

// ---------- Räume ----------
export function getRoom (id) {
  let room = rooms.get(id)
  if (room) return room
  const doc = new Y.Doc({ gc: true })
  let size = 0
  try { const buf = fs.readFileSync(path.join(DOCS, `${id}.bin`)); size = buf.length; Y.applyUpdate(doc, buf) } catch {}
  const awareness = new awarenessProtocol.Awareness(doc)
  awareness.setLocalState(null)
  room = {
    id, size, kind: kindOf(db().docs[id]), doc, awareness,
    text: doc.getText('md'), // Text: Markdown; App: HTML-Code
    cells: doc.getMap('cells'), // Tabelle: "A1" -> Rohwert
    slides: doc.getArray('slides'), // Folien: Y.Map je Folie
    theme: doc.getMap('theme'), // Folien: Design (shared/theme.js)
    views: doc.getArray('views'), // Tabelle: Diagramme und Pivots (shared/analysis.js)
    selects: doc.getMap('selects'), // Tabelle: Auswahl-Spalten (shared/sheetselect.js)
    formats: doc.getMap('formats'), // Tabelle: bedingte Formatierung (shared/sheetformat.js)
    data: doc.getMap('data'), // App: gemeinsamer Speicher
    fields: doc.getArray('fields'), // Datenbank: Felder (shared/dbmodel.js)
    records: doc.getMap('records'), // Datenbank: Eintrag-ID -> Y.Map
    dbpeople: doc.getMap('dbpeople'), // Datenbank: Personen-ID -> Name (für die Anzeige, auch eingebettet)
    lmeta: doc.getMap('lmeta'), // Lerneinheit: Kopf (shared/lehrmodel.js)
    litems: doc.getArray('litems'), // Lerneinheit: Abschnitt-Köpfe und Blöcke als Y.Map, in Reihenfolge
    board: doc.getMap('board'), // Whiteboard: Element-ID -> Excalidraw-Element (shared/boardmodel.js)
    bfiles: doc.getMap('bfiles'), // Whiteboard: Datei-ID -> { mimeType, url } (Bilder unter /media)
    pmeta: doc.getMap('pmeta'), // Präsentation (Presenton): { template, klasse, jubilaeum }
    pslides: doc.getArray('pslides'), // Präsentation: Y.Map je Folie { id, layout, ui, notes, hidden } (shared/presenton/model.js)
    sfiles: doc.getMap('sfiles'), // Skill: Pfad -> Text oder { base64, type } (SKILL.md selbst steht in text)
    comments: doc.getArray('comments'),
    conns: new Map(), agents: new Map(), editors: new Set(), lastVersion: 0, saveTimer: null
  }
  rooms.set(id, room)

  doc.on('update', (update, origin) => {
    const msg = encoding.createEncoder()
    encoding.writeVarUint(msg, MSG_SYNC)
    syncProtocol.writeUpdate(msg, update)
    broadcast(room, encoding.toUint8Array(msg))
    const who = origin?.actor || room.conns.get(origin)?.id
    if (who) room.editors.add(who)
    const meta = db().docs[id]
    if (meta) { meta.updated = now(); save() }
    clearTimeout(room.saveTimer)
    room.saveTimer = setTimeout(() => persist(room), 1500)
  })
  awareness.on('update', ({ added, updated, removed }, origin) => {
    const changed = added.concat(updated, removed)
    const conn = room.conns.get(origin)
    if (conn) for (const c of added.concat(updated)) conn.clientIds.add(c)
    const msg = encoding.createEncoder()
    encoding.writeVarUint(msg, MSG_AWARENESS)
    encoding.writeVarUint8Array(msg, awarenessProtocol.encodeAwarenessUpdate(awareness, changed))
    broadcast(room, encoding.toUint8Array(msg))
  })
  return room
}

// Grenzen für Live-Änderungen (Sicherheits-Audit #7): Dokumentgröße und Durchsatz je Verbindung
export const MAX_DOC_BYTES = Number(process.env.MAX_DOC_MB || 40) * 1024 * 1024
const MAX_BYTES_PER_MIN = 32 * 1024 * 1024
const MAX_MSGS_PER_SEC = 300
const MAX_AWARENESS = 64 * 1024

function persist (room) {
  if (room.deleted) return
  const state = Y.encodeStateAsUpdate(room.doc)
  room.size = state.length
  fs.writeFileSync(path.join(DOCS, `${room.id}.bin`), state)
  // Menschliche Änderungen: höchstens alle 5 Minuten eine Version
  if (room.editors.size && now() - room.lastVersion > 5 * 60 * 1000) addVersion(room, [...room.editors])
}

export function persistAll () { for (const r of rooms.values()) { clearTimeout(r.saveTimer); persist(r) } }

// Zugriff gilt nicht nur beim Verbinden (#72): Wer inzwischen entfernt oder gesperrt wurde, bekommt nichts mehr
export const NO_ACCESS = 4403
function broadcast (room, data) {
  for (const [ws, c] of room.conns) {
    if (ws.readyState !== 1) continue
    if (c.still && !c.still()) { ws.close(NO_ACCESS, 'Kein Zugriff mehr'); continue }
    ws.send(data, { binary: true })
  }
}

// Neuer Titel: alle, die das Dokument offen haben, sehen ihn sofort (Kopf und Browser-Tab)
const titelMsg = title => { const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_TITEL); encoding.writeVarString(e, String(title || '')); return encoding.toUint8Array(e) }
export function setTitle (meta, title) {
  if (meta.title === title) return
  meta.title = title
  for (const [ws, c] of rooms.get(meta.id)?.conns || []) if (c.titel && ws.readyState === 1 && (!c.still || c.still())) ws.send(titelMsg(title), { binary: true })
}

// ---------- Versionen ----------
const versionsFile = id => path.join(DOCS, `${id}.versions.json`)
export function versions (id) {
  try { return JSON.parse(fs.readFileSync(versionsFile(id), 'utf8')) } catch { return [] }
}
export function addVersion (room, actorIds, note = '') {
  const list = versions(room.id)
  const text = serialize(room)
  if (list.length && list[list.length - 1].text === text) { room.editors.clear(); return }
  const by = actorIds.map(a => person(a)).filter(Boolean).map(p => ({ id: p.id, name: p.name, kind: p.kind }))
  list.push({ v: (list.at(-1)?.v || 0) + 1, at: now(), by, note, text })
  while (list.length > 100) list.shift()
  fs.writeFileSync(versionsFile(room.id), JSON.stringify(list))
  room.editors.clear()
  room.lastVersion = now()
}
export function snapshot (id, actor, note) { addVersion(getRoom(id), [actor.id], note) }

// Vor dem Ersetzen des ganzen Inhalts: Änderungen seit der letzten Version sichern (die kommt sonst nur alle 5 Minuten)
export function checkpoint (room, note = '') { addVersion(room, [...room.editors], note) }

// Frühere Version wiederherstellen, ohne den jetzigen Stand zu verlieren
export function restoreVersion (id, actor, v) {
  const ver = versions(id).find(x => x.v === v)
  if (!ver) return null
  const room = getRoom(id)
  checkpoint(room, `Vor dem Wiederherstellen von Version ${v}`)
  restoreContent(room, ver.text, { actor: actor.id })
  addVersion(room, [actor.id], `Version ${v} wiederhergestellt`)
  return ver
}

// ---------- WebSocket (Browser) ----------
// still: prüft, ob die Verbindung noch Zugriff hat (Rechte, Sperre, Einbett-Schlüssel); ohne Angabe gilt sie weiter
export function handleConnection (ws, docId, actor, { titel = false, still = null } = {}) {
  const room = getRoom(docId)
  room.conns.set(ws, { id: actor.id, clientIds: new Set(), titel, still })
  ws.binaryType = 'arraybuffer'
  const rate = { sec: 0, msgs: 0, min: 0, bytes: 0 }
  ws.on('message', data => {
    try {
      if (still && !still()) { ws.close(NO_ACCESS, 'Kein Zugriff mehr'); return }
      const t = Date.now()
      const sec = Math.floor(t / 1000); const min = Math.floor(t / 60000)
      if (rate.sec !== sec) { rate.sec = sec; rate.msgs = 0 }
      if (rate.min !== min) { rate.min = min; rate.bytes = 0 }
      rate.msgs++; rate.bytes += data.length
      if (rate.msgs > MAX_MSGS_PER_SEC || rate.bytes > MAX_BYTES_PER_MIN) { ws.close(1008, 'zu viele Änderungen'); return }
      const dec = decoding.createDecoder(new Uint8Array(data))
      const type = decoding.readVarUint(dec)
      if (type === MSG_SYNC) {
        // Zu große Dokumente nehmen keine Änderungen mehr an; Lesen (Sync Schritt 1) geht weiter
        if ((room.size || 0) > MAX_DOC_BYTES && decoding.peekVarUint(dec) !== syncProtocol.messageYjsSyncStep1) { ws.close(4413, 'Dokument zu groß'); return }
        const enc = encoding.createEncoder()
        encoding.writeVarUint(enc, MSG_SYNC)
        syncProtocol.readSyncMessage(dec, enc, room.doc, ws)
        if (encoding.length(enc) > 1) ws.send(encoding.toUint8Array(enc), { binary: true })
      } else if (type === MSG_AWARENESS) {
        if (data.length > MAX_AWARENESS) return
        awarenessProtocol.applyAwarenessUpdate(room.awareness, decoding.readVarUint8Array(dec), ws)
      }
    } catch (e) { console.error('ws', e.message) }
  })
  ws.on('close', () => {
    const c = room.conns.get(ws)
    room.conns.delete(ws)
    if (c) awarenessProtocol.removeAwarenessStates(room.awareness, [...c.clientIds], null)
    if (room.editors.size) addVersion(room, [...room.editors])
  })
  // Sync Schritt 1 und aktuelle Präsenz senden
  const enc = encoding.createEncoder()
  encoding.writeVarUint(enc, MSG_SYNC)
  syncProtocol.writeSyncStep1(enc, room.doc)
  ws.send(encoding.toUint8Array(enc), { binary: true })
  if (titel) ws.send(titelMsg(getMeta(docId)?.title), { binary: true }) // auch nach einer Unterbrechung aktuell
  const states = [...room.awareness.getStates().keys()]
  if (states.length) {
    const a = encoding.createEncoder()
    encoding.writeVarUint(a, MSG_AWARENESS)
    encoding.writeVarUint8Array(a, awarenessProtocol.encodeAwarenessUpdate(room.awareness, states))
    ws.send(encoding.toUint8Array(a), { binary: true })
  }
}

// ---------- Agenten: Präsenz und sichtbares Schreiben ----------
// Fokus für Tabellen und Folien: z. B. { cells: ["B2","B3"] } oder { slide: "<id>" }
export function agentFocus (docId, actor, focus) { setAgentState(getRoom(docId), actor, { focus }) }

function agentPresence (room, actor, index, length = 0) {
  const pos = i => JSON.parse(JSON.stringify(Y.createRelativePositionFromTypeIndex(room.text, Math.max(0, Math.min(i, room.text.length)))))
  setAgentState(room, actor, { cursor: { anchor: pos(index), head: pos(index + length) } })
}

function setAgentState (room, actor, extra) {
  let a = room.agents.get(actor.id)
  if (!a) {
    const aw = new awarenessProtocol.Awareness(new Y.Doc())
    clearInterval(aw._checkInterval)
    a = { aw, timer: null }
    room.agents.set(actor.id, a)
  }
  const owner = principalOf(actor)
  a.aw.setLocalState({
    user: { name: actor.name, color: actor.color, colorLight: actor.color + '33', kind: 'agent', for: owner?.name },
    ...extra
  })
  awarenessProtocol.applyAwarenessUpdate(room.awareness, awarenessProtocol.encodeAwarenessUpdate(a.aw, [a.aw.clientID]), 'agent')
  clearTimeout(a.timer)
  a.timer = setTimeout(() => {
    a.aw.setLocalState(null)
    awarenessProtocol.applyAwarenessUpdate(room.awareness, awarenessProtocol.encodeAwarenessUpdate(a.aw, [a.aw.clientID]), 'agent')
    a.aw.destroy()
    room.agents.delete(actor.id)
  }, 12000)
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

// Ersetzt [from, to) durch text. Wenn jemand zuschaut, schreibt der Agent sichtbar in Stücken.
export async function agentWrite (docId, actor, from, to, text) {
  const room = getRoom(docId)
  const origin = { actor: actor.id }
  const watchers = room.conns.size > 0
  agentPresence(room, actor, from, to - from)
  if (watchers && to > from) await sleep(500)
  room.doc.transact(() => { if (to > from) room.text.delete(from, to - from) }, origin)
  // Position relativ halten (links gebunden), falls Menschen währenddessen tippen
  const startRel = Y.createRelativePositionFromTypeIndex(room.text, from, -1)
  if (!watchers || text.length === 0) {
    room.doc.transact(() => room.text.insert(from, text), origin)
    agentPresence(room, actor, from + text.length)
  } else {
    const chunk = Math.max(12, Math.ceil(text.length / 60))
    for (let i = 0; i < text.length; i += chunk) {
      const at = Y.createAbsolutePositionFromRelativePosition(startRel, room.doc)?.index ?? from
      room.doc.transact(() => room.text.insert(at + i, text.slice(i, i + chunk)), origin)
      agentPresence(room, actor, at + Math.min(i + chunk, text.length))
      await sleep(25)
    }
  }
  addVersion(room, [actor.id])
  return room.text.toString()
}

// Tabelle: Strukturänderung (Zeilen/Spalten, Sortieren) in einem Schritt, damit Formeln nie halb verschoben sind
export async function agentApplyCells (docId, actor, { set, del }) {
  const room = getRoom(docId)
  room.doc.transact(() => {
    for (const k of del) room.cells.delete(k)
    for (const [k, v] of Object.entries(set)) room.cells.set(k, String(v))
  }, { actor: actor.id })
  addVersion(room, [actor.id])
}

// Tabelle: Zellen setzen, Agent sichtbar Zelle für Zelle
export async function agentSetCells (docId, actor, cells) {
  const room = getRoom(docId)
  const origin = { actor: actor.id }
  const keys = Object.keys(cells)
  const watchers = room.conns.size > 0
  for (let i = 0; i < keys.length; i += watchers ? 4 : keys.length) {
    const part = keys.slice(i, i + (watchers ? 4 : keys.length))
    setAgentState(room, actor, { focus: { cells: part } })
    room.doc.transact(() => {
      for (const k of part) { const v = cells[k]; if (v === '' || v == null) room.cells.delete(k); else room.cells.set(k, String(v)) }
    }, origin)
    if (watchers) await sleep(120)
  }
  addVersion(room, [actor.id])
}

// Folien: Operationen add/update/delete/move
export async function agentSlides (docId, actor, ops) {
  const room = getRoom(docId)
  const origin = { actor: actor.id }
  const watchers = room.conns.size > 0
  const idx = id => room.slides.toArray().findIndex(m => m.get('id') === id)
  const done = []
  for (const op of ops) {
    room.doc.transact(() => {
      if (op.op === 'add') {
        const at = op.after ? idx(op.after) + 1 : (op.index ?? room.slides.length)
        const m = slideMap(op.slide || {})
        room.slides.insert(Math.max(0, Math.min(at, room.slides.length)), [m])
        done.push({ op: 'add', id: m.get('id') })
        setAgentState(room, actor, { focus: { slide: m.get('id') } })
      } else if (op.op === 'update') {
        const i = idx(op.id); if (i < 0) throw new Error(`Folie ${op.id} nicht gefunden`)
        const m = room.slides.get(i)
        for (const [k, v] of Object.entries(op.slide || {})) if (k !== 'id') m.set(k, v)
        done.push({ op: 'update', id: op.id })
        setAgentState(room, actor, { focus: { slide: op.id } })
      } else if (op.op === 'delete') {
        const i = idx(op.id); if (i < 0) throw new Error(`Folie ${op.id} nicht gefunden`)
        room.slides.delete(i, 1); done.push({ op: 'delete', id: op.id })
      } else if (op.op === 'move') {
        const i = idx(op.id); if (i < 0) throw new Error(`Folie ${op.id} nicht gefunden`)
        const obj = room.slides.get(i).toJSON(); room.slides.delete(i, 1)
        room.slides.insert(Math.max(0, Math.min(op.index, room.slides.length)), [slideMap(obj)])
        done.push({ op: 'move', id: op.id })
      } else throw new Error(`Unbekannte Operation ${op.op}`)
    }, origin)
    if (watchers) await sleep(250)
  }
  addVersion(room, [actor.id])
  return done
}

// Präsentation (Presenton): neuen Stand übernehmen. Gleiche Reihenfolge → nur geänderte Felder je Folie setzen
// (gleichzeitige Änderungen anderer an anderen Folien bleiben), sonst Liste neu aufbauen.
export async function agentPresenton (docId, actor, { template, slides, klasse, jubilaeum }) {
  const room = getRoom(docId)
  const origin = { actor: actor.id }
  const cur = room.pslides.toArray()
  const sameOrder = cur.length === slides.length && cur.every((m, i) => m.get('id') === slides[i].id)
  const changed = []
  room.doc.transact(() => {
    if (template && room.pmeta.get('template') !== template) room.pmeta.set('template', template)
    if (klasse !== undefined && (room.pmeta.get('klasse') || '') !== klasse) room.pmeta.set('klasse', klasse)
    if (jubilaeum !== undefined && jubilaeumAn(room.pmeta.get('jubilaeum')) !== jubilaeum) room.pmeta.set('jubilaeum', jubilaeum)
    if (sameOrder) {
      slides.forEach((s, i) => {
        const m = cur[i]
        const next = cleanSlide(s)
        let touched = false
        for (const k of ['layout', 'ui', 'notes', 'hidden']) {
          const v = next[k]
          if (v === undefined) { if (m.has(k)) { m.delete(k); touched = true } } else if (JSON.stringify(m.get(k)) !== JSON.stringify(v)) { m.set(k, v); touched = true }
        }
        if (touched) changed.push(next.id)
      })
    } else {
      room.pslides.delete(0, room.pslides.length)
      room.pslides.push(slides.map(s => recordMap(cleanSlide(s))))
      changed.push(...slides.map(s => s.id))
    }
  }, origin)
  if (changed.length) setAgentState(room, actor, { focus: { slide: changed[0] } })
  addVersion(room, [actor.id])
  return deckOf(room)
}

export function addComment (docId, actor, quote, body, { slide } = {}) {
  const room = getRoom(docId)
  const c = new Y.Map()
  const entry = { id: newId(), author: actor.id, name: actor.name, kind: actor.kind, color: actor.color, quote: quote || '', text: body, at: now(), resolved: false }
  if (room.kind === 'slides') {
    // Kommentare hängen an der Folien-ID (per id, Nummer ab 1 oder exaktem Titel)
    const list = room.slides.toArray()
    const m = slide ? (list.find(x => x.get('id') === slide) || (/^\d+$/.test(slide) ? list[Number(slide) - 1] : null)) : quote ? list.find(x => x.get('title') === quote) : null
    if (slide && !m) throw new Error('Folie nicht gefunden.')
    if (m) { entry.anchor = `slide:${m.get('id')}`; if (!entry.quote) entry.quote = m.get('title') || '' }
  } else if (room.kind === 'presenton' && slide) {
    // Präsentation: Folie per id oder Nummer ab 1
    const list = room.pslides.toArray()
    const m = list.find(x => x.get('id') === slide) || (/^\d+$/.test(slide) ? list[Number(slide) - 1] : null)
    if (!m) throw new Error('Folie nicht gefunden.')
    entry.anchor = `slide:${m.get('id')}`
    if (!entry.quote) entry.quote = slideTexts(m.get('ui'))[0] || ''
  }
  room.doc.transact(() => { for (const [k, v] of Object.entries(entry)) c.set(k, v); room.comments.push([c]) }, { actor: actor.id })
  const i = quote && (room.kind === 'text' || room.kind === 'app' || room.kind === 'skill') ? room.text.toString().indexOf(quote) : -1
  if (actor.kind === 'agent' && i >= 0) agentPresence(room, actor, i, quote.length)
  return entry
}
// Vorschläge eines Agenten (nur Texte): liste [{ find, replace, grund }], jede Stelle genau einmal im Text. Alles oder nichts.
export function suggest (docId, actor, eintraege = [], weg = []) {
  const room = getRoom(docId); const md = room.text.toString()
  const fertig = eintraege.map(({ find, replace, grund }, i) => {
    const p = md.indexOf(find)
    if (p < 0) throw new Error(`Vorschlag ${i + 1}: Stelle nicht gefunden. Erst read aufrufen.`)
    if (md.indexOf(find, p + 1) >= 0) throw new Error(`Vorschlag ${i + 1}: Stelle kommt mehrfach vor. Mehr Kontext angeben.`)
    const k = vorschlag.kuerze(find, replace)
    if (!k.alt && !k.neu) throw new Error(`Vorschlag ${i + 1}: find und replace sind gleich.`)
    return { id: newId(), from: p + k.von, to: p + k.von + k.alt.length, neu: k.neu, ...(grund ? { grund } : {}) }
  })
  const eigene = vorschlag.liste(room.doc).filter(v => v.author === actor.id).map(v => v.id)
  room.doc.transact(() => { vorschlag.entferne(room.doc, weg.filter(id => eigene.includes(id))); for (const f of fertig) vorschlag.setze(room.doc, f, actor) }, { actor: actor.id })
  if (actor.kind === 'agent' && fertig.length) agentPresence(room, actor, fertig[0].from, fertig[0].to - fertig[0].from)
  return fertig.map(f => f.id)
}
export const suggestions = docId => vorschlag.liste(getRoom(docId).doc).map(v => ({ id: v.id, von: v.name, alt: v.alt, neu: v.neu, ...(v.grund ? { grund: v.grund } : {}), ...(v.passt ? {} : { hinweis: 'Der Text an dieser Stelle hat sich geändert.' }) }))
export const comments = docId => getRoom(docId).comments.toArray().map(m => m.toJSON())

export function presence (docId) {
  const room = rooms.get(docId)
  if (!room) return []
  return [...room.awareness.getStates().values()].map(s => s.user).filter(Boolean)
}

// Inhalt zum Anschauen (Vorschaubilder), ohne einen Raum dauerhaft zu laden
export function peek (id) {
  const live = rooms.get(id)
  if (live) return { text: live.text.toString(), cells: live.cells.toJSON(), slides: live.slides.toArray().map(m => m.toJSON()), theme: live.theme.toJSON(), views: live.views.toArray(), selects: live.selects.toJSON(), formats: live.formats.toJSON(), fields: live.fields.toArray(), records: live.records.toJSON(), lmeta: live.lmeta.toJSON(), litems: live.litems.toArray().map(m => m.toJSON()), board: live.board.toJSON(), bfiles: live.bfiles.toJSON(), sfiles: live.sfiles.toJSON(), pmeta: live.pmeta.toJSON(), pslides: live.pslides.toArray().map(m => m.toJSON()) }
  const doc = new Y.Doc({ gc: true })
  try { Y.applyUpdate(doc, fs.readFileSync(path.join(DOCS, `${id}.bin`))) } catch {}
  const out = { text: doc.getText('md').toString(), cells: doc.getMap('cells').toJSON(), slides: doc.getArray('slides').toArray().map(m => m.toJSON()), theme: doc.getMap('theme').toJSON(), views: doc.getArray('views').toArray(), selects: doc.getMap('selects').toJSON(), formats: doc.getMap('formats').toJSON(), fields: doc.getArray('fields').toArray(), records: doc.getMap('records').toJSON(), lmeta: doc.getMap('lmeta').toJSON(), litems: doc.getArray('litems').toArray().map(m => m.toJSON()), board: doc.getMap('board').toJSON(), bfiles: doc.getMap('bfiles').toJSON(), sfiles: doc.getMap('sfiles').toJSON(), pmeta: doc.getMap('pmeta').toJSON(), pslides: doc.getArray('pslides').toArray().map(m => m.toJSON()) }
  doc.destroy()
  return out
}
