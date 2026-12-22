// Freier Modus der Präsentation: leere Folien je Vorlage, freie Elemente für Agenten, aufgelöste Layouts
import test from 'node:test'
import assert from 'node:assert/strict'
import { listTemplates, loadTemplate } from '../server/presenton.js'
import { applyOps, buildSlides, slideOut, switchTemplate } from '../shared/presenton/ops.js'
import { relayout } from '../shared/presenton/relayout.js'
import { slideFromLayout, slideTexts } from '../shared/presenton/model.js'
import { aufloesen, istFest, leseElemente, mitFreien, setzeElemente } from '../shared/presenton/frei.js'

const fwu = loadTemplate('fwu')
const theme = { primary: '#1F6FEB', text: '#111827', font: 'Inter' }

test('Jede Vorlage hat eine leere Folie und „Nur Titel“, die erste Folie bleibt die Titelfolie', () => {
  for (const { id } of listTemplates()) {
    const t = loadTemplate(id)
    const [leer, titel] = ['leer', 'nur_titel'].map(l => t.layouts.find(x => x.id === l))
    assert.ok(leer && titel, id)
    assert.notEqual(t.layouts[0].id, 'leer')
    assert.deepEqual(slideTexts(titel).filter(x => !slideTexts(leer).includes(x)), ['Titel'], id)
    assert.ok(slideTexts(leer).length <= 4, `${id}: nur Kopf- und Fußzeile`)
    // Der Titel lässt sich wie jedes Feld füllen
    const { slides } = buildSlides(t, [{ layout: 'nur_titel', content: { titel: { titel: 'Hallo' } } }])
    assert.ok(slideTexts(slides[0].ui).includes('Hallo'), id)
    assert.equal(mitFreien(t), t, 'zweimal ändert nichts')
  }
})

test('Agent: Elemente frei platzieren, ändern, löschen', () => {
  let { slides } = buildSlides(fwu, [{ layout: 'leer', elemente: [
    { art: 'text', text: 'Hallo', x: 100, y: 200, b: 300, h: 60, groesse: 32, fett: true, ausrichtung: 'mitte' },
    { art: 'rechteck', x: 10, y: 20, b: 50, h: 40, farbe: '#FF0000', rand: '#000000', randbreite: 3 },
    { art: 'pfeil', x: 500, y: 300, b: 0, h: -120 }, { art: 'bild', url: '/media/a.png', b: 200, h: 100, text: 'Baum' }
  ] }])
  let el = slideOut(slides[0], 0).elemente
  assert.deepEqual(el.map(e => e.art), ['text', 'rechteck', 'pfeil', 'bild'])
  assert.deepEqual({ ...el[0], id: 0 }, { id: 0, art: 'text', x: 100, y: 200, b: 300, h: 60, text: 'Hallo', groesse: 32, farbe: el[0].farbe, fett: true, ausrichtung: 'mitte' })
  assert.deepEqual({ ...el[1], id: 0 }, { id: 0, art: 'rechteck', x: 10, y: 20, b: 50, h: 40, farbe: '#FF0000', rand: '#000000', randbreite: 3 })
  assert.equal(el[2].h, -120)
  assert.equal(slideOut(slides[0], 0).content.user_text, undefined, 'nicht doppelt im Inhalt')
  slides = applyOps(fwu, slides, [{ op: 'set', nr: 1, elemente: [{ id: el[0].id, text: 'Neu', x: 5 }, { id: el[1].id, weg: true }] }]).slides
  el = slideOut(slides[0], 0).elemente
  assert.equal(el.length, 3)
  assert.deepEqual([el[0].text, el[0].x, el[0].y, el[0].groesse, el[0].fett], ['Neu', 5, 200, 32, true])
})

test('Agent: falsche Angaben werden mit Grund abgelehnt', () => {
  const ui = { components: [{ id: 'vorlage', elements: [] }] }
  for (const [e, grund] of [[{ art: 'kreis' }, /erlaubt sind/], [{ art: 'text' }, /text fehlt/], [{ art: 'bild', url: 'javascript:alert(1)' }, /Bildadresse/], [{ art: 'rechteck', farbe: 'rot' }, /RRGGBB/],
    [{ art: 'rechteck', x: 99999 }, /außerhalb/], [{ id: 'vorlage', weg: true }, /nicht als freies Element/], [{ art: 'linie', b: 0, h: 0 }, /beide 0/]]) assert.throws(() => setzeElemente(ui, [e], theme), grund)
  assert.throws(() => setzeElemente(ui, Array(101).fill({ art: 'ellipse' }), theme), /höchstens 100/)
})

test('Hintergrund liegt fest, Inhalt und eigene Teile nicht', () => {
  const voll = { x: 0, y: 0, width: 1280, height: 720 }
  assert.ok(istFest({ id: 'bg', elements: [{ type: 'vector' }] }, voll))
  assert.ok(istFest({ id: 'kopf_und_fuss', elements: [{ type: 'text' }] }, voll))
  assert.ok(!istFest({ id: 'inhalt', elements: [{ type: 'group', children: [{ type: 'text' }] }] }, voll))
  assert.ok(!istFest({ id: 'user_image_1', elements: [{ type: 'image' }] }, voll))
  assert.ok(!istFest({ id: 'bild', elements: [{ type: 'image' }] }, { ...voll, width: 640 }))
})

// Lösen wie im Editor, hier ohne Größenberechnung: jedes Element wird eine eigene Komponente
const dep = { kannLoesen: c => c.elements.length > 1, loesen: ({ components: [c] }) => ({ ui: { components: c.elements.map((e, i) => ({ id: `${c.id}_part_${i + 1}`, position: { x: 0, y: 0 }, elements: [e] })) } }), box: () => ({ x: 0, y: 0, width: 1280, height: 720 }), box0: () => ({ x: 0, y: 0, width: 1280, height: 720 }), elementBox: e => ({ x: e.position?.x ?? 0, y: e.position?.y ?? 0, width: 10, height: 10 }) }
const geloest = () => { const s = slideFromLayout(fwu.layouts.find(l => l.id === 'karten')); return { ...s, ui: aufloesen(s.ui, dep) } }

test('Layout auflösen: Rahmen bleibt, der Rest wird einzeln mit eindeutigen ids', () => {
  const s = geloest()
  assert.equal(s.ui.frei, true)
  assert.deepEqual(s.ui.components.slice(0, 2).map(c => c.id), ['fwu_rahmen', 'kopf_und_fuss'])
  const teile = s.ui.components.slice(2)
  assert.ok(teile.length > 5 && teile.every(c => c.id.startsWith('user_aus_inhalt_') && c.elements.length === 1))
  assert.equal(new Set(teile.map(c => c.id)).size, teile.length)
  assert.equal(aufloesen(s.ui, dep), null, 'zweimal gibt es nichts mehr zu tun')
})

test('Aufgelöste Folie: Vorlagenwechsel lässt sie frei, „Layout wechseln“ ordnet den Inhalt wieder ein', () => {
  const s = geloest()
  const frei = s.ui.components.filter(c => c.id.startsWith('user_')).length
  const petrol = loadTemplate('petrol')
  const neu = switchTemplate(fwu, petrol, [s]).slides[0]
  assert.equal(neu.layout, 'leer'); assert.equal(neu.ui.frei, true)
  assert.equal(neu.ui.components.filter(c => c.id.startsWith('user_')).length, frei)
  assert.equal(neu.notes, undefined, 'nichts landet in den Notizen')
  const texte = slideTexts({ components: s.ui.components.filter(c => c.id.startsWith('user_')) })
  const zurueck = relayout(s, fwu.layouts.find(l => l.id === 'karten'), fwu.layouts.find(l => l.id === 'karten')).slide
  assert.ok(!zurueck.ui.frei && !zurueck.ui.components.some(c => c.id.startsWith('user_')))
  const alle = `${slideTexts(zurueck.ui).join(' ')} ${zurueck.notes || ''}`
  for (const t of texte) assert.ok(alle.includes(t), t)
})

test('Vorlagenwechsel: gestaltete Folien landen nie auf der leeren Folie', () => {
  const g = loadTemplate('general')
  const deck = g.layouts.slice(0, 12).map(slideFromLayout)
  for (const s of switchTemplate(g, fwu, deck).slides) assert.ok(!['leer', 'nur_titel'].includes(s.layout))
  assert.deepEqual(leseElemente(deck[0].ui), [])
})
