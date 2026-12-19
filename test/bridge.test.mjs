// Live-Brücke für Buzz-Plugins: Yjs über stdio <-> WebSocket mit Bearer nt_ (buzz/bridge.mjs)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import readline from 'node:readline'
import * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as encoding from 'lib0/encoding'
import * as decoding from 'lib0/decoding'
import { schnorr } from '@noble/curves/secp256k1.js'
import { startServer, session, mcpClient, ROOT } from './helpers.mjs'

// Die Brücke braucht Node 22+ (eingebauter WebSocket). Läuft der Test unter älterem Node, suchen wir ein node22 im PATH.
const NODE = Number(process.versions.node.split('.')[0]) >= 22 ? process.execPath : (() => { try { return execFileSync('mise', ['which', 'node', '--tool', 'node@22']).toString().trim() } catch { return null } })()

let srv, me, token
const hex = b => Buffer.from(b).toString('hex')
before(async () => {
  srv = await startServer(); me = await session(srv)
  const sk = schnorr.utils.randomSecretKey()
  const login = async () => {
    const ch = await (await fetch(srv.base + '/api/nostr/challenge')).json()
    const pubkey = hex(schnorr.getPublicKey(sk)); const at = Math.floor(Date.now() / 1000); const tags = [['d', 'collabhub-login']]
    const content = JSON.stringify({ challenge: ch.challenge, origin: ch.origin })
    const id = crypto.createHash('sha256').update(JSON.stringify([0, pubkey, at, 30078, tags, content])).digest('hex')
    const ev = { id, pubkey, created_at: at, kind: 30078, tags, content, sig: hex(schnorr.sign(Buffer.from(id, 'hex'), sk)) }
    return (await fetch(srv.base + '/api/nostr/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: ev, secret: ch.secret }) })).json()
  }
  const first = await login()
  await me.form('/nostr/verbinden', { r: new URL(first.link).searchParams.get('r'), als: 'ich' })
  token = (await login()).token
})
after(() => srv?.stop())

function bridge (doc, tok = token) {
  const p = spawn(NODE, [ROOT + '/buzz/bridge.mjs', srv.base, doc], { env: { ...process.env, COLLABHUB_TOKEN: tok }, stdio: ['pipe', 'pipe', 'inherit'] })
  const lines = []; const waiters = []
  readline.createInterface({ input: p.stdout }).on('line', l => { lines.push(l); waiters.splice(0).forEach(w => w()) })
  const next = () => new Promise(r => lines.length ? r() : waiters.push(r)).then(() => lines.shift())
  return { p, next, send: u8 => p.stdin.write(Buffer.from(u8).toString('base64') + '\n') }
}

test('Brücke: Agenten-Änderung kommt live an, eigene Änderung landet im Dokument', { skip: !NODE && 'kein Node 22' }, async () => {
  const id = await me.create('text', 'Brückentest')
  const ydoc = new Y.Doc()
  const b = bridge(id)
  assert.equal(await b.next(), '#open')
  const enc = encoding.createEncoder(); encoding.writeVarUint(enc, 0); syncProtocol.writeSyncStep1(enc, ydoc); b.send(encoding.toUint8Array(enc))
  ydoc.on('update', (u, origin) => { if (origin === 'remote') return; const e = encoding.createEncoder(); encoding.writeVarUint(e, 0); syncProtocol.writeUpdate(e, u); b.send(encoding.toUint8Array(e)) })
  let stop = false
  ;(async () => { while (!stop) { const l = await b.next(); if (!l || l[0] === '#') continue; const dec = decoding.createDecoder(Buffer.from(l, 'base64')); if (decoding.readVarUint(dec) !== 0) continue; const e = encoding.createEncoder(); encoding.writeVarUint(e, 0); syncProtocol.readSyncMessage(dec, e, ydoc, 'remote'); if (encoding.length(e) > 1) b.send(encoding.toUint8Array(e)) } })()
  const until = async f => { for (let i = 0; i < 50 && !f(); i++) await new Promise(r => setTimeout(r, 100)); assert.ok(f()) }
  // Agent schreibt per MCP -> kommt über die Brücke an
  const call = mcpClient(srv, await me.agentKey('Live'))
  assert.ok(!(await call('write', { id, content: 'Hallo von Agent' })).isError)
  await until(() => ydoc.getText('md').toString() === 'Hallo von Agent')
  // Plugin schreibt -> Agent liest es
  ydoc.getText('md').insert(0, 'Buzz: ')
  await new Promise(r => setTimeout(r, 300))
  const read = await call('read', { id })
  assert.match(read.text, /Buzz: Hallo von Agent/)
  stop = true; b.p.stdin.end(); await new Promise(r => b.p.on('exit', r))
})

test('Brücke: falscher Schlüssel wird abgewiesen', { skip: !NODE && 'kein Node 22' }, async () => {
  const id = await me.create('text', 'Gesperrt')
  const b = bridge(id, 'nt_falsch')
  assert.match(await b.next(), /^#close/)
})
