import { test as base, expect } from '@playwright/test'
import { SETUP_TOKEN } from '../test/helpers.mjs'

export const BASE = () => process.env.E2E_BASE

// person(): neue, angemeldete Browser-Sitzung (mehrere = mehrere Menschen gleichzeitig)
export const test = base.extend({
  person: async ({ browser, colorScheme }, use) => {
    const ctxs = []; const errors = []
    await use(async ({ width = 1280 } = {}) => {
      const ctx = await browser.newContext({ baseURL: BASE(), viewport: { width, height: 860 }, colorScheme })
      ctxs.push(ctx)
      const page = await ctx.newPage()
      page.on('pageerror', e => errors.push(e.message))
      const j = await (await fetch(BASE() + '/admin/login-link', { method: 'POST', headers: { authorization: 'Bearer ' + SETUP_TOKEN } })).json()
      await page.goto(j.link)
      await page.getByRole('button', { name: 'Anmelden' }).click()
      await page.waitForURL(BASE() + '/')
      return page
    })
    for (const c of ctxs) await c.close()
    expect(errors, 'Fehler in der Seite').toEqual([])
  }
})
export { expect }

export async function createDoc (page, kind, title) {
  await page.goto('/')
  await page.selectOption('select[name=kind]', kind)
  await page.fill('input[name=title]', title)
  await page.getByRole('button', { name: 'Neu', exact: true }).click()
  await page.waitForURL(/\/d\/[0-9a-f]+$/)
  return page.url()
}
