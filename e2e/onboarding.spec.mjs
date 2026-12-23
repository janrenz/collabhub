// Einstieg mit Assistent: Agent wählen, Anleitung, Live-Test mit echtem MCP-Aufruf, Rundgang, fertig
import AxeBuilder from '@axe-core/playwright'
import { test, expect, BASE } from './fixtures.mjs'
import { mcpClient } from '../test/helpers.mjs'

const audit = async (page) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return r.violations.map(v => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target?.join(' ')} – ${v.help}`)
}
// Agenten-Schlüssel in der Sitzung der Person erzeugen (wie über die Seite Agenten)
const agentKey = async (page, name) => {
  const html = await (await page.request.post('/keys', { form: { name }, headers: { origin: BASE() } })).text()
  return /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(html)[1]
}

test('Einstieg: Agent wählen, verbinden, Probelauf, Arten, fertig', async ({ person }) => {
  const p = await person({ onboarding: 'zeigen' })
  await p.goto('/los')
  await expect(p.getByRole('heading', { name: 'Welchen Agenten nutzt du?' })).toBeVisible()
  expect(await audit(p)).toEqual([])

  await p.getByRole('link', { name: /ChatGPT/ }).click()
  await expect(p.getByRole('heading', { name: 'ChatGPT verbinden' })).toBeVisible()
  await expect(p.locator('#anleitung-chatgpt')).toContainText('/mcp')
  expect(await audit(p)).toEqual([])

  await p.getByRole('link', { name: 'Verbunden, jetzt testen' }).click()
  await expect(p.locator('#los-status')).toContainText('Warte auf deinen Agenten')
  expect(await audit(p)).toEqual([])
  // Der Agent arbeitet: echter MCP-Aufruf mit einem Schlüssel dieser Person
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, 'Testagent'))
  const c = await mcp('create', { kind: 'text', title: 'Hallo CollabHub', markdown: 'Ich bin dein Testagent.' })
  expect(c.isError, c.text).toBe(false)
  await expect(p.locator('#los-status')).toContainText('Geschafft! Testagent', { timeout: 10_000 })
  await expect(p.getByRole('link', { name: '„Hallo CollabHub“ öffnen' })).toHaveAttribute('href', `/d/${c.json.id}`)

  await p.getByRole('link', { name: 'Weiter', exact: true }).click()
  await expect(p.getByRole('heading', { name: 'Arten von Artefakten' })).toBeVisible()
  await expect(p.locator('.los-kind')).toHaveCount(7)
  await expect(p.locator('.los-kind[data-kind=einheit]')).toContainText('Lerneinheit')
  expect(await audit(p)).toEqual([])

  await p.getByRole('button', { name: 'Fertig, los geht’s' }).click()
  await expect(p).toHaveURL(BASE() + '/')
  // danach kein Willkommen mehr, der Einstieg bleibt über den Namen oben erreichbar
  await p.goto('/')
  await expect(p.locator('#willkommen')).toHaveCount(0)
  await expect(p).toHaveURL(BASE() + '/')
  await p.getByRole('button', { name: /Einstellungen, angemeldet als/ }).click()
  await p.getByRole('link', { name: 'Einstieg mit Assistent' }).click()
  await expect(p).toHaveURL(/\/los$/)
})

test('Einstieg überspringen und auf schmalem Bildschirm', async ({ person }) => {
  const p = await person({ onboarding: 'zeigen', width: 390 })
  await p.goto('/los')
  await p.getByRole('link', { name: /Sonstige/ }).click()
  for (const id of ['andere', 'nod', 'buzz', 'cli']) await expect(p.locator(`#anleitung-${id}`)).toBeVisible()
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await p.getByRole('button', { name: 'Überspringen' }).click()
  await expect(p).toHaveURL(BASE() + '/')
})

const wk = p => p.locator('#willkommen')
test('Willkommen: drei Schritte, gleiche Höhe, genau einmal, in der Hilfe wieder da', async ({ person }) => {
  const p = await person({ onboarding: 'zeigen' })
  await expect(p).toHaveURL(BASE() + '/'); await expect(p.locator('#wasneu')).toHaveCount(0)
  await expect(p.getByRole('dialog', { name: 'Willkommen bei CollabHub' })).toBeVisible()
  await expect(wk(p).getByRole('heading')).toBeFocused(); expect(await audit(p)).toEqual([])
  await expect(wk(p).getByRole('link', { name: 'Kurz erklärt in der Hilfe' })).toHaveAttribute('href', '/hilfe')
  const h = async () => Math.round((await wk(p).boundingBox()).height); const hoch = await h()
  await wk(p).getByRole('button', { name: 'Weiter' }).click()
  await expect(wk(p).getByRole('heading', { name: 'Projekte halten alles zusammen' })).toBeFocused(); expect(await h()).toBe(hoch); expect(await audit(p)).toEqual([])
  expect((await p.request.get(await wk(p).getByRole('link', { name: 'Kurz erklärt in der Hilfe' }).getAttribute('href'))).status()).toBe(200)
  await wk(p).getByRole('button', { name: 'Weiter' }).click(); await wk(p).getByRole('button', { name: 'Zurück' }).click(); await wk(p).getByRole('button', { name: 'Weiter' }).click()
  await expect(wk(p).getByRole('heading', { name: 'Dein KI-Agent kann mitarbeiten' })).toBeFocused(); expect(await h()).toBe(hoch); expect(await audit(p)).toEqual([])
  const da = p.waitForResponse(r => r.url().endsWith('/willkommen/gesehen'))
  await wk(p).getByRole('button', { name: 'Los geht’s' }).click(); expect((await da).status()).toBe(204); await expect(wk(p)).toBeHidden()
  await p.goto('/'); await expect(wk(p)).toHaveCount(0); await expect(p.locator('#wasneu')).toHaveCount(0)
  await p.goto('/hilfe'); await p.getByRole('link', { name: 'Kurze Einführung ansehen' }).click()
  await expect(wk(p)).toBeVisible(); await expect(p).toHaveURL(BASE() + '/')
  await p.keyboard.press('Escape'); await expect(wk(p)).toBeHidden(); await p.reload(); await expect(wk(p)).toHaveCount(0)
})

test('Willkommen am Handy: unten am Rand, „Agent jetzt verbinden“ gilt als gesehen', async ({ person }) => {
  const p = await person({ onboarding: 'zeigen', width: 375 })
  const b = await wk(p).boundingBox(); expect([b.x, b.width]).toEqual([0, 375]); expect(Math.round(b.y + b.height)).toBe(860)
  for (let i = 0; i < 2; i++) await wk(p).getByRole('button', { name: 'Weiter' }).click()
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); expect(await audit(p)).toEqual([])
  const da = p.waitForResponse(r => r.url().endsWith('/willkommen/gesehen')).catch(() => {}) // die Seite wechselt währenddessen
  await wk(p).getByRole('link', { name: 'Agent jetzt verbinden' }).click(); await p.waitForURL(/\/los$/); await Promise.race([da, p.waitForTimeout(500)])
  await p.goto('/'); await expect(wk(p)).toHaveCount(0)
})
