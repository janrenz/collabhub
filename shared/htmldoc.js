// Kopierter formatierter Text (Word, Google Docs, Webseiten, Excel) → Markdown für den Text-Editor.
// Arbeitet auf einem inerten Dokument (DOMParser) oder auf einfachen Objekten im Test. Baut auf htmlmd.js auf,
// behält aber Überschriften, Tabellen, Codeblöcke und Bilder mit https-Adresse.
import { escInline } from './htmlmd.js'

const kids = n => [...(n.childNodes || [])]
const attr = (n, a) => String(n.getAttribute?.(a) || '')
const style = n => attr(n, 'style')
const name = n => n.nodeType === 1 ? n.nodeName.toUpperCase() : ''
const SKIP = new Set(['STYLE', 'SCRIPT', 'META', 'LINK', 'TITLE', 'HEAD', 'TEMPLATE', 'NOSCRIPT', 'O:P', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SVG', 'IFRAME'])
const BLOCK = new Set(['P', 'DIV', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'TABLE', 'HR', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER', 'ASIDE', 'NAV', 'FIGURE', 'FIGCAPTION', 'DL', 'DT', 'DD', 'BODY', 'HTML'])
const hatBlock = n => kids(n).some(c => c.nodeType === 1 && (BLOCK.has(name(c)) || hatBlock(c)))
const gewicht = s => /font-weight:\s*(\w+)/i.exec(s)?.[1]

// Text escapen, Adressen darin nicht (sonst geht der Link kaputt)
const text = s => s.split(/(https?:\/\/[^\s<>]+)/).map((t, i) => i % 2 ? t : escInline(t)).join('')
const wrap = (s, a, b = a) => { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s); return m[2] ? `${m[1]}${a}${m[2]}${b}${m[3]}` : s }

function inline (node, o = {}) {
  let out = ''
  for (const c of kids(node)) {
    if (c.nodeType === 3) { out += text(String(c.textContent || '').replace(/[\s\u00a0]+/g, ' ')); continue }
    const n = name(c)
    if (!n || SKIP.has(n) || /mso-list:\s*Ignore/i.test(style(c)) || /display:\s*none/i.test(style(c))) continue
    if (n === 'BR') { out += o.zelle ? '<br>' : '\n'; continue }
    if (n === 'IMG') {
      const src = attr(c, 'src')
      if (/^https:\/\//i.test(src)) out += `![${attr(c, 'alt').replace(/[[\]\n\\]/g, ' ').trim()}](${src.replace(/[()\s]/g, encodeURIComponent)})`
      continue
    }
    if (n === 'CODE' || n === 'KBD' || n === 'TT') { const t = String(c.textContent || '').replace(/`/g, '').replace(/\s+/g, ' '); out += t.trim() ? '`' + t + '`' : ''; continue }
    let t = inline(c, o)
    if (n === 'A') {
      const href = attr(c, 'href')
      if (/^(https?:|mailto:)/i.test(href) && t.trim() && !t.includes('](')) { out += t.trim() === href ? href : wrap(t, '[', `](${href.replace(/[()\s]/g, encodeURIComponent)})`); continue }
    }
    const s = style(c); const g = gewicht(s)
    // Google Docs umschließt alles mit <b style="font-weight:normal">
    const fett = g ? /^(bold|[6-9]00)$/i.test(g) : /^(B|STRONG)$/.test(n)
    const kursiv = /font-style:/i.test(s) ? /font-style:\s*italic/i.test(s) : /^(I|EM)$/.test(n)
    if (/^(S|DEL|STRIKE)$/.test(n) || /text-decoration[^;]*line-through/i.test(s)) t = wrap(t, '~~')
    if (kursiv && !o.kursiv) t = wrap(t, '*')
    if (fett && !o.fett) t = wrap(t, '**')
    out += BLOCK.has(n) ? ` ${t} ` : t
  }
  return out
}
const sauber = s => s.replace(/\*\*(\s*)\*\*/g, '$1').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim()
const zeilen = s => s.split('\n').map(l => l.replace(/^(#{1,6}|[>+-])(\s|$)/, '\\$1$2').replace(/^(\d+)([.)])(\s|$)/, '$1\\$2$3')).join('\\\n')

function tabelle (t) {
  const rows = []
  const sammle = n => { for (const c of kids(n)) { const k = name(c); if (k === 'TR') rows.push(kids(c).filter(x => /^(TD|TH)$/.test(name(x)))); else if (/^(THEAD|TBODY|TFOOT)$/.test(k)) sammle(c) } }
  sammle(t)
  const voll = rows.filter(r => r.length)
  if (!voll.length) return ''
  // Tabelle nur für das Layout (eine Zelle): Inhalt übernehmen
  if (voll.length === 1 && voll[0].length === 1) return bloecke(voll[0][0]).join('\n\n')
  const md = voll.map(r => r.flatMap(c => [sauber(inline(c, { zelle: true, fett: name(c) === 'TH' })).replace(/\n/g, ' ').replace(/^(<br>|\s)+|(<br>|\s)+$/g, ''), ...Array(Math.min(50, Math.max(1, Number(attr(c, 'colspan')) || 1)) - 1).fill('')]))
  const w = Math.max(...md.map(r => r.length))
  const z = r => `| ${[...r, ...Array(w - r.length).fill('')].join(' | ')} |`
  return [z(md[0]), `|${' --- |'.repeat(w)}`, ...md.slice(1).map(z)].join('\n')
}

function liste (node, tief = '') {
  const out = []; let i = Number(attr(node, 'start')) || 1
  const ol = name(node) === 'OL'
  for (const li of kids(node)) {
    const k = name(li)
    if (k === 'UL' || k === 'OL') { out.push(...liste(li, tief + '  ')); continue } // Google Docs: Unterliste neben dem Punkt
    if (k !== 'LI') continue
    const marke = ol ? `${i++}. ` : '- '
    const box = kids(li).find(c => name(c) === 'INPUT' && attr(c, 'type') === 'checkbox')
    const aufgabe = box ? (box.checked || box.hasAttribute?.('checked') ? '[x] ' : '[ ] ') : attr(li, 'aria-checked') ? (attr(li, 'aria-checked') === 'true' ? '[x] ' : '[ ] ') : ''
    const eigen = { childNodes: kids(li).filter(c => !/^(UL|OL)$/.test(name(c))) }
    const ein = tief + ' '.repeat(marke.length)
    const teile = hatBlock(eigen) ? bloecke(eigen) : [zeilen(sauber(inline(eigen)))].filter(Boolean)
    out.push(tief + marke + aufgabe + teile.join('\n\n').split('\n').map((l, j) => j && l ? ein + l : l).join('\n'))
    for (const c of kids(li)) if (/^(UL|OL)$/.test(name(c))) out.push(...liste(c, ein))
  }
  return out
}

function bloecke (node) {
  const out = []
  let lose = null; let word = null
  const flush = () => { if (lose) { const t = zeilen(sauber(inline(lose))); if (t) out.push(t); lose = null } }
  const wort = () => { if (word) { out.push(word.join('\n')); word = null } }
  for (const c of kids(node)) {
    const n = name(c)
    if (c.nodeType !== 3 && !n) continue
    if (SKIP.has(n)) continue
    if (c.nodeType === 3 || (!BLOCK.has(n) && !hatBlock(c))) {
      if (c.nodeType === 3 && !String(c.textContent).trim() && !lose) continue
      wort(); (lose = lose || { childNodes: [] }).childNodes.push(c); continue
    }
    flush()
    // Word schreibt Listen als Absätze
    const mso = n === 'P' && /mso-list:\s*l\d+\s+level(\d)/i.exec(style(c))
    if (mso) {
      const marke = kids(c).map(x => String(x.textContent || '')).join('').trim()
      const t = sauber(inline(c))
      if (t) (word = word || []).push(`${'   '.repeat(Number(mso[1]) - 1)}${/^\(?[0-9a-z]{1,3}[.)]/i.test(marke) && !t.startsWith(marke.slice(0, 3)) ? '1.' : '-'} ${t.replace(/\n/g, ' ')}`)
      continue
    }
    wort()
    if (/^H[1-6]$/.test(n)) { const t = sauber(inline(c, { fett: true })).replace(/\n/g, ' '); if (t) out.push(`${'#'.repeat(Number(n[1]))} ${t}`) } else if (n === 'UL' || n === 'OL') { const l = liste(c); if (l.length) out.push(l.join('\n')) } else if (n === 'TABLE') { const t = tabelle(c); if (t) out.push(t) } else if (n === 'HR') out.push('---')
    else if (n === 'PRE') {
      const t = String(c.textContent || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '')
      const z = /`{3,}/.test(t) ? '`````' : '```'
      if (t.trim()) out.push(`${z}\n${t}\n${z}`)
    } else if (n === 'BLOCKQUOTE') { const t = bloecke(c).join('\n\n'); if (t) out.push(t.split('\n').map(l => l ? `> ${l}` : '>').join('\n')) } else if (hatBlock(c)) out.push(...bloecke(c))
    else {
      const t = sauber(inline(c))
      // Word: Überschriften ohne deutsches/englisches h1 tragen nur die Klasse
      const u = /Mso(?:Title|Heading(\d))/.exec(attr(c, 'class'))
      if (t) out.push(u ? `${'#'.repeat(Number(u[1]) || 1)} ${t.replace(/\n/g, ' ')}` : zeilen(t))
    }
  }
  flush(); wort()
  return out
}

export const htmlToDoc = root => bloecke(root).join('\n\n').replace(/\n{3,}/g, '\n\n').trim()

// Lohnt die Umwandlung? Reiner Text und Code aus Editoren (nur <div>/<span> mit Farben) bleibt, wie er ist.
export function istFormatiert (html) {
  if (/<(h[1-6]|ul|ol|table|blockquote|pre|strong|em|img)\b/i.test(html) || /<a\s[^>]*href=["']?https?:/i.test(html)) return true
  if (/mso-list:|class=["']?Mso(Title|Heading)/i.test(html)) return true
  return /<(b|i)(\s[^>]*)?>/i.test(html.replace(/<b\b[^>]*font-weight:\s*normal[^>]*>/gi, '')) || /<span[^>]*(font-weight:\s*(bold|[6-9]00)|font-style:\s*italic)/i.test(html)
}
