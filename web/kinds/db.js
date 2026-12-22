// Datenbank (#6, wie Notion): Felder mit Typ, Einträge; Ansichten Tabelle und Board; jeder Eintrag mit eigener Textseite.
// Y.Doc: fields (Y.Array von Feldern), records (Y.Map id -> Y.Map), dbpeople (Y.Map Personen-ID -> Name)
import * as Y from 'yjs'
import { esc, api, KINDS } from '../core.js'
import { icon } from '../../shared/icons.js'
import { FIELD_TYPES, MAX_FIELDS, MAX_RECORDS, cleanField, cleanValue, showValue, orderedRecords, recordTitle, newRecordId, cleanRefs, MAX_REFS } from '../../shared/dbmodel.js'

export const VIEWS = [['board', 'Board'], ['table', 'Tabelle']]
export const defaultView = () => 'table'

const TYPE_ICON = { text: 'Aa', number: '#', date: '▦', select: '◉', person: '☺', link: '↗', checkbox: '☑' }
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
const MOD = mac ? '⌘' : 'Strg+'

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const fieldsY = conn.ydoc.getArray('fields')
  const records = conn.ydoc.getMap('records')
  const dbpeople = conn.ydoc.getMap('dbpeople')
  const undo = new Y.UndoManager([fieldsY, records, dbpeople], { captureTimeout: 500 })
  const store = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch {} } }
  const key = k => `hub-db-${k}-${cfg.docId}`

  // Auch im Schatten-DOM (Buzz-Plugin): Fokus und Klickziel aus der eigenen Wurzel lesen
  const active = () => work.getRootNode().activeElement ?? document.activeElement
  work.classList.add('db-work')
  work.innerHTML = `<div class="db-main"><div class="db-table-wrap" id="dbtable"></div><div class="db-board" id="dbboard"></div></div>
    <aside class="db-detail" id="dbdetail" hidden aria-label="Eintrag"></aside><div class="dropdown-menu db-pop" id="dbpop" hidden role="dialog"></div>`
  const tableEl = work.querySelector('#dbtable')
  const boardEl = work.querySelector('#dbboard')
  const detailEl = work.querySelector('#dbdetail')
  const pop = work.querySelector('#dbpop')
  const base = cfg.embed ? (cfg.base || '') : ''
  // Neuer Kopf (Redesign v1): Ansicht und Filter links, Rückgängig, Feld und Eintrag rechts; CSV steht im „…“-Menü
  if (ctx.zeile) {
    ctx.tools.classList.add('db-zeile')
    ctx.tools.innerHTML = `<label class="wahl" id="werwrap" hidden><span class="muted" id="werlabel"></span> <select id="wer" aria-labelledby="werlabel"></select></label>
    <label class="wahl db-group" id="groupwrap"><span class="muted">Spalten:</span> <select id="groupby" aria-label="Board gruppieren nach"></select></label><span class="spacer"></span>
    <button type="button" class="ibtn" id="undo" title="Rückgängig (${MOD}Z)" aria-label="Rückgängig" disabled>${icon('undo')}</button><button type="button" class="ibtn" id="redo" title="Wiederholen" aria-label="Wiederholen" disabled>${icon('redo')}</button>
    <button type="button" class="btn ghost" id="addfield">${icon('plus', 18)} Feld</button><button type="button" class="btn" id="addrec" aria-label="Eintrag">${icon('plus', 18)}<span class="nur-breit">Eintrag</span></button>`
  } else ctx.tools.innerHTML = `<button type="button" class="btn small primary" id="addrec">+ Eintrag</button><button type="button" class="btn small" id="addfield">+ Feld</button>
    <label class="db-group" id="groupwrap">Board nach <select id="groupby" aria-label="Board gruppieren nach"></select></label>
    <button type="button" class="btn ghost small" id="undo" title="Rückgängig (${MOD}Z)" aria-label="Rückgängig" disabled>↶</button><button type="button" class="btn ghost small" id="redo" title="Wiederholen" aria-label="Wiederholen" disabled>↷</button>
    <a class="btn small" href="${base}/d/${encodeURIComponent(cfg.docId || '')}/export.csv" target="_blank" rel="noopener" title="Als CSV herunterladen">↓ csv</a>`
  const $ = s => ctx.tools.querySelector(s)

  let mode = 'table'
  let sort = null // { field, desc } nur in dieser Ansicht
  try { sort = JSON.parse(store.get(key('sort')) || 'null') } catch {}
  let openId = null // Eintrag in der Seitenansicht
  let editing = null // { rid, fid, el }
  let pending = false

  const fields = () => fieldsY.toArray()
  const people = () => {
    const m = new Map()
    for (const p of cfg.people || []) m.set(p.id, p.name)
    for (const [id, n] of dbpeople.entries()) if (!m.has(id)) m.set(id, n)
    if (cfg.me?.id && !m.has(cfg.me.id)) m.set(cfg.me.id, cfg.me.name)
    return m
  }
  const names = () => Object.fromEntries(people())
  // Filter nach dem ersten Personenfeld, nur in dieser Ansicht ('' = alle, '-' = niemand)
  let wer = ''
  const werFeld = () => ctx.zeile ? fields().find(f => f.type === 'person') : null
  const list = () => {
    const pf = wer && werFeld()
    const rs = orderedRecords(records.toJSON()).filter(r => !pf || (wer === '-' ? !r[pf.id] : r[pf.id] === wer))
    if (!sort) return rs
    const f = fields().find(x => x.id === sort.field); if (!f) return rs
    const nm = names()
    const val = r => r[f.id] == null ? null : f.type === 'number' ? r[f.id] : f.type === 'checkbox' ? (r[f.id] ? 1 : 0) : showValue(f, r[f.id], nm).toLowerCase()
    return [...rs].sort((a, b) => { const x = val(a); const y = val(b); if (x === y) return 0; if (x == null) return 1; if (y == null) return -1; const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'de', { numeric: true }); return sort.desc ? -c : c })
  }

  // ---------- Verknüpfte Assets (_refs) ----------
  // Titel nur über den Server (prüft den Zugriff); eingebettet (Buzz-Plugin) liefert cfg.refApi dieselben Daten
  const refApi = cfg.refApi || (cfg.embed && !cfg.token ? null : {
    resolve: async ids => { const r = await api(cfg, `/d/${encodeURIComponent(cfg.docId)}/verweise?ids=${ids.map(encodeURIComponent).join(',')}`); return r.ok ? r.json() : [] },
    search: cfg.token ? null : async q => { const r = await api(cfg, `/d/${encodeURIComponent(cfg.docId)}/verweise/suche?q=${encodeURIComponent(q)}`); return r.ok ? r.json() : [] }
  })
  const refHref = id => cfg.refHref ? cfg.refHref(id) : `${base}/d/${encodeURIComponent(id)}`
  const refCache = new Map() // id -> { title, kind } | { title: null }
  let refLoading = false
  async function loadRefs (ids) {
    const miss = ids.filter(id => !refCache.has(id))
    if (!miss.length || !refApi?.resolve || refLoading) return
    refLoading = true
    try { for (const x of await refApi.resolve(miss)) if (x?.id) refCache.set(x.id, { title: x.title ?? null, kind: x.kind || '' }) } catch {}
    for (const id of miss) if (!refCache.has(id)) refCache.set(id, { title: null })
    refLoading = false
    renderDetail()
  }
  const refsOf = r => Array.isArray(r?._refs) ? r._refs : []
  function setRefs (rid, list) {
    const m = records.get(rid); if (!m) return
    const v = cleanRefs(list, cfg.docId)
    if (v.length) m.set('_refs', v); else m.delete('_refs')
  }
  function refChip (id) {
    const c = refCache.get(id)
    const k = KINDS[c?.kind] || (c?.art ? { label: c.art, icon: '⧉' } : null)
    const label = c?.title ?? (c ? 'Asset (kein Zugriff oder gelöscht)' : refApi?.resolve ? 'Lade …' : 'Asset öffnen')
    return `<li class="db-ref" data-ref="${esc(id)}"><a href="${esc(refHref(id))}" target="_blank" rel="noopener"${k ? ` title="${esc(k.label)}"` : ''}><span class="db-ref-i" aria-hidden="true">${k ? esc(k.icon) : '⧉'}</span><span class="db-ref-t${c?.title ? '' : ' muted'}">${esc(label)}</span></a><button type="button" class="btn ghost small db-ref-x" data-d="unref" data-ref="${esc(id)}" aria-label="Verknüpfung zu ${esc(c?.title || 'Asset')} entfernen" title="Verknüpfung entfernen">✕</button></li>`
  }
  let pickOpen = false
  let pickTimer = 0
  // Zwischen Drücken und Loslassen die Trefferliste nicht austauschen, sonst geht der Klick verloren
  let druck = null
  detailEl.addEventListener('pointerdown', e => {
    if (!e.target.closest('.db-pick-list')) return
    let los; druck = new Promise(resolve => { los = resolve })
    const ende = () => { removeEventListener('pointerup', ende, true); removeEventListener('pointercancel', ende, true); setTimeout(() => { druck = null; los() }, 0) }
    addEventListener('pointerup', ende, true); addEventListener('pointercancel', ende, true)
  })
  async function runPick (q) {
    const ul = detailEl.querySelector('.db-pick-list'); if (!ul || !refApi?.search) return
    let hits = []
    try { hits = await refApi.search(q) } catch {}
    if (druck) await druck
    if (!ul.isConnected) return
    const have = new Set(refsOf(records.get(openId)?.toJSON()))
    hits = hits.filter(h => !have.has(h.id))
    for (const h of hits) refCache.set(h.id, { title: h.title, kind: h.kind })
    ul.innerHTML = hits.length ? hits.map(h => `<li><button type="button" class="db-pick-hit" data-d="ref" data-ref="${esc(h.id)}"><span aria-hidden="true">${esc(KINDS[h.kind]?.icon || '⧉')}</span> ${esc(h.title)} <span class="muted small">${esc(KINDS[h.kind]?.label || h.art || '')}</span></button></li>`).join('') : `<li class="muted small">${q ? 'Nichts gefunden.' : 'Keine weiteren Assets.'}</li>`
  }

  // ---------- Werte setzen ----------
  function setValue (rid, f, raw) {
    const m = records.get(rid); if (!m) return
    const v = cleanValue(f, raw)
    conn.ydoc.transact(() => {
      if (v === null) m.delete(f.id); else m.set(f.id, v)
      if (f.type === 'person' && v) { const n = people().get(v); if (n && dbpeople.get(v) !== n) dbpeople.set(v, n) }
    })
  }
  function addRecord (values = {}) {
    if (records.size >= MAX_RECORDS) return null
    const pf = wer && wer !== '-' && werFeld()
    if (pf && values[pf.id] == null) values = { ...values, [pf.id]: wer } // sonst verschwände der neue Eintrag hinter dem Filter
    const id = newRecordId()
    const max = Math.max(-1, ...[...records.values()].map(m => m.get('_o') ?? 0))
    const m = new Y.Map()
    for (const [k, v] of Object.entries({ ...values, _o: max + 1 })) if (v != null) m.set(k, v)
    records.set(id, m)
    return id
  }
  const setFields = fs => conn.ydoc.transact(() => { fieldsY.delete(0, fieldsY.length); fieldsY.push(fs) })

  // ---------- Zellen-Editoren ----------
  function editorHtml (f, v, nm) {
    if (f.type === 'checkbox') return `<input type="checkbox" class="db-in" ${v ? 'checked' : ''} aria-label="${esc(f.name)}">`
    if (f.type === 'select') return `<select class="db-in" aria-label="${esc(f.name)}"><option value="">–</option>${(f.options || []).map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}${v && !(f.options || []).includes(v) ? `<option selected>${esc(v)}</option>` : ''}</select>`
    if (f.type === 'person') return `<select class="db-in" aria-label="${esc(f.name)}"><option value="">–</option>${[...people()].map(([id, n]) => `<option value="${esc(id)}"${id === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`
    if (f.type === 'date') return `<input type="date" class="db-in" value="${esc(v || '')}" aria-label="${esc(f.name)}">`
    if (f.type === 'number') return `<input type="text" inputmode="decimal" class="db-in" value="${esc(v == null ? '' : String(v).replace('.', ','))}" aria-label="${esc(f.name)}">`
    return `<input type="text" class="db-in" value="${esc(v ?? '')}" aria-label="${esc(f.name)}"${f.type === 'link' ? ' placeholder="https://… oder Text"' : ''}>`
  }
  // Vorschläge für Textfelder (z. B. Zuständig aus den Kanalmitgliedern, cfg.suggest(feldname) → Namen):
  // Klick fügt den Namen zur Komma-Liste hinzu oder nimmt ihn heraus
  const listOf = v => String(v ?? '').split(/\s*,\s*/).filter(Boolean)
  function sugHtml (f, v) {
    if (f.type !== 'text' || !cfg.suggest) return ''
    let names = []
    try { names = (cfg.suggest(f.name) || []).filter(n => typeof n === 'string' && n.trim()).slice(0, 30) } catch {}
    if (!names.length) return ''
    const have = new Set(listOf(v).map(x => x.toLowerCase()))
    return `<span class="db-sug" role="group" aria-label="Vorschläge für ${esc(f.name)}">${names.map(n => `<button type="button" class="db-sugb${have.has(n.toLowerCase()) ? ' on' : ''}" data-d="sug" data-fid="${esc(f.id)}" data-v="${esc(n)}" aria-pressed="${have.has(n.toLowerCase())}">${esc(n)}</button>`).join('')}</span>`
  }
  // Übliche Stände bekommen ihre erwartete Farbe (Offen grau, In Arbeit blau, Erledigt grün), alles andere der Reihe nach
  const STAND = { offen: 'offen', 'zu tun': 'offen', todo: 'offen', geplant: 'offen', 'in arbeit': 'arbeit', läuft: 'arbeit', erledigt: 'fertig', fertig: 'fertig', done: 'fertig' }
  const farbe = (o, i) => STAND[String(o).trim().toLowerCase()] || i % 8
  const chip = (f, v) => f.type === 'select' && v ? `<span class="db-chip" data-c="${farbe(v, (f.options || []).indexOf(v))}">${esc(v)}</span>` : ''
  function cellHtml (f, r, nm) {
    const v = r[f.id]
    if (f.type === 'checkbox') return `<input type="checkbox" class="db-check" ${v ? 'checked' : ''} aria-label="${esc(f.name)}">`
    if (f.type === 'select') return chip(f, v)
    if (f.type === 'link' && v && /^https?:\/\//i.test(v)) return `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(String(v).replace(/^https?:\/\//, ''))}</a>`
    if (f.type === 'person' && v) return `<span class="db-person">${esc(showValue(f, v, nm))}</span>`
    return esc(showValue(f, v, nm))
  }

  // ---------- Tabelle ----------
  function renderTable () {
    const fs = fields(); const nm = names(); const rs = list()
    tableEl.innerHTML = `<table class="dbt"><thead><tr><th class="rowh" aria-label="Öffnen"></th>${fs.map(f => `<th data-fid="${esc(f.id)}" class="${f.type === 'number' ? 'num' : ''}"><button type="button" class="db-fh" data-fid="${esc(f.id)}" title="Feld bearbeiten"><span class="db-ti">${TYPE_ICON[f.type] || 'Aa'}</span> ${esc(f.name)}${sort?.field === f.id ? (sort.desc ? ' ↓' : ' ↑') : ''}</button></th>`).join('')}<th class="addcol"><button type="button" class="btn ghost small" data-act="addfield" title="Feld hinzufügen">+</button></th></tr></thead>
      <tbody>${rs.map(r => `<tr data-rid="${esc(r.id)}"${r.id === openId ? ' class="open"' : ''}><td class="rowh"><button type="button" class="db-open" data-rid="${esc(r.id)}" title="Eintrag öffnen${r._page ? ' (hat eine Seite)' : ''}">${r._page ? '▤' : '↗'}</button></td>${fs.map(f => `<td data-fid="${esc(f.id)}" class="t-${f.type}" tabindex="0">${cellHtml(f, r, nm)}</td>`).join('')}<td></td></tr>`).join('')}
      <tr class="addrow"><td></td><td colspan="${fs.length + 1}"><button type="button" class="btn ghost small" data-act="addrec">+ Neuer Eintrag</button></td></tr></tbody></table>
      ${!rs.length ? '<p class="muted small db-empty">Noch keine Einträge. Lege einen an oder lass einen Agenten die Datenbank füllen.</p>' : ''}`
  }
  function startEdit (td) {
    const tr = td.closest('tr[data-rid]'); if (!tr) return
    const f = fields().find(x => x.id === td.dataset.fid); if (!f || f.type === 'checkbox') return
    const r = records.get(tr.dataset.rid)?.toJSON() || {}
    finishEdit(true)
    td.innerHTML = editorHtml(f, r[f.id], names())
    const el = td.querySelector('.db-in')
    editing = { rid: tr.dataset.rid, f, el, td }
    el.focus()
    if (el.tagName === 'SELECT' && el.showPicker) { try { el.showPicker() } catch {} }
    const commit = () => finishEdit(true)
    el.addEventListener('change', () => { if (el.tagName === 'SELECT' || el.type === 'date') commit() })
    el.addEventListener('blur', commit)
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); const next = td.closest('tr').nextElementSibling?.querySelector(`td[data-fid="${CSS.escape(f.id)}"]`); commit(); next?.focus() }
      if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); td.focus() }
      if (e.key === 'Tab') { e.preventDefault(); const sib = e.shiftKey ? td.previousElementSibling : td.nextElementSibling; commit(); if (sib?.dataset.fid) startEdit(sib) }
    })
  }
  function finishEdit (save) {
    if (!editing) return
    const { rid, f, el } = editing
    editing = null
    if (save) setValue(rid, f, el.value)
    render()
  }
  tableEl.addEventListener('click', e => {
    const act = e.target.closest('[data-act]')
    if (act?.dataset.act === 'addrec') { const id = addRecord(); render(); tableEl.querySelector(`tr[data-rid="${id}"] td[data-fid]`)?.click(); return }
    if (act?.dataset.act === 'addfield') return openFieldPop(null, act)
    const fh = e.target.closest('.db-fh'); if (fh) return openFieldPop(fh.dataset.fid, fh)
    const op = e.target.closest('.db-open'); if (op) return openRecord(op.dataset.rid)
    if (e.target.closest('a')) return
    const td = e.target.closest('td[data-fid]'); if (td && !td.querySelector('.db-in')) startEdit(td)
  })
  tableEl.addEventListener('change', e => {
    if (!e.target.classList.contains('db-check')) return
    const tr = e.target.closest('tr[data-rid]'); const f = fields().find(x => x.id === e.target.closest('td').dataset.fid)
    if (tr && f) setValue(tr.dataset.rid, f, e.target.checked)
  })
  tableEl.addEventListener('keydown', e => {
    const td = e.target.closest?.('td[data-fid]'); if (!td || e.target !== td) return
    if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); startEdit(td) }
    if (e.key === 'Backspace' || e.key === 'Delete') { const tr = td.closest('tr[data-rid]'); const f = fields().find(x => x.id === td.dataset.fid); if (tr && f) { e.preventDefault(); setValue(tr.dataset.rid, f, null) } }
    const mv = { ArrowRight: 'nextElementSibling', ArrowLeft: 'previousElementSibling' }[e.key]
    if (mv) { const n = td[mv]; if (n?.dataset.fid) { e.preventDefault(); n.focus() } }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const tr = td.closest('tr')[e.key === 'ArrowDown' ? 'nextElementSibling' : 'previousElementSibling']; const n = tr?.querySelector(`td[data-fid="${CSS.escape(td.dataset.fid)}"]`); if (n) { e.preventDefault(); n.focus() } }
  })

  // ---------- Feld anlegen/ändern ----------
  function openFieldPop (fid, anchor) {
    const fs = fields(); const f = fid ? fs.find(x => x.id === fid) : null
    if (!f && fs.length >= MAX_FIELDS) return
    pop.innerHTML = `<b class="small">${f ? 'Feld bearbeiten' : 'Neues Feld'}</b>
      <label class="small">Name<input class="fname" value="${esc(f?.name || '')}" maxlength="80" placeholder="z. B. Priorität"></label>
      <label class="small">Typ<select class="ftype">${Object.entries(FIELD_TYPES).map(([k, l]) => `<option value="${k}"${(f?.type || 'text') === k ? ' selected' : ''}>${TYPE_ICON[k]} ${l}</option>`).join('')}</select></label>
      <label class="small fopts"${(f?.type || 'text') === 'select' ? '' : ' hidden'}>Optionen (mit Komma getrennt)<textarea class="foptions" rows="2">${esc((f?.options || []).join(', '))}</textarea></label>
      ${f ? `<div class="row">${['asc', 'desc'].map(d => `<button type="button" class="btn ghost small" data-pop="sort-${d}">${d === 'asc' ? 'Sortieren A → Z' : 'Z → A'}</button>`).join('')}${sort ? '<button type="button" class="btn ghost small" data-pop="sort-off">Unsortiert</button>' : ''}</div>` : ''}
      <p class="error small" id="ferr"></p>
      <div class="row">${f ? '<button type="button" class="btn ghost small danger-text" data-pop="del">Löschen</button>' : ''}<span class="spacer"></span><button type="button" class="btn ghost small" data-pop="close">Abbrechen</button><button type="button" class="btn primary small" data-pop="save">Speichern</button></div>`
    pop.dataset.fid = fid || ''
    pop.hidden = false
    const host = work.getBoundingClientRect(); const a = anchor.getBoundingClientRect()
    pop.style.left = Math.max(8, Math.min(a.left - host.left, host.width - pop.offsetWidth - 8)) + 'px'
    pop.style.top = (a.bottom - host.top + 4) + 'px'
    pop.querySelector('.fname').focus()
  }
  pop.addEventListener('change', e => { if (e.target.classList.contains('ftype')) pop.querySelector('.fopts').hidden = e.target.value !== 'select' })
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { pop.hidden = true } if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); pop.querySelector('[data-pop=save]').click() } })
  pop.addEventListener('click', e => {
    const b = e.target.closest('[data-pop]'); if (!b) return
    const fs = fields(); const fid = pop.dataset.fid; const i = fs.findIndex(x => x.id === fid)
    const a = b.dataset.pop
    if (a === 'close') { pop.hidden = true; return }
    if (a.startsWith('sort-')) { sort = a === 'sort-off' ? null : { field: fid, desc: a === 'sort-desc' }; store.set(key('sort'), JSON.stringify(sort)); pop.hidden = true; render(); return }
    if (a === 'del') {
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Wirklich löschen?'; return }
      conn.ydoc.transact(() => { fs.splice(i, 1); setFields(fs); for (const m of records.values()) m.delete(fid) })
      pop.hidden = true; return
    }
    if (a === 'save') {
      const old = i >= 0 ? fs[i] : null
      const r = cleanField({ id: old?.id, name: pop.querySelector('.fname').value, type: pop.querySelector('.ftype').value, options: pop.querySelector('.foptions').value }, fs)
      if (r.error) { pop.querySelector('#ferr').textContent = r.error; return }
      if (old) fs[i] = r.field; else fs.push(r.field)
      setFields(fs); pop.hidden = true
    }
  })
  document.addEventListener('mousedown', e => { const t = e.composedPath?.()[0] ?? e.target; if (!pop.hidden && !pop.contains(t) && !t.closest?.('.db-fh,[data-act=addfield],#addfield')) pop.hidden = true })

  // ---------- Board ----------
  const selectFields = () => fields().filter(f => f.type === 'select')
  function groupField () {
    const sf = selectFields(); const want = store.get(key('group'))
    return sf.find(f => f.id === want) || sf[0] || null
  }
  function renderBoard () {
    const open = ctx.openComments?.() || new Map()
    const cmt = rid => { const n = open.get('rec:' + rid); return n ? `<span class="small muted db-ccount" title="${n === 1 ? '1 offener Kommentar' : n + ' offene Kommentare'}">💬 ${n}</span>` : '' }
    const g = groupField(); const fs = fields(); const nm = names()
    if (!g) { boardEl.innerHTML = '<div class="db-empty"><p class="muted">Für das Board braucht die Datenbank ein Auswahlfeld, zum Beispiel Status.</p><button type="button" class="btn small" data-act="mkstatus">Feld „Status“ anlegen</button></div>'; return }
    const rs = list()
    const cols = [...(g.options || []), '']
    // Eingebettet (z. B. Buzz-Tickets) kann die Karte bestimmte Felder und eine Kennung zeigen
    const show = cfg.boardFields ? fs.filter(f => f.id !== g.id && cfg.boardFields.includes(f.name)) : fs.filter(f => f.id !== g.id && f.type !== 'text').slice(0, 3)
    const tag = r => cfg.cardTag ? `<span class="small muted db-tag">${esc(cfg.cardTag(r.id))}</span>` : ''
    boardEl.innerHTML = cols.map((o, ci) => {
      const items = rs.filter(r => (r[g.id] || '') === o || (o === '' && r[g.id] && !(g.options || []).includes(r[g.id])))
      return `<section class="db-col" data-opt="${esc(o)}"><header><span class="db-chip" data-c="${o ? farbe(o, ci) : 'none'}">${esc(o || `Ohne ${g.name}`)}</span><span class="muted small">${items.length}</span></header>
        <div class="db-cards">${items.map(r => `<article class="db-card${r.id === openId ? ' open' : ''}" draggable="true" data-rid="${esc(r.id)}" tabindex="0">${tag(r)}<b>${esc(recordTitle(fs, r))}</b>${show.map(f => r[f.id] != null && r[f.id] !== '' && r[f.id] !== false ? `<span class="small muted">${f.type === 'select' ? chip(f, r[f.id]) : `${cfg.boardFields ? esc(f.name) + ':' : TYPE_ICON[f.type]} ${esc(showValue(f, r[f.id], nm))}`}</span>` : '').join('')}${r._page ? '<span class="small muted">▤ Seite</span>' : ''}${cmt(r.id)}${refsOf(r).length ? `<span class="small muted db-refcount">⧉ ${refsOf(r).length === 1 ? '1 Asset' : refsOf(r).length + ' Assets'}</span>` : ''}</article>`).join('')}</div>
        <button type="button" class="btn ghost small" data-act="addin" data-opt="${esc(o)}">+ Eintrag</button></section>`
    }).join('')
  }
  boardEl.addEventListener('click', e => {
    const act = e.target.closest('[data-act]')
    if (act?.dataset.act === 'mkstatus') { const r = cleanField({ name: 'Status', type: 'select', options: ['Offen', 'In Arbeit', 'Erledigt'] }, fields()); if (!r.error) setFields([...fields(), r.field]); return }
    if (act?.dataset.act === 'addin') { const g = groupField(); const id = addRecord(act.dataset.opt && g ? { [g.id]: act.dataset.opt } : {}); if (id) openRecord(id, true); return }
    const card = e.target.closest('.db-card'); if (card) openRecord(card.dataset.rid)
  })
  boardEl.addEventListener('keydown', e => { const card = e.target.closest('.db-card'); if (card && e.key === 'Enter') openRecord(card.dataset.rid) })
  let dragId = null
  boardEl.addEventListener('dragstart', e => { const c = e.target.closest('.db-card'); if (!c) return; dragId = c.dataset.rid; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId) } catch {} c.classList.add('dragging') })
  boardEl.addEventListener('dragend', () => { dragId = null; boardEl.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); render() })
  boardEl.addEventListener('dragover', e => { const col = e.target.closest('.db-col'); if (!col || !dragId) return; e.preventDefault(); boardEl.querySelectorAll('.drop').forEach(x => x !== col && x.classList.remove('drop')); col.classList.add('drop') })
  boardEl.addEventListener('drop', e => {
    const col = e.target.closest('.db-col'); if (!col || !dragId) return
    e.preventDefault()
    const g = groupField(); if (g) setValue(dragId, g, col.dataset.opt || null)
    dragId = null
  })
  const groupSel = $('#groupby')
  groupSel.onchange = () => { store.set(key('group'), groupSel.value); render() }

  // ---------- Eintrag mit Seite ----------
  let pageTimer = 0
  function openRecord (rid, focusTitle = false) {
    if (rid !== openId) pickOpen = false
    openId = rid
    renderDetail()
    render()
    const r = records.get(rid)?.toJSON()
    if (r) ctx.setQuote(recordTitle(fields(), r), 'rec:' + rid)
    if (focusTitle) detailEl.querySelector('.db-in')?.focus()
  }
  function renderDetail () {
    const m = openId && records.get(openId)
    if (!m) { detailEl.hidden = true; work.classList.remove('has-detail'); openId = null; if (String(ctx.anchor || '').startsWith('rec:')) ctx.setQuote(''); return }
    const r = m.toJSON(); const fs = fields(); const nm = names()
    const ae = active()
    const focused = ae && detailEl.contains(ae) ? ae.dataset.fid : null
    if (focused && focused !== '_page') return // nicht beim Tippen neu zeichnen
    const pageFocused = focused === '_page'
    const sel = pageFocused ? [ae.selectionStart, ae.selectionEnd] : null
    detailEl.hidden = false; work.classList.add('has-detail')
    detailEl.innerHTML = `<div class="row"><b class="db-dtitle">${esc(recordTitle(fs, r))}</b><span class="spacer"></span><button type="button" class="btn ghost small" data-d="close" title="Schließen (Esc)">✕</button></div>
      <div class="db-fields">${fs.map(f => `<label class="small"><span>${TYPE_ICON[f.type]} ${esc(f.name)}</span><span class="db-fv" data-fid="${esc(f.id)}">${editorHtml(f, r[f.id], nm).replace('class="db-in"', `class="db-in" data-fid="${esc(f.id)}"`)}</span>${sugHtml(f, r[f.id])}</label>`).join('')}</div>
      <section class="db-refs" aria-label="Verknüpfte Assets"><span class="small">⧉ Verknüpfte Assets</span>
        <ul class="db-reflist">${refsOf(r).map(refChip).join('')}</ul>
        ${refApi?.search && refsOf(r).length < MAX_REFS ? (pickOpen ? `<div class="db-pick"><input type="search" class="db-pick-q" data-fid="_pick" placeholder="Asset suchen …" aria-label="Asset suchen" autocomplete="off"><ul class="db-pick-list"></ul><button type="button" class="btn ghost small" data-d="pickclose">Fertig</button></div>` : '<button type="button" class="btn ghost small" data-d="pick">+ Asset verknüpfen</button>') : ''}
      </section>
      <label class="small db-page">Seite (Markdown)<textarea data-fid="_page" rows="12" placeholder="Notizen, Beschreibung, Protokoll …">${esc(r._page || '')}</textarea></label>
      <div class="row">${ctx.openPanel ? `<button type="button" class="btn ghost small" data-d="comments">💬 ${(n => n ? (n === 1 ? '1 Kommentar' : n + ' Kommentare') : 'Kommentieren')(ctx.openComments?.().get('rec:' + openId) || 0)}</button>` : ''}<span class="spacer"></span><button type="button" class="btn ghost small danger-text" data-d="del">Eintrag löschen</button></div>`
    if (pageFocused) { const t = detailEl.querySelector('textarea'); t.focus(); t.setSelectionRange(...sel) }
    loadRefs(refsOf(r))
  }
  detailEl.addEventListener('change', e => {
    const fid = e.target.dataset.fid; if (!fid || fid === '_page' || fid === '_pick' || !openId) return
    const f = fields().find(x => x.id === fid); if (!f) return
    setValue(openId, f, e.target.type === 'checkbox' ? e.target.checked : e.target.value)
    e.target.blur()
  })
  detailEl.addEventListener('input', e => {
    if (e.target.dataset.fid === '_pick') { const q = e.target.value.trim(); clearTimeout(pickTimer); pickTimer = setTimeout(() => runPick(q), 200); return }
    if (e.target.dataset.fid !== '_page' || !openId) return
    const id = openId; const v = e.target.value
    clearTimeout(pageTimer)
    pageTimer = setTimeout(() => { const m = records.get(id); if (m) { if (v) m.set('_page', v.slice(0, 50000)); else m.delete('_page') } }, 400)
  })
  detailEl.addEventListener('keydown', e => {
    if (e.key === 'Escape' && e.target.dataset.fid === '_pick') { e.stopPropagation(); pickOpen = false; e.target.blur(); renderDetail(); detailEl.querySelector('[data-d=pick]')?.focus(); return }
    if (e.key === 'Enter' && e.target.dataset.fid === '_pick') { e.preventDefault(); detailEl.querySelector('.db-pick-hit')?.click(); return }
    if (e.key === 'Escape') { openId = null; renderDetail(); render() }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') e.target.blur()
  })
  detailEl.addEventListener('focusout', e => { if (e.target.tagName === 'INPUT' && e.target.type === 'text' && e.target.dataset.fid !== '_pick' && openId) { const f = fields().find(x => x.id === e.target.dataset.fid); if (f) setValue(openId, f, e.target.value) } })
  detailEl.addEventListener('click', e => {
    const b = e.target.closest('[data-d]'); if (!b) return
    if (b.dataset.d === 'close') { openId = null; pickOpen = false; renderDetail(); render() }
    if (b.dataset.d === 'comments') { ctx.openPanel('comments'); return }
    if (b.dataset.d === 'sug') {
      const f = fields().find(x => x.id === b.dataset.fid); const r = records.get(openId)?.toJSON(); if (!f || !r) return
      const cur = listOf(r[f.id]); const v = b.dataset.v
      const next = cur.some(x => x.toLowerCase() === v.toLowerCase()) ? cur.filter(x => x.toLowerCase() !== v.toLowerCase()) : [...cur, v]
      setValue(openId, f, next.join(', ') || null)
      return
    }
    if (b.dataset.d === 'pick') { pickOpen = true; renderDetail(); const q = detailEl.querySelector('.db-pick-q'); q?.focus(); runPick(''); return }
    if (b.dataset.d === 'pickclose') { pickOpen = false; renderDetail(); detailEl.querySelector('[data-d=pick]')?.focus(); return }
    if (b.dataset.d === 'ref' || b.dataset.d === 'unref') {
      e.preventDefault()
      const r = records.get(openId)?.toJSON(); if (!r) return
      const cur = refsOf(r)
      const q = detailEl.querySelector('.db-pick-q')?.value.trim() || ''
      setRefs(openId, b.dataset.d === 'ref' ? [...cur, b.dataset.ref] : cur.filter(x => x !== b.dataset.ref))
      // Fokus bleibt in der Suche bzw. im Bereich; neu zeichnen erzwingen
      detailEl.querySelector('.db-pick-q')?.blur()
      renderDetail()
      if (b.dataset.d === 'ref' && pickOpen) { const inp = detailEl.querySelector('.db-pick-q'); if (inp) { inp.value = q; inp.focus(); runPick(q) } } else detailEl.querySelector('[data-d=pick]')?.focus()
      return
    }
    if (b.dataset.d === 'del') {
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Wirklich löschen? Nochmal klicken'; return }
      records.delete(openId); openId = null; renderDetail(); render()
    }
  })

  // ---------- Werkzeugleiste, Rückgängig ----------
  $('#addrec').onclick = () => { const g = mode === 'board' ? groupField() : null; const id = addRecord(g?.options?.[0] ? { [g.id]: g.options[0] } : {}); if (id) openRecord(id, true) }
  $('#addfield').onclick = e => openFieldPop(null, e.currentTarget)
  if ($('#wer')) $('#wer').onchange = e => { wer = e.target.value; render() }
  const undoBtn = $('#undo'); const redoBtn = $('#redo')
  const syncUndo = () => { undoBtn.disabled = !undo.canUndo(); redoBtn.disabled = !undo.canRedo() }
  undo.on('stack-item-added', syncUndo); undo.on('stack-item-popped', syncUndo)
  undoBtn.onclick = () => undo.undo(); redoBtn.onclick = () => undo.redo()
  work.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); if (e.shiftKey) undo.redo(); else undo.undo() }
  })

  function render () {
    if (editing) { pending = true; return }
    pending = false
    const sf = selectFields(); const g = groupField()
    groupSel.innerHTML = sf.map(f => `<option value="${esc(f.id)}"${f.id === g?.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')
    $('#groupwrap').hidden = mode !== 'board' || sf.length < 2
    const pf = werFeld()
    if (ctx.zeile) {
      $('#werwrap').hidden = !pf
      if (pf) {
        $('#werlabel').textContent = pf.name + ':'
        const da = new Set([...records.values()].map(m => m.get(pf.id)).filter(Boolean))
        if (wer && wer !== '-') da.add(wer)
        const nm = names()
        $('#wer').innerHTML = `<option value="">Alle</option>${[...da].map(id => `<option value="${esc(id)}">${esc(nm[id] || 'Unbekannt')}</option>`).join('')}<option value="-">Niemand</option>`
        $('#wer').value = wer
      } else wer = ''
    }
    if (mode === 'board') renderBoard(); else renderTable()
  }
  // Kommentare zu einem Eintrag (Anker rec:<id>): Bezeichnung, Klick öffnet den Eintrag, Zähler auf den Karten
  ctx.anchorLabel = (a, q) => { const r = String(a).startsWith('rec:') && records.get(a.slice(4))?.toJSON(); return r ? 'Eintrag: ' + recordTitle(fields(), r) : (q || 'Eintrag (gelöscht)') }
  ctx.revealAnchor = a => { const id = String(a).replace(/^rec:/, ''); if (records.get(id)) openRecord(id) }
  ctx.onComments = () => { if (mode === 'board') render(); if (openId) renderDetail() }
  ctx.onView = v => { mode = v === 'board' ? 'board' : 'table'; render() }
  fieldsY.observe(() => { render(); renderDetail() })
  records.observeDeep(() => { render(); if (openId) renderDetail(); if (String(ctx.anchor || '').startsWith('rec:')) { ctx.refreshQuote?.(); ctx.refreshComments?.() } })
  dbpeople.observe(() => render())
  ctx.initView()
  render()
  if (pending) render()
}
