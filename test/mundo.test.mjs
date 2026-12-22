// Bildsuche bei MUNDO: Lizenzfilter, nur erlaubte Adressen, Übernehmen nach /media, Nachweis auf der Folie, MCP
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink, mcpClient, ROOT } from './helpers.mjs'
import { lizenzKurz, urheberVon, lizenzName, mitNachweisen, nachweisTeil, nachweisSetzen } from '../shared/bildnachweis.js'
import { insertElement, makeElement } from '../shared/presenton/insert.js'

const STUB = `--import=${new URL('test/mundo-stub.mjs', 'file://' + ROOT + '/')}`
let srv, s, call, id
before(async () => {
  srv = await startServer({ NODE_OPTIONS: STUB })
  s = await session(srv, await loginLink(srv.base)); call = mcpClient(srv, await s.agentKey())
  id = (await call('create', { kind: 'presenton', title: 'Bilder', vorlage: 'fwu' })).json.id
})
after(() => srv.stop())

test('Suche: nur nutzbare Lizenzen und Adressen, verständlicher Fehler', async () => {
  const r = await (await s.req(`/d/${id}/mundo?q=Vulkan`)).json()
  assert.deepEqual(r.bilder.map(b => b.id), ['TEST-1', 'TEST-2', 'TEST-5']) // ohne „Copyright“ und ohne fremde Adresse
  assert.equal(r.weiter, true)
  assert.equal(r.bilder[0].lizenz, 'CC BY-SA 3.0'); assert.equal(r.bilder[0].urheber, 'Kim Muster')
  assert.ok(!JSON.stringify(r).includes('sodix.de')) // Browser braucht MUNDO nicht selbst
  assert.deepEqual((await (await s.req(`/d/${id}/mundo?q=`)).json()).bilder, [])
  const f = await s.req(`/d/${id}/mundo?q=kaputt`)
  assert.equal(f.status, 502); assert.match((await f.json()).error, /MUNDO antwortet gerade nicht/)
})

test('Vorschau und Übernehmen; ohne Zugriff nichts', async () => {
  const v = await s.req(`/d/${id}/mundo/TEST-1`)
  assert.equal(v.headers.get('content-type'), 'image/png')
  assert.ok((await (await s.req(`/d/${id}/mundo/TEST-1?als=json`)).json()).data.length > 50)
  assert.equal((await s.req(`/d/${id}/mundo/TEST-3`)).status, 404)
  assert.equal((await s.req(`/d/${id}/mundo/${encodeURIComponent('../x')}`)).status, 404)
  assert.equal((await fetch(`${srv.base}/d/${id}/mundo?q=Vulkan`)).status, 404) // nicht angemeldet
  const b = await call('mundo_bild', { id, bild: 'TEST-1' })
  assert.match(b.json.url, /\/media\/[a-f0-9]{40}\.png$/)
  assert.equal((await fetch(b.json.url)).status, 200)
  assert.ok((await call('mundo_bild', { id, bild: 'TEST-5' })).isError) // HTML statt Bild
})

test('MCP: suchen, einsetzen, Nachweis auf die Folie', async () => {
  assert.equal((await call('mundo_suche', { q: 'Vulkan' })).json.bilder.length, 3)
  const { url } = (await call('mundo_bild', { id, bild: 'TEST-1' })).json
  assert.match((await call('mundo_bild', { id, bild: 'TEST-1', nr: 1 })).text, /steht dieses Bild nicht/)
  const e = await call('presenton_edit', { id, ops: [{ op: 'insert', layout: 'text_und_bild', content: { inhalt: { titel: 'Der Vesuv', text: 'Ein Vulkan.', bild: { url } } } }] })
  assert.ok(!e.isError, e.text)
  const nr = e.json.folien.length
  const n = await call('mundo_bild', { id, bild: 'TEST-1', nr })
  assert.ok(!n.isError, n.text)
  await call('mundo_bild', { id, bild: 'TEST-1', nr }) // zweimal ergibt nur einen Nachweis
  const ui = (await (await s.req(`/d/${id}/export.json`)).json()).slides[nr - 1].ui
  assert.equal(JSON.stringify(ui).split('Kim Muster').length, 2)
})

test('Abschalten mit MUNDO=aus', async () => {
  const x = await startServer({ NODE_OPTIONS: STUB, MUNDO: 'aus' })
  try {
    const t = await session(x, await loginLink(x.base)); const c = mcpClient(x, await t.agentKey())
    const d = (await c('create', { kind: 'presenton', title: 'Ohne' })).json.id
    assert.equal((await t.req(`/d/${d}/mundo?q=Vulkan`)).status, 404)
  } finally { await x.stop() }
})

test('Nachweis: Text, Platz, kommt und geht mit dem Bild', () => {
  assert.equal(urheberVon({ authors: ['NASA/JPL &amp'], publishers: [{ name: 'X' }] }), 'NASA/JPL')
  assert.equal(urheberVon({ authors: ['k. A.'], publishers: [], source: { name: 'Bild &amp; Ton' } }), 'Bild & Ton')
  assert.equal(lizenzName('Gemeinfrei / Public Domain'), 'gemeinfrei'); assert.equal(lizenzName('CC BY', '4.0'), 'CC BY 4.0')
  assert.equal(lizenzKurz({ titel: 'Vesuv', urheber: 'Kim', lizenz: 'CC BY 4.0', lizenzUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de' }), '„Vesuv“ von Kim, CC BY 4.0 (creativecommons.org/licenses/by/4.0), über mundo.schule')
  const url = 'https://x.example/media/' + 'a'.repeat(40) + '.png'; const stil = () => ({ font: 'Inter', text: '#111827', grund: '#FFFFFF' })
  const leer = { id: 'x', components: [] }
  const mit = insertElement(leer, makeElement('image', { }, { url, width: 800, height: 600 }), () => 0.5)
  const bekannt = new Map([[url, 'Nachweis']])
  const eins = mitNachweisen(leer, mit, bekannt, stil)
  assert.equal(eins.components.length, 2)
  const t = eins.components[1]; const bild = mit.components[0]
  assert.ok(t.position.y >= bild.position.y + bild.elements[0].size.height) // darunter
  assert.equal(mitNachweisen(eins, eins, bekannt, stil), eins) // nichts zu tun: dasselbe Objekt
  const ohneText = { ...eins, components: [eins.components[0]] }
  assert.equal(mitNachweisen(eins, ohneText, bekannt, stil), ohneText) // von Hand gelöscht: bleibt weg
  assert.deepEqual(mitNachweisen(eins, { ...eins, components: [eins.components[1]] }, bekannt, stil).components, []) // Bild weg: Nachweis weg
  const gross = { id: 'y', components: [{ id: 'b', position: { x: 0, y: 0 }, elements: [{ type: 'image', data: url, position: { x: 0, y: 0 }, size: { width: 1280, height: 720 } }] }] }
  const g = nachweisTeil(gross, url, 'Lang '.repeat(60), stil()); const h = g.elements[0].points[2].y
  assert.ok(g.position.y >= 0 && g.position.y + h <= 720 && g.position.x >= 0) // vollflächig: im Bild unten
  assert.equal(nachweisSetzen(leer, url, 'x', stil), null)
})
