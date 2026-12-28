// MCP App: läuft in Claude o. Ä. in einem abgeschotteten iframe.
// Ablauf nach MCP-Apps-Spezifikation: ui/initialize -> ui/notifications/initialized -> ui/notifications/tool-result.
// Das Werkzeug-Ergebnis bringt in _meta einen kurzlebigen Schlüssel für genau dieses Dokument mit.
// Ist das Dokument geladen, sagt die Ansicht dem Host per ui/update-model-context, was offen ist
// (Kennung, Art, Titel, Link), damit das Modell „schreib das ins Dokument“ auf dieses Dokument bezieht.
import { start } from './main.js'
import { KINDS } from './core.js'

const root = document.getElementById('root')
let n = 0
const waiting = new Map()
const send = msg => window.parent.postMessage({ jsonrpc: '2.0', ...msg }, '*')
const request = (method, params) => new Promise((resolve, reject) => { const id = ++n; waiting.set(id, { resolve, reject }); send({ id, method, params }) })
const host = {
  openLink: url => request('ui/open-link', { url }).catch(() => window.open(url, '_blank')),
  // Ist die Ansicht schon groß (vom Host so geöffnet oder über das Menü), führt derselbe Knopf zurück in den Chat
  fullscreen: () => request('ui/request-display-mode', { mode: mode === 'fullscreen' ? 'inline' : 'fullscreen' }).then(applyMode).catch(() => {})
}
let started = false
let mode = 'inline'

// Der Host nennt den Modus beim Start, bei jedem Wechsel (dort steht nur, was sich geändert hat) und als Antwort auf unsere Bitte
const applyMode = r => { mode = r?.displayMode || r?.mode || mode }

// Hell/dunkel bestimmt der Host, nicht das Betriebssystem: Die Regeln für (prefers-color-scheme: dark) gelten hier
// genau dann, wenn der Host dunkel meldet. Ohne Angabe entscheidet weiter das Betriebssystem.
const dunkelRegeln = new Set()
function applyTheme (ctx) {
  const t = ctx?.theme
  if (!t) return
  document.documentElement.style.colorScheme = t
  document.documentElement.dataset.theme = t
  for (const blatt of document.styleSheets) {
    let regeln; try { regeln = blatt.cssRules } catch { continue }
    for (const r of regeln) if (r.media && /^\(prefers-color-scheme:\s*dark\)$/.test(r.media.mediaText)) dunkelRegeln.add(r)
  }
  for (const r of dunkelRegeln) r.media.mediaText = t === 'dark' ? 'all' : 'not all'
}

// Kein Schlüssel, nur was das Modell zum Ansprechen des Dokuments braucht. Hosts ohne Unterstützung antworten mit Fehler: egal.
function modelContext (info, e) {
  const doc = { id: info.docId || e.id, kind: info.kind || e.kind, title: info.title || '', link: `${e.base}/d/${info.docId || e.id}` }
  const art = KINDS[doc.kind]?.label || info.plugin?.name || doc.kind
  return {
    content: [{ type: 'text', text: `Neben dem Chat ist in CollabHub ${art} „${doc.title}“ offen (id ${doc.id}). Bezieht sich die Person auf „das Dokument“, ist dieses gemeint: mit den CollabHub-Werkzeugen und dieser id bearbeiten, nicht neu anlegen.` }],
    structuredContent: { collabhub: doc }
  }
}
function tellModel (info, e) { request('ui/update-model-context', modelContext(info, e)).catch(() => {}) }

async function begin (result) {
  if (started) return
  const e = result?._meta?.['werkzeuge/embed']
  if (!e) { root.innerHTML = `<p class="muted" style="padding:16px">${String((result?.content || []).map(c => c.text || '').join(' ') || 'Kein Werkzeug geöffnet.').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`; return }
  started = true
  try {
    const u = new URL(`${e.base}/api/embed/${e.id}`); u.searchParams.set('t', e.token)
    const info = await (await fetch(u)).json()
    if (info.error) throw new Error(info.error)
    await start(root, { ...info, base: e.base, token: e.token, embed: true, host })
    tellModel(info, e)
  } catch (err) {
    root.innerHTML = `<p class="error" style="padding:16px">Werkzeug konnte nicht geladen werden: ${String(err.message).replace(/</g, '&lt;')}. <a href="${e.base}/d/${e.id}" target="_blank">Im Browser öffnen</a></p>`
  }
}

window.addEventListener('message', ev => {
  if (ev.source !== window.parent) return
  const m = ev.data
  if (!m || m.jsonrpc !== '2.0') return
  if (m.id != null && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result); return }
  if (m.method === 'ui/notifications/tool-result') begin(m.params)
  if (m.method === 'ui/notifications/host-context-changed') { applyTheme(m.params); applyMode(m.params) }
  if (m.method === 'ui/resource-teardown' && m.id != null) send({ id: m.id, result: {} })
})

// availableDisplayModes hier nur noch für ältere Clients, neuere lesen es an der Ressource (server/mcp.js)
request('ui/initialize', { appInfo: { name: 'collabhub', version: '0.2.0' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2026-01-26' })
  .then(r => { applyTheme(r?.hostContext); applyMode(r?.hostContext); send({ method: 'ui/notifications/initialized', params: {} }) })
  .catch(() => {})

// Größe an den Host melden
new ResizeObserver(() => send({ method: 'ui/notifications/size-changed', params: { height: Math.max(560, document.documentElement.scrollHeight) } })).observe(document.body)
