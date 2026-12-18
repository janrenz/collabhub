import { test, expect, createDoc } from './fixtures.mjs'

test('Text: zwei Personen schreiben gleichzeitig', async ({ person }) => {
  const a = await person(); const b = await person()
  const url = await createDoc(a, 'text', 'Gemeinsamer Text')
  await b.goto(url)
  await a.locator('.cm-content').click()
  await a.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End')
  await a.keyboard.type('\nHallo von A')
  await expect(b.locator('.cm-content')).toContainText('Hallo von A')
  await b.locator('.cm-content').click()
  await b.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End')
  await b.keyboard.type('\nUnd von B')
  await expect(a.locator('.cm-content')).toContainText('Und von B')
  const md = await (await a.request.get(url + '/export.md')).text()
  expect(md).toContain('Hallo von A'); expect(md).toContain('Und von B')
})

test('Tabelle: Formeln rechnen, CSV-Export', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'sheet', 'Rechnen')
  await p.locator('td[data-k="A2"]').click()
  for (const v of ['2', '3', '=SUMME(A2:A3)']) { await p.keyboard.type(v); await p.keyboard.press('Enter') }
  await expect(p.locator('td[data-k="A4"]')).toHaveText('5')
  const csv = await (await p.request.get(url + '/export.csv')).text()
  expect(csv).toMatch(/5/)
})
