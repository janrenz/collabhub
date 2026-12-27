// Plugins im Browser: Admin-Seite, Oberfläche eines eigenen Plugins, live zu zweit, öffentliche Ansicht. Eigener Server, weil Schalten für alle gilt.
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { test as base, expect } from '@playwright/test'
import { startServer, loginLink, ROOT } from '../test/helpers.mjs'
import { willkommenWeg } from './fixtures.mjs'

const test = base.extend({
  srv: async ({}, use) => { const s = await startServer({ PLUGINS_DIR: path.join(ROOT, 'beispiele/plugins') }); await use(s); await s.stop() },
  person: async ({ browser, colorScheme, srv }, use) => {
    const errors = []; const ctxs = []
    await use(async ({ width = 1280 } = {}) => {
      const ctx = await browser.newContext({ baseURL: srv.base, viewport: { width, height: 860 }, colorScheme }); ctxs.push(ctx)
      const p = await ctx.newPage()
      p.on('pageerror', e => errors.push(e.message))
      p.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) errors.push(m.text()) })
      await p.goto(await loginLink(srv.base)); await p.getByRole('button', { name: 'Anmelden' }).click()
      await p.waitForURL(u => u.pathname === '/')
      await willkommenWeg(p)
      return p
    })
    for (const c of ctxs) await c.close()
    expect(errors, 'Fehler in der Seite').toEqual([])
  }
})
const audit = async p => (await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0]?.target?.join(' ')}`)
const breite = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)

test('Admin schaltet Arten; der Dialog „Neu anlegen“ folgt', async ({ person }) => {
  const p = await person()
  await p.goto('/plugins')
  await expect(p.locator('.plugin')).toHaveCount(11)
  await expect(p.locator('.plugin[data-an="1"]')).toHaveCount(10)
  expect(await audit(p)).toEqual([])
  await p.getByRole('button', { name: 'Whiteboard ausschalten' }).click()
  await p.getByRole('button', { name: 'Checkliste einschalten' }).click()
  await p.goto('/assets')
  await p.locator('main').getByRole('button', { name: 'Neu anlegen' }).or(p.getByRole('button', { name: 'Neu', exact: true })).first().click()
  const dlg = p.getByRole('dialog', { name: 'Neu anlegen' })
  await expect(dlg.getByRole('button', { name: 'Checkliste' })).toBeVisible()
  await expect(dlg.getByRole('button', { name: 'Ideen sammeln, skizzieren, Workshops' })).toHaveCount(0)
  await p.setViewportSize({ width: 390, height: 800 })
  await p.goto('/plugins')
  expect(await breite(p)).toBeLessThanOrEqual(0)
})

test('Eigenes Plugin: Editor lädt, zwei arbeiten live, öffentlicher Link zeigt den Stand', async ({ person, browser }) => {
  const p = await person()
  await p.goto('/plugins'); await p.getByRole('button', { name: 'Checkliste einschalten' }).click()
  // Der Knopf lädt die Seite neu; erst danach fragen, sonst bricht das Neuladen die Anfrage ab
  await expect(p.getByRole('button', { name: 'Checkliste ausschalten' })).toBeVisible()
  const url = await p.evaluate(async () => (await fetch('/docs', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'kind=checkliste&title=Klassenfahrt' })).url)
  await p.goto(url)
  await expect(p).toHaveTitle(/Klassenfahrt · Checkliste/)
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await p.getByLabel('Neuer Punkt').fill('Bus <b>buchen</b>'); await p.keyboard.press('Enter')
  const q = await person({ width: 390 })
  await q.goto(url)
  await q.getByRole('checkbox', { name: 'Bus <b>buchen</b>' }).check()
  await expect(p.getByRole('checkbox', { name: 'Bus <b>buchen</b>' })).toBeChecked()
  expect(await breite(q)).toBeLessThanOrEqual(0)
  expect(await audit(p)).toEqual([])
  await p.reload(); await expect(p.getByRole('checkbox', { name: 'Bus <b>buchen</b>' })).toBeChecked()
  await p.evaluate(async u => { await fetch(u + '/public', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'confirm=1&days=7' }) }, url)
  await p.reload()
  const link = await p.evaluate(() => window.WK.share.pub.url)
  const gast = await browser.newPage()
  await gast.goto(link)
  await expect(gast.getByRole('checkbox', { name: 'Bus <b>buchen</b>' })).toBeChecked()
  await expect(gast.getByRole('checkbox')).toBeDisabled()
  await gast.close()
})
