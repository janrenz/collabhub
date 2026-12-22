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
import { plugin, gibt, FEHLT } from './plugins.js'
import { schreibeSicher, formatVon, braucht, aktuellerText, NEU } from './format.js'
import { MSG_TITEL } from '../shared/titel.js'
import { klasseOf } from '../shared/klassifizierung.js'
import { jubilaeumAn } from '../shared/presenton/jubilaeum.js'
import { cleanSlide, DEFAULT_TEMPLATE } from '../shared/presenton/model.js'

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
export const docText = room => { const p = plugin(room.kind); return p.suchtext ? p.suchtext(room) : room.text.toString() }

// Art eines Dokuments. Fehlt ihr Plugin auf diesem Server, gilt der Platzhalter: nie als Text öffnen, sonst gingen Daten verloren.
export const kindOf = meta => (!meta?.kind ? 'text' : gibt(meta.kind) ? meta.kind : FEHLT)

// Inhalt eines Raums als Zeichenkette (für Versionen und zum Lesen); jede Art bringt ihr Format mit (sichern/laden)
export const serialize = room => { const p = plugin(room.kind); return p.sichern ? p.sichern(room) : room.text.toString() }
// Setzt den Inhalt aus serialize() zurück. format: Format, in dem data vorliegt (Fassungen ohne Angabe: 1; frisch angelegt: heutiges)
export function restoreContent (room, data, origin, format = 1) {
  const p = plugin(room.kind)
  if (format > formatVon(p)) throw new Error('Dieser Stand stammt aus einer neueren Version von CollabHub.')
  data = aktuellerText(p, data, format)
  room.doc.transact(() => {
    if (p.laden) return p.laden(room, data)
    room.text.delete(0, room.text.length)
    room.text.insert(0, data || '')
  }, origin)
}
// Präsentation (Presenton) als { template, slides }
// Alles aus pmeta bleibt dabei, auch Angaben, die diese Version noch nicht kennt
export const deckOf = room => {
  const { template, klasse, jubilaeum, ...mehr } = room.pmeta.toJSON()
  return { ...mehr, template: template || DEFAULT_TEMPLATE, ...(klasseOf(klasse) ? { klasse } : {}), ...(jubilaeumAn(jubilaeum) ? {} : { jubilaeum: false }), slides: room.pslides.toArray().map(m => m.toJSON()) }
}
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

export function createDoc (actor, title, initial = '', kind = 'text', { format } = {}) {
  const owner = principalOf(actor)
  const id = newId()
  if (!gibt(kind)) kind = 'text'
  db().docs[id] = { id, kind, format: formatVon(plugin(kind)), title: title || 'Ohne Titel', owner: owner.id, team: false, editors: [], created: now(), updated: now() }
  save()
  const room = getRoom(id)
  // Unlesbarer Inhalt (Import): kein leeres Asset zurücklassen
  if (initial) try { restoreContent(room, typeof initial === 'string' ? initial : JSON.stringify(initial), { actor: actor.id }, format || formatVon(plugin(kind))) } catch (e) { deleteDoc(id); throw e }
  addVersion(room, [actor.id], 'Angelegt')
  return db().docs[id]
}

// Kopie als Vorlage (Blaupause): Inhalt ja, App-Daten, Kommentare und Freigaben nein
export function copyDoc (actor, id, title) {
  const src = db().docs[id]
  const room = getRoom(id)
  let data = serialize(room)
  const k = plugin(room.kind).kopieren
  if (k?.inhalt) data = k.inhalt(data)
  const meta = createDoc(actor, title, data, kindOf(src))
  k?.danach?.(room, meta, actor)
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
  sperren.delete(id)
  // auch Sicherungen vor einer Umstellung und beiseitegelegte beschädigte Dateien
  for (const f of sicherungen(id)) fs.rmSync(path.join(DOCS, f), { force: true })
  for (const f of [datei(id), versionsFile(id)]) fs.rmSync(f, { force: true })
  fs.rmSync(path.join(DATA_DIR, 'appshots', `${String(id).replace(/[^a-z0-9]/gi, '')}.json`), { force: true })
  delete db().docs[id]
  save()
}

// ---------- Laden: beschädigte und fremde Stände sperren statt überschreiben (docs/FORMATE.md) ----------
export class Gesperrt extends Error {
  constructor (grund, text) { super(text); this.name = 'Gesperrt'; this.grund = grund; this.status = 503; this.titel = grund === NEU ? 'Neueres Format' : 'Nicht lesbar' }
}
const sperren = new Map() // id -> Gesperrt
// Pfade und Protokollzeilen nur mit der Kennung aus dem eigenen Register, nie mit der aus der Anfrage
const KENNUNG = /^[a-f0-9]{8,40}$/
const kennung = id => { const k = getMeta(id)?.id; return typeof k === 'string' && KENNUNG.test(k) ? k : LEER }
const LEER = '-' // zu keiner Datei
const datei = (id, endung = 'bin') => path.join(DOCS, `${kennung(id)}.${endung}`)
const sicherungen = id => { const k = kennung(id); if (k === LEER) return []; try { return fs.readdirSync(DOCS).filter(f => f.startsWith(`${k}.`) && /\.(defekt|vor-format)-[\d-]+\.bin$/.test(f)) } catch { return [] } }
const sperre = (id, grund, text) => { const e = new Gesperrt(grund, text); if (!sperren.has(id)) console.error('Dokument %s gesperrt (%s): %s', kennung(id), grund, text); sperren.set(id, e); return e }

// Liest die gespeicherte Datei in doc. Rückgabe: Größe, 0 = noch keine Datei. Wirft, wenn der Inhalt nicht vollständig lesbar ist.
function liesDatei (id, doc) {
  let buf
  try { buf = fs.readFileSync(datei(id)) } catch (e) { if (e.code === 'ENOENT') return 0; throw new Error(`Datei nicht lesbar (${e.code})`) }
  if (!buf.length) throw new Error('Datei ist leer')
  Y.applyUpdate(doc, buf)
  if (doc.store.pendingStructs || doc.store.pendingDs) throw new Error('Datei ist unvollständig')
  return buf.length
}

// Warum ein Dokument gerade nicht aufgeht (Gesperrt) oder null
export function gesperrt (id) {
  if (!getMeta(id)) return null
  try { getRoom(id); return null } catch (e) { if (e instanceof Gesperrt) return e; throw e }
}

// Beschädigtes Dokument aus der letzten Fassung wiederherstellen. Die beschädigte Datei bleibt daneben liegen.
export function repariere (id, actor) {
  const e = gesperrt(id)
  const ver = versions(id).at(-1)
  if (e?.grund !== 'beschaedigt' || !ver || (ver.format || 1) > formatVon(plugin(kindOf(getMeta(id))))) return false
  try { fs.renameSync(datei(id), datei(id, `defekt-${now()}.bin`)) } catch (x) { if (x.code !== 'ENOENT') throw x }
  sperren.delete(id)
  const room = getRoom(id) // füllt sich ohne Datei aus der letzten Fassung
  persist(room)
  addVersion(room, [actor.id], `Aus Version ${ver.v} wiederhergestellt, die Datei war beschädigt`)
  return true
}

// Ältere Dokumente Schritt für Schritt auf das heutige Format der Art bringen; vorher eine Kopie der Datei
function stelleUm (id, meta, room) {
  const p = plugin(room.kind)
  const von = meta.format || 1; const ziel = formatVon(p)
  if (von === ziel) return
  const schritte = braucht(p, von)
  if (schritte.some(s => s.raum)) {
    room.doc.transact(() => { for (const s of schritte) s.raum?.(room) }, 'format')
    const neu = Y.encodeStateAsUpdate(room.doc)
    // Erst jetzt, nach dem Gelingen, die alte Datei sichern und ersetzen
    if (fs.existsSync(datei(id))) fs.copyFileSync(datei(id), datei(id, `vor-format-${ziel}-${now()}.bin`))
    schreibeSicher(datei(id), neu)
  }
  meta.format = ziel
  save()
}

// ---------- Räume ----------
export function getRoom (id) {
  let room = rooms.get(id)
  if (room) return room
  if (sperren.has(id)) throw sperren.get(id)
  const meta = getMeta(id)
  if (meta && kindOf(meta) !== FEHLT && (meta.format || 1) > formatVon(plugin(kindOf(meta)))) throw sperre(id, NEU, 'Dieser Inhalt wurde mit einer neueren Version von CollabHub gespeichert. Er bleibt unverändert, bis der Server aktualisiert ist.')
  const doc = new Y.Doc({ gc: true })
  let size = 0
  try { size = liesDatei(id, doc) } catch (e) { doc.destroy(); console.error('Laden von %s: %s', kennung(id), e.message); throw sperre(id, 'beschaedigt', 'Die gespeicherte Datei ist beschädigt. Sie wird nicht überschrieben.') }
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
  // Datei fehlt, obwohl es Fassungen gibt (Absturz vor dem ersten Speichern): letzte Fassung nehmen
  const letzte = !size && meta && room.kind !== FEHLT ? versions(id).at(-1) : null
  try {
    if (letzte?.text && (letzte.format || 1) <= formatVon(plugin(room.kind))) { restoreContent(room, letzte.text, 'format', letzte.format); meta.format = formatVon(plugin(room.kind)) }
    if (meta && room.kind !== FEHLT) stelleUm(id, meta, room)
  } catch (e) {
    awareness.destroy(); doc.destroy(); console.error('Umstellen von %s: %s', kennung(id), e.message)
    throw sperre(id, 'umstellung', 'Das Umstellen auf das neue Format hat nicht geklappt. Die gespeicherte Datei ist unverändert.')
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
  schreibeSicher(datei(room.id), state)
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
const versionsFile = id => datei(id, 'versions.json')
export function versions (id) {
  let roh
  try { roh = fs.readFileSync(versionsFile(id), 'utf8') } catch { return [] }
  try { return JSON.parse(roh) } catch (e) {
    // Beschädigte Fassungsliste beiseitelegen, damit die nächste Fassung sie nicht überschreibt
    console.error('Fassungen von %s nicht lesbar: %s', kennung(id), e.message)
    try { fs.renameSync(versionsFile(id), datei(id, `defekt-${now()}.bin`)) } catch {}
    return []
  }
}
export function addVersion (room, actorIds, note = '') {
  const list = versions(room.id)
  // Ein Fehler in einem Plugin darf das Speichern nicht aufhalten: dann gibt es nur diese Version nicht
  let text
  try { text = serialize(room) } catch (e) { console.error(`Version von ${room.id} (${room.kind}):`, e.message); room.editors.clear(); return }
  if (list.length && list[list.length - 1].text === text) { room.editors.clear(); return }
  const by = actorIds.map(a => person(a)).filter(Boolean).map(p => ({ id: p.id, name: p.name, kind: p.kind }))
  list.push({ v: (list.at(-1)?.v || 0) + 1, at: now(), by, note, format: formatVon(plugin(room.kind)), text })
  while (list.length > 100) list.shift()
  schreibeSicher(versionsFile(room.id), JSON.stringify(list))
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
  restoreContent(room, ver.text, { actor: actor.id }, ver.format)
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
  // Manche Arten hängen Kommentare an eine Stelle (Folien: an die Folien-ID)
  const a = plugin(room.kind).kommentarAnker?.(room, { slide, quote })
  if (a) { entry.anchor = a.anchor; if (!entry.quote) entry.quote = a.quote || '' }
  room.doc.transact(() => { for (const [k, v] of Object.entries(entry)) c.set(k, v); room.comments.push([c]) }, { actor: actor.id })
  const i = quote && plugin(room.kind).textInhalt ? room.text.toString().indexOf(quote) : -1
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
  // doc: Yjs-Dokument für eigene Plugins (nur lesen, nur während des Aufrufs)
  if (live) return { doc: live.doc, text: live.text.toString(), cells: live.cells.toJSON(), slides: live.slides.toArray().map(m => m.toJSON()), theme: live.theme.toJSON(), views: live.views.toArray(), selects: live.selects.toJSON(), formats: live.formats.toJSON(), fields: live.fields.toArray(), records: live.records.toJSON(), lmeta: live.lmeta.toJSON(), litems: live.litems.toArray().map(m => m.toJSON()), board: live.board.toJSON(), bfiles: live.bfiles.toJSON(), sfiles: live.sfiles.toJSON(), pmeta: live.pmeta.toJSON(), pslides: live.pslides.toArray().map(m => m.toJSON()) }
  const doc = new Y.Doc({ gc: true })
  try { liesDatei(id, doc) } catch { doc.destroy(); return peek(LEER) } // beschädigt: leer zeigen, nie schreiben
  const out = { doc, text: doc.getText('md').toString(), cells: doc.getMap('cells').toJSON(), slides: doc.getArray('slides').toArray().map(m => m.toJSON()), theme: doc.getMap('theme').toJSON(), views: doc.getArray('views').toArray(), selects: doc.getMap('selects').toJSON(), formats: doc.getMap('formats').toJSON(), fields: doc.getArray('fields').toArray(), records: doc.getMap('records').toJSON(), lmeta: doc.getMap('lmeta').toJSON(), litems: doc.getArray('litems').toArray().map(m => m.toJSON()), board: doc.getMap('board').toJSON(), bfiles: doc.getMap('bfiles').toJSON(), sfiles: doc.getMap('sfiles').toJSON(), pmeta: doc.getMap('pmeta').toJSON(), pslides: doc.getArray('pslides').toArray().map(m => m.toJSON()) }
  doc.destroy()
  return out
}
