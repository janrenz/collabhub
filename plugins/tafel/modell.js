// Neues Whiteboard für Agenten: dieselbe einfache Beschreibung wie bei board_edit (type, x, y, width, height, text,
// start/end, Farben mit Namen), übersetzt in die Objekte aus vendor/whiteboard. Dazu Prüfung des Ergebnisses.
import crypto from 'node:crypto'
import { item, validateBoard } from '../../vendor/whiteboard/src/model.js'
import { updateConnectors, inferParents } from '../../vendor/whiteboard/src/scene.js'
import { CUSTOM_SHAPES } from '../../vendor/whiteboard/src/shapes.js'
import { textBlock, tableCells } from '../../vendor/whiteboard/src/export-layout.js'
import { messen } from './schrift.js'

export const MAX_OPS = 300
export const FARBEN = { gelb: '#f6e7a4', gruen: '#dbe9d2', grün: '#dbe9d2', blau: '#dce4f7', lila: '#e6dcf4', orange: '#f5d5c8', rot: '#f4c7c3', grau: '#e6ebdf', weiss: '#ffffff', weiß: '#ffffff' }
export const STRICHE = { schwarz: '#30342f', rot: '#b42318', gruen: '#2e7d32', grün: '#2e7d32', blau: '#337ab7', orange: '#c2570c', lila: '#6b4fa0', gelb: '#946200', grau: '#687169', weiss: '#ffffff', weiß: '#ffffff' }
// Namen aus board_edit und dem Whiteboard selbst
const TYPEN = { sticky: 'note', note: 'note', rectangle: 'rect', rect: 'rect', ellipse: 'ellipse', diamond: 'rect', text: 'text', arrow: 'arrow', line: 'arrow', frame: 'frame', table: 'table', link: 'link' }
export const TYPNAMEN = ['sticky', 'rectangle', 'ellipse', 'diamond', 'text', 'arrow', 'line', 'frame', 'table', 'link']
const WORT = { note: 'Notiz', rect: 'Form', ellipse: 'Ellipse', text: 'Text', arrow: 'Pfeil', frame: 'Rahmen', table: 'Tabelle', pen: 'Zeichnung', image: 'Bild', link: 'Link', file: 'Datei', embed: 'Einbettung' }
const GROESSE = { note: [190, 160], rect: [180, 90], ellipse: [200, 120], text: [280, 40], frame: [640, 460], table: [480, 120], link: [280, 120], arrow: [200, 0] }
const LINIEN = { straight: 'straight', gerade: 'straight', elbow: 'elbow', eckig: 'elbow', curved: 'curved', gebogen: 'curved' }

const farbe = (v, namen, sonst) => { if (v == null || v === '') return sonst; const s = String(v).trim().toLowerCase(); return namen[s] || (/^#[0-9a-f]{6}$/.test(s) ? s : /^#[0-9a-f]{3}$/.test(s) ? '#' + [...s.slice(1)].map(c => c + c).join('') : sonst) }
const zahl = (v, sonst) => { if (v == null) return sonst; const n = Number(v); if (!Number.isFinite(n) || Math.abs(n) > 1e6) throw new Error(`„${v}“ ist keine gültige Zahl.`); return n }
const text = v => String(v ?? '').slice(0, 4000)
const wort = i => `${WORT[i.type] || i.type} ${i.id}${i.text ? ` („${i.text.replace(/\s+/g, ' ').slice(0, 30)}“)` : ''}`

/** Wie hoch der Text ist und wie viel Platz er hat */
function platz (i, ctx) {
  if (!i.text || !['note', 'rect', 'ellipse', 'text'].includes(i.type)) return null
  const b = textBlock(i, ctx); if (!b.lines.length) return null
  return { braucht: b.lines.length * b.size * 1.35, hat: b.clip.h, zuBreit: Math.max(...b.lines.map(l => l.parts.reduce((s, p) => s + p.width, 0))) > b.clip.w + 2, lesbar: b.size }
}
// Form wächst, bis der Text passt; Notizen verkleinern zuerst die Schrift (nicht unter 14 px)
function einpassen (i, ctx) {
  const h = i.h
  for (let n = 0; n < 40; n++) {
    const p = platz(i, ctx)
    if (!p || (!p.zuBreit && p.braucht <= p.hat + 1 && (!i.autoFontSize || p.lesbar >= 14))) break
    if (p.zuBreit) i.w = Math.round(i.w * 1.15); else i.h = Math.round(i.h * 1.15 + 4)
  }
  if (i.type === 'text') { const p = platz(i, ctx); if (p) i.h = Math.max(20, Math.ceil(p.braucht)) }
  return i.type !== 'text' && i.h > h + 1
}
function setze (i, v, finde) {
  if (v.x != null) i.x = zahl(v.x); if (v.y != null) i.y = zahl(v.y)
  const w = v.width ?? v.w; const h = v.height ?? v.h
  if (w != null) i.w = i.type === 'arrow' ? zahl(w) : Math.max(1, zahl(w))
  if (h != null) i.h = i.type === 'arrow' ? zahl(h) : Math.max(1, zahl(h))
  if (v.text != null) { i.text = text(v.text); delete i.textRuns; delete i.textBlocks }
  const fuell = v.backgroundColor ?? v.fuellung ?? v.color; const strich = v.strokeColor ?? v.farbe
  if (i.type === 'arrow' || i.type === 'text') { const f = farbe(strich ?? fuell, STRICHE, null); if (f) i[i.type === 'text' ? 'textColor' : 'color'] = f } else {
    const f = farbe(fuell, FARBEN, null); if (f) i.color = f
    const t = farbe(strich, STRICHE, null); if (t) i.textColor = t
  }
  if (v.fontSize != null) { i.fontSize = Math.max(8, Math.min(100, zahl(v.fontSize))); if (i.autoFontSize) i.autoFontSize = false }
  if (v.bold != null) i.bold = !!v.bold
  if (v.locked != null) i.locked = !!v.locked
  if (v.lineType != null) { const l = LINIEN[String(v.lineType).toLowerCase()]; if (!l) throw new Error(`lineType „${v.lineType}“ gibt es nicht (${['straight', 'elbow', 'curved'].join(', ')}).`); i.lineType = l }
  if (v.lineStyle != null) i.lineStyle = String(v.lineStyle)
  if (i.type === 'table' && v.cells != null) { i.cells = v.cells.map(r => r.map(c => String(c ?? ''))); if (h == null) i.h = i.cells.length * 40; delete i.rowHeights; delete i.columnWidths }
  if (i.type === 'link' && (v.url ?? v.link) != null) i.url = String(v.url ?? v.link)
  if (i.type === 'arrow') for (const [k, n] of [['start', 'startId'], ['end', 'endId']]) if (v[k] !== undefined) { if (v[k] === null) delete i[n]; else i[n] = finde(typeof v[k] === 'object' ? v[k].id : v[k]).id }
}

/** Alles oder nichts. ops: add {elements}, update {id, werte}, remove {id}, clear */
export function wende (b, ops) {
  const neu = structuredClone(b); const refs = {}; const geaendert = new Set(); const angepasst = []; const ctx = messen()
  let erledigt = 0; const bewegt = new Set()
  const finde = id => { const i = neu.items.find(e => e.id === (Object.hasOwn(refs, String(id)) ? refs[id] : id)); if (!i) throw new Error(`Element „${id}“ gibt es nicht.`); return i }
  const passe = (i, fest) => { if (einpassen(i, ctx) && fest) angepasst.push(`${wort(i)} ist jetzt ${i.w}×${i.h} px groß, damit der Text passt.`) }
  for (const op of ops) {
    if (op.op === 'clear') neu.items = []
    else if (op.op === 'add') {
      const liste = op.elements || (op.type ? [op] : []); if (!liste.length) throw new Error('add braucht elements.')
      // Pfeile zuletzt: Sie dürfen auf Formen zeigen, die in derselben Liste folgen
      for (const s of [...liste].sort((p, q) => /^(arrow|line)$/.test(p.type) - /^(arrow|line)$/.test(q.type))) {
        const wahl = String(s.type || '').toLowerCase(); const typ = Object.hasOwn(TYPEN, wahl) ? TYPEN[wahl] : null
        if (!typ) throw new Error(`Unbekannter Typ „${s.type}“. Möglich: ${TYPNAMEN.join(', ')}.`)
        const form = wahl === 'diamond' ? 'diamond' : typ === 'rect' && s.shape && s.shape !== 'rectangle' ? String(s.shape) : null
        if (form && !CUSTOM_SHAPES.has(form)) throw new Error(`Die Form „${form}“ gibt es nicht. Möglich: ${[...CUSTOM_SHAPES].join(', ')}.`)
        const [w, h] = form === 'diamond' ? [200, 130] : GROESSE[typ]
        const i = item(typ, zahl(s.x, 0), zahl(s.y, 0), { id: crypto.randomUUID(), w, h, color: { note: FARBEN.gelb, arrow: '#687169', text: '#ffffff' }[typ] || '#ffffff', ...(form ? { shape: form } : {}), ...(typ === 'text' ? { fontSize: 20, autoHeight: true } : {}), ...(['rect', 'ellipse'].includes(typ) ? { fontSize: 18, textAlign: 'center', textValign: 'middle' } : {}), ...(wahl === 'line' ? { endCap: 'none' } : {}), ...(typ === 'table' ? { cells: [['', ''], ['', '']], fontSize: 14 } : {}), ...(typ === 'link' ? { url: '' } : {}) })
        if (typ === 'text' && !s.text) throw new Error('Ein Text-Element braucht text.')
        if (typ === 'text' && (s.width ?? s.w) == null) { ctx.font = `400 ${zahl(s.fontSize, 20)}px "DM Sans"`; i.w = Math.min(600, Math.ceil(Math.max(...text(s.text).split('\n').map(z => ctx.measureText(z).width)) + 12)) }
        setze(i, s, finde)
        if (typ !== 'arrow') passe(i, (s.height ?? s.h) != null)
        neu.items.push(i); geaendert.add(i.id); bewegt.add(i.id)
        if (s.ref) refs[s.ref] = i.id
      }
    } else if (op.op === 'update') {
      const i = finde(op.id); const v = op.werte || op
      const [x, y] = [i.x, i.y]
      setze(i, v, finde)
      // Ein Rahmen nimmt seinen Inhalt mit
      if (i.type === 'frame' && (i.x !== x || i.y !== y)) for (const k of neu.items) if (k.parentId === i.id) { k.x += i.x - x; k.y += i.y - y }
      if (v.text != null || v.fontSize != null) passe(i, true)
      geaendert.add(i.id); if (['x', 'y', 'width', 'height', 'w', 'h'].some(k => v[k] != null)) bewegt.add(i.id)
    } else if (op.op === 'remove') {
      const i = finde(op.id)
      neu.items = neu.items.filter(k => k !== i && !(k.type === 'arrow' && (k.startId === i.id || k.endId === i.id)))
      for (const k of neu.items) if (k.parentId === i.id) delete k.parentId
    } else throw new Error(`Unbekannter Schritt „${op.op}“.`)
    erledigt++
  }
  if (bewegt.size) inferParents(neu.items, bewegt)
  updateConnectors(neu.items)
  pruefeForm(neu)
  return { neu, refs, erledigt, angepasst, geaendert: [...geaendert].filter(id => neu.items.some(i => i.id === id)) }
}
// Im Dokument stehen Bilder und Dateien als „asset:…“; die Prüfung des Originals erwartet den Inhalt selbst
export function pruefeForm (b, grenzen = {}) {
  const ersatz = i => ({ ...i, ...(/^asset:/.test(i.src || '') ? { src: 'data:image/png;base64,AAAA' } : {}), ...(/^asset:/.test(i.data || '') ? { data: 'data:application/octet-stream;base64,' } : {}) })
  try { validateBoard({ version: 1, title: '', ...b, items: b.items.map(ersatz) }, grenzen) } catch (e) { throw new Error(MELDUNG[e.message] || e.message) }
}
const MELDUNG = { 'Enter a valid http or https link.': 'Ein Link-Element braucht url mit http oder https.', 'Invalid connector.': 'Ein Pfeil braucht zwei verschiedene Formen (keine Rahmen oder Pfeile) als start und end.', 'Invalid table.': 'cells muss ein Rechteck aus höchstens 20 Zeilen und 12 Spalten sein.', 'Invalid line style.': 'lineStyle muss solid, dashed oder dotted sein.' }

/** Hinweise zum Aussehen: Text zu groß, Überdeckungen, zu kurze Pfeile */
export function pruefe (b, vorn = [], max = 12) {
  const ctx = messen(); const out = []; const byId = new Map(b.items.map(i => [i.id, i]))
  for (const i of b.items) {
    const p = platz(i, ctx)
    if (p && i.type !== 'text' && (p.zuBreit || p.braucht > p.hat + 2)) out.push({ ids: [i.id], text: `Text in ${wort(i)} passt nicht in die Form (braucht etwa ${Math.ceil(p.braucht)} px Höhe, Platz ${Math.floor(p.hat)} px).` })
    else if (p && p.lesbar < 12) out.push({ ids: [i.id], text: `Text in ${wort(i)} ist mit ${Math.round(p.lesbar)} px kaum lesbar: Form vergrößern oder Text kürzen.` })
    if (i.type === 'table' && tableCells(i, ctx)?.some?.(z => z.overflow)) out.push({ ids: [i.id], text: `${wort(i)}: Text passt nicht in die Zellen.` })
  }
  const fest = b.items.filter(i => ['note', 'rect', 'ellipse', 'text', 'image', 'table', 'link', 'file', 'embed'].includes(i.type)).slice(0, 1500)
  const innen = (p, q) => p.x >= q.x - 1 && p.y >= q.y - 1 && p.x + p.w <= q.x + q.w + 1 && p.y + p.h <= q.y + q.h + 1
  fest.forEach((p, n) => { for (const q of fest.slice(n + 1)) { const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x); const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y); if (w > 2 && h > 2 && !innen(p, q) && !innen(q, p)) out.push({ ids: [p.id, q.id], text: `${wort(p)} und ${wort(q)} überdecken sich (${Math.round(w)}×${Math.round(h)} px).` }) } })
  for (const f of b.items.filter(i => i.type === 'frame')) for (const i of fest) if (i.parentId === f.id && !innen(i, f)) out.push({ ids: [i.id, f.id], text: `${wort(i)} ragt aus ${wort(f)} heraus.` })
  for (const i of b.items) if (i.type === 'arrow' && byId.has(i.startId) && byId.has(i.endId) && Math.hypot(i.w, i.h) < 30) out.push({ ids: [i.id], text: `Pfeil ${i.id} ist nur ${Math.round(Math.hypot(i.w, i.h))} px lang und kaum zu sehen: die Formen weiter auseinanderschieben.` })
  const v = new Set(vorn); const rang = w => w.ids.some(id => v.has(id)) ? 0 : 1
  out.sort((p, q) => rang(p) - rang(q))
  return out.length ? [...out.slice(0, max).map(w => w.text), ...(out.length > max ? [`… und ${out.length - max} weitere Hinweise.`] : [])] : ['Keine Auffälligkeiten.']
}

export const uebersicht = i => {
  const r = Math.round
  const typ = i.type === 'note' ? 'sticky' : i.type === 'rect' ? (i.shape === 'diamond' ? 'diamond' : 'rectangle') : i.type
  return { id: i.id, type: typ, x: r(i.x), y: r(i.y), width: r(i.w), height: r(i.h), ...(i.text ? { text: i.text } : {}), ...(i.shape && typ === 'rectangle' ? { shape: i.shape } : {}), ...(i.color && !['text', 'frame', 'image'].includes(i.type) ? { [i.type === 'arrow' || i.type === 'pen' ? 'strokeColor' : 'backgroundColor']: i.color } : {}), ...(i.cells ? { cells: i.cells } : {}), ...(i.startId ? { start: i.startId } : {}), ...(i.endId ? { end: i.endId } : {}), ...(i.parentId ? { frame: i.parentId } : {}), ...(i.url ? { url: i.url } : {}), ...(i.fileName ? { fileName: i.fileName } : {}), ...(i.alt ? { alt: i.alt } : {}), ...(i.task ? { task: i.task } : {}), ...(i.locked ? { locked: true } : {}) }
}
