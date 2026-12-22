// Dynamisches Datum: Folien-Master, Präsentation (Platzhalter), PowerPoint-Feld
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { heute, markiert, mitDatum, datumEinsetzen, datumZuruecknehmen, datumsfelder } from '../shared/datum.js'
import { normalizeTheme, themeDate } from '../shared/theme.js'

test('heute: TT.MM.JJJJ nach deutscher Zeit; {datum} im Text', () => {
  assert.equal(heute(new Date('2026-12-21T23:30:00Z')), '22.12.2026')
  assert.equal(heute(new Date('2027-03-05T12:00:00Z')), '05.03.2027')
  assert.equal(mitDatum('Stand {datum}', '01.02.2027'), 'Stand 01.02.2027')
})

test('Titelfolie: ohne Angabe automatisch, altes festes Datum bleibt, „aus“ zeigt keins', () => {
  const d = t => themeDate(normalizeTheme({ preset: 'fwu', ...t }), 'HEUTE')
  assert.equal(d({}), 'HEUTE')
  assert.equal(d({ date: '' }), 'HEUTE')
  assert.equal(d({ date: '20.02.2026' }), '20.02.2026')
  assert.equal(d({ date: '20.02.2026', dateMode: 'auto' }), 'HEUTE')
  assert.equal(d({ date: '', dateMode: 'fest' }), '')
  assert.equal(d({ dateMode: 'aus' }), '')
  assert.equal(normalizeTheme({ dateMode: 'constructor' }).dateMode, 'auto')
})

test('Präsentation FWU: Platzhalter zeigt heute, gespeichert bleibt er; eigener Text bleibt', () => {
  const t = JSON.parse(fs.readFileSync(new URL('../presenton/fwu/template.json', import.meta.url), 'utf8'))
  for (const id of ['titel_orange', 'titel_nude']) {
    const ui = t.layouts.find(l => l.id === id)
    const shown = datumEinsetzen(ui)
    assert.ok(JSON.stringify(shown).includes(heute()), id)
    assert.deepEqual(datumZuruecknehmen(shown), ui)
    const own = JSON.parse(JSON.stringify(shown).replace(markiert(), 'Mai 2027'))
    assert.equal(JSON.stringify(datumEinsetzen(own)), JSON.stringify(own))
  }
  // Text dazugeschrieben: wird fester Text ohne unsichtbare Zeichen
  assert.equal(datumZuruecknehmen(`Berlin, ${markiert()}`), `Berlin, ${heute()}`)
})

test('PowerPoint: markiertes Datum wird ein Datumsfeld, der Rest bleibt Text', () => {
  const xml = datumsfelder(`<a:p><a:r><a:rPr lang="en-US" sz="900"/><a:t>Stand ${markiert()}!</a:t></a:r><a:r><a:t>01.01.2020</a:t></a:r></a:p>`)
  assert.match(xml, /^<a:p><a:r><a:rPr lang="en-US" sz="900"\/><a:t>Stand <\/a:t><\/a:r><a:fld id="\{[0-9A-F-]{36}\}" type="datetime1"><a:rPr lang="de-DE" sz="900"\/><a:t>\d\d\.\d\d\.\d{4}<\/a:t><\/a:fld><a:r>/)
  assert.match(xml, /<a:r><a:t>01\.01\.2020<\/a:t><\/a:r><\/a:p>$/)
})
