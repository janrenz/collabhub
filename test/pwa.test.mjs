// Installierbare App: Manifest, Symbole, Service Worker und Offline-Seite; öffentliche Links bleiben ohne
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const hole = p => fetch(srv.base + p, { redirect: 'manual' })

test('Manifest ohne Anmeldung, Symbole haben die angegebene Größe', async () => {
  const r = await hole('/manifest.webmanifest')
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /application\/manifest\+json/)
  const m = await r.json()
  assert.equal(m.display, 'standalone'); assert.equal(m.start_url, '/')
  assert.deepEqual(m.icons.map(i => `${i.sizes} ${i.purpose}`), ['192x192 any', '512x512 any', '512x512 maskable'])
  for (const [src, n] of [...m.icons.map(i => [i.src, parseInt(i.sizes)]), ['/static/icons/apple-180.png', 180]]) {
    const b = Buffer.from(await (await hole(src)).arrayBuffer())
    assert.equal(b.toString('latin1', 1, 4), 'PNG', src)
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [n, n], src)
  }
})

test('Service Worker und Offline-Seite: immer frisch, Offline-Seite lädt nichts nach', async () => {
  const sw = await hole('/sw.js')
  assert.match(sw.headers.get('content-type'), /javascript/); assert.equal(sw.headers.get('cache-control'), 'private, no-store')
  const js = await sw.text()
  assert.ok(!js.includes('.put('), 'speichert keine Antworten')
  const off = await hole('/offline')
  assert.equal(off.status, 200); assert.match(off.headers.get('content-security-policy'), /default-src 'none'/)
  assert.ok(!/<script|<link|src=|url\(/.test(await off.text()))
})

test('Seiten verweisen auf das Manifest, öffentliche Links nicht', async () => {
  const me = await session(srv)
  const id = await me.create('text', 'PWA')
  for (const html of [await (await hole('/login')).text(), await (await me.req('/assets')).text(), await (await me.req(`/d/${id}`)).text()]) {
    assert.ok(html.includes('rel="manifest"')); assert.ok(html.includes("register('/sw.js')"))
  }
  const weg = await (await hole('/s/gibtesnicht')).text()
  assert.ok(weg.includes('Link nicht gültig')); assert.ok(!/manifest|sw\.js/.test(weg))
})
