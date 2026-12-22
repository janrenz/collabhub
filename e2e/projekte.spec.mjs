// Projekte: anlegen, Asset darin anlegen, zurück über die Brotkrume; axe auf Übersicht mit Projekt und Projektseite
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createProject, neuImDialog } from './fixtures.mjs'

const audit = async (page) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return r.violations.map(v => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target?.join(' ')} – ${v.help}`)
}

test('Projekt anlegen, Asset darin, Brotkrume, barrierefrei', async ({ person }) => {
  const p = await person()
  const title = `E2E Projekt ${Date.now()}`
  await createProject(p, title, 'Für den Test')
  // Alle Reiter sind barrierefrei und direkt erreichbar
  const reiter = p.getByRole('navigation', { name: 'Bereiche des Projekts' })
  for (const name of [/^Skills/, /^Mitglieder/, /^Einstellungen/, /^Assets/]) {
    await reiter.getByRole('link', { name }).click()
    await expect(reiter.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
    expect(await audit(p)).toEqual([])
  }
  await neuImDialog(p, /^Text/, 'Projekttext')
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await expect(p.locator('.proj-crumb')).toHaveText(title)
  await p.locator('.proj-crumb').click()
  await expect(p.locator('.pitem')).toHaveCount(1)
  await expect(p.locator('.pitem')).toContainText('Projekttext')
  await p.goto('/projekte')
  await expect(p.locator('.ptile', { hasText: title })).toContainText('1 Asset')
  expect(await audit(p)).toEqual([])
  // Unter Assets steht das Projekt-Asset mit dem Projektnamen
  await p.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Assets' }).click()
  await expect(p.locator('#tiles .arow', { hasText: 'Projekttext' }).first()).toContainText(title)
})

test('Projekt als ZIP laden und als Vorlage kopieren', async ({ person }) => {
  const p = await person()
  const title = `E2E Vorlage ${Date.now()}`
  await createProject(p, title)
  await neuImDialog(p, /^Text/, 'Vorlagentext')
  await p.locator('.proj-crumb').click()
  const dl = p.waitForEvent('download')
  await p.getByLabel('Aktionen für das Projekt').click()
  await p.getByRole('link', { name: 'Herunterladen: ZIP zum Bearbeiten' }).click()
  // WebKit ersetzt Leerzeichen im vorgeschlagenen Dateinamen durch _
  expect((await dl).suggestedFilename().replace(/_/g, ' ')).toBe(`${title}.zip`)
  await p.getByText('Als Vorlage kopieren').click()
  await p.getByLabel('Name der Kopie').fill(`${title} B`)
  await p.getByRole('button', { name: 'Kopie anlegen' }).click()
  await expect(p.getByRole('heading', { level: 1, name: `${title} B` })).toBeVisible()
  await expect(p.locator('.pitem')).toContainText('Vorlagentext')
})
