// Art „tafel“: Whiteboard für Workshops (vendor/whiteboard, AGPL-3.0). Oberfläche: web/kinds/tafel.js und web/tafel.
import * as Y from 'yjs'
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import { SharedDocument } from '../../vendor/whiteboard/src/collaboration/document.js'
import { sharedCopy } from '../../vendor/whiteboard/src/model.js'
import { TEMPLATE_CATALOG } from '../../vendor/whiteboard/src/templates.js'
import { wende, pruefe, pruefeForm, uebersicht, TYPNAMEN, FARBEN, MAX_OPS } from './modell.js'
import { zeichne, png, sichtbares } from './bild.js'
import { rolle, pruefeAenderung, uebernommen, pruefeAgent, pruefeErsatz, verdeckt, DATEI } from './regeln.js'
import { ausExcalidraw } from './excalidraw.js'
import { vorlage, vorlagenListe } from './vorlagen.js'

const mitDokument = (doc, fn) => { const s = new SharedDocument(Y.encodeStateAsUpdate(doc)); try { return fn(s) } finally { s.destroy() } }
const stand = doc => mitDokument(doc, s => s.snapshot('tafel'))
const dateien = doc => doc.getMap('tdateien').toJSON()
// Ändern über das Modell des Whiteboards: Es schreibt nur, was sich unterscheidet
function schreibe (doc, neu, origin) {
  const vorher = Y.encodeStateVector(doc)
  mitDokument(doc, s => { s.commit(neu); Y.applyUpdate(doc, Y.encodeStateAsUpdate(s.doc, vorher), origin) })
}
const zeilen = b => b.items.flatMap(i => [i.text, i.alt, ...(i.cells || []).flat()]).filter(Boolean)
const lesen = room => { const b = verdeckt(stand(room.doc)); return { elemente: b.items.map(uebersicht), anzahl: b.items.length } }
const datei = room => JSON.stringify({ format: 'collabhub-whiteboard', ...verdeckt(stand(room.doc)), dateien: dateien(room.doc) })
const ansicht = (b, d, rahmen) => ({ seiten: zeichne(b, d, { rahmen }), text: zeilen(b).join('\n').slice(0, 50_000) })
const HINSEHEN = 'Sieh dir das Vorschaubild an: Passen alle Texte in ihre Formen, überdeckt sich nichts, zeigen die Pfeile richtig? Sonst mit tafel_edit korrigieren.'

async function mitBild (result, b, d, ausschnitt = null) {
  try {
    const bild = await png(sichtbares(b), d, ausschnitt)
    if (bild) result.content.push({ type: 'image', data: bild.toString('base64'), mimeType: 'image/png' })
  } catch (e) {
    console.error('Whiteboard-Vorschau', e.message)
    result.content.push({ type: 'text', text: 'Vorschaubild nicht verfügbar. Prüfe das Whiteboard mit read.' })
  }
  return result
}

const element = z.record(z.string(), z.any())
const hilfe = `Whiteboard für Workshops und Skizzen: Notizen, Formen, Texte, Pfeile, Rahmen, Tabellen, Zeichnungen und Bilder, dazu Vorlagen, Abstimmung und Timer für Menschen. Koordinaten in Pixeln, x nach rechts, y nach unten. Ändern mit tafel_edit: add mit elements [{type (${TYPNAMEN.join(' | ')}), x, y, width?, height?, text?, backgroundColor?, strokeColor?, ref?}], Pfeile und Linien mit start und end (ID oder ref) verbinden Formen. rectangle mit shape zeichnet Sonderformen (z. B. cloud, data-store, bpmn-task). table braucht cells [[…]], link braucht url. Was in einem frame liegt, gehört dazu und wandert mit. Farben als #rrggbb oder Name (${Object.keys(FARBEN).filter(k => !/[äöüß]/.test(k)).join(', ')}). update mit id und werte, remove mit id, clear. Plane genug Abstand (Raster etwa 230 px). Ansehen mit tafel_preview.`

export default {
  id: 'tafel', rang: 40, name: 'Whiteboard', plural: 'Whiteboards', zeichen: '✐', symbol: 'board', kurz: 'Ideen sammeln, skizzieren, Workshops',
  tour: ['Whiteboard für Skizzen und Workshops: Notizen, Formen, Stift, Vorlagen, Abstimmung und Timer.', 'Zeichne in CollabHub ein Whiteboard mit einer Mindmap zu unseren Projektideen.'],
  mcpKurz: 'tafel (Whiteboard zum Skizzieren und für Workshops, mit Notizen, Formen, Pfeilen, Rahmen, Tabellen und Vorlagen)',
  hilfe,
  starter: () => '',
  suchtext: room => zeilen(verdeckt(stand(room.doc))).join('\n'),
  sichern: room => JSON.stringify({ ...stand(room.doc), dateien: dateien(room.doc) }),
  laden (room, text) {
    const { dateien: d = {}, ...b } = JSON.parse(text || '{}')
    const map = room.doc.getMap('tdateien')
    for (const [k, v] of Object.entries(d)) if (!map.has(k)) map.set(k, v)
    schreibe(room.doc, { ...stand(room.doc), ...b, items: b.items || [] })
  },
  // Kopie als Vorlage: ohne Abstimmungen, Teilnahme und Kommentare
  kopieren: { inhalt (text) { const { workshop, comments, timer, ...b } = JSON.parse(text || '{}'); return JSON.stringify({ ...b, ...(workshop?.agenda ? { workshop: { agenda: workshop.agenda } } : {}) }) } },
  lesen,
  oeffentlich: c => ansicht(sichtbares(stand(c.doc)), dateien(c.doc)),
  pdfAnsicht: c => ansicht(sichtbares(stand(c.doc)), dateien(c.doc), true),
  fassung (text) { const { dateien: d, ...b } = JSON.parse(text || '{}'); return ansicht(verdeckt({ items: [], ...b }), d) },
  vorschau (c) {
    const b = sichtbares(stand(c.doc)); if (!b.items.length) return ['Leeres Whiteboard']
    // Die Kachel ist ein Bild ohne Zugriff auf andere Adressen: Bilder und lange Zeichnungen bleiben draußen
    const [t] = zeichne({ ...b, items: b.items.filter(i => i.type !== 'image').slice(-400) }, {})
    return t ? t.svg : ['Bilder']
  },
  editorCfg: ({ meta, me }) => ({ rolle: rolle(meta, me), moderation: meta.moderation === 'alle' }),
  // Im Buzz-Plugin: wer hier moderiert (web/kinds/tafel.js zeigt danach die Werkzeuge der Moderation)
  buzzCfg: ({ meta, me }) => ({ ownerId: meta.owner, isOwner: me.id === meta.owner, moderation: meta.moderation === 'alle' }),
  pruefeAenderung, uebernommen,
  pruefeErsatz: ({ room, ...r }) => pruefeErsatz({ board: stand(room.doc), ...r }),
  downloads: [['svg', 'Bild (SVG)'], ['png', 'Bild (PNG)'], ['whiteboard', 'Whiteboard-Datei']],
  dateiname: 'whiteboard',
  exporte: {
    whiteboard: ({ room }) => ({ typ: 'application/json; charset=utf-8', daten: datei(room) }),
    svg: ({ room }) => { const [t] = zeichne(sichtbares(stand(room.doc)), dateien(room.doc), { eingebettet: true }); return { typ: 'image/svg+xml', daten: t?.svg || '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>', kopf: { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" } } },
    png: async ({ room }) => { const bild = await png(sichtbares(stand(room.doc)), dateien(room.doc)); if (!bild) throw Object.assign(new Error('Das Whiteboard ist leer.'), { status: 400, titel: 'Nichts zu exportieren' }); return { typ: 'image/png', daten: bild } }
  },
  zip: 'whiteboard',
  // .excalidraw öffnet weiter das klassische Whiteboard (dort geht nichts verloren), von da aus lässt es sich hierher kopieren
  importe: [{
    endungen: ['whiteboard'], hinweis: '.whiteboard (Whiteboard-Datei)',
    lesen ({ buf, name }) {
      let d; try { d = JSON.parse(Buffer.from(buf || '').toString('utf8')) } catch { d = null }
      if (!Array.isArray(d?.items)) throw new Error('Die Whiteboard-Datei ließ sich nicht lesen.')
      const b = { version: 1, items: d.items, ...(d.tags ? { tags: d.tags } : {}), ...(d.planning ? { planning: d.planning } : {}) }
      pruefeForm(b)
      return { titel: name || 'Whiteboard', inhalt: JSON.stringify({ ...b, dateien: Object.fromEntries(Object.entries(d.dateien || {}).filter(([k, v]) => DATEI(k, v))) }) }
    }
  }],
  /** Inhalt eines Whiteboards (klassisch) für eine Kopie als neues Whiteboard */
  ausKlassisch (room) { const r = ausExcalidraw(room.board.toJSON(), room.bfiles.toJSON()); return { inhalt: JSON.stringify({ version: 1, items: r.items, dateien: r.dateien }), verloren: r.verloren } },
  anlegen: {
    felder: {
      elements: z.array(element).max(MAX_OPS).optional().describe('tafel und board: Elemente wie bei tafel_edit add, z. B. [{"type":"sticky","x":0,"y":0,"text":"Idee","ref":"a"},{"type":"arrow","start":"a","end":"b"}]'),
      vorlage: z.string().max(60).optional().describe(`tafel: mit einer Vorlage beginnen (${TEMPLATE_CATALOG.map(t => t.id).join(', ')})`)
    },
    bauen ({ elements, vorlage: v }) {
      if (!elements?.length && !v) return { inhalt: '' }
      const start = v ? vorlage(v) : { version: 1, items: [] }
      if (!start) throw new Error(`Die Vorlage „${v}“ gibt es nicht. Möglich: ${vorlagenListe().map(t => t.id).join(', ')}.`)
      const r = elements?.length ? wende(start, [{ op: 'add', elements }]) : { neu: start, refs: {}, angepasst: [], geaendert: [] }
      return {
        inhalt: JSON.stringify({ version: 1, items: r.neu.items, ...(r.neu.planning ? { planning: r.neu.planning } : {}) }),
        antwort: { refs: r.refs, ...(r.angepasst.length ? { angepasst: r.angepasst } : {}), pruefung: pruefe(r.neu, r.geaendert), kontrolle: HINSEHEN },
        ergebnis: res => mitBild(res, r.neu, {})
      }
    }
  },
  werkzeuge ({ tool, need, ok, fail, actor, principal }) {
    tool('tafel_edit', `Whiteboard: Elemente anlegen, ändern, löschen. ops nacheinander: {"op":"add","elements":[{"type":"${TYPNAMEN.join('|')}","x","y","width?","height?","text?","fontSize?","strokeColor?","backgroundColor?","shape?","cells?","url?","ref?"}]} (Pfeile mit "start"/"end" = ID oder ref verbinden Formen, dazu "lineType": straight|elbow|curved, "lineStyle": solid|dashed|dotted), {"op":"update","id","werte":{…}}, {"op":"remove","id"}, {"op":"clear"}. Formen wachsen, bis der Text passt. Alles oder nichts. Gibt die Elemente und ein Vorschaubild zurück.`, {
      id: z.string(),
      ops: z.array(z.object({ op: z.enum(['add', 'update', 'remove', 'clear']), elements: z.array(element).optional(), id: z.string().optional().describe('Element-ID oder ref bei update/remove'), werte: element.optional() })).min(1).max(MAX_OPS)
    }, async ({ id, ops }) => {
      const meta = need(id, ['tafel'])
      const room = docs.getRoom(id); const vorher = stand(room.doc)
      let r; try { r = wende(vorher, ops); pruefeAgent(vorher, r.neu, meta, principal) } catch (e) { return fail(`${e.message} Nichts wurde geändert.`) }
      if (ops.some(o => o.op === 'clear')) docs.checkpoint(room, 'Vor dem Leeren durch einen Agenten')
      docs.agentFocus(id, actor, { tafel: r.geaendert.slice(0, 50) })
      schreibe(room.doc, sharedCopy(r.neu), { actor: actor.id })
      docs.addVersion(room, [actor.id])
      const b = stand(room.doc)
      return mitBild(ok({ erledigt: r.erledigt, ...(r.angepasst.length ? { angepasst: r.angepasst } : {}), pruefung: pruefe(b, r.geaendert), kontrolle: HINSEHEN, ...(Object.keys(r.refs).length ? { refs: r.refs } : {}), ...lesen(room) }), b, dateien(room.doc))
    })
    tool('tafel_preview', 'Whiteboard als Bild ansehen (PNG) und prüfen lassen: Texte, die nicht passen, Überdeckungen, zu kurze Pfeile. Ohne Ausschnitt das ganze Whiteboard; große werden verkleinert, dann mit x, y, width, height einen Ausschnitt wählen.', {
      id: z.string(), x: z.number().optional(), y: z.number().optional(), width: z.number().positive().max(20000).optional(), height: z.number().positive().max(20000).optional()
    }, async ({ id, x, y, width, height }) => {
      need(id, ['tafel'])
      const room = docs.getRoom(id); const b = stand(room.doc)
      const ausschnitt = x != null && y != null && width && height ? { x, y, w: width, h: height } : null
      return mitBild(ok({ pruefung: pruefe(verdeckt(b)), ...(b.items.length ? {} : { hinweis: 'Das Whiteboard ist leer.' }) }), b, dateien(room.doc), ausschnitt)
    })
  }
}
