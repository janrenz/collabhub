// Projekte: mehrere Assets zusammen, Rechte über die Mitgliedschaft, Übersicht, MCP, Buzz-Kanal, Papierkorb
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { schnorr } from '@noble/curves/secp256k1.js'
import { startServer, session, loginLink, mcpClient } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())

const idOf = r => r.headers.get('location').split('/').pop().split('?')[0]
const personId = async (web, name) => { const html = await (await web.req('/personen')).text(); return new RegExp(`<option value="([a-f0-9]+)">${name}`).exec(html)?.[1] }

test('Web: Projekt anlegen, Assets darin, Mitglieder erben Zugriff und verlieren ihn wieder', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna Projekt'))
  const ben = await session(srv, await loginLink(srv.base, 'Ben Projekt'))
  let r = await anna.form('/projekte', { title: 'Projektwoche Klima', description: 'Alles zur Woche' })
  assert.equal(r.status, 303)
  const pid = idOf(r)
  assert.match(pid, /^[a-f0-9]{16}$/)
  // Neues Asset direkt im Projekt, ein vorhandenes dazulegen
  r = await anna.form(`/p/${pid}/docs`, { kind: 'sheet', title: 'Budget Klima' })
  const sheet = idOf(r)
  const loose = await anna.create('text', 'Ablaufplan Klima')
  assert.equal((await anna.form(`/p/${pid}/add`, { doc: loose })).status, 303)
  let page = await (await anna.req(`/p/${pid}`)).text()
  assert.ok(page.indexOf('Budget Klima') < page.indexOf('Ablaufplan Klima'), 'Reihenfolge wie angelegt')
  // Editor kennt das Projekt (Zurück führt dorthin)
  assert.match(await (await anna.req(`/d/${sheet}`)).text(), new RegExp(`"project":\\{"id":"${pid}"`))
  // Projekte haben eine eigene Seite; unter Assets stehen alle Assets, mit dem Projekt auf der Kachel
  const plist = await (await anna.req('/projekte')).text()
  assert.match(plist, /class="tile ptile"[\s\S]*2 Assets[\s\S]*Projektwoche Klima/)
  const home = await (await anna.req('/assets?seite=1')).text()
  assert.doesNotMatch(home, /class="tile ptile"/, 'keine Projektkarten unter Assets')
  assert.match(home, /Ablaufplan Klima[\s\S]*?class="small tile-acc tile-proj"[^>]*>[\s\S]*?Projektwoche Klima/)

  // Ben ist (noch) kein Mitglied
  assert.equal((await ben.req(`/p/${pid}`)).status, 404)
  assert.equal((await ben.req(`/d/${sheet}`)).status, 404)
  // Anna fügt Ben hinzu → Zugriff auf alle Assets
  const benId = await personId(anna, 'Ben Projekt') || (await (async () => { const h = await (await anna.req(`/p/${pid}`)).text(); return /<option value="([a-f0-9]+)">Ben Projekt/.exec(h)?.[1] })())
  assert.ok(benId, 'Ben steht in der Auswahl')
  await anna.form(`/p/${pid}/settings`, { add: benId })
  assert.equal((await ben.req(`/p/${pid}`)).status, 200)
  assert.equal((await ben.req(`/d/${sheet}`)).status, 200)
  assert.equal((await ben.req(`/d/${loose}`)).status, 200)
  // Mitglieder dürfen anlegen, aber nicht verwalten und fremde Assets nicht herausnehmen
  r = await ben.form(`/p/${pid}/docs`, { kind: 'board', title: 'Bens Skizze' })
  const board = idOf(r)
  assert.equal((await anna.req(`/d/${board}`)).status, 200, 'Anna erbt Zugriff auf Bens Asset')
  assert.equal((await ben.form(`/p/${pid}/settings`, { title: 'Übernommen' })).status, 403)
  r = await ben.form(`/p/${pid}/remove`, { doc: sheet })
  assert.match(r.headers.get('location'), /fehler=/)
  // Reihenfolge ändern
  await anna.form(`/p/${pid}/move`, { doc: loose, dir: 'up' })
  page = await (await anna.req(`/p/${pid}`)).text()
  assert.ok(page.indexOf('Ablaufplan Klima') < page.indexOf('Budget Klima'))
  // Herausnehmen (Projektbesitzerin) löscht nichts, nimmt aber den geerbten Zugriff
  // Erst Rechte-Vorschau: Ben verliert Zugriff; nichts passiert ohne Bestätigung
  r = await anna.form(`/p/${pid}/remove`, { doc: loose })
  assert.equal(r.status, 200)
  const conf = await r.text()
  assert.match(conf, /Verlieren Zugriff[\s\S]*Ben Projekt/)
  assert.match(conf, /name="bestaetigt" value="1"/)
  assert.equal((await ben.req(`/d/${loose}`)).status, 200, 'ohne Bestätigung unverändert')
  await anna.form(`/p/${pid}/remove`, { doc: loose, bestaetigt: '1' })
  assert.equal((await ben.req(`/d/${loose}`)).status, 404)
  assert.equal((await anna.req(`/d/${loose}`)).status, 200)
  // Mitglied entfernen
  await anna.form(`/p/${pid}/settings`, { remove: benId })
  assert.equal((await ben.req(`/d/${sheet}`)).status, 404)
  assert.equal((await ben.req(`/d/${board}`)).status, 200, 'eigenes Asset bleibt erreichbar')
})

test('Papierkorb: Projekt löschen nimmt geerbte Rechte, Assets bleiben; Wiederherstellen und endgültig', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna Korb'))
  const ben = await session(srv, await loginLink(srv.base, 'Ben Korb'))
  const pid = idOf(await anna.form('/projekte', { title: 'Korbprojekt' }))
  const doc = idOf(await anna.form(`/p/${pid}/docs`, { kind: 'text', title: 'Korbtext' }))
  await anna.form(`/p/${pid}/settings`, { team: '1' })
  assert.equal((await ben.req(`/d/${doc}`)).status, 200, 'für alle offen')
  let r = await anna.form(`/p/${pid}/settings`, { delete: '1' })
  assert.match(r.headers.get('location'), /\/papierkorb\?neu=/)
  assert.equal((await ben.req(`/d/${doc}`)).status, 404)
  assert.equal((await anna.req(`/d/${doc}`)).status, 200, 'Asset bleibt')
  assert.match(await (await anna.req('/papierkorb')).text(), /Korbprojekt/)
  assert.equal((await ben.form(`/papierkorb/projekt/${pid}`, { aktion: 'wiederherstellen' })).status, 404)
  await anna.form(`/papierkorb/projekt/${pid}`, { aktion: 'wiederherstellen' })
  assert.equal((await ben.req(`/d/${doc}`)).status, 200)
  await anna.form(`/p/${pid}/settings`, { delete: '1' })
  r = await anna.form(`/papierkorb/projekt/${pid}`, { aktion: 'endgueltig', confirm: '1' })
  assert.equal(r.status, 303)
  assert.equal((await anna.req(`/p/${pid}`)).status, 404)
  assert.equal((await anna.req(`/d/${doc}`)).status, 200, 'Asset überlebt das endgültige Löschen')
  assert.doesNotMatch(await (await anna.req(`/d/${doc}`)).text(), /"project":/)
})

test('MCP: project_create, create mit projekt, project_get mit Kurzinhalt, project_add, list-Filter', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna MCP'))
  const call = mcpClient(srv, await anna.agentKey('Projektagent'))
  let r = await call('project_create', { titel: 'Agentenprojekt', beschreibung: 'Test', mitglieder: ['admin@schule.example'] })
  assert.equal(r.isError, false, r.text)
  const pid = r.json.id
  assert.deepEqual(r.json.mitglieder, ['Test Admin'])
  assert.equal((await call('project_create', { titel: 'X', mitglieder: ['niemand@x.example'] })).isError, true)
  r = await call('create', { kind: 'text', title: 'Konzept', markdown: '# Konzept\n\nDas Ziel ist Klarheit.', projekt: pid })
  assert.equal(r.isError, false, r.text)
  const text = r.json.id
  const other = (await call('create', { kind: 'sheet', title: 'Zahlen', cells: { A1: 'Summe', B1: '=1+2' } })).json.id
  r = await call('project_add', { id: other, projekt: pid })
  assert.equal(r.json.projekt.id, pid)
  r = await call('project_get', { id: pid })
  assert.deepEqual(r.json.assets.map(a => a.titel), ['Konzept', 'Zahlen'])
  assert.match(r.json.assets[0].kurz, /Das Ziel ist Klarheit/)
  assert.match(r.json.link, new RegExp(`/p/${pid}$`))
  r = await call('list', { projekt: pid })
  assert.equal(r.json.gesamt, 2)
  assert.equal((await call('read', { id: text })).json.projekt.id, pid)
  assert.equal((await call('project_list')).json.projekte.some(p => p.id === pid), true)
  // Admin (Mitglied) sieht die Assets über das Projekt
  const admin = await session(srv)
  assert.equal((await admin.req(`/d/${text}`)).status, 200)
  // update: Mitglied entfernen; fremdes Projekt nicht änderbar
  r = await call('project_update', { id: pid, titel: 'Agentenprojekt 2', entfernen: ['admin@schule.example'] })
  assert.equal(r.json.titel, 'Agentenprojekt 2'); assert.deepEqual(r.json.mitglieder, [])
  assert.equal((await admin.req(`/d/${text}`)).status, 404)
  r = await call('project_add', { id: other })
  assert.equal(r.json.projekt, null)
  assert.equal((await call('project_get', { id: pid })).json.assets.length, 1)
  assert.equal((await call('project_get', { id: 'ffffffffffffffff' })).isError, true)
})

// Buzz: Kanal ↔ Projekt 1:1
const hex = b => Buffer.from(b).toString('hex')
const RELAY = 'wss://udslab.communities.buzz.xyz'
const CH = '11111111-2222-3333-4444-555555555555'
async function nostrUser (name) {
  const web = await session(srv, await loginLink(srv.base, name))
  const sk = schnorr.utils.randomSecretKey(); const pubkey = hex(schnorr.getPublicKey(sk))
  const login = async () => {
    const ch = await (await fetch(srv.base + '/api/nostr/challenge')).json()
    const at = Math.floor(Date.now() / 1000); const tags = [['d', 'collabhub-login']]; const content = JSON.stringify({ challenge: ch.challenge, origin: ch.origin })
    const id = crypto.createHash('sha256').update(JSON.stringify([0, pubkey, at, 30078, tags, content])).digest('hex')
    const ev = { id, pubkey, created_at: at, kind: 30078, tags, content, sig: hex(schnorr.sign(Buffer.from(id, 'hex'), sk)) }
    return (await fetch(srv.base + '/api/nostr/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: ev, secret: ch.secret }) })).json()
  }
  const first = await login()
  await web.form('/nostr/verbinden', { r: new URL(first.link).searchParams.get('r'), als: 'ich' })
  const { token } = await login()
  const api = (p, opts = {}) => fetch(srv.base + p, { ...opts, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', ...(opts.headers || {}) } })
  return { pubkey, api, web }
}

test('Buzz: Kanal mit Projekt verbinden, neue Artefakte landen darin, Mitglieder werden abgeglichen', async () => {
  const anna = await nostrUser('Anna Buzz')
  const ben = await nostrUser('Ben Buzz')
  const q = `relay=${encodeURIComponent(RELAY)}&channel=${CH}`
  // vorher schon ein Artefakt im Kanal
  const before = await (await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, kind: 'text', title: 'Vorher' }) })).json()
  assert.equal((await (await anna.api('/api/buzz/project?' + q)).json()).project, null)
  let r = await anna.api('/api/buzz/project', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, title: 'Kanalprojekt' }) })
  assert.equal(r.status, 201)
  const pr = await r.json()
  assert.equal(pr.count, 1, 'loses Artefakt des Kanals zieht mit')
  // zweites Projekt für denselben Kanal geht nicht
  assert.equal((await anna.api('/api/buzz/project', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, title: 'Doppelt' }) })).status, 409)
  const neu = await (await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, kind: 'board', title: 'Danach' }) })).json()
  assert.equal((await (await anna.api('/api/buzz/project?' + q)).json()).project.count, 2)
  // Abgleich: Ben wird Projektmitglied und sieht beide
  const m = await (await anna.api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, pubkeys: [anna.pubkey, ben.pubkey] }) })).json()
  assert.equal(m.project, true)
  assert.equal((await ben.web.req(`/p/${pr.id}`)).status, 200)
  assert.equal((await ben.web.req(`/d/${neu.id}`)).status, 200)
  assert.equal((await ben.web.req(`/d/${before.id}`)).status, 200)
  // Ben verlässt den Kanal → kein Zugriff mehr über das Projekt
  await anna.api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, pubkeys: [anna.pubkey] }) })
  assert.equal((await ben.web.req(`/p/${pr.id}`)).status, 404)
  // Projektseite zeigt den Kanal
  assert.match(await (await anna.web.req(`/p/${pr.id}`)).text(), new RegExp(CH))
})

test('Projekt als ZIP exportieren und als Vorlage kopieren (Web und MCP)', async () => {
  const { unzipSync, strFromU8 } = await import('fflate')
  const anna = await session(srv, await loginLink(srv.base, 'Anna Export'))
  const ben = await session(srv, await loginLink(srv.base, 'Ben Export'))
  const call = mcpClient(srv, await anna.agentKey('Exportagent'))
  const pid = (await call('project_create', { titel: 'Export/Projekt: Test' })).json.id
  await call('create', { kind: 'text', title: 'Konzept', markdown: '# Konzept\n\nInhalt A', projekt: pid })
  await call('create', { kind: 'sheet', title: 'Zahlen', cells: { A1: 'x', B1: '=1+2' }, projekt: pid })
  await call('create', { kind: 'slides', title: 'Vortrag', projekt: pid })
  await call('create', { kind: 'board', title: 'Skizze', elements: [{ type: 'sticky', x: 0, y: 0, text: 'Idee' }], projekt: pid })
  // ZIP: Ordner mit Projektnamen, nummerierte Dateien, LIESMICH
  let r = await anna.req(`/p/${pid}/export.zip`)
  assert.equal(r.status, 200)
  assert.match(r.headers.get('content-type'), /zip/)
  const files = unzipSync(new Uint8Array(await r.arrayBuffer()))
  const names = Object.keys(files).sort()
  assert.deepEqual(names, ['ExportProjekt Test/01 Konzept.md', 'ExportProjekt Test/02 Zahlen.xlsx', 'ExportProjekt Test/03 Vortrag.pptx', 'ExportProjekt Test/04 Skizze.excalidraw', 'ExportProjekt Test/LIESMICH.md'].sort())
  assert.match(strFromU8(files['ExportProjekt Test/01 Konzept.md']), /Inhalt A/)
  assert.equal(strFromU8(files['ExportProjekt Test/02 Zahlen.xlsx'].slice(0, 2)), 'PK')
  assert.match(strFromU8(files['ExportProjekt Test/LIESMICH.md']), /## Assets \(4\)[\s\S]*Konzept/)
  assert.equal((await ben.req(`/p/${pid}/export.zip`)).status, 404, 'kein Mitglied, kein Export')
  assert.match((await call('project_export', { id: pid })).json.zip, new RegExp(`/p/${pid}/export\\.zip$`))
  // Kopie im Web: neue ID, gleiche Reihenfolge, Kopien statt Verweise
  r = await anna.form(`/p/${pid}/copy`, { title: 'Vorlage Klima' })
  const cid = r.headers.get('location').split('/').pop()
  assert.notEqual(cid, pid)
  const got = (await call('project_get', { id: cid })).json
  assert.equal(got.titel, 'Vorlage Klima')
  assert.deepEqual(got.assets.map(a => a.titel), ['Konzept', 'Zahlen', 'Vortrag', 'Skizze'])
  const orig = (await call('project_get', { id: pid })).json.assets.map(a => a.id)
  assert.equal(got.assets.some(a => orig.includes(a.id)), false)
  assert.match(got.assets[0].kurz, /Inhalt A/)
  // Kopie per MCP; Mitglieder kommen nicht mit
  await call('project_update', { id: pid, hinzufuegen: ['admin@schule.example'] })
  r = await call('project_copy', { id: pid })
  assert.equal(r.json.titel, 'Export/Projekt: Test (Kopie)'); assert.equal(r.json.kopiert, 4); assert.deepEqual(r.json.mitglieder, [])
})
