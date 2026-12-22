// Neuer Editor-Kopf (Text und Datenbank): Menü, Leiste mit Reitern, Speicherstand, Filter, schmale Fenster, eingebettet
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc, createProject, neuImDialog } from './fixtures.mjs'

const audit = async p => (await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)
const bereit = p => expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')

test('Text: Menü, Leiste mit Reitern, Escape, Speicherstand', async ({ person }, info) => {
  const p = await person()
  const url = await createDoc(p, 'text', `Kopf ${info.project.name}`)
  await bereit(p)
  await expect(p.locator('#status')).toHaveText('Gespeichert')
  await p.locator('.cm-content').click()
  await p.keyboard.type('Hallo Kopf')
  await expect(p.locator('#status')).toHaveText('Speichert …')
  await expect(p.locator('#status')).toHaveText('Gespeichert')
  // Gespeichert heißt: nach dem Neuladen ist es da
  await p.reload()
  await expect(p.locator('.cm-content')).toContainText('Hallo Kopf')

  const menu = p.locator('#emenu')
  await p.getByLabel('Weitere Aktionen').click()
  await expect(menu.getByRole('link', { name: 'Herunterladen: Markdown (.md)' })).toHaveAttribute('href', new RegExp(`/d/${url.split('/').pop()}/export\\.md$`))
  expect(await audit(p)).toEqual([])
  await p.keyboard.press('Escape')
  await expect(menu).not.toHaveAttribute('open', /.*/)

  await p.getByLabel('Weitere Aktionen').click()
  await menu.getByRole('button', { name: 'Versionen' }).click()
  const side = p.locator('#side')
  await expect(side.getByRole('button', { name: 'Versionen' })).toHaveAttribute('aria-pressed', 'true')
  await side.getByRole('button', { name: 'Teilen' }).click()
  await expect(side.getByRole('button', { name: 'Link für Mitglieder kopieren' })).toBeVisible()
  await side.getByRole('button', { name: 'Kommentare', exact: true }).click()
  await expect(p.locator('#ctext')).toBeVisible()
  expect(await audit(p)).toEqual([])
  await p.keyboard.press('Escape')
  await expect(side).toBeHidden()
  await p.getByRole('button', { name: 'Teilen' }).click()
  await expect(side).toBeVisible()
  await p.getByRole('button', { name: 'Leiste schließen' }).click()
  await expect(side).toBeHidden()
})

test('Verschieben: direkt in ein anderes Projekt', async ({ person }, info) => {
  const p = await person()
  const n = `${info.project.name} ${Date.now()}`
  await createProject(p, `Ziel ${n}`)
  await createProject(p, `Quelle ${n}`)
  await neuImDialog(p, /^Text/, `Umzug ${n}`)
  await expect(p.locator('.ekopf .proj-crumb')).toHaveText(`Quelle ${n}`)
  await p.getByLabel('Weitere Aktionen').click()
  await p.locator('#emenu').getByText('In anderes Projekt …').click()
  await p.getByLabel('Ablegen in').selectOption({ label: `Ziel ${n}` })
  await p.locator('#emenu').getByRole('button', { name: 'Verschieben' }).click()
  await p.waitForURL(/\/p\//) // ohne neue Leser keine Rückfrage
  await p.goto('/assets')
  await expect(p.locator('.arow', { hasText: `Umzug ${n}` })).toContainText(`Ziel ${n}`)
})

test('Datenbank: nach Person filtern, Board und Tabelle', async ({ person }, info) => {
  const p = await person()
  await createDoc(p, 'db', `Filter ${info.project.name}`)
  await bereit(p)
  await p.click('.seg [data-view=table]')
  for (let i = 0; i < 2; i++) { await p.click('#addrec'); await p.keyboard.press('Escape') }
  const zeilen = p.locator('.dbt tbody tr[data-rid]')
  await expect(zeilen).toHaveCount(2)
  await zeilen.first().locator('.db-open').click()
  const wahl = p.locator('.db-detail').getByLabel('Verantwortlich')
  const ich = await wahl.locator('option').nth(1).getAttribute('value')
  await wahl.selectOption(ich)
  await p.keyboard.press('Escape')
  await p.locator('#wer').selectOption(ich)
  await expect(zeilen).toHaveCount(1)
  await p.locator('#wer').selectOption('-')
  await expect(zeilen).toHaveCount(1)
  await p.locator('#wer').selectOption('')
  await expect(zeilen).toHaveCount(2)
})

for (const kind of ['text', 'db']) {
  for (const width of [900, 390]) {
    test(`${kind} bei ${width} px: axe, nichts abgeschnitten`, async ({ person }, info) => {
      const p = await person({ width })
      await createDoc(p, kind, `Schmal ${kind} ${info.project.name}`)
      await bereit(p)
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
      if (kind === 'text') {
        expect(await p.evaluate(() => { const b = document.querySelector('.fmtbar'); return b.scrollWidth - b.clientWidth })).toBeLessThanOrEqual(1)
      } else await expect(p.locator('#addrec')).toBeInViewport({ ratio: 1 })
      expect(await audit(p)).toEqual([])
      await p.locator('.ekopf [data-panel=comments]').click()
      expect(await audit(p)).toEqual([])
    })
  }
}

test('Handy: Auge schaltet die Vorschau, Agent steht im Menü', async ({ person }, info) => {
  const p = await person({ width: 390 })
  await createDoc(p, 'text', `Auge ${info.project.name}`)
  await bereit(p)
  const auge = p.locator('.fmt-auge')
  await auge.click()
  await expect(auge).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('.cm-content')).toBeHidden()
  await auge.click()
  await expect(p.locator('.cm-content')).toBeVisible()
  await p.getByLabel('Weitere Aktionen').click()
  await expect(p.locator('#emenu').getByRole('button', { name: 'Für Agent kopieren' })).toBeVisible()
})
