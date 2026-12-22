// Einfügen in Präsentationen: Icon-Suche, Inhalte der Elemente, lesbare Farben je Vorlage
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { sucheIcons, BELIEBT, iconPfad, iconAus } from '../shared/presenton/iconsuche.js'
import { GRUPPEN, artVon, diagrammDaten, farbenFuer, kontrast } from '../shared/presenton/einfuegen.js'

const wurzel = new URL('../presenton/', import.meta.url)
const { icons } = JSON.parse(fs.readFileSync(new URL('_shared/icons/index.json', wurzel), 'utf8'))

test('Icon-Suche: deutsche und englische Wörter, beliebte ohne Suche, Datei zu jedem Icon', () => {
  assert.ok(sucheIcons(icons, 'Schule').includes('graduation-cap'))
  assert.ok(sucheIcons(icons, 'rakete')[0].startsWith('rocket'))
  assert.ok(sucheIcons(icons, 'rocket')[0].startsWith('rocket'))
  assert.deepEqual(sucheIcons(icons, 'xyzqq'), [])
  assert.equal(sucheIcons(icons, 'a', 5).length <= 5, true)
  assert.deepEqual(sucheIcons(icons, '').slice(0, 3), BELIEBT.slice(0, 3))
  for (const n of Object.keys(icons)) assert.ok(fs.existsSync(new URL(`_shared/icons/bold/${n}-bold.svg`, wurzel)), n)
  assert.equal(iconAus(iconPfad('rocket')), 'rocket')
  assert.equal(iconAus('/media/bild.png') || '', '')
})

test('Elemente: eindeutige Kennungen, deutsche Namen, passende Diagrammwerte', () => {
  for (const g of GRUPPEN) assert.equal(new Set(g.arten.map(a => a.id)).size, g.arten.length, g.id)
  assert.equal(artVon('tabelle', 'gibtsnicht'), undefined)
  for (const a of GRUPPEN.find(g => g.id === 'tabelle').arten) for (const z of a.zeilen) assert.equal(z.length, a.spalten.length, a.id)
  for (const a of GRUPPEN.find(g => g.id === 'diagramm').arten) { const d = diagrammDaten(a.id); for (const r of d.reihen) assert.equal(r.values.length, d.kategorien.length, a.id) }
})

test('Farben: auf jeder Vorlage und jedem Grund lesbar', () => {
  const vorlagen = fs.readdirSync(wurzel).filter(v => fs.existsSync(new URL(`${v}/template.json`, wurzel)))
  assert.ok(vorlagen.length >= 5)
  for (const v of vorlagen) {
    const t = JSON.parse(fs.readFileSync(new URL(`${v}/template.json`, wurzel), 'utf8'))
    for (const grund of ['#FFFFFF', '#111827', '#FF6B35', t.theme?.colors?.background, t.theme?.colors?.primary].filter(Boolean)) {
      const f = farbenFuer(t, grund); const wo = `${v} auf ${grund}`
      assert.ok(kontrast(f.background_text, f.background) >= 4.5, `Text ${wo}`)
      assert.ok(kontrast(f.achse, f.background) >= 4.5, `Achse ${wo}`)
      assert.ok(kontrast(f.primary, f.background) >= 1.6, `Hauptfarbe ${wo}`)
      assert.ok(kontrast(f.primary_text, f.primary) >= 4.5, `Text auf Hauptfarbe ${wo}`)
    }
  }
  assert.ok(kontrast(farbenFuer(null).background_text, '#FFFFFF') >= 4.5) // ohne Vorlage
})
