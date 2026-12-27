// Prüft einen laufenden CollabHub-Container: Startet er, und gehen die Teile, die Pakete und Dateien nachladen?
// Aufruf: node scripts/container-probe.mjs http://localhost:3000 (SETUP_TOKEN wie in test/helpers.mjs)
// Die übrigen Tests laufen mit allen Entwicklungspaketen; was nur im Abbild fehlt, fällt erst hier auf.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { SETUP_TOKEN, session, mcpClient } from '../test/helpers.mjs'

const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const base = process.argv[2] || 'http://localhost:3000'
let bereit
for (let i = 0; i < 60 && !bereit; i++) {
  bereit = await fetch(base + '/healthz').then(r => r.ok && r.json(), () => null)
  if (!bereit) await new Promise(resolve => setTimeout(resolve, 500))
}
assert.ok(bereit?.ok, 'Der Server antwortet nicht.')
assert.equal(bereit.version, version)
const r = await fetch(base + '/setup', { method: 'POST', redirect: 'manual', headers: { origin: base, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: SETUP_TOKEN, name: 'Test Admin', email: 'admin@schule.example' }) })
assert.ok(r.status < 400, `Einrichten: ${r.status}`)
const admin = await session({ base })
const mcp = mcpClient({ base }, await admin.agentKey())

for (const [kind, edit, op] of [
  ['tafel', 'tafel_edit', { op: 'add', elements: [{ type: 'sticky', x: 0, y: 0, text: 'Hallo' }] }],
  ['board', 'board_edit', { op: 'add', elements: [{ type: 'rectangle', x: 0, y: 0, text: 'Hallo' }] }]
]) {
  const id = await admin.create(kind, `Probe ${kind}`)
  const e = await mcp(edit, { id, ops: [op] })
  assert.equal(e.isError, false, `${edit}: ${e.text}`)
  assert.ok(e.content.some(c => c.type === 'image'), `${edit}: kein Vorschaubild`)
  assert.equal((await admin.req(`/d/${id}`)).status, 200)
}
const vorlage = await mcp('create', { kind: 'tafel', title: 'Probe Vorlage', vorlage: 'kanban' })
assert.equal(vorlage.isError, false, vorlage.text)
for (const p of ['/', '/neu', '/hilfe', '/hilfe/whiteboard', '/skills', '/static/tafel/index.html', '/static/tafel/engine.js']) assert.equal((await admin.req(p)).status, 200, p)
console.log(`Container in Ordnung: ${version}`)
