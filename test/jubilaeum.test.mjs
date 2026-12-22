import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { jubilaeumWeg, jubilaeumZurueck, jubilaeumAn } from '../shared/presenton/jubilaeum.js'
import { slideFromLayout } from '../shared/presenton/model.js'

const t = JSON.parse(fs.readFileSync(new URL('../presenton/fwu/template.json', import.meta.url), 'utf8'))
test('„75 Jahre FWU“ verschwindet beim Anzeigen von allen Layouts und kommt beim Speichern unverändert zurück', () => {
  assert.equal(jubilaeumAn(undefined), true); assert.equal(jubilaeumAn(false), false)
  let mit = 0
  for (const l of t.layouts) {
    const ui = slideFromLayout(l).ui
    const weg = jubilaeumWeg(ui)
    if (JSON.stringify(ui).includes('75-jahre-')) mit++
    assert.ok(!JSON.stringify(weg).includes('75-jahre-'), l.id)
    assert.deepEqual(jubilaeumZurueck(weg, ui), ui, l.id)
  }
  assert.equal(mit, 2)
})
test('Eigenes Bild am selben Platz bleibt; gelöschte Gruppe bringt das Logo nicht zurück', () => {
  const ui = slideFromLayout(t.layouts[0]).ui
  const eigen = JSON.parse(JSON.stringify(ui).replace('/static/75-jahre-hell.svg', 'https://example.org/a.png'))
  assert.equal(jubilaeumWeg(eigen), eigen)
  const weg = jubilaeumWeg(ui)
  const ohne = { ...weg, components: weg.components.filter((c, i) => !ui.components[i].elements.some(e => e.name === 'jubilaeum')) }
  assert.deepEqual(jubilaeumZurueck(ohne, ui), ohne)
})
