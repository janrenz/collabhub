// Art „presenton“: Präsentation mit fertig gestalteten Presenton-Vorlagen (presenton/, shared/presenton/).
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import * as presenton from '../../server/presenton.js'
import { KLASSE } from '../../server/mcpfelder.js'
import { presentonThumb } from '../../server/thumbs.js'
import { klasseOf } from '../../shared/klassifizierung.js'
import { jubilaeumAn } from '../../shared/presenton/jubilaeum.js'
import { deckText, cleanSlide, slideTexts, DEFAULT_TEMPLATE, TEMPLATE_ID } from '../../shared/presenton/model.js'
import { templateInfo, layoutInfo, slideOut, buildSlides, applyOps as presentonOps, switchTemplate } from '../../shared/presenton/ops.js'

// 75-Jahre-Logo nur bei der Vorlage nennen, die es hat
const jubiOut = d => (d.template === 'fwu' ? { jubilaeum: d.jubilaeum !== false } : {})
// Angaben zum ganzen Deck für die Leseansicht
const deckKopf = (m = {}) => ({ template: TEMPLATE_ID.test(m.template || '') ? m.template : DEFAULT_TEMPLATE, klasse: klasseOf(m.klasse) || '', jubilaeum: jubilaeumAn(m.jubilaeum) })
const hilfe = 'Präsentation mit Presenton-Vorlagen: fertig gestaltete Layouts (Titel, Kapitel, Karten, Spalten, Zahlen, Diagramme, Zitate …) einer Vorlage (Design). Inhalt je Folie hat die Form des Layouts: {<Bereich>: {<Feld>: Text | {icon} | {url} | [Einträge]}}. Ablauf: presenton_templates (Vorlagen), presenton_templates mit vorlage (Layouts mit Feldern), mit vorlage + layout (Schema und Beispiel); anlegen mit create (kind presenton, vorlage, folien [{layout, content, notes}]); ändern mit presenton_edit (set/insert/delete/move, Layout wechseln), Vorlage wechseln mit presenton_template. Fülle alle Textfelder (sonst bleibt Beispieltext; Ausnahme: das Feld datum der Vorlage fwu weglassen, „Datum“ zeigt dort immer den heutigen Tag), halte die Längen ein, Icons sind Phosphor-Namen (rocket, users, chart-line, lightbulb …), Bilder nur als Adresse. Eine Aussage pro Folie, Details in notes. Präsentieren und Export (PowerPoint, PDF) machen Menschen im Editor.'

export default {
  id: 'presenton', rang: 30, name: 'Präsentation', plural: 'Präsentationen', zeichen: '◩', symbol: 'slides', kurz: 'Fertig gestaltete Vorlagen',
  praesentiert: true,
  mcpKurz: 'presenton (Präsentation mit fertig gestalteten Presenton-Vorlagen; vorher presenton_templates)',
  hilfe,
  starter: (t, opts = {}) => JSON.stringify(presenton.starterDeck(opts.template)),
  suchtext: room => deckText(room.pslides.toArray().map(m => m.toJSON())),
  sichern: room => JSON.stringify(docs.deckOf(room)),
  laden (room, data) {
    let d = {}; try { d = JSON.parse(data || '{}') } catch {}
    const template = TEMPLATE_ID.test(d.template || '') ? d.template : DEFAULT_TEMPLATE
    if (room.pmeta.get('template') !== template) room.pmeta.set('template', template)
    // Klassifizierung nur setzen, wenn der Stand eine hat: eine ältere Fassung hebt die Einstufung nie auf
    if (klasseOf(d.klasse)) room.pmeta.set('klasse', d.klasse)
    if (jubilaeumAn(room.pmeta.get('jubilaeum')) !== jubilaeumAn(d.jubilaeum)) room.pmeta.set('jubilaeum', jubilaeumAn(d.jubilaeum))
    room.pslides.delete(0, room.pslides.length)
    room.pslides.push((Array.isArray(d.slides) ? d.slides : []).map(s => docs.recordMap(cleanSlide(s))))
  },
  lesen (room) { const d = docs.deckOf(room); return { vorlage: d.template, klassifizierung: d.klasse || '', ...jubiOut(d), folien: d.slides.map(slideOut) } },
  // Öffentlich: ohne Notizen, ausgeblendete Folien und Folien-IDs
  oeffentlich: c => ({ ...deckKopf(c.pmeta), slides: c.pslides.filter(s => !s.hidden).map(s => ({ layout: s.layout, ui: s.ui })) }),
  fassung (text) { const d = JSON.parse(text || '{}'); return { ...deckKopf(d), slides: Array.isArray(d.slides) ? d.slides : [] } },
  // Kommentare: Folie per id oder Nummer ab 1
  kommentarAnker (room, { slide }) {
    if (!slide) return null
    const list = room.pslides.toArray()
    const m = list.find(x => x.get('id') === slide) || (/^\d+$/.test(slide) ? list[Number(slide) - 1] : null)
    if (!m) throw new Error('Folie nicht gefunden.')
    return { anchor: `slide:${m.get('id')}`, quote: slideTexts(m.get('ui'))[0] }
  },
  pdfAnsicht: (c, meta) => { const d = docs.deckOf(docs.getRoom(meta.id)); return { ...d, slides: d.slides.filter(s => !s.hidden).map(({ notes, ...s }) => s) } },
  vorschau: c => presentonThumb(c.pslides),
  downloads: [['json', 'JSON']],
  dateiname: 'praesentation',
  exporte: { json: ({ room }) => ({ typ: 'application/json; charset=utf-8', daten: JSON.stringify(docs.deckOf(room), null, 1) }) },
  zip: 'json',
  anlegen: {
    felder: {
      vorlage: z.string().max(40).optional().describe('presenton: Vorlage (Design), siehe presenton_templates; Standard general'),
      folien: z.array(z.object({ layout: z.string().max(80), content: z.record(z.string(), z.any()).optional(), notes: z.string().max(8000).optional() })).max(200).optional().describe('presenton: Folien [{layout, content, notes}], content in der Form des Layouts (presenton_templates)')
    },
    bauen ({ vorlage, folien }) {
      const tid = vorlage || 'general'
      const t = presenton.loadTemplate(tid)
      if (!t) throw new Error(`Vorlage ${tid} gibt es nicht. Mögliche: ${presenton.listTemplates().map(x => x.id).join(', ')}`)
      if (!folien?.length) return { inhalt: JSON.stringify(presenton.starterDeck(t.id)) }
      let r
      try { r = buildSlides(t, folien) } catch (e) { throw new Error(`${e.message} Nichts wurde angelegt.`) }
      const missing = presenton.missingIcons(r.slides)
      if (missing.length) throw new Error(`Diese Icons gibt es nicht: ${missing.join(', ')}. Phosphor-Namen verwenden, z. B. rocket, users, chart-line. Nichts wurde angelegt.`)
      return { inhalt: JSON.stringify({ template: t.id, slides: r.slides }), ...(r.warnings.length ? { antwort: { warnungen: r.warnings } } : {}) }
    }
  },
  nurLesend: ['presenton_templates'],
  werkzeuge ({ tool, need, ok, fail, actor }) {
    tool('presenton_templates', 'Präsentation: Vorlagen (Designs) auflisten. Mit vorlage: ihre Layouts mit Feldern. Mit vorlage + layout: volles Inhalts-Schema und Beispielinhalt.', {
      vorlage: z.string().max(40).optional(), layout: z.string().max(80).optional()
    }, async ({ vorlage, layout }) => {
      if (!vorlage) return ok({ vorlagen: presenton.listTemplates(), hinweis: hilfe })
      const t = presenton.loadTemplate(vorlage)
      if (!t) return fail(`Vorlage ${vorlage} gibt es nicht. Mögliche: ${presenton.listTemplates().map(x => x.id).join(', ')}`)
      try { return ok(layout ? layoutInfo(t, layout) : templateInfo(t)) } catch (e) { return fail(e.message) }
    })

    tool('presenton_edit', 'Präsentation ändern. ops nacheinander, Folien über nr (ab 1) oder id: {"op":"set","nr"|"id","content?","layout?","notes?","hidden?"} ändert nur angegebene Felder (layout wechselt das Layout, passender Inhalt zieht mit; besser gleich den vollständigen content im neuen Layout mitgeben); {"op":"insert","nr?","layout","content","notes?"} fügt vor nr ein (ohne nr ans Ende); {"op":"delete","nr"|"id"}; {"op":"move","nr"|"id","to"}. content in der Form des Layouts (presenton_templates), Listen (Karten, Punkte) als Ganzes. Alles oder nichts. Gibt die Folien zurück.', {
      id: z.string(),
      ops: z.array(z.object({
        op: z.enum(['set', 'insert', 'delete', 'move']),
        nr: z.number().int().optional(), id: z.string().max(40).optional(), to: z.number().int().optional(),
        layout: z.string().max(80).optional(), content: z.record(z.string(), z.any()).optional(),
        notes: z.string().max(8000).optional(), hidden: z.boolean().optional()
      })).max(200).default([]),
      klasse: KLASSE,
      jubilaeum: z.boolean().optional().describe('Nur Vorlage fwu: Logo „75 Jahre FWU“ auf den Titelfolien zeigen, Standard true')
    }, async ({ id, ops, klasse, jubilaeum }) => {
      if (!ops.length && klasse === undefined && jubilaeum === undefined) return fail('ops, klasse oder jubilaeum angeben.')
      need(id, ['presenton'])
      const room = docs.getRoom(id)
      const d = docs.deckOf(room)
      const t = presenton.loadTemplate(d.template)
      if (!t) return fail(`Die Vorlage ${d.template} gibt es nicht mehr. Mit presenton_template eine andere wählen.`)
      let r
      try { r = presentonOps(t, d.slides, ops) } catch (e) { return fail(`${e.message} Nichts wurde geändert.`) }
      const missing = presenton.missingIcons(r.slides)
      if (missing.length) return fail(`Diese Icons gibt es nicht: ${missing.join(', ')}. Phosphor-Namen verwenden, z. B. rocket, users, chart-line. Nichts wurde geändert.`)
      const out = await docs.agentPresenton(id, actor, { slides: r.slides, klasse, jubilaeum })
      return ok({ vorlage: out.template, klassifizierung: out.klasse || '', ...jubiOut(out), folien: out.slides.map(slideOut), ...(r.warnings.length ? { warnungen: r.warnings } : {}) })
    })

    tool('presenton_template', 'Präsentation: Vorlage (Design) wechseln. Jede Folie zieht auf das gleichnamige Layout der neuen Vorlage, sonst auf das passendste; was nicht passt, landet in den Notizen.', {
      id: z.string(), vorlage: z.string().max(40)
    }, async ({ id, vorlage }) => {
      need(id, ['presenton'])
      const room = docs.getRoom(id)
      const d = docs.deckOf(room)
      const to = presenton.loadTemplate(vorlage)
      if (!to) return fail(`Vorlage ${vorlage} gibt es nicht. Mögliche: ${presenton.listTemplates().map(x => x.id).join(', ')}`)
      if (to.id === d.template) return ok({ vorlage: to.id, hinweis: 'Diese Vorlage ist schon gewählt.' })
      let r
      try { r = switchTemplate(presenton.loadTemplate(d.template), to, d.slides) } catch (e) { return fail(`${e.message} Nichts wurde geändert.`) }
      const out = await docs.agentPresenton(id, actor, { template: to.id, slides: r.slides })
      return ok({ vorlage: out.template, folien: out.slides.map(slideOut), ...(r.warnings.length ? { warnungen: r.warnings } : {}) })
    })
  }
}
