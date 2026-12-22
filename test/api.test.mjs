// Integration: echter Server, Web-Schnittstelle und MCP-Werkzeuge
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import { startServer, session, mcpClient, freePort } from './helpers.mjs'

const SECRET = 'geheim-geheim-geheim-geheim-123'
let srv, s, mcp, druck, druckCalls = []

// Ersatz für den Druckdienst: holt die Einheit wie der echte Dienst beim „Werk“ ab
async function fakeDruck () {
  const port = await freePort()
  const server = http.createServer(async (req, res) => {
    const m = /^\/einheiten\/([^/]+)\/pdf\?fassung=(\w+)/.exec(req.url)
    if (!m) { res.writeHead(404); return res.end() }
    const werk = `${srv.base}/druck-werk/${SECRET}`
    const r = await fetch(`${werk}/einheiten/${m[1]}/json`)
    if (!r.ok) { res.writeHead(502, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ fehler: 'werk ' + r.status })) }
    const unit = await r.json()
    const her = await (await fetch(werk + '/')).json()
    druckCalls.push({ mark: m[1], fassung: m[2], unit, her })
    res.writeHead(200, { 'content-type': 'application/pdf' }); res.end(`%PDF-1.7 ${unit.titel} ${m[2]}`)
  })
  await new Promise(r => server.listen(port, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise(r => server.close(r)) }
}

before(async () => {
  druck = await fakeDruck() // holt die Einheit erst beim Aufruf bei srv ab
  srv = await startServer({ DRUCK_URL: druck.url, DRUCK_SECRET: SECRET })
  s = await session(srv)
  mcp = mcpClient(srv, await s.agentKey())
})
after(async () => { await srv?.stop(); await druck?.close?.() })

test('Jede Art lässt sich anlegen und öffnen', async () => {
  for (const kind of ['text', 'sheet', 'slides', 'app', 'db', 'einheit', 'board']) {
    const id = await s.create(kind, `Test ${kind}`)
    const r = await s.req('/d/' + id)
    assert.equal(r.status, 200, kind)
    assert.match(await r.text(), new RegExp(`"kind":"${kind}"`))
  }
})

test('Exporte je Art', async () => {
  const cases = { text: ['md'], sheet: ['xlsx', 'csv'], slides: ['pptx'], db: ['csv'], einheit: ['yaml'], board: ['excalidraw'] }
  for (const [kind, fmts] of Object.entries(cases)) {
    const id = await s.create(kind, `Export ${kind}`)
    for (const f of fmts) {
      const r = await s.req(`/d/${id}/export.${f}`)
      assert.equal(r.status, 200, `${kind}.${f}`)
      assert.match(r.headers.get('cache-control') || '', /no-store/, `${kind}.${f} darf kein Proxy speichern`)
    }
    assert.equal((await s.req(`/d/${id}/export.exe`)).status, 404)
  }
})

test('MCP: Text anlegen, gezielt ändern, suchen', async () => {
  const c = await mcp('create', { kind: 'text', title: 'Protokoll', markdown: '# Protokoll\n\n## Punkte\n- eins\n' })
  assert.ok(!c.isError, c.text)
  const id = c.json.id
  assert.ok(!(await mcp('insert', { id, markdown: '- zwei', where: 'end' })).isError)
  const r = await mcp('read', { id })
  assert.match(r.json.markdown, /- zwei/)
  const sr = await mcp('search', { query: 'zwei' })
  assert.ok(sr.json.treffer.some(t => t.id === id))
})

test('MCP: Tabelle rechnet', async () => {
  const c = await mcp('create', { kind: 'sheet', title: 'Rechnen', cells: { A1: '2', A2: '3', A3: '=SUMME(A1:A2)' } })
  assert.ok(!c.isError, c.text)
  const r = await mcp('read', { id: c.json.id })
  assert.match(r.json.tabelle, /3 \| 5/)
  assert.equal(r.json.formeln.A3, '=SUMME(A1:A2)')
})

test('MCP: Datenbank, alles oder nichts', async () => {
  const c = await mcp('create', { kind: 'db', title: 'Ausleihe', fields: [{ name: 'Gerät' }, { name: 'Zustand', type: 'select', options: ['gut', 'defekt'] }], records: [{ Gerät: 'iPad', Zustand: 'gut' }] })
  const id = c.json.id
  const bad = await mcp('db_edit', { id, ops: [{ op: 'add', values: { Gerät: 'Beamer' } }, { op: 'add', values: { Zustand: 'kaputt' } }] })
  assert.ok(bad.isError); assert.match(bad.text, /Nichts wurde geändert/)
  const ok = await mcp('db_edit', { id, ops: [{ op: 'add', values: { Gerät: 'Beamer', Zustand: 'defekt' } }] })
  assert.equal(ok.json.anzahl, 2)
  const csv = await (await s.req(`/d/${id}/export.csv`)).text()
  assert.match(csv, /Beamer;defekt/)
})

test('Lerneinheit: YAML-Import, Export ist verlustfrei', async () => {
  const yaml = fs.readFileSync(new URL('./fixtures/einheit-alle-typen.yaml', import.meta.url))
  const r = await s.req('/import', { method: 'POST', headers: { 'x-filename': 'alle.yaml', 'content-type': 'application/octet-stream' }, body: yaml })
  assert.equal(r.status, 200)
  const { id } = await r.json()
  const out = await (await s.req(`/d/${id}/export.yaml`)).text()
  const YAML = (await import('yaml')).default
  const a = YAML.parse(yaml.toString()); const b = YAML.parse(out)
  assert.equal(b.titel, 'Alle Blocktypen')
  assert.deepEqual(b.abschnitte.map(x => x.bloecke.length), a.abschnitte.map(x => x.bloecke.length))
  const bad = await s.req('/import', { method: 'POST', headers: { 'x-filename': 'x.yaml', 'content-type': 'application/octet-stream' }, body: 'nur: text' })
  assert.equal(bad.status, 400)
})

test('MCP: Lerneinheit anlegen und mit einheit_edit ändern', async () => {
  const c = await mcp('create', { kind: 'einheit', title: 'Brüche', einheit: { fach: 'Mathematik', stufe: 6, lernziele: [{ id: 'z1', text: 'vergleichen' }], abschnitte: [{ id: 'a1', titel: 'Üben', bloecke: [{ typ: 'merksatz', text: 'Merke' }] }] } })
  assert.ok(!c.isError, c.text)
  const id = c.json.id
  const ed = await mcp('einheit_edit', { id, ops: [
    { op: 'add_block', abschnitt: 'a1', block: { typ: 'einfachauswahl', auftrag: 'Was ist größer?', optionen: [{ text: '3/5', richtig: true }, { text: '2/5' }] } },
    { op: 'add_section', titel: 'Abschluss' },
    { op: 'set_meta', werte: { dauer_minuten: 30 } }
  ] })
  assert.ok(!ed.isError, ed.text)
  const u = ed.json.einheit
  assert.equal(u.dauer_minuten, 30)
  assert.equal(u.abschnitte.length, 2)
  const blk = u.abschnitte[0].bloecke[1]
  assert.equal(blk.typ, 'einfachauswahl'); assert.equal(blk.herkunft.von, 'ki')
  const bad = await mcp('einheit_edit', { id, ops: [{ op: 'remove_block', block: blk.id }, { op: 'add_block', block: { typ: 'gibtsnicht' } }] })
  assert.ok(bad.isError); assert.match(bad.text, /Nichts wurde geändert/)
  const r = await mcp('read', { id })
  assert.equal(r.json.einheit.abschnitte[0].bloecke.length, 2, 'nach Fehler unverändert')
  const up = await mcp('einheit_edit', { id, ops: [{ op: 'update_block', block: r.json.einheit.abschnitte[0].bloecke[0].id, werte: { text: 'Neu' } }] })
  assert.equal(up.json.einheit.abschnitte[0].bloecke[0].text, 'Neu')
})

test('Lerneinheit: PDF über den Druckdienst, Werk-Schnittstelle abgesichert', async () => {
  const id = await s.create('einheit', 'Druckprobe')
  const r = await s.req(`/d/${id}/export.pdf?fassung=lehrkraft`)
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('content-type'), 'application/pdf')
  assert.match(await r.text(), /Druckprobe lehrkraft/)
  const call = druckCalls.at(-1)
  assert.equal(call.unit.id, id, 'Kennung = Dokument (für die QR-Codes)')
  assert.ok(call.her.herausgeber)
  // Marke gilt nur einmal, falsches Geheimnis sieht nichts
  assert.equal((await fetch(`${srv.base}/druck-werk/${SECRET}/einheiten/${call.mark}/json`)).status, 404)
  assert.equal((await fetch(`${srv.base}/druck-werk/falsch/`)).status, 404)
  // Ohne Anmeldung kein PDF
  assert.notEqual((await fetch(`${srv.base}/d/${id}/export.pdf`, { redirect: 'manual' })).status, 200)
  // QR-Ziele leiten zur Einheit
  assert.equal((await fetch(`${srv.base}/lernen/${id}`, { redirect: 'manual' })).headers.get('location'), `/d/${id}`)
})

test('Lerneinheit: öffentlicher Link zeigt keine Inhalte für Lehrkräfte', async () => {
  const yaml = fs.readFileSync(new URL('./fixtures/einheit-alle-typen.yaml', import.meta.url))
  const { id } = await (await s.req('/import', { method: 'POST', headers: { 'x-filename': 'alle.yaml', 'content-type': 'application/octet-stream' }, body: yaml })).json()
  const r = await s.form(`/d/${id}/public`, { confirm: '1', days: '7' })
  assert.equal(r.status, 303)
  const page = await (await s.req(`/d/${id}`)).text()
  const link = /\/s\/[\w-]{10,}/.exec(page)?.[0]
  assert.ok(link, 'Link im Teilen-Bereich')
  const html = await (await fetch(srv.base + link)).text()
  assert.match(html, /Gleicher Nenner/)
  assert.doesNotMatch(html, /Pizzastücken/)
  assert.doesNotMatch(html, /Nur für Lehrkräfte/)
  assert.doesNotMatch(html, /agent:test/)
})
