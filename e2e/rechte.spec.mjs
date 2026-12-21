// Rechte-Vorschau: Asset ins Projekt legen zeigt, wer Zugriff bekommt; Teilen-Leiste zeigt „Über Projekt“
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc, BASE } from './fixtures.mjs'
import { loginLink } from '../test/helpers.mjs'

test('Ins Projekt legen mit Rechte-Vorschau, Teilen-Leiste nennt das Projekt', async ({ person }, info) => {
  const p = await person()
  const stamp = `${info.project.name} ${Date.now()}`
  const member = `Mitglied ${stamp}`
  await loginLink(BASE(), member)
  // Projekt mit einem Mitglied
  await p.goto('/projekte')
  await p.getByText('+ Neues Projekt').click()
  await p.getByLabel('Name des Projekts').fill(`Rechte ${stamp}`)
  await p.getByRole('button', { name: 'Projekt anlegen' }).click()
  await p.getByLabel('Person hinzufügen').selectOption({ label: member })
  await p.getByRole('button', { name: 'Hinzufügen', exact: true }).last().click()
  // Loses Asset über das „…“-Menü ins Projekt
  const T = `E2E Rechte ${stamp}`
  await createDoc(p, 'text', T)
  await p.goto('/assets')
  const tile = p.locator('.tile', { hasText: T })
  await tile.getByLabel(`Aktionen für „${T}“`).click()
  await tile.getByLabel('Zu Projekt hinzufügen').selectOption({ label: `Rechte ${stamp}` })
  await tile.getByRole('button', { name: 'Hinzufügen' }).click()
  await expect(p.getByRole('heading', { level: 1 })).toContainText('ins Projekt')
  await expect(p.locator('.mvc-gain')).toContainText(member)
  const axe = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)).toEqual([])
  await p.getByRole('button', { name: 'Ja, ins Projekt legen' }).click()
  await expect(p.locator('.pitem')).toContainText(T)
  // Im Editor: Teilen zeigt den Zugriff über das Projekt
  await p.locator('.pitem', { hasText: T }).locator('a.pitem-main').click()
  await p.getByRole('button', { name: 'Teilen' }).click()
  await expect(p.locator('.share-via')).toContainText(`Rechte ${stamp}`)
  await expect(p.locator('.share-via')).toContainText(member)
})
