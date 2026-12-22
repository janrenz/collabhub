// Rechte-Vorschau beim Verschieben ins Projekt und heraus; Teilen-Leiste kennt den Zugriff über das Projekt
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(() => srv?.stop())
const fresh = async name => { const s = await session(srv, await loginLink(srv.base, name)); await s.form('/los/fertig', { skip: '1' }); return s }
const idOf = r => r.headers.get('location').split('/').pop().split('?')[0]

test('Ins Projekt legen zeigt, wer Zugriff bekommt; direkt Geteilte behalten ihn beim Herausnehmen', async () => {
  const anna = await fresh('Rechte Anna'); const ben = await fresh('Rechte Ben'); const cem = await fresh('Rechte Cem')
  const pid = idOf(await anna.form('/projekte', { title: 'Rechteprojekt' }))
  const html = await (await anna.req(`/p/${pid}/mitglieder`)).text()
  const benId = /<option value="([a-f0-9]+)">Rechte Ben/.exec(html)[1]
  const cemId = /<option value="([a-f0-9]+)">Rechte Cem/.exec(html)[1]
  await anna.form(`/p/${pid}/settings`, { add: benId })
  const doc = idOf(await anna.form('/docs', { kind: 'text', title: 'Notenliste' }))
  // direkt mit Cem geteilt (außerhalb des Projekts)
  await anna.form(`/d/${doc}/settings`, { add: cemId })
  // Ins Projekt über das „…“-Menü: Vorschau nennt Ben, nicht Cem (hat schon Zugriff)
  let r = await anna.form(`/d/${doc}/projekt`, { project: pid, back: '/assets' })
  assert.equal(r.status, 200)
  let t = await r.text()
  assert.match(t, /Bekommen Zugriff[\s\S]*Rechte Ben/)
  assert.doesNotMatch(t.split('Bekommen Zugriff')[1].split('</div>')[0], /Rechte Cem/)
  assert.doesNotMatch(t, /Verlieren Zugriff/)
  assert.equal((await ben.req(`/d/${doc}`)).status, 404, 'noch nichts passiert')
  r = await anna.form(`/d/${doc}/projekt`, { project: pid, back: '/assets', bestaetigt: '1' })
  assert.equal(r.status, 303)
  assert.equal((await ben.req(`/d/${doc}`)).status, 200)
  // Teilen-Leiste: Zugriff über das Projekt mit Mitgliedern, Cem direkt
  const ed = await (await anna.req(`/d/${doc}`)).text()
  assert.match(ed, /"via":\{"id":"[a-f0-9]+","title":"Rechteprojekt","team":false,"people":\[[^\]]*Rechte Ben/)
  assert.match(ed, /"editors":\[[^\]]*Rechte Cem/)
  // Herausnehmen: Ben verliert, Cem behält
  r = await anna.form(`/d/${doc}/projekt`, { project: '', back: '/assets' })
  t = await r.text()
  assert.match(t, /Verlieren Zugriff[\s\S]*Rechte Ben/)
  assert.doesNotMatch(t.split('Verlieren Zugriff')[1].split('</div>')[0], /Rechte Cem/)
  await anna.form(`/d/${doc}/projekt`, { project: '', back: '/assets', bestaetigt: '1' })
  assert.equal((await ben.req(`/d/${doc}`)).status, 404)
  assert.equal((await cem.req(`/d/${doc}`)).status, 200)
})

test('Ohne Änderung am Zugriff keine Rückfrage; Projekt nur für mich', async () => {
  const dora = await fresh('Rechte Dora')
  const pid = idOf(await dora.form('/projekte', { title: 'Nur Dora' }))
  const doc = idOf(await dora.form('/docs', { kind: 'text', title: 'Privat' }))
  const r = await dora.form(`/d/${doc}/projekt`, { project: pid, back: '/assets' })
  assert.equal(r.status, 303)
  const r2 = await dora.form(`/p/${pid}/remove`, { doc })
  assert.equal(r2.status, 303)
})
