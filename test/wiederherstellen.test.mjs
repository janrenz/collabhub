// Wiederherstellen und Ersetzen: Getipptes, das noch in keiner Version steht, geht nicht verloren
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import * as Y from 'yjs'
import * as encoding from 'lib0/encoding'
import * as syncProtocol from 'y-protocols/sync'
import { startServer, session, mcpClient } from './helpers.mjs'

let srv, me, mcp
before(async () => { srv = await startServer(); me = await session(srv); mcp = mcpClient(srv, await me.agentKey()) })
after(() => srv?.stop())

const versions = async id => (await me.req(`/d/${id}/versions`)).json()

// Mensch mit offenem Editor: tippt über die Live-Verbindung und bleibt verbunden
async function tippen (id, text) {
  const ws = new WebSocket(srv.base.replace('http', 'ws') + `/ws/${id}`, { headers: { cookie: me.cookie, origin: srv.base } })
  await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject) })
  const doc = new Y.Doc()
  doc.getText('md').insert(0, text)
  const enc = encoding.createEncoder()
  encoding.writeVarUint(enc, 0)
  syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(doc))
  ws.send(encoding.toUint8Array(enc))
  for (let i = 0; i < 50; i++) {
    if ((await mcp('read', { id })).text.includes(text)) return ws
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  throw new Error('Getipptes kam nicht an')
}

// Legt an, sichert eine erste Version von Menschen (sonst entsteht die automatische sofort) und tippt danach weiter
async function mitUngesichertem (titel) {
  const c = await mcp('create', { kind: 'text', title: titel, content: 'Erste Fassung' })
  const id = c.json.id
  const ws = await tippen(id, 'UNGESICHERT ')
  assert.ok(!(await versions(id)).some(v => v.text.includes('UNGESICHERT')), 'steht noch in keiner Version')
  return { id, ws }
}

test('Web: der Stand vor dem Wiederherstellen wird als Version gesichert', async () => {
  const { id, ws } = await mitUngesichertem('Web')
  try {
    const erste = (await versions(id)).at(-1)
    const r = await me.req(`/d/${id}/restore`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ v: erste.v }) })
    assert.equal(r.status, 200)
    const list = await versions(id)
    assert.match(list[0].note, /wiederhergestellt/)
    assert.doesNotMatch(list[0].text, /UNGESICHERT/)
    assert.match(list[1].note, /Vor dem Wiederherstellen/)
    assert.match(list[1].text, /UNGESICHERT/)
    assert.equal(list[1].by.length, 1, 'gehört der Person, die getippt hat')
    assert.equal((await me.req(`/d/${id}/restore`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ v: 999 }) })).status, 404)
  } finally { ws.close() }
})

test('MCP: restore und write sichern vorher ebenfalls', async () => {
  for (const [name, args] of [['restore', { v: 1 }], ['write', { content: 'Ganz neu' }]]) {
    const { id, ws } = await mitUngesichertem(name)
    try {
      const r = await mcp(name, { id, ...args })
      assert.ok(!r.isError, r.text)
      const list = await versions(id)
      assert.doesNotMatch(list[0].text, /UNGESICHERT/)
      assert.match(list[1].text, /UNGESICHERT/, name)
    } finally { ws.close() }
  }
})
