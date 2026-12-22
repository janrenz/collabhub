// Auswahl-Spalten in Tabellen: feste Werte je Spalte (Browser und Server, reine Funktionen).
// Im Y.Doc: Y.Map 'selects' id -> { id, col: Spalte ab 0, from: erste Zeile ab 0, options: [{ text, c: Farbe 0–7 }] }
// Eine Regel gilt für die ganze Spalte ab `from` (Kopfzeilen darüber bleiben frei). Formeln sind immer erlaubt.
import { parseRef, ref, colName } from './formula.js'

export const SELECT_COLORS = ['Grün', 'Blau', 'Orange', 'Violett', 'Grau', 'Gelb', 'Türkis', 'Rot'] // Reihenfolge wie .db-chip[data-c]
export const MAX_SELECT_OPTIONS = 100
export const MAX_OPTION_LENGTH = 100
const MAX_COL = 701 // ZZ

const norm = s => String(s ?? '').trim().toLocaleLowerCase('de')
const isFormula = v => String(v ?? '').startsWith('=')

// Regel prüfen und vereinheitlichen; Rückgabe { rule } oder { error }. options: Texte oder { text, c }
export function cleanSelect (r) {
  const col = Number(r?.col); const from = Number(r?.from ?? 1)
  if (!Number.isInteger(col) || col < 0 || col > MAX_COL) return { error: 'Spalte fehlt oder ist ungültig (z. B. C).' }
  if (!Number.isInteger(from) || from < 0 || from > 100000) return { error: 'Die erste Zeile muss eine Zahl ab 1 sein.' }
  const options = []; const seen = new Set()
  for (const o of Array.isArray(r.options) ? r.options : []) {
    const text = String(o && typeof o === 'object' ? o.text ?? '' : o ?? '').replace(/\s+/g, ' ').trim()
    if (!text) continue
    if (text.length > MAX_OPTION_LENGTH) return { error: `„${text.slice(0, 30)}…“ ist zu lang (höchstens ${MAX_OPTION_LENGTH} Zeichen).` }
    if (isFormula(text)) return { error: 'Ein Wert darf nicht mit = beginnen.' }
    if (seen.has(norm(text))) return { error: `„${text}“ steht doppelt in der Liste.` }
    seen.add(norm(text))
    const c = Number(o?.c)
    options.push({ text, c: o && typeof o === 'object' && Number.isInteger(c) && c >= 0 && c < SELECT_COLORS.length ? c : options.length % SELECT_COLORS.length })
  }
  if (!options.length) return { error: 'Mindestens einen Wert angeben.' }
  if (options.length > MAX_SELECT_OPTIONS) return { error: `Höchstens ${MAX_SELECT_OPTIONS} Werte je Spalte.` }
  const id = /^[\w-]{1,40}$/.test(r.id || '') ? r.id : 's' + Math.random().toString(16).slice(2, 10)
  return { rule: { id, col, from, options } }
}

// Spalte -> Regel. selects: { id: Regel } (aus Y.Map.toJSON()); bei zwei Regeln je Spalte gewinnt die mit der größeren ID (überall gleich)
export function byColumn (selects) {
  const out = new Map()
  for (const id of Object.keys(selects || {}).sort()) { const r = selects[id]; if (r && Array.isArray(r.options) && Number.isInteger(r.col)) out.set(r.col, r) }
  return out
}
export const ruleAt = (cols, c, r) => { const x = cols.get(c); return x && r >= x.from ? x : null }

// Eintrag der Liste zu einem Wert (Groß-/Kleinschreibung egal), sonst null
export const optionOf = (rule, v) => rule.options.find(o => norm(o.text) === norm(v)) || null

// Rohwert für eine Auswahl-Zelle: { value } in der Schreibweise der Liste oder { error }. Leer und Formeln sind erlaubt.
export function fit (rule, value) {
  const v = String(value ?? '')
  if (v.trim() === '' || isFormula(v)) return { value: v }
  const o = optionOf(rule, v)
  return o ? { value: o.text } : { error: `„${v.trim().slice(0, 60)}“ steht nicht in der Auswahl von Spalte ${colName(rule.col)}. Möglich: ${rule.options.map(x => x.text).join(', ')}` }
}

// Mehrere Zellen prüfen (Agenten): { cells } mit vereinheitlichten Werten oder { error }
export function fitCells (selects, cells) {
  const cols = byColumn(selects); const out = {}; const errors = []
  for (const [k, v] of Object.entries(cells)) {
    const p = parseRef(k); const rule = p && ruleAt(cols, p[0], p[1])
    const f = rule ? fit(rule, v) : { value: v }
    if (f.error) errors.push(`${k}: ${f.error}`); else out[k] = f.value
  }
  return errors.length ? { error: errors.slice(0, 5).join('\n') + (errors.length > 5 ? `\n… und ${errors.length - 5} weitere` : '') } : { cells: out }
}

// Belegte Zellen, deren Rohwert nicht zur Liste passt: [{ cell, value }]
export function misfits (rule, cells) {
  const out = []
  for (const [k, v] of Object.entries(cells)) { const p = parseRef(k); if (p && p[0] === rule.col && p[1] >= rule.from && fit(rule, v).error) out.push({ cell: ref(p[0], p[1]), value: String(v) }) }
  return out
}

// Umbenannte Werte in den Zellen nachziehen. renames: { alt: neu } -> { A2: neu }
export function renameCells (rule, cells, renames) {
  const m = new Map(Object.entries(renames).map(([a, b]) => [norm(a), b])); const set = {}
  for (const [k, v] of Object.entries(cells)) {
    const p = parseRef(k); if (!p || p[0] !== rule.col || p[1] < rule.from || isFormula(v)) continue
    const n = m.get(norm(v)); if (n !== undefined && n !== v) set[k] = n
  }
  return set
}

// Regeln nach Einfügen/Löschen von Zeilen oder Spalten: { set: { id: Regel }, del: [id] }
export function shiftSelects (selects, axis, at, n) {
  const set = {}; const del = []
  for (const [id, r] of Object.entries(selects || {})) {
    const p = axis === 'col' ? r.col : r.from
    let q = p
    // Zeilen genau an der ersten Auswahl-Zeile gehören zur Auswahl: die Regel beginnt dann weiter dort
    if (n > 0) { if (axis === 'col' ? p >= at : p > at) q = p + n } else if (p >= at - n) q = p + n
    else if (p >= at) { if (axis === 'col') { del.push(id); continue } q = at }
    if (q > MAX_COL && axis === 'col') { del.push(id); continue }
    if (q !== p) set[id] = { ...r, [axis === 'col' ? 'col' : 'from']: q }
  }
  return { set, del }
}

// Lesbare Fassung für Agenten: { C: { ab_zeile: 2, werte: [...] } }
export const selectsView = (selects, cells = {}) => Object.fromEntries([...byColumn(selects)].sort((a, b) => a[0] - b[0]).map(([c, r]) => {
  const bad = misfits(r, cells)
  return [colName(c), { ab_zeile: r.from + 1, werte: r.options.map(o => o.text), ...(bad.length ? { nicht_in_der_liste: bad.slice(0, 20).map(b => `${b.cell}: ${b.value}`) } : {}) }]
}))
