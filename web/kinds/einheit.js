// Lerneinheit: Bearbeiten und Ausprobieren in einem. Die Mitte zeigt die Einheit so, wie Lernende
// (oder Lehrkräfte) sie sehen, Aufgaben lassen sich direkt prüfen. Ein Klick auf Kopf, Abschnitt oder
// Block wählt ihn aus; rechts öffnet der Inspektor seine Felder. Ohne Auswahl zeigt er die Prüfliste.
// Y.Doc: lmeta (Y.Map Kopf), litems (Y.Array von Y.Map: Abschnitt-Köpfe {_k:'abschnitt'} und Blöcke)
import { icon } from '../../shared/icons.js'
import * as Y from 'yjs'
import { esc, store } from '../core.js'
import { TYPES, GROUPS, META, NIVEAUS, LAENDER, fieldsOf, typeName, isTask, newBlock, newSectionId, newBlockId, check, tableText, parseTable, MAX_ITEMS } from '../../shared/lehrmodel.js'
import { blockHtml, attach } from './einheit-view.js'

// Die Mitte zeigt eine der beiden Fassungen; bearbeitet wird immer (Inspektor)
export const VIEWS = [['learn', 'Lernende'], ['teach', 'Lehrkraft']]
export const defaultView = () => 'learn'

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
const MOD = mac ? '⌘' : 'Strg+'
const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
const isEmpty = v => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)
const SECONDARY = ['operator', 'hilfen', 'rueckmeldung', 'material']
const isLk = b => b.typ === 'lehrkraft-hinweis' || b.fuer === 'lehrkraft'

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const metaY = conn.ydoc.getMap('lmeta')
  const itemsY = conn.ydoc.getArray('litems')
  const undo = new Y.UndoManager([metaY, itemsY], { captureTimeout: 600 })
  const base = cfg.embed ? (cfg.base || '') : ''
  const docUrl = `${base}/d/${encodeURIComponent(cfg.docId || '')}`

  work.classList.add('lu-work')
  work.innerHTML = `<nav class="lu-outline" id="luout" aria-label="Gliederung"></nav>
    <div class="lu-main" id="lumain"><article class="lu-doc lu-canvas" id="luview" aria-label="Lerneinheit"></article></div>
    <div class="lu-split" id="lusplit" role="separator" aria-orientation="vertical" aria-label="Breite der rechten Spalte" tabindex="0" title="Ziehen oder Pfeiltasten: Breite ändern, Doppelklick: zurücksetzen"></div>
    <aside class="lu-insp" id="luinsp" aria-label="Bearbeiten"></aside>
    <div class="dropdown-menu lu-pick" id="lupick" hidden role="dialog" aria-label="Block wählen"></div>`
  const outEl = work.querySelector('#luout')
  const mainEl = work.querySelector('#lumain')
  const viewEl = work.querySelector('#luview')
  const insp = work.querySelector('#luinsp')
  const pick = work.querySelector('#lupick')
  // Rechte Spalte (Inspektor): Breite verstellbar und gemerkt
  const split = work.querySelector('#lusplit')
  const W_KEY = 'wk.lu.inspw'; const W_DEF = 380; const W_MIN = 280
  const maxW = () => Math.max(W_MIN, Math.min(900, work.clientWidth - 360))
  function setW (w, save = true) {
    const v = Math.round(Math.max(W_MIN, Math.min(maxW(), Number(w) || W_DEF)))
    insp.style.width = v + 'px'
    split.setAttribute('aria-valuenow', String(v)); split.setAttribute('aria-valuemin', String(W_MIN)); split.setAttribute('aria-valuemax', String(maxW()))
    if (save) store.set(W_KEY, String(v))
  }
  setW(store.get(W_KEY) || W_DEF, false)
  split.addEventListener('pointerdown', e => {
    e.preventDefault(); split.setPointerCapture(e.pointerId); work.classList.add('lu-resizing')
    const right = work.getBoundingClientRect().right
    const move = ev => setW(right - ev.clientX)
    const up = () => { split.removeEventListener('pointermove', move); split.removeEventListener('pointerup', up); split.removeEventListener('pointercancel', up); work.classList.remove('lu-resizing') }
    split.addEventListener('pointermove', move); split.addEventListener('pointerup', up); split.addEventListener('pointercancel', up)
  })
  split.addEventListener('keydown', e => {
    const step = e.shiftKey ? 80 : 20; const cur = insp.getBoundingClientRect().width
    if (e.key === 'ArrowLeft') { e.preventDefault(); setW(cur + step) } else if (e.key === 'ArrowRight') { e.preventDefault(); setW(cur - step) } else if (e.key === 'Home') { e.preventDefault(); setW(W_DEF) }
  })
  split.addEventListener('dblclick', () => setW(W_DEF))
  const druck = cfg.druck
  if (ctx.zeile) {
    ctx.tools.innerHTML = `<button type="button" class="ibtn" id="undo" title="Rückgängig (${MOD}Z)" aria-label="Rückgängig" disabled>${icon('undo')}</button><button type="button" class="ibtn" id="redo" title="Wiederholen" aria-label="Wiederholen" disabled>${icon('redo')}</button><span class="spacer"></span><button type="button" class="btn lu-warnbtn" id="warns" hidden></button>`
  } else ctx.tools.innerHTML = `<button type="button" class="btn small lu-warnbtn" id="warns" hidden></button>
    <button type="button" class="btn ghost small" id="undo" title="Rückgängig (${MOD}Z)" aria-label="Rückgängig" disabled>↶</button><button type="button" class="btn ghost small" id="redo" title="Wiederholen" aria-label="Wiederholen" disabled>↷</button>
    <span class="lu-exp"><button type="button" class="btn small" id="expbtn" aria-haspopup="true" aria-expanded="false" aria-controls="expmenu">Export ▾</button>
    <span class="dropdown-menu" id="expmenu" hidden>
      <a class="btn ghost small" href="${docUrl}/export.yaml" target="_blank" rel="noopener" title="Im offenen Lehrwerk-Format (YAML) herunterladen">YAML (Lehrwerk-Format)</a>
      ${druck
        ? `<a class="btn ghost small" href="${docUrl}/export.pdf?download=1" target="_blank" rel="noopener" title="Arbeitsblatt für Lernende als PDF">PDF für Lernende</a><a class="btn ghost small" href="${docUrl}/export.pdf?fassung=lehrkraft&download=1" target="_blank" rel="noopener" title="Fassung für Lehrkräfte mit Lösungen und Hinweisen">PDF für Lehrkräfte</a>`
        : '<button type="button" class="btn ghost small" disabled title="Der Druckdienst ist auf diesem Server noch nicht eingerichtet">PDF (nicht eingerichtet)</button>'}
    </span></span>`
  const $ = s => ctx.tools.querySelector(s)

  let mode = 'learn'
  let sel = null // 'kopf', Abschnitt- oder Block-ID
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


  // ---------- Mitte: die Einheit, auswählbar ----------
  const currentTitle = () => { const t = work.closest('.app, body')?.querySelector('input.title, span.title'); return (t?.value ?? t?.textContent ?? '').trim() || cfg.title || 'Lerneinheit' }
  let warns = []
  const warnsOf = id => warns.filter(w => w.id === id)
  const bar = (id, label, extra = '', acts = '') => `<div class="lu-xbar">${id === 'kopf' ? '' : `<span class="lu-grip" data-grip="${esc(id)}" title="Ziehen zum Verschieben" aria-hidden="true">⠿</span>`}<span class="lu-xtyp">${esc(label)}</span>${extra}<span class="lu-xacts">${acts}<button type="button" class="btn ghost small" data-act="sel" data-iid="${esc(id)}" aria-label="${esc(label)} bearbeiten" title="Bearbeiten">✎</button></span></div>`
  const moveActs = (id, sec) => `<button type="button" class="btn ghost small" data-act="${sec ? 'sup' : 'up'}" data-iid="${esc(id)}" aria-label="Nach oben" title="Nach oben">↑</button><button type="button" class="btn ghost small" data-act="${sec ? 'sdown' : 'down'}" data-iid="${esc(id)}" aria-label="Nach unten" title="Nach unten">↓</button>${sec ? '' : `<button type="button" class="btn ghost small" data-act="dup" data-iid="${esc(id)}" aria-label="Verdoppeln" title="Verdoppeln">⧉</button>`}<button type="button" class="btn ghost small" data-act="${sec ? 'sdel' : 'del'}" data-iid="${esc(id)}" aria-label="${sec ? 'Abschnitt löschen' : 'Block löschen'}" title="Löschen">✕</button>`
  const warnChip = id => { const n = warnsOf(id).length; return n ? `<span class="lu-chip warn" title="${esc(warnsOf(id).map(w => w.text).join('\n'))}">⚠ ${n}</span>` : '' }
  const insRow = at => `<div class="lu-ins"><button type="button" class="lu-insbtn" data-act="add" data-at="${at}" aria-label="Hier einfügen" title="Block oder Abschnitt einfügen">+</button></div>`

  function kopfView (m) {
    const head = [m.fach, m.stufe ? `Klasse ${m.stufe}` : '', LAENDER[m.land] || '', m.schulart, m.dauer_minuten ? `${m.dauer_minuten} Minuten` : ''].filter(Boolean)
    const ziele = (m.lernziele || []).filter(z => String(z?.text || '').trim())
    return `<header class="lu-head"><p class="lu-kicker">${head.length ? esc(head.join(' · ')) : '<span class="lu-empty">Fach, Klasse, Dauer ergänzen</span>'}</p><h1 id="lu-title">${esc(currentTitle())}</h1>${m.untertitel ? `<p class="lu-sub">${esc(m.untertitel)}</p>` : ''}
      <section class="lu-ziele"><h2>Das lernst du</h2>${ziele.length ? `<ul>${ziele.map(z => `<li>${esc(z.text)}</li>`).join('')}</ul>` : '<p class="lu-empty">Noch keine Lernziele</p>'}</section></header>`
  }
  // Teile der Mitte: je Teil ein Schlüssel (für gezieltes Neuzeichnen) und HTML
  function parts () {
    const m = meta(); const its = items(); const lk = mode === 'teach'
    const zielText = Object.fromEntries((m.lernziele || []).map((z, i) => [z.id || 'z' + (i + 1), z.text]))
    const out = [{ id: 'kopf', sig: JSON.stringify(m) + currentTitle() + warnsOf('kopf').length, html: () => `<div class="lu-x lu-xkopf" data-x="kopf" id="lu-x-kopf">${bar('kopf', 'Kopf', warnChip('kopf'))}${kopfView(m)}</div>` }]
    let n = 0; let task = 0
    if (!its.length || its[0]._k !== 'abschnitt') out.push({ ins: 0 })
    its.forEach((it, i) => {
      if (it._k === 'abschnitt') {
        const nr = it.zusatz ? '+' : String(++n)
        out.push({ id: it.id, sig: JSON.stringify(it) + nr + warnsOf(it.id).length, html: () => `<div class="lu-x lu-xsec${it.zusatz ? ' zusatz' : ''}" data-x="${esc(it.id)}" id="lu-x-${esc(it.id)}">${bar(it.id, 'Abschnitt', warnChip(it.id), moveActs(it.id, true))}<h2 class="lu-sech">${it.zusatz ? '<span class="lu-tag">Weiter üben</span>' : `<span class="lu-num">${nr}</span>`} ${it.titel ? esc(it.titel) : '<span class="lu-empty">Abschnitt ohne Titel</span>'}</h2></div>` })
        out.push({ ins: i + 1 })
        return
      }
      const nr = isTask(it.typ) ? ++task : 0
      const h = it.herkunft?.von
      const chips = `${isLk(it) && it.typ !== 'lehrkraft-hinweis' ? '<span class="lu-chip lkc">nur Lehrkraft</span>' : ''}${h && h !== 'mensch' ? `<span class="lu-chip ki">${h === 'ki' ? 'KI-Entwurf' : 'KI, überarbeitet'}</span>` : ''}${warnChip(it.id)}`
      out.push({
        id: it.id,
        sig: JSON.stringify(it) + nr + mode + warnsOf(it.id).length + JSON.stringify(zielText),
        html: () => {
          let inner = blockHtml(it, { lk, nr, zielText })
          if (!inner || !blockHasContent(inner)) inner = `<div class="lu-b lu-blank"><span class="lu-label">${esc(typeName(it.typ))}</span><p class="lu-empty">Noch leer. Zum Ausfüllen anklicken.</p></div>`
          return `<div class="lu-x${isLk(it) ? ' lk' : ''}${isTask(it.typ) ? ' task' : ''}" data-x="${esc(it.id)}" id="lu-x-${esc(it.id)}">${bar(it.id, (nr ? `Aufgabe ${nr} · ` : '') + typeName(it.typ), chips, moveActs(it.id, false))}${inner}</div>`
        }
      })
      out.push({ ins: i + 1 })
    })
    return out
  }
  const tmp = document.createElement('div')
  function blockHasContent (html) {
    tmp.innerHTML = html
    const t = tmp.textContent.replace(/Aufgabe \d+|Prüfen|Einstieg|Definition|Merke|Lösungsbeispiel|Vorsicht, Denkfalle|Für Lehrkräfte · \w+|Ergebnis:|Häufige Annahme|Richtig ist|Warum/g, '').trim()
    return !!t || !!tmp.querySelector('img, video, audio')
  }
  let lastStruct = ''
  const shown = new Map() // id → sig
  function renderCanvas (force = false) {
    const ps = parts()
    const struct = mode + '|' + ps.map(p => p.id ?? ('+' + p.ins)).join(',')
    if (force || struct !== lastStruct) {
      const scroll = mainEl.scrollTop
      viewEl.innerHTML = ps.map(p => p.ins !== undefined ? insRow(p.ins) : p.html()).join('') + `<div class="lu-end"><button type="button" class="btn small" data-act="add" data-at="${itemsY.length}">+ Block</button><button type="button" class="btn small" data-act="addsec">+ Abschnitt</button></div>`
      shown.clear(); for (const p of ps) if (p.id) shown.set(p.id, p.sig)
      lastStruct = struct
      mainEl.scrollTop = scroll
    } else {
      for (const p of ps) {
        if (!p.id || shown.get(p.id) === p.sig) continue
        const el = viewEl.querySelector(`[data-x="${CSS.escape(p.id)}"]`)
        if (el) { el.outerHTML = p.html(); shown.set(p.id, p.sig) }
      }
    }
    markSel()
  }
  function markSel () {
    for (const el of viewEl.querySelectorAll('.lu-x.sel')) el.classList.remove('sel')
    for (const el of outEl.querySelectorAll('.on')) el.classList.remove('on')
    if (!sel) return
    viewEl.querySelector(`[data-x="${CSS.escape(sel)}"]`)?.classList.add('sel')
    outEl.querySelector(`[data-go="${CSS.escape(sel)}"]`)?.classList.add('on')
  }
  attach(viewEl, id => items().find(b => b.id === id))

  // ---------- Gliederung ----------
  function renderOutline () {
    const its = items(); let n = 0; let t = 0
    const dot = id => warnsOf(id).length ? '<span class="lu-odot" aria-label="mit Hinweisen"></span>' : ''
    const rows = [`<a href="#lu-x-kopf" data-go="kopf" class="lu-o-k">Kopf${dot('kopf')}</a>`]
    for (const it of its) {
      if (it._k === 'abschnitt') { rows.push(`<a draggable="false" href="#lu-x-${esc(it.id)}" data-go="${esc(it.id)}" class="lu-o-s"><span class="lu-o-n">${it.zusatz ? '+' : ++n}</span>${esc(it.titel || 'Abschnitt')}${dot(it.id)}</a>`); continue }
      const task = isTask(it.typ)
      if (task) t++
      rows.push(`<a draggable="false" href="#lu-x-${esc(it.id)}" data-go="${esc(it.id)}" class="lu-o-b${task ? ' task' : ''}${isLk(it) ? ' lk' : ''}">${task ? `<span class="lu-o-t">A${t}</span>` : ''}${esc(typeName(it.typ))}${dot(it.id)}</a>`)
    }
    outEl.innerHTML = rows.join('')
    markSel()
  }
  outEl.addEventListener('click', e => {
    const a = e.target.closest('[data-go]'); if (!a) return
    e.preventDefault()
    if (dragJustEnded) return
    select(a.dataset.go, { scroll: true })
  })


  // ---------- Ziehen und Ablegen (Griff ⠿ am Block, Einträge der Gliederung) ----------
  // Blöcke wandern einzeln, Abschnitte mit ihren Blöcken. Mit Zeiger-Ereignissen statt HTML5-DnD,
  // damit es auch mit Stift und Finger geht.
  let drag = null; let dragJustEnded = false
  function moveRange (i, len, t) {
    if (t >= i && t <= i + len) return false
    const objs = itemsY.toArray().slice(i, i + len).map(m => m.toJSON())
    undo.stopCapturing() // jedes Ablegen ist ein eigener Schritt für Rückgängig
    conn.ydoc.transact(() => { itemsY.delete(i, len); const at = t > i ? t - len : t; objs.forEach((o, k) => insertAt(at + k, o)) })
    return true
  }
  // Ziel unter dem Zeiger: Einfügeposition im Array (vor diesem Index)
  function dropTarget (x, y) {
    const el = document.elementFromPoint(x, y)
    let row = el?.closest?.('#luview [data-x], #luout [data-go]')
    // Zwischen zwei Blöcken (Plus-Zeile, Rand): den nächstgelegenen Block nehmen
    if (!row && el && mainEl.contains(el)) {
      let best = Infinity
      for (const r of viewEl.querySelectorAll(':scope > [data-x]')) { const b = r.getBoundingClientRect(); const d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0; if (d < best) { best = d; row = r } }
    }
    if (!row) return null
    const id = row.dataset.x || row.dataset.go
    const r = row.getBoundingClientRect(); const after = y > r.top + r.height / 2
    let t
    if (id === 'kopf') t = 0
    else { const i = indexOf(id); if (i < 0) return null; t = after ? i + 1 : i }
    if (drag.sec) {
      // Abschnitte nur an Abschnittsgrenzen ablegen
      while (t < itemsY.length && itemsY.get(t).get('_k') !== 'abschnitt') t++
    }
    const mark = t >= itemsY.length ? { id: itemsY.length ? itemsY.get(itemsY.length - 1).get('id') : null, after: true } : { id: itemsY.get(t).get('id'), after: false }
    return { t, mark }
  }
  function showMark (m) {
    for (const el of work.querySelectorAll('.lu-drop-before, .lu-drop-after')) el.classList.remove('lu-drop-before', 'lu-drop-after')
    if (!m?.id) return
    const cls = m.after ? 'lu-drop-after' : 'lu-drop-before'
    viewEl.querySelector(`[data-x="${CSS.escape(m.id)}"]`)?.classList.add(cls)
    outEl.querySelector(`[data-go="${CSS.escape(m.id)}"]`)?.classList.add(cls)
  }
  let scrollTimer = null
  function autoScroll (y) {
    clearInterval(scrollTimer)
    const r = mainEl.getBoundingClientRect(); const edge = 60
    const dy = y < r.top + edge ? -14 : y > r.bottom - edge ? 14 : 0
    if (dy) scrollTimer = setInterval(() => { mainEl.scrollTop += dy }, 16)
  }
  work.addEventListener('pointerdown', e => {
    if (e.button !== 0) return
    const grip = e.target.closest('#luview [data-grip]')
    const orow = !grip && e.target.closest('#luout [data-go]')
    const id = grip?.dataset.grip || (orow && orow.dataset.go !== 'kopf' ? orow.dataset.go : null)
    if (!id) return
    const i = indexOf(id); if (i < 0) return
    const sec = itemsY.get(i).get('_k') === 'abschnitt'
    drag = { id, i, len: sec ? sectionEnd(i) - i : 1, sec, x: e.clientX, y: e.clientY, on: false, target: null, pid: e.pointerId }
    e.preventDefault() // kein natives Ziehen von Link oder Text
  })
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return
      drag.on = true; work.classList.add('lu-dragging')
      viewEl.querySelector(`[data-x="${CSS.escape(drag.id)}"]`)?.classList.add('lu-dragged')
      outEl.querySelector(`[data-go="${CSS.escape(drag.id)}"]`)?.classList.add('lu-dragged')
    }
    e.preventDefault()
    drag.target = dropTarget(e.clientX, e.clientY)
    showMark(drag.target && !(drag.target.t >= drag.i && drag.target.t <= drag.i + drag.len) ? drag.target.mark : null)
    autoScroll(e.clientY)
  })
  const endDrag = (e, cancel) => {
    if (!drag || (e && e.pointerId !== drag.pid)) return
    const d = drag; drag = null
    clearInterval(scrollTimer); showMark(null)
    work.classList.remove('lu-dragging')
    for (const el of work.querySelectorAll('.lu-dragged')) el.classList.remove('lu-dragged')
    if (!d.on) return
    dragJustEnded = true; setTimeout(() => { dragJustEnded = false }, 0)
    if (!cancel && d.target && moveRange(d.i, d.len, d.target.t)) select(d.id)
  }
  window.addEventListener('pointerup', e => endDrag(e, false))
  window.addEventListener('pointercancel', e => endDrag(e, true))
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && drag?.on) { e.stopPropagation(); endDrag(null, true) } }, true)

  // ---------- Inspektor ----------
  function overviewHtml () {
    const its = items(); const blocks = its.filter(x => x._k !== 'abschnitt')
    const m = meta()
    const list = warns.length
      ? `<ul class="lu-checklist">${warns.map(w => `<li><button type="button" class="lu-wl" data-go="${esc(w.id)}">${esc(w.text)}<span class="lu-muted"> · ${esc(w.id === 'kopf' ? 'Kopf' : whereOf(w.id))}</span></button></li>`).join('')}</ul>`
      : '<p class="lu-ok">✓ Alles Nötige ist ausgefüllt.</p>'
    return `<div class="lu-ih"><h2>Überblick</h2></div>
      <p class="lu-muted">Klicke in der Einheit auf einen Block, um ihn hier zu bearbeiten. Aufgaben kannst du dort direkt ausprobieren. Oben schaltest du zwischen der Fassung für Lernende und für Lehrkräfte um.</p>
      <dl class="lu-stats"><div><dt>Abschnitte</dt><dd>${its.length - blocks.length}</dd></div><div><dt>Blöcke</dt><dd>${blocks.length}</dd></div><div><dt>Aufgaben</dt><dd>${blocks.filter(b => isTask(b.typ)).length}</dd></div><div><dt>Minuten</dt><dd>${esc(m.dauer_minuten ?? '–')}</dd></div></dl>
      <h3>Prüfliste${warns.length ? ` <span class="lu-chip warn">${warns.length}</span>` : ''}</h3>${list}
      <div class="lu-iacts"><button type="button" class="btn small" data-act="selkopf">Kopf bearbeiten</button><button type="button" class="btn small" data-act="addsec">+ Abschnitt</button></div>`
  }
  function whereOf (id) {
    const its = items(); const i = its.findIndex(x => x.id === id); if (i < 0) return ''
    const it = its[i]
    if (it._k === 'abschnitt') return 'Abschnitt'
    let t = 0; for (let k = 0; k <= i; k++) if (its[k]._k !== 'abschnitt' && isTask(its[k].typ)) t++
    return isTask(it.typ) ? `Aufgabe ${t}` : typeName(it.typ)
  }
  const warnInner = id => { const l = warnsOf(id); return l.length ? `<div class="lu-warn"><ul>${l.map(w => `<li>${esc(w.text)}</li>`).join('')}</ul></div>` : '' }
  const warnList = id => `<div class="lu-iwarn" data-w="${esc(id)}" role="status">${warnInner(id)}</div>`
  // Beim Tippen bleibt das Formular stehen; nur die Hinweise darin auffrischen
  const refreshInspWarn = () => { const el = insp.querySelector('.lu-iwarn'); if (el) el.innerHTML = warnInner(el.dataset.w) }
  const ihead = (title, sub = '') => `<div class="lu-ih"><h2>${esc(title)}</h2>${sub}<button type="button" class="btn ghost small lu-iclose" data-act="desel" aria-label="Auswahl aufheben" title="Schließen (Esc)">✕</button></div>`
  function kopfForm (m) {
    const f = k => META.find(x => x.k === k)
    return `${ihead('Kopf', '<span class="lu-muted">Fach, Stufe, Lernziele</span>')}${warnList('kopf')}
      <div class="lu-grid">${['fach', 'stufe', 'land', 'schulart', 'dauer_minuten'].map(k => fieldHtml('kopf', f(k), m[k], k)).join('')}</div>
      ${fieldHtml('kopf', f('untertitel'), m.untertitel, 'untertitel')}
      ${fieldHtml('kopf', f('lernziele'), m.lernziele, 'lernziele')}
      <details class="lu-more"><summary>Weitere Angaben</summary>${['schlagworte', 'voraussetzungen', 'lehrplan', 'autorinnen', 'lizenz'].map(k => fieldHtml('kopf', f(k), m[k], k)).join('')}</details>`
  }
  function secForm (it) {
    return `${ihead('Abschnitt')}${warnList(it.id)}
      <div class="lu-f wide"><label class="lu-l" for="${fid(it.id, 'titel')}">Titel <span class="lu-req" title="Pflichtfeld">*</span></label><input id="${fid(it.id, 'titel')}" data-iid="${esc(it.id)}" data-path="titel" data-t="str" value="${esc(it.titel || '')}" placeholder="z. B. Erarbeitung"></div>
      <label class="lu-cb" title="Freiwillige Zusatzübungen nach dem Kern der Einheit"><input type="checkbox" data-act="zusatz" data-iid="${esc(it.id)}"${it.zusatz ? ' checked' : ''}> Weiter üben (freiwillige Zusatzübungen)</label>
      <div class="lu-iacts">${moveActs(it.id, true)}<button type="button" class="btn small" data-act="add" data-at="${indexOf(it.id) + 1}">+ Block hier</button></div>`
  }
  function blockForm (b) {
    const fields = fieldsOf(b.typ)
    const iid = b.id
    const ziele = (meta().lernziele || []).filter(z => z && (z.text || z.id))
    const zchips = ziele.length ? `<div class="lu-f wide"><span class="lu-l">Lernziele</span><span class="lu-ziele-e" role="group" aria-label="Lernziele dieses Blocks">${ziele.map((z, i) => { const zid = z.id || 'z' + (i + 1); const on = (b.ziele || []).includes(zid); return `<label class="lu-zchip${on ? ' on' : ''}" title="${esc(z.text || '')}"><input type="checkbox" data-act="ziel" data-iid="${esc(iid)}" value="${esc(zid)}"${on ? ' checked' : ''}>${esc(zid)}</label>` }).join('')}</span></div>` : ''
    const h = b.herkunft?.von
    const origin = h && h !== 'mensch' ? `<span class="lu-chip ki" title="${esc([b.herkunft.autor, b.herkunft.modell].filter(Boolean).join(' · '))}">${h === 'ki' ? 'KI-Entwurf' : 'KI, überarbeitet'}</span>` : ''
    let body
    if (!fields) body = `<div class="lu-f wide"><label class="lu-l" for="${fid(iid, '_raw')}">Inhalt (JSON; dieser Typ wird im Lernportal interaktiv)</label><textarea id="${fid(iid, '_raw')}" class="mono" rows="10" data-iid="${esc(iid)}" data-path="_raw" data-t="raw">${esc(JSON.stringify(Object.fromEntries(Object.entries(b).filter(([k]) => !['id', 'typ', 'ziele', 'niveau', 'fuer', 'herkunft'].includes(k))), null, 2))}</textarea></div>`
    else {
      const one = fd => fd.t === 'table' ? fieldHtml(iid, fd, tableText(b), '_tabelle') : fieldHtml(iid, fd, b[fd.k], fd.k)
      // Aufgaben: Auftrag und die eigentlichen Felder zuerst, Hilfen, Rückmeldung und Material darunter
      const extra = isTask(b.typ) ? fields.filter(fd => SECONDARY.includes(fd.k)) : []
      const main = fields.filter(fd => !extra.includes(fd))
      body = main.map(one).join('') + (extra.length ? `<details class="lu-more"${extra.some(fd => !isEmpty(b[fd.k])) ? ' open' : ''}><summary>Hilfen, Rückmeldung, Material</summary>${extra.map(one).join('')}</details>` : '')
    }
    const nrTxt = isTask(b.typ) ? whereOf(iid) + ' · ' : ''
    return `${ihead(nrTxt + typeName(b.typ), origin)}${warnList(iid)}
      <div class="lu-body">${body}</div>
      <details class="lu-more"${b.niveau || b.fuer || (b.ziele || []).length ? ' open' : ''}><summary>Einstellungen</summary>
        <div class="lu-grid"><div class="lu-f"><label class="lu-l" for="${fid(iid, 'niveau')}">Niveau</label><select id="${fid(iid, 'niveau')}" data-iid="${esc(iid)}" data-path="niveau" data-t="enum"><option value="">–</option>${Object.entries(NIVEAUS).map(([k, l]) => `<option value="${k}"${b.niveau === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        ${b.typ !== 'lehrkraft-hinweis' ? `<div class="lu-f bool"><label class="lu-cb" title="Nur in der Fassung für Lehrkräfte zeigen"><input type="checkbox" data-act="fuer" data-iid="${esc(iid)}"${b.fuer === 'lehrkraft' ? ' checked' : ''}> nur für Lehrkräfte</label></div>` : ''}</div>
        ${zchips}
      </details>
      <div class="lu-iacts">${moveActs(iid, false)}</div>`
  }
  function renderInspector () {
    const a = document.activeElement
    const keep = a && insp.contains(a) && a.dataset?.path ? { iid: a.dataset.iid, path: a.dataset.path, value: a.type === 'checkbox' ? null : a.value, s: a.selectionStart, e: a.selectionEnd } : null
    const scroll = insp.scrollTop
    const it = sel && sel !== 'kopf' ? items().find(x => x.id === sel) : null
    if (sel && sel !== 'kopf' && !it) sel = null
    work.classList.toggle('lu-has-sel', !!sel)
    insp.innerHTML = !sel ? overviewHtml() : sel === 'kopf' ? kopfForm(meta()) : it._k === 'abschnitt' ? secForm(it) : blockForm(it)
    for (const t of insp.querySelectorAll('textarea')) grow(t)
    if (keep) {
      const el = insp.querySelector(`[data-iid="${CSS.escape(keep.iid)}"][data-path="${CSS.escape(keep.path)}"]`)
      if (el) { if (keep.value !== null && el.value !== keep.value) el.value = keep.value; el.focus({ preventScroll: true }); try { if (keep.s != null) el.setSelectionRange(keep.s, keep.e) } catch {} }
    }
    insp.scrollTop = scroll
  }
  const grow = t => { t.style.height = 'auto'; t.style.height = Math.min(420, t.scrollHeight + 2) + 'px' }

  function select (id, { scroll = false, focus = false } = {}) {
    const changed = sel !== id
    sel = id || null
    if (changed) { renderInspector(); insp.scrollTop = 0 }
    markSel()
    if (scroll && sel) viewEl.querySelector(`[data-x="${CSS.escape(sel)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (focus) insp.querySelector('input:not([type=checkbox]), textarea, select')?.focus({ preventScroll: true })
  }

  // ---------- Warnungen ----------
  function refreshWarnings () {
    warns = check(meta(), items())
    const b = $('#warns'); b.hidden = !warns.length; b.innerHTML = `⚠ ${warns.length}<span class="nur-breit"> ${warns.length === 1 ? 'Hinweis' : 'Hinweise'}</span>`
    b.title = 'Prüfliste zeigen'
  }
  $('#warns').onclick = () => select(null)

  // ---------- Eingaben im Inspektor ----------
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
  insp.addEventListener('input', e => { if (e.target.dataset?.path) onInput(e.target); if (e.target.tagName === 'TEXTAREA') grow(e.target) })
  insp.addEventListener('change', e => {
    const el = e.target
    if (el.dataset.act === 'ziel') { const cur = new Set(getTop(el.dataset.iid, 'ziele') || []); if (el.checked) cur.add(el.value); else cur.delete(el.value); setTop(el.dataset.iid, 'ziele', [...cur]); renderInspector(); return }
    if (el.dataset.act === 'fuer') { setTop(el.dataset.iid, 'fuer', el.checked ? 'lehrkraft' : undefined); return }
    if (el.dataset.act === 'zusatz') { setTop(el.dataset.iid, 'zusatz', el.checked ? true : undefined); return }
    if (el.type === 'checkbox' || el.tagName === 'SELECT') onInput(el)
  })

  // ---------- Aktionen (Mitte und Inspektor) ----------
  function act (b) {
    const a = b.dataset.act; const iid = b.dataset.iid
    if (a === 'add') return openPicker(+b.dataset.at, b)
    if (a === 'addsec') return addSection(itemsY.length)
    if (a === 'sel') return select(iid, { focus: true })
    if (a === 'selkopf') return select('kopf', { scroll: true, focus: true })
    if (a === 'desel') return select(null)
    if (a === 'row-add' || a === 'row-del' || a === 'row-up') {
      const [top, ...rest] = b.dataset.path.split('.')
      const root = clone(getTop(iid, top))
      let arr = root; for (const k of rest) arr = arr?.[k]
      const list = Array.isArray(arr) ? arr : []
      if (a === 'row-add') list.push(b.dataset.path.endsWith('optionen') ? { text: '' } : {})
      if (a === 'row-del') list.splice(+b.dataset.i, 1)
      if (a === 'row-up') { const k = +b.dataset.i; if (k > 0) [list[k - 1], list[k]] = [list[k], list[k - 1]] }
      if (rest.length) { let o = root; for (const k of rest.slice(0, -1)) o = o[k]; o[rest.at(-1)] = list; setTop(iid, top, root) } else setTop(iid, top, list)
      // Leere neue Zeile muss sichtbar bleiben, auch wenn sie noch leer ist
      if (a === 'row-add' && !rest.length && !list.length) setTop(iid, top, [{}])
      renderInspector()
      if (a === 'row-add') insp.querySelector(`[data-path^="${CSS.escape(b.dataset.path)}.${list.length - 1}."]`)?.focus()
      return
    }
    const i = iid ? indexOf(iid) : -1
    if (i < 0) return
    undo.stopCapturing() // Verschieben, Verdoppeln, Löschen: eigener Schritt, sonst nimmt Rückgängig das Tippen davor mit zurück
    if (a === 'up' && i > 0) return moveItem(i, i - 1)
    if (a === 'down' && i < itemsY.length - 1) return moveItem(i, i + 1)
    if (a === 'dup') { const o = itemsY.get(i).toJSON(); const id = newBlockId(); insertAt(i + 1, { ...o, id }); return select(id, { scroll: true }) }
    if (a === 'del' || a === 'sdel') {
      if (b.dataset.armed !== '1') {
        const label = b.getAttribute('aria-label')
        b.dataset.armed = '1'; b.textContent = a === 'sdel' ? 'Mit Blöcken löschen?' : 'Löschen?'; b.setAttribute('aria-label', b.textContent); b.classList.add('danger')
        setTimeout(() => { if (b.isConnected) { b.dataset.armed = ''; b.textContent = '✕'; b.setAttribute('aria-label', label); b.classList.remove('danger') } }, 3000)
        return
      }
      if (sel === iid) select(null)
      if (a === 'del') itemsY.delete(i, 1); else itemsY.delete(i, sectionEnd(i) - i)
      return
    }
    if (a === 'sup' || a === 'sdown') {
      const end = sectionEnd(i)
      const block = itemsY.toArray().slice(i, end).map(m => m.toJSON())
      let target
      if (a === 'sup') { let p = i - 1; while (p > 0 && itemsY.get(p).get('_k') !== 'abschnitt') p--; if (i === 0) return; target = Math.max(0, p) } else { if (end >= itemsY.length) return; target = sectionEnd(end) - block.length }
      conn.ydoc.transact(() => { itemsY.delete(i, block.length); block.forEach((o, k) => insertAt(target + k, o)) })
    }
  }
  viewEl.addEventListener('click', e => {
    const b = e.target.closest('[data-act]')
    if (b && viewEl.contains(b)) { act(b); return }
    if (dragJustEnded) return
    // Klick irgendwo in einen Block wählt ihn; Aufgaben bleiben dabei bedienbar
    const x = e.target.closest('[data-x]')
    if (x && x.dataset.x !== sel) select(x.dataset.x)
  })
  insp.addEventListener('click', e => {
    const w = e.target.closest('[data-go]'); if (w) return select(w.dataset.go, { scroll: true, focus: true })
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT') return
    act(b)
  })
  function addSection (at) {
    const id = newSectionId()
    insertAt(at, { _k: 'abschnitt', id, titel: '' })
    select(id, { scroll: true, focus: true })
  }

  // ---------- Block wählen ----------
  let pickAt = 0
  pick.innerHTML = `<input class="lu-psearch" type="search" placeholder="Blocktyp suchen …" aria-label="Blocktyp suchen"><div class="lu-pgrid">
    <div class="lu-pg"><p class="lu-muted">Gliederung</p><button type="button" class="lu-pt" data-typ="_abschnitt">Abschnitt</button></div>
    ${Object.entries(GROUPS).map(([g, gl]) => `<div class="lu-pg"><p class="lu-muted">${esc(gl)}</p>${Object.entries(TYPES).filter(([, d]) => d[1] === g).map(([k, d]) => `<button type="button" class="lu-pt" data-typ="${esc(k)}">${esc(d[0])}</button>`).join('')}</div>`).join('')}</div>`
  const psearch = pick.querySelector('.lu-psearch')
  function openPicker (at, anchor) {
    pickAt = at
    pick.hidden = false
    psearch.value = ''; filterPick()
    const r = anchor.getBoundingClientRect(); const w = work.getBoundingClientRect()
    pick.style.left = Math.max(8, Math.min(r.left - w.left - 20, w.width - pick.offsetWidth - 8)) + 'px'
    const below = r.bottom - w.top + 4
    pick.style.top = (below + pick.offsetHeight > w.height - 8 ? Math.max(8, r.top - w.top - pick.offsetHeight - 4) : below) + 'px'
    psearch.focus()
  }
  function filterPick () {
    const q = psearch.value.trim().toLowerCase()
    for (const b of pick.querySelectorAll('.lu-pt')) b.hidden = !!q && !b.textContent.toLowerCase().includes(q)
    for (const g of pick.querySelectorAll('.lu-pg')) g.hidden = ![...g.querySelectorAll('.lu-pt')].some(b => !b.hidden)
  }
  psearch.addEventListener('input', filterPick)
  psearch.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pick.querySelector('.lu-pt:not([hidden])')?.click() } })
  pick.addEventListener('click', e => {
    const b = e.target.closest('[data-typ]'); if (!b) return
    pick.hidden = true
    if (b.dataset.typ === '_abschnitt') return addSection(pickAt)
    const nb = newBlock(b.dataset.typ)
    insertAt(pickAt, nb)
    select(nb.id, { scroll: true, focus: true })
  })
  const expMenu = $('#expmenu'); const expBtn = $('#expbtn')
  const closeExp = () => { expMenu.hidden = true; expBtn.setAttribute('aria-expanded', 'false') }
  if (expBtn) expBtn.onclick = () => { expMenu.hidden = !expMenu.hidden; expBtn.setAttribute('aria-expanded', String(!expMenu.hidden)) }
  expMenu?.addEventListener('click', e => { if (e.target.closest('a')) closeExp() })
  document.addEventListener('mousedown', e => {
    if (!pick.hidden && !pick.contains(e.target) && !e.target.closest('[data-act="add"]')) pick.hidden = true
    if (expMenu && !expMenu.hidden && !e.target.closest('.lu-exp')) closeExp()
  })
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    if (!pick.hidden) { pick.hidden = true; return }
    if (expMenu && !expMenu.hidden) { closeExp(); expBtn.focus(); return }
    if (sel && (work.contains(document.activeElement) || document.activeElement === document.body)) select(null)
  })
  work.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); if (e.shiftKey) undo.redo(); else undo.undo() }
  })

  // ---------- Rückgängig ----------
  const undoBtn = $('#undo'); const redoBtn = $('#redo')
  const syncUndo = () => { undoBtn.disabled = !undo.canUndo(); redoBtn.disabled = !undo.canRedo() }
  undo.on('stack-item-added', syncUndo); undo.on('stack-item-popped', syncUndo)
  undoBtn.onclick = () => undo.undo(); redoBtn.onclick = () => undo.redo()

  // ---------- Ansichten, Beobachten ----------
  function render () {
    refreshWarnings()
    renderOutline()
    renderCanvas()
    renderInspector()
  }
  ctx.onView = v => {
    // Früher gab es die Ansicht „Bearbeiten“; gespeicherte Wahl auf „Lernende“ umlenken
    if (!['learn', 'teach'].includes(v)) { document.querySelector('.seg [data-view="learn"]')?.click(); v = 'learn' }
    mode = v
    work.dataset.lu = mode
    renderCanvas(true)
  }
  let t = null
  const later = () => { clearTimeout(t); t = setTimeout(render, 200) }
  const onChange = (evs, tr) => {
    // Eigene Eingaben stehen schon im Inspektor: nur Mitte, Gliederung und Hinweise auffrischen
    if (tr.local && tr.origin !== undo) { refreshWarnings(); renderOutline(); renderCanvas(); if (!insp.contains(document.activeElement) || !sel) renderInspector(); else refreshInspWarn(); return }
    later()
  }
  metaY.observeDeep(onChange)
  itemsY.observeDeep(onChange)
  work.closest('.app, body')?.querySelector('input.title')?.addEventListener('input', () => { const h = viewEl.querySelector('#lu-title'); if (h) h.textContent = currentTitle() })
  ctx.initView()
  render()
}
