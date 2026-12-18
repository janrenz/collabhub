// Login-Link für mich selbst: ein Klick unter „Agenten und Geräte“, QR-Code, zweites Gerät meldet sich an
import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures.mjs'

test('Login-Link für mich: QR-Code und Anmeldung auf einem zweiten Gerät', async ({ person, browser, colorScheme }) => {
  const p = await person()
  await p.goto('/agenten')
  await p.getByRole('button', { name: 'Login-Link für mich erzeugen' }).click()
  await expect(p.locator('#geraet svg')).toBeVisible()
  await expect(p.locator('#geraet')).toContainText('15 Minuten')
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(r.violations.map(v => `${v.id}: ${v.help}`)).toEqual([])
  const link = await p.locator('#geraet [data-copy]').getAttribute('data-copy')
  // Zweites Gerät (eigener Browser-Kontext ohne Cookies)
  const ctx = await browser.newContext({ colorScheme })
  const zwei = await ctx.newPage()
  await zwei.goto(link)
  await zwei.getByRole('button', { name: 'Anmelden' }).click()
  await zwei.waitForURL(u => u.pathname === '/' || u.pathname === '/los')
  await ctx.close()
})

test('Personen-Seite verweist auf den Link für mich', async ({ person }) => {
  const p = await person()
  await p.goto('/personen')
  await p.getByRole('button', { name: 'Login-Link für mich (mit QR-Code)' }).click()
  await expect(p).toHaveURL(/\/login\/link\/selbst/)
  await expect(p.locator('#geraet svg')).toBeVisible()
})
