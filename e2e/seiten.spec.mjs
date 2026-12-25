// Übrige Ansichten aus design/redesign-v2: Versionen, Projekte, Skills im Projekt, Konto-Menü, Kacheln
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createProject, createDoc, BASE } from './fixtures.mjs'
import { session, mcpClient } from '../test/helpers.mjs'

const audit = async p => (await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)
const bereit = p => expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
const passt = async p => expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
// Ein Agent legt an: Der Anfangsstand steht dann gleich als erste Version da
const anlegen = async (p, a) => { const mcp = mcpClient({ base: BASE() }, await (await session({ base: BASE() })).agentKey('Seiten-Test')); const id = (await mcp('create', a)).json.id; await p.goto(`/d/${id}`); return id }
// Text im Editor ohne Namensschilder anderer (der Agent steht noch im Dokument)
const klartext = p => p.locator('.cm-content').evaluate(e => { const k = e.cloneNode(true); k.querySelectorAll('[class*="cm-ySelection"]').forEach(x => { if (x.className.includes('Caret')) x.remove() }); return k.textContent.replace(/[\u2060\u200b]/g, '') })
const versionen = async (p, id) => (await p.request.get(`/d/${id}/versions`)).json()

for (const width of [1280, 390]) {
  test(`Versionen: alte Fassung ansehen und wiederherstellen bei ${width} px`, async ({ person }) => {
    const p = await person({ width })
    const id = await anlegen(p, { kind: 'text', title: `Versionen ${width}`, markdown: 'Erste Fassung' })
    await bereit(p)
    await p.locator('.cm-content').click()
    await p.keyboard.press('End')
    await p.keyboard.type(' und mehr')
    await expect.poll(() => klartext(p)).toBe('Erste Fassung und mehr')
    await expect(p.locator('#status')).toHaveText('Gespeichert')
    await p.getByLabel('Weitere Aktionen').click()
    await p.locator('#emenu').getByRole('button', { name: 'Versionen' }).click()
    const liste = p.locator('#vlist')
    await expect(liste.getByRole('heading', { name: 'Heute' })).toBeVisible()
    await expect(liste.locator('[aria-pressed="true"]')).toContainText('Aktuell')
    expect(await audit(p)).toEqual([])
    await liste.locator('[data-v="1"]').click()
    const f = p.locator('#fassung')
    await expect(f).toContainText('Fassung von heute')
    const inhalt = p.frameLocator('#fassung iframe').locator('.pub-md')
    await expect(inhalt).toHaveText('Erste Fassung')
    await passt(p)
    expect(await audit(p)).toEqual([])
    // Tippen ändert nichts, Escape führt zurück
    await p.evaluate(() => document.activeElement?.blur())
    await p.keyboard.type('x')
    await p.keyboard.press('Escape')
    await expect(f).toBeHidden()
    await expect.poll(() => klartext(p)).toBe('Erste Fassung und mehr')
    if (width < 760) { await p.getByLabel('Weitere Aktionen').click(); await p.locator('#emenu').getByRole('button', { name: 'Versionen' }).click() }
    await liste.locator('[data-v="1"]').click()
    await f.getByRole('button', { name: 'Wiederherstellen' }).click()
    await expect(p.locator('#vmeldung')).toContainText('wiederhergestellt')
    await expect.poll(() => klartext(p)).toBe('Erste Fassung')
    // Der Stand davor ist gesichert
    expect((await versionen(p, id)).some(v => v.text === 'Erste Fassung und mehr')).toBe(true)
  })
}

test('Versionen: Fassung nur mit Zugriff, Tabelle als Tabelle', async ({ person }) => {
  const p = await person()
  const id = await anlegen(p, { kind: 'sheet', title: 'Fassung Tabelle', cells: { A1: 'Alt' } })
  const v = (await versionen(p, id)).at(-1).v
  await p.goto(`/d/${id}/fassung/${v}`)
  await expect(p.locator('.pub-grid td').first()).toHaveText('Alt')
  expect((await p.request.get(`/d/${id}/fassung/9999`)).status()).toBe(404)
  const fremd = await person({ onboarding: 'zeigen' })
  expect((await fremd.request.get(`/d/${id}/fassung/${v}`)).status()).not.toBe(200)
})

test('Versionen: Präsentation zeigt die Folien, Wiederherstellen bringt Vorlage und Folien zurück', async ({ person }) => {
  const p = await person()
  const id = await anlegen(p, { kind: 'presenton', title: 'Fassung Präsentation' })
  const alt = (await versionen(p, id)).at(-1)
  await p.goto(`/d/${id}?panel=versions`)
  await bereit(p)
  const mcp = mcpClient({ base: BASE() }, await (await session({ base: BASE() })).agentKey('Seiten-Test 2'))
  const r = await mcp('presenton_template', { id, vorlage: 'modern' }); expect(r.isError, r.text).toBeFalsy()
  await p.reload()
  await bereit(p)
  await p.locator(`#vlist [data-v="${alt.v}"]`).click()
  const f = p.locator('#fassung')
  await expect(p.frameLocator('#fassung iframe').locator('.pub-folie img').first()).toBeVisible({ timeout: 60_000 })
  await expect(f).not.toContainText('Hier siehst du nur den Text')
  await f.getByRole('button', { name: 'Wiederherstellen' }).click()
  await expect(p.locator('#vmeldung')).toContainText('wiederhergestellt')
  // Die Liste kommt neueste zuerst: wiederhergestellt, davor der gesicherte Stand mit der neuen Vorlage
  const [neu, davor] = await versionen(p, id)
  expect(neu.text).toBe(alt.text)
  expect(JSON.parse(davor.text).template).toBe('modern')
})

test('Projekte: Favorit ordnet nach oben, Skills leer, schmal ohne Überlauf', async ({ person }, info) => {
  const p = await person()
  const n = `Sternprojekt ${info.project.name} ${Date.now()}`
  await createProject(p, n, 'Kurz beschrieben')
  await p.getByRole('link', { name: /^Skills \d/ }).click()
  await expect(p.getByRole('heading', { name: 'Noch keine Skills in diesem Projekt' })).toBeVisible()
  expect(await audit(p)).toEqual([])
  await p.goto('/projekte')
  await p.locator('main').getByRole('button', { name: `Favorit: ${n}` }).press('Enter') // Tastatur: Safari gibt angeklickten Knöpfen keinen Fokus
  await expect(p.locator('section', { has: p.getByRole('heading', { name: 'Favoriten' }) }).locator('.ptile', { hasText: n })).toContainText('0 Assets')
  await expect(p.locator('main').getByRole('button', { name: `Favorit: ${n}` })).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('main').getByRole('button', { name: `Favorit: ${n}` })).toBeFocused()
  expect(await audit(p)).toEqual([])
  await p.setViewportSize({ width: 390, height: 844 })
  await passt(p)
  await p.locator('.ptile', { hasText: n }).getByRole('link', { name: n }).click()
  await expect(p.getByRole('heading', { level: 1, name: n })).toBeVisible()
})

for (const width of [1280, 390]) {
  test(`Konto-Menü und Kacheln bei ${width} px`, async ({ person }) => {
    const p = await person({ width })
    await createDoc(p, 'text', 'Ein ziemlich langer Titel, der in der Kachel nur eine Zeile bekommen soll')
    await p.goto('/assets?ansicht=kacheln')
    const t = p.locator('.akachel .tile-title').first()
    expect(await t.evaluate(e => e.getBoundingClientRect().height)).toBeLessThan(32)
    await passt(p)
    expect(await audit(p)).toEqual([])
    await p.locator('[popovertarget=konto]:visible').last().click()
    const k = p.locator('#konto')
    for (const name of ['Protokoll', 'Papierkorb', 'Personen verwalten', 'Sicherheit und Löschung', 'Fehler oder Idee melden']) await expect(k.getByRole('link', { name })).toBeVisible()
    await expect(k.getByRole('button', { name: 'Abmelden' })).toBeVisible()
    await expect(p.locator('footer.foot')).toHaveCount(0)
    if (width < 760) {
      const dicke = async sel => Number(await p.locator(sel).evaluate(e => getComputedStyle(e).fontWeight))
      expect(await dicke('.bnav [popovertarget=konto]')).toBe(600)
      expect(await dicke('.bnav [aria-current=page]')).toBe(400)
      await expect(p.locator('.bnav [aria-current=page]')).toHaveText('Assets')
    }
    expect(await audit(p)).toEqual([])
  })
}
