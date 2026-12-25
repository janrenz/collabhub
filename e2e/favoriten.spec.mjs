// Favoriten (design/favoriten-v6): Stern in Liste, Editor und auf Karten, Seitenleiste ohne Neuladen, Filter, Handy
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc, createProject } from './fixtures.mjs'

const audit = async p => (await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)
const stern = (ort, titel) => ort.getByRole('button', { name: `Favorit: ${titel}` })

test('Stern in der Liste: Leiste sofort aktuell, Filter behält gelöste Zeilen bis zum Neuladen', async ({ person }, info) => {
  const p = await person()
  const T = `Stern Liste ${info.project.name} ${Date.now()}`
  await createDoc(p, 'text', T)
  await p.goto('/assets?ansicht=liste')
  const zeile = p.locator('.arow', { hasText: T }); const s = stern(zeile, T)
  await expect(s).toHaveCSS('opacity', '0')
  await zeile.hover(); await expect(s).toHaveCSS('opacity', '1')
  await s.click()
  await expect(s).toHaveAttribute('aria-pressed', 'true')
  const leiste = p.getByRole('navigation', { name: 'Favoriten' })
  await expect(leiste.getByRole('link', { name: T })).toBeVisible()
  expect(p.url()).toContain('/assets?ansicht=liste')
  await p.getByRole('checkbox', { name: 'Favoriten' }).focus(); await p.keyboard.press('Space')
  await p.waitForURL(/fav=1/)
  await expect(p.getByRole('checkbox', { name: 'Favoriten' })).toBeChecked()
  expect(await audit(p)).toEqual([])
  await s.click()
  await expect(s).toHaveAttribute('aria-pressed', 'false')
  await expect(leiste.getByRole('link', { name: T })).toHaveCount(0)
  await expect(zeile).toBeVisible()
  await p.reload(); await expect(zeile).toHaveCount(0)
})

test('Editor: Stern neben dem Titel und Eintrag im Menü schalten gemeinsam', async ({ person }, info) => {
  const p = await person({ serviceWorkers: 'block' }) // sonst sieht p.route den Aufruf in WebKit nicht
  const T = `Stern Editor ${info.project.name} ${Date.now()}`
  await createDoc(p, 'sheet', T)
  const s = stern(p.locator('.ekopf'), T)
  await s.click(); await expect(s).toHaveAttribute('aria-pressed', 'true')
  await p.locator('#emenu > summary').click()
  await p.getByRole('button', { name: 'Aus Favoriten entfernen', exact: true }).last().click()
  await expect(s).toHaveAttribute('aria-pressed', 'false')
  await expect(p.locator('#emenu')).not.toHaveAttribute('open')
  // Ein Fehler beim Speichern nimmt die Anzeige zurück
  await p.route('**/favorit', r => r.fulfill({ status: 409, contentType: 'application/json', body: '{"error":"Mehr als 500 Favoriten gehen nicht."}' }))
  const meldung = p.waitForEvent('dialog').then(async d => { const m = d.message(); await d.accept(); return m })
  await s.click()
  expect(await meldung).toContain('Mehr als 500'); await expect(s).toHaveAttribute('aria-pressed', 'false')
  expect(await audit(p)).toEqual([])
})

test('Handy: über „…“ zu den Favoriten, Abschnitt oben auf der Startseite', async ({ person }, info) => {
  const p = await person({ width: 390 })
  const T = `Stern Handy ${info.project.name} ${Date.now()}`
  await createDoc(p, 'text', T)
  await p.goto('/')
  const weiter = p.locator('section', { has: p.getByRole('heading', { name: 'Weiterarbeiten' }) })
  await weiter.getByLabel(`Aktionen für „${T}“`).click()
  const blatt = weiter.locator('details.amenu[open] .blatt')
  await expect(blatt.getByRole('button', { name: 'Menü schließen' })).toBeVisible()
  expect(await audit(p)).toEqual([])
  await blatt.getByRole('button', { name: 'Zu Favoriten hinzufügen' }).click()
  const favs = p.locator('section', { has: p.getByRole('heading', { name: 'Favoriten', exact: true }) })
  await expect(favs.getByRole('link', { name: T })).toBeVisible()
  await expect(weiter.getByRole('link', { name: T })).toBeHidden()
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  // Antippen neben dem Blatt schließt es und öffnet nichts dahinter
  await p.goto('/assets')
  await p.locator('.arow', { hasText: T }).getByLabel(`Aktionen für „${T}“`).click()
  await p.mouse.click(195, 20)
  await expect(p.locator('details.amenu[open]')).toHaveCount(0); expect(new URL(p.url()).pathname).toBe('/assets')
})

test('Projektkopf: Stern wirkt sofort auf die Leiste', async ({ person }, info) => {
  const p = await person()
  const T = `Stern Projekt ${info.project.name} ${Date.now()}`
  await createProject(p, T)
  const s = stern(p.locator('.phead'), T)
  await s.click()
  await expect(p.getByRole('navigation', { name: 'Favoriten' }).getByRole('link', { name: T })).toHaveAttribute('aria-current', 'page')
  await expect(p.getByRole('navigation', { name: 'Projekte', exact: true }).getByRole('link', { name: T })).toHaveCount(0)
})
