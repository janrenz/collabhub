import { test as base, expect } from '@playwright/test'
import { loginLink } from '../test/helpers.mjs'

export const BASE = () => process.env.E2E_BASE

// Willkommen schließen, falls es da ist, und warten, bis der Server es sich gemerkt hat
export const willkommenWeg = async page => {
  if (!await page.locator('#willkommen').count()) return
  const da = page.waitForResponse(r => r.url().endsWith('/willkommen/gesehen'))
  await page.getByRole('dialog', { name: 'Willkommen bei CollabHub' }).getByRole('button', { name: 'Überspringen' }).click()
  await da
}

// person(): neue, angemeldete Browser-Sitzung (mehrere = mehrere Menschen gleichzeitig)
// name: eine andere, neu eingeladene Person (sonst die Admin-Person)
// touch: Tablet oder Handy ohne Mauszeiger (hover: none)
// serviceWorkers 'block': nur für Tests, die ganze Seiten per page.route ersetzen (Playwright sieht sie sonst nicht)
export const test = base.extend({
  person: async ({ browser, colorScheme }, use) => {
    const ctxs = []; const errors = []
    await use(async ({ width = 1280, onboarding = '', serviceWorkers = 'allow', touch = false, name = '' } = {}) => {
      const ctx = await browser.newContext({ baseURL: BASE(), viewport: { width, height: 860 }, colorScheme, serviceWorkers, hasTouch: touch, isMobile: touch })
      ctxs.push(ctx)
      const page = await ctx.newPage()
      page.on('pageerror', e => errors.push(e.message))
      // Verstöße gegen die Seiten-CSP sind Fehler (sonst fällt eine zu strenge Regel nicht auf)
      page.on('console', m => { if (/Content Security Policy|Refused to (load|execute|apply|connect|frame)/i.test(m.text())) errors.push(m.text()) })
      // 'zeigen': eine neu eingeladene Person, die das Willkommen noch vor sich hat
      await page.goto(await loginLink(BASE(), onboarding === 'zeigen' ? 'Neue Person' : name))
      await page.getByRole('button', { name: 'Anmelden' }).click()
      await page.waitForURL(u => u.pathname === '/')
      // Neue Personen sehen zuerst das Willkommen; Tests außer dem Einstieg selbst überspringen es
      if (onboarding !== 'zeigen') await willkommenWeg(page)
      return page
    })
    for (const c of ctxs) await c.close()
    expect(errors, 'Fehler in der Seite').toEqual([])
  }
})
export { expect }

export async function createProject (page, title, text = '') {
  await page.goto('/projekte')
  await page.locator('main').getByRole('button', { name: 'Projekt anlegen' }).first().click()
  const dlg = page.getByRole('dialog', { name: 'Projekt anlegen' })
  await dlg.getByLabel('Name', { exact: true }).fill(title)
  if (text) await dlg.getByLabel('Beschreibung').fill(text)
  await dlg.getByRole('button', { name: 'Anlegen' }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
}

// Dialog „Neu anlegen“ (im Projekt ist es vorausgewählt), Titel im Editor
export async function neuImDialog (page, art, title) {
  await page.locator('main').getByRole('button', { name: 'Asset hinzufügen' }).click()
  await page.getByRole('dialog', { name: 'Neu anlegen' }).getByRole('button', { name: art }).click()
  await page.waitForURL(/\/d\//)
  await expect(page.locator('#status')).toHaveAttribute('data-s', 'connected')
  await page.locator('.title-form input[name=title]').fill(title)
  await page.keyboard.press('Enter')
}

export async function createDoc (page, kind, title) {
  // Skills stehen nicht in der Übersicht, sie werden unter /skills angelegt
  if (kind === 'skill') {
    await page.goto('/skills')
    await page.fill('main input[name=title]', title)
    await page.getByRole('button', { name: 'Neuer Skill', exact: true }).click()
  } else {
    // Mit Titel direkt an die Route; den Dialog „Neu anlegen“ prüft rahmen.spec.mjs
    await page.goto('/assets')
    await page.evaluate(d => {
      const f = Object.assign(document.createElement('form'), { method: 'post', action: '/docs' })
      for (const [name, value] of Object.entries(d)) f.append(Object.assign(document.createElement('input'), { type: 'hidden', name, value }))
      document.body.append(f); f.submit()
    }, { kind, title })
  }
  await page.waitForURL(/\/d\/[0-9a-f]+$/)
  // Erst wenn der Anfangstext („# Titel“) vom Server da ist; sonst schreibt der Test davor und beides steht nebeneinander
  if (kind === 'text') await expect(page.locator('.cm-content')).toContainText(title)
  return page.url()
}

// Text: Modus im Kopf wählen („Bearbeiten“, „Nur lesen“, „Markdown-Quelltext“)
export async function modus (page, name) {
  await page.locator('.modus > summary').click()
  await page.locator('.modus').getByRole('button', { name: new RegExp(`^${name}`) }).click()
}
