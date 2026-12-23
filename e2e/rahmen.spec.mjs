// Rahmen: Dialog „Neu anlegen“, Suche mit „/“, Import, Ziehen im Projekt, schmale Bildschirme, axe mit offenen Dialogen
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc, createProject, neuImDialog } from './fixtures.mjs'

const audit = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')} – ${v.help}`)

test('Neu anlegen: Dialog, Titel im Editor bleibt erhalten', async ({ person }, info) => {
  const p = await person()
  await p.goto('/assets')
  await p.getByRole('complementary').getByRole('button', { name: 'Neu', exact: true }).click()
  const dlg = p.getByRole('dialog', { name: 'Neu anlegen' })
  await expect(dlg).toBeVisible()
  expect(await audit(p)).toEqual([])
  await p.keyboard.press('Escape')
  await expect(dlg).toBeHidden()
  await p.getByRole('complementary').getByRole('button', { name: 'Neu', exact: true }).click()
  await dlg.getByRole('button', { name: /^Tabelle/ }).click()
  await p.waitForURL(/\/d\//)
  const titel = p.locator('.title-form input[name=title]')
  await expect(titel).toBeFocused()
  const T = `Mein Titel ${info.project.name} ${Date.now()}`
  await titel.fill(T)
  await p.keyboard.press('Enter')
  await expect(async () => { await p.goto('/assets'); await expect(p.locator('#tiles')).toContainText(T, { timeout: 500 }) }).toPass({ timeout: 8000 })
})

test('Suche: „/“ öffnet die Schnellsuche, Enter öffnet den Treffer', async ({ person }, info) => {
  const p = await person()
  const T = `Quastenflosser ${info.project.name} ${Date.now()}`
  const url = await createDoc(p, 'text', T)
  await p.goto('/')
  await p.keyboard.press('/')
  await expect(p.getByRole('combobox', { name: /Projekte, Assets/ })).toBeFocused()
  await p.keyboard.type(T.toLowerCase())
  await expect(p.getByRole('option').first()).toContainText(T)
  await p.keyboard.press('Enter')
  await p.waitForURL(url)
})

test('Import aus dem Dialog landet im Projekt', async ({ person }, info) => {
  const p = await person()
  await createProject(p, `Import ${info.project.name} ${Date.now()}`)
  await p.getByRole('button', { name: 'Asset hinzufügen' }).click()
  await p.locator('#neu-datei').setInputFiles({ name: 'Notiz.md', mimeType: 'text/markdown', buffer: Buffer.from('# Hallo') })
  await p.waitForURL(/\/d\//)
  await p.locator('.proj-crumb').click()
  await expect(p.locator('.pitem')).toContainText('Notiz')
})

test('Projekt: Reihenfolge mit Ziehen und über das Menü', async ({ person }, info) => {
  const p = await person()
  await createProject(p, `Ziehen ${info.project.name} ${Date.now()}`)
  const url = p.url()
  for (const t of ['Eins', 'Zwei', 'Drei']) { await neuImDialog(p, /^Text/, t); await p.locator('.proj-crumb').click(); await expect(p.locator('.pitem', { hasText: t })).toBeVisible() }
  const namen = p.locator('.pitem .tile-title')
  await expect(namen).toHaveText(['Eins', 'Zwei', 'Drei'])
  const von = await p.locator('.pitem').nth(2).locator('.pgriff').boundingBox()
  const nach = await p.locator('.pitem').nth(0).boundingBox()
  await p.mouse.move(von.x + von.width / 2, von.y + von.height / 2)
  await p.mouse.down()
  await p.mouse.move(von.x + 5, nach.y + 20, { steps: 8 })
  await p.mouse.move(von.x + 5, nach.y + 4, { steps: 4 })
  const gespeichert = p.waitForResponse(r => r.url().endsWith('/move'))
  await p.mouse.up()
  expect((await gespeichert).status()).toBe(204)
  await p.goto(url)
  await expect(namen).toHaveText(['Drei', 'Eins', 'Zwei'])
  // Ohne Maus: über das Menü
  await p.getByLabel('Aktionen für „Drei“').click()
  await p.getByRole('button', { name: 'Nach unten' }).click()
  await expect(namen).toHaveText(['Eins', 'Drei', 'Zwei'])
})

for (const width of [390, 900]) {
  test(`Rahmen bei ${width} px: kein seitliches Scrollen, barrierefrei`, async ({ person }) => {
    const p = await person({ width })
    await createProject(p, `Schmal ${width} ${Date.now()}`)
    const pfad = new URL(p.url()).pathname
    for (const u of ['/', '/assets', '/suche?q=a', '/projekte', pfad, pfad + '/skills', pfad + '/mitglieder', pfad + '/einstellungen']) {
      await p.goto(u)
      expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), u).toBeLessThanOrEqual(1)
      expect(await audit(p), u).toEqual([])
    }
    if (width < 760) {
      await p.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Mehr' }).click()
      await expect(p.locator('#konto').getByRole('link', { name: 'Agenten' })).toBeVisible()
    } else {
      await expect(p.getByRole('complementary').getByRole('link', { name: 'Agenten' })).toBeVisible()
      await p.getByRole('button', { name: /Einstellungen, angemeldet als/ }).click()
    }
    expect(await audit(p), 'Mehr').toEqual([])
  })
}
