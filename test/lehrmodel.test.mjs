import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import YAML from 'yaml'
import * as L from '../shared/lehrmodel.js'

const fixture = () => YAML.parse(fs.readFileSync(new URL('./fixtures/einheit-alle-typen.yaml', import.meta.url), 'utf8'))
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v

test('Fixture enthält jeden Blocktyp', () => {
  const typen = new Set(fixture().abschnitte.flatMap(a => a.bloecke.map(b => b.typ)))
  assert.deepEqual(Object.keys(L.TYPES).filter(t => !typen.has(t)), [])
})

test('Rundreise: Format → Raum → Format ist verlustfrei', () => {
  const u = fixture()
  const { title, meta, items } = L.fromUnit(u)
  assert.deepEqual(canon(L.toUnit(title, meta, items)), canon(u))
})

test('fromUnit vergibt doppelte IDs neu und ersetzt unbekannte Typen', () => {
  const r = L.fromUnit({ titel: 'X', abschnitte: [{ id: 'a', titel: 'A', bloecke: [{ id: 'b', typ: 'text', text: '1' }, { id: 'b', typ: 'gibtsnicht', text: '2' }] }] })
  const ids = r.items.map(i => i.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(r.items[2].typ, 'text')
  assert.throws(() => L.fromUnit(null), /Keine Lerneinheit/)
})

test('toUnit füllt Pflichtfelder (strict) und legt Blöcke ohne Abschnitt in einen Abschnitt', () => {
  const u = L.toUnit('T', {}, [{ id: 'b1', typ: 'einfachauswahl' }, { id: 'b2', typ: 'medium' }, { id: 'b3', typ: 'umformung', schritte: [{ links: '2x' }, {}] }])
  assert.equal(u.abschnitte.length, 1)
  const [a, m, f] = u.abschnitte[0].bloecke
  assert.equal(a.auftrag, ''); assert.deepEqual(a.optionen, [])
  assert.equal(m.art, 'bild'); assert.equal(m.url, '')
  assert.equal(f.art, 'gleichung'); assert.deepEqual(f.schritte, [{ links: '2x', gesprochen: '' }])
  assert.equal(u.fach, ''); assert.equal(u.lizenz, 'CC-BY-SA-4.0'); assert.ok(Number.isInteger(u.stufe))
})

test('Jeder neue Block ergibt einen gültigen Block im Format', () => {
  for (const t of Object.keys(L.TYPES)) {
    const b = L.cleanBlock(L.newBlock(t))
    assert.equal(b.typ, t)
    assert.ok(b.id && b.herkunft?.von, t)
  }
})

test('check findet fehlende Pflichtfelder und Lösungen', () => {
  const w = L.check({ fach: '' }, [
    { _k: 'abschnitt', id: 'a1', titel: '' },
    { id: 'b1', typ: 'einfachauswahl', auftrag: 'x', optionen: [{ text: 'a', richtig: true }, { text: 'b', richtig: true }] },
    { id: 'b2', typ: 'lueckentext', auftrag: 'x', text: 'ohne Lücke' },
    { id: 'b3', typ: 'medium', art: 'bild', url: 'https://x' },
    { id: 'b4', typ: 'text', text: 'x', ziele: ['z9'] }
  ])
  const t = w.map(x => `${x.id}: ${x.text}`).join('\n')
  for (const s of ['kopf: Fach fehlt', 'kopf: Noch kein Lernziel', 'a1: Abschnitt ohne Titel', 'b1: Genau eine Antwort', 'b2: Keine Lücke', 'b3: Alternativtext fehlt', 'b4: Lernziel z9']) assert.match(t, new RegExp(s))
  const f = fixture(); const r = L.fromUnit(f)
  assert.deepEqual(L.check(r.meta, r.items), [])
})

test('Lückentext und Tabellen', () => {
  assert.deepEqual(L.gaps('a {{x|y}} b {{z}}'), ['a ', { answers: ['x', 'y'] }, ' b ', { answers: ['z'] }, ''])
  assert.deepEqual(L.parseTable('A | B\n---|---\n1 | 2'), { kopf: ['A', 'B'], zeilen: [['1', '2']] })
  assert.equal(L.tableText({ kopf: ['A', 'B'], zeilen: [['1', '2']] }), 'A | B\n1 | 2')
})

test('Listen behalten Einrückung (Code), Zahlen werden Zahlen', () => {
  const b = L.cleanBlock({ id: 'b', typ: 'reihenfolge', auftrag: 'x', elemente: ['wenn x:', '    tu y', '  '], code: true })
  assert.deepEqual(b.elemente, ['wenn x:', '    tu y'])
  const z = L.cleanBlock({ id: 'b', typ: 'zahlenantwort', auftrag: 'x', wert: '2,5', toleranz: '' })
  assert.equal(z.wert, 2.5); assert.equal('toleranz' in z, false)
})

test('plainText für die Suche', () => {
  const r = L.fromUnit(fixture())
  const t = L.plainText(r.meta, r.items)
  assert.match(t, /Gleicher Nenner/); assert.match(t, /Brüche vergleichen/); assert.doesNotMatch(t, /agent:test/)
})
