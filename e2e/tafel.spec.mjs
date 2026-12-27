// Whiteboard (vendor/whiteboard): zwei Personen live, Bild, Abstimmung, Timer
import { test, expect, createDoc, BASE } from './fixtures.mjs'
import { mcpClient } from '../test/helpers.mjs'

const agentKey = async (page, name) => {
  const html = await (await page.request.post('/keys', { form: { name }, headers: { origin: BASE() } })).text()
  return /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(html)[1]
}
const rahmen = p => p.frameLocator('.tafel-rahmen')
const bereit = p => expect(rahmen(p).locator('html[data-bereit]')).toBeAttached({ timeout: 20_000 })
const liste = p => rahmen(p).locator('#board-outline')
const notiz = async (p, x, y, text) => {
  const f = rahmen(p)
  await f.locator('[data-action="tool-note"]').click()
  await f.locator('#canvas').click({ position: { x, y } })
  await expect(f.locator('.text-editor, [contenteditable="true"], textarea').first()).toBeVisible()
  await p.keyboard.type(text)
  await p.keyboard.press('Escape')
  await expect(liste(p)).toContainText(text)
}
async function zuZweit (person, titel) {
  const a = await person()
  const url = await createDoc(a, 'tafel', titel)
  const pfad = new URL(url, BASE()).pathname
  const r = await a.request.post(`${pfad}/settings`, { form: { team: '1' }, headers: { origin: BASE() } })
  expect(r.ok()).toBe(true)
  const b = await person({ name: 'Berta Beispiel' })
  await b.goto(pfad)
  await bereit(a); await bereit(b)
  return [a, b]
}

test('Whiteboard: Notizen und ein Bild live bei der zweiten Person', async ({ person }) => {
  const [a, b] = await zuZweit(person, `Tafel ${Date.now()}`)
  await notiz(a, 350, 300, 'Idee von Alex')
  await expect(liste(b)).toContainText('Idee von Alex')
  await Promise.all([notiz(a, 650, 300, 'Links'), notiz(b, 900, 300, 'Rechts')])
  for (const p of [a, b]) { await expect(liste(p)).toContainText('Links'); await expect(liste(p)).toContainText('Rechts') }

  // Ein kräftig rotes Bild: es muss bei B wirklich gezeichnet sein, nicht nur in der Liste stehen
  const png = Buffer.from(await a.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#ff0000'; g.fillRect(0, 0, 200, 200); return c.toDataURL('image/png').split(',')[1] }), 'base64')
  const [wahl] = await Promise.all([a.waitForEvent('filechooser'), rahmen(a).locator('[data-action="image"]').click()])
  await wahl.setFiles({ name: 'rot.png', mimeType: 'image/png', buffer: png })
  const rot = () => rahmen(b).locator('#canvas').evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 20 && d[i + 2] < 20) n++; return n })
  await rahmen(b).locator('[data-action="fit"]').click()
  await expect.poll(rot).toBeGreaterThan(1000)

  // Keine falsche Warnung vor verlorenen Inhalten
  for (const p of [a, b]) await expect(rahmen(p).getByText(/Could not save|konnte nicht gespeichert/)).toHaveCount(0)

  // Rückgängig nimmt nur das Eigene zurück, Neuladen behält den Stand
  await rahmen(a).locator('[data-action="undo"]').click()
  await expect.poll(rot).toBe(0)
  await expect(liste(b)).toContainText('Rechts')
  await b.reload(); await bereit(b)
  await expect(liste(b)).toContainText('Idee von Alex')
})

test('Whiteboard: Abstimmung und Timer mit zwei Personen', async ({ person }) => {
  const [a, b] = await zuZweit(person, `Abstimmung ${Date.now()}`)
  await notiz(a, 350, 300, 'Vorschlag Eins')
  await expect(liste(b)).toContainText('Vorschlag Eins')
  const [fa, fb] = [rahmen(a), rahmen(b)]
  await fa.locator('[data-action="facilitation"]').click()
  await fa.locator('#fac-tab-vote').click()
  await fa.locator('#fac-vote-form button[type=submit]').click()
  await fb.locator('[data-fac-vote="add"]').first().click()
  await fa.locator('[data-fac-vote="add"]').first().click()
  await expect(fa.locator('#fac-tabpanel')).toContainText('Abgestimmt haben: 2')
  await fa.locator('[data-fac="vote-end"]').click()
  await expect(fb.locator('[data-fac-vote="add"]')).toHaveCount(0)

  await fa.locator('[data-action="timer"]').click()
  await fa.locator('#timer-start').click()
  await expect(fb.locator('.timer-badge')).toBeVisible()
  await expect(fb.locator('.timer-badge')).toContainText(/4:5|5:0/)
})
test('Whiteboard: Stift zeichnet sofort mit Druck, ein Finger verschiebt, der Handballen stört nicht', async ({ person, browserName }) => {
  test.skip(browserName !== 'chromium', 'Stift und Finger lassen sich nur in Chromium nachstellen (CDP)')
  const p = await person()
  const url = await createDoc(p, 'tafel', `Stift ${Date.now()}`)
  await bereit(p)
  const cdp = await p.context().newCDPSession(p)
  const box = await rahmen(p).locator('#canvas').boundingBox()
  const x = box.x + 400; const y = box.y + 300
  const stift = (type, dx, force) => cdp.send('Input.dispatchMouseEvent', { type, x: x + dx, y: y + dx / 4, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force })
  const finger = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([a, b], id) => ({ x: a, y: b, id, radiusX: 8, radiusY: 8 })) })
  const striche = () => p.evaluate(async u => (await (await fetch(u + '/export.whiteboard')).json()).items.filter(i => i.type === 'pen'), url)
  const strich = async () => { await stift('mousePressed', 0, 0.2); for (let i = 1; i <= 10; i++) await stift('mouseMoved', i * 12, 0.2 + i * 0.07); await stift('mouseReleased', 120, 0) }
  const neu = async n => { await strich(); await expect.poll(async () => (await striche()).length).toBe(n); return striche() }
  const [a] = await neu(1)
  const druck = a.points.map(q => q[2])
  expect(a.points.length).toBeGreaterThan(8)
  expect(Math.max(...druck) - Math.min(...druck)).toBeGreaterThan(0.3)
  // Ein Finger schiebt die Fläche, statt zu zeichnen
  await p.waitForTimeout(500)
  await finger('touchStart', [x, y]); for (let i = 1; i <= 10; i++) await finger('touchMove', [x + i * 10, y + i * 5]); await finger('touchEnd')
  const b = (await neu(2)).find(i => i.id !== a.id)
  expect(Math.abs(a.x - b.x - 100)).toBeLessThan(12); expect(Math.abs(a.y - b.y - 50)).toBeLessThan(8)
  // Handballen direkt nach dem Stift: nichts verschiebt sich
  await finger('touchStart', [x, y]); await finger('touchMove', [x + 80, y]); await finger('touchEnd')
  const c = (await neu(3)).find(i => i.id !== a.id && i.id !== b.id)
  expect(Math.round(c.x - b.x)).toBe(0)
})
test('Whiteboard: Teilen zeigt die Moderation, öffentlicher Link und frühere Fassung zeigen das Bild', async ({ person }) => {
  const [a, b] = await zuZweit(person, `Leseansicht ${Date.now()}`)
  await notiz(a, 350, 300, 'Öffentliche Idee')
  await expect(liste(b)).toContainText('Öffentliche Idee')
  const pfad = new URL(a.url()).pathname
  await b.locator('[data-panel="share"]').click()
  await expect(b.locator('.side')).toContainText('Das darf gerade nur die besitzende Person')
  // Alle moderieren lassen: Die andere Person bekommt ihre neue Rolle ohne Zutun
  await a.locator('[data-panel="share"]').click()
  await a.getByLabel('Alle Mitarbeitenden dürfen moderieren').check()
  await bereit(a)
  await expect(b.locator('.side')).toBeHidden()
  await b.locator('[data-panel="share"]').click()
  await expect(b.locator('.side')).toContainText('Das dürfen gerade alle, die mitarbeiten')
  const r = await a.request.post(`${pfad}/public`, { form: { action: 'create', days: '30', confirm: '1' }, headers: { origin: BASE() } })
  const link = /\/s\/[A-Za-z0-9_-]{10,}/.exec(await r.text())[0]
  const gast = await person({ name: 'Gast' })
  await gast.goto(link)
  await expect(gast.locator('.pub-board svg text', { hasText: 'Öffentliche' })).toBeVisible()
  expect(await gast.evaluate(() => document.fonts.check('16px "DM Sans"'))).toBe(true)
  await gast.goto(`${pfad}/fassung/1`)
  await expect(gast.locator('#pub')).toBeVisible()
})
test('Whiteboard: klassisches Whiteboard als neues kopieren, Datei anhängen', async ({ person }) => {
  const p = await person()
  const key = await agentKey(p, 'Kopieragent')
  const url = await createDoc(p, 'board', `Alt ${Date.now()}`)
  const r = await mcpClient({ base: BASE() }, key)('board_edit', { id: url.split('/').pop(), ops: [{ op: 'add', elements: [{ type: 'sticky', x: 0, y: 0, text: 'Kommt mit', ref: 'a' }, { type: 'diamond', x: 400, y: 0, text: 'Frage', ref: 'b' }, { type: 'arrow', start: 'a', end: 'b' }] }] })
  expect(r.isError, r.text).toBe(false)
  await p.locator('.ekopf .amenu > summary').click()
  await p.getByRole('button', { name: 'Als neues Whiteboard kopieren' }).click()
  await bereit(p)
  expect(p.url()).not.toBe(url)
  await expect(liste(p)).toContainText('Kommt mit')
  const datei = Buffer.from('Ein Anhang')
  await rahmen(p).locator('#canvas').evaluate((c, inhalt) => {
    const d = new DataTransfer(); d.items.add(new File([inhalt], 'plan.dat', { type: 'application/x-daten' }))
    for (const t of ['dragenter', 'dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: d, clientX: 500, clientY: 500 }))
  }, datei.toString())
  await expect(liste(p)).toContainText('plan.dat')
  await expect.poll(() => p.evaluate(async u => Object.values((await (await fetch(u + '/export.whiteboard')).json()).dateien).map(d => d.url.split('.').pop()).join(), p.url())).toBe('bin')
})
test('Whiteboard: Laserpointer erscheint bei der anderen Person, verblasst und wird nicht gespeichert', async ({ person }) => {
  const [a, b] = await zuZweit(person, `Laser ${Date.now()}`)
  await b.waitForTimeout(1600)
  const bunt = p => rahmen(p).locator('.laser-flaeche').evaluate(c => { if (!c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n })
  await rahmen(a).locator('#canvas').click({ position: { x: 700, y: 600 } })
  await a.keyboard.press('k')
  await expect(rahmen(a).locator('[data-laser]')).toHaveAttribute('aria-pressed', 'true')
  const box = await rahmen(a).locator('#canvas').boundingBox()
  await a.mouse.move(box.x + 400, box.y + 300); await a.mouse.down()
  for (let i = 1; i <= 20; i++) await a.mouse.move(box.x + 400 + i * 12, box.y + 300 + i * 4)
  await expect.poll(() => bunt(b), { intervals: [50] }).toBeGreaterThan(200)
  await a.mouse.up()
  for (const p of [a, b]) await expect.poll(() => bunt(p)).toBe(0)
  await a.keyboard.press('Escape')
  await expect(rahmen(a).locator('[data-laser]')).toHaveAttribute('aria-pressed', 'false')
  expect((await (await a.request.get(new URL(a.url()).pathname + '/export.whiteboard')).json()).items).toEqual([])
})

test('Whiteboard: Tabelle aus einer Tabellenkalkulation einfügen, Skripte darin laufen nicht', async ({ person }) => {
  const p = await person()
  await createDoc(p, 'tafel', 'Einfügen')
  const f = p.frameLocator('.tafel-rahmen')
  await expect(f.locator('html')).toHaveAttribute('data-bereit', '1')
  await f.locator('#canvas').evaluate(el => {
    const d = new DataTransfer()
    d.setData('text/html', '<table><tr><td>Klasse</td><td><b>Kinder</b></td></tr><tr><td>7b<img src=x onerror="top.boese=1"></td><td>24</td></tr></table>')
    d.setData('text/plain', 'Klasse\tKinder\n7b\t24')
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))
  })
  const dlg = f.getByRole('dialog', { name: 'Tabelle einfügen' })
  await expect(dlg).toContainText('Klasse'); await expect(dlg).toContainText('24')
  expect(await p.evaluate(() => window.boese)).toBeUndefined()
})
