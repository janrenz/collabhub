// Whiteboard: Modell (rein) und Integration (MCP, Export/Import, Suche, Vorschaubild, öffentlicher Link, Versionen)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { applyOps, summarize, fromFile, toFile, orderedElements, restoreBoard, boardText, wrapText, lineWidth, textSize, labelBox, checkLayout } from '../shared/boardmodel.js'
import { startServer, session, mcpClient } from './helpers.mjs'

// ---------- Modell ----------
// Beschriftung passt in ihre Form (wie Excalidraw den Platz rechnet)
const fits = (shape, lbl) => {
  const box = labelBox(shape, lbl.fontSize)
  return lbl.text.split('\n').every(l => lineWidth(l, lbl.fontSize) <= box.width + 0.5) && textSize(lbl.text, lbl.fontSize).height <= box.height + 0.5
}
const labelOf = (els, shape) => els.find(e => e.type === 'text' && e.containerId === shape.id)

test('Modell: Text bricht um, die Form wächst, bis er passt (Notiz, Rechteck, Raute, Ellipse)', () => {
  assert.equal(wrapText('eins zwei drei', lineWidth('eins zwei', 20), 20), 'eins zwei\ndrei')
  assert.equal(wrapText('Absatz eins\nzwei', 1000, 20), 'Absatz eins\nzwei')
  assert.ok(wrapText('x'.repeat(80), 200, 20).split('\n').every(l => lineWidth(l, 20) <= 200))
  const long = 'Das ist eine sehr lange Notiz mit vielen Wörtern, die nie in 200 mal 160 Pixel passt, weil sie ausführlich ist und noch mehr Text enthält'
  const r = applyOps({}, [{ op: 'add', elements: [
    { type: 'sticky', x: 0, y: 0, text: long },
    { type: 'rectangle', x: 400, y: 0, width: 120, height: 40, text: 'Unterrichtsvorbereitung und Nachbereitung' },
    { type: 'diamond', x: 0, y: 500, text: 'Ist die Entscheidung schon getroffen?' },
    { type: 'ellipse', x: 400, y: 500, text: 'Ellipse mit einem längeren Text darin' }
  ] }])
  const els = Object.values(r.changed)
  const shapes = els.filter(e => e.type !== 'text')
  assert.equal(shapes.length, 4)
  for (const sh of shapes) assert.ok(fits(sh, labelOf(els, sh)), `${sh.type}: ${labelOf(els, sh).text}`)
  assert.ok(shapes[0].height > 160, 'Notiz wird höher')
  assert.equal(shapes[0].width, 200, 'Notiz bleibt 200 breit')
  assert.ok(shapes[1].width > 120 && shapes[1].height > 40, 'zu kleines Rechteck wächst')
  assert.equal(r.notes.length, 1)
  assert.match(r.notes[0], /damit der Text passt breiter .* und höher/)
  assert.deepEqual(checkLayout(r.changed), [])
})

test('Modell: update mit Text, Größe oder Schrift passt die Form an; Beschriftung-ID geht auch', () => {
  const r = applyOps({}, [{ op: 'add', elements: [{ type: 'rectangle', x: 0, y: 0, width: 200, height: 80, text: 'Kurz', ref: 'a' }, { type: 'rectangle', x: 0, y: 300, text: 'ohne' }] }])
  const id = r.refs.a
  const lblId = Object.values(r.changed).find(e => e.containerId === id).id
  let cur = r.changed
  const step = ops => { const x = applyOps(cur, ops); cur = { ...cur, ...x.changed }; return x }
  const s1 = step([{ op: 'update', id, werte: { text: 'Jetzt ein deutlich längerer Text, der in die Breite von 200 Pixeln nicht mehr in eine Zeile passt' } }])
  assert.ok(cur[id].height > 80); assert.ok(fits(cur[id], cur[lblId])); assert.match(s1.notes[0], /höher/)
  step([{ op: 'update', id, werte: { width: 120 } }])
  assert.equal(cur[id].width, 120); assert.ok(fits(cur[id], cur[lblId]))
  step([{ op: 'update', id: lblId, werte: { fontSize: 36 } }])
  assert.equal(cur[lblId].fontSize, 36); assert.ok(fits(cur[id], cur[lblId]))
  step([{ op: 'update', id, werte: { x: 500 } }])
  assert.ok(cur[lblId].x > 500 && cur[lblId].x < 500 + cur[id].width, 'Beschriftung zieht mit')
})

test('Modell: Prüfung meldet zu großen Text und Überdeckungen, nicht aber Enthaltenes', () => {
  const r = applyOps({}, [{ op: 'add', elements: [{ type: 'rectangle', x: 0, y: 0, text: 'A', ref: 'a' }, { type: 'rectangle', x: 100, y: 10, text: 'B' }, { type: 'rectangle', x: 600, y: 0, width: 400, height: 400 }, { type: 'rectangle', x: 650, y: 50, text: 'drin' }] }])
  const els = { ...r.changed }
  // von Hand zu klein gemacht (z. B. alte oder von Menschen gezogene Form)
  const a = r.refs.a; els[a] = { ...els[a], height: 20 }
  const w = checkLayout(els, [a])
  assert.ok(w.some(t => /ragt über die Form hinaus/.test(t)), w.join('\n'))
  assert.ok(w.some(t => /überdecken sich/.test(t)), w.join('\n'))
  assert.equal(w.filter(t => /überdecken/.test(t)).length, 1, 'enthaltene Form zählt nicht')
})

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
  assert.equal(l2.text, 'Y'); assert.ok(Math.abs((l2.x + l2.width / 2) - (e2.x + e2.width / 2)) < 1, 'Beschriftung bleibt mittig')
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

const isPng = c => c.type === 'image' && c.mimeType === 'image/png' && Buffer.from(c.data, 'base64').subarray(1, 4).toString() === 'PNG'

test('Whiteboard: Änderungen liefern Prüfung und Vorschaubild, board_preview zeigt Ausschnitte', async () => {
  const c = await mcp('create', { kind: 'board', title: 'Vorschau', elements: [{ type: 'sticky', x: 0, y: 0, text: 'Eine lange Notiz, die früher über den Rand lief, weil die Notiz immer 200 mal 160 groß war', ref: 'n' }] })
  assert.ok(!c.isError, c.text)
  assert.ok(c.content.some(isPng), 'create liefert ein PNG')
  assert.deepEqual(c.json.pruefung, ['Keine Auffälligkeiten.'])
  const id = c.json.id
  const e = await mcp('board_edit', { id, ops: [{ op: 'add', elements: [{ type: 'rectangle', x: 100, y: 50, text: 'liegt drüber' }] }] })
  assert.ok(!e.isError, e.text)
  assert.ok(e.content.some(isPng), 'board_edit liefert ein PNG')
  assert.ok(e.json.pruefung.some(t => /überdecken sich/.test(t)), e.json.pruefung.join('\n'))
  assert.match(e.json.kontrolle, /Vorschaubild/)
  const p = await mcp('board_preview', { id, x: 0, y: 0, width: 100, height: 100 })
  assert.ok(!p.isError, p.text)
  assert.ok(p.content.some(isPng))
  assert.deepEqual(p.json.ausschnitt, { x: 0, y: 0, width: 100, height: 100 })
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
