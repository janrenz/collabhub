// Whiteboard: vendor/whiteboard in einem eigenen Rahmen. Der Rahmen bekommt eine Brücke (frame.hub) zum
// Live-Dokument, zur Präsenz und zur Bildablage dieses Editors; web/tafel/hub.js nimmt sie dort entgegen.
import * as Y from 'yjs'
import { api, esc } from '../core.js'

const RAHMEN = 'tafel-rahmen'
const MIME = /^data:([a-z0-9.+/-]+)[^,]*;base64,(.*)$/is

export function describe (text) {
  try { const d = JSON.parse(text || '{}'); return (d.items || []).map(i => i.text).filter(Boolean).map(t => '• ' + t.replace(/\s+/g, ' ')).join('\n') || `${(d.items || []).length} Elemente` } catch { return '' }
}

// Außerhalb von CollabHub (z. B. im Chat) lässt sich der Rahmen nicht verbinden: dort ein Bild, das mitläuft
function alsBild ({ work, cfg, conn }) {
  work.classList.add('tafel-work')
  work.innerHTML = `<div class="tafel-bild"><p class="muted small">Hier siehst du das Whiteboard live. <a href="${esc(cfg.base || '')}/d/${esc(cfg.docId)}" target="_blank" rel="noopener">Zum Bearbeiten im Browser öffnen</a></p><img alt="Whiteboard „${esc(cfg.title || '')}“"></div>`
  const img = work.querySelector('img'); let zeit = 0
  const lade = async () => { try { const r = await api(cfg, `/d/${cfg.docId}/vorschau.png`); if (r.ok) { const alt = img.src; img.src = URL.createObjectURL(await r.blob()); URL.revokeObjectURL(alt) } } catch {} }
  conn.ydoc.on('update', () => { clearTimeout(zeit); zeit = setTimeout(lade, 700) })
  lade()
}

export function mount (ctx) {
  if (ctx.cfg.embed) { ctx.describe = describe; return alsBild(ctx) }
  const { conn, work, cfg } = ctx
  const { ydoc, awareness, provider } = conn
  const dateien = ydoc.getMap('tdateien') // Prüfsumme -> { url, mime }
  ctx.describe = describe
  work.classList.add('tafel-work')
  const rahmen = document.createElement('iframe')
  rahmen.title = 'Whiteboard'
  rahmen.className = RAHMEN
  rahmen.allow = 'clipboard-read; clipboard-write; fullscreen'
  const dunkel = matchMedia('(prefers-color-scheme: dark)')
  const thema = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (!t && dunkel.matches) ? 'dark' : 'light' }
  const rolle = id => id === cfg.ownerId || (id === cfg.me.id && cfg.isOwner) ? 'owner' : cfg.moderation ? 'facilitator' : 'editor'
  const an = (ziel, ereignis, fn) => { ziel.on(ereignis, fn); return () => ziel.off(ereignis, fn) }

  rahmen.hub = {
    id: cfg.docId, titel: cfg.title,
    ich: { id: cfg.me.id, name: cfg.me.name, farbe: cfg.me.color, rolle: rolle(cfg.me.id) },
    laser: () => [...awareness.getStates()].filter(([c, s]) => c !== ydoc.clientID && s.tlaser).map(([c, s]) => ({ sitzung: c, farbe: s.user?.color, ...s.tlaser })),
    bereit: new Promise(resolve => {
      if (provider.synced) return resolve()
      const on = s => { if (s) { provider.off('sync', on); resolve() } }
      provider.on('sync', on)
    }),
    stand: () => Y.encodeStateAsUpdate(ydoc),
    aendere: u => Y.applyUpdate(ydoc, Uint8Array.from(u), RAHMEN),
    beiAenderung: fn => an(ydoc, 'update', (u, herkunft) => { if (herkunft !== RAHMEN) fn(u) }),
    // Einträge der Präsenz: tafel = Sitzung im Rahmen, tpraes/tsicht = letzter Stand, tereignis = letzte Ereignisse
    setze: (feld, wert) => awareness.setLocalStateField(feld, JSON.parse(JSON.stringify(wert))),
    beiPraesenz: fn => an(awareness, 'change', () => fn()),
    leute: () => [...awareness.getStates().values()].filter(s => s.user && s.user.kind !== 'agent').map(s => ({ id: String(s.user.id), name: String(s.user.name), rolle: rolle(s.user.id), sitzung: s.tafel, praes: s.tpraes, sicht: s.tsicht, ereignisse: s.tereignis })),
    beiDatei: fn => { dateien.observe(fn); return () => dateien.unobserve(fn) },
    async dateiSpeichern (summe, data) {
      if (dateien.has(summe)) return
      const m = MIME.exec(data)
      if (!m) throw new Error('unbekanntes Format')
      const blob = new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] })
      const r = await api(cfg, `/d/${cfg.docId}/media${/^image\//.test(m[1]) ? '' : '?anhang=1'}`, { method: 'POST', body: blob })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.url) throw new Error(j.error || `Fehler ${r.status}`)
      dateien.set(summe, { url: j.url, kopf: data.slice(0, data.indexOf(',') + 1) })
    },
    async dateiLaden (summe) {
      const f = dateien.get(summe)
      if (!f) throw new Error('Die Datei ist noch nicht da.')
      // Die Adresse steht im gemeinsamen Dokument: nur die eigene Dateiablage laden
      const u = new URL(f.url, location.origin)
      if (u.origin !== location.origin || !u.pathname.startsWith('/media/')) throw new Error('Unbekannte Adresse')
      const bytes = new Uint8Array(await (await fetch(u)).arrayBuffer())
      let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
      return f.kopf + btoa(s)
    },
    thema,
    beiThema: fn => { const f = () => fn(thema()); dunkel.addEventListener('change', f); new MutationObserver(f).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }) }
  }
  rahmen.src = `${cfg.base || ''}/static/tafel/index.html`
  // Der Server hat eine Änderung abgelehnt (gesperrt durch die Moderation) oder die eigene Rolle ist neu: gültigen Stand laden
  provider.on('connection-close', e => {
    if (e?.code !== 4409) return
    provider.disconnect()
    try { if (e.reason !== 'rolle') sessionStorage.setItem('tafel-hinweis', e.reason || 'Diese Änderung ist nicht erlaubt.') } catch {}
    location.reload()
  })
  let hinweis = ''; try { hinweis = sessionStorage.getItem('tafel-hinweis') || ''; sessionStorage.removeItem('tafel-hinweis') } catch {}
  if (hinweis) { const p = document.createElement('p'); p.className = 'tafel-hinweis'; p.setAttribute('role', 'alert'); p.textContent = `${hinweis} Deine letzte Änderung wurde nicht übernommen.`; ctx.app.append(p); setTimeout(() => p.remove(), 12000) }
  rahmen.onerror = () => { work.innerHTML = `<p class="error" role="alert">${esc('Das Whiteboard ließ sich nicht laden.')}</p>` }
  work.replaceChildren(rahmen)
}
