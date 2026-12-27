// Buzz-Kanäle: Dokumente an einen Kanal binden, auflisten, Mitglieder abgleichen
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { schnorr } from '@noble/curves/secp256k1.js'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const hex = b => Buffer.from(b).toString('hex')
const RELAY = 'wss://udslab.communities.buzz.xyz'
const CH = '9bffc859-b4a7-4ff9-b196-129e389769ff'

// Person mit eigenem Konto und verbundenem Nostr-Schlüssel (als sie selbst oder als ihr Agent)
async function nostrUser (name, { agent = '' } = {}) {
  const web = await session(srv, name ? await loginLink(srv.base, name) : undefined)
  const sk = schnorr.utils.randomSecretKey(); const pubkey = hex(schnorr.getPublicKey(sk))
  const login = async () => {
    const ch = await (await fetch(srv.base + '/api/nostr/challenge')).json()
    const at = Math.floor(Date.now() / 1000); const tags = [['d', 'collabhub-login']]; const content = JSON.stringify({ challenge: ch.challenge, origin: ch.origin })
    const id = crypto.createHash('sha256').update(JSON.stringify([0, pubkey, at, 30078, tags, content])).digest('hex')
    const ev = { id, pubkey, created_at: at, kind: 30078, tags, content, sig: hex(schnorr.sign(Buffer.from(id, 'hex'), sk)) }
    return (await fetch(srv.base + '/api/nostr/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: ev, secret: ch.secret }) })).json()
  }
  const first = await login()
  await web.form('/nostr/verbinden', { r: new URL(first.link).searchParams.get('r'), als: agent ? 'agent' : 'ich', agent })
  const { token } = await login()
  const api = (p, opts = {}) => fetch(srv.base + p, { ...opts, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', ...(opts.headers || {}) } })
  return { pubkey, token, api, web }
}
const q = `relay=${encodeURIComponent(RELAY)}&channel=${CH}`

test('Anlegen im Kanal, Liste nur mit Zugriff, Abgleich gibt Mitgliedern Zugriff und nimmt ihn wieder', async () => {
  const anna = await nostrUser('Anna')
  const ben = await nostrUser('Ben')
  const fremd = await nostrUser('Fremd')
  const r = await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY + '/', channel: CH, kind: 'sheet', title: 'Budget' }) })
  assert.equal(r.status, 201)
  const doc = await r.json()
  assert.equal(doc.kind, 'sheet'); assert.match(doc.url, /\/d\/[a-f0-9]+$/)
  // Editor weiß, dass das Dokument an einen Kanal gebunden ist („Agent fragen“ nach Erwähnung); ohne Kanal nicht
  assert.match(await (await anna.web.req(`/d/${doc.id}`)).text(), /"buzz":true/)
  assert.match(await (await anna.web.req(`/d/${await anna.web.create('text', 'Ohne Kanal')}`)).text(), /"buzz":false/)
  assert.deepEqual((await (await anna.api('/api/buzz/docs?' + q)).json()).docs.map(d => d.title), ['Budget'])
  let ben1 = await (await ben.api('/api/buzz/docs?' + q)).json()
  assert.equal(ben1.docs.length, 0); assert.equal(ben1.hidden, 1, 'Ben sieht nur, dass es eins gibt')
  // Ben selbst kann sich nicht hinzufügen (kein Zugriff)
  assert.equal((await (await ben.api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, pubkeys: [ben.pubkey] }) })).json()).changed, 0)
  // Anna gleicht ab: Ben und ein unbekannter Schlüssel
  const unknown = 'a'.repeat(64)
  const m = await (await anna.api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, pubkeys: [anna.pubkey, ben.pubkey, unknown] }) })).json()
  assert.equal(m.changed, 1); assert.deepEqual(m.unlinked, [unknown])
  ben1 = await (await ben.api('/api/buzz/docs?' + q)).json()
  assert.equal(ben1.docs.length, 1)
  assert.equal((await ben.api(`/d/${doc.id}/thumb.svg`)).status, 200, 'Bearer reicht für Vorschaubild')
  // Bild-Upload aus dem Plugin: Bearer und JSON/Base64; Fremde bekommen 404
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const up = await ben.api(`/d/${doc.id}/media`, { method: 'POST', body: JSON.stringify({ data: png }) })
  assert.equal(up.status, 200); assert.match((await up.json()).url, /\/media\/[a-f0-9]{40}\.png$/)
  assert.equal((await fremd.api(`/d/${doc.id}/media`, { method: 'POST', body: JSON.stringify({ data: png }) })).status, 404)
  assert.equal((await (await fremd.api('/api/buzz/docs?' + q)).json()).docs.length, 0)
  // Ben verlässt den Kanal
  await anna.api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, pubkeys: [anna.pubkey] }) })
  assert.equal((await (await ben.api('/api/buzz/docs?' + q)).json()).docs.length, 0)
  // ohne channel: alle Kanäle der Community, mit channel im Ergebnis
  const all = await (await anna.api(`/api/buzz/docs?relay=${encodeURIComponent(RELAY)}`)).json()
  assert.deepEqual(all.docs.map(d => [d.title, d.channel]), [['Budget', CH]])
  // anderer Kanal: nichts
  assert.equal((await (await anna.api(`/api/buzz/docs?relay=${encodeURIComponent(RELAY)}&channel=0000aaaa-0000`)).json()).docs.length, 0)
})

test('Neues Whiteboard: Rolle für den Editor im Plugin, große Dateien in Teilen', async () => {
  const anna = await nostrUser('Anna Tafel'); const ben = await nostrUser('Ben Tafel')
  const ch = '7bffc859-b4a7-4ff9-b196-129e389769aa'; const wo = { relay: RELAY, channel: ch }
  const doc = await (await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ ...wo, kind: 'tafel', title: 'Retro' }) })).json()
  assert.equal(doc.cfg.isOwner, true); assert.equal(doc.cfg.moderation, false)
  await anna.api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ ...wo, pubkeys: [ben.pubkey] }) })
  const bens = (await (await ben.api(`/api/buzz/docs?relay=${encodeURIComponent(RELAY)}&channel=${ch}`)).json()).docs[0]
  assert.equal(bens.cfg.isOwner, false); assert.equal(bens.cfg.ownerId, doc.cfg.ownerId)
  // Teile dürfen in beliebiger Reihenfolge und doppelt kommen
  const bytes = crypto.randomBytes(1_500_000); const teile = [0, 1, 2].map(i => bytes.subarray(i * 600_000, (i + 1) * 600_000))
  const schick = (wer, n, von, vorgang, data) => wer.api(`/d/${doc.id}/media?anhang=1&vorgang=${vorgang}&teil=${n}&von=${von}`, { method: 'POST', body: JSON.stringify({ data: data.toString('base64') }) })
  const v = crypto.randomUUID()
  for (const n of [2, 0, 0]) assert.equal((await schick(ben, n, 3, v, teile[n])).status, 202)
  assert.equal((await schick(anna, 1, 3, v, teile[1])).status, 202, 'Teile verschiedener Personen mischen sich nicht')
  const r = await schick(ben, 1, 3, v, teile[1]); assert.equal(r.status, 200)
  assert.deepEqual(Buffer.from(await (await fetch((await r.json()).url)).arrayBuffer()), bytes)
  // Grenzen
  assert.equal((await schick(ben, 3, 3, crypto.randomUUID(), teile[0])).status, 400)
  assert.equal((await schick(ben, 0, 1000, crypto.randomUUID(), teile[0])).status, 400)
  assert.equal((await schick(ben, 0, 2, 'x', teile[0])).status, 400)
  const fremd = await nostrUser('Fremd Tafel'); assert.equal((await schick(fremd, 0, 1, crypto.randomUUID(), teile[0])).status, 404)
})

test('Upload in Teilen: zu groß, zu viele auf einmal, verfallene Teile', async () => {
  process.env.DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), 'teile-'))
  const { nimm, raeumeAuf } = await import('../server/teilupload.js')
  const teil = Buffer.alloc(3_000_000, 1); const id = n => `vorgang-${n}`
  assert.deepEqual(nimm('a', { vorgang: id(1), teil: 0, von: 4 }, teil), { teil: 0 }); nimm('a', { vorgang: id(1), teil: 1, von: 4 }, teil)
  assert.match(nimm('a', { vorgang: id(1), teil: 2, von: 4 }, teil).fehler, /zu groß/)
  for (let i = 2; i < 6; i++) nimm('a', { vorgang: id(i), teil: 0, von: 2 }, Buffer.from('x'))
  assert.equal(nimm('a', { vorgang: id(9), teil: 0, von: 2 }, Buffer.from('x')).status, 429)
  assert.deepEqual(nimm('b', { vorgang: id(9), teil: 0, von: 2 }, Buffer.from('x')), { teil: 0 })
  raeumeAuf(Date.now() + 180_000)
  assert.deepEqual(nimm('a', { vorgang: id(9), teil: 1, von: 2 }, Buffer.from('y')), { teil: 1 }, 'alte Teile sind weg, der Upload beginnt neu')
  assert.equal(nimm('a', { vorgang: id(9), teil: 0, von: 2 }, Buffer.from('x')).fertig.toString(), 'xy')
  // Speicher über alle Personen begrenzt
  let voll = 0; for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) if (nimm('p' + i, { vorgang: id(20), teil: n, von: 3 }, teil).status === 503) voll++
  assert.ok(voll > 0); raeumeAuf(Date.now() + 180_000)
})

test('Agent (wk_) legt für seine Person an; ohne Schlüssel 401; Eingaben werden geprüft', async () => {
  const bot = await nostrUser('Cara', { agent: 'Infra' })
  assert.match(bot.token, /^wk_/)
  const me = await (await bot.api('/api/buzz/me')).json()
  assert.equal(me.kind, 'agent')
  assert.ok(me.id && /^#[0-9a-f]{6}$/i.test(me.color)) // Anwesenheit im Plugin: Person erkennen, eigene Farbe
  const r = await bot.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, kind: 'text', title: 'Notizen' }) })
  assert.equal(r.status, 201)
  assert.equal((await r.json()).owner, 'Cara')
  assert.equal((await fetch(srv.base + '/api/buzz/docs?' + q)).status, 401)
  assert.equal((await bot.api('/api/buzz/docs?relay=http://x&channel=' + CH)).status, 400)
  assert.equal((await bot.api('/api/buzz/members', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH }) })).status, 400)
})

test('Folien als PowerPoint für das Plugin: JSON mit Base64, nur mit Zugriff', async () => {
  const anna = await nostrUser('Anna')
  const fremd = await nostrUser('Fremd')
  const d = await (await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, kind: 'slides', title: 'Status/Bericht' }) })).json()
  const r = await anna.api(`/api/buzz/docs/${d.id}/export.pptx`)
  assert.equal(r.status, 200)
  const j = await r.json()
  assert.equal(j.name, 'StatusBericht.pptx')
  assert.equal(Buffer.from(j.data, 'base64').subarray(0, 2).toString(), 'PK', 'pptx ist ein ZIP')
  assert.equal((await fremd.api(`/api/buzz/docs/${d.id}/export.pptx`)).status, 404)
  assert.equal((await fetch(`${srv.base}/api/buzz/docs/${d.id}/export.pptx`)).status, 401)
  const sheet = await (await anna.api('/api/buzz/docs', { method: 'POST', body: JSON.stringify({ relay: RELAY, channel: CH, kind: 'sheet', title: 'T' }) })).json()
  assert.equal((await anna.api(`/api/buzz/docs/${sheet.id}/export.pptx`)).status, 404)
})
