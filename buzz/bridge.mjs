#!/usr/bin/env node
// Brücke für Buzz-Plugins: Plugin-Seiten dürfen keinen WebSocket öffnen, aber über
// host.spawn einen lokalen Prozess starten und dessen stdio streamen. Dieser Prozess
// hält die Live-Verbindung (Yjs) zu einem CollabHub-Dokument und reicht Frames durch.
// Aufruf: node bridge.mjs <basis-url> <dokument-id>; Schlüssel (nt_…) in COLLABHUB_TOKEN.
// stdout/stdin: eine Zeile je Frame, base64. Steuerzeilen beginnen mit "#": #open, #close <code> <grund>.
// Ohne Abhängigkeiten; braucht Node 22+ (eingebauter WebSocket).
import readline from 'node:readline'
// Als Datei: argv = [node, skript, url, dok]; mit node -e: [node, url, dok]
const [base, doc] = process.argv.slice(/\.m?js$/.test(process.argv[1] || '') ? 2 : 1)
const token = process.env.COLLABHUB_TOKEN || ''
const out = s => process.stdout.write(s + '\n')
// stdout an eine Pipe ist asynchron: erst leeren, dann beenden
let quitting = false
const quit = (line, code = 0) => { if (quitting) return; quitting = true; process.stdout.write(line + '\n', () => process.exit(code)) }
const problem = typeof WebSocket !== 'function' ? 'Node 22 oder neuer nötig'
  : !/^https?:\/\//.test(base || '') || !/^[a-f0-9]+$/.test(doc || '') || !/^nt_\S+$/.test(token) ? 'Aufruf: bridge.mjs <url> <dokument> mit COLLABHUB_TOKEN=nt_…' : ''
if (problem) quit('#close 4000 ' + problem, 2)
else start()

function start () {
  const ws = new WebSocket(base.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws/' + doc, { headers: { authorization: 'Bearer ' + token } })
  ws.binaryType = 'arraybuffer'
  const pending = []
  ws.onopen = () => { out('#open'); for (const f of pending.splice(0)) ws.send(f) }
  ws.onmessage = e => out(Buffer.from(e.data).toString('base64'))
  ws.onclose = e => quit(`#close ${e.code} ${e.reason || ''}`.trim())
  // Abgelehnter Handshake (403 u. a.): Node meldet nur error, nie close
  ws.onerror = () => { if (ws.readyState !== 1) quit('#close 1006 Verbindung abgelehnt') }
  const rl = readline.createInterface({ input: process.stdin })
  rl.on('line', line => {
    if (!line || line[0] === '#') { if (line === '#end') ws.close(); return }
    const f = Buffer.from(line, 'base64')
    ws.readyState === 1 ? ws.send(f) : pending.push(f)
  })
  rl.on('close', () => ws.close())
}
