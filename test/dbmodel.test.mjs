import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanField, cleanValue, showValue, toCsv, orderedRecords, defaultFields } from '../shared/dbmodel.js'

test('Felder prüfen', () => {
  assert.ok(cleanField({ name: 'Status', type: 'select', options: ['a', 'b'] }, []).field)
  assert.ok(cleanField({ name: '', type: 'text' }, []).error)
  const f = defaultFields()
  assert.ok(cleanField({ name: f[0].name, type: 'text' }, f).error, 'doppelter Name')
})

test('Werte je Typ', () => {
  assert.equal(cleanValue({ type: 'number' }, '1250,5'), 1250.5)
  assert.equal(cleanValue({ type: 'checkbox' }, 'ja'), true)
  assert.equal(cleanValue({ type: 'date' }, '2027-01-15'), '2027-01-15')
  assert.equal(showValue({ type: 'date' }, '2027-01-15'), '15.01.2027')
  assert.equal(showValue({ type: 'checkbox' }, true), 'ja')
})

test('CSV mit Schutz vor Formel-Injektion und Reihenfolge nach _o', () => {
  const fields = [{ id: 'f1', name: 'Name', type: 'text' }]
  const csv = toCsv(fields, { r2: { f1: '=HYPERLINK("x")', _o: 1 }, r1: { f1: 'Anna', _o: 0 } })
  const lines = csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  assert.equal(lines[1], 'Anna')
  assert.ok(!lines[2].startsWith('='), lines[2])
  assert.deepEqual(orderedRecords({ b: { _o: 2 }, a: { _o: 1 } }).map(r => r.id), ['a', 'b'])
})
