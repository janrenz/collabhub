// Auswahl-Spalten in Tabellen: Regeln, Agenten-Werkzeuge, Excel, Versionen, öffentlicher Link
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import * as XLSX from '@e965/xlsx'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { cleanSelect, byColumn, fit, fitCells, misfits, renameCells, shiftSelects } from '../shared/sheetselect.js'
import { toXlsx, fromFile } from '../server/sheetio.js'
import { startServer, session, loginLink, mcpClient } from './helpers.mjs'

const rule = (o = {}) => cleanSelect({ col: 2, from: 1, options: ['Offen', 'In Arbeit', 'Erledigt'], ...o }).rule

test('Regel: aufräumen, doppelte und ungültige Werte ablehnen', () => {
  assert.deepEqual(rule({ options: [' Offen ', '', 'Zu'] }).options, [{ text: 'Offen', c: 0 }, { text: 'Zu', c: 1 }])
  for (const options of [[], ['', ' '], ['a', 'A'], ['=A1'], ['x'.repeat(101)], Array.from({ length: 101 }, (_, i) => 'w' + i)]) assert.ok(cleanSelect({ col: 0, options }).error, JSON.stringify(options).slice(0, 40))
  for (const x of [{ col: NaN }, { col: -1 }, { from: NaN }, { from: -1 }]) assert.ok(cleanSelect({ col: 0, options: ['a'], ...x }).error)
})

test('Werte: Schreibweise der Liste, leer und Formel erlaubt, anderes nicht', () => {
  const r = rule()
  assert.equal(fit(r, 'offen').value, 'Offen'); assert.equal(fit(r, '').value, ''); assert.equal(fit(r, '=A1').value, '=A1')
  assert.match(fit(r, 'Quatsch').error, /Möglich: Offen, In Arbeit, Erledigt/)
  assert.deepEqual(fitCells({ [r.id]: r }, { C1: 'Status', C2: 'erledigt', B2: 'frei' }).cells, { C1: 'Status', C2: 'Erledigt', B2: 'frei' })
  assert.match(fitCells({ [r.id]: r }, { C2: 'x' }).error, /^C2: /)
  assert.deepEqual(misfits(r, { C1: 'Status', C2: 'x', C3: 'Offen', C4: '=1' }), [{ cell: 'C2', value: 'x' }])
  assert.deepEqual(renameCells(r, { C1: 'Offen', C2: 'Offen', C3: 'Erledigt', D2: 'Offen' }, { Offen: 'Neu' }), { C2: 'Neu' })
})

test('Zeilen und Spalten einfügen und löschen: Regel zieht mit', () => {
  const r = rule({ from: 3 }); const s = { [r.id]: r }
  const at = (axis, pos, n) => { const d = shiftSelects(s, axis, pos, n); return d.del.length ? null : d.set[r.id] || r }
  assert.equal(at('col', 0, 2).col, 4); assert.equal(at('col', 2, 1).col, 3); assert.equal(at('col', 3, 1).col, 2)
  assert.equal(at('col', 0, -1).col, 1); assert.equal(at('col', 2, -1), null); assert.equal(at('col', 1, -2), null)
  assert.equal(at('row', 0, 2).from, 5); assert.equal(at('row', 3, 1).from, 3, 'eingefügt an der ersten Auswahl-Zeile'); assert.equal(at('row', 9, 1).from, 3)
  assert.equal(at('row', 0, -1).from, 2); assert.equal(at('row', 2, -4).from, 2)
})

const back = (cells, rules, title = 'T') => {
  const r = fromFile(toXlsx(cells, title, [], Object.fromEntries(rules.map(x => [x.id, x]))), 'x.xlsx')
  return { ...r, cols: byColumn(r.selects) }
}
test('Excel: Auswahl geht als Datenüberprüfung hinaus und kommt zurück', () => {
  const long = rule({ col: 3, options: ['Müller, Anna', 'A & B <c>', ...Array.from({ length: 40 }, (_, i) => `Langer Eintrag ${i}`)] })
  const { cells, cols, sheets } = back({ A1: 'Name', C1: 'Status', C2: 'Offen', D1: 'Person', D2: 'A & B <c>' }, [rule(), long], 'Auswahllisten')
  assert.equal(cells.C2, 'Offen')
  assert.deepEqual(cols.get(2).options.map(o => o.text), ['Offen', 'In Arbeit', 'Erledigt']); assert.equal(cols.get(2).from, 1)
  assert.deepEqual(cols.get(3).options.map(o => o.text), long.options.map(o => o.text))
  assert.deepEqual(sheets, ['Auswahllisten', 'Auswahllisten 2'])
})
test('Excel: ohne Auswahl bleibt die Datei frei davon; ganze Spalte mit Überschrift beginnt in Zeile 2', () => {
  const plain = toXlsx({ A1: 'x' }, 'T')
  assert.ok(!strFromU8(unzipSync(new Uint8Array(plain))['xl/worksheets/sheet1.xml']).includes('dataValidation'))
  const z = unzipSync(new Uint8Array(toXlsx({ A1: 'Status', A2: 'ja' }, 'T')))
  const f = 'xl/worksheets/sheet1.xml'
  z[f] = strToU8(strFromU8(z[f]).replace('</sheetData>', '</sheetData><dataValidations count="2"><dataValidation type="whole" sqref="B1"><formula1>1</formula1></dataValidation><dataValidation type="list" sqref="A1:A1048576"><formula1>"ja,nein"</formula1></dataValidation></dataValidations>'))
  const r = fromFile(Buffer.from(zipSync(z)), 'x.xlsx')
  const got = byColumn(r.selects).get(0)
  assert.equal(got.from, 1); assert.deepEqual(got.options.map(o => o.text), ['ja', 'nein'])
  assert.ok(XLSX.read(Buffer.from(zipSync(z))).SheetNames.length)
})

let srv, s, call
before(async () => { srv = await startServer(); s = await session(srv, await loginLink(srv.base)); call = mcpClient(srv, await s.agentKey('Claude')) })
after(() => srv?.stop())

test('Agent: Auswahl-Spalte anlegen, Werte prüfen, umbenennen, verschieben, kopieren, aufheben', async () => {
  const bad = await call('create', { kind: 'sheet', title: 'x', cells: { B2: 'nix' }, auswahl: { B: ['ja', 'nein'] } })
  assert.match(bad.text, /steht nicht in der Auswahl/)
  const { id } = (await call('create', { kind: 'sheet', title: 'Aufgaben', cells: { A1: 'Aufgabe', B1: 'Status', B2: 'offen' }, auswahl: { B: ['Offen', 'Erledigt'] } })).json
  let r = (await call('read', { id })).text
  assert.match(r, /auswahl_spalten/); assert.match(r, /"B2": "Offen"/)
  const no = await call('sheet_set', { id, cells: { A3: 'neu', B3: 'Quatsch' } })
  assert.match(no.text, /B3: .*Möglich: Offen, Erledigt/)
  assert.doesNotMatch((await call('read', { id })).text, /"A3"/, 'nichts halb geschrieben')
  await call('sheet_set', { id, cells: { B3: 'ERLEDIGT' } })
  r = (await call('sheet_select', { id, column: 'B', options: ['Neu', 'In Arbeit', 'Erledigt'], rename: { Offen: 'Neu' } })).json
  assert.deepEqual(r.auswahl_spalten.B, { ab_zeile: 2, werte: ['Neu', 'In Arbeit', 'Erledigt'] })
  assert.match((await call('read', { id })).text, /"B2": "Neu"/)
  r = (await call('sheet_select', { id, column: 'B', options: ['Neu'] })).json
  assert.match(r.hinweis, /1 vorhandene/); assert.deepEqual(r.auswahl_spalten.B.nicht_in_der_liste, ['B3: Erledigt'])
  await call('sheet_structure', { id, op: 'insert_columns', at: 'A' })
  assert.ok((await call('sheet_select', { id })).json.C)
  const copy = (await call('copy', { id })).json.id
  assert.ok((await call('sheet_select', { id: copy })).json.C, 'Kopie hat die Auswahl')
  assert.deepEqual((await call('sheet_select', { id, column: 'C', remove: true })).json.auswahl_spalten, {})
  assert.match((await call('sheet_select', { id, column: '7', options: ['a'] })).text, /Spalte wie/)
  // Die Version vor dem Aufheben bringt die Auswahl zurück
  const vs = (await call('history', { id })).json
  await call('restore', { id, v: vs.map(v => v.v).sort((x, y) => y - x)[1] })
  assert.ok((await call('sheet_select', { id })).json.C, 'Wiederherstellen bringt die Auswahl zurück')
})
