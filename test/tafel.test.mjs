// Neues Whiteboard (Pilot): Agent ändert, Alles-oder-nichts, Suche, Versionen, Kopie
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, mcpClient } from './helpers.mjs'

let srv, admin, mcp, id
before(async () => { srv = await startServer(); admin = await session(srv); mcp = mcpClient(srv, await admin.agentKey()); id = await admin.create('tafel', 'Projektwoche') })
after(() => srv.stop())
const edit = ops => mcp('tafel_edit', { id, ops })

test('Agent legt an, ändert und löscht', async () => {
  const r = await edit([{ op: 'add', type: 'note', ref: 'a', x: 0, y: 0, text: 'Schulgarten', color: 'gruen' }, { op: 'add', type: 'rect', x: 300, y: 0, text: 'Bühne' }, { op: 'update', id: 'a', text: 'Schulgarten planen' }])
  assert.equal(r.isError, false, r.text)
  assert.deepEqual(r.json.elemente.map(e => e.text).sort(), ['Bühne', 'Schulgarten planen'])
  const weg = await edit([{ op: 'remove', id: r.json.refs.a }])
  assert.deepEqual(weg.json.elemente.map(e => e.text), ['Bühne'])
})

test('Ein falscher Schritt ändert nichts', async () => {
  for (const op of [{ op: 'remove', id: 'gibt-es-nicht' }, { op: 'add', type: 'quatsch' }]) {
    const r = await edit([{ op: 'add', type: 'note', text: 'darf nicht bleiben' }, op])
    assert.equal(r.isError, true); assert.match(r.text, /Nichts wurde geändert/)
  }
  const r = await edit([{ op: 'add', type: 'text', text: 'Danach' }])
  assert.deepEqual(r.json.elemente.map(e => e.text).sort(), ['Bühne', 'Danach'])
})

test('Text ist auffindbar, alter Stand lässt sich zurückholen', async () => {
  const versionen = await (await admin.req(`/d/${id}/versions`)).json()
  const v = versionen[0].v
  const e = await edit([{ op: 'add', type: 'note', text: 'Zuviel' }])
  assert.ok(e.json.elemente.some(x => x.text === 'Zuviel'))
  const r = await admin.req(`/d/${id}/restore`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ v }) })
  assert.equal(r.status, 200)
  const danach = await edit([{ op: 'add', type: 'note', text: 'Neu' }])
  assert.equal(danach.json.elemente.some(x => x.text === 'Zuviel'), false)
  assert.ok(danach.json.elemente.some(x => x.text === 'Bühne'))
  assert.match(await (await admin.req('/suche?q=B%C3%BChne')).text(), /Projektwoche/)
})
