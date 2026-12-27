// Art „tafel“ (Pilot): neues Whiteboard aus vendor/whiteboard (AGPL-3.0) neben dem Excalidraw-Whiteboard („board“).
import crypto from 'node:crypto'
import * as Y from 'yjs'
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import { SharedDocument } from '../../vendor/whiteboard/src/collaboration/document.js'
import { validateBoard } from '../../vendor/whiteboard/src/model.js'

const FARBEN = { gelb: '#f6e7a4', gruen: '#dbe9d2', blau: '#dce4f7', rot: '#f5d5c8', violett: '#e6dcf4', weiss: '#ffffff', grau: '#e4e7eb' }
const FORMEN = { note: [190, 160, FARBEN.gelb], rect: [200, 110, FARBEN.gruen], ellipse: [200, 120, FARBEN.blau], text: [260, 50, '#30342f'], frame: [640, 460, '#ffffff'] }

function stand (doc) {
  const s = new SharedDocument(Y.encodeStateAsUpdate(doc))
  try { return s.snapshot('tafel') } finally { s.destroy() }
}
// Ändern über das Modell des Whiteboards: es schreibt nur, was sich unterscheidet
function schreibe (doc, neu, origin) {
  const vorher = Y.encodeStateVector(doc)
  const s = new SharedDocument(Y.encodeStateAsUpdate(doc))
  try { s.commit(neu); Y.applyUpdate(doc, Y.encodeStateAsUpdate(s.doc, vorher), origin) } finally { s.destroy() }
}
const zeilen = b => b.items.flatMap(i => [i.text, ...(i.cells || []).flat()]).filter(Boolean)
const kurz = i => ({ id: i.id, type: i.type, x: Math.round(i.x), y: Math.round(i.y), w: Math.round(i.w), h: Math.round(i.h), ...(i.text ? { text: i.text } : {}), ...(i.color ? { color: i.color } : {}), ...(i.cells ? { cells: i.cells } : {}), ...(i.from ? { from: i.from } : {}), ...(i.to ? { to: i.to } : {}) })
const lesen = room => { const b = stand(room.doc); return { elemente: b.items.map(kurz), anzahl: b.items.length } }
const farbe = f => FARBEN[String(f || '').toLowerCase()] || (/^#[0-9a-f]{6}$/i.test(f || '') ? f : null)

function wende (b, ops) {
  const neu = structuredClone(b); const refs = {}
  for (const op of ops) {
    if (op.op === 'add') {
      const m = FORMEN[op.type]; if (!m) throw new Error(`Unbekannter Typ „${op.type}“. Möglich: ${Object.keys(FORMEN).join(', ')}.`)
      const id = crypto.randomUUID()
      neu.items.push({ id, type: op.type, x: op.x ?? 0, y: op.y ?? 0, w: op.w ?? m[0], h: op.h ?? m[1], text: op.text || '', color: farbe(op.color) || m[2] })
      if (op.ref) refs[op.ref] = id
    } else {
      const i = neu.items.findIndex(e => e.id === (refs[op.id] || op.id)); if (i < 0) throw new Error(`Element „${op.id}“ gibt es nicht.`)
      if (op.op === 'remove') neu.items.splice(i, 1)
      else for (const k of ['x', 'y', 'w', 'h', 'text', 'color']) if (op[k] !== undefined) neu.items[i][k] = k === 'color' ? farbe(op[k]) || neu.items[i][k] : op[k]
    }
  }
  validateBoard(neu)
  return { neu, refs }
}

const maske = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
function vorschau (inhalt) {
  const items = stand(inhalt.doc).items
  if (!items.length) return ['Leeres Whiteboard']
  const x0 = Math.min(...items.map(i => Math.min(i.x, i.x + i.w))) - 20; const y0 = Math.min(...items.map(i => Math.min(i.y, i.y + i.h))) - 20
  const x1 = Math.max(...items.map(i => Math.max(i.x, i.x + i.w))) + 20; const y1 = Math.max(...items.map(i => Math.max(i.y, i.y + i.h))) + 20
  const form = i => i.type === 'arrow' ? `<line x1="${i.x}" y1="${i.y}" x2="${i.x + i.w}" y2="${i.y + i.h}" stroke="#667" stroke-width="3"/>`
    : i.type === 'ellipse' ? `<ellipse cx="${i.x + i.w / 2}" cy="${i.y + i.h / 2}" rx="${Math.abs(i.w / 2)}" ry="${Math.abs(i.h / 2)}" fill="${maske(i.color)}"/>`
      : i.type === 'text' ? `<text x="${i.x}" y="${i.y + 20}" font-size="20" fill="#30342f">${maske(String(i.text || '').slice(0, 60))}</text>`
        : i.type === 'pen' ? '' : `<rect x="${i.x}" y="${i.y}" width="${Math.abs(i.w)}" height="${Math.abs(i.h)}" rx="6" fill="${i.type === 'frame' ? 'none' : maske(i.color || '#e4e7eb')}" stroke="#aab"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">${items.slice(0, 400).map(form).join('')}</svg>`
}

export default {
  id: 'tafel', rang: 41, name: 'Whiteboard neu (Pilot)', plural: 'Whiteboards neu (Pilot)', zeichen: '✐', symbol: 'board', kurz: 'Workshops mit Vorlagen, Abstimmung und Timer',
  tour: ['Neues Whiteboard zum Ausprobieren: Vorlagen, Haftnotizen, Abstimmungen, Timer und Agenda.', 'Lege in CollabHub ein neues Whiteboard (Pilot) mit unseren Projektideen als Haftnotizen an.'],
  mcpKurz: 'tafel (neues Whiteboard, Pilot)',
  hilfe: `Neues Whiteboard (Pilot). Ändern mit tafel_edit: add mit type (${Object.keys(FORMEN).join(' | ')}), x, y, w?, h?, text?, color? (#rrggbb oder ${Object.keys(FARBEN).join(', ')}), update und remove mit id. Koordinaten in Pixeln, Abstand etwa 220 px.`,
  starter: () => '',
  suchtext: room => zeilen(stand(room.doc)).join('\n'),
  sichern (room) { return JSON.stringify({ ...stand(room.doc), dateien: room.doc.getMap('tdateien').toJSON() }) },
  laden (room, text) {
    const { dateien = {}, ...b } = JSON.parse(text || '{}')
    const map = room.doc.getMap('tdateien')
    for (const [k, v] of Object.entries(dateien)) if (!map.has(k)) map.set(k, v)
    schreibe(room.doc, { ...stand(room.doc), ...b, items: b.items || [] })
  },
  lesen,
  downloads: [['json', 'Whiteboard-Datei (JSON)']],
  dateiname: 'whiteboard',
  exporte: { json: ({ room }) => ({ typ: 'application/json; charset=utf-8', daten: JSON.stringify({ ...stand(room.doc), dateien: room.doc.getMap('tdateien').toJSON() }) }) },
  zip: 'json',
  vorschau,
  werkzeuge ({ tool, need, ok, fail, actor }) {
    tool('tafel_edit', 'Neues Whiteboard (Pilot): Elemente anlegen, ändern, löschen. Alles oder nichts.', {
      id: z.string(),
      ops: z.array(z.object({ op: z.enum(['add', 'update', 'remove']), type: z.string().optional(), id: z.string().optional(), ref: z.string().optional(), x: z.number().optional(), y: z.number().optional(), w: z.number().optional(), h: z.number().optional(), text: z.string().optional(), color: z.string().optional() })).min(1).max(200)
    }, async ({ id, ops }) => {
      need(id, ['tafel'])
      const room = docs.getRoom(id)
      let r; try { r = wende(stand(room.doc), ops) } catch (e) { return fail(`${e.message} Nichts wurde geändert.`) }
      schreibe(room.doc, r.neu, { actor: actor.id })
      docs.addVersion(room, [actor.id])
      return ok({ refs: r.refs, ...lesen(room) })
    })
  }
}
