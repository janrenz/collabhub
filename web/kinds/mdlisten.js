// Listen, Aufgaben und Tabellen im Text-Editor. Reine Funktionen wie in mdformat.js:
// (text, from, to) → { from, to, insert, anchor, head } oder null (nicht zuständig).
import { parser, GFM } from '@lezer/markdown'

const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(\[[ xX]\]\s+)?/
const gfm = parser.configure(GFM)

// Stellen des Zeichens zwischen den Klammern von „- [ ]“, in der Reihenfolge der Vorschau
export function taskMarks (text) {
  const out = []
  gfm.parse(text).iterate({ enter: n => { if (n.name === 'TaskMarker') out.push(n.from + 1) } })
  return out
}

const lineAt = (text, pos) => {
  const from = text.lastIndexOf('\n', pos - 1) + 1
  const e = text.indexOf('\n', pos)
  return { from, to: e < 0 ? text.length : e }
}
const weite = s => s.replace(/\t/g, '    ').length

// Tab (dir 1) rückt Listenpunkte samt Unterpunkten ein, Umschalt+Tab (dir -1) aus
export function indentList (text, from, to, dir) {
  const a = lineAt(text, from)
  const b = lineAt(text, to > from && text[to - 1] === '\n' ? to - 1 : to)
  const erste = ITEM.exec(text.slice(a.from, a.to))
  if (!erste) return null
  const ind = weite(erste[1])
  const davor = text.slice(0, a.from).split('\n').slice(0, -1)
  let ziel = null
  let nummer = 1
  for (let i = davor.length - 1; i >= 0; i--) {
    const m = ITEM.exec(davor[i])
    if (!m) { if (!davor[i].trim() || /^\s/.test(davor[i])) continue; break }
    const w = weite(m[1])
    if (dir > 0) {
      if (w < ind) break // erster Punkt seiner Ebene
      if (w === ind) { ziel = ziel ?? ind + m[2].length + 1; break }
      // schon Unterpunkte beim Vorgänger: dort anschließen
      if (ziel === null || w < ziel) { ziel = w; nummer = (parseInt(m[2], 10) || 0) + 1 }
    } else if (w < ind) { ziel = w; nummer = (parseInt(m[2], 10) || 0) + 1; break }
  }
  if (ziel === null) { if (dir > 0 || !ind) return { from, to: from, insert: '', anchor: from, head: to }; ziel = 0 }
  // Unterpunkte der letzten Zeile wandern mit
  let ende = b.to
  const letzte = weite((ITEM.exec(text.slice(b.from, b.to)) || erste)[1])
  while (ende < text.length) {
    const n = lineAt(text, ende + 1)
    const z = text.slice(n.from, n.to)
    if (!z.trim() || weite(/^\s*/.exec(z)[0]) <= letzte) break
    ende = n.to
  }
  const delta = ziel - ind
  let vorCursor = 0; let vorEnde = 0; let pos = a.from
  const out = text.slice(a.from, ende).split('\n').map((l, i) => {
    let neu = l.trim() ? ' '.repeat(Math.max(0, weite(/^\s*/.exec(l)[0]) + delta)) + l.trimStart() : l
    if (weite(/^\s*/.exec(l)[0]) === ind && /^\d/.test(l.trimStart()) && ITEM.test(l)) neu = neu.replace(/\d+/, String(nummer++))
    const d = neu.length - l.length
    if (pos <= from) vorCursor += d
    if (pos <= to) vorEnde += d
    pos += l.length + 1
    return neu
  })
  return { from: a.from, to: ende, insert: out.join('\n'), anchor: Math.max(a.from, from + vorCursor), head: Math.max(a.from, to + vorEnde) }
}

// Enter auf einem leeren Punkt beendet die Liste mit Leerzeile (sonst rechnet Markdown die nächste Zeile zum
// letzten Punkt); ein leerer Unterpunkt rückt zuerst eine Ebene aus
export function endList (text, from, to) {
  if (from !== to) return null
  const l = lineAt(text, from)
  const z = text.slice(l.from, l.to)
  const m = /^(\s*)(?:[-*+]|\d{1,9}[.)])(?:\s+\[[ xX]\])?\s*$/.exec(z) || /^()>\s*$/.exec(z)
  if (!m || from < l.from + m[1].length + 1) return null
  const vorher = l.from ? lineAt(text, l.from - 1) : null
  if (!vorher || !text.slice(vorher.from, vorher.to).trim()) return null
  if (m[1]) return indentList(text, from, to, -1)
  return { from: l.from, to: l.to, insert: '\n', anchor: l.from + 1, head: l.from + 1 }
}

// ---------- Tabellen ----------
const TRENN = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
// Zellen einer Zeile: Bereiche ohne Leerraum am Rand
export function zellen (line, off) {
  const cuts = []
  for (let i = 0; i < line.length; i++) { if (line[i] === '\\') i++; else if (line[i] === '|') cuts.push(i) }
  const start = /^\s*\|/.test(line) ? cuts.shift() + 1 : 0
  const ende = /\|\s*$/.test(line) && cuts.length ? cuts.pop() : line.length
  const out = []
  let s = start
  for (const c of [...cuts, ende]) {
    const t = line.slice(s, c)
    const v = /^\s*/.exec(t)[0].length
    const leer = v === t.length
    out.push({ von: off + s, from: off + s + (leer ? Math.min(1, t.length) : v), to: off + (leer ? s + Math.min(1, t.length) : s + t.trimEnd().length), bis: off + c })
    s = c + 1
  }
  return out
}
// Tabelle um pos: { from, to, rows: [{ from, to, cells }] } ohne die Trennzeile, sonst null
export function tableAt (text, pos) {
  let l = lineAt(text, pos)
  const hat = x => text.slice(x.from, x.to).includes('|')
  if (!hat(l)) return null
  while (l.from > 0) { const v = lineAt(text, l.from - 1); if (!hat(v)) break; l = v }
  const all = []
  for (;;) { all.push(l); if (l.to >= text.length) break; const n = lineAt(text, l.to + 1); if (!hat(n)) break; l = n }
  if (all.length < 2 || !TRENN.test(text.slice(all[1].from, all[1].to))) return null
  const rows = all.filter((_, i) => i !== 1).map(r => ({ ...r, cells: zellen(text.slice(r.from, r.to), r.from) }))
  return { from: all[0].from, to: all[all.length - 1].to, rows }
}
// Tab in der Tabelle: nächste oder vorige Zelle, am Ende eine neue Zeile
export function tableTab (text, from, to, dir) {
  const t = tableAt(text, to)
  if (!t) return null
  const cells = t.rows.flatMap(r => r.cells)
  let i = cells.findIndex(c => to <= c.bis)
  if (i < 0) i = cells.length - 1
  const z = cells[i + dir]
  if (z) return { from, to: from, insert: '', anchor: z.from, head: z.to }
  if (dir < 0) return { from, to: from, insert: '', anchor: cells[0].from, head: cells[0].to }
  const insert = `\n|${'  |'.repeat(t.rows[0].cells.length)}`
  return { from: t.to, to: t.to, insert, anchor: t.to + 3, head: t.to + 3 }
}
