import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeAll, display } from '../shared/formula.js'

const val = (cells, k) => display(computeAll(cells)[k])

test('Grundrechnen, Funktionen deutsch und englisch', () => {
  const c = { A1: '2', A2: '3', A3: '=A1*A2', A4: '=SUMME(A1:A3)', A5: '=SUM(A1:A2)', A6: '=WENN(A3>5;"groß";"klein")', A7: '=IF(A1>5,"groß","klein")' }
  assert.equal(val(c, 'A3'), '6'); assert.equal(val(c, 'A4'), '11'); assert.equal(val(c, 'A5'), '5')
  assert.equal(val(c, 'A6'), 'groß'); assert.equal(val(c, 'A7'), 'klein')
})

test('Fehler statt Absturz', () => {
  const c = { A1: '=1/0', A2: '=A2+1', A3: '=GIBTSNICHT(1)' }
  for (const k of ['A1', 'A2', 'A3']) assert.match(val(c, k), /^#/)
})
