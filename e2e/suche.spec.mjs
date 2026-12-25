// Schnellsuche: Dialog, Tippen, Tastatur, Fehler, Editoren, Handy, Barrierefreiheit
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc, createProject, willkommenWeg } from './fixtures.mjs'

const TASTE = 'ControlOrMeta+k'
// Im Rahmen klappt die Titelleiste auf, am Handy und in den Editoren öffnet sich der Dialog
const dlg = p => p.locator('#schnellsuche[open], .tb-suche.offen > .tb-innen')
const feld = p => dlg(p).getByRole('combobox')
const axe = async p => (await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id} ${v.nodes[0]?.target}`)

test('Schnellsuche: tippen, markieren, mit Tasten öffnen; leer zeigt Zuletzt geöffnet', async ({ person }, info) => {
  // Eigene Person: Die anderen Tests öffnen gleichzeitig Dinge im Konto der Admin-Person
  const p = await person({ onboarding: 'zeigen' }); await willkommenWeg(p)
  const W = `Kranich${info.project.name}${Date.now()}`
  await createProject(p, `Woche ${W}`)
  const url = await createDoc(p, 'text', `${W} zählen`)
  await p.goto('/')
  await p.getByRole('search').getByRole('combobox').click()
  await expect(feld(p)).toBeFocused()
  await expect(dlg(p).getByRole('group', { name: 'Zuletzt geöffnet' }).getByRole('option').first()).toContainText(W)
  expect(await axe(p)).toEqual([])
  await p.keyboard.type(`zahlen ${W.toLowerCase()}`)
  await expect(dlg(p).getByRole('status')).toHaveText('1 Treffer')
  const o = dlg(p).getByRole('option').first()
  await expect(o).toHaveAttribute('aria-selected', 'true')
  await expect(o.locator('mark')).toHaveText([W, 'zählen'])
  await feld(p).fill(W)
  await expect(dlg(p).getByRole('status')).toHaveText('2 Treffer')
  await expect(dlg(p).getByRole('group', { name: 'Projekte' }).getByRole('option')).toHaveCount(1)
  expect(await axe(p)).toEqual([])
  await p.keyboard.press('ArrowDown')
  const gewaehlt = dlg(p).locator('[aria-selected=true]')
  await expect(gewaehlt).toContainText('zählen')
  expect(await feld(p).getAttribute('aria-activedescendant')).toBe(await gewaehlt.getAttribute('id'))
  await p.keyboard.press('Enter'); await p.waitForURL(url)
  // Im offenen Asset steht es selbst nicht unter „Zuletzt geöffnet“
  await p.keyboard.press(TASTE); await expect(dlg(p).getByRole('option', { name: /Neues Asset/ })).toBeVisible()
  await expect(dlg(p).getByRole('option').filter({ hasText: `${W} zählen` })).toHaveCount(0)
  await p.keyboard.press('Escape'); await expect(dlg(p)).toBeHidden()
  // Schneller als die Antwort: Enter öffnet trotzdem den Treffer
  await p.goto('/'); await p.keyboard.press(TASTE); await feld(p).fill(`${W} zählen`); await p.keyboard.press('Enter'); await p.waitForURL(url)

  // Leeren blendet aus, Esc schließt und gibt den Fokus zurück
  await p.goto('/'); await p.keyboard.press('/'); await expect(feld(p)).toBeFocused()
  await dlg(p).getByRole('button', { name: 'Leeren' }).click()
  await expect(dlg(p).getByRole('group', { name: 'Zuletzt geöffnet' })).toHaveCount(0)
  await expect(dlg(p).getByRole('button', { name: 'Leeren' })).toBeHidden()
  await p.keyboard.press('Escape'); await expect(dlg(p)).toBeHidden()
  await p.keyboard.press(TASTE); await expect(dlg(p)).toBeVisible()
  await dlg(p).getByRole('option', { name: /Neues Asset/ }).click()
  await expect(p.getByRole('dialog', { name: 'Neu anlegen' })).toBeVisible()
})

test('Schnellsuche: Filter, nichts gefunden, neuer Text, alle Treffer', async ({ person }, info) => {
  const p = await person(); const W = `Uferschwalbe${info.project.name}${Date.now()}`
  for (let i = 1; i <= 6; i++) await createDoc(p, 'text', `${W} ${i}`)
  await p.goto('/'); await p.keyboard.press(TASTE); await feld(p).fill(W)
  await expect(dlg(p).getByRole('status')).toHaveText('6 Treffer')
  await expect(dlg(p).getByRole('group', { name: 'Assets' }).getByRole('option')).toHaveCount(5)
  await dlg(p).getByRole('button', { name: /^Assets/ }).click()
  await expect(feld(p)).toBeFocused()
  await expect(dlg(p).getByRole('group', { name: 'Assets' }).getByRole('option')).toHaveCount(6)
  await dlg(p).getByRole('button', { name: /^Alle/ }).click()
  await dlg(p).getByRole('option', { name: /Alle Treffer/ }).click()
  await p.waitForURL(/\/suche\?q=Uferschwalbe/); await expect(p.locator('main')).toContainText('6 Treffer für')
  // Auf der Suchseite springt das Kürzel ins Feld
  await p.keyboard.press(TASTE); await expect(p.getByRole('banner').getByRole('searchbox')).toBeFocused()
  await expect(p.getByRole('banner').getByRole('searchbox')).toHaveValue(W); await expect(dlg(p)).toHaveCount(0)
  await p.getByRole('banner').getByRole('button', { name: 'Eingabe löschen' }).click()
  await expect(p.getByRole('banner').getByRole('searchbox')).toHaveValue(''); await expect(p.getByRole('banner').getByRole('searchbox')).toBeFocused()
  await expect(p.getByRole('banner').getByRole('button', { name: 'Eingabe löschen' })).toBeHidden(); await expect(p.locator('#treffer')).toContainText('mindestens zwei Zeichen')
  await p.goto('/'); await p.keyboard.press(TASTE); await feld(p).fill(`${W} xyz`)
  await expect(dlg(p)).toContainText('Nichts zu')
  const mitte = async l => { const b = await l.boundingBox(); return b.x + b.width / 2 }
  expect(Math.abs(await mitte(dlg(p).locator('.qs-nichts .ic')) - await mitte(dlg(p).locator('.qs-nichts')))).toBeLessThan(2)
  expect(await axe(p)).toEqual([])
  await dlg(p).getByRole('option', { name: /Neuer Text/ }).click()
  await p.waitForURL(/\/d\//); await expect(p).toHaveTitle(new RegExp(`${W} xyz`))
})

test('Schnellsuche: Titel sofort, Inhalte später, Fehler mit „Erneut versuchen“, alte Antworten verfallen', async ({ person }, info) => {
  const p = await person({ serviceWorkers: 'block' }); const W = `Rohrdommel${info.project.name}${Date.now()}`
  await createDoc(p, 'text', W); await p.goto('/')
  let kaputt = true; let frei; const halt = new Promise(resolve => { frei = resolve })
  await p.route(/api\/schnell\?.*inhalt=1/, async r => { if (kaputt) { await halt; return r.abort() } return r.continue() })
  await p.route(/api\/schnell\?q=langsam$/, async r => { await new Promise(resolve => setTimeout(resolve, 900)); return r.continue().catch(() => {}) })
  await p.keyboard.press(TASTE); await feld(p).fill(W)
  await expect(dlg(p).getByRole('option').first()).toContainText(W)
  await expect(dlg(p).getByRole('status')).toHaveText('Inhalte werden durchsucht …')
  frei(); await expect(dlg(p)).toContainText('Inhalte konnten nicht durchsucht werden')
  await expect(dlg(p).getByRole('option').first()).toContainText(W); expect(await axe(p)).toEqual([])
  kaputt = false; await dlg(p).getByRole('button', { name: 'Erneut versuchen' }).click()
  await expect(dlg(p).getByRole('status')).toHaveText('1 Treffer')
  await feld(p).fill('langsam'); await p.waitForTimeout(250); await feld(p).fill(W)
  await expect(dlg(p).getByRole('status')).toHaveText('1 Treffer'); await p.waitForTimeout(900)
  await expect(dlg(p).getByRole('option').first()).toContainText(W)
})

test('⌘K in Editoren: Text ohne Markierung sucht, mit Markierung setzt es einen Link; Tabelle und Whiteboard', async ({ person }) => {
  const p = await person()
  await createDoc(p, 'text', `Kürzel ${Date.now()}`)
  const cm = p.locator('.cm-content').first(); await cm.click(); await p.keyboard.type('Hallo Welt')
  await p.keyboard.press(TASTE); await expect(feld(p)).toBeFocused(); await p.keyboard.type('zz')
  await p.keyboard.press('Escape'); await expect(dlg(p)).toBeHidden(); await expect(cm).toBeFocused(); await expect(cm).not.toContainText('zz')
  await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press(TASTE); await p.waitForTimeout(300)
  await expect(p.locator('#schnellsuche[open]')).toHaveCount(0)
  for (const kind of ['sheet', 'board']) {
    await createDoc(p, kind, `Kürzel ${kind}`); await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
    if (kind === 'board') await expect(p.locator('.board-host .excalidraw')).toBeVisible({ timeout: 20_000 })
    await p.keyboard.press(TASTE); await expect(feld(p), kind).toBeFocused(); await p.keyboard.press('Escape')
  }
  // Lupe in der Editor-Leiste, am Handy steht „Suchen“ im Menü
  await p.locator('.ekopf').getByRole('button', { name: 'Suchen' }).click(); await expect(feld(p)).toBeFocused()
  await p.keyboard.press('Escape'); await expect(p.locator('.ekopf .ek-suche')).toBeFocused()
  await p.setViewportSize({ width: 390, height: 800 }); await expect(p.locator('.ekopf .ek-suche')).toBeHidden()
  await p.locator('#emenu > summary').click(); await p.locator('#emenu [data-suchen]').click(); await expect(feld(p)).toBeFocused()
})

test('Schnellsuche am Handy: ganzer Bildschirm, große Ziele, zurück', async ({ person }) => {
  const p = await person({ width: 375 }); await createDoc(p, 'text', 'Handysuche'); await p.goto('/')
  await p.locator('.mtop [data-suchen]').click(); await expect(feld(p)).toBeFocused()
  const box = await dlg(p).boundingBox(); expect([box.x, box.y, box.width]).toEqual([0, 0, 375]); expect(box.height).toBeGreaterThan(850)
  for (const h of await dlg(p).locator('.qs-filter button, .qs-zeile, .ibtn:visible').evaluateAll(l => l.map(e => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44)
  expect(await axe(p)).toEqual([])
  await dlg(p).getByRole('button', { name: 'Suche schließen' }).click(); await expect(dlg(p)).toBeHidden()
})

test('Titelleiste: klappt am Feld auf, Esc, Tab und Klick daneben schließen, Enter ohne Liste führt auf die Suchseite', async ({ person }, info) => {
  const p = await person(); const W = `Neuntöter${info.project.name}${Date.now()}`
  const url = await createDoc(p, 'text', W); await p.goto('/')
  const f = p.getByRole('search').getByRole('combobox'); const vorher = await f.boundingBox()
  // Nur Fokus klappt nichts auf, Pfeil nach unten schon; das Feld bleibt, wo es ist
  await f.focus(); await expect(dlg(p)).toHaveCount(0); await expect(f).toHaveAttribute('aria-expanded', 'false')
  await p.keyboard.press('ArrowDown'); await expect(dlg(p)).toBeVisible(); await expect(f).toHaveAttribute('aria-expanded', 'true')
  const jetzt = await f.boundingBox(); expect([Math.round(jetzt.x), Math.round(jetzt.y)]).toEqual([Math.round(vorher.x), Math.round(vorher.y)])
  await expect(p.locator('dialog[open]')).toHaveCount(0)
  await p.keyboard.type(W); await expect(dlg(p).getByRole('option').first()).toContainText(W)
  // Esc schließt und lässt das Wort stehen, ein zweites Esc leert
  await p.keyboard.press('Escape'); await expect(dlg(p)).toHaveCount(0); await expect(f).toBeFocused(); await expect(f).toHaveValue(W)
  await p.keyboard.press('Enter'); await p.waitForURL(/\/suche\?q=Neunt/); await expect(p.locator('main')).toContainText(W)
  await p.goto('/'); await f.click(); await p.keyboard.type(W); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await expect(f).toHaveValue('')
  await p.keyboard.press(TASTE); await expect(dlg(p)).toBeVisible()
  await p.mouse.click(1100, 700); await expect(dlg(p)).toHaveCount(0)
  // Mit Tab nur durch bedienbare Dinge: Der Rollbereich ist kein Halt (Chromium nähme ihn sonst mit)
  await f.click(); await expect(dlg(p).getByRole('option').first()).toBeVisible()
  if (info.project.name === 'chromium') { for (let i = 0; i < 6; i++) await p.keyboard.press('Tab'); expect(await p.evaluate(() => document.activeElement.className)).not.toContain('qs-rumpf'); await p.keyboard.press('Tab'); await expect(dlg(p)).toHaveCount(0) }
  await f.click(); await expect(dlg(p)).toBeVisible(); await p.locator('.tb-ich').focus(); await expect(dlg(p)).toHaveCount(0)
  // Erst wenn die Liste zum Wort gehört: Vorher stehen dort noch die zuletzt geöffneten Assets
  await f.click(); await p.keyboard.type(W); await dlg(p).getByRole('option').filter({ hasText: W }).first().click(); await p.waitForURL(url)
})

test('Schnellsuche: Klick zählt auch, wenn beim Drücken gerade Treffer nachladen', async ({ person }, info) => {
  const p = await person({ serviceWorkers: 'block' }); const W = `Wiedehopf${info.project.name}${Date.now()}`
  const url = await createDoc(p, 'text', W); await p.goto('/')
  let weiter; const warte = new Promise(resolve => { weiter = resolve })
  await p.route(/\/api\/schnell\?.*inhalt=1/, async r => { await warte; await r.continue() })
  await p.getByRole('search').getByRole('combobox').click(); await p.keyboard.type(W)
  const o = dlg(p).getByRole('option').filter({ hasText: W }); await expect(o).toBeVisible()
  await o.hover(); await p.mouse.down()
  const da = p.waitForResponse(/inhalt=1/); weiter(); await (await da).finished(); await p.waitForTimeout(300)
  await p.mouse.up(); await p.waitForURL(url)
})

for (const width of [800, 1280, 1700]) {
  test(`Titelleiste bei ${width} px: beginnt an der Inhaltskante, bleibt beim Rollen, nichts ragt heraus`, async ({ person }) => {
    const p = await person({ width }); await p.goto('/hilfe'); await p.goto('/assets')
    const links = async l => (await p.locator(l).first().boundingBox()).x
    expect(Math.abs(await links('.tb-suche') - await links('main h1'))).toBeLessThanOrEqual(1)
    await p.getByRole('search').getByRole('combobox').click(); await expect(dlg(p).getByRole('option').first()).toBeVisible()
    expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    expect(await axe(p)).toEqual([])
    await p.goto('/hilfe'); await p.evaluate(() => window.scrollTo(0, 900)); expect((await p.locator('.tleiste').boundingBox()).y).toBe(0)
    await p.locator('.tb-ich').click(); await expect(p.locator('#konto').getByRole('link', { name: 'Einstieg mit Assistent' })).toBeVisible()
    const k = await p.locator('#konto').boundingBox(); expect(k.x + k.width).toBeLessThanOrEqual(width); expect(k.y).toBeGreaterThan(44)
  })
}
