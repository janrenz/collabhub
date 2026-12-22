// Eigene Vorlage aus PowerPoint: hochladen, Vorschau, anpassen, verwenden, verwalten, ohne Barrieren
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc } from './fixtures.mjs'
import { pptx, kreis, flaeche } from '../test/pptxbau.mjs'

const ready = p => expect(p.locator('.pres-stage[data-ready] canvas').first()).toBeVisible({ timeout: 30_000 })
const deck = (p, url) => p.evaluate(async u => (await fetch(u + '/export.json')).json(), url)
const datei = (name = 'Schule Musterstadt.pptx', opts = {}) => ({ name, mimeType: 'application/octet-stream', buffer: pptx({ bilder: { logo: kreis([194, 24, 91]), titel: flaeche([20, 80, 160]) }, ...opts }) })
const oeffne = async p => { await p.locator('#emenu > summary').click(); await p.locator('#pres-vorlagen').click(); await expect(p.locator('.pres-vorlagen')).toBeVisible() }
const pruefe = async p => {
  const axe = await new AxeBuilder({ page: p }).include('.pres-vorlagen').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)).toEqual([])
}

test('Eigene Vorlage: PowerPoint hochladen, anpassen, verwenden; Umbenennen, Papierkorb, zurück', async ({ person }) => {
  test.slow()
  const p = await person()
  const url = await createDoc(p, 'presenton', `Eigene Vorlage ${Date.now()}`)
  await ready(p)
  await oeffne(p)
  const dlg = p.locator('.pres-vorlagen'); const marke = Date.now().toString(36) + test.info().project.name; const alt = `Schule ${marke}`; const neu = `Umbenannt ${marke}`
  await expect(dlg).toContainText('Nur du siehst deine Vorlagen')
  await pruefe(p)
  // falsche und kaputte Datei: klare Meldung, Dialog bleibt
  await dlg.locator('[data-datei]').setInputFiles({ name: 'alt.ppt', mimeType: 'application/octet-stream', buffer: Buffer.from('x') })
  await expect(dlg.getByRole('status')).toContainText('.pptx oder .potx')
  await dlg.locator('[data-datei]').setInputFiles({ name: 'kaputt.pptx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK\x03\x04') })
  await expect(dlg.getByRole('status')).toContainText('beschädigt')
  // Vorschau mit Farben aus der Datei
  await dlg.locator('[data-datei]').setInputFiles(datei())
  await expect(dlg.getByLabel('Name', { exact: true })).toHaveValue('Schule Musterstadt')
  await expect(dlg.getByLabel('Hauptfarbe')).toHaveValue('#c2185b')
  await expect(dlg).toContainText('Georgia')
  const bilder = dlg.locator('.pres-vl-bilder img')
  for (let i = 0; i < 4; i++) await expect(bilder.nth(i)).toBeVisible({ timeout: 20_000 })
  await pruefe(p)
  // Farbe ändern zeichnet neu
  const vorher = await bilder.nth(3).getAttribute('src')
  await dlg.getByLabel('Hauptfarbe').fill('#0a7a3b')
  await expect.poll(() => bilder.nth(3).getAttribute('src'), { timeout: 20_000 }).not.toBe(vorher)
  await dlg.getByLabel('Name', { exact: true }).fill(alt)
  await dlg.getByRole('button', { name: 'Speichern und verwenden' }).click()
  await expect(dlg).toHaveCount(0)
  await expect(p.locator('#pres-tpl option:checked')).toHaveText(alt)
  await expect.poll(async () => (await deck(p, url)).template).toMatch(/^eigen-/)
  const d = await deck(p, url)
  expect(JSON.stringify(d.slides)).toContain('/media/')
  expect(JSON.stringify(d.slides).toUpperCase()).toContain('#0A7A3B')
  if (test.info().project.name === 'chromium') { // der PDF-Dienst lädt die eigene Vorlage ohne Anmeldung der Person
    const pdf = await p.request.get(url + '/export.pdf', { timeout: 60_000 })
    expect(pdf.status()).toBe(200)
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-')
  }
  // Neue Folie bietet die Layouts der eigenen Vorlage; nach Neuladen ist sie noch da
  await p.reload(); await ready(p)
  await expect(p.locator('#pres-tpl option:checked')).toHaveText(alt)
  await p.locator('#pres-add').click()
  await expect(p.locator('.pres-lay')).toHaveCount(16)
  await p.locator('.pres-lay[data-l=kennzahlen]').click()
  await expect(p.locator('.pres-ri')).toHaveCount(2)
  // Verwalten (alle Tests teilen sich ein Konto: eigene Zeile über den Namen finden)
  const zeile = n => dlg.locator('.pres-vl li', { hasText: n })
  await oeffne(p)
  await zeile(alt).getByRole('button', { name: 'Umbenennen' }).click()
  await dlg.getByLabel('Name der Vorlage').fill(neu); await p.keyboard.press('Enter')
  await expect(zeile(neu)).toBeVisible()
  await dlg.getByRole('button', { name: `${neu} in den Papierkorb legen` }).click()
  await expect(dlg.getByRole('status')).toContainText('Papierkorb')
  await expect(p.locator('#pres-tpl option:checked')).toHaveText('Vorlage dieser Präsentation')
  await dlg.locator('summary').click()
  await zeile(neu).getByRole('button', { name: 'Wiederherstellen' }).click()
  await expect(p.locator('#pres-tpl option:checked')).toHaveText(neu)
  await p.keyboard.press('Escape')
  await expect(dlg).toHaveCount(0)
})

test('Eigene Vorlage: andere Personen sehen die Folien, aber nicht die Vorlage in der Auswahl; PowerPoint-Export klappt', async ({ person }) => {
  test.slow()
  const p = await person()
  const url = await createDoc(p, 'presenton', `Geteilt ${Date.now()}`)
  await ready(p)
  await oeffne(p)
  await p.locator('.pres-vorlagen [data-datei]').setInputFiles(datei('Geheimer Name.pptx'))
  await p.getByRole('button', { name: 'Speichern und verwenden' }).click()
  await expect(p.locator('#pres-tpl option:checked')).toHaveText('Geheimer Name')
  await expect.poll(async () => (await deck(p, url)).template).toMatch(/^eigen-/)
  await p.locator('#emenu > summary').click()
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 40_000 }), p.locator('#pres-pptx').click()])
  expect(dl.suggestedFilename()).toMatch(/\.pptx$/)
  // öffentlicher Link, ohne Anmeldung
  await p.goto(`${url}?panel=share`)
  await p.locator('summary', { hasText: 'Öffentlichen Link anlegen' }).click()
  await p.locator('input[name=confirm]').check()
  await p.getByRole('button', { name: 'Öffentlichen Link anlegen' }).click()
  const link = await p.locator('#publink').inputValue()
  const gast = await p.context().browser().newContext()
  const g = await gast.newPage(); const fehler = []
  g.on('pageerror', e => fehler.push(e.message)); g.on('response', r => { if (r.status() >= 400) fehler.push(`${r.status()} ${r.url()}`) })
  await g.goto(link)
  await expect(g.locator('.pub-folie img').first()).toBeVisible({ timeout: 30_000 })
  expect(await g.content()).not.toContain('Geheimer Name')
  expect(fehler).toEqual([])
  await gast.close()
})

test('Eigene Vorlage: Dialog auf dem Handy ohne Querscrollen', async ({ person }) => {
  const p = await person({ width: 390 })
  await createDoc(p, 'presenton', `Handy ${Date.now()}`)
  await ready(p)
  await oeffne(p)
  await p.locator('.pres-vorlagen [data-datei]').setInputFiles(datei())
  await expect(p.locator('.pres-vl-form')).toBeVisible()
  const b = await p.locator('.pres-vorlagen').evaluate(e => ({ quer: e.querySelector('[data-ort]').scrollWidth - e.querySelector('[data-ort]').clientWidth, rechts: innerWidth - e.getBoundingClientRect().right }))
  expect(b.quer).toBeLessThanOrEqual(1); expect(b.rechts).toBeGreaterThanOrEqual(0)
  await expect(p.getByRole('button', { name: 'Speichern und verwenden' })).toBeInViewport()
})

test('Präsentation: Werkzeugleiste passt in jede Breite, auch mit langem Vorlagennamen', async ({ person }) => {
  const p = await person()
  await createDoc(p, 'presenton', `Leiste ${Date.now()}`)
  await ready(p)
  await p.locator('#pres-tpl').evaluate(s => { s.selectedOptions[0].textContent = 'Berufsbildende Schulen Musterstadt-Nord' })
  for (const width of [1440, 1280, 1200, 1100, 1024, 900, 800, 762]) {
    await p.setViewportSize({ width, height: 800 })
    await expect.poll(() => p.evaluate(() => document.querySelector('#pres-gridbtn').getBoundingClientRect().left - document.querySelector('.pres-tpl').getBoundingClientRect().right), { message: `Breite ${width}` }).toBeGreaterThanOrEqual(0)
  }
})
