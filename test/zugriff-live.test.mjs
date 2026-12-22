// Zugriff gilt nicht nur beim Verbinden: Entziehen und Sperren trennen offene Live-Verbindungen (#72);
// öffentliche Links gelten im Papierkorb nicht (#73); Teilen nur mit Menschen, die es gibt (#80)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import WebSocket from 'ws'
import { startServer, session, loginLink } from './helpers.mjs'

let srv, anna, ben, benId
const state = async () => { await new Promise(resolve => setTimeout(resolve, 400)); return JSON.parse(fs.readFileSync(path.join(srv.dir, 'state.json'), 'utf8')) }
const personId = async name => Object.values((await state()).people).find(p => p.name === name)?.id
const live = async (who, id, pfad = 'ws') => {
  const ws = new WebSocket(srv.base.replace('http', 'ws') + `/${pfad}/${id}`, { headers: { cookie: who.cookie, origin: srv.base } })
  await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject) })
  const closed = new Promise(resolve => ws.on('close', code => resolve(code)))
  return { ws, closed }
}
const bald = (p, ms = 4000) => Promise.race([p, new Promise(resolve => setTimeout(() => resolve('offen'), ms))])

before(async () => {
  srv = await startServer({ LIVE_CHECK_MS: '300' })
  anna = await session(srv)
  ben = await session(srv, await loginLink(srv.base, 'Ben Live'))
  benId = await personId('Ben Live')
  assert.ok(benId)
})
after(() => srv?.stop())

test('Zugriff entzogen: Live-Verbindung und Huddle werden getrennt', async () => {
  const id = await anna.create('text', 'Geteilt')
  await anna.form(`/d/${id}/settings`, { add: benId })
  const a = await live(ben, id); const h = await live(ben, id, 'huddle')
  await anna.form(`/d/${id}/settings`, { remove: benId })
  assert.equal(await bald(a.closed), 4403)
  assert.equal(await bald(h.closed), 4403)
  await assert.rejects(live(ben, id), /403/)
})

test('Aus dem Projekt entfernt: Verbindung endet beim nächsten Prüfen', async () => {
  const pid = (await anna.form('/projekte', { title: 'Liveprojekt' })).headers.get('location').split('/').pop()
  await anna.form(`/p/${pid}/settings`, { add: benId })
  const id = (await anna.form(`/p/${pid}/docs`, { kind: 'text', title: 'Im Projekt' })).headers.get('location').split('/').pop()
  const a = await live(ben, id)
  await anna.form(`/p/${pid}/settings`, { remove: benId })
  assert.equal(await bald(a.closed), 4403)
})

test('Gesperrt: offene Verbindungen enden sofort', async () => {
  const id = await anna.create('text', 'Für alle')
  await anna.form(`/d/${id}/settings`, { team: '1' })
  const a = await live(ben, id)
  await anna.form(`/people/${benId}`, { block: '1' })
  assert.equal(await bald(a.closed), 4403)
  await anna.form(`/people/${benId}`, { block: '0' })
})

test('Wer Zugriff behält, bleibt verbunden', async () => {
  const id = await anna.create('text', 'Bleibt')
  const a = await live(anna, id)
  assert.equal(await bald(a.closed, 900), 'offen')
  a.ws.close()
})

test('Öffentlicher Link gilt im Papierkorb nicht, nach dem Wiederherstellen wieder', async () => {
  const id = await anna.create('text', 'Öffentlich')
  await anna.form(`/d/${id}/public`, { confirm: '1', days: '7' })
  const token = (await state()).docs[id].pub.token
  assert.equal((await fetch(`${srv.base}/s/${token}`)).status, 200)
  await anna.form(`/d/${id}/settings`, { delete: '1' })
  assert.equal((await fetch(`${srv.base}/s/${token}`)).status, 404)
  await anna.form(`/papierkorb/${id}`, { aktion: 'wiederherstellen' })
  assert.equal((await fetch(`${srv.base}/s/${token}`)).status, 200)
})

test('Teilen nur mit Menschen, die es gibt', async () => {
  const id = await anna.create('text', 'Liste')
  for (const add of ['gibtsnicht', '__proto__', 'constructor']) assert.equal((await anna.form(`/d/${id}/settings`, { add })).status, 400, add)
  assert.equal((await anna.form(`/d/${id}/settings`, { add: benId })).status, 303)
  assert.deepEqual((await state()).docs[id].editors, [benId])
})
