// Sicherheits-Audit: Zip-Bomben (#6), SSRF (#10), KI-Proxy (#9), Seiten-CSP (#11), Yjs-Grenzen (#7)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { zipSync } from 'fflate'
import WebSocket from 'ws'
import * as encoding from 'lib0/encoding'
import { checkZip, privateIp, publicHost } from '../server/guard.js'
import { startServer, session } from './helpers.mjs'

test('Zip-Bombe wird vor dem Entpacken abgelehnt, normale Dateien gehen durch', () => {
  const big = new Uint8Array(30 * 1024 * 1024) // Nullen: komprimiert winzig
  const bomb = zipSync({ 'a.xml': big, 'b.xml': big, 'c.xml': big }, { level: 9 })
  assert.ok(bomb.length < 1024 * 1024)
  assert.throws(() => checkZip(bomb, { maxBytes: 50 * 1024 * 1024 }), /zu groß/)
  checkZip(zipSync({ 'a.xml': new TextEncoder().encode('<x/>') }))
  checkZip(Buffer.from('kein zip'))
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, new Uint8Array(1)]))
  assert.throws(() => checkZip(zipSync(many), { maxFiles: 10 }), /zu groß/)
})

test('Nur öffentliche Hosts werden für Bilder abgerufen', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.1', '172.20.0.5', '100.64.0.1', '::1', 'fd00::1', '::ffff:127.0.0.1', '0.0.0.0']) assert.ok(privateIp(ip), ip)
  for (const ip of ['1.1.1.1', '8.8.8.8', '2606:4700::1111']) assert.ok(!privateIp(ip), ip)
  assert.equal(await publicHost('127.0.0.1'), false)
  assert.equal(await publicHost('localhost'), false)
  assert.equal(await publicHost('[::1]'), false)
})

let srv, me
before(async () => { srv = await startServer({ ANTHROPIC_API_KEY: '' }); me = await session(srv) })
after(() => srv?.stop())

test('Seiten haben eine CSP mit Nonce; Inline-Skripte tragen das Nonce', async () => {
  const r = await me.req('/agenten')
  const csp = r.headers.get('content-security-policy')
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1]
  assert.ok(nonce, csp)
  assert.match(csp, /object-src 'none'/); assert.match(csp, /base-uri 'none'/)
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/)
  const html = await r.text()
  // Eigene Inline-Skripte; Skripte mit src lädt 'self', JSON-Blöcke laufen nicht (#78)
  const scripts = [...html.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]).filter(t => !/\ssrc=|type="application\/json"/.test(t))
  assert.ok(scripts.length > 0)
  for (const s of scripts) assert.ok(s.includes(`nonce="${nonce}"`), s)
  const r2 = await me.req('/agenten')
  assert.notEqual(/'nonce-([^']+)'/.exec(r2.headers.get('content-security-policy'))[1], nonce, 'Nonce je Anfrage neu')
})

test('Live-Verbindung: zu viele Nachrichten trennen die Verbindung', async () => {
  const id = await me.create('text', 'Flut')
  const url = srv.base.replace('http', 'ws') + `/ws/${id}`
  const ws = new WebSocket(url, { headers: { cookie: me.cookie, origin: srv.base } })
  await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject) })
  const enc = encoding.createEncoder(); encoding.writeVarUint(enc, 1); encoding.writeVarUint8Array(enc, new Uint8Array([0]))
  const msg = encoding.toUint8Array(enc)
  const closed = new Promise(resolve => ws.on('close', code => resolve(code)))
  // Gezählt wird je Sekunde: bei Last können 400 Nachrichten auf zwei Sekunden fallen, deshalb weiter senden bis zur Trennung
  const flut = setInterval(() => { if (ws.readyState === WebSocket.OPEN) for (let i = 0; i < 400; i++) ws.send(msg) }, 200)
  try { assert.equal(await closed, 1008) } finally { clearInterval(flut) }
})

test('KI-Proxy nimmt nur Text-Nachrichten in Grenzen an', async () => {
  const s2 = await startServer({ ANTHROPIC_API_KEY: 'nur-test' })
  try {
    const p = await session(s2)
    const id = await p.create('app', 'KI-App')
    const call = b => p.req('/api/llm', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ doc: id, ...b }) })
    assert.equal((await call({ messages: [{ role: 'user', content: [{ type: 'image', source: {} }] }] })).status, 400)
    assert.equal((await call({ messages: Array.from({ length: 10 }, () => ({ role: 'user', content: 'x'.repeat(19000) })) })).status, 413)
  } finally { await s2.stop() }
})

test('Persönliche Antworten landen in keinem Zwischenspeicher, öffentliche Dateien schon', async () => {
  const cc = async (p, wer = me) => (await wer.req(p)).headers.get('cache-control') || ''
  for (const p of ['/', '/agenten', '/hilfe', '/d/gibtsnicht/export.pdf', '/d/gibtsnicht/versions', '/api/gibtsnicht.pdf']) assert.match(await cc(p), /no-store/, p)
  const ohne = await fetch(srv.base + '/d/gibtsnicht/export.pdf', { redirect: 'manual' })
  assert.match(ohne.headers.get('cache-control') || '', /no-store/)
  assert.match(await cc('/llms.txt'), /public/)
})
