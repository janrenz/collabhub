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
const { kind, data = {}, alles = false, druck = false, pdf = false } = payload // alles: frühere Fassung im Editor, auch ausgeblendete Folien

function text () {
  root.innerHTML = `<article class="md pub-md">${clean(mdToHtml(data.md || ''))}</article>`
  return belebe(root, druck || pdf ? { dunkel: false } : {})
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

// Mitschrift: nur für Angemeldete (frühere Fassung, PDF), einen öffentlichen Link gibt es nicht
function transkript () {
  const g = data.gruppen || []
  root.innerHTML = `<div class="pub-tk">${g.map(x => `<section><h2>${esc(x.name)} <span>${esc(x.zeit)}</span></h2><p>${esc(x.texte.join(' '))}</p></section>`).join('') || '<p class="muted">Noch keine Mitschrift.</p>'}</div>`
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

// Whiteboard für Workshops: Der Server hat es schon als SVG gezeichnet. Hier nur prüfen und einsetzen.
const SVG_NAMEN = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'image', 'use', 'defs', 'clipPath', 'title', 'a'])
export function tafelSvg (roh) {
  const svg = new DOMParser().parseFromString(String(roh || ''), 'image/svg+xml').documentElement
  if (svg.localName !== 'svg') throw new Error('Das Bild ist beschädigt.')
  for (const n of [...svg.querySelectorAll('*')]) {
    if (!SVG_NAMEN.has(n.localName)) { n.remove(); continue }
    for (const a of [...n.attributes]) {
      const link = a.localName === 'href'; const v = a.value.trim()
      const ok = n.localName === 'a' ? /^https?:/i.test(v) : n.localName === 'use' ? /^#/.test(v) : /^(data:image\/(png|jpeg|gif|webp);|https?:|\/media\/)/i.test(v)
      if (/^on/i.test(a.name) || a.name === 'style' || (link && !ok)) n.removeAttributeNode(a)
    }
    if (n.localName === 'a') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer') }
  }
  return document.importNode(svg, true)
}
async function tafel () {
  const seiten = data.seiten || []
  if (!seiten.length) { root.innerHTML = '<p class="muted">Dieses Whiteboard ist leer.</p>'; return }
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/static/tafel/schriften.css'
  await new Promise(resolve => { css.onload = css.onerror = resolve; document.head.append(css) })
  root.replaceChildren(...seiten.map(s => {
    const svg = tafelSvg(s.svg); svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', s.name || 'Whiteboard'); svg.removeAttribute('aria-labelledby')
    const d = document.createElement('div'); d.className = 'card pub-board'; d.append(svg); return d
  }))
}

// Eigenes Plugin: seine Oberfläche bringt lesen(root, data, { alles }) mit
const ausPlugin = async () => {
  const mod = await import(new URL(payload.web, location.origin).href)
  return mod.lesen(root, data, { alles, esc })
}

// ---------- PDF-Dienst (pdf/server.js) ----------
// Papier je Art: Text und Skill A4 hoch; Tabellen so, dass sie lesbar passen; Folien und Whiteboards füllen die Seite.
const MM = 96 / 25.4
let randlos = false
function papier (breite, hoehe, rand = [20, 20, 18, 20]) { // Millimeter; Rand oben, rechts, unten, links
  const st = document.createElement('style')
  st.textContent = `@page { size: ${breite}mm ${hoehe}mm; margin: ${rand.map(r => r + 'mm').join(' ')}; }`
  document.head.append(st)
}
const RAND = [15, 14, 18, 14]
const BLATT = [[210, 297], [297, 210], [420, 297]] // A4 hoch, A4 quer, A3 quer
const KLEINSTE = 0.6 // kleiner wird Schrift nicht, dann wird die Tabelle in Spaltenblöcke geteilt
const kopfzeile = titel => `<h1 class="pdf-titel">${esc(titel || '')}</h1>`

// Tabelle (Kopf- und Datenzeilen aus <tr>) auf Blätter verteilen. halten: so viele Spalten vorn wiederholen
function tabelleAufPapier (tab, halten = 0) {
  tab.style.width = 'max-content'
  const spalten = [...tab.rows[0]?.cells || []].map(c => c.getBoundingClientRect().width)
  const breite = spalten.reduce((a, b) => a + b, 0)
  const platz = ([w]) => (w - RAND[1] - RAND[3]) * MM
  const blatt = BLATT.find((b, i) => platz(b) / breite >= (i === 0 ? 0.85 : i === 1 ? 0.7 : KLEINSTE)) || BLATT[2]
  papier(...blatt, RAND)
  const faktor = Math.min(1, Math.max(KLEINSTE, platz(blatt) / breite))
  const voll = platz(blatt) / faktor
  if (breite <= voll + 1) { tab.style.zoom = faktor; return }
  const vorn = spalten.slice(0, halten).reduce((a, b) => a + b, 0)
  const wieder = vorn < voll / 3 ? halten : 0
  const bloecke = []
  let block = []; let w = 0
  spalten.forEach((b, i) => {
    const kopf = bloecke.length && wieder ? vorn : 0
    if (block.length && w + b + kopf > voll) { bloecke.push(block); block = []; w = 0 }
    block.push(i); w += b
  })
  if (block.length) bloecke.push(block)
  const teile = bloecke.map((bl, n) => {
    const t = tab.cloneNode(true)
    const zeigen = new Set([...(n ? Array.from({ length: wieder }, (_, i) => i) : []), ...bl])
    for (const r of t.rows) [...r.cells].forEach((c, i) => { if (!zeigen.has(i)) c.remove() })
    t.style.zoom = faktor
    const d = document.createElement('section'); d.className = 'pdf-block'
    d.innerHTML = `<p class="pdf-teil">Spalten, Teil ${n + 1} von ${bloecke.length}</p>`
    d.append(t); return d
  })
  tab.replaceWith(...teile)
}

const PDF = {
  text () { papier(210, 297); return text() },
  skill () {
    papier(210, 297)
    root.innerHTML = `<article class="md pub-md">${data.name && !/^\s*# /.test(data.md || '') ? `<h1>${esc(data.name)}</h1>` : ''}${data.beschreibung ? `<p class="pdf-zusatz">${esc(data.beschreibung)}</p>` : ''}${clean(mdToHtml(data.md || ''))}${data.dateien?.length ? `<h2>Weitere Dateien</h2><ul>${data.dateien.map(d => `<li><code>${esc(d)}</code></li>`).join('')}</ul>` : ''}</article>`
    return belebe(root, { dunkel: false })
  },
  async sheet () {
    sheet()
    const tab = root.querySelector('table.grid'); const auswertungen = root.querySelector('.pub-views')
    // Ohne Spaltenbuchstaben und Zeilennummern; besteht die erste Zeile nur aus Text, steht sie auf jeder Seite
    tab.tHead.remove()
    for (const r of tab.rows) r.cells[0].remove()
    while (tab.rows.length > 1 && ![...tab.rows[tab.rows.length - 1].cells].some(c => c.textContent.trim())) tab.deleteRow(-1)
    const erste = tab.rows[0]; const zellen = [...erste?.cells || []].filter(c => c.textContent.trim())
    if (tab.rows.length > 2 && zellen.length > 1 && zellen.every(c => !c.classList.contains('num'))) {
      const kopf = tab.createTHead(); kopf.append(erste)
      for (const c of [...erste.cells]) { const th = document.createElement('th'); th.scope = 'col'; th.innerHTML = c.innerHTML; for (const a of ['class', 'data-cf']) if (c.hasAttribute(a)) th.setAttribute(a, c.getAttribute(a)); c.replaceWith(th) }
    }
    root.innerHTML = kopfzeile(titel); root.append(tab); if (auswertungen) root.append(auswertungen)
    await document.fonts?.ready
    if (tab.textContent.trim()) tabelleAufPapier(tab, 1); else { papier(210, 297, RAND); tab.replaceWith(leer('Diese Tabelle ist leer.')) }
  },
  async db () {
    db()
    const tab = root.querySelector('table'); const seiten = data.seiten || []; const zeilen = (data.records || []).length
    root.innerHTML = kopfzeile(titel); root.append(tab)
    if (!zeilen) root.append(leer('Noch keine Einträge.'))
    if (seiten.length) root.insertAdjacentHTML('beforeend', `<section class="pdf-seiten"><h2>Seiten der Einträge</h2>${seiten.map(s => `<article class="md"><h3>${esc(s.titel)}</h3>${clean(mdToHtml(s.md))}</article>`).join('')}</section>`)
    await belebe(root, { dunkel: false })
    await document.fonts?.ready
    tabelleAufPapier(tab, 1)
  },
  transkript () { papier(210, 297); transkript(); root.insertAdjacentHTML('afterbegin', kopfzeile(titel)) },
  slides () {
    randlos = true; papier(338.667, 190.5, [0, 0, 0, 0])
    slides()
    root.innerHTML = [...root.querySelectorAll('.slide')].map(s => `<div class="pdf-folie">${s.outerHTML}</div>`).join('') || leer('Keine Folien.').outerHTML
  },
  async presenton () {
    randlos = true; papier(338.667, 190.5, [0, 0, 0, 0])
    const eng = await import(`${location.origin}/static/presenton-engine/engine.js`)
    Object.assign(eng.bridge, { assetBase: `${location.origin}/static/presenton`, fetchBytes: null, media: null, template: data.template })
    const vorlage = await eng.loadTemplate(data.template).catch(() => ({ fonts: {} }))
    root.innerHTML = data.slides?.length ? '' : leer('Keine Folien.').outerHTML
    for (const [i, s] of (data.slides || []).entries()) {
      const c = await eng.captureSlide({ layout: s.ui, template: data.template, fonts: vorlage.fonts, slideId: `pdf-${i}`, index: i, klasse: data.klasse, jubilaeum: data.jubilaeum }, { textlage: true, pixelRatio: 2, type: 'image/jpeg' })
      // Der Text liegt unter dem Folienbild: nicht zu sehen, aber zu markieren, zu suchen und vorzulesen
      const zeilen = c.texts.flatMap(b => b.lines.filter(l => l.w > 0 && l.runs.length).map(l => `<text x="${l.x}" y="${l.y + l.h * 0.8}" font-size="${l.runs[0].size}" textLength="${l.w}" lengthAdjust="spacingAndGlyphs"${b.rotation ? ` transform="rotate(${Number(b.rotation)} ${b.x} ${b.y})"` : ''}>${esc(l.runs.map(r => r.text).join(''))}</text>`)).join('')
      const f = document.createElement('div'); f.className = 'pdf-folie'
      f.innerHTML = `<svg viewBox="0 0 ${eng.SLIDE_W} ${eng.SLIDE_H}" font-family="sans-serif">${zeilen}</svg><img alt="" src="${c.image}">`
      root.append(f)
    }
  },
  async board () {
    randlos = true
    await board()
    const svg = root.querySelector('svg')
    if (!svg) { papier(297, 210, RAND); return }
    const { width: w, height: h } = svg.viewBox.baseVal
    // A4, bei großen Boards A3 (Vektoren, also beliebig vergrößerbar)
    const lang = Math.max(w, h) > 2200 ? 420 : 297; const kurz = lang === 420 ? 297 : 210
    papier(...(w >= h ? [lang, kurz] : [kurz, lang]), [8, 8, 8, 8])
    svg.style.cssText = `display:block;width:100%;height:${(w >= h ? kurz : lang) - 17}mm`
    root.replaceChildren(svg)
  },
  // Erst das ganze Whiteboard, danach jeder Rahmen auf einer eigenen Seite
  async tafel () {
    randlos = true
    await tafel()
    const seiten = [...root.querySelectorAll('svg')]
    if (!seiten.length) { papier(297, 210, RAND); return }
    const gross = Math.max(data.seiten[0].breite, data.seiten[0].hoehe) > 2600
    const [breit, hoch] = [gross ? 420 : 297, gross ? 297 : 210]
    const quer = data.seiten[0].breite >= data.seiten[0].hoehe
    const [w, h] = quer ? [breit, hoch] : [hoch, breit]
    papier(w, h, [8, 8, 8, 8])
    root.replaceChildren(...seiten.map(svg => { svg.style.cssText = `display:block;width:100%;height:${h - 17}mm`; const d = document.createElement('div'); d.className = 'pdf-tafel'; d.append(svg); return d }))
  },
  deckblatt () {
    papier(210, 297)
    const zeile = e => `<tr><td>${esc(e.titel)}<small>${esc(e.art)}</small></td><td class="num">${e.seite}</td></tr>`
    const gruppen = Map.groupBy ? Map.groupBy(data.inhalt, e => e.ordner) : data.inhalt.reduce((m, e) => m.set(e.ordner, [...(m.get(e.ordner) || []), e]), new Map())
    root.innerHTML = `<article class="pdf-deck"><h1>${esc(data.titel)}</h1>${data.beschreibung ? `<p class="pdf-zusatz">${esc(data.beschreibung)}</p>` : ''}
      <p class="pdf-angaben">${data.besitzt ? `${esc(data.besitzt)} · ` : ''}Stand ${esc(data.am)}</p>
      ${data.inhalt.length ? `<h2>Inhalt</h2><table>${[...gruppen].map(([o, es]) => `${gruppen.size > 1 || o ? `<tr class="ord"><th colspan="2" scope="colgroup">${esc(o || 'Direkt im Projekt')}</th></tr>` : ''}${es.map(zeile).join('')}`).join('')}</table>` : ''}
      ${data.ohne.length ? `<h2>Nicht enthalten</h2><ul>${data.ohne.map(e => `<li>${esc(e.titel)} (${esc(e.art)}): ${esc(e.grund)}</li>`).join('')}</ul>` : ''}</article>`
  }
}
const titel = payload.titel || ''
function leer (t) { const p = document.createElement('p'); p.className = 'pdf-leer'; p.textContent = t; return p }

let fertig = null // Formeln und Diagramme gezeichnet
let misslungen = ''
try {
  const ansicht = payload.web ? ausPlugin : pdf ? PDF[kind] || (() => { throw new Error('Für diese Art gibt es keine Ansicht') }) : { text, sheet, slides, presenton, db, einheit, board, tafel, transkript }[kind] || text
  if (pdf && payload.web) papier(210, 297)
  const r = fertig = ansicht()
  if (r?.catch) r.catch(e => { misslungen = e.message; root.innerHTML = `<p class="warn">Konnte nicht angezeigt werden: ${esc(e.message)}</p>` })
} catch (e) {
  misslungen = e.message
  root.innerHTML = `<p class="warn">Konnte nicht angezeigt werden: ${esc(e.message)}</p>`
}

// Erst drucken, wenn Bilder und Schriften da sind (höchstens so lange warten)
const geladen = async () => { await fertig?.catch?.(() => {}); await Promise.all([...[...root.querySelectorAll('img')].map(i => i.decode().catch(() => {})), document.fonts?.ready]) }
const hoechstens = ms => new Promise(resolve => setTimeout(resolve, ms))
if (druck) {
  document.getElementById('drucken').onclick = () => window.print()
  Promise.race([geladen(), hoechstens(8000)]).then(() => { root.dataset.bereit = '1'; window.print() })
}
if (pdf) {
  // Der Dienst wartet auf data-pdf; der Inhalt selbst muss fertig sein, nur einzelne Bilder dürfen fehlen
  Promise.resolve(fertig).catch(() => {}).then(() => Promise.race([geladen(), hoechstens(15000)])).then(() => {
    const html = document.documentElement
    if (misslungen) html.dataset.pdfFehler = misslungen
    html.dataset.pdf = randlos ? 'randlos' : 'seiten'
  })
}
