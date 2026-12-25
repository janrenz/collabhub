// Seitenleiste (Variante A): Bereiche, Favoriten und weitere Projekte, nur eigene/sichtbare Projekte
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const fresh = async name => { const s = await session(srv, await loginLink(srv.base, name)); await s.form('/los/fertig', { skip: '1' }); return s }
const idOf = r => r.headers.get('location').split('/').pop().split('?')[0]
const side = html => (html.split('<aside class="sbar"')[1] || '').split('</aside>')[0]

test('Seitenleiste zeigt Bereiche, Favoriten und Projekte mit aktuellem Eintrag', async () => {
  const a = await fresh('Leiste Anna')
  const p1 = idOf(await a.form('/projekte', { title: 'Projekt Eins' }))
  await new Promise(resolve => setTimeout(resolve, 5)) // sonst ist „zuletzt geändert“ in derselben Millisekunde offen
  const p2 = idOf(await a.form('/projekte', { title: 'Projekt Zwei' }))
  let s = side(await (await a.req('/')).text()).replace(/<svg[\s\S]*?<\/svg>/g, '')
  const nav = /<nav class="sbar-nav"[\s\S]*?<\/nav>/.exec(s)[0]
  assert.match(nav, /<a href="\/" aria-current="page"><span class="lang">Start<\/span><\/a><a href="\/assets"><span class="lang">Assets/)
  assert.match(nav, /<a href="\/assets\?von=shared">[\s\S]*Mit mir geteilt/)
  assert.match(s, /aria-label="Agenten und Skills"><a href="\/agenten">[\s\S]*<a href="\/skills">/)
  assert.match(s, /data-neu /); assert.doesNotMatch(s, /data-suchen|angemeldet als/, 'Suche und Konto stehen in der Titelleiste')
  // Zuletzt geänderte zuerst, Favoriten in einem eigenen Abschnitt darüber
  assert.match(s, /class="sbar-list"[\s\S]*Projekt Zwei[\s\S]*Projekt Eins/)
  assert.doesNotMatch(s, /Favoriten|Weitere Projekte/)
  await a.form(`/p/${p1}/favorit`, {})
  const page = await (await a.req(`/p/${p2}`)).text()
  s = side(page)
  assert.match(s, /<h2>Favoriten<\/h2>[\s\S]*Projekt Eins[\s\S]*Weitere Projekte<\/a>[\s\S]*Projekt Zwei/)
  assert.match(s, new RegExp(`href="/p/${p2}"[^>]* aria-current="page"`))
  // Schmale Bildschirme: Leiste unten mit denselben Bereichen
  assert.match(page, /<nav class="bnav"[\s\S]*href="\/projekte" aria-current="page"/)
  assert.match(side(await (await a.req('/assets?von=shared')).text()), /href="\/assets\?von=shared" aria-current="page"/)
})

test('Seitenleiste zeigt keine fremden Projekte, ab 9 Projekten „Alle anzeigen“', async () => {
  const a = await fresh('Leiste Bea'); const b = await fresh('Leiste Cem')
  await a.form('/projekte', { title: 'Geheimprojekt' })
  assert.doesNotMatch(side(await (await b.req('/')).text()), /Geheimprojekt/)
  for (let i = 1; i <= 9; i++) { await b.form('/projekte', { title: `Cem ${i}` }); await new Promise(resolve => setTimeout(resolve, 5)) }
  const s = side(await (await b.req('/')).text())
  assert.equal((s.match(/<li><a href="\/p\//g) || []).length, 8)
  assert.match(s, /Alle anzeigen/)
  assert.doesNotMatch(s, /Cem 1</)
})

test('Ohne Anmeldung keine Seitenleiste', async () => {
  const r = await fetch(srv.base + '/hilfe')
  assert.doesNotMatch(await r.text(), /<aside class="sbar"/)
})
