import fs from 'node:fs'
import { test, expect, createDoc } from './fixtures.mjs'

// Block in der Mitte (nach Typ) und Inspektor rechts
const block = (p, typ) => p.locator(`#luview .lu-x:has(.lu-xtyp:text-matches("${typ}$"))`).first()
const insp = p => p.locator('#luinsp')
const edit = async (p, typ) => { await block(p, typ).locator('.lu-xtyp').click(); await expect(insp(p).locator('.lu-ih h2')).toContainText(typ) }

test('Lerneinheit: in der Einheit bearbeiten, zu zweit, ausprobieren, Lehrkraftfassung, YAML', async ({ person }) => {
  const a = await person(); const b = await person()
  const url = await createDoc(a, 'einheit', 'Brüche vergleichen')
  await a.click('.seg [data-view=learn]')
  await expect(a.locator('#status')).toHaveAttribute('data-s', 'connected')
  await expect(a.locator('#luout a')).toHaveCount(8) // Gerüst ist geladen
  // Ohne Auswahl: Überblick mit Prüfliste
  await expect(insp(a)).toContainText('Prüfliste')
  await insp(a).getByRole('button', { name: 'Fach fehlt' }).click()
  await a.fill('#luinsp [data-iid=kopf][data-path=fach]', 'Mathematik')
  await a.fill('#luinsp [data-iid=kopf][data-path="lernziele.0.text"]', 'Brüche vergleichen')
  await expect(a.locator('#lu-x-kopf .lu-kicker')).toContainText('Mathematik')
  await expect(a.locator('#lu-x-kopf .lu-ziele')).toContainText('Brüche vergleichen')
  await edit(a, 'Einstieg'); await insp(a).locator('textarea').first().fill('3/8 oder 5/8?')
  await expect(block(a, 'Einstieg')).toContainText('3/8 oder 5/8?')
  await edit(a, 'Text'); await insp(a).locator('textarea').first().fill('Bei **gleichem Nenner** zählt der Zähler.')
  await expect(block(a, 'Text').locator('strong')).toHaveText('gleichem Nenner')
  await edit(a, 'Merksatz'); await insp(a).locator('textarea').first().fill('Größerer Zähler, größerer Bruch.')
  await edit(a, 'Einfachauswahl')
  await insp(a).locator('[data-path=auftrag]').fill('Welcher Bruch ist größer?')
  await insp(a).locator('[data-path="optionen.0.text"]').fill('5/8')
  await insp(a).locator('[data-path="optionen.1.text"]').fill('3/8')
  await expect(a.locator('#warns')).toBeHidden()
  await expect(insp(a).locator('.lu-warn')).toHaveCount(0)
  // Block über das Plus einfügen (mit Suche)
  await a.keyboard.press('Escape')
  await a.locator('.lu-end [data-act=add]').click()
  await a.keyboard.type('Lücken'); await a.keyboard.press('Enter')
  await expect(insp(a).locator('.lu-ih h2')).toContainText('Lückentext')
  await insp(a).locator('[data-path=auftrag]').fill('Ergänze.')
  await insp(a).locator('[data-path=text]').fill('Bei gleichem {{Nenner}} vergleicht man die {{Zähler}}.')
  await a.locator('.lu-end [data-act=add]').click()
  await a.locator('.lu-pt', { hasText: 'Hinweis für Lehrkräfte' }).click()
  await insp(a).locator('[data-path=text]').fill('Mit Pizzastücken starten.')
  // Zweite Person sieht alles
  await b.goto(url)
  await expect(b.locator('#lu-x-kopf .lu-kicker')).toContainText('Mathematik')
  await expect(b.locator('#luview .lu-x:not(.lu-xkopf):not(.lu-xsec)')).toHaveCount(6)
  await expect(b.locator('#luview')).toContainText('Mit Pizzastücken starten.')
  // Ausprobieren direkt in der Einheit (Fassung für Lernende)
  const task = a.locator('#luview .lu-einfachauswahl')
  await task.locator('input[value="1"]').check(); await task.getByRole('button', { name: 'Prüfen' }).click()
  await expect(task.locator('.lu-fb')).toContainText('Noch nicht richtig')
  await task.locator('input[value="0"]').check(); await task.getByRole('button', { name: 'Prüfen' }).click()
  await expect(task.locator('.lu-fb')).toContainText('Richtig')
  // Ausprobieren wählt den Block zum Bearbeiten aus
  await expect(insp(a).locator('.lu-ih h2')).toContainText('Einfachauswahl')
  const gap = a.locator('#luview .lu-lueckentext')
  await gap.locator('.lu-gapin').nth(0).fill('nenner'); await gap.locator('.lu-gapin').nth(1).fill('Zähler')
  await gap.getByRole('button', { name: 'Prüfen' }).click()
  await expect(gap.locator('.lu-fb')).toContainText('Richtig')
  // Bearbeiten lässt das Ergebnis der anderen Aufgaben stehen
  await edit(a, 'Merksatz'); await insp(a).locator('textarea').first().fill('Größerer Zähler, größerer Bruch!')
  await expect(gap.locator('.lu-fb')).toContainText('Richtig')
  // Lehrkraft-Hinweis ist in der Fassung für Lernende markiert
  await expect(a.locator('#luview .lu-x.lk')).toHaveCount(1)
  // Lehrkraft
  await a.click('.seg [data-view=teach]')
  await expect(a.locator('.lu-lehrkraft-hinweis')).toContainText('Pizzastücken')
  await expect(a.locator('.lu-gap').first()).toHaveText('Nenner')
  // Verschieben und Löschen über die Leiste am Block
  const merk = block(a, 'Merksatz')
  await merk.hover(); await merk.getByRole('button', { name: 'Block löschen' }).click()
  await merk.getByRole('button', { name: 'Löschen?' }).click()
  await expect(a.locator('#luview .lu-merksatz')).toHaveCount(0)
  await a.click('#undo')
  await expect(a.locator('#luview .lu-merksatz')).toHaveCount(1)
  // Export-Menü
  await a.getByLabel('Weitere Aktionen').click()
  await expect(a.locator('#emenu').getByRole('link', { name: /YAML/ })).toBeVisible()
  await expect(a.locator('#emenu a', { hasText: 'YAML' })).toHaveAttribute('href', /export\.yaml$/)
  await a.keyboard.press('Escape')
  await expect(a.locator('#emenu')).not.toHaveAttribute('open', /.*/)
  // YAML
  const y = await (await a.request.get(url + '/export.yaml')).text()
  expect(y).toContain('typ: lueckentext'); expect(y).toContain('fach: Mathematik')
})

test('Lerneinheit: rechte Spalte in der Breite verstellbar und gemerkt', async ({ person }) => {
  const p = await person({ width: 1400 })
  const url = await createDoc(p, 'einheit', 'Spaltenbreite')
  const w = () => p.locator('#luinsp').evaluate(el => Math.round(el.getBoundingClientRect().width))
  expect(await w()).toBe(380)
  const h = await p.locator('#lusplit').boundingBox()
  await p.mouse.move(h.x + 3, h.y + 200); await p.mouse.down(); await p.mouse.move(h.x - 117, h.y + 200, { steps: 5 }); await p.mouse.up()
  expect(Math.abs(await w() - 500)).toBeLessThanOrEqual(3)
  await p.locator('#lusplit').focus(); await p.keyboard.press('ArrowRight')
  const after = await w(); expect(Math.abs(after - 480)).toBeLessThanOrEqual(3)
  await p.goto(url)
  expect(Math.abs(await w() - after)).toBeLessThanOrEqual(1)
  await p.locator('#lusplit').dblclick()
  expect(await w()).toBe(380)
})

test('Lerneinheit: Blöcke und Abschnitte per Ziehen verschieben', async ({ person }) => {
  const p = await person({ width: 1400 })
  await createDoc(p, 'einheit', 'Ziehen')
  const order = () => p.locator('#luout a').evaluateAll(l => l.map(a => a.textContent.trim()))
  await expect.poll(order).toEqual(['Kopf', '1Einstieg', 'Einstieg', '2Erarbeitung', 'Text', 'Merksatz', '3Übung', 'A1Einfachauswahl'])
  const drag = async (from, to, below) => {
    const a = await from.boundingBox(); const b = await to.boundingBox()
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down()
    await p.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 3 })
    await p.mouse.move(b.x + b.width / 2, below ? b.y + b.height - 3 : b.y + 3, { steps: 8 })
    await p.mouse.up()
  }
  // Merksatz am Griff vor den Text ziehen
  const merk = p.locator('#luview .lu-x:has(.lu-merksatz), #luview .lu-x:has(.lu-xtyp:text-is("Merksatz"))').first()
  await merk.hover()
  await drag(merk.locator('.lu-grip'), p.locator('#luview .lu-x:has(.lu-xtyp:text-is("Text"))'), false)
  await expect.poll(order).toEqual(['Kopf', '1Einstieg', 'Einstieg', '2Erarbeitung', 'Merksatz', 'Text', '3Übung', 'A1Einfachauswahl'])
  await expect(p.locator('#luinsp .lu-ih h2')).toContainText('Merksatz')
  await p.click('#undo')
  await expect.poll(order).toEqual(['Kopf', '1Einstieg', 'Einstieg', '2Erarbeitung', 'Text', 'Merksatz', '3Übung', 'A1Einfachauswahl'])
  await p.click('#redo')
  await expect.poll(order).toEqual(['Kopf', '1Einstieg', 'Einstieg', '2Erarbeitung', 'Merksatz', 'Text', '3Übung', 'A1Einfachauswahl'])
  // Abschnitt „Übung“ in der Gliederung ganz nach oben ziehen (mit seinem Block)
  await drag(p.locator('#luout a', { hasText: 'Übung' }), p.locator('#luout a', { hasText: 'Einstieg' }).first(), false)
  await expect.poll(order).toEqual(['Kopf', '1Übung', 'A1Einfachauswahl', '2Einstieg', 'Einstieg', '3Erarbeitung', 'Merksatz', 'Text'])
  // Rückgängig stellt die Reihenfolge wieder her
  await p.click('#undo')
  await expect.poll(order).toEqual(['Kopf', '1Einstieg', 'Einstieg', '2Erarbeitung', 'Merksatz', 'Text', '3Übung', 'A1Einfachauswahl'])
})

test('Lerneinheit: Import aller Blocktypen und öffentlicher Link', async ({ person }) => {
  const p = await person()
  const yaml = fs.readFileSync(new URL('../test/fixtures/einheit-alle-typen.yaml', import.meta.url))
  const r = await p.request.post('/import', { headers: { 'x-filename': 'alle.yaml', 'content-type': 'application/octet-stream', origin: process.env.E2E_BASE }, data: yaml })
  expect(r.status()).toBe(200)
  const { url } = await r.json()
  await p.goto(url)
  for (const v of ['learn', 'teach']) { await p.click(`.seg [data-view=${v}]`); await expect(p.locator('.lu-b').first()).toBeVisible() }
  await expect(p.locator('#luview .lu-x:not(.lu-xkopf):not(.lu-xsec)')).toHaveCount(37)
  // Jeder Block lässt sich im Inspektor öffnen
  await p.locator('#luview .lu-x:has(.lu-roboter) .lu-xtyp').click()
  await expect(p.locator('#luinsp textarea[data-t=raw]')).toBeVisible()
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

test('Lerneinheit: Rückgängig nach dem Löschen holt den Block mit der letzten Änderung zurück', async ({ person }) => {
  const p = await person({ width: 1400 })
  await createDoc(p, 'einheit', 'Rückgängig')
  const merk = block(p, 'Merksatz')
  await edit(p, 'Merksatz')
  // Tippen und Löschen ohne Pause: trotzdem zwei Schritte
  await insp(p).locator('textarea').first().fill('Frisch getippt')
  await merk.getByRole('button', { name: 'Block löschen' }).evaluate(b => { b.click(); b.click() })
  await expect(p.locator('#luview .lu-merksatz')).toHaveCount(0)
  await p.click('#undo')
  await expect(p.locator('#luview .lu-merksatz')).toContainText('Frisch getippt')
})
