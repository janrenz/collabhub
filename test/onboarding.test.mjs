// Einstieg mit Assistent: Willkommen beim ersten Besuch, Anleitungen je Agent, Live-Test, Abschluss
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, mcpClient, loginLink } from './helpers.mjs'

const fresh = async name => session(srv, await loginLink(srv.base, name))

let srv
before(async () => { srv = await startServer() })
after(async () => { await srv?.stop() })

const wk = async (s, u = '/') => (await (await s.req(u)).text()).includes('id="willkommen"')

test('Erster Besuch zeigt das Willkommen auf der Startseite, Abschluss beendet es', async () => {
  const s = await fresh('Neu')
  assert.equal(await wk(s), true); assert.equal(await wk(s, '/assets'), false, 'nur auf der Startseite')
  let r = await s.req('/?q=x')
  assert.equal(r.status, 302, 'alte Suchadresse'); assert.equal(r.headers.get('location'), '/assets?q=x', 'mit Suchparametern zu den Assets, nicht zum Einstieg')
  const html = await (await s.req('/los')).text()
  for (const n of ['Claude', 'Claude Code', 'ChatGPT', 'Codex', 'Cursor / VS Code', 'Sonstige (MCP)']) assert.ok(html.includes(n), n)
  r = await s.form('/los/fertig', {})
  assert.equal(r.status, 303)
  assert.equal(await wk(s), false); assert.equal(await wk(s, '/?willkommen=1'), true, 'aus der Hilfe wieder aufrufbar')
})

test('Überspringen zählt als erledigt; ohne gleiche Herkunft abgelehnt', async () => {
  const s = await fresh('Neu')
  const bad = await fetch(srv.base + '/los/fertig', { method: 'POST', redirect: 'manual', headers: { cookie: s.cookie, origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' }, body: 'skip=1' })
  assert.ok(bad.status >= 400)
  assert.equal((await s.req('/willkommen/gesehen', { method: 'POST', headers: { origin: 'https://evil.example' } })).status, 403)
  assert.equal(await wk(s), true)
  assert.equal((await s.form('/willkommen/gesehen', {})).status, 204)
  assert.equal(await wk(s), false)
  assert.doesNotMatch(await (await s.req('/')).text(), /id="wasneu"/, 'danach keine alten Neuigkeiten')
  const ohne = await fetch(srv.base + '/willkommen/gesehen', { method: 'POST', redirect: 'manual', headers: { origin: srv.base } })
  assert.notEqual(ohne.status, 204)
})

test('Passende Anleitung je Agent, Unbekanntes führt zur Auswahl', async () => {
  const s = await fresh('Neu')
  const page = async q => (await s.req('/los?' + new URLSearchParams(q))).text()
  assert.match(await page({ agent: 'codex', schritt: 2 }), /codex mcp add collabhub --url http:\/\/localhost:\d+\/mcp/)
  assert.match(await page({ agent: 'claude-code', schritt: 2 }), /claude mcp add --transport http collabhub/)
  const andere = await page({ agent: 'andere', schritt: 2 })
  for (const id of ['andere', 'nod', 'buzz', 'cli']) assert.ok(andere.includes(`id="anleitung-${id}"`), id)
  assert.match(await page({ agent: 'gibtsnicht', schritt: 3 }), /Welchen Agenten nutzt du\?/)
  assert.match(await page({ agent: 'chatgpt', schritt: 4 }), /als Tabelle|eine Tabelle/)
  const hilfe = await (await s.req('/hilfe')).text()
  for (const id of ['claude', 'chatgpt', 'code', 'codex', 'cursor', 'nod', 'buzz', 'cli', 'andere']) assert.ok(hilfe.includes(`<section id="${id}">`), id)
})

test('Live-Test meldet erst die Arbeit eines eigenen Agenten', async () => {
  const a = await fresh('Anna'); const b = await fresh('Ben')
  const since = Date.now() - 1000
  const check = async s => (await s.req('/api/los/test?seit=' + since)).json()
  assert.deepEqual(await check(a), { ok: false })
  const c = await mcpClient(srv, await b.agentKey('Fremdagent'))('create', { kind: 'text', title: 'Fremd', markdown: 'x' })
  assert.ok(!c.isError, c.text)
  assert.deepEqual(await check(a), { ok: false }, 'fremder Agent zählt nicht')
  const mine = await mcpClient(srv, await a.agentKey('Meiner'))('create', { kind: 'text', title: 'Hallo CollabHub', markdown: 'Hallo' })
  const j = await check(a)
  assert.equal(j.ok, true); assert.equal(j.agent, 'Meiner'); assert.equal(j.doc, mine.json.id); assert.equal(j.title, 'Hallo CollabHub')
  assert.equal((await (await a.req('/api/los/test?seit=' + (Date.now() + 60000))).json()).ok, false, 'ältere Arbeit zählt nicht')
})

test('Start: ohne Assets die Auswahl „Womit möchtest du anfangen?“, sonst Weiterarbeiten', async () => {
  const s = await fresh('Leer')
  await s.form('/los/fertig', { skip: '1' })
  let html = await (await s.req('/')).text()
  assert.match(html, /<main class="dash dash-first">[\s\S]*Womit möchtest du anfangen\?[\s\S]*name="kind" value="text"[\s\S]*Agent verbinden/)
  await s.create('text', 'Erstes Artefakt')
  html = await (await s.req('/')).text()
  assert.match(html, /<h1>Hallo Leer<\/h1>[\s\S]*Weiterarbeiten[\s\S]*Erstes Artefakt/)
  assert.doesNotMatch(html, /Womit möchtest du anfangen/)
  // Geöffnetes zuerst, aufgefüllt mit den zuletzt geänderten, ohne Doppelte, höchstens sechs
  const ids = []; for (let i = 1; i <= 7; i++) { ids.push(await s.create('text', `Asset ${i}`)); await new Promise(resolve => setTimeout(resolve, 5)) }
  await s.req(`/d/${ids[0]}`)
  const weiter = ((await (await s.req('/')).text()).split('Weiterarbeiten')[1]).split('</section>')[0]
  const reihe = [...new Set([...weiter.matchAll(/href="\/d\/([^"?/]+)"/g)].map(m => m[1]))]
  assert.deepEqual(reihe, [ids[0], ...ids.slice(2).reverse()], 'geöffnet, dann zuletzt geändert')
  // Projekte und Assets haben keine Begrüßung, nur die gleiche Seitenüberschrift
  for (const [u, h] of [['/assets', 'Assets'], ['/projekte', 'Projekte']]) {
    const t = await (await s.req(u)).text()
    assert.doesNotMatch(t, /Hallo Leer/, u); assert.match(t, new RegExp(`<div class="section-head">(<div>)?<h1( id="[a-z]+-h")?>${h}`), u)
  }
})
