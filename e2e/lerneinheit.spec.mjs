import fs from 'node:fs'
import { test, expect, createDoc } from './fixtures.mjs'

const card = (p, typ) => p.locator(`.lu-card-e:has(.lu-typ:text-is("${typ}"))`).first()

test('Lerneinheit: bearbeiten, zu zweit, als Lernende prüfen, Lehrkraftfassung, YAML', async ({ person }) => {
  const a = await person(); const b = await person()
  const url = await createDoc(a, 'einheit', 'Brüche vergleichen')
  await a.click('.seg [data-view=edit]')
  await a.fill('[data-iid=kopf][data-path=fach]', 'Mathematik')
  await a.fill('[data-iid=kopf][data-path="lernziele.0.text"]', 'Brüche vergleichen')
  await card(a, 'Einstieg').locator('textarea').first().fill('3/8 oder 5/8?')
  await card(a, 'Text').locator('textarea').first().fill('Bei **gleichem Nenner** zählt der Zähler.')
  await card(a, 'Merksatz').locator('textarea').first().fill('Größerer Zähler, größerer Bruch.')
  const ea = card(a, 'Einfachauswahl')
  await ea.locator('[data-path=auftrag]').fill('Welcher Bruch ist größer?')
  await ea.locator('[data-path="optionen.0.text"]').fill('5/8')
  await ea.locator('[data-path="optionen.1.text"]').fill('3/8')
  await expect(a.locator('#warns')).toBeHidden()
  // Block hinzufügen
  await a.locator('[data-act=add]').last().click()
  await a.locator('.lu-pt', { hasText: /^Lückentext$/ }).click()
  const lt = card(a, 'Lückentext')
  await lt.locator('[data-path=auftrag]').fill('Ergänze.')
  await lt.locator('[data-path=text]').fill('Bei gleichem {{Nenner}} vergleicht man die {{Zähler}}.')
  await a.locator('[data-act=add]').last().click()
  await a.locator('.lu-pt', { hasText: 'Hinweis für Lehrkräfte' }).click()
  await card(a, 'Hinweis für Lehrkräfte').locator('[data-path=text]').fill('Mit Pizzastücken starten.')
  // Zweite Person sieht alles
  await b.goto(url); await b.click('.seg [data-view=edit]')
  await expect(b.locator('[data-iid=kopf][data-path=fach]')).toHaveValue('Mathematik')
  await expect(b.locator('.lu-card-e')).toHaveCount(7) // Kopf + 6 Blöcke
  // Lernende: prüfen
  await a.click('.seg [data-view=learn]')
  const task = a.locator('.lu-einfachauswahl')
  await task.locator('input[value="1"]').check(); await task.getByRole('button', { name: 'Prüfen' }).click()
  await expect(task.locator('.lu-fb')).toContainText('Noch nicht richtig')
  await task.locator('input[value="0"]').check(); await task.getByRole('button', { name: 'Prüfen' }).click()
  await expect(task.locator('.lu-fb')).toContainText('Richtig')
  const gap = a.locator('.lu-lueckentext')
  await gap.locator('.lu-gapin').nth(0).fill('nenner'); await gap.locator('.lu-gapin').nth(1).fill('Zähler')
  await gap.getByRole('button', { name: 'Prüfen' }).click()
  await expect(gap.locator('.lu-fb')).toContainText('Richtig')
  await expect(a.locator('.lu-lehrkraft-hinweis')).toHaveCount(0)
  // Lehrkraft
  await a.click('.seg [data-view=teach]')
  await expect(a.locator('.lu-lehrkraft-hinweis')).toContainText('Pizzastücken')
  await expect(a.locator('.lu-gap').first()).toHaveText('Nenner')
  // YAML
  const y = await (await a.request.get(url + '/export.yaml')).text()
  expect(y).toContain('typ: lueckentext'); expect(y).toContain('fach: Mathematik')
})

test('Lerneinheit: Import aller Blocktypen und öffentlicher Link', async ({ person }) => {
  const p = await person()
  const yaml = fs.readFileSync(new URL('../test/fixtures/einheit-alle-typen.yaml', import.meta.url))
  const r = await p.request.post('/import', { headers: { 'x-filename': 'alle.yaml', 'content-type': 'application/octet-stream', origin: process.env.E2E_BASE }, data: yaml })
  expect(r.status()).toBe(200)
  const { url } = await r.json()
  await p.goto(url)
  for (const v of ['edit', 'learn', 'teach']) { await p.click(`.seg [data-view=${v}]`); await expect(p.locator(v === 'edit' ? '.lu-card-e' : '.lu-b').first()).toBeVisible() }
  await p.click('.seg [data-view=edit]')
  await expect(p.locator('.lu-card-e:not(.lu-kopf)')).toHaveCount(37)
  // Reihenfolge, Zuordnung und Lernkarten in der Fassung für Lernende
  await p.click('.seg [data-view=learn]')
  const ord = p.locator('.lu-reihenfolge')
  for (let k = 0; k < 3; k++) {
    const items = await ord.locator('[data-order] li').evaluateAll(l => l.map(x => +x.dataset.i))
    const i = items.indexOf(k); for (let j = i; j > k; j--) await ord.locator('[data-order] li').nth(j).getByRole('button', { name: 'nach oben' }).click()
  }
  await ord.getByRole('button', { name: 'Prüfen' }).click()
  await expect(ord.locator('.lu-fb')).toContainText('Richtig')
  await p.locator('.lu-card').first().click()
  await expect(p.locator('.lu-card').first()).toHaveClass(/on/)
  // Öffentlicher Link ohne Lehrkraft-Inhalte
  await p.request.post(url + '/public', { form: { confirm: '1', days: '7' }, headers: { origin: process.env.E2E_BASE } })
  await p.goto(url)
  const link = /\/s\/[\w-]{10,}/.exec(await p.content())?.[0]
  expect(link).toBeTruthy()
  const anon = await p.context().browser().newContext({ baseURL: process.env.E2E_BASE })
  const q = await anon.newPage()
  await q.goto(link)
  await expect(q.locator('.lu-doc')).toContainText('Gleicher Nenner')
  await expect(q.locator('.lu-doc')).not.toContainText('Pizzastücken')
  await anon.close()
})
