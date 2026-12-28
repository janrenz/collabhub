// Art „transkript“: Mitschrift eines Gesprächs mit Stimmen, gemeinsam zuordnen und korrigieren (shared/transkriptmodel.js).
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import { stand, leer, lesbar, wende, schreibe, stimmen, abschnitte, stimmenName, gruppen, korrekturen, uhr, alsMd, alsVtt, ausUntertiteln, MAX_TEXT } from '../../shared/transkriptmodel.js'

const hilfe = 'Transkript: Mitschrift eines Gesprächs aus Abschnitten (segment, Sekunden ab Beginn, Stimme, Text) und Stimmen (speaker) mit Namen. Menschen ordnen Stimmen zu und korrigieren Text. Ändern mit transkript_edit; Korrekturen abholen mit transkript_corrections. Aufgenommen wird hier nichts, das macht das mitschreibende Programm.'
const stimmenListe = s => stimmen(s).map(x => ({ speaker: x.id, name: x.name || null, ...(x.vorschlag ? { suggestion: x.vorschlag } : {}) }))
const inhalt = c => stand(c.doc)
const ansicht = s => ({ gruppen: gruppen(s).map(g => ({ ...g, zeit: uhr(g.t) })) })
const segment = {
  segment: z.string().max(60).optional().describe('Kennung des Abschnitts, von dir vergeben; dieselbe Kennung aktualisiert ihn'),
  speaker: z.string().max(60).optional().describe('Kennung der Stimme, z. B. "S1"'),
  text: z.string().max(MAX_TEXT).optional(),
  start: z.number().min(0).optional().describe('Sekunden ab Beginn'), end: z.number().min(0).optional()
}

export default {
  id: 'transkript', rang: 55, name: 'Transkript', plural: 'Transkripte', zeichen: '❞', symbol: 'transkript', kurz: 'Gespräche mit Stimmen mitlesen und korrigieren',
  tour: ['Mitschrift eines Gesprächs: Stimmen gemeinsam zuordnen und Fehler korrigieren, auch während es noch läuft.', 'Lies dieses Transkript in CollabHub und fass Beschlüsse und offene Aufgaben zusammen.'],
  mcpKurz: 'transkript (Mitschrift eines Gesprächs mit Stimmen und Zeiten)',
  hilfe,
  starter: () => JSON.stringify(leer()),
  suchtext: room => gruppen(stand(room.doc)).map(g => `${g.name}: ${g.texte.join(' ')}`).join('\n'),
  sichern: room => JSON.stringify(stand(room.doc)),
  laden (room, text) { schreibe(room.doc, lesbar(text)) },
  lesen (room) {
    const s = stand(room.doc); const liste = abschnitte(s)
    return { stimmen: stimmenListe(s), abschnitte: liste.map(a => ({ segment: a.id, start: a.t || 0, zeit: uhr(a.t), wer: stimmenName(s, a.s), ...(a.s ? { speaker: a.s } : {}), text: a.text })), anzahl: liste.length }
  },
  // Bewusst ohne „oeffentlich“: Eine Mitschrift enthält, wer was gesagt hat. Sie bleibt bei Angemeldeten.
  fassung: text => ansicht(lesbar(text)),
  pdfAnsicht: c => ansicht(inhalt(c)),
  vorschau (c) { const g = gruppen(inhalt(c)).slice(0, 6); return g.length ? g.map(x => `${x.name}: ${x.texte[0]}`) : ['Noch leer'] },
  downloads: [['md', 'Markdown (.md)'], ['vtt', 'Untertitel (.vtt)']],
  dateiname: 'transkript',
  exporte: {
    md: ({ room, meta }) => ({ typ: 'text/markdown; charset=utf-8', daten: alsMd(stand(room.doc), meta.title) }),
    vtt: ({ room }) => ({ typ: 'text/vtt; charset=utf-8', daten: alsVtt(stand(room.doc)) })
  },
  zip: 'vtt',
  importe: [{
    endungen: ['vtt', 'srt'], hinweis: '.vtt oder .srt (Transkript)',
    lesen ({ buf, name }) {
      const s = ausUntertiteln(Buffer.from(buf || '').toString('utf8'))
      if (!Object.keys(s.abschnitte).length) throw new Error('In der Datei wurden keine Untertitel gefunden.')
      return { titel: name || 'Transkript', inhalt: JSON.stringify(s) }
    }
  }],
  anlegen: {
    felder: {
      segments: z.array(z.object(segment)).max(2000).optional().describe('transkript: Abschnitte wie bei transkript_edit add. Weglassen, wenn die Mitschrift erst beginnt'),
      speakers: z.array(z.object({ speaker: z.string().max(60), name: z.string().max(80).optional(), suggestion: z.string().max(80).optional() })).max(100).optional().describe('transkript: Stimmen mit Namen oder Vermutung (suggestion)')
    },
    bauen ({ segments = [], speakers = [] }) {
      return { inhalt: JSON.stringify(wende(leer(), [...speakers.map(x => ({ ...x, op: 'speaker' })), ...segments.map(x => ({ ...x, op: 'add' }))]).neu) }
    }
  },
  nurLesend: ['transkript_corrections'],
  werkzeuge ({ tool, need, ok, fail, actor }) {
    tool('transkript_edit', 'Transkript fortschreiben oder ändern. ops nacheinander, alles oder nichts: {"op":"add","segment","speaker","text","start","end"} für neue Abschnitte (dieselbe segment-Kennung noch einmal aktualisiert ihn, überschreibt aber nichts, was Menschen korrigiert oder gelöscht haben), {"op":"speaker","speaker","name"} benennt eine Stimme, {"op":"speaker","speaker","suggestion"} schlägt einen Namen vor, den Menschen bestätigen (bei Unsicherheit), {"op":"update","segment","text?","speaker?"} korrigiert, {"op":"remove","segment"} löscht. Gibt Stimmen und alle Korrekturen zurück.', {
      id: z.string(),
      ops: z.array(z.object({ op: z.enum(['add', 'speaker', 'update', 'remove']), ...segment, name: z.string().max(80).optional(), suggestion: z.string().max(80).optional() })).min(1).max(500)
    }, async ({ id, ops }) => {
      need(id, ['transkript'])
      const room = docs.getRoom(id)
      let r; try { r = wende(stand(room.doc), ops) } catch (e) { return fail(`${e.message} Nichts wurde geändert.`) }
      docs.agentFocus(id, actor, { transkript: r.geaendert.slice(-20) })
      schreibe(room.doc, r.neu, { actor: actor.id })
      // Laufendes Mitschreiben erzeugt keine eigene Version je Aufruf, sonst verdrängt es die der Menschen (die alle 5 Minuten reicht)
      if (ops.some(o => o.op === 'update' || o.op === 'remove')) docs.addVersion(room, [actor.id])
      return ok({ anzahl: abschnitte(r.neu).length, ...(r.behalten.length ? { behalten: r.behalten } : {}), stimmen: stimmenListe(r.neu), korrekturen: korrekturen(r.neu) })
    })
    tool('transkript_corrections', 'Transkript: Namen der Stimmen und alle Korrekturen von Hand (geänderter Text, andere Stimme, gelöscht), ohne den ganzen Text. Für Programme, die mitschreiben.', { id: z.string() }, async ({ id }) => {
      need(id, ['transkript'])
      const s = stand(docs.getRoom(id).doc)
      return ok({ stimmen: stimmenListe(s), korrekturen: korrekturen(s) })
    })
  }
}
