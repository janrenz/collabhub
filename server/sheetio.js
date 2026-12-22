// Tabellen als xlsx/csv exportieren und importieren.
// Bibliothek: @e965/xlsx (SheetJS Community Edition, Apache-2.0), wie in nod (n8n).
import { checkZip } from './guard.js'
import * as XLSX from '@e965/xlsx'
import { MAX_ROWS, computeAll, excelFormula, parseRef, colName, isErr, spills, display } from '../shared/formula.js'
import { parseRange as parseSheetRange } from '../shared/analysis.js'
import { pivotTable } from '../shared/analysis.js'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { byColumn, cleanSelect } from '../shared/sheetselect.js'
import { formatList, cleanFormat, parseArea, excelArea, excelCondition, excelFill, fromExcelFormula, fromExcelCell, nearestColor, MAX_FORMATS } from '../shared/sheetformat.js'

export const MAX_IMPORT_CELLS = 50000

function bounds (cells) {
  let mc = 0; let mr = 0
  for (const k of Object.keys(cells)) { const r = parseRef(k); if (r) { mc = Math.max(mc, r[0]); mr = Math.max(mr, r[1]) } }
  return { mc, mr }
}

const RISKY = /\b(WEBSERVICE|FILTERXML|DDE|DDEAUTO|CALL|REGISTER(\.ID)?|EXEC|RTD|IMPORTXML|IMPORTDATA|IMPORTHTML|IMPORTRANGE|IMAGE)\s*\(|\||!\s*'?[A-Za-z]:\\/i
function worksheet (cells) {
  const vals = computeAll(cells)
  const ws = {}
  const sp = spills(vals)
  // Übergelaufene Werte als Teil einer Array-Formel (Excel zeigt sie als {=…})
  for (const k of Object.keys(vals)) {
    if (k in cells || !parseRef(k)) continue
    const v = vals[k]
    ws[k] = isErr(v) ? { t: 'e', w: String(v.value) } : typeof v === 'number' ? { t: 'n', v } : typeof v === 'boolean' ? { t: 'b', v } : { t: 's', v: String(v ?? '') }
  }
  for (const [k, raw] of Object.entries(cells)) {
    if (!parseRef(k)) continue
    const v = vals[k]
    const cell = {}
    if (isErr(v)) { cell.t = 'e'; cell.w = String(v.value) } else if (typeof v === 'number') { cell.t = 'n'; cell.v = v } else if (typeof v === 'boolean') { cell.t = 'b'; cell.v = v } else { cell.t = 's'; cell.v = String(v ?? '') }
    // Formeln, die in Excel ins Netz gehen oder Programme starten (DDE), nur als Wert exportieren
    if (String(raw).startsWith('=') && !RISKY.test(String(raw))) cell.f = excelFormula(raw)
    if (sp[k.toUpperCase()]) cell.F = sp[k.toUpperCase()]
    ws[k.toUpperCase()] = cell
  }
  const { mc, mr } = bounds(vals)
  ws['!ref'] = `A1:${colName(mc)}${mr + 1}`
  return ws
}

// Pivots kommen als eigene Blätter mit Werten dazu (Diagramme kann SheetJS CE nicht schreiben).
export function toXlsx (cells, title = 'Tabelle', views = [], selects = {}, formats = {}) {
  const wb = XLSX.utils.book_new()
  const main = safeSheetName(title)
  XLSX.utils.book_append_sheet(wb, worksheet(cells), main)
  const vals = views.some(v => v.kind === 'pivot') ? computeAll(cells) : null
  const used = new Set([main])
  views.filter(v => v.kind === 'pivot').forEach((v, i) => {
    const p = pivotTable(vals, v)
    if (p.error) return
    let name = safeSheetName(v.title || `Pivot ${i + 1}`)
    for (let n = 2; used.has(name); n++) name = safeSheetName(`${v.title || 'Pivot'} ${n}`)
    used.add(name)
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([p.header, ...p.rows]), name)
  })
  const rules = [...byColumn(selects).values()]
  // Listen, die nicht als Text in die Regel passen (Excel: 255 Zeichen, kein Komma), stehen auf einem eigenen Blatt
  const long = rules.filter(r => !inlineList(r))
  let listName
  if (long.length) {
    listName = 'Auswahllisten'
    for (let n = 2; used.has(listName); n++) listName = `Auswahllisten ${n}`
    const rows = Array.from({ length: Math.max(...long.map(r => r.options.length)) }, (_, i) => long.map(r => r.options[i]?.text ?? null))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), listName)
  }
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true })
  // Reihenfolge im Blatt ist vorgeschrieben: erst bedingte Formatierung, dann Datenüberprüfung
  const cond = formatList(formats).filter(r => ![r.a, r.b].some(x => String(x).startsWith('=') && RISKY.test(x)))
  if (!rules.length && !cond.length) return buf
  const zip = unzipSync(new Uint8Array(buf))
  if (rules.length) addValidations(zip, rules, long, listName)
  if (cond.length) addFormats(zip, cond)
  return Buffer.from(zipSync(zip))
}

// ---------- Auswahl-Spalten als Excel-Datenüberprüfung ----------
// SheetJS CE liest und schreibt keine Datenüberprüfung, deshalb direkt im XML des Blatts.
const EXCEL_ROWS = 1048576
const xesc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const xun = s => String(s).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
function inlineList (rule) {
  const t = rule.options.map(o => o.text).join(',')
  return t.length <= 255 && !rule.options.some(o => /[,"]/.test(o.text)) ? `"${t}"` : null
}
const MAIN_SHEET = 'xl/worksheets/sheet1.xml' // die Tabelle ist immer das erste Blatt
const afterData = (zip, xml) => { zip[MAIN_SHEET] = strToU8(strFromU8(zip[MAIN_SHEET]).replace('</sheetData>', () => '</sheetData>' + xml)) }
function addValidations (zip, rules, long, listName) {
  const dv = rules.map(r => {
    const i = long.indexOf(r)
    const f = i < 0 ? inlineList(r) : `'${listName}'!$${colName(i)}$1:$${colName(i)}$${r.options.length}`
    const c = colName(r.col)
    return `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="Auswahl" error="Bitte einen Wert aus der Liste wählen." sqref="${c}${r.from + 1}:${c}${EXCEL_ROWS}"><formula1>${xesc(f)}</formula1></dataValidation>`
  })
  afterData(zip, `<dataValidations count="${dv.length}">${dv.join('')}</dataValidations>`)
}

// ---------- Bedingte Formatierung ----------
// Die Farben stehen als „dxf“ in styles.xml, die Regeln verweisen über deren Nummer darauf.
function addFormats (zip, rules) {
  const dxfs = rules.map(r => `<dxf>${r.bold ? '<font><b/></font>' : ''}<fill><patternFill patternType="solid"><fgColor rgb="FF${excelFill(r.c)}"/><bgColor rgb="FF${excelFill(r.c)}"/></patternFill></fill></dxf>`)
  zip['xl/styles.xml'] = strToU8(strFromU8(zip['xl/styles.xml']).replace(/<dxfs count="0"\s*(?:\/>|><\/dxfs>)/, () => `<dxfs count="${dxfs.length}">${dxfs.join('')}</dxfs>`))
  afterData(zip, rules.map((r, i) => `<conditionalFormatting sqref="${excelArea(r)}"><cfRule type="expression" dxfId="${i}" priority="${i + 1}" stopIfTrue="1"><formula>${xesc(excelCondition(r))}</formula></cfRule></conditionalFormatting>`).join(''))
}
const attrOf = (tag, a) => { const m = new RegExp(`\\s${a}="([^"]*)"`).exec(' ' + tag); return m ? xun(m[1]) : undefined }
// Regeln eines xlsx-Blatts: { formats, notes }
function readFormats (buf, sheet) {
  const formats = {}; const notes = []
  const u8 = new Uint8Array(buf)
  if (u8[0] !== 0x50 || u8[1] !== 0x4b) return { formats, notes }
  const meta = unzipSync(u8, { filter: f => ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml'].includes(f.name) })
  const file = sheetFile(meta, sheet)
  const raw = file && unzipSync(u8, { filter: f => f.name === file })[file]
  if (!raw) return { formats, notes }
  const styles = meta['xl/styles.xml'] ? strFromU8(meta['xl/styles.xml']) : ''
  const dxfs = (/<(?:\w+:)?dxfs[^>]*>([\s\S]*?)<\/(?:\w+:)?dxfs>/.exec(styles)?.[1] || '').split(/<\/(?:\w+:)?dxf>/)
  const found = []; let skipped = 0
  for (const block of strFromU8(raw).matchAll(/<(?:\w+:)?conditionalFormatting\s([^>]*[^/>])>([\s\S]*?)<\/(?:\w+:)?conditionalFormatting>/g)) {
    const areas = (attrOf(block[1], 'sqref') || '').split(/\s+/).filter(Boolean)
    for (const m of block[2].matchAll(/<(?:\w+:)?cfRule\s([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?cfRule>)/g)) {
      const f = [...(m[2] || '').matchAll(/<(?:\w+:)?formula>([\s\S]*?)<\/(?:\w+:)?formula>/g)].map(x => xun(x[1]))
      found.push({ areas, tag: m[1], f, prio: Number(attrOf(m[1], 'priority')) || 0 })
    }
  }
  found.sort((a, b) => a.prio - b.prio)
  for (const { areas, tag, f } of found) {
    const type = attrOf(tag, 'type'); const text = attrOf(tag, 'text')
    const dxf = dxfs[Number(attrOf(tag, 'dxfId') ?? -1)] || ''
    // Füllung zählt, sonst die Schriftfarbe; Designfarben ohne Farbwert werden grau
    const rgb = /<(?:\w+:)?bgColor\s[^>]*rgb="(?:[0-9A-F]{2})?([0-9A-F]{6})"/i.exec(dxf)?.[1] ?? /<(?:\w+:)?color\s[^>]*rgb="(?:[0-9A-F]{2})?([0-9A-F]{6})"/i.exec(dxf)?.[1]
    for (const [i, a] of areas.entries()) {
      const area = parseArea(a.replace(/\d+$/, n => Math.min(Number(n), MAX_ROWS)))
      if (!area) { skipped++; continue }
      if (new RegExp(`${EXCEL_ROWS}$`).test(a)) area.r2 = null
      // Bei mehreren Bereichen beziehen sich Formeln auf den ersten
      const cond = i > 0 && type === 'expression' ? null
        : type === 'cellIs' ? (i > 0 && f.some(x => /[A-Z]\$?\d/i.test(x)) ? null : fromExcelCell(attrOf(tag, 'operator'), f[0], f[1]))
        : type === 'expression' && f[0] ? fromExcelFormula(f[0], area)
        : { containsText: text && { op: 'contains', a: text }, notContainsText: text && { op: 'lacks', a: text }, beginsWith: text && { op: 'starts', a: text }, containsBlanks: { op: 'empty' }, notContainsBlanks: { op: 'filled' }, duplicateValues: { op: 'duplicate' } }[type]
      const r = cond && Object.keys(formats).length < MAX_FORMATS ? cleanFormat({ ...area, ...cond, c: rgb ? nearestColor(rgb) : 4, bold: /<(?:\w+:)?b(?:\s+val="(?:1|true)")?\s*\/>/.test(dxf), o: Object.keys(formats).length }) : null
      if (r?.rule) formats[r.rule.id] = r.rule; else skipped++
    }
  }
  if (Object.keys(formats).length) notes.push('Bedingte Formatierung aus Excel übernommen, mit den nächstliegenden Farben von hier.')
  if (skipped) notes.push(`${skipped} Regeln der bedingten Formatierung ließen sich nicht übernehmen.`)
  return { formats, notes }
}

// Pfad der XML-Datei eines Blatts über workbook.xml und seine Verweise
function sheetFile (files, name) {
  const wb = files['xl/workbook.xml'] ? strFromU8(files['xl/workbook.xml']) : ''
  const rels = files['xl/_rels/workbook.xml.rels'] ? strFromU8(files['xl/_rels/workbook.xml.rels']) : ''
  const attr = (tag, a) => xun(new RegExp(`\\s${a}="([^"]*)"`).exec(tag)?.[1] ?? '')
  const tag = (wb.match(/<(?:\w+:)?sheet\s[^>]*>/g) || []).find(t => attr(t, 'name') === name)
  const rel = tag && (rels.match(/<Relationship\s[^>]*>/g) || []).find(t => attr(t, 'Id') === attr(tag, 'r:id'))
  const target = rel && attr(rel, 'Target')
  return target ? (target.startsWith('/') ? target.slice(1) : 'xl/' + target) : null
}
// Auswahllisten eines xlsx-Blatts: { selects, notes }. Excel erlaubt sie je Bereich, CollabHub je Spalte ab einer Zeile.
function readValidations (buf, wb, sheet) {
  const selects = {}; const notes = []
  const u8 = new Uint8Array(buf)
  if (u8[0] !== 0x50 || u8[1] !== 0x4b) return { selects, notes }
  const meta = unzipSync(u8, { filter: f => f.name === 'xl/workbook.xml' || f.name === 'xl/_rels/workbook.xml.rels' })
  const file = sheetFile(meta, sheet)
  const raw = file && unzipSync(u8, { filter: f => f.name === file })[file]
  if (!raw) return { selects, notes }
  let skipped = 0
  const taken = new Set()
  for (const m of strFromU8(raw).matchAll(/<(?:\w+:)?dataValidation\s([^>]*[^/>])>([\s\S]*?)<\/(?:\w+:)?dataValidation>/g)) {
    if (!/\stype="list"/.test(' ' + m[1])) continue
    const f = xun(/<(?:\w+:)?formula1>([\s\S]*?)<\/(?:\w+:)?formula1>/.exec(m[2])?.[1] ?? '').trim()
    const sq = (/<xm:sqref>([^<]*)</.exec(m[2])?.[1] ?? /\ssqref="([^"]*)"/.exec(' ' + m[1])?.[1] ?? '').split(/\s+/).filter(Boolean)
    const options = listValues(f.replace(/^<xm:f>([\s\S]*)<\/xm:f>$/, '$1'), wb, sheet)
    if (!options) { skipped++; continue }
    for (const part of sq) {
      const [a, b] = part.replace(/\$/g, '').split(':'); const p = parseRef(a)
      const q = parseRef(String(b || a).replace(/\d+$/, n => Math.min(Number(n), MAX_ROWS))) // Excel reicht bis Zeile 1048576
      if (!p || !q || q[0] - p[0] > 51) { skipped++; continue }
      for (let c = p[0]; c <= q[0]; c++) {
        if (taken.has(c)) { skipped++; continue }
        // Ganze Spalte markiert: eine Überschrift in Zeile 1 gehört nicht zur Auswahl
        const head = p[1] === 0 ? wb.Sheets[sheet][colName(c) + '1']?.v : undefined
        const r = cleanSelect({ col: c, from: head != null && !options.includes(String(head)) ? 1 : p[1], options })
        if (r.error) { skipped++; continue }
        taken.add(c); selects[r.rule.id] = r.rule
      }
    }
  }
  if (Object.keys(selects).length) notes.push('Auswahllisten aus Excel übernommen. Sie gelten hier ab ihrer ersten Zeile für die ganze Spalte.')
  if (skipped) notes.push(`${skipped} Auswahllisten ließen sich nicht übernehmen.`)
  return { selects, notes }
}
// Werte einer Excel-Liste: "a,b,c" oder ein Zellbereich, auch auf einem anderen Blatt
function listValues (f, wb, sheet) {
  const text = /^"([\s\S]*)"$/.exec(f)
  if (text) return [...new Set(text[1].split(',').map(s => s.trim()).filter(Boolean))]
  const m = /^(?:'((?:[^']|'')+)'|([^'!]+))?!?(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)$/i.exec(f)
  if (!m) return null
  const ws = wb.Sheets[m[1]?.replace(/''/g, "'") ?? m[2] ?? sheet]
  const r = parseSheetRange(m[3].replace(/\$/g, ''))
  if (!ws || !r || (r.c2 - r.c1 + 1) * (r.r2 - r.r1 + 1) > 1000) return null
  const out = new Set()
  for (let y = r.r1; y <= r.r2; y++) for (let x = r.c1; x <= r.c2; x++) { const v = ws[colName(x) + (y + 1)]?.v; if (v != null && String(v).trim()) out.add(String(v).trim()) }
  return out.size ? [...out] : null
}

// Anfangsinhalt für createDoc aus Zellen, Auswahl-Spalten und bedingter Formatierung
const some = o => o && Object.keys(o).length > 0
export const initial = ({ cells, selects, formats }) => ({ ...cells, ...(some(selects) ? { __selects: selects } : {}), ...(some(formats) ? { __formats: formats } : {}) })

// Text, der in Excel/LibreOffice als Formel starten würde (=, +, -, @, Tab, CR), bekommt ein ' davor
// (CSV-Injection, OWASP). Zahlen bleiben Zahlen.
export const csvSafe = v => typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v
export function toCsv (cells) {
  const vals = computeAll(cells)
  const q = s => /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  // Nur belegte Zellen durchgehen (nicht das ganze Rechteck)
  const byRow = new Map(); let mc = 0; let mr = -1
  for (const [k, v] of Object.entries(vals)) {
    const p = parseRef(k); if (!p) continue
    if (!byRow.has(p[1])) byRow.set(p[1], [])
    byRow.get(p[1]).push([p[0], v]); mc = Math.max(mc, p[0]); mr = Math.max(mr, p[1])
  }
  const empty = ','.repeat(mc)
  const lines = []
  for (let r = 0; r <= mr; r++) {
    const got = byRow.get(r)
    if (!got) { lines.push(empty); continue }
    const row = new Array(mc + 1).fill('')
    for (const [c, v] of got) row[c] = q(v == null ? '' : isErr(v) ? String(v.value) : String(csvSafe(v)))
    lines.push(row.join(','))
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

const safeSheetName = t => (String(t).replace(/[\\/?*[\]:]/g, ' ').trim() || 'Tabelle').slice(0, 31)

// Liest xlsx, xls, ods oder csv. Ergebnis: { cells, sheets: [Namen], sheet: genutztes Blatt, notes: [Hinweise] }
export function fromFile (buf, name = '', sheetName) {
  if (/\.(csv|tsv|txt)$/i.test(name)) return fromCsv(buf.toString('utf8'))
  checkZip(buf)
  const wb = XLSX.read(buf, { type: 'buffer', cellFormula: true, cellNF: true, cellDates: false })
  const sheet = sheetName && wb.SheetNames.includes(sheetName) ? sheetName : wb.SheetNames[0]
  const ws = wb.Sheets[sheet]
  const notes = []
  if (wb.SheetNames.length > 1) notes.push(`Die Datei hat ${wb.SheetNames.length} Blätter; übernommen wurde „${sheet}“.`)
  const cells = {}
  let n = 0
  for (const [k, c] of Object.entries(ws || {})) {
    if (k[0] === '!') continue
    if (++n > MAX_IMPORT_CELLS) { notes.push(`Nur die ersten ${MAX_IMPORT_CELLS} Zellen übernommen.`); break }
    let raw
    if (c.f) raw = '=' + c.f.replace(/_xl(fn|ws)\./g, '')
    else if (c.t === 'n' && c.z && XLSX.SSF.is_date(c.z)) raw = c.w ?? String(c.v)
    else if (c.t === 'n') raw = String(c.v)
    else if (c.t === 'b') raw = c.v ? 'TRUE' : 'FALSE'
    else if (c.t === 'e') raw = c.w ?? '#N/A'
    else raw = c.v == null ? '' : String(c.v)
    if (raw !== '') cells[k] = raw
  }
  if (ws?.['!merges']?.length) notes.push('Verbundene Zellen wurden aufgelöst.')
  let selects = {}
  try { const v = readValidations(buf, wb, sheet); selects = v.selects; notes.push(...v.notes) } catch { notes.push('Auswahllisten ließen sich nicht lesen.') }
  let formats = {}
  try { const v = readFormats(buf, sheet); formats = v.formats; notes.push(...v.notes) } catch { notes.push('Bedingte Formatierung ließ sich nicht lesen.') }
  return { cells, selects, formats, sheets: wb.SheetNames, sheet, notes }
}

const stripBom = s => s.replace(/^\uFEFF/, '')
function detectDelimiter (text) {
  const line = stripBom(text).split(/\r?\n/, 1)[0] || ''
  const counts = [';', ',', '\t'].map(d => [d, line.split(d).length])
  counts.sort((a, b) => b[1] - a[1])
  return counts[0][1] > 1 ? counts[0][0] : ','
}

// CSV selbst lesen: Anführungszeichen nach RFC 4180; eine Formel mit offenen Klammern
// (z. B. =WENN(A1>1;"ja";"nein") in einer Datei mit ";") wird über Trennzeichen hinweg zusammengehalten.
export function fromCsv (text) {
  text = stripBom(text)
  const d = detectDelimiter(text)
  const rows = []; let row = []; let cell = ''; let q = false; let depth = 0; let inStr = false
  const endCell = () => { row.push(cell); cell = ''; depth = 0; inStr = false }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += ch; continue }
    if (ch === '"' && cell === '') { q = true; continue }
    if (cell.startsWith('=') || (cell === '' && ch === '=')) {
      if (ch === '"') inStr = !inStr
      else if (!inStr && ch === '(') depth++
      else if (!inStr && ch === ')') depth = Math.max(0, depth - 1)
      if ((depth > 0 || inStr) && ch === d) { cell += ch; continue }
    }
    if (ch === d) { endCell(); continue }
    if (ch === '\r') continue
    if (ch === '\n') { endCell(); rows.push(row); row = []; continue }
    cell += ch
  }
  if (cell !== '' || row.length) { endCell(); rows.push(row) }
  const cells = {}; const notes = []; let n = 0
  rows.forEach((r, ri) => r.forEach((v, ci) => {
    if (v === '') return
    if (++n > MAX_IMPORT_CELLS) return
    cells[colName(ci) + (ri + 1)] = v
  }))
  if (n > MAX_IMPORT_CELLS) notes.push(`Nur die ersten ${MAX_IMPORT_CELLS} Zellen übernommen.`)
  return { cells, sheets: ['CSV'], sheet: 'CSV', notes }
}

// Werte eines Bereichs als Markdown-Tabelle (für Folien: Tabelle oder Diagramm aus einer Tabelle)
export const RANGE_MAX_ROWS = 50
export const RANGE_MAX_COLS = 8
export function rangeMarkdown (cells, range) {
  const r = parseSheetRange(range)
  if (!r) throw new Error(`Ungültiger Bereich „${range}“. Beispiel: A1:C6`)
  const vals = computeAll(cells)
  const c2 = Math.min(r.c2, r.c1 + RANGE_MAX_COLS - 1); const r2 = Math.min(r.r2, r.r1 + RANGE_MAX_ROWS)
  const cell = (c, row) => { const v = vals[colName(c) + (row + 1)]; return v == null ? '' : display(v).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ') }
  const rows = []
  for (let row = r.r1; row <= r2; row++) { const line = []; for (let c = r.c1; c <= c2; c++) line.push(cell(c, row)); rows.push(line) }
  while (rows.length > 1 && rows[rows.length - 1].every(v => v === '')) rows.pop()
  if (!rows.some(l => l.some(v => v !== ''))) throw new Error('Der Bereich ist leer.')
  const fmt = l => `| ${l.join(' | ')} |`
  return [fmt(rows[0]), fmt(rows[0].map(() => '---')), ...rows.slice(1).map(fmt)].join('\n')
}
