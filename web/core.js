// Gemeinsame Teile: Verbindung, Präsenz, Kommentare, Versionen, Kopfzeile.
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { kindArt, whoArt } from '../shared/art.js'
import { agentPrompt } from '../shared/askagent.js'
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

const MENTION = /(^|\s)@[\p{L}\p{N}_.-]{2,}/u

export const KINDS = {
  text: { label: 'Text', icon: '¶' },
  sheet: { label: 'Tabelle', icon: '▦' },
  slides: { label: 'Folien', icon: '▭' },
  app: { label: 'App', icon: '⧉' },
  db: { label: 'Datenbank', icon: '☷' },
  einheit: { label: 'Lerneinheit', icon: '✎' },
  board: { label: 'Whiteboard', icon: '✐' },
  presenton: { label: 'Präsentation', icon: '◩' },
  skill: { label: 'Skill', icon: '✧' }
}

// cfg: { base, docId, kind, title, me, token?, embed?, isOwner?, share? }
export function connect (cfg) {
  const ydoc = new Y.Doc()
  const wsBase = cfg.base.replace(/^http/, 'ws') + '/ws'
  const provider = new WebsocketProvider(wsBase, cfg.docId, ydoc, { params: cfg.token ? { t: cfg.token } : {} })
  const awareness = provider.awareness
  awareness.setLocalStateField('user', { name: cfg.me.name, color: cfg.me.color, colorLight: cfg.me.color + '33', kind: 'human', id: cfg.me.id })
  return { ydoc, provider, awareness }
}

export function api (cfg, path, opts = {}) {
  const u = new URL(cfg.base + path)
  if (cfg.token) u.searchParams.set('t', cfg.token)
  return fetch(u, { credentials: cfg.token ? 'omit' : 'same-origin', ...opts })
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

// Kopfzeile, Arbeitsfläche und Seitenleiste aufbauen
export function shell (root, cfg, conn, { views, narrowView, defaultView } = {}) {
  const k = KINDS[cfg.kind]
  root.innerHTML = ''
  const app = h(`<div class="app">
    <header class="top doc">
      ${cfg.embed ? '' : cfg.project ? `<a class="btn ghost small" href="/p/${esc(cfg.project.id)}" title="Zum Projekt „${esc(cfg.project.title)}“">←</a><a class="proj-crumb small hide-narrow" href="/p/${esc(cfg.project.id)}">${esc(cfg.project.title)}</a><span class="muted hide-narrow" aria-hidden="true">/</span>` : '<a class="btn ghost small" href="/" title="Zur Übersicht">←</a>'}
      <span class="kind-art" title="${esc(k.label)}">${kindArt(cfg.kind, 30)}</span>
      ${cfg.isOwner && !cfg.embed ? `<form class="title-form" method="post" action="/d/${esc(cfg.docId)}/settings"><input class="title" name="title" value="${esc(cfg.title)}" aria-label="Titel"></form>` : `<span class="title">${esc(cfg.title)}</span>`}
      <div class="spacer"></div>
      <div class="avs" id="presence"></div>
      ${cfg.embed ? '' : '<button class="btn small huddle-btn" id="huddle-btn" hidden>Huddle</button>'}
      <span class="status" id="status" title="Verbindung">●</span>
      ${views ? `<div class="seg" role="group" aria-label="Ansicht">${views.map(([v, l]) => `<button class="btn small" data-view="${v}">${l}</button>`).join('')}</div>` : ''}
      <span class="tools" id="kind-tools"></span>
      <button class="btn small" id="askagent" title="Kopiert Titel, Link und markierte Stelle für deinen Agenten. Einfügen, Auftrag dazuschreiben, fertig.">✦ Für Agent kopieren</button>
      <button class="btn small" data-panel="comments">Kommentare <span id="ccount"></span></button>
      <button class="btn small" data-panel="versions">Versionen</button>
      ${cfg.embed ? '' : (cfg.share?.pub?.url || cfg.share?.pub?.on) ? '<button class="btn small pub-badge" data-panel="share" title="Öffentlich: Es gibt einen Link, mit dem man ohne Konto lesen kann">Teilen <span aria-label="öffentlich">●</span></button>' : '<button class="btn small" data-panel="share">Teilen</button>'}
      <button class="btn ghost small" id="fullscreen" title="Vollbild">⤢</button>
      <button class="btn ghost small" id="popout" title="${cfg.embed ? 'Im Browser öffnen' : 'In eigenem Fenster lösen'}">⧉</button>
    </header>
    ${cfg.embed ? '' : '<div class="huddle-bar" id="huddle-bar" hidden></div>'}
    <div class="work" id="work"></div>
    <aside class="side" id="side" hidden>
      <section data-p="comments" hidden>
        <h3>Kommentare</h3>
        <form id="cform" class="stack"><div class="quote small muted" id="cquote" hidden></div>
          <textarea id="ctext" rows="3" placeholder="Kommentar schreiben"></textarea>
          <button class="btn primary small">Kommentieren</button>
          <p class="notice ok small" id="cnote" role="status" hidden></p></form>
        <div id="clist" class="stack"></div>
      </section>
      <section data-p="agent" hidden>
        <h3>Für Agent kopieren</h3>
        <p class="muted small">Kopieren ging nicht automatisch. Der Text ist markiert: mit ⌘C bzw. Strg+C kopieren und bei deinem Agenten einfügen.</p>
        <label class="stack small" for="aprompt">Text für den Agenten<textarea id="aprompt" rows="9" readonly></textarea></label>
      </section>
      <section data-p="versions" hidden><h3>Versionen</h3><div id="vlist" class="stack"></div>
        <h3 class="mt">Protokoll</h3><div id="alist" class="stack"></div></section>
      <section data-p="share" hidden></section>
    </aside>
  </div>`)
  root.append(app)
  const work = $('#work', app)
  const side = $('#side', app)

  // Verbindung
  const status = $('#status', app)
  conn.provider.on('status', ({ status: s }) => { status.dataset.s = s; status.title = s === 'connected' ? 'Verbunden' : 'Verbindung wird aufgebaut…' })
  // Server lehnt Änderungen ab, weil das Dokument zu groß ist (Grenze gegen Missbrauch): nicht endlos neu verbinden
  conn.provider.on('connection-close', e => {
    if (e?.code !== 4413) return
    conn.provider.disconnect()
    status.dataset.s = 'disconnected'; status.title = 'Dokument zu groß'
    alert('Dieses Dokument ist zu groß geworden. Neue Änderungen werden nicht mehr gespeichert. Bitte Inhalte in ein neues Dokument auslagern.')
  })

  // Präsenz
  const presenceEl = $('#presence', app)
  const presenceListeners = []
  const renderPresence = () => {
    const ps = people(conn.awareness, conn.ydoc.clientID)
    for (const p of ps) p.active = p.kind === 'agent'
    presenceEl.innerHTML = ps.map(avatar).join('') + ps.filter(u => u.kind === 'agent').map(u => `<span class="typing-label" style="--c:${esc(u.color)}">${esc(u.name)} arbeitet…</span>`).join('')
    for (const fn of presenceListeners) fn(ps)
  }
  conn.awareness.on('change', renderPresence)

  // Seitenleiste
  let panel = null
  const ctx = { cfg, conn, app, work, side, quote: '', onPresence: fn => { presenceListeners.push(fn); renderPresence() }, setQuote: (q, anchor = null) => { ctx.quote = q; ctx.anchor = anchor; updateQuote() }, anchor: null }
  function openPanel (p) {
    panel = panel === p ? null : p
    side.hidden = !panel
    for (const s of side.querySelectorAll('[data-p]')) s.hidden = s.dataset.p !== panel
    for (const b of app.querySelectorAll('[data-panel]')) b.classList.toggle('on', b.dataset.panel === panel)
    if (panel === 'versions') loadVersions()
    if (panel === 'comments') renderComments()
    if (panel === 'share') renderShare()
  }
  for (const b of app.querySelectorAll('[data-panel]')) b.onclick = () => openPanel(b.dataset.panel)
  ctx.openPanel = openPanel

  // Kommentare
  const ycomments = conn.ydoc.getArray('comments')
  const clist = $('#clist', app)
  function renderComments () {
    const all = ycomments.toArray().map((m, i) => ({ ...m.toJSON(), i }))
    $('#ccount', app).textContent = all.filter(c => !c.resolved).length ? `(${all.filter(c => !c.resolved).length})` : ''
    if (panel !== 'comments') return
    clist.innerHTML = all.reverse().map(c => `<div class="comment${c.resolved ? ' resolved' : ''}">
      <div class="row small"><span class="av${c.kind === 'agent' ? ' agent' : ''}" style="--c:${esc(c.color)}">${c.kind === 'agent' ? '✦' : esc(initials(c.name))}</span><b>${esc(c.name)}</b><span class="muted">${when(c.at)}</span></div>
      ${c.anchor && ctx.anchorLabel ? `<button class="quote small" data-anchor="${esc(c.anchor)}">${esc(ctx.anchorLabel(c.anchor, c.quote))}</button>` : c.quote ? `<button class="quote small" data-find="${esc(c.quote)}">„${esc(c.quote.slice(0, 140))}“</button>` : ''}
      <div class="ctext">${esc(c.text)}</div>
      ${c.resolved ? '<div class="muted small">erledigt</div>' : `<div class="row"><button class="btn ghost small" data-resolve="${c.i}">Erledigt</button><button class="btn ghost small" data-ask="${c.i}" title="Diesen Kommentar als Auftrag an einen Agenten geben">✦ An Agent</button></div>`}
    </div>`).join('') || '<p class="muted small">Noch keine Kommentare.</p>'
  }
  // Offene Kommentare je Anker (z. B. Folien-ID), damit Arten Markierungen zeigen können
  ctx.openComments = () => { const n = new Map(); for (const m of ycomments.toArray()) { const a = m.get('anchor'); if (a && !m.get('resolved')) n.set(a, (n.get(a) || 0) + 1) } return n }
  ycomments.observeDeep(() => ctx.onComments?.())
  ycomments.observeDeep(renderComments)
  ctx.refreshComments = renderComments // wenn sich die Bezeichnung eines Ankers ändert (z. B. Folientitel)
  conn.provider.on('sync', renderComments)
  clist.addEventListener('click', e => {
    const r = e.target.closest('[data-resolve]')
    if (r) { ycomments.get(Number(r.dataset.resolve)).set('resolved', true); return }
    const ask = e.target.closest('[data-ask]')
    if (ask) { const c = ycomments.get(Number(ask.dataset.ask))?.toJSON(); if (c) askAgent(c.text, c.anchor && ctx.anchorLabel ? ctx.anchorLabel(c.anchor, c.quote) : c.quote, ask); return }
    const an = e.target.closest('[data-anchor]')
    if (an) { ctx.revealAnchor?.(an.dataset.anchor); return }
    const q = e.target.closest('[data-find]')
    if (q) ctx.reveal?.(q.dataset.find)
  })
  // Für Agent kopieren: ein Klick legt Titel, Link, Bezug (und ggf. den Kommentar als Auftrag) in die
  // Zwischenablage (shared/askagent.js). Den Auftrag schreibt die Person beim Agenten dazu.
  // Nur wenn das Kopieren scheitert, geht die Seitenleiste mit dem markierten Text auf.
  const currentRef = () => (ctx.anchor && ctx.anchorLabel ? ctx.anchorLabel(ctx.anchor, ctx.quote) : ctx.quote) || ''
  async function copyForAgent (text, btn, okLabel = 'Kopiert ✓ Beim Agenten einfügen') {
    let ok = false
    try { await navigator.clipboard.writeText(text); ok = true } catch {}
    if (!ok) {
      $('#aprompt', app).value = text
      if (panel !== 'agent') openPanel('agent')
      $('#aprompt', app).select()
      return false
    }
    if (btn) {
      const was = btn.textContent
      btn.textContent = okLabel
      btn.classList.add('on')
      clearTimeout(btn._t)
      btn._t = setTimeout(() => { btn.textContent = was; btn.classList.remove('on') }, 2500)
    }
    return true
  }
  const promptFor = (task, quote, comment) => agentPrompt({ base: cfg.base || location.origin, docId: cfg.docId, kind: cfg.kind, title: cfg.title, task, quote, comment })
  function askAgent (task, quote, btn) {
    return copyForAgent(promptFor(task, quote, true), btn, 'Kopiert ✓')
  }
  ctx.askAgent = askAgent
  const askBtn = $('#askagent', app)
  askBtn.addEventListener('pointerdown', () => { askBtn._ref = currentRef() }) // Markierung sichern, bevor der Klick sie aufhebt
  askBtn.onclick = () => { const q = askBtn._ref ?? currentRef(); askBtn._ref = null; copyForAgent(promptFor('', q, false), askBtn) }
  function updateQuote () {
    const el = $('#cquote', app)
    el.hidden = !(ctx.quote || ctx.anchor)
    el.textContent = ctx.anchor && ctx.anchorLabel ? `Zu: ${ctx.anchorLabel(ctx.anchor, ctx.quote)}` : ctx.quote ? `Zu: „${ctx.quote.slice(0, 140)}“` : ''
  }
  $('#cform', app).onsubmit = e => {
    e.preventDefault()
    const text = $('#ctext', app).value.trim()
    if (!text) return
    const m = new Y.Map()
    const entry = { id: Math.random().toString(16).slice(2), author: cfg.me.id, name: cfg.me.name, kind: 'human', color: cfg.me.color, quote: ctx.quote, ...(ctx.anchor ? { anchor: ctx.anchor } : {}), text, at: Date.now(), resolved: false }
    conn.ydoc.transact(() => { for (const [key, v] of Object.entries(entry)) m.set(key, v); ycomments.push([m]) })
    $('#ctext', app).value = ''
    // Erwähnung (@Name) in einem Artefakt mit Buzz-Kanal: Kommentar mit Link gleich kopieren, damit er im
    // Kanal als echte Erwähnung eingefügt werden kann (CollabHub postet nicht selbst)
    if (cfg.buzz && MENTION.test(text)) {
      askAgent(text, entry.anchor && ctx.anchorLabel ? ctx.anchorLabel(entry.anchor, entry.quote) : entry.quote).then(ok => {
        const n = $('#cnote', app)
        if (ok && n) { n.hidden = false; n.textContent = 'Kommentar mit Link kopiert ✓ Im Buzz-Kanal einfügen, damit der Agent ihn sieht.'; clearTimeout(n._t); n._t = setTimeout(() => { n.hidden = true }, 6000) }
      })
    }
    ctx.setQuote('')
    ctx.onCommented?.() // z. B. Folien: Bezug zur gewählten Folie bleibt
  }

  // Versionen
  const vlist = $('#vlist', app)
  async function loadVersions () {
    vlist.innerHTML = '<p class="muted small">Lädt…</p>'
    const list = await (await api(cfg, `/d/${cfg.docId}/versions`)).json()
    vlist.innerHTML = list.map(v => `<div class="version">
      <div class="row small"><b>v${v.v}</b><span class="muted">${when(v.at)}</span></div>
      <div class="small">${v.by.map(b => `${b.kind === 'agent' ? '✦ ' : ''}${esc(b.name)}`).join(', ')}${v.note ? ` · ${esc(v.note)}` : ''}</div>
      <details><summary class="small">Ansehen</summary><pre class="vtext">${esc(ctx.describe ? ctx.describe(v.text) : v.text)}</pre></details>
      <button class="btn ghost small" data-restore="${v.v}">Wiederherstellen</button>
    </div>`).join('') || '<p class="muted small">Noch keine Versionen.</p>'
    try {
      const acts = await (await api(cfg, `/d/${cfg.docId}/activity`)).json()
      $('#alist', app).innerHTML = acts.map(e => `<div class="act small">${whoArt(e.by || (e.kind === 'agent' ? 'agent' : 'human'), 24)} <span class="muted">${when(e.at)}</span> <b>${esc(e.who)}</b>${e.for && e.for !== e.who ? ` <span class="muted">für ${esc(e.for)}</span>` : ''} · <code>${esc(e.tool)}</code>${e.via === 'app' || e.via === 'embed' ? ' <span class="badge">App</span>' : ''}${e.ok ? '' : ' <span class="error">fehlgeschlagen</span>'}</div>`).join('') || '<p class="muted small">Noch keine Aktionen von Agenten oder Apps.</p>'
    } catch {}
  }
  vlist.addEventListener('click', async e => {
    const b = e.target.closest('[data-restore]')
    if (!b) return
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Wirklich wiederherstellen?'; return }
    await api(cfg, `/d/${cfg.docId}/restore`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ v: Number(b.dataset.restore) }) })
    loadVersions()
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
    if (!(sh.pubKinds || []).includes(cfg.kind)) return `<div class="stack mt">${head}<p class="muted small">Apps lassen sich noch nicht öffentlich teilen, weil sie Code ausführen und Daten speichern.</p></div>`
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
        <div class="stack">${(sh.editors || []).map(e => `<form method="post" action="${action}" class="row">${avatar(e)} ${esc(e.name)}${via ? ' <span class="badge small">direkt</span>' : ''}<span class="spacer"></span><input type="hidden" name="remove" value="${esc(e.id)}"><button class="btn ghost small">Entfernen</button></form>`).join('')}</div>
        ${(sh.candidates || []).length ? `<form method="post" action="${action}" class="row" id="addform"><select name="add" aria-label="Person"></select><button class="btn small">Hinzufügen</button></form>${sh.candidates.some(p => !p.own) ? `<label class="check small"><input type="checkbox" id="alldomains"> Auch andere Domains (${sh.candidates.filter(p => !p.own).length})</label>` : ''}` : ''}
        <p class="muted small">Agenten arbeiten im Auftrag einer Person und haben deren Rechte.</p>
        <form method="post" action="${action}" id="delform"><input type="hidden" name="delete" value="1"><button class="btn danger small" id="delbtn">In den Papierkorb</button></form><p class="muted small">Im Papierkorb bleibt es 30 Tage wiederherstellbar.</p>`
      : `<p class="muted small">${sh.team ? 'Für alle im Team sichtbar.' : 'Mit dir geteilt.'}</p>`) +
      publicSection(sh) +
      (cfg.kind === 'app' ? appRights() : '') +
      `<form method="post" action="/d/${esc(cfg.docId)}/copy" class="stack mt"><h3>Als Vorlage nutzen</h3><p class="muted small">Legt eine eigene Kopie an, die dir gehört. Bei Apps wird nur der Code kopiert, nicht die gespeicherten Daten.</p><button class="btn small">Als Vorlage kopieren</button></form>`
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
  if (cfg.popout) app.querySelector('a.btn[href="/"]')?.remove()

  // Ansichten (Schreiben/Beides/Vorschau usw.)
  if (views) {
    const narrow = matchMedia('(max-width: 760px)')
    const key = `wk.view.${cfg.kind}`
    let mode = store.get(key) || defaultView || views[1]?.[0] || views[0][0]
    const set = v => {
      mode = v
      store.set(key, v)
      const eff = narrow.matches && v === 'split' ? (narrowView || views[0][0]) : v
      work.dataset.view = eff
      for (const b of app.querySelectorAll('[data-view]')) b.classList.toggle('on', b.dataset.view === v)
      ctx.onView?.(eff)
    }
    for (const b of app.querySelectorAll('[data-view]')) b.onclick = () => set(b.dataset.view)
    narrow.addEventListener('change', () => set(mode))
    ctx.initView = () => set(mode)
  }
  ctx.tools = $('#kind-tools', app)
  if (!cfg.embed) import('./huddle.js').then(m => m.mountHuddle(ctx)).catch(e => console.warn('huddle', e))
  if (!cfg.embed) { const want = new URLSearchParams(location.search).get('panel'); if (want) setTimeout(() => app.querySelector(`[data-panel="${CSS.escape(want)}"]`)?.click(), 0) }
  return ctx
}
