// Skills: Modell (Kopf, Prüfliste, Pfade) und Integration (MCP, ZIP, Vier-Augen-Freigabe, geprüfte Fassung, Katalog, CLI)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import { parseSkill, checkSkill, checkPath, starterSkill, reviewStatus, slug } from '../shared/skillmodel.js'
import { startServer, session, mcpClient, loginLink, ROOT } from './helpers.mjs'

const MD = name => `---\nname: ${name}\ndescription: Schreibt Protokolle im Stil des Teams, wenn jemand ein Besprechungsprotokoll braucht.\n---\n\n# Protokoll\n\nSiehe [Beispiele](references/beispiele.md).\n`
const levels = ws => ws.map(w => `${w.level}:${w.id}`)

// ---------- Modell ----------
test('Modell: Kopf lesen, Starter ist fehlerfrei, slug', () => {
  assert.equal(parseSkill(MD('protokoll')).data.name, 'protokoll')
  assert.match(parseSkill('# ohne Kopf').error, /YAML-Kopf fehlt/)
  assert.match(parseSkill('---\nname: [\n---\n').error, /ungültig/)
  assert.deepEqual(checkSkill(starterSkill('Protokoll schreiben')), [])
  assert.equal(parseSkill(starterSkill('Größen prüfen')).data.name, 'groessen-pruefen')
  assert.equal(slug('  Hallo Welt!! '), 'hallo-welt')
})

test('Modell: Prüfliste findet falsche Namen, fehlende Beschreibung, tote Verweise, Geheimnisse, Skripte', () => {
  assert.deepEqual(levels(checkSkill(MD('protokoll'), { 'references/beispiele.md': 'x' })), [])
  assert.ok(levels(checkSkill(MD('protokoll'), {})).includes('warnung:verweis:references/beispiele.md'))
  assert.ok(levels(checkSkill(MD('Protokoll_Team'))).includes('fehler:name'))
  assert.ok(levels(checkSkill(MD('claude-helfer'))).includes('fehler:name'))
  assert.ok(levels(checkSkill('---\nname: a\n---\nText')).includes('fehler:description'))
  assert.ok(levels(checkSkill(`---\nname: a\ndescription: ${'x'.repeat(1100)}\n---\n`)).includes('fehler:description'))
  const secret = checkSkill(MD('a'), { 'references/beispiele.md': 'ok', 'scripts/run.sh': 'export TOKEN=ghp_' + 'a'.repeat(30) })
  assert.ok(levels(secret).includes('fehler:geheimnis:scripts/run.sh'))
  assert.ok(levels(secret).includes('hinweis:skripte'))
})

test('Modell: Pfade sind relativ und ohne ..', () => {
  assert.equal(checkPath('./references/a.md'), 'references/a.md')
  for (const bad of ['../x', '/etc/passwd', 'a//b', 'SKILL.md', 'a/../b', '', '__proto__', 'a/constructor']) assert.throws(() => checkPath(bad))
})

test('Modell: Prüfstatus braucht Besitzer:in und Admin für dieselbe Fassung', () => {
  const o = { id: 'o', name: 'Olga', at: 1 }; const a = { id: 'a', name: 'Ada', at: 2 }
  assert.equal(reviewStatus(null, null, 'h1').status, 'ungeprueft')
  assert.equal(reviewStatus({ hash: 'h1', owner: o }, null, 'h1').status, 'ungeprueft')
  assert.equal(reviewStatus({ hash: 'h1', owner: o, admin: a }, null, 'h1').status, 'geprueft')
  const changed = reviewStatus({ hash: 'h1', owner: o, admin: a }, { hash: 'h1' }, 'h2')
  assert.equal(changed.status, 'ungeprueft'); assert.ok(changed.olderApproved); assert.match(changed.text, /Seit der letzten Prüfung geändert/)
})

// ---------- Integration ----------
let srv, admin, owner, call, adminCall
before(async () => {
  srv = await startServer()
  admin = await session(srv)
  owner = await session(srv, await loginLink(srv.base, 'Olga Owner'))
  call = mcpClient(srv, await owner.agentKey('Skill-Agent'))
  adminCall = mcpClient(srv, await admin.agentKey('Admin-Agent'))
})
after(async () => { await srv?.stop() })

const approve = (s, id, body) => s.req(`/d/${id}/skill/approve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const state = async (s, id) => (await s.req(`/d/${id}/skill/state`)).json()

test('MCP: Skill anlegen, Dateien ändern, lesen; SKILL.md mit edit', async () => {
  const c = await call('create', { kind: 'skill', title: 'Protokoll', markdown: MD('protokoll'), fuer_alle: true })
  assert.ok(!c.isError, c.text)
  const id = c.json.id
  assert.ok(c.json.pruefliste.some(w => /references\/beispiele\.md/.test(w)))
  const f = await call('skill_files', { id, ops: [{ op: 'set', path: 'references/beispiele.md', content: '# Beispiel' }, { op: 'set', path: 'assets/logo.png', base64: Buffer.from([137, 80, 78, 71]).toString('base64'), type: 'image/png' }] })
  assert.ok(!f.isError, f.text)
  assert.deepEqual(f.json.dateien.sort(), ['assets/logo.png', 'references/beispiele.md'])
  assert.ok(!f.json.pruefliste.some(w => /references\/beispiele/.test(w)))
  const bad = await call('skill_files', { id, ops: [{ op: 'set', path: 'ok.md', content: 'x' }, { op: 'set', path: '../boese', content: 'x' }] })
  assert.ok(bad.isError); assert.match(bad.text, /Nichts wurde geändert/)
  const e = await call('edit', { id, find: '# Protokoll', replace: '# Protokolle schreiben' })
  assert.ok(!e.isError, e.text)
  const r = await call('read', { id })
  assert.match(r.json.skill_md, /# Protokolle schreiben/)
  assert.equal(r.json.pruefung.status, 'ungeprueft')
  assert.equal(r.json.dateien.length, 2)
  const g = await call('skill_get', { skill: 'protokoll', datei: 'references/beispiele.md' })
  assert.equal(g.json.inhalt, '# Beispiel')
  const l = await call('skill_list')
  assert.equal(l.json.skills[0].name, 'protokoll'); assert.equal(l.json.skills[0].status, 'ungeprueft')
  assert.equal((await call('skill_list', { nur_geprueft: true })).json.anzahl, 0)
})

test('Freigabe: Besitzer:in + Admin = geprüft; Änderung macht ungeprüft, Agenten bekommen die geprüfte Fassung', async () => {
  const id = (await call('skill_list')).json.skills.find(s => s.name === 'protokoll').id
  let st = await state(owner, id)
  assert.deepEqual(st.roles, ['owner'])
  assert.deepEqual((await state(admin, id)).roles, ['admin'])
  // Falsche Prüfsumme wird abgelehnt, Admin kann nicht als Besitzer:in freigeben
  assert.equal((await approve(owner, id, { role: 'owner', hash: 'alt' })).status, 400)
  assert.equal((await approve(admin, id, { role: 'owner', hash: st.hash })).status, 400)
  st = await (await approve(owner, id, { role: 'owner', hash: st.hash })).json()
  assert.equal(st.status, 'ungeprueft'); assert.match(st.text, /es fehlt ein Admin/)
  st = await (await approve(admin, id, { role: 'admin', hash: st.hash })).json()
  assert.equal(st.status, 'geprueft')
  assert.equal((await call('skill_list', { nur_geprueft: true })).json.anzahl, 1)
  // Änderung: Arbeitsstand ungeprüft, ausgeliefert wird weiter die geprüfte Fassung
  await call('insert', { id, markdown: '\nNeuer Absatz.\n', position: 'end' })
  assert.equal((await state(owner, id)).status, 'ungeprueft')
  const g = await call('skill_get', { skill: id })
  assert.equal(g.json.status, 'geprueft'); assert.equal(g.json.fassung, 'geprueft'); assert.doesNotMatch(g.json.skill_md, /Neuer Absatz/)
  const cur = await call('skill_get', { skill: id, fassung: 'aktuell' })
  assert.equal(cur.json.status, 'ungeprueft'); assert.match(cur.json.skill_md, /Neuer Absatz/)
  // Agenten können nicht freigeben (kein Werkzeug), Protokoll hält die Freigaben fest
  const tools = await (await fetch(srv.base + '/hilfe')).text()
  assert.doesNotMatch(tools, /skill_approve/)
})

test('Freigabe: Fehler in der Prüfliste verhindern sie; eigene Skills eines Admins brauchen einen zweiten Admin', async () => {
  const c = await adminCall('create', { kind: 'skill', title: 'Kaputt', markdown: '---\nname: Kaputt Name\n---\n' })
  const st = await state(admin, c.json.id)
  assert.deepEqual(st.roles, ['owner'])
  const r = await approve(admin, c.json.id, { role: 'owner', hash: st.hash })
  assert.equal(r.status, 400); assert.match((await r.json()).error, /Prüfliste enthält Fehler/)
})

test('ZIP: Export und Import (Web und MCP), Binärdateien bleiben erhalten', async () => {
  const id = (await call('skill_list')).json.skills.find(s => s.name === 'protokoll').id
  const r = await owner.req(`/d/${id}/export.zip`)
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/zip')
  const files = unzipSync(new Uint8Array(await r.arrayBuffer()))
  assert.deepEqual(Object.keys(files).sort(), ['protokoll/SKILL.md', 'protokoll/assets/logo.png', 'protokoll/references/beispiele.md'])
  assert.deepEqual([...files['protokoll/assets/logo.png']], [137, 80, 78, 71])
  const geprueft = unzipSync(new Uint8Array(await (await owner.req(`/d/${id}/export.zip?fassung=geprueft`)).arrayBuffer()))
  assert.doesNotMatch(strFromU8(geprueft['protokoll/SKILL.md']), /Neuer Absatz/)
  // Import über die Oberfläche: SKILL.md in einem Unterordner, Systemdateien werden ignoriert
  const zip = zipSync({ 'mein-skill/SKILL.md': strToU8(MD('mein-skill')), 'mein-skill/references/beispiele.md': strToU8('B'), '__MACOSX/x': strToU8('x'), 'mein-skill/.DS_Store': strToU8('x') })
  const imp = await owner.req('/import', { method: 'POST', headers: { 'x-filename': 'mein-skill.zip' }, body: zip })
  const j = await imp.json()
  assert.equal(imp.status, 200, JSON.stringify(j))
  const rr = await call('read', { id: j.id })
  assert.equal(rr.json.art, 'skill'); assert.deepEqual(rr.json.dateien.map(d => d.pfad), ['references/beispiele.md'])
  // MCP-Import; Archiv ohne SKILL.md oder mit ../ wird abgelehnt
  const m = await call('import_skill', { base64: Buffer.from(zipSync({ 'SKILL.md': strToU8(MD('direkt')) })).toString('base64') })
  assert.ok(!m.isError, m.text); assert.equal(m.json.name, 'direkt')
  assert.match((await call('import_skill', { base64: Buffer.from(zipSync({ 'a.md': strToU8('x') })).toString('base64') })).text, /fehlt SKILL\.md/)
  assert.ok((await call('import_skill', { base64: Buffer.from(zipSync({ 'SKILL.md': strToU8(MD('x')), '../boese.sh': strToU8('x') })).toString('base64') })).isError)
})

test('Katalog /skills, Suche, Versionen und Kopie', async () => {
  const html = await (await owner.req('/skills')).text()
  assert.match(html, /<h1>Skills<\/h1>/); assert.match(html, /protokoll/); assert.match(html, /✓ Geprüft/)
  assert.match(html, /skills pull/)
  const s = await call('search', { query: 'beispiel' })
  assert.ok(s.json.treffer?.some?.(h => h.art === 'skill') || /skill/.test(s.text))
  const id = (await call('skill_list')).json.skills.find(x => x.name === 'protokoll').id
  const h = await call('history', { id })
  assert.ok(h.json.length >= 2 || /Geprüft/.test(h.text))
  const cp = await call('copy', { id, title: 'Protokoll (Kopie)' })
  assert.ok(!cp.isError, cp.text)
  const cpId = cp.json?.id || /"id":\s*"([^"]+)"/.exec(cp.text)?.[1]
  const cs = await state(owner, cpId)
  assert.equal(cs.status, 'ungeprueft') // Freigaben werden nicht mitkopiert
})

test('Übersicht zeigt keine Skills (nur /skills)', async () => {
  await call('create', { kind: 'text', title: 'Beispieltext neben Skills', markdown: 'beispiel' })
  const home = await (await owner.req('/assets?seite=1')).text()
  assert.match(home, /Beispieltext neben Skills/)
  assert.doesNotMatch(home, /Protokoll \(Kopie\)/)
  assert.doesNotMatch(home, /value="skill"|data-k="skill"/)
  const api = await (await owner.req('/api/docs?kind=skill')).json()
  assert.equal(api.total, 0)
  const all = await (await owner.req('/api/docs')).json()
  assert.doesNotMatch(all.html, /Protokoll/)
  const hits = await (await owner.req('/api/search?q=beispiel')).json()
  assert.match(hits.html, /text neben Skills/)
  assert.doesNotMatch(hits.html, /Protokoll/)
})

test('CLI: skills pull installiert geprüfte Skills, lässt fremde Ordner in Ruhe und aktualisiert per Prüfsumme', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-pull-'))
  try {
    fs.mkdirSync(path.join(dir, 'direkt')) // fremder Ordner gleichen Namens
    const key = await owner.agentKey('CLI')
    const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'web/cli.mjs'), 'skills', 'pull', dir, ...args], { env: { ...process.env, COLLABHUB_URL: srv.base, COLLABHUB_KEY: key }, encoding: 'utf8' })
    let r = run()
    assert.match(r.stdout, /neu: protokoll/); assert.match(r.stdout, /Nichts geschrieben/)
    assert.ok(!fs.existsSync(path.join(dir, 'protokoll')))
    r = run('--ja')
    assert.equal(r.status, 0, r.stderr)
    assert.match(fs.readFileSync(path.join(dir, 'protokoll/SKILL.md'), 'utf8'), /name: protokoll/)
    assert.doesNotMatch(fs.readFileSync(path.join(dir, 'protokoll/SKILL.md'), 'utf8'), /Neuer Absatz/) // geprüfte Fassung
    assert.deepEqual([...fs.readFileSync(path.join(dir, 'protokoll/assets/logo.png'))], [137, 80, 78, 71])
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'protokoll/.collabhub.json'), 'utf8')).status, 'geprueft')
    assert.ok(!fs.existsSync(path.join(dir, 'mein-skill'))) // ungeprüft: nicht ohne --auch-ungeprueft
    r = run('--ja')
    assert.match(r.stdout, /aktuell: +protokoll/)
    r = run('--ja', '--auch-ungeprueft')
    assert.match(r.stdout, /übersprungen: direkt/)
    assert.deepEqual(fs.readdirSync(path.join(dir, 'direkt')), [])
    assert.ok(fs.existsSync(path.join(dir, 'mein-skill/SKILL.md')))
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
