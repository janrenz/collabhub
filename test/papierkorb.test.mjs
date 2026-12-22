// Papierkorb (Soft Delete): Löschen versteckt nur, Wiederherstellen, endgültig löschen, nur die Besitzerin
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { startServer, session, mcpClient, loginLink, ROOT } from './helpers.mjs'

let srv
before(async () => { srv = await startServer() })
after(async () => { await srv?.stop() })

test('Löschen legt in den Papierkorb, Wiederherstellen holt alles zurück', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Papierkorb Eins'))
  const other = await session(srv, await loginLink(srv.base, 'Papierkorb Zwei'))
  const call = mcpClient(srv, await s.agentKey())
  const id = (await call('create', { kind: 'text', title: 'Wichtiger Text', markdown: '# Wichtiger Text\n\nInhalt bleibt erhalten.', fuer_alle: true })).json.id
  assert.equal((await other.req(`/d/${id}`)).status, 200)

  const r = await s.form(`/d/${id}/settings`, { delete: '1' })
  assert.equal(r.status, 303)
  assert.match(r.headers.get('location'), /^\/papierkorb\?neu=/)
  // Unsichtbar und gesperrt: für alle, auch für Agenten und in der Suche
  assert.equal((await s.req(`/d/${id}`)).status, 404)
  assert.match(await (await s.req(`/d/${id}`)).text(), /im Papierkorb/)
  assert.equal((await other.req(`/d/${id}`)).status, 404)
  assert.equal((await call('read', { id })).isError, true)
  assert.ok(!(await (await s.req('/')).text()).includes('Wichtiger Text'))
  const list = await (await s.req('/papierkorb')).text()
  assert.match(list, /Wichtiger Text/)
  assert.match(list, /noch 30 Tage/)
  // Andere sehen es nicht im eigenen Papierkorb und können es nicht wiederherstellen
  assert.ok(!(await (await other.req('/papierkorb')).text()).includes('Wichtiger Text'))
  assert.equal((await other.form(`/papierkorb/${id}`, { aktion: 'wiederherstellen' })).status, 404)

  const back = await s.form(`/papierkorb/${id}`, { aktion: 'wiederherstellen' })
  assert.equal(back.status, 303)
  assert.equal(back.headers.get('location'), `/d/${id}`)
  assert.equal((await other.req(`/d/${id}`)).status, 200)
  assert.match((await call('read', { id })).text, /Inhalt bleibt erhalten/)
})

test('Karten mit Vorschau, Wiederherstellen in der Liste, alles auf einmal', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Papierkorb Vier'))
  const other = await session(srv, await loginLink(srv.base, 'Papierkorb Fünf'))
  const a = await s.create('text', 'Karte A'); const b = await s.create('text', 'Karte B'); const c = await s.create('text', 'Karte C')
  for (const id of [a, b, c]) await s.form(`/d/${id}/settings`, { delete: '1' })
  // Vorschaubild nur für die Besitzerin
  assert.equal((await s.req(`/d/${a}/thumb.svg`)).status, 200)
  assert.equal((await other.req(`/d/${a}/thumb.svg`)).status, 404)
  // Aus der Liste wiederherstellen bleibt in der Liste, mit Hinweis
  const r = await s.form(`/papierkorb/${a}`, { aktion: 'wiederherstellen', ziel: 'liste' })
  assert.equal(r.headers.get('location'), `/papierkorb?wieder=${a}`)
  assert.match(await (await s.req(`/papierkorb?wieder=${a}`)).text(), /„Karte A“ ist wiederhergestellt/)
  assert.doesNotMatch(await (await other.req(`/papierkorb?wieder=${a}`)).text(), /Karte A/, 'fremder Hinweis bleibt leer')
  // Leeren nur mit Bestätigung und nur Eigenes
  const fremd = await other.create('text', 'Fremd im Korb'); await other.form(`/d/${fremd}/settings`, { delete: '1' })
  assert.equal((await s.form('/papierkorb/alle', { aktion: 'leeren' })).status, 400)
  assert.equal((await s.form('/papierkorb/alle', { aktion: 'wiederherstellen' })).status, 303)
  assert.equal((await s.req(`/d/${b}`)).status, 200)
  for (const id of [b, c]) await s.form(`/d/${id}/settings`, { delete: '1' })
  assert.equal((await s.form('/papierkorb/alle', { aktion: 'leeren', confirm: '1' })).status, 303)
  const list = await (await s.req('/papierkorb')).text()
  assert.match(list, /Der Papierkorb ist leer/)
  assert.match(await (await other.req('/papierkorb')).text(), /Fremd im Korb/)
})

test('Endgültig löschen nur mit Bestätigung', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Papierkorb Drei'))
  const id = await s.create('text', 'Weg damit')
  await s.form(`/d/${id}/settings`, { delete: '1' })
  assert.equal((await s.form(`/papierkorb/${id}`, { aktion: 'endgueltig' })).status, 400)
  assert.match(await (await s.req('/papierkorb')).text(), /Weg damit/)
  assert.equal((await s.form(`/papierkorb/${id}`, { aktion: 'endgueltig', confirm: '1' })).status, 303)
  assert.ok(!(await (await s.req('/papierkorb')).text()).includes('Weg damit'))
  assert.equal((await s.form(`/papierkorb/${id}`, { aktion: 'wiederherstellen' })).status, 404)
})

test('Nach Ablauf der Frist löscht das Aufräumen endgültig, jüngere bleiben', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'collabhub-trash-'))
  try {
    const code = `
      await (await import('./server/plugins.js')).lade(); const store = await import('./server/store.js'); const docs = await import('./server/docs.js'); const l = await import('./server/loeschen.js')
      const s = store.db(); s.people.p1 = { id: 'p1', kind: 'human', name: 'P' }
      const a = docs.createDoc(s.people.p1, 'Alt', '# Alt', 'text'); const b = docs.createDoc(s.people.p1, 'Neu', '# Neu', 'text')
      docs.trashDoc(a.id, s.people.p1); docs.trashDoc(b.id, s.people.p1)
      s.docs[a.id].trashed.at -= 31 * 86400000
      const n = l.pruneTrash()
      console.log(JSON.stringify({ n, alt: !!docs.getMeta(a.id), neu: !!docs.getMeta(b.id), datei: fs.existsSync(path.join(process.env.DATA_DIR, 'docs', a.id + '.bin')) }))
      process.exit(0)`
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', `import fs from 'node:fs'; import path from 'node:path'; ${code}`], { cwd: ROOT, env: { ...process.env, DATA_DIR: dir, NODE_ENV: 'test' } }).toString()
    assert.deepEqual(JSON.parse(out.trim().split('\n').pop()), { n: 1, alt: false, neu: true, datei: false })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
