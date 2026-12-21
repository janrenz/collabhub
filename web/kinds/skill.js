// Skill (Agent-Skills-Format): links die Dateien, in der Mitte der Editor, rechts Prüfung und Freigabe.
// Y.Doc: md = SKILL.md (Y.Text, gemeinsam bearbeitet), sfiles = Y.Map Pfad -> Text oder { base64, type }.
// Weitere Textdateien werden als Ganzes gespeichert (kurz nach dem Tippen), SKILL.md live wie ein Text.
import { EditorView, basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import * as Y from 'yjs'
import { yCollab } from 'y-codemirror.next'
import { api, esc, when } from '../core.js'
import { editorTheme } from './text.js'
import { checkSkill, checkPath, isBinary, fileBytes, isScript, parseSkill, MAX_FILE_BYTES } from '../../shared/skillmodel.js'

const MAIN = 'SKILL.md'
// Hervorhebung mit Farben der Seite (Kontrast hell und dunkel ausreichend, statt der Standardfarben)
const highlight = syntaxHighlighting(HighlightStyle.define([
  { tag: t.heading, fontWeight: '700' },
  { tag: [t.strong], fontWeight: '700' }, { tag: [t.emphasis], fontStyle: 'italic' },
  { tag: [t.link, t.url], color: 'var(--accent-text, var(--text))', textDecoration: 'underline' },
  { tag: [t.processingInstruction, t.meta, t.quote, t.contentSeparator, t.comment], color: 'var(--muted)' },
  { tag: [t.keyword, t.string, t.number, t.atom, t.bool, t.propertyName, t.variableName, t.typeName, t.operator, t.monospace], color: 'var(--text)' }
]))
const LEVEL = { fehler: ['✕', 'Fehler'], warnung: ['!', 'Warnung'], hinweis: ['i', 'Hinweis'] }
const kb = n => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`

// Für die Versionsliste: lesbare Zusammenfassung statt JSON
export function describe (text) {
  try {
    const d = JSON.parse(text || '{}')
    const files = Object.keys(d.files || {})
    return `${d.md || ''}\n\n— Dateien: ${files.length ? files.join(', ') : 'keine'}`
  } catch { return text }
}

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const ydoc = conn.ydoc
  const ytext = ydoc.getText('md')
  const yfiles = ydoc.getMap('sfiles')
  ctx.describe = describe
  let state = cfg.skill || null // Prüfstatus vom Server (nicht in eingebetteter Ansicht)
  let current = MAIN
  let view = null
  let saveTimer = 0

  work.classList.add('skill-work')
  work.innerHTML = `<nav class="skill-files" aria-label="Dateien des Skills">
      <div class="skill-files-head"><b>Dateien</b></div>
      <ul id="sklist" role="list"></ul>
      <div class="skill-files-actions">
        <button class="btn small" id="sknew" type="button">+ Datei</button>
        <label class="btn small" title="Dateien hochladen (z. B. Vorlagen, Bilder)">↑ Hochladen<input type="file" id="skup" multiple hidden></label>
      </div>
      <p class="muted small" id="skmsg" role="status"></p>
    </nav>
    <section class="skill-edit" aria-label="Datei bearbeiten">
      <div class="skill-edit-head"><span class="skill-path" id="skpath"></span><span class="spacer"></span><span id="skfileactions"></span></div>
      <div class="skill-editor" id="sked"></div>
    </section>
    <aside class="skill-side" aria-label="Prüfung und Freigabe">
      <div id="skstatus"></div>
      <h3>Prüfliste</h3>
      <ul class="skill-checks" id="skchecks" role="list"></ul>
      <h3>Herunterladen</h3>
      <p class="small"><a class="btn small" href="${esc((cfg.base || '') + '/d/' + cfg.docId + '/export.zip')}" download>ZIP (Arbeitsstand)</a>${state?.approvedAt ? ` <a class="btn small" href="${esc((cfg.base || '') + '/d/' + cfg.docId + '/export.zip?fassung=geprueft')}" download>ZIP (geprüft)</a>` : ''}</p>
      <p class="muted small">Für Claude.ai: ZIP unter Einstellungen → Skills hochladen. Für Claude Code und Buzz: alle geprüften Skills mit <code>collabhub skills pull</code> holen (siehe <a href="/skills">Skills</a>).</p>
    </aside>`
  const $ = s => work.querySelector(s)
  const list = $('#sklist'); const ed = $('#sked'); const msg = $('#skmsg')
  const say = (t, err = false) => { msg.textContent = t; msg.classList.toggle('error', err) }
  const files = () => yfiles.toJSON()
  const paths = () => Object.keys(files()).sort((a, b) => a.localeCompare(b, 'de'))

  // ---------- Dateiliste ----------
  function renderList () {
    const f = files()
    const row = (p, extra = '') => `<li><button type="button" class="skill-file${p === current ? ' on' : ''}" data-path="${esc(p)}"${p === current ? ' aria-current="true"' : ''}><span class="skill-file-name">${esc(p)}</span>${extra}</button></li>`
    list.innerHTML = row(MAIN, '<span class="muted small">Haupttext</span>') +
      paths().map(p => row(p, `<span class="muted small">${isScript(p) ? 'Skript · ' : ''}${kb(fileBytes(f[p]))}</span>`)).join('')
  }
  list.addEventListener('click', e => { const b = e.target.closest('[data-path]'); if (b) open(b.dataset.path) })

  // ---------- Editor ----------
  function flush () {
    clearTimeout(saveTimer); saveTimer = 0
    if (!view || current === MAIN) return
    const v = view.state.doc.toString()
    if (yfiles.get(current) !== v) yfiles.set(current, v)
  }
  function open (p) {
    flush()
    if (p !== MAIN && !yfiles.has(p)) p = MAIN
    current = p
    view?.destroy(); view = null
    ed.innerHTML = ''
    $('#skpath').textContent = p
    const acts = $('#skfileactions')
    acts.innerHTML = p === MAIN ? '' : `<button class="btn small ghost" type="button" data-act="rename">Umbenennen</button> <button class="btn small ghost danger-text" type="button" data-act="remove">Löschen</button>`
    if (p === MAIN) {
      view = new EditorView({ parent: ed, state: EditorState.create({ doc: ytext.toString(), extensions: [basicSetup, highlight, markdown(), EditorView.lineWrapping, EditorView.contentAttributes.of({ 'aria-label': 'SKILL.md (Markdown)' }), editorTheme, yCollab(ytext, conn.awareness, { undoManager: new Y.UndoManager(ytext) })] }) })
      const pick = () => { const s = view.state.selection.main; ctx.setQuote(s.empty ? '' : view.state.sliceDoc(s.from, s.to).slice(0, 500)) }
      view.dom.addEventListener('mouseup', pick); view.dom.addEventListener('keyup', pick)
    } else {
      const v = yfiles.get(p)
      if (isBinary(v)) {
        const img = /^image\/(png|jpeg|gif|webp)$/.test(v.type) && v.base64.length < 3e6
        ed.innerHTML = `<div class="skill-binary"><p><b>${esc(p)}</b><br><span class="muted small">${esc(v.type)} · ${kb(fileBytes(v))}</span></p>${img ? `<img alt="Vorschau von ${esc(p)}" src="data:${esc(v.type)};base64,${esc(v.base64)}">` : '<p class="muted small">Binärdatei: wird mit dem Skill ausgeliefert, lässt sich hier nicht bearbeiten. Zum Ersetzen neu hochladen.</p>'}</div>`
      } else {
        view = new EditorView({ parent: ed, state: EditorState.create({ doc: String(v ?? ''), extensions: [basicSetup, highlight, /\.md$/i.test(p) ? markdown() : [], EditorView.lineWrapping, EditorView.contentAttributes.of({ 'aria-label': p }), editorTheme, EditorView.updateListener.of(u => { if (u.docChanged) { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 400) } })] }) })
        view.dom.addEventListener('focusout', flush)
      }
    }
    renderList()
  }
  // Fremde Änderung an der offenen Datei übernehmen, solange man selbst nicht gerade tippt
  yfiles.observe(ev => {
    renderList(); renderChecks()
    if (current !== MAIN && ev.keysChanged.has(current)) {
      if (!yfiles.has(current)) { open(MAIN); return }
      const v = yfiles.get(current)
      if (view && !saveTimer && typeof v === 'string' && v !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } })
      else if (!view || isBinary(v)) open(current)
    }
  })
  ytext.observe(() => renderChecks())

  $('#skfileactions').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || current === MAIN) return
    if (b.dataset.act === 'remove') {
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = `„${current}“ wirklich löschen?`; b.setAttribute('aria-label', `${current} wirklich löschen`); return }
      const p = current; flush(); yfiles.delete(p); open(MAIN); say(`${p} gelöscht (über Versionen wiederherstellbar).`)
    } else {
      const to = prompt('Neuer Pfad (z. B. references/beispiele.md)', current)
      if (!to || to === current) return
      try {
        const q = checkPath(to)
        if (yfiles.has(q)) throw new Error(`${q} gibt es schon.`)
        flush(); const v = yfiles.get(current)
        ydoc.transact(() => { yfiles.set(q, v); yfiles.delete(current) })
        open(q)
      } catch (err) { say(err.message, true) }
    }
  })
  $('#sknew').onclick = () => {
    const p = prompt('Pfad der neuen Datei (z. B. references/beispiele.md oder scripts/pruefen.py)', 'references/')
    if (!p) return
    try {
      const q = checkPath(p)
      if (yfiles.has(q)) throw new Error(`${q} gibt es schon.`)
      yfiles.set(q, /\.md$/i.test(q) ? `# ${q.split('/').pop().replace(/\.md$/i, '')}\n\n` : '')
      open(q); say('')
    } catch (err) { say(err.message, true) }
  }
  $('#skup').onchange = async e => {
    for (const f of e.target.files) {
      if (f.size > MAX_FILE_BYTES) { say(`${f.name} ist zu groß (höchstens ${MAX_FILE_BYTES / 1048576} MB).`, true); continue }
      const buf = new Uint8Array(await f.arrayBuffer())
      let v
      try { const s = new TextDecoder('utf-8', { fatal: true }).decode(buf); if (s.includes('\0') || /^(image|application\/(pdf|zip|vnd))/.test(f.type)) throw new Error(); v = s } catch {
        let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
        v = { base64: btoa(bin), type: f.type || 'application/octet-stream' }
      }
      const dir = /\.(png|jpe?g|gif|webp|svg|pptx|docx|xlsx|pdf|ttf|otf|woff2?)$/i.test(f.name) ? 'assets/' : /\.(py|sh|js|mjs|ts|rb)$/i.test(f.name) ? 'scripts/' : 'references/'
      try { const q = checkPath(dir + f.name); yfiles.set(q, v); open(q); say(`${q} hinzugefügt.`) } catch (err) { say(err.message, true) }
    }
    e.target.value = ''
  }

  // ---------- Prüfliste und Freigabe ----------
  function renderChecks () {
    const ws = checkSkill(ytext.toString(), files())
    const box = $('#skchecks')
    box.innerHTML = ws.length ? ws.map(w => `<li class="skill-check ${w.level}"><span class="skill-check-icon" aria-label="${LEVEL[w.level][1]}">${LEVEL[w.level][0]}</span><span>${esc(w.text)}</span></li>`).join('') : '<li class="skill-check ok"><span class="skill-check-icon" aria-label="In Ordnung">✓</span><span>Alles in Ordnung.</span></li>'
    renderStatus(ws)
  }
  let stTimer = 0
  const refreshState = () => { clearTimeout(stTimer); stTimer = setTimeout(async () => { if (cfg.embed || !state) return; try { const r = await api(cfg, `/d/${cfg.docId}/skill/state`); if (r.ok) { state = await r.json(); renderStatus() } } catch {} }, 1200) }
  ydoc.on('update', refreshState)
  function renderStatus (ws = checkSkill(ytext.toString(), files())) {
    const box = $('#skstatus')
    const { data } = parseSkill(ytext.toString())
    const head = `<p class="skill-name"><b>${esc(data.name || 'ohne name')}</b></p>`
    if (!state) { box.innerHTML = head; return }
    const ok = state.status === 'geprueft'
    const errors = ws.some(w => w.level === 'fehler')
    const r = state.review || {}
    const btn = role => {
      const done = r[role]
      const label = role === 'owner' ? 'als Besitzer:in' : 'als Admin'
      if (done && done.id === cfg.me.id) return `<button class="btn small" type="button" data-approve="${role}" data-revoke="1">Freigabe zurückziehen</button>`
      if (done) return ''
      return `<button class="btn small primary" type="button" data-approve="${role}" title="${errors ? 'Erst die Fehler in der Prüfliste beheben' : 'Genau diese Fassung freigeben; jede spätere Änderung braucht eine neue Freigabe'}"${errors ? ' disabled' : ''}>${label[0].toUpperCase() + label.slice(1)} freigeben</button>`
    }
    box.innerHTML = `${head}<p><span class="skill-badge${ok ? ' ok' : ''}">${ok ? '✓ Geprüft' : 'Ungeprüft'}</span></p>
      <p class="small">${esc(state.text)}</p>
      ${r.owner ? `<p class="muted small">Besitzer:in: ${esc(r.owner.name)}, ${when(r.owner.at)}</p>` : ''}${r.admin ? `<p class="muted small">Admin: ${esc(r.admin.name)}, ${when(r.admin.at)}</p>` : ''}
      ${state.approvedAt && !ok ? `<p class="muted small">Agenten bekommen weiter die geprüfte Fassung vom ${when(state.approvedAt)}.</p>` : ''}
      <div class="skill-approve">${(state.roles || []).map(btn).join('')}</div>
      ${!(state.roles || []).length ? '<p class="muted small">Freigeben können die Besitzer:in und ein Admin (zwei verschiedene Personen).</p>' : ''}
      <p class="error small" id="skerr" role="alert"></p>`
  }
  $('#skstatus').addEventListener('click', async e => {
    const b = e.target.closest('[data-approve]'); if (!b || !state) return
    flush()
    b.disabled = true
    try {
      const r = await api(cfg, `/d/${cfg.docId}/skill/approve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: b.dataset.approve, hash: state.hash, revoke: b.dataset.revoke === '1' }) })
      const j = await r.json()
      state = { ...state, ...j }
      renderStatus()
      if (!r.ok) $('#skerr').textContent = j.error || 'Freigabe nicht möglich.'
    } catch (err) { b.disabled = false; $('#skerr').textContent = err.message }
  })
  // Nach eigenen Änderungen: Status vom Server neu holen (Prüfsumme ändert sich)
  ctx.reveal = q => { if (current !== MAIN) open(MAIN); const i = ytext.toString().indexOf(q); if (i >= 0 && view) { view.dispatch({ selection: { anchor: i, head: i + q.length }, scrollIntoView: true }); view.focus() } }
  open(MAIN)
  renderChecks()
}
