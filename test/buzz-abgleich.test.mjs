// Buzz-Mitgliederabgleich (#79): Die Liste der Besitzer:in gilt; was andere melden, wartet auf ihre Bestätigung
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

test('Was Mitglieder melden, wartet auf die Bestätigung der Besitzerin; aussperren können sie niemanden', async () => {
  const anna = await nostrUser('Abgleich Anna'); const ben = await nostrUser('Abgleich Ben'); const cem = await nostrUser('Abgleich Cem'); const dora = await nostrUser('Abgleich Dora'); const emil = await nostrUser('Abgleich Emil')
  // Ein loses Dokument im Kanal, es gehört Anna
  const doc = await (await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, kind: 'text', title: 'Kanaltext' }) })).json()
  await anna.abgleich([anna.pubkey, ben.pubkey, cem.pubkey])
  assert.equal(await ben.sieht(), 1); assert.equal(await cem.sieht(), 1); assert.equal(await dora.sieht(), 0)

  // Ben meldet eine Liste ohne Cem, dafür mit Dora und Emil: Cem bleibt, Dora und Emil warten ohne Zugriff
  const r = await ben.abgleich([ben.pubkey, dora.pubkey, emil.pubkey])
  assert.equal(r.changed, 0); assert.equal(r.waiting, 2)
  assert.equal(await cem.sieht(), 1); assert.equal(await dora.sieht(), 0); assert.equal(await emil.sieht(), 0)
  assert.equal((await dora.web.req(`/d/${doc.id}`)).status, 404)
  assert.equal((await ben.abgleich([ben.pubkey, dora.pubkey, emil.pubkey])).waiting, 0, 'nicht doppelt vormerken')

  // Nur die Besitzerin sieht die Wartenden und entscheidet
  const cfg = async web => JSON.parse(/window\.WK=(\{.*?\})<\/script>/s.exec(await (await web.req(`/d/${doc.id}`)).text())[1].replace(/\\u003c/g, '<'))
  assert.deepEqual((await cfg(anna.web)).share.waiting.map(w => [w.name, w.by]).sort(), [['Abgleich Dora', 'Abgleich Ben'], ['Abgleich Emil', 'Abgleich Ben']])
  assert.deepEqual((await cfg(ben.web)).share.waiting, [])
  const doraId = (await cfg(anna.web)).share.waiting.find(w => w.name === 'Abgleich Dora').id
  const emilId = (await cfg(anna.web)).share.waiting.find(w => w.name === 'Abgleich Emil').id
  assert.equal((await ben.web.form(`/d/${doc.id}/settings`, { bestaetigen: doraId })).status, 403, 'Mitglieder bestätigen nicht')
  assert.equal(await dora.sieht(), 0)
  await anna.web.form(`/d/${doc.id}/settings`, { bestaetigen: doraId })
  await anna.web.form(`/d/${doc.id}/settings`, { ablehnen: emilId })
  assert.equal(await dora.sieht(), 1); assert.equal(await emil.sieht(), 0)
  assert.deepEqual((await cfg(anna.web)).share.waiting, [])
  // Abgelehnte werden nicht wieder vorgemerkt; bestätigen geht nur für Wartende
  assert.equal((await ben.abgleich([ben.pubkey, emil.pubkey])).waiting, 0)
  await anna.web.form(`/d/${doc.id}/settings`, { bestaetigen: emilId })
  assert.equal(await emil.sieht(), 0)

  // Die Liste der Besitzerin gilt genau: Cem und Dora sind draußen, Emil (im Kanal) ist drin
  await anna.abgleich([anna.pubkey, ben.pubkey, emil.pubkey])
  assert.equal(await ben.sieht(), 1); assert.equal(await cem.sieht(), 0); assert.equal(await dora.sieht(), 0); assert.equal(await emil.sieht(), 1)
})

test('Projekt des Kanals: Wartende stehen bei den Mitgliedern, die Besitzerin bestätigt', async () => {
  const CH2 = '2c0ffee0-b4a7-4ff9-b196-129e389769bb'
  const anna = await nostrUser('Projekt Anna'); const ben = await nostrUser('Projekt Ben'); const cem = await nostrUser('Projekt Cem')
  const melde = (wer, keys) => wer.api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH2, pubkeys: keys }) }).then(r => r.json())
  const pr = await (await anna.api('/api/buzz/project', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH2, title: 'Kanalprojekt' }) })).json()
  const doc = await (await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH2, kind: 'text', title: 'Im Projekt' }) })).json()
  await melde(anna, [anna.pubkey, ben.pubkey])
  assert.equal((await ben.web.req(`/p/${pr.id}`)).status, 200)

  // Ben meldet Cem: Cem wartet am Projekt (nicht zusätzlich am Dokument darin) und kommt nirgends hinein
  const r = await melde(ben, [ben.pubkey, cem.pubkey])
  assert.equal(r.project, false); assert.equal(r.waiting, 1)
  assert.equal((await cem.web.req(`/p/${pr.id}`)).status, 404); assert.equal((await cem.web.req(`/d/${doc.id}`)).status, 404)
  const seite = await (await anna.web.req(`/p/${pr.id}/mitglieder`)).text()
  assert.match(seite, /Warten auf deine Bestätigung[\s\S]*Projekt Cem[\s\S]*Gemeldet von Projekt Ben/)
  assert.match(seite, /class="wartet-n">\+1/)
  assert.doesNotMatch(await (await ben.web.req(`/p/${pr.id}/mitglieder`)).text(), /Warten auf deine Bestätigung|Projekt Cem/)
  const cemId = /name="bestaetigen" value="([a-f0-9]+)"/.exec(seite)[1]
  assert.equal((await ben.web.form(`/p/${pr.id}/settings`, { bestaetigen: cemId })).status, 403)
  await anna.web.form(`/p/${pr.id}/settings`, { bestaetigen: cemId })
  assert.equal((await cem.web.req(`/p/${pr.id}`)).status, 200); assert.equal((await cem.web.req(`/d/${doc.id}`)).status, 200)
  assert.doesNotMatch(await (await anna.web.req(`/p/${pr.id}/mitglieder`)).text(), /Warten auf deine Bestätigung/)
})
