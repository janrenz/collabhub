// Markdown → HTML für Texte: marked (GFM) plus Fußnoten, Formeln, Hinweise und Inhaltsverzeichnis. Läuft im Browser (Vorschau, öffentlicher Link, Druck)
// und auf dem Server (Word-Export liest dieselben Tokens). Formeln und Diagramme zeichnet im Browser web/mdextras.js. Das HTML muss immer noch durch clean() (web/purify.js).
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

// Formeln: $…$ in der Zeile, $$…$$ als Block. Wie bei Pandoc: innen kein Leerzeichen am Rand und danach keine Ziffer,
// damit „5 $ und 6 $“ oder „$5 und $6“ Geld bleiben.
const FORMEL = /^\$(?!\s|\$)((?:\\[^\n]|[^\\$\n]){1,2000}?)(?<![\s\\])\$(?!\d)/
const FORMEL2 = /^\$\$(?!\$)((?:\\[^\n]|[^\\$\n]){1,2000}?)\$\$/
const formelBlock = {
  name: 'formelBlock', level: 'block',
  start: src => src.match(/\n {0,3}\$\$/)?.index,
  tokenizer (src) { const m = /^ {0,3}\$\$[ \t]*\n?((?:(?!\$\$)[^\n]*\n?){1,200}?)\$\$[ \t]*(?:\n+|$)/.exec(src); if (m && m[1].trim()) return { type: 'formelBlock', raw: m[0], text: m[1].trim() } },
  renderer: t => `<p class="md-formel md-block"><code>${esc(t.text)}</code></p>\n`
}
const formel = {
  name: 'formel', level: 'inline',
  start: src => src.indexOf('$'),
  tokenizer (src) { const m = FORMEL2.exec(src) || FORMEL.exec(src); if (m) return { type: 'formel', raw: m[0], text: m[1].trim() } },
  renderer: t => `<span class="md-formel"><code>${esc(t.text)}</code></span>`
}

// Hinweise wie auf GitHub: „> [!TIP]“, auch mit deutschem Wort und eigener Überschrift
export const HINWEISE = { hinweis: 'Hinweis', tipp: 'Tipp', wichtig: 'Wichtig', achtung: 'Achtung', vorsicht: 'Vorsicht' }
const HART = { note: 'hinweis', info: 'hinweis', tip: 'tipp', important: 'wichtig', warning: 'achtung', warnung: 'achtung', caution: 'vorsicht' }
export const hinweisArt = w => { const k = String(w).toLowerCase(); return Object.hasOwn(HINWEISE, k) ? k : Object.hasOwn(HART, k) ? HART[k] : '' }
const hinweis = {
  name: 'hinweis', level: 'block', childTokens: ['tokens'],
  start: src => src.match(/\n {0,3}> ?\[!/)?.index,
  tokenizer (src) {
    const m = /^ {0,3}> ?\[!([A-Za-z]{2,12})\][ \t]*([^\n]*)((?:\n {0,3}>[^\n]*)*)(?:\n+|$)/.exec(src)
    const art = m && hinweisArt(m[1])
    if (art) return { type: 'hinweis', raw: m[0], art, titel: m[2].trim() || HINWEISE[art], tokens: this.lexer.blockTokens(m[3].replace(/\n {0,3}> ?/g, '\n').replace(/^\n/, ''), []) }
  },
  renderer (t) { return `<div class="md-hinweis md-h-${t.art}" role="note"><p class="md-hinweis-t">${esc(t.titel)}</p>${this.parser.parse(t.tokens)}</div>\n` }
}

// Inhaltsverzeichnis: „[TOC]“ allein in einer Zeile, Überschriften bis Ebene 3
const inhalt = {
  name: 'inhalt', level: 'block',
  start: src => src.match(/\n {0,3}\[(?:TOC|\[_TOC_\])\]/i)?.index,
  tokenizer (src) { const m = /^ {0,3}\[(?:TOC|\[_TOC_\])\][ \t]*(?:\n+|$)/i.exec(src); if (m) return { type: 'inhalt', raw: m[0] } },
  renderer () {
    const l = stand?.kapitel.filter(k => k.depth <= 3) || []
    if (!l.length) return '<nav class="md-inhalt" aria-label="Inhalt"><p>Hier steht das Inhaltsverzeichnis, sobald der Text Überschriften hat.</p></nav>\n'
    const min = Math.min(...l.map(k => k.depth))
    return `<nav class="md-inhalt" aria-label="Inhalt"><p class="md-inhalt-t">Inhalt</p><ul>${l.map(k => `<li class="md-e${k.depth - min}"><a href="#${k.id}">${esc(k.text)}</a></li>`).join('')}</ul></nav>\n`
  }
}
export const nurText = tokens => (tokens || []).map(t => t.type === 'br' ? ' ' : t.type === 'html' || t.type === 'fussnote' ? '' : t.tokens ? nurText(t.tokens) : t.text ?? t.raw ?? '').join('').replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]))
// Überschriften mit Sprungziel (nur die oberste Ebene des Textes, nicht in Zitaten oder Listen)
export function kapitelOf (tokens) {
  const mal = new Map()
  return tokens.filter(t => t.type === 'heading').map(t => {
    const text = nurText(t.tokens).trim() || 'Ohne Titel'
    const slug = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'abschnitt'
    const n = (mal.get(slug) || 0) + 1; mal.set(slug, n)
    return { token: t, depth: t.depth, text, id: `k-${slug}${n > 1 ? `-${n}` : ''}` }
  })
}

export const marked = new Marked({ gfm: true })
marked.use({
  extensions: [fussnoteText, fussnote, formelBlock, formel, hinweis, inhalt],
  renderer: {
    heading (t) { const id = stand?.ids.get(t); return `<h${t.depth}${id ? ` id="${id}"` : ''}>${this.parser.parseInline(t.tokens)}</h${t.depth}>\n` }, checkbox: ({ checked }) => `<input type="checkbox" class="md-task" disabled${checked ? ' checked' : ''}> ` }
})

// Bildgröße steht hinter der Adresse: „bild.png#klein“, „#mittel“, sonst volle Breite. Andere Programme übergehen das.
export const bildGroesse = src => /#(klein|mittel)$/.exec(String(src || ''))?.[1] || ''
marked.use({ renderer: { image (t) { const g = bildGroesse(t.href); return g ? `<img src="${esc(t.href)}" alt="${esc(t.text)}" class="bild-${g}"${t.title ? ` title="${esc(t.title)}"` : ''}>` : false } } })
export const inlineHtml = md => marked.parseInline(String(md ?? ''))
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
  stand = { texte: fussnotenOf(tokens), folge: [], mal: new Map(), kapitel: kapitelOf(tokens), ids: new Map() }
  for (const k of stand.kapitel) stand.ids.set(k.token, k.id)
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
