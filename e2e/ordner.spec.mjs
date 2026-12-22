// Ordner in Projekten: anlegen, verschieben (Ziehen, Menü, Auswahl), öffnen, löschen; Tastatur, Handy, axe
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createProject, neuImDialog } from './fixtures.mjs'
const audit = async p => (await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)

const vorbereiten = async (p, name, assets) => {
  await createProject(p, name); const url = p.url()
  for (const t of assets) await p.request.post(`${url}/docs`, { form: { kind: 'text', title: t }, headers: { origin: new URL(url).origin } })
  await p.reload(); return url
}
const ordner = async (p, name) => {
  await p.getByRole('button', { name: 'Ordner anlegen' }).click()
  await expect(p.getByLabel('Name des Ordners')).toBeFocused()
  await p.keyboard.type(name); await p.keyboard.press('Enter')
  await expect(p.locator('.pordner', { hasText: name }).locator('.pitem-main')).toBeFocused()
}
const zeile = (p, t) => p.locator('#pitems .pitem', { hasText: t })

test('Ordner: anlegen, hineinziehen, zurückziehen, sortieren, löschen', async ({ person }) => {
  const p = await person(); const url = await vorbereiten(p, 'Ordner ziehen', ['Eins', 'Zwei', 'Drei'])
  await p.getByRole('button', { name: 'Ordner anlegen' }).click(); await p.keyboard.press('Escape')
  await expect(p.locator('#ordner-neu')).toBeHidden(); await expect(p.getByRole('button', { name: 'Ordner anlegen' })).toBeFocused()
  await ordner(p, 'Stationen')
  expect(await audit(p)).toEqual([])
  const ziehen = async (von, nach, loslassen = true) => {
    const a = await von.locator('.pgriff').boundingBox(); const b = await nach.boundingBox()
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down()
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); if (loslassen) await p.mouse.up()
  }
  // Abbrechen mit Escape lässt alles, wo es war
  await ziehen(zeile(p, 'Zwei'), p.locator('.pordner'), false)
  await expect(p.getByText('Loslassen, um hierher zu verschieben')).toBeVisible()
  await p.keyboard.press('Escape'); await p.mouse.up(); await expect(p.locator('.pgeist')).toHaveCount(0); await expect(p.locator('#pitems .pitem')).toHaveCount(3)
  await ziehen(zeile(p, 'Zwei'), p.locator('.pordner'))
  await expect(p.getByRole('status').filter({ hasText: '„Zwei“ liegt jetzt in Stationen' })).toBeVisible()
  await expect(p.locator('#pitems .pitem')).toHaveCount(2); await expect(p.locator('.pordner')).toContainText('1 Asset')
  // Sortieren geht weiter
  await ziehen(zeile(p, 'Drei'), zeile(p, 'Eins').locator('.tile-title')); await expect(p.locator('#pitems .pitem').first()).toContainText('Drei')
  // Öffnen, dort anlegen, Brotkrume im Editor
  await p.locator('.pordner .pitem-main').click()
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('Stationen'); await expect(p).toHaveTitle('Stationen · Ordner ziehen · CollabHub')
  expect(await audit(p)).toEqual([])
  await neuImDialog(p, /^Text/, 'Vier'); await p.locator('.ord-crumb').click()
  await expect(p.locator('#pitems .pitem')).toHaveCount(2)
  // Auf den Projektnamen im Pfad ziehen = zurück ins Projekt
  await ziehen(zeile(p, 'Zwei'), p.locator('.ppfad nav a')); await expect(p.locator('#pitems .pitem')).toHaveCount(1)
  // Löschen mit Rückfrage, Fokus auf Abbrechen
  await p.getByLabel('Aktionen für den Ordner „Stationen“').click(); await p.getByRole('button', { name: 'Ordner löschen …' }).click()
  const dlg = p.getByRole('dialog', { name: 'Ordner „Stationen“ löschen?' }); await expect(dlg.getByRole('button', { name: 'Abbrechen' })).toBeFocused()
  await expect(dlg).toContainText('Das Asset darin bleibt erhalten'); expect(await audit(p)).toEqual([])
  await dlg.getByRole('button', { name: 'Ordner löschen' }).click()
  await expect(p).toHaveURL(url); await expect(p.locator('#pitems .pitem')).toHaveCount(4); await expect(p.locator('.pordner')).toHaveCount(0)
})

test('Ordner: Verschieben nach per Tastatur und am Handy, Assets auswählen', async ({ person }) => {
  const p = await person({ width: 390 }); await vorbereiten(p, 'Ordner Handy', ['Liste', 'Plan'])
  await ordner(p, 'Eltern')
  const oeffnen = async t => { await p.getByLabel(`Aktionen für „${t}“`).click(); await p.getByRole('button', { name: 'Verschieben nach …' }).click() }
  await oeffnen('Liste')
  const dlg = p.getByRole('dialog', { name: '„Liste“ verschieben' }); await expect(dlg.getByRole('button', { name: /oberste Ebene/ })).toBeDisabled()
  expect(await audit(p)).toEqual([])
  await dlg.getByRole('button', { name: 'Eltern' }).press('Enter')
  await expect(p.locator('#pitems .pitem')).toHaveCount(1)
  await oeffnen('Plan'); await p.getByText('Neuer Ordner', { exact: true }).click(); await p.getByLabel('Name des neuen Ordners').fill('Fotos'); await p.keyboard.press('Enter')
  await expect(p.locator('.pordner')).toHaveCount(2); await expect(p.locator('#pitems')).toHaveCount(0)
  await ordner(p, 'Leer'); await p.locator('.pordner', { hasText: 'Leer' }).locator('.pitem-main').click()
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('Leer'); expect(await audit(p)).toEqual([])
  await p.getByRole('button', { name: 'Assets auswählen' }).click()
  await p.getByRole('checkbox', { name: /Liste/ }).check(); await p.getByRole('checkbox', { name: /Plan/ }).check(); expect(await audit(p)).toEqual([])
  await p.getByRole('button', { name: 'Verschieben', exact: true }).click(); await expect(p.locator('#pitems .pitem')).toHaveCount(2)
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
