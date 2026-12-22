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
  const page = await person({ serviceWorkers: 'block' })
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

test('Eingebettet: kein Kopf, Werkzeuge in der Zeile, „Präsentieren“ dabei', async ({ person }) => {
  const page = await person({ width: 900, serviceWorkers: 'block' })
  const fehler = []; page.on('pageerror', e => fehler.push(e.message))
  const key = await (await session({ base: BASE() })).agentKey('Einbetten-Test')
  const html = (await rpc(key, 'resources/read', { uri: 'ui://werkzeuge/view.html' })).contents[0].text
  await page.route('**/__host', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"></body>' }))
  for (const [kind, knopf] of [['sheet', /^Einfügen/], ['slides', /^Präsentieren/], ['presenton', /^Präsentieren/]]) {
    const created = await rpc(key, 'tools/call', { name: 'create', arguments: { kind, title: `Eingebettet ${kind}` } })
    await page.goto('/__host')
    await page.evaluate(({ html, result }) => {
      const f = document.createElement('iframe')
      f.srcdoc = html; f.style.cssText = 'width:880px;height:600px;border:0'
      window.addEventListener('message', ev => {
        const m = ev.data
        if (ev.source !== f.contentWindow || m?.jsonrpc !== '2.0') return
        const an = o => f.contentWindow.postMessage({ jsonrpc: '2.0', ...o }, '*')
        if (m.method === 'ui/initialize') an({ id: m.id, result: { protocolVersion: '2026-01-26', hostContext: { theme: 'light' } } })
        else if (m.method === 'ui/notifications/initialized') an({ method: 'ui/notifications/tool-result', params: result })
        else if (m.id != null) an({ id: m.id, result: {} })
      })
      document.body.append(f)
    }, { html, result: created })
    const f = page.frameLocator('iframe')
    await expect(f.locator('.ezeile').getByText(knopf).first(), kind).toBeVisible({ timeout: 15_000 })
    await expect(f.locator('.ekopf')).toHaveCount(0)
    // Nichts überlappt oder ragt heraus, auch in schmalen Fenstern
    for (const breite of [880, 765, 700, 390]) {
      await page.locator('iframe').evaluate((el, b) => { el.style.width = b + 'px' }, breite)
      const eng = () => f.locator('#ezeile').evaluate(z => {
        const k = [...z.querySelectorAll('button, summary, select')].filter(b => b.checkVisibility({ visibilityProperty: true }) && !b.closest('.dropdown-menu, .amenu-list')).map(b => ({ n: b.id || b.title || b.textContent.trim(), r: b.getBoundingClientRect() })).filter(x => x.r.width)
        const aus = k.filter(x => x.r.right > innerWidth + 1 || x.r.left < 0).map(x => 'raus: ' + x.n)
        for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) if (Math.min(k[i].r.right, k[j].r.right) - Math.max(k[i].r.left, k[j].r.left) > 1) aus.push(`${k[i].n} über ${k[j].n}`)
        return aus
      })
      await expect.poll(eng, `${kind} bei ${breite} px`).toEqual([])
      if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/embed-${kind}-${breite}.png` })
    }
    await f.getByLabel('Weitere Aktionen').click()
    await expect(f.locator('#emenu').getByText(/Herunterladen/).first(), kind).toBeVisible()
  }
  expect(fehler).toEqual([])
})
