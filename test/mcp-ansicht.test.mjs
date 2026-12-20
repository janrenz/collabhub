// Die Live-Ansicht für MCP Apps nennt ihre Netzfreigaben als einzelne Ursprünge: ein bloßes „https:“
// lehnen strenge Clients wie AIS.ChatCraft ab (und es würde Skripte von überall erlauben).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session } from './helpers.mjs'

let srv, key
before(async () => {
  srv = await startServer()
  key = await (await session(srv)).agentKey()
})
after(async () => { await srv?.stop() })

test('Die Ansicht gibt nur den eigenen Ursprung frei', async () => {
  const r = await fetch(srv.base + '/mcp', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'resources/read', params: { uri: 'ui://werkzeuge/view.html' } })
  })
  const raw = await r.text()
  const msg = JSON.parse((raw.split('\n').find(l => l.startsWith('data: ')) ?? raw).replace(/^data: /, ''))
  const csp = msg.result.contents[0]._meta.ui.csp
  assert.deepEqual(csp.resourceDomains, [srv.base])
  for (const d of [...csp.resourceDomains, ...csp.connectDomains]) assert.match(d, /^(https?|wss?):\/\/[^/*]+$/, d)
})
