// „Agent fragen“: ein Satz zum Kopieren, mit dem jeder Agent (Buzz, Claude, ChatGPT, Codex …)
// sofort weiß, um welches Artefakt es geht und wie er es liest und ändert.
// Rein, ohne DOM: im Browser (web/core.js) und in Tests nutzbar.

const LABELS = { text: 'Text', sheet: 'Tabelle', slides: 'Folien', app: 'App', db: 'Datenbank', einheit: 'Lerneinheit', board: 'Whiteboard', presenton: 'Präsentation', transkript: 'Transkript' }
const QUOTE_MAX = 400
const clean = s => String(s ?? '').replace(/\r\n?/g, '\n').trim()

// o: { base, docId, kind, title, task?, quote?, comment? } (comment: Auftrag stammt aus einem Kommentar)
// Ohne Auftrag nur der Bezug: Die Person schreibt ihren Auftrag beim Agenten selbst dazu (ein Klick, kein Formular).
export function agentPrompt (o) {
  const base = clean(o.base).replace(/\/+$/, '')
  const id = clean(o.docId)
  const label = LABELS[o.kind] || LABELS.text
  const task = clean(o.task)
  let quote = clean(o.quote).replace(/\s+/g, ' ')
  if (quote.length > QUOTE_MAX) quote = quote.slice(0, QUOTE_MAX - 1) + '…'
  return [
    ...(task ? [task, ''] : []),
    `Artefakt in CollabHub: „${clean(o.title) || 'Ohne Titel'}“ (${label})`,
    `${base}/d/${id}`,
    ...(quote ? [`Es geht um diese Stelle: „${quote}“`] : []),
    `Lies es mit dem CollabHub-Werkzeug read (id ${id}) und ändere es direkt dort, ich sehe deine Änderungen live.${o.comment ? ' Der Auftrag steht dort als Kommentar: Antworte bitte auch mit dem Werkzeug comment.' : ''} Noch nicht verbunden? Anleitung: ${base}/einrichten.md`
  ].join('\n')
}
