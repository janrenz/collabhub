import { EditorView, basicSetup } from 'codemirror'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import { autocompletion } from '@codemirror/autocomplete'
import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { icon } from '../../shared/icons.js'
import * as Y from 'yjs'
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next'
import { toggleInline, toggleLines, toggleCode, setHeading, insertLink, insertBlock, insertFootnote, headingAt } from './mdformat.js'
import { taskMarks, indentList, endList, tableTab } from './mdlisten.js'
import { mdToHtml } from '../../shared/markdown.js'
import { htmlToDoc, istFormatiert } from '../../shared/htmldoc.js'
import { adresse } from '../core.js'
import { clean } from '../purify.js'
import { belebe } from '../mdbelebt.js'
import { frage } from '../dialog.js'
import { live, liveErweiterung, linkFrage, offen, stilKnopf, umgebendeStile } from './mdlive.js'
import { vorschlaege } from './mdvorschlag.js'
import { karten, karteAuf, karteNeu } from './mdupload.js'

// Suche und Meldungen von CodeMirror auf Deutsch
const deutsch = EditorState.phrases.of({
  Find: 'Suchen', Replace: 'Ersetzen durch', next: 'Weiter', previous: 'Zurück', all: 'Alle markieren', 'match case': 'Groß/klein', regexp: 'Regulärer Ausdruck', 'by word': 'Ganze Wörter',
  replace: 'Ersetzen', 'replace all': 'Alle ersetzen', close: 'Suche schließen', 'current match': 'Aktueller Treffer', 'on line': 'in Zeile', 'replaced match on line $': 'Treffer in Zeile $ ersetzt', 'replaced $ matches': '$ Treffer ersetzt',
  'Go to line': 'Gehe zu Zeile', go: 'Los', 'Selection deleted': 'Auswahl gelöscht', 'Folded lines': 'Eingeklappte Zeilen', 'Unfolded lines': 'Ausgeklappte Zeilen', to: 'bis', 'folded code': 'eingeklappt', unfold: 'ausklappen', 'Fold line': 'Einklappen', 'Unfold line': 'Ausklappen', 'Control character': 'Steuerzeichen'
})
export const editorTheme = [deutsch, EditorView.theme({
  '&': { height: '100%', fontSize: '15px', backgroundColor: 'transparent', color: 'var(--text)' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', lineHeight: '1.6' },
  '.cm-content': { padding: '24px 0', caretColor: 'var(--text)', maxWidth: '820px', margin: '0 auto' },
  '.cm-gutters': { display: 'none' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  // Auswahl in hell und dunkel lesbar (Standard von CodeMirror ist hellblau, im Dunkeln weiß auf hell)
  '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': { backgroundColor: 'color-mix(in srgb, var(--main) 38%, transparent)' },
  '.cm-panels': { backgroundColor: 'var(--panel)', color: 'var(--text)', zIndex: '3' },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--border)' }, '.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--border)' },
  '.cm-panel.cm-search': { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '10px 48px 10px 16px', fontFamily: 'var(--sans)', fontSize: '14px' },
  '.cm-panel.cm-search br': { display: 'none' }, '.cm-panel.cm-search::after': { content: '""', flexBasis: '100%', order: '1' }, '.cm-panel.cm-search :is([name=replace], [name=replaceAll])': { order: '2' },
  '.cm-panel.cm-search .cm-textfield': { flex: '1 1 180px', maxWidth: '320px', height: '36px', margin: '0', padding: '0 10px', font: 'inherit', fontSize: '14px', color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border-strong)', borderRadius: '8px', boxSizing: 'border-box' },
  '.cm-panel.cm-search .cm-button': { height: '36px', margin: '0', padding: '0 12px', font: 'inherit', fontSize: '14px', color: 'var(--text)', background: 'var(--gray)', backgroundImage: 'none', border: '1px solid transparent', borderRadius: '8px', cursor: 'pointer' },
  '.cm-panel.cm-search .cm-button:hover': { background: 'var(--gray-hover)' },
  '.cm-panel.cm-search label': { display: 'inline-flex', flexDirection: 'row', alignItems: 'center', gap: '6px', margin: '0', fontSize: '14px', whiteSpace: 'nowrap' },
  '.cm-panel.cm-search label input': { margin: '0', width: '16px', height: '16px' },
  '.cm-panel.cm-search [name=close]': { position: 'absolute', top: '10px', right: '10px', width: '36px', height: '36px', padding: '0', margin: '0', font: 'inherit', fontSize: '20px', color: 'var(--text)', background: 'none', border: '0', borderRadius: '8px', cursor: 'pointer' },
  '.cm-panel.cm-search :is(button, input):focus-visible': { outline: '2px solid var(--accent-text)', outlineOffset: '1px' },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb, #f0b429 32%, transparent)' }, '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'color-mix(in srgb, #f0b429 62%, transparent)' },
  '.cm-ySelectionInfo': { fontFamily: 'system-ui, sans-serif', fontSize: '11px', opacity: '1', padding: '1px 4px', borderRadius: '4px', top: '-1.3em' }
})]

// Text schreiben (Redesign v1): Geist, Überschriften in echter Größe, Markdown-Zeichen zurückgenommen
const schreibTheme = EditorView.theme({
  '&': { fontSize: '17px' },
  '.cm-scroller': { fontFamily: 'var(--sans)', lineHeight: '1.65' },
  '.cm-content': { maxWidth: '720px', padding: '32px 0 96px' }
})
const schreibStil = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.65em', fontWeight: '600', letterSpacing: '-0.015em', lineHeight: '1.3' },
  { tag: tags.heading2, fontSize: '1.24em', fontWeight: '600', letterSpacing: '-0.01em' },
  { tag: [tags.heading3, tags.heading4, tags.heading5, tags.heading6], fontSize: '1.06em', fontWeight: '600' },
  { tag: tags.strong, fontWeight: '600' }, { tag: tags.emphasis, fontStyle: 'italic' }, { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.monospace, fontFamily: 'var(--mono)', fontSize: '.92em' },
  { tag: [tags.link, tags.url], color: 'var(--accent-text)' }, { tag: tags.quote, color: 'var(--muted)' },
  { tag: [tags.processingInstruction, tags.contentSeparator], color: 'var(--muted)', fontWeight: '400' }
]))

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
const K = mac ? '⌘' : 'Strg+'
const SH = mac ? '⇧' : 'Umschalt+'
const ALT = mac ? '⌥' : 'Alt+'
const fb = (f, label, icon, key, cls = '') => `<button type="button" class="fmt${cls}" data-fmt="${f}" title="${label}${key ? ` (${key})` : ''}" aria-label="${label}"><span aria-hidden="true">${icon}</span></button>`
const IC = { bold: 'bold', italic: 'ital', strike: 'strike', code: 'code', link: 'link', bullet: 'list', number: 'olist', task: 'task', quote: 'quote', hr: 'minus', table: 'sheet', image: 'image', undo: 'undo', redo: 'redo' }
// Menü „Einfügen“ und dieselben Einträge im Handy-Blatt
const EINFUEGEN = [['image', 'image', 'Bild', 'Auch einfügen oder hineinziehen'], ['table', 'sheet', 'Tabelle'], ['hinweis', 'info', 'Hinweis', 'Kasten, der auffällt'], ['formel', 'formel', 'Formel', 'In LaTeX, auch im Satz: $x^2$'], ['diagramm', 'diagramm', 'Diagramm', 'Ablauf, Zeitstrahl, Mindmap (Mermaid)'], ['fussnote', 'fussnote', 'Fußnote'], ['inhalt', 'olist', 'Inhaltsverzeichnis', 'Aus den Überschriften'], ['codeblock', 'code', 'Codeblock'], ['hr', 'minus', 'Trennlinie']]
const FMTBAR = `<div class="fmtbar" role="toolbar" aria-label="Formatieren">
  <select class="fmt-h" aria-label="Absatzformat" title="Absatzformat (${K}${ALT}0–3)"><option value="0">Text</option><option value="1">Überschrift 1</option><option value="2">Überschrift 2</option><option value="3">Überschrift 3</option></select>
  <span class="fmt-sep"></span>
  ${fb('bold', 'Fett', '<b>B</b>', `${K}B`)}${fb('italic', 'Kursiv', '<i>I</i>', `${K}I`)}${fb('strike', 'Durchgestrichen', '<s>S</s>', `${K}${SH}X`)}${fb('code', 'Code', '&lt;/&gt;', `${K}E`, ' mono')}${fb('link', 'Link', '🔗', `${K}K`)}
  <span class="fmt-sep"></span>
  ${fb('bullet', 'Aufzählung', '•≡', `${K}${SH}8`)}${fb('number', 'Nummerierte Liste', '1.', `${K}${SH}7`)}${fb('task', 'Checkliste', '☑', `${K}${SH}9`)}${fb('quote', 'Zitat', '❝', '')}
  <span class="fmt-sep"></span>
  <details class="dropdown tx-einf"><summary class="btn ghost" aria-label="Einfügen">${icon('plus', 18)}<span>Einfügen</span>${icon('chev', 16)}</summary><div class="dropdown-menu mzeilen">${EINFUEGEN.map(([f, ic, t, info]) => `<button type="button" data-einf="${f}">${icon(ic)}<span><b>${t}</b>${info ? `<small>${info}</small>` : ''}</span></button>`).join('')}</div></details>
  <span class="fmt-sep"></span>
  ${fb('undo', 'Rückgängig', '↶', `${K}Z`)}${fb('redo', 'Wiederholen', '↷', mac ? '⌘⇧Z' : 'Strg+Y')}
</div>`

// Knoten im Syntaxbaum → Knopf in der Leiste
const AKTIV = { StrongEmphasis: 'bold', Emphasis: 'italic', Strikethrough: 'strike', InlineCode: 'code', FencedCode: 'code', Link: 'link', Blockquote: 'quote', ListItem: 'li' }

export const defaultView = () => 'edit'
export const VIEWS = [['edit', 'Bearbeiten', 'pen', 'Änderungen gelten sofort'], ['vorschlag', 'Vorschlagen', 'vorschlag', 'Andere nehmen an oder lehnen ab'], ['preview', 'Nur lesen', 'eye', 'Zum Durchlesen, ohne Schreibmarke'], ['source', 'Markdown-Quelltext', 'code', 'Für alle, die Markdown direkt schreiben']]
// „/“-Menü: dieselben Einträge wie „Einfügen“, davor die Absatzformate
const ABSATZ = [['h1', 'h1', 'Überschrift 1'], ['h2', 'h2', 'Überschrift 2'], ['h3', 'text', 'Überschrift 3'], ['bullet', 'list', 'Aufzählung'], ['number', 'olist', 'Nummerierte Liste'], ['task', 'task', 'Aufgabenliste'], ['quote', 'quote', 'Zitat']]

export function mount (ctx) {
  const { conn, work } = ctx
  const ytext = conn.ydoc.getText('md')
  work.classList.add('split-work')
  work.innerHTML = `<div class="pane editor-pane">${FMTBAR}</div><div class="pane preview-pane md"></div><div class="sl-toast" id="txtoast" role="status" hidden></div><input type="file" id="txbild" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden>`
  const [edEl, preview, toastEl, dateiEl] = work.children
  const bar = edEl.querySelector('.fmtbar')
  // Neuer Kopf: Formatieren steht in der Werkzeugzeile, mit den Linien-Symbolen; schmal liegt sie unten
  if (ctx.zeile) {
    ctx.tools.append(bar)
    for (const b of bar.querySelectorAll('[data-fmt]')) if (IC[b.dataset.fmt]) { b.innerHTML = icon(IC[b.dataset.fmt], 20) }
    const mehr = document.createElement('button')
    mehr.type = 'button'; mehr.className = 'fmt fmt-mehr'; mehr.innerHTML = icon('text', 22)
    mehr.setAttribute('aria-label', 'Formate'); mehr.setAttribute('aria-haspopup', 'dialog')
    mehr.onclick = () => formatBlatt()
    bar.prepend(mehr)
    const auge = document.createElement('button')
    auge.type = 'button'; auge.className = 'fmt fmt-auge'; auge.innerHTML = `<span class="auge-zu">${icon('eye', 22)}</span><span class="auge-text">${icon('pen', 20)} Weiterschreiben</span>`
    auge.setAttribute('aria-label', 'Vorschau')
    auge.onclick = () => ctx.setView(work.dataset.view === 'preview' ? zuletzt : 'preview')
    ctx.zeile.append(auge)
    ctx.zeile.classList.add('unten')
  }
  // Rückgängig über Yjs: nur eigene Änderungen, nicht die anderer Personen oder Agenten
  const undoManager = new Y.UndoManager(ytext)
  const abgleich = new Compartment(); const NORMAL = yCollab(ytext, conn.awareness, { undoManager })
  let zuletzt = 'edit'
  const vs = vorschlaege({ ctx, work, abgleich, normal: NORMAL, undoManager, meldung: (t, ms) => toast(t, ms) })
  const run = fn => v => { const s = v.state.selection.main; const r = fn(v.state.doc.toString(), s.from, s.to); if (!r) return false; v.dispatch({ changes: r.changes || { from: r.from, to: r.to, insert: r.insert }, selection: { anchor: r.anchor, head: r.head }, scrollIntoView: true, userEvent: 'input.format' }); return true }
  const istLive = v => !!v.state.field(live, false)
  const imText = (fertig, quelle) => v => (istLive(v) ? fertig : quelle)(v)
  const stil = art => imText(stilKnopf(art), run((t, a, b) => toggleInline(t, a, b, art)))
  const inTabelle = v => v.contentDOM.querySelector('.lv-tabelle:focus-within')
  const ACTIONS = {
    bold: stil('bold'),
    italic: stil('italic'),
    strike: stil('strike'),
    code: v => inTabelle(v)?.stil('code') || run(toggleCode)(v),
    link: imText(v => { linkFrage(v); return true }, run(insertLink)),
    bullet: run((t, a, b) => toggleLines(t, a, b, 'bullet')),
    number: run((t, a, b) => toggleLines(t, a, b, 'number')),
    task: run((t, a, b) => toggleLines(t, a, b, 'task')),
    quote: run((t, a, b) => toggleLines(t, a, b, 'quote')),
    ...Object.fromEntries(['table', 'hr', 'hinweis', 'formel', 'diagramm', 'inhalt', 'codeblock'].map(k => [k, run((t, a, b) => insertBlock(t, a, b, k))])),
    fussnote: run(insertFootnote),
    image: () => { gewaehlt = null; dateiEl.click(); return true },
    undo: () => { if (!vs.zurueck()) vs.undoManager().undo(); return true },
    redo: () => { vs.undoManager().redo(); return true }
  }
  const heading = level => run((t, a, b) => setHeading(t, a, b, level))
  const still = fn => v => { const s = v.state.selection.main; const r = v.state.selection.ranges.length === 1 && fn(v.state.doc.toString(), s.from, s.to); if (!r) return false; v.dispatch({ ...(r.insert || r.from !== r.to ? { changes: { from: r.from, to: r.to, insert: r.insert } } : {}), selection: { anchor: r.anchor, head: r.head }, scrollIntoView: true, userEvent: 'input' }); return true }
  const imCode = v => { for (let n = syntaxTree(v.state).resolveInner(v.state.selection.main.head, -1); n; n = n.parent) if (/Code/.test(n.name)) return true; return false }
  const tab = dir => v => !imCode(v) && (still((t, a, b) => indentList(t, a, b, dir))(v) || still((t, a, b) => tableTab(t, a, b, dir))(v))
  const fmtKeys = Prec.highest(keymap.of([
    { key: 'Tab', run: tab(1), shift: tab(-1) },
    { key: 'Enter', run: v => !istLive(v) && !imCode(v) && still(endList)(v) },
    { key: 'Mod-z', run: () => ACTIONS.undo(), preventDefault: true }, ...yUndoManagerKeymap,
    { key: 'Mod-b', run: ACTIONS.bold }, { key: 'Mod-i', run: ACTIONS.italic }, { key: 'Mod-k', run: v => v.state.selection.main.empty ? false : ACTIONS.link(v) } /* ohne Markierung: Suche */,
    { key: 'Mod-Shift-x', run: ACTIONS.strike }, { key: 'Mod-e', run: ACTIONS.code },
    { key: 'Mod-Shift-8', run: ACTIONS.bullet }, { key: 'Mod-Shift-7', run: ACTIONS.number }, { key: 'Mod-Shift-9', run: ACTIONS.task },
    { key: 'Mod-Alt-0', run: heading(0) }, { key: 'Mod-Alt-1', run: heading(1) }, { key: 'Mod-Alt-2', run: heading(2) }, { key: 'Mod-Alt-3', run: heading(3) }
  ]))
  const hsel = bar.querySelector('select')
  const syncBar = EditorView.updateListener.of(u => {
    if (!u.selectionSet && !u.docChanged && !u.transactions.length) return
    const lvl = String(headingAt(u.state.doc.toString(), u.state.selection.main.head))
    if (hsel.value !== lvl) hsel.value = lvl
    // Welche Formate gelten an der Auswahl?
    const an = new Set()
    const { from, to } = u.state.selection.main
    const baum = syntaxTree(u.state)
    for (const seite of [1, -1]) {
      for (let n = baum.resolveInner(seite > 0 ? from : to, seite); n; n = n.parent) {
        if (n.from > from || n.to < to) continue
        const f = AKTIV[n.name]
        if (f === 'li') an.add(n.getChild('Task') ? 'task' : n.parent?.name === 'OrderedList' ? 'number' : 'bullet'); else if (f) an.add(f)
      }
    }
    if (u.state.field(live, false)) { for (const [m, f] of [['**', 'bold'], ['*', 'italic'], ['~~', 'strike']]) if (from === to && u.state.field(offen)?.marken.join('').includes(m) && (m !== '*' || /(^|[^*])\*([^*]|$)|\*{3}|_/.test(u.state.field(offen).marken.join(' ')))) an.add(f); if (from === to) for (const f of umgebendeStile(u.state)) an.add(f) }
    if (an.has('task')) an.delete('bullet')
    for (const b of bar.querySelectorAll('[aria-pressed]')) { const v = String(an.has(b.dataset.fmt)); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v) }
  })
  for (const f of new Set([...Object.values(AKTIV), 'task', 'number', 'bullet'])) bar.querySelector(`[data-fmt="${f}"]`)?.setAttribute('aria-pressed', 'false')

  // ---------- Bilder und formatierter Text ----------
  let toastT = 0
  const toast = (text, ms = 5000) => { toastEl.textContent = text; toastEl.hidden = !text; clearTimeout(toastT); if (ms) toastT = setTimeout(() => { toastEl.hidden = true }, ms) }
  const BILD = /^image\/(png|jpeg|gif|webp)$/
  const pruefe = f => !BILD.test(f.type) ? 'Dieses Format geht hier nicht. Speichere das Bild als PNG, JPEG, GIF oder WebP und füge es noch einmal ein.' : f.size > 8_000_000 ? 'Das Bild ist größer als 8 MB. Verkleinere es und füge es noch einmal ein.' : ''
  // signal bricht ab, fortschritt bekommt Prozent. Einbettungen ohne direkten Netzzugang (Buzz-Plugin) laden selbst hoch
  function hochladen (f, fortschritt = () => {}, signal) {
    if (ctx.cfg.uploadImage) return Promise.resolve(ctx.cfg.uploadImage(f))
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest(); x.open('POST', adresse(ctx.cfg, `/d/${encodeURIComponent(ctx.cfg.docId)}/media`)); x.responseType = 'json'
      x.setRequestHeader('content-type', f.type)
      x.upload.onprogress = e => { if (e.lengthComputable) fortschritt(Math.round(e.loaded / e.total * 100)) }
      x.onload = () => { const j = x.response; if (x.status < 300 && j?.url) resolve(j.url); else reject(new Error(j?.error || 'Bitte noch einmal versuchen.')) }
      x.onerror = () => reject(new Error('Keine Verbindung. Bitte noch einmal versuchen.')); x.onabort = () => reject(new DOMException('', 'AbortError'))
      signal?.addEventListener('abort', () => x.abort()); x.send(f)
    })
  }
  // Je Bild eine Karte an der Einfügestelle; die Stelle wandert mit, wenn andere währenddessen schreiben
  let kartenNr = 0
  async function einBild (f, pos) {
    const id = `k${++kartenNr}`; const ab = new AbortController(); const start = pos
    const tun = k => { if (k === 'ab') ab.abort(); karte({ id, weg: true }); if (k === 'neu') waehle(l => bilderEinfuegen(l, stelle)); view.focus() }
    let stelle = pos
    const karte = e => { const da = view.state.field(karten).find(k => k.id === id); if (da) { stelle = da.pos; view.dispatch({ effects: karteNeu.of(e) }) } }
    view.dispatch({ effects: karteAuf.of({ id, pos, name: f.name || 'Bild', tun, fehler: pruefe(f) }) })
    if (pruefe(f)) return
    try {
      const url = await hochladen(f, anteil => karte({ id, anteil }), ab.signal)
      if (ab.signal.aborted) return
      karte({ id, weg: true })
      const roh = (f.name || '').replace(/\.[^.]*$/, '')
      const alt = /^(image|img|bild|grafik|unnamed)?[\s_-]*\d*$/i.test(roh) ? 'Bild' : roh.replace(/[[\]\\\n]/g, ' ').trim()
      const s = view.state; const i = Math.min(stelle, s.doc.length); const z = s.doc.lineAt(i)
      const vor = s.sliceDoc(z.from, i).trim() || (z.from && !z.text.trim() && s.doc.line(z.number - 1).text.trim() ? 'x' : ''); const nach = s.sliceDoc(i, z.to).trim()
      const insert = `${vor ? z.text.trim() ? '\n\n' : '\n' : ''}![${alt}](${url})${nach ? '\n\n' : ''}`
      // Wer inzwischen woanders schreibt, bleibt dort
      const dort = s.selection.main.empty && s.selection.main.head === i && (view.hasFocus || start === i)
      view.dispatch({ changes: { from: i, insert }, ...(dort ? { selection: { anchor: i + insert.length }, scrollIntoView: true } : {}), userEvent: 'input.paste' })
      stelle = i + insert.length
      toast('Bild eingefügt', 2500)
    } catch (e) { if (e.name !== 'AbortError') karte({ id, fehler: e.message }) }
    return stelle
  }
  async function bilderEinfuegen (files, pos) { view.focus(); for (const f of files) pos = (await einBild(f, Math.min(pos, view.state.doc.length))) ?? pos }
  let gewaehlt = null
  const waehle = fn => { gewaehlt = fn; dateiEl.click() }
  const bilderAus = dt => [...(dt?.files || [])].filter(f => /^image\//.test(f.type))
  dateiEl.addEventListener('change', () => { const f = [...dateiEl.files]; dateiEl.value = ''; const fn = gewaehlt; gewaehlt = null; if (f.length) fn ? fn(f) : bilderEinfuegen(f, view.state.selection.main.to) })
  const einfuegen = EditorView.domEventHandlers({
    paste (e, v) {
      const dt = e.clipboardData
      if (!dt) return false
      const html = dt.getData('text/html')
      const files = bilderAus(dt)
      const typen = [...dt.types]
      if (html && !typen.includes('vscode-editor-data') && !imCode(v) && istFormatiert(html)) {
        const body = new DOMParser().parseFromString(html, 'text/html').body
        // aus einem CollabHub-Text kopiert: das Markdown unverändert übernehmen
        const eigen = body.querySelector('[data-collabhub-md]')?.dataset.collabhubMd
        if (eigen) { try { const insert = decodeURIComponent(eigen); const s = v.state.selection.main; e.preventDefault(); v.dispatch({ changes: { from: s.from, to: s.to, insert }, selection: { anchor: s.from + insert.length }, scrollIntoView: true, userEvent: 'input.paste' }); return true } catch {} }
        // „Bild kopieren“ im Browser liefert Datei und <img>: dann das Bild hochladen
        if (!(files.length && !body.textContent.trim())) {
          const md = htmlToDoc(body)
          if (md) {
            e.preventDefault()
            const s = v.state.selection.main
            const z = v.state.doc.lineAt(s.from)
            const block = md.includes('\n') || /^(#{1,6} |[-*+] |\d+\. |> |\||```)/.test(md)
            const vor = block && v.state.sliceDoc(z.from, s.from).trim() ? '\n\n' : ''
            const nach = block && v.state.sliceDoc(s.to, v.state.doc.lineAt(s.to).to).trim() ? '\n\n' : ''
            const roh = dt.getData('text/plain')
            const insert = vor + md + nach
            v.dispatch({ changes: { from: s.from, to: s.to, insert }, selection: { anchor: s.from + insert.length }, scrollIntoView: true, userEvent: 'input.paste' })
            if (block && roh) toast(`Formatierung übernommen. Ohne Formatierung: ${mac ? '⌘⇧V' : 'Strg+Umschalt+V'}`)
            return true
          }
        }
      }
      if (files.length) { e.preventDefault(); bilderEinfuegen(files, v.state.selection.main.to); return true }
      // Einfacher Text mit kurzen Zeilen (Adresse, Gedicht): Umbrüche bleiben Umbrüche
      const roh = dt.getData('text/plain').replace(/\r\n?/g, '\n')
      if (istLive(v) && !imCode(v) && /[^\n]\n[^\n]/.test(roh) && !/^\s{0,3}(#{1,6} |[-*+] |\d+[.)] |>|\||```|\$\$|\[\^|---)/m.test(roh) && roh.split('\n').every(z => z.length < 60)) {
        const insert = roh.trimEnd().replace(/[ \t]+$/gm, '').replace(/([^\n\\])\n(?=[^\n])/g, '$1\\\n'); const s = v.state.selection.main
        e.preventDefault(); v.dispatch({ changes: { from: s.from, to: s.to, insert }, selection: { anchor: s.from + insert.length }, scrollIntoView: true, userEvent: 'input.paste' }); return true
      }
      return false
    },
    dragover (e) { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; return true } return false },
    drop (e, v) {
      if (![...(e.dataTransfer?.types || [])].includes('Files')) return false
      e.preventDefault()
      const files = bilderAus(e.dataTransfer)
      if (files.length) bilderEinfuegen(files, v.posAtCoords({ x: e.clientX, y: e.clientY }) ?? v.state.doc.length); else toast('Hier lassen sich nur Bilder ablegen (PNG, JPEG, GIF oder WebP).')
      return true
    }
  })
  // „/“ am Zeilenanfang oder nach einem Leerzeichen
  const SLASH = [...ABSATZ, ...EINFUEGEN].map(([f, ic, t], i) => ({ label: t, type: ic, boost: 50 - i, apply: (v, _, __, to) => { const l = v.state.doc.lineAt(to); const from = l.from + v.state.sliceDoc(l.from, to).lastIndexOf('/'); v.dispatch({ changes: { from, to }, selection: { anchor: from }, userEvent: 'delete.slash' }); (/^h\d$/.test(f) ? heading(Number(f[1])) : ACTIONS[f])(v) } }))
  const slashDirekt = v => {
    const p = v.state.selection.main.head; const m = /(?:^|\s)\/([\p{L}\p{N}]{2,20})$/u.exec(v.state.sliceDoc(v.state.doc.lineAt(p).from, p)); const o = m && SLASH.find(x => x.label.toLowerCase().startsWith(m[1].toLowerCase()))
    if (o) o.apply(v, null, null, p)
    return !!o
  }
  const slash = { autocomplete: c => {
    if (!c.state.field(live, false)) return null
    const m = c.matchBefore(/(?:^|\s)\/[\p{L}\p{N} ]{0,20}$/u); if (!m || imCode({ state: c.state })) return null
    const from = m.from + m.text.indexOf('/')
    if (/ .* /.test(m.text.slice(m.text.indexOf('/')))) return null
    return { from: from + 1, options: SLASH, validFor: /^[\p{L}\p{N} ]{0,20}$/u }
  } }
  const vorschlagen = autocompletion({ icons: false, addToOptions: [{ position: 20, render: o => { const s = document.createElement('span'); s.className = 'lv-ac-icon'; s.innerHTML = icon(o.type, 20); return s } }], tooltipClass: () => 'lv-ac', activateOnTypingDelay: 0, interactionDelay: 0 })
  const modus = new Compartment()
  const wurzel = work.getRootNode()
  const LIVE = [liveErweiterung({ base: ctx.cfg.base, slash: slashDirekt, undo: () => ACTIONS.undo(), redo: () => ACTIONS.redo(), frage: o => frage(wurzel, o, ctx.cfg.base), bildErsetzen: fn => waehle(async ([f]) => { const nein = pruefe(f); if (nein) { toast(nein, 8000); return } toast('Bild wird hochgeladen …', 0); try { fn(await hochladen(f)); toast('Bild ersetzt', 2500) } catch (e) { toast(`Hochladen nicht möglich: ${e.message}`, 8000) } }) }), EditorView.contentAttributes.of({ 'aria-label': 'Text' })]
  const QUELLE = [ctx.zeile ? schreibStil : [], EditorView.contentAttributes.of({ 'aria-label': 'Text (Markdown)' })]
  const view = new EditorView({
    parent: edEl,
    state: EditorState.create({ doc: ytext.toString(), extensions: [fmtKeys, einfuegen, basicSetup, markdown({ base: markdownLanguage }), EditorView.lineWrapping, modus.of(LIVE), karten, vorschlagen, EditorState.languageData.of(() => [slash]), editorTheme, ...(ctx.zeile ? [Prec.highest(schreibTheme)] : []), abgleich.of(NORMAL), vs.erweiterung, syncBar] })
  })
  // Handy: alle Formate als Blatt von unten (design/text-ordner-v3, Bild 404)
  function formatBlatt () {
    const lvl = headingAt(view.state.doc.toString(), view.state.selection.main.head)
    const an = f => f[0] === 'h' && f.length === 2 && f !== 'hr' ? (Number(f[1]) === lvl && (lvl > 0 || !bar.querySelector('[data-fmt="quote"][aria-pressed="true"]'))) : bar.querySelector(`[data-fmt="${f}"]`)?.getAttribute('aria-pressed') === 'true'
    const kachel = ([f, ic, t]) => `<button type="button" data-f="${f}"${EINFUEGEN.some(([x]) => x === f) ? '' : ` aria-pressed="${an(f)}"`}>${icon(ic, 24)}<span>${t}</span></button>`
    const gruppe = (t, l) => `<h3>${t}</h3><div role="group" aria-label="${t}"${l.length > 5 ? ' class="fb-viele"' : ''}>${l.map(kachel).join('')}</div>`
    const dlg = document.createElement('dialog')
    dlg.className = 'format-blatt'
    dlg.setAttribute('aria-labelledby', 'format-t')
    dlg.innerHTML = `<div class="fb-kopf"><h2 id="format-t">Format</h2><button type="button" class="ibtn" data-zu aria-label="Schließen">${icon('x', 22)}</button></div>
      ${gruppe('Absatz', [['h0', 'text', 'Text'], ['h1', 'h1', 'Überschrift 1'], ['h2', 'h2', 'Überschrift 2'], ['quote', 'quote', 'Zitat']])}
      ${gruppe('Liste', [['bullet', 'list', 'Punkte'], ['number', 'olist', 'Nummern'], ['task', 'task', 'Aufgaben']])}
      ${gruppe('Schrift', [['bold', 'bold', 'Fett'], ['italic', 'ital', 'Kursiv'], ['strike', 'strike', 'Gestrichen'], ['code', 'code', 'Code']])}
      ${gruppe('Einfügen', [['link', 'link', 'Link'], ...EINFUEGEN.map(([f, ic, t]) => [f, ic, t === 'Inhaltsverzeichnis' ? 'Inhalt' : t])])}
      <h3>Mehr</h3><div role="group" aria-label="Mehr">${[['undo', 'undo', 'Rückgängig'], ['redo', 'redo', 'Wiederholen'], ['vorschlag', 'vorschlag', vs.an ? 'Bearbeiten' : 'Vorschlagen'], ['quelle', 'code', work.dataset.view === 'source' ? 'Fertiger Text' : 'Markdown']].map(([f, ic, t]) => `<button type="button" data-f="${f}">${icon(ic, 24)}<span>${t}</span></button>`).join('')}</div>`
    dlg.onclick = e => {
      const f = e.target.closest('[data-f]')?.dataset.f
      if (!f && e.target !== dlg && !e.target.closest('[data-zu]')) return
      dlg.close()
      if (f === 'quelle') ctx.setView(work.dataset.view === 'source' ? 'edit' : 'source'); else if (f === 'vorschlag') ctx.setView(vs.an ? 'edit' : 'vorschlag'); else if (f) (/^h\d$/.test(f) ? heading(Number(f[1])) : ACTIONS[f])(view)
      view.focus()
    }
    dlg.addEventListener('close', () => dlg.remove())
    const root = work.getRootNode()
    ;(root instanceof ShadowRoot ? root : document.body).append(dlg)
    dlg.showModal()
  }
  // In einem Baustein gilt der Stil der letzten Textstelle nicht
  view.contentDOM.addEventListener('focusin', e => { if (e.target.closest?.('.lv-block')) for (const b of bar.querySelectorAll('[aria-pressed="true"]')) b.setAttribute('aria-pressed', 'false') })
  // Klick auf die Leiste nimmt dem Editor nicht den Fokus (Auswahl bleibt erhalten)
  bar.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault() })
  bar.addEventListener('click', e => {
    const b = e.target.closest('button[data-fmt], button[data-einf]')
    if (!b) return
    b.closest('details')?.removeAttribute('open')
    const tab = inTabelle(view)
    ACTIONS[b.dataset.fmt || b.dataset.einf]?.(view)
    if (!tab || b.dataset.einf) view.focus()
  })
  hsel.addEventListener('change', () => { heading(Number(hsel.value))(view); view.focus() })
  let raf = 0
  let haken = []
  function zeichne () {
    if (work.dataset.view !== 'preview') return
    const md = ytext.toString()
    const fokus = [...preview.querySelectorAll('.md-task')].indexOf(document.activeElement)
    preview.innerHTML = clean(mdToHtml(md))
    belebe(preview, { base: ctx.cfg.base })
    // Aufgaben abhaken: nur, wenn jedes Kästchen sicher zu einer Stelle im Text gehört
    haken = [...preview.querySelectorAll('.md-task')]
    const stellen = haken.length ? taskMarks(md) : []
    if (stellen.length !== haken.length || haken.some((h, i) => h.checked !== (md[stellen[i]] !== ' '))) { haken = []; return }
    haken.forEach((h, i) => {
      h.disabled = false
      h.setAttribute('aria-label', (h.closest('li')?.innerText || '').trim().split('\n')[0].slice(0, 200) || `Aufgabe ${i + 1}`)
      h.onchange = () => {
        const text = view.state.doc.toString()
        const p = taskMarks(text)[i]
        if (p === undefined || text !== md) { render(); return } // Text hat sich gerade geändert
        view.dispatch({ changes: { from: p, to: p + 1, insert: h.checked ? 'x' : ' ' }, userEvent: 'input.task' })
      }
    })
    if (fokus >= 0) haken[fokus]?.focus({ preventScroll: true })
  }
  const render = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(zeichne) }
  // Links: Fußnoten springen in der Vorschau, alles andere öffnet neben dem Editor
  preview.addEventListener('click', e => {
    const a = e.target.closest('a[href]')
    if (!a) return
    const href = a.getAttribute('href')
    e.preventDefault()
    if (href.startsWith('#')) { const z = [...preview.querySelectorAll('[id]')].find(x => x.id === href.slice(1)); z?.scrollIntoView({ block: 'center' }); if (z) { z.tabIndex = -1; z.focus({ preventScroll: true }) } } else if (/^(https?|mailto):/i.test(a.href)) window.open(a.href, '_blank', 'noopener')
  })
  ytext.observe(render)
  let alsQuelle = false
  ctx.onView = v => {
    if (v !== 'preview') zuletzt = v
    vs.modus(v === 'vorschlag')
    if (v !== 'preview' && (v === 'source') !== alsQuelle) { alsQuelle = v === 'source'; view.dispatch({ effects: modus.reconfigure(alsQuelle ? QUELLE : LIVE) }) }
    ctx.zeile?.querySelector('.fmt-auge').setAttribute('aria-pressed', String(v === 'preview')); render(); if (v !== 'preview') view.requestMeasure() }

  const pickQuote = () => { const s = view.state.selection.main; ctx.setQuote(s.empty ? '' : view.state.sliceDoc(s.from, s.to).slice(0, 500)) }
  view.dom.addEventListener('mouseup', pickQuote)
  view.dom.addEventListener('keyup', pickQuote)
  ctx.reveal = q => {
    const i = view.state.doc.toString().indexOf(q)
    if (i >= 0) { view.dispatch({ selection: { anchor: i, head: i + q.length }, scrollIntoView: true }); view.focus() }
  }
  vs.starte(view)
  ctx.initView()
}
