// Papierkorb: Löschen aus dem Dokument, wiederherstellen, Barrierefreiheit mit Eintrag
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc } from './fixtures.mjs'

// Text hat den neuen Kopf: Löschen steht im „…“-Menü, mit Rückfrage
const loeschen = async p => {
  await p.getByLabel('Weitere Aktionen').click()
  await p.locator('#emenu').getByText('In den Papierkorb …').click()
  await p.getByRole('button', { name: 'Ja, in den Papierkorb' }).click()
}

test('In den Papierkorb und zurück', async ({ person }, info) => {
  const p = await person()
  const T = `E2E Papierkorb ${info.project.name}`
  const url = await createDoc(p, 'text', T)
  await loeschen(p)
  await p.waitForURL(/\/papierkorb\?neu=/)
  await expect(p.getByRole('status')).toContainText(`„${T}“ liegt jetzt im Papierkorb.`)
  await expect(p.locator('.tcard', { hasText: T })).toContainText('noch 30 Tage')
  const axe = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map(v => v.id)).toEqual([])
  await p.goto('/assets')
  await expect(p.locator('#tiles')).not.toContainText(T)
  await p.getByRole('button', { name: /Einstellungen, angemeldet als/ }).click()
  await p.getByRole('link', { name: 'Papierkorb', exact: true }).click()
  await p.locator('.tcard', { hasText: T }).getByRole('button', { name: `„${T}“ wiederherstellen` }).click()
  await expect(p.getByRole('status').filter({ hasText: 'ist wiederhergestellt' })).toContainText(T)
  await p.getByRole('link', { name: 'Öffnen' }).click()
  await p.waitForURL(url)
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  // Rückgängig direkt nach dem Löschen führt zurück ins Dokument
  await loeschen(p)
  await p.waitForURL(/\/papierkorb\?neu=/)
  await p.getByRole('button', { name: 'Rückgängig' }).click()
  await p.waitForURL(url)
})
