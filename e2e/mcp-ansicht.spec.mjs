// Die Live-Ansicht (MCP App) in einem nachgebauten Host: Nach dem Laden meldet sie per
// ui/update-model-context, welches Dokument offen ist, damit das Modell es ansprechen kann.
import { test, expect, BASE } from './fixtures.mjs'
import { session } from '../test/helpers.mjs'

async function rpc (key, method, params) {
  const r = await fetch(BASE() + '/mcp', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  })
  const raw = await r.text()
  return JSON.parse((raw.split('\n').find(l => l.startsWith('data: ')) ?? raw).replace(/^data: /, '')).result
}

test('Die Ansicht sagt dem Host, welches Dokument offen ist', async ({ person }) => {
  const page = await person()
  const key = await (await session({ base: BASE() })).agentKey('Ansicht-Test')
  const title = `Witzesammlung ${test.info().project.name}`
  const created = await rpc(key, 'tools/call', { name: 'create', arguments: { kind: 'text', title } })
  const id = created.structuredContent.id
  const html = (await rpc(key, 'resources/read', { uri: 'ui://werkzeuge/view.html' })).contents[0].text

  // Eine leere Seite ohne CSP spielt den Host (wie Claude oder AIS.ChatCraft), die Ansicht steckt im srcdoc-iframe.
  // Auf dem Ursprung des Testservers, sonst sperrt Chromium den Zugriff auf localhost (Local Network Access).
  await page.route('**/__host', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }))
  await page.goto('/__host')
  const ctx = await page.evaluate(({ html, result }) => new Promise((resolve, reject) => {
    const f = document.createElement('iframe')
    f.srcdoc = html
    window.addEventListener('message', ev => {
      const m = ev.data
      if (ev.source !== f.contentWindow || m?.jsonrpc !== '2.0') return
      const reply = r => f.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: r }, '*')
      if (m.method === 'ui/initialize') reply({ protocolVersion: '2026-01-26', hostContext: { theme: 'light' } })
      else if (m.method === 'ui/notifications/initialized') f.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: result }, '*')
      else if (m.method === 'ui/update-model-context') { reply({}); resolve(m.params) }
      else if (m.id != null) reply({})
    })
    setTimeout(() => reject(new Error('kein ui/update-model-context')), 15000)
    document.body.append(f)
  }), { html, result: created })

  expect(ctx.structuredContent.collabhub).toEqual({ id, kind: 'text', title, link: `${BASE()}/d/${id}` })
  expect(ctx.content[0].text).toContain(`„${title}“`)
  expect(ctx.content[0].text).toContain(id)
  expect(JSON.stringify(ctx)).not.toContain(created._meta['werkzeuge/embed'].token)
})
