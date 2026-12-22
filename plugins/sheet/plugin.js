// Art „sheet“: Tabelle mit Formeln, Diagrammen und Pivots (shared/formula.js, shared/analysis.js).
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import * as sheetio from '../../server/sheetio.js'
import { newId } from '../../server/store.js'
import { PUBLIC_URL } from '../../server/auth.js'
import { sheetThumb } from '../../server/thumbs.js'
import { computeAll, display, parseRef, colName, spills } from '../../shared/formula.js'
import { shiftCells, shiftRangeText, sortRange } from '../../shared/sheetops.js'
import { cleanSelect, byColumn, fitCells, misfits, renameCells, shiftSelects, selectsView } from '../../shared/sheetselect.js'
import { cleanFormat, formatList, formatsView, shiftFormats, nextOrder, areaText, FORMAT_OPS, FORMAT_COLORS, MAX_FORMATS } from '../../shared/sheetformat.js'
import { parseRange as parseBox, chartData, pivotTable, pivotText, cleanView, CHART_TYPES, AGGREGATES, MAX_VIEWS, SCALES, scaleCells } from '../../shared/analysis.js'

const hilfe = 'Zellen "A1" -> Wert oder Formel. Rund 140 Funktionen wie in Excel (SUM, AVERAGE, IF, IFERROR, VLOOKUP, INDEX/MATCH, SUMIFS, COUNTIFS, TEXT, DATE, …), englisch mit Komma (=IF(A1>5,"ja","nein")) oder deutsch mit Semikolon (=WENN(A1>5;"ja";"nein"), =SUMME(B2:B9)). & verbindet Text. Ändern mit sheet_set; Zeilen/Spalten einfügen, löschen und sortieren mit sheet_structure; Diagramme und Pivot-Tabellen mit sheet_view; Spalten mit festen Werten zum Auswählen (Status, Priorität …) mit sheet_select; Zellen oder Zeilen je nach Wert einfärben (bedingte Formatierung) mit sheet_format; Export/Import mit export_table/import_table.'

// Auswertungen (Diagramme, Pivots) mit ihrem aktuellen Ergebnis, für Agenten lesbar
export function viewsView (cells, views, vals = computeAll(cells)) {
  return views.map(v => v.kind === 'pivot'
    ? { ...v, ergebnis: pivotText(pivotTable(vals, v)) }
    : v.kind === 'scale' ? { ...v, eingefaerbt: scaleCells(vals, v).size }
    : { ...v, daten: (d => d.error || d.series.map(s => `${s.name}: ${s.values.map((x, i) => `${d.labels[i]}=${x ?? '–'}`).join(', ')}`).join('\n'))(chartData(vals, v)) })
}
// Tabelle als Text für Agenten. Grenzen aus den berechneten Werten, damit übergelaufene
// Ergebnisse (FILTER, SORTIEREN …) mit drin sind. range (z. B. "A1:F200") liest nur einen Ausschnitt;
// ohne range höchstens MAX_ROWS Zeilen, der Rest wird mit Hinweis weggelassen.
const MAX_ROWS = 500
export function parseRange (range) {
  const [a, b] = String(range || '').split(':')
  const p = parseRef(a); const q = parseRef(b || a)
  if (!p || !q) return null
  return { c0: Math.min(p[0], q[0]), r0: Math.min(p[1], q[1]), c1: Math.max(p[0], q[0]), r1: Math.max(p[1], q[1]) }
}
// "C" -> 2; ungültig -> NaN
const selectCol = c => (/^[A-Za-z]{1,2}$/.test(String(c ?? '').trim()) && parseRef(`${String(c).trim()}1`) || [NaN])[0]
export function sheetView (cells, views = [], { range, selects, formats } = {}) {
  const vals = computeAll(cells)
  let maxC = -1; let maxR = -1
  for (const k of [...Object.keys(cells), ...Object.keys(vals)]) { const r = parseRef(k); if (r) { maxC = Math.max(maxC, r[0]); maxR = Math.max(maxR, r[1]) } }
  const want = range ? parseRange(range) : null
  if (range && !want) throw new Error(`Ungültiger Bereich „${range}“. Beispiel: A1:F200`)
  const c0 = want ? want.c0 : 0; const r0 = want ? want.r0 : 0
  const c1 = want ? Math.min(want.c1, maxC) : maxC
  let r1 = want ? Math.min(want.r1, maxR) : maxR
  let rest = 0
  if (r1 - r0 + 1 > MAX_ROWS * (want ? 4 : 1)) { const lim = MAX_ROWS * (want ? 4 : 1); rest = r1 - r0 + 1 - lim; r1 = r0 + lim - 1 }
  const inside = k => { const r = parseRef(k); return r && r[0] >= c0 && r[0] <= c1 && r[1] >= r0 && r[1] <= r1 }
  const rows = []
  if (c1 >= c0 && r1 >= r0) {
    rows.push(['', ...Array.from({ length: c1 - c0 + 1 }, (_, i) => colName(c0 + i))].join(' | '))
    for (let r = r0; r <= r1; r++) rows.push([String(r + 1), ...Array.from({ length: c1 - c0 + 1 }, (_, i) => display(vals[colName(c0 + i) + (r + 1)] ?? ''))].join(' | '))
  }
  const own = Object.fromEntries(Object.entries(cells).filter(([k]) => inside(k)))
  const formulas = Object.fromEntries(Object.entries(own).filter(([, v]) => String(v).startsWith('=')))
  const out = { tabelle: rows.join('\n'), formeln: formulas, zellen: own }
  const sp = spills(vals)
  if (Object.keys(sp).length) out.ueberlauf = { hinweis: 'Diese Bereiche füllt eine Formel automatisch (Überlauf). Nicht hineinschreiben, sonst entsteht #SPILL!.', bereiche: sp }
  if (want || rest) out.bereich = `${colName(c0)}${r0 + 1}:${colName(Math.max(c1, c0))}${Math.max(r1, r0) + 1}`
  if (maxR >= 0) out.groesse = `${colName(Math.max(maxC, 0))}${maxR + 1}`
  if (rest) out.weitere_zeilen = `${rest} weitere Zeilen nicht gezeigt. Mit read und range (z. B. "A${r1 + 2}:${colName(Math.max(maxC, 0))}${Math.min(maxR + 1, r1 + 1 + MAX_ROWS)}") weiterlesen.`
  if (selects && Object.keys(selects).length) out.auswahl_spalten = selectsView(selects, cells)
  if (formats && Object.keys(formats).length) out.bedingte_formatierung = formatsView(formats, vals)
  if (views.length) out.auswertungen = viewsView(cells, views, vals)
  return out
}

const xlsx = (room, meta) => sheetio.toXlsx(room.cells.toJSON(), meta.title, room.views.toArray(), room.selects.toJSON(), room.formats.toJSON())
export default {
  id: 'sheet', rang: 20, name: 'Tabelle', plural: 'Tabellen', zeichen: '▦', symbol: 'sheet', kurz: 'Listen, Formeln, Diagramme',
  leerOhneTitel: true,
  tour: ['Zahlen, Listen und Rechnungen mit Formeln, Diagrammen und Pivot-Tabellen. Import und Export als Excel.', 'Leg in CollabHub eine Tabelle mit unserem Budget an, mit Summenzeile und Balkendiagramm.'],
  mcpKurz: 'sheet (Tabelle mit Formeln)',
  hilfe,
  starter: t => ({ A1: t }),
  suchtext: room => Object.entries(room.cells.toJSON()).map(([k, v]) => `${k}: ${v}`).join(' · '),
  sichern (room) {
    const cells = room.cells.toJSON()
    if (room.views.length) cells.__views = room.views.toArray()
    if (room.selects.size) cells.__selects = room.selects.toJSON()
    if (room.formats.size) cells.__formats = room.formats.toJSON()
    return JSON.stringify(cells)
  },
  laden (room, data) {
    const cells = JSON.parse(data || '{}')
    const views = Array.isArray(cells.__views) ? cells.__views : []
    for (const [map, key] of [[room.selects, '__selects'], [room.formats, '__formats']]) {
      const next = cells[key] && typeof cells[key] === 'object' ? cells[key] : {}
      for (const k of [...map.keys()]) if (!(k in next)) map.delete(k)
      for (const [k, v] of Object.entries(next)) if (JSON.stringify(map.get(k)) !== JSON.stringify(v)) map.set(k, v)
    }
    delete cells.__views; delete cells.__selects; delete cells.__formats
    if (JSON.stringify(room.views.toArray()) !== JSON.stringify(views)) { room.views.delete(0, room.views.length); room.views.push(views) }
    for (const k of [...room.cells.keys()]) if (!(k in cells)) room.cells.delete(k)
    for (const [k, v] of Object.entries(cells)) if (room.cells.get(k) !== v) room.cells.set(k, v)
  },
  leseBereich: true,
  lesen: (room, opts = {}) => sheetView(room.cells.toJSON(), room.views.toArray(), { ...opts, selects: room.selects.toJSON(), formats: room.formats.toJSON() }),
  oeffentlich: c => ({ cells: c.cells, views: c.views, selects: c.selects, formats: c.formats }),
  fassung (text) { const { __views, __selects, __formats, ...cells } = JSON.parse(text || '{}'); return { cells, views: __views || [], selects: __selects || {}, formats: __formats || {} } },
  vorschau: c => sheetThumb(c.cells),
  downloads: [['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV']],
  dateiname: 'tabelle',
  exporte: {
    xlsx: ({ room, meta }) => ({ typ: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', daten: xlsx(room, meta) }),
    csv: ({ room }) => ({ typ: 'text/csv; charset=utf-8', daten: sheetio.toCsv(room.cells.toJSON()) })
  },
  zip: 'xlsx',
  importe: [{
    endungen: ['xlsx', 'xlsm', 'xls', 'ods', 'csv', 'tsv'], hinweis: '.xlsx, .xls, .ods, .csv',
    lesen ({ buf, filename, name }) {
      let r
      try { r = sheetio.fromFile(buf, filename) } catch { throw new Error('Die Datei ließ sich nicht lesen.') }
      return { titel: name || 'Import', inhalt: sheetio.initial(r), hinweise: r.notes }
    }
  }],
  anlegen: {
    felder: {
      cells: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe('sheet: {"A1":"Name","B1":"=SUMME(B2:B9)"}'),
      auswahl: z.record(z.string(), z.array(z.string())).optional().describe('sheet: Auswahl-Spalten mit festen Werten ab Zeile 2, z. B. {"C":["Offen","In Arbeit","Erledigt"]}')
    },
    bauen ({ cells, auswahl }) {
      const initial = Object.fromEntries(Object.entries(cells || {}).map(([k, v]) => [k.toUpperCase(), String(v)]))
      const selects = {}
      for (const [c, options] of Object.entries(auswahl || {})) {
        const r = cleanSelect({ col: selectCol(c), options })
        if (r.error) throw new Error(`auswahl ${c}: ${r.error}`)
        selects[r.rule.id] = r.rule
      }
      const f = fitCells(selects, initial)
      if (f.error) throw new Error(`${f.error}\nNichts wurde angelegt.`)
      return { inhalt: sheetio.initial({ cells: f.cells, selects }) }
    }
  },
  nurLesend: ['export_table'],
  werkzeuge ({ tool, need, ok, fail, opened, withUi, actor, link }) {
    tool('sheet_set', 'Tabelle: setzt Zellen auf Werte oder Formeln. Leerer Wert löscht die Zelle. In Auswahl-Spalten (siehe read: auswahl_spalten) gehen nur die festgelegten Werte. Gibt die berechnete Tabelle zurück.', {
      id: z.string(),
      cells: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).describe('{"A1":"Posten","B2":120,"B5":"=SUMME(B2:B4)"}')
    }, async ({ id, cells }) => {
      need(id, ['sheet'])
      const clean = {}
      for (const [k, v] of Object.entries(cells)) {
        if (!parseRef(k)) return fail(`Ungültige Zelle ${k}`)
        clean[k.toUpperCase().replace(/\$/g, '')] = v == null ? '' : String(v)
      }
      const f = fitCells(docs.getRoom(id).selects.toJSON(), clean)
      if (f.error) return fail(`${f.error}\nNichts wurde geändert. Neue Werte ergänzt sheet_select.`)
      await docs.agentSetCells(id, actor, f.cells)
      return ok(sheetView(docs.getRoom(id).cells.toJSON()).tabelle)
    })

    tool('sheet_structure', 'Tabelle: Zeilen oder Spalten einfügen/löschen oder einen Bereich sortieren. Formeln, Diagramme und Pivots passen sich an wie in Excel (Bezüge auf gelöschte Zellen werden #BEZUG!). Zeilen zählen ab 1, Spalten als Buchstaben. Gibt die berechnete Tabelle zurück.', {
      id: z.string(),
      op: z.enum(['insert_rows', 'delete_rows', 'insert_columns', 'delete_columns', 'sort']),
      at: z.union([z.string(), z.number().int()]).optional().describe('insert_/delete_rows: Zeilennummer ab 1 (einfügen VOR dieser Zeile); insert_/delete_columns: Spalte wie "C"'),
      count: z.number().int().min(1).max(1000).optional().describe('Anzahl, Standard 1'),
      range: z.string().optional().describe('sort: Bereich wie "A1:D20"'),
      by: z.string().optional().describe('sort: Spalte, nach der sortiert wird, z. B. "B"'),
      descending: z.boolean().optional(),
      header: z.boolean().optional().describe('sort: erste Zeile des Bereichs ist Kopfzeile und bleibt stehen')
    }, async ({ id, op, at, count = 1, range, by, descending = false, header = false }) => {
      need(id, ['sheet'])
      const room = docs.getRoom(id)
      const raw = room.cells.toJSON()
      let d
      if (op === 'sort') {
        const b = parseBox(range || '')
        const col = parseRef(`${by || ''}1`)
        if (!b) return fail('range fehlt oder ist ungültig (z. B. "A1:D20")')
        if (!col || col[0] < b.c1 || col[0] > b.c2) return fail('by muss eine Spalte im Bereich sein (z. B. "B")')
        d = sortRange(raw, computeAll(raw), b, col[0], { desc: descending, header })
      } else {
        const rows = op.endsWith('rows')
        const pos = rows ? Number(at) - 1 : (parseRef(`${at ?? ''}1`) || [NaN])[0]
        if (!Number.isInteger(pos) || pos < 0) return fail(rows ? 'at: Zeilennummer ab 1' : 'at: Spalte wie "C"')
        const n = op.startsWith('insert') ? count : -count
        d = shiftCells(raw, rows ? 'row' : 'col', pos, n)
        for (const [map, move] of [[room.selects, shiftSelects], [room.formats, shiftFormats]]) {
          const s = move(map.toJSON(), rows ? 'row' : 'col', pos, n)
          room.doc.transact(() => { for (const k of s.del) map.delete(k); for (const [k, v] of Object.entries(s.set)) map.set(k, v) }, { actor: actor.id })
        }
        room.doc.transact(() => room.views.toArray().forEach((v, i) => {
          const r = shiftRangeText(v.range, rows ? 'row' : 'col', pos, n)
          if (r && r !== v.range) { room.views.delete(i, 1); room.views.insert(i, [{ ...v, range: r }]) }
        }), { actor: actor.id })
      }
      await docs.agentApplyCells(id, actor, d)
      return ok(sheetView(room.cells.toJSON()).tabelle)
    })

    tool('sheet_view', 'Tabelle: Diagramm, Pivot-Auswertung oder Farbskala anlegen, ändern oder entfernen. Farbskala (kind scale) färbt die Zahlen im Bereich nach Wert ein (scheme). Beide rechnen live aus einem Bereich mit Kopfzeile und erscheinen neben der Tabelle. Diagramm: erste Spalte = Beschriftungen, weitere Spalten = Zahlenreihen. Pivot: gruppiert nach rows (und optional columns) und fasst values zusammen (ohne values: Anzahl). Felder sind die Überschriften der Kopfzeile. Gibt alle Auswertungen mit Ergebnis zurück.', {
      id: z.string(),
      view_id: z.string().optional().describe('ändern/entfernen: ID einer bestehenden Auswertung'),
      remove: z.boolean().optional(),
      kind: z.enum(['chart', 'pivot', 'scale']).optional().describe('beim Anlegen nötig'),
      scheme: z.enum(Object.keys(SCALES)).optional().describe('Farbskala: gruen (Weiß→Grün), rotgruen (Rot→Gelb→Grün, hoch = gut), gruenrot (hoch = schlecht), blau'),
      range: z.string().optional().describe('z. B. A1:C13, mit Kopfzeile'),
      title: z.string().optional(),
      type: z.enum(Object.keys(CHART_TYPES)).optional().describe('Diagramm: bar (Balken), stacked (gestapelte Balken), line (Linie), area (Fläche), pie (Torte) und doughnut (Ring) nutzen die erste Reihe, scatter (Streudiagramm, erste Spalte = x-Zahlen), kpi (Kennzahl: letzter Wert der ersten Reihe mit Veränderung)'),
      rows: z.string().optional().describe('Pivot: Überschrift der Spalte, nach der gruppiert wird'),
      columns: z.string().optional().describe('Pivot: optionale zweite Gruppierung als Spalten'),
      values: z.string().optional().describe('Pivot: Überschrift der Spalte mit den Zahlen'),
      aggregate: z.enum(Object.keys(AGGREGATES)).optional().describe('Pivot: sum, count, average, min, max')
    }, async ({ id, view_id, remove, ...rest }) => {
      need(id, ['sheet'])
      const room = docs.getRoom(id)
      const list = room.views.toArray()
      const i = view_id ? list.findIndex(v => v.id === view_id) : -1
      if (view_id && i < 0) return fail(`Keine Auswertung ${view_id}. Vorhanden: ${list.map(v => v.id).join(', ') || 'keine'}`)
      const origin = { actor: actor.id }
      if (remove) {
        if (i < 0) return fail('remove braucht view_id')
        room.doc.transact(() => room.views.delete(i, 1), origin)
      } else {
        const given = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined))
        const merged = i >= 0 ? { ...list[i], ...given } : { id: newId().slice(0, 8), ...given }
        if (!merged.kind) return fail('kind fehlt (chart oder pivot)')
        if (i < 0 && list.length >= MAX_VIEWS) return fail(`Höchstens ${MAX_VIEWS} Auswertungen je Tabelle`)
        const r = cleanView(merged)
        if (r.error) return fail(r.error)
        if (r.view.kind === 'pivot') { const t = pivotTable(computeAll(room.cells.toJSON()), r.view); if (t.error && (t.error.startsWith('Feld') || /Zeilenfeld|Kopfzeile/.test(t.error))) return fail(t.error) }
        room.doc.transact(() => { if (i >= 0) room.views.delete(i, 1); room.views.insert(i >= 0 ? i : room.views.length, [r.view]) }, origin)
      }
      docs.addVersion(room, [actor.id])
      return ok(viewsView(room.cells.toJSON(), room.views.toArray()))
    })

    tool('sheet_select', 'Tabelle: Auswahl-Spalte festlegen, ändern oder entfernen. In der Spalte wählen Menschen dann aus einer Liste fester Werte (z. B. Status, Priorität), andere Eingaben werden abgelehnt; Formeln bleiben erlaubt. options ersetzt die ganze Liste, Reihenfolge = Anzeige. rename benennt Werte um und zieht die Zellen mit. Vorhandene Werte, die nicht in der Liste stehen, bleiben erhalten und werden gemeldet. Ohne options und remove: zeigt die Auswahl-Spalten.', {
      id: z.string(),
      column: z.string().optional().describe('Spalte wie "C"'),
      options: z.array(z.string()).optional().describe('Feste Werte, z. B. ["Offen","In Arbeit","Erledigt"]'),
      first_row: z.number().int().min(1).optional().describe('Erste Zeile mit Auswahl, Standard 2 (Zeile 1 = Kopfzeile)'),
      rename: z.record(z.string(), z.string()).optional().describe('{"alter Wert":"neuer Wert"}'),
      remove: z.boolean().optional().describe('Auswahl aufheben; die Zellen behalten ihre Werte')
    }, async ({ id, column, options, first_row, rename, remove }) => {
      need(id, ['sheet'])
      const room = docs.getRoom(id)
      const view = () => selectsView(room.selects.toJSON(), room.cells.toJSON())
      if (!options && !remove && !rename && first_row === undefined) return ok(view())
      const col = selectCol(column)
      if (!Number.isInteger(col)) return fail('column: Spalte wie "C"')
      const old = byColumn(room.selects.toJSON()).get(col)
      const drop = () => { for (const [k, r] of Object.entries(room.selects.toJSON())) if (r.col === col) room.selects.delete(k) }
      const origin = { actor: actor.id }
      if (remove) {
        if (!old) return fail(`Spalte ${column} ist keine Auswahl-Spalte.`)
        room.doc.transact(drop, origin)
      } else {
        if (!old && !options) return fail(`Spalte ${column} ist noch keine Auswahl-Spalte. options angeben.`)
        const known = new Map((old?.options || []).map(o => [o.text, o]))
        for (const a of Object.keys(rename || {})) if (!known.has(a)) return fail(`rename: „${a}“ steht nicht in der Auswahl. Vorhanden: ${[...known.keys()].join(', ')}`)
        // Farben bekannter Werte behalten, auch nach dem Umbenennen
        const colors = new Map([...known.values()].map(o => [rename?.[o.text] ?? o.text, o.c]))
        const texts = options || old.options.map(o => rename?.[o.text] ?? o.text)
        const r = cleanSelect({ id: old?.id, col, from: first_row ? first_row - 1 : old?.from ?? 1, options: texts.map(t => colors.has(t.trim()) ? { text: t, c: colors.get(t.trim()) } : t) })
        if (r.error) return fail(r.error)
        room.doc.transact(() => {
          if (rename) for (const [k, v] of Object.entries(renameCells(old, room.cells.toJSON(), rename))) room.cells.set(k, v)
          drop(); room.selects.set(r.rule.id, r.rule)
        }, origin)
      }
      docs.addVersion(room, [actor.id])
      const rule = byColumn(room.selects.toJSON()).get(col)
      const bad = rule ? misfits(rule, room.cells.toJSON()).length : 0
      return ok({ auswahl_spalten: view(), ...(bad ? { hinweis: `${bad} vorhandene Werte in Spalte ${column.toUpperCase()} stehen nicht in der Liste. Sie bleiben stehen und sind in der Tabelle markiert.` } : {}) })
    })

    tool('sheet_format', 'Tabelle: bedingte Formatierung. Färbt Zellen je nach Wert ein (z. B. Noten ab 5 rot, überfällige Termine, Status „Erledigt“ grün) oder mit whole_row_by die ganze Zeile. Rechnet live mit. Es gilt die erste passende Regel der Reihe nach. Ohne range, rule_id und remove: zeigt die Regeln mit Trefferzahl. Für Farbverläufe nach Größe: sheet_view kind scale.', {
      id: z.string(),
      rule_id: z.string().optional().describe('ändern/entfernen: ID einer bestehenden Regel'),
      remove: z.boolean().optional(),
      range: z.string().optional().describe('ohne Kopfzeile, z. B. "B2:B20"; "B2:B" gilt bis zum Ende und wächst mit; "A2:D" mit whole_row_by'),
      condition: z.enum(Object.keys(FORMAT_OPS)).optional().describe(Object.entries(FORMAT_OPS).map(([k, [l]]) => `${k} (${l})`).join(', ')),
      value: z.union([z.string(), z.number()]).optional().describe('Vergleichswert: Zahl, Text, Datum (31.01.2027, heute, heute+7) oder Formel wie "=$D$1". Bei formula: Formel für die linke obere Zelle des Bereichs, z. B. "=B2>C2" (Bezüge rücken je Zelle mit, $ hält sie fest)'),
      value2: z.union([z.string(), z.number()]).optional().describe('between: zweiter Wert'),
      whole_row_by: z.string().optional().describe('Spalte wie "C": ihr Wert entscheidet, eingefärbt wird die ganze Zeile von range. "" hebt das auf'),
      color: z.enum(FORMAT_COLORS.map(c => c.toLowerCase())).optional().describe('Standard rot'),
      bold: z.boolean().optional().describe('zusätzlich fett'),
      position: z.number().int().min(1).optional().describe('Platz in der Reihenfolge, 1 = zuerst; Standard: ans Ende')
    }, async ({ id, rule_id, remove, range, condition, value, value2, whole_row_by, color, bold, position }) => {
      need(id, ['sheet'])
      const room = docs.getRoom(id)
      const view = () => formatsView(room.formats.toJSON(), computeAll(room.cells.toJSON()))
      const list = formatList(room.formats.toJSON())
      const old = rule_id ? list.find(r => r.id === rule_id) : null
      if (rule_id && !old) return fail(`Keine Regel ${rule_id}. Vorhanden: ${list.map(r => r.id).join(', ') || 'keine'}`)
      if (!rule_id && !remove && range === undefined && condition === undefined) return ok(view())
      const origin = { actor: actor.id }
      if (remove) {
        if (!old) return fail('remove braucht rule_id')
        room.doc.transact(() => room.formats.delete(old.id), origin)
      } else {
        if (!old && list.length >= MAX_FORMATS) return fail(`Höchstens ${MAX_FORMATS} Regeln je Tabelle`)
        let by = old?.by ?? null
        if (whole_row_by !== undefined) { by = whole_row_by === '' ? null : selectCol(whole_row_by); if (Number.isNaN(by)) return fail('whole_row_by: Spalte wie "C"') }
        const str = v => typeof v === 'number' ? String(v) : v
        const r = cleanFormat({
          id: old?.id, o: old?.o ?? nextOrder(room.formats.toJSON()), range: range ?? (old ? areaText(old) : ''), op: condition ?? old?.op,
          a: str(value) ?? old?.a, b: str(value2) ?? old?.b, by, c: color ? FORMAT_COLORS.findIndex(c => c.toLowerCase() === color) : old?.c ?? 7, bold: bold ?? old?.bold
        })
        if (r.error) return fail(r.error)
        room.doc.transact(() => {
          room.formats.set(r.rule.id, r.rule)
          if (position === undefined) return
          const next = list.filter(x => x.id !== r.rule.id); next.splice(position - 1, 0, r.rule)
          next.forEach((x, o) => { if (x.o !== o || x === r.rule) room.formats.set(x.id, { ...x, o }) })
        }, origin)
      }
      docs.addVersion(room, [actor.id])
      return ok(view())
    })

    tool('export_table', 'Tabelle exportieren: gibt CSV (berechnete Werte) zurück und Download-Links für xlsx (mit Formeln) und csv, die Menschen öffnen können.', {
      id: z.string()
    }, async ({ id }) => {
      const meta = need(id, ['sheet'])
      const cells = docs.getRoom(id).cells.toJSON()
      return ok({ titel: meta.title, xlsx: `${PUBLIC_URL}/d/${id}/export.xlsx`, csv_link: `${PUBLIC_URL}/d/${id}/export.csv`, csv: sheetio.toCsv(cells).replace(/^\uFEFF/, '') })
    })

    tool('import_table', 'Tabelle aus einer Datei anlegen: CSV als Text oder xlsx/xls/ods als Base64. Formeln bleiben erhalten (erstes Blatt oder sheet). Besitzer ist die Person, für die du arbeitest.', {
      title: z.string(),
      csv: z.string().max(5_000_000).optional().describe('CSV-Text; Trennzeichen , ; oder Tab wird erkannt'),
      base64: z.string().max(14_000_000).optional().describe('xlsx/xls/ods-Datei als Base64'),
      filename: z.string().optional().describe('Dateiname mit Endung, z. B. budget.xlsx (bei base64)'),
      sheet: z.string().optional().describe('Blattname, Standard: erstes Blatt')
    }, async ({ title, csv, base64, filename, sheet }) => {
      if (!csv && !base64) return fail('csv oder base64 angeben.')
      const r = csv != null ? sheetio.fromFile(Buffer.from(csv, 'utf8'), 'import.csv') : sheetio.fromFile(Buffer.from(base64, 'base64'), filename || 'import.xlsx', sheet)
      const meta = docs.createDoc(actor, title, sheetio.initial(r), 'sheet')
      return opened(meta, JSON.stringify({ id: meta.id, art: 'sheet', link: link(meta.id), zellen: Object.keys(r.cells).length, blaetter: r.sheets, hinweise: r.notes }, null, 2))
    }, withUi)
  }
}
