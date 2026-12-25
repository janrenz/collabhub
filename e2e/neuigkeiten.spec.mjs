// „Neu seit deinem letzten Besuch“: eigener Server, dessen Admin zuletzt eine alte Version gesehen hat
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { test, expect } from '@playwright/test'
import { startServer, loginLink } from '../test/helpers.mjs'
import { CHANGELOG } from '../server/changelog.js'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-wasneu-'))
const datei = path.join(dir, 'state.json')
let srv
const stand = async version => {
  if (srv) await srv.stop()
  const s = JSON.parse(fs.readFileSync(datei, 'utf8'))
  for (const p of Object.values(s.people)) { if (version) p.neuBis = version; else delete p.neuBis; p.onboarded = 1 }
  fs.writeFileSync(datei, JSON.stringify(s))
  srv = await startServer({ DATA_DIR: dir })
}
test.beforeAll(async () => {
  srv = await startServer({ DATA_DIR: dir })
  await expect.poll(() => fs.existsSync(datei) && Object.keys(JSON.parse(fs.readFileSync(datei, 'utf8')).people).length).toBe(1)
})
test.afterAll(async () => { await srv?.stop(); fs.rmSync(dir, { recursive: true, force: true }) })

const anmelden = async (browser, opts = {}) => {
  const p = await (await browser.newContext({ baseURL: srv.base, ...opts })).newPage()
  p.fehler = []; p.on('pageerror', e => p.fehler.push(e.message)); p.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) p.fehler.push(m.text()) })
  await p.goto(await loginLink(srv.base)); await p.getByRole('button', { name: 'Anmelden' }).click(); await p.waitForURL(srv.base + '/')
  return p
}

test('Diashow seit dem letzten Besuch: blättern, schließen, danach überall gesehen', async ({ browser }) => {
  await stand('0.62.0')
  const p = await anmelden(browser)
  const d = p.getByRole('dialog', { name: 'Neu seit deinem letzten Besuch' })
  await expect(d).toBeVisible()
  const n = Number(/von (\d+)/.exec(await d.getByRole('status').textContent())[1])
  expect(n).toBeGreaterThan(3)
  await expect(d.locator('.wn-folie:visible')).toHaveCount(1)
  await expect(d.getByRole('button', { name: 'Zurück' })).toBeHidden()
  const erste = await d.locator('h3:visible').textContent()
  await d.evaluate(e => Promise.all(e.getAnimations({ subtree: true }).map(a => a.finished))) // sonst misst axe halb eingeblendete Schrift
  expect((await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => v.id)).toEqual([])
  await d.getByRole('button', { name: 'Weiter' }).click()
  await expect(d.getByRole('status')).toHaveText(`2 von ${n}`)
  await expect(d.locator('h3:visible')).toBeFocused()
  await expect(d.locator('h3:visible')).not.toHaveText(erste)
  await p.keyboard.press('ArrowLeft')
  await expect(d.locator('h3:visible')).toHaveText(erste)
  // Neu laden ohne Schließen: gilt noch nicht als gesehen
  await p.reload(); await expect(d).toBeVisible()
  for (let i = 1; i < n; i++) await p.keyboard.press('ArrowRight')
  await expect(d.getByRole('button', { name: 'Fertig' })).toBeVisible()
  const gemerkt = p.waitForResponse(r => r.url().endsWith('/neu/gesehen'))
  await d.getByRole('button', { name: 'Fertig' }).click()
  expect((await gemerkt).status()).toBe(204)
  await expect(d).toBeHidden()
  await p.reload(); await expect(p.locator('#wasneu')).toHaveCount(0)
  const zweites = await anmelden(browser)
  await expect(zweites.locator('#wasneu')).toHaveCount(0)
  expect([...p.fehler, ...zweites.fehler]).toEqual([])
  await p.context().close(); await zweites.context().close()
})

test('Handy: passt ohne Querscrollen, Escape schließt; ohne gemerkten Stand nur diese Neuerung', async ({ browser }) => {
  await stand('0.62.0')
  const p = await anmelden(browser, { viewport: { width: 375, height: 667 } })
  const d = p.locator('#wasneu'); await expect(d).toBeVisible()
  expect(await d.evaluate(e => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().bottom <= innerHeight)).toBe(true)
  await expect(d.getByRole('button', { name: 'Weiter' })).toBeInViewport({ ratio: 1 })
  const gemerkt = p.waitForResponse(r => r.url().endsWith('/neu/gesehen'))
  await p.keyboard.press('Escape'); await gemerkt; await expect(d).toBeHidden()
  await p.context().close()
  await stand('')
  const q = await anmelden(browser)
  await expect(q.locator('#wasneu')).toBeVisible()
  // Alles nach 0.66.0, egal wie viele Versionen es inzwischen sind: Folien plus der Hinweis auf ältere Änderungen
  await expect(q.locator('#wasneu')).toContainText(`Version ${CHANGELOG[0].version}`)
  const text = await q.locator('#wasneu').textContent()
  const gezeigt = (text.match(/Version \d+\.\d+\.\d+/g) || []).length; const aeltere = Number(/Und noch (\d+) ältere/.exec(text)?.[1] || 0)
  expect(gezeigt + aeltere).toBe(CHANGELOG.findIndex(e => e.version === '0.66.0'))
  await expect(q.locator('#wasneu')).not.toContainText('Version 0.66.0')
  // Die Seite „Was ist neu“ gilt auch als gesehen
  await q.goto('/neu'); await q.goto('/'); await expect(q.locator('#wasneu')).toHaveCount(0)
  await q.context().close()
})
