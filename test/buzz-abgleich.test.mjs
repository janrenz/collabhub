// Buzz-Mitgliederabgleich (#79): Wer nur Zugriff hat, fügt hinzu; entfernen kann allein die Besitzer:in
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { schnorr } from '@noble/curves/secp256k1.js'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const hex = b => Buffer.from(b).toString('hex')
const RELAY = 'wss://udslab.communities.buzz.xyz'
const CH = '1c0ffee0-b4a7-4ff9-b196-129e389769aa'
const q = `relay=${encodeURIComponent(RELAY)}&channel=${CH}`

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
  const abgleich = async keys => (await api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, pubkeys: keys }) })).json()
  const sieht = async () => (await (await api('/api/buzz/docs?' + q)).json()).docs.length
  return { pubkey, api, web, abgleich, sieht }
}

test('Mitglieder können niemanden aussperren, die Besitzer:in entfernt', async () => {
  const anna = await nostrUser('Abgleich Anna'); const ben = await nostrUser('Abgleich Ben'); const cem = await nostrUser('Abgleich Cem'); const dora = await nostrUser('Abgleich Dora')
  // Projekt und Dokument im Kanal, beide gehören Anna
  const pr = await (await anna.api('/api/buzz/project', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, title: 'Kanalprojekt' }) })).json()
  assert.equal((await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, kind: 'text', title: 'Kanaltext' }) })).status, 201)
  await anna.abgleich([anna.pubkey, ben.pubkey, cem.pubkey])
  assert.equal(await ben.sieht(), 1); assert.equal(await cem.sieht(), 1); assert.equal(await dora.sieht(), 0)

  // Ben meldet eine Liste ohne Cem: nichts ändert sich, Cem behält den Zugriff (Dokument und Projekt)
  const r = await ben.abgleich([ben.pubkey])
  assert.equal(r.changed, 0); assert.equal(r.project, false)
  assert.equal(await cem.sieht(), 1)
  assert.equal((await cem.web.req(`/p/${pr.id}`)).status, 200)

  // Hinzufügen geht weiter: Ben meldet Dora, ohne Cem zu nennen
  await ben.abgleich([ben.pubkey, dora.pubkey])
  assert.equal(await dora.sieht(), 1); assert.equal(await cem.sieht(), 1)
  assert.equal((await dora.web.req(`/p/${pr.id}`)).status, 200)

  // Die Besitzerin setzt die Liste genau: Cem und Dora sind draußen
  await anna.abgleich([anna.pubkey, ben.pubkey])
  assert.equal(await ben.sieht(), 1); assert.equal(await cem.sieht(), 0); assert.equal(await dora.sieht(), 0)
  assert.equal((await cem.web.req(`/p/${pr.id}`)).status, 404)
})
