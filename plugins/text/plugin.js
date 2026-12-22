// Art „text“: Markdown. Immer an, weil Unbekanntes und Importe darauf zurückfallen.
import { z } from 'zod'
import { headings } from '../../server/mdteile.js'
import { toDocx } from '../../server/textdocx.js'
import { textThumb } from '../../server/thumbs.js'

const mdDatei = room => room.text.toString()

export default {
  id: 'text', rang: 10, name: 'Text', plural: 'Texte', zeichen: '¶', symbol: 'file', kurz: 'Briefe, Notizen, Konzepte',
  fest: true, textInhalt: 'markdown', leerOhneTitel: true,
  tour: ['Protokolle, Konzepte, Briefe: alles, was man liest. Mit Kommentaren und Versionen.', 'Schreib in CollabHub einen Text mit dem Protokoll unserer Sitzung von heute.'],
  mcpKurz: 'text (Markdown)',
  hilfe: 'Markdown (GFM) mit Fußnoten [^1], Formeln in LaTeX ($x^2$ im Satz, $$…$$ als Block), Diagrammen als Mermaid-Codeblock, Hinweisen (> [!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION]), Bildgrößen (![Beschreibung](adresse#klein) oder #mittel) und Inhaltsverzeichnis ([TOC] allein in einer Zeile). Ändern mit replace_section, edit, insert oder write; nur vorschlagen mit suggest.',
  starter: t => `# ${t}\n\n`,
  lesen (room) {
    const md = mdDatei(room)
    return { gliederung: headings(md).map(h => `${'#'.repeat(h.level)} ${h.text}`), markdown: md }
  },
  oeffentlich: c => ({ md: c.text }),
  fassung: text => ({ md: text }),
  vorschau: c => textThumb(c.text),
  downloads: [['druck', 'PDF (Drucken)'], ['docx', 'Word (.docx)'], ['md', 'Markdown (.md)']],
  dateiname: 'text',
  exporte: {
    md: ({ room }) => ({ typ: 'text/markdown; charset=utf-8', daten: mdDatei(room) }),
    async docx ({ room, meta }) {
      try { return { typ: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', daten: await toDocx(mdDatei(room), meta.title) } } catch (e) { console.error('Word-Export', e); throw Object.assign(new Error('Der Text ließ sich nicht in Word umwandeln.'), { status: 500, titel: 'Export nicht möglich' }) }
    }
  },
  zip: 'md',
  importe: [{ endungen: ['md'], hinweis: '.md', lesen: ({ buf, name }) => ({ titel: name || 'Import', inhalt: textDatei(buf) }) }],
  anlegen: {
    felder: { markdown: z.string().optional().describe('text: Anfangsinhalt; skill: SKILL.md mit YAML-Kopf (name, description)') },
    bauen: ({ title, markdown }) => ({ inhalt: markdown || `# ${title}\n\n` })
  }
}

// Textdatei aus einem Import: nicht leer, höchstens 2 MB (auch für die Art „app“)
export function textDatei (buf) {
  const src = Buffer.from(buf || '').toString('utf8')
  if (!src.trim()) throw new Error('Die Datei ist leer.')
  if (src.length > 2e6) throw new Error('Die Datei ist zu groß (höchstens 2 MB).')
  return src
}
