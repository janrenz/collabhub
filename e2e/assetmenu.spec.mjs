// „…“-Menü an Assets: öffnen, Link kopieren sichtbar, barrierefrei, Escape schließt, zu neuem Projekt hinzufügen
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc } from './fixtures.mjs'

test('Asset-Menü in der Übersicht', async ({ person }, info) => {
  const p = await person()
  const T = `E2E Menü ${info.project.name} ${Date.now()}`
  await createDoc(p, 'text', T)
  await p.goto('/assets')
  const tile = p.locator('.arow', { hasText: T })
  const btn = tile.getByLabel(`Aktionen für „${T}“`)
  await btn.click()
  const menu = tile.locator('.amenu-list')
  await expect(menu).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Teilen …' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Herunterladen: Markdown (.md)' })).toBeVisible()
  const axe = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)).toEqual([])
  await p.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  // Zu einem neuen Projekt hinzufügen
  await btn.click()
  await menu.getByLabel('Zu Projekt hinzufügen').selectOption('neu')
  await menu.getByRole('button', { name: 'Hinzufügen', exact: true }).click()
  await expect(p.getByRole('heading', { level: 1, name: T })).toBeVisible()
  await expect(p.locator('.pitem')).toContainText(T)
  await p.locator('.pitem', { hasText: T }).getByLabel(`Aktionen für „${T}“`).click()
  await expect(p.locator('.pitem .amenu-list').getByRole('button', { name: 'Aus dem Projekt nehmen' })).toBeVisible()
})

test('Kachelansicht: Kachel-Fläche öffnet das Asset', async ({ person }, info) => {
  const p = await person()
  const T = `E2E Kachel ${info.project.name} ${Date.now()}`
  const url = await createDoc(p, 'text', T)
  await p.goto('/assets')
  await p.getByRole('button', { name: 'Als Kacheln' }).click()
  await p.locator('.tile', { hasText: T }).click({ position: { x: 30, y: 30 } }) // Bildfläche, nicht der Titel
  await p.waitForURL(url)
})
