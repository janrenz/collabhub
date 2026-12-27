import de from './deutsch.json' with { type: 'json' }
// Deutsche Texte des Whiteboards. Was fehlt, erscheint auf Englisch und steht in globalThis.tafelFehlt (für die Pflege).
const fertig = new Set(Object.values(de)) // manches wird zweimal übersetzt
export function deutsch (text, context) {
  const v = (context && de[`${context}|${text}`]) || de[text]
  if (v) return v
  if (fertig.has(text)) return text
  let m
  if ((m = text.match(/^(.+) \((\w|Ctrl\/Cmd .+)\)$/)) && de[m[1]]) return `${de[m[1]]} (${m[2].replace('Ctrl/Cmd', 'Strg/⌘').replace('Shift', 'Umschalt')})`
  if ((m = text.match(/^(\d+) selected$/))) return `${m[1]} ausgewählt`
  if ((m = text.match(/^(\d+) (guides|results|discussions)$/))) return `${m[1]} ${{ guides: 'Anleitungen', results: 'Ergebnisse', discussions: 'Diskussionen' }[m[2]]}`
  if (/[A-Za-z]{3}/.test(text)) (globalThis.tafelFehlt ||= new Set()).add(text)
  return text
}
