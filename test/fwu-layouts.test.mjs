// Vorlage FWU: weitere Folientypen aus dem Master und Felder, die sich selbst füllen (shared/presenton/automatik.js)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ROOT } from './helpers.mjs'
import { angaben, einsetzen, zuruecknehmen, platzhalter } from '../shared/presenton/automatik.js'
import { buildSlides } from '../shared/presenton/ops.js'
import { slideFromLayout, slideTexts } from '../shared/presenton/model.js'
import { ausPresenton, zuPresenton } from '../shared/foliensatz.js'
import { readContent } from '../shared/presenton/content.js'

const tpl = id => ({ ...JSON.parse(fs.readFileSync(`${ROOT}/presenton/${id}/template.json`, 'utf8')), id })
const FWU = tpl('fwu')
const klar = ui => slideTexts(ui).map(t => t.replaceAll('\u2060', '')).filter(Boolean)
const alle = ui => { const o = []; for (const c of ui.components) for (const e of c.elements) o.push(e); return o }

const SATZ = () => buildSlides(FWU, [
  { layout: 'titel_orange' }, { layout: 'inhaltsverzeichnis' },
  { layout: 'kapitel', content: { kapitel: { kapitel_titel: 'Stand' } } }, { layout: 'inhalt' },
  { layout: 'kapitel_bild', content: { kapitel: { kapitel_titel: 'Ausblick' } } }, { layout: 'galerie' },
  { layout: 'kapitel_bild_hell', content: { kapitel: { kapitel_titel: 'Geheim' } }, hidden: true }, { layout: 'quellen' }
]).slides

test('Platzhalter im Code passen zu denen der Vorlage; Bilder der Vorlage gibt es', () => {
  for (const l of FWU.layouts) for (const e of alle(l)) {
    const p = e.type === 'text' ? platzhalter(e.name) : null
    if (p !== null) assert.equal(e.runs[0].text, p, `${l.id}/${e.name}`)
    if (e.type === 'image' && /^\/static\/[^/]+$/.test(e.data)) assert.ok(fs.existsSync(`${ROOT}/presenton/fwu${e.data}`), e.data)
  }
})

test('Nummern, Kapitel und Verzeichnis füllen sich, ausgeblendete Folien zählen nicht', () => {
  const s = SATZ(); const a = angaben(s, 'fwu'); const zeig = i => klar(einsetzen(s[i].ui, a.get(s[i].id)))
  assert.deepEqual(zeig(1).filter(t => /^(0\d|Stand|Ausblick|Geheim|Kapitel.*|\d)$/.test(t)), ['2', '01', 'Stand', '3', '02', 'Ausblick', '5'])
  assert.equal(zeig(2)[0], '01'); assert.equal(zeig(4)[0], '02')
  assert.deepEqual(zeig(3).slice(0, 2), ['01', 'Stand']); assert.ok(zeig(3).includes('4'))
  assert.deepEqual(zeig(5).slice(0, 2), ['02', 'Ausblick'])
  assert.deepEqual(zeig(7).slice(0, 2), ['02', 'Ausblick']); assert.ok(zeig(7).includes('7'))
  // leere Zeilen ohne Linie
  const linien = alle(einsetzen(s[1].ui, a.get(s[1].id))).filter(e => /linie/.test(e.name || '')).map(e => e.stroke.opacity === 0)
  assert.deepEqual(linien, [false, false, true, true, true, true])
  assert.equal(angaben(s, 'petrol').size, 0)
})

test('Der Rückweg aus dem Editor stellt den gespeicherten Stand genau wieder her; Überschriebenes bleibt', () => {
  const s = SATZ(); const a = angaben(s, 'fwu')
  for (const x of s) assert.deepEqual(zuruecknehmen(einsetzen(x.ui, a.get(x.id))), x.ui, x.layout)
  const eigen = structuredClone(s[3].ui); alle(eigen).find(e => e.name === 'kapitel_text').runs[0].text = 'Eigenes'
  assert.deepEqual(klar(einsetzen(eigen, a.get(s[3].id))).slice(0, 2), ['01', 'Eigenes'])
  const zeile = structuredClone(s[1].ui); alle(zeile).find(e => e.name === 'verzeichnis_titel_2').runs[0].text = 'Von Hand'
  assert.ok(klar(einsetzen(zeile, a.get(s[1].id))).includes('Von Hand'))
})

test('Ohne Kapitel: Inhaltsfolien zeigen keine Kapitelnummer, das Verzeichnis zeigt die Vorlage', () => {
  const s = buildSlides(FWU, [{ layout: 'inhalt' }, { layout: 'inhaltsverzeichnis' }]).slides; const a = angaben(s, 'fwu')
  assert.ok(!klar(einsetzen(s[0].ui, a.get(s[0].id))).some(t => t === '01' || t === 'Kapitel'))
  assert.ok(klar(einsetzen(s[1].ui, a.get(s[1].id))).includes('Kapitel 1'))
})

test('Neutrales Format: das Verzeichnis entsteht in anderen Vorlagen als Liste der Kapitel', () => {
  const satz = JSON.parse(JSON.stringify(ausPresenton({ template: 'fwu', slides: SATZ() })))
  assert.equal(satz.folien[1].rolle, 'verzeichnis')
  for (const f of satz.folien) delete f.engine
  const wieder = zuPresenton(satz, tpl).deck.slides
  assert.equal(wieder[1].layout, 'inhaltsverzeichnis')
  assert.equal(readContent(wieder[1].ui).verzeichnis.verzeichnis_titel_1, 'Kapitel 1', 'füllt sich weiter selbst')
  satz.design.vorlage = 'petrol'
  const texte = slideTexts(zuPresenton(satz, tpl).deck.slides[1].ui)
  assert.ok(texte.includes('Stand') && texte.includes('Ausblick') && !texte.includes('Geheim') && !texte.includes('Kapitel 1'))
})

test('Galerie: Felder für Agenten, sechs Kacheln mit Text oder Bild', () => {
  const [s] = buildSlides(FWU, [{ layout: 'galerie', content: { inhalt: { titel: 'Schulen', kachel_1_titel: 'A', kachel_1_text: '', kachel_1_bild: { url: 'https://x.de/a.png' } } } }]).slides
  const c = readContent(s.ui).inhalt
  assert.equal(c.kachel_1_bild.url, 'https://x.de/a.png'); assert.equal(c.kachel_6_titel, 'Kachel 6')
  assert.ok(slideFromLayout(FWU.layouts.find(l => l.id === 'galerie')))
})
