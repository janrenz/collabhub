// Titel im Browser-Tab: jede Seite sagt genau, was sie ist (Liste aus der Durchsicht vom 22.12.2026)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { ARTEN } from '../shared/titel.js'
import { startServer, session } from './helpers.mjs'

let srv, s
before(async () => { srv = await startServer(); s = await session(srv) })
after(() => srv?.stop())
const titel = async (p, req = s.req) => { const html = await (await req(p)).text(); return /<title>([^<]*)<\/title>/.exec(html)?.[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&') }

test('Seiten: Bereich und „KI-CollabHub“', async () => {
  const soll = { '/?start=1': 'Start', '/assets': 'Assets', '/assets?von=shared': 'Mit mir geteilt', '/suche': 'Suche', '/suche?q=Wasser': '„Wasser“ · Suche', '/projekte': 'Projekte', '/agenten': 'Agenten', '/skills': 'Skills', '/protokoll': 'Protokoll', '/papierkorb': 'Papierkorb', '/personen': 'Personen', '/hilfe': 'Einbinden &amp; Hilfe', '/neu': 'Was ist neu', '/sicherheit': 'Sicherheit und Löschung', '/einrichten': 'Mit deinem Agenten einrichten', '/d/gibtesnicht': 'Nicht gefunden' }
  for (const [p, t] of Object.entries(soll)) assert.equal(await titel(p), `${t.replace('&amp;', '&')} · KI-CollabHub`, p)
  assert.equal(await titel('/login', p => fetch(srv.base + p)), 'Anmelden · KI-CollabHub')
})

test('Editoren: Name und Art', async () => {
  for (const [kind, art] of Object.entries(ARTEN)) assert.equal(await titel(`/d/${await s.create(kind, 'Elternbrief')}`), `Elternbrief · ${art} · KI-CollabHub`)
})

test('Projekt: Reiter vor dem Namen', async () => {
  const r = await s.form('/projekte', { title: 'Wasser' })
  const p = new URL(r.headers.get('location'), srv.base).pathname
  assert.equal(await titel(p), 'Wasser · Projekt · KI-CollabHub')
  assert.equal(await titel(p + '/mitglieder'), 'Mitglieder · Wasser · KI-CollabHub')
  assert.equal(await titel(p + '/skills'), 'Skills · Wasser · KI-CollabHub')
  assert.equal(await titel(p + '/einstellungen'), 'Einstellungen · Wasser · KI-CollabHub')
})

test('Öffentlicher Link: Art und „nur lesen“, mit Passcode ohne Namen', async () => {
  const pub = async passcode => {
    const id = await s.create('text', 'Geheimer Name')
    await s.form(`/d/${id}/public`, { confirm: '1', days: '7', ...(passcode ? { passcode } : {}) })
    const url = /\/s\/[A-Za-z0-9_-]{16,}/.exec(await (await s.req(`/d/${id}`)).text())[0]
    return await (await fetch(srv.base + url)).text()
  }
  assert.match(await pub(), /<title>Geheimer Name · Text \(nur lesen\) · KI-CollabHub<\/title>/)
  const zu = await pub('geheim-1234')
  assert.match(zu, /<title>Passcode eingeben · KI-CollabHub<\/title>/)
  assert.ok(!zu.includes('Geheimer Name')); assert.equal(zu.match(/<h1/g).length, 1)
})
