// Ordner in Projekten: eine Ebene, Rechte bleiben die des Projekts, Löschen erhält die Assets, MCP, ZIP, Kopie
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { startServer, session, loginLink, mcpClient } from './helpers.mjs'

let srv, a
before(async () => { srv = await startServer(); a = await session(srv, await loginLink(srv.base, 'Anna Ordner')) })
after(() => srv?.stop())
const loc = r => r.headers.get('location')
const html = async (s, p) => (await s.req(p)).text()
const projekt = async t => new URL(loc(await a.form('/projekte', { title: t })), srv.base).pathname
const ordner = async (p, t, s = a) => /#ordner-([a-f0-9]+)$/.exec(loc(await s.form(`${p}/ordner`, { title: t })))[1]
const asset = async (p, t, o = '') => /\/d\/([a-f0-9]+)/.exec(loc(await a.form(`${p}/docs`, { kind: 'text', title: t, ordner: o })))[1]
const fehler = r => decodeURIComponent(/fehler=(.*)$/.exec(loc(r))?.[1] || '')

test('Anlegen, hineinlegen, eigene Adresse, umbenennen, sortieren', async () => {
  const p = await projekt('Woche'); const o = await ordner(p, 'Stationen'); const o2 = await ordner(p, 'Eltern')
  const d1 = await asset(p, 'Freies Asset'); const d2 = await asset(p, 'Im Ordner', o)
  let h = await html(a, p)
  assert.ok(h.includes('Freies Asset') && !/class="tile-title">Im Ordner/.test(h))
  assert.match(h, /Assets <span class="n">2</, 'Reiter zählt alle')
  h = await html(a, `${p}/o/${o}`)
  assert.match(h, /<title>Stationen · Woche · CollabHub/); assert.match(h, /class="tile-title">Im Ordner/); assert.ok(!/class="tile-title">Freies/.test(h))
  assert.match(await html(a, `/d/${d2}`), new RegExp(`"ordner":\\{"id":"${o}"`))
  assert.match(loc(await a.form(`${p}/ablegen`, { doc: d1, ordner: o })), new RegExp(`verschoben=${d1}`))
  h = await html(a, `${p}/o/${o}`); assert.ok(h.indexOf('Im Ordner') < h.indexOf('Freies Asset'))
  await a.form(`${p}/move`, { doc: d1, dir: 'up', ordner: o })
  h = await html(a, `${p}/o/${o}`); assert.ok(h.indexOf('tile-title">Freies Asset') < h.indexOf('tile-title">Im Ordner'))
  assert.match(fehler(await a.form(`${p}/ordner`, { title: 'stationen' })), /gibt es hier schon/)
  assert.match(fehler(await a.form(`${p}/ordner`, { title: '  ' })), /Namen/)
  await a.form(`${p}/o/${o}`, { title: 'Posten' }); assert.match(await html(a, p), /Posten/)
  await a.form(`${p}/o/${o2}`, { dir: 'up' }); h = await html(a, p); assert.ok(h.indexOf('>Eltern<') < h.indexOf('>Posten<'))
  assert.equal((await a.form(`${p}/o/${o}`, { vor: o2 })).status, 204); h = await html(a, p); assert.ok(h.indexOf('>Posten<') < h.indexOf('>Eltern<'))
  // in einen neuen Ordner verschieben
  await a.form(`${p}/ablegen`, { doc: d1, ordner: 'neu', title: 'Fotos', von: o }); assert.match(await html(a, p), />Fotos</)
  // ZIP und Kopie
  const z = unzipSync(new Uint8Array(await (await a.req(`${p}/export.zip`)).arrayBuffer()))
  assert.ok(z['Woche/Posten/01 Im Ordner.md']); assert.ok(z['Woche/Fotos/01 Freies Asset.md']); assert.match(strFromU8(z['Woche/LIESMICH.md']), /### Posten\n\n- \[Im Ordner\]\(Posten\/01%20Im%20Ordner\.md\)/)
  const k = loc(await a.form(`${p}/copy`, { title: 'Kopie' })); h = await html(a, k); assert.match(h, /1 Asset[^]*1 Asset/); assert.match(h, />Posten</)
})

test('Löschen erhält die Assets; aus dem Projekt nehmen löst auch den Ordner', async () => {
  const p = await projekt('Weg'); const o = await ordner(p, 'Alt'); const d = await asset(p, 'Bleibt', o)
  await a.form(`${p}/o/${o}`, { delete: '1' })
  assert.match(await html(a, p), /class="tile-title">Bleibt/); assert.equal((await a.req(`/d/${d}`)).status, 200)
  assert.match(fehler(await a.req(`${p}/o/${o}`)), /nicht mehr/)
  const o2 = await ordner(p, 'Neu'); await a.form(`${p}/ablegen`, { doc: d, ordner: o2 })
  await a.form(`${p}/remove`, { doc: d, bestaetigt: '1' }); await a.form(`${p}/add`, { doc: d, bestaetigt: '1' })
  assert.match(await html(a, p), /class="tile-title">Bleibt/)
})

test('Rechte: Fremde kommen nicht hinein, fremde Ordner und Assets zählen nicht', async () => {
  const p = await projekt('Privat'); const o = await ordner(p, 'Geheim'); const d = await asset(p, 'Dok', o)
  const b = await session(srv, await loginLink(srv.base, 'Ben Fremd'))
  assert.equal((await b.req(`${p}/o/${o}`)).status, 404)
  for (const [u, f] of [['/ordner', { title: 'X' }], [`/o/${o}`, { delete: '1' }], ['/ablegen', { doc: d, ordner: '' }]]) assert.equal((await b.form(p + u, f)).status, 404)
  const q = await projekt('Zweites'); const e = await asset(q, 'Fremdordner', o)
  assert.match(await html(a, q), /class="tile-title">Fremdordner/, 'Ordner eines anderen Projekts wird ignoriert')
  assert.match(fehler(await a.form(`${q}/ablegen`, { doc: e, ordner: o })), /nicht mehr/)
  assert.match(fehler(await a.form(`${q}/ablegen`, { doc: d, ordner: '' })), /mindestens/)
})

test('MCP: Ordner anlegen, Assets hineinlegen, lesen, auflösen', async () => {
  const call = mcpClient(srv, await a.agentKey('Ordneragent'))
  const pid = (await call('project_create', { titel: 'Agentenprojekt' })).json.id
  const t1 = (await call('create', { kind: 'text', title: 'Eins', projekt: pid })).json.id
  let r = await call('project_folder', { id: pid, aktion: 'anlegen', name: 'Material', assets: [t1] })
  assert.equal(r.json.ordner[0].assets, 1); assert.match(r.json.link, /\/p\/[a-f0-9]+\/o\/[a-f0-9]+$/)
  const t2 = (await call('create', { kind: 'text', title: 'Zwei', projekt: pid, ordner: 'material' })).json.id
  r = await call('project_get', { id: pid }); assert.deepEqual(r.json.assets.map(x => x.ordner?.name), ['Material', 'Material'])
  assert.equal((await call('read', { id: t2 })).json.projekt.ordner.name, 'Material')
  await call('project_folder', { id: pid, aktion: 'herausnehmen', assets: [t2] })
  await call('project_add', { id: t2, projekt: pid, ordner: 'Material' })
  assert.equal((await call('project_get', { id: pid })).json.ordner[0].assets, 2)
  for (const args of [{ aktion: 'anlegen', name: 'material' }, { aktion: 'umbenennen', ordner: 'Fehlt', name: 'X' }, { aktion: 'hineinlegen', ordner: 'Material', assets: ['x'] }, { aktion: 'loeschen' }, { aktion: 'anlegen' }]) assert.ok((await call('project_folder', { id: pid, ...args })).isError, JSON.stringify(args))
  assert.ok((await call('create', { kind: 'text', title: 'X', ordner: 'Material' })).isError)
  assert.equal((await call('project_folder', { id: pid, aktion: 'loeschen', ordner: 'Material' })).json.assets_jetzt_direkt_im_projekt, 2)
  assert.equal((await call('project_get', { id: pid })).json.assets.length, 2)
})
