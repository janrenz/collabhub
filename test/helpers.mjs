// Startet einen echten Server mit leerem Datenordner und bietet Anmelden, Web- und MCP-Aufrufe.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'

export const ROOT = path.resolve(new URL('..', import.meta.url).pathname)
export const SETUP_TOKEN = 'test-setup-token-123'

export const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) }); s.on('error', reject) })

// Tests der Art „Folien“ legen sie noch neu an: wie ein Admin, der Neues wieder erlaubt. frisch: Auslieferungszustand
export async function startServer ({ frisch = false, ...env } = {}) {
  const port = await freePort()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'collabhub-test-'))
  const base = `http://localhost:${port}`
  if (!frisch) fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ plugins: { slides: true } }))
  const proc = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), PUBLIC_URL: base, DATA_DIR: dir, SETUP_TOKEN, NODE_ENV: 'test', ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  proc.stdout.on('data', d => { log += d }); proc.stderr.on('data', d => { log += d })
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(base + '/login'); if (r.status < 500) break } catch {}
    if (proc.exitCode !== null) throw new Error('Server beendet:\n' + log)
    await new Promise(r => setTimeout(r, 100))
  }
  const r = await fetch(base + '/setup', { method: 'POST', redirect: 'manual', headers: { origin: base, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: SETUP_TOKEN, name: 'Test Admin', email: 'admin@schule.example' }) })
  if (r.status >= 400) throw new Error('Einrichten fehlgeschlagen: ' + r.status)
  return {
    base, dir, port, log: () => log,
    async stop () { proc.kill(); await new Promise(r => proc.exitCode !== null ? r() : proc.on('exit', r)); fs.rmSync(dir, { recursive: true, force: true }) }
  }
}

// Login-Link für eine neue Person (die Admin-Person lädt ein); ohne Name: Link der Admin-Person
let invited = 0
export async function loginLink (base, name) {
  const j = await (await fetch(base + '/admin/login-link', { method: 'POST', headers: { authorization: 'Bearer ' + SETUP_TOKEN } })).json()
  if (!name) return j.link
  const admin = await session({ base }, j.link)
  const html = await (await admin.form('/people', { name, email: `person${Date.now()}${++invited}${Math.random().toString(36).slice(2, 6)}@schule.example` })).text()
  const m = /id="neuer-link"[\s\S]*?data-copy="([^"]+)"/.exec(html)
  if (!m) throw new Error('Kein Login-Link für ' + name)
  return m[1].replace(/&amp;/g, '&')
}

// Browserlose Sitzung mit Cookie (Admin-Person oder eigener Login-Link)
export async function session (srv, link) {
  link = link || await loginLink(srv.base)
  const t = new URL(link).searchParams.get('t')
  const r = await fetch(srv.base + '/login/link', { method: 'POST', redirect: 'manual', headers: { origin: srv.base, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ t }) })
  const cookie = (r.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).join('; ')
  if (!cookie) throw new Error('Keine Sitzung erhalten')
  const req = (p, opts = {}) => fetch(srv.base + p, { redirect: 'manual', ...opts, headers: { cookie, origin: srv.base, ...(opts.headers || {}) } })
  return {
    cookie, req,
    form: (p, data) => req(p, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data) }),
    async create (kind, title) { const r = await req('/docs', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ kind, title }) }); return r.headers.get('location').split('/').pop() },
    async agentKey (name = 'Testagent') { const html = await (await req('/keys', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ name }) })).text(); const m = /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(html); if (!m) throw new Error('Kein Schlüssel'); return m[1] }
  }
}

// MCP über HTTP (JSON-RPC), gibt { text, json, isError } zurück
export function mcpClient (srv, key) {
  let id = 1
  return async function call (name, args = {}) {
    const r = await fetch(srv.base + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: id++, method: 'tools/call', params: { name, arguments: args } }) })
    const raw = await r.text()
    const line = raw.split('\n').find(l => l.startsWith('data: ')) ?? raw
    const msg = JSON.parse(line.replace(/^data: /, ''))
    if (msg.error) return { text: msg.error.message, isError: true }
    const text = msg.result?.content?.[0]?.text ?? ''
    let json = null; try { json = JSON.parse(text) } catch {}
    return { text, json, isError: !!msg.result?.isError, content: msg.result?.content ?? [] }
  }
}
