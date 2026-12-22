// Markdown formatieren für die Leiste im Text-Editor.
// Reine Funktionen: (text, from, to) → eine Ersetzung { from, to, insert, anchor, head }.
// So lassen sie sich ohne Browser testen und als eine CodeMirror-Transaktion anwenden.

const INLINE = { bold: '**', italic: '*', strike: '~~', code: '`' }

// Fett, kursiv, durchgestrichen, Code: umschließen oder (wenn schon umschlossen) wieder entfernen
export function toggleInline (text, from, to, kind) {
  const m = INLINE[kind]
  if (!m) return null
  const sel = text.slice(from, to)
  const n = m.length
  // Auswahl enthält die Zeichen selbst: **wort**
  if (sel.length >= 2 * n && sel.startsWith(m) && sel.endsWith(m) && !(kind === 'italic' && sel.startsWith('**') && !sel.startsWith('***'))) {
    const inner = sel.slice(n, sel.length - n)
    return { from, to, insert: inner, anchor: from, head: from + inner.length }
  }
  // Zeichen stehen direkt um die Auswahl: **|wort|**
  const before = text.slice(from - n, from); const after = text.slice(to, to + n)
  const doubled = kind === 'italic' && text.slice(from - 2, from) === '**' && text.slice(to, to + 2) === '**' && text.slice(from - 3, from) !== '***'
  if (from >= n && before === m && after === m && !doubled) {
    return { from: from - n, to: to + n, insert: sel, anchor: from - n, head: to - n }
  }
  if (from === to) {
    const word = wordAt(text, from)
    if (word) return toggleInline(text, word.from, word.to, kind)
    return { from, to, insert: m + m, anchor: from + n, head: from + n }
  }
  // Leerzeichen am Rand der Auswahl bleiben außerhalb, sonst wirkt Markdown nicht
  const lead = /^\s*/.exec(sel)[0].length; const trail = /\s*$/.exec(sel)[0].length
  const core = sel.slice(lead, sel.length - trail)
  const insert = sel.slice(0, lead) + m + core + m + sel.slice(sel.length - trail)
  return { from, to, insert, anchor: from + lead + n, head: from + lead + n + core.length }
}

function wordAt (text, pos) {
  let a = pos; let b = pos
  while (a > 0 && /[\p{L}\p{N}_-]/u.test(text[a - 1])) a--
  while (b < text.length && /[\p{L}\p{N}_-]/u.test(text[b])) b++
  return a < b ? { from: a, to: b } : null
}

// Ganze Zeilen der Auswahl
function lines (text, from, to) {
  const start = text.lastIndexOf('\n', from - 1) + 1
  let end = text.indexOf('\n', to > from && text[to - 1] === '\n' ? to - 1 : to)
  if (end < 0) end = text.length
  return { start, end, list: text.slice(start, end).split('\n') }
}

const PREFIX = {
  bullet: /^(\s*)[-*+]\s+(?!\[[ xX]\]\s)/,
  number: /^(\s*)\d+[.)]\s+/,
  task: /^(\s*)[-*+]\s+\[[ xX]\]\s+/,
  quote: /^(\s*)>\s?/
}
const ANY_LIST = /^(\s*)(?:[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+|>\s?)/

// Absatz oder Überschrift 1–3 (level 0 = normaler Absatz)
export function setHeading (text, from, to, level) {
  const { start, end, list } = lines(text, from, to)
  const out = list.map(l => {
    const body = l.replace(/^\s{0,3}#{1,6}\s+/, '')
    return level > 0 && body.trim() ? `${'#'.repeat(level)} ${body}` : body
  })
  return block(text, start, end, list, out, from, to)
}

// Aufzählung, nummerierte Liste, Checkliste, Zitat: an- oder ausschalten
export function toggleLines (text, from, to, kind) {
  const re = PREFIX[kind]
  if (!re) return null
  const { start, end, list } = lines(text, from, to)
  const filled = list.filter(l => l.trim())
  const on = filled.length > 0 && filled.every(l => re.test(l))
  let n = 0
  const out = list.map(l => {
    if (on) return l.replace(re, '$1')
    if (!l.trim() && list.length > 1) return l
    const [, ind, rest] = /^(\s*)(.*)$/.exec(l.replace(ANY_LIST, '$1'))
    const mark = kind === 'bullet' ? '- ' : kind === 'number' ? `${++n}. ` : kind === 'task' ? '- [ ] ' : '> '
    return ind + mark + rest
  })
  return block(text, start, end, list, out, from, to)
}

function block (text, start, end, before, after, from, to) {
  const insert = after.join('\n')
  // eine Zeile ohne Auswahl: Cursor bleibt an derselben Stelle im Text, also um die Längenänderung verschieben
  if (from === to && before.length === 1) {
    const fromEnd = before[0].length - (from - start)
    const p = Math.min(Math.max(start + after[0].length - fromEnd, start), start + insert.length)
    return { from: start, to: end, insert, anchor: p, head: p }
  }
  return { from: start, to: end, insert, anchor: start, head: start + insert.length }
}

// Link: Auswahl wird zum Linktext, die Adresse ist danach markiert
export function insertLink (text, from, to) {
  const sel = text.slice(from, to)
  if (/^https?:\/\/\S+$/.test(sel)) {
    const insert = `[Linktext](${sel})`
    return { from, to, insert, anchor: from + 1, head: from + 9 }
  }
  const label = sel || 'Linktext'
  const insert = `[${label}](https://)`
  const urlAt = from + label.length + 3
  return sel ? { from, to, insert, anchor: urlAt, head: urlAt + 8 } : { from, to, insert, anchor: from + 1, head: from + 1 + label.length }
}

// Code: in einer Zeile `…`, über mehrere Zeilen ein Codeblock
export function toggleCode (text, from, to) {
  const sel = text.slice(from, to)
  if (!sel.includes('\n')) return toggleInline(text, from, to, 'code')
  const { start, end, list } = lines(text, from, to)
  if (list[0].startsWith('```') && list[list.length - 1].startsWith('```') && list.length >= 2) {
    const insert = list.slice(1, -1).join('\n')
    return { from: start, to: end, insert, anchor: start, head: start + insert.length }
  }
  const insert = ['```', ...list, '```'].join('\n')
  return { from: start, to: end, insert, anchor: start, head: start + insert.length }
}

// Tabelle, Trennlinie: als eigener Block mit Leerzeilen davor und danach
const TABLE = '| Spalte 1 | Spalte 2 | Spalte 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |'
const DIAGRAMM = 'flowchart LR\n  A[Start] --> B[Mitte]\n  B --> C[Ziel]'
// [Vorlage, Stelle für den Cursor, Länge der Auswahl]
const BLOCK = {
  table: [TABLE, 2, 8],
  hr: ['---'],
  formel: ['$$\na^2 + b^2 = c^2\n$$', 3, 15],
  diagramm: ['```mermaid\n' + DIAGRAMM + '\n```', 11, DIAGRAMM.length],
  hinweis: ['> [!NOTE]\n> Text des Hinweises', 12, 18],
  codeblock: ['```\n\n```', 4],
  inhalt: ['[TOC]']
}
// Fußnote: Verweis an der Schreibmarke, die Erklärung ans Ende des Textes
export function insertFootnote (text, from, to) {
  let n = 1
  while (text.includes(`[^${n}]`)) n++
  const ref = `[^${n}]`; const ende = text.trimEnd().length
  const vor = /\n {0,3}\[\^[^\]\s]+\]:[^\n]*$/.test('\n' + text.slice(0, ende)) ? '\n' : '\n\n'
  const erkl = 'Erklärung'
  const at = Math.max(ende, to)
  const a = at + ref.length + vor.length + ref.length + 2
  return { changes: [{ from: to, insert: ref }, { from: at, to: text.length, insert: `${vor}${ref}: ${erkl}\n` }], anchor: a, head: a + erkl.length }
}
export function insertBlock (text, from, to, kind) {
  const snippet = BLOCK[kind]?.[0] ?? null
  if (snippet === null) return null
  const lineEnd = (() => { const i = text.indexOf('\n', to); return i < 0 ? text.length : i })()
  const lineStart = text.lastIndexOf('\n', from - 1) + 1
  const emptyLine = !text.slice(lineStart, lineEnd).trim()
  const at = emptyLine ? lineStart : lineEnd
  const pre = at === 0 ? '' : emptyLine ? (text[at - 2] === '\n' || at < 2 ? '' : '\n') : '\n\n'
  const rest = text.slice(emptyLine ? lineEnd : at)
  const post = rest.startsWith('\n\n') ? '' : rest.startsWith('\n') ? '\n' : '\n\n'
  const insert = pre + snippet + post
  const to2 = emptyLine ? lineEnd : at
  // Auswahl: die Stelle, die man als Erstes ausfüllt (erste Zelle, Hinweistext …), sonst hinter dem Block
  const [, von, lang = 0] = BLOCK[kind]
  const cursor = von === undefined ? at + insert.length : at + pre.length + von
  const sel = { anchor: cursor, head: cursor + lang }
  return { from: at, to: to2, insert, ...sel }
}

// Welche Überschrift hat die Zeile am Cursor? (für die Auswahlliste in der Leiste)
export function headingAt (text, pos) {
  const start = text.lastIndexOf('\n', pos - 1) + 1
  const m = /^\s{0,3}(#{1,6})\s/.exec(text.slice(start, start + 10))
  return m ? Math.min(m[1].length, 3) : 0
}
