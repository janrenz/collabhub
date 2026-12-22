// Öffentlicher Link: zeigt einen Stand nur zum Lesen. Keine Live-Verbindung, keine Schnittstellen.
import { mdToHtml } from '../shared/markdown.js'
import DOMPurify from 'dompurify'
import { clean } from './purify.js'
import { belebe } from './mdbelebt.js'
import { renderSlide, chapters, tocEntries } from './kinds/slides.js'
import { showValue } from '../shared/dbmodel.js'
import { zeigePraesentation } from './kinds/presenton-view.js'
import { unitHtml, attach } from './kinds/einheit-view.js'
import { computeAll, display, isErr, colName, parseRef, ref, spills } from '../shared/formula.js'
import { byColumn, ruleAt, optionOf } from '../shared/sheetselect.js'
import { formatMap } from '../shared/sheetformat.js'
import { chartData, chartSvg, pivotTable, pivotHtml, scaleLegend } from '../shared/analysis.js'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
// Links öffnen in neuem Tab, ohne Verweis zurück
DOMPurify.addHook('afterSanitizeAttributes', n => { if (n.tagName === 'A') { if (/^#/.test(n.getAttribute('href') || '')) return; n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer') } })

const root = document.getElementById('pub')
let payload = {}
try { payload = JSON.parse(document.getElementById('pub-data')?.textContent || '{}') } catch {}
const { kind, data = {}, alles = false, druck = false } = payload // alles: frühere Fassung im Editor, auch ausgeblendete Folien

function text () {
  root.innerHTML = `<article class="md pub-md">${clean(mdToHtml(data.md || ''))}</article>`
  return belebe(root, druck ? { dunkel: false } : {})
}

// Werte aus Auswahl-Spalten als farbige Marke
function cellHtml (rule, v) {
  const t = v === undefined ? '' : display(v)
  const o = rule && t !== '' && !isErr(v) ? optionOf(rule, t) : null
  return o ? `<span class="db-chip" data-c="${Number(o.c) || 0}">${esc(t)}</span>` : esc(t)
}
function sheet () {
  const raw = data.cells || {}
  let vals = {}
  try { vals = computeAll(raw) } catch {}
  const spilled = new Set()
  for (const [a, rng] of Object.entries(spills(vals))) {
    const [p, q] = String(rng).split(':').map(parseRef)
    if (p && q) for (let r = p[1]; r <= q[1]; r++) for (let c = p[0]; c <= q[0]; c++) if (r !== p[1] || c !== p[0]) spilled.add(ref(c, r))
    void a
  }
  const rules = byColumn(data.selects)
  let cf = new Map()
  try { cf = formatMap(vals, data.formats) } catch {}
  let nc = 1; let nr = 1
  for (const k of [...Object.keys(raw), ...Object.keys(vals)]) { const p = parseRef(k); if (p) { nc = Math.max(nc, p[0] + 1); nr = Math.max(nr, p[1] + 1) } }
  nc = Math.min(nc, 52); nr = Math.min(nr, 2000)
  let h = '<thead><tr><th class="corner"></th>'
  for (let c = 0; c < nc; c++) h += `<th>${colName(c)}</th>`
  h += '</tr></thead><tbody>'
  for (let r = 0; r < nr; r++) {
    h += `<tr><th>${r + 1}</th>`
    for (let c = 0; c < nc; c++) {
      const v = vals[ref(c, r)]
      const f = cf.get(ref(c, r))
      const cls = [typeof v === 'number' ? 'num' : '', isErr(v) ? 'err' : '', spilled.has(ref(c, r)) ? 'spill' : '', f ? 'cf' : '', f?.bold ? 'cf-b' : ''].filter(Boolean).join(' ')
      h += `<td${cls ? ` class="${cls}"` : ''}${f ? ` data-cf="${Number(f.c) || 0}"` : ''}>${cellHtml(ruleAt(rules, c, r), v)}</td>`
    }
    h += '</tr>'
  }
  const views = (Array.isArray(data.views) ? data.views : []).map(v => {
    let body = ''
    try { body = v.kind === 'scale' ? scaleLegend(vals, v) : v.kind === 'chart' ? `<div class="chart-box">${chartSvg(chartData(vals, v), v.type)}</div>` : `<div class="pivot-box">${pivotHtml(pivotTable(vals, v))}</div>` } catch { body = '<p class="muted">Auswertung nicht darstellbar.</p>' }
    return `<section class="card pub-view"><h2>${esc(v.title || (v.kind === 'chart' ? 'Diagramm' : v.kind === 'scale' ? 'Farbskala' : 'Pivot'))}</h2>${body}</section>`
  }).join('')
  root.innerHTML = `<div class="grid-wrap pub-grid"><table class="grid">${h}</tbody></table></div>${views ? `<div class="pub-views">${views}</div>` : ''}`
}

function slides () {
  const list = (Array.isArray(data.slides) ? data.slides : []).filter(s => alles || !s.hidden) // ausgeblendete Folien nicht öffentlich zeigen
  const theme = data.theme || {}
  const rs = (s, i) => renderSlide(s, theme, { nr: i + 1, total: list.length, chapter: chapters(list)[i], toc: s.layout === 'toc' ? tocEntries(list) : null })
  root.innerHTML = list.length
    ? list.map((s, i) => `<div class="stage pub-stage" data-i="${i}">${rs(s, i)}</div>`).join('')
    : '<p class="muted">Keine Folien.</p>'
  const stages = root.querySelectorAll('.pub-stage')
  praesentierKnopf(list.length, (ov, i) => {
    const nr = document.createElement('div')
    nr.className = 'pnr'; nr.textContent = `${i + 1} / ${list.length}`
    ov.replaceChildren(...stages[i].cloneNode(true).childNodes, nr) // schon gezeichnete Folie, kein neues HTML
  })
}

// Knopf „Präsentieren“: Folie für Folie im Vollbild. zeig(ov, i) malt Folie i in das Element ov
function praesentierKnopf (anzahl, zeig) {
  const btn = document.getElementById('pub-present')
  if (!btn) return
  btn.hidden = !anzahl
  btn.onclick = () => {
    if (document.querySelector('.present')) return
    const ov = document.createElement('div')
    ov.className = 'present'
    document.body.append(ov)
    let i = 0
    const show = () => zeig(ov, i)
    const go = d => { i = Math.max(0, Math.min(i + d, anzahl - 1)); show() }
    const key = e => {
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1) }
      if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1) }
      if (e.key === 'Home') { i = 0; show() }
      if (e.key === 'End') { i = anzahl - 1; show() }
      if (e.key === 'Escape') close()
    }
    const vollbild = () => { if (!document.fullscreenElement) close() }
    const close = () => { document.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', vollbild); ov.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); btn.focus() }
    ov.onclick = e => go(e.clientX > innerWidth / 3 ? 1 : -1)
    document.addEventListener('keydown', key)
    document.addEventListener('fullscreenchange', vollbild)
    document.documentElement.requestFullscreen?.().catch(() => {})
    show()
  }
}

async function presenton () {
  const { anzahl, bild, beschreibung } = await zeigePraesentation(root, data, { alles })
  praesentierKnopf(anzahl, async (ov, i) => {
    ov.dataset.i = i
    ov.innerHTML = `<p class="pub-wartet">Folie wird vorbereitet …</p><div class="pnr">${i + 1} / ${anzahl}</div>`
    let src = null
    try { src = await bild(i, true) } catch {}
    if (ov.dataset.i !== String(i)) return // inzwischen weitergeblättert
    const p = ov.querySelector('.pub-wartet')
    if (!src) { p.textContent = 'Diese Folie lässt sich nicht anzeigen.'; return }
    const img = new Image()
    img.className = 'pub-vollbild'; img.alt = beschreibung(i); img.src = src
    p.replaceWith(img)
    if (i + 1 < anzahl) bild(i + 1).catch(() => {}) // nächste vorbereiten
  })
}

function db () {
  const fields = data.fields || [], rows = data.records || []
  const cls = f => f.type === 'number' ? ' class="num"' : ''
  root.innerHTML = `<div class="card pub-db"><table class="dbt"><thead><tr>${fields.map(f => `<th>${esc(f.name)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${fields.map(f => `<td${cls(f)}>${f.type === 'select' && r[f.id] ? `<span class="db-chip">${esc(showValue(f, r[f.id]))}</span>` : esc(showValue(f, r[f.id]))}</td>`).join('')}</tr>`).join('')}</tbody></table>${rows.length ? '' : '<p class="muted">Noch keine Einträge.</p>'}</div>`
}

function einheit () {
  const items = data.items || []
  root.innerHTML = `<article class="lu-doc">${unitHtml(data.title || '', data.meta || {}, items, { lk: alles })}</article>`
  attach(root, id => items.find(b => b.id === id))
}

// Whiteboard: als SVG über das Excalidraw-Bündel (nur lesen, keine Verbindung)
async function board () {
  root.innerHTML = '<p class="muted">Whiteboard wird geladen …</p>'
  window.EXCALIDRAW_ASSET_PATH = `${location.origin}/static/board/`
  const eng = await import(`${location.origin}/static/board/engine.js`)
  const elements = eng.restoreElements(data.elements || [], null, { refreshDimensions: false })
  if (!elements.length) { root.innerHTML = '<p class="muted">Dieses Whiteboard ist leer.</p>'; return }
  const svg = await eng.exportToSvg({ elements, files: data.files || {}, appState: { exportBackground: true, viewBackgroundColor: '#ffffff', exportWithDarkMode: false }, exportPadding: 24 })
  svg.removeAttribute('width'); svg.removeAttribute('height')
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Whiteboard')
  const wrap = document.createElement('div'); wrap.className = 'card pub-board'; wrap.append(svg)
  root.replaceChildren(wrap)
}

// Eigenes Plugin: seine Oberfläche bringt lesen(root, data, { alles }) mit
const ausPlugin = async () => {
  const mod = await import(new URL(payload.web, location.origin).href)
  return mod.lesen(root, data, { alles, esc })
}

let fertig = null // Formeln und Diagramme gezeichnet
try {
  const r = fertig = (payload.web ? ausPlugin : { text, sheet, slides, presenton, db, einheit, board }[kind] || text)()
  if (r?.catch) r.catch(e => { root.innerHTML = `<p class="warn">Konnte nicht angezeigt werden: ${esc(e.message)}</p>` })
} catch (e) {
  root.innerHTML = `<p class="warn">Konnte nicht angezeigt werden: ${esc(e.message)}</p>`
}

// Druckansicht: erst drucken, wenn Bilder und Schriften da sind (höchstens 8 Sekunden warten)
if (druck) {
  document.getElementById('drucken').onclick = () => window.print()
  const geladen = async () => { await fertig?.catch?.(() => {}); await Promise.all([...[...root.querySelectorAll('img')].map(i => i.decode().catch(() => {})), document.fonts?.ready]) }
  Promise.race([geladen(), new Promise(resolve => setTimeout(resolve, 8000))]).then(() => { root.dataset.bereit = '1'; window.print() })
}
