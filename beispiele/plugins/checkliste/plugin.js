// Beispiel für ein eigenes Plugin: Checkliste zum gemeinsamen Abhaken.
// Inhalt im Yjs-Dokument: Map „checkliste“ mit Punkt-ID -> { text, fertig, pos }.
// Der Server übergibt alles Nötige (hub: api, z, Y, basis); aus dem CollabHub-Kern wird nichts importiert.
const punkte = doc => Object.entries(doc.getMap('checkliste').toJSON()).map(([id, p]) => ({ id, ...p })).sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1))
const alsMd = liste => liste.map(p => `- [${p.fertig ? 'x' : ' '}] ${p.text}`).join('\n')
const neueId = () => Math.random().toString(36).slice(2, 10)
const zeile = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 500)
const ausTexten = texte => JSON.stringify(texte.map(zeile).filter(Boolean).slice(0, 500).map((text, pos) => ({ id: neueId(), text, fertig: false, pos })))

export default ({ z }) => ({
  api: 1,
  id: 'checkliste',
  version: '1.0.0',
  name: 'Checkliste',
  plural: 'Checklisten',
  symbol: 'task',
  zeichen: '☑',
  kurz: 'Punkte gemeinsam abhaken',

  // Agenten: Beschreibung der Art, sie steht bei create und read
  mcpKurz: 'checkliste (Punkte zum Abhaken)',
  hilfe: 'Checkliste: Punkte zum Abhaken. Ändern mit checkliste_edit.',

  // Versionen, Kopieren, Wiederherstellen: Inhalt als Zeichenkette und zurück
  sichern: room => JSON.stringify(punkte(room.doc)),
  laden (room, data) {
    const map = room.doc.getMap('checkliste')
    for (const k of [...map.keys()]) map.delete(k)
    for (const { id, text, fertig, pos } of JSON.parse(data || '[]')) map.set(id, { text, fertig: !!fertig, pos })
  },
  suchtext: room => alsMd(punkte(room.doc)),
  lesen: room => ({ punkte: punkte(room.doc).map(({ id, text, fertig }) => ({ id, text, fertig })) }),
  vorschau: inhalt => [alsMd(punkte(inhalt.doc).slice(0, 8))],

  // Öffentlicher Link und frühere Fassungen: Daten für lesen() in web/view.js
  oeffentlich: inhalt => ({ punkte: punkte(inhalt.doc) }),
  fassung: text => ({ punkte: JSON.parse(text || '[]') }),

  downloads: [['md', 'Markdown (.md)']],
  exporte: { md: ({ room }) => ({ typ: 'text/markdown; charset=utf-8', daten: alsMd(punkte(room.doc)) + '\n' }) },
  zip: 'md',
  importe: [{ endungen: ['checkliste'], lesen: ({ buf, name }) => ({ titel: name, inhalt: ausTexten(buf.toString('utf8').split('\n')) }) }],

  anlegen: {
    felder: { punkte: z.array(z.string()).max(500).optional().describe('checkliste: Punkte in Reihenfolge') },
    bauen: ({ punkte = [] }) => ({ inhalt: ausTexten(punkte) })
  },
  werkzeuge ({ tool, raum, aendern, ok }) {
    tool('checkliste_edit', 'Checkliste ändern: Punkte hinzufügen, abhaken, wieder öffnen oder entfernen (IDs aus read).', {
      id: z.string(),
      hinzufuegen: z.array(z.string()).max(100).optional(),
      abhaken: z.array(z.string()).optional(),
      oeffnen: z.array(z.string()).optional(),
      entfernen: z.array(z.string()).optional()
    }, async ({ id, hinzufuegen = [], abhaken = [], oeffnen = [], entfernen = [] }) => {
      const room = raum(id, ['checkliste']) // prüft Zugriff und Art
      const map = room.doc.getMap('checkliste')
      for (const p of [...abhaken, ...oeffnen, ...entfernen]) if (!map.has(p)) throw new Error(`Punkt ${p} gibt es nicht.`)
      aendern(room, () => {
        let pos = Math.max(-1, ...punkte(room.doc).map(p => p.pos))
        for (const t of hinzufuegen.map(zeile).filter(Boolean)) map.set(neueId(), { text: t, fertig: false, pos: ++pos })
        for (const p of abhaken) map.set(p, { ...map.get(p), fertig: true })
        for (const p of oeffnen) map.set(p, { ...map.get(p), fertig: false })
        for (const p of entfernen) map.delete(p)
      })
      return ok({ punkte: punkte(room.doc) })
    })
  }
})
