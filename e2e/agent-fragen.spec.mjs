// „Für Agent kopieren“: ein Klick kopiert Titel, Link und Bezug; Kommentare als Auftrag; Erwähnung in Artefakten mit Buzz-Kanal
import { test, expect, createDoc } from './fixtures.mjs'

const clip = p => p.evaluate(() => navigator.clipboard.readText())

test('Für Agent kopieren: ein Klick, aus Kommentar und nach Erwähnung', async ({ person, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'Zwischenablage lesen geht nur in Chromium mit Berechtigung')
  const p = await person({ serviceWorkers: 'block' })
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const T = `E2E Agent fragen ${info.project.name}`
  const url = await createDoc(p, 'text', T)
  const id = url.split('/').pop()
  const btn = p.locator('#askagent')
  await btn.click()
  await expect(btn).toHaveText(/Kopiert ✓/)
  await expect(p.locator('#side')).toBeHidden() // kein Formular, keine Seitenleiste
  expect(await clip(p)).toMatch(new RegExp(`^Artefakt in CollabHub: „${T}“ \\(Text\\)\\n\\S+/d/${id}\\n[\\s\\S]*read \\(id ${id}\\)`))

  // Kommentar ohne Kanal: Erwähnung kopiert nichts von selbst, „An Agent“ kopiert den Kommentar als Auftrag
  await p.getByRole('button', { name: /^Kommentare/ }).click()
  await p.locator('#ctext').fill('@Crafti bitte Rechtschreibung prüfen')
  await p.getByRole('button', { name: 'Kommentieren' }).click()
  await expect(p.locator('#cnote')).toBeHidden()
  await p.getByRole('button', { name: '✦ An Agent' }).first().click()
  await expect(p.getByRole('button', { name: 'Kopiert ✓', exact: true })).toBeVisible()
  expect(await clip(p)).toMatch(/^@Crafti bitte Rechtschreibung prüfen\n[\s\S]*Werkzeug comment/)

  // Mit Buzz-Kanal (cfg.buzz): Kommentar mit Erwähnung wird gleich mit Link kopiert
  await p.route(url, async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace('"buzz":false', '"buzz":true') }) })
  await p.reload()
  await p.getByRole('button', { name: /^Kommentare/ }).click()
  await p.locator('#ctext').fill('Hallo @Crafti, Tabelle bitte ergänzen')
  await p.getByRole('button', { name: 'Kommentieren' }).click()
  await expect(p.locator('#cnote')).toContainText('Im Buzz-Kanal einfügen')
  expect(await clip(p)).toMatch(/^Hallo @Crafti, Tabelle bitte ergänzen\n/)
})

test('Für Agent kopieren: ohne Zwischenablage geht der markierte Text auf', async ({ person }, info) => {
  const p = await person()
  const url = await createDoc(p, 'text', `E2E Agent Ersatz ${info.project.name}`)
  await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('nein')) } }) })
  await p.locator('#askagent').click()
  await expect(p.locator('section[data-p=agent]')).toBeVisible()
  await expect(p.locator('#aprompt')).toHaveValue(new RegExp(`/d/${url.split('/').pop()}`))
})
