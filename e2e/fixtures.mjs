import { test as base, expect } from '@playwright/test'
import { loginLink } from '../test/helpers.mjs'

export const BASE = () => process.env.E2E_BASE

// person(): neue, angemeldete Browser-Sitzung (mehrere = mehrere Menschen gleichzeitig)
export const test = base.extend({
  person: async ({ browser, colorScheme }, use) => {
    const ctxs = []; const errors = []
    await use(async ({ width = 1280, onboarding = '' } = {}) => {
      const ctx = await browser.newContext({ baseURL: BASE(), viewport: { width, height: 860 }, colorScheme })
      ctxs.push(ctx)
      const page = await ctx.newPage()
      page.on('pageerror', e => errors.push(e.message))
      // Verstöße gegen die Seiten-CSP sind Fehler (sonst fällt eine zu strenge Regel nicht auf)
      page.on('console', m => { if (/Content Security Policy|Refused to (load|execute|apply|connect|frame)/i.test(m.text())) errors.push(m.text()) })
      // 'zeigen': eine neu eingeladene Person, die den Einstieg noch vor sich hat
      await page.goto(await loginLink(BASE(), onboarding === 'zeigen' ? 'Neue Person' : ''))
      await page.getByRole('button', { name: 'Anmelden' }).click()
      await page.waitForURL(u => u.pathname === '/' || u.pathname === '/los')
      // Neue Personen landen im Einstieg; Tests außer dem Einstieg selbst überspringen ihn
      if (onboarding !== 'zeigen' && new URL(page.url()).pathname === '/los') {
        await page.getByRole('button', { name: 'Überspringen' }).click()
        await page.waitForURL(BASE() + '/')
      }
      return page
    })
    for (const c of ctxs) await c.close()
    expect(errors, 'Fehler in der Seite').toEqual([])
  }
})
export { expect }

export async function createDoc (page, kind, title) {
  // Skills stehen nicht in der Übersicht, sie werden unter /skills angelegt
  if (kind === 'skill') {
    await page.goto('/skills')
    await page.fill('input[name=title]', title)
    await page.getByRole('button', { name: 'Neuer Skill', exact: true }).click()
  } else {
    await page.goto('/assets')
    await page.selectOption('form[action="/docs"] select[name=kind]', kind)
    await page.fill('form[action="/docs"] input[name=title]', title)
    await page.getByRole('button', { name: 'Neu', exact: true }).click()
  }
  await page.waitForURL(/\/d\/[0-9a-f]+$/)
  return page.url()
}
