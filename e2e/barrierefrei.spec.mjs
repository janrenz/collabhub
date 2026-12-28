// Barrierefreiheit (axe, WCAG 2.1 A/AA) und Darstellung auf schmalen Bildschirmen
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc } from './fixtures.mjs'

const audit = async (page) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return r.violations.map(v => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target?.join(' ')} – ${v.help}`)
}

const PAGES = [['Start', '/'], ['Projekte', '/projekte'], ['Assets', '/assets'], ['Agenten', '/agenten'], ['Protokoll', '/protokoll'], ['Neu', '/neu'], ['Hilfe', '/hilfe'], ['Hilfe zu Tabellen', '/hilfe/tabelle'], ['Hilfe zu Buzz', '/hilfe/buzz'], ['Einrichten', '/einrichten'], ['Sicherheit', '/sicherheit'], ['Personen', '/personen'], ['Papierkorb', '/papierkorb'], ['Skills', '/skills'], ['Suche', '/suche?q=a'], ['Kacheln', '/assets?ansicht=kacheln']]
for (const [name, path] of PAGES) {
  test(`axe: ${name}`, async ({ person }) => {
    const p = await person()
    await p.goto(path)
    expect(await audit(p)).toEqual([])
  })
}

for (const [kind, name] of [['text', 'Text'], ['sheet', 'Tabelle'], ['slides', 'Folien'], ['db', 'Datenbank'], ['einheit', 'Lerneinheit'], ['board', 'Whiteboard'], ['tafel', 'Whiteboard neu'], ['transkript', 'Transkript'], ['skill', 'Skill']]) {
  test(`axe: Editor ${name}`, async ({ person }) => {
    const p = await person()
    await createDoc(p, kind, `A11y ${name}`)
    await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
    await p.waitForTimeout(300)
    expect(await audit(p)).toEqual([])
  })
}

for (const [kind, name] of [['text', 'Text'], ['sheet', 'Tabelle'], ['db', 'Datenbank'], ['einheit', 'Lerneinheit'], ['board', 'Whiteboard'], ['tafel', 'Whiteboard neu'], ['transkript', 'Transkript'], ['skill', 'Skill']]) {
  test(`mobil 390 px: ${name} ohne seitliches Scrollen der Seite`, async ({ person }) => {
    const p = await person({ width: 390 })
    await createDoc(p, kind, `Mobil ${name}`)
    await p.waitForTimeout(300)
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(over).toBeLessThanOrEqual(1)
  })
}

test('axe: Tabelle mit offener Auswahlliste und offenem Auswahl-Fenster', async ({ person }) => {
  const p = await person({ width: 390 })
  await createDoc(p, 'sheet', 'A11y Auswahl')
  await p.locator('td[data-k="B2"]').click()
  await p.locator('#insmenu > summary').click()
  await p.getByRole('button', { name: /^Auswahl/ }).click()
  const form = p.getByRole('dialog', { name: /^Auswahl in Spalte B/ })
  await form.getByLabel('Wert 1', { exact: true }).fill('Offen')
  expect(await audit(p)).toEqual([])
  // Nichts ragt aus dem Fenster
  const out = await form.evaluate(f => { const b = f.getBoundingClientRect(); return [...f.querySelectorAll('button, input, select')].filter(x => { const r = x.getBoundingClientRect(); return r.right > b.right || r.left < b.left }).map(x => x.textContent || x.className) })
  expect(out).toEqual([])
  await form.getByRole('button', { name: 'Speichern' }).click()
  await p.keyboard.press('Space')
  await expect(p.getByRole('option', { name: 'Offen' })).toBeVisible()
  expect(await audit(p)).toEqual([])
})
