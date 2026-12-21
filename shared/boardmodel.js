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

// Zeichenbreiten der Excalidraw-Schrift Excalifont (Anteil an der Schriftgröße), im Browser gemessen
// (Canvas measureText, Chromium, 100 px). Unbekannte Zeichen: 0,62, CJK und Emoji: 1.
const GLYPHS = [[20, '·'], [22, "'"], [23, 'l'], [24, 'i'], [26, ',:'], [27, '.‘'], [30, ';|’²³'], [31, '!'], [33, 'j'], [37, '"'], [40, ' )'], [41, '-r“°'], [43, '1„”'], [44, '('], [47, '?['], [50, ']cf{§ç'], [51, '^ü'], [52, '•'], [53, '*knvyñ'], [54, 'Lepqs}äàáâ'], [55, '+<=>Ituéè'], [56, '7/Ybgö'], [57, 'HJhzß'], [58, 'a'], [59, '4V\\x'], [60, '`o'], [61, '3Kd'], [62, '5S'], [63, '9CNX'], [64, '68'], [66, '0Fm'], [67, '_~'], [68, 'AÄ'], [69, 'w'], [70, '2P–'], [71, 'E€…'], [72, '$&'], [73, 'UÜ'], [74, 'R'], [76, 'B½'], [77, 'MOQÖ'], [78, '#DG'], [79, 'W'], [83, '@Z'], [86, 'T'], [93, '%'], [94, '—']]
const GLYPH = new Map(GLYPHS.flatMap(([w, s]) => [...s].map(c => [c, w / 100])))
export const LINE_HEIGHT = 1.25
export const BOUND_TEXT_PADDING = 5
// Breite einer Zeile in Pixeln (3 % Reserve, damit die Messung im Browser nie breiter ausfällt)
export function lineWidth (s, fontSize = 20) {
  let w = 0
  for (const ch of String(s)) w += GLYPH.get(ch) ?? (ch.codePointAt(0) >= 0x2e80 ? 1 : 0.62)
  return w * fontSize * 1.03
}
// Textgröße wie Excalidraw sie misst (Zeilen × Zeilenhöhe 1,25)
export function textSize (text, fontSize = 20) {
  const lines = String(text).split('\n')
  return { width: Math.max(...lines.map(l => lineWidth(l, fontSize)), 1), height: lines.length * fontSize * LINE_HEIGHT }
}
// Text auf eine Breite umbrechen (an Leerzeichen; zu lange Wörter zeichenweise), Absätze bleiben
export function wrapText (text, maxWidth, fontSize = 20) {
  const max = Math.max(maxWidth, fontSize)
  const out = []
  for (const para of String(text).split('\n')) {
    let line = ''
    for (const word of para.split(/ +/)) {
      const cand = line ? line + ' ' + word : word
      if (lineWidth(cand, fontSize) <= max) { line = cand; continue }
      if (line) out.push(line)
      line = ''
      let rest = word
      while (lineWidth(rest, fontSize) > max) {
        let n = 1
        while (n < rest.length && lineWidth(rest.slice(0, n + 1), fontSize) <= max) n++
        out.push(rest.slice(0, n)); rest = rest.slice(n)
      }
      line = rest
    }
    out.push(line)
  }
  return out.join('\n')
}
// Platz für Text in einer Form, wie Excalidraw ihn rechnet (getBoundTextMaxWidth/-Height)
export function labelBox (c, fontSize = 20) {
  if (c.type === 'arrow' || c.type === 'line') return { width: Math.max(0.7 * c.width, fontSize * 11), height: Infinity }
  const k = c.type === 'ellipse' ? Math.SQRT2 / 2 : c.type === 'diamond' ? 0.5 : 1
  return { width: Math.round(c.width * k) - 2 * BOUND_TEXT_PADDING, height: Math.round(c.height * k) - 2 * BOUND_TEXT_PADDING }
}
// Umgekehrt: so groß muss die Form sein, damit Text dieser Größe hineinpasst (computeContainerDimensionForBoundText)
export function shapeFor (type, dim) {
  const d = Math.ceil(dim) + 2 * BOUND_TEXT_PADDING
  return type === 'ellipse' ? Math.round(d / Math.SQRT2 * 2) : type === 'diamond' ? 2 * d : d
}
const MAX_AUTO_WIDTH = 640
// Beschriftung in eine Form einpassen: umbrechen; reicht der Platz nicht, wächst die Form
// (breiter nur für ein zu langes Wort, höchstens bis MAX_AUTO_WIDTH; sonst höher).
// Rückgabe { width, height } der Form und { text, width, height, x, y } der Beschriftung
export function fitLabel (c, original, fontSize = 20) {
  const src = String(original ?? '')
  let width = c.width; let height = c.height
  const arrow = c.type === 'arrow' || c.type === 'line'
  if (!arrow) {
    const longest = Math.max(0, ...src.split(/\s+/).map(w => lineWidth(w, fontSize)))
    if (longest > labelBox({ ...c, width, height }, fontSize).width) width = Math.max(width, Math.min(shapeFor(c.type, longest + 16), MAX_AUTO_WIDTH))
  }
  const text = wrapText(src, labelBox({ ...c, width, height }, fontSize).width, fontSize)
  const sz = textSize(text, fontSize)
  if (!arrow && sz.height > labelBox({ ...c, width, height }, fontSize).height) height = shapeFor(c.type, sz.height)
  let cx = c.x + width / 2; let cy = c.y + height / 2
  if (arrow && Array.isArray(c.points) && c.points.length >= 2) {
    // Mitte des Pfeils (bei zwei Punkten die Mitte der Strecke)
    const m = c.points[Math.floor((c.points.length - 1) / 2)]; const n = c.points[Math.ceil((c.points.length - 1) / 2)]
    cx = c.x + (m[0] + n[0]) / 2; cy = c.y + (m[1] + n[1]) / 2
  }
  return { width, height, label: { text, originalText: src, width: sz.width, height: sz.height, x: cx - sz.width / 2, y: cy - sz.height / 2 } }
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
  const fontSize = Math.max(8, Math.min(num(sk.fontSize, type === 'arrow' ? 16 : 20), 200))
  if (type === 'text') {
    if (!text) return { error: 'Ein Text-Element braucht text.' }
    // Mit width: auf diese Breite umbrechen (feste Breite wie in Excalidraw nach dem Aufziehen)
    if (sk.width != null) {
      const w = Math.max(fontSize, num(sk.width, 200))
      const wrapped = wrapText(text, w, fontSize)
      const t = textEl(wrapped, { x, y, strokeColor: stroke, fontSize })
      Object.assign(t, { originalText: text, autoResize: false, width: w })
      return { elements: [t] }
    }
    return { elements: [textEl(text, { x, y, strokeColor: stroke, fontSize })] }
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
      const f = fitLabel(el, text, fontSize)
      const lbl = Object.assign(textEl(f.label.text, { containerId: el.id, fontSize }), f.label)
      el.boundElements = [{ id: lbl.id, type: 'text' }]
      out.push(lbl)
    }
    return { elements: out, bind: [s && [s.id, el.id], t && [t.id, el.id]].filter(Boolean) }
  }
  const sticky = type === 'sticky'
  const shape = sticky ? 'rectangle' : type
  // Ohne Breite: so breit wie der Text in einer Zeile, aber höchstens etwa 320 px Text (dann Umbruch)
  // (Raute und Ellipse schmaler, sonst werden sie flach und sehr breit)
  const natural = text ? Math.min(textSize(text, fontSize).width, { rectangle: 320, ellipse: 240, diamond: 160 }[shape]) : 0
  const w = num(sk.width, sticky ? 200 : Math.max(160, shapeFor(shape, natural) + 30)); const h = num(sk.height, sticky ? 160 : shape === 'diamond' ? 120 : 80)
  const el = base(shape, { x, y, width: Math.max(1, w), height: Math.max(1, h), strokeColor: sticky ? 'transparent' : stroke },
    { backgroundColor: color(sk.backgroundColor ?? sk.fuellung, FILLS, sticky ? STICKY : 'transparent'), roundness: shape === 'rectangle' ? { type: 3 } : shape === 'ellipse' ? null : { type: 2 } })
  if (sticky) el.customData = { sticky: true }
  const out = [el]
  const notes = []
  if (text) {
    const f = fitLabel(el, text, fontSize)
    if (sk.width != null && f.width > el.width) notes.push(`breiter (${Math.round(el.width)} → ${Math.round(f.width)} px)`)
    if (sk.height != null && f.height > el.height) notes.push(`höher (${Math.round(el.height)} → ${Math.round(f.height)} px)`)
    // ohne Höhenangabe: etwas Luft um den Text
    const height = sk.height == null && !sticky ? Math.max(f.height, 80, Math.ceil(f.label.height) + 40) : f.height
    Object.assign(el, { width: f.width, height })
    const g = fitLabel(el, text, fontSize)
    const lbl = Object.assign(textEl(g.label.text, { containerId: el.id, strokeColor: sticky ? '#1e1e1e' : stroke, fontSize }), g.label)
    el.boundElements = [{ id: lbl.id, type: 'text' }]
    out.push(lbl)
  }
  return { elements: out, ...(notes.length ? { note: `${SHAPE_LABEL[type]} ${el.id} damit der Text passt ${notes.join(' und ')}` } : {}) }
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
  const missing = els.filter(e => !e.index)
  if (missing.length) { const keys = generateNKeysBetween(null, null, els.length); els.forEach((e, i) => { e.index = keys[i] }) }
  return Object.fromEntries(new Map(els.map(e => [e.id, e])))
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
// Rückgabe { changed: {id: Element}, done: [Text], notes: [angepasste Größen], refs: {ref: id} }
export function applyOps (current, ops) {
  const work = { ...(current || {}) }
  const changed = {}
  const done = []
  const notes = []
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
        if (r.note) notes.push(r.note)
        assignIndices(work, r.elements)
        for (const e of r.elements) put(e)
        for (const [shapeId, arrowId] of r.bind || []) { const s = work[shapeId]; put(bump(s, { boundElements: [...(s.boundElements || []), { id: arrowId, type: 'arrow' }] })) }
        if (sk.ref != null) refs.set(String(sk.ref), r.elements[0].id)
        done.push(`${SHAPE_LABEL[sk.type] || sk.type} ${r.elements[0].id} angelegt`)
      }
    } else if (o?.op === 'update') {
      let e = live(o.id)
      const v = { ...(o.werte || o.values || {}) }
      // Text oder Schriftgröße an einer Beschriftung: wie eine Änderung an ihrer Form behandeln
      if (e.type === 'text' && e.containerId && work[e.containerId] && !work[e.containerId].isDeleted) {
        const { text, fontSize, ...rest } = v
        if (Object.keys(rest).length) put(bump(e, updateChanges(e, rest)))
        e = work[e.containerId]; Object.keys(v).forEach(k => delete v[k]); Object.assign(v, text != null ? { text } : {}, fontSize != null ? { fontSize } : {})
      }
      const fs = v.fontSize != null ? Math.max(8, Math.min(num(v.fontSize, 20), 200)) : null
      const lbl = labelOf(e)
      const c = updateChanges(e, e.type === 'text' ? v : { ...v, text: undefined })
      if (e.type === 'text') {
        // freier Text: Größe neu messen; mit fester Breite neu umbrechen
        const f = fs ?? e.fontSize ?? 20; const t = c.originalText ?? e.originalText ?? e.text ?? ''
        if (fs) c.fontSize = fs
        if (e.autoResize === false) { const w = c.width ?? e.width; const wrapped = wrapText(t, w, f); Object.assign(c, { text: wrapped, originalText: t, height: textSize(wrapped, f).height }) } else Object.assign(c, { text: t, originalText: t }, textSize(t, f))
        put(bump(e, c))
      } else {
        const textNew = v.text != null ? String(v.text).slice(0, MAX_TEXT) : null
        if (textNew != null && !lbl && !['rectangle', 'ellipse', 'diamond', 'arrow'].includes(e.type)) throw new Error(`Element ${e.id} (${e.type}) kann keinen Text tragen.`)
        const shape = { ...e, ...c }
        if (lbl || textNew != null) {
          const f = fs ?? lbl?.fontSize ?? (e.type === 'arrow' ? 16 : 20)
          const fit = fitLabel(shape, textNew ?? lbl.originalText ?? lbl.text, f)
          const grow = []
          if (fit.width > shape.width) grow.push(`breiter (${Math.round(shape.width)} → ${Math.round(fit.width)} px)`)
          if (fit.height > shape.height) grow.push(`höher (${Math.round(shape.height)} → ${Math.round(fit.height)} px)`)
          if (grow.length) notes.push(`${SHAPE_LABEL[e.customData?.sticky ? 'sticky' : e.type] || e.type} ${e.id} damit der Text passt ${grow.join(' und ')}`)
          if (e.type !== 'arrow') Object.assign(c, { width: fit.width, height: fit.height })
          put(bump(e, c))
          if (lbl) put(bump(lbl, { ...fit.label, fontSize: f }))
          else {
            const t = Object.assign(textEl(fit.label.text, { containerId: e.id, strokeColor: e.strokeColor === 'transparent' ? '#1e1e1e' : e.strokeColor, fontSize: f }), fit.label)
            assignIndices(work, [t]); put(t)
            put(bump(work[e.id], { boundElements: [...(work[e.id].boundElements || []), { id: t.id, type: 'text' }] }))
          }
        } else put(bump(e, c))
      }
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
  return { changed, done, notes, refs: Object.fromEntries(refs) }
}

// Prüfung für Agenten nach jeder Änderung: Texte, die über ihre Form ragen, und Formen oder Texte, die sich teilweise
// überdecken (ganz Enthaltenes zählt nicht, das ist meist ein Rahmen oder eine Gruppe). Elemente aus focus zuerst.
// Rückgabe: Liste kurzer Hinweise (höchstens max).
export function checkLayout (byId, focus = [], max = 12) {
  const all = orderedElements(byId)
  const ids = new Set(all.map(e => e.id))
  const name = e => `${SHAPE_LABEL[e.customData?.sticky ? 'sticky' : e.type] || e.type} ${e.id}`
  const out = []
  for (const t of all) {
    if (t.type !== 'text' || !t.containerId || !ids.has(t.containerId)) continue
    const c = byId[t.containerId]
    if (c.type === 'arrow' || c.type === 'line') continue
    const box = labelBox(c, t.fontSize || 20)
    const need = textSize(t.text || '', t.fontSize || 20)
    if (need.width > box.width + 2 || need.height > box.height + 2) out.push({ ids: [c.id], text: `Text in ${name(c)} ragt über die Form hinaus (braucht etwa ${Math.ceil(need.width)}×${Math.ceil(need.height)} px, Platz ${Math.max(0, Math.floor(box.width))}×${Math.max(0, Math.floor(box.height))}). Mit update und dem Text neu setzen, dann passt sich die Form an.` })
  }
  const solid = all.filter(e => ['rectangle', 'ellipse', 'diamond', 'image', 'embeddable'].includes(e.type) || (e.type === 'text' && !(e.containerId && ids.has(e.containerId)))).slice(0, 1500)
  const inside = (a, b) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.width <= b.x + b.width + 1 && a.y + a.height <= b.y + b.height + 1
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i]; const b = solid[j]
      const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
      const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
      if (w <= 2 || h <= 2 || inside(a, b) || inside(b, a)) continue
      out.push({ ids: [a.id, b.id], text: `${name(a)} und ${name(b)} überdecken sich (${Math.round(w)}×${Math.round(h)} px).` })
    }
  }
  // Pfeile zwischen zwei Formen, die kaum sichtbar sind, weil die Formen zu nah beieinander liegen
  for (const a of all) {
    if (a.type !== 'arrow' || !Array.isArray(a.points) || a.points.length < 2) continue
    let len = 0
    for (let i = 1; i < a.points.length; i++) len += Math.hypot(a.points[i][0] - a.points[i - 1][0], a.points[i][1] - a.points[i - 1][1])
    if (len < 30 && a.startBinding?.elementId && a.endBinding?.elementId) out.push({ ids: [a.id], text: `Pfeil ${a.id} ist nur ${Math.round(len)} px lang und kaum zu sehen: die verbundenen Formen weiter auseinanderschieben.` })
  }
  const f = new Set(focus)
  out.sort((p, q) => (q.ids.some(id => f.has(id)) ? 1 : 0) - (p.ids.some(id => f.has(id)) ? 1 : 0))
  const list = out.slice(0, max).map(w => w.text)
  if (out.length > max) list.push(`… und ${out.length - max} weitere Hinweise.`)
  return list
}
