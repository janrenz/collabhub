// Skills am Projekt: nur Besitzer:in verknüpft, nur eigene/Team-Skills; Mitglieder bekommen nur die geprüfte Fassung, lesend
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session, loginLink, mcpClient } from './helpers.mjs'

let srv, admin, anna, ben, cem, aCall, bCall, cCall
const MD = (name, extra = '') => `---\nname: ${name}\ndescription: Hilft beim ${name}, wenn es gebraucht wird.\n---\n\n# ${name}\n${extra}`
const fresh = async name => { const s = await session(srv, await loginLink(srv.base, name)); await s.form('/los/fertig', { skip: '1' }); return s }
const approve = (s, id, body) => s.req(`/d/${id}/skill/approve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const state = async (s, id) => (await s.req(`/d/${id}/skill/state`)).json()
before(async () => {
  srv = await startServer()
  admin = await session(srv)
  anna = await fresh('Anna Skillprojekt'); ben = await fresh('Ben Skillprojekt'); cem = await fresh('Cem Skillprojekt')
  aCall = mcpClient(srv, await anna.agentKey('A')); bCall = mcpClient(srv, await ben.agentKey('B')); cCall = mcpClient(srv, await cem.agentKey('C'))
})
after(() => srv?.stop())

test('Verknüpfen: nur Besitzer:in, nur eigene oder Team-Skills; Mitglieder nur geprüfte Fassung, lesend', async () => {
  const pr = (await aCall('project_create', { titel: 'Skillprojekt' })).json
  const p = await aCall('project_get', { id: pr.id })
  assert.ok(!p.isError, p.text)
  // Ben wird Mitglied
  const h = await (await anna.req(`/p/${pr.id}/mitglieder`)).text()
  await anna.form(`/p/${pr.id}/settings`, { add: /<option value="([a-f0-9]+)">Ben Skillprojekt/.exec(h)[1] })
  const sk = (await aCall('create', { kind: 'skill', title: 'Elternbrief', markdown: MD('elternbrief') })).json.id
  // fremder, nicht geteilter Skill (Cem) lässt sich nicht verknüpfen: Anna sieht ihn nicht einmal
  const fremd = (await cCall('create', { kind: 'skill', title: 'Cems Skill', markdown: MD('cems-skill') })).json.id
  assert.equal((await anna.form(`/p/${pr.id}/skills`, { skill: fremd })).headers.get('location'), `/p/${pr.id}/skills?fehler=${encodeURIComponent('Skill nicht gefunden.')}`)
  // Ben (Mitglied, nicht Besitzer) darf nicht verknüpfen
  assert.equal((await ben.form(`/p/${pr.id}/skills`, { skill: sk })).status, 403)
  assert.ok((await bCall('project_skill', { id: pr.id, skill: sk, aktion: 'verknuepfen' })).isError)
  // Anna verknüpft
  assert.equal((await anna.form(`/p/${pr.id}/skills`, { skill: sk })).status, 303)
  let page = await (await anna.req(`/p/${pr.id}/skills`)).text()
  assert.match(page, /aria-label="Skills"[\s\S]*elternbrief[\s\S]*Ungeprüft/)
  // Ungeprüft: Ben bekommt nichts, Projektseite sagt es
  assert.equal((await bCall('skill_list')).json.skills.filter(s => s.id === sk).length, 0)
  assert.ok((await bCall('skill_get', { skill: sk })).isError)
  assert.match(await (await ben.req(`/p/${pr.id}/skills`)).text(), /Für Mitglieder noch nicht nutzbar/)
  assert.equal((await bCall('project_get', { id: pr.id })).json.skills[0].nutzbar, false)
  // Freigabe: Anna teilt mit Admin, beide geben frei
  const adminEmail = 'admin@schule.example'
  assert.ok(!(await aCall('share', { id: sk, email: adminEmail })).isError)
  let st = await state(anna, sk)
  st = await (await approve(anna, sk, { role: 'owner', hash: st.hash })).json()
  st = await (await approve(admin, sk, { role: "admin", hash: st.hash })).json();
  assert.equal(st.status, 'geprueft')
  // Jetzt bekommt Ben die geprüfte Fassung, nur lesend
  const l = (await bCall('skill_list', { projekt: pr.id })).json.skills
  assert.equal(l.length, 1); assert.equal(l[0].status, 'geprueft'); assert.deepEqual(l[0].ueber_projekt, ['Skillprojekt'])
  assert.match((await bCall('skill_get', { skill: 'elternbrief' })).json.skill_md, /# elternbrief/)
  assert.equal((await ben.req(`/d/${sk}`)).status, 404, 'kein Editor')
  assert.equal((await ben.req(`/d/${sk}/export.zip`)).status, 404)
  assert.ok((await bCall('edit', { id: sk, find: '# elternbrief', replace: '# böse' })).isError, 'nicht schreiben')
  assert.match(await (await ben.req('/skills')).text(), /über Projekt Skillprojekt, nur lesend/)
  // Anna ändert: Arbeitsstand ungeprüft, Ben bekommt weiter die geprüfte Fassung, auch mit fassung=aktuell
  assert.ok(!(await aCall('edit', { id: sk, find: '# elternbrief', replace: '# elternbrief neu' })).isError)
  const g = (await bCall('skill_get', { skill: sk, fassung: 'aktuell' })).json
  assert.equal(g.status, 'geprueft'); assert.doesNotMatch(g.skill_md, /neu/)
  // Cem ist kein Mitglied: nichts
  assert.ok((await cCall('skill_get', { skill: sk })).isError)
  // Lösen wirkt sofort
  assert.ok(!(await aCall('project_skill', { id: pr.id, skill: sk, aktion: 'loesen' })).isError)
  assert.ok((await bCall('skill_get', { skill: sk })).isError)
  assert.doesNotMatch(await (await anna.req(`/p/${pr.id}/skills`)).text(), /aria-label="Skills"[\s\S]*elternbrief[\s\S]*Lösen/)
})

test('Team-Skill einer anderen Person lässt sich verknüpfen; wird er nicht mehr geteilt, wirkt der Verweis nicht mehr', async () => {
  const pr = (await aCall('project_create', { titel: 'Teamprojekt' })).json
  const sk = (await cCall('create', { kind: 'skill', title: 'Teamskill', markdown: MD('teamskill'), fuer_alle: true })).json.id
  const r = await aCall('project_skill', { id: pr.id, skill: sk, aktion: 'verknuepfen' })
  assert.ok(!r.isError, r.text)
  assert.equal((await aCall('project_get', { id: pr.id })).json.skills.length, 1)
  assert.ok(!(await cCall('share', { id: sk, fuer_alle: false })).isError)
  assert.equal((await aCall('project_get', { id: pr.id })).json.skills.length, 0)
  assert.doesNotMatch(await (await anna.req(`/p/${pr.id}/skills`)).text(), /teamskill/i)
})
