// Datenbank (#6, wie Notion): Felder mit Typ, Einträge, Ansichten Tabelle und Board.
// Im Y.Doc: fields = Y.Array von Feldern { id, name, type, options? }, records = Y.Map id -> Y.Map { [feldId]: Wert, _o: Reihenfolge, _page: Text, _refs: [Dokument-IDs] }
// Hier nur reine Hilfsfunktionen (Server und Browser).

export const FIELD_TYPES = { text: 'Text', number: 'Zahl', date: 'Datum', select: 'Auswahl', person: 'Person', link: 'Link', checkbox: 'Häkchen' }
export const MAX_FIELDS = 40
export const MAX_RECORDS = 5000
export const MAX_OPTIONS = 30

const rid = () => Math.random().toString(16).slice(2, 10)
export const newFieldId = () => 'f' + rid()
export const newRecordId = () => 'r' + rid() + rid().slice(0, 4)

export function defaultFields () {
  return [
    { id: newFieldId(), name: 'Name', type: 'text' },
    { id: newFieldId(), name: 'Status', type: 'select', options: ['Offen', 'In Arbeit', 'Erledigt'] },
    { id: newFieldId(), name: 'Verantwortlich', type: 'person' },
    { id: newFieldId(), name: 'Fällig', type: 'date' }
  ]
}

// Feld prüfen und vereinheitlichen; Rückgabe { field } oder { error }
export function cleanField (f, existing = []) {
  const name = String(f?.name ?? '').trim().slice(0, 80)
  if (!name) return { error: 'Feld braucht einen Namen.' }
  if (existing.some(e => e.id !== f.id && e.name.toLowerCase() === name.toLowerCase())) return { error: `Es gibt schon ein Feld „${name}“.` }
  const type = FIELD_TYPES[f.type] ? f.type : 'text'
  const field = { id: typeof f.id === 'string' && /^f[0-9a-z]{4,20}$/i.test(f.id) ? f.id : newFieldId(), name, type }
  if (type === 'select') field.options = [...new Set((Array.isArray(f.options) ? f.options : String(f.options || '').split(',')).map(o => String(o).trim().slice(0, 60)).filter(Boolean))].slice(0, MAX_OPTIONS)
  return { field }
}

// Wert für ein Feld vereinheitlichen ('' / null = leer)
export function cleanValue (field, v) {
  if (v === null || v === undefined || v === '') return null
  switch (field.type) {
    case 'number': { const n = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }
    case 'checkbox': return v === true || v === 'true' || v === 1 || v === '1' || v === 'ja' || v === 'x'
    case 'date': { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v)); if (m) return `${m[1]}-${m[2]}-${m[3]}`; const d = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(v).trim()); return d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : null }
    case 'select': return String(v).trim().slice(0, 60) || null
    default: return String(v).slice(0, 5000)
  }
}

// Anzeige eines Werts als Text (Tabelle, CSV, Suche, Agenten)
export function showValue (field, v, people = {}) {
  if (v === null || v === undefined || v === '') return ''
  if (field.type === 'checkbox') return v ? 'ja' : 'nein'
  if (field.type === 'number') return typeof v === 'number' ? v.toLocaleString('de-DE', { maximumFractionDigits: 6 }) : String(v)
  if (field.type === 'date') { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); return m ? `${m[3]}.${m[2]}.${m[1]}` : String(v) }
  if (field.type === 'person') return people[v] || String(v)
  return String(v)
}

// Einträge als Liste (sortiert nach _o), records: { id: { ... } }
export function orderedRecords (records) {
  return Object.entries(records || {}).map(([id, r]) => ({ id, ...r })).sort((a, b) => (a._o ?? 0) - (b._o ?? 0) || (a.id < b.id ? -1 : 1))
}

// Titel eines Eintrags: erstes Textfeld
export function recordTitle (fields, r) {
  const f = fields.find(x => x.type === 'text') || fields[0]
  return (f && r[f.id] != null && String(r[f.id]).trim()) || 'Ohne Titel'
}

// CSV (Semikolon, wie Excel in Deutschland), Formel-Injektion entschärft
export function toCsv (fields, records, people = {}) {
  const q = s => { let t = String(s ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
  const rows = [fields.map(f => q(f.name)).join(';')]
  for (const r of orderedRecords(records)) rows.push(fields.map(f => q(showValue(f, r[f.id], people))).join(';'))
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}

// Für Agenten: Einträge mit Feldnamen statt IDs
export function recordsByName (fields, records, people = {}) {
  return orderedRecords(records).map(r => {
    const o = { id: r.id }
    for (const f of fields) if (r[f.id] != null && r[f.id] !== '') o[f.name] = f.type === 'person' ? showValue(f, r[f.id], people) : r[f.id]
    if (r._page) o._seite = r._page
    if (Array.isArray(r._refs) && r._refs.length) o._assets = r._refs
    return o
  })
}

// Feld per Name oder ID finden
export const findField = (fields, key) => fields.find(f => f.id === key) || fields.find(f => f.name.toLowerCase() === String(key).trim().toLowerCase())

// Verknüpfte Assets eines Eintrags (_refs): Liste von Dokument-IDs, ohne Doppelte, höchstens MAX_REFS
export const MAX_REFS = 20
export const isDocId = s => typeof s === 'string' && /^[0-9a-f]{16}$/.test(s)
export function cleanRefs (v, self = '') {
  const list = Array.isArray(v) ? v : (v == null || v === '' ? [] : String(v).split(/[\s,]+/))
  return [...new Set(list.map(x => String(x ?? '').trim().replace(/^.*\/d\/([0-9a-f]{16}).*$/, '$1')).filter(x => isDocId(x) && x !== self))].slice(0, MAX_REFS)
}
