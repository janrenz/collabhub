// Whiteboard (Excalidraw): reine Hilfsfunktionen für Server und Browser.
// Im Y.Doc: board = Y.Map Element-ID -> Excalidraw-Element (einfaches JSON, wie in .excalidraw-Dateien),
// bfiles = Y.Map Datei-ID -> { id, mimeType, url, created } (Bilder liegen unter /media, nicht im Dokument).
// Gelöschte Elemente bleiben mit isDeleted: true stehen, damit gleichzeitige Änderungen sauber zusammenlaufen.
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing'

export const MAX_ELEMENTS = 5000
export const MAX_OPS = 300
export const MAX_TEXT = 4000
const MAX_COORD = 1e6

export const SHAPES = ['rectangle', 'ellipse', 'diamond', 'text', 'arrow', 'line', 'sticky']
export const SHAPE_LABEL = { rectangle: 'Rechteck', ellipse: 'Ellipse', diamond: 'Raute', text: 'Text', arrow: 'Pfeil', line: 'Linie', freedraw: 'Zeichnung', image: 'Bild', frame: 'Rahmen', sticky: 'Notiz', embeddable: 'Einbettung' }
// Farben aus der Excalidraw-Palette (open-color), damit Agenten dieselben Töne treffen wie Menschen
export const COLORS = { schwarz: '#1e1e1e', rot: '#e03131', gruen: '#2f9e44', grün: '#2f9e44', blau: '#1971c2', gelb: '#f08c00', orange: '#e8590c', lila: '#6741d9', grau: '#868e96', weiss: '#ffffff', weiß: '#ffffff' }
export const FILLS = { rot: '#ffc9c9', gruen: '#b2f2bb', grün: '#b2f2bb', blau: '#a5d8ff', gelb: '#ffec99', orange: '#ffd8a8', lila: '#d0bfff', grau: '#e9ecef', weiss: '#ffffff', weiß: '#ffffff' }
const STICKY = '#ffec99'

// Element-IDs wie bei Excalidraw (nanoid): verhindert __proto__ & Co. als Schlüssel
export const safeId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id)
const rnd = () => Math.floor(Math.random() * 2 ** 31)
export const newElementId = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 12)
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-MAX_COORD, Math.min(MAX_COORD, n)) : d }
const color = (v, map, d) => { if (v == null || v === '') return d; const s = String(v).trim().toLowerCase(); if (map[s]) return map[s]; return /^#[0-9a-f]{3,8}$/.test(s) || s === 'transparent' ? s : d }

// Elemente in Zeichenreihenfolge (fractional index), gelöschte auf Wunsch weglassen
export function orderedElements (byId, { deleted = false } = {}) {
  const list = Object.values(byId || {}).filter(e => e && typeof e === 'object' && typeof e.id === 'string' && (deleted || !e.isDeleted))
  return list.sort((a, b) => (a.index || '') < (b.index || '') ? -1 : (a.index || '') > (b.index || '') ? 1 : a.id < b.id ? -1 : 1)
}
const lastIndex = byId => { let m = null; for (const e of Object.values(byId || {})) if (e?.index && (m === null || e.index > m)) m = e.index; return m }

// Ungefähre Textgröße (der Browser misst beim Laden genau nach)
export function textSize (text, fontSize = 20) {
  const lines = String(text).split('\n')
  return { width: Math.max(...lines.map(l => l.length), 1) * fontSize * 0.65, height: lines.length * fontSize * 1.25 }
}

function base (type, o, extra = {}) {
  return {
    id: newElementId(), type, x: 0, y: 0, width: 100, height: 100, angle: 0,
    strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid',
    roughness: 1, opacity: 100, groupIds: [], frameId: null, index: null, roundness: null,
    seed: rnd(), version: 1, versionNonce: rnd(), isDeleted: false, boundElements: null, updated: Date.now(), link: null, locked: false,
    ...extra, ...o
  }
}
function textEl (text, o = {}) {
  const fontSize = num(o.fontSize, 20)
  return base('text', o, { text, originalText: text, fontSize, fontFamily: 5, textAlign: o.containerId ? 'center' : 'left', verticalAlign: o.containerId ? 'middle' : 'top', containerId: null, autoResize: true, lineHeight: 1.25, ...textSize(text, fontSize) })
}

// Ein vereinfachtes Element (wie Excalidraws „Skeleton“) in fertige Elemente umwandeln.
// sk: { type, x, y, width?, height?, text?, strokeColor?, backgroundColor?, start?: {id}|id, end?: {id}|id, points? }
// byId: vorhandene Elemente (für Pfeil-Verbindungen). Rückgabe { elements: [...], error? }
export function fromSkeleton (sk, byId = {}) {
  const type = String(sk?.type || '').toLowerCase()
  if (!SHAPES.includes(type)) return { error: `Unbekannter Typ „${sk?.type}“. Erlaubt: ${SHAPES.join(', ')}.` }
  const text = sk.text == null ? '' : String(sk.text).slice(0, MAX_TEXT)
  const x = num(sk.x, 0); const y = num(sk.y, 0)
  const stroke = color(sk.strokeColor ?? sk.farbe, COLORS, '#1e1e1e')
  if (type === 'text') {
    if (!text) return { error: 'Ein Text-Element braucht text.' }
    return { elements: [textEl(text, { x, y, strokeColor: stroke, fontSize: sk.fontSize })] }
  }
  if (type === 'arrow' || type === 'line') {
    const find = r => { const id = typeof r === 'object' && r ? r.id : r; if (id == null) return null; if (!safeId(String(id)) || !Object.hasOwn(byId, String(id))) return undefined; const e = byId[String(id)]; return e && !e.isDeleted ? e : undefined }
    const s = find(sk.start); const t = find(sk.end)
    if (s === undefined || t === undefined) return { error: `Pfeil: Element ${s === undefined ? JSON.stringify(sk.start) : JSON.stringify(sk.end)} nicht gefunden.` }
    let x1 = x; let y1 = y; let x2 = x + num(sk.width, 200); let y2 = y + num(sk.height, 0)
    const center = e => [e.x + e.width / 2, e.y + e.height / 2]
    if (s && t) {
      // Vom Rand zum Rand: auf der Verbindungslinie der Mittelpunkte, um die halbe Größe gekürzt
      const [ax, ay] = center(s); const [bx, by] = center(t)
      const edge = (e, dx, dy) => { const k = Math.min(Math.abs((e.width / 2 + 8) / (dx || 1e-9)), Math.abs((e.height / 2 + 8) / (dy || 1e-9))); return Math.min(k, 0.5) }
      const dx = bx - ax; const dy = by - ay
      const ks = edge(s, dx, dy); const kt = edge(t, dx, dy)
      x1 = ax + dx * ks; y1 = ay + dy * ks; x2 = bx - dx * kt; y2 = by - dy * kt
    } else if (s) { [x1, y1] = center(s) } else if (t) { [x2, y2] = center(t) }
    const pts = Array.isArray(sk.points) && sk.points.length >= 2 && !s && !t
      ? sk.points.slice(0, 200).map(p => [num(p?.[0], 0), num(p?.[1], 0)])
      : [[0, 0], [x2 - x1, y2 - y1]]
    const xs = pts.map(p => p[0]); const ys = pts.map(p => p[1])
    const el = base(type, { x: x1, y: y1, strokeColor: stroke }, {
      points: pts, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
      lastCommittedPoint: null, startArrowhead: null, endArrowhead: type === 'arrow' ? 'arrow' : null,
      startBinding: s ? { elementId: s.id, focus: 0, gap: 8 } : null, endBinding: t ? { elementId: t.id, focus: 0, gap: 8 } : null,
      roundness: type === 'arrow' ? { type: 2 } : null, ...(type === 'arrow' ? { elbowed: false } : {})
    })
    const out = [el]
    if (text && type === 'arrow') {
      const lbl = textEl(text, { containerId: el.id, fontSize: 16 })
      lbl.x = x1 + (x2 - x1) / 2 - lbl.width / 2; lbl.y = y1 + (y2 - y1) / 2 - lbl.height / 2
      el.boundElements = [{ id: lbl.id, type: 'text' }]
      out.push(lbl)
    }
    return { elements: out, bind: [s && [s.id, el.id], t && [t.id, el.id]].filter(Boolean) }
  }
  const sticky = type === 'sticky'
  const shape = sticky ? 'rectangle' : type
  const tz = text ? textSize(text, 20) : { width: 0, height: 0 }
  const w = num(sk.width, sticky ? 200 : Math.max(160, tz.width + 40)); const h = num(sk.height, sticky ? 160 : Math.max(80, tz.height + 40))
  const el = base(shape, { x, y, width: Math.max(1, w), height: Math.max(1, h), strokeColor: sticky ? 'transparent' : stroke },
    { backgroundColor: color(sk.backgroundColor ?? sk.fuellung, FILLS, sticky ? STICKY : 'transparent'), roundness: shape === 'rectangle' ? { type: 3 } : shape === 'ellipse' ? null : { type: 2 } })
  if (sticky) el.customData = { sticky: true }
  const out = [el]
  if (text) {
    const lbl = textEl(text, { containerId: el.id, strokeColor: sticky ? '#1e1e1e' : stroke })
    lbl.x = el.x + (el.width - lbl.width) / 2; lbl.y = el.y + (el.height - lbl.height) / 2
    el.boundElements = [{ id: lbl.id, type: 'text' }]
    out.push(lbl)
  }
  return { elements: out }
}

// Neue Elemente hinter die vorhandenen legen (Indizes vergeben)
export function assignIndices (byId, elements) {
  const keys = generateNKeysBetween(lastIndex(byId), null, elements.length)
  elements.forEach((e, i) => { e.index = keys[i] })
  return elements
}
export const nextIndex = byId => generateKeyBetween(lastIndex(byId), null)

// Änderung an einem Element: neue Version, damit Browser sie übernehmen
export function bump (e, changes = {}) {
  return { ...e, ...changes, version: (Number(e.version) || 0) + 1, versionNonce: rnd(), updated: Date.now() }
}

// Werte für update: nur einfache Felder, Text auch in gebundenem Text-Element
export function updateChanges (e, v = {}) {
  const c = {}
  for (const k of ['x', 'y', 'width', 'height']) if (v[k] != null) { const n = num(v[k], null); if (n === null) throw new Error(`${k} muss eine Zahl sein`); c[k] = k === 'width' || k === 'height' ? Math.max(1, n) : n }
  if (v.strokeColor != null || v.farbe != null) c.strokeColor = color(v.strokeColor ?? v.farbe, COLORS, e.strokeColor)
  if (v.backgroundColor != null || v.fuellung != null) c.backgroundColor = color(v.backgroundColor ?? v.fuellung, FILLS, e.backgroundColor)
  if (v.text != null && e.type === 'text') { const t = String(v.text).slice(0, MAX_TEXT); Object.assign(c, { text: t, originalText: t }, e.containerId ? {} : textSize(t, e.fontSize || 20)) }
  if (v.locked != null) c.locked = !!v.locked
  if (v.link !== undefined) c.link = v.link ? String(v.link).slice(0, 500) : null
  return c
}

// Für Agenten: kurze Übersicht statt der rohen Excalidraw-Felder
export function summarize (byId) {
  const all = orderedElements(byId)
  const ids = new Set(all.map(e => e.id))
  const label = new Map()
  for (const e of all) if (e.type === 'text' && e.containerId && ids.has(e.containerId)) label.set(e.containerId, e.text)
  const r = n => Math.round(n)
  return all.filter(e => !(e.type === 'text' && e.containerId && ids.has(e.containerId))).map(e => {
    const o = { id: e.id, type: e.customData?.sticky ? 'sticky' : e.type, x: r(e.x), y: r(e.y), width: r(e.width), height: r(e.height) }
    if (e.type === 'text') o.text = e.text
    if (label.has(e.id)) o.text = label.get(e.id)
    if (e.strokeColor && e.strokeColor !== '#1e1e1e' && e.strokeColor !== 'transparent') o.strokeColor = e.strokeColor
    if (e.backgroundColor && e.backgroundColor !== 'transparent') o.backgroundColor = e.backgroundColor
    if (e.startBinding?.elementId) o.start = e.startBinding.elementId
    if (e.endBinding?.elementId) o.end = e.endBinding.elementId
    if (e.groupIds?.length) o.groups = e.groupIds
    if (e.link) o.link = e.link
    if (e.locked) o.locked = true
    return o
  })
}

// Alle Texte (Suche, Versionen)
export const boardText = byId => orderedElements(byId).filter(e => e.type === 'text' && e.text).map(e => e.text.replace(/\s+/g, ' ')).join(' · ')

// Begrenzungsrahmen der sichtbaren Elemente
export function bounds (elements) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity
  for (const e of elements) {
    const pts = Array.isArray(e.points) && e.points.length ? e.points.map(p => [e.x + p[0], e.y + p[1]]) : [[e.x, e.y], [e.x + e.width, e.y + e.height]]
    for (const [px, py] of pts) { if (!Number.isFinite(px) || !Number.isFinite(py)) continue; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py) }
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null
}

// Ganze .excalidraw-Datei (Export, Import aus uds.whiteboard)
export function toFile (byId, files = {}) {
  return { type: 'excalidraw', version: 2, source: 'collabhub', elements: orderedElements(byId), appState: { viewBackgroundColor: '#ffffff', gridSize: null }, files }
}
export function fromFile (data) {
  const d = typeof data === 'string' ? JSON.parse(data) : data
  if (!d || !Array.isArray(d.elements)) throw new Error('Keine Excalidraw-Datei (elements fehlt).')
  const els = d.elements.filter(e => e && safeId(e.id) && typeof e.type === 'string' && !e.isDeleted).slice(0, MAX_ELEMENTS)
  const byId = {}
  const missing = els.filter(e => !e.index)
  if (missing.length) { const keys = generateNKeysBetween(null, null, els.length); els.forEach((e, i) => { e.index = keys[i] }) }
  for (const e of els) byId[e.id] = e
  return byId
}

// Version wiederherstellen: Browser übernehmen nur höhere Versionen, deshalb jede Änderung hochzählen.
// Elemente, die es in der Zielfassung nicht gibt, werden als gelöscht markiert.
export function restoreBoard (current, target) {
  const out = {}
  for (const [id, t] of Object.entries(target || {})) {
    if (!safeId(id) || !t || typeof t !== 'object') continue
    const c = Object.hasOwn(current || {}, id) ? current[id] : undefined
    if (c && JSON.stringify({ ...c, version: 0, versionNonce: 0, updated: 0 }) === JSON.stringify({ ...t, version: 0, versionNonce: 0, updated: 0 })) continue
    out[id] = bump({ ...t, version: Math.max(Number(c?.version) || 0, Number(t.version) || 0) })
  }
  for (const [id, c] of Object.entries(current || {})) if (safeId(id) && !Object.hasOwn(target || {}, id) && !c?.isDeleted) out[id] = bump(c, { isDeleted: true })
  return out
}

// Änderungen von Agenten (MCP board_edit), alles oder nichts: rechnet auf einer Kopie und wirft bei Fehlern.
// ops: {op:'add', elements:[Skeleton mit optional ref]}, {op:'update', id, werte}, {op:'remove', id}, {op:'clear'}
// Pfeile verweisen mit start/end auf IDs oder auf ref-Namen aus demselben Aufruf.
// Rückgabe { changed: {id: Element}, done: [Text], refs: {ref: id} }
export function applyOps (current, ops) {
  const work = { ...(current || {}) }
  const changed = {}
  const done = []
  const refs = new Map()
  const put = e => { work[e.id] = e; changed[e.id] = e }
  const live = id => { if (!safeId(String(id))) throw new Error(`Element ${id} nicht gefunden. Erst read aufrufen.`); const e = work[String(id)]; if (!e || e.isDeleted) throw new Error(`Element ${id} nicht gefunden. Erst read aufrufen.`); return e }
  const labelOf = e => (e.boundElements || []).filter(b => b.type === 'text').map(b => work[b.id]).find(t => t && !t.isDeleted)
  if (!Array.isArray(ops) || !ops.length) throw new Error('ops fehlt.')
  if (ops.length > MAX_OPS) throw new Error(`Höchstens ${MAX_OPS} Schritte je Aufruf.`)
  for (const o of ops) {
    if (o?.op === 'add') {
      const list = Array.isArray(o.elements) ? o.elements : [o.element || o]
      for (const sk0 of list) {
        if (Object.values(work).filter(e => !e.isDeleted).length >= MAX_ELEMENTS) throw new Error(`Höchstens ${MAX_ELEMENTS} Elemente je Whiteboard.`)
        const sk = { ...sk0 }
        for (const k of ['start', 'end']) { const r = typeof sk[k] === 'object' && sk[k] ? sk[k].id : sk[k]; if (r != null && refs.has(String(r))) sk[k] = refs.get(String(r)) }
        const r = fromSkeleton(sk, work)
        if (r.error) throw new Error(r.error)
        assignIndices(work, r.elements)
        for (const e of r.elements) put(e)
        for (const [shapeId, arrowId] of r.bind || []) { const s = work[shapeId]; put(bump(s, { boundElements: [...(s.boundElements || []), { id: arrowId, type: 'arrow' }] })) }
        if (sk.ref != null) refs.set(String(sk.ref), r.elements[0].id)
        done.push(`${SHAPE_LABEL[sk.type] || sk.type} ${r.elements[0].id} angelegt`)
      }
    } else if (o?.op === 'update') {
      const e = live(o.id)
      const v = o.werte || o.values || {}
      const lbl = labelOf(e)
      const c = updateChanges(e, e.type === 'text' ? v : { ...v, text: undefined })
      put(bump(e, c))
      if (v.text != null && e.type !== 'text') {
        if (lbl) put(bump(lbl, updateChanges(lbl, { text: v.text })))
        else if (['rectangle', 'ellipse', 'diamond', 'arrow'].includes(e.type)) {
          const t = fromSkeleton({ type: 'text', text: v.text }, work).elements?.[0]
          if (!t) throw new Error('Text fehlt.')
          Object.assign(t, { containerId: e.id, textAlign: 'center', verticalAlign: 'middle', x: (c.x ?? e.x) + ((c.width ?? e.width) - t.width) / 2, y: (c.y ?? e.y) + ((c.height ?? e.height) - t.height) / 2 })
          assignIndices(work, [t]); put(t)
          put(bump(work[e.id], { boundElements: [...(work[e.id].boundElements || []), { id: t.id, type: 'text' }] }))
        } else throw new Error(`Element ${e.id} (${e.type}) kann keinen Text tragen.`)
      }
      // Beschriftung mitschieben
      if (lbl && (c.x != null || c.y != null)) put(bump(work[lbl.id], { x: work[lbl.id].x + ((c.x ?? e.x) - e.x), y: work[lbl.id].y + ((c.y ?? e.y) - e.y) }))
      done.push(`${e.id} geändert`)
    } else if (o?.op === 'remove') {
      const e = live(o.id)
      put(bump(e, { isDeleted: true }))
      for (const b of e.boundElements || []) { const t = work[b.id]; if (t && b.type === 'text' && !t.isDeleted) put(bump(t, { isDeleted: true })) }
      // Pfeile, die an diesem Element hingen, lösen
      for (const a of Object.values(work)) {
        if (a.isDeleted || !(a.startBinding?.elementId === e.id || a.endBinding?.elementId === e.id)) continue
        put(bump(a, { startBinding: a.startBinding?.elementId === e.id ? null : a.startBinding, endBinding: a.endBinding?.elementId === e.id ? null : a.endBinding }))
      }
      done.push(`${e.id} gelöscht`)
    } else if (o?.op === 'clear') {
      let n = 0
      for (const e of Object.values(work)) if (!e.isDeleted) { put(bump(e, { isDeleted: true })); n++ }
      done.push(`${n} Elemente gelöscht`)
    } else throw new Error(`Unbekannter Schritt ${JSON.stringify(o?.op)}. Erlaubt: add, update, remove, clear.`)
  }
  return { changed, done, refs: Object.fromEntries(refs) }
}
