// Seitenleiste (Variante A): Bereiche, angeheftete und weitere Projekte, nur eigene/sichtbare Projekte
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const fresh = async name => { const s = await session(srv, await loginLink(srv.base, name)); await s.form('/los/fertig', { skip: '1' }); return s }
const idOf = r => r.headers.get('location').split('/').pop().split('?')[0]
const side = html => (html.split('<aside class="sbar"')[1] || '').split('</aside>')[0]

test('Seitenleiste zeigt Bereiche, Angeheftet und Projekte mit aktuellem Eintrag', async () => {
  const a = await fresh('Leiste Anna')
  const p1 = idOf(await a.form('/projekte', { title: 'Projekt Eins' }))
  const p2 = idOf(await a.form('/projekte', { title: 'Projekt Zwei' }))
  let s = side(await (await a.req('/')).text())
  assert.match(s, /<a href="\/" aria-current="page">Start<\/a><a href="\/projekte">Projekte<\/a><a href="\/assets">Assets<\/a><a href="\/assets\?von=shared">Mit mir geteilt<\/a>/)
  assert.doesNotMatch(s, /Angeheftet/)
  assert.match(s, /sbar-h">Projekte<[\s\S]*Projekt Zwei[\s\S]*Projekt Eins/)
  await a.form(`/p/${p1}/pin`, {})
  s = side(await (await a.req(`/p/${p2}`)).text())
  assert.match(s, /Angeheftet<\/h2><ul class="sbar-list"><li><a href="\/p\/[^"]+">[\s\S]*?Projekt Eins/)
  assert.match(s, /Weitere Projekte[\s\S]*href="\/p\/[^"]+" aria-current="page">[\s\S]*?Projekt Zwei/)
  // Oben bleibt „Projekte“ markiert (schmale Bildschirme)
  assert.match(await (await a.req(`/p/${p2}`)).text(), /<nav class="mainnav"[^>]*>.*<a href="\/projekte" aria-current="page">/)
  assert.match(side(await (await a.req('/assets?von=shared')).text()), /href="\/assets\?von=shared" aria-current="page"/)
})

test('Seitenleiste zeigt keine fremden Projekte, ab 9 Projekten „Alle Projekte“', async () => {
  const a = await fresh('Leiste Bea'); const b = await fresh('Leiste Cem')
  await a.form('/projekte', { title: 'Geheimprojekt' })
  assert.doesNotMatch(side(await (await b.req('/')).text()), /Geheimprojekt/)
  for (let i = 1; i <= 9; i++) await b.form('/projekte', { title: `Cem ${i}` })
  const s = side(await (await b.req('/')).text())
  assert.equal((s.match(/class="sbar-dot"/g) || []).length, 8)
  assert.match(s, /Alle Projekte/)
  assert.doesNotMatch(s, /Cem 1</)
})

test('Ohne Anmeldung keine Seitenleiste', async () => {
  const r = await fetch(srv.base + '/hilfe')
  assert.doesNotMatch(await r.text(), /<aside class="sbar"/)
})
