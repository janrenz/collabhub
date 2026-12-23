// Whiteboard (Excalidraw): zeichnen, gleichzeitig mit zwei Personen, Agent per MCP, öffentlicher Link
import { test, expect, createDoc, BASE } from './fixtures.mjs'
import { mcpClient } from '../test/helpers.mjs'

// Agenten-Schlüssel in der Sitzung der Person erzeugen (wie über die Seite Agenten)
const agentKey = async (page, name) => {
  const html = await (await page.request.post('/keys', { form: { name }, headers: { origin: BASE() } })).text()
  return /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(html)[1]
}

const ready = async p => {
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await expect(p.locator('.board-host .excalidraw')).toBeVisible({ timeout: 20_000 })
}
const rect = async (p, x, y) => {
  await p.locator('label:has([data-testid="toolbar-rectangle"])').click()
  const box = await p.locator('.board-host canvas.interactive').boundingBox()
  await p.mouse.move(box.x + x, box.y + y)
  await p.mouse.down()
  await p.mouse.move(box.x + x + 120, box.y + y + 80, { steps: 6 })
  await p.mouse.up()
}

test('Whiteboard: zeichnen und live bei einer zweiten Person sehen', async ({ person }) => {
  const a = await person()
  const url = await createDoc(a, 'board', `Board ${Date.now()}`)
  await ready(a)
  const b = await person()
  await b.goto(url)
  await ready(b)
  await rect(a, 450, 250)
  await expect(a.locator('.board-host')).toHaveAttribute('data-elements', '1')
  await expect(b.locator('.board-host')).toHaveAttribute('data-elements', '1')
  await rect(b, 700, 450)
  await expect(a.locator('.board-host')).toHaveAttribute('data-elements', '2')
  // Nach dem Neuladen ist alles noch da
  await a.reload()
  await ready(a)
  await expect(a.locator('.board-host')).toHaveAttribute('data-elements', '2')
  const file = await a.evaluate(async u => (await fetch(u + '/export.excalidraw')).json(), url)
  expect(file.type).toBe('excalidraw')
  expect(file.elements.filter(e => e.type === 'rectangle')).toHaveLength(2)
  // Hauptmenü geht unter dem Knopf auf (CollabHubs eigenes .dropdown-menu darf es nicht verschieben)
  await a.locator('.board-host .main-menu-trigger').click()
  const menu = a.locator('.board-host .dropdown-menu')
  await expect(menu).toBeVisible()
  const [mb, tb] = await Promise.all([menu.boundingBox(), a.locator('.board-host .main-menu-trigger').boundingBox()])
  expect(Math.abs(mb.x - tb.x)).toBeLessThan(24)
})

test('Whiteboard: Agent zeichnet per MCP, Mensch sieht es sofort', async ({ person }) => {
  const p = await person()
  const key = await agentKey(p, 'Zeichenagent')
  const url = await createDoc(p, 'board', `Agentboard ${Date.now()}`)
  await ready(p)
  const id = url.split('/').pop()
  const mcp = mcpClient({ base: BASE() }, key)
  const r = await mcp('board_edit', { id, ops: [{ op: 'add', elements: [{ type: 'sticky', x: 0, y: 0, text: 'Idee', ref: 'a' }, { type: 'ellipse', x: 400, y: 0, text: 'Ziel', ref: 'b' }, { type: 'arrow', start: 'a', end: 'b' }] }] })
  expect(r.isError, r.text).toBe(false)
  expect(r.json.elemente).toHaveLength(3)
  // Notiz + Ellipse + Pfeil + zwei Beschriftungen
  await expect(p.locator('.board-host')).toHaveAttribute('data-elements', '5')
  const read = await mcp('read', { id })
  expect(read.json.elemente.map(e => e.text).filter(Boolean)).toEqual(['Idee', 'Ziel'])
})

test('Whiteboard: öffentlicher Link zeigt das Bild ohne Anmeldung', async ({ person, browser }) => {
  const p = await person()
  const url = await createDoc(p, 'board', `Öffentlich ${Date.now()}`)
  await ready(p)
  const id = url.split('/').pop()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, 'Zeichner'))
  expect((await mcp('board_edit', { id, ops: [{ op: 'add', elements: [{ type: 'rectangle', x: 0, y: 0, text: 'Für alle' }] }] })).isError).toBe(false)
  await p.goto(url + '?panel=share')
  await p.locator('summary', { hasText: 'Öffentlichen Link anlegen' }).click()
  await p.locator('input[name=confirm]').check()
  await p.getByRole('button', { name: 'Öffentlichen Link anlegen' }).click()
  const link = await p.locator('#publink').inputValue()
  const anon = await browser.newContext()
  const errors = []
  const q = await anon.newPage()
  q.on('pageerror', e => errors.push(e.message))
  q.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) errors.push(m.text()) })
  await q.goto(link)
  await expect(q.locator('.pub-board svg')).toBeVisible({ timeout: 15_000 })
  await expect(q.locator('.pub-board svg text').first()).toHaveText('Für alle')
  await anon.close()
  expect(errors).toEqual([])
})

test('Whiteboard: Bild einfügen landet unter /media und bei der zweiten Person', async ({ person }) => {
  const a = await person()
  const url = await createDoc(a, 'board', `Bild ${Date.now()}`)
  await ready(a)
  const b = await person()
  await b.goto(url)
  await ready(b)
  // Chromium öffnet sonst den nativen Datei-Dialog (File System Access), den Playwright nicht bedienen kann
  await a.addInitScript(() => { delete window.showOpenFilePicker })
  await a.reload()
  await ready(a)
  // 4×4 Pixel PNG
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8DwnwEJMBEgAQDXiQIEk0mLXAAAAABJRU5ErkJggg==', 'base64')
  const chooser = a.waitForEvent('filechooser')
  await a.locator('label:has([data-testid="toolbar-image"])').click()
  await (await chooser).setFiles({ name: 'punkt.png', mimeType: 'image/png', buffer: png })
  const box = await a.locator('.board-host canvas.interactive').boundingBox()
  await a.mouse.click(box.x + 600, box.y + 400)
  await expect(a.locator('.board-host')).toHaveAttribute('data-elements', '1')
  await expect(b.locator('.board-host')).toHaveAttribute('data-elements', '1')
  await expect.poll(async () => {
    const f = await a.evaluate(async u => (await fetch(u + '/export.excalidraw')).json(), url)
    return Object.values(f.files || {}).map(x => /\/media\/[a-f0-9]{40}\.png$/.test(x.dataURL)).join()
  }).toBe('true')
})

test('Whiteboard: Stift zeichnet sofort mit Druck, danach verschiebt ein Finger die Fläche', async ({ person, browserName }) => {
  test.skip(browserName !== 'chromium', 'Stift und Finger lassen sich nur in Chromium nachstellen (CDP)')
  const p = await person()
  const url = await createDoc(p, 'board', `Stift ${Date.now()}`)
  await ready(p)
  const cdp = await p.context().newCDPSession(p)
  const box = await p.locator('.board-host canvas.interactive').boundingBox()
  const x = box.x + 400; const y = box.y + 300
  const stift = (type, dx, force) => cdp.send('Input.dispatchMouseEvent', { type, x: x + dx, y: y + dx / 4, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force })
  const finger = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([a, b], id) => ({ x: a, y: b, id, radiusX: 8, radiusY: 8 })) })
  const elemente = () => p.evaluate(async u => (await (await fetch(u + '/export.excalidraw')).json()).elements, url)
  const strich = async () => { await stift('mousePressed', 0, 0.2); for (let i = 1; i <= 10; i++) await stift('mouseMoved', i * 12, 0.2 + i * 0.07); await stift('mouseReleased', 120, 0) }

  await strich()
  await expect(p.locator('.board-host')).toHaveAttribute('data-elements', '1')
  await expect.poll(async () => (await elemente())[0]?.points.length).toBeGreaterThan(8)
  const [a] = await elemente()
  expect(a.type).toBe('freedraw'); expect(a.simulatePressure).toBe(false)
  expect(Math.max(...a.pressures) - Math.min(...a.pressures)).toBeGreaterThan(0.3)

  // Ein Finger zeichnet nicht, sondern schiebt: Derselbe Ort auf dem Bildschirm liegt danach woanders auf der Fläche
  await p.waitForTimeout(500)
  await finger('touchStart', [x, y]); for (let i = 1; i <= 10; i++) await finger('touchMove', [x + i * 10, y + i * 5]); await finger('touchEnd')
  await strich()
  await expect(p.locator('.board-host')).toHaveAttribute('data-elements', '2')
  await expect.poll(async () => (await elemente()).length).toBe(2)
  const b = (await elemente()).find(e => e.id !== a.id)
  expect(Math.round(a.x - b.x)).toBe(100); expect(Math.round(a.y - b.y)).toBe(50)

  // Handballen direkt nach dem Stift verschiebt nichts
  await finger('touchStart', [x, y]); await finger('touchMove', [x + 80, y]); await finger('touchEnd')
  await strich()
  await expect.poll(async () => (await elemente()).length).toBe(3)
  const c = (await elemente()).find(e => e.id !== a.id && e.id !== b.id)
  expect(Math.round(c.x - b.x)).toBe(0)
})
