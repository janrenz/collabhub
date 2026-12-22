// Einbett-Schlüssel (MCP App) gelten für genau ein Dokument: über /api/tool geht nichts Kontoweites (#71)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session } from './helpers.mjs'
import { foreignRef } from '../shared/policy.js'

let srv, me, key, a, b, sheet, token
const tool = (name, args, doc = a) => fetch(`${srv.base}/api/tool?t=${token}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ doc, name, args }) })

before(async () => {
  srv = await startServer(); me = await session(srv); key = await me.agentKey()
  a = await me.create('text', 'Eingebettet'); b = await me.create('text', 'Geheimes Nachbardokument'); sheet = await me.create('sheet', 'Zahlen')
  const r = await fetch(srv.base + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open', arguments: { id: a } } }) })
  token = /em_[\w-]+/.exec(await r.text())?.[0]
  assert.ok(token, 'Einbett-Schlüssel erhalten')
})
after(() => srv?.stop())

test('Werkzeuge für das eigene Dokument gehen', async () => {
  const r = await tool('read', { id: a })
  assert.equal(r.status, 200)
  assert.match((await r.json()).text, /Eingebettet/)
  assert.equal((await tool('comment', { id: a, text: 'Hallo' })).status, 200)
})

test('Kontoweite Werkzeuge sind gesperrt, auch mit überflüssigem id', async () => {
  for (const [name, args] of [
    ['list', {}], ['list', { id: a }], ['search', { id: a, query: 'Geheimes' }],
    ['create', { id: a, kind: 'text', title: 'Neu', fuer_alle: true }], ['project_create', { id: a, titel: 'P', fuer_alle: true }],
    ['project_list', { id: a }], ['skill_list', { id: a }], ['copy', { id: a }], ['project_add', { id: a }]
  ]) {
    const r = await tool(name, args)
    assert.equal(r.status, 403, name)
    assert.doesNotMatch(JSON.stringify(await r.json()), /Geheimes/, name)
  }
  const liste = await (await me.req('/api/docs')).text()
  assert.doesNotMatch(liste, /Neu<|>P</)
})

test('Andere Dokumente bleiben zu: fremdes id und Verweise', async () => {
  assert.equal((await tool('read', { id: b })).status, 403)
  assert.equal((await tool('read', { id: [a] })).status, 403)
  assert.equal((await tool('read', { id: b }, b)).status, 404, 'Schlüssel gilt nicht für b')
  assert.ok(foreignRef({ ops: [{ op: 'add', slide: { from_sheet: { doc: sheet, range: 'A1:B2' } } }] }, a))
  assert.ok(foreignRef({ ops: [{ op: 'add', werte: { _assets: [b] } }] }, a))
  assert.ok(!foreignRef({ id: a, ops: [{ op: 'add', werte: { Name: 'x', _assets: [] } }] }, a))
})
