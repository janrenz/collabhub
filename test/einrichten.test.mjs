// Öffentliche Einrichtungs-Anleitung für Agenten: ohne Anmeldung, mit der Adresse der Instanz, ohne Geheimnisse
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, SETUP_TOKEN } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(async () => { await srv?.stop() })

test('einrichten.md ist öffentlich, Markdown und nennt die eigene Adresse', async () => {
  const r = await fetch(srv.base + '/einrichten.md', { redirect: 'manual' })
  assert.equal(r.status, 200)
  assert.match(r.headers.get('content-type'), /text\/markdown/)
  const md = await r.text()
  assert.ok(md.startsWith('# KI-CollabHub einrichten'))
  assert.ok(md.includes(`MCP-Server: ${srv.base}/mcp`))
  assert.ok(md.includes(`claude mcp add --transport http --scope user collabhub ${srv.base}/mcp`))
  assert.ok(md.includes(`codex mcp add collabhub --url ${srv.base}/mcp`))
  assert.ok(md.includes(`curl -fsSL ${srv.base}/cli.mjs`))
  for (const h of ['## Schritt 1', '## Schritt 2', '## Schritt 3', '## Schritt 4', '### 2a', '### 2g', '### Schlüssel besorgen']) assert.ok(md.includes(h), h)
  const hilfe = await (await fetch(srv.base + '/hilfe')).text()
  const names = [...hilfe.matchAll(/<td><code>([^<]+)<\/code><\/td>/g)].map(m => m[1])
  assert.ok(names.length > 10)
  for (const name of names) assert.ok(md.includes(`\`${name}\``), name)
  assert.ok(!md.includes(SETUP_TOKEN), 'kein Setup-Schlüssel')
  assert.ok(!/<[a-z][^>]*>/i.test(md.replace(/```[\s\S]*?```/g, '')), 'kein HTML außerhalb von Code')
  assert.ok(!/uds/i.test(md), 'markenneutral')
})

test('llms.txt verweist auf die Anleitung', async () => {
  const r = await fetch(srv.base + '/llms.txt')
  assert.equal(r.status, 200)
  assert.match(r.headers.get('content-type'), /text\/plain/)
  const t = await r.text()
  assert.ok(t.startsWith('# KI-CollabHub'))
  assert.ok(t.includes(`(${srv.base}/einrichten.md)`))
})

test('Seite /einrichten ohne Anmeldung, mit Satz zum Kopieren; verlinkt aus der Hilfe', async () => {
  const r = await fetch(srv.base + '/einrichten', { redirect: 'manual' })
  assert.equal(r.status, 200)
  const html = await r.text()
  assert.ok(html.includes(`data-copy="Richte KI-CollabHub für mich ein. Die Anleitung steht hier: ${srv.base}/einrichten.md"`))
  assert.ok(html.includes('href="/einrichten.md"'))
  assert.ok((await (await fetch(srv.base + '/hilfe')).text()).includes('href="/einrichten"'))
})
