// Bedingte Formatierung in Tabellen: Regeln, Verschieben, Excel, Agenten-Werkzeug, Versionen
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { computeAll } from '../shared/formula.js'
import { cleanFormat, parseArea, areaText, formatMap, formatList, shiftFormats, formatText, excelCondition, fromExcelFormula, nearestColor, excelFill, FORMAT_OPS } from '../shared/sheetformat.js'
import { moveFormula } from '../shared/sheetops.js'
import { toXlsx, fromFile } from '../server/sheetio.js'
import { startServer, session, loginLink, mcpClient } from './helpers.mjs'

const rule = o => { const r = cleanFormat({ range: 'A1:A9', ...o }); assert.equal(r.error, undefined, r.error); return r.rule }
const hits = (cells, o) => [...formatMap(computeAll(cells), [rule(o)]).keys()].sort().join(' ')
const col = (...v) => Object.fromEntries(v.map((x, i) => ['A' + (i + 1), x]))
const inDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}` }

test('Bereich: fest, offen, ganze Spalten, Unsinn', () => {
  assert.deepEqual(parseArea('b2:$D$9'), { c1: 1, r1: 1, c2: 3, r2: 8 })
  assert.deepEqual(parseArea('B2:B'), { c1: 1, r1: 1, c2: 1, r2: null }); assert.deepEqual(parseArea('D:B'), { c1: 1, r1: 0, c2: 3, r2: null })
  for (const t of ['B2:B9', 'B2:D', 'C3']) assert.equal(areaText(parseArea(t)), t)
  for (const t of ['', 'B', '2:3', 'B0', 'B2:3', 'ZZZ1']) assert.equal(parseArea(t), null, t)
})

test('Regel prüfen: fehlende und falsche Angaben', () => {
  for (const o of [{ range: 'x', op: 'empty' }, { op: 'quatsch' }, { op: 'constructor' }, { op: 'gt' }, { op: 'gt', a: 'viel' }, { op: 'between', a: '1' }, { op: 'before', a: '31.02.2026' }, { op: 'formula', a: 'A1>2' }, { op: 'empty', by: 999 }]) assert.ok(cleanFormat({ range: 'A1:A9', ...o }).error, JSON.stringify(o))
})

test('Bedingungen: Zahlen, Text, leer, doppelt, Fehler', () => {
  const n = col('5', '10', '1,5', 'zehn', '', '=1/0', '50%')
  assert.equal(hits(n, { op: 'gt', a: '5' }), 'A2'); assert.equal(hits(n, { op: 'ge', a: '5' }), 'A1 A2')
  assert.equal(hits(n, { op: 'lt', a: '1,6' }), 'A3 A7', 'leere Zellen und Text zählen nicht als 0'); assert.equal(hits(n, { op: 'le', a: '50 %' }), 'A7')
  assert.equal(hits(n, { op: 'between', a: '10', b: '2' }), 'A1 A2', 'Reihenfolge egal')
  assert.equal(hits(n, { op: 'gt', a: '=A2', range: 'A1:A6' }), 'A2', 'Formel als Vergleichswert rückt je Zelle mit')
  assert.equal(hits(n, { op: 'gt', a: '=$A$1' }), 'A2')
  const t = col('Offen', 'offen ', 'In Arbeit', '', '7', '7')
  assert.equal(hits(t, { op: 'eq', a: 'OFFEN' }), 'A1 A2'); assert.equal(hits(t, { op: 'ne', a: 'offen' }), 'A3 A5 A6')
  assert.equal(hits(t, { op: 'contains', a: 'arb' }), 'A3'); assert.equal(hits(t, { op: 'lacks', a: 'o' }), 'A3 A5 A6'); assert.equal(hits(t, { op: 'starts', a: 'in' }), 'A3')
  assert.equal(hits(t, { op: 'duplicate' }), 'A1 A2 A5 A6'); assert.equal(hits(t, { op: 'eq', a: '7' }), 'A5 A6')
  assert.equal(hits(t, { op: 'empty' }), 'A4 A7 A8 A9'); assert.equal(hits(t, { op: 'empty', range: 'A1:A' }), 'A4', 'offener Bereich endet mit den Daten')
  assert.equal(hits(t, { op: 'filled' }), 'A1 A2 A3 A5 A6')
})

test('Datum: heute, Abstand, feste Tage', () => {
  const d = col(inDays(-1), inDays(0), inDays(3), 'bald', '', '2020-01-01', '=HEUTE()-1')
  assert.equal(hits(d, { op: 'before', a: 'heute' }), 'A1 A6 A7'); assert.equal(hits(d, { op: 'after', a: 'heute' }), 'A3')
  assert.equal(hits(d, { op: 'after', a: 'heute + 3' }), ''); assert.equal(hits(d, { op: 'before', a: '1.2.2020' }), 'A6')
  assert.equal(hits(d, { op: 'before', a: '=HEUTE()+4' }).includes('A3'), true)
  assert.equal(hits(d, { op: 'between', a: '01.01.2020', b: '31.12.2020' }), 'A6')
})

test('Ganze Zeile, eigene Formel, erste passende Regel gewinnt', () => {
  const c = { A1: 'x', B1: 'Offen', A2: 'y', B2: 'Zu', A3: '3', B3: '2' }
  assert.equal(hits(c, { range: 'A1:B', by: 1, op: 'eq', a: 'zu' }), 'A2 B2')
  assert.equal(hits(c, { range: 'A1:B3', op: 'formula', a: '=$A1>$B1' }), 'A1 A3 B1 B3')
  assert.equal(hits(c, { range: 'A3', op: 'formula', a: '=UND(A3>2;B3<3)' }), 'A3')
  const a = rule({ op: 'gt', a: '1', c: 7, o: 1 }); const b = rule({ op: 'gt', a: '4', c: 0, o: 0 })
  const m = formatMap(computeAll(col('3', '9')), { [a.id]: a, [b.id]: b })
  assert.equal(m.get('A1').c, 7); assert.equal(m.get('A2').c, 0)
  assert.deepEqual(formatList({ x: null, y: { op: 'constructor' }, [a.id]: a, [b.id]: b }).map(r => r.id), [b.id, a.id])
})

test('Formeln versetzen, Zeilen und Spalten einfügen und löschen', () => {
  assert.equal(moveFormula('=A1+$A1+A$1+"A1"+SUM(B2:C3)', 1, 2), '=B3+$A3+B$1+"A1"+SUM(C4:D5)'); assert.equal(moveFormula('=A1', 0, -1), '=#BEZUG!')
  const at = (o, axis, pos, n) => { const r = rule(o); const d = shiftFormats({ [r.id]: r }, axis, pos, n); return d.del.length ? null : d.set[r.id] || r }
  const v = { range: 'B2:B9', op: 'gt', a: '1' }
  assert.equal(areaText(at(v, 'row', 0, 1)), 'B3:B10'); assert.equal(areaText(at(v, 'row', 1, 1)), 'B2:B10', 'neue erste Zeile gehört dazu'); assert.equal(areaText(at(v, 'row', 9, 1)), 'B2:B9')
  assert.equal(areaText(at(v, 'row', 0, -3)), 'B1:B6'); assert.equal(areaText(at(v, 'row', 7, -9)), 'B2:B7'); assert.equal(at(v, 'row', 0, -20), null)
  assert.equal(areaText(at({ ...v, range: 'B2:B' }, 'row', 0, 2)), 'B4:B'); assert.equal(areaText(at(v, 'col', 0, 1)), 'C2:C9'); assert.equal(at(v, 'col', 1, -1), null)
  const w = { range: 'A2:D9', by: 2, op: 'filled' }
  assert.equal(at(w, 'col', 1, 1).by, 3); assert.equal(at(w, 'col', 2, -1), null); assert.equal(at(w, 'col', 0, -1).by, 1)
  const f = { range: 'B2:B9', op: 'formula', a: '=B2>$C$1' }
  let r = at(f, 'row', 0, 1); assert.deepEqual([areaText(r), r.a], ['B3:B10', '=B3>$C$2'])
  r = at(f, 'row', 1, -1); assert.deepEqual([areaText(r), r.a], ['B2:B8', '=B2>$C$1'])
})

const OPS = [{ op: 'gt', a: '1,5' }, { op: 'ge', a: '2' }, { op: 'lt', a: '-3' }, { op: 'le', a: '0' }, { op: 'between', a: '1', b: '3' }, { op: 'eq', a: 'A "b", c' }, { op: 'eq', a: '5' }, { op: 'ne', a: 'x' }, { op: 'ne', a: '4' },
  { op: 'contains', a: 'a*b?' }, { op: 'lacks', a: 'x)' }, { op: 'starts', a: 'Ab' }, { op: 'before', a: 'heute' }, { op: 'after', a: 'heute+7' }, { op: 'before', a: '31.01.2027' }, { op: 'gt', a: '31.01.2027' }, { op: 'ge', a: '31.01.2027' },
  { op: 'between', a: '01.01.2027', b: '31.01.2027' }, { op: 'empty' }, { op: 'filled' }, { op: 'duplicate' }, { op: 'formula', a: '=$B2>MAX(C2,1)' }]
test('Excel-Bedingung und zurück', () => {
  assert.equal(new Set(OPS.map(o => o.op)).size, Object.keys(FORMAT_OPS).length, 'jede Bedingung geprüft')
  for (const range of ['C2:C9', 'A2:D']) for (const o of OPS) {
    const r = rule({ range, by: range === 'A2:D' ? 2 : null, ...o })
    const x = excelCondition(r); const got = fromExcelFormula(x, r)
    const want = o.op === 'gt' && o.a.includes('.') ? 'after' : o.op // Datum mit > ist dasselbe wie „Datum nach“
    assert.deepEqual([got.op, got.a || '', got.b || '', got.by], [want, r.a, r.b, r.by], `${o.op}: ${x}`)
  }
  assert.deepEqual(fromExcelFormula('$C2="Erledigt"', rule({ range: 'A2:D9', op: 'empty' })), { op: 'eq', a: 'Erledigt', by: 2 })
  assert.equal(fromExcelFormula('$C$2="x"', rule({ range: 'A2:D9', op: 'empty' })).op, 'formula')
  for (let c = 0; c < 8; c++) assert.equal(nearestColor(excelFill(c)), c, 'Farbe ' + c)
  assert.deepEqual(['FFC7CE', 'FFEB9C', 'C6EFCE', 'FFFFFF'].map(nearestColor), [7, 5, 0, 4], 'Excels Standardfarben')
  assert.equal(formatText(rule({ range: 'A2:D', by: 2, op: 'eq', a: 'Erledigt' })), 'ganze Zeile, wenn C gleich „Erledigt“')
})

const file = (cells, rules) => toXlsx(cells, 'T', [], {}, Object.fromEntries(rules.map((x, o) => [x.id, { ...x, o }])))
test('Excel: Regeln gehen hinaus und kommen zurück', () => {
  const rules = OPS.map((o, i) => rule({ range: i % 2 ? 'C2:C9' : 'A2:D', by: i % 2 ? null : 2, c: i % 8, bold: i % 3 === 0, ...o }))
  const buf = file({ A1: 'x', C2: '4' }, rules)
  const z = unzipSync(new Uint8Array(buf)); const xml = strFromU8(z['xl/worksheets/sheet1.xml'])
  assert.ok(xml.indexOf('</sheetData><conditionalFormatting') > 0); assert.match(strFromU8(z['xl/styles.xml']), new RegExp(`<dxfs count="${OPS.length}">`))
  const r = fromFile(buf, 'x.xlsx')
  const strip = ({ id, o, op, ...x }) => ({ ...x, op: op === 'after' ? 'gt' : op })
  assert.deepEqual(formatList(r.formats).map(strip), rules.map(strip)); assert.equal(r.cells.C2, '4')
  // Formeln, die ins Netz gehen, bleiben draußen; ohne Regeln keine Spuren in der Datei
  assert.ok(!strFromU8(unzipSync(new Uint8Array(file({ A1: '1' }, [rule({ op: 'formula', a: '=WEBSERVICE("http://x")' })])))['xl/worksheets/sheet1.xml']).includes('conditionalFormatting'))
  const both = toXlsx({ A1: 'x' }, 'T', [], { s1: { id: 's1', col: 0, from: 1, options: [{ text: 'ja', c: 0 }] } }, { f1: rule({ op: 'filled' }) })
  assert.match(strFromU8(unzipSync(new Uint8Array(both))['xl/worksheets/sheet1.xml']), /<\/conditionalFormatting><dataValidations/)
})
test('Excel: Regeln, die Excel selbst schreibt', () => {
  const z = unzipSync(new Uint8Array(file({ A1: 'x' }, [])))
  const set = (f, a, b) => { z[f] = strToU8(strFromU8(z[f]).replace(a, () => b)) }
  set('xl/styles.xml', '<dxfs count="0"/>', '<dxfs count="2"><dxf><font><color rgb="FF9C0006"/></font><fill><patternFill><bgColor rgb="FFFFC7CE"/></patternFill></fill></dxf><dxf><font><b/><i val="0"/><color rgb="FF006100"/></font></dxf></dxfs>')
  const cf = (sq, type, attrs, f = []) => `<conditionalFormatting sqref="${sq}"><cfRule type="${type}" ${attrs}>${f.map(x => `<formula>${x}</formula>`).join('')}</cfRule></conditionalFormatting>`
  set('xl/worksheets/sheet1.xml', '</sheetData>', '</sheetData>' + cf('B2:B9 D2', 'cellIs', 'dxfId="0" priority="2" operator="greaterThan"', ['2.5']) + cf('C1:C1048576', 'containsText', 'dxfId="1" priority="1" operator="containsText" text="a &amp; b"', ['x']) +
    cf('A2:D9', 'expression', 'dxfId="0" priority="3"', ['$C2=&quot;zu&quot;']) + cf('E1:E9', 'colorScale', 'priority="4"') + '<conditionalFormatting sqref="F1:F9"><cfRule type="duplicateValues" dxfId="0" priority="5"/></conditionalFormatting>')
  const r = fromFile(Buffer.from(zipSync(z)), 'x.xlsx')
  assert.deepEqual(formatList(r.formats).map(x => [areaText(x), x.op, x.a, x.by, x.c, x.bold]), [
    ['C1:C', 'contains', 'a & b', null, 0, true], ['B2:B9', 'gt', '2,5', null, 7, false], ['D2', 'gt', '2,5', null, 7, false], ['A2:D9', 'eq', 'zu', 2, 7, false], ['F1:F9', 'duplicate', '', null, 7, false]])
  assert.match(r.notes.join(' '), /1 Regeln/)
})

let srv, s, call
before(async () => { srv = await startServer(); s = await session(srv, await loginLink(srv.base)); call = mcpClient(srv, await s.agentKey('Claude')) })
after(() => srv?.stop())

test('Agent: Regel anlegen, ändern, ordnen, verschieben, kopieren, wiederherstellen', async () => {
  const { id } = (await call('create', { kind: 'sheet', title: 'Noten', cells: { A1: 'Name', B1: 'Note', A2: 'Ada', B2: 5, A3: 'Ben', B3: 2 } })).json
  assert.deepEqual((await call('sheet_format', { id })).json, [])
  let r = (await call('sheet_format', { id, range: 'B2:B', condition: 'ge', value: 5 })).json
  const first = r[0].id
  assert.deepEqual(r, [{ id: first, bereich: 'B2:B', bedingung: 'ge', wert: '5', farbe: 'rot', treffer: 1 }])
  r = (await call('sheet_format', { id, range: 'A2:B', condition: 'lt', value: '2,5', whole_row_by: 'B', color: 'grün', bold: true, position: 1 })).json
  assert.deepEqual([r[0].ganze_zeile_nach_spalte, r[0].farbe, r[0].fett, r[0].treffer, r[1].id], ['B', 'grün', true, 2, first])
  assert.equal((await call('sheet_format', { id, rule_id: first, value: 1 })).json[1].treffer, 2)
  assert.match((await call('read', { id })).text, /bedingte_formatierung/)
  for (const x of [{ range: 'B2:B' }, { range: 'quatsch', condition: 'empty' }, { rule_id: 'gibtsnicht', remove: true }, { remove: true }, { range: 'A1', condition: 'empty', whole_row_by: '7' }]) assert.ok((await call('sheet_format', { id, ...x })).isError, JSON.stringify(x))
  await call('sheet_structure', { id, op: 'insert_columns', at: 'A' })
  r = (await call('sheet_format', { id })).json
  assert.deepEqual([r[0].bereich, r[0].ganze_zeile_nach_spalte, r[1].bereich], ['B2:C', 'C', 'C2:C'])
  const copy = (await call('copy', { id })).json.id
  assert.equal((await call('sheet_format', { id: copy })).json.length, 2, 'Kopie hat die Regeln')
  const xlsx = Buffer.from(await (await s.req(`/d/${id}/export.xlsx`)).arrayBuffer())
  assert.equal(Object.keys(fromFile(xlsx, 'x.xlsx').formats).length, 2)
  assert.equal((await call('sheet_format', { id, rule_id: first, remove: true })).json.length, 1)
  const vs = (await call('history', { id })).json
  await call('restore', { id, v: vs.map(v => v.v).sort((x, y) => y - x)[1] })
  assert.equal((await call('sheet_format', { id })).json.length, 2, 'Wiederherstellen bringt die Regel zurück')
})
