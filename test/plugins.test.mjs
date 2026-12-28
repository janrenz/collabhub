// Plugin-Schnittstelle: eingebaute Arten sind an, Admins schalten sie, eigene kommen aus PLUGINS_DIR
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { startServer, session, loginLink, mcpClient, ROOT, SETUP_TOKEN } from './helpers.mjs'

const EINGEBAUT = ['text', 'sheet', 'presenton', 'board', 'tafel', 'db', 'einheit', 'slides', 'app', 'skill', 'transkript']
const toolNames = async (srv, key) => {
  const r = await fetch(srv.base + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) })
  return (await r.json()).result.tools
}
const zustand = html => Object.fromEntries([...html.matchAll(/id="plugin-(\w+)" data-an="([01])"/g)].map(m => [m[1], m[2] === '1']))

test('Alle bisherigen Arten sind Plugins und eingeschaltet; nur Admins kommen auf die Seite', async () => {
  const srv = await startServer()
  try {
    const admin = await session(srv)
    assert.deepEqual(zustand(await (await admin.req('/plugins')).text()), Object.fromEntries(EINGEBAUT.map(k => [k, true])))
    const andere = await session(srv, await loginLink(srv.base, 'Lehrkraft'))
    assert.equal((await andere.req('/plugins')).status, 403)
    assert.equal((await andere.form('/plugins', { id: 'board', an: '0' })).status, 403)
    assert.equal((await admin.form('/plugins', { id: 'text', an: '0' })).status, 400, 'Text bleibt immer an')
    assert.equal((await admin.form('/plugins', { id: 'gibtsnicht', an: '1' })).status, 400)
  } finally { await srv.stop() }
})

test('Ausgeschaltet: nichts Neues, Werkzeuge weg, Vorhandenes bleibt offen; wieder an wie vorher', async () => {
  const srv = await startServer()
  try {
    const a = await session(srv); const key = await a.agentKey(); const mcp = mcpClient(srv, key)
    const id = await a.create('db', 'Aufgaben')
    assert.equal((await a.form('/plugins', { id: 'db', an: '0' })).status, 303)
    // Oberfläche
    assert.doesNotMatch(await (await a.req('/assets')).text(), /name="kind" value="db"/)
    assert.equal((await a.form('/docs', { kind: 'db', title: 'Neu' })).status, 403)
    assert.equal((await a.form(`/d/${id}/copy`, {})).status, 403)
    assert.equal((await a.req(`/d/${id}`)).status, 200, 'Vorhandenes öffnet weiter')
    assert.equal((await a.req(`/d/${id}/export.csv`)).status, 200)
    // Agenten: lesen ja, ändern und anlegen nein
    assert.ok(!(await toolNames(srv, key)).some(t => t.name === 'db_edit'))
    const r = await mcp('read', { id }); assert.equal(r.json.art, 'db'); assert.match(r.json.so_aendern, /ausgeschaltet/)
    assert.ok((await mcp('create', { kind: 'db', title: 'Neu' })).isError)
    assert.ok((await mcp('copy', { id })).isError)
    assert.equal((await mcp('list', { kind: 'db' })).json.gesamt, 1, 'als Filter weiter erlaubt')
    // Import
    await a.form('/plugins', { id: 'board', an: '0' })
    const imp = await a.req('/import', { method: 'POST', headers: { 'x-filename': 'x.excalidraw' }, body: '{}' })
    assert.equal(imp.status, 400); assert.match((await imp.json()).error, /Whiteboard.*ausgeschaltet/)
    // Wieder an
    await a.form('/plugins', { id: 'db', an: '1' })
    assert.ok(!(await mcp('db_edit', { id, ops: [{ op: 'add', values: { Name: 'Eins' } }] })).isError)
  } finally { await srv.stop() }
})

test('Tabelle: bedingte Formatierung kommt in öffentlichem Link und früherer Fassung an', async () => {
  const srv = await startServer()
  try {
    const a = await session(srv); const mcp = mcpClient(srv, await a.agentKey())
    const id = (await mcp('create', { kind: 'sheet', title: 'Noten', cells: { A1: 'Note', A2: 5 } })).json.id
    const f = await mcp('sheet_format', { id, range: 'A2:A9', condition: 'ge', value: 5 }); assert.ok(!f.isError, f.text)
    const formate = html => Object.keys(JSON.parse(/id="pub-data">([\s\S]*?)<\/script>/.exec(html)[1]).data.formats || {}).length
    await a.form(`/d/${id}/public`, { confirm: '1', days: '7' })
    const url = /"url":"([^"]+\/s\/[^"]+)"/.exec(await (await a.req(`/d/${id}`)).text())[1]
    assert.equal(formate(await (await fetch(url)).text()), 1)
    const v = (await mcp('history', { id })).json.at(-1).v
    assert.equal(formate(await (await a.req(`/d/${id}/fassung/${v}`)).text()), 1)
  } finally { await srv.stop() }
})

test('Ausgeschaltete Text-Arten sind für write und edit gesperrt', async () => {
  const srv = await startServer()
  try {
    const a = await session(srv); const mcp = mcpClient(srv, await a.agentKey())
    const id = await a.create('app', 'Quiz')
    await a.form('/plugins', { id: 'app', an: '0' })
    assert.match((await mcp('write', { id, content: '<p>x</p>' })).text, /ausgeschaltet/)
  } finally { await srv.stop() }
})

test('Eigenes Plugin: aus bis zum Einschalten, dann anlegen, ändern, suchen, exportieren, öffentlich teilen', async () => {
  const srv = await startServer({ PLUGINS_DIR: path.join(ROOT, 'beispiele/plugins') })
  try {
    const a = await session(srv); const key = await a.agentKey(); const mcp = mcpClient(srv, key)
    assert.equal(zustand(await (await a.req('/plugins')).text()).checkliste, false)
    assert.equal((await a.form('/docs', { kind: 'checkliste', title: 'X' })).status, 403)
    await a.form('/plugins', { id: 'checkliste', an: '1' })
    assert.match(await (await a.req('/assets')).text(), /name="kind" value="checkliste"/)

    const c = await mcp('create', { kind: 'checkliste', title: 'Klassenfahrt', punkte: ['Bus buchen', 'Elternbrief'] })
    assert.ok(!c.isError, c.text); const id = c.json.id
    const p = (await mcp('read', { id })).json.punkte
    assert.deepEqual(p.map(x => x.text), ['Bus buchen', 'Elternbrief'])
    const e = await mcp('checkliste_edit', { id, abhaken: [p[0].id], hinzufuegen: ['Packliste'] })
    assert.ok(!e.isError, e.text)
    assert.ok((await mcp('checkliste_edit', { id, abhaken: ['nein'] })).isError)
    assert.equal((await mcp('search', { query: 'Packliste' })).json.treffer[0].id, id)
    assert.equal(await (await a.req(`/d/${id}/export.md`)).text(), '- [x] Bus buchen\n- [ ] Elternbrief\n- [ ] Packliste\n')
    assert.match(await (await a.req(`/d/${id}/thumb.svg`)).text(), /Elternbrief/)
    // Versionen und Kopie
    const v = (await mcp('history', { id })).json
    assert.ok(!(await mcp('restore', { id, v: v[0].v })).isError)
    assert.deepEqual((await mcp('read', { id })).json.punkte.map(x => x.fertig), [false, false])
    assert.equal((await a.req(`/d/${id}/fassung/${v[0].v}`)).status, 200)
    assert.ok(!(await mcp('copy', { id })).isError)
    // Fremde haben keinen Zugriff, auch nicht über das Werkzeug des Plugins
    const b = await session(srv, await loginLink(srv.base, 'Fremd')); const bm = mcpClient(srv, await b.agentKey())
    assert.match((await bm('checkliste_edit', { id, hinzufuegen: ['x'] })).text, /kein Zugriff/)
    // Editor bekommt die Oberfläche genannt, der Server liefert nur web/
    const html = await (await a.req(`/d/${id}`)).text()
    const web = /"web":"(\/plugins\/checkliste\/view\.js[^"]*)"/.exec(html)[1]
    const js = await fetch(srv.base + web); assert.equal(js.status, 200); assert.match(js.headers.get('content-type'), /javascript/)
    for (const weg of ['/plugins/checkliste/plugin.js', '/plugins/checkliste/..%2fplugin.js', '/plugins/checkliste/%2e%2e/plugin.js']) assert.notEqual((await fetch(srv.base + weg, { redirect: 'manual' })).status, 200, weg)
    // Öffentlicher Link
    await a.form(`/d/${id}/public`, { confirm: '1', days: '7' })
    const url = /"url":"([^"]+\/s\/[^"]+)"/.exec(await (await a.req(`/d/${id}`)).text())?.[1]
    assert.ok(url, 'Link angelegt')
    assert.match(await (await fetch(url)).text(), /Bus buchen/)
  } finally { await srv.stop() }
})

test('Kaputte Plugins halten den Server nicht auf; fehlt ein Plugin, bleiben seine Assets unversehrt', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugins-')); const data = fs.mkdtempSync(path.join(os.tmpdir(), 'daten-'))
  const lege = (id, js, web = true) => { fs.mkdirSync(path.join(dir, id, 'web'), { recursive: true }); fs.writeFileSync(path.join(dir, id, 'plugin.js'), js); if (web) fs.writeFileSync(path.join(dir, id, 'web/view.js'), 'export const mount = () => {}') }
  fs.cpSync(path.join(ROOT, 'beispiele/plugins/checkliste'), path.join(dir, 'checkliste'), { recursive: true })
  lege('kaputt', 'export default {{')
  lege('alt', "export default { api: 99, id: 'alt', name: 'Alt', textInhalt: 'markdown' }")
  lege('sheet', "export default { api: 1, id: 'sheet', name: 'Übernahme', textInhalt: 'markdown' }")
  lege('dreist', "export default { api: 1, id: 'dreist', name: 'Dreist', textInhalt: 'markdown', werkzeuge ({ tool }) { tool('share', 'x', {}, async () => {}) } }")
  const srv = await startServer({ PLUGINS_DIR: dir, DATA_DIR: data })
  let id
  try {
    const a = await session(srv); const key = await a.agentKey(); const mcp = mcpClient(srv, key)
    const html = await (await a.req('/plugins')).text()
    for (const x of ['kaputt', 'alt', 'sheet']) assert.match(html, new RegExp(`<li>${x}: `))
    await a.form('/plugins', { id: 'dreist', an: '1' }); await a.form('/plugins', { id: 'checkliste', an: '1' })
    assert.equal((await toolNames(srv, key)).filter(t => t.name === 'share').length, 1, 'Kernwerkzeug nicht überschrieben')
    id = (await mcp('create', { kind: 'checkliste', title: 'Bleibt', punkte: ['Eins'] })).json.id
  } finally { await srv.stop() }
  const bin = () => fs.readFileSync(path.join(data, 'docs', `${id}.bin`))
  const vorher = bin()
  // Neustart ohne Plugins, dann wieder mit: gleiche Daten, dasselbe Asset
  const starte = async env => {
    const proc = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(srv.port), PUBLIC_URL: srv.base, DATA_DIR: data, SETUP_TOKEN, NODE_ENV: 'test', ...env }, stdio: 'ignore' })
    for (let i = 0; i < 100; i++) { try { if ((await fetch(srv.base + '/healthz')).ok) break } catch {} await new Promise(resolve => setTimeout(resolve, 100)) }
    return { base: srv.base, stop: () => new Promise(resolve => { proc.on('exit', resolve); proc.kill() }) }
  }
  const ohne = await starte({ PLUGINS_DIR: '' })
  try {
    const a = await session(ohne); const mcp = mcpClient(ohne, await a.agentKey())
    assert.equal((await a.req(`/d/${id}`)).status, 503)
    assert.equal((await a.req('/assets')).status, 200)
    assert.match(await (await a.req('/plugins')).text(), /1 Asset braucht/)
    assert.ok((await mcp('write', { id, content: 'weg' })).isError)
    assert.ok((await mcp('copy', { id })).isError)
  } finally { await ohne.stop() }
  assert.ok(vorher.equals(bin()), 'Inhalt unverändert')
  const wieder = await starte({ PLUGINS_DIR: dir })
  try {
    const a = await session(wieder); const mcp = mcpClient(wieder, await a.agentKey())
    assert.equal((await mcp('read', { id })).json.punkte[0].text, 'Eins')
  } finally { await wieder.stop(); fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(data, { recursive: true, force: true }) }
})
