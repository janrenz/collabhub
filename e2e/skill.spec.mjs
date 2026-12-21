// Skill: Prüfliste live, Freigabe als Besitzer:in, Datei anlegen; Katalog
import { test, expect, createDoc } from './fixtures.mjs'

test('Skill: Prüfliste, Datei anlegen, Freigabe als Besitzer:in, Katalog', async ({ person }) => {
  const p = await person()
  const title = `Skill E2E ${Date.now()}`
  await createDoc(p, 'skill', title)
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await expect(p.locator('#skchecks')).toContainText('Alles in Ordnung')
  await expect(p.locator('.skill-badge')).toHaveText('Ungeprüft')
  // Falscher name im Kopf: Fehler in der Prüfliste, Freigabe gesperrt
  const ed = p.locator('.skill-editor .cm-content')
  await ed.click()
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowUp' : 'Control+Home')
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('End')
  await p.keyboard.type('_X')
  await expect(p.locator('.skill-check.fehler')).toContainText('„name“')
  await expect(p.getByRole('button', { name: 'Als Besitzer:in freigeben' })).toBeDisabled()
  await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace')
  await expect(p.locator('#skchecks')).toContainText('Alles in Ordnung')
  // Datei anlegen
  p.once('dialog', d => d.accept('references/beispiele.md'))
  await p.getByRole('button', { name: '+ Datei' }).click()
  await expect(p.locator('#skpath')).toHaveText('references/beispiele.md')
  await expect(p.locator('#sklist')).toContainText('references/beispiele.md')
  // Freigabe als Besitzer:in (Status vom Server abwarten, damit die Prüfsumme passt)
  await p.waitForTimeout(1600)
  await p.getByRole('button', { name: 'Als Besitzer:in freigeben' }).click()
  await expect(p.locator('#skstatus')).toContainText('es fehlt ein Admin')
  await expect(p.getByRole('button', { name: 'Freigabe zurückziehen' })).toBeVisible()
  await p.goto('/skills')
  await expect(p.locator('.skill-list')).toContainText('Ungeprüft')
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.skill-row', { hasText: title.toLowerCase().replace(/[^a-z0-9]+/g, '-') }).getByRole('link', { name: 'ZIP' }).click()])
  expect(dl.suggestedFilename()).toMatch(/\.zip$/)
})
