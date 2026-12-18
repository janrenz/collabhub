// Lerneinheit: Kopf, Abschnitte und Blöcke im offenen Lehrwerk-Format bearbeiten,
// als Lernende oder Lehrkraft ansehen, YAML und PDF herunterladen.
// Y.Doc: lmeta (Y.Map Kopf), litems (Y.Array von Y.Map: Abschnitt-Köpfe {_k:'abschnitt'} und Blöcke)
import * as Y from 'yjs'
import { esc } from '../core.js'
import { TYPES, GROUPS, META, NIVEAUS, fieldsOf, typeName, isTask, newBlock, newSectionId, newBlockId, check, tableText, parseTable, MAX_ITEMS } from '../../shared/lehrmodel.js'
import { unitHtml, attach } from './einheit-view.js'

export const VIEWS = [['edit', 'Bearbeiten'], ['learn', 'Lernende'], ['teach', 'Lehrkraft']]
export const defaultView = () => 'edit'

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
const MOD = mac ? '⌘' : 'Strg+'
const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
const isEmpty = v => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const metaY = conn.ydoc.getMap('lmeta')
  const itemsY = conn.ydoc.getArray('litems')
  const undo = new Y.UndoManager([metaY, itemsY], { captureTimeout: 600 })
  const base = cfg.embed ? (cfg.base || '') : ''
  const docUrl = `${base}/d/${encodeURIComponent(cfg.docId || '')}`

  work.classList.add('lu-work')
  work.innerHTML = `<nav class="lu-outline" id="luout" aria-label="Gliederung"></nav>
    <div class="lu-main"><div class="lu-edit" id="luedit"></div><article class="lu-doc" id="luview" hidden></article></div>
    <div class="dropdown-menu lu-pick" id="lupick" hidden role="dialog" aria-label="Block wählen"></div>`
  const outEl = work.querySelector('#luout')
  const editEl = work.querySelector('#luedit')
  const viewEl = work.querySelector('#luview')
  const pick = work.querySelector('#lupick')
  const druck = cfg.druck
  ctx.tools.innerHTML = `<button type="button" class="btn small primary" id="addsec">+ Abschnitt</button>
    <button type="button" class="btn small lu-warnbtn" id="warns" hidden></button>
    <button type="button" class="btn ghost small" id="undo" title="Rückgängig (${MOD}Z)" aria-label="Rückgängig" disabled>↶</button><button type="button" class="btn ghost small" id="redo" title="Wiederholen" aria-label="Wiederholen" disabled>↷</button>
    <a class="btn small" href="${docUrl}/export.yaml" target="_blank" rel="noopener" title="Im offenen Lehrwerk-Format (YAML) herunterladen">↓ yaml</a>
    <span class="lu-pdf">${druck
      ? `<a class="btn small" href="${docUrl}/export.pdf?download=1" target="_blank" rel="noopener" title="Arbeitsblatt für Lernende als PDF">↓ PDF</a><a class="btn small" href="${docUrl}/export.pdf?fassung=lehrkraft&download=1" target="_blank" rel="noopener" title="Fassung für Lehrkräfte mit Lösungen und Hinweisen">↓ PDF Lehrkraft</a>`
      : '<button type="button" class="btn small" disabled title="Der Druckdienst ist auf diesem Server noch nicht eingerichtet">↓ PDF</button>'}</span>`
  const $ = s => ctx.tools.querySelector(s)

  let mode = 'edit'
  const items = () => itemsY.toArray().map(m => m.toJSON())
  const meta = () => metaY.toJSON()
  const indexOf = iid => itemsY.toArray().findIndex(m => m.get('id') === iid)
  const itemMap = iid => itemsY.toArray().find(m => m.get('id') === iid)

  // ---------- Schreiben ----------
  function setTop (iid, key, value) {
    conn.ydoc.transact(() => {
      if (iid === 'kopf') { if (isEmpty(value)) metaY.delete(key); else metaY.set(key, value); return }
      const m = itemMap(iid); if (!m) return
      if (isEmpty(value) && key !== 'titel') m.delete(key); else m.set(key, value)
      // Herkunft: Ein Mensch hat einen KI-Block überarbeitet
      const h = m.get('herkunft')
      if (h && h.von === 'ki') m.set('herkunft', { ...h, von: 'ki+mensch' })
    })
  }
  const getTop = (iid, key) => (iid === 'kopf' ? metaY.get(key) : itemMap(iid)?.get(key))
  // Pfad "optionen.0.text" in einen Wert schreiben
  function setPath (iid, path, value) {
    const [top, ...rest] = path.split('.')
    if (!rest.length) return setTop(iid, top, value)
    const root = clone(getTop(iid, top)) ?? (/^\d+$/.test(rest[0]) ? [] : {})
    let o = root
    for (let i = 0; i < rest.length - 1; i++) { const k = rest[i]; if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(rest[i + 1]) ? [] : {}; o = o[k] }
    const last = rest.at(-1)
    if (isEmpty(value)) delete o[last]; else o[last] = value
    // Leere Objekte (z. B. Rückmeldung ohne Text) nicht stehen lassen
    const prune = v => (Array.isArray(v) ? v : v && typeof v === 'object' ? (Object.keys(v).length ? v : undefined) : v)
    setTop(iid, top, prune(root))
  }
  function insertAt (pos, obj) {
    if (itemsY.length >= MAX_ITEMS) return
    const m = new Y.Map()
    for (const [k, v] of Object.entries(obj)) if (v !== undefined) m.set(k, v)
    itemsY.insert(Math.max(0, Math.min(pos, itemsY.length)), [m])
  }
  function moveItem (from, to) {
    const obj = itemsY.get(from).toJSON()
    conn.ydoc.transact(() => { itemsY.delete(from, 1); insertAt(to, obj) })
  }
  const sectionEnd = i => { let j = i + 1; while (j < itemsY.length && itemsY.get(j).get('_k') !== 'abschnitt') j++; return j }

  // ---------- Formularfelder ----------
  const fid = (iid, path) => `lu-${iid}-${path}`.replace(/[^\w-]/g, '_')
  function fieldHtml (iid, fd, value, path) {
    const id = fid(iid, path)
    const attrs = `id="${id}" data-iid="${esc(iid)}" data-path="${esc(path)}" data-t="${fd.t}"`
    const lab = `<label class="lu-l" for="${id}">${esc(fd.l)}${fd.req ? ' <span class="lu-req" title="Pflichtfeld">*</span>' : ''}${fd.loes ? ' <span class="lu-chip sol" title="Nur in der Lehrkraftfassung zu sehen">Lösung</span>' : ''}</label>`
    switch (fd.t) {
      case 'str': return `<div class="lu-f">${lab}<input ${attrs} value="${esc(value ?? '')}" placeholder="${esc(fd.ph || '')}"></div>`
      case 'md': case 'code': return `<div class="lu-f wide">${lab}<textarea ${attrs} rows="${Math.min(12, Math.max(2, String(value || '').split('\n').length + 1))}" class="${fd.t === 'code' ? 'mono' : ''}" placeholder="${esc(fd.ph || (fd.t === 'md' ? 'Markdown: **fett**, *kursiv*, - Liste' : ''))}">${esc(value ?? '')}</textarea></div>`
      case 'int': case 'num': return `<div class="lu-f num">${lab}<input ${attrs} inputmode="decimal" value="${esc(value ?? '')}" placeholder="${esc(fd.ph || '')}"></div>`
      case 'bool': return `<div class="lu-f bool"><label class="lu-cb"><input type="checkbox" ${attrs}${(value ?? fd.def) ? ' checked' : ''}> ${esc(fd.l)}</label></div>`
      case 'enum': return `<div class="lu-f">${lab}<select ${attrs}>${fd.req ? '' : '<option value="">–</option>'}${Object.entries(fd.opts).map(([k, l]) => `<option value="${esc(k)}"${k === value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`
      case 'list': return `<div class="lu-f wide">${lab}<textarea ${attrs} rows="${Math.min(10, Math.max(2, (value || []).length + 1))}">${esc((value || []).join('\n'))}</textarea></div>`
      case 'table': return `<div class="lu-f wide">${lab}<textarea ${attrs} rows="5" class="mono" placeholder="Merkmal | A | B&#10;Größe | klein | groß">${esc(value ?? '')}</textarea></div>`
      case 'obj': {
        const v = value || {}
        return `<fieldset class="lu-obj"><legend>${esc(fd.l)}</legend><div class="lu-grid">${fd.sub.map(s => fieldHtml(iid, s, v[s.k], `${path}.${s.k}`)).join('')}</div></fieldset>`
      }
      case 'objs': {
        const rows = Array.isArray(value) ? value : []
        return `<fieldset class="lu-objs"><legend>${esc(fd.l)}${fd.req ? ' <span class="lu-req">*</span>' : ''}</legend>${rows.map((r, i) => `<div class="lu-row" data-row="${i}"><span class="lu-rown">${i + 1}</span><div class="lu-grid">${fd.sub.map(s => fieldHtml(iid, s, r?.[s.k], `${path}.${i}.${s.k}`)).join('')}</div><span class="lu-rowact"><button type="button" class="btn ghost small" data-act="row-up" data-iid="${esc(iid)}" data-path="${esc(path)}" data-i="${i}" aria-label="Zeile nach oben"${i ? '' : ' disabled'}>↑</button><button type="button" class="btn ghost small" data-act="row-del" data-iid="${esc(iid)}" data-path="${esc(path)}" data-i="${i}" aria-label="Zeile entfernen">✕</button></span></div>`).join('')}<button type="button" class="btn ghost small" data-act="row-add" data-iid="${esc(iid)}" data-path="${esc(path)}">+ ${esc(rowWord(fd))}</button></fieldset>`
      }
    }
    return ''
  }
  const rowWord = fd => ({ optionen: 'Antwort', aussagen: 'Aussage', schritte: 'Schritt', paare: 'Paar', kategorien: 'Kategorie', karten: 'Karte', zonen: 'Beschriftung', phasen: 'Phase', ereignisse: 'Ereignis', zuege: 'Beitrag', legende: 'Symbol', kriterien: 'Kriterium', lernziele: 'Lernziel', kapitel: 'Kapitel', autorinnen: 'Person' }[fd.k] || 'Zeile')

  // ---------- Zeichnen: Bearbeiten ----------
  function kopfHtml (m) {
    const main = ['fach', 'stufe', 'land', 'schulart', 'dauer_minuten']
    const f = k => META.find(x => x.k === k)
    return `<section class="lu-card-e lu-kopf" data-item="kopf" id="lu-i-kopf"><div class="lu-card-h"><strong>Kopf</strong><span class="lu-muted">Fach, Stufe, Lernziele</span></div>
      <div class="lu-grid five">${main.map(k => fieldHtml('kopf', f(k), m[k], k)).join('')}</div>
      ${fieldHtml('kopf', f('untertitel'), m.untertitel, 'untertitel')}
      ${fieldHtml('kopf', f('lernziele'), m.lernziele, 'lernziele')}
      <details class="lu-more"><summary>Weitere Angaben</summary>${['schlagworte', 'voraussetzungen', 'lehrplan', 'autorinnen', 'lizenz'].map(k => fieldHtml('kopf', f(k), m[k], k)).join('')}</details>
      <div class="lu-warn" data-warn="kopf"></div></section>`
  }
  function blockCard (b, ziele) {
    const fields = fieldsOf(b.typ)
    const iid = b.id
    const zchips = ziele.length ? `<span class="lu-ziele-e" role="group" aria-label="Lernziele dieses Blocks">${ziele.map((z, i) => { const zid = z.id || 'z' + (i + 1); return `<label class="lu-zchip${(b.ziele || []).includes(zid) ? ' on' : ''}" title="${esc(z.text || '')}"><input type="checkbox" data-act="ziel" data-iid="${esc(iid)}" value="${esc(zid)}"${(b.ziele || []).includes(zid) ? ' checked' : ''}>${esc(zid)}</label>` }).join('')}</span>` : ''
    const h = b.herkunft?.von
    const origin = h && h !== 'mensch' ? `<span class="lu-chip ki" title="${esc([b.herkunft.autor, b.herkunft.modell].filter(Boolean).join(' · '))}">${h === 'ki' ? 'KI-Entwurf' : 'KI, überarbeitet'}</span>` : ''
    let body
    if (!fields) body = `<div class="lu-f wide"><label class="lu-l" for="${fid(iid, '_raw')}">Inhalt (JSON; dieser Typ wird im Lernportal interaktiv)</label><textarea id="${fid(iid, '_raw')}" class="mono" rows="10" data-iid="${esc(iid)}" data-path="_raw" data-t="raw">${esc(JSON.stringify(Object.fromEntries(Object.entries(b).filter(([k]) => !['id', 'typ', 'ziele', 'niveau', 'fuer', 'herkunft'].includes(k))), null, 2))}</textarea></div>`
    else body = fields.map(fd => fd.t === 'table' ? fieldHtml(iid, fd, tableText(b), '_tabelle') : fieldHtml(iid, fd, b[fd.k], fd.k)).join('')
    return `<article class="lu-card-e${isTask(b.typ) ? ' task' : ''}${b.typ === 'lehrkraft-hinweis' || b.fuer === 'lehrkraft' ? ' lk' : ''}" data-item="${esc(iid)}" id="lu-i-${esc(iid)}">
      <div class="lu-card-h"><span class="lu-typ">${esc(typeName(b.typ))}</span>
        <select class="lu-niv" data-iid="${esc(iid)}" data-path="niveau" data-t="enum" aria-label="Niveau"><option value="">Niveau –</option>${Object.entries(NIVEAUS).map(([k, l]) => `<option value="${k}"${b.niveau === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
        ${b.typ !== 'lehrkraft-hinweis' ? `<label class="lu-cb small" title="Nur in der Fassung für Lehrkräfte zeigen"><input type="checkbox" data-act="fuer" data-iid="${esc(iid)}"${b.fuer === 'lehrkraft' ? ' checked' : ''}> nur Lehrkraft</label>` : ''}
        ${zchips}${origin}
        <span class="lu-acts"><button type="button" class="btn ghost small" data-act="up" data-iid="${esc(iid)}" aria-label="Nach oben" title="Nach oben">↑</button><button type="button" class="btn ghost small" data-act="down" data-iid="${esc(iid)}" aria-label="Nach unten" title="Nach unten">↓</button><button type="button" class="btn ghost small" data-act="dup" data-iid="${esc(iid)}" aria-label="Verdoppeln" title="Verdoppeln">⧉</button><button type="button" class="btn ghost small" data-act="del" data-iid="${esc(iid)}" aria-label="Block löschen" title="Löschen">✕</button></span></div>
      <div class="lu-body">${body}</div><div class="lu-warn" data-warn="${esc(iid)}"></div></article>`
  }
  const addRow = (i) => `<div class="lu-add"><button type="button" class="btn ghost small" data-act="add" data-at="${i}">+ Block</button></div>`

  function renderEdit () {
    // Fokus und Auswahl über das Neuzeichnen retten
    const a = document.activeElement
    const keep = a && editEl.contains(a) && a.dataset?.path ? { iid: a.dataset.iid, path: a.dataset.path, value: a.type === 'checkbox' ? null : a.value, s: a.selectionStart, e: a.selectionEnd } : null
    const scroll = editEl.closest('.lu-main')?.scrollTop
    const m = meta(); const its = items(); const ziele = (m.lernziele || []).filter(z => z && (z.text || z.id))
    let html = kopfHtml(m)
    let n = 0
    if (!its.length || its[0]._k !== 'abschnitt') html += addRow(0)
    its.forEach((it, i) => {
      if (it._k === 'abschnitt') {
        n++
        html += `<div class="lu-sec-e${it.zusatz ? ' zusatz' : ''}" data-item="${esc(it.id)}" id="lu-i-${esc(it.id)}"><span class="lu-num">${it.zusatz ? '+' : n}</span><input class="lu-sec-title" data-iid="${esc(it.id)}" data-path="titel" data-t="str" value="${esc(it.titel || '')}" placeholder="Abschnitt" aria-label="Titel des Abschnitts">
          <label class="lu-cb small" title="Freiwillige Zusatzübungen nach dem Kern der Einheit"><input type="checkbox" data-act="zusatz" data-iid="${esc(it.id)}"${it.zusatz ? ' checked' : ''}> Weiter üben</label>
          <span class="lu-acts"><button type="button" class="btn ghost small" data-act="sup" data-iid="${esc(it.id)}" aria-label="Abschnitt nach oben">↑</button><button type="button" class="btn ghost small" data-act="sdown" data-iid="${esc(it.id)}" aria-label="Abschnitt nach unten">↓</button><button type="button" class="btn ghost small" data-act="sdel" data-iid="${esc(it.id)}" aria-label="Abschnitt löschen">✕</button></span><div class="lu-warn" data-warn="${esc(it.id)}"></div></div>`
        if (sectionEnd(i) === i + 1) html += addRow(i + 1)
      } else {
        html += blockCard(it, ziele)
        html += addRow(i + 1)
      }
    })
    editEl.innerHTML = html
    if (keep) {
      const el = editEl.querySelector(`[data-iid="${CSS.escape(keep.iid)}"][data-path="${CSS.escape(keep.path)}"]`)
      if (el) { if (keep.value !== null && el.value !== keep.value) el.value = keep.value; el.focus({ preventScroll: true }); try { if (keep.s != null) el.setSelectionRange(keep.s, keep.e) } catch {} }
    }
    if (scroll != null) editEl.closest('.lu-main').scrollTop = scroll
    renderWarnings()
  }

  // ---------- Warnungen und Gliederung ----------
  let warns = []
  function renderWarnings () {
    warns = check(meta(), items())
    const by = {}
    for (const w of warns) (by[w.id] ||= []).push(w.text)
    for (const el of editEl.querySelectorAll('[data-warn]')) { const l = by[el.dataset.warn] || []; el.innerHTML = l.length ? `<ul>${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '' }
    const b = $('#warns'); b.hidden = !warns.length; b.textContent = `⚠ ${warns.length} ${warns.length === 1 ? 'Hinweis' : 'Hinweise'}`
    b.title = warns.slice(0, 8).map(w => w.text).join('\n')
  }
  function renderOutline () {
    const its = items(); let n = 0; let t = 0
    const rows = [`<a href="#lu-i-kopf" data-go="kopf" class="lu-o-k">Kopf</a>`]
    for (const it of its) {
      if (it._k === 'abschnitt') { rows.push(`<a href="#lu-i-${esc(it.id)}" data-go="${esc(it.id)}" class="lu-o-s">${it.zusatz ? '+' : ++n}. ${esc(it.titel || 'Abschnitt')}</a>`); continue }
      const task = isTask(it.typ)
      if (task) t++
      rows.push(`<a href="#lu-i-${esc(it.id)}" data-go="${esc(it.id)}" class="lu-o-b${task ? ' task' : ''}${it.typ === 'lehrkraft-hinweis' || it.fuer === 'lehrkraft' ? ' lk' : ''}">${task ? `Aufgabe ${t} · ` : ''}${esc(typeName(it.typ))}</a>`)
    }
    outEl.innerHTML = rows.join('')
  }
  outEl.addEventListener('click', e => {
    const a = e.target.closest('[data-go]'); if (!a) return
    e.preventDefault()
    const id = a.dataset.go
    const t = mode === 'edit' ? editEl.querySelector(`#lu-i-${CSS.escape(id)}`) : viewEl.querySelector(`[data-bid="${CSS.escape(id)}"], [data-sid="${CSS.escape(id)}"]`)
    t?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (mode === 'edit') t?.querySelector('input, textarea, select')?.focus({ preventScroll: true })
  })
  $('#warns').onclick = () => { const w = warns[0]; if (!w) return; const el = editEl.querySelector(`#lu-i-${CSS.escape(w.id)}`); if (mode !== 'edit') return; el?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }

  // ---------- Vorschau ----------
  function renderView () {
    viewEl.innerHTML = unitHtml(currentTitle(), meta(), items(), { lk: mode === 'teach' })
  }
  const currentTitle = () => { const t = work.closest('.app, body')?.querySelector('input.title, span.title'); return (t?.value ?? t?.textContent ?? '').trim() || cfg.title || 'Lerneinheit' }
  attach(viewEl, id => items().find(b => b.id === id))

  // ---------- Eingaben ----------
  function onInput (el) {
    const { iid, path, t } = el.dataset
    if (!iid || !path) return
    let v
    if (t === 'raw') {
      let obj
      try { obj = JSON.parse(el.value || '{}') } catch { el.classList.add('bad'); return }
      el.classList.remove('bad')
      const m = itemMap(iid); if (!m || !obj || typeof obj !== 'object') return
      conn.ydoc.transact(() => { for (const k of [...m.keys()]) if (!['id', 'typ', 'ziele', 'niveau', 'fuer', 'herkunft'].includes(k) && !(k in obj)) m.delete(k); for (const [k, x] of Object.entries(obj)) if (!['id', 'typ'].includes(k)) m.set(k, x) })
      return
    }
    if (t === 'table') { const tb = parseTable(el.value); conn.ydoc.transact(() => { setTop(iid, 'kopf', tb.kopf); setTop(iid, 'zeilen', tb.zeilen) }); return }
    if (t === 'bool') v = el.checked
    else if (t === 'int') { const n = parseInt(el.value, 10); v = Number.isFinite(n) ? Math.max(0, n) : undefined }
    else if (t === 'num') { const n = parseFloat(String(el.value).replace(',', '.')); v = Number.isFinite(n) ? n : undefined }
    else if (t === 'list') v = el.value.split('\n').map(s => s.replace(/\s+$/, '')).filter(s => s.trim())
    else if (t === 'enum') v = el.value || undefined
    else v = el.value
    setPath(iid, path, v)
  }
  editEl.addEventListener('input', e => { if (e.target.dataset?.path) onInput(e.target) })
  editEl.addEventListener('change', e => {
    const el = e.target
    if (el.dataset.act === 'ziel') { const cur = new Set(getTop(el.dataset.iid, 'ziele') || []); if (el.checked) cur.add(el.value); else cur.delete(el.value); setTop(el.dataset.iid, 'ziele', [...cur]); renderEdit(); return }
    if (el.dataset.act === 'fuer') { setTop(el.dataset.iid, 'fuer', el.checked ? 'lehrkraft' : undefined); renderEdit(); renderOutline(); return }
    if (el.dataset.act === 'zusatz') { setTop(el.dataset.iid, 'zusatz', el.checked ? true : undefined); renderEdit(); renderOutline(); return }
    if (el.type === 'checkbox' || el.tagName === 'SELECT') onInput(el)
  })
  // Lange Texte wachsen mit
  editEl.addEventListener('input', e => { const t = e.target; if (t.tagName === 'TEXTAREA') { t.style.height = 'auto'; t.style.height = Math.min(600, t.scrollHeight + 2) + 'px' } })

  editEl.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT') return
    const act = b.dataset.act; const iid = b.dataset.iid
    const i = iid ? indexOf(iid) : -1
    if (act === 'add') return openPicker(+b.dataset.at, b)
    if (act === 'row-add' || act === 'row-del' || act === 'row-up') {
      const [top, ...rest] = b.dataset.path.split('.')
      const root = clone(getTop(iid, top))
      let arr = root; for (const k of rest) arr = arr?.[k]
      const list = Array.isArray(arr) ? arr : []
      if (act === 'row-add') list.push(b.dataset.path.endsWith('optionen') ? { text: '' } : {})
      if (act === 'row-del') list.splice(+b.dataset.i, 1)
      if (act === 'row-up') { const k = +b.dataset.i; if (k > 0) [list[k - 1], list[k]] = [list[k], list[k - 1]] }
      if (rest.length) { let o = root; for (const k of rest.slice(0, -1)) o = o[k]; o[rest.at(-1)] = list; setTop(iid, top, root) } else setTop(iid, top, list)
      // Leere neue Zeile muss sichtbar bleiben, auch wenn sie noch leer ist
      if (act === 'row-add' && !rest.length && !list.length) setTop(iid, top, [{}])
      renderEdit()
      if (act === 'row-add') { const rows = editEl.querySelectorAll(`[data-path^="${CSS.escape(b.dataset.path)}.${list.length - 1}."]`); rows[0]?.focus() }
      return
    }
    if (i < 0) return
    if (act === 'up' && i > 0) { moveItem(i, i - 1); return render() }
    if (act === 'down' && i < itemsY.length - 1) { moveItem(i, i + 1); return render() }
    if (act === 'dup') { const o = itemsY.get(i).toJSON(); insertAt(i + 1, { ...o, id: newBlockId() }); return render() }
    if (act === 'del' || act === 'sdel') {
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = act === 'sdel' ? 'Mit Blöcken löschen?' : 'Löschen?'; b.classList.add('danger'); setTimeout(() => { if (b.isConnected) { b.dataset.armed = ''; b.textContent = '✕'; b.classList.remove('danger') } }, 3000); return }
      if (act === 'del') itemsY.delete(i, 1); else itemsY.delete(i, sectionEnd(i) - i)
      return render()
    }
    if (act === 'sup' || act === 'sdown') {
      const end = sectionEnd(i)
      const block = itemsY.toArray().slice(i, end).map(m => m.toJSON())
      let target
      if (act === 'sup') { let p = i - 1; while (p > 0 && itemsY.get(p).get('_k') !== 'abschnitt') p--; if (i === 0) return; target = Math.max(0, p) } else { if (end >= itemsY.length) return; target = sectionEnd(end) - block.length }
      conn.ydoc.transact(() => { itemsY.delete(i, block.length); block.forEach((o, k) => insertAt(target + k, o)) })
      return render()
    }
  })

  // ---------- Block wählen ----------
  let pickAt = 0
  pick.innerHTML = Object.entries(GROUPS).map(([g, gl]) => `<div class="lu-pg"><p class="lu-muted">${esc(gl)}</p>${Object.entries(TYPES).filter(([, d]) => d[1] === g).map(([k, d]) => `<button type="button" class="lu-pt" data-typ="${esc(k)}">${esc(d[0])}</button>`).join('')}</div>`).join('')
  function openPicker (at, anchor) {
    pickAt = at
    pick.hidden = false
    const r = anchor.getBoundingClientRect(); const w = work.getBoundingClientRect()
    pick.style.left = Math.max(8, Math.min(r.left - w.left, w.width - pick.offsetWidth - 8)) + 'px'
    pick.style.top = (r.bottom - w.top + work.scrollTop + 4) + 'px'
    pick.querySelector('.lu-pt')?.focus()
  }
  pick.addEventListener('click', e => {
    const b = e.target.closest('[data-typ]'); if (!b) return
    const nb = newBlock(b.dataset.typ)
    insertAt(pickAt, nb)
    pick.hidden = true
    render()
    editEl.querySelector(`#lu-i-${CSS.escape(nb.id)} .lu-body input, #lu-i-${CSS.escape(nb.id)} .lu-body textarea`)?.focus()
  })
  document.addEventListener('mousedown', e => { if (!pick.hidden && !pick.contains(e.target) && !e.target.closest('[data-act="add"]')) pick.hidden = true })
  work.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !pick.hidden) { pick.hidden = true; return }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); if (e.shiftKey) undo.redo(); else undo.undo() }
  })
  $('#addsec').onclick = () => {
    const id = newSectionId()
    insertAt(itemsY.length, { _k: 'abschnitt', id, titel: '' })
    if (mode !== 'edit') document.querySelector('[data-view="edit"]')?.click()
    render()
    editEl.querySelector(`#lu-i-${CSS.escape(id)} input`)?.focus()
  }

  // ---------- Rückgängig ----------
  const undoBtn = $('#undo'); const redoBtn = $('#redo')
  const syncUndo = () => { undoBtn.disabled = !undo.canUndo(); redoBtn.disabled = !undo.canRedo() }
  undo.on('stack-item-added', syncUndo); undo.on('stack-item-popped', syncUndo)
  undoBtn.onclick = () => undo.undo(); redoBtn.onclick = () => undo.redo()

  // ---------- Ansichten, Beobachten ----------
  function render () {
    renderOutline()
    if (mode === 'edit') renderEdit(); else renderView()
  }
  ctx.onView = v => {
    mode = ['learn', 'teach'].includes(v) ? v : 'edit'
    editEl.hidden = mode !== 'edit'; viewEl.hidden = mode === 'edit'
    work.dataset.lu = mode
    render()
  }
  let t = null
  const later = () => { clearTimeout(t); t = setTimeout(render, 250) }
  const onChange = (evs, tr) => {
    // Eigene Tipp-Eingaben stehen schon im Formular: nur Hinweise und Gliederung auffrischen
    if (tr.local && tr.origin !== undo && mode === 'edit') { renderOutline(); renderWarnings(); return }
    later()
  }
  metaY.observeDeep(onChange)
  itemsY.observeDeep(onChange)
  ctx.initView()
  render()
}
