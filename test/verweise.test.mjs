// Datenbank-Einträge (z. B. Tickets) verweisen auf andere Assets: Modell, Rechte der Titel, Suche, MCP
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink, mcpClient } from './helpers.mjs'
import { cleanRefs, recordsByName, MAX_REFS } from '../shared/dbmodel.js'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())

test('cleanRefs: nur Dokument-IDs, Links werden zu IDs, keine Doppelten, nicht auf sich selbst, höchstens MAX_REFS', () => {
  const a = '0123456789abcdef'; const b = 'fedcba9876543210'
  assert.deepEqual(cleanRefs([a, a, 'quatsch', `https://hub.example/d/${b}?panel=share`, 'self0000self0000'], 'self0000self0000'), [a, b])
  assert.deepEqual(cleanRefs(`${a}, ${b}`), [a, b])
  assert.deepEqual(cleanRefs(null), [])
  assert.deepEqual(cleanRefs([a], a), [])
  const many = Array.from({ length: 30 }, (_, i) => i.toString(16).padStart(16, '0'))
  assert.equal(cleanRefs(many).length, MAX_REFS)
  assert.deepEqual(recordsByName([{ id: 'f1', name: 'Name', type: 'text' }], { r1: { f1: 'X', _refs: [a], _o: 0 } })[0]._assets, [a])
})

test('Titel nur mit Zugriff aufs Ziel; Suche zeigt nur Zugängliches, nie das Board selbst', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna Verweist'))
  const ben = await session(srv, await loginLink(srv.base, 'Ben Liest'))
  const board = await anna.create('db', 'Verweis Tickets')
  const privat = await anna.create('text', 'Verweis Geheimkonzept')
  const offen = await anna.create('sheet', 'Verweis Haushalt')
  for (const id of [board, offen]) await anna.form(`/d/${id}/settings`, { team: '1' })

  const mine = await (await anna.req(`/d/${board}/verweise?ids=${privat},${offen},kaputt,${board}`)).json()
  assert.deepEqual(mine, [{ id: privat, title: 'Verweis Geheimkonzept', kind: 'text' }, { id: offen, title: 'Verweis Haushalt', kind: 'sheet' }])
  const his = await (await ben.req(`/d/${board}/verweise?ids=${privat},${offen}`)).json()
  assert.deepEqual(his, [{ id: privat, title: null }, { id: offen, title: 'Verweis Haushalt', kind: 'sheet' }])

  const hitsA = await (await anna.req(`/d/${board}/verweise/suche?q=verweis`)).json()
  assert.deepEqual(hitsA.map(h => h.id).sort(), [privat, offen].sort())
  const hitsB = await (await ben.req(`/d/${board}/verweise/suche?q=verweis`)).json()
  assert.deepEqual(hitsB.map(h => h.id), [offen])

  // Ohne Zugriff aufs Board selbst: nichts
  const fremd = await anna.create('db', 'Verweis Privat-Board')
  assert.equal((await ben.req(`/d/${fremd}/verweise?ids=${offen}`)).status, 404)
  assert.equal((await ben.req(`/d/${fremd}/verweise/suche?q=x`)).status, 404)
  // Gelöschtes Ziel: kein Titel mehr
  await anna.form(`/d/${offen}/settings`, { delete: '1' })
  const later = await (await anna.req(`/d/${board}/verweise?ids=${offen}`)).json()
  assert.deepEqual(later, [{ id: offen, title: null }])
})

test('MCP: _assets setzen, lesen, prüfen und leeren', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna Agentin'))
  const mcp = mcpClient(srv, await anna.agentKey())
  const ziel = await anna.create('text', 'Verweis Protokoll')
  const c = await mcp('create', { kind: 'db', title: 'Verweis MCP', records: [{ Name: 'Ticket 1', _assets: [ziel] }] })
  assert.ok(!c.isError, c.text)
  const id = c.json.id
  let r = await mcp('read', { id })
  const rec = r.json.eintraege[0]
  assert.deepEqual(rec._assets, [ziel])
  const bad = await mcp('db_edit', { id, ops: [{ op: 'update', record: rec.id, values: { _assets: [ziel, 'ffffffffffffffff'] } }] })
  assert.ok(bad.isError); assert.match(bad.text, /nicht gefunden oder kein Zugriff/)
  assert.ok(!(await mcp('db_edit', { id, ops: [{ op: 'update', record: rec.id, values: { _assets: [] } }] })).isError)
  r = await mcp('read', { id })
  assert.equal(r.json.eintraege[0]._assets, undefined)
})
