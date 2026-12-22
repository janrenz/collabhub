// Kommentare und „Für Agent kopieren“ als eigener Baustein: in CollabHub (web/core.js, Seitenleiste)
// und in eingebetteten Ansichten (Buzz-Plugins, Schatten-DOM) gleich.
// Daten: Y.Array 'comments' im Dokument (Y.Map je Kommentar), Agenten schreiben über das Werkzeug comment.
import * as Y from 'yjs'
import { agentPrompt } from '../shared/askagent.js'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const when = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
const MENTION = /(^|\s)@[\p{L}\p{N}_.-]{2,}/u

// Abschnitte für die Seitenleiste (data-p="comments" und data-p="agent")
export const commentsHtml = () => `<section data-p="comments" hidden>
    <div class="vs" data-vorschlaege hidden></div>
    <h3>Kommentare</h3>
    <form id="cform" class="stack"><div class="quote small muted" id="cquote" hidden></div>
      <textarea id="ctext" rows="3" placeholder="Kommentar schreiben" aria-label="Kommentar"></textarea>
      <button class="btn primary small">Kommentieren</button>
      <p class="notice ok small" id="cnote" role="status" hidden></p></form>
    <div id="clist" class="stack"></div>
  </section>
  <section data-p="agent" hidden>
    <h3>Für Agent kopieren</h3>
    <p class="muted small">Kopieren ging nicht automatisch. Der Text ist markiert: mit ⌘C bzw. Strg+C kopieren und bei deinem Agenten einfügen.</p>
    <label class="stack small" for="aprompt">Text für den Agenten<textarea id="aprompt" rows="9" readonly></textarea></label>
  </section>`

// Offene Kommentare je Anker (z. B. Folien- oder Eintrags-ID), ohne DOM (auch für Tests)
export function openByAnchor (ycomments) {
  const n = new Map()
  for (const m of ycomments.toArray()) { const a = m.get('anchor'); if (a && !m.get('resolved')) n.set(a, (n.get(a) || 0) + 1) }
  return n
}

// side: Element, das commentsHtml() enthält. ctx: Kontext der Art (cfg, conn; Haken anchorLabel, revealAnchor,
// reveal, onComments, onCommented). o.isOpen(): Kommentare sichtbar? o.open(panel): Abschnitt zeigen ('comments'|'agent').
// o.onCount(n): Zahl offener Kommentare. Setzt ctx.setQuote, ctx.openComments, ctx.refreshComments, ctx.askAgent, ctx.copyForAgent.
export function mountComments (side, ctx, o = {}) {
  const { cfg, conn } = ctx
  const q = s => side.querySelector(s)
  const ycomments = conn.ydoc.getArray('comments')
  const clist = q('#clist')
  ctx.quote = ctx.quote || ''
  ctx.anchor = ctx.anchor || null
  const refOf = c => c.anchor && ctx.anchorLabel ? ctx.anchorLabel(c.anchor, c.quote) : c.quote

  const zaehle = () => o.onCount?.(ycomments.toArray().filter(m => !m.get('resolved')).length, ctx.zusatz?.() || 0) // zusatz: offene Vorschläge (Texte)
  ctx.zaehle = zaehle
  ctx.side = side
  function render () {
    const all = ycomments.toArray().map((m, i) => ({ ...m.toJSON(), i }))
    zaehle()
    if (o.isOpen && !o.isOpen()) return
    clist.innerHTML = all.reverse().map(c => `<div class="comment${c.resolved ? ' resolved' : ''}">
      <div class="row small"><span class="av${c.kind === 'agent' ? ' agent' : ''}" style="--c:${esc(c.color)}">${c.kind === 'agent' ? '✦' : esc(initials(c.name))}</span><b>${esc(c.name)}</b><span class="muted">${when(c.at)}</span></div>
      ${c.anchor && ctx.anchorLabel ? `<button type="button" class="quote small" data-anchor="${esc(c.anchor)}">${esc(ctx.anchorLabel(c.anchor, c.quote))}</button>` : c.quote ? `<button type="button" class="quote small" data-find="${esc(c.quote)}">„${esc(c.quote.slice(0, 140))}“</button>` : ''}
      <div class="ctext">${esc(c.text)}</div>
      ${c.resolved ? '<div class="muted small">erledigt</div>' : `<div class="row"><button type="button" class="btn ghost small" data-resolve="${c.i}">Erledigt</button><button type="button" class="btn ghost small" data-ask="${c.i}" title="Diesen Kommentar als Auftrag an einen Agenten geben">✦ An Agent</button></div>`}
    </div>`).join('') || '<p class="muted small">Noch keine Kommentare.</p>'
  }
  ctx.openComments = () => openByAnchor(ycomments)
  ycomments.observeDeep(() => ctx.onComments?.())
  ycomments.observeDeep(render)
  ctx.refreshComments = render // wenn sich die Bezeichnung eines Ankers ändert (z. B. Folientitel)
  conn.provider.on?.('sync', render)

  clist.addEventListener('click', e => {
    const r = e.target.closest('[data-resolve]')
    if (r) { ycomments.get(Number(r.dataset.resolve))?.set('resolved', true); return }
    const ask = e.target.closest('[data-ask]')
    if (ask) { const c = ycomments.get(Number(ask.dataset.ask))?.toJSON(); if (c) askAgent(c.text, refOf(c), ask); return }
    const an = e.target.closest('[data-anchor]')
    if (an) { ctx.revealAnchor?.(an.dataset.anchor); return }
    const f = e.target.closest('[data-find]')
    if (f) ctx.reveal?.(f.dataset.find)
  })

  // Ein Klick legt Titel, Link, Bezug (und ggf. den Kommentar als Auftrag) in die Zwischenablage.
  // Nur wenn das Kopieren scheitert, geht der Abschnitt „agent“ mit dem markierten Text auf.
  async function copyForAgent (text, btn, okLabel = 'Kopiert ✓ Beim Agenten einfügen') {
    let ok = false
    try { await navigator.clipboard.writeText(text); ok = true } catch {}
    if (!ok) {
      q('#aprompt').value = text
      o.open?.('agent')
      q('#aprompt').select()
      return false
    }
    gemeldet(btn, okLabel)
    return true
  }
  // Rückmeldung im Knopf; [data-label] schont ein Symbol daneben
  function gemeldet (btn, okLabel) {
    if (btn) {
      const el = btn.querySelector('[data-label]') || btn
      const was = btn._was ?? (btn._was = el.textContent)
      el.textContent = okLabel
      btn.classList.add('on')
      clearTimeout(btn._t)
      btn._t = setTimeout(() => { el.textContent = was; btn._was = undefined; btn.classList.remove('on') }, 2500)
    }
  }
  ctx.copyText = async (text, btn, okLabel) => { try { await navigator.clipboard.writeText(text); gemeldet(btn, okLabel) } catch { gemeldet(btn, 'Kopieren nicht möglich') } }
  const promptFor = (task, quote, comment) => agentPrompt({ base: cfg.base || location.origin, docId: cfg.docId, kind: cfg.kind, title: cfg.title, task, quote, comment })
  const askAgent = (task, quote, btn) => copyForAgent(promptFor(task, quote, true), btn, 'Kopiert ✓')
  ctx.askAgent = askAgent
  ctx.copyForAgent = copyForAgent
  ctx.promptFor = promptFor
  ctx.currentRef = () => (ctx.anchor && ctx.anchorLabel ? ctx.anchorLabel(ctx.anchor, ctx.quote) : ctx.quote) || ''

  function updateQuote () {
    const el = q('#cquote')
    el.hidden = !(ctx.quote || ctx.anchor)
    el.textContent = ctx.anchor && ctx.anchorLabel ? `Zu: ${ctx.anchorLabel(ctx.anchor, ctx.quote)}` : ctx.quote ? `Zu: „${ctx.quote.slice(0, 140)}“` : ''
  }
  ctx.refreshQuote = updateQuote // Bezeichnung des Ankers hat sich geändert (z. B. Eintragstitel)
  ctx.setQuote = (text, anchor = null) => { ctx.quote = text || ''; ctx.anchor = anchor; updateQuote() }

  q('#cform').onsubmit = e => {
    e.preventDefault()
    const ta = q('#ctext')
    const text = ta.value.trim()
    if (!text) return
    const me = cfg.me || {}
    const m = new Y.Map()
    const entry = { id: Math.random().toString(16).slice(2), author: me.id || '', name: me.name || 'Unbekannt', kind: 'human', color: me.color || '#0e7a57', quote: ctx.quote, ...(ctx.anchor ? { anchor: ctx.anchor } : {}), text, at: Date.now(), resolved: false }
    conn.ydoc.transact(() => { for (const [key, v] of Object.entries(entry)) m.set(key, v); ycomments.push([m]) })
    ta.value = ''
    // Erwähnung (@Name) in einem Artefakt mit Buzz-Kanal: Kommentar mit Link gleich kopieren, damit er im
    // Kanal als echte Erwähnung eingefügt werden kann (CollabHub postet nicht selbst)
    if (cfg.buzz && MENTION.test(text)) {
      askAgent(text, refOf(entry)).then(ok => {
        const n = q('#cnote')
        if (ok && n) { n.hidden = false; n.textContent = 'Kommentar mit Link kopiert ✓ Im Buzz-Kanal einfügen, damit der Agent ihn sieht.'; clearTimeout(n._t); n._t = setTimeout(() => { n.hidden = true }, 6000) }
      })
    }
    ctx.setQuote('')
    ctx.onCommented?.() // z. B. Folien: Bezug zur gewählten Folie bleibt
  }
  return { render, updateQuote, copyForAgent, askAgent }
}
