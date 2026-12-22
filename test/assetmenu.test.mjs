// „…“-Menü an jedem Asset: Aktionen in der Übersicht und auf der Projektseite, Projekt-Zuordnung, sicherer Rücksprung
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())

const loc = r => r.headers.get('location')
const menuOf = (html, id) => { const i = html.indexOf(`action="/d/${id}/copy"`); assert.ok(i > 0, 'Menü vorhanden'); const s = html.lastIndexOf('<details class="amenu">', i); return html.slice(s, html.indexOf('</div></details>', i)) }

test('Übersicht: jedes Asset hat ein Menü; Besitzer:in sieht Umbenennen, Papierkorb und Projekt', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna Menü'))
  const sheet = await anna.create('sheet', 'Menü Tabelle')
  await anna.form('/projekte', { title: 'Menü Projekt' })
  const home = await (await anna.req('/assets?seite=1')).text()
  const m = menuOf(home, sheet)
  assert.match(m, /aria-label="Aktionen für „Menü Tabelle“"/)
  assert.match(m, new RegExp(`href="/d/${sheet}\\?panel=share"`))
  assert.match(m, new RegExp(`href="/d/${sheet}/export.xlsx" download`))
  assert.match(m, new RegExp(`href="/d/${sheet}/export.csv" download`))
  assert.match(m, /Menü Projekt<\/option>/)
  assert.match(m, /Umbenennen/)
  assert.match(m, /In den Papierkorb/)
  assert.match(m, /name="back" value="\/assets"/)
  // Nachladen der Kacheln (Filter, Seiten) liefert dasselbe Menü
  const j = await (await anna.req('/api/docs?kind=sheet')).json()
  assert.match(j.html, new RegExp(`action="/d/${sheet}/projekt"`))
})

test('Geteiltes Asset: kein Umbenennen, kein Papierkorb, kein Hinzufügen; Route lehnt ab', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna Teilt'))
  const ben = await session(srv, await loginLink(srv.base, 'Ben Sieht'))
  const doc = await anna.create('text', 'Geteilter Menütext')
  await anna.form(`/d/${doc}/settings`, { team: '1' })
  const home = await (await ben.req('/assets?seite=1')).text()
  const m = menuOf(home, doc)
  assert.doesNotMatch(m, /Umbenennen|In den Papierkorb|Zu Projekt hinzufügen/)
  assert.match(m, /Herunterladen: Markdown/)
  assert.equal((await ben.form(`/d/${doc}/projekt`, { project: 'neu', back: '/' })).status, 403)
  assert.equal((await ben.form(`/d/${doc}/settings`, { title: 'Gekapert', back: '/' })).status, 403)
})

test('Zu Projekt hinzufügen (vorhandenes und neues), herausnehmen, umbenennen und Papierkorb mit Rücksprung', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna Ordnet'))
  const a = await anna.create('text', 'Ordnen A')
  const b = await anna.create('board', 'Ordnen B')
  const pid = loc(await anna.form('/projekte', { title: 'Ordnerprojekt' })).split('/').pop()
  // vorhandenes Projekt
  let r = await anna.form(`/d/${a}/projekt`, { project: pid, back: '/' })
  assert.equal(r.status, 303)
  assert.equal(loc(r), `/p/${pid}`)
  // in dasselbe Projekt nicht noch einmal, in ein anderes eigenes direkt; ein fremdes bleibt gesperrt
  assert.equal((await anna.form(`/d/${a}/projekt`, { project: pid })).status, 403)
  const zwei = loc(await anna.form('/projekte', { title: 'Zweitprojekt' })).split('/').pop()
  assert.equal(loc(await anna.form(`/d/${a}/projekt`, { project: zwei })), `/p/${zwei}`)
  assert.doesNotMatch(await (await anna.req(`/p/${pid}`)).text(), /Ordnen A/)
  const fremd = await session(srv, await loginLink(srv.base, 'Fremde Person'))
  const fp = loc(await fremd.form('/projekte', { title: 'Fremdprojekt' })).split('/').pop()
  assert.equal((await anna.form(`/d/${a}/projekt`, { project: fp })).status, 403)
  assert.equal(loc(await anna.form(`/d/${a}/projekt`, { project: pid })), `/p/${pid}`)
  // neues Projekt mit dem Titel des Assets
  r = await anna.form(`/d/${b}/projekt`, { project: 'neu', back: '/' })
  const neu = loc(r).split('/').pop()
  assert.notEqual(neu, pid)
  assert.match(await (await anna.req(`/p/${neu}`)).text(), /<h1>Ordnen B<\/h1>[\s\S]*Ordnen B/)
  // Projektseite: Menü mit Rücksprung zum Projekt und „Aus dem Projekt nehmen“
  const page = await (await anna.req(`/p/${pid}`)).text()
  const m = menuOf(page, a)
  assert.match(m, new RegExp(`name="back" value="/p/${pid}"`))
  assert.match(m, /Aus dem Projekt nehmen/)
  r = await anna.form(`/d/${a}/projekt`, { project: '', back: `/p/${pid}` })
  assert.equal(loc(r), `/p/${pid}`)
  assert.doesNotMatch(await (await anna.req(`/p/${pid}`)).text(), /<ol class="pitems">/)
  // Umbenennen: zurück zur Liste; fremde Ziele werden ignoriert
  r = await anna.form(`/d/${a}/settings`, { title: 'Ordnen A neu', back: '/' })
  assert.equal(loc(r), '/')
  r = await anna.form(`/d/${a}/settings`, { title: 'Ordnen A neu', back: 'https://boese.example/' })
  assert.equal(loc(r), `/d/${a}`)
  r = await anna.form(`/d/${a}/settings`, { title: 'Ordnen A neu', back: '//boese.example' })
  assert.equal(loc(r), `/d/${a}`)
  // Papierkorb (Soft Delete) mit Rücksprung zur Übersicht
  r = await anna.form(`/d/${a}/settings`, { delete: '1', back: '/' })
  assert.equal(loc(r), '/')
  assert.match(await (await anna.req('/papierkorb')).text(), /Ordnen A neu/)
})
