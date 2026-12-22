// Neuer Rahmen: Suche, Ansicht und Sortierung merken, Neu ohne Titel, Projekt-Reiter, Ziehen, Import ins Projekt
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink } from './helpers.mjs'

let srv, a, b
before(async () => { srv = await startServer(); a = await session(srv, await loginLink(srv.base, 'Rahmen Anna')); b = await session(srv, await loginLink(srv.base, 'Rahmen Ben')) })
after(() => srv?.stop())
const idOf = r => r.headers.get('location').split('/').pop().split('?')[0]
const text = async (s, u) => (await s.req(u)).text()
const mainOf = html => html.slice(html.indexOf('<main'))

test('Suche findet Titel und Text, nur Sichtbares, und maskiert die Eingabe', async () => {
  await a.create('text', 'Quittenrezept')
  assert.match(mainOf(await text(a, '/suche?q=quitten')), /<mark>Quitten<\/mark>rezept/)
  assert.doesNotMatch(mainOf(await text(b, '/suche?q=quitten')), /arow-link/)
  assert.doesNotMatch(await text(a, '/suche?q=' + encodeURIComponent('<img src=x onerror=1>')), /<img src=x/)
  assert.equal((await a.req('/suche')).status, 200)
  const r = await a.req('/assets?q=quitten')
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/suche?q=quitten')
  assert.equal((await fetch(srv.base + '/suche?q=x', { redirect: 'manual' })).status, 302, 'nur angemeldet')
})

test('Assets: Liste als Vorgabe, Kacheln und Sortierung werden gemerkt, unbekannte Werte ignoriert', async () => {
  assert.match(mainOf(await text(a, '/assets')), /class="arow"/)
  const r = await a.req('/assets?ansicht=kacheln&sortierung=titel')
  const set = (r.headers.getSetCookie() || []).map(c => c.split(';')[0]).filter(c => c.startsWith('hub_')).join('; ')
  assert.match(set, /hub_ansicht=kacheln/); assert.match(set, /hub_sortierung=titel/)
  const html = await (await fetch(srv.base + '/assets', { headers: { cookie: `${a.cookie}; ${set}` } })).text()
  assert.doesNotMatch(mainOf(html), /class="arow"/)
  assert.match(html, /<option value="titel" selected>/)
  assert.equal((await a.req('/assets?ansicht=quatsch&sortierung=__proto__&art=x&projekt=fehlt')).status, 200)
})

test('Neu ohne Titel legt „Unbenannt“ an und führt mit neu=1 in den Editor', async () => {
  const r = await a.form('/docs', { kind: 'text' })
  assert.equal(r.status, 302); assert.match(r.headers.get('location'), /^\/d\/[a-f0-9]+\?neu=1$/)
  assert.match(await text(a, `/d/${idOf(r)}`), /Unbenannt/)
})

test('Projekt-Reiter: Mitglieder sehen sie, Fremde nicht', async () => {
  const pid = idOf(await a.form('/projekte', { title: 'Reiterprojekt' }))
  for (const t of ['', '/skills', '/mitglieder', '/einstellungen']) {
    assert.match(await text(a, `/p/${pid}${t}`), new RegExp(`<a href="/p/${pid}${t}" aria-current="page">`), t)
    assert.equal((await b.req(`/p/${pid}${t}`)).status, 404, 'fremd ' + t)
  }
  const ben = /<option value="([a-f0-9]+)">Rahmen Ben/.exec(await text(a, `/p/${pid}/mitglieder`))[1]
  await a.form(`/p/${pid}/settings`, { add: ben })
  assert.equal((await b.req(`/p/${pid}/mitglieder`)).status, 200)
  assert.doesNotMatch(mainOf(await text(b, `/p/${pid}/mitglieder`)), /<select name="add"/, 'nur Besitzer:in fügt hinzu')
  assert.equal((await b.form(`/p/${pid}/settings`, { title: 'Gekapert' })).status, 403)
})

test('Ziehen: move mit „vor“ stellt um, Ungültiges ändert nichts', async () => {
  const pid = idOf(await a.form('/projekte', { title: 'Ziehprojekt' }))
  const ids = []
  for (const t of ['Eins', 'Zwei', 'Drei']) ids.push(idOf(await a.form(`/p/${pid}/docs`, { kind: 'text', title: t })))
  const order = async () => [...(await text(a, `/p/${pid}`)).matchAll(/class="pitem" data-id="([a-f0-9]+)"/g)].map(m => ids.indexOf(m[1]))
  assert.deepEqual(await order(), [0, 1, 2])
  assert.equal((await a.form(`/p/${pid}/move`, { doc: ids[2], vor: ids[0] })).status, 204)
  assert.deepEqual(await order(), [2, 0, 1])
  assert.equal((await a.form(`/p/${pid}/move`, { doc: ids[2], vor: '' })).status, 204)
  assert.deepEqual(await order(), [0, 1, 2])
  assert.equal((await a.form(`/p/${pid}/move`, { doc: ids[0], vor: 'gibtsnicht' })).status, 409)
  assert.equal((await b.form(`/p/${pid}/move`, { doc: ids[0], vor: '' })).status, 404)
  assert.deepEqual(await order(), [0, 1, 2])
})

test('Import landet im gewählten Projekt, nicht in fremden', async () => {
  const pid = idOf(await a.form('/projekte', { title: 'Importprojekt' }))
  const imp = (s, p) => s.req('/import', { method: 'POST', headers: { 'x-filename': 'Notiz.md', 'x-projekt': p, 'content-type': 'application/octet-stream' }, body: '# Hallo Import' })
  assert.ok((await imp(a, pid)).ok)
  assert.match(await text(a, `/p/${pid}`), /class="pitem"[\s\S]*Notiz/)
  assert.equal((await imp(b, pid)).status, 404)
})
