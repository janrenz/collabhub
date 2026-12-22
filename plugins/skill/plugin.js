// Art „skill“: Anleitung für Agenten (SKILL.md + Dateien), mit Prüfung. Steht nur unter /skills, nicht in der Übersicht.
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import * as skills from '../../server/skills.js'
import { save } from '../../server/store.js'
import { textThumb } from '../../server/thumbs.js'
import { starterSkill, checkSkill, skillInfo, isBinary, MAX_FILE_BYTES } from '../../shared/skillmodel.js'

const hilfe = 'Skill im Agent-Skills-Format (wie Claude-Skills): SKILL.md mit YAML-Kopf (name: kleinbuchstaben-mit-bindestrich, description: was der Skill tut und wann ein Agent ihn nutzt), danach die Anleitung. SKILL.md ändern mit edit, replace_section, insert oder write; weitere Dateien (references/, scripts/, assets/) mit skill_files. Geprüft ist ein Skill erst, wenn Besitzer:in und ein Admin dieselbe Fassung in der Oberfläche freigeben; jede Änderung macht ihn wieder ungeprüft. Nutzen mit skill_list und skill_get.'
const ordner = (md, title) => (skillInfo(md).name || String(title || 'skill').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'skill').slice(0, 64)
const pruefliste = (md, files) => checkSkill(md, files).map(w => `${w.level}: ${w.text}`)
export const skillState = (me, meta) => { const st = skills.statusOf(meta); return { hash: st.hash, status: st.status, label: st.label, text: st.text, review: st.review, approvedAt: st.approvedAt, roles: skills.rolesFor(me, meta) } }
// Standard: Arbeitsstand (was man sieht); ?fassung=geprueft liefert die zuletzt geprüfte Fassung
const stand = ({ meta, query = {} }) => skills.delivery(meta, query.fassung === 'geprueft' ? 'geprueft' : 'aktuell')

export default {
  id: 'skill', rang: 90, name: 'Skill', plural: 'Skills', zeichen: '✧', symbol: 'sparkle', kurz: 'Anleitung für Agenten',
  inUebersicht: false, textInhalt: 'markdown',
  mcpKurz: 'skill (Skill für Agenten: SKILL.md + Dateien)',
  hilfe,
  starter: t => JSON.stringify({ md: starterSkill(t), files: {} }),
  suchtext: room => [room.text.toString(), ...Object.entries(room.sfiles.toJSON()).map(([p, v]) => typeof v === 'string' ? `${p}: ${v}` : p)].join(' · '),
  sichern: room => JSON.stringify({ md: room.text.toString(), files: room.sfiles.toJSON() }),
  laden (room, data) {
    // SKILL.md im Text, weitere Dateien in sfiles; reiner Text (alte Fassung, Import) = nur SKILL.md
    let d; try { d = JSON.parse(data || '') } catch {}
    if (!d || typeof d !== 'object' || typeof d.md !== 'string') d = { md: String(data || ''), files: {} }
    if (room.text.toString() !== d.md) { room.text.delete(0, room.text.length); room.text.insert(0, d.md) }
    const files = d.files && typeof d.files === 'object' ? d.files : {}
    for (const k of [...room.sfiles.keys()]) if (!(k in files)) room.sfiles.delete(k)
    for (const [k, v] of Object.entries(files)) if (JSON.stringify(room.sfiles.get(k)) !== JSON.stringify(v)) room.sfiles.set(k, v)
  },
  lesen (room) {
    const c = skills.contentOf(room); const st = skills.statusOf(docs.getMeta(room.id), room)
    return { pruefung: { status: st.status, text: st.text }, skill_md: c.md, dateien: Object.entries(c.files).map(([p, v]) => ({ pfad: p, bytes: isBinary(v) ? Math.floor(v.base64.length * 3 / 4) : String(v).length, binaer: isBinary(v) })), pruefliste: pruefliste(c.md, c.files) }
  },
  pdfAnsicht (c) { const i = skillInfo(c.text); return { name: i.name || '', beschreibung: i.description || '', md: c.text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, ''), dateien: Object.keys(c.sfiles || {}).sort() } },
  vorschau: c => textThumb(c.text),
  editorCfg: ({ meta, me }) => ({ skill: skillState(me, meta) }),
  downloads: [['zip', 'ZIP'], ['md', 'SKILL.md']],
  dateiname: 'skill',
  exporte: {
    zip (x) { const d = stand(x); const f = ordner(d.md, x.meta.title); return { typ: 'application/zip', dateiname: `${f}.zip`, name: `${f}.zip`, daten: skills.toZip(d, f) } },
    md: x => ({ typ: 'text/markdown; charset=utf-8', daten: stand(x).md })
  },
  zip: 'zip',
  importe: [{
    endungen: ['zip', 'skill'], hinweis: '.zip/.skill (Skill)', protokoll: 'import_skill',
    lesen ({ buf, name }) {
      const r = skills.fromZip(buf || Buffer.alloc(0))
      const errs = checkSkill(r.md, r.files).filter(w => w.level === 'fehler')
      return { titel: skillInfo(r.md).name || r.folder || name || 'Skill', inhalt: JSON.stringify({ md: r.md, files: r.files }), hinweise: errs.length ? [`Übernommen, aber die Prüfliste meldet ${errs.length} Fehler.`] : [] }
    }
  }],
  anlegen: {
    felder: {},
    bauen ({ title, markdown }) { const md = markdown || starterSkill(title); return { inhalt: JSON.stringify({ md, files: {} }), antwort: { pruefliste: pruefliste(md, {}) } } }
  },
  nurLesend: ['skill_list', 'skill_get'],
  werkzeuge ({ tool, need, needProject, ok, fail, opened, withUi, actor, link }) {
    tool('skill_list', 'Listet Skills (Anleitungen für Agenten im Agent-Skills-Format), auf die du Zugriff hast, auch die geprüften aus deinen Projekten (ueber_projekt): name, description, Prüfstatus (geprueft = von Besitzer:in und Admin freigegeben, ungeprueft = nicht oder nicht in dieser Fassung). Lade einen Skill erst mit skill_get, wenn seine description zur Aufgabe passt.', {
      nur_geprueft: z.boolean().optional().describe('Nur geprüfte Skills'),
      projekt: z.string().max(40).optional().describe('Nur die Skills, die mit diesem Projekt verknüpft sind (ID)')
    }, async ({ nur_geprueft, projekt }) => {
      const l = skills.list(actor, { nurGeprueft: !!nur_geprueft, projekt: projekt ? needProject(projekt) : null })
      return ok({ skills: l.map(s => ({ ...s, geaendert: new Date(s.geaendert).toISOString(), link: link(s.id) })), anzahl: l.length, hinweis: 'Ungeprüfte Skills mit Vorsicht nutzen: Niemand außer der Autor:in hat sie freigegeben.' })
    })

    tool('skill_get', 'Liest einen Skill (per ID oder name): SKILL.md und die Dateiliste, oder mit datei eine einzelne Datei. Standard ist die zuletzt geprüfte Fassung, falls es eine gibt; fassung "aktuell" liefert den Arbeitsstand. Mit alle=true kommen alle Dateien mit Inhalt (Binärdateien als base64) zum Installieren.', {
      skill: z.string().min(1).describe('ID oder name des Skills'),
      datei: z.string().max(200).optional().describe('Pfad einer Datei im Skill, z. B. references/beispiele.md'),
      fassung: z.enum(['geprueft', 'aktuell']).optional(),
      alle: z.boolean().optional()
    }, async ({ skill, datei, fassung, alle }) => {
      const meta = skills.find(actor, skill)
      if (!meta) return fail(`Skill „${skill}“ nicht gefunden oder kein Zugriff. skill_list zeigt alle.`)
      // Über ein Projekt gibt es nur die geprüfte Fassung, nie den Arbeitsstand
      const d = skills.delivery(meta, skills.access(actor, meta) === 'projekt' ? 'geprueft' : fassung)
      const info = skillInfo(d.md)
      const head = { id: meta.id, name: info.name, description: info.description, status: d.status, fassung: d.fassung, hash: d.hash, hinweis: d.hinweis, link: link(meta.id) }
      if (datei) {
        const p = datei === 'SKILL.md' ? 'SKILL.md' : String(datei).replace(/^\.\//, '')
        if (p === 'SKILL.md') return ok({ ...head, datei: p, inhalt: d.md })
        if (!(p in d.files)) return fail(`Datei ${p} gibt es in diesem Skill nicht. Vorhanden: ${Object.keys(d.files).join(', ') || 'keine'}`)
        const v = d.files[p]
        return ok({ ...head, datei: p, ...(isBinary(v) ? { base64: v.base64, type: v.type } : { inhalt: v }) })
      }
      if (alle) return ok({ ...head, skill_md: d.md, dateien: Object.fromEntries(Object.entries(d.files).map(([p, v]) => [p, isBinary(v) ? { base64: v.base64, type: v.type } : { inhalt: v }])) })
      return ok({ ...head, skill_md: d.md, dateien: Object.keys(d.files) })
    })

    tool('skill_files', 'Skill: weitere Dateien neben SKILL.md anlegen, ändern, umbenennen, löschen (SKILL.md selbst mit edit, replace_section oder write). ops nacheinander: {"op":"set","path":"references/x.md","content":"…"} (Binärdateien mit "base64" und "type" statt content), {"op":"rename","path","to"}, {"op":"remove","path"}. Alles oder nichts. Jede Änderung macht den Skill wieder ungeprüft.', {
      id: z.string(),
      ops: z.array(z.object({ op: z.enum(['set', 'remove', 'rename']), path: z.string().max(200), to: z.string().max(200).optional(), content: z.string().max(MAX_FILE_BYTES).optional(), base64: z.string().optional(), type: z.string().max(100).optional() })).min(1).max(100)
    }, async ({ id, ops }) => {
      need(id, ['skill'])
      const room = docs.getRoom(id)
      let files
      try { files = skills.writeFiles(room, actor, ops) } catch (e) { return fail(`${e.message} Nichts wurde geändert.`) }
      return ok({ dateien: Object.keys(files), pruefliste: checkSkill(room.text.toString(), files).map(w => `${w.level}: ${w.text}`), pruefung: skills.statusOf(docs.getMeta(id), room).text })
    })

    tool('import_skill', 'Skill aus einem ZIP-Archiv (oder .skill-Datei, Base64) anlegen: SKILL.md im Wurzelordner oder in einem Unterordner, dazu alle Dateien. Besitzer ist die Person, für die du arbeitest. Neue Skills sind ungeprüft.', {
      base64: z.string().min(1).max(20 * 1024 * 1024), title: z.string().max(200).optional(), fuer_alle: z.boolean().optional()
    }, async ({ base64, title, fuer_alle }) => {
      let r
      try { r = skills.fromZip(Buffer.from(base64, 'base64')) } catch (e) { return fail(e.message) }
      const info = skillInfo(r.md)
      const meta = docs.createDoc(actor, title || info.name || r.folder || 'Skill', JSON.stringify({ md: r.md, files: r.files }), 'skill')
      if (fuer_alle) { meta.team = true; save() }
      return opened(meta, JSON.stringify({ id: meta.id, art: 'skill', name: info.name, dateien: Object.keys(r.files), link: link(meta.id), pruefliste: checkSkill(r.md, r.files).map(w => `${w.level}: ${w.text}`) }, null, 2))
    }, withUi)
  }
}
