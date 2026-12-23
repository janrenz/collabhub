// Nostr-Anmeldung für Buzz-Plugins: Herausforderung, Verbinden, Bearer, Schutz vor Abfangen
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { schnorr } from '@noble/curves/secp256k1.js'
import { startServer, session } from './helpers.mjs'

let srv, me
before(async () => { srv = await startServer(); me = await session(srv) })
after(() => srv?.stop())

const hex = b => Buffer.from(b).toString('hex')
function signed (sk, content, { kind = 30078, d = 'collabhub-login', at = Math.floor(Date.now() / 1000), tags = [['d', d]] } = {}) {
  const pubkey = hex(schnorr.getPublicKey(sk))
  const id = crypto.createHash('sha256').update(JSON.stringify([0, pubkey, at, kind, tags, content])).digest('hex')
  const sig = hex(schnorr.sign(Buffer.from(id, 'hex'), sk))
  return { id, pubkey, created_at: at, kind, tags, content, sig }
}
async function attempt (sk, mutate = x => x) {
  const ch = await (await fetch(srv.base + '/api/nostr/challenge')).json()
  const ev = signed(sk, JSON.stringify({ challenge: ch.challenge, origin: ch.origin }))
  const body = mutate({ event: ev, secret: ch.secret })
  const r = await fetch(srv.base + '/api/nostr/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  return { r, j: await r.json(), ev }
}

test('Unbekannter Schlüssel -> Verbindungslink; nach Bestätigung Bearer für /api', async () => {
  const sk = schnorr.utils.randomSecretKey()
  let { r, j } = await attempt(sk)
  assert.equal(r.status, 403)
  assert.match(j.link, /\/nostr\/verbinden\?r=nl_/)
  const path = new URL(j.link).pathname + new URL(j.link).search
  assert.equal((await fetch(srv.base + path, { redirect: 'manual' })).status, 302, 'ohne Anmeldung -> Login')
  const page = await (await me.req(path)).text()
  assert.match(page, new RegExp(hex(schnorr.getPublicKey(sk))))
  const hinweis = page.indexOf('class="notice warn"') // auffällig und vor dem Knopf (Link weitergereicht = fremder Zugriff aufs Konto)
  assert.ok(hinweis > 0 && hinweis < page.indexOf('action="/nostr/verbinden"')); assert.match(page, /Hat dir eine andere Person diesen Link geschickt\? Dann nicht verbinden/)
  const ok = await me.form('/nostr/verbinden', { r: new URL(j.link).searchParams.get('r'), als: 'ich' })
  assert.equal(ok.status, 200)
  ;({ r, j } = await attempt(sk))
  assert.equal(r.status, 200)
  assert.match(j.token, /^nt_/)
  assert.equal(j.person.kind, 'human')
  const docs = await fetch(srv.base + '/api/docs', { headers: { authorization: 'Bearer ' + j.token } })
  assert.equal(docs.status, 200)
  const bad = await fetch(srv.base + '/api/docs', { headers: { authorization: 'Bearer nt_falsch' } })
  assert.equal(bad.status, 401)
  // Link ist einmalig
  assert.equal((await me.form('/nostr/verbinden', { r: new URL(j.link || 'http://x/?r=nl_x').searchParams.get('r'), als: 'ich' })).status, 404)
})

test('Agenten-Schlüssel bekommt MCP-tauglichen Schlüssel', async () => {
  const sk = schnorr.utils.randomSecretKey()
  const { j } = await attempt(sk)
  await me.form('/nostr/verbinden', { r: new URL(j.link).searchParams.get('r'), als: 'agent', agent: 'Infra' })
  const { r, j: j2 } = await attempt(sk)
  assert.equal(r.status, 200)
  assert.match(j2.token, /^wk_/)
  assert.equal(j2.person.kind, 'agent')
  const mcp = await fetch(srv.base + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + j2.token, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })
  assert.equal(mcp.status, 200)
  // Trennen entzieht den Zugang
  await me.form('/nostr/trennen', { pubkey: hex(schnorr.getPublicKey(sk)) })
  const again = await attempt(sk)
  assert.equal(again.r.status, 403)
})

test('Abgefangenes Ereignis ohne Geheimnis, falsche Signatur, falsche Adresse, Wiederholung', async () => {
  const sk = schnorr.utils.randomSecretKey()
  assert.equal((await attempt(sk, b => ({ event: b.event }))).r.status, 401, 'ohne Geheimnis')
  assert.equal((await attempt(sk, b => ({ ...b, event: { ...b.event, sig: '0'.repeat(128) } }))).r.status, 401, 'Signatur')
  assert.equal((await attempt(sk, b => ({ ...b, event: { ...b.event, content: b.event.content.replace('challenge', 'x') } }))).r.status, 401, 'verändert')
  const ch = await (await fetch(srv.base + '/api/nostr/challenge')).json()
  const ev = signed(sk, JSON.stringify({ challenge: ch.challenge, origin: 'https://boese.example' }))
  const r = await fetch(srv.base + '/api/nostr/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: ev, secret: ch.secret }) })
  assert.equal(r.status, 401, 'Adresse')
  const first = await attempt(sk)
  const replay = await fetch(srv.base + '/api/nostr/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: first.ev, secret: 'egal' }) })
  assert.equal(replay.status, 401, 'Wiederholung')
})

test('Artefakt-Ereignis (45010, type=collabhub-login) wird angenommen, fremde Art nicht', async () => {
  const sk = schnorr.utils.randomSecretKey()
  const go = async opts => {
    const ch = await (await fetch(srv.base + '/api/nostr/challenge')).json()
    const ev = signed(sk, JSON.stringify({ challenge: ch.challenge, origin: ch.origin }), opts)
    return fetch(srv.base + '/api/nostr/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: ev, secret: ch.secret }) })
  }
  assert.equal((await go({ kind: 45010, tags: [['d', crypto.randomUUID()], ['type', 'collabhub-login']] })).status, 403, 'gültig, aber noch nicht verbunden')
  const nipar = [['ar', '1'], ['d', crypto.randomUUID()], ['h', crypto.randomUUID()], ['type', 'collabhub.login'], ['title', 'Anmeldung'], ['op', 'create']]
  assert.equal((await go({ kind: 45010, tags: nipar })).status, 403, 'NIP-AR-Umschlag mit type collabhub.login')
  assert.equal((await go({ kind: 45010, tags: [['d', crypto.randomUUID()], ['type', 'collabhub.other']] })).status, 401, 'anderer Typ')
  assert.equal((await go({ kind: 1, tags: [['d', 'collabhub-login']] })).status, 401)
  assert.equal((await go({ kind: 45010, tags: [['type', 'anderes']] })).status, 401)
})
