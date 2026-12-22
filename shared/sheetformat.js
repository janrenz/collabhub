// Bedingte Formatierung in Tabellen: Zellen je nach Wert einfärben (Browser und Server, reine Funktionen).
// Im Y.Doc: Y.Map 'formats' id -> { id, o: Reihenfolge, c1, r1, c2, r2 (ab 0; r2 null = bis zum Ende), by, op, a, b, c: Farbe 0–7, bold }
// by: null = jede Zelle für sich; Spalte ab 0 = der Wert in dieser Spalte färbt die ganze Zeile des Bereichs.
// Es gilt die erste passende Regel. Formeln beziehen sich wie in Excel auf die linke obere Zelle des Bereichs.
import { parseRef, ref, colName, display, isErr, evalFormulas, excelFormula, MAX_COLS, MAX_ROWS } from './formula.js'
import { moveFormula, shiftFormula } from './sheetops.js'

export const FORMAT_COLORS = ['Grün', 'Blau', 'Orange', 'Violett', 'Grau', 'Gelb', 'Türkis', 'Rot'] // wie SELECT_COLORS und .db-chip[data-c]
const BASE = [['2a9d78', 0.22], ['4f7cff', 0.22], ['f08c3a', 0.25], ['b5179e', 0.2], ['8a8a8a', 0.25], ['d4a72c', 0.28], ['17a2b8', 0.22], ['e5484d', 0.22]]
// Name und Zahl der Vergleichswerte
export const FORMAT_OPS = {
  gt: ['größer als', 1], ge: ['größer oder gleich', 1], lt: ['kleiner als', 1], le: ['kleiner oder gleich', 1], between: ['zwischen', 2],
  eq: ['gleich', 1], ne: ['ungleich', 1], contains: ['enthält', 1], lacks: ['enthält nicht', 1], starts: ['beginnt mit', 1],
  before: ['Datum vor', 1], after: ['Datum nach', 1],
  empty: ['ist leer', 0], filled: ['ist nicht leer', 0], duplicate: ['kommt mehrfach vor', 0], formula: ['eigene Formel', 1]
}
export const MAX_FORMATS = 50
const MAX_SHOWN_ROWS = 2000 // so viele Zeilen zeigt das Raster höchstens

const norm = s => String(s ?? '').trim().toLocaleLowerCase('de')
const isFormula = v => String(v ?? '').startsWith('=')

// ---------- Bereich ----------
// "B2:B20", "B2:B" (bis zum Ende), "B:D" (ganze Spalten), "B2" -> { c1, r1, c2, r2 } oder null
export function parseArea (text) {
  const m = /^\$?([A-Z]{1,3})\$?(\d{1,7})?(?::\$?([A-Z]{1,3})\$?(\d{1,7})?)?$/.exec(String(text ?? '').replace(/\s/g, '').toUpperCase())
  if (!m || (!m[2] && (!m[3] || m[4]))) return null
  const a = parseRef(m[1] + (m[2] || 1)); const b = m[3] ? parseRef(m[3] + (m[4] || 1)) : a
  if (!a || !b) return null
  const open = !!m[3] && !m[4]
  return { c1: Math.min(a[0], b[0]), c2: Math.max(a[0], b[0]), r1: open ? a[1] : Math.min(a[1], b[1]), r2: open ? null : Math.max(a[1], b[1]) }
}
export const areaText = r => r.r2 === null ? `${colName(r.c1)}${r.r1 + 1}:${colName(r.c2)}` : r.c1 === r.c2 && r.r1 === r.r2 ? ref(r.c1, r.r1) : `${ref(r.c1, r.r1)}:${ref(r.c2, r.r2)}`

// ---------- Datum ----------
const serial = (y, m, d) => { const t = Date.UTC(y, m - 1, d); const x = new Date(t); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? t / 864e5 + 25569 : null }
function dateOf (v) {
  const s = String(v ?? '').trim()
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/.exec(s)
  if (m) return serial(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1]))
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s)
  return m ? serial(Number(m[1]), Number(m[2]), Number(m[3])) : null
}
const TODAY = /^(?:heute|today)\s*(?:([+-])\s*(\d{1,5}))?$/i
const todayOffset = s => { const m = TODAY.exec(String(s ?? '').trim()); return m ? (m[1] === '-' ? -1 : 1) * Number(m[2] || 0) : null }
const today = () => { const d = new Date(); return serial(d.getFullYear(), d.getMonth() + 1, d.getDate()) }
const dateOperand = v => { const o = todayOffset(v); return o !== null ? today() + o : typeof v === 'number' ? v : dateOf(v) }

// ---------- Regel prüfen ----------
// Rückgabe { rule } oder { error }. range: Text; sonst c1/r1/c2/r2
export function cleanFormat (r) {
  const area = r?.range !== undefined ? parseArea(r.range) : Number.isInteger(r?.c1) ? { c1: r.c1, r1: r.r1, c2: r.c2, r2: r.r2 ?? null } : null
  if (!area) return { error: 'Der Bereich fehlt oder ist ungültig (z. B. B2:B20 oder B2:B für die ganze Spalte ab Zeile 2).' }
  if (!Object.hasOwn(FORMAT_OPS, r.op)) return { error: `Die Bedingung fehlt. Möglich: ${Object.keys(FORMAT_OPS).join(', ')}` }
  const n = FORMAT_OPS[r.op][1]
  const [a, b] = [r.a, r.b].map(x => String(x ?? '').trim())
  if ((n > 0 && !a) || (n > 1 && !b)) return { error: r.op === 'formula' ? 'Bitte eine Formel eingeben, z. B. =B2>C2.' : 'Bitte einen Vergleichswert eingeben.' }
  if (a.length > 500 || b.length > 500) return { error: 'Der Vergleichswert ist zu lang (höchstens 500 Zeichen).' }
  if (r.op === 'formula' && !isFormula(a)) return { error: 'Die Formel muss mit = beginnen, z. B. =B2>C2.' }
  if ((r.op === 'before' || r.op === 'after') && !isFormula(a) && dateOperand(a) === null) return { error: 'Bitte ein Datum wie 31.01.2027, „heute“ oder „heute+7“ eingeben.' }
  if (['gt', 'ge', 'lt', 'le', 'between'].includes(r.op)) {
    for (const x of n > 1 ? [a, b] : [a]) if (!isFormula(x) && dateOf(x) === null && typeof literal(x) !== 'number') return { error: `„${x.slice(0, 30)}“ ist keine Zahl und kein Datum.` }
  }
  let by = r.op === 'formula' || r.by === undefined || r.by === null ? null : Number(r.by)
  if (by !== null && (!Number.isInteger(by) || by < 0 || by >= MAX_COLS)) return { error: 'Die geprüfte Spalte ist ungültig (z. B. C).' }
  if (by === area.c1 && by === area.c2) by = null
  const c = Number(r.c ?? 0)
  const id = /^[\w-]{1,40}$/.test(r.id || '') ? r.id : 'f' + Math.random().toString(16).slice(2, 10)
  return { rule: { id, o: Number.isFinite(r.o) ? r.o : 0, ...area, by, op: r.op, a: n > 0 ? a : '', b: n > 1 ? b : '', c: Number.isInteger(c) && c >= 0 && c < FORMAT_COLORS.length ? c : 0, bold: !!r.bold } }
}
const literal = raw => evalFormulas({}, [raw])[0]

// Regeln in ihrer Reihenfolge (überall gleich, auch bei gleichzeitigen Änderungen)
export const formatList = formats => Object.values(formats || {}).filter(r => r && Object.hasOwn(FORMAT_OPS, r.op) && Number.isInteger(r.c1) && Number.isInteger(r.c2) && Number.isInteger(r.r1))
  .sort((x, y) => (x.o || 0) - (y.o || 0) || (x.id < y.id ? -1 : 1))
export const nextOrder = formats => formatList(formats).reduce((m, r) => Math.max(m, (r.o || 0) + 1), 0)

// ---------- Auswerten ----------
// vals: berechnete Werte (computeAll). Ergebnis: Map "B3" -> Regel
export function formatMap (vals, formats) {
  const out = new Map()
  const rules = Array.isArray(formats) ? formats : formatList(formats)
  if (!rules.length) return out
  let last = 0
  for (const k of Object.keys(vals)) { const p = parseRef(k); if (p && vals[k] !== '') last = Math.max(last, p[1]) }
  for (const r of rules) for (const k of matches(vals, r, Math.min(last, MAX_SHOWN_ROWS - 1))) if (!out.has(k)) out.set(k, r)
  return out
}
function matches (vals, rule, last) {
  // Leere Zellen in einem festen Bereich zählen auch unterhalb der Daten
  const end = rule.r2 === null ? last : Math.min(rule.r2, rule.op === 'empty' && rule.by === null ? MAX_SHOWN_ROWS - 1 : last)
  const cols = rule.by === null ? Array.from({ length: rule.c2 - rule.c1 + 1 }, (_, i) => rule.c1 + i) : [rule.by]
  const spots = []
  for (let r = rule.r1; r <= end; r++) for (const c of cols) spots.push([c, r])
  // Vergleichswerte: feste einmal rechnen, Formeln je Zelle verschoben
  const jobs = []; const seen = new Map()
  const job = f => { if (!seen.has(f)) { seen.set(f, jobs.length); jobs.push(f) } return seen.get(f) }
  const operand = x => isFormula(x) ? spots.map(([c, r]) => job(moveFormula(x, c - (rule.by ?? rule.c1), r - rule.r1))) : job(x)
  const ia = FORMAT_OPS[rule.op][1] > 0 ? operand(rule.a) : null
  const ib = FORMAT_OPS[rule.op][1] > 1 ? operand(rule.b) : null
  const got = jobs.length ? evalFormulas(vals, jobs) : []
  const val = (idx, i) => idx === null ? null : got[Array.isArray(idx) ? idx[i] : idx]
  let counts
  if (rule.op === 'duplicate') {
    counts = new Map()
    for (const [k, v] of Object.entries(vals)) {
      const p = parseRef(k)
      if (p && p[0] >= cols[0] && p[0] <= cols[cols.length - 1] && p[1] >= rule.r1 && (rule.r2 === null || p[1] <= rule.r2)) { const t = norm(display(v)); if (t) counts.set(t, (counts.get(t) || 0) + 1) }
    }
  }
  const out = []
  spots.forEach(([c, r], i) => {
    if (!test(rule.op, vals[ref(c, r)] ?? '', val(ia, i), val(ib, i), counts)) return
    if (rule.by === null) out.push(ref(c, r)); else for (let x = rule.c1; x <= rule.c2; x++) out.push(ref(x, r))
  })
  return out
}
function test (op, v, a, b, counts) {
  if (op === 'formula') return !isErr(a) && (a === true || (typeof a === 'number' && a !== 0))
  const text = norm(display(v))
  if (op === 'empty') return text === ''
  if (text === '' || isErr(v) || isErr(a) || isErr(b)) return op === 'filled' && text !== ''
  if (op === 'filled') return true
  if (op === 'duplicate') return counts.get(text) > 1
  if (op === 'contains') return text.includes(norm(display(a)))
  if (op === 'lacks') return !text.includes(norm(display(a)))
  if (op === 'starts') return text.startsWith(norm(display(a)))
  if (op === 'eq' || op === 'ne') return (typeof v === 'number' && typeof a === 'number' ? v === a : text === norm(display(a))) === (op === 'eq')
  if (op === 'before' || op === 'after') {
    const x = typeof v === 'number' ? v : dateOf(v); const y = dateOperand(a)
    return x !== null && y !== null && (op === 'before' ? x < y : x > y)
  }
  // Größer, kleiner, zwischen: Zahlen mit Zahlen, Datum mit Datum
  const pair = y => typeof v === 'number' && typeof y === 'number' ? [v, y] : typeof v === 'string' && dateOf(v) !== null ? [dateOf(v), typeof y === 'number' ? null : dateOf(y)] : [null, null]
  const cmp = (o, y) => { const [p, q] = pair(y); return p !== null && q !== null && (o === 'gt' ? p > q : o === 'ge' ? p >= q : o === 'lt' ? p < q : p <= q) }
  return op === 'between' ? (cmp('ge', a) && cmp('le', b)) || (cmp('ge', b) && cmp('le', a)) : cmp(op, a)
}

// ---------- Zeilen und Spalten einfügen oder löschen ----------
// { set: { id: Regel }, del: [id] }
export function shiftFormats (formats, axis, at, n) {
  const set = {}; const del = []
  const [lk, hk] = axis === 'col' ? ['c1', 'c2'] : ['r1', 'r2']
  for (const [id, r] of Object.entries(formats || {})) {
    const next = { ...r }
    const rel = isFormula(r.a) || isFormula(r.b)
    let lo = r[lk]; let hi = r[hk] ?? Infinity
    if (n > 0) {
      // Eine neue Zeile direkt an der ersten Zeile gehört dazu; mit Formeln rückt der Bereich wie in Excel
      if (axis === 'col' || rel ? lo >= at : lo > at) lo += n
      if (hi >= at) hi += n
      if (axis === 'col' && hi >= MAX_COLS) hi = MAX_COLS - 1
      if (axis === 'row' && hi !== Infinity && hi >= MAX_ROWS) hi = MAX_ROWS - 1
      if (lo > hi) { del.push(id); continue }
    } else {
      const end = at - n // erste Position nach dem gelöschten Stück
      if (lo >= at && hi < end) { del.push(id); continue }
      // Die Bezugszelle verschwindet: Formeln vorher auf die erste verbleibende Zelle umrechnen
      if (rel && lo >= at && lo < end) for (const k of ['a', 'b']) next[k] = moveFormula(next[k], axis === 'col' ? end - lo : 0, axis === 'row' ? end - lo : 0)
      lo = lo < at ? lo : Math.max(at, lo + n)
      hi = hi < at ? hi : hi < end ? at - 1 : hi + n
    }
    if (axis === 'col' && r.by !== null) {
      if (n < 0 && r.by >= at && r.by < at - n) { del.push(id); continue }
      if (r.by >= at) next.by = r.by + n
    }
    next[lk] = lo; next[hk] = hi === Infinity ? null : hi
    for (const k of ['a', 'b']) next[k] = shiftFormula(next[k], axis, at, n)
    if (JSON.stringify(next) !== JSON.stringify(r)) set[id] = next
  }
  return { set, del }
}

// ---------- Lesbare Fassung ----------
const quote = v => isFormula(v) || typeof literal(v) === 'number' || dateOperand(v) !== null ? v : `„${v}“`
export function formatText (r) {
  if (r.op === 'formula') return r.a
  const cond = r.op === 'between' ? `zwischen ${quote(r.a)} und ${quote(r.b)}` : FORMAT_OPS[r.op][0] + (r.a ? ' ' + quote(r.a) : '')
  return r.by === null ? cond : `ganze Zeile, wenn ${colName(r.by)} ${cond}`
}
export const formatsView = (formats, vals) => formatList(formats).map(r => ({
  id: r.id, bereich: areaText(r), bedingung: r.op, ...(r.a ? { wert: r.a } : {}), ...(r.b ? { bis: r.b } : {}), ...(r.by !== null ? { ganze_zeile_nach_spalte: colName(r.by) } : {}),
  farbe: FORMAT_COLORS[r.c].toLowerCase(), ...(r.bold ? { fett: true } : {}), treffer: formatMap(vals, [r]).size
}))

// ---------- Excel ----------
const EXCEL_ROWS = 1048576
export const excelArea = r => r.r2 === null ? `${ref(r.c1, r.r1)}:${colName(r.c2)}${EXCEL_ROWS}` : areaText(r)
const hex = n => Math.round(n).toString(16).padStart(2, '0')
export const excelFill = c => { const [h, t] = BASE[c]; return [0, 2, 4].map(i => hex(parseInt(h.slice(i, i + 2), 16) * t + 255 * (1 - t))).join('').toUpperCase() }
const xs = s => `"${String(s).replace(/"/g, '""')}"`
const ymd = n => { const d = new Date((n - 25569) * 864e5); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()] }
const off = o => 'TODAY()' + (o ? (o > 0 ? '+' : '') + o : '')
const xdate = v => isFormula(v) ? excelFormula(v) : todayOffset(v) !== null ? off(todayOffset(v)) : `DATE(${ymd(dateOperand(literal(v)))})`
const xval = v => isFormula(v) ? excelFormula(v) : typeof literal(v) === 'number' ? String(literal(v)) : xs(v)
const like = s => xs(String(s).replace(/[~*?]/g, '~$&'))
const SIGN = { gt: '>', ge: '>=', lt: '<', le: '<=', eq: '=', ne: '<>', before: '<', after: '>' }
const asDate = R => `IF(ISNUMBER(${R}),${R},DATEVALUE(${R}))`

// Bedingung als Excel-Formel für die linke obere Zelle. Leere Zellen und Text verhalten sich so wie hier.
export function excelCondition (r) {
  const R = r.by === null ? ref(r.c1, r.r1) : `$${colName(r.by)}${r.r1 + 1}`
  const { op, a, b } = r
  if (op === 'formula') return excelFormula(a)
  if (op === 'empty') return `LEN(TRIM(${R}))=0`
  if (op === 'filled') return `LEN(TRIM(${R}))>0`
  if (op === 'duplicate') { const x = r.by === null ? r : { ...r, c1: r.by, c2: r.by }; return `COUNTIF($${colName(x.c1)}$${r.r1 + 1}:$${colName(x.c2)}$${r.r2 === null ? EXCEL_ROWS : r.r2 + 1},${R})>1` }
  if (op === 'contains') return `ISNUMBER(SEARCH(${isFormula(a) ? xval(a) : like(a)},${R}))`
  if (op === 'lacks') return `AND(LEN(${R})>0,ISERROR(SEARCH(${isFormula(a) ? xval(a) : like(a)},${R})))`
  if (op === 'starts') return isFormula(a) ? `LEFT(${R},LEN(${xval(a)}))=${xval(a)}` : `LEFT(${R},${a.length})=${xs(a)}`
  if (op === 'before' || op === 'after' || (SIGN[op] && op !== 'eq' && op !== 'ne' && !isFormula(a) && typeof literal(a) !== 'number')) return `IFERROR(${asDate(R)}${SIGN[op]}${xdate(a)},FALSE)`
  if (op === 'between') return !isFormula(a) && typeof literal(a) !== 'number' ? `IFERROR(AND(${asDate(R)}>=${xdate(a)},${asDate(R)}<=${xdate(b)}),FALSE)` : `AND(ISNUMBER(${R}),${R}>=${xval(a)},${R}<=${xval(b)})`
  if (op === 'ne') return `AND(LEN(${R})>0,${R}<>${xval(a)})`
  if (op === 'eq') return xval(a).startsWith('"') ? `${R}=${xval(a)}` : `AND(LEN(${R})>0,${R}=${xval(a)})`
  return `AND(ISNUMBER(${R}),${R}${SIGN[op]}${xval(a)})`
}

// Vergleichswert aus Excel: Zahl, "Text", DATE(…), TODAY()±n, sonst Formel
function fromOperand (s) {
  s = String(s).trim()
  if (/^-?\d+(\.\d+)?(E[+-]?\d+)?$/i.test(s)) return display(Number(s))
  let m = /^"((?:[^"]|"")*)"$/.exec(s); if (m) return m[1].replace(/""/g, '"')
  m = /^DATE\((\d+),(\d+),(\d+)\)$/i.exec(s); if (m) return `${m[3].padStart(2, '0')}.${m[2].padStart(2, '0')}.${m[1]}`
  m = /^TODAY\(\)(?:([+-]\d+))?$/i.exec(s); if (m) return 'heute' + (m[1] || '')
  return '=' + s
}
// Ohne Kommas, Klammern und Vergleiche außerhalb von Text; sonst ist es eine eigene Formel
const plain = s => { const t = String(s).trim(); return /^(DATE\(\d+,\d+,\d+\)|TODAY\(\)([+-]\d+)?)$/i.test(t) || !/[(),&=<>"]/.test(t.replace(/^"(?:[^"]|"")*"$/, '')) }
const REF = '(\\$?[A-Z]{1,3}\\$?\\d+)'
const DATE_OF = 'IF\\(ISNUMBER\\(\\1\\),\\1,DATEVALUE\\(\\1\\)\\)'
const T = '("(?:[^"]|"")*")'
const text = (m, op) => ({ op, a: fromOperand(m[2]).replace(/~([~*?])/g, '$1') })
const signOp = s => ({ '>': 'gt', '>=': 'ge', '<': 'lt', '<=': 'le', '=': 'eq', '<>': 'ne' })[s]
// Muster, die excelCondition schreibt oder die Menschen in Excel oft verwenden. # steht für die geprüfte Zelle.
const PATTERNS = [
  ['LEN\\(TRIM\\(#\\)\\)=0', () => ({ op: 'empty' })],
  ['LEN\\(TRIM\\(#\\)\\)>0', () => ({ op: 'filled' })],
  ['ISBLANK\\(#\\)', () => ({ op: 'empty' })],
  [`ISNUMBER\\(SEARCH\\(${T},#\\)\\)`, m => text([0, m[2], m[1]], 'contains'), 2],
  [`NOT\\(ISERROR\\(SEARCH\\(${T},#\\)\\)\\)`, m => text([0, m[2], m[1]], 'contains'), 2],
  [`AND\\(LEN\\(#\\)>0,ISERROR\\(SEARCH\\(${T},\\1\\)\\)\\)`, m => text(m, 'lacks')],
  [`LEFT\\(#,\\d+\\)=${T}`, m => text(m, 'starts')],
  ['AND\\(ISNUMBER\\(#\\),\\1>=(.+),\\1<=(.+)\\)', m => plain(m[2]) && plain(m[3]) && { op: 'between', a: fromOperand(m[2]), b: fromOperand(m[3]) }],
  [`IFERROR\\(AND\\(${DATE_OF.replace('\\1', '#')}>=(.+),${DATE_OF}<=(.+)\\),FALSE\\)`, m => plain(m[2]) && plain(m[3]) && { op: 'between', a: fromOperand(m[2]), b: fromOperand(m[3]) }],
  [`IFERROR\\(${DATE_OF.replace('\\1', '#')}(<=|>=|<|>)(.+),FALSE\\)`, m => plain(m[3]) && { op: { '<': 'before', '>': 'after' }[m[2]] || signOp(m[2]), a: fromOperand(m[3]) }],
  ['AND\\(ISNUMBER\\(#\\),\\1(<=|>=|<|>)(.+)\\)', m => plain(m[3]) && { op: signOp(m[2]), a: fromOperand(m[3]) }],
  ['AND\\(LEN\\(#\\)>0,\\1(<>|=)(.+)\\)', m => plain(m[3]) && { op: signOp(m[2]), a: fromOperand(m[3]) }],
  ['#(<>|=)("(?:[^"]|"")+")', m => ({ op: signOp(m[2]), a: fromOperand(m[3]) })],
  ['#(<=|>=|<>|=|<|>)(-?\\d+(?:\\.\\d+)?|TODAY\\(\\)(?:[+-]\\d+)?)', m => /^T/i.test(m[3]) ? (m[2] === '<' || m[2] === '>') && { op: m[2] === '<' ? 'before' : 'after', a: fromOperand(m[3]) } : { op: signOp(m[2]), a: fromOperand(m[3]) }],
  ['COUNTIF\\(\\$([A-Z]{1,3})\\$(\\d+):\\$([A-Z]{1,3})\\$(\\d+),#\\)>1', (m, area, c) => Number(m[2]) === area.r1 + 1 && Number(m[4]) === (area.r2 === null ? EXCEL_ROWS : area.r2 + 1) && (m[1] === m[3] ? m[1] === colName(c) : m[1] === colName(area.c1) && m[3] === colName(area.c2)) && { op: 'duplicate' }, 5]
].map(([re, make, at = 1]) => [new RegExp(`^${re.replace('#', REF)}$`, 'i'), make, at])

// Formel einer Excel-Regel -> { op, a, b, by }. area: Bereich der Regel
export function fromExcelFormula (src, area) {
  const f = String(src).trim().replace(/^=/, '').replace(/_xl(fn|ws)\./g, '')
  for (const [re, make, at] of PATTERNS) {
    const m = re.exec(f); if (!m) continue
    const p = /^(\$?)([A-Z]+)(\$?)(\d+)$/i.exec(m[at]); const cell = parseRef(m[at])
    // Nur Zellen in der ersten Zeile des Bereichs: $C2 prüft Spalte C, B2 die Zelle selbst
    if (!cell || p[3] || cell[1] !== area.r1 || (!p[1] && cell[0] !== area.c1)) break
    const got = make(m, area, cell[0]); if (!got) break
    const by = p[1] && !(area.c1 === area.c2 && cell[0] === area.c1) ? cell[0] : null
    return { ...got, by }
  }
  return { op: 'formula', a: '=' + f, by: null }
}
// Native Excel-Regeln (cellIs) -> { op, a, b }
export const fromExcelCell = (operator, f1, f2) => {
  const op = { greaterThan: 'gt', greaterThanOrEqual: 'ge', lessThan: 'lt', lessThanOrEqual: 'le', equal: 'eq', notEqual: 'ne', between: 'between' }[operator]
  if (!op || f1 === undefined) return null
  const [a, b] = [f1, f2 ?? ''].map(fromOperand)
  if ((op === 'gt' || op === 'lt') && TODAY.test(a)) return { op: op === 'gt' ? 'after' : 'before', a }
  return { op, a, b }
}
// Nächste unserer Farben zu einer Excel-Farbe (RRGGBB)
export function nearestColor (rgb) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(rgb.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b); const d = max - Math.min(r, g, b)
  if (!(d > 0.04)) return 4
  const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)
  const HUES = [[0, 7], [28, 2], [50, 5], [120, 0], [160, 0], [188, 6], [225, 1], [270, 3], [312, 3], [360, 7]]
  return HUES.reduce((best, x) => Math.abs(x[0] - h) < Math.abs(best[0] - h) ? x : best)[1]
}
