// Art „db“: Datenbank mit Feldern und Einträgen, als Tabelle oder Board (shared/dbmodel.js).
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import * as projects from '../../server/projects.js'
import { person, humans } from '../../server/store.js'
import { dbThumb } from '../../server/thumbs.js'
import { FIELD_TYPES, MAX_FIELDS, MAX_RECORDS, cleanField, cleanValue, defaultFields, findField, newRecordId, recordsByName, orderedRecords, showValue, toCsv, cleanRefs } from '../../shared/dbmodel.js'

const hilfe = 'Datenbank wie in Notion: Felder mit Typ (text, number, date YYYY-MM-DD, select mit options, person, link, checkbox) und Einträge. Menschen sehen sie als Tabelle oder Board (gruppiert nach einem Auswahlfeld). Jeder Eintrag kann eine eigene Textseite haben (_seite, Markdown) und auf andere Assets verweisen (_assets, Liste von Dokument-IDs). Ändern mit db_edit; Werte über Feldnamen.'

// Werte über Feldnamen; Person per Name oder E-Mail
function dbValues (need, fields, obj, self, dbRoom = null) {
  const out = {}
  for (const [k, v] of Object.entries(obj || {})) {
    if (k === '_seite' || k === '_page') { out._page = v == null ? null : String(v).slice(0, 50000); continue }
    // Verknüpfte Assets: IDs (oder Links …/d/<id>), nur Dokumente, auf die der Agent Zugriff hat
    if (k === '_assets' || k === '_refs') {
      const refs = cleanRefs(v, self)
      for (const r of refs) need(r)
      out._refs = refs.length ? refs : null
      continue
    }
    if (k === 'id') continue
    const f = findField(fields, k)
    if (!f) throw new Error(`Unbekanntes Feld „${k}“. Felder: ${fields.map(x => x.name).join(', ')}`)
    let val = v
    if (f.type === 'person' && v) {
      const t = String(v).trim().toLowerCase()
      const p = humans().find(h => h.id === v || h.email === t || String(h.name).toLowerCase() === t)
      if (!p) throw new Error(`Person „${v}“ nicht gefunden (Name oder E-Mail).`)
      val = p.id
      if (dbRoom && dbRoom.dbpeople.get(p.id) !== p.name) dbRoom.dbpeople.set(p.id, p.name)
    }
    if (f.type === 'select' && val && !f.options.includes(String(val).trim())) throw new Error(`„${val}“ ist keine Option von „${f.name}“ (${f.options.join(', ')}). Erst mit update_field ergänzen.`)
    out[f.id] = cleanValue(f, val)
  }
  return out
}

function lesen (room) {
  const fields = room.fields.toArray()
  return { felder: fields.map(({ id, ...f }) => ({ ...f, id })), eintraege: recordsByName(fields, room.records.toJSON(), docs.personNames()), anzahl: room.records.size }
}
const csv = room => toCsv(room.fields.toArray(), room.records.toJSON(), docs.personNames())

// Wen man im Feld Person wählen kann: alle mit Zugriff (auch über das Projekt)
function dbPeople (meta, owner, editors) {
  const pr = projects.get(meta.project)
  const live = pr && !pr.trashed ? pr : null
  if (meta.team || live?.team) return humans()
  return [...new Map([owner, ...editors, ...(live ? [live.owner, ...(live.members || [])].map(person) : [])].filter(Boolean).map(p => [p.id, p])).values()]
}

export default {
  id: 'db', rang: 50, name: 'Datenbank', plural: 'Datenbanken', zeichen: '☷', symbol: 'kanban', kurz: 'Aufgaben und Einträge',
  tour: ['Einträge mit festen Feldern, als Tabelle, Board oder eigene Seite je Eintrag.', 'Leg in CollabHub eine Datenbank für unsere Aufgaben an, mit Status und Board-Ansicht.'],
  mcpKurz: 'db (Datenbank mit Feldern und Einträgen)',
  hilfe,
  starter: () => JSON.stringify({ fields: defaultFields(), records: {} }),
  suchtext (room) { const fs = room.fields.toArray(); return orderedRecords(room.records.toJSON()).map(r => fs.map(f => showValue(f, r[f.id], docs.personNames())).filter(Boolean).join(' – ') + (r._page ? ' – ' + r._page : '')).join(' · ') },
  sichern: room => JSON.stringify({ fields: room.fields.toArray(), records: room.records.toJSON() }),
  laden (room, data) {
    let d = {}; try { d = JSON.parse(data || '{}') } catch {}
    room.fields.delete(0, room.fields.length)
    room.fields.push(Array.isArray(d.fields) ? d.fields : [])
    for (const k of [...room.records.keys()]) room.records.delete(k)
    for (const [id, r] of Object.entries(d.records || {})) room.records.set(id, docs.recordMap(r))
  },
  lesen,
  // Öffentlich: ohne Personenfelder und ohne Seiten der Einträge
  oeffentlich (c) {
    const fields = (c.fields || []).filter(f => f.type !== 'person')
    return { fields, records: orderedRecords(c.records).map(r => Object.fromEntries(fields.map(f => [f.id, r[f.id]]))) }
  },
  // Frühere Fassung: Personenfelder als Namen statt Kennungen
  fassung (text) {
    const d = JSON.parse(text || '{}')
    const fields = Array.isArray(d.fields) ? d.fields : []
    const namen = v => (Array.isArray(v) ? v : [v]).filter(Boolean).map(id => person(id)?.name || String(id)).join(', ')
    return { fields: fields.map(f => f.type === 'person' ? { ...f, type: 'text' } : f), records: orderedRecords(d.records || {}).map(r => ({ ...r, ...Object.fromEntries(fields.filter(f => f.type === 'person').map(f => [f.id, namen(r[f.id])])) })) }
  },
  // PDF für Angemeldete: mit Namen, Farben der Auswahl und den Seiten der Einträge
  pdfAnsicht (c) { const d = this.fassung(JSON.stringify({ fields: c.fields, records: c.records })); return { ...d, seiten: d.records.filter(r => String(r._page || '').trim()).map(r => ({ titel: String(r[d.fields[0]?.id] ?? '').trim() || 'Eintrag', md: r._page })) } },
  vorschau: c => dbThumb(c.fields, c.records),
  editorCfg: ({ meta, owner, editors }) => ({ people: dbPeople(meta, owner, editors).filter(p => p.kind === 'human' && !p.blocked).map(p => ({ id: p.id, name: p.name })) }),
  downloads: [['csv', 'CSV']],
  dateiname: 'datenbank',
  exporte: { csv: ({ room }) => ({ typ: 'text/csv; charset=utf-8', daten: csv(room) }) },
  zip: 'csv',
  anlegen: {
    felder: {
      fields: z.array(z.object({ name: z.string(), type: z.enum(Object.keys(FIELD_TYPES)).optional(), options: z.array(z.string()).optional() })).optional().describe('db: Felder; ohne Angabe Name, Status (Offen/In Arbeit/Erledigt), Verantwortlich, Fällig'),
      records: z.array(z.record(z.string(), z.any())).optional().describe('db: Einträge als {"Feldname": Wert, "_seite": "Markdown", "_assets": ["Dokument-ID"]}')
    },
    bauen ({ fields, records }, { need }) {
      const fs = []
      for (const f of (fields?.length ? fields : defaultFields()).slice(0, MAX_FIELDS)) { const r = cleanField(f, fs); if (r.error) throw new Error(r.error); fs.push(r.field) }
      const recs = {}
      for (const [i, r] of (records || []).slice(0, MAX_RECORDS).entries()) recs[newRecordId()] = { ...dbValues(need, fs, r), _o: i }
      return {
        inhalt: JSON.stringify({ fields: fs, records: recs }),
        danach (meta) {
          const room = docs.getRoom(meta.id); const names = docs.personNames()
          for (const f of fs.filter(f => f.type === 'person')) for (const r of Object.values(recs)) if (r[f.id] && names[r[f.id]]) room.dbpeople.set(r[f.id], names[r[f.id]])
        }
      }
    }
  },
  werkzeuge ({ tool, need, ok, fail, actor }) {
    let dbRoom = null
    const werte = (fields, obj, self) => dbValues(need, fields, obj, self, dbRoom)
    tool('db_edit', 'Datenbank: Felder und Einträge ändern. ops nacheinander: {"op":"add_field","name","type","options"}, {"op":"update_field","field","name?","type?","options?"}, {"op":"remove_field","field"}, {"op":"add","values":{"Feldname":Wert,"_seite":"Markdown","_assets":["Dokument-ID"]}}, {"op":"update","record","values"}, {"op":"remove","record"}, {"op":"move","record","to":Position ab 0}. Leerer Wert (null oder "") löscht ein Feld eines Eintrags. _assets verknüpft den Eintrag (z. B. ein Ticket) mit bis zu 20 anderen Assets (IDs aus list/search; ersetzt die bisherige Liste). Gibt Felder und Einträge zurück.', {
      id: z.string(),
      ops: z.array(z.object({
        op: z.enum(['add_field', 'update_field', 'remove_field', 'add', 'update', 'remove', 'move']),
        field: z.string().optional().describe('Feldname oder ID'),
        name: z.string().optional(), type: z.enum(Object.keys(FIELD_TYPES)).optional(), options: z.array(z.string()).optional(),
        record: z.string().optional().describe('Eintrag-ID'),
        values: z.record(z.string(), z.any()).optional(),
        to: z.number().int().min(0).optional()
      })).min(1).max(500)
    }, async ({ id, ops }) => {
      need(id, ['db'])
      const room = docs.getRoom(id)
      dbRoom = room
      const fields = room.fields.toArray()
      const done = []
      const before = docs.serialize(room)
      try {
      room.doc.transact(() => {
        const setFields = list => { room.fields.delete(0, room.fields.length); room.fields.push(list) }
        const recOf = r => { const m = room.records.get(String(r || '')); if (!m) throw new Error(`Eintrag ${r} nicht gefunden`); return m }
        for (const o of ops) {
          if (o.op === 'add_field') {
            if (fields.length >= MAX_FIELDS) throw new Error(`Höchstens ${MAX_FIELDS} Felder.`)
            const r = cleanField({ name: o.name, type: o.type, options: o.options }, fields); if (r.error) throw new Error(r.error)
            fields.push(r.field); setFields(fields); done.push(`Feld ${r.field.name} angelegt`)
          } else if (o.op === 'update_field' || o.op === 'remove_field') {
            const f = findField(fields, o.field || ''); if (!f) throw new Error(`Feld „${o.field}“ nicht gefunden`)
            const i = fields.indexOf(f)
            if (o.op === 'remove_field') { fields.splice(i, 1); for (const m of room.records.values()) m.delete(f.id); done.push(`Feld ${f.name} entfernt`) } else {
              const r = cleanField({ ...f, name: o.name ?? f.name, type: o.type ?? f.type, options: o.options ?? f.options }, fields); if (r.error) throw new Error(r.error)
              fields[i] = r.field; done.push(`Feld ${r.field.name} geändert`)
            }
            setFields(fields)
          } else if (o.op === 'add') {
            if (room.records.size >= MAX_RECORDS) throw new Error(`Höchstens ${MAX_RECORDS} Einträge.`)
            const nid = newRecordId()
            const max = Math.max(-1, ...[...room.records.values()].map(m => m.get('_o') ?? 0))
            room.records.set(nid, docs.recordMap({ ...werte(fields, o.values, id), _o: max + 1 })); done.push(`Eintrag ${nid} angelegt`)
          } else if (o.op === 'update') {
            const m = recOf(o.record)
            for (const [k, v] of Object.entries(werte(fields, o.values, id))) { if (v === null) m.delete(k); else m.set(k, v) }
            done.push(`Eintrag ${o.record} geändert`)
          } else if (o.op === 'remove') { recOf(o.record); room.records.delete(o.record); done.push(`Eintrag ${o.record} entfernt`) } else if (o.op === 'move') {
            recOf(o.record)
            const list = orderedRecords(room.records.toJSON()).filter(r => r.id !== o.record)
            list.splice(Math.min(o.to ?? 0, list.length), 0, { id: o.record })
            list.forEach((r, i) => { const m = room.records.get(r.id); if (m.get('_o') !== i) m.set('_o', i) })
            done.push(`Eintrag ${o.record} verschoben`)
          }
        }
      }, { actor: actor.id })
      } catch (e) {
        // Yjs rollt nicht zurück: bei einem Fehler den Stand von vorher wiederherstellen (alles oder nichts)
        if (docs.serialize(room) !== before) docs.restoreContent(room, before, { actor: actor.id })
        return fail(`${e.message} Nichts wurde geändert.`)
      }
      docs.addVersion(room, [actor.id])
      return ok({ erledigt: done, ...lesen(room) })
    })
  }
}
