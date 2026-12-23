// Installierte App: Service Worker meldet sich an, offline kommt der Hinweis, danach geht es auf derselben Seite weiter
import { test, expect } from './fixtures.mjs'

test('Offline-Hinweis, dann zurück auf dieselbe Seite; gespeichert ist nur die Offline-Seite', async ({ person, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright kann Service Worker offline nur in Chromium prüfen')
  const p = await person({ width: 390 })
  await p.goto('/projekte')
  await p.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })) })
  await p.context().setOffline(true)
  await p.goto('/assets')
  await expect(p.getByRole('heading', { name: 'Du bist offline' })).toBeVisible()
  expect(await p.evaluate(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname)))).flat())).toEqual(['/offline'])
  await p.context().setOffline(false)
  await p.getByRole('link', { name: 'Erneut versuchen' }).click()
  await expect(p).toHaveURL(/\/assets$/)
  await expect(p.getByRole('heading', { level: 1, name: 'Assets' })).toBeVisible()
})
