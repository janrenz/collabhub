// „Agent fragen“: Auftrag + Link zum Kopieren; Kommentare als Auftrag; Erwähnung in Artefakten mit Buzz-Kanal
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc } from './fixtures.mjs'

test('Agent fragen: Text mit Auftrag und Link, aus Kommentar und nach Erwähnung', async ({ person }, info) => {
  const p = await person()
  const T = `E2E Agent fragen ${info.project.name}`
  const url = await createDoc(p, 'text', T)
  const id = url.split('/').pop()
  await p.getByRole('button', { name: '✦ Agent fragen' }).click()
  await expect(p.locator('#aprompt')).toHaveValue(/^Schau dir dieses Artefakt an/)
  await p.getByLabel('Auftrag').fill('Fasse alles zusammen')
  const prompt = p.locator('#aprompt')
  await expect(prompt).toHaveValue(new RegExp(`^Fasse alles zusammen\\n[\\s\\S]*„${T}“ \\(Text\\)\\n\\S+/d/${id}\\n`))
  const axe = await new AxeBuilder({ page: p }).include('#side').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map(v => v.id)).toEqual([])

  // Kommentar ohne Kanal: Erwähnung öffnet nichts von selbst, „An Agent“ übernimmt den Text
  await p.getByRole('button', { name: /^Kommentare/ }).click()
  await p.locator('#ctext').fill('@Crafti bitte Rechtschreibung prüfen')
  await p.getByRole('button', { name: 'Kommentieren' }).click()
  await expect(p.locator('section[data-p=agent]')).toBeHidden()
  await p.getByRole('button', { name: '✦ An Agent' }).first().click()
  await expect(prompt).toHaveValue(/^@Crafti bitte Rechtschreibung prüfen\n[\s\S]*Werkzeug comment/)

  // Mit Buzz-Kanal (cfg.buzz): nach dem Kommentar mit Erwähnung geht „Agent fragen“ von selbst auf
  await p.route(url, async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace('"buzz":false', '"buzz":true') }) })
  await p.reload()
  await p.getByRole('button', { name: /^Kommentare/ }).click()
  await p.locator('#ctext').fill('Hallo @Crafti, Tabelle bitte ergänzen')
  await p.getByRole('button', { name: 'Kommentieren' }).click()
  await expect(p.locator('section[data-p=agent]')).toBeVisible()
  await expect(p.locator('section[data-p=agent]')).toContainText('im Kanal dieses Artefakts')
  await expect(prompt).toHaveValue(/^Hallo @Crafti, Tabelle bitte ergänzen\n/)
})
