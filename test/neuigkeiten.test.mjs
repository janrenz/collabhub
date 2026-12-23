// „Was ist neu“ seit dem letzten Besuch: Auswahl der Einträge, merken je Person
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startServer, session, loginLink } from './helpers.mjs'

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-neu-'))
const { neueEintraege, popover, gesehen, MAX_FOLIEN } = await import('../server/neuigkeiten.js')
const { APP_VERSION } = await import('../server/version.js')
const { finish } = await import('../server/onboarding.js')
const srv = await startServer()
after(() => srv.stop())

const eintrag = v => ({ version: v, datum: '2026-12-01', titel: `Titel <${v}>`, punkte: [['neu', 'Punkt & mehr']] })
const liste = ['1.10.0', '1.9.1', '1.9.0', '1.2.0'].map(eintrag)

test('nur Einträge nach der gesehenen Version, Versionen als Zahlen verglichen', () => {
  assert.deepEqual(neueEintraege({ neuBis: '1.9.0' }, liste).map(e => e.version), ['1.10.0', '1.9.1'])
  assert.equal(neueEintraege({ neuBis: '1.10.0' }, liste).length, 0)
  assert.equal(popover({ neuBis: '1.10.0' }, liste), '')
  // Ohne gemerkten Stand gilt die Version vor dieser Funktion, nicht das ganze Protokoll
  assert.deepEqual(neueEintraege({}, [eintrag('0.67.0'), eintrag('0.66.0'), eintrag('0.65.0')]).map(e => e.version), ['0.67.0'])
})

test('Popover: Folien, Stand, höchstens MAX_FOLIEN plus Hinweis auf den Rest, Text maskiert', () => {
  const eine = popover({ neuBis: '1.9.1' }, liste)
  assert.match(eine, /data-version="1\.10\.0"/); assert.match(eine, /Titel &lt;1\.10\.0&gt;/); assert.match(eine, />Fertig</); assert.doesNotMatch(eine, / von 1/)
  const viele = popover({ neuBis: '1.0.0' }, Array.from({ length: 12 }, (_, i) => eintrag(`1.${20 - i}.0`)))
  assert.equal(viele.match(/class="wn-folie"/g).length, MAX_FOLIEN + 1)
  assert.match(viele, /Und noch 4 ältere Änderungen/); assert.match(viele, new RegExp(`1 von ${MAX_FOLIEN + 1}`))
})

test('gesehen: nur vorwärts, nie über die laufende Version, keine Agenten', () => {
  const p = { kind: 'human', neuBis: '0.1.0' }
  assert.equal(gesehen(p, '99.0.0'), false); assert.equal(gesehen(p, 'quatsch'), false); assert.equal(gesehen(p, '0.0.9'), false)
  assert.equal(p.neuBis, '0.1.0')
  assert.equal(gesehen(p), true); assert.equal(p.neuBis, APP_VERSION)
  assert.equal(gesehen({ kind: 'agent' }), false)
})

test('Erste Anmeldung lange nach der Einladung: keine alten Neuigkeiten; Assistent später erneut: Stand bleibt', () => {
  for (const skip of [true, false]) { const p = { kind: 'human', neuBis: '0.1.0' }; finish(p, skip); assert.equal(p.neuBis, APP_VERSION) }
  const alt = { kind: 'human', neuBis: '0.1.0', onboarded: 1 }; finish(alt); assert.equal(alt.neuBis, '0.1.0')
})

test('Startseite: neue Personen sehen nichts, fremder Ursprung und Abgemeldete können nichts merken', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Neu Hier'))
  await s.form('/los/fertig', { skip: '1' })
  const r = await s.req('/'); assert.equal(r.status, 200)
  assert.doesNotMatch(await r.text(), /id="wasneu"/)
  assert.equal((await s.form('/neu/gesehen', { version: APP_VERSION })).status, 204)
  const fremd = await s.req('/neu/gesehen', { method: 'POST', headers: { origin: 'https://fremd.example', 'content-type': 'application/x-www-form-urlencoded' }, body: 'version=0.1.0' })
  assert.equal(fremd.status, 403)
  const ohne = await fetch(srv.base + '/neu/gesehen', { method: 'POST', redirect: 'manual', headers: { origin: srv.base } })
  assert.notEqual(ohne.status, 204)
})
