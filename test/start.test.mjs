// Start (Dashboard): zuletzt verwendet, Projekte und Favoriten, Neu mit Zielort, Zugriffszeichen, alte Adressen
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const fresh = async name => { const s = await session(srv, await loginLink(srv.base, name)); await s.form('/los/fertig', { skip: '1' }); return s }
const idOf = r => r.headers.get('location').split('/').pop().split('?')[0]

test('Start zeigt zuletzt Geöffnetes und Projekte, Favoriten zuerst', async () => {
  const a = await fresh('Start Anna')
  const pid = idOf(await a.form('/projekte', { title: 'Projekt Garten' }))
  // Neu mit Zielort: landet im Projekt
  const r = await a.form('/docs', { kind: 'text', title: 'Beetplan', projekt: pid })
  const did = idOf(r)
  assert.match(await (await a.req(`/p/${pid}`)).text(), /Beetplan/)
  const lose = idOf(await a.form('/docs', { kind: 'sheet', title: 'Lose Liste' }))
  await a.req(`/d/${lose}`); await a.req(`/d/${did}`); await a.req(`/p/${pid}`)
  let html = await (await a.req('/')).text()
  assert.match(html, /<a class="brand" href="\/">/, 'Logo führt zum Start')
  assert.match(html, /<h1>Hallo Start<\/h1>/)
  const recent = html.split('id="recent-h"')[1].split('id="pros-h"')[0]
  assert.ok(recent.indexOf('Beetplan') > 0 && recent.indexOf('Beetplan') < recent.indexOf('Lose Liste'), 'neuestes zuerst')
  assert.match(html, /Deine Projekte/)
  // Favorit: steht unter „Deine Projekte“ (breit) und im Abschnitt „Favoriten“ (ohne Seitenleiste)
  await a.form('/projekte', { title: 'Projekt Hof' })
  await a.form(`/p/${pid}/favorit`, {})
  html = await (await a.req('/')).text()
  assert.match(html, /id="favs-h">Favoriten[\s\S]*Projekt Garten[\s\S]*id="recent-h"/)
  assert.doesNotMatch(html.split('id="pros-h"')[1], /Projekt Hof<\/a>/)
  assert.match(await (await a.req(`/p/${pid}`)).text(), /aria-pressed="true" aria-label="Favorit: Projekt Garten"/)
  await a.form(`/p/${pid}/favorit`, {})
  html = await (await a.req('/')).text()
  assert.match(html.split('id="pros-h"')[1], /Projekt Hof/); assert.doesNotMatch(html, /id="favs-h"/)
  // Zugriffszeichen in der Liste
  const assets = await (await a.req('/assets')).text()
  assert.match(assets, /Lose Liste[\s\S]*?acc-ich[^>]*>[\s\S]*?Nur ich/)
  assert.match(assets, /Beetplan[\s\S]*?arow-proj">Projekt Garten/)
})

test('Fremde Projekte: kein Anlegen, kein Favorit; Zuletzt zeigt nichts ohne Zugriff', async () => {
  const a = await fresh('Start Bea'); const b = await fresh('Start Cem')
  const pid = idOf(await a.form('/projekte', { title: 'Geheim' }))
  assert.equal((await b.form('/docs', { kind: 'text', title: 'X', projekt: pid })).status, 404)
  assert.equal((await b.form(`/p/${pid}/favorit`, {})).status, 404)
  const did = idOf(await a.form('/docs', { kind: 'text', title: 'Nur Bea' }))
  assert.equal((await b.req(`/d/${did}`)).status, 404)
  assert.doesNotMatch(await (await b.req('/')).text(), /Nur Bea|Geheim/)
})

test('Alte Adressen mit Filtern führen zu /assets', async () => {
  const a = await fresh('Start Dora')
  const r = await a.req('/?seite=2&art=sheet')
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/assets?seite=2&art=sheet')
  assert.equal((await a.req('/assets?art=sheet')).status, 200)
})
