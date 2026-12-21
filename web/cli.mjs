#!/usr/bin/env node
// KI-CollabHub auf der Kommandozeile. Ohne Abhängigkeiten, braucht Node 18+.
// Schlüssel: Umgebungsvariable COLLABHUB_KEY oder Datei ~/.config/collabhub/key (auf der Startseite unter „Agenten verbinden“ erzeugen).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BASE = (process.env.COLLABHUB_URL || '__PUBLIC_URL__').replace(/\/$/, '')
const KEYFILE = path.join(os.homedir(), '.config', 'collabhub', 'key')
const key = () => process.env.COLLABHUB_KEY || (fs.existsSync(KEYFILE) ? fs.readFileSync(KEYFILE, 'utf8').trim() : '')

const HELP = `KI-CollabHub (${BASE})

  collabhub login <schlüssel>      Schlüssel speichern (~/.config/collabhub/key, nur für dich lesbar)
  collabhub whoami                 als wer du arbeitest
  collabhub list [art]             Werkzeuge auflisten (text, sheet, slides, app)
  collabhub read <id>              Inhalt lesen
  collabhub new <art> <titel>      anlegen; Inhalt aus stdin (Markdown, HTML oder JSON)
  collabhub write <id>             Text/App-Code ersetzen, Inhalt aus stdin
  collabhub comment <id> <text>    Kommentar schreiben
  collabhub search <suchwort>      in allen Werkzeugen suchen
  collabhub tools                  alle Werkzeuge des Servers mit Beschreibung
  collabhub call <tool> [json]     beliebiges Werkzeug aufrufen, z. B. call sheet_set '{"id":"…","cells":{"A1":"1"}}'
  collabhub mcp-config             Konfiguration für MCP-Programme ausgeben
  collabhub skills                 Skills mit Prüfstatus auflisten
  collabhub skills pull [ordner]   geprüfte Skills installieren/aktualisieren (Standard ~/.claude/skills)
                                   --auch-ungeprueft  auch ungeprüfte (Arbeitsstand)   --ja  ohne Rückfrage

Beispiel: cat notizen.md | collabhub new text "Meine Notizen"`

let n = 0
async function rpc (method, params) {
  const k = key()
  if (!k) { console.error('Kein Schlüssel. Erst: collabhub login <schlüssel> (Startseite → Agenten verbinden)'); process.exit(2) }
  const r = await fetch(BASE + '/mcp', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + k, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params })
  })
  if (r.status === 401) { console.error('Schlüssel ungültig oder entzogen.'); process.exit(2) }
  const j = await r.json()
  if (j.error) { console.error(j.error.message || JSON.stringify(j.error)); process.exit(1) }
  return j.result
}
async function call (name, args = {}) {
  const res = await rpc('tools/call', { name, arguments: args })
  const text = (res.content || []).map(c => c.text || '').join('\n')
  if (res.isError) { console.error(text); process.exit(1) }
  return text
}
const stdin = async () => { if (process.stdin.isTTY) return ''; let s = ''; for await (const c of process.stdin) s += c; return s }

// Skills in einen Ordner holen. Nur Ordner mit .collabhub.json (von hier installiert) werden geändert;
// fremde Ordner gleichen Namens bleiben unberührt. Vor dem Schreiben zeigt der Befehl die Änderungen.
const SAFE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/
const safeRel = p => typeof p === 'string' && p.length <= 200 && !p.startsWith('/') && !p.includes('\\') && p.split('/').every(x => x && x !== '..' && x !== '.')
async function ask (q) {
  if (!process.stdin.isTTY) return false
  process.stdout.write(q + ' [j/N] ')
  for await (const c of process.stdin) { process.stdin.pause(); return /^j/i.test(String(c).trim()) }
  return false
}
async function skillsPull (args) {
  const flags = new Set(args.filter(x => x.startsWith('--')))
  const dir = path.resolve((args.find(x => !x.startsWith('--')) || path.join(os.homedir(), '.claude', 'skills')).replace(/^~(?=$|\/)/, os.homedir()))
  const list = JSON.parse(await call('skill_list', flags.has('--auch-ungeprueft') ? {} : { nur_geprueft: true })).skills
  if (!list.length) { console.log('Keine passenden Skills.'); return }
  fs.mkdirSync(dir, { recursive: true })
  const plan = []
  for (const s of list) {
    if (!SAFE_NAME.test(s.name || '')) { console.log(`übersprungen: „${s.titel}“ (ungültiger name)`); continue }
    const target = path.join(dir, s.name)
    const markerFile = path.join(target, '.collabhub.json')
    let marker = null
    if (fs.existsSync(target)) {
      try { marker = JSON.parse(fs.readFileSync(markerFile, 'utf8')) } catch {}
      if (!marker || marker.id !== s.id) { console.log(`übersprungen: ${s.name} (Ordner gibt es schon, stammt nicht aus diesem Skill)`); continue }
      if (marker.hash === s.hash) { console.log(`aktuell:      ${s.name}`); continue }
    }
    plan.push({ s, target, marker })
  }
  if (!plan.length) return
  console.log('\nÄnderungen:')
  for (const { s, marker } of plan) console.log(`  ${marker ? 'aktualisieren' : 'neu'}: ${s.name} (${s.status === 'geprueft' ? 'geprüft' : 'UNGEPRÜFT'}, ${s.dateien + 1} Dateien)`)
  if (!flags.has('--ja') && !(await ask(`\n${plan.length} Skill(s) nach ${dir} schreiben?`))) { console.log('Nichts geschrieben. Mit --ja ohne Rückfrage.'); return }
  for (const { s, target, marker } of plan) {
    const d = JSON.parse(await call('skill_get', { skill: s.id, alle: true, ...(s.status === 'geprueft' ? {} : { fassung: 'aktuell' }) }))
    const files = { 'SKILL.md': { inhalt: d.skill_md }, ...d.dateien }
    if (Object.keys(files).some(p => !safeRel(p))) { console.log(`übersprungen: ${s.name} (ungültiger Pfad im Skill)`); continue }
    // Nur Dateien entfernen, die beim letzten Mal von hier geschrieben wurden
    for (const old of (marker?.files || [])) if (safeRel(old) && !(old in files)) fs.rmSync(path.join(target, old), { force: true })
    for (const [p, v] of Object.entries(files)) {
      const f = path.join(target, p)
      if (!f.startsWith(target + path.sep)) continue
      fs.mkdirSync(path.dirname(f), { recursive: true })
      fs.writeFileSync(f, v.base64 ? Buffer.from(v.base64, 'base64') : v.inhalt)
    }
    fs.writeFileSync(path.join(target, '.collabhub.json'), JSON.stringify({ id: d.id, name: d.name, hash: d.hash, status: d.status, quelle: BASE, files: Object.keys(files), geholt: new Date().toISOString() }, null, 2) + '\n')
    console.log(`geschrieben:  ${s.name}${d.status === 'geprueft' ? '' : ' (ungeprüft)'}`)
  }
}

const [cmd, ...a] = process.argv.slice(2)
switch (cmd) {
  case 'login': {
    if (!a[0]) { console.error('collabhub login <schlüssel>'); process.exit(2) }
    fs.mkdirSync(path.dirname(KEYFILE), { recursive: true, mode: 0o700 })
    fs.writeFileSync(KEYFILE, a[0].trim() + '\n', { mode: 0o600 })
    process.env.COLLABHUB_KEY = a[0].trim()
    console.log(await call('whoami'))
    break
  }
  case 'whoami': console.log(await call('whoami')); break
  case 'list': console.log(await call('list', a[0] ? { kind: a[0] } : {})); break
  case 'read': console.log(await call('read', { id: a[0] })); break
  case 'search': console.log(await call('search', { query: a.join(' ') })); break
  case 'comment': console.log(await call('comment', { id: a[0], text: a.slice(1).join(' ') })); break
  case 'new': {
    const [kind, ...t] = a; const body = await stdin(); const args = { kind, title: t.join(' ') || 'Ohne Titel' }
    if (body.trim()) {
      if (kind === 'app') args.html = body
      else if (kind === 'sheet') args.cells = JSON.parse(body)
      else if (kind === 'slides') args.slides = JSON.parse(body)
      else args.markdown = body
    }
    console.log(await call('create', args)); break
  }
  case 'write': console.log(await call('write', { id: a[0], content: await stdin() })); break
  case 'tools': {
    const { tools } = await rpc('tools/list', {})
    for (const t of tools) console.log(`${t.name}\n  ${t.description}\n`)
    break
  }
  case 'skills':
    if (a[0] === 'pull') await skillsPull(a.slice(1))
    else for (const s of JSON.parse(await call('skill_list')).skills) console.log(`${s.status === 'geprueft' ? '✓' : '·'} ${s.name || s.titel}  ${s.status === 'geprueft' ? 'geprüft' : 'ungeprüft'}\n  ${s.description}`)
    break
  case 'call': console.log(await call(a[0], a[1] ? JSON.parse(a[1]) : {})); break
  case 'mcp-config':
    console.log(JSON.stringify({ mcpServers: { collabhub: { type: 'http', url: BASE + '/mcp', headers: { Authorization: 'Bearer ${COLLABHUB_KEY}' } } } }, null, 2)); break
  default: console.log(HELP)
}
