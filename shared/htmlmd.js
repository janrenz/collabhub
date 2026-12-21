// HTML aus dem Text-Editor auf der Folie (contenteditable) zurück in Markdown.
// Arbeitet auf DOM-Knoten (nodeType, nodeName, childNodes, textContent, getAttribute, style), damit es im
// Browser und mit einfachen Objekten im Test läuft. Unterstützt: Absätze, Zeilenumbrüche, fett, kursiv,
// unterstrichen (<u>), durchgestrichen, Code, Links, Aufzählungen und Nummerierungen (verschachtelt), Zitate.

const BLOCK = new Set(['P', 'DIV', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'TABLE', 'SECTION', 'ARTICLE'])

// Zeichen, die Markdown sonst als Formatierung läse
export function escInline (s) {
  return String(s)
    .replace(/\\/g, '\\\\')
    .replace(/([*_`[\]<~|])/g, '\\$1') // | auch, damit Tabellenzellen heil bleiben
}
// Zeilenanfänge, die sonst Liste, Überschrift oder Zitat würden
const escLineStart = s => s
  .replace(/^(\s*)([#>+-])(\s|$)/, '$1\\$2$3')
  .replace(/^(\s*)(\d+)([.)])(\s|$)/, '$1$2\\$3$4')

const styleOf = n => (n.getAttribute && n.getAttribute('style')) || ''
const isBold = n => /^(B|STRONG)$/.test(n.nodeName) || /font-weight:\s*(bold|[6-9]00)/i.test(styleOf(n))
const isItalic = n => /^(I|EM)$/.test(n.nodeName) || /font-style:\s*italic/i.test(styleOf(n))
const isUnder = n => n.nodeName === 'U' || /text-decoration[^;]*underline/i.test(styleOf(n))
const isStrike = n => /^(S|DEL|STRIKE)$/.test(n.nodeName) || /text-decoration[^;]*line-through/i.test(styleOf(n))

// Inline-Inhalt eines Knotens als Markdown (ohne Blockstruktur)
export function inlineMd (node) {
  let out = ''
  for (const c of node.childNodes || []) {
    if (c.nodeType === 3) { out += escInline(String(c.textContent || '').replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ')); continue }
    if (c.nodeType !== 1) continue
    const n = c.nodeName
    if (n === 'BR') { out += '\n'; continue }
    if (BLOCK.has(n)) { out += ' ' + inlineMd(c) + ' '; continue }
    if (n === 'CODE') { const t = String(c.textContent || ''); out += t ? '`' + t.replace(/`/g, '') + '`' : ''; continue }
    let inner = inlineMd(c)
    if (n === 'A') {
      const href = String(c.getAttribute?.('href') || '')
      out += /^(https?:|mailto:)/i.test(href) && inner.trim() ? `[${inner}](${href.replace(/[()\s]/g, encodeURIComponent)})` : inner
      continue
    }
    // Formatierung nur um Text herum, Leerzeichen außen lassen (sonst liest Markdown es nicht)
    const wrap = (s, a, b = a) => { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s); return m[2] ? `${m[1]}${a}${m[2]}${b}${m[3]}` : s }
    if (isStrike(c)) inner = wrap(inner, '~~')
    if (isUnder(c)) inner = wrap(inner, '<u>', '</u>')
    if (isItalic(c)) inner = wrap(inner, '*')
    if (isBold(c)) inner = wrap(inner, '**')
    out += inner
  }
  return out
}

// Block-Inhalt: Liste von Zeilen
function blocks (node, out, depth) {
  let para = null // laufender Absatz aus losem Inline-Inhalt
  const flush = () => { if (para) { const t = inlineMd(para).trim(); if (t) out.push({ t: 'p', text: t }); para = null } }
  for (const c of node.childNodes || []) {
    const n = c.nodeType === 1 ? c.nodeName : ''
    if (c.nodeType === 3 || (c.nodeType === 1 && !BLOCK.has(n))) {
      if (n === 'BR' && !para) { out.push({ t: 'gap' }); continue }
      para = para || { childNodes: [] }
      para.childNodes.push(c)
      continue
    }
    if (c.nodeType !== 1) continue
    flush()
    // zwei Listen hintereinander bleiben getrennt (Leerzeile)
    if (n === 'UL' || n === 'OL') { if (out[out.length - 1]?.t === 'li') out.push({ t: 'gap' }); list(c, out, depth, n === 'OL'); continue }
    if (n === 'BLOCKQUOTE') { const inner = []; blocks(c, inner, 0); for (const b of inner) if (b.t === 'p') out.push({ t: 'quote', text: b.text }); continue }
    if (/^H[1-6]$/.test(n)) { const t = inlineMd(c).trim(); if (t) out.push({ t: 'p', text: `**${t}**` }); continue }
    // P, DIV, …: enthält es Blöcke, dann rekursiv, sonst ein Absatz
    if ([...(c.childNodes || [])].some(x => x.nodeType === 1 && BLOCK.has(x.nodeName))) blocks(c, out, depth)
    else { const t = inlineMd(c).trim(); out.push(t ? { t: 'p', text: t } : { t: 'gap' }) }
  }
  flush()
}

function list (node, out, depth, ordered) {
  let i = 0
  for (const li of node.childNodes || []) {
    if (li.nodeType !== 1) continue
    if (li.nodeName === 'UL' || li.nodeName === 'OL') { list(li, out, depth + 1, li.nodeName === 'OL'); continue }
    if (li.nodeName !== 'LI') continue
    i++
    const own = { childNodes: [] }; const nested = []
    for (const c of li.childNodes || []) {
      if (c.nodeType === 1 && (c.nodeName === 'UL' || c.nodeName === 'OL')) nested.push(c)
      else own.childNodes.push(c)
    }
    out.push({ t: 'li', depth, ordered, n: i, text: inlineMd(own).replace(/\n+/g, ' ').trim() })
    for (const c of nested) list(c, out, depth + 1, c.nodeName === 'OL')
  }
}

// Ganzer Editor-Inhalt → Markdown
export function htmlToMd (root) {
  const out = []
  blocks(root, out, 0)
  const lines = []
  let prev = null
  for (const b of out) {
    if (b.t === 'gap') { prev = null; continue }
    const isLi = b.t === 'li'
    // Leerzeile zwischen Absätzen, nicht zwischen Listenpunkten oder Zitatzeilen
    if (lines.length && !(isLi && prev === 'li') && !(b.t === 'quote' && prev === 'quote')) lines.push('')
    if (isLi) lines.push(`${'  '.repeat(b.depth)}${b.ordered ? `${b.n}.` : '-'} ${b.text}`)
    else if (b.t === 'quote') lines.push(b.text.split('\n').map(l => `> ${escLineStart(l)}`).join('\n'))
    else lines.push(b.text.split('\n').map((l, j, a) => escLineStart(l) + (j < a.length - 1 ? '\\' : '')).join('\n'))
    prev = b.t
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
