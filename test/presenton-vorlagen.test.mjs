// Alle Vorlagen der Art „Präsentation“: vollständig, deutsch, alle Dateien vorhanden
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { zahl } from '../scripts/presenton-vorlagen.mjs'
import { slideFromLayout, cleanDeck } from '../shared/presenton/model.js'

const DIR = new URL('../presenton/', import.meta.url)
const json = p => JSON.parse(fs.readFileSync(new URL(p, DIR), 'utf8'))
const { templates } = json('index.json')
const familien = json('fonts.json').families
const { texte } = JSON.parse(fs.readFileSync(new URL('../scripts/presenton-vorlagen.de.json', import.meta.url), 'utf8'))

test('fonts.json nennt nur vorhandene Dateien', () => {
  for (const [f, dateien] of Object.entries(familien)) for (const d of dateien) assert.ok(fs.existsSync(new URL(encodeURI(d.file), DIR)), `${f}: ${d.file}`)
})

for (const { id, name } of templates) {
  test(`Vorlage ${name}: Bilder, Schriften und Texte`, () => {
    const t = json(`${id}/template.json`)
    assert.ok(t.layouts.length >= 9); assert.equal(new Set(t.layouts.map(l => l.id)).size, t.layouts.length)
    const geh = o => {
      if (Array.isArray(o)) return o.forEach(geh)
      if (typeof o === 'string') {
        if (/^static\//.test(o)) assert.ok(fs.existsSync(new URL(`${id}/${o}`, DIR)), o)
        else if (/^\/static\/(images|icons)\//.test(o)) assert.ok(fs.existsSync(new URL(o.replace('/static/', '_shared/'), DIR)), o)
        return
      }
      if (!o || typeof o !== 'object') return
      if (typeof o.family === 'string' && o.family !== 'Arial') { assert.ok(familien[o.family], `Schrift ${o.family}`); assert.ok(t.fonts[o.family], `${o.family} fehlt in fonts`) }
      if (typeof o.text === 'string') {
        assert.doesNotMatch(o.text, /lorem|ipsum|\$\d/i)
        if (/ /.test(o.text)) assert.ok((texte[o.text] ?? o.text) === o.text, `englisch: ${o.text}`)
      }
      Object.values(o).forEach(geh)
    }
    geh(t.layouts)
    assert.equal(cleanDeck({ template: id, slides: t.layouts.map(slideFromLayout) }).slides.length, t.layouts.length)
  })
}

test('Zahlen in deutscher Schreibweise, mehrfach ohne Schaden', () => {
  const faelle = { '$9.99': '9,99 €', '$2,400': '2.400 €', '10,200': '10.200', '17.8%': '17,8 %', '+33%': '+33 %', '01.': '01.', 2026: '2026', '%': '%', '6.700': '6.700' }
  for (const [a, b] of Object.entries(faelle)) { const n = b.replace(' ', '\u00a0'); assert.equal(zahl(a), n); assert.equal(zahl(n), n) }
})
