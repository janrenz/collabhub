// Neues Whiteboard (Pilot, vendor/whiteboard): zwei Personen live, Bild, Abstimmung, Timer
import { test, expect, createDoc, BASE } from './fixtures.mjs'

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

test('Neues Whiteboard: Notizen und ein Bild live bei der zweiten Person', async ({ person }) => {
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

test('Neues Whiteboard: Abstimmung und Timer mit zwei Personen', async ({ person }) => {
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
