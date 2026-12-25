// Favoriten (Stern) für Assets und Projekte: umschalten, Seitenleiste, Filter, Rechte, Papierkorb, Übernahme der Anheftungen
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const fresh = async name => { const s = await session(srv, await loginLink(srv.base, name)); await s.form('/los/fertig', { skip: '1' }); return s }
const idOf = r => r.headers.get('location').split('/').pop().split('?')[0]
const text = async (s, p) => (await s.req(p)).text()
const side = html => (html.split('<aside class="sbar"')[1] || '').split('</aside>')[0]
const favs = html => (side(html).split('class="sbar-favs"')[1] || '').split('</nav>')[0]
const main = html => html.split('<main')[1].split('</main>')[0]
const js = (s, p, data) => s.req(p, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data) })

test('Assets und Projekte gemischt, neueste zuerst; Antwort für das Skript enthält die Leiste', async () => {
  const a = await fresh('Fav Anna')
  const pid = idOf(await a.form('/projekte', { title: 'Fav Projekt' })); const did = await a.create('sheet', 'Fav Tabelle')
  await a.form(`/p/${pid}/favorit`, { an: '1' })
  const r = await js(a, `/d/${did}/favorit`, { an: '1', cur: `/p/${pid}` }); const j = await r.json()
  assert.equal(j.an, true)
  assert.match(j.leiste, /Fav Tabelle[\s\S]*Fav Projekt[\s\S]*Weitere Projekte/)
  assert.match(j.leiste, new RegExp(`href="/p/${pid}" aria-current="page"`))
  assert.match(favs(await text(a, '/assets')), /Fav Tabelle[\s\S]*Fav Projekt/)
  // Noch einmal an=1 ändert nichts (zwei offene Tabs), an=0 löst
  assert.equal((await (await js(a, `/d/${did}/favorit`, { an: '1' })).json()).an, true)
  assert.equal((await (await js(a, `/d/${did}/favorit`, { an: '0' })).json()).an, false)
  assert.doesNotMatch(favs(await text(a, '/')), /Fav Tabelle/)
})

test('Filter „Favoriten“ mit anderen Filtern, leerer Zustand, Stern im Editor und im Menü', async () => {
  const a = await fresh('Fav Bea')
  const t = await a.create('text', 'Mit Stern'); const s = await a.create('sheet', 'Stern Tabelle'); await a.create('text', 'Ohne Stern')
  assert.match(await text(a, '/assets?fav=1'), /Noch keine Favoriten[\s\S]*Alle Assets zeigen/)
  await a.form(`/d/${t}/favorit`, { an: '1' }); await a.form(`/d/${s}/favorit`, { an: '1' })
  let m = main(await text(a, '/assets?fav=1'))
  assert.match(m, /name="fav" value="1"[^>]* checked/); assert.match(m, /Mit Stern/); assert.match(m, /Stern Tabelle/); assert.doesNotMatch(m, /Ohne Stern/)
  assert.match(m, /Aus Favoriten entfernen<\/span>/)
  m = main(await text(a, '/assets?fav=1&art=sheet'))
  assert.match(m, /Stern Tabelle/); assert.doesNotMatch(m, /Mit Stern/)
  assert.match(main(await text(a, '/assets?fav=1&art=board')), /Nichts passt/)
  assert.match(await text(a, `/d/${t}`), /"fav":true/)
})

test('Persönlich und nur mit Zugriff; im Papierkorb ausgeblendet und danach wieder da', async () => {
  const a = await fresh('Fav Cem'); const b = await fresh('Fav Dora')
  const d = await a.create('text', 'Geteilter Favorit')
  assert.equal((await b.form(`/d/${d}/favorit`, {})).status, 404)
  await a.form(`/d/${d}/settings`, { team: '1' })
  await b.form(`/d/${d}/favorit`, {})
  assert.match(favs(await text(b, '/')), /Geteilter Favorit/); assert.equal(favs(await text(a, '/')), '')
  await a.form(`/d/${d}/settings`, { delete: '1' })
  assert.doesNotMatch(await text(b, '/'), /Geteilter Favorit/)
  await a.form(`/papierkorb/${d}`, { aktion: 'wiederherstellen' })
  assert.match(favs(await text(b, '/')), /Geteilter Favorit/)
})

test('Mehr als acht Favoriten klappen auf; Rücksprung nur auf eigene Seiten', async () => {
  const a = await fresh('Fav Emil'); let d
  for (let i = 1; i <= 9; i++) { d = await a.create('text', `Nummer ${i}`); await a.form(`/d/${d}/favorit`, {}) }
  const f = favs(await text(a, '/'))
  assert.equal((f.match(/class="fav-mehr"/g) || []).length, 1)
  assert.match(f, /class="fav-mehr"[\s\S]*Nummer 1</); assert.match(f, /Alle anzeigen/)
  const ort = async referer => (await a.req(`/d/${d}/favorit`, { method: 'POST', headers: { referer, 'content-type': 'application/x-www-form-urlencoded' }, body: 'an=1' })).headers.get('location')
  assert.equal(await ort(`${srv.base}/assets?fav=1&art=text`), '/assets?fav=1&art=text')
  assert.equal(await ort('https://boese.example/x'), `/d/${d}`)
  assert.equal(await ort(`${srv.base}//boese.example/x`), `/d/${d}`)
})

test('Speicher: Anheftungen werden Favoriten, an der Grenze fällt nichts heraus, Gelöschtes zählt nicht mit', async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'collabhub-fav-'))
  const { db } = await import('../server/store.js'); const merken = await import('../server/merken.js')
  const s = db(); s.projects = { p1: {}, p2: {} }; s.docs = {}; s.pins = { ich: ['p1', 'p2'] }
  assert.deepEqual(merken.favoriten('ich').map(f => f.t + f.id), ['pp1', 'pp2'])
  s.docs.neu = {}
  assert.equal(merken.setzeFavorit('ich', 'd', 'neu'), true)
  assert.deepEqual(merken.favoriten('ich').map(f => f.id), ['neu', 'p1', 'p2'])
  for (let i = 0; i < merken.MAX_FAVORITEN; i++) s.docs['d' + i] = {}
  for (let i = 3; i < merken.MAX_FAVORITEN; i++) merken.setzeFavorit('ich', 'd', 'd' + i, true)
  assert.throws(() => merken.setzeFavorit('ich', 'd', 'd0', true), /Mehr als 500/)
  assert.ok(merken.istFavorit('ich', 'p', 'p2'), 'ältester bleibt')
  delete s.docs.d5
  assert.equal(merken.setzeFavorit('ich', 'd', 'd0', true), true)
  merken.forget('ich')
  assert.deepEqual(merken.favoriten('ich'), [])
})
