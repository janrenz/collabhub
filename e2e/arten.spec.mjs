// Jede Art lässt sich anlegen und öffnet ohne Fehler
import { test, expect, createDoc } from './fixtures.mjs'

for (const [kind, name] of [['text', 'Text'], ['sheet', 'Tabelle'], ['slides', 'Folien'], ['app', 'App'], ['db', 'Datenbank'], ['einheit', 'Lerneinheit'], ['skill', 'Skill']]) {
  test(`${name} anlegen und öffnen`, async ({ person }) => {
    const p = await person()
    await createDoc(p, kind, `E2E ${name}`)
    await expect(p.locator('.work')).toBeVisible()
    await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
    await p.goto('/assets')
    // Skills nur unter /skills, nicht in der Übersicht
    if (kind === 'skill') await expect(p.locator('#tiles')).not.toContainText(`E2E ${name}`)
    else await expect(p.locator('body')).toContainText(`E2E ${name}`)
  })
}

test('Übersicht: Suche und Hauptnavigation', async ({ person }) => {
  const p = await person()
  await createDoc(p, 'text', 'Suchziel Zebra')
  await p.goto('/assets?q=Zebra')
  await expect(p.locator('body')).toContainText('Suchziel Zebra')
  for (const path of ['/agenten', '/protokoll', '/personen', '/neu', '/hilfe', '/projekte']) {
    const r = await p.goto(path)
    expect(r.status(), path).toBe(200)
  }
  // Hauptnavigation: auf breiten Bildschirmen die Seitenleiste (mit „Mit mir geteilt“), schmal oben Start · Projekte · Assets;
  // der Rest im Menü „Einstellungen“
  const nav = p.getByRole('navigation', { name: 'Hauptnavigation' })
  await expect(nav.getByRole('link')).toHaveText(['Start', 'Projekte', 'Assets', 'Mit mir geteilt'])
  await p.setViewportSize({ width: 900, height: 800 })
  await expect(nav.getByRole('link')).toHaveText(['Start', 'Projekte', 'Assets'])
  await p.setViewportSize({ width: 1280, height: 720 })
  // Logo führt zum Start (Dashboard mit Begrüßung)
  await p.goto('/projekte')
  await p.locator('a.brand').click()
  await expect(p).toHaveURL(/\/$/)
  await expect(p.getByRole('heading', { level: 1 })).toContainText('Hallo')
  await expect(nav.getByRole('link', { name: 'Start' })).toHaveAttribute('aria-current', 'page')
  const menu = p.locator('#navmenu')
  await expect(menu.getByRole('link', { name: 'Agenten' })).toBeHidden()
  await menu.locator('summary').click()
  for (const name of ['Agenten', 'Skills', 'Protokoll', 'Papierkorb', 'Einbinden & Hilfe', 'Was ist neu']) await expect(menu.getByRole('link', { name, exact: true })).toBeVisible()
  await expect(menu.getByRole('button', { name: 'Abmelden' })).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(menu.getByRole('link', { name: 'Agenten' })).toBeHidden()
  await menu.locator('summary').click()
  await menu.getByRole('link', { name: 'Protokoll' }).click()
  await expect(p).toHaveURL(/\/protokoll$/)
})
