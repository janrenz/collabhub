// Markdown → HTML für Texte: marked (GFM) plus Fußnoten. Läuft im Browser (Vorschau, öffentlicher Link, Druck)
// und auf dem Server (Word-Export liest dieselben Tokens). Das HTML muss immer noch durch clean() (web/purify.js).
import { Marked } from 'marked'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// Fußnoten: „Text[^1]“ und am Zeilenanfang „[^1]: Erklärung“, weitere Zeilen eingerückt
const DEF = /^ {0,3}\[\^([^\]\s]{1,80})\]:[ \t]*([^\n]*(?:\n(?:[ \t]*\n)?(?: {2,}|\t)[^\n]+)*)(?:\n|$)/
const REF = /^\[\^([^\]\s]{1,80})\]/
let stand = null // Fußnoten des Textes, der gerade gezeichnet wird (marked arbeitet synchron)

const fussnoteText = {
  name: 'fussnoteText', level: 'block', childTokens: ['tokens'],
  start: src => src.match(/\n {0,3}\[\^[^\]\s]{1,80}\]:/)?.index,
  tokenizer (src) {
    const m = DEF.exec(src)
    if (m) return { type: 'fussnoteText', raw: m[0], id: m[1], tokens: this.lexer.blockTokens(m[2].replace(/\n(?: {1,4}|\t)/g, '\n'), []) }
  },
  renderer: () => ''
}
const fussnote = {
  name: 'fussnote', level: 'inline',
  start: src => src.indexOf('[^'),
  tokenizer (src) { const m = REF.exec(src); if (m) return { type: 'fussnote', raw: m[0], id: m[1] } },
  renderer (t) {
    // ohne Erklärung bleibt stehen, was da steht
    if (!stand?.texte.has(t.id)) return esc(t.raw)
    let n = stand.folge.indexOf(t.id) + 1
    if (!n) n = stand.folge.push(t.id)
    const mal = (stand.mal.get(n) || 0) + 1
    stand.mal.set(n, mal)
    return `<sup class="fn-ref"><a href="#fn-${n}" id="fnref-${n}${mal > 1 ? `-${mal}` : ''}" aria-label="Fußnote ${n}">${n}</a></sup>`
  }
}

export const marked = new Marked({ gfm: true })
marked.use({
  extensions: [fussnoteText, fussnote],
  renderer: { checkbox: ({ checked }) => `<input type="checkbox" class="md-task" disabled${checked ? ' checked' : ''}> ` }
})

export const tokensOf = md => marked.lexer(String(md ?? ''))
// Erklärungen der Fußnoten nach Kennung (die erste gilt)
export function fussnotenOf (tokens) {
  const out = new Map()
  marked.walkTokens(tokens, t => { if (t.type === 'fussnoteText' && !out.has(t.id)) out.set(t.id, t.tokens) })
  return out
}

export function mdToHtml (md) {
  const tokens = tokensOf(md)
  const vorher = stand
  stand = { texte: fussnotenOf(tokens), folge: [], mal: new Map() }
  try {
    const html = marked.parser(tokens)
    if (!stand.folge.length) return html
    let liste = ''
    // Erklärungen können selbst Fußnoten enthalten, die Folge wächst dann noch
    for (let i = 0; i < stand.folge.length; i++) {
      const text = marked.parser(stand.texte.get(stand.folge[i])).trim()
      const zurueck = ` <a href="#fnref-${i + 1}" class="fn-back" aria-label="Zurück zu Fußnote ${i + 1}">↩</a>`
      liste += `<li id="fn-${i + 1}">${/<\/p>$/.test(text) ? text.replace(/<\/p>$/, `${zurueck}</p>`) : text + zurueck}</li>`
    }
    return `${html}<section class="fussnoten" aria-label="Fußnoten"><hr><ol>${liste}</ol></section>`
  } finally { stand = vorher }
}
