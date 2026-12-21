// Start (Dashboard): zuletzt verwendet, angeheftete Projekte, Neu mit Zielort, Zugriffszeichen, alte Adressen
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const fresh = async name => { const s = await session(srv, await loginLink(srv.base, name)); await s.form('/los/fertig', { skip: '1' }); return s }
const idOf = r => r.headers.get('location').split('/').pop().split('?')[0]

test('Start zeigt zuletzt Geöffnetes und angeheftete Projekte; Navi Start · Projekte · Assets', async () => {
  const a = await fresh('Start Anna')
  const pid = idOf(await a.form('/projekte', { title: 'Projekt Garten' }))
  // Neu mit Zielort: landet im Projekt
  const r = await a.form('/docs', { kind: 'text', title: 'Beetplan', projekt: pid })
  const did = idOf(r)
  assert.match(await (await a.req(`/p/${pid}`)).text(), /Beetplan/)
  const lose = idOf(await a.form('/docs', { kind: 'sheet', title: 'Lose Liste' }))
  await a.req(`/d/${lose}`); await a.req(`/d/${did}`); await a.req(`/p/${pid}`)
  let html = await (await a.req('/')).text()
  assert.match(html, /<nav class="mainnav"[^>]*><a href="\/" aria-current="page">Start<\/a><a href="\/projekte">Projekte<\/a><a href="\/assets">Assets<\/a><\/nav>/)
  assert.match(html, /<a class="brand" href="\/">/, 'Logo führt zum Start')
  assert.match(html, /Hallo Start/)
  const recent = html.split('id="recent-h"')[1].split('id="pins-h"')[0]
  assert.ok(recent.indexOf('Projekt Garten') < recent.indexOf('Beetplan') && recent.indexOf('Beetplan') < recent.indexOf('Lose Liste'), 'neuestes zuerst')
  assert.match(html, /Deine Projekte/)
  // Anheften
  assert.equal((await a.form(`/p/${pid}/pin`, { zurueck: 'start' })).headers.get('location'), '/')
  html = await (await a.req('/')).text()
  assert.match(html, /Angeheftete Projekte[\s\S]*Projekt Garten/)
  assert.match(await (await a.req(`/p/${pid}`)).text(), /★ Angeheftet/)
  await a.form(`/p/${pid}/pin`, {})
  assert.match(await (await a.req('/')).text(), /Deine Projekte/)
  // Zugriffszeichen auf den Kacheln
  const assets = await (await a.req('/assets')).text()
  assert.match(assets, /Lose Liste[\s\S]*?tile-acc acc-ich[^>]*>[\s\S]*?Nur ich/)
  assert.match(assets, /Beetplan[\s\S]*?tile-acc tile-proj[^>]*>[\s\S]*?Projekt Garten/)
})

test('Fremde Projekte: kein Anlegen, kein Anheften; Zuletzt zeigt nichts ohne Zugriff', async () => {
  const a = await fresh('Start Bea'); const b = await fresh('Start Cem')
  const pid = idOf(await a.form('/projekte', { title: 'Geheim' }))
  assert.equal((await b.form('/docs', { kind: 'text', title: 'X', projekt: pid })).status, 404)
  assert.equal((await b.form(`/p/${pid}/pin`, {})).status, 404)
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
