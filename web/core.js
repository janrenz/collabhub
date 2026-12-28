// Gemeinsame Teile: Verbindung, Präsenz, Kommentare, Versionen, Kopfzeile.
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import * as decoding from 'lib0/decoding'
import { ARTEN, MSG_TITEL, dokTitel, seitenTitel } from '../shared/titel.js'
import { kindArt, whoArt } from '../shared/art.js'
import { icon, kindTile } from '../shared/icons.js'
import { stern, sternZeile } from '../shared/stern.js'
import { commentsHtml, mountComments } from './comments.js'
import { DEFAULT_POLICY, READ_TOOLS, WRITE_TOOLS } from '../shared/policy.js'

// localStorage ist in abgeschotteten iframes (MCP App) gesperrt: dann nur im Speicher
const mem = new Map()
export const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return mem.get(k) ?? null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { mem.set(k, v) } }
}
export const $ = (s, el = document) => el.querySelector(s)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const when = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
export const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }


export const KINDS = {
  text: { label: 'Text', icon: '¶' },
  sheet: { label: 'Tabelle', icon: '▦' },
  slides: { label: 'Folien', icon: '▭' },
  app: { label: 'App', icon: '⧉' },
  db: { label: 'Datenbank', icon: '☷' },
  einheit: { label: 'Lerneinheit', icon: '✎' },
  board: { label: 'Whiteboard (klassisch)', icon: '✐' },
  tafel: { label: 'Whiteboard', icon: '✐' },
  presenton: { label: 'Präsentation', icon: '◩' },
  skill: { label: 'Skill', icon: '✧' },
  transkript: { label: 'Transkript', icon: '❞' }
}

// cfg: { base, docId, kind, title, me, token?, embed?, isOwner?, share? }
export function connect (cfg) {
  const ydoc = new Y.Doc()
  const wsBase = cfg.base.replace(/^http/, 'ws') + '/ws'
  const provider = new WebsocketProvider(wsBase, cfg.docId, ydoc, { params: { titel: '1', ...(cfg.token ? { t: cfg.token } : {}) } })
  const awareness = provider.awareness
  awareness.setLocalStateField('user', { name: cfg.me.name, color: cfg.me.color, colorLight: cfg.me.color + '33', kind: 'human', id: cfg.me.id })
  return { ydoc, provider, awareness }
}

export function adresse (cfg, path) {
  const u = new URL(cfg.base + path)
  if (cfg.token) u.searchParams.set('t', cfg.token)
  return u
}
export function api (cfg, path, opts = {}) {
  return fetch(adresse(cfg, path), { credentials: cfg.token ? 'omit' : 'same-origin', ...opts })
}

// Alle Menschen und Agenten, die gerade da sind (je Person einmal)
export function people (awareness, selfId) {
  const seen = new Map()
  for (const [id, s] of awareness.getStates()) {
    if (!s.user) continue
    const key = s.user.name + (s.user.kind || '')
    if (!seen.has(key)) seen.set(key, { ...s.user, self: id === selfId, focus: s.focus, clientId: id })
    else if (s.focus && !seen.get(key).focus) seen.get(key).focus = s.focus
  }
  return [...seen.values()]
}

export function avatar (u) {
  const agent = u.kind === 'agent'
  const title = `${u.name}${agent ? ` (Agent${u.for ? ' für ' + u.for : ''})` : ''}${u.self ? ' (du)' : ''}`
  return `<span class="av${agent ? ' agent' : ''}${agent && u.active ? ' typing' : ''}" style="--c:${esc(u.color)}" title="${esc(title)}">${agent ? '✦' : esc(initials(u.name))}</span>`
}

// Kopf aller Arten (design/redesign-v1 und -v2): eine Zeile, Werkzeuge der Art darunter, rechte Leiste mit Reitern.
// Bei Folien und Präsentation ist „Präsentieren“ der Hauptknopf (ctx.haupt), „Teilen“ tritt zurück.
const PRAESENTIERT = new Set(['slides', 'presenton'])
const praes = cfg => PRAESENTIERT.has(cfg.kind) || !!cfg.plugin?.praesentiert
const REITER = [['comments', 'Kommentare'], ['share', 'Teilen'], ['versions', 'Versionen']]

function menuHtml (cfg) {
  const m = cfg.menu || {}
  const id = esc(cfg.docId)
  const zeile = (ic, text) => `${icon(ic, 18)}<span>${text}</span>`
  const verschieben = cfg.isOwner || m.raus
    ? `<details class="amenu-sub"><summary>${zeile('folder', cfg.project ? 'In anderes Projekt …' : 'In ein Projekt legen …')}</summary><form method="post" action="/d/${id}/projekt" class="amenu-form"><label class="small muted">Ablegen in <select name="project">${(m.projekte || []).map(p => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('')}${m.raus ? '<option value="">Ohne Projekt</option>' : ''}${cfg.isOwner ? '<option value="neu">Neues Projekt mit diesem Titel</option>' : ''}</select></label><button class="btn primary small">Verschieben</button></form></details>` : ''
  return `<details class="amenu emenu" id="emenu"><summary class="ibtn" aria-label="Weitere Aktionen" title="Weitere Aktionen">${icon('more', 22)}</summary><div class="amenu-list">
      ${cfg.embed || cfg.fav === undefined ? '' : sternZeile({ t: 'd', id: cfg.docId, title: cfg.title, an: cfg.fav })}
      <button type="button" class="nur-schmal" id="askagent2">${zeile('sparkle', 'Für Agent kopieren')}</button>
      ${praes(cfg) && !cfg.embed ? `<button type="button" class="nur-schmal" data-oeffne="share">${zeile('share', 'Teilen')}</button>` : ''}
      ${cfg.embed ? '' : `<button type="button" class="nur-schmal" data-suchen>${zeile('search', 'Suchen')}</button>`}
      <button type="button" data-oeffne="versions">${zeile('history', 'Versionen')}</button>
      ${cfg.embed ? '' : `<button type="button" id="huddle-menu" hidden>${zeile('phones', 'Huddle starten')}</button>`}
      <hr><button type="button" id="fullscreen">${zeile('frame', 'Vollbild')}</button>
      <button type="button" id="popout">${zeile('copy', cfg.embed ? 'Im Browser öffnen' : 'In neuem Fenster öffnen')}</button>
      <a href="${cfg.embed ? esc(cfg.base || '') : ''}/hilfe/${esc(cfg.kind || 'text')}" target="_blank" rel="noopener">${zeile('help', ARTEN[cfg.kind || 'text'] ? `Hilfe zu „${ARTEN[cfg.kind || 'text']}“` : 'Hilfe')}</a>
      <hr id="emenu-dl">${(m.downloads || []).map(([f, l]) => f === 'druck' ? `<a href="${cfg.embed ? esc(cfg.base || '') : ''}/d/${id}/druck" target="_blank" rel="noopener">${zeile('download', esc(l))}</a>` : `<a href="${cfg.embed ? esc(cfg.base || '') : ''}/d/${id}/export.${esc(f)}" ${cfg.embed ? 'target="_blank" rel="noopener"' : 'download'}>${zeile('download', `Herunterladen: ${esc(l)}`)}</a>`).join('')}
      ${cfg.embed ? '' : `<form method="post" action="/d/${id}/copy"><button>${zeile('file', 'Duplizieren')}</button></form>${cfg.kind === 'board' ? `<form method="post" action="/d/${id}/copy"><input type="hidden" name="als" value="tafel"><button>${zeile('board', 'Als neues Whiteboard kopieren')}</button></form>` : ''}${verschieben}
      ${cfg.isOwner ? `<hr><details class="amenu-sub"><summary class="danger-text">${zeile('trash', 'In den Papierkorb …')}</summary><form method="post" action="/d/${id}/settings" class="amenu-form"><input type="hidden" name="delete" value="1"><p class="small muted">Du kannst es 30 Tage lang aus dem Papierkorb zurückholen.</p><button class="btn small danger">Ja, in den Papierkorb</button></form></details>` : ''}`}
    </div></details>`
}

function kopfHtml (cfg, k, views) {
  const kommentare = `<button type="button" class="btn ghost ek-komm" data-panel="comments" aria-label="Kommentare" title="Kommentare">${icon('chat', 20)}<span id="ccount"></span></button>`
  // Text: ein Modus-Knopf mit Erklärungen statt der Reiter (Einträge mit Symbol und Zusatz)
  const sicht = views?.[0].length > 2 ? `<details class="dropdown modus"><summary class="btn" aria-label="Modus"></summary><div class="dropdown-menu mzeilen">${views.map(([v, l, ic, info]) => `<button type="button" data-view="${v}">${icon(ic)}<span><b>${l}</b><small>${info}</small></span><i>${icon('check', 18)}</i></button>`).join('')}</div></details>` : views ? `<div class="seg" role="group" aria-label="Ansicht">${views.map(([v, l]) => `<button type="button" class="btn small" data-view="${v}">${l}</button>`).join('')}</div>` : ''
  const pub = cfg.share?.pub?.url || cfg.share?.pub?.on
  const wartet = (cfg.share?.waiting || []).length // über Buzz gemeldet, wartet auf die Bestätigung der Besitzer:in
  const zurueck = cfg.project?.ordner ? [`/p/${cfg.project.id}/o/${cfg.project.ordner.id}`, `Zum Ordner „${cfg.project.ordner.title}“`] : cfg.project ? [`/p/${cfg.project.id}`, `Zum Projekt „${cfg.project.title}“`] : ['/assets', 'Zu den Assets']
  const kopf = cfg.embed ? '' : `<header class="top doc ekopf${praes(cfg) ? ' praes' : ''}">
      ${cfg.popout ? '' : `<a class="ibtn" href="${esc(zurueck[0])}" aria-label="${esc(zurueck[1])}" title="${esc(zurueck[1])}">${icon('back', 22)}</a>`}
      <span class="ek-art" title="${esc(k.label)}">${kindTile(cfg.kind)}</span>
      <div class="ek-titel">${cfg.isOwner ? `<form class="title-form" method="post" action="/d/${esc(cfg.docId)}/settings"><input class="title" name="title" value="${esc(cfg.title)}" aria-label="Titel" maxlength="200"></form>` : `<h1 class="title">${esc(cfg.title)}</h1>`}
        <div class="ek-unter">${cfg.project ? `<a class="proj-crumb" href="/p/${esc(cfg.project.id)}">${esc(cfg.project.title)}</a>${cfg.project.ordner ? `<a class="ord-crumb" href="/p/${esc(cfg.project.id)}/o/${esc(cfg.project.ordner.id)}">${esc(cfg.project.ordner.title)}</a>` : ''}` : ''}<span class="ek-stand" id="status"></span></div></div>
      ${cfg.fav === undefined ? '' : stern({ t: 'd', id: cfg.docId, title: cfg.title, an: cfg.fav })}
      <span class="ek-klasse" id="ek-klasse"></span>
      <div class="spacer"></div>
      <div class="avs" id="presence"></div>
      <button type="button" class="btn huddle-btn" id="huddle-btn" hidden>Huddle</button>
      <button type="button" class="ibtn ek-suche" data-suchen aria-label="Suchen" title="Suchen">${icon('search', 20)}</button>
      ${kommentare}
      <button type="button" class="btn ek-agent" id="askagent" title="Kopiert Titel, Link und markierte Stelle für deinen Agenten. Einfügen, Auftrag dazuschreiben, fertig.">${icon('sparkle', 20)}<span data-label>Für Agent kopieren</span></button>
      <button type="button" class="btn${praes(cfg) ? '' : ' primary'} ek-teilen" data-panel="share"${pub ? ' title="Öffentlich: Es gibt einen Link, mit dem man ohne Konto lesen kann"' : ''}>${icon('share', 20)}<span class="ek-text">Teilen</span>${wartet ? `<span class="ek-wartet">${wartet}<span class="sr-only"> ${wartet === 1 ? 'Person wartet' : 'Personen warten'} auf Bestätigung</span></span>` : ''}${pub ? `<span class="ek-pub">${icon('globe', 16)}<span class="sr-only">, öffentlich</span></span>` : ''}</button>
      <span class="ek-haupt" id="ek-haupt"></span>
      ${menuHtml(cfg)}
    </header>
    <div class="huddle-bar" id="huddle-bar" hidden></div>`
  return `<div class="app neu">${kopf}
    <div class="ebody"><div class="emain">
      <div class="ezeile${cfg.embed ? ' eingebettet' : ''}" id="ezeile">${sicht}<div class="tools" id="kind-tools"></div>${cfg.embed ? `<span class="ek-klasse" id="ek-klasse"></span><div class="avs" id="presence"></div><span class="ek-stand" id="status"></span>${kommentare}<span class="ek-haupt" id="ek-haupt"></span>${menuHtml(cfg)}` : ''}</div>
      <div class="fassung" id="fassung" role="region" aria-label="Frühere Fassung" hidden></div>
      <div class="work" id="work"></div></div>
      <aside class="side" id="side" aria-label="Kommentare, Teilen und Versionen" hidden>
        <div class="side-reiter"><div role="group" aria-label="Bereich">${REITER.filter(([p]) => !cfg.embed || p !== 'share').map(([p, l]) => `<button type="button" data-reiter="${p}">${l}</button>`).join('')}</div><button type="button" class="ibtn" id="side-zu" aria-label="Leiste schließen">${icon('x', 20)}</button></div>
        <div class="side-inhalt">${commentsHtml()}
        <section data-p="versions" hidden><h3>Versionen</h3><p class="small" id="vmeldung" role="status"></p><div id="vlist"></div><details class="aktionen" id="aktionen"><summary>${icon('sparkle', 18)}<span>Aktionen von Agenten und Apps</span><span class="muted" id="anzahl"></span>${icon('chevr', 18)}</summary><div id="alist"></div></details></section>
        <section data-p="share" hidden></section></div>
      </aside></div>
  </div>`
}

// Kopfzeile, Arbeitsfläche und Seitenleiste aufbauen
export function shell (root, cfg, conn, { views, narrowView, defaultView } = {}) {
  const k = KINDS[cfg.kind] || { label: cfg.plugin?.name || cfg.kind, icon: cfg.plugin?.zeichen || '⧉' }
  root.innerHTML = ''
  const app = h(kopfHtml(cfg, k, views))
  root.append(app)
  const work = $('#work', app)
  const side = $('#side', app)

  // Verbindung
  const status = $('#status', app)
  conn.provider.on('status', ({ status: s }) => { status.dataset.s = s; status.title = s === 'connected' ? 'Verbunden' : 'Verbindung wird aufgebaut…'; stand() })
  // Neuer Kopf: Speicherstand als Text. Gespeichert heißt: alle eigenen Änderungen sind beim Server.
  let offen = false
  let standTimer = 0
  function stand () {
    const an = status.dataset.s === 'connected'
    const text = status.dataset.s === 'disconnected' && status.title === 'Kein Zugriff mehr' ? 'Kein Zugriff mehr' : status.dataset.s === 'disconnected' && status.title === 'Dokument zu groß' ? 'Nicht gespeichert: zu groß' : !an ? 'Verbindet …' : offen ? 'Speichert …' : 'Gespeichert'
    if (status.dataset.t === text) return
    status.dataset.t = text
    status.innerHTML = `${text === 'Gespeichert' ? icon('check', 16) : ''}${text}`
  }
  const pruefe = () => { clearTimeout(standTimer); standTimer = setTimeout(() => { const ws = conn.provider.ws; if (status.dataset.s === 'connected' && ws?.readyState === 1 && !ws.bufferedAmount) offen = false; else pruefe(); stand() }, 600) }
  conn.ydoc.on('update', (u, origin) => { if (origin === conn.provider) return; offen = true; stand(); pruefe() })
  stand()
  // Server lehnt Änderungen ab, weil das Dokument zu groß ist (Grenze gegen Missbrauch): nicht endlos neu verbinden
  conn.provider.on('connection-close', e => {
    // Zugriff entzogen oder Konto gesperrt (Server trennt mit 4403): nicht endlos neu verbinden
    if (e?.code === 4403) {
      conn.provider.disconnect()
      status.dataset.s = 'disconnected'; status.title = 'Kein Zugriff mehr'
      stand()
      alert('Du hast keinen Zugriff mehr auf dieses Dokument. Änderungen werden nicht mehr gespeichert.')
      return
    }
    if (e?.code !== 4413) return
    conn.provider.disconnect()
    status.dataset.s = 'disconnected'; status.title = 'Dokument zu groß'
    stand()
    alert('Dieses Dokument ist zu groß geworden. Neue Änderungen werden nicht mehr gespeichert. Bitte Inhalte in ein neues Dokument auslagern.')
  })

  // Präsenz
  const presenceEl = $('#presence', app)
  const presenceListeners = []
  const renderPresence = () => {
    const ps = people(conn.awareness, conn.ydoc.clientID)
    for (const p of ps) p.active = p.kind === 'agent'
    const agents = ps.filter(u => u.kind === 'agent')
    presenceEl.innerHTML = agents.map(u => `<span class="ek-agentda" title="${esc(u.name)}${u.for ? ` (Agent für ${esc(u.for)})` : ''}">${icon('sparkle', 18)}<span>${esc(u.name)} schreibt</span></span>`).join('') + ps.filter(u => u.kind !== 'agent').slice(0, 5).map(avatar).join('') + (ps.length - agents.length > 5 ? `<span class="muted small">+${ps.length - agents.length - 5}</span>` : '')
    for (const fn of presenceListeners) fn(ps)
  }
  conn.awareness.on('change', renderPresence)

  // Seitenleiste
  let panel = null
  const ctx = { cfg, conn, app, work, side, quote: '', onPresence: fn => { presenceListeners.push(fn); renderPresence() }, anchor: null }
  function openPanel (p) {
    panel = panel === p ? null : p
    side.hidden = !panel
    for (const s of side.querySelectorAll('[data-p]')) s.hidden = s.dataset.p !== panel
    for (const b of app.querySelectorAll('[data-panel]')) { b.classList.toggle('on', b.dataset.panel === panel); b.setAttribute('aria-expanded', String(b.dataset.panel === panel)) }
    for (const b of side.querySelectorAll('[data-reiter]')) b.setAttribute('aria-pressed', String(b.dataset.reiter === panel))
    if (panel === 'versions') loadVersions()
    if (panel === 'comments') renderComments()
    if (panel === 'share') renderShare()
  }
  for (const b of app.querySelectorAll('[data-panel]')) b.onclick = () => openPanel(b.dataset.panel)
  ctx.openPanel = openPanel
  ctx.zeigePanel = p => { if (panel !== p) openPanel(p) }
  ctx.zeile = $('#ezeile', app)
  // Plätze für die Art: Hauptknopf im Kopf (eingebettet: in der Zeile) und eigene Einträge im „…“-Menü
  ctx.haupt = $('#ek-haupt', app)
  ctx.klasse = $('#ek-klasse', app)
  ctx.menue = html => { $('#emenu-dl', app).insertAdjacentHTML('afterend', html) }
  for (const b of side.querySelectorAll('[data-reiter]')) b.onclick = () => { if (panel !== b.dataset.reiter) openPanel(b.dataset.reiter) }
  const zu = () => { const von = panel; if (!panel) return; openPanel(panel); (app.querySelector(`[data-panel="${von}"]`) || $('#emenu > summary', app))?.focus() }
  $('#side-zu', app).onclick = zu
  ctx.schliesse = () => { if (panel) openPanel(panel) }
  side.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); zu() } })
  const menu = $('#emenu', app)
  for (const b of menu.querySelectorAll('[data-oeffne]')) b.onclick = () => { if (panel !== b.dataset.oeffne) openPanel(b.dataset.oeffne) }
  menu.addEventListener('click', e => { if (e.target.closest('.amenu-list > button:not([data-offen]), .amenu-list > a')) menu.open = false })
  // Safari gibt angeklickten Knöpfen keinen Fokus: Escape kommt dann am body an
  document.addEventListener('keydown', e => { if (e.key !== 'Escape' || e.target !== document.body) return; const auf = [...menues()]; if (auf.length) { for (const d of auf) d.open = false } else zu() })
  // Alle Menüs in Kopf und Werkzeugzeile: Klick daneben oder Escape schließt, es ist immer nur eins offen
  const menues = () => app.querySelectorAll('.ekopf details[open], .ezeile details[open]')
  document.addEventListener('pointerdown', e => { for (const d of menues()) if (!d.contains(e.target)) d.open = false })
  for (const el of app.querySelectorAll('.ekopf, .ezeile')) el.addEventListener('keydown', e => { const d = e.target.closest('.dropdown[open]'); if (e.key === 'Escape' && d) { e.stopPropagation(); d.open = false; d.querySelector('summary').focus() } })
  menu.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus() } })

  // Kommentare und „Für Agent kopieren“ (web/comments.js, auch in eingebetteten Ansichten)
  const comments = mountComments(side, ctx, { isOpen: () => panel === 'comments', open: p => { if (panel !== p) openPanel(p) }, onCount: (n, v) => { $('#ccount', app).textContent = n + v ? String(n + v) : ''; $('[data-panel=comments]', app).setAttribute('aria-label', ['Kommentare', n && `${n} offen`, v && (v === 1 ? '1 Vorschlag' : `${v} Vorschläge`)].filter(Boolean).join(', ')) } })
  const renderComments = comments.render
  const askBtn = $('#askagent', app)
  for (const b of [askBtn, $('#askagent2', app)].filter(Boolean)) {
    b.addEventListener('pointerdown', () => { b._ref = ctx.currentRef() }) // Markierung sichern, bevor der Klick sie aufhebt
    b.onclick = () => { const q = b._ref ?? ctx.currentRef(); b._ref = null; ctx.copyForAgent(ctx.promptFor('', q, false), askBtn || undefined) }
  }

  // Versionen: nach Tagen, Klick zeigt die Fassung über dem Dokument (alle anderen sehen weiter die aktuelle)
  const vlist = $('#vlist', app)
  const fassung = $('#fassung', app)
  const emain = $('.emain', app)
  let fassungen = []
  let gezeigt = null
  const TZ = 'Europe/Berlin'
  const uhr = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
  const tagNr = t => Math.floor(Date.parse(new Date(t).toLocaleDateString('sv-SE', { timeZone: TZ })) / 86400000)
  const tag = t => { const n = tagNr(Date.now()) - tagNr(t); return n === 0 ? 'Heute' : n === 1 ? 'Gestern' : new Date(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', ...(n > 300 ? { year: 'numeric' } : {}), timeZone: TZ }) }
  const wann = t => { const d = tag(t); return d === 'Heute' || d === 'Gestern' ? `${d.toLowerCase()}, ${uhr(t)}` : `${d}, ${uhr(t)}` }
  // Automatische Notizen nennen Nummern; die Liste zeigt Zeiten
  const notiz = n => String(n || '').replace(/Version (\d+)/g, (m, v) => { const x = fassungen.find(f => f.v === Number(v)); return x ? `Fassung von ${wann(x.at)}` : m })
  const namen = by => by.map(b => esc(b.name)).join(' und ') || 'Unbekannt'
  function zeichneListe () {
    let letzter = ''
    const kopf = d => { if (d === letzter) return ''; const auf = letzter ? '</ul>' : ''; letzter = d; return `${auf}<h4>${esc(d)}</h4><ul class="vliste">` }
    const jetzt = fassungen.length && !fassungen[0].aktuell ? `${kopf('Heute')}<li><button type="button" class="vzeile" data-v="jetzt" aria-pressed="${!gezeigt}"><span class="av vjetzt">${icon('pen', 16)}</span><span><b>Aktueller Stand</b><small>Seit der letzten Version geändert</small></span><span class="marke gut">Aktuell</span></button></li>` : ''
    vlist.innerHTML = fassungen.length ? `${jetzt}${fassungen.map(v => `${kopf(tag(v.at))}<li><button type="button" class="vzeile" data-v="${v.v}" aria-pressed="${gezeigt ? gezeigt === v.v : !!v.aktuell}">${v.by[0] ? avatar({ ...v.by[0], color: v.by[0].color || '#64748b' }) : '<span class="av">?</span>'}<span><b>${namen(v.by)}</b><small>${uhr(v.at)}${v.note ? `, ${esc(notiz(v.note))}` : ''}</small></span>${v.aktuell ? '<span class="marke gut">Aktuell</span>' : ''}</button></li>`).join('')}</ul>` : '<p class="muted small">Noch keine Versionen. Während du schreibst, entsteht etwa alle fünf Minuten eine.</p>'
  }
  async function loadVersions () {
    if (!fassungen.length) vlist.innerHTML = '<p class="muted small">Lädt …</p>'
    try { fassungen = await (await api(cfg, `/d/${cfg.docId}/versions`)).json(); zeichneListe() } catch { vlist.innerHTML = '<p class="error small">Die Versionen ließen sich nicht laden.</p>' }
    try {
      const acts = await (await api(cfg, `/d/${cfg.docId}/activity`)).json()
      $('#anzahl', app).textContent = acts.length || ''
      $('#alist', app).innerHTML = acts.map(e => `<div class="act small">${whoArt(e.by || (e.kind === 'agent' ? 'agent' : 'human'), 24)} <span class="muted">${when(e.at)}</span> <b>${esc(e.who)}</b>${e.for && e.for !== e.who ? ` <span class="muted">für ${esc(e.for)}</span>` : ''} · <code>${esc(e.tool)}</code>${e.via === 'app' || e.via === 'embed' ? ' <span class="badge">App</span>' : ''}${e.ok ? '' : ' <span class="error">fehlgeschlagen</span>'}</div>`).join('') || '<p class="muted small">Noch keine Aktionen von Agenten oder Apps.</p>'
    } catch {}
  }
  // Arten mit Leseansicht vom Server (fassung im Plugin); die übrigen und eingebettete Ansichten zeigen den Text der Fassung
  const LESEANSICHT = ['text', 'sheet', 'slides', 'presenton', 'db', 'einheit', 'board', 'tafel', 'transkript']
  function zeigeFassung (v) {
    gezeigt = v.v
    const art = !cfg.embed && (LESEANSICHT.includes(cfg.kind) || !!cfg.plugin?.fassung)
    fassung.innerHTML = `<div class="fassung-kopf">${icon('history')}<div><b>Fassung von ${esc(wann(v.at))}</b><span class="small">Nur zum Ansehen. ${art ? '' : 'Hier siehst du nur den Text, beim Wiederherstellen bleibt die Gestaltung erhalten. '}Alle anderen sehen weiter die aktuelle Fassung.</span></div><button type="button" class="btn ghost" data-zurueck>Zur aktuellen</button><button type="button" class="btn primary" data-wieder>${icon('history', 18)} Wiederherstellen</button></div>
      ${art ? `<iframe src="/d/${esc(cfg.docId)}/fassung/${v.v}" title="Fassung von ${esc(wann(v.at))}"></iframe>` : `<pre class="fassung-text" tabindex="0">${esc(ctx.describe ? ctx.describe(v.text) : v.text)}</pre>`}`
    fassung.hidden = false
    emain.classList.add('zeigt-fassung')
    work.inert = true
    ctx.zeile.inert = !cfg.embed
    fassung.querySelector('[data-zurueck]').onclick = () => { zurAktuellen(); vlist.querySelector('[aria-pressed="true"]')?.focus() }
    fassung.querySelector('[data-wieder]').onclick = async e => {
      const b = e.currentTarget; b.disabled = true
      try {
        await api(cfg, `/d/${cfg.docId}/restore`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ v: v.v }) })
        const text = `Fassung von ${wann(v.at)} ist wiederhergestellt. Der Stand davor steht in der Liste.`
        zurAktuellen()
        if (panel !== 'versions') openPanel('versions'); else await loadVersions()
        $('#vmeldung', app).textContent = text
      } catch { b.disabled = false; $('.fassung-kopf .small', fassung).textContent = 'Wiederherstellen hat nicht geklappt. Bitte noch einmal versuchen.' }
    }
    zeichneListe()
  }
  function zurAktuellen () {
    if (!gezeigt) return
    gezeigt = null
    fassung.hidden = true; fassung.innerHTML = ''
    emain.classList.remove('zeigt-fassung')
    work.inert = false; ctx.zeile.inert = false
    zeichneListe()
  }
  // Tastenkürzel der Arten hören am Dokument mit: Solange eine Fassung zu sehen ist, dürfen sie nichts ändern
  window.addEventListener('keydown', e => {
    if (!gezeigt) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); zurAktuellen(); return }
    if (!(e.target instanceof Element) || !e.target.closest('.side, .fassung, .ekopf, .ezeile')) e.stopImmediatePropagation()
  }, true)
  vlist.addEventListener('click', e => {
    const b = e.target.closest('[data-v]')
    if (!b) return
    $('#vmeldung', app).textContent = ''
    const v = fassungen.find(x => x.v === Number(b.dataset.v))
    if (!v || v.aktuell) zurAktuellen(); else zeigeFassung(v)
    // Schmal liegt die Leiste über dem Dokument: schließen, damit die Fassung zu sehen ist
    if (gezeigt && matchMedia('(max-width: 759px)').matches) { openPanel('versions'); fassung.querySelector('[data-zurueck]').focus() } else vlist.querySelector(`[data-v="${b.dataset.v}"]`)?.focus()
  })

  // App-Rechte: Besitzer:in legt fest, alle sehen sie; die eigene Zustimmung lässt sich zurücksetzen
  function appRights () {
    const p = { ...DEFAULT_POLICY, ...(cfg.policy || {}) }
    const chk = (n, on, label) => `<label class="check"><input type="checkbox" name="${n}" value="1" ${on ? 'checked' : ''} ${cfg.isOwner ? '' : 'disabled'}> ${label}</label>`
    const radio = (v, label) => `<label class="check"><input type="radio" name="tools" value="${v}" ${p.tools === v ? 'checked' : ''} ${cfg.isOwner ? '' : 'disabled'}> ${label}</label>`
    const all = [...READ_TOOLS.filter(t => t !== 'open'), ...WRITE_TOOLS]
    return `<form method="post" action="/d/${esc(cfg.docId)}/policy" class="stack mt rights"><h3>App-Rechte</h3>
      <p class="muted small">${cfg.isOwner ? 'Was diese App für alle darf, die sie benutzen. Der Server erzwingt das.' : 'Festgelegt von der besitzenden Person.'}</p>
      <div class="stack small"><b>Werkzeuge</b>${radio('none', 'keine')}${radio('read', 'nur lesen')}${radio('write', 'lesen und ändern (jede Änderung wird bestätigt)')}</div>
      <details class="small"><summary>Einzelne Werkzeuge sperren${p.deny.length ? ` (${p.deny.length})` : ''}</summary><div class="tool-checks">${all.map(t => `<label class="check"><input type="checkbox" class="deny" value="${t}" ${p.deny.includes(t) ? 'checked' : ''} ${cfg.isOwner ? '' : 'disabled'}> <code>${t}</code></label>`).join('')}</div></details>
      <div class="stack small"><b>Sonstiges</b>${chk('llm', p.llm, 'KI nutzen (collabhub.llm)')}${chk('mine', p.mine, 'Persönlicher Speicher (collabhub.mine)')}
      <label class="check"><input type="checkbox" name="shared" value="ro" ${p.shared === 'ro' ? 'checked' : ''} ${cfg.isOwner ? '' : 'disabled'}> Gemeinsamer Speicher nur lesen</label></div>
      <input type="hidden" name="deny" value="${esc(p.deny.join(','))}">
      ${cfg.isOwner ? '<button class="btn small">Rechte speichern</button>' : ''}
      <button class="btn ghost small" type="button" id="resetconsent">Meine Zustimmung zurücksetzen</button>
    </form>`
  }
  side.addEventListener('change', e => {
    const f = e.target.closest('form.rights'); if (!f || !e.target.classList.contains('deny')) return
    f.querySelector('[name=deny]').value = [...f.querySelectorAll('.deny:checked')].map(i => i.value).join(',')
  })


  // Öffentlicher Link (nur lesen): bewusst in Schritten, mit klaren Hinweisen
  function publicSection (sh) {
    const p = sh.pub
    const head = '<h3 id="oeffentlich">Öffentlicher Link</h3>'
    const err = sh.pubError ? `<p class="warn small" role="alert">${esc(sh.pubError)}</p>` : ''
    const until = t => t ? `gültig bis ${when(t)}` : 'ohne Ablaufdatum'
    if (!cfg.isOwner) {
      return p?.on ? `<div class="stack mt">${head}<p class="notice small">Die besitzende Person hat einen öffentlichen Link angelegt${p.pass ? ' (mit Passcode)' : ''}, ${until(p.expires)}. Wer ihn hat, kann den aktuellen Stand lesen, auch was du hier schreibst.</p></div>` : ''
    }
    const action = `/d/${esc(cfg.docId)}/public`
    if (!sh.pubOk) return `<div class="stack mt">${head}<p class="muted small">${cfg.kind === 'app' ? 'Apps lassen sich noch nicht öffentlich teilen, weil sie Code ausführen und Daten speichern.' : 'Diese Art lässt sich nicht öffentlich teilen.'}</p></div>`
    if (p?.url) {
      return `<div class="stack mt pub-on">${head}${err}
        <p class="notice small"><b>Öffentlich lesbar</b>${p.pass ? ' mit Passcode' : ', ohne Passcode'}, ${until(p.expires)}. ${p.views ? `${p.views}× geöffnet, zuletzt ${when(p.lastView)}.` : 'Noch nicht geöffnet.'}</p>
        <div class="copy-row"><input readonly value="${esc(p.url)}" aria-label="Öffentlicher Link" id="publink"><button class="btn small" type="button" id="pubcopy">Kopieren</button></div>
        ${p.pass ? '<p class="muted small">Schicke den Passcode auf einem anderen Weg als den Link (z. B. Link per Mail, Passcode mündlich).</p>' : ''}
        <form method="post" action="${action}" class="row"><input type="hidden" name="action" value="revoke"><button class="btn danger small">Link zurückziehen</button></form>
        <p class="muted small">Zurückziehen macht den Link sofort ungültig. Für einen neuen Link (z. B. anderer Passcode) erst zurückziehen, dann neu anlegen.</p></div>`
    }
    const days = Object.entries(sh.pubDays || {}).sort((a, b) => (Number(a[0]) || 1e9) - (Number(b[0]) || 1e9))
    return `<div class="stack mt">${head}${err}
      ${p?.expired ? '<p class="muted small">Der letzte öffentliche Link ist abgelaufen.</p>' : ''}
      <p class="muted small">Ein Link, mit dem auch Menschen ohne Konto den aktuellen Stand lesen können. Bearbeiten, Kommentare, Versionen und Sprecher-Notizen bleiben privat.</p>
      <details class="pub-form"${sh.pubError ? ' open' : ''}><summary class="btn small">Öffentlichen Link anlegen …</summary>
      <form method="post" action="${action}" class="stack mt">
        <input type="hidden" name="action" value="create">
        <div class="warn small"><b>Bevor du öffentlich teilst:</b><ul>
          <li>Jede Person mit dem Link kann lesen, ohne Anmeldung. Links werden weitergeleitet, landen in Chats und Mail-Verläufen.</li>
          <li>Sie sieht immer den <b>aktuellen</b> Stand, auch spätere Änderungen von dir, deinem Team und Agenten.</li>
          <li>Was einmal gelesen wurde, lässt sich nicht zurückholen (Kopie, Screenshot, Download). Zurückziehen stoppt nur künftige Zugriffe.</li>
          <li>Keine personenbezogenen Daten (z. B. Namen von Schüler:innen, Noten), keine Passwörter oder internen Informationen teilen.</li>
        </ul></div>
        <label class="stack small">Passcode (optional, mindestens ${Number(sh.passMin) || 6} Zeichen)<input type="password" name="passcode" minlength="${Number(sh.passMin) || 6}" maxlength="200" autocomplete="new-password" placeholder="leer = ohne Passcode"></label>
        <label class="stack small">Gültig<select name="days">${days.map(([d, l]) => `<option value="${esc(d)}"${d === '30' ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="check small"><input type="checkbox" name="confirm" value="1" required> Ich habe die Hinweise gelesen und will diesen Inhalt öffentlich lesbar machen.</label>
        <button class="btn primary small">Öffentlichen Link anlegen</button>
      </form></details></div>`
  }
  // Teilen (nur im Browser)
  function renderShare () {
    const s = side.querySelector('[data-p=share]')
    const sh = cfg.share || {}
    const action = `/d/${esc(cfg.docId)}/settings`
    // Woher der Zugriff kommt: über das Projekt (Mitglieder) oder direkt geteilt (Personen unten)
    const via = sh.via
    const viaHtml = via ? `<div class="share-via"><h4 class="small">Über Projekt <a href="/p/${esc(via.id)}">„${esc(via.title)}“</a></h4>
        ${via.team ? '<p class="small">Das Projekt ist für alle im Team geöffnet.</p>' : `<div class="share-people">${(via.people || []).map(p => `<span class="share-person">${avatar(p)} ${esc(p.name)}</span>`).join('')}</div>`}
        <p class="muted small">Mitglieder des Projekts (und ihre Agenten) können es öffnen und bearbeiten. Änderst du die Mitglieder, ändert sich das hier mit.</p></div>` : ''
    s.innerHTML = `<h3>Teilen</h3><p class="small">Besitzer:in: ${esc(sh.owner)}</p>` + viaHtml + (cfg.isOwner
      ? `<form method="post" action="${action}" class="stack"><input type="hidden" name="team" value="${sh.team ? '0' : '1'}">
          <label class="check"><input type="checkbox" ${sh.team ? 'checked' : ''} class="autosubmit"> Für alle im Team</label></form>
        ${via ? `<h4 class="small share-direct-h">Direkt geteilt${(sh.editors || []).length ? '' : ' <span class="muted">(noch niemand)</span>'}</h4><p class="muted small">Auch Personen außerhalb des Projekts; sie behalten den Zugriff, wenn das Asset das Projekt verlässt.</p>` : ''}
        ${(sh.waiting || []).length ? `<div class="share-wartet"><h4 class="small" id="wartet-h">Warten auf deine Bestätigung</h4><p class="muted small">Über Buzz gemeldet, noch ohne Zugriff. Bestätige nur, wen du kennst.</p>
          <ul class="stack" aria-labelledby="wartet-h">${sh.waiting.map(w => `<li class="row">${avatar(w)} <span class="wartet-wer">${esc(w.name)}${w.by ? `<span class="muted small">gemeldet von ${esc(w.by)}</span>` : ''}</span><span class="spacer"></span><form method="post" action="${action}"><input type="hidden" name="bestaetigen" value="${esc(w.id)}"><button class="btn small" aria-label="${esc(w.name)} bestätigen">Bestätigen</button></form><form method="post" action="${action}"><input type="hidden" name="ablehnen" value="${esc(w.id)}"><button class="btn ghost small" aria-label="${esc(w.name)} ablehnen">Ablehnen</button></form></li>`).join('')}</ul></div>` : ''}
        <div class="stack">${(sh.editors || []).map(e => `<form method="post" action="${action}" class="row">${avatar(e)} ${esc(e.name)}${via ? ' <span class="badge small">direkt</span>' : ''}<span class="spacer"></span><input type="hidden" name="remove" value="${esc(e.id)}"><button class="btn ghost small">Entfernen</button></form>`).join('')}</div>
        ${(sh.candidates || []).length ? `<form method="post" action="${action}" class="row" id="addform"><select name="add" aria-label="Person"></select><button class="btn small">Hinzufügen</button></form>${sh.candidates.some(p => !p.own) ? `<label class="check small"><input type="checkbox" id="alldomains"> Auch andere Domains (${sh.candidates.filter(p => !p.own).length})</label>` : ''}` : ''}
        <p class="muted small">Agenten arbeiten im Auftrag einer Person und haben deren Rechte.</p>`
      : `<p class="muted small">${sh.team ? 'Für alle im Team sichtbar.' : 'Mit dir geteilt.'}</p>`) +
      (cfg.kind === 'tafel' ? `<h3>Moderation</h3>${cfg.isOwner ? `<form method="post" action="${action}" class="stack"><input type="hidden" name="moderation" value="${cfg.moderation ? 'ich' : 'alle'}">
          <label class="check"><input type="checkbox" ${cfg.moderation ? 'checked' : ''} class="autosubmit"> Alle Mitarbeitenden dürfen moderieren</label></form>` : ''}
        <p class="muted small">Wer moderiert, startet Abstimmungen und Runden, sperrt das Whiteboard und blendet Bereiche aus. ${cfg.moderation ? 'Das dürfen gerade alle, die mitarbeiten.' : 'Das darf gerade nur die besitzende Person.'}</p>` : '') +
      publicSection(sh) +
      (cfg.kind === 'app' ? appRights() : '') +
      `<button type="button" class="btn wide mt" id="mitlink">${icon('link', 18)} <span data-label>Link für Mitglieder kopieren</span></button>`
    const ml = $('#mitlink', s)
    if (ml) ml.onclick = () => ctx.copyText(`${cfg.base || location.origin}/d/${cfg.docId}`, ml, 'Link kopiert ✓')
    // Vorschläge: standardmäßig nur Personen aus der eigenen Domain (#2)
    const addf = $('#addform', s)
    if (addf) {
      const all = $('#alldomains', s)
      const fill = () => {
        const list = (sh.candidates || []).filter(p => p.own || all?.checked)
        addf.querySelector('select').innerHTML = list.map(p => `<option value="${esc(p.id)}">${esc(p.name)}${p.own ? '' : ` (${esc(p.domain || 'ohne Domain')})`}</option>`).join('')
        addf.hidden = !list.length
      }
      if (all) all.onchange = fill
      fill()
    }
    const rs = $('#resetconsent', s)
    if (rs) rs.onclick = () => { ctx.resetConsent?.(); rs.textContent = 'Zurückgesetzt'; rs.disabled = true }
    const pc = $('#pubcopy', s)
    if (pc) pc.onclick = async () => { const i = $('#publink', s); let ok = false; try { await navigator.clipboard.writeText(i.value); ok = true } catch { i.select(); try { ok = document.execCommand('copy') } catch {} } pc.textContent = ok ? 'Kopiert ✓' : 'Bitte von Hand kopieren'; setTimeout(() => { pc.textContent = 'Kopieren' }, 2000) }
    s.querySelectorAll('input.autosubmit').forEach(i => i.addEventListener('change', () => i.form.submit()))
  }

  // Vollbild und eigenes Fenster
  $('#fullscreen', app).onclick = () => {
    if (cfg.embed && cfg.host) return cfg.host.fullscreen()
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
  }
  $('#popout', app).onclick = () => {
    const url = `${cfg.base}/d/${cfg.docId}`
    if (cfg.embed && cfg.host) return cfg.host.openLink(url)
    window.open(`${url}?popout=1`, `wk-${cfg.docId}`, 'popup,width=1200,height=800')
  }
  // Jemand anderes (oder ein Agent) hat umbenannt
  conn.provider.messageHandlers[MSG_TITEL] = (enc, dec) => {
    const t = decoding.readVarString(dec)
    if (!t || t === cfg.title) return
    cfg.title = t
    if (!cfg.embed) document.title = seitenTitel(dokTitel(t, cfg.kind))
    const el = app.querySelector('.ek-titel .title')
    if (el?.tagName === 'INPUT') { if (el !== el.getRootNode().activeElement) el.value = t } else if (el) el.textContent = t
  }
  // Titel sofort speichern (ohne Neuladen); nach „Neu anlegen“ ist er ausgewählt, Eingabetaste springt in den Inhalt
  const tf = $('.title-form', app)
  if (tf) {
    const ti = tf.elements.title
    const saveTitle = async () => {
      const t = ti.value.trim()
      if (!t) { ti.value = cfg.title; return }
      if (t === cfg.title) return
      try {
        const r = await fetch(tf.action, { method: 'POST', body: new URLSearchParams({ title: t }) })
        if (!r.ok) throw new Error(r.status)
        cfg.title = t; document.title = seitenTitel(dokTitel(t, cfg.kind)); ti.removeAttribute('aria-invalid')
      } catch { ti.setAttribute('aria-invalid', 'true'); ti.title = 'Der Titel ließ sich nicht speichern. Bitte noch einmal versuchen.' }
    }
    ti.addEventListener('change', saveTitle)
    tf.addEventListener('submit', e => { e.preventDefault(); saveTitle(); (work.querySelector('.cm-content') || ti).focus() })
    const u = new URL(location.href)
    if (u.searchParams.get('neu') === '1') { u.searchParams.delete('neu'); history.replaceState(null, '', u); setTimeout(() => { ti.focus(); ti.select() }, 300) }
  }
  if (cfg.popout) app.querySelector('a.btn[href="/"]')?.remove()

  // Ansichten (Schreiben/Beides/Vorschau usw.)
  if (views) {
    const narrow = matchMedia('(max-width: 760px)')
    // Eigener Schlüssel: der alte wurde auch ohne eigene Wahl gespeichert
    const key = `hub.ansicht.${cfg.kind}`
    let mode = store.get(key) || defaultView || views[1]?.[0] || views[0][0]
    if (!views.some(([v]) => v === mode)) mode = views[0][0]
    const set = (v, merken = false) => {
      mode = v
      if (merken) store.set(key, v)
      const eff = narrow.matches && v === 'split' ? (narrowView || views[0][0]) : v
      work.dataset.view = eff
      for (const b of app.querySelectorAll(':is(.seg, .modus) [data-view]')) { b.classList.toggle('on', b.dataset.view === eff); b.setAttribute('aria-pressed', String(b.dataset.view === eff)) }
      const mod = app.querySelector('.modus > summary'); const w = views.find(([x]) => x === eff)
      if (mod) { mod.innerHTML = `${icon(w[2], 18)}<span>${esc(w[1])}</span>${icon('chev', 16)}`; mod.setAttribute('aria-label', `Modus: ${w[1]}`) }
      ctx.onView?.(eff)
    }
    for (const b of app.querySelectorAll(':is(.seg, .modus) [data-view]')) b.onclick = () => { b.closest('details')?.removeAttribute('open'); set(b.dataset.view, true) }
    ctx.setView = v => set(v, true)
    narrow.addEventListener('change', () => set(mode))
    ctx.initView = () => set(mode)
  }
  ctx.tools = $('#kind-tools', app)
  if (!cfg.embed) import('./huddle.js').then(m => m.mountHuddle(ctx)).catch(e => console.warn('huddle', e))
  if (!cfg.embed) { const want = new URLSearchParams(location.search).get('panel'); if (REITER.some(([p]) => p === want)) setTimeout(() => { if (panel !== want) openPanel(want) }, 0) }
  return ctx
}
