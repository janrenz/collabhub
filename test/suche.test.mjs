// Suche: Vergleich, Reihenfolge, Ausschnitt, Markierung und die Schnellsuche mit Rechten
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink, mcpClient } from './helpers.mjs'
import { worte, falte, rang, markiert, ausschnitt, ohneMarkdown } from '../shared/suche.js'

let srv, a, b
before(async () => { srv = await startServer(); a = await session(srv, await loginLink(srv.base, 'Suche Anna')); b = await session(srv, await loginLink(srv.base, 'Suche Ben')) })
after(() => srv?.stop())
const r = (q, t, x = '') => rang(worte(q), falte(t), falte(x))
const schnell = async (s, q, inhalt = 1) => (await s.req(`/api/schnell?q=${encodeURIComponent(q)}&inhalt=${inhalt}`)).json()
const gruppe = (d, id) => d.gruppen.find(g => g.id === id)

test('Vergleich: Reihenfolge der Wörter, Umlaute, Akzente und ß egal; alle Wörter nötig', () => {
  assert.ok(r('bauen filter', 'Filter bauen') >= 0)
  assert.equal(r('padagogisch', 'Pädagogischer Tag'), 0)
  assert.ok(r('strasse', 'Straßenfest') >= 0); assert.ok(r('cafe', 'Das Café') >= 0)
  assert.equal(r('filter wasser', 'Filter bauen'), -1); assert.equal(r('', 'x'), -1)
  assert.deepEqual([r('wasser', 'Wasserverbrauch'), r('wasser', 'Woche Wasser'), r('wasser', 'Abwasser'), r('wasser', 'Brief', 'Thema Wasser')], [0, 1, 2, 3])
})
test('Markierung am Originaltext, alles maskiert', () => {
  assert.equal(markiert('Pädagogischer Tag', 'padago tag'), '<mark>Pädago</mark>gischer <mark>Tag</mark>')
  assert.equal(markiert('Pa\u0308dagogik', 'pada'), '<mark>Pa\u0308da</mark>gogik')
  assert.equal(markiert('Maß & <b>', 'mass'), '<mark>Maß</mark> &amp; &lt;b&gt;')
  assert.equal(markiert('aaa', 'a aa'), '<mark>aaa</mark>')
  assert.equal(markiert('a.b', '.'), 'a<mark>.</mark>b')
})
test('Ausschnitt: kein Markdown, Treffer weit vorn', () => {
  const t = '# Brief\n\nLiebe Eltern, **im Jahrgang 7** beginnt unsere [Projektwoche](https://x.example) zum Thema *Wasser* und `mehr`.\n- [ ] Punkt'
  const s = ausschnitt(t, worte('wasser'))
  assert.doesNotMatch(s, /[*`#[\]]/); assert.ok(s.indexOf('Wasser') <= 30, s); assert.match(s, /^… /)
  assert.equal(ohneMarkdown('| A | B |\n|---|---|\n| 1 | 2_x_3 |'), 'A B 1 2_x_3')
  assert.match(ausschnitt('siehe [Bild](https://x.example/wasser.png)', worte('wasser')), /wasser/)
  // Lange Texte, Treffer hinten, mit vielen Umlauten davor
  assert.match(ausschnitt('äöüß '.repeat(5000) + 'Quelle hier', worte('quelle')), /Quelle hier$/)
})
test('Schnellsuche: Projekte, Inhalte, Reihenfolge, Skills getrennt, nur Sichtbares', async () => {
  const pid = (await a.form('/projekte', { title: 'Pädagogischer Tag' })).headers.get('location').split('/').pop()
  const mcp = mcpClient(srv, await a.agentKey('Zeisigagent'))
  await mcp('create', { kind: 'text', title: 'Brief', markdown: 'Der **Zeisig** singt' }); await a.create('text', 'Vom Zeisig'); await a.create('text', 'Zeisig <b>'); await a.create('skill', 'Zeisig zählen')
  assert.deepEqual(gruppe(await schnell(a, 'padagogischer'), 'projekte').zeilen.map(z => z.href), [`/p/${pid}`])
  const d = await schnell(a, 'zeisig')
  assert.deepEqual(gruppe(d, 'assets').zeilen.map(z => /<b>(.*?)<\/b>/.exec(z.html)[1].replace(/<\/?mark>/g, '')), ['Zeisig &lt;b&gt;', 'Vom Zeisig', 'Brief'])
  assert.match(gruppe(d, 'assets').zeilen[2].html, /Der <mark>Zeisig<\/mark> singt/)
  assert.equal(gruppe(d, 'skills').zahl, 1); assert.equal(gruppe(d, 'agenten').zahl, 1)
  assert.equal(gruppe(await schnell(a, 'zeisig', 0), 'assets').zahl, 2, 'ohne Inhalt nur Titel')
  assert.equal((await schnell(b, 'zeisig')).gruppen.reduce((n, g) => n + g.zahl, 0), 0); assert.equal((await schnell(b, 'padagogischer')).gruppen[0].zahl, 0)
  assert.equal((await fetch(srv.base + '/api/schnell?q=zeisig', { redirect: 'manual' })).status, 302)
  const seite = await (await a.req('/suche?q=padagogischer')).text()
  assert.match(seite, new RegExp(`href="/p/${pid}"><mark>Pädagogischer</mark> Tag`)); assert.match(seite, /1 Treffer für/)
})
test('Zuletzt geöffnet: vom Server, entzogene Assets fehlen', async () => {
  const id = await a.create('text', 'Gerade offen'); await a.form(`/d/${id}/x`, {}); await a.req('/d/' + id)
  const { zuletzt } = await (await a.req('/api/schnell')).json()
  assert.equal(zuletzt[0].href, '/d/' + id); assert.equal(zuletzt[0].art, 'assets')
  assert.equal((await (await b.req('/api/schnell')).json()).zuletzt.length, 0)
})
test('MCP search: Wörter in beliebiger Reihenfolge, Umlaute egal, Ausschnitt bleibt Quelltext', async () => {
  const mcp = mcpClient(srv, await a.agentKey('Sucher'))
  await mcp('create', { kind: 'text', title: 'Übung', markdown: 'Heute **Gänse** zählen' })
  const h = await mcp('search', { query: 'zahlen ganse' })
  assert.equal(h.json.treffer.length, 1); assert.match(h.json.treffer[0].ausschnitt, /\*\*Gänse\*\*/)
})
