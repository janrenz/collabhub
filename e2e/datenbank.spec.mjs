import { test, expect, createDoc } from './fixtures.mjs'

test('Datenbank: Tabelle, Board mit Ziehen, Seite je Eintrag, zwei Personen', async ({ person }) => {
  const a = await person(); const b = await person()
  const url = await createDoc(a, 'db', 'Projekte')
  await a.click('.seg [data-view=table]')
  for (const [name, status] of [['Elternbrief', 'Offen'], ['Website', 'In Arbeit']]) {
    await a.click('#addrec'); await a.keyboard.press('Escape')
    const row = a.locator('.dbt tbody tr[data-rid]').last()
    await row.locator('td[data-fid]').nth(0).click(); await a.keyboard.type(name); await a.keyboard.press('Enter')
    await row.locator('td[data-fid]').nth(1).click(); await row.locator('td[data-fid]').nth(1).locator('select').selectOption(status)
  }
  await expect(a.locator('.dbt tbody tr[data-rid]')).toHaveCount(2)
  await b.goto(url); await b.click('.seg [data-view=board]')
  await expect(b.locator('.db-col[data-opt="Offen"] .db-card')).toContainText('Elternbrief')
  await a.click('.seg [data-view=board]')
  await a.locator('.db-card:has-text("Elternbrief")').dragTo(a.locator('.db-col[data-opt="Erledigt"]'))
  await expect(b.locator('.db-col[data-opt="Erledigt"] .db-card')).toContainText('Elternbrief')
  await a.click('.db-card:has-text("Website")')
  await a.locator('.db-detail textarea').fill('## Ziele\n- neue Startseite')
  await b.click('.db-card:has-text("Website")')
  await expect(b.locator('.db-detail textarea')).toHaveValue(/neue Startseite/)
  const csv = await (await a.request.get(url + '/export.csv')).text()
  expect(csv).toMatch(/Elternbrief;Erledigt/)
})
