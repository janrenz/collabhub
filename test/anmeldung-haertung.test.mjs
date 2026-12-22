// Anmeldung härten: keine offene Weiterleitung (#74), Nostr-Einträge begrenzt (#75), Notzugang mit Limit und Protokoll (#76)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { startServer, session, SETUP_TOKEN } from './helpers.mjs'

let srv, me
before(async () => { srv = await startServer({ NOSTR_MAX_OPEN: '5', NOSTR_PER_MIN: '8' }); me = await session(srv) })
after(() => srv?.stop())

test('next führt nur auf Pfade dieses Servers', async () => {
  const ziel = async next => (await me.req('/login?next=' + encodeURIComponent(next))).headers.get('location')
  for (const boese of ['/\\evil.example', '//evil.example', '/\\/evil.example', 'https://evil.example', '/\tevil', '/x\\y', 'evil', '/\n/evil.example']) assert.equal(await ziel(boese), '/', JSON.stringify(boese))
  for (const gut of ['/', '/assets', '/d/abc123?panel=share', '/oauth/consent?req=1f']) assert.equal(await ziel(gut), gut)
})

test('Nostr: offene Herausforderungen sind begrenzt, danach Limit je Adresse', async () => {
  const codes = []
  for (let i = 0; i < 10; i++) codes.push((await fetch(srv.base + '/api/nostr/challenge')).status)
  assert.deepEqual(codes.slice(0, 5), [200, 200, 200, 200, 200])
  assert.ok(codes.slice(5).every(c => c === 429), codes.join(','))
  await new Promise(resolve => setTimeout(resolve, 400))
  const state = JSON.parse(fs.readFileSync(path.join(srv.dir, 'state.json'), 'utf8'))
  assert.equal(Object.keys(state.nostrChallenges).length, 5)
})

test('Notzugang: Erfolg steht im Protokoll, Fehlversuche sperren die Adresse', async () => {
  const versuch = tok => fetch(srv.base + '/admin/login-link', { method: 'POST', headers: { authorization: 'Bearer ' + tok } })
  assert.equal((await versuch(SETUP_TOKEN)).status, 200)
  assert.match(await (await me.req('/protokoll')).text(), /notzugang_login_link/)
  for (let i = 0; i < 10; i++) assert.equal((await versuch('falsch' + i)).status, 403)
  assert.equal((await versuch('falsch')).status, 429)
  assert.equal((await versuch(SETUP_TOKEN)).status, 429, 'während der Sperre auch mit richtigem Schlüssel nicht')
})
