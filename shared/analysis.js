// Auswertungen für Tabellen (Server und Browser): Diagramme und Pivot-Tabellen, die live aus
// einem Zellbereich gerechnet werden. Gespeichert im Y.Array 'views' als einfache Objekte:
//   { id, kind: 'chart', type: 'bar'|'line'|'pie', range: 'A1:C6', title }
//   { id, kind: 'pivot', range: 'A1:D50', rows: 'Kopf', columns?: 'Kopf', values?: 'Kopf', aggregate, title }
// valueAxis und die Pivot-Rechnung sind angepasst übernommen aus Cloudflare OS (Apache-2.0),
// packages/bundled-blueprints/blueprints/workspace-sheets/files/lib/charts.ts und pivot.ts.
import { colName, parseRef, isErr, display } from './formula.js'

export const CHART_TYPES = { bar: 'Balken', stacked: 'Gestapelte Balken', line: 'Linie', area: 'Fläche', pie: 'Torte', doughnut: 'Ring', scatter: 'Streudiagramm', kpi: 'Kennzahl' }
// Kennzahl (#3): letzter Wert der ersten Reihe, Veränderung zum vorletzten Wert
export function kpiOf (data) {
  const s = data.series?.[0]; if (!s) return null
  const idx = s.values.map((v, i) => v == null ? -1 : i).filter(i => i >= 0)
  if (!idx.length) return null
  const last = idx[idx.length - 1]; const prev = idx.length > 1 ? idx[idx.length - 2] : -1
  const value = s.values[last]; const before = prev >= 0 ? s.values[prev] : null
  const delta = before == null ? null : value - before
  const pct = before ? delta / Math.abs(before) * 100 : null
  return { name: s.name, label: data.labels[last], value, before, beforeLabel: prev >= 0 ? data.labels[prev] : '', delta, pct, values: idx.map(i => s.values[i]) }
}
export const AGGREGATES = { sum: 'Summe', count: 'Anzahl', average: 'Mittelwert', min: 'Minimum', max: 'Maximum' }
export const MAX_VIEWS = 20
const MAX_RANGE_CELLS = 100000

// "A1:C6" -> { c1, r1, c2, r2 } (ab 0), sonst null
export function parseRange (text) {
  const m = /^\s*(\$?[A-Za-z]+\$?\d+)\s*(?::\s*(\$?[A-Za-z]+\$?\d+))?\s*$/.exec(String(text || ''))
  const a = m && parseRef(m[1]); const b = m && parseRef(m[2] || m[1])
  if (!a || !b) return null
  const r = { c1: Math.min(a[0], b[0]), r1: Math.min(a[1], b[1]), c2: Math.max(a[0], b[0]), r2: Math.max(a[1], b[1]) }
  if ((r.c2 - r.c1 + 1) * (r.r2 - r.r1 + 1) > MAX_RANGE_CELLS) return null
  return r
}
export const rangeText = r => `${colName(r.c1)}${r.r1 + 1}:${colName(r.c2)}${r.r2 + 1}`

// Zusammenhängender Datenbereich um eine Zelle (wie Excel bei Strg+A / Diagramm einfügen)
export function guessRange (cells, c, r) {
  const filled = (cc, rr) => cc >= 0 && rr >= 0 && String(cells[colName(cc) + (rr + 1)] ?? '') !== ''
  if (!filled(c, r)) {
    let best = null
    for (const k of Object.keys(cells)) { const p = parseRef(k); if (p && (!best || p[1] < best[1] || (p[1] === best[1] && p[0] < best[0]))) best = p }
    if (!best) return null
    c = best[0]; r = best[1]
  }
  const box = { c1: c, r1: r, c2: c, r2: r }
  for (let grown = true, n = 0; grown && n < 500; n++) {
    grown = false
    const rowHas = rr => { for (let cc = box.c1 - 1; cc <= box.c2 + 1; cc++) if (filled(cc, rr)) return true; return false }
    const colHas = cc => { for (let rr = box.r1 - 1; rr <= box.r2 + 1; rr++) if (filled(cc, rr)) return true; return false }
    if (box.r1 > 0 && rowHas(box.r1 - 1)) { box.r1--; grown = true }
    if (rowHas(box.r2 + 1)) { box.r2++; grown = true }
    if (box.c1 > 0 && colHas(box.c1 - 1)) { box.c1--; grown = true }
    if (colHas(box.c2 + 1)) { box.c2++; grown = true }
  }
  return box
}

const num = v => typeof v === 'number' ? v : (typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : NaN)
const label = v => v == null || v === '' ? '(leer)' : (isErr(v) ? String(v.value) : display(v))

// Kopfzeile des Bereichs als eindeutige Feldnamen
export function fields (vals, range) {
  const out = []; const used = new Set()
  for (let c = range.c1; c <= range.c2; c++) {
    let name = label(vals[colName(c) + (range.r1 + 1)])
    if (name === '(leer)') name = `Spalte ${colName(c)}`
    let u = name; for (let n = 2; used.has(u); n++) u = `${name} (${n})`
    used.add(u); out.push({ name: u, column: c })
  }
  return out
}

// ---------- Diagramme ----------
// Erste Spalte = Beschriftungen, weitere Spalten = Reihen; erste Zeile = Namen der Reihen,
// wenn sie keine Zahlen enthält.
export function chartData (vals, view) {
  const range = parseRange(view.range)
  if (!range) return { error: 'Ungültiger Bereich' }
  const at = (c, r) => vals[colName(c) + (r + 1)]
  let r0 = range.r1
  const head = []
  for (let c = range.c1 + 1; c <= range.c2; c++) head.push(at(c, r0))
  const hasHeader = head.length ? head.every(v => !Number.isFinite(num(v))) : !Number.isFinite(num(at(range.c1, r0)))
  const single = range.c1 === range.c2
  const series = single
    ? [{ name: hasHeader ? label(at(range.c1, r0)) : 'Werte', column: range.c1 }]
    : head.map((v, i) => ({ name: hasHeader ? label(v) : `Reihe ${i + 1}`, column: range.c1 + 1 + i }))
  if (hasHeader) r0++
  const labels = []; for (const s of series) s.values = []
  for (let r = r0; r <= range.r2 && labels.length < 200; r++) {
    labels.push(single ? String(r + 1) : label(at(range.c1, r)))
    for (const s of series) { const n = num(at(s.column, r)); s.values.push(Number.isFinite(n) ? n : null) }
  }
  if (!labels.length || !series.some(s => s.values.some(v => v != null))) return { error: 'Keine Zahlen im Bereich' }
  return { labels, series: series.slice(0, 8).map(({ name, values }) => ({ name, values })) }
}

// Achse wie Excel: beginnt bei 0, außer die Daten liegen weit davon; Schritt 1/2/2,5/5 × 10^n, höchstens 8 Schritte.
export function valueAxis (low, high) {
  let min = Math.min(low, high); let max = Math.max(low, high)
  if (!Number.isFinite(min) || !Number.isFinite(max)) min = max = 0
  if (max - min <= Math.max(Math.abs(min), Math.abs(max)) * 1e-9) min = max
  if (min >= 0 && max - min >= max / 6) min = 0
  else if (max <= 0 && max - min >= -min / 6) max = 0
  if (min === max) { if (min > 0) min = 0; else if (max < 0) max = 0; else max = 1 }
  const rough = (max - min) / 8
  const mag = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].find(n => n * mag >= rough * (1 - 1e-9)) * mag
  const round = v => Number(v.toPrecision(12))
  const first = Math.floor(min / step + 1e-9); const last = Math.ceil(max / step - 1e-9)
  const ticks = []
  for (let n = first; n <= last && ticks.length <= 10; n++) ticks.push(round(n * step))
  return { min: ticks[0], max: ticks[ticks.length - 1], step, ticks }
}

const fmtNum = v => Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Mio.' : v.toLocaleString('de-DE', { maximumFractionDigits: 2 })
const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const short = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s

// SVG des Diagramms. Farben über CSS-Klassen .s0 … .s7 (siehe app.css), Text in currentColor.
export function chartSvg (data, type, W = 480, H = 280) {
  if (data.error) return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${x(data.error)}"><text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="muted">${x(data.error)}</text></svg>`
  const round = type === 'pie' || type === 'doughnut'
  const legend = (data.series.length > 1 && type !== 'kpi') || round
  const items = round ? data.labels : data.series.map(s => s.name)
  let leg = ''
  if (legend) {
    let lx = 8; let ly = H - 8
    items.slice(0, 12).forEach((name, i) => {
      const t = short(name, 18); const w = 22 + t.length * 6.6
      if (lx + w > W) { lx = 8; ly -= 16 }
      leg += `<rect x="${lx}" y="${ly - 9}" width="10" height="10" rx="2" class="s${i % 8}"/><text x="${lx + 14}" y="${ly}" class="lg">${x(t)}</text>`
      lx += w
    })
  }
  const bottom = legend ? 30 + (items.length > 6 ? 16 : 0) : 8
  let body = ''
  if (type === 'kpi') {
    const k = kpiOf(data)
    if (!k) return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Keine Zahlen"><text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="muted">Keine Zahlen</text></svg>`
    const cx = W / 2
    let spark = ''
    if (k.values.length > 1) {
      const lo = Math.min(...k.values); const hi = Math.max(...k.values); const sw = Math.min(W - 40, 320); const sx = cx - sw / 2; const sy = H - 70; const sh = 44
      const pts = k.values.map((v, i) => `${(sx + i / (k.values.length - 1) * sw).toFixed(1)},${(sy + sh - (hi === lo ? sh / 2 : (v - lo) / (hi - lo) * sh)).toFixed(1)}`)
      spark = `<path d="M${pts.join(' L')}" class="line s0"/><circle cx="${pts[pts.length - 1].split(',')[0]}" cy="${pts[pts.length - 1].split(',')[1]}" r="4" class="s0"/>`
    }
    const trend = k.delta == null ? '' : `<text x="${cx}" y="${H / 2 + 26}" text-anchor="middle" class="kpi-d ${k.delta > 0 ? 'up' : k.delta < 0 ? 'down' : ''}">${k.delta > 0 ? '▲' : k.delta < 0 ? '▼' : '●'} ${k.delta > 0 ? '+' : ''}${x(fmtNum(k.delta))}${k.pct != null && Number.isFinite(k.pct) ? ` (${k.pct > 0 ? '+' : ''}${x(k.pct.toLocaleString('de-DE', { maximumFractionDigits: 1 }))} %)` : ''} ggü. ${x(short(String(k.beforeLabel), 16))}</text>`
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Kennzahl ${x(k.name)}: ${x(fmtNum(k.value))}"><text x="${cx}" y="34" text-anchor="middle" class="kpi-l">${x(short(`${k.name} · ${k.label}`, 48))}</text><text x="${cx}" y="${H / 2 - 4}" text-anchor="middle" class="kpi-v">${x(fmtNum(k.value))}</text>${trend}${spark}</svg>`
  }
  if (type === 'pie' || type === 'doughnut') {
    const vals = data.series[0].values.map(v => Math.max(0, v || 0))
    const total = vals.reduce((a, b) => a + b, 0)
    const cx = W / 2; const cy = (H - bottom) / 2 + 4; const rad = Math.min(W, H - bottom) / 2 - 12
    if (!total) body = `<text x="${cx}" y="${cy}" text-anchor="middle" class="muted">Keine positiven Werte</text>`
    const ring = type === 'doughnut'; const inner = rad * 0.58
    let a = -Math.PI / 2
    vals.forEach((v, i) => {
      if (!v || !total) return
      const b = a + v / total * Math.PI * 2
      const big = b - a > Math.PI ? 1 : 0
      const p = (t, r = rad) => `${(cx + r * Math.cos(t)).toFixed(1)},${(cy + r * Math.sin(t)).toFixed(1)}`
      const tip = `<title>${x(data.labels[i])}: ${fmtNum(v)} (${Math.round(v / total * 100)} %)</title>`
      if (ring) {
        // ganzer Ring: zwei Halbbögen, sonst ein Ringsegment
        const b2 = v === total ? a + Math.PI * 2 - 1e-4 : b
        const big2 = b2 - a > Math.PI ? 1 : 0
        body += `<path d="M${p(a)} A${rad},${rad} 0 ${big2} 1 ${p(b2)} L${p(b2, inner)} A${inner},${inner} 0 ${big2} 0 ${p(a, inner)} Z" class="s${i % 8} slice">${tip}</path>`
      } else {
        body += v === total ? `<circle cx="${cx}" cy="${cy}" r="${rad}" class="s${i % 8}">${tip}</circle>`
          : `<path d="M${cx},${cy} L${p(a)} A${rad},${rad} 0 ${big} 1 ${p(b)} Z" class="s${i % 8} slice">${tip}</path>`
      }
      a = b
    })
    if (ring && total) body += `<text x="${cx}" y="${cy + 2}" text-anchor="middle" class="kpi-r">${x(fmtNum(total))}</text><text x="${cx}" y="${cy + 20}" text-anchor="middle" class="tick">gesamt</text>`
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${ring ? 'Ringdiagramm' : 'Tortendiagramm'}">${body}${leg}</svg>`
  }
  let all = data.series.flatMap(s => s.values).filter(v => v != null)
  if (type === 'stacked') {
    // Achse über die Summen je Kategorie (positiv nach oben, negativ nach unten)
    all = data.labels.flatMap((_, i) => { let pos = 0; let neg = 0; for (const s of data.series) { const v = s.values[i] || 0; if (v > 0) pos += v; else neg += v } return [pos, neg] })
  }
  const ax = valueAxis(Math.min(...all), Math.max(...all))
  if (type === 'scatter') return scatterSvg(data, ax, W, H, bottom, body, leg)
  const left = 12 + Math.max(...ax.ticks.map(t => fmtNum(t).length)) * 6.6
  const top = 10; const plotH = H - top - bottom - 22; const plotW = W - left - 10
  const y = v => top + plotH - (v - ax.min) / (ax.max - ax.min) * plotH
  for (const t of ax.ticks) body += `<line x1="${left}" x2="${left + plotW}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="grid${t === 0 ? ' zero' : ''}"/><text x="${left - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end" class="tick">${x(fmtNum(t))}</text>`
  const n = data.labels.length; const band = plotW / n
  const every = Math.max(1, Math.ceil(n * 48 / plotW))
  data.labels.forEach((l, i) => { if (i % every === 0) body += `<text x="${(left + band * (i + 0.5)).toFixed(1)}" y="${top + plotH + 16}" text-anchor="middle" class="tick">${x(short(l, Math.max(4, Math.floor(band * every / 7))))}</text>` })
  const base = y(Math.max(ax.min, Math.min(0, ax.max)))
  if (type === 'line' || type === 'area') {
    if (type === 'area') {
      data.series.forEach((s, si) => {
        // gefüllte Fläche bis zur Nulllinie, je zusammenhängendem Abschnitt
        let seg = []
        const flush = () => { if (seg.length > 1) body += `<path d="M${seg[0][0]},${base.toFixed(1)} L${seg.map(([px, py]) => `${px},${py}`).join(' L')} L${seg[seg.length - 1][0]},${base.toFixed(1)} Z" class="area s${si % 8}"/>`; seg = [] }
        s.values.forEach((v, i) => { if (v == null) return flush(); seg.push([(left + band * (i + 0.5)).toFixed(1), y(v).toFixed(1)]) })
        flush()
      })
    }
    data.series.forEach((s, si) => {
      let d = ''
      s.values.forEach((v, i) => { if (v == null) return; d += `${d && s.values[i - 1] != null ? 'L' : 'M'}${(left + band * (i + 0.5)).toFixed(1)},${y(v).toFixed(1)} ` })
      body += `<path d="${d}" class="line s${si % 8}"/>`
      s.values.forEach((v, i) => { if (v != null) body += `<circle cx="${(left + band * (i + 0.5)).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" class="s${si % 8}"><title>${x(s.name)} · ${x(data.labels[i])}: ${fmtNum(v)}</title></circle>` })
    })
  } else if (type === 'stacked') {
    const bw = Math.max(2, band * 0.62)
    data.labels.forEach((l, i) => {
      let pos = 0; let neg = 0
      data.series.forEach((s, si) => {
        const v = s.values[i]; if (v == null || v === 0) return
        const from = v > 0 ? pos : neg; const to = from + v
        if (v > 0) pos = to; else neg = to
        const y1 = Math.min(y(from), y(to)); const h = Math.max(1, Math.abs(y(to) - y(from)))
        body += `<rect x="${(left + band * i + band * 0.19).toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" class="s${si % 8}"><title>${x(s.name)} · ${x(l)}: ${fmtNum(v)}</title></rect>`
      })
    })
  } else {
    const k = data.series.length; const bw = Math.max(2, band * 0.72 / k)
    data.series.forEach((s, si) => s.values.forEach((v, i) => {
      if (v == null) return
      const bx = left + band * i + band * 0.14 + bw * si
      const top2 = Math.min(y(v), base); const h = Math.max(1, Math.abs(y(v) - base))
      body += `<rect x="${bx.toFixed(1)}" y="${top2.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2" class="s${si % 8}"><title>${x(s.name)} · ${x(data.labels[i])}: ${fmtNum(v)}</title></rect>`
    }))
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${{ line: 'Liniendiagramm', area: 'Flächendiagramm', stacked: 'Gestapeltes Balkendiagramm' }[type] || 'Balkendiagramm'}">${body}${leg}</svg>`
}

// Streudiagramm: erste Spalte = x (Zahlen; sonst die laufende Nummer), weitere Spalten = y je Reihe
function scatterSvg (data, ay, W, H, bottom, body, leg) {
  const xs = data.labels.map((l, i) => { const n = num(l); return Number.isFinite(n) ? n : i + 1 })
  const axx = valueAxis(Math.min(...xs), Math.max(...xs))
  const left = 12 + Math.max(...ay.ticks.map(t => fmtNum(t).length)) * 6.6
  const top = 10; const plotH = H - top - bottom - 22; const plotW = W - left - 16
  const y = v => top + plotH - (v - ay.min) / (ay.max - ay.min) * plotH
  const xp = v => left + (v - axx.min) / ((axx.max - axx.min) || 1) * plotW
  for (const t of ay.ticks) body += `<line x1="${left}" x2="${left + plotW}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="grid${t === 0 ? ' zero' : ''}"/><text x="${left - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end" class="tick">${x(fmtNum(t))}</text>`
  const every = Math.max(1, Math.ceil(axx.ticks.length * 44 / plotW))
  axx.ticks.forEach((t, i) => { if (i % every === 0) body += `<line x1="${xp(t).toFixed(1)}" x2="${xp(t).toFixed(1)}" y1="${top}" y2="${top + plotH}" class="grid"/><text x="${xp(t).toFixed(1)}" y="${top + plotH + 16}" text-anchor="middle" class="tick">${x(fmtNum(t))}</text>` })
  data.series.forEach((s, si) => s.values.forEach((v, i) => {
    if (v == null) return
    body += `<circle cx="${xp(xs[i]).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4.5" class="s${si % 8} dot"><title>${x(s.name)} · ${x(data.labels[i])}: ${fmtNum(v)}</title></circle>`
  }))
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Streudiagramm">${body}${leg}</svg>`
}

// ---------- Pivot ----------
function aggState () { return { sum: 0, count: 0, n: 0, min: Infinity, max: -Infinity } }
function aggAdd (s, v) {
  if (v == null || v === '' || isErr(v)) return
  s.count++
  const n = num(v)
  if (Number.isFinite(n)) { s.sum += n; s.n++; s.min = Math.min(s.min, n); s.max = Math.max(s.max, n) }
}
function aggDone (s, kind) {
  if (kind === 'count') return s.count
  if (!s.n) return 0
  if (kind === 'average') return Math.round(s.sum / s.n * 100) / 100
  if (kind === 'min') return s.min
  if (kind === 'max') return s.max
  return Math.round(s.sum * 1e9) / 1e9
}

// Ergebnis: { header: [...], rows: [[...]], error? } – letzte Zeile und Spalte sind Gesamt.
export function pivotTable (vals, view) {
  const range = parseRange(view.range)
  if (!range || range.r2 <= range.r1) return { error: 'Bereich braucht eine Kopfzeile und Daten' }
  const fs = fields(vals, range)
  const by = new Map(fs.map(f => [f.name, f.column]))
  const kind = AGGREGATES[view.aggregate] ? view.aggregate : (view.values ? 'sum' : 'count')
  for (const f of [view.rows, view.columns, view.values]) if (f && !by.has(f)) return { error: `Feld „${f}“ gibt es im Bereich nicht. Felder: ${fs.map(f => f.name).join(', ')}` }
  if (!view.rows) return { error: 'Zeilenfeld fehlt' }
  const at = (c, r) => vals[colName(c) + (r + 1)]
  const valueName = view.values ? `${AGGREGATES[kind]} von ${view.values}` : 'Anzahl'
  const recs = []
  for (let r = range.r1 + 1; r <= range.r2; r++) {
    let empty = true
    for (let c = range.c1; c <= range.c2; c++) if (at(c, r) != null && at(c, r) !== '') { empty = false; break }
    if (empty) continue
    recs.push({ row: label(at(by.get(view.rows), r)), col: view.columns ? label(at(by.get(view.columns), r)) : valueName, v: view.values ? at(by.get(view.values), r) : 1 })
  }
  const sort = a => [...new Set(a)].sort((p, q) => p.localeCompare(q, 'de', { numeric: true }))
  const rk = sort(recs.map(r => r.row)); const ck = sort(recs.map(r => r.col))
  if (rk.length > 500 || ck.length > 50) return { error: `Zu viele Werte (${rk.length} Zeilen × ${ck.length} Spalten). Wähle Felder mit weniger verschiedenen Werten.` }
  const cell = new Map(); const rt = new Map(); const ct = new Map(); const gt = aggState()
  const get = (m, k) => { if (!m.has(k)) m.set(k, aggState()); return m.get(k) }
  for (const r of recs) { aggAdd(get(cell, r.row + '\u0000' + r.col), r.v); aggAdd(get(rt, r.row), r.v); aggAdd(get(ct, r.col), r.v); aggAdd(gt, r.v) }
  const multi = ck.length > 1
  const header = [view.rows, ...ck, ...(multi ? ['Gesamt'] : [])]
  const rows = rk.map(k => [k, ...ck.map(c => aggDone(cell.get(k + '\u0000' + c) || aggState(), kind)), ...(multi ? [aggDone(rt.get(k), kind)] : [])])
  rows.push(['Gesamt', ...ck.map(c => aggDone(ct.get(c), kind)), ...(multi ? [aggDone(gt, kind)] : [])])
  return { header, rows, fields: fs.map(f => f.name) }
}

export const pivotText = p => p.error ? p.error : [p.header, ...p.rows].map(r => r.map(v => typeof v === 'number' ? fmtNum(v) : v).join(' | ')).join('\n')
export const pivotHtml = p => p.error
  ? `<p class="muted">${x(p.error)}</p>`
  : `<table class="pivot"><thead><tr>${p.header.map(h => `<th>${x(h)}</th>`).join('')}</tr></thead><tbody>${p.rows.map((r, i) => `<tr${i === p.rows.length - 1 ? ' class="total"' : ''}>${r.map((v, j) => j ? `<td class="num">${x(fmtNum(v))}</td>` : `<th>${x(v)}</th>`).join('')}</tr>`).join('')}</tbody></table>`

// Prüft und normalisiert eine Auswertung (für MCP und Oberfläche). Gibt { view } oder { error }.
export function cleanView (v) {
  const range = parseRange(v.range)
  if (!range) return { error: `Ungültiger Bereich „${v.range}“, z. B. A1:C10` }
  const base = { id: v.id, kind: v.kind, range: rangeText(range), title: String(v.title || '').slice(0, 120) }
  if (v.kind === 'chart') return { view: { ...base, type: CHART_TYPES[v.type] ? v.type : 'bar' } }
  if (v.kind === 'pivot') {
    if (!v.rows) return { error: 'Pivot braucht ein Zeilenfeld (rows)' }
    return { view: { ...base, rows: String(v.rows), columns: v.columns ? String(v.columns) : '', values: v.values ? String(v.values) : '', aggregate: AGGREGATES[v.aggregate] ? v.aggregate : (v.values ? 'sum' : 'count') } }
  }
  if (v.kind === 'scale') return { view: { ...base, scheme: SCALES[v.scheme] ? v.scheme : 'gruen' } }
  return { error: 'Art muss chart, pivot oder scale sein' }
}

// ---------- Farbskala (#3): Zellen eines Bereichs nach Wert einfärben ----------
export const SCALES = { gruen: 'Weiß → Grün', rotgruen: 'Rot → Gelb → Grün', gruenrot: 'Grün → Gelb → Rot', blau: 'Weiß → Blau' }
const STOPS = { gruen: [[255, 255, 255], [42, 157, 120]], blau: [[255, 255, 255], [79, 124, 255]], rotgruen: [[229, 72, 77], [245, 205, 80], [42, 157, 120]], gruenrot: [[42, 157, 120], [245, 205, 80], [229, 72, 77]] }
export function scaleColor (scheme, t) {
  const st = STOPS[scheme] || STOPS.gruen
  const k = Math.max(0, Math.min(1, t)) * (st.length - 1); const i = Math.min(st.length - 2, Math.floor(k)); const f = k - i
  return `rgb(${st[i].map((a, j) => Math.round(a + (st[i + 1][j] - a) * f)).join(',')})`
}
// Füllung mit Transparenz: liest sich in hell und dunkel (Text bleibt in Textfarbe)
export function scaleFill (scheme, t) {
  const st = STOPS[scheme] || STOPS.gruen
  if (st.length === 2) return `rgba(${st[1].join(',')},${(0.08 + 0.72 * Math.max(0, Math.min(1, t))).toFixed(2)})`
  return scaleColor(scheme, t).replace('rgb(', 'rgba(').replace(')', ',0.62)')
}
// Map Zelle -> { bg, t } für alle Zahlen im Bereich
export function scaleCells (vals, view) {
  const out = new Map()
  const r = parseRange(view.range); if (!r) return out
  const cellsIn = []
  for (let rr = r.r1; rr <= r.r2; rr++) for (let cc = r.c1; cc <= r.c2; cc++) { const k = colName(cc) + (rr + 1); const v = vals[k]; if (typeof v === 'number' && Number.isFinite(v)) cellsIn.push([k, v]) }
  if (!cellsIn.length) return out
  const lo = Math.min(...cellsIn.map(c => c[1])); const hi = Math.max(...cellsIn.map(c => c[1]))
  for (const [k, v] of cellsIn) { const t = hi === lo ? 0.5 : (v - lo) / (hi - lo); out.set(k, { bg: scaleFill(view.scheme, t), t }) }
  return out
}
export function scaleLegend (vals, view) {
  const m = scaleCells(vals, view)
  if (!m.size) return '<p class="muted small">Keine Zahlen im Bereich.</p>'
  const nums = []; const r = parseRange(view.range)
  for (let rr = r.r1; rr <= r.r2; rr++) for (let cc = r.c1; cc <= r.c2; cc++) { const v = vals[colName(cc) + (rr + 1)]; if (typeof v === 'number' && Number.isFinite(v)) nums.push(v) }
  const grad = [0, 0.25, 0.5, 0.75, 1].map(t => scaleFill(view.scheme, t)).join(',')
  return `<div class="scale-legend"><span class="small">${x(fmtNum(Math.min(...nums)))}</span><span class="scale-bar" style="background:linear-gradient(90deg,${grad})"></span><span class="small">${x(fmtNum(Math.max(...nums)))}</span></div><p class="muted small">${m.size} Zellen eingefärbt.</p>`
}
