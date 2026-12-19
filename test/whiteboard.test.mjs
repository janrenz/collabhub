// Whiteboard: Modell (rein) und Integration (MCP, Export/Import, Suche, Vorschaubild, öffentlicher Link, Versionen)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { applyOps, summarize, fromFile, toFile, orderedElements, restoreBoard, boardText } from '../shared/boardmodel.js'
import { startServer, session, mcpClient } from './helpers.mjs'

// ---------- Modell ----------
test('Modell: Formen mit Text, Notiz, Pfeil per ref, Reihenfolge', () => {
  const r = applyOps({}, [{ op: 'add', elements: [{ type: 'rectangle', x: 0, y: 0, text: 'A', ref: 'a' }, { type: 'sticky', x: 400, y: 0, text: 'B', ref: 'b' }, { type: 'arrow', start: 'a', end: 'b' }] }])
  const s = summarize(r.changed)
  assert.deepEqual(s.map(e => e.type), ['rectangle', 'sticky', 'arrow'])
  assert.deepEqual(s.map(e => e.text), ['A', 'B', undefined])
  assert.equal(s[2].start, r.refs.a); assert.equal(s[2].end, r.refs.b)
  // Formen kennen den Pfeil (sonst folgt er beim Verschieben nicht)
  assert.ok(r.changed[r.refs.a].boundElements.some(b => b.type === 'arrow'))
  const idx = orderedElements(r.changed).map(e => e.index)
  assert.deepEqual([...idx].sort(), idx)
  assert.equal(boardText(r.changed), 'A · B')
})

test('Modell: update verschiebt Beschriftung mit, remove löst Pfeile, Fehler ändern nichts', () => {
  const a = applyOps({}, [{ op: 'add', elements: [{ type: 'ellipse', x: 0, y: 0, text: 'X', ref: 'e' }, { type: 'text', x: 0, y: 300, text: 'frei' }, { type: 'arrow', start: 'e', x: 0, y: 0, width: 100 }] }])
  const all = { ...a.changed }
  const e = all[a.refs.e]
  const lbl = all[e.boundElements.find(b => b.type === 'text').id]
  const b = applyOps(all, [{ op: 'update', id: e.id, werte: { x: 100, text: 'Y', backgroundColor: 'gelb' } }])
  const e2 = b.changed[e.id]; const l2 = b.changed[lbl.id]
  assert.equal(e2.x, 100); assert.equal(e2.backgroundColor, '#ffec99'); assert.ok(e2.version > e.version)
  assert.equal(l2.text, 'Y'); assert.equal(Math.round(l2.x - lbl.x), 100)
  const c = applyOps({ ...all, ...b.changed }, [{ op: 'remove', id: e.id }])
  const arrow = Object.values(c.changed).find(x => x.type === 'arrow')
  assert.equal(arrow.startBinding, null)
  assert.ok(c.changed[lbl.id].isDeleted)
  assert.throws(() => applyOps(all, [{ op: 'add', elements: [{ type: 'kreis' }] }]), /Unbekannter Typ/)
  assert.throws(() => applyOps(all, [{ op: 'update', id: 'gibtsnicht', werte: {} }]), /nicht gefunden/)
  assert.throws(() => applyOps(all, [{ op: 'update', id: e.id, werte: { x: 'links' } }]), /Zahl/)
  assert.throws(() => applyOps(all, [{ op: 'add', elements: [{ type: 'arrow', start: 'nope' }] }]), /nicht gefunden/)
})

test('Modell: Version wiederherstellen zählt hoch und löscht Neues', () => {
  const v1 = applyOps({}, [{ op: 'add', elements: [{ type: 'rectangle', x: 0, y: 0, ref: 'r' }] }]).changed
  const id = Object.keys(v1)[0]
  const now = { ...v1, ...applyOps(v1, [{ op: 'update', id, werte: { x: 500 } }, { op: 'add', elements: [{ type: 'text', x: 0, y: 0, text: 'neu' }] }]).changed }
  const out = restoreBoard(now, v1)
  assert.equal(out[id].x, 0); assert.ok(out[id].version > now[id].version)
  const neu = Object.values(out).find(e => e.type === 'text')
  assert.ok(neu.isDeleted)
})

test('Modell: Excalidraw-Datei hin und zurück, ohne gelöschte, mit Indizes', () => {
  const f = { type: 'excalidraw', elements: [{ id: 'a', type: 'rectangle', x: 0, y: 0, width: 10, height: 10 }, { id: 'b', type: 'text', text: 'hi', x: 0, y: 0, width: 10, height: 10 }, { id: 'c', type: 'ellipse', isDeleted: true }] }
  const byId = fromFile(JSON.stringify(f))
  assert.deepEqual(Object.keys(byId), ['a', 'b'])
  assert.ok(byId.a.index < byId.b.index)
  assert.equal(toFile(byId).elements.length, 2)
  assert.throws(() => fromFile('{"foo":1}'), /Keine Excalidraw-Datei/)
})

// ---------- Integration ----------
let srv, s, mcp
before(async () => { srv = await startServer(); s = await session(srv); mcp = mcpClient(srv, await s.agentKey()) })
after(async () => { await srv?.stop() })

test('Whiteboard: anlegen im Browser, MCP zeichnen, lesen, suchen, Fehler sind alles oder nichts', async () => {
  const id = await s.create('board', 'Tafelbild')
  const page = await (await s.req('/d/' + id)).text()
  assert.match(page, /"kind":"board"/)
  const r = await mcp('board_edit', { id, ops: [{ op: 'add', elements: [{ type: 'sticky', x: 0, y: 0, text: 'Photosynthese', ref: 'p' }, { type: 'ellipse', x: 300, y: 0, text: 'Licht', ref: 'l' }, { type: 'arrow', start: 'l', end: 'p' }] }] })
  assert.ok(!r.isError, r.text)
  assert.equal(r.json.elemente.length, 3)
  const bad = await mcp('board_edit', { id, ops: [{ op: 'add', elements: [{ type: 'text', x: 0, y: 0, text: 'soll nicht bleiben' }] }, { op: 'remove', id: 'gibtsnicht' }] })
  assert.ok(bad.isError); assert.match(bad.text, /Nichts wurde geändert/)
  const read = await mcp('read', { id })
  assert.equal(read.json.art, 'board')
  assert.deepEqual(read.json.elemente.map(e => e.text).filter(Boolean), ['Photosynthese', 'Licht'])
  const hits = await mcp('search', { query: 'photosynthese' })
  assert.ok(hits.json.treffer.some(h => h.id === id && h.art === 'board'), hits.text)
  // Vorschaubild zeigt die Texte
  const svg = await (await s.req(`/d/${id}/thumb.svg`)).text()
  assert.match(svg, /Photosynthese/)
  // Mit einem anderen Werkzeug geht es nicht
  const t = await mcp('create', { kind: 'text', title: 'kein Board' })
  assert.ok((await mcp('board_edit', { id: t.json.id, ops: [{ op: 'clear' }] })).isError)
})

test('Whiteboard: create mit Elementen, Export und Import als .excalidraw', async () => {
  const c = await mcp('create', { kind: 'board', title: 'Ablauf', elements: [{ type: 'rectangle', x: 0, y: 0, text: 'Start', ref: 's' }, { type: 'diamond', x: 0, y: 200, text: 'OK?', ref: 'd' }, { type: 'arrow', start: 's', end: 'd' }] })
  assert.ok(!c.isError, c.text)
  const ex = await s.req(`/d/${c.json.id}/export.excalidraw`)
  assert.equal(ex.status, 200)
  assert.match(ex.headers.get('content-disposition'), /whiteboard\.excalidraw/)
  const file = await ex.json()
  assert.equal(file.type, 'excalidraw')
  assert.equal(file.elements.length, 5) // drei Formen/Pfeil + zwei Beschriftungen
  // Bild als data:-URL wandert beim Import nach /media
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  file.files = { f1: { id: 'f1', mimeType: 'image/png', dataURL: 'data:image/png;base64,' + png, created: 1 } }
  const imp = await (await s.req('/import', { method: 'POST', headers: { 'x-filename': 'Ablauf%20Kopie.excalidraw' }, body: JSON.stringify(file) })).json()
  assert.ok(imp.id, JSON.stringify(imp))
  const again = await (await s.req(`/d/${imp.id}/export.excalidraw`)).json()
  assert.equal(again.elements.length, 5)
  assert.match(again.files.f1.dataURL, /\/media\/[a-f0-9]{40}\.png$/)
  const broken = await s.req('/import', { method: 'POST', headers: { 'x-filename': 'kaputt.excalidraw' }, body: '{"nope":1}' })
  assert.equal(broken.status, 400)
})

test('Bilder hochladen: roh oder als JSON mit Base64 (Buzz-Plugin)', async () => {
  const c = await mcp('create', { kind: 'board', title: 'Bilder' })
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const raw = await (await s.req(`/d/${c.json.id}/media`, { method: 'POST', body: Buffer.from(png, 'base64') })).json()
  assert.match(raw.url, /\/media\/[a-f0-9]{40}\.png$/)
  const viaJson = await (await s.req(`/d/${c.json.id}/media`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: png }) })).json()
  assert.equal(viaJson.url, raw.url)
  const bad = await s.req(`/d/${c.json.id}/media`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{kaputt' })
  assert.equal(bad.status, 400)
})

test('Whiteboard: öffentlicher Link liefert nur Elemente und eigene Bilder', async () => {
  const c = await mcp('create', { kind: 'board', title: 'Öffentlich', elements: [{ type: 'text', x: 0, y: 0, text: 'Hallo Welt' }] })
  const id = c.json.id
  assert.equal((await s.form(`/d/${id}/public`, { confirm: '1', days: '7' })).status, 303)
  const link = /\/s\/[\w-]{10,}/.exec(await (await s.req(`/d/${id}`)).text())?.[0]
  assert.ok(link)
  const res = await fetch(srv.base + link)
  const html = await res.text()
  assert.match(html, /Hallo Welt/)
  assert.match(res.headers.get('content-security-policy'), /connect-src 'self'/)
})

test('Whiteboard: Version wiederherstellen (MCP restore)', async () => {
  const c = await mcp('create', { kind: 'board', title: 'Versionen', elements: [{ type: 'text', x: 0, y: 0, text: 'erste Fassung' }] })
  const id = c.json.id
  await mcp('board_edit', { id, ops: [{ op: 'clear' }, { op: 'add', elements: [{ type: 'text', x: 0, y: 0, text: 'zweite Fassung' }] }] })
  const hist = await mcp('history', { id })
  const first = hist.json.find(v => v.notiz === 'Angelegt')
  assert.ok(first, hist.text)
  const r = await mcp('restore', { id, v: first.v })
  assert.ok(!r.isError, r.text)
  const read = await mcp('read', { id })
  assert.deepEqual(read.json.elemente.map(e => e.text), ['erste Fassung'])
})

test('Modell: gefährliche Schlüssel (__proto__) werden ignoriert', () => {
  const byId = fromFile(JSON.stringify({ elements: [{ id: '__proto__', type: 'rectangle' }, { id: 'ok1', type: 'rectangle' }] }))
  assert.deepEqual(Object.keys(byId), ['ok1'])
  assert.equal({}.polluted, undefined)
  assert.throws(() => applyOps(byId, [{ op: 'remove', id: '__proto__' }]), /nicht gefunden/)
  assert.throws(() => applyOps(byId, [{ op: 'add', elements: [{ type: 'arrow', start: 'constructor' }] }]), /nicht gefunden/)
  const out = restoreBoard({}, JSON.parse('{"__proto__":{"id":"x","type":"text","polluted":1}}'))
  assert.deepEqual(Object.keys(out), [])
})
