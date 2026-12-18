// Folien: Gliederung → Foliensatz, Kommentare hängen an der Folie
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc } from './fixtures.mjs'

test('Aus Gliederung: Vorschau, Folien erstellen, Kommentar an der Folie', async ({ person }) => {
  const p = await person()
  await createDoc(p, 'slides', 'E2E Gliederung')
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await p.locator('summary[aria-label="Weitere Arten, Folien anzulegen"]').click()
  await p.getByRole('button', { name: 'Aus Gliederung …' }).click()
  const dlg = p.getByRole('dialog', { name: 'Folien aus einer Gliederung' })
  await expect(dlg).toBeVisible()
  const ok = dlg.getByRole('button', { name: 'Folien erstellen' })
  await expect(ok).toBeDisabled()
  await dlg.getByLabel('Gliederung').fill('# Projektwoche\nKlima\n\n## Warum?\n- Hitze\n- Mitreden\n\n## 87 %\nder Schulen\n\n## Plan\n- 2025: Idee\n- 2026: Pilot')
  await expect(dlg.locator('#outline-prev')).toContainText('4 Folien: Titelfolie, Titel + Text, Große Zahl, Zeitstrahl')
  const axe = await new AxeBuilder({ page: p }).include('dialog.outline-dlg').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map(v => v.id)).toEqual([])
  await dlg.getByLabel('Alle Folien ersetzen').check()
  p.once('dialog', d => d.accept())
  await ok.click()
  await expect(dlg).toHaveCount(0)
  await expect(p.locator('.rail .thumb')).toHaveCount(4)

  // Kommentar zur zweiten Folie: hängt an ihrer ID, überlebt Umbenennen
  await p.locator('.rail .thumb').nth(1).click()
  await p.getByRole('button', { name: /^Kommentare/ }).click()
  await expect(p.locator('#cquote')).toHaveText('Zu: Folie 2: Warum?')
  await p.locator('#ctext').fill('Quelle ergänzen')
  await p.getByRole('button', { name: 'Kommentieren' }).click()
  await expect(p.locator('.rail .thumb').nth(1).locator('.cbadge')).toHaveText('💬 1')
  await expect(p.locator('#cquote')).toHaveText('Zu: Folie 2: Warum?')
  await p.locator('.inspector input[data-f=title]').fill('Warum jetzt?')
  await expect(p.locator('#clist .quote').first()).toHaveText('Folie 2: Warum jetzt?')
  // Klick auf den Bezug wählt die Folie wieder aus
  await p.locator('.rail .thumb').nth(0).click()
  await p.locator('#clist .quote').first().click()
  await expect(p.locator('.rail .thumb').nth(1)).toHaveClass(/\bon\b/)
})
