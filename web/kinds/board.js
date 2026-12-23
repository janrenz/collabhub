// Whiteboard (Excalidraw). Y.Doc: board = Y.Map Element-ID -> Element (JSON), bfiles = Y.Map Datei-ID -> { id, mimeType, url, created }.
// Eigene Yjs-Bindung: lokale Änderungen gehen mit höherer Element-Version ins Y.Map, fremde Änderungen
// führt Excalidraws reconcileElements mit dem lokalen Stand zusammen (wie in Excalidraws eigener Zusammenarbeit).
// Excalidraw + React kommen aus einem eigenen Bündel (dist/board/engine.js) und laden erst hier.
import { api, esc } from '../core.js'
import { orderedElements } from '../../shared/boardmodel.js'
import { bindeStift } from './stift.js'
import { istZettel } from '../board-farben.js'

const LOCAL = 'board-local' // Herkunft eigener Transaktionen
const FLUSH_MS = 50 // Ziehen erzeugt viele Änderungen: gebündelt ins Y.Doc
const POINTER_MS = 40

const key = e => `${e.version}:${e.versionNonce}`
const plain = e => JSON.parse(JSON.stringify(e))
const dataBlob = url => {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(url)
  if (!m) throw new Error('Unbekanntes Bildformat')
  const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3])
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return new Blob([bytes], { type: m[1] })
}
const fileOf = f => ({ id: f.id, mimeType: f.mimeType, dataURL: f.url, created: f.created || 0 })

// Für die Versionsliste: Texte statt JSON
export function describe (text) {
  try {
    const d = JSON.parse(text || '{}')
    const els = orderedElements(d.elements || {})
    const texts = els.filter(e => e.type === 'text' && e.text).map(e => '• ' + e.text.replace(/\s+/g, ' '))
    return `${els.length} Elemente${texts.length ? '\n' + texts.join('\n') : ''}`
  } catch { return text }
}

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const ydoc = conn.ydoc
  const ymap = ydoc.getMap('board')
  const yfiles = ydoc.getMap('bfiles')
  const base = cfg.base || ''
  ctx.describe = describe
  work.classList.add('board-work')
  work.innerHTML = '<div class="board-host" id="boardhost"><p class="muted board-msg" role="status">Whiteboard wird geladen …</p></div><p class="board-err small" id="boarderr" role="alert" hidden></p>'
  const host = work.querySelector('#boardhost')
  const errEl = work.querySelector('#boarderr')
  const showErr = msg => { errEl.textContent = msg; errEl.hidden = !msg; if (msg) setTimeout(() => { if (errEl.textContent === msg) errEl.hidden = true }, 6000) }
  if (!ctx.zeile) ctx.tools.innerHTML = `<a class="btn small" href="${esc(base)}/d/${encodeURIComponent(cfg.docId || '')}/export.excalidraw${cfg.token ? '?t=' + encodeURIComponent(cfg.token) : ''}" target="_blank" rel="noopener" title="Als Excalidraw-Datei herunterladen (lässt sich in excalidraw.com oder hier wieder importieren)">↓ excalidraw</a>`

  // Hell/dunkel wie die Seite (MCP App: data-theme vom Host). Im Schatten-DOM (Buzz-Plugin) entscheidet
  // die Klasse "dark" am Wirt, weil der Host das Thema selbst schaltet.
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const shadowHost = work.getRootNode()?.host || null
  const theme = () => {
    if (shadowHost) return shadowHost.classList.contains('dark') ? 'dark' : 'light'
    const t = document.documentElement.dataset.theme; return t === 'dark' || (!t && dark.matches) ? 'dark' : 'light'
  }

  const synced = new Promise(resolve => {
    if (conn.provider.synced) return resolve()
    const on = s => { if (s) { conn.provider.off('sync', on); resolve() } }
    conn.provider.on('sync', on)
  })

  let eng = null
  let ui = null
  let xapi = null
  const known = new Map() // Element-ID -> "version:nonce", was im Y.Map steht oder von dort kam
  const uploading = new Set()
  let latest = null
  let timer = null
  let lastSel = '{}'
  // Anzahl sichtbarer Elemente am Element (für Tests und Hilfsmittel)
  const count = els => { host.dataset.elements = String(els.filter(e => !e.isDeleted).length) }

  function flush () {
    timer = null
    if (!latest) return
    const { elements, appState, files } = latest
    latest = null
    count(elements)
    const changes = []
    for (const e of elements) if (known.get(e.id) !== key(e)) { changes.push(e); known.set(e.id, key(e)) }
    if (changes.length) ydoc.transact(() => { for (const e of changes) ymap.set(e.id, plain(e)) }, LOCAL)
    const sel = JSON.stringify(appState?.selectedElementIds || {})
    if (sel !== lastSel) { lastSel = sel; conn.awareness.setLocalStateField('sel', appState?.selectedElementIds || {}) }
    for (const [id, f] of Object.entries(files || {})) if (!yfiles.has(id) && !uploading.has(id) && String(f.dataURL || '').startsWith('data:')) upload(id, f)
  }

  // Bilder landen unter /media (nicht im Dokument), im Y.Doc nur die Adresse
  async function upload (id, f) {
    uploading.add(id)
    try {
      const blob = dataBlob(f.dataURL) // nicht per fetch: die CSP erlaubt keine data:-Verbindungen
      let url
      if (cfg.uploadImage) url = await cfg.uploadImage(blob) // Einbettung ohne direkten Netzzugang (Buzz-Plugin)
      else {
        const r = await api(cfg, `/d/${cfg.docId}/media`, { method: 'POST', body: blob })
        const j = await r.json().catch(() => ({}))
        if (!r.ok || !j.url) throw new Error(j.error || `Fehler ${r.status}`)
        url = j.url
      }
      if (typeof url !== 'string' || !url) throw new Error('Keine Adresse für das Bild')
      yfiles.set(id, { id, mimeType: f.mimeType, url, created: f.created || Date.now() })
    } catch (e) {
      showErr(`Bild konnte nicht gespeichert werden: ${e.message}`)
    } finally { uploading.delete(id) }
  }

  // Fremde Änderungen übernehmen
  let pendingRemote = new Set()
  let remoteTimer = null
  function applyRemote () {
    remoteTimer = null
    if (!xapi) return
    const ids = [...pendingRemote]; pendingRemote = new Set()
    const remote = ids.map(id => ymap.get(id)).filter(e => e && typeof e === 'object')
    if (!remote.length) return
    flush() // eigene, noch nicht gesendete Änderungen zuerst
    const restored = eng.restoreElements(remote, null, { refreshDimensions: false, repairBindings: true })
    const merged = eng.reconcileElements(xapi.getSceneElementsIncludingDeleted(), restored, xapi.getAppState())
    xapi.updateScene({ elements: merged, captureUpdate: eng.CaptureUpdateAction.NEVER })
    count(merged)
    const byId = new Map(merged.map(e => [e.id, e]))
    for (const r of remote) { const m = byId.get(r.id); if (m && m.version === r.version && m.versionNonce === r.versionNonce) known.set(r.id, key(r)) }
  }
  ymap.observe((ev, tr) => {
    if (tr.origin === LOCAL) return
    for (const k of ev.keysChanged) pendingRemote.add(k)
    if (!remoteTimer) remoteTimer = setTimeout(applyRemote, 0)
  })
  yfiles.observe((ev, tr) => {
    if (!xapi || tr.origin === LOCAL) return
    const add = [...ev.keysChanged].map(k => yfiles.get(k)).filter(f => f?.url)
    if (add.length) xapi.addFiles(add.map(fileOf))
  })

  // Mauszeiger und Auswahl der anderen
  let lastPtr = 0
  const onPointerUpdate = ({ pointer, button }) => {
    const t = Date.now(); if (t - lastPtr < POINTER_MS) return
    lastPtr = t
    conn.awareness.setLocalStateField('pointer', { x: pointer.x, y: pointer.y, tool: pointer.tool, button })
  }
  function collaborators () {
    if (!xapi) return
    const m = new Map()
    for (const [cid, s] of conn.awareness.getStates()) {
      if (cid === ydoc.clientID || !s.user) continue
      if (!s.pointer && !s.sel) continue
      const c = s.user.color || '#888'
      m.set(String(cid), { id: s.user.id, username: s.user.name, color: { background: c, stroke: c }, pointer: s.pointer ? { x: s.pointer.x, y: s.pointer.y, tool: s.pointer.tool === 'laser' ? 'laser' : 'pointer' } : undefined, button: s.pointer?.button || 'up', selectedElementIds: s.sel || {} })
    }
    xapi.updateScene({ collaborators: m })
  }
  conn.awareness.on('change', collaborators)

  async function start () {
    // Excalidraw lädt Schriften von hier (sonst vom CDN, das die CSP sperrt)
    window.EXCALIDRAW_ASSET_PATH = `${base}/static/board/`
    // Einbettungen, die keine Skripte von hier laden dürfen (Buzz-Plugin), bringen die Engine selbst mit
    // (cfg.boardEngine: async host => Modul wie web/board-engine.jsx; hängt den Stil selbst ein, z. B. in host.getRootNode())
    const loadEngine = cfg.boardEngine || (() => {
      if (!document.querySelector('link[data-board-css]')) {
        const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${base}/static/board/engine.css`; l.dataset.boardCss = '1'
        document.head.append(l)
      }
      return import(/* @vite-ignore */ `${base}/static/board/engine.js`)
    })
    ;[eng] = await Promise.all([loadEngine(host), synced])
    const els = orderedElements(ymap.toJSON(), { deleted: true })
    for (const e of els) known.set(e.id, key(e))
    const files = Object.values(yfiles.toJSON()).filter(f => f?.url).map(fileOf)
    host.innerHTML = ''
    count(els)
    ui = eng.mount(host, {
      initialElements: eng.restoreElements(els, null, { refreshDimensions: false, repairBindings: true }),
      files: Object.fromEntries(files.map(f => [f.id, f])),
      theme: theme(),
      name: cfg.title,
      onReady: a => { if (!xapi) bindeStift(work, a, eng.flushSync); xapi = a; collaborators(); if (els.some(e => !e.isDeleted)) requestAnimationFrame(() => a.scrollToContent(undefined, { fitToViewport: true, viewportZoomFactor: 0.8, animate: false })) },
      onChange: (elements, appState, fs) => { const t = appState.editingTextElement; host.classList.toggle('schreibt-zettel', !!t?.containerId && istZettel(elements.find(e => e.id === t.containerId))); latest = { elements, appState, files: fs }; if (!timer) timer = setTimeout(flush, FLUSH_MS) },
      onPointerUpdate
    })
    // Barrierefreiheit: zwei Knöpfe von Excalidraw haben keinen bzw. einen unpassenden Namen (axe)
    let fixing = 0
    const fixA11y = () => {
      fixing = 0
      const menu = host.querySelector('.main-menu-trigger')
      if (menu && !menu.getAttribute('aria-label')) menu.setAttribute('aria-label', 'Hauptmenü')
      const zoom = host.querySelector('.reset-zoom-button')
      const want = zoom && `${zoom.textContent.trim()} – Zoom zurücksetzen`
      if (zoom && zoom.getAttribute('aria-label') !== want) zoom.setAttribute('aria-label', want)
    }
    new MutationObserver(() => { if (!fixing) fixing = requestAnimationFrame(fixA11y) }).observe(host, { childList: true, subtree: true, characterData: true })
    fixA11y()
    const retheme = () => ui?.setTheme(theme())
    dark.addEventListener('change', retheme)
    new MutationObserver(retheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    if (shadowHost) new MutationObserver(retheme).observe(shadowHost, { attributes: true, attributeFilter: ['class'] })
  }
  start().catch(e => { host.innerHTML = `<p class="error board-msg" role="alert">Whiteboard konnte nicht geladen werden: ${esc(e.message)}</p>` })
  window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); flush() } })
}
