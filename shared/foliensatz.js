// Foliensatz: neutrales Format für Präsentationen (docs/FORMATE.md). Es beschreibt, was auf einer Folie steht
// (Titel, Text, Liste, Karten, Diagramm, Tabelle, Bild …), nicht wie eine bestimmte Engine es zeichnet.
//   { format: 'foliensatz', version: 1, design: { vorlage, klasse?, jubilaeum? }, folien: [Folie], mehr? }
//   Folie = { id, rolle, titel?, ueberzeile?, bloecke: [Block], frei?: [Element], notizen?, ausgeblendet?, engine?: { presenton: { layout, ui } }, mehr? }
//   Block = { art: 'text'|'liste'|'karten'|'spalten'|'zahl'|'zitat'|'name'|'bild'|'icon'|'diagramm'|'tabelle'|'beiwerk', … }
// engine enthält die Gestaltung einer Engine. Sie gilt nur, solange der neutrale Inhalt dazu passt; ohne sie (oder nach
// einer Änderung am neutralen Inhalt) baut die Engine die Folie aus dem Inhalt neu. Eine andere Engine ignoriert sie.
import { readContent, applyContent } from './presenton/content.js'
import { analyse, relayout, role } from './presenton/relayout.js'
import { cleanSlide, slideFromLayout, stripLayout, newSlideId, DEFAULT_TEMPLATE, TEMPLATE_ID, MAX_SLIDES } from './presenton/model.js'
import { SLIDE_W, SLIDE_H, themeOf } from './presenton/insert.js'
import { parseTable, parseSeries, parseItems } from './slidedata.js'
import { normalizeEls, SW, SH } from './slideels.js'
import { klasseOf } from './klassifizierung.js'

export const FORMAT = 'foliensatz'
export const VERSION = 1
export const ROLLEN = ['titel', 'verzeichnis', 'kapitel', 'inhalt', 'abschluss', 'leer']
export const istFoliensatz = d => !!d && typeof d === 'object' && d.format === FORMAT && Array.isArray(d.folien)

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v)
const arr = v => (Array.isArray(v) ? v : [])
const norm = t => String(t ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
const rund = n => Math.round(n * 10000) / 10000
const runs = r => arr(r).map(x => (typeof x?.text === 'string' ? x.text : '')).join('')
const textVon = e => runs(e.runs) || (typeof e.text === 'string' ? e.text : '')
const ohneLeer = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)))
const eigen = c => String(c?.id ?? '').startsWith('user_')

// Alle Elemente eines Baums, auch in Gruppen und Behältern
function elemente (x, fn) {
  if (Array.isArray(x)) return x.forEach(y => elemente(y, fn))
  if (!isObj(x)) return
  if (typeof x.type === 'string') fn(x)
  for (const k of ['components', 'elements', 'children', 'child']) if (x[k]) elemente(x[k], fn)
}

// ---------- Presenton -> neutral ----------
const DIAGRAMM = { bar: 'saeulen', stacked_bar: 'saeulen-gestapelt', horizontal_bar: 'balken', horizontal_stacked_bar: 'balken-gestapelt', line: 'linie', area: 'flaeche', pie: 'torte', donut: 'ring', scatter: 'punkte', bubble: 'blasen', radar: 'netz', polar_area: 'polar' }
const ZU_PRESENTON = Object.fromEntries(Object.entries(DIAGRAMM).map(([a, b]) => [b, a]))
const diagramm = e => ({ art: 'diagramm', form: DIAGRAMM[e.chart_type] || 'saeulen', kategorien: arr(e.categories).map(String), reihen: arr(e.series).map(s => ohneLeer({ name: s?.name, werte: arr(s?.values).map(v => (Number.isFinite(v) ? v : null)) })) })
const zelle = z => textVon(z || {})
const tabelle = e => ({ art: 'tabelle', zeilen: [arr(e.columns).map(zelle), ...arr(e.rows).map(r => arr(r).map(zelle))] })
const platz = (x, y, b, h) => ({ x: rund(x / SLIDE_W), y: rund(y / SLIDE_H), b: rund(b / SLIDE_W), h: rund(h / SLIDE_H) })

// Selbst eingefügte Elemente: Lage in Anteilen der Folie (0 bis 1)
function freiesElement (c, e) {
  const px = (c.position?.x || 0) + (e.position?.x || 0); const py = (c.position?.y || 0) + (e.position?.y || 0)
  if (e.type === 'text') return { art: 'text', ...platz(px, py, e.size?.width || 0, e.size?.height || 0), text: textVon(e), ...ohneLeer({ farbe: e.runs?.[0]?.font?.color || e.font?.color, groesse: rund((e.runs?.[0]?.font?.size || e.font?.size || 28) / SLIDE_H), ausrichtung: e.alignment?.horizontal }) }
  if (e.type === 'image') return { art: 'bild', ...platz(px, py, e.size?.width || 0, e.size?.height || 0), adresse: e.data || '' }
  if (e.type === 'chart') return { ...diagramm(e), ...platz(px, py, e.size?.width || 0, e.size?.height || 0) }
  if (e.type === 'table') return { ...tabelle(e), ...platz(px, py, e.size?.width || 0, e.size?.height || 0) }
  if (e.type === 'vector') {
    const xs = arr(e.points).map(p => p.x); const ys = arr(e.points).map(p => p.y)
    if (!xs.length) return null
    const linie = e.closed === false
    const x0 = linie ? xs[0] : Math.min(...xs); const y0 = linie ? ys[0] : Math.min(...ys)
    const b = linie ? xs.at(-1) - x0 : Math.max(...xs) - x0; const h = linie ? ys.at(-1) - y0 : Math.max(...ys) - y0
    return { art: linie ? (e.end_marker && e.end_marker !== 'none' ? 'pfeil' : 'linie') : e.shape === 'ellipse' ? 'ellipse' : 'rechteck', ...platz(px + x0, py + y0, b, h), ...ohneLeer({ fuellung: e.fill?.color, linie: e.stroke?.color }) }
  }
  return null
}

const ROLLE = [['verzeichnis', /inhaltsverzeichnis|table_of_contents/], ['titel', /(^|_)(titel_|title_slide|title_intro|centered_title|cover)|^titel$/], ['kapitel', /kapitel|section_|chapter/], ['abschluss', /abschluss|thank|closing|danke/]]
const rolleVon = layout => ROLLE.find(([, re]) => re.test(String(layout || '')))?.[0] || 'inhalt'

export function folieAusPresenton (s) {
  const alle = arr(s?.ui?.components)
  const vorlage = { ...s?.ui, components: alle.filter(c => !eigen(c)) }
  const m = analyse(readContent(vorlage), {})
  const out = { id: s.id, rolle: rolleVon(s.layout), titel: '', ueberzeile: '', bloecke: [] }
  const texte = l => l.map(e => String(e.value)).filter(Boolean)
  const [titel, ...mehrTitel] = texte(m.title)
  const [ueber, ...mehrUeber] = texte(m.kicker)
  out.titel = titel || ''; out.ueberzeile = ueber || ''
  const b = out.bloecke
  for (const t of [...mehrTitel, ...mehrUeber]) b.push({ art: 'text', text: t })
  for (const t of texte(m.heading)) b.push({ art: 'text', stil: 'ueberschrift', text: t })
  for (const t of texte(m.body)) b.push({ art: 'text', text: t })
  for (const e of m.bullets) b.push({ art: 'liste', punkte: e.value.map(String) })
  if (m.items.length) b.push({ art: 'karten', eintraege: m.items.map(i => ohneLeer({ titel: i.heading, text: i.text.join('\n'), punkte: i.bullets, zahl: i.number, name: i.byline, icon: i.icon?.icon, bild: i.image?.url })) })
  for (const t of texte(m.number)) b.push({ art: 'zahl', wert: t })
  for (const t of texte(m.byline)) b.push({ art: 'name', text: t })
  for (const e of m.image) if (e.value?.url) b.push({ art: 'bild', adresse: e.value.url })
  for (const e of m.icon) if (e.value?.icon) b.push({ art: 'icon', name: e.value.icon })
  for (const e of m.meta) b.push(e.type === 'image' ? { art: 'beiwerk', feld: e.key, bild: e.value?.url || '' } : { art: 'beiwerk', feld: e.key, text: Array.isArray(e.value) ? e.value.join('\n') : String(e.value) })
  // Diagramme und Tabellen direkt aus den Elementen (die Felder der Vorlage kennen Form und Tabellen nicht)
  elemente(vorlage.components, e => { if (e.type === 'chart') b.push(diagramm(e)); if (e.type === 'table') b.push(tabelle(e)) })
  // Nichts verlieren: jeder Text, der oben nicht untergekommen ist (Ziergrafik, Nummern), steht als Beiwerk dabei
  const da = []
  JSON.stringify(out, (k, v) => { if (typeof v === 'string' && k !== 'art' && k !== 'feld') da.push(...v.split('\n').map(norm), norm(v)); return v })
  const habe = new Set(da)
  elemente(vorlage.components, e => {
    const t = e.type === 'text' ? [textVon(e)] : e.type === 'text-list' ? arr(e.items).map(i => (typeof i === 'string' ? i : Array.isArray(i) ? runs(i) : runs(i?.runs))) : []
    for (const x of t) if (norm(x) && !habe.has(norm(x))) { habe.add(norm(x)); b.push({ art: 'beiwerk', ...(typeof e.name === 'string' ? { feld: e.name } : {}), text: x }) }
  })
  const frei = [...alle.filter(eigen).flatMap(c => arr(c.elements).map(e => freiesElement(c, e))), ...arr(s?.ui?.elements).map(e => freiesElement({}, e))].filter(Boolean)
  const { id, layout, ui, notes, hidden, ...mehr } = s
  return { ...ohneLeer(out), bloecke: b, ...(frei.length ? { frei } : {}), ...(notes ? { notizen: notes } : {}), ...(hidden ? { ausgeblendet: true } : {}), ...(Object.keys(mehr).length ? { mehr } : {}), engine: { presenton: { layout, ui } } }
}

export function ausPresenton (deck) {
  const { template, klasse, jubilaeum, slides, ...mehr } = deck
  return { format: FORMAT, version: VERSION, design: ohneLeer({ vorlage: template, klasse, jubilaeum }), folien: arr(slides).map(folieAusPresenton), ...(Object.keys(mehr).length ? { mehr } : {}) }
}

// ---------- neutral -> Presenton ----------
const inhalt = f => { const { engine, id, mehr, notizen, ausgeblendet, ...rest } = f; return JSON.stringify(rest, (k, v) => (isObj(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) }

// Inhalt in der Form, die relayout versteht: sprechende Feldnamen, deren Rolle es erkennt
function quelle (f) {
  const o = {}; const z = {}
  const neu = n => { z[n] = (z[n] || 0) + 1; return n + '_' + String.fromCharCode(96 + z[n]).repeat(2) }
  if (f.titel) o.titel = f.titel
  if (f.ueberzeile) o.ueberzeile = f.ueberzeile
  const eintraege = []
  for (const b of arr(f.bloecke)) {
    if (b.art === 'text' || b.art === 'zitat') o[neu(b.stil === 'ueberschrift' ? 'ueberschrift' : 'inhalt')] = String(b.text || '')
    else if (b.art === 'liste') o[neu('punkte')] = arr(b.punkte).map(String)
    else if (b.art === 'karten' || b.art === 'spalten') eintraege.push(...arr(b.eintraege).map(i => ohneLeer({ ueberschrift: i.titel, inhalt: i.text, punkte: i.punkte, zahl: i.zahl, name: i.name, icon: i.icon && { icon: i.icon }, bild: i.bild && { url: i.bild } })))
    else if (b.art === 'zahl') o[neu('zahl')] = String(b.wert ?? '')
    else if (b.art === 'name') o[neu('name')] = String(b.text || '')
    else if (b.art === 'bild' && b.adresse) o[neu('bild')] = { url: b.adresse }
    else if (b.art === 'icon' && b.name) o[neu('icon')] = { icon: b.name }
    else if (b.art === 'diagramm') o[neu('diagramm')] = { categories: arr(b.kategorien), series: arr(b.reihen).map(r => ({ ...(r.name ? { name: r.name } : {}), values: arr(r.werte).map(w => (Number.isFinite(w) ? w : 0)) })) }
  }
  if (eintraege.length) o.eintraege = eintraege
  return o
}

const HILFE = new Set(['meta', 'enum'])
// Reste der Beispieltexte im Layout zählen und leeren: umgewandelte Folien zeigen nie Text, den niemand geschrieben hat
// eigene: Texte der Folie. Wer selbst „Vielen Dank“ schreibt, behält es, auch wenn die Vorlage dasselbe vorschlägt.
function reste (ui, beispiel, eigene) {
  let n = 0
  const geh = (v, d, key) => {
    if (typeof v === 'string') { if (v && v === d && !eigene.has(norm(v)) && !(HILFE.has(role(key, 'text', d)) && !/datum|date/i.test(key) && !/hinweis|fazit|quelle oder|introduction/i.test(d))) { n++; return '' } return v }
    if (Array.isArray(v)) {
      if (JSON.stringify(v) === JSON.stringify(d) && v.every(x => typeof x === 'string' && !eigene.has(norm(x)))) { n++; return [] }
      return v.map((x, i) => geh(x, Array.isArray(d) ? d[i] ?? d[0] : undefined, key))
    }
    if (isObj(v)) {
      if ('url' in v || 'icon' in v || 'categories' in v) return v
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, geh(x, isObj(d) ? d[k] : undefined, k)]))
    }
    return v
  }
  const leer = geh(readContent(ui), beispiel, '')
  return { n, ui: applyContent(ui, leer) }
}

const zaehle = (ui, typ) => { let n = 0; elemente(ui?.components, e => { if (e.type === typ && !(typ === 'image' && (e.is_icon || /\/blank\.png$/.test(e.data || '') || e.decorative !== false || /logo/i.test(e.name || '')))) n++ }); return n }

// Tabelle in das erste Tabellenelement des Layouts setzen; Schrift, Farben und Linien kommen von dessen Zellen
function fuelleTabelle (e, zeilen) {
  const spalten = Math.max(1, ...zeilen.map(z => z.length))
  const setze = (z, t) => { const { text, ...rest } = structuredClone(z || {}); const r0 = isObj(rest.runs?.[0]) ? rest.runs[0] : {}; return { ...rest, runs: [{ ...r0, text: String(t ?? '') }] } }
  const kopf = arr(e.columns); const zeile = arr(e.rows)
  e.columns = Array.from({ length: spalten }, (_, i) => setze(kopf[Math.min(i, kopf.length - 1)], zeilen[0]?.[i]))
  e.rows = zeilen.slice(1).map((z, n) => Array.from({ length: spalten }, (_, i) => { const m = zeile[n % Math.max(1, zeile.length)] || []; return setze(m[Math.min(i, m.length - 1)], z[i]) }))
  for (const k of ['column_widths', 'row_heights']) delete e[k]
}
export function neueTabelle (zeilen, th, w, h) {
  const font = { size: zeilen.length > 9 ? 14 : 18, family: th.font, color: th.text, bold: false, italic: false, line_height: 1.25 }
  const z = (t, kopf) => ({ color: { color: '#FFFFFF', opacity: 1 }, font: { ...font, bold: kopf, color: kopf ? th.primary : th.text }, alignment: 'left', runs: [{ text: String(t ?? ''), font: { ...font, bold: kopf, color: kopf ? th.primary : th.text } }], borders: { bottom: { color: kopf ? th.primary : th.stroke, width: kopf ? 2 : 1 } } })
  const n = Math.max(1, ...zeilen.map(r => r.length)); const voll = r => Array.from({ length: n }, (_, i) => r[i] ?? '')
  return { type: 'table', name: 'tabelle', position: { x: 0, y: 0 }, size: { width: w, height: h }, font, columns: voll(zeilen[0] || []).map(t => z(t, true)), rows: zeilen.slice(1).map(r => voll(r).map(t => z(t, false))) }
}
const neuesDiagramm = (b, vorlage, th, w, h) => {
  const c = vorlage?.theme?.colors || {}
  return { type: 'chart', name: 'diagramm', decorative: false, position: { x: 0, y: 0 }, size: { width: w, height: h }, chart_type: ZU_PRESENTON[b.form] || 'bar', colors: [0, 1, 2, 3, 4, 5].map(i => c[`graph_${i}`]).filter(Boolean).concat(c.graph_0 ? [] : [th.primary]), title_color: th.text, text_color: th.text, axis_color: th.text, grid_color: th.stroke, x_axis: true, y_axis: true, x_axis_grid: false, y_axis_grid: true, legend: arr(b.reihen).length > 1, legend_position: 'bottom', categories: arr(b.kategorien), series: arr(b.reihen).map((r, i) => ({ name: r.name || `Reihe ${i + 1}`, values: arr(r.werte).map(v => (Number.isFinite(v) ? v : 0)) })) }
}
const komponente = (name, x, y, el) => ({ id: `user_${name}_${newSlideId()}`, position: { x, y }, elements: [el] })

function freiZuPresenton (e, vorlage) {
  const th = themeOf(vorlage)
  const x = Math.round(e.x * SLIDE_W); const y = Math.round(e.y * SLIDE_H); const w = Math.round(e.b * SLIDE_W); const h = Math.round(e.h * SLIDE_H)
  if (e.art === 'text') {
    const font = { size: Math.round((e.groesse || 0.039) * SLIDE_H), family: th.font, color: e.farbe || th.text, bold: false, italic: false, line_height: 1.2 }
    return [komponente('text', x, y, { type: 'text', name: 'text', decorative: false, position: { x: 0, y: 0 }, size: { width: w, height: h }, font, alignment: { horizontal: e.ausrichtung || 'left', vertical: e.senkrecht || 'top' }, runs: [{ text: String(e.text || ''), font: { ...font } }] })]
  }
  if (e.art === 'bild') return e.adresse ? [komponente('image', x, y, { type: 'image', name: 'image', decorative: false, position: { x: 0, y: 0 }, size: { width: w, height: h }, rotation: 0, data: e.adresse, fit: e.einpassen || 'cover', is_icon: false })] : []
  if (e.art === 'diagramm') return [komponente('diagramm', x, y, neuesDiagramm(e, vorlage, th, w, h))]
  if (e.art === 'tabelle') return [komponente('tabelle', x, y, neueTabelle(arr(e.zeilen), th, w, h))]
  if (e.art === 'linie' || e.art === 'pfeil') {
    // Komponenten beginnen links oben: Linien nach links oder oben über versetzte Punkte
    const dx = Math.min(0, w); const dy = Math.min(0, h)
    return [komponente('arrow', x + dx, y + dy, { type: 'vector', name: 'arrow', shape: 'polygon', closed: false, points: [{ x: -dx, y: -dy }, { x: w - dx, y: h - dy }], stroke: { color: e.linie || th.text, width: e.staerke || 4, line_cap: 'round' }, ...(e.art === 'pfeil' ? { end_marker: 'arrow' } : {}) })]
  }
  if (e.art === 'rechteck' || e.art === 'ellipse') {
    return [komponente(e.art, x, y, { type: 'vector', name: e.art, shape: e.art === 'ellipse' ? 'ellipse' : 'polygon', closed: true, points: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }], ...(e.fuellung !== 'keine' ? { fill: { color: e.fuellung || th.primary } } : {}), ...(e.linie ? { stroke: { color: e.linie, width: e.staerke || 2 } } : {}), ...(e.art === 'rechteck' ? { corner_radii: Array(4).fill(e.radius || 0) } : {}) })]
  }
  return []
}

// Freie Fläche unter dem Titel für Diagramme, Tabellen und Bilder, für die das Layout keinen Platz hat
const FLAECHE = { fwu: [215, 200, 960, 430], petrol: [70, 210, 1140, 420] }
const flaeche = v => FLAECHE[v?.id] || [90, 200, 1100, 430]
const LINKS = /links|left/i; const RECHTS = /rechts|right/i

const aufbau = f => {
  const n = { karten: 0, punkte: 0, texte: 0, titel: !!f.titel }
  for (const b of arr(f.bloecke)) {
    if (b.art === 'karten' || b.art === 'spalten') for (const e of arr(b.eintraege)) { if (b.art === 'karten' && (e.titel || e.text || e.zahl || arr(e.punkte).length)) n.karten++; if (b.art === 'spalten') n.punkte += arr(e.punkte).length }
    else if (b.art === 'liste') n.punkte += arr(b.punkte).length
    else if (['text', 'zitat', 'name', 'zahl'].includes(b.art)) n.texte++
  }
  return n
}
// Eine neutrale Folie auf ein Layout bringen: { slide, punkte (weniger ist besser), verloren }
function setzeAuf (f, vorlage, layout) {
  const tabellen = arr(f.bloecke).filter(b => b.art === 'tabelle'); const diagramme = arr(f.bloecke).filter(b => b.art === 'diagramm')
  const bilder = arr(f.bloecke).filter(b => b.art === 'bild' && b.adresse)
  const start = slideFromLayout(layout)
  const q = quelle(f)
  const ohneBild = zaehle(start.ui, 'image') === 0; const ohneDiagramm = zaehle(start.ui, 'chart') === 0
  for (const k of Object.keys(q)) if ((ohneBild && k.startsWith('bild_')) || (ohneDiagramm && k.startsWith('diagramm_'))) delete q[k]
  const beispiel = readContent(start.ui)
  let r
  // Zwei Spalten: links und rechts gehören fest zueinander
  const sp = arr(f.bloecke).find(b => b.art === 'spalten' && arr(b.eintraege).length === 2)
  const bereich = sp && Object.entries(beispiel).find(([, v]) => isObj(v) && Object.keys(v).some(k => LINKS.test(k)) && Object.keys(v).some(k => RECHTS.test(k)))
  let punkte = 0
  if (bereich) {
    const [name, felder] = bereich; const neu = {}
    for (const [k, d] of Object.entries(felder)) {
      const e = LINKS.test(k) ? sp.eintraege[0] : RECHTS.test(k) ? sp.eintraege[1] : null
      if (e) neu[k] = Array.isArray(d) ? [...String(e.text || '').split('\n').filter(Boolean), ...arr(e.punkte)] : /text/i.test(k) ? [e.text, ...arr(e.punkte)].filter(Boolean).join('\n') : e.titel || ''
    }
    delete q.eintraege
    r = relayout({ id: f.id }, null, layout, { notes: false, content: q })
    r.slide.ui = applyContent(r.slide.ui, { [name]: neu })
    punkte -= 5
  } else r = relayout({ id: f.id }, null, layout, { notes: false, content: q })
  const eigene = new Set(); JSON.stringify(q, (k, v) => { if (typeof v === 'string') for (const z of [v, ...v.split('\n')]) eigene.add(norm(z)); return v })
  if (bereich) for (const e of sp.eintraege) for (const z of [e.titel, e.text, ...arr(e.punkte)]) eigene.add(norm(z))
  const leer = reste(r.slide.ui, beispiel, eigene)
  r.slide.ui = leer.ui
  punkte += r.dropped.length * 100 + leer.n * 2
  // Aufbau erhalten: Karten sollen Karten bleiben und Listen Listen, nicht ein einziger Absatz
  const vor = aufbau(f); const nach = aufbau(folieAusPresenton(r.slide))
  punkte += Math.abs(vor.karten - nach.karten) * 10 + Math.abs(vor.punkte - nach.punkte) * 4 + Math.abs(vor.texte - nach.texte) * 5 + (vor.titel && !nach.titel ? 30 : 0)
  // Kacheln: ein Bild deckt den Text ab, beides zusammen geht dort nicht
  if (layout.id === 'galerie' && arr(f.bloecke).some(b => arr(b.eintraege).some(e => e.bild && (e.text || arr(e.punkte).length)))) punkte += 200
  // Diagrammform und Tabellen, die relayout nicht kennt
  const d = [...diagramme]; const t = [...tabellen]; let nd = 0; let nt = 0
  elemente(r.slide.ui.components, e => {
    if (e.type === 'chart') { const b = d.shift(); if (b) e.chart_type = ZU_PRESENTON[b.form] || e.chart_type; else nd++ }
    if (e.type === 'table') { const b = t.shift(); if (b) fuelleTabelle(e, arr(b.zeilen)); else nt++ }
  })
  punkte += (nd + nt) * 60 + Math.max(0, zaehle(start.ui, 'image') - bilder.length) * 40
  // Was das Layout nicht hat, kommt als eigenes Element auf die freie Fläche
  const lose = [...d, ...t, ...bilder.slice(zaehle(start.ui, 'image'))]
  if (lose.length) {
    const [x, y, w, h] = flaeche(vorlage); const th = themeOf(vorlage); const b = Math.floor((w - 24 * (lose.length - 1)) / lose.length)
    r.slide.ui.components = [...r.slide.ui.components, ...lose.map((l, i) => l.art === 'bild' ? komponente('image', x + i * (b + 24), y, { type: 'image', name: 'image', decorative: false, position: { x: 0, y: 0 }, size: { width: b, height: h }, rotation: 0, data: l.adresse, fit: 'contain', is_icon: false }) : komponente(l.art, x + i * (b + 24), y, l.art === 'tabelle' ? neueTabelle(arr(l.zeilen), th, b, Math.min(h, 48 * arr(l.zeilen).length)) : neuesDiagramm(l, vorlage, th, b, h)))]
    // Text unter dem Element wäre verdeckt: solche Layouts nur, wenn es nicht anders geht
    punkte += lose.length * 25 + (arr(f.bloecke).length - lose.length > 0 ? 40 : 0)
  }
  return { slide: r.slide, punkte, verloren: r.dropped }
}

const FELD_NUMMER = /foliennummer|seitenzahl|slide_number|page_number/i
// Foliennummer und Kapitel im Rahmen der Vorlage stimmen nach dem Umwandeln
function rahmen (ui, { nr, kapitel, vorlage }) {
  if (vorlage === 'fwu') return ui // zählt selbst (shared/presenton/automatik.js)
  const c = readContent(ui)
  const geh = o => { for (const [k, v] of Object.entries(o)) { if (isObj(v)) geh(v); else if (FELD_NUMMER.test(k)) o[k] = /^0\d$/.test(v) ? String(nr).padStart(2, '0') : String(nr); else if (/kapitel_nummer/.test(k)) o[k] = kapitel ? String(kapitel.nr).padStart(2, '0') : ''; else if (/kapitel_text/.test(k)) o[k] = kapitel?.titel || '' } }
  geh(c)
  return applyContent(ui, c)
}
// Inhaltsverzeichnis, das sich selbst füllt (Vorlage FWU): kein eigener Text, nur Platzhalter
const selbstgefuellt = f => arr(f.bloecke).every(b => b.art === 'beiwerk' || [b.text, b.wert, ...arr(b.punkte), ...arr(b.eintraege).flatMap(e => [e.titel, e.text, e.zahl, ...arr(e.punkte)])].every(t => t == null || t === '' || /^(Kapitel \d|\d{1,2})$/.test(t)))

// Bildplätze ohne Bild entfernen: sonst zeigt die Folie beim Präsentieren das Platzhalterbild der Vorlage
const PLATZHALTER = /replaceable_template_image|placeholder\.(svg|png|jpg)/
function ohnePlatzhalter (x) {
  if (!isObj(x)) return
  for (const k of ['components', 'elements', 'children']) if (Array.isArray(x[k])) { x[k] = x[k].filter(e => !(e?.type === 'image' && !e.is_icon && (!e.data || PLATZHALTER.test(e.data)))); x[k].forEach(ohnePlatzhalter) }
  if (x.child) ohnePlatzhalter(x.child)
}

// Farbflächen entfernen, die für Text gedacht waren, der leer geblieben ist (z. B. der rechte Kasten eines Vergleichs)
function ohneLeereFlaechen (ui) {
  const teile = arr(ui?.components).flatMap(c => arr(c.elements).map(e => ({ c, e, x: (c.position?.x || 0) + (e.position?.x || 0), y: (c.position?.y || 0) + (e.position?.y || 0) })))
  const text = teile.filter(t => t.e.type === 'text' || t.e.type === 'text-list').map(t => ({ ...t, leer: !norm(t.e.type === 'text' ? textVon(t.e) : arr(t.e.items).map(i => (Array.isArray(i) ? runs(i) : i)).join('')) }))
  for (const t of teile) {
    if (t.e.type !== 'vector' || t.e.closed === false || !t.e.fill || eigen(t.c)) continue
    const xs = arr(t.e.points).map(p => t.x + p.x); const ys = arr(t.e.points).map(p => t.y + p.y)
    if (!xs.length) continue
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    if ((x1 - x0) * (y1 - y0) > SLIDE_W * SLIDE_H * 0.6 || (x1 - x0) >= SLIDE_W * 0.98) continue // Hintergrund
    const drin = text.filter(q => q.x >= x0 - 2 && q.x < x1 && q.y >= y0 - 2 && q.y < y1)
    if (drin.length && drin.every(q => q.leer)) t.c.elements = t.c.elements.filter(e => e !== t.e)
  }
}

export function folieZuPresenton (f, vorlage, umfeld) {
  const p = f?.engine?.presenton
  const notes = f.notizen; const id = f.id
  const fertig = s => cleanSlide({ ...(isObj(f.mehr) ? f.mehr : {}), ...s, id: id || s.id, ...(notes ? { notes } : {}), ...(f.ausgeblendet ? { hidden: true } : {}) })
  if (isObj(p?.ui)) {
    const s = { id, layout: p.layout, ui: p.ui }
    if (inhalt(folieAusPresenton(s)) === inhalt(f)) return { slide: fertig(s), verloren: [] }
  }
  if (!arr(vorlage?.layouts).length) throw new Error('Zum Neuaufbau der Folien fehlt die Vorlage.')
  // Verzeichnis: hat die Vorlage eins, das sich selbst füllt, nimmt sie es; sonst entsteht eine Liste der Kapitel
  if (f.rolle === 'verzeichnis' && selbstgefuellt(f)) {
    const l = vorlage.layouts.find(x => x.id === 'inhaltsverzeichnis')
    if (l) { const s = slideFromLayout(l); return { slide: fertig(f.titel ? { ...s, ui: applyContent(s.ui, { verzeichnis: { titel: f.titel } }) } : s), verloren: [] } }
    f = { ...f, rolle: 'inhalt', bloecke: arr(umfeld.alleKapitel).length ? [{ art: 'liste', punkte: umfeld.alleKapitel }] : [] }
  }
  let layouts = vorlage.layouts.filter(l => rolleVon(l.id) !== 'verzeichnis')
  const passend = layouts.filter(l => rolleVon(l.id) === f.rolle)
  // Vorlagen ohne eigene Kapitel- oder Abschlussfolie nehmen ihre Titelfolie
  if (['kapitel', 'abschluss'].includes(f.rolle) && !passend.length) layouts = layouts.slice(0, 1)
  else if (f.rolle === 'titel') layouts = passend.length ? passend.slice(0, 1) : layouts.slice(0, 1)
  else if (f.rolle !== 'leer' && passend.length) layouts = passend
  // Gewünschtes Layout (Inhalt geändert, Gestaltung bekannt) zuerst
  const wunsch = p?.layout && layouts.find(l => l.id === p.layout)
  let best = null
  for (const l of layouts) {
    let r
    try { r = setzeAuf(f, vorlage, l) } catch { continue }
    if (l === wunsch) r.punkte -= 30
    if (!best || r.punkte < best.punkte) best = r
  }
  if (!best) throw new Error(`Folie „${f.titel || id}“ ließ sich nicht aufbauen.`)
  const s = best.slide
  ohnePlatzhalter(s.ui); ohneLeereFlaechen(s.ui)
  s.ui = stripLayout(rahmen(s.ui, { ...umfeld, vorlage: vorlage.id }))
  for (const e of arr(f.frei)) s.ui.components.push(...freiZuPresenton(e, vorlage))
  const out = fertig(s)
  if (best.verloren.length) out.notes = [out.notes, 'Hatte auf der Folie keinen Platz:\n' + best.verloren.map(t => '- ' + t.replace(/\n+/g, ' / ')).join('\n')].filter(Boolean).join('\n\n').slice(0, 8000)
  return { slide: out, verloren: best.verloren }
}

// ganzer Satz -> { deck: { template, slides, … }, hinweise }. ladeVorlage(id) -> template.json oder null
export function zuPresenton (satz, ladeVorlage) {
  if (!istFoliensatz(satz)) throw new Error('Kein Foliensatz.')
  if (Number(satz.version) > VERSION) throw new Error('Dieser Foliensatz stammt aus einer neueren Version von CollabHub.')
  const id = TEMPLATE_ID.test(satz.design?.vorlage || '') ? satz.design.vorlage : DEFAULT_TEMPLATE
  let vorlage; const hole = () => (vorlage ??= ladeVorlage?.(id) || ladeVorlage?.(DEFAULT_TEMPLATE) || null)
  const hinweise = []; let kapitel = null; let knr = 0
  const alleKapitel = satz.folien.filter(f => f.rolle === 'kapitel' && !f.ausgeblendet && f.titel).map(f => f.titel)
  const slides = satz.folien.slice(0, MAX_SLIDES).map((f, i) => {
    if (f.rolle === 'kapitel') kapitel = { nr: ++knr, titel: f.titel || '' }
    // Vorlage erst laden, wenn eine Folie wirklich neu gebaut wird
    const r = folieZuPresenton(f, { get id () { return hole()?.id }, get layouts () { return hole()?.layouts }, get theme () { return hole()?.theme }, get fonts () { return hole()?.fonts } }, { nr: i + 1, kapitel, alleKapitel })
    if (r.verloren.length) hinweise.push(`Folie ${i + 1}: ${r.verloren.length} ${r.verloren.length === 1 ? 'Text steht' : 'Texte stehen'} jetzt in den Notizen.`)
    return r.slide
  })
  const { klasse, jubilaeum } = satz.design || {}
  return { deck: { ...(isObj(satz.mehr) ? satz.mehr : {}), template: id, ...(klasseOf(klasse) ? { klasse } : {}), ...(jubilaeum === false ? { jubilaeum: false } : {}), slides }, hinweise }
}

// ---------- „Folien“ (Art slides) -> neutral ----------
const ALLES = { rows: 500, cols: 40, reihen: 40, zeilen: 500 }
// Vorlage für Folien ohne FWU-Master: kommt ohne Bilder und Zierkästen aus, die beim Umwandeln leer blieben
export const UMWANDELN = 'petrol'
const LISTE = /^\s*(?:[-*+]|\d+[.)])\s+/
const klar = t => String(t || '').replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)').replace(/\*\*(.+?)\*\*|__(.+?)__/g, '$1$2').replace(/(^|[^*\w])\*(?!\s)(.+?)\*/g, '$1$2').replace(/~~(.+?)~~/g, '$1').replace(/<\/?u>/g, '').replace(/`([^`]+)`/g, '$1').replace(/^#{1,6}\s+/gm, '').replace(/^>\s?/gm, '').trim()
function bloeckeAusMd (md) {
  const out = []; let liste = null; let absatz = []
  const zu = () => { if (absatz.length) out.push({ art: 'text', text: klar(absatz.join('\n')) }); absatz = []; if (liste) out.push({ art: 'liste', punkte: liste }); liste = null }
  const t = parseTable(md, ALLES)
  for (const z of String(md || '').replace(/\r/g, '').split('\n')) {
    if (t && z.includes('|')) continue
    if (LISTE.test(z)) { if (absatz.length) zu(); (liste ||= []).push(klar(z.replace(LISTE, ''))) } else if (!z.trim()) zu(); else { if (liste) zu(); absatz.push(z) }
  }
  zu()
  if (t) out.push({ art: 'tabelle', zeilen: t.map(r => r.map(klar)) })
  return out
}
const FORM = { bar: 'saeulen', stacked: 'saeulen-gestapelt', line: 'linie', area: 'flaeche', pie: 'torte', doughnut: 'ring', scatter: 'punkte' }
const kx = v => rund(v / SW); const ky = v => rund(v / SH)

export function folieAusFolien (s) {
  const f = { id: String(s.id || '').slice(0, 40) || newSlideId(), rolle: { title: 'titel', section: 'kapitel', end: 'abschluss', blank: 'leer' }[s.layout] || 'inhalt', titel: klar(s.title), bloecke: [] }
  const b = f.bloecke; const l = s.layout
  if (l === 'title' && s.body) f.ueberzeile = klar(s.body)
  else if (l === 'quote') { b.push({ art: 'zitat', text: klar(s.body) }); if (s.title) { f.titel = ''; b.push({ art: 'name', text: klar(s.title) }) } }
  else if (l === 'cards' || l === 'timeline') {
    const e = parseItems(s.body, l); const zeilen = String(s.body || '').split('\n').filter(z => z.trim()).length
    // mehr Punkte, als die Karten zeigen konnten: vollständig als Liste statt abgeschnitten
    if (e.length && zeilen <= e.length) b.push({ art: 'karten', ...(l === 'timeline' ? { stil: 'zeitstrahl' } : {}), eintraege: e.map(x => ohneLeer({ titel: klar(x.title), text: klar(x.text) })) })
    else b.push(...bloeckeAusMd(s.body))
  } else if (l === 'chart') {
    const d = parseSeries(s.body, ALLES)
    if (d.error) b.push(...bloeckeAusMd(s.body))
    else if (s.chart === 'kpi') b.push({ art: 'karten', eintraege: d.series.map(r => ohneLeer({ titel: r.name, zahl: String(r.values.filter(v => v != null).at(-1) ?? '').replace('.', ','), text: d.labels.at(-1) })) }, { art: 'diagramm', form: 'linie', kategorien: d.labels, reihen: d.series.map(r => ({ name: r.name, werte: r.values })) })
    else b.push({ art: 'diagramm', form: FORM[s.chart] || 'saeulen', kategorien: d.labels, reihen: d.series.map(r => ({ name: r.name, werte: r.values })) })
  } else if (l === 'two') {
    const seite = md => { const x = bloeckeAusMd(md); return ohneLeer({ text: x.filter(y => y.art === 'text').map(y => y.text).join('\n'), punkte: x.filter(y => y.art === 'liste').flatMap(y => y.punkte) }) }
    b.push({ art: 'spalten', eintraege: [seite(s.body), seite(s.body2)] })
    for (const md of [s.body, s.body2]) b.push(...bloeckeAusMd(md).filter(x => x.art === 'tabelle'))
  } else b.push(...bloeckeAusMd(s.body))
  if (s.body2 && l !== 'two') b.push(...bloeckeAusMd(s.body2))
  if (s.image) b.push({ art: 'bild', adresse: s.image })
  if (s.source) b.push({ art: 'beiwerk', feld: 'quelle', text: String(s.source) })
  const frei = normalizeEls(s.els).flatMap(e => {
    const o = { x: kx(e.x), y: ky(e.y), b: kx(e.w), h: ky(e.h) }
    const text = e.text ? [{ art: 'text', ...o, text: klar(e.text), groesse: ky(e.size), ...ohneLeer({ farbe: e.color, ausrichtung: e.align, senkrecht: e.valign }) }] : []
    if (e.type === 'text') return text
    if (e.type === 'image') return e.src ? [{ art: 'bild', ...o, adresse: e.src, einpassen: e.fit }] : []
    if (e.type === 'line' || e.type === 'arrow') return [{ art: e.type === 'line' ? 'linie' : 'pfeil', ...o, ...ohneLeer({ linie: e.stroke }), staerke: e.sw }]
    return [{ art: e.type === 'ellipse' ? 'ellipse' : 'rechteck', ...o, ...(e.fill === 'none' ? { fuellung: 'keine' } : e.fill ? { fuellung: e.fill } : {}), ...(e.stroke && e.stroke !== 'none' ? { linie: e.stroke, staerke: e.sw } : {}), ...(e.radius ? { radius: e.radius } : {}) }, ...text]
  })
  return { ...f, ...(frei.length ? { frei } : {}), ...(s.notes ? { notizen: String(s.notes) } : {}), ...(s.hidden ? { ausgeblendet: true } : {}) }
}

export function ausFolien (slides, theme = {}, vorlage) {
  const hinweise = []
  if (arr(slides).some(s => isObj(s.fmt) && Object.keys(s.fmt).length)) hinweise.push('Eigene Schriftgrößen und Farben in Titel und Text übernimmt die Vorlage nicht.')
  if (arr(slides).some(s => /\*\*|__|\]\(/.test(`${s.body || ''}${s.body2 || ''}`) && !['cards', 'timeline'].includes(s.layout))) hinweise.push('Fett, Kursiv und Links stehen jetzt als einfacher Text da.')
  if (theme?.master !== 'fwu' && (theme?.logo || theme?.footer)) hinweise.push('Eigenes Logo und Fußzeile kommen nicht mit, die Vorlage bringt ihren eigenen Rahmen mit.')
  return { satz: { format: FORMAT, version: VERSION, design: ohneLeer({ vorlage: vorlage || (theme?.master === 'fwu' ? 'fwu' : UMWANDELN), klasse: klasseOf(theme?.klasse), ...(theme?.master === 'fwu' && theme.showLogo2 === false ? { jubilaeum: false } : {}) }), folien: arr(slides).map(folieAusFolien) }, hinweise }
}
