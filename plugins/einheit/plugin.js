// Art „einheit“: Lerneinheit im offenen Lehrwerk-Format (shared/lehrmodel.js), PDF über den Druckdienst.
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import * as einheit from '../../server/einheit.js'
import { parseUnit } from '../../server/einheit.js'
import { save } from '../../server/store.js'
import { einheitThumb } from '../../server/thumbs.js'
import { TYPES, GROUPS, toUnit, fromUnit, check, newBlock, newBlockId, newSectionId, starter as einheitStarter, cleanMeta, plainText, MAX_ITEMS } from '../../shared/lehrmodel.js'

const TYPE_HELP = Object.entries(GROUPS).map(([g, gl]) => `${gl}: ${Object.entries(TYPES).filter(([, d]) => d[1] === g).map(([k, d]) => d[2] ? `${k} (${(d[3] ? ['auftrag'] : []).concat(d[2].map(fd => fd.t === 'table' ? 'kopf[], zeilen[[]]' : fd.k + (fd.req ? '' : '?'))).join(', ')})` : `${k} (frei)`).join('; ')}`).join('\n')
const hilfe = 'Lerneinheit im offenen Lehrwerk-Format: Kopf (fach, stufe, land, schulart, dauer_minuten, lernziele [{id,text,operator}], schlagworte, lizenz) und Abschnitte mit Blöcken. Jeder Block hat typ, optional ziele (Lernziel-IDs), niveau (basis|standard|erweitert), fuer (lehrkraft = nur in der Lehrkraftfassung). Aufgaben haben zusätzlich auftrag, operator?, hilfen[]?, rueckmeldung {richtig,falsch}?. Lückentext: Lücken als {{Antwort|Alternative}}. Ändern mit einheit_edit. Menschen laden YAML und PDF (Arbeitsblatt, Lehrkraftfassung) herunter. Blocktypen:\n' + TYPE_HELP
// Herkunft eines Blocks, den ein Agent schreibt
const agentOrigin = actor => ({ von: 'ki', autor: `agent:${String(actor?.name || 'agent').slice(0, 60)}` })
const yaml = (meta, room) => einheit.toYaml(einheit.unitOf(meta, room))

function lesen (room) {
  const c = { meta: room.lmeta.toJSON(), items: room.litems.toArray().map(m => m.toJSON()) }
  return { einheit: toUnit(docs.getMeta(room.id)?.title, c.meta, c.items, false), warnungen: check(c.meta, c.items).map(w => `${w.id}: ${w.text}`) }
}
async function pdf ({ meta, room, name, query }) {
  const lk = query.fassung === 'lehrkraft'
  try {
    return {
      typ: 'application/pdf', inline: !query.download,
      dateiname: lk ? 'lehrkraft.pdf' : 'arbeitsblatt.pdf', name: `${name} – ${lk ? 'Lehrkraft' : 'Arbeitsblatt'}.pdf`,
      daten: await einheit.pdf(meta.id, einheit.unitOf(meta, room), lk ? 'lehrkraft' : 'lernende')
    }
  } catch (e) { throw Object.assign(e, { titel: 'PDF nicht möglich' }) }
}

export default {
  id: 'einheit', rang: 60, name: 'Lerneinheit', plural: 'Lerneinheiten', zeichen: '✎', symbol: 'book', kurz: 'Unterricht mit Aufgaben, als PDF',
  tour: ['Unterrichtsmaterial im offenen Lehrwerk-Format, mit Aufgaben zum Prüfen und Druckfassung.', 'Erstelle in CollabHub eine Lerneinheit zu Brüchen für Klasse 6, mit Einstieg, Merksatz und Übungen.'],
  mcpKurz: 'einheit (Lerneinheit mit Abschnitten und Aufgaben, als PDF druckbar)',
  hilfe,
  starter: t => JSON.stringify(einheitStarter(t)),
  suchtext: room => plainText(room.lmeta.toJSON(), room.litems.toArray().map(m => m.toJSON())),
  sichern: room => JSON.stringify({ meta: room.lmeta.toJSON(), items: room.litems.toArray().map(m => m.toJSON()) }),
  laden (room, data) {
    let d = {}; try { d = JSON.parse(data || '{}') } catch {}
    for (const k of [...room.lmeta.keys()]) room.lmeta.delete(k)
    for (const [k, v] of Object.entries(d.meta || {})) if (v !== undefined && v !== null) room.lmeta.set(k, v)
    room.litems.delete(0, room.litems.length)
    room.litems.push((Array.isArray(d.items) ? d.items : []).map(docs.recordMap))
  },
  lesen,
  // Hinweise für Lehrkräfte bleiben privat
  oeffentlich: (c, meta) => ({ title: meta.title, meta: c.lmeta, items: (c.litems || []).filter(b => b.typ !== 'lehrkraft-hinweis' && b.fuer !== 'lehrkraft').map(({ herkunft, ...b }) => b) }),
  fassung (text, meta) { const d = JSON.parse(text || '{}'); return { title: meta.title, meta: d.meta || {}, items: d.items || [] } },
  vorschau: c => einheitThumb(c.lmeta, c.litems),
  editorCfg: () => ({ druck: einheit.druckBereit() }),
  downloads: [['pdf?fassung=lernende&download=1', 'PDF für Lernende', 'druck'], ['pdf?fassung=lehrkraft&download=1', 'PDF für Lehrkräfte', 'druck'], ['yaml', 'YAML']],
  dateiname: 'lerneinheit',
  pdfBereit: einheit.druckBereit,
  exporte: { yaml: ({ meta, room }) => ({ typ: 'application/yaml; charset=utf-8', daten: yaml(meta, room) }), pdf },
  zip: 'yaml',
  importe: [{
    endungen: ['yaml', 'yml'], hinweis: '.yaml (Lerneinheit)',
    lesen ({ buf }) {
      const src = Buffer.from(buf || '').toString('utf8')
      if (src.length > 2e6) throw new Error('Die Datei ist zu groß (höchstens 2 MB).')
      const u = parseUnit(src)
      return { titel: u.title, inhalt: JSON.stringify({ meta: u.meta, items: u.items }) }
    }
  }],
  anlegen: {
    felder: { einheit: z.union([z.string(), z.record(z.string(), z.any())]).optional().describe('einheit: ganze Lerneinheit als Objekt oder YAML (Kopf + abschnitte mit bloecke); ohne Angabe ein Gerüst') },
    bauen ({ title, einheit: e }, { actor }) {
      const u = e ? (typeof e === 'string' ? parseUnit(e) : fromUnit({ titel: title, ...e })) : { ...einheitStarter(title) }
      if (e) u.items = u.items.map(b => (b._k || b.herkunft ? b : { ...b, herkunft: agentOrigin(actor) }))
      return { inhalt: JSON.stringify({ meta: u.meta, items: u.items }) }
    }
  },
  werkzeuge ({ tool, need, ok, fail, actor }) {
    tool('einheit_edit', 'Lerneinheit: Kopf, Abschnitte und Blöcke ändern. ops nacheinander: {"op":"set_meta","werte":{"fach":"…","lernziele":[…]}}, {"op":"add_section","titel","nach?":Abschnitt-ID}, {"op":"update_section","abschnitt","titel?","zusatz?"}, {"op":"remove_section","abschnitt"} (mit seinen Blöcken), {"op":"add_block","block":{"typ":…,…},"abschnitt?":ID (ans Ende),"nach?":Block-ID}, {"op":"update_block","block":ID,"werte":{…}} (null löscht ein Feld), {"op":"remove_block","block"}, {"op":"move_block","block","abschnitt?","nach?"}, {"op":"replace_all","einheit":{…} oder YAML}. Alles oder nichts. Gibt die Einheit und Warnungen zurück.', {
      id: z.string(),
      ops: z.array(z.object({
        op: z.enum(['set_meta', 'add_section', 'update_section', 'remove_section', 'add_block', 'update_block', 'remove_block', 'move_block', 'replace_all']),
        werte: z.record(z.string(), z.any()).optional(),
        titel: z.string().max(300).optional(), zusatz: z.boolean().optional(),
        abschnitt: z.string().optional(), nach: z.string().optional(),
        block: z.union([z.string(), z.record(z.string(), z.any())]).optional(),
        einheit: z.union([z.string(), z.record(z.string(), z.any())]).optional()
      })).min(1).max(200)
    }, async ({ id, ops }) => {
      const meta = need(id, ['einheit'])
      const room = docs.getRoom(id)
      const done = []
      const before = docs.serialize(room)
      try {
        room.doc.transact(() => {
          const list = () => room.litems.toArray()
          const idx = bid => { const i = list().findIndex(m => m.get('id') === bid); if (i < 0) throw new Error(`„${bid}“ nicht gefunden`); return i }
          const secEnd = sid => { const i = idx(sid); if (room.litems.get(i).get('_k') !== 'abschnitt') throw new Error(`${sid} ist kein Abschnitt`); let j = i + 1; while (j < room.litems.length && room.litems.get(j).get('_k') !== 'abschnitt') j++; return j }
          const ins = (pos, obj) => { if (room.litems.length >= MAX_ITEMS) throw new Error(`Höchstens ${MAX_ITEMS} Blöcke.`); room.litems.insert(pos, [docs.recordMap(obj)]) }
          const where = o => o.nach ? idx(o.nach) + 1 : o.abschnitt ? secEnd(o.abschnitt) : room.litems.length
          for (const o of ops) {
            if (o.op === 'set_meta') {
              const m = cleanMeta({ ...room.lmeta.toJSON(), ...(o.werte || {}) }, false)
              for (const k of [...room.lmeta.keys()]) if (!(k in m)) room.lmeta.delete(k)
              for (const [k, v] of Object.entries(m)) room.lmeta.set(k, v)
              if (o.werte?.titel) docs.setTitle(meta, String(o.werte.titel).slice(0, 200))
              done.push('Kopf geändert')
            } else if (o.op === 'add_section') {
              const sid = newSectionId()
              ins(o.nach ? secEnd(o.nach) : room.litems.length, { _k: 'abschnitt', id: sid, titel: o.titel || 'Abschnitt' }); done.push(`Abschnitt ${sid} angelegt`)
            } else if (o.op === 'update_section') {
              const m = room.litems.get(idx(o.abschnitt)); if (m.get('_k') !== 'abschnitt') throw new Error(`${o.abschnitt} ist kein Abschnitt`)
              if (o.titel !== undefined) m.set('titel', o.titel)
              if (o.zusatz !== undefined) { if (o.zusatz) m.set('zusatz', true); else m.delete('zusatz') }
              done.push(`Abschnitt ${o.abschnitt} geändert`)
            } else if (o.op === 'remove_section') {
              const i = idx(o.abschnitt); const j = secEnd(o.abschnitt); room.litems.delete(i, j - i); done.push(`Abschnitt ${o.abschnitt} entfernt`)
            } else if (o.op === 'add_block') {
              const b = typeof o.block === 'object' && o.block ? o.block : {}
              if (!TYPES[b.typ]) throw new Error(`Unbekannter Blocktyp „${b.typ}“. Typen: ${Object.keys(TYPES).join(', ')}`)
              const nb = { ...newBlock(b.typ), ...b, id: newBlockId(), herkunft: agentOrigin(actor) }
              ins(where(o), nb); done.push(`Block ${nb.id} (${b.typ}) angelegt`)
            } else if (o.op === 'update_block') {
              const m = room.litems.get(idx(String(o.block))); if (m.get('_k') === 'abschnitt') throw new Error(`${o.block} ist ein Abschnitt (update_section nehmen)`)
              for (const [k, v] of Object.entries(o.werte || {})) { if (k === 'id' || k === '_k') continue; if (k === 'typ' && !TYPES[v]) throw new Error(`Unbekannter Blocktyp „${v}“`); if (v === null) m.delete(k); else m.set(k, v) }
              const h = m.get('herkunft'); if (!h || h.von === 'mensch') m.set('herkunft', { ...(h || {}), von: h ? 'ki+mensch' : 'ki', autor: h?.autor || agentOrigin(actor).autor })
              done.push(`Block ${o.block} geändert`)
            } else if (o.op === 'remove_block') {
              room.litems.delete(idx(String(o.block)), 1); done.push(`Block ${o.block} entfernt`)
            } else if (o.op === 'move_block') {
              const i = idx(String(o.block)); const obj = room.litems.get(i).toJSON(); room.litems.delete(i, 1)
              ins(where(o), obj); done.push(`Block ${o.block} verschoben`)
            } else if (o.op === 'replace_all') {
              const u = typeof o.einheit === 'string' ? parseUnit(o.einheit) : fromUnit({ titel: meta.title, ...(o.einheit || {}) })
              docs.restoreContent(room, JSON.stringify({ meta: u.meta, items: u.items }), { actor: actor.id })
              if (u.title) docs.setTitle(meta, u.title.slice(0, 200))
              done.push('Ganze Einheit ersetzt')
            }
          }
        }, { actor: actor.id })
      } catch (e) {
        if (docs.serialize(room) !== before) docs.restoreContent(room, before, { actor: actor.id })
        return fail(`${e.message} Nichts wurde geändert.`)
      }
      save()
      docs.addVersion(room, [actor.id])
      return ok({ erledigt: done, ...lesen(room) })
    })
  }
}
