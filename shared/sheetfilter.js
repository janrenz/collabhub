// Spaltenfilter für Tabellen (#5), wie der AutoFilter in Excel.
// Ein Filter gehört zur Ansicht einer Person (nicht zum Dokument): andere sehen weiter alle Zeilen.
// filter = { hr: Kopfzeile (0-basiert), c1, c2: Spalten, cols: { [c]: { off: [Werte, die ausgeblendet sind], q: 'enthält' } } }
import { display, ref } from './formula.js'

// Anzeigetext einer Zelle, so wie er im Raster steht ('' für leer)
export const cellText = (vals, c, r) => { const v = vals[ref(c, r)]; return v === undefined || v === null ? '' : String(display(v)) }

// Letzte Zeile mit Inhalt in den Filterspalten (Datenbereich unter der Kopfzeile)
export function lastRow (vals, f) {
  let last = f.hr
  for (const k of Object.keys(vals)) {
    const m = /^([A-Z]+)(\d+)$/.exec(k); if (!m) continue
    let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64
    c -= 1
    const r = Number(m[2]) - 1
    if (c >= f.c1 && c <= f.c2 && r > last && cellText(vals, c, r) !== '') last = r
  }
  return last
}

const active = col => col && ((col.off && col.off.length) || (col.q && String(col.q).trim()))
export const isActive = f => !!f && Object.values(f.cols || {}).some(active)

// Menge der ausgeblendeten Zeilen (0-basiert). Kopfzeile und Zeilen außerhalb des Datenbereichs bleiben sichtbar.
export function hiddenRows (vals, f) {
  const out = new Set()
  if (!isActive(f)) return out
  const end = lastRow(vals, f)
  const rules = Object.entries(f.cols).filter(([, col]) => active(col)).map(([c, col]) => ({
    c: Number(c), off: new Set(col.off || []), q: String(col.q || '').trim().toLowerCase()
  }))
  for (let r = f.hr + 1; r <= end; r++) {
    for (const rule of rules) {
      const t = cellText(vals, rule.c, r)
      if (rule.off.has(t) || (rule.q && !t.toLowerCase().includes(rule.q))) { out.add(r); break }
    }
  }
  return out
}

// Verschiedene Werte einer Spalte im Datenbereich, sortiert (Zahlen numerisch), mit Anzahl
export function distinctValues (vals, f, c, max = 500) {
  const end = lastRow(vals, f)
  const n = new Map()
  for (let r = f.hr + 1; r <= end; r++) { const t = cellText(vals, c, r); n.set(t, (n.get(t) || 0) + 1) }
  return [...n.entries()].sort(([a], [b]) => (a === '') - (b === '') || a.localeCompare(b, 'de', { numeric: true, sensitivity: 'base' })).slice(0, max).map(([value, count]) => ({ value, count }))
}
