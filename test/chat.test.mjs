// Chat im Browser: Freischalten, einmaliger Code, Tausch nur mit Geheimnis, Entziehen und Sperren
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink } from './helpers.mjs'

const CHAT_URL = 'https://chat.schule.example'
const CHAT_SECRET = 'nur-fuer-den-test-'.repeat(3)
const STATE = 'zustand_1234567890'
let srv, admin
before(async () => { srv = await startServer({ CHAT_URL, CHAT_SECRET }); admin = await session(srv) })
after(() => srv?.stop())

const dienst = (p, body, secret = CHAT_SECRET) => fetch(srv.base + p, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
const personen = async () => (await (await dienst('/api/chat/personen')).json()).personen
const ziel = async (s, p) => { const r = await s.req(p); const m = /id="weiter" href="([^"]+)"/.exec(await r.text()); return { status: r.status, url: m && new URL(m[1].replace(/&amp;/g, '&')) } }
const idVon = async name => { const html = await (await admin.req('/personen')).text(); return /action="\/people\/([a-z0-9]+)"/.exec(html.slice(html.indexOf(`</span> ${name}</td>`)))[1] }

test('Freischalten, anmelden, Code gilt einmal, entziehen', async () => {
  const anna = await session(srv, await loginLink(srv.base, 'Anna Beispiel'))
  assert.equal((await ziel(anna, '/chat')).status, 403)
  assert.equal((await ziel(anna, `/chat/anmelden?state=${STATE}`)).url, null)
  const id = await idVon('Anna Beispiel')
  assert.equal((await anna.form(`/people/${id}`, { chat: '1' })).status, 403, 'nicht selbst freischalten')
  assert.equal((await admin.form(`/people/${id}`, { chat: '1' })).status, 303)
  assert.equal((await ziel(anna, '/chat')).url.href, CHAT_URL + '/auth/anmelden')
  const { url } = await ziel(anna, `/chat/anmelden?state=${STATE}`)
  assert.equal(url.origin + url.pathname, CHAT_URL + '/auth/zurueck')
  assert.equal(url.searchParams.get('state'), STATE)
  const code = url.searchParams.get('code')
  assert.equal((await dienst('/api/chat/einloesen', { code }, 'falsch')).status, 401)
  const r = await dienst('/api/chat/einloesen', { code })
  assert.deepEqual(await r.json(), { id, name: 'Anna Beispiel', admin: false })
  assert.equal((await dienst('/api/chat/einloesen', { code })).status, 400, 'nur einmal')
  assert.deepEqual((await personen()).map(p => p.name).sort(), ['Anna Beispiel', 'Test Admin'])

  // Offener Code verfällt, wenn der Zugang zwischendurch weg ist
  const offen = (await ziel(anna, `/chat/anmelden?state=${STATE}`)).url.searchParams.get('code')
  await admin.form(`/people/${id}`, { chat: '0' })
  assert.equal((await dienst('/api/chat/einloesen', { code: offen })).status, 400)
  assert.deepEqual((await personen()).map(p => p.name), ['Test Admin'])
  await admin.form(`/people/${id}`, { chat: '1' })
  await admin.form(`/people/${id}`, { block: '1' })
  assert.deepEqual((await personen()).map(p => p.name), ['Test Admin'], 'Gesperrte fallen heraus')
})

test('Einladen mit Häkchen: Link führt in den Chat', async () => {
  const html = await (await admin.form('/people', { name: 'Ben', email: 'ben@schule.example', chat: '1' })).text()
  assert.match(html, /führt direkt in den Chat/)
  assert.match(/data-copy="([^"]+)"/.exec(html)[1], /&amp;next=\/chat$/)
  assert.ok((await personen()).some(p => p.name === 'Ben' && !p.admin))
})

test('Ungültiger Zustand, ohne Anmeldung, ohne Geheimnis', async () => {
  assert.equal((await admin.req('/chat/anmelden?state=kurz')).status, 400)
  const r = await fetch(srv.base + `/chat/anmelden?state=${STATE}`, { redirect: 'manual' })
  assert.equal(r.headers.get('location'), '/login?next=' + encodeURIComponent(`/chat/anmelden?state=${STATE}`))
  assert.equal((await fetch(srv.base + '/api/chat/personen')).status, 401)
})

test('Ohne Einrichtung gibt es den Chat nicht', async () => {
  const ohne = await startServer()
  try {
    const me = await session(ohne)
    assert.equal((await me.req('/chat')).status, 404)
    assert.equal((await fetch(ohne.base + '/api/chat/personen', { headers: { authorization: 'Bearer ' } })).status, 401)
    const html = await (await me.req('/personen')).text()
    assert.doesNotMatch(html, /Chat freischalten|href="\/chat"/)
  } finally { await ohne.stop() }
})

test('Viele Fehlversuche blockieren die Personenliste nicht', async () => {
  await Promise.all(Array.from({ length: 320 }, (_, i) => dienst('/api/chat/einloesen', { code: 'x' }, i % 2 ? 'falsch' : CHAT_SECRET)))
  await Promise.all(Array.from({ length: 160 }, () => dienst('/api/chat/einloesen', { code: 'x' })))
  assert.equal((await dienst('/api/chat/einloesen', { code: 'x' })).status, 429)
  assert.equal((await dienst('/api/chat/personen')).status, 200)
})
