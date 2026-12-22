// Strukturänderungen an Tabellen (Browser und Server): Zeilen/Spalten einfügen oder löschen, Bereich sortieren.
// Formeln werden dabei wie in Excel angepasst: Bezüge rücken mit, Bezüge auf gelöschte Zellen werden #BEZUG!.
import { parseRef, ref, colName } from './formula.js'

// Ein Zellbezug (mit optionalen $), optional als Bereich A1:B2. Nicht Teil eines Namens (LOG10(…), A1B) oder Blattnamens.
const REF = /(^|[^A-Za-z0-9_.$!:'"])(\$?)([A-Z]{1,3})(\$?)(\d+)(?::(\$?)([A-Z]{1,3})(\$?)(\d+))?(?![A-Za-z0-9_(!])/gi
export const REF_ERROR = '#BEZUG!'

const colNum = s => { let c = 0; for (const ch of s.toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64); return c - 1 }

// Verschiebt eine Position: axis 'row'|'col', at (ab 0), n > 0 einfügen, n < 0 löschen.
// Gibt die neue Position oder null (gelöscht) zurück.
function shiftPos (p, at, n) {
  if (p < at) return p
  if (n > 0) return p + n
  if (p < at - n) return null
  return p + n
}

// Formel um Spalten und Zeilen versetzt, wie beim Ausfüllen in Excel: Bezüge mit $ bleiben stehen.
export function moveFormula (raw, dc, dr) {
  const s = String(raw ?? '')
  if (!s.startsWith('=') || (!dc && !dr)) return s
  return s.split(/("(?:[^"]|"")*")/).map((part, i) => i % 2 ? part : part.replace(REF, (m, pre, d1, c1, d2, r1, d3, c2, d4, r2) => {
    let bad = false
    const cell = (dc1, col, dr1, row) => {
      const c = colNum(col) + (dc1 ? 0 : dc); const r = Number(row) + (dr1 ? 0 : dr)
      if (c < 0 || r < 1) bad = true
      return bad ? '' : `${dc1}${colName(c)}${dr1}${r}`
    }
    const out = cell(d1, c1, d2, r1) + (c2 === undefined ? '' : ':' + cell(d3, c2, d4, r2))
    return pre + (bad ? REF_ERROR : out)
  })).join('')
}

// Passt alle Bezüge in einer Formel an. Text in Anführungszeichen bleibt unverändert.
export function shiftFormula (raw, axis, at, n) {
  const s = String(raw ?? '')
  if (!s.startsWith('=')) return s
  return s.split(/("(?:[^"]|"")*")/).map((part, i) => i % 2 ? part : part.replace(REF, (m, pre, d1, c1, d2, r1, d3, c2, d4, r2) => {
    const a = [colNum(c1), Number(r1) - 1]
    if (c2 === undefined) {
      const k = axis === 'row' ? 1 : 0
      const v = shiftPos(a[k], at, n)
      if (v === null) return pre + REF_ERROR
      a[k] = v
      return `${pre}${d1}${colName(a[0])}${d2}${a[1] + 1}`
    }
    const b = [colNum(c2), Number(r2) - 1]
    const k = axis === 'row' ? 1 : 0
    let lo = Math.min(a[k], b[k]); let hi = Math.max(a[k], b[k])
    if (n > 0) { if (lo >= at) lo += n; if (hi >= at) hi += n } else {
      const del = -n
      const cut = (p) => p < at ? 0 : Math.min(p - at + 1, del) // gelöschte Positionen bis einschließlich p
      const nlo = lo < at ? lo : (lo < at + del ? at : lo - del)
      const nhi = hi - cut(hi)
      if (nhi < nlo) return pre + REF_ERROR
      lo = nlo; hi = nhi
    }
    a[k] = lo; b[k] = hi
    return `${pre}${d1}${colName(a[0])}${d2}${a[1] + 1}:${d3}${colName(b[0])}${d4}${b[1] + 1}`
  })).join('')
}

// Bereichstext wie "A1:C6" anpassen (für Diagramme/Pivots); null, wenn er ganz gelöscht wurde.
export function shiftRangeText (text, axis, at, n) {
  const out = shiftFormula('=' + text, axis, at, n).slice(1)
  return out.includes(REF_ERROR) ? null : out
}

// Neue Zellbelegung nach Einfügen/Löschen. cells: { A1: roh }. Ergebnis: { set: {k: v}, del: [k] } als Unterschied.
export function shiftCells (cells, axis, at, n) {
  const next = {}
  for (const [k, v] of Object.entries(cells)) {
    const p = parseRef(k); if (!p) continue
    const i = axis === 'row' ? 1 : 0
    const np = shiftPos(p[i], at, n)
    if (np === null) continue
    p[i] = np
    next[ref(p[0], p[1])] = shiftFormula(v, axis, at, n)
  }
  return diff(cells, next)
}

export function diff (cells, next) {
  const set = {}; const del = []
  for (const k of Object.keys(cells)) if (!(k in next)) del.push(k)
  for (const [k, v] of Object.entries(next)) if (cells[k] !== v) set[k] = v
  return { set, del }
}

// Zeilen eines Bereichs nach einer Spalte sortieren. box: {c1,r1,c2,r2}, col: Spalte (absolut), vals: berechnete Werte.
// header: erste Zeile bleibt stehen. Leere Werte kommen ans Ende. Formeln wandern mit ihrer Zeile mit,
// Bezüge innerhalb derselben Zeile werden auf die neue Zeile umgeschrieben.
export function sortRange (cells, vals, box, col, { desc = false, header = false } = {}) {
  const r0 = box.r1 + (header ? 1 : 0)
  const rows = []
  for (let r = r0; r <= box.r2; r++) rows.push(r)
  const key = r => vals[ref(col, r)]
  const empty = v => v === undefined || v === null || v === ''
  const coll = new Intl.Collator('de', { numeric: true, sensitivity: 'base' })
  const sorted = [...rows].sort((a, b) => {
    const x = key(a); const y = key(b)
    if (empty(x) || empty(y)) return empty(x) - empty(y) || a - b
    let c
    if (typeof x === 'number' && typeof y === 'number') c = x - y
    else if (typeof x === 'number') c = -1
    else if (typeof y === 'number') c = 1
    else c = coll.compare(String(x), String(y))
    return (desc ? -c : c) || a - b
  })
  const next = { ...cells }
  for (let r = r0; r <= box.r2; r++) for (let c = box.c1; c <= box.c2; c++) delete next[ref(c, r)]
  sorted.forEach((from, i) => {
    const to = r0 + i
    for (let c = box.c1; c <= box.c2; c++) {
      const v = cells[ref(c, from)]
      if (v === undefined || v === '') continue
      next[ref(c, to)] = from === to ? v : moveRowRefs(v, from, to)
    }
  })
  return diff(cells, next)
}
// Relative Bezüge auf die eigene Zeile (z. B. =B2*C2 in Zeile 2) zeigen nach dem Sortieren auf die neue Zeile.
function moveRowRefs (raw, from, to) {
  const s = String(raw)
  if (!s.startsWith('=')) return s
  return s.split(/("(?:[^"]|"")*")/).map((part, i) => i % 2 ? part : part.replace(REF, (m, pre, d1, c1, d2, r1, d3, c2, d4, r2) => {
    const fix = (d, r) => (!d && Number(r) - 1 === from) ? String(to + 1) : r
    return `${pre}${d1}${c1}${d2}${fix(d2, r1)}${c2 === undefined ? '' : `:${d3}${c2}${d4}${fix(d4, r2)}`}`
  })).join('')
}
