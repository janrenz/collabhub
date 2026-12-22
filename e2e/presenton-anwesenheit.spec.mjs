// Präsentation: Gesichter je Folie und weiche Sperre zwischen zwei verschiedenen Personen
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc, BASE } from './fixtures.mjs'
import { mcpClient } from '../test/helpers.mjs'

const ready = async p => {
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await expect(p.locator('.pres-stage[data-ready] canvas').first()).toBeVisible({ timeout: 30_000 })
}
const deck = (p, url) => p.evaluate(async u => (await fetch(u + '/export.json')).json(), url)
const slide = (p, n) => p.locator('.pres-ri').nth(n - 1)
const openText = async p => {
  const box = await p.locator('.pres-stage').boundingBox()
  await p.mouse.dblclick(box.x + box.width * 0.62, box.y + box.height * 0.27)
  return p.locator('.pres-stage .ProseMirror-focused')
}

// Text öffnen und warten, bis er offen ist. Auf langsamen Rechnern kommt vom Doppelklick mitunter nur ein Klick an
// (dann ist die Gruppe ausgewählt), deshalb wie ein Mensch noch einmal.
const oeffneText = p => expect(async () => { await expect(await openText(p)).toBeVisible({ timeout: 3000 }) }).toPass({ timeout: 20_000 })

// Zwei Personen (Admin und eine neu eingeladene) in derselben Präsentation mit zwei Folien
async function zuZweit (person) {
  const a = await person()
  const url = await createDoc(a, 'presenton', `Zu zweit ${Date.now()}`)
  await ready(a)
  await a.getByRole('button', { name: 'Folie duplizieren' }).click()
  await expect(a.locator('.pres-ri')).toHaveCount(2)
  await a.evaluate(() => fetch(location.pathname + '/settings', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'team=1' }))
  const b = await person({ onboarding: 'zeigen' })
  await b.goto(url)
  await ready(b)
  return { a, b, url }
}

test('Gesichter zeigen, wer auf welcher Folie ist; Ansehen sperrt nicht', async ({ person }) => {
  test.slow()
  const { a, b } = await zuZweit(person)
  await slide(a, 1).locator('.pres-thumb').click()
  await slide(b, 2).locator('.pres-thumb').click()
  await expect(slide(a, 2).locator('.pres-faces .av')).toHaveAttribute('title', 'Neue Person')
  await expect(slide(a, 2).locator('.pres-thumb')).toHaveAttribute('aria-label', /Neue Person ist hier/)
  await expect(slide(b, 1).locator('.pres-faces .av')).toHaveCount(1)
  // Titel ohne Bearbeitungsrecht (h1) bleibt einzeilig über dem Speicherstand
  expect(await b.locator('.ek-titel').evaluate(e => e.querySelector('h1').getBoundingClientRect().bottom <= e.querySelector('.ek-unter').getBoundingClientRect().top + 1 && e.querySelector('h1').scrollHeight <= 26)).toBe(true)
  // Beide auf derselben Folie, niemand ändert: keine Sperre
  await slide(b, 1).locator('.pres-thumb').click()
  await expect(slide(a, 1).locator('.pres-faces .av')).toHaveCount(1)
  await expect(slide(a, 2).locator('.pres-faces .av')).toHaveCount(0)
  await expect(a.locator('#pres-lock')).toBeHidden()
  await expect(b.locator('#pres-lock')).toBeHidden()
  // Verlassen: Gesicht verschwindet sofort
  await b.goto('about:blank')
  await expect(a.locator('.pres-faces .av')).toHaveCount(0)
})

test('Wer eine Folie ändert, sperrt sie weich; „Trotzdem bearbeiten“ hebt die Sperre auf', async ({ person }) => {
  test.slow()
  const { a, b, url } = await zuZweit(person)
  await slide(a, 1).locator('.pres-thumb').click()
  await slide(b, 1).locator('.pres-thumb').click()
  // Schon der offene Text sperrt, bevor er übernommen ist
  await oeffneText(b)
  await b.keyboard.press('ControlOrMeta+a')
  await b.keyboard.type('Text von B')
  await expect(a.locator('#pres-lock')).toContainText('Neue Person bearbeitet diese Folie gerade')
  await expect(b.locator('#pres-lock')).toBeHidden()
  const axe = await new AxeBuilder({ page: a }).include('#pres-lock').include('#presrail').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)).toEqual([])
  // Bei A: Notizen, Layout, Einfügen, Löschen und Text auf der Folie gesperrt
  await expect(a.locator('#pres-notes')).toHaveJSProperty('readOnly', true)
  await expect(a.locator('[data-act="relayout"]')).toBeDisabled()
  await expect(a.locator('[data-act="del"]')).toBeDisabled()
  await expect(await openText(a)).toHaveCount(0)
  await slide(a, 1).locator('.pres-thumb').focus()
  await a.keyboard.press('Delete')
  await expect(a.locator('#pres-toast')).toContainText('bearbeitet Folie 1 gerade')
  await expect(a.locator('.pres-ri')).toHaveCount(2)
  // Vorlage wechseln träfe die gesperrte Folie
  await a.selectOption('#pres-tpl', 'fwu')
  await expect(a.locator('#pres-toast')).toContainText('Vorlage jetzt nicht wechselbar')
  await expect(a.locator('#pres-tpl')).toHaveValue('general')
  // Andere Folie: frei
  await slide(a, 2).locator('.pres-thumb').click()
  await expect(a.locator('#pres-lock')).toBeHidden()
  await a.fill('#pres-notes', 'Notiz von A')
  // B übernimmt den Text, A sieht ihn; Bs Text bleibt trotz Rückgängig von A
  await b.locator('#pres-notes').click()
  await expect.poll(async () => JSON.stringify((await deck(a, url)).slides[0].ui)).toContain('Text von B')
  await a.getByRole('button', { name: 'Rückgängig' }).click()
  await expect.poll(async () => (await deck(a, url)).slides[1].notes || '').toBe('')
  expect(JSON.stringify((await deck(a, url)).slides[0].ui)).toContain('Text von B')
  // Trotzdem bearbeiten
  await slide(a, 1).locator('.pres-thumb').click()
  await a.getByRole('button', { name: 'Trotzdem bearbeiten' }).click()
  await expect(a.locator('#pres-lock')).toBeHidden()
  await oeffneText(a)
  await expect(b.locator('#pres-lock')).toBeHidden() // B war zuerst da und wird nicht ausgesperrt
  // B wechselt die Folie: bei B endet das Bearbeiten, jetzt ist sie für B gesperrt, weil A noch daran arbeitet
  await slide(b, 2).locator('.pres-thumb').click()
  await slide(b, 1).locator('.pres-thumb').click()
  await expect(b.locator('#pres-lock')).toBeVisible()
  // A geht: Sperre weg
  await a.goto('about:blank')
  await expect(b.locator('#pres-lock')).toBeHidden()
  await oeffneText(b)
})

test('Nach 90 Sekunden ohne Änderung ist die Folie wieder frei, offener Text ist übernommen', async ({ person }) => {
  test.slow()
  const { a, b, url } = await zuZweit(person)
  await slide(a, 1).locator('.pres-thumb').click()
  // 90 s auf 6 s verkürzen (page.clock würde auch die Verbindung in die Zukunft schicken und trennen)
  await b.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...x) => st(f, ms === 90_000 ? 6_000 : ms, ...x) })
  await b.reload()
  await ready(b)
  await oeffneText(b)
  await b.keyboard.press('ControlOrMeta+a')
  await b.keyboard.type('Nicht verloren')
  await expect(a.locator('#pres-lock')).toBeVisible()
  await expect(a.locator('#pres-lock')).toBeHidden({ timeout: 15_000 })
  await expect.poll(async () => JSON.stringify(await deck(a, url))).toContain('Nicht verloren')
})

test('Eigenes zweites Fenster sperrt nicht, Agent zeigt sein Gesicht und sperrt nicht', async ({ person }) => {
  test.slow()
  const p = await person()
  const html = await (await p.request.post('/keys', { form: { name: 'Folienhelfer' }, headers: { origin: BASE() } })).text()
  const key = /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(html)[1]
  const url = await createDoc(p, 'presenton', `Zwei Fenster ${Date.now()}`)
  await ready(p)
  const zwei = await p.context().newPage()
  await zwei.goto(url)
  await ready(zwei)
  await zwei.fill('#pres-notes', 'aus Fenster zwei')
  await expect(p.locator('#pres-notes')).toHaveValue('aus Fenster zwei')
  await expect(p.locator('#pres-lock')).toBeHidden()
  await expect(p.locator('.pres-faces .av')).toHaveCount(0)
  await mcpClient({ base: BASE() }, key)('presenton_edit', { id: url.split('/').pop(), ops: [{ op: 'set', nr: 1, notes: 'vom Agenten' }] })
  await expect(p.locator('.pres-faces .av.agent')).toHaveCount(1)
  await expect(p.locator('#pres-lock')).toBeHidden()
  await expect(p.locator('#pres-notes')).toHaveValue('vom Agenten')
})

test('Offener Text übersteht, dass jemand gleichzeitig eine andere Folie ändert', async ({ person }) => {
  test.slow()
  const { a, b, url } = await zuZweit(person)
  await slide(a, 2).locator('.pres-thumb').click()
  await slide(b, 1).locator('.pres-thumb').click()
  await oeffneText(b)
  await b.keyboard.press('ControlOrMeta+a')
  await b.keyboard.type('Text von ')
  await a.fill('#pres-notes', 'Notiz von A')
  await expect.poll(async () => (await deck(b, url)).slides[1].notes).toBe('Notiz von A')
  await b.waitForTimeout(400)
  await b.keyboard.type('B')
  await b.locator('#pres-notes').click()
  await expect.poll(async () => JSON.stringify((await deck(a, url)).slides[0].ui)).toContain('Text von B')
})
