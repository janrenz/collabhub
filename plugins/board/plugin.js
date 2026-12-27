// Art „board“: Whiteboard (Excalidraw).
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import { boardPng } from '../../server/boardrender.js'
import { boardFiles, importFiles } from '../../server/boardfiles.js'
import { boardThumb } from '../../server/thumbs.js'
import { boardText, restoreBoard, orderedElements, toFile, fromFile, applyOps as boardOps, summarize as boardSummary, checkLayout as boardCheck, SHAPES as BOARD_SHAPES, MAX_OPS as BOARD_MAX_OPS, COLORS as BOARD_COLORS } from '../../shared/boardmodel.js'

// Whiteboard: Vorschaubild (PNG) an ein Ergebnis hängen, damit Agenten das Ergebnis sehen und prüfen.
// Schlägt das Zeichnen fehl, bleibt das Ergebnis gültig (mit Hinweis statt Bild).
async function withBoardImage (result, byId, area = null) {
  try {
    const r = await boardPng(byId, area)
    result.content.push({ type: 'image', data: r.png.toString('base64'), mimeType: 'image/png' })
  } catch (e) {
    result.content.push({ type: 'text', text: `Vorschaubild nicht verfügbar (${e.message}). Prüfe das Whiteboard mit read.` })
  }
  return result
}
const BOARD_LOOK = 'Sieh dir das Vorschaubild an: Passen alle Texte in ihre Formen, überdeckt sich nichts, zeigen die Pfeile richtig? Sonst mit board_edit korrigieren.'
const hilfe = `Whiteboard (Excalidraw) zum gemeinsamen Skizzieren: Formen, Haftnotizen, Texte, Pfeile, Freihand und Bilder. Koordinaten in Pixeln, x nach rechts, y nach unten. Ändern mit board_edit: add mit elements [{type (${BOARD_SHAPES.join(' | ')}), x, y, width?, height?, text?, strokeColor?, backgroundColor?, ref?}], Pfeile/Linien mit start und end (ID oder ref) verbinden Formen. Farben als #hex oder Name (${Object.keys(BOARD_COLORS).filter(k => !/[äöüß]/.test(k)).join(', ')}). update mit id und werte, remove mit id, clear. Plane genug Abstand (z. B. 220 px Raster). Texte in Formen werden umgebrochen, und die Form wächst, bis der Text passt (fontSize ändert die Schriftgröße). Jede Änderung liefert ein Vorschaubild und eine Prüfung (Text zu groß, Überdeckungen); board_preview zeigt das Whiteboard oder einen Ausschnitt.`
const datei = room => JSON.stringify(toFile(room.board.toJSON(), boardFiles(room.bfiles.toJSON())))

function lesen (room) { const els = boardSummary(room.board.toJSON()); return { elemente: els, anzahl: els.length, bilder: room.bfiles.size } }

export default {
  id: 'board', rang: 41, name: 'Whiteboard (klassisch)', plural: 'Whiteboards (klassisch)', zeichen: '✐', symbol: 'board', kurz: 'Das bisherige Whiteboard mit Excalidraw',
  tour: ['Whiteboard zum gemeinsamen Skizzieren: Formen, Haftnotizen, Pfeile, Freihand und Bilder.', 'Zeichne in CollabHub ein Whiteboard mit einer Mindmap zu unseren Projektideen.'],
  mcpKurz: 'board (klassisches Whiteboard mit Excalidraw, für Neues lieber tafel: zum Skizzieren mit Formen, Notizen und Pfeilen)',
  hilfe,
  starter: () => '',
  suchtext: room => boardText(room.board.toJSON()),
  sichern: room => JSON.stringify({ elements: room.board.toJSON(), files: room.bfiles.toJSON() }),
  laden (room, data) {
    let d = {}; try { d = JSON.parse(data || '{}') } catch {}
    for (const [id, e] of Object.entries(restoreBoard(room.board.toJSON(), d.elements || {}))) room.board.set(id, e)
    for (const [id, f] of Object.entries(d.files || {})) if (!room.bfiles.has(id)) room.bfiles.set(id, f)
  },
  lesen,
  oeffentlich: c => ({ elements: orderedElements(c.board), files: boardFiles(c.bfiles) }),
  fassung (text) { const d = JSON.parse(text || '{}'); return { elements: orderedElements(d.elements || {}), files: boardFiles(d.files) } },
  vorschau: c => boardThumb(c.board),
  downloads: [['excalidraw', 'Excalidraw-Datei']],
  dateiname: 'whiteboard',
  exporte: { excalidraw: ({ room }) => ({ typ: 'application/json; charset=utf-8', daten: datei(room) }) },
  zip: 'excalidraw',
  // Eingebettete Bilder landen unter /media
  importe: [{
    endungen: ['excalidraw'], hinweis: '.excalidraw (Whiteboard)',
    lesen ({ buf, name }) {
      const src = Buffer.from(buf || '').toString('utf8')
      try { return { titel: name || 'Whiteboard', inhalt: JSON.stringify({ elements: fromFile(src), files: importFiles(JSON.parse(src).files) }) } } catch (e) { throw new Error(e.message || 'Die Excalidraw-Datei ließ sich nicht lesen.') }
    }
  }],
  anlegen: {
    felder: { elements: z.array(z.record(z.string(), z.any())).max(BOARD_MAX_OPS).optional().describe('board: Elemente wie bei board_edit add, z. B. [{"type":"sticky","x":0,"y":0,"text":"Idee","ref":"a"},{"type":"arrow","start":"a","end":"b"}]') },
    bauen ({ elements }) {
      if (!elements?.length) return { inhalt: '' }
      const board = boardOps({}, [{ op: 'add', elements }])
      const pruefung = boardCheck(board.changed)
      return {
        inhalt: JSON.stringify({ elements: board.changed, files: {} }),
        antwort: { refs: board.refs, ...(board.notes.length ? { angepasst: board.notes } : {}), pruefung: pruefung.length ? pruefung : ['Keine Auffälligkeiten.'], kontrolle: BOARD_LOOK },
        ergebnis: res => withBoardImage(res, board.changed)
      }
    }
  },
  werkzeuge ({ tool, need, ok, fail, actor }) {
    tool('board_edit', 'Whiteboard: Elemente anlegen, ändern, löschen. ops nacheinander: {"op":"add","elements":[{"type":"rectangle|ellipse|diamond|text|arrow|line|sticky","x","y","width?","height?","text?","fontSize?","strokeColor?","backgroundColor?","ref?"}]} (Pfeile mit "start"/"end" = ID oder ref verbinden Formen), {"op":"update","id","werte":{"x?","y?","width?","height?","text?","fontSize?","strokeColor?","backgroundColor?","link?","locked?"}}, {"op":"remove","id"}, {"op":"clear"}. Texte in Formen werden umgebrochen, die Form wächst bis der Text passt. Alles oder nichts. Gibt die Elemente, eine Prüfung (Text zu groß, Überdeckungen) und ein Vorschaubild zurück: Bild immer ansehen und bei Bedarf korrigieren.', {
      id: z.string(),
      ops: z.array(z.object({
        op: z.enum(['add', 'update', 'remove', 'clear']),
        elements: z.array(z.record(z.string(), z.any())).optional(),
        id: z.string().optional().describe('Element-ID bei update/remove'),
        werte: z.record(z.string(), z.any()).optional()
      })).min(1).max(BOARD_MAX_OPS)
    }, async ({ id, ops }) => {
      need(id, ['board'])
      const room = docs.getRoom(id)
      let r
      try { r = boardOps(room.board.toJSON(), ops) } catch (e) { return fail(`${e.message} Nichts wurde geändert.`) }
      if (ops.some(o => o.op === 'clear')) docs.checkpoint(room, 'Vor dem Leeren durch einen Agenten')
      room.doc.transact(() => { for (const [eid, e] of Object.entries(r.changed)) room.board.set(eid, e) }, { actor: actor.id })
      docs.addVersion(room, [actor.id])
      const byId = room.board.toJSON()
      const pruefung = boardCheck(byId, Object.keys(r.changed))
      return withBoardImage(ok({ erledigt: r.done, ...(r.notes.length ? { angepasst: r.notes } : {}), pruefung: pruefung.length ? pruefung : ['Keine Auffälligkeiten.'], kontrolle: BOARD_LOOK, ...(Object.keys(r.refs).length ? { refs: r.refs } : {}), ...lesen(room) }), byId)
    })

    tool('board_preview', 'Whiteboard als Bild ansehen (PNG) und prüfen lassen: Texte, die über ihre Form ragen, und Überdeckungen. Ohne Ausschnitt das ganze Whiteboard; große Whiteboards werden verkleinert, dann mit x, y, width, height einen Ausschnitt in Board-Koordinaten wählen.', {
      id: z.string(),
      x: z.number().optional(), y: z.number().optional(),
      width: z.number().positive().max(20000).optional(), height: z.number().positive().max(20000).optional()
    }, async ({ id, x, y, width, height }) => {
      need(id, ['board'])
      const byId = docs.getRoom(id).board.toJSON()
      const area = x != null && y != null && width && height ? { x, y, width, height } : null
      const pruefung = boardCheck(byId)
      return withBoardImage(ok({ pruefung: pruefung.length ? pruefung : ['Keine Auffälligkeiten.'], ...(area ? { ausschnitt: area } : {}) }), byId, area)
    })
  }
}
