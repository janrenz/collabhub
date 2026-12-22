// Hilfe zu Modulen und Plugins: Weg aus dem Asset, Darstellung am Handy
import { test, expect, createDoc } from './fixtures.mjs'

test('Vom „…“-Menü zur Hilfe der Art', async ({ person }) => {
  const p = await person()
  await createDoc(p, 'sheet', 'Hilfe-Weg')
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await p.getByLabel('Weitere Aktionen').click()
  const neu = p.waitForEvent('popup')
  await p.locator('#emenu').getByRole('link', { name: 'Hilfe zu „Tabelle“' }).click()
  const h = await neu
  await expect(h.getByRole('heading', { level: 1, name: 'Tabelle' })).toBeVisible()
  await h.getByRole('link', { name: '← Hilfe: Module' }).click()
  await h.locator('#plugins').getByRole('link', { name: /^Tickets/ }).click()
  await expect(h.getByRole('heading', { level: 1, name: 'Tickets in Buzz' })).toBeVisible()
})

for (const pfad of ['/hilfe', '/hilfe/tabelle', '/hilfe/buzz']) {
  test(`mobil 390 px: ${pfad} ohne seitliches Scrollen`, async ({ person }) => {
    const p = await person({ width: 390 })
    await p.goto(pfad)
    expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}
