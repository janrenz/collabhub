// Folien in eine Präsentation umwandeln, frühere Fassung ansehen, CollabHub-Datei herunterladen und wieder importieren
import { test, expect, createDoc } from './fixtures.mjs'

test('Folien umwandeln: Editor zeigt die Präsentation, Fassung ist lesbar, Datei lässt sich wieder importieren', async ({ person }) => {
  test.slow()
  const p = await person()
  const url = await createDoc(p, 'slides', 'Umzugsdeck')
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await p.locator('#emenu > summary').click()
  await p.getByRole('button', { name: 'In Präsentation umwandeln' }).click()
  await p.waitForURL(u => /\/d\/[0-9a-f]+$/.test(u.pathname) && !url.endsWith(u.pathname))
  await expect(p.locator('.pres-stage[data-ready] canvas').first()).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('.title-form input[name=title]')).toHaveValue('Umzugsdeck (Präsentation)')
  const neu = new URL(p.url()).pathname

  // Etwas ändern und neu laden: danach ist Version 1 eine frühere Fassung
  await p.locator('textarea').first().fill('Neue Notiz')
  await p.waitForTimeout(800)
  await p.reload()
  await expect(p.locator('.pres-stage[data-ready] canvas').first()).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('textarea').first()).toHaveValue('Neue Notiz')
  await p.locator('#emenu > summary').click()
  await p.getByRole('button', { name: 'Versionen' }).click()
  await p.locator('.vzeile[data-v="1"]').click()
  await expect(p.locator('.fassung-text')).toContainText('Umzugsdeck')

  const datei = await (await p.request.get(`${neu}/export.collabhub`)).body()
  await p.goto('/assets')
  await p.locator('#importfile').setInputFiles({ name: 'Umzug.collabhub', mimeType: 'application/json', buffer: datei })
  await p.waitForURL(u => /\/d\/[0-9a-f]+$/.test(u.pathname) && u.pathname !== neu)
  await expect(p.locator('.pres-stage[data-ready] canvas').first()).toBeVisible({ timeout: 30_000 })
})
