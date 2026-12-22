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
  await expect(p).toHaveURL(/\/los$/)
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
  await expect(p.getByRole('heading', { name: 'Sechs Arten von Artefakten' })).toBeVisible()
  await expect(p.locator('.los-kind')).toHaveCount(7)
  await expect(p.locator('.los-kind[data-kind=einheit]')).toContainText('Lerneinheit')
  expect(await audit(p)).toEqual([])

  await p.getByRole('button', { name: 'Fertig, los geht’s' }).click()
  await expect(p).toHaveURL(BASE() + '/')
  // danach kein Umleiten mehr, der Einstieg bleibt über den Namen oben erreichbar
  await p.goto('/')
  await expect(p).toHaveURL(BASE() + '/')
  await p.getByRole('button', { name: /Einstellungen, angemeldet als/ }).click()
  await p.getByRole('link', { name: 'Einstieg mit Assistent' }).click()
  await expect(p).toHaveURL(/\/los$/)
})

test('Einstieg überspringen und auf schmalem Bildschirm', async ({ person }) => {
  const p = await person({ onboarding: 'zeigen', width: 390 })
  await expect(p).toHaveURL(/\/los$/)
  await p.getByRole('link', { name: /Sonstige/ }).click()
  for (const id of ['andere', 'nod', 'buzz', 'cli']) await expect(p.locator(`#anleitung-${id}`)).toBeVisible()
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await p.getByRole('button', { name: 'Überspringen' }).click()
  await expect(p).toHaveURL(BASE() + '/')
})
