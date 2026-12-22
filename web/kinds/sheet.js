// Tabelle: Raster mit Formeln, live geteilt. Zellen liegen in Y.Map 'cells' ("A1" -> Rohwert).
import { computeAll, display, isErr, colName, parseRef, ref, spills } from '../../shared/formula.js'
import { esc } from '../core.js'
import { icon } from '../../shared/icons.js'
import * as Y from 'yjs'
import { shiftCells, shiftRangeText, sortRange } from '../../shared/sheetops.js'
import { hiddenRows, distinctValues, isActive, cellText } from '../../shared/sheetfilter.js'
import { byColumn, ruleAt, optionOf, fit, cleanSelect, misfits, renameCells, shiftSelects, SELECT_COLORS } from '../../shared/sheetselect.js'
import { FORMAT_OPS, FORMAT_COLORS, MAX_FORMATS, cleanFormat, formatList, formatMap, formatText, areaText, parseArea, shiftFormats, nextOrder } from '../../shared/sheetformat.js'
import { parseRange, rangeText, guessRange, fields, chartData, chartSvg, pivotTable, pivotHtml, cleanView, CHART_TYPES, AGGREGATES, MAX_VIEWS, SCALES, scaleCells, scaleLegend } from '../../shared/analysis.js'

const CHART_NAMES = { bar: 'Balkendiagramm', stacked: 'Gestapelte Balken', line: 'Liniendiagramm', area: 'Flächendiagramm', pie: 'Tortendiagramm', doughnut: 'Ringdiagramm', scatter: 'Streudiagramm', kpi: 'Kennzahl' }
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
const MOD = mac ? '⌘' : 'Strg+'
const SHIFT = mac ? '⇧' : 'Umschalt+'
const mi = (act, label) => `<button type="button" class="btn ghost small" data-op="${act}">${label}</button>`
const ARROW = '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const STRUCT_MENU = mi('row-above', 'Zeile oberhalb einfügen') + mi('row-below', 'Zeile unterhalb einfügen') + mi('row-del', 'Zeile löschen') +
  '<hr>' + mi('col-left', 'Spalte links einfügen') + mi('col-right', 'Spalte rechts einfügen') + mi('col-del', 'Spalte löschen') +
  '<hr>' + mi('sort-asc', 'Sortieren A → Z (nach dieser Spalte)') + mi('sort-desc', 'Sortieren Z → A (nach dieser Spalte)') +
  '<hr>' + mi('select-col', 'Auswahl-Spalte …') + mi('format', 'Bedingte Formatierung …')

export function mount (ctx) {
  const { conn, work } = ctx
  const cells = conn.ydoc.getMap('cells')
  const views = conn.ydoc.getArray('views')
  const selects = conn.ydoc.getMap('selects') // Auswahl-Spalten (shared/sheetselect.js)
  const formats = conn.ydoc.getMap('formats') // bedingte Formatierung (shared/sheetformat.js)
  // Rückgängig nur für eigene Änderungen (Änderungen anderer Personen und Agenten bleiben stehen)
  const undo = new Y.UndoManager([cells, views, selects, formats], { captureTimeout: 500 })
  // Im Schatten-DOM (Buzz-Plugin) meldet document nur den Wirt: Fokus über die eigene Wurzel lesen
  const active = () => work.getRootNode().activeElement ?? document.activeElement
  work.classList.add('sheet-work')
  work.innerHTML = `<div class="formula-bar"><span class="cell-name" id="cellname">A1</span><span class="fx-z" aria-hidden="true">fx</span><input id="fx" placeholder="Wert oder =Formel, z. B. =SUMME(B2:B5) oder =SVERWEIS(…)" aria-label="Zellinhalt" spellcheck="false"></div>
    <div class="sheet-body"><div class="grid-wrap" id="gridwrap" tabindex="0"><table class="grid" id="grid"></table></div>
    <aside class="views" id="views" hidden aria-label="Auswertungen"><div id="fmtpanel" class="vpart"></div><div id="viewlist" class="vpart"></div></aside></div>`
  const grid = work.querySelector('#grid')
  const wrap = work.querySelector('#gridwrap')
  const fx = work.querySelector('#fx')
  const nameEl = work.querySelector('#cellname')
  const viewsEl = work.querySelector('#views')
  const listEl = work.querySelector('#viewlist')
  const fmtEl = work.querySelector('#fmtpanel')
  const T = s => (ctx.zeile ? ctx.app : ctx.tools).querySelector(s)
  if (ctx.zeile) {
    // Kopf der Web-Ansicht (design/redesign-v2, 111 und 112): Downloads stehen im „…“-Menü
    ctx.zeile.classList.add('unten', 'menues')
    const ein = (id, ic, titel, text) => `<button type="button" id="${id}">${icon(ic)}<span><b>${titel}</b><small>${text}</small></span></button>`
    ctx.tools.innerHTML = `<button type="button" class="ibtn" id="undo" title="Rückgängig (${MOD}Z)" aria-label="Rückgängig" disabled>${icon('undo')}</button><button type="button" class="ibtn" id="redo" title="Wiederholen (${MOD}${SHIFT}Z)" aria-label="Wiederholen" disabled>${icon('redo')}</button><span class="zsep"></span>
      <button type="button" class="btn ghost" id="filterbtn" aria-pressed="false" title="Spaltenfilter für die Tabelle um die markierte Zelle (nur in deiner Ansicht)">${icon('filter')}<span class="nur-breit">Filter</span></button>
      <details class="dropdown" id="structmenu"><summary class="btn ghost" title="Zeilen, Spalten, Sortieren">${icon('layout')}<span class="nur-breit">Zeilen und Spalten</span>${icon('chev', 16)}</summary><div class="dropdown-menu">${STRUCT_MENU}</div></details>
      <details class="dropdown" id="insmenu"><summary class="btn ghost" title="Einfügen">${icon('plus')}<span class="nur-breit">Einfügen</span>${icon('chev', 16)}</summary><div class="dropdown-menu mzeilen">${ein('addselect', 'select', 'Auswahl', 'Feste Werte für diese Spalte')}${ein('addchart', 'chart', 'Diagramm', 'Balken, Linien oder Kreis')}${ein('addpivot', 'pivot', 'Pivot-Tabelle', 'Werte zusammenfassen')}${ein('addscale', 'scale', 'Farbskala', 'Zahlen nach Größe einfärben')}${ein('addformat', 'bedingt', 'Bedingte Formatierung', 'Zellen je nach Wert einfärben')}</div></details>`
    const ins = T('#insmenu')
    ins.addEventListener('click', e => { if (e.target.closest('button')) ins.open = false })
  } else {
    const cfg = ctx.cfg || {}
    const base = cfg.embed ? (cfg.base || '') : ''
    const id = encodeURIComponent(cfg.docId || '')
    ctx.tools.innerHTML = `<a class="btn small" href="${base}/d/${id}/export.xlsx" target="_blank" rel="noopener" title="Als Excel-Datei herunterladen (mit Formeln)">↓ xlsx</a><a class="btn small" href="${base}/d/${id}/export.csv" target="_blank" rel="noopener" title="Berechnete Werte als CSV herunterladen">↓ csv</a><button type="button" class="btn ghost small" id="undo" title="Rückgängig (${MOD}Z)" aria-label="Rückgängig" disabled>↶</button><button type="button" class="btn ghost small" id="redo" title="Wiederholen (${MOD}${SHIFT}Z)" aria-label="Wiederholen" disabled>↷</button><button type="button" class="btn small" id="filterbtn" aria-pressed="false" title="Spaltenfilter für die Tabelle um die markierte Zelle (nur in deiner Ansicht)">Filter</button><details class="dropdown" id="structmenu"><summary class="btn small" title="Zeilen, Spalten, Sortieren">Zeilen &amp; Spalten ▾</summary><div class="dropdown-menu">${STRUCT_MENU}</div></details><button type="button" class="btn small" id="addselect" title="Feste Werte festlegen, aus denen man in dieser Spalte auswählt">+ Auswahl</button><button type="button" class="btn small" id="addchart" title="Diagramm aus dem markierten Bereich">+ Diagramm</button><button type="button" class="btn small" id="addpivot" title="Pivot-Tabelle aus dem markierten Bereich">+ Pivot</button><button type="button" class="btn small" id="addscale" title="Zahlen im markierten Bereich nach Wert einfärben">+ Farbskala</button><button type="button" class="btn small" id="addformat" title="Zellen oder Zeilen je nach Wert einfärben">Bedingte Formatierung</button>`
  }
  let sel = [0, 0]
  let anchor = null // Bereichsauswahl: Startzelle, sel ist das andere Ende
  const box = () => anchor ? { c1: Math.min(anchor[0], sel[0]), r1: Math.min(anchor[1], sel[1]), c2: Math.max(anchor[0], sel[0]), r2: Math.max(anchor[1], sel[1]) } : null
  const inBox = (b, c, r) => b && c >= b.c1 && c <= b.c2 && r >= b.r1 && r <= b.r2
  let editing = null // {input, key}
  let others = []
  // Spaltenfilter (#5): gilt nur in dieser Ansicht, gemerkt pro Dokument im Browser
  const fkey = 'hub-filter-' + ((ctx.cfg || {}).docId || '')
  let filter = null
  try { filter = JSON.parse(localStorage.getItem(fkey) || 'null') } catch {}
  let hidden = new Set()
  const saveFilter = () => { try { filter ? localStorage.setItem(fkey, JSON.stringify(filter)) : localStorage.removeItem(fkey) } catch {} }

  let rules = new Map() // Spalte -> Auswahl-Regel
  let lastVals = {}
  // Bedingte Formatierung: Zelle -> Regel. Neu rechnen nur, wenn sich Zellen, Regeln oder der Entwurf ändern
  let cfMap = null
  const cfRules = () => { const l = formatList(formats.toJSON()); const d = ff?.draft; if (!d) return l; return l.some(r => r.id === d.id) ? l.map(r => r.id === d.id ? d : r) : [...l, d] }
  let ff = null // offene Regel im Bereich „Bedingte Formatierung“
  let fmtOpen = false
  let spillOf = new Map() // übergelaufene Zelle -> Ankerzelle
  const size = () => {
    let mc = 7; let mr = 30
    for (const k of [...cells.keys(), ...Object.keys(lastVals)]) { const r = parseRef(k); if (r) { mc = Math.max(mc, r[0] + 3); mr = Math.max(mr, r[1] + 10) } }
    return [Math.min(mc, 52), Math.min(mr, 2000)]
  }

  function render () {
    const raw = cells.toJSON()
    const vals = computeAll(raw)
    lastVals = vals
    rules = byColumn(selects.toJSON())
    const spilledFrom = new Map()
    for (const [anchor, rng] of Object.entries(spills(vals))) { const [a, z] = rng.split(':').map(parseRef); for (let rr = a[1]; rr <= z[1]; rr++) for (let cc = a[0]; cc <= z[0]; cc++) if (rr !== a[1] || cc !== a[0]) spilledFrom.set(ref(cc, rr), anchor) }
    spillOf = spilledFrom
    hidden = hiddenRows(vals, filter)
    // Farbskalen (#3): spätere Skala gewinnt bei Überschneidung
    const tint = new Map()
    for (const v of views.toArray()) if (v.kind === 'scale') for (const [k, c] of scaleCells(vals, v)) tint.set(k, c.bg)
    cfMap ??= formatMap(vals, cfRules())
    const [nc, nr] = size()
    const b = box()
    const focusMap = new Map()
    for (const p of others) for (const c of p.focus?.cells || []) focusMap.set(c, p)
    let html = '<thead><tr><th class="corner"></th>'
    for (let c = 0; c < nc; c++) html += rules.has(c) ? `<th class="has-select${c === sel[0] ? ' an' : ''}" title="Auswahl-Spalte: ${esc(rules.get(c).options.map(o => o.text).join(', '))}">${colName(c)}<span aria-hidden="true"> ▾</span></th>` : `<th${c === sel[0] ? ' class="an"' : ''}>${colName(c)}</th>`
    html += '</tr></thead><tbody>'
    for (let r = 0; r < nr; r++) {
      if (hidden.has(r)) continue
      html += `<tr${filter && r === filter.hr ? ' class="filter-head"' : ''}><th class="${filter && hidden.has(r + 1) ? 'gap-below' : ''}${r === sel[1] ? ' an' : ''}">${r + 1}</th>`
      for (let c = 0; c < nc; c++) {
        const k = ref(c, r)
        const v = vals[k]
        const p = focusMap.get(k)
        const cf = cfMap.get(k)
        const cls = [cf ? 'cf' : '', cf?.bold ? 'cf-b' : '', typeof v === 'number' ? 'num' : '', isErr(v) ? 'err' : '', sel[0] === c && sel[1] === r ? 'sel' : '', inBox(b, c, r) ? 'inrange' : '', p ? 'peer' : '', String(raw[k] ?? '').startsWith('=') ? 'fx' : '', spilledFrom.has(k) ? 'spill' : ''].filter(Boolean).join(' ')
        const fb = filter && r === filter.hr && c >= filter.c1 && c <= filter.c2 ? `<button type="button" class="fbtn${isActive({ cols: { [c]: filter.cols[c] } }) ? ' on' : ''}" data-fc="${c}" aria-label="Filter für Spalte ${colName(c)}" title="Filtern und sortieren">${ARROW}</button>` : ''
        const rule = ruleAt(rules, c, r)
        const shown = v === undefined ? '' : display(v)
        const opt = rule && shown !== '' && !isErr(v) ? optionOf(rule, shown) || optionOf(rule, raw[k]) : null
        const bad = rule && !opt && fit(rule, raw[k]).error
        const body = opt ? `<span class="db-chip" data-c="${Number(opt.c) || 0}">${esc(shown)}</span>` : esc(shown)
        const sb = rule && !fb ? `<button type="button" class="sbtn" tabindex="-1" data-sk="${k}" aria-label="Wert für ${k} auswählen" title="Auswählen (Leertaste)">${ARROW}</button>` : ''
        const st = [p ? `--c:${esc(p.color)}` : '', tint.has(k) ? `--tint:${tint.get(k)}` : ''].filter(Boolean).join(';')
        html += `<td data-k="${k}"${cf ? ` data-cf="${Number(cf.c) || 0}"` : ''} class="${cls}${fb ? ' has-f' : ''}${tint.has(k) ? ' tinted' : ''}${sb ? ' has-s' : ''}${bad ? ' misfit' : ''}"${bad ? ' title="Dieser Wert steht nicht in der Auswahl."' : ''}${st ? ` style="${st}"` : ''}${p ? ` data-who="${esc(p.name)}"` : ''}>${p ? `<span class="pz">${body}</span>` : body}${fb}${sb}</td>`
      }
      html += '</tr>'
    }
    // WebKit verliert beim Austauschen des Rasters teils die Scrollposition
    const { scrollLeft, scrollTop } = wrap
    grid.innerHTML = html + '</tbody>'
    if (wrap.scrollLeft !== scrollLeft) wrap.scrollLeft = scrollLeft
    if (wrap.scrollTop !== scrollTop) wrap.scrollTop = scrollTop
    if (editing) placeEditor()
    syncBar()
  }

  function syncBar () {
    const k = ref(sel[0], sel[1])
    const b = box()
    nameEl.textContent = b && (b.c1 !== b.c2 || b.r1 !== b.r2) ? rangeText(b) : k
    if (active() !== fx) fx.value = cells.get(k) ?? ''
    const from = spillOf.get(k)
    fx.placeholder = from && !cells.get(k) ? `Übergelaufen aus ${from}: ${cells.get(from) || ''}` : 'Wert oder =Formel, z. B. =SUMME(B2:B5) oder =SVERWEIS(…)'
  }
  function select (c, r, scroll = true, extend = false) {
    if (extend) { if (!anchor) anchor = [...sel] } else anchor = null
    sel = [Math.max(0, c), Math.max(0, r)]
    conn.awareness.setLocalStateField('focus', { cells: [ref(sel[0], sel[1])] })
    ctx.setQuote(ref(sel[0], sel[1]))
    render()
    if (scroll) grid.querySelector('td.sel')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function commit (key, value) {
    if (value === (cells.get(key) ?? '')) return
    if (value === '') cells.delete(key); else cells.set(key, value)
  }
  // Eingabe von Hand: in Auswahl-Spalten nur Werte aus der Liste. false = abgelehnt (mit Hinweis an der Zelle)
  function enter (key, value) {
    const p = parseRef(key); const rule = ruleAt(rules, p[0], p[1])
    if (rule && value !== (cells.get(key) ?? '')) {
      const f = fit(rule, value)
      if (f.error) { note(f.error); return false }
      value = f.value
    }
    commit(key, value)
    return true
  }
  function placeEditor () {
    const td = grid.querySelector(`td[data-k="${editing.key}"]`)
    if (!td) return
    td.textContent = ''
    td.append(editing.input)
    editing.input.focus()
  }
  function startEdit (initial) {
    const key = ref(sel[0], sel[1])
    if (ruleAt(rules, sel[0], sel[1]) && !String(initial ?? cells.get(key) ?? '').startsWith('=')) return openPick(initial)
    const input = document.createElement('input')
    input.className = 'cell-input'
    input.value = initial ?? cells.get(key) ?? ''
    input.spellcheck = false
    editing = { input, key }
    input.onkeydown = e => {
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); finish(true); select(sel[0] + (e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0), sel[1] + (e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0)); wrap.focus() }
      if (e.key === 'Escape') { finish(false); wrap.focus() }
      e.stopPropagation()
    }
    input.oninput = () => { fx.value = input.value }
    input.onblur = () => { if (editing?.input === input) finish(true) }
    placeEditor()
  }
  function finish (save) {
    if (!editing) return
    const { input, key } = editing
    editing = null
    if (save) enter(key, input.value.trim())
    render()
  }

  grid.addEventListener('mousedown', e => {
    const td = e.target.closest('td[data-k]')
    if (!td || e.target.classList.contains('cell-input')) return
    e.preventDefault() // Ziel wird gleich neu gezeichnet; Fokus selbst setzen
    const [c, r] = parseRef(td.dataset.k)
    if (editing) finish(true)
    select(c, r, false, e.shiftKey)
    wrap.focus()
  })
  grid.addEventListener('mouseover', e => {
    if (!(e.buttons & 1) || editing) return
    const td = e.target.closest('td[data-k]'); if (!td) return
    const [c, r] = parseRef(td.dataset.k)
    if (c !== sel[0] || r !== sel[1]) select(c, r, false, true)
  })
  grid.addEventListener('dblclick', e => { if (e.target.closest('td[data-k]')) startEdit() })
  wrap.addEventListener('keydown', e => {
    if (editing) return
    const mv = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], Tab: [e.shiftKey ? -1 : 1, 0], Enter: [0, 1] }[e.key]
    if ((e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) && ruleAt(rules, sel[0], sel[1])) { e.preventDefault(); openPick(); return }
    if (e.key === 'F2') { e.preventDefault(); startEdit(); return }
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) {
      e.preventDefault(); if (e.key.toLowerCase() === 'y' || e.shiftKey) undo.redo(); else undo.undo(); return
    }
    if (mv) { e.preventDefault(); let r = sel[1] + mv[1]; while (mv[1] && hidden.has(r)) r += mv[1]; if (r < 0) r = sel[1]; select(sel[0] + mv[0], r, true, e.shiftKey && e.key.startsWith('Arrow')); return }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault()
      const b = box() || { c1: sel[0], r1: sel[1], c2: sel[0], r2: sel[1] }
      conn.ydoc.transact(() => { for (let r = b.r1; r <= b.r2; r++) if (!hidden.has(r)) for (let c = b.c1; c <= b.c2; c++) commit(ref(c, r), '') })
      return
    }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); startEdit(e.key) }
  })
  fx.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); if (!enter(ref(sel[0], sel[1]), fx.value.trim())) return; fx.blur(); select(sel[0], sel[1] + 1); wrap.focus() }
    if (e.key === 'Escape') { fx.value = cells.get(ref(sel[0], sel[1])) ?? ''; wrap.focus() }
  })
  fx.addEventListener('blur', () => { const k = ref(sel[0], sel[1]); if (fx.value.trim() !== (cells.get(k) ?? '') && !enter(k, fx.value.trim())) fx.value = cells.get(k) ?? '' })

  // Einfügen aus Tabellenkalkulationen (Tab-getrennt)
  wrap.addEventListener('paste', e => {
    const t = e.clipboardData?.getData('text/plain')
    if (!t || editing) return
    e.preventDefault()
    let off = 0 // eingefügte Werte, die nicht zur Auswahl passen: stehen lassen und markieren, nichts verlieren
    const put = (c, r, v) => { const rule = ruleAt(rules, c, r); const f = rule ? fit(rule, v) : { value: v }; if (f.error) off++; commit(ref(c, r), f.value ?? v) }
    conn.ydoc.transact(() => t.replace(/\r/g, '').split('\n').filter((l, i, a) => l || i < a.length - 1).forEach((line, dr) =>
      line.split('\t').forEach((v, dc) => put(sel[0] + dc, sel[1] + dr, v.trim()))))
    if (off) note(off === 1 ? 'Ein eingefügter Wert steht nicht in der Auswahl und ist markiert.' : `${off} eingefügte Werte stehen nicht in der Auswahl und sind markiert.`)
  })
  wrap.addEventListener('copy', e => {
    if (editing) return
    e.preventDefault()
    const b = box() || { c1: sel[0], r1: sel[1], c2: sel[0], r2: sel[1] }
    const rows = []
    for (let r = b.r1; r <= b.r2; r++) { if (hidden.has(r)) continue; const row = []; for (let c = b.c1; c <= b.c2; c++) row.push(cells.get(ref(c, r)) ?? ''); rows.push(row.join('\t')) }
    e.clipboardData.setData('text/plain', rows.join('\n'))
  })

  // ---------- Rückgängig, Zeilen/Spalten, Sortieren ----------
  const undoBtn = T('#undo')
  const redoBtn = T('#redo')
  const syncUndo = () => { undoBtn.disabled = !undo.canUndo(); redoBtn.disabled = !undo.canRedo() }
  undo.on('stack-item-added', syncUndo); undo.on('stack-item-popped', syncUndo); undo.on('stack-cleared', syncUndo)
  undoBtn.onclick = () => { undo.undo(); wrap.focus() }
  redoBtn.onclick = () => { undo.redo(); wrap.focus() }
  const apply = d => conn.ydoc.transact(() => { for (const k of d.del) cells.delete(k); for (const [k, v] of Object.entries(d.set)) cells.set(k, v) })
  function shift (axis, at, n) {
    undo.stopCapturing()
    const d = shiftCells(cells.toJSON(), axis, at, n)
    conn.ydoc.transact(() => {
      apply(d)
      for (const [map, move] of [[selects, shiftSelects], [formats, shiftFormats]]) {
        const s = move(map.toJSON(), axis, at, n)
        for (const k of s.del) map.delete(k)
        for (const [k, v] of Object.entries(s.set)) map.set(k, v)
      }
      // Diagramme und Pivots rücken mit; ist ihr Bereich ganz gelöscht, bleiben sie unverändert stehen
      views.toArray().forEach((v, i) => {
        const r = shiftRangeText(v.range, axis, at, n)
        if (r && r !== v.range) { views.delete(i, 1); views.insert(i, [{ ...v, range: r }]) }
      })
    })
    undo.stopCapturing()
  }
  function structOp (op) {
    const b = box() || { c1: sel[0], r1: sel[1], c2: sel[0], r2: sel[1] }
    const nr = b.r2 - b.r1 + 1; const nc = b.c2 - b.c1 + 1
    if (op === 'select-col') return openSelectForm(b.c1, b.r1)
    if (op === 'format') return openFormats()
    if (op === 'row-above') shift('row', b.r1, nr)
    else if (op === 'row-below') shift('row', b.r2 + 1, nr)
    else if (op === 'row-del') { shift('row', b.r1, -nr); anchor = null; select(sel[0], b.r1) }
    else if (op === 'col-left') shift('col', b.c1, nc)
    else if (op === 'col-right') shift('col', b.c2 + 1, nc)
    else if (op === 'col-del') { shift('col', b.c1, -nc); anchor = null; select(b.c1, sel[1]) }
    else if (op === 'sort-asc' || op === 'sort-desc') {
      const raw = cells.toJSON()
      const vals = computeAll(raw)
      const multi = b.c1 !== b.c2 || b.r1 !== b.r2
      const range = multi ? b : guessRange(raw, sel[0], sel[1])
      if (!range) return
      // Selbst gefundener Bereich: erste Zeile ist Kopfzeile, wenn sie nur Text enthält
      let header = false
      if (!multi) { header = true; for (let c = range.c1; c <= range.c2; c++) { const v = vals[ref(c, range.r1)]; if (typeof v !== 'string' || v === '') header = false } }
      undo.stopCapturing()
      apply(sortRange(raw, vals, range, sel[0], { desc: op === 'sort-desc', header }))
      undo.stopCapturing()
    }
    wrap.focus()
  }
  const structMenu = T('#structmenu')
  structMenu.addEventListener('click', e => { const b = e.target.closest('[data-op]'); if (!b) return; structMenu.open = false; structOp(b.dataset.op) })
  // Rechtsklick auf Zelle oder Kopf: dasselbe Menü an der Maus
  const ctxMenu = document.createElement('div')
  ctxMenu.className = 'dropdown-menu ctx-menu'
  ctxMenu.setAttribute('role', 'menu')
  ctxMenu.hidden = true
  ctxMenu.innerHTML = STRUCT_MENU
  work.append(ctxMenu)
  const closeCtx = () => { ctxMenu.hidden = true }
  grid.addEventListener('contextmenu', e => {
    const td = e.target.closest('td[data-k]'); const th = e.target.closest('th')
    if (!td && !th) return
    e.preventDefault()
    if (editing) finish(true)
    if (td) { const [c, r] = parseRef(td.dataset.k); if (!inBox(box(), c, r)) select(c, r, false) }
    else if (th && th.parentElement.parentElement.tagName === 'TBODY') { const r = Number(th.textContent) - 1; if (r >= 0 && !(box() && r >= box().r1 && r <= box().r2)) select(0, r, false) }
    else if (th) { const c = [...th.parentElement.children].indexOf(th) - 1; if (c >= 0) select(c, 0, false) }
    const host = work.getBoundingClientRect()
    ctxMenu.hidden = false
    const w = ctxMenu.offsetWidth; const hgt = ctxMenu.offsetHeight
    ctxMenu.style.left = Math.min(e.clientX - host.left, host.width - w - 8) + 'px'
    ctxMenu.style.top = Math.min(e.clientY - host.top, host.height - hgt - 8) + 'px'
    ctxMenu.querySelector('button')?.focus()
  })
  ctxMenu.addEventListener('click', e => { const b = e.target.closest('[data-op]'); if (!b) return; closeCtx(); structOp(b.dataset.op) })
  ctxMenu.addEventListener('keydown', e => {
    const items = [...ctxMenu.querySelectorAll('button')]; const i = items.indexOf(active())
    if (e.key === 'Escape') { closeCtx(); wrap.focus() }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus() }
  })
  document.addEventListener('mousedown', e => { if (!ctxMenu.hidden && !ctxMenu.contains(e.composedPath?.()[0] ?? e.target)) closeCtx() })
  // Klick auf Spalten-/Zeilenkopf markiert die ganze Spalte/Zeile (für Löschen/Einfügen mehrerer)
  grid.addEventListener('mousedown', e => {
    const th = e.target.closest('th'); if (!th || th.classList.contains('corner') || e.button !== 0) return
    const [nc, nr] = size()
    if (th.parentElement.parentElement.tagName === 'TBODY') { const r = Number(th.textContent) - 1; if (!e.shiftKey) { anchor = null; sel = [0, r] } select(nc - 1, r, false, true); if (!e.shiftKey) anchor = [0, r] }
    else { const c = [...th.parentElement.children].indexOf(th) - 1; if (!e.shiftKey) { anchor = null; sel = [c, 0] } select(c, nr - 1, false, true); if (!e.shiftKey) anchor = [c, 0] }
    e.preventDefault(); wrap.focus()
  })

  // ---------- Spaltenfilter (#5) ----------
  const filterBtn = T('#filterbtn')
  const fpop = document.createElement('div')
  fpop.className = 'dropdown-menu filter-pop'
  fpop.setAttribute('role', 'dialog')
  fpop.hidden = true
  work.append(fpop)
  let fcol = null
  const filterText = t => { (filterBtn.querySelector('span') || filterBtn).textContent = t; filterBtn.setAttribute('aria-label', t) }
  const syncFilterBtn = () => {
    const on = !!filter
    filterBtn.setAttribute('aria-pressed', String(on))
    filterBtn.classList.toggle('on', on)
    filterText(on ? (isActive(filter) ? `Filter ● ${hidden.size} ausgeblendet` : 'Filter ●') : 'Filter')
  }
  const closePop = () => { fpop.hidden = true; fcol = null }
  function toggleFilter () {
    closePop()
    if (filter) { filter = null; saveFilter(); render(); syncFilterBtn(); wrap.focus(); return }
    const raw = cells.toJSON()
    const b = box()
    const range = b && (b.c1 !== b.c2 || b.r1 !== b.r2) ? b : guessRange(raw, sel[0], sel[1])
    if (!range) { filterText('Erst eine Zelle der Tabelle markieren'); setTimeout(syncFilterBtn, 2000); return }
    filter = { hr: range.r1, c1: range.c1, c2: range.c2, cols: {} }
    saveFilter(); render(); syncFilterBtn(); wrap.focus()
  }
  filterBtn.onclick = toggleFilter
  function openPop (c, at) {
    fcol = c
    const col = filter.cols[c] || {}
    const off = new Set(col.off || [])
    const list = distinctValues(lastVals, filter, c)
    const head = cellText(lastVals, c, filter.hr)
    fpop.innerHTML = `<b class="small">Spalte ${colName(c)}${head ? ': ' + esc(head) : ''}</b>
      <div class="row fsort">${mi('fsort-asc', 'A → Z')}${mi('fsort-desc', 'Z → A')}</div>
      <input type="search" class="fq" placeholder="Enthält …" aria-label="Enthält" value="${esc(col.q || '')}">
      <div class="fvals"><label class="check small"><input type="checkbox" data-all ${off.size ? '' : 'checked'}> (Alle)</label>${list.map(({ value, count }) => `<label class="check small"><input type="checkbox" data-v="${esc(value)}" ${off.has(value) ? '' : 'checked'}> <span>${value === '' ? '<i>(leer)</i>' : esc(value)}</span><span class="muted">${count}</span></label>`).join('')}</div>
      <div class="row"><button type="button" class="btn ghost small" data-op="freset">Zurücksetzen</button><span class="spacer"></span><button type="button" class="btn small" data-op="fclose">Fertig</button></div>`
    const host = work.getBoundingClientRect()
    fpop.hidden = false
    const w = fpop.offsetWidth
    fpop.style.left = Math.max(8, Math.min(at.left - host.left, host.width - w - 8)) + 'px'
    fpop.style.top = (at.bottom - host.top + 4) + 'px'
    fpop.querySelector('.fq').focus()
  }
  const setCol = (c, next) => {
    const cur = { ...(filter.cols[c] || {}), ...next }
    if (!(cur.off && cur.off.length) && !String(cur.q || '').trim()) delete filter.cols[c]; else filter.cols[c] = cur
    saveFilter(); render(); syncFilterBtn()
  }
  grid.addEventListener('mousedown', e => {
    const b = e.target.closest('.fbtn'); if (!b) return
    e.preventDefault(); e.stopImmediatePropagation()
    const c = Number(b.dataset.fc)
    if (fcol === c && !fpop.hidden) return closePop()
    openPop(c, b.getBoundingClientRect())
  }, true)
  fpop.addEventListener('input', e => {
    if (fcol === null) return
    if (e.target.classList.contains('fq')) return setCol(fcol, { q: e.target.value })
    const boxes = [...fpop.querySelectorAll('input[data-v]')]
    if (e.target.matches('[data-all]')) boxes.forEach(x => { x.checked = e.target.checked })
    else fpop.querySelector('[data-all]').checked = boxes.every(x => x.checked)
    setCol(fcol, { off: boxes.filter(x => !x.checked).map(x => x.dataset.v) })
  })
  fpop.addEventListener('click', e => {
    const b = e.target.closest('[data-op]'); if (!b || fcol === null) return
    const op = b.dataset.op
    if (op === 'fclose') { closePop(); wrap.focus() }
    else if (op === 'freset') { setCol(fcol, { off: [], q: '' }); openPop(fcol, fpop.getBoundingClientRect()) }
    else if (op === 'fsort-asc' || op === 'fsort-desc') { const c = fcol; closePop(); anchor = null; sel = [c, filter.hr]; structOp(op === 'fsort-asc' ? 'sort-asc' : 'sort-desc') }
  })
  fpop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closePop(); wrap.focus() } })
  document.addEventListener('mousedown', e => { const t = e.composedPath?.()[0] ?? e.target; if (!fpop.hidden && !fpop.contains(t) && !t.closest?.('.fbtn')) closePop() })
  syncFilterBtn()

  // ---------- Auswahl-Spalten ----------
  const pop = (cls, role) => { const d = document.createElement('div'); d.className = 'dropdown-menu ' + cls; d.setAttribute('role', role); d.hidden = true; work.append(d); return d }
  const cellBox = (c, r) => (grid.querySelector(`td[data-k="${ref(c, r)}"]`) || wrap).getBoundingClientRect()
  // Unter der Zelle, oder darüber, wenn unten kein Platz ist; nie über den Rand hinaus
  function place (el, at) {
    const host = work.getBoundingClientRect()
    el.style.left = Math.max(8, Math.min(at.left - host.left, host.width - el.offsetWidth - 8)) + 'px'
    const below = at.bottom - host.top + 4
    const above = at.top - host.top - el.offsetHeight - 4
    el.style.top = Math.max(8, below + el.offsetHeight <= host.height - 8 ? below : above >= 8 ? above : host.height - el.offsetHeight - 8) + 'px'
  }
  const noteEl = document.createElement('div')
  noteEl.className = 'sheet-note'; noteEl.setAttribute('role', 'alert'); noteEl.hidden = true
  work.append(noteEl)
  let noteTimer
  function note (text) {
    noteEl.textContent = text; noteEl.hidden = false
    place(noteEl, cellBox(sel[0], sel[1]))
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { noteEl.hidden = true }, 5000)
  }

  // Auswahlliste an der Zelle: tippen filtert, Pfeile und Eingabe wählen
  const pick = pop('select-pick', 'group')
  pick.setAttribute('aria-label', 'Wert auswählen')
  let picking = null // { c, r, list, i }
  const closePick = () => { pick.hidden = true; picking = null }
  function openPick (initial = '') {
    const [c, r] = sel
    const rule = ruleAt(rules, c, r); if (!rule) return
    closeForm()
    const cur = cells.get(ref(c, r)) ?? ''
    picking = { c, r, list: [], i: 0 }
    pick.innerHTML = `<input type="text" class="pq" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="picklist" aria-label="Wert für ${ref(c, r)} suchen" placeholder="Suchen …" autocomplete="off" spellcheck="false" value="${esc(initial)}">
      <div class="plist" role="listbox" id="picklist" aria-label="Werte"></div>
      <div class="row">${cur === '' ? '' : mi('pclear', 'Leeren')}<span class="spacer"></span>${mi('pedit', 'Liste bearbeiten …')}</div>`
    drawPick()
    const i = picking.list.findIndex(o => o === optionOf(rule, cur)); if (i >= 0 && !initial) { picking.i = i; drawPick(false) }
    pick.hidden = false
    place(pick, cellBox(c, r))
    const q = pick.querySelector('.pq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length)
    pick.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }
  function drawPick (refilter = true) {
    const rule = ruleAt(rules, picking.c, picking.r); if (!rule) return closePick()
    if (refilter) {
      const q = pick.querySelector('.pq').value.trim().toLocaleLowerCase('de')
      const hits = rule.options.filter(o => o.text.toLocaleLowerCase('de').includes(q))
      picking.list = [...hits.filter(o => o.text.toLocaleLowerCase('de').startsWith(q)), ...hits.filter(o => !o.text.toLocaleLowerCase('de').startsWith(q))]
      picking.i = 0
    }
    pick.querySelector('.plist').innerHTML = picking.list.map((o, i) => `<div role="option" id="pick-${i}" data-i="${i}" aria-selected="${i === picking.i}"><span class="db-chip" data-c="${Number(o.c) || 0}">${esc(o.text)}</span></div>`).join('') || '<div role="option" aria-disabled="true" aria-selected="false" class="muted small">Kein passender Wert</div>'
    pick.querySelector('.pq').setAttribute('aria-activedescendant', picking.list.length ? 'pick-' + picking.i : '')
  }
  function takePick (dc = 0, dr = 0) {
    const o = picking?.list[picking.i]; if (!o) return
    const { c, r } = picking
    closePick(); undo.stopCapturing(); commit(ref(c, r), o.text); undo.stopCapturing()
    select(c + dc, r + dr); wrap.focus()
  }
  pick.addEventListener('input', () => { if (picking) drawPick() })
  pick.addEventListener('keydown', e => {
    e.stopPropagation()
    if (!picking) return
    if (e.key === 'Escape') { e.preventDefault(); closePick(); wrap.focus(); return }
    if (!e.target.classList.contains('pq')) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const n = picking.list.length; if (!n) return
      picking.i = (picking.i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; drawPick(false)
      pick.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
    }
    if (e.key === 'Enter') { e.preventDefault(); takePick(0, 1) }
  })
  pick.addEventListener('mousedown', e => { const o = e.target.closest('[data-i]'); if (o) e.preventDefault() })
  pick.addEventListener('click', e => {
    if (!picking) return
    const o = e.target.closest('[data-i]'); if (o) { picking.i = Number(o.dataset.i); return takePick() }
    const op = e.target.closest('[data-op]')?.dataset.op; const { c, r } = picking
    if (op === 'pclear') { closePick(); commit(ref(c, r), ''); wrap.focus() }
    if (op === 'pedit') { closePick(); openSelectForm(c, r) }
  })
  grid.addEventListener('mousedown', e => {
    const b = e.target.closest('.sbtn'); if (!b || e.button !== 0) return
    e.preventDefault(); e.stopImmediatePropagation()
    const [c, r] = parseRef(b.dataset.sk)
    if (picking && picking.c === c && picking.r === r) { closePick(); wrap.focus(); return }
    if (editing) finish(true)
    select(c, r, false); openPick()
  }, true)

  // Werte einer Spalte festlegen
  const sform = pop('select-form', 'dialog')
  let sf = null // { rule?, col, from, options: [{ text, c, was }], error }
  function closeForm () { sform.hidden = true; sf = null }
  function openSelectForm (c, r) {
    closePick(); closePop()
    const rule = rules.get(c)
    if (rule) sf = { rule, col: c, from: rule.from, options: rule.options.map(o => ({ ...o, was: o.text })) }
    else {
      const raw = cells.toJSON()
      const g = guessRange(raw, c, r)
      const from = g ? g.r1 + 1 : 1
      // Was schon in der Spalte steht, ist der beste Vorschlag
      const seen = new Map()
      for (const [k, v] of Object.entries(lastVals)) { const p = parseRef(k); if (p && p[0] === c && p[1] >= from && !isErr(v)) { const t = display(v).trim(); if (t && !seen.has(t.toLocaleLowerCase('de'))) seen.set(t.toLocaleLowerCase('de'), [p[1], t]) } }
      const found = [...seen.values()].sort((a, b) => a[0] - b[0]).map(x => x[1])
      const texts = found.length && found.length <= 20 ? found : ['', '', '']
      sf = { col: c, from, options: texts.map((text, i) => ({ text, c: i % 8 })) }
    }
    drawForm()
    sform.hidden = false
    place(sform, cellBox(c, Math.min(r, size()[1] - 1)))
    const first = [...sform.querySelectorAll('.so-text')]; (first.find(x => !x.value) || first[0])?.focus()
  }
  function drawForm (focus) {
    const head = sf.from > 0 ? cellText(lastVals, sf.col, sf.from - 1) : ''
    const hint = ['z. B. Offen', 'z. B. In Arbeit', 'z. B. Erledigt']
    const title = `Auswahl in Spalte ${colName(sf.col)}${head ? ': ' + head : ''}`
    sform.setAttribute('aria-label', title)
    sform.innerHTML = `<b class="small">${esc(title)}</b>
      <div class="so-list">${sf.options.map((o, i) => `<div class="so-row" data-i="${i}"><select class="db-chip so-color" data-c="${o.c}" aria-label="Farbe von Wert ${i + 1}" title="Farbe">${SELECT_COLORS.map((n, c) => `<option value="${c}"${c === o.c ? ' selected' : ''}>${n}</option>`).join('')}</select><input class="so-text" value="${esc(o.text)}" maxlength="100" aria-label="Wert ${i + 1}" placeholder="${hint[i] || 'Wert'}"><button type="button" class="btn ghost small" data-op="so-up" aria-label="Wert ${i + 1} nach oben" title="Nach oben"${i ? '' : ' disabled'}>↑</button><button type="button" class="btn ghost small" data-op="so-del" aria-label="Wert ${i + 1} entfernen" title="Entfernen">✕</button></div>`).join('')}</div>
      <div class="row">${mi('so-add', '+ Wert')}<span class="spacer"></span><label class="so-from small">ab Zeile <input type="number" min="1" class="so-first" value="${sf.from + 1}"></label></div>
      <p class="error small" role="alert">${esc(sf.error || '')}</p>
      <div class="row">${sf.rule ? mi('so-remove', 'Aufheben') : ''}<span class="spacer"></span>${mi('so-cancel', 'Abbrechen')}<button type="button" class="btn primary small" data-op="so-save">Speichern</button></div>`
    if (focus !== undefined) sform.querySelectorAll('.so-text')[focus]?.focus()
  }
  function saveForm () {
    const r = cleanSelect({ id: sf.rule?.id, col: sf.col, from: sf.from, options: sf.options })
    if (r.error) { sf.error = r.error; drawForm(); return }
    const { rule: old, options } = sf
    // Umbenannte Werte in den Zellen mitziehen
    const renames = Object.fromEntries(options.filter(o => o.was && o.text.trim()).map(o => [o.was, optionOf(r.rule, o.text).text]).filter(([x, y]) => x !== y))
    undo.stopCapturing()
    conn.ydoc.transact(() => {
      if (old) for (const [k, v] of Object.entries(renameCells(old, cells.toJSON(), renames))) cells.set(k, v)
      for (const [k, v] of Object.entries(selects.toJSON())) if (v.col === r.rule.col && k !== r.rule.id) selects.delete(k)
      selects.set(r.rule.id, r.rule)
    })
    undo.stopCapturing()
    closeForm(); wrap.focus()
    const bad = misfits(r.rule, cells.toJSON()).length
    if (bad) note(bad === 1 ? 'Ein vorhandener Wert steht nicht in der Auswahl und ist markiert.' : `${bad} vorhandene Werte stehen nicht in der Auswahl und sind markiert.`)
  }
  sform.addEventListener('input', e => {
    if (!sf) return
    const i = Number(e.target.closest('.so-row')?.dataset.i)
    if (e.target.classList.contains('so-text')) sf.options[i].text = e.target.value
    else if (e.target.classList.contains('so-color')) { sf.options[i].c = Number(e.target.value); e.target.dataset.c = e.target.value }
    else if (e.target.classList.contains('so-first')) sf.from = e.target.value === '' ? NaN : Number(e.target.value) - 1
  })
  // Mehrere Zeilen einfügen = mehrere Werte
  sform.addEventListener('paste', e => {
    if (!e.target.classList?.contains('so-text')) return
    const lines = (e.clipboardData?.getData('text/plain') || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)
    if (lines.length < 2) return
    e.preventDefault()
    const i = Number(e.target.closest('.so-row').dataset.i)
    sf.options.splice(i, sf.options[i].text.trim() ? 0 : 1, ...lines.map((text, n) => ({ text, c: (i + n) % 8 })))
    drawForm(i + lines.length - 1)
  })
  sform.addEventListener('keydown', e => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); closeForm(); wrap.focus() }
    if (e.key === 'Enter' && e.target.classList.contains('so-text')) {
      e.preventDefault()
      const i = Number(e.target.closest('.so-row').dataset.i) + 1
      if (i >= sf.options.length) sf.options.push({ text: '', c: i % 8 })
      drawForm(i)
    } else if (e.key === 'Enter' && e.target.classList.contains('so-first')) { e.preventDefault(); saveForm() }
  })
  sform.addEventListener('click', e => {
    const op = e.target.closest('[data-op]')?.dataset.op; if (!op || !sf) return
    const i = Number(e.target.closest('.so-row')?.dataset.i)
    if (op === 'so-add') { sf.options.push({ text: '', c: sf.options.length % 8 }); drawForm(sf.options.length - 1) }
    else if (op === 'so-del') { sf.options.splice(i, 1); if (!sf.options.length) sf.options.push({ text: '', c: 0 }); drawForm(Math.min(i, sf.options.length - 1)) }
    else if (op === 'so-up') { sf.options.splice(i - 1, 0, ...sf.options.splice(i, 1)); drawForm(i - 1) }
    else if (op === 'so-cancel') { closeForm(); wrap.focus() }
    else if (op === 'so-save') saveForm()
    else if (op === 'so-remove') {
      const col = sf.col
      undo.stopCapturing()
      conn.ydoc.transact(() => { for (const [k, v] of Object.entries(selects.toJSON())) if (v.col === col) selects.delete(k) })
      undo.stopCapturing()
      closeForm(); wrap.focus()
    }
  })
  T('#addselect').onclick = () => structOp('select-col')
  document.addEventListener('mousedown', e => {
    const t = e.composedPath?.()[0] ?? e.target
    if (picking && !pick.contains(t)) closePick()
    if (sf && !sform.contains(t) && !t.closest?.('#addselect')) closeForm()
  })
  selects.observe(() => { render(); if (picking && !ruleAt(rules, picking.c, picking.r)) closePick() })

  // ---------- Auswertungen (Diagramme, Pivots) ----------
  let form = null // { kind, id?, title, range, type, rows, columns, values, aggregate }
  const selRange = () => {
    const b = box()
    if (b && (b.c1 !== b.c2 || b.r1 !== b.r2)) return rangeText(b)
    const g = guessRange(cells.toJSON(), sel[0], sel[1])
    return g ? rangeText(g) : ''
  }
  const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`
  function preview (v, vals) {
    if (v.kind === 'scale') return scaleLegend(vals, v)
    return v.kind === 'chart' ? `<div class="chart-box">${chartSvg(chartData(vals, v), v.type)}</div>` : `<div class="pivot-box">${pivotHtml(pivotTable(vals, v))}</div>`
  }
  function formHtml (vals) {
    const f = form
    const range = parseRange(f.range)
    const names = range ? fields(vals, range).map(x => x.name) : []
    if (f.kind === 'pivot') {
      if (!names.includes(f.rows)) f.rows = names[0] || ''
      if (f.columns && !names.includes(f.columns)) f.columns = ''
      if (f.values && !names.includes(f.values)) f.values = ''
    }
    const fieldSel = (name, label, cur, none) => `<label>${label}<select data-f="${name}">${none ? opt('', none, cur) : ''}${names.map(n => opt(n, n, cur)).join('')}</select></label>`
    return `<form class="view-card editing" id="viewform">
      <div class="view-head"><b>${f.id ? 'Bearbeiten' : { chart: 'Neues Diagramm', scale: 'Neue Farbskala' }[f.kind] || 'Neue Pivot-Tabelle'}</b></div>
      <label>Titel<input data-f="title" value="${esc(f.title)}" placeholder="${{ chart: 'z. B. Umsatz je Monat', scale: 'z. B. Noten' }[f.kind] || 'z. B. Kosten je Team'}"></label>
      <label>${f.kind === 'scale' ? 'Bereich' : 'Bereich mit Kopfzeile'}<span class="row"><input data-f="range" value="${esc(f.range)}" placeholder="A1:C10" spellcheck="false" style="flex:1"><button type="button" class="btn small" id="userange" title="Markierten Bereich übernehmen">Auswahl</button></span></label>
      ${f.kind === 'scale' ? `<label>Farben<select data-f="scheme">${Object.entries(SCALES).map(([k, l]) => opt(k, l, f.scheme)).join('')}</select></label>` : f.kind === 'chart'
        ? `<label>Art<select data-f="type">${Object.entries(CHART_TYPES).map(([k, l]) => opt(k, l, f.type)).join('')}</select></label>`
        : `${fieldSel('rows', 'Zeilen', f.rows)}${fieldSel('columns', 'Spalten (optional)', f.columns, '– keine –')}${fieldSel('values', 'Werte', f.values, '– nur zählen –')}
           <label>Berechnung<select data-f="aggregate"${f.values ? '' : ' disabled'}>${Object.entries(AGGREGATES).filter(([k]) => f.values || k === 'count').map(([k, l]) => opt(k, l, f.values ? f.aggregate : 'count')).join('')}</select></label>`}
      ${range ? preview({ ...f, aggregate: f.values ? f.aggregate : 'count' }, vals) : '<p class="muted small">Bereich wie A1:C10 eingeben oder in der Tabelle markieren (Shift+Klick oder ziehen).</p>'}
      <p class="error small" id="viewerr"></p>
      <div class="row"><button type="button" class="btn primary small" id="viewsave">Speichern</button><button type="button" class="btn ghost small" id="viewcancel">Abbrechen</button></div>
    </form>`
  }
  function renderViews () {
    const list = views.toArray()
    viewsEl.hidden = !list.length && !form && !fmtOpen
    if (!list.length && !form) { listEl.innerHTML = ''; return }
    const vals = computeAll(cells.toJSON())
    const keepFocus = form && active()?.closest?.('#viewform') ? active().dataset.f : null
    listEl.innerHTML = (form && !form.id ? formHtml(vals) : '') + list.map(v => form?.id === v.id ? formHtml(vals) : `<section class="view-card" data-id="${esc(v.id)}">
      <div class="view-head"><b>${esc(v.title || (v.kind === 'chart' ? CHART_NAMES[v.type] || CHART_TYPES[v.type] : v.kind === 'scale' ? 'Farbskala' : 'Pivot ' + v.rows))}</b><span class="muted small">${esc(v.range)}</span><span class="spacer"></span>
      <button type="button" class="btn ghost small" data-act="edit" title="Bearbeiten">✎</button><button type="button" class="btn ghost small" data-act="del" title="Entfernen">✕</button></div>
      ${preview(v, vals)}</section>`).join('')
    if (keepFocus) { const el = viewsEl.querySelector(`[data-f="${keepFocus}"]`); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length) } }
  }
  function openForm (kind, v) {
    form = v ? { ...v } : { kind, title: '', range: selRange(), type: 'bar', scheme: 'gruen', rows: '', columns: '', values: '', aggregate: 'sum' }
    if (!v && kind === 'pivot') {
      const range = parseRange(form.range)
      if (range) { const vals = computeAll(cells.toJSON()); const fs = fields(vals, range); form.rows = fs[0]?.name || ''; const numeric = fs.find((f, i) => i > 0 && typeof vals[ref(f.column, range.r1 + 1)] === 'number'); form.values = numeric?.name || '' }
    }
    renderViews()
    viewsEl.querySelector('[data-f="title"]')?.focus()
  }
  T('#addchart').onclick = () => openForm('chart')
  T('#addpivot').onclick = () => openForm('pivot')
  T('#addscale').onclick = () => openForm('scale')
  listEl.addEventListener('input', e => {
    const f = e.target.dataset.f; if (!form || !f) return
    form[f] = e.target.value
    if (f !== 'title') renderViews()
  })
  listEl.addEventListener('submit', e => e.preventDefault())
  listEl.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); viewsEl.querySelector('#viewsave')?.click() } if (e.key === 'Escape' && form) { form = null; renderViews(); wrap.focus() } })
  listEl.addEventListener('click', e => {
    const btn = e.target.closest('button'); if (!btn) return
    if (btn.id === 'userange') { form.range = selRange(); renderViews(); return }
    if (btn.id === 'viewcancel') { form = null; renderViews(); wrap.focus(); return }
    if (btn.id === 'viewsave') {
      const list = views.toArray()
      if (!form.id && list.length >= MAX_VIEWS) { viewsEl.querySelector('#viewerr').textContent = `Höchstens ${MAX_VIEWS} Auswertungen je Tabelle.`; return }
      const r = cleanView({ ...form, id: form.id || Math.random().toString(16).slice(2, 10), aggregate: form.values ? form.aggregate : 'count' })
      if (r.error) { viewsEl.querySelector('#viewerr').textContent = r.error; return }
      const i = list.findIndex(v => v.id === r.view.id)
      form = null
      conn.ydoc.transact(() => { if (i >= 0) views.delete(i, 1); views.insert(i >= 0 ? i : views.length, [r.view]) })
      return
    }
    const card = btn.closest('.view-card[data-id]'); if (!card) return
    const i = views.toArray().findIndex(v => v.id === card.dataset.id); if (i < 0) return
    if (btn.dataset.act === 'del') views.delete(i, 1)
    if (btn.dataset.act === 'edit') openForm(null, views.get(i))
  })
  // ---------- Bedingte Formatierung ----------
  // ff = { id?, o?, range, scope: 'zelle' | 'zeile', by, op, a, b, c, bold, draft?, error }
  const VALUE_HINT = { before: 'heute, heute+7 oder 31.01.2027', after: 'heute, heute+7 oder 31.01.2027', formula: '=B2>C2', contains: 'Text', lacks: 'Text', starts: 'Text', eq: 'Wert', ne: 'Wert' }
  function guessFormat () {
    const g = guessRange(cells.toJSON(), sel[0], sel[1])
    const b = box(); const multi = b && (b.c1 !== b.c2 || b.r1 !== b.r2)
    // Eine einzelne Zelle meint ihre Spalte ab der Zeile unter der Überschrift; ein Klick auf den Spaltenkopf ebenso
    const whole = !multi || (b.r1 === 0 && b.r2 >= size()[1] - 1)
    const area = whole ? { c1: multi ? b.c1 : sel[0], c2: multi ? b.c2 : sel[0], r1: g && g.r2 > g.r1 ? g.r1 + 1 : 0, r2: null } : b
    const seen = []
    for (const [k, v] of Object.entries(lastVals)) { const p = parseRef(k); if (p && p[0] === area.c1 && p[1] >= area.r1 && (area.r2 === null || p[1] <= area.r2) && v !== '' && !isErr(v)) seen.push(v) }
    const date = v => typeof v === 'string' && !cleanFormat({ range: 'A1', op: 'before', a: v }).error
    const [op, a] = seen.length && seen.every(v => typeof v === 'number') ? ['gt', ''] : seen.length && seen.every(date) ? ['before', 'heute'] : ['eq', '']
    return { range: areaText(area), scope: 'zelle', by: area.c1, op, a, b: '', c: 7, bold: false }
  }
  const toRule = f => cleanFormat({ id: f.id, o: f.o, range: f.range, by: f.scope === 'zeile' && f.op !== 'formula' ? f.by : null, op: f.op, a: f.a, b: f.b, c: f.c, bold: f.bold })
  function openFormats (rule) {
    if (rule) ff = { ...rule, range: areaText(rule), scope: rule.by === null ? 'zelle' : 'zeile', by: rule.by ?? rule.c1 }
    else ff = formats.size && rule !== null ? null : guessFormat() // null: „+ Regel“; ohne Angabe erst die Liste
    fmtOpen = true
    renderViews(); drawFormats(); showDraft()
    ;(fmtEl.querySelector('[data-r="a"]') || fmtEl.querySelector('button'))?.focus()
  }
  function closeFormats () { ff = null; fmtOpen = false; fmtEl.innerHTML = ''; cfMap = null; renderViews(); render(); wrap.focus() }
  // Entwurf sofort in der Tabelle zeigen
  function showDraft () {
    if (ff) { const r = toRule(ff); ff.id ??= r.rule?.id; ff.neu ??= !formats.has(ff.id); ff.draft = r.rule ? { ...r.rule, id: ff.id, o: ff.neu ? nextOrder(formats.toJSON()) : r.rule.o } : null }
    cfMap = null; render(); syncFormats()
  }
  const countOf = r => formatMap(lastVals, [r]).size
  const hitText = n => n === 1 ? '1 Zelle trifft zu' : `${n} Zellen treffen zu`
  function syncFormats () {
    if (ff) { const el = fmtEl.querySelector('#fhits'); if (el) el.textContent = ff.draft ? hitText(countOf(ff.draft)) + '.' : '' } else if (fmtOpen) drawFormats()
  }
  function drawFormats () {
    if (!fmtOpen) return
    const keep = active()?.closest?.('#fmtpanel') ? [active().dataset.r, active().dataset.fa, active().closest('[data-fid]')?.dataset.fid] : null
    const head = `<div class="view-head"><b>Bedingte Formatierung</b><span class="spacer"></span><button type="button" class="btn ghost small" data-fa="close" aria-label="Bedingte Formatierung schließen" title="Schließen">✕</button></div>`
    if (ff) fmtEl.innerHTML = `<form class="view-card editing fmt-form" aria-label="Regel">${head}${ruleForm()}</form>`
    else {
      const list = formatList(formats.toJSON())
      fmtEl.innerHTML = `<section class="view-card">${head}
        ${list.length ? `<ol class="fmt-list">${list.map((r, i) => `<li data-fid="${esc(r.id)}"><button type="button" class="fmt-rule" data-fa="edit" title="Regel bearbeiten"><span class="db-chip${r.bold ? ' cf-b' : ''}" data-c="${Number(r.c) || 0}">${esc(areaText(r))}</span><span class="fmt-text">${esc(formatText(r))}</span><span class="muted small">${countOf(r) === 1 ? '1 Zelle' : countOf(r) + ' Zellen'}</span></button><button type="button" class="btn ghost small" data-fa="up" aria-label="Regel ${i + 1} nach oben" title="Nach oben"${i ? '' : ' disabled'}>↑</button><button type="button" class="btn ghost small" data-fa="del" aria-label="Regel ${i + 1} entfernen" title="Entfernen">✕</button></li>`).join('')}</ol>${list.length > 1 ? '<p class="muted small">Passen mehrere Regeln auf eine Zelle, gilt die oberste.</p>' : ''}` : '<p class="muted small">Noch keine Regeln.</p>'}
        <div class="row"><button type="button" class="btn small" data-fa="add">+ Regel</button></div></section>`
    }
    if (keep) { const el = (keep[0] && fmtEl.querySelector(`[data-r="${keep[0]}"]`)) || (keep[1] && fmtEl.querySelector(`${keep[2] ? `[data-fid="${keep[2]}"] ` : ''}[data-fa="${keep[1]}"]:not(:disabled)`)) || fmtEl.querySelector('[data-fa="add"], [data-r="a"], [data-fa="save"]'); el?.focus() }
  }
  // Spalten mit ihrer Überschrift, damit „Spalte C: Status“ dasteht
  function colOpts () {
    const area = parseArea(ff.range)
    const cols = area ? Array.from({ length: Math.min(area.c2 - area.c1 + 1, 52) }, (_, i) => area.c1 + i) : []
    if (!cols.includes(ff.by)) cols.push(ff.by)
    const title = c => { const t = area?.r1 > 0 ? cellText(lastVals, c, area.r1 - 1) : ''; return `Spalte ${colName(c)}${t ? ': ' + t : ''}` }
    return cols.map(c => opt(String(c), title(c), String(ff.by))).join('')
  }
  function ruleForm () {
    const f = ff
    const area = parseArea(f.range)
    const n = FORMAT_OPS[f.op][1]
    const col = f.scope === 'zeile' ? f.by : area?.c1
    const seen = new Set()
    if (f.op === 'eq' || f.op === 'ne') { const rule = rules.get(col); if (rule) rule.options.forEach(o => seen.add(o.text)); else for (const [k, v] of Object.entries(lastVals)) { const p = parseRef(k); if (p && p[0] === col && p[1] >= (area?.r1 ?? 0) && v !== '' && !isErr(v) && seen.size < 30) seen.add(display(v)) } }
    const val = (key, label) => `<label>${label}<input data-r="${key}" value="${esc(f[key])}" placeholder="${VALUE_HINT[f.op] || 'z. B. 100'}" autocomplete="off" spellcheck="false"${seen.size ? ' list="fmtvals"' : ''}></label>`
    return `<label>Bereich<span class="row"><input data-r="range" aria-label="Bereich" value="${esc(f.range)}" placeholder="B2:B" spellcheck="false" style="flex:1"><button type="button" class="btn small" data-fa="range" title="Markierten Bereich übernehmen">Auswahl</button></span></label>
      ${f.op === 'formula' ? '' : `<label>Einfärben<select data-r="scope">${opt('zelle', 'die passende Zelle', f.scope)}${opt('zeile', 'die ganze Zeile', f.scope)}</select></label>
      ${f.scope === 'zeile' ? `<label>Geprüft wird<select data-r="by">${colOpts()}</select></label>` : ''}`}
      <label>Bedingung<select data-r="op">${Object.entries(FORMAT_OPS).map(([k, [l]]) => opt(k, l, f.op)).join('')}</select></label>
      ${n > 0 ? val('a', f.op === 'formula' ? 'Formel für die erste Zelle des Bereichs' : n > 1 ? 'Von' : 'Vergleichswert') : ''}${n > 1 ? val('b', 'Bis') : ''}
      ${seen.size ? `<datalist id="fmtvals">${[...seen].map(t => `<option value="${esc(t)}"></option>`).join('')}</datalist>` : ''}
      ${f.op === 'formula' ? '<p class="muted small">Die Formel rückt für jede Zelle mit, $ hält einen Bezug fest. Beispiel: =$C2="Erledigt" färbt ganze Zeilen.</p>' : ''}
      <div class="row fmt-look"><label class="fmt-color">Farbe<select class="db-chip" data-r="c" data-c="${f.c}">${FORMAT_COLORS.map((l, i) => opt(String(i), l, String(f.c))).join('')}</select></label><label class="check"><input type="checkbox" data-r="bold"${f.bold ? ' checked' : ''}> Fett</label></div>
      <p class="muted small" id="fhits" role="status"></p>
      <p class="error small" id="ferr" role="alert">${esc(f.error || '')}</p>
      <div class="row"><button type="submit" class="btn primary small" data-fa="save">Speichern</button><button type="button" class="btn ghost small" data-fa="cancel">Abbrechen</button></div>`
  }
  fmtEl.addEventListener('input', e => {
    const k = e.target.dataset.r; if (!ff || !k) return
    ff.error = ''
    ff[k] = k === 'bold' ? e.target.checked : k === 'c' || k === 'by' ? Number(e.target.value) : e.target.value
    if (k === 'scope' && ff.scope === 'zeile') {
      // Eine Zeile braucht mehrere Spalten: auf die Tabelle rundherum ausweiten
      const area = parseArea(ff.range); const g = area && guessRange(cells.toJSON(), area.c1, area.r1)
      if (area) ff.by = area.c1
      if (area && area.c1 === area.c2 && g) ff.range = areaText({ ...area, c1: Math.min(g.c1, area.c1), c2: Math.max(g.c2, area.c2) })
    }
    if (k === 'scope' && ff.scope === 'zelle') { const area = parseArea(ff.range); if (area) ff.range = areaText({ ...area, c1: ff.by, c2: ff.by }) }
    if (k === 'c') e.target.dataset.c = e.target.value
    // Nur die Spaltenliste nachziehen: ein neues Formular würde den Klick auf „Speichern“ verschlucken
    if (k === 'range') { const by = fmtEl.querySelector('[data-r="by"]'); if (by) by.innerHTML = colOpts() }
    if (k === 'scope' || k === 'op' || k === 'by') drawFormats()
    else fmtEl.querySelector('#ferr').textContent = ''
    showDraft()
  })
  const backToList = () => { ff = null; cfMap = null; render(); if (formats.size) { drawFormats(); fmtEl.querySelector('[data-fa="add"]')?.focus() } else closeFormats() }
  fmtEl.addEventListener('submit', e => {
    e.preventDefault(); if (!ff) return
    const r = toRule(ff)
    const err = r.error || (ff.neu && formats.size >= MAX_FORMATS ? `Höchstens ${MAX_FORMATS} Regeln je Tabelle.` : '')
    if (err) { ff.error = err; fmtEl.querySelector('#ferr').textContent = err; return }
    const rule = { ...r.rule, id: ff.id ?? r.rule.id, o: ff.neu ? nextOrder(formats.toJSON()) : formats.get(ff.id)?.o ?? r.rule.o }
    ff = null
    undo.stopCapturing(); formats.set(rule.id, rule); undo.stopCapturing()
    backToList()
  })
  fmtEl.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); if (ff) backToList(); else closeFormats() } })
  fmtEl.addEventListener('click', e => {
    const b = e.target.closest('[data-fa]'); if (!b) return
    const act = b.dataset.fa
    const id = b.closest('[data-fid]')?.dataset.fid
    if (act === 'close') closeFormats()
    else if (act === 'cancel') backToList()
    else if (act === 'add') openFormats(null)
    else if (act === 'edit') openFormats(formats.get(id))
    else if (act === 'range') { const g = guessFormat(); const area = parseArea(g.range); ff.range = g.range; if (ff.scope === 'zeile' && (ff.by < area.c1 || ff.by > area.c2)) ff.by = area.c1; drawFormats(); showDraft() }
    else if (act === 'del') { undo.stopCapturing(); formats.delete(id); undo.stopCapturing() }
    else if (act === 'up') {
      const list = formatList(formats.toJSON()); const i = list.findIndex(r => r.id === id); if (i < 1) return
      list.splice(i - 1, 0, ...list.splice(i, 1))
      undo.stopCapturing(); conn.ydoc.transact(() => list.forEach((r, o) => { if (r.o !== o) formats.set(r.id, { ...r, o }) })); undo.stopCapturing()
    }
  })
  T('#addformat').onclick = () => openFormats()
  formats.observe(() => { cfMap = null; render(); syncFormats() })

  views.observe(renderViews)
  views.observe(render)
  cells.observe(() => { if (views.length || form) renderViews() })

  cells.observe(() => { cfMap = null; render(); if (fmtOpen) syncFormats() })
  cells.observe(syncFilterBtn)
  conn.provider.on('sync', () => { render(); renderViews() })
  ctx.onPresence(ps => {
    const next = ps.filter(p => !p.self && p.focus?.cells?.length)
    if (JSON.stringify(next.map(p => [p.name, p.focus.cells])) !== JSON.stringify(others.map(p => [p.name, p.focus.cells]))) { others = next; if (!editing) render() }
  })
  ctx.reveal = q => { const r = parseRef(q); if (r) select(r[0], r[1]) }
  ctx.describe = data => {
    try {
      const { __views: vs, __selects: ss, __formats: fs, ...own } = JSON.parse(data)
      return [...Object.entries(own).map(([k, v]) => `${k}: ${v}`),
        ...(ss ? [...byColumn(ss).values()].map(r => `Auswahl in Spalte ${colName(r.col)}: ${r.options.map(o => o.text).join(', ')}`) : []),
        ...(fs ? formatList(fs).map(r => `Bedingte Formatierung ${areaText(r)}: ${formatText(r)}, ${FORMAT_COLORS[r.c]}`) : []),
        ...(vs?.length ? [`Auswertungen: ${vs.length}`] : [])].join('\n')
    } catch { return data }
  }
  select(0, 0)
  wrap.focus()
}
