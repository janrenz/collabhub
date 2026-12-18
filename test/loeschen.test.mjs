// Löschkonzept: Konto selbst löschen, Löschen durch Admins, Rechtliches als Links, Seite „Sicherheit und Löschung“
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { startServer, session, mcpClient } from './helpers.mjs'

let srv, admin
before(async () => {
  srv = await startServer({ IMPRESSUM_URL: 'https://beispiel.example/impressum', DATENSCHUTZ_URL: 'javascript:alert(1)' })
  admin = await session(srv)
})
after(() => srv?.stop())

async function invite (name, email) {
  const html = await (await admin.form('/people', { name, email })).text()
  const m = /(http:\/\/localhost:\d+\/login\/link\?t=[^"<\s]+)/.exec(html)
  assert.ok(m, 'Login-Link fehlt')
  return session(srv, m[1].replace(/&amp;/g, '&'))
}
const personId = async name => {
  const html = await (await admin.req('/personen')).text()
  const m = new RegExp(`action="/people/([a-z0-9]+)"[^>]*>(?:(?!</tr>)[\\s\\S])*?`).exec(html.slice(html.indexOf(name)))
  return m?.[1]
}

test('Rechtliches als Links aus der Konfiguration, unsichere Adressen werden ignoriert', async () => {
  const html = await (await fetch(srv.base + '/login')).text()
  assert.match(html, /href="https:\/\/beispiel\.example\/impressum"[^>]*>Impressum/)
  assert.doesNotMatch(html, /javascript:/)
  assert.doesNotMatch(html, />Datenschutz</)
  assert.match(html, /href="\/sicherheit"/)
  const s = await fetch(srv.base + '/sicherheit')
  assert.equal(s.status, 200)
  const t = await s.text()
  assert.match(t, /Löschung/); assert.match(t, /LOESCHKONZEPT\.md/)
  assert.equal(s.headers.get('x-content-type-options'), 'nosniff')
})

test('Konto selbst löschen: eigene Dokumente, Agenten und Zugänge sind weg', async () => {
  const bea = await invite('Bea Beispiel', 'bea@schule.example')
  const doc = await bea.create('text', 'Beas Notizen')
  const key = await bea.agentKey('Beas Agent')
  assert.equal((await mcpClient(srv, key)('list')).isError, false)
  const fremd = await admin.create('app', 'Gemeinsame App')

  const falsch = await bea.form('/konto/loeschen', { confirm: 'ja' })
  assert.equal(falsch.status, 200)
  assert.match(await falsch.text(), /LÖSCHEN eintippen/)
  assert.equal((await bea.req(`/d/${doc}`)).status, 200)
  for (let i = 0; i < 50 && !fs.existsSync(path.join(srv.dir, 'docs', `${doc}.bin`)); i++) await new Promise(r => setTimeout(r, 100))
  assert.ok(fs.existsSync(path.join(srv.dir, 'docs', `${doc}.bin`)), 'Inhalt liegt vorher auf der Platte')

  const ok = await bea.form('/konto/loeschen', { confirm: 'löschen' })
  assert.equal(ok.status, 200)
  assert.match(await ok.text(), /Konto gelöscht/)
  await new Promise(r => setTimeout(r, 1500))
  assert.ok(!fs.existsSync(path.join(srv.dir, 'docs', `${doc}.bin`)), 'Inhalt bleibt gelöscht')
  assert.match((await bea.req('/agenten')).headers.get('location') || '', /\/login/, 'Sitzung beendet')
  assert.equal((await mcpClient(srv, key)('list')).isError, true, 'Agenten-Schlüssel entzogen')
  assert.doesNotMatch(await (await admin.req('/personen')).text(), /Bea Beispiel/)
  assert.notEqual((await admin.req(`/d/${fremd}`)).status, 404, 'fremde Dokumente bleiben')
})

test('Letzte Admin-Person kann sich nicht selbst löschen', async () => {
  const r = await admin.form('/konto/loeschen', { confirm: 'LÖSCHEN' })
  assert.match(await r.text(), /einzige Admin-Person/)
  assert.equal((await admin.req('/agenten')).status, 200)
})

test('Admins löschen Personen erst nach dem Sperren', async () => {
  const cem = await invite('Cem Muster', 'cem@schule.example')
  const doc = await cem.create('sheet', 'Cems Tabelle')
  const id = await personId('Cem Muster')
  assert.ok(id)
  const nicht = await admin.form(`/people/${id}`, { delete: '1' })
  assert.match(await nicht.text(), /nur bei gesperrten/)
  assert.equal((await admin.form(`/people/${id}`, { block: '1' })).status, 303)
  assert.equal((await admin.form(`/people/${id}`, { delete: '1' })).status, 303)
  assert.doesNotMatch(await (await admin.req('/personen')).text(), /Cem Muster/)
  assert.ok(!fs.existsSync(path.join(srv.dir, 'docs', `${doc}.bin`)))
  const proto = await (await admin.req('/protokoll')).text()
  assert.match(proto, /person_loeschen/)
})

test('Login-Link für mich selbst: ein Klick, QR-Code, kurz gültig, nur einmal', async () => {
  const dana = await invite('Dana Gerät', 'dana@schule.example')
  const html = await (await dana.form('/login/link/selbst', {})).text()
  const m = /data-copy="(http:\/\/localhost:\d+\/login\/link\?t=[^"]+)"/.exec(html)
  assert.ok(m, 'Link fehlt')
  assert.match(html, /<svg[^>]*viewBox/)
  assert.match(html, /15 Minuten/)
  const link = m[1].replace(/&amp;/g, '&')
  const zweite = await session(srv, link)
  assert.equal((await zweite.req('/agenten')).status, 200, 'Anmeldung auf dem zweiten Gerät')
  await assert.rejects(session(srv, link), /Keine Sitzung/, 'nur einmal')
  assert.equal((await fetch(srv.base + '/login/link/selbst', { method: 'POST', redirect: 'manual', headers: { origin: srv.base } })).status, 302, 'nur angemeldet')
})
