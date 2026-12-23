// Präsentation (Presenton): Modell (rein) und Integration (MCP, Vorlagen ausliefern, Export, Suche, Versionen, Kommentare)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { cleanDeck, slideFromLayout, slideTexts, deckText } from '../shared/presenton/model.js'
import { applyOps, buildSlides, switchTemplate, templateInfo, slideOut } from '../shared/presenton/ops.js'
import { startServer, session, mcpClient, ROOT } from './helpers.mjs'

const tpl = id => { const t = JSON.parse(fs.readFileSync(`${ROOT}/presenton/${id}/template.json`, 'utf8')); t.id = id; return t }
const FWU = tpl('fwu')

// ---------- Modell ----------
test('Modell: Folie aus Layout, Texte, Bereinigung', () => {
  const s = slideFromLayout(FWU.layouts.find(l => l.id === 'kapitel'))
  assert.equal(s.layout, 'kapitel')
  assert.match(s.id, /^[\w-]{1,40}$/)
  assert.ok(!JSON.stringify(s.ui).includes('"description"'))
  assert.deepEqual(slideTexts(s.ui), ['01', 'Kapiteltitel', 'Worum es in diesem Kapitel geht, in zwei, drei Sätzen.'])
  const d = cleanDeck({ template: '../böse', slides: [s, { ...s }, { ui: 'kaputt' }] })
  assert.equal(d.template, 'general')
  assert.equal(new Set(d.slides.map(x => x.id)).size, 3) // doppelte IDs werden neu vergeben
  assert.deepEqual(d.slides[2].ui, { components: [] })
  assert.match(deckText([s]), /^Folie 1: 01 – Kapiteltitel/)
  const liste = { components: [{ elements: [{ type: 'text', text: 'Fünf Stationen' }, { type: 'text', text: '- Filter bauen\n- Messen - und notieren\n-5 °C' }] }] }
  assert.deepEqual(slideTexts(liste), ['Fünf Stationen', 'Filter bauen Messen - und notieren -5 °C'])
})

test('Ops: anlegen, setzen, einfügen, verschieben, löschen; Fehler werfen', () => {
  const { slides } = buildSlides(FWU, [
    { layout: 'titel_orange', content: { titelblock: { praesentationstitel: 'Photosynthese', ueberzeile: 'Biologie', datum: 'Mai' } } },
    { layout: 'inhalt', content: { inhalt: { titel: 'Was passiert?', punkte: ['Licht', 'Wasser', 'CO2'] } }, notes: 'langsam' }
  ])
  assert.equal(slideOut(slides[0], 0).content.titelblock.praesentationstitel, 'Photosynthese')
  assert.deepEqual(slideOut(slides[1], 1).content.inhalt.punkte, ['Licht', 'Wasser', 'CO2'])
  assert.equal(slides[1].notes, 'langsam')
  const r = applyOps(FWU, slides, [
    { op: 'set', nr: 2, content: { inhalt: { titel: 'Ablauf' } } },
    { op: 'insert', layout: 'abschluss' },
    { op: 'move', id: slides[0].id, to: 3 },
    { op: 'delete', nr: 2 }
  ])
  assert.deepEqual(r.slides.map(s => s.layout), ['inhalt', 'titel_orange'])
  assert.equal(slideOut(r.slides[0], 0).content.inhalt.titel, 'Ablauf')
  assert.deepEqual(slideOut(r.slides[0], 0).content.inhalt.punkte, ['Licht', 'Wasser', 'CO2'])
  assert.throws(() => applyOps(FWU, slides, [{ op: 'set', nr: 9 }]), /außerhalb/)
  assert.throws(() => applyOps(FWU, slides, [{ op: 'insert', layout: 'gibtsnicht' }]), /Mögliche/)
  assert.throws(() => applyOps(FWU, slides, [{ op: 'set', nr: 1, content: { titelblock: { praesentationstitel: ['x'] } } }]), /passt nicht/)
  assert.throws(() => applyOps(FWU, [slides[0]], [{ op: 'delete', nr: 1 }]), /mindestens eine Folie/)
  // Eingaben bleiben unverändert (alles oder nichts)
  assert.equal(slideOut(slides[1], 1).content.inhalt.titel, 'Was passiert?')
})

test('Ops: Layout wechseln nimmt Inhalt mit, Vorlage wechseln', () => {
  const { slides } = buildSlides(FWU, [{ layout: 'inhalt', content: { inhalt: { titel: 'Drei Gründe', punkte: ['schnell', 'günstig', 'leise'] } } }])
  const r = applyOps(FWU, slides, [{ op: 'set', nr: 1, layout: 'drei_punkte' }])
  assert.equal(r.slides[0].layout, 'drei_punkte')
  assert.equal(r.slides[0].id, slides[0].id)
  assert.match(JSON.stringify(slideOut(r.slides[0], 0).content), /Drei Gründe/)
  const sw = switchTemplate(FWU, tpl('general'), slides)
  assert.equal(sw.slides.length, 1)
  assert.ok(tpl('general').layouts.some(l => l.id === sw.slides[0].layout))
  assert.match(JSON.stringify(sw.slides[0]), /Drei Gründe/) // im Inhalt oder in den Notizen
  assert.ok(templateInfo(FWU).layouts.every(l => l.id && l.felder))
})

// ---------- Integration ----------
let srv, s, mcp
before(async () => { srv = await startServer(); s = await session(srv); mcp = mcpClient(srv, await s.agentKey()) })
after(async () => { await srv?.stop() })

test('Vorlagen werden ausgeliefert (mit CORS), ohne Verzeichnisse und Pfad-Tricks', async () => {
  const idx = await fetch(srv.base + '/static/presenton/index.json')
  assert.equal(idx.status, 200)
  assert.equal(idx.headers.get('access-control-allow-origin'), '*')
  assert.ok((await idx.json()).templates.some(t => t.id === 'fwu'))
  assert.equal((await fetch(srv.base + '/static/presenton/fwu/template.json')).status, 200)
  assert.equal((await fetch(srv.base + '/static/presenton/_shared/icons/bold/rocket-bold.svg')).status, 200)
  assert.equal((await fetch(srv.base + '/static/presenton/')).status, 404)
  assert.notEqual((await fetch(srv.base + '/static/presenton/..%2Fpackage.json')).status, 200)
})

test('Präsentation: im Browser anlegen hat Titelfolie, MCP liest und ändert, Suche, Export, Kommentar', async () => {
  const id = await s.create('presenton', 'Vortrag')
  const page = await (await s.req('/d/' + id)).text()
  assert.match(page, /"kind":"presenton"/)
  let r = await mcp('read', { id })
  assert.equal(r.json.art, 'presenton')
  assert.equal(r.json.vorlage, 'general')
  assert.equal(r.json.folien.length, 1)
  // Klassifizierung ohne ops setzen; bleibt beim Vorlagenwechsel
  r = await mcp('presenton_edit', { id, klasse: 'intern' })
  assert.equal(r.isError, false, r.text); assert.equal(r.json.klassifizierung, 'intern')
  assert.equal((await mcp('presenton_edit', { id })).isError, true)
  r = await mcp('presenton_template', { id, vorlage: 'fwu' })
  assert.ok(!r.isError, r.text)
  assert.equal(r.json.vorlage, 'fwu')
  r = await mcp('presenton_edit', { id, ops: [{ op: 'insert', layout: 'karten', content: { } }, { op: 'insert', layout: 'kapitel', content: { kapitel: { kapitel_titel: 'Chlorophyll' } } }] })
  assert.ok(!r.isError, r.text)
  assert.equal(r.json.folien.length, 3)
  // „75 Jahre FWU“: Standard an, ohne ops abschaltbar, steht im Export
  assert.equal(r.json.jubilaeum, true)
  assert.equal((await mcp('presenton_edit', { id, jubilaeum: false })).json.jubilaeum, false)
  assert.equal((await mcp('read', { id })).json.jubilaeum, false)
  assert.equal((await (await s.req(`/d/${id}/export.json`)).json()).jubilaeum, false)
  const bad = await mcp('presenton_edit', { id, ops: [{ op: 'delete', nr: 1 }, { op: 'set', nr: 7 }] })
  assert.ok(bad.isError); assert.match(bad.text, /Nichts wurde geändert/)
  assert.equal((await mcp('read', { id })).json.folien.length, 3)
  const hits = await mcp('search', { query: 'chlorophyll' })
  assert.ok(hits.json.treffer.some(h => h.id === id && h.art === 'presenton'), hits.text)
  const ex = await s.req(`/d/${id}/export.json`)
  assert.equal(ex.status, 200)
  const deck = await ex.json()
  assert.equal(deck.klasse, 'intern')
  assert.equal(deck.template, 'fwu'); assert.equal(deck.slides.length, 3)
  const c = await mcp('comment', { id, text: 'Quelle?', slide: '3' })
  assert.ok(!c.isError, c.text)
  const t = await mcp('create', { kind: 'text', title: 'kein Vortrag' })
  assert.ok((await mcp('presenton_edit', { id: t.json.id, ops: [{ op: 'delete', nr: 1 }] })).isError)
})

test('Präsentation: create mit Folien, falsches Icon und falsche Vorlage scheitern', async () => {
  const c = await mcp('create', { kind: 'presenton', title: 'Mit Folien', vorlage: 'fwu', folien: [{ layout: 'titel_orange', content: { titelblock: { praesentationstitel: 'Hallo' } } }, { layout: 'abschluss' }] })
  assert.ok(!c.isError, c.text)
  const r = await mcp('read', { id: c.json.id })
  assert.equal(r.json.folien[0].content.titelblock.praesentationstitel, 'Hallo')
  assert.ok((await mcp('create', { kind: 'presenton', title: 'x', vorlage: 'gibtsnicht' })).isError)
  const tl = await mcp('presenton_templates', { vorlage: 'general' })
  const withIcon = tl.json.layouts.find(l => JSON.stringify(l.felder).includes('Icon'))
  assert.ok(withIcon, 'general hat ein Layout mit Icons')
  const info = await mcp('presenton_templates', { vorlage: 'general', layout: withIcon.id })
  // erstes Icon-Feld im Beispiel durch einen unbekannten Namen ersetzen
  const ex = JSON.parse(JSON.stringify(info.json.beispiel).replace(/"icon":(null|"[a-z0-9-]+")/, '"icon":"gibts-nicht-xyz"'))
  const bad = await mcp('create', { kind: 'presenton', title: 'Icons', vorlage: 'general', folien: [{ layout: withIcon.id, content: ex }] })
  assert.ok(bad.isError); assert.match(bad.text, /gibts-nicht-xyz/)
  const list = await mcp('presenton_templates', {})
  assert.ok(list.json.vorlagen.length >= 5)
})

test('Präsentation: öffentlicher Link ohne Notizen, ausgeblendete Folien und IDs; frühere Fassung als Folien', async () => {
  const c = await mcp('create', { kind: 'presenton', title: 'Für alle', vorlage: 'fwu', folien: [
    { layout: 'kapitel', content: {}, notes: 'GEHEIME NOTIZ' },
    { layout: 'inhalt', content: { inhalt: { titel: 'NOCH VERSTECKT', punkte: ['a', 'b'] } } }
  ] })
  const id = c.json.id
  assert.ok(!(await mcp('presenton_edit', { id, ops: [{ op: 'set', nr: 2, hidden: true }], klasse: 'intern', jubilaeum: false })).isError)
  assert.equal((await s.form(`/d/${id}/public`, { confirm: '1', days: '7' })).status, 303)
  const link = /\/s\/[\w-]{10,}/.exec(await (await s.req(`/d/${id}`)).text())?.[0]
  assert.ok(link)
  const html = await (await fetch(srv.base + link)).text()
  assert.match(html, /id="pub-present"/)
  const { kind, data } = JSON.parse(/id="pub-data">([\s\S]*?)<\/script>/.exec(html)[1])
  assert.equal(kind, 'presenton')
  assert.deepEqual([data.template, data.klasse, data.jubilaeum, data.slides.length], ['fwu', 'intern', false, 1])
  assert.deepEqual(Object.keys(data.slides[0]).sort(), ['layout', 'ui'])
  assert.doesNotMatch(html, /GEHEIME NOTIZ|NOCH VERSTECKT/)

  const v = (await mcp('history', { id })).json[0].v
  const f = await s.req(`/d/${id}/fassung/${v}`)
  assert.equal(f.status, 200)
  assert.equal(JSON.parse(/id="pub-data">([\s\S]*?)<\/script>/.exec(await f.text())[1]).data.template, 'fwu')
})
