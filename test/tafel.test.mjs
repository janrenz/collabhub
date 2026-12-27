// Whiteboard (Art tafel): Agent ändert, prüft und sieht; Suche, Versionen, Export, öffentlicher Link, Übernahme, Rollen
import { test, before, after, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { startServer, session, loginLink, mcpClient } from './helpers.mjs'
import { SharedDocument } from '../vendor/whiteboard/src/collaboration/document.js'
import { contributionKey } from '../vendor/whiteboard/src/facilitation/model.js'
import { item } from '../vendor/whiteboard/src/model.js'

let srv, admin, mcp, id
before(async () => { srv = await startServer(); admin = await session(srv); mcp = mcpClient(srv, await admin.agentKey()); id = await admin.create('tafel', 'Projektwoche') })
after(() => srv.stop())
const edit = (ops, doc = id) => mcp('tafel_edit', { id: doc, ops })
const add = (...elements) => ({ op: 'add', elements })
const texte = r => r.json.elemente.map(e => e.text).filter(Boolean).sort()
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8DwnwEJMBEgAQDXiQIEk0mLXAAAAABJRU5ErkJggg=='

test('Agent legt an, verbindet, ändert, löscht und sieht das Ergebnis', async () => {
  const r = await edit([add({ type: 'arrow', start: 'a', end: 'b' }, { type: 'sticky', ref: 'a', x: 0, y: 0, text: 'Schulgarten', backgroundColor: 'gruen' }, { type: 'diamond', ref: 'b', x: 400, y: 0, text: 'Passt das Wetter?' }), { op: 'update', id: 'a', werte: { text: 'Schulgarten planen' } }])
  assert.equal(r.isError, false, r.text)
  assert.deepEqual(texte(r), ['Passt das Wetter?', 'Schulgarten planen'])
  const pfeil = r.json.elemente.find(e => e.type === 'arrow')
  assert.equal(pfeil.start, r.json.refs.a); assert.equal(pfeil.end, r.json.refs.b); assert.ok(pfeil.width > 150)
  assert.deepEqual(r.json.pruefung, ['Keine Auffälligkeiten.'])
  const bild = r.content.find(c => c.type === 'image'); assert.equal(bild.mimeType, 'image/png'); assert.ok(bild.data.length > 3000)
  const weg = await edit([{ op: 'remove', id: r.json.refs.a }])
  assert.deepEqual(texte(weg), ['Passt das Wetter?']); assert.equal(weg.json.elemente.length, 1)
})
test('Ein falscher Schritt ändert nichts', async () => {
  for (const op of [{ op: 'remove', id: 'gibt-es-nicht' }, add({ type: 'quatsch' }), add({ type: 'arrow', start: 'x', end: 'y' }), add({ type: 'link', x: 0, y: 0, url: 'javascript:alert(1)' }), { op: 'update', id: '__proto__', werte: { text: 'x' } }]) {
    const r = await edit([add({ type: 'sticky', text: 'darf nicht bleiben' }), op])
    assert.equal(r.isError, true, JSON.stringify(op)); assert.match(r.text, /Nichts wurde geändert/)
  }
  assert.deepEqual(texte(await edit([add({ type: 'text', x: 0, y: 400, text: 'Danach' })])), ['Danach', 'Passt das Wetter?'])
})
test('Prüfung: Formen wachsen mit dem Text, Überdeckungen werden gemeldet', async () => {
  const doc = await admin.create('tafel', 'Prüfung')
  const lang = 'Ein ziemlich langer Text, der in eine kleine Form gar nicht hineinpassen kann. '.repeat(4)
  const r = await edit([add({ type: 'rectangle', x: 0, y: 0, width: 160, height: 40, text: lang }, { type: 'ellipse', x: 100, y: 10, text: 'Darüber' })], doc)
  assert.ok(r.json.elemente[0].height > 200, 'Form ist gewachsen'); assert.match(r.json.angepasst[0], /damit der Text passt/)
  assert.ok(r.json.pruefung.some(p => /überdecken sich/.test(p)), r.json.pruefung.join())
  const v = await mcp('tafel_preview', { id: doc, x: 0, y: 0, width: 200, height: 200 })
  assert.ok(v.content.some(c => c.type === 'image'))
})
test('Rahmen nimmt seinen Inhalt mit, leeren sichert vorher eine Version', async () => {
  const doc = await admin.create('tafel', 'Rahmen')
  const r = await edit([add({ type: 'frame', ref: 'f', x: 0, y: 0, text: 'Woche 1' }, { type: 'sticky', ref: 'n', x: 50, y: 60, text: 'Montag' })], doc)
  assert.equal(r.json.elemente.find(e => e.text === 'Montag').frame, r.json.refs.f)
  const m = await edit([{ op: 'update', id: r.json.refs.f, werte: { x: 1000 } }], doc)
  assert.equal(m.json.elemente.find(e => e.text === 'Montag').x, 1050)
  assert.equal((await edit([{ op: 'clear' }], doc)).json.anzahl, 0)
  const v = await (await admin.req(`/d/${doc}/versions`)).json()
  assert.ok(v.some(x => /Montag/.test(x.text)))
})
test('Anlegen mit Vorlage und Elementen', async () => {
  const r = await mcp('create', { kind: 'tafel', title: 'Mit Vorlage', vorlage: 'kanban' })
  assert.equal(r.isError, false, r.text)
  assert.ok((await mcp('read', { id: r.json.id })).json.anzahl > 10)
  assert.equal((await mcp('create', { kind: 'tafel', title: 'x', vorlage: 'gibtsnicht' })).isError, true)
})
test('Text ist auffindbar, alter Stand lässt sich zurückholen', async () => {
  const v = (await (await admin.req(`/d/${id}/versions`)).json())[0].v
  assert.ok(texte(await edit([add({ type: 'sticky', x: 900, y: 0, text: 'Zuviel' })])).includes('Zuviel'))
  assert.equal((await admin.req(`/d/${id}/restore`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ v }) })).status, 200)
  const danach = (await mcp('read', { id })).json.elemente.map(e => e.text)
  assert.equal(danach.includes('Zuviel'), false); assert.ok(danach.includes('Passt das Wetter?'))
  assert.match(await (await admin.req('/suche?q=Wetter')).text(), /Projektwoche/)
})
test('Exporte, frühere Fassung, Kachel, öffentlicher Link und Import der eigenen Datei', async () => {
  const svg = await (await admin.req(`/d/${id}/export.svg`)).text()
  assert.match(svg, /^<svg/); assert.match(svg, /Passt das/)
  assert.equal(Buffer.from(await (await admin.req(`/d/${id}/export.png`)).arrayBuffer()).toString('latin1', 1, 4), 'PNG')
  const datei = await (await admin.req(`/d/${id}/export.whiteboard`)).text()
  assert.equal(JSON.parse(datei).format, 'collabhub-whiteboard')
  const f = await admin.req(`/d/${id}/fassung/1`); assert.equal(f.status, 200)
  await admin.form(`/d/${id}/public`, { action: 'create', days: '30', confirm: '1' })
  const link = /value="?[^"]*(\/s\/[A-Za-z0-9_-]+)/.exec(await (await admin.req(`/d/${id}?panel=share`)).text())?.[1] || /\/s\/[A-Za-z0-9_-]{10,}/.exec(await (await admin.req(`/d/${id}`)).text())[0]
  const pub = await (await fetch(srv.base + link)).text()
  assert.match(pub, /Passt das/); assert.match(pub, /"kind":"tafel"/)
})
test('Klassisches Whiteboard als neues kopieren: Inhalt kommt mit, Original bleibt', async () => {
  const alt = await mcp('create', { kind: 'board', title: 'Altes Board', elements: [{ type: 'sticky', x: 0, y: 0, text: 'Idee', ref: 'a' }, { type: 'diamond', x: 400, y: 0, text: 'Frage', ref: 'b' }, { type: 'arrow', start: 'a', end: 'b' }] })
  const vorher = (await mcp('read', { id: alt.json.id })).json.elemente
  const r = await admin.form(`/d/${alt.json.id}/copy`, { als: 'tafel' })
  assert.equal(r.status, 303)
  const neu = (await mcp('read', { id: r.headers.get('location').split('/').pop() })).json
  assert.equal(neu.art, 'tafel'); assert.deepEqual(neu.elemente.map(e => e.type).sort(), ['arrow', 'diamond', 'sticky'])
  const pfeil = neu.elemente.find(e => e.type === 'arrow'); assert.ok(pfeil.start && pfeil.end)
  assert.deepEqual((await mcp('read', { id: alt.json.id })).json.elemente, vorher)
})
test('Übernahme: Stiftdruck, Rahmen und Farben; was nicht geht, wird genannt', async () => {
  process.env.DATA_DIR = srv.dir; process.env.PUBLIC_URL = srv.base
  const { ausExcalidraw } = await import('../plugins/tafel/excalidraw.js')
  const e = (o) => ({ x: 0, y: 0, width: 100, height: 50, index: 'a' + o.id, strokeColor: '#e03131', backgroundColor: 'transparent', opacity: 100, ...o })
  const r = ausExcalidraw({ s: e({ id: '1', type: 'freedraw', points: [[0, 0], [10, 10], [40, 20]], pressures: [0.1, 0.5, 0.9], simulatePressure: false }), t: e({ id: '2', type: 'text', text: 'Hallo', fontSize: 20, opacity: 50 }), f: e({ id: '3', type: 'frame', name: 'Bereich', x: -10, y: -10, width: 400, height: 300 }), z: e({ id: '4', type: 'line', points: [[0, 0], [50, 0], [50, 50], [0, 0]] }) })
  const pen = r.items.find(i => i.id === '1')
  assert.deepEqual(pen.points.map(p => p[2]), [0.1, 0.5, 0.9]); assert.equal(pen.color, '#e03131')
  assert.equal(r.items[0].type, 'frame'); assert.equal(pen.parentId, '3')
  assert.equal(r.items.find(i => i.id === '4').type, 'pen')
  assert.deepEqual(r.verloren, ['Durchsichtigkeit (1)'])
})

// ---------- Rollen: Der Server setzt die Moderationsregeln durch, auch wenn jemand die Oberfläche umgeht ----------
const offen = new Set()
afterEach(() => { for (const zu of offen) zu(); offen.clear() })
async function live (wer, doc) {
  const ydoc = new Y.Doc()
  const p = new WebsocketProvider(srv.base.replace('http', 'ws') + '/ws', doc, ydoc, { WebSocketPolyfill: class extends WebSocket { constructor (u) { super(u, { headers: { cookie: wer.cookie, origin: srv.base } }) } }, disableBc: true })
  const codes = []; p.on('connection-close', e => { if (e?.code) { codes.push([e.code, String(e.reason)]); p.shouldConnect = false } })
  await new Promise(resolve => p.once('sync', resolve))
  const lies = () => { const s = new SharedDocument(Y.encodeStateAsUpdate(ydoc)); try { return s.snapshot('t') } finally { s.destroy() } }
  const setze = fn => { const v = Y.encodeStateVector(ydoc); const s = new SharedDocument(Y.encodeStateAsUpdate(ydoc)); const b = structuredClone(s.snapshot('t')); fn(b); s.commit(b); Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(s.doc, v)); s.destroy() }
  const zu = () => { offen.delete(zu); p.destroy(); ydoc.destroy() }
  offen.add(zu)
  return { ydoc, codes, lies, setze, zu }
}
const warte = async (fn, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise(resolve => setTimeout(resolve, 40)) } return false }

test('Gesperrtes Whiteboard: Mitarbeitende können nur Notizen beitragen; die Einstellung „alle moderieren“ hebt das auf', async () => {
  const doc = await admin.create('tafel', 'Gesperrt')
  await admin.form(`/d/${doc}/settings`, { team: '1' })
  const ben = await session(srv, await loginLink(srv.base, 'Ben Beispiel')); const benMcp = mcpClient(srv, await ben.agentKey())
  const a = await live(admin, doc)
  a.setze(b => { b.items.push(item('rect', 0, 0, { id: 'fest', text: 'Fest' })) })
  let b = await live(ben, doc)
  assert.equal(b.lies().items.length, 1)
  // Offen: Mitarbeitende dürfen Inhalte ändern, aber nicht moderieren
  b.setze(x => { x.items[0].text = 'Von Ben' })
  assert.ok(await warte(() => a.lies().items[0]?.text === 'Von Ben'))
  b.setze(x => { x.workshop = { ...(x.workshop || {}), settings: { lock: 'frozen' } } })
  assert.ok(await warte(() => b.codes.length)); assert.deepEqual(b.codes[0], [4409, 'Das darf nur die Moderation.']); assert.equal(a.lies().workshop?.settings, undefined)
  b.zu()
  a.setze(x => { x.workshop = { ...(x.workshop || {}), settings: { lock: 'contribute' } } })
  b = await live(ben, doc)
  b.setze(x => { x.items[0].text = 'Heimlich' })
  assert.ok(await warte(() => b.codes.length)); assert.match(b.codes[0][1], /gesperrt/); assert.equal(a.lies().items[0].text, 'Von Ben')
  b.zu(); b = await live(ben, doc)
  const benId = /"me":\{"id":"([^"]+)"/.exec(await (await ben.req(`/d/${doc}`)).text())[1]
  b.setze(x => { x.items.push(item('note', 300, 0, { id: 'n1', text: 'Beitrag' })); x.workshop = { ...x.workshop, [contributionKey('n1')]: { by: benId, name: 'Ben Beispiel', at: Date.now() } } })
  assert.ok(await warte(() => a.lies().items.length === 2), JSON.stringify(b.codes))
  // Der Agent von Ben hat dieselben Grenzen, und eine alte Version ist kein Umweg
  const r = await benMcp('tafel_edit', { id: doc, ops: [{ op: 'remove', id: 'fest' }] }); assert.equal(r.isError, true); assert.match(r.text, /gesperrt/)
  assert.equal((await ben.req(`/d/${doc}/restore`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ v: 1 }) })).status, 403)
  // Alle dürfen moderieren
  await admin.form(`/d/${doc}/settings`, { moderation: 'alle' })
  assert.ok(await warte(() => b.codes.length)); assert.equal(b.codes[0][1], 'rolle'); b.zu()
  b = await live(ben, doc)
  b.setze(x => { x.items.find(i => i.id === 'fest').text = 'Jetzt erlaubt' })
  assert.ok(await warte(() => a.lies().items.some(i => i.text === 'Jetzt erlaubt')))
  a.zu(); b.zu()
})
test('Verdeckte Notizen: Text erscheint weder bei Agenten noch im Export noch öffentlich', async () => {
  const doc = await admin.create('tafel', 'Verdeckt')
  const a = await live(admin, doc)
  a.setze(b => { b.items.push(item('note', 0, 0, { id: 'g', text: 'Geheimnis' })); b.workshop = { settings: { private: 'runde1' }, [contributionKey('g')]: { by: 'u_jemand', at: Date.now(), round: 'runde1' } } })
  assert.ok(await warte(async () => (await mcp('read', { id: doc })).json.anzahl === 1))
  assert.doesNotMatch((await mcp('read', { id: doc })).text, /Geheimnis/)
  for (const f of ['svg', 'whiteboard']) assert.doesNotMatch(await (await admin.req(`/d/${doc}/export.${f}`)).text(), /Geheimnis/)
  a.zu()
})
test('Anhang nur am Whiteboard, nur zum Herunterladen', async () => {
  const schick = (doc, q = '?anhang=1') => admin.req(`/d/${doc}/media${q}`, { method: 'POST', body: Buffer.from('<script>alert(1)</script>') })
  const r = await schick(id); assert.equal(r.status, 200)
  const d = await fetch((await r.json()).url)
  assert.equal(d.headers.get('content-type'), 'application/octet-stream'); assert.equal(d.headers.get('content-disposition'), 'attachment'); assert.match(d.headers.get('content-security-policy'), /sandbox/)
  assert.equal((await schick(id, '')).status, 400)
  assert.equal((await schick(await admin.create('text', 'T'))).status, 400)
  assert.equal((await admin.req(`/d/${id}/media`, { method: 'POST', body: Buffer.from(PNG, 'base64') })).status, 200)
})

test('Mehrere Seiten: jede Kennung im Bild gibt es nur einmal, Verweise bleiben gültig', async () => {
  const { zeichne } = await import('../plugins/tafel/bild.js')
  const { vorlage } = await import('../plugins/tafel/vorlagen.js')
  const seiten = zeichne(vorlage('retro-ssc'), {}, { rahmen: true })
  assert.equal(seiten.length, 5)
  const alle = seiten.map(s => s.svg).join('')
  const ids = [...alle.matchAll(/ id="([^"]+)"/g)].map(m => m[1])
  assert.equal(new Set(ids).size, ids.length)
  for (const [, id] of alle.matchAll(/clip-path="url\(#([^)]+)\)"/g)) assert.ok(ids.includes(id), id)
})

test('Vorlagen, Bausteine und Symbole gibt es vollständig auf Deutsch', async () => {
  const { TEMPLATE_CATALOG, fromTemplate } = await import('../vendor/whiteboard/src/templates.js')
  const { COMPONENTS, componentItems } = await import('../vendor/whiteboard/src/component-library.js')
  const { ICONS } = await import('../vendor/whiteboard/src/icon-library.js')
  const { satz } = await import('../web/tafel/vorlagen-de.js')
  const vorlagen = (await import('../web/tafel/vorlagen.json', { with: { type: 'json' } })).default
  const texte = (await import('../web/tafel/deutsch.json', { with: { type: 'json' } })).default
  const da = t => !/[A-Za-z]{2}/.test(t) || t in vorlagen || t in texte
  const fehlt = new Set()
  for (const e of [...TEMPLATE_CATALOG, ...COMPONENTS, ...ICONS]) for (const t of [e.name[0], e.description?.[0]]) if (t && !da(t)) fehlt.add(t)
  for (const items of [...TEMPLATE_CATALOG.map(t => fromTemplate(t.id, 'en').items), ...COMPONENTS.map(c => componentItems(c.id, 'en'))]) {
    for (const i of items) for (const t of [i.text, i.alt, ...(i.cells || []).flat()]) if (t && !da(t)) fehlt.add(t)
  }
  assert.deepEqual([...fehlt], [])
  assert.equal(satz('Kanban board'), 'Kanban-Board')
  assert.ok(fromTemplate('kanban', 'de').items.some(i => i.task?.status === 'done'), 'Spalte „Fertig“ gibt den Status')
})

test('Oberfläche am Stück für das Buzz-Plugin: ohne eigene Adressen, Schriften und PDF-Leser über die Brücke', async () => {
  const { tafelBuendel } = await import('../web/tafel/build.mjs')
  const b = await tafelBuendel()
  assert.ok(b.js.length > 1e6 && b.pdf.length > 1e6); assert.match(b.html, /^<div id="app">/)
  assert.doesNotMatch(b.css, /@font-face/); assert.match(b.css, /laser-flaeche/)
  assert.ok(/hub\.pdf/.test(b.js) && /hub\.schriften/.test(b.js))
  assert.ok(!/import\(["'][./a-z]/.test(b.js), 'nichts wird nachgeladen'); assert.match(b.lizenzen, /lucide/)
})
