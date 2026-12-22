// Art „presenton“: Präsentation mit fertig gestalteten Presenton-Vorlagen (presenton/, shared/presenton/).
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import * as mundo from '../../server/mundo.js'
import { saveMedia } from '../../server/media.js'
import * as presenton from '../../server/presenton.js'
import * as vorlagen from '../../server/vorlagen.js'
import { designAusPptx } from '../../server/pptxvorlage.js'
import { SCHRIFTEN } from '../../shared/presenton/eigen.js'
import { nachweisSetzen } from '../../shared/bildnachweis.js'
import { farbenFuer } from '../../shared/presenton/einfuegen.js'
import { themeOf } from '../../shared/presenton/insert.js'
import { KLASSE } from '../../server/mcpfelder.js'
import { presentonThumb } from '../../server/thumbs.js'
import { klasseOf } from '../../shared/klassifizierung.js'
import { jubilaeumAn } from '../../shared/presenton/jubilaeum.js'
import { deckText, cleanSlide, slideTexts, DEFAULT_TEMPLATE, TEMPLATE_ID } from '../../shared/presenton/model.js'
import { ELEMENT_ARTEN, MAX_ELEMENTE } from '../../shared/presenton/frei.js'
import { templateInfo, layoutInfo, slideOut, buildSlides, applyOps as presentonOps, switchTemplate } from '../../shared/presenton/ops.js'

// 75-Jahre-Logo nur bei der Vorlage nennen, die es hat
const jubiOut = d => (d.template === 'fwu' ? { jubilaeum: d.jubilaeum !== false } : {})
// Angaben zum ganzen Deck für die Leseansicht
const deckKopf = (m = {}) => ({ template: TEMPLATE_ID.test(m.template || '') ? m.template : DEFAULT_TEMPLATE, klasse: klasseOf(m.klasse) || '', jubilaeum: jubilaeumAn(m.jubilaeum) })
// Freie Elemente (freier Modus), Maße in Folienpunkten: links oben ist 0,0, die Folie ist 1280 × 720 groß
const ELEMENTE = z.array(z.object({
  id: z.string().max(80).optional().describe('vorhandenes freies Element ändern (id aus der Rückgabe); ohne id entsteht ein neues'),
  weg: z.boolean().optional().describe('mit id: Element löschen'),
  art: z.enum(ELEMENT_ARTEN).optional().describe('Pflicht bei neuen Elementen'),
  x: z.number().optional(), y: z.number().optional(), b: z.number().optional().describe('Breite; bei linie und pfeil der Weg nach rechts'), h: z.number().optional().describe('Höhe; bei linie und pfeil der Weg nach unten'),
  drehung: z.number().optional().describe('Grad'), text: z.string().max(4000).optional().describe('Text; bei bild die Beschreibung'),
  groesse: z.number().optional().describe('Schriftgröße, Fließtext ab 20'), farbe: z.string().max(9).optional().describe('#RRGGBB: Schrift, Fläche oder Linie; ohne Angabe die Farbe der Vorlage'),
  fett: z.boolean().optional(), kursiv: z.boolean().optional(), ausrichtung: z.enum(['links', 'mitte', 'rechts']).optional(), senkrecht: z.enum(['oben', 'mitte', 'unten']).optional(),
  rand: z.string().max(9).optional().describe('Randfarbe #RRGGBB'), randbreite: z.number().optional(), url: z.string().max(2000).optional().describe('Bildadresse')
})).max(MAX_ELEMENTE)
const hilfe = 'Präsentation mit Presenton-Vorlagen: fertig gestaltete Layouts (Titel, Kapitel, Karten, Spalten, Zahlen, Diagramme, Zitate …) einer Vorlage (Design). Inhalt je Folie hat die Form des Layouts: {<Bereich>: {<Feld>: Text | {icon} | {url} | [Einträge]}}. Ablauf: presenton_templates (Vorlagen), presenton_templates mit vorlage (Layouts mit Feldern), mit vorlage + layout (Schema und Beispiel); anlegen mit create (kind presenton, vorlage, folien [{layout, content, notes}]); ändern mit presenton_edit (set/insert/delete/move, Layout wechseln), Vorlage wechseln mit presenton_template, eigene Vorlage aus einer PowerPoint-Datei mit presenton_vorlage. Fülle alle Textfelder (sonst bleibt Beispieltext; Ausnahme: das Feld datum der Vorlage fwu weglassen, „Datum“ zeigt dort immer den heutigen Tag), halte die Längen ein, Icons sind Phosphor-Namen (rocket, users, chart-line, lightbulb …), Bilder nur als Adresse; freie Bilder finden: mundo_suche, dann mundo_bild. Freier Modus: Die Layouts leer und nur_titel lassen die Folie frei, dort (und zusätzlich auf jeder anderen Folie) platzierst du mit elemente Text, Bilder, Formen, Linien und Pfeile nach Koordinaten auf 1280 × 720. Nimm dafür zuerst ein gestaltetes Layout und elemente nur, wenn keins passt, etwa für eine Skizze oder ein Schaubild. Eine Aussage pro Folie, Details in notes. Präsentieren und Export (PowerPoint, PDF) machen Menschen im Editor.'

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
  vorschau: c => presentonThumb(c.pslides),
  downloads: [['json', 'JSON']],
  dateiname: 'praesentation',
  exporte: { json: ({ room }) => ({ typ: 'application/json; charset=utf-8', daten: JSON.stringify(docs.deckOf(room), null, 1) }) },
  zip: 'json',
  anlegen: {
    felder: {
      vorlage: z.string().max(40).optional().describe('presenton: Vorlage (Design), siehe presenton_templates; Standard general'),
      folien: z.array(z.object({ layout: z.string().max(80), content: z.record(z.string(), z.any()).optional(), elemente: ELEMENTE.optional(), notes: z.string().max(8000).optional() })).max(200).optional().describe('presenton: Folien [{layout, content, elemente, notes}], content in der Form des Layouts (presenton_templates), elemente = frei platzierte Teile')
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
  nurLesend: ['presenton_templates', 'mundo_suche'],
  werkzeuge ({ tool, need, ok, fail, actor }) {
    tool('presenton_templates', 'Präsentation: Vorlagen (Designs) auflisten. Mit vorlage: ihre Layouts mit Feldern. Mit vorlage + layout: volles Inhalts-Schema und Beispielinhalt.', {
      vorlage: z.string().max(40).optional(), layout: z.string().max(80).optional()
    }, async ({ vorlage, layout }) => {
      if (!vorlage) return ok({ vorlagen: presenton.listTemplates(), eigene_vorlagen: vorlagen.liste(actor), hinweis: hilfe })
      const t = presenton.loadTemplate(vorlage)
      if (!t) return fail(`Vorlage ${vorlage} gibt es nicht. Mögliche: ${presenton.listTemplates().map(x => x.id).join(', ')}`)
      try { return ok(layout ? layoutInfo(t, layout) : templateInfo(t)) } catch (e) { return fail(e.message) }
    })

    tool('presenton_edit', 'Präsentation ändern. ops nacheinander, Folien über nr (ab 1) oder id: {"op":"set","nr"|"id","content?","layout?","notes?","hidden?"} ändert nur angegebene Felder (layout wechselt das Layout, passender Inhalt zieht mit; besser gleich den vollständigen content im neuen Layout mitgeben); {"op":"insert","nr?","layout","content","elemente?","notes?"} fügt vor nr ein (ohne nr ans Ende); {"op":"delete","nr"|"id"}; {"op":"move","nr"|"id","to"}. content in der Form des Layouts (presenton_templates), Listen (Karten, Punkte) als Ganzes. elemente (bei set und insert) platziert Text, Bilder, Formen, Linien und Pfeile frei auf der Folie (1280 × 720), mit id ändert es vorhandene, was nicht genannt ist, bleibt. Leere Folie dafür: layout leer oder nur_titel. Alles oder nichts. Gibt die Folien zurück.', {
      id: z.string(),
      ops: z.array(z.object({
        op: z.enum(['set', 'insert', 'delete', 'move']),
        nr: z.number().int().optional(), id: z.string().max(40).optional(), to: z.number().int().optional(),
        layout: z.string().max(80).optional(), content: z.record(z.string(), z.any()).optional(), elemente: ELEMENTE.optional(),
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

    const farbe = z.string().regex(/^#[0-9a-fA-F]{6}$/).optional()
    tool('presenton_vorlage', 'Eigene Vorlage aus einer PowerPoint-Datei anlegen (Farben, Schriften, Logo, Hintergrund; die Layouts kommen von CollabHub) oder verwalten. Nur deine Person sieht sie in der Auswahl. neu: base64 der .pptx/.potx, bei Bedarf Farben und Schriften überschreiben; danach die id als vorlage bei create oder presenton_template benutzen. umbenennen, loeschen (Papierkorb) und wiederherstellen: mit id.', {
      aktion: z.enum(['neu', 'umbenennen', 'loeschen', 'wiederherstellen']), id: z.string().max(40).optional(), name: z.string().max(60).optional(),
      base64: z.string().max(1_950_000).optional().describe('Inhalt der Datei, höchstens etwa 1,4 MB; größere lädt ein Mensch im Editor hoch'),
      farben: z.object({ haupt: farbe, flaeche: farbe, zweit: farbe, text: farbe, grund: farbe }).optional().describe('#RRGGBB, überschreibt Gefundenes'),
      schrift_titel: z.enum(Object.keys(SCHRIFTEN)).optional(), schrift_text: z.enum(Object.keys(SCHRIFTEN)).optional()
    }, async ({ aktion, id, name, base64, farben, schrift_titel: st, schrift_text: sx }) => {
      if (aktion !== 'neu') {
        if (aktion === 'umbenennen' && !name) return fail('name angeben.')
        const v = { umbenennen: () => vorlagen.umbenennen(actor, id, name), loeschen: () => vorlagen.loeschen(actor, id), wiederherstellen: () => vorlagen.zurueck(actor, id) }[aktion]()
        return v ? ok(v) : fail('Diese eigene Vorlage gibt es nicht. presenton_templates zeigt deine eigenen.')
      }
      if (!base64) return fail('base64 mit dem Inhalt der PowerPoint-Datei angeben.')
      try {
        const g = await designAusPptx(Buffer.from(base64, 'base64'), { saveImage: saveMedia, name })
        Object.assign(g.design.farben, Object.fromEntries(Object.entries(farben || {}).filter(([, v]) => v)))
        if (st) g.design.schrift.titel = st
        if (sx) g.design.schrift.text = sx
        const v = vorlagen.anlegen(actor, { name: name || g.name, design: g.design })
        return ok({ ...v, uebernommen: { farben: g.design.farben, schrift: g.design.schrift, logo: !!g.design.logo, titelbild: !!g.design.titelbild, hintergrundbild: !!g.design.hintergrundbild }, hinweise: g.hinweise, weiter: 'Mit create (kind presenton, vorlage = id) oder presenton_template benutzen.' })
      } catch (e) { return fail(e.message) }
    })

    if (mundo.mundoAn()) {
      tool('mundo_suche', 'Freie Bilder bei MUNDO suchen, der Mediathek der Länder (nur Lizenzen, die Zuschneiden erlauben). Deutsche Suchwörter, 24 Treffer je Seite. Ein Bild übernehmen: mundo_bild.', {
        q: z.string().min(1).max(120), seite: z.number().int().min(0).max(200).optional().describe('ab 0')
      }, async ({ q, seite }) => { try { return ok(await mundo.suche(q, seite)) } catch (e) { return fail(e.message) } })

      tool('mundo_bild', 'Ein Bild aus mundo_suche in CollabHub ablegen. Gibt url für ein Bildfeld in presenton_edit zurück. Mit nr kommt der Bildnachweis auf diese Folie: dafür zuerst das Bild ohne nr holen, mit presenton_edit einsetzen, dann mundo_bild mit derselben Kennung und nr aufrufen. Der Nachweis ist Pflicht (Lizenz).', {
        id: z.string().describe('Präsentation'), bild: z.string().max(80).describe('id aus mundo_suche'), nr: z.number().int().min(1).optional().describe('Folie, auf der das Bild schon steht')
      }, async ({ id, bild, nr }) => {
        need(id, ['presenton'])
        let b
        try { b = await mundo.hole(bild) } catch (e) { return fail(e.message) }
        if (!b) return fail('Dieses Bild gibt es bei MUNDO nicht oder es lässt sich nicht laden. Bitte ein anderes wählen.')
        const url = saveMedia(b.bytes, b.ext)
        if (!url) return fail('Das Bild ist zu groß.')
        const aus = { url, titel: b.bild.titel, nachweis: b.nachweis }
        if (!nr) return ok({ ...aus, hinweis: 'Nach dem Einsetzen mundo_bild noch einmal mit nr aufrufen, dann steht der Bildnachweis auf der Folie.' })
        const d = docs.deckOf(docs.getRoom(id)); const s = d.slides[nr - 1]
        if (!s) return fail(`Folie ${nr} gibt es nicht.`)
        const c = presenton.loadTemplate(d.template)?.theme?.colors || {}
        const ui = nachweisSetzen(s.ui, url, b.nachweis, () => { const f = farbenFuer({ theme: { colors: c } }, c.background); return { font: themeOf(presenton.loadTemplate(d.template)).font, text: f.background_text, grund: f.background } })
        if (!ui) return fail(`Auf Folie ${nr} steht dieses Bild nicht. Zuerst mit presenton_edit einsetzen.`)
        if (ui !== s.ui) await docs.agentPresenton(id, actor, { slides: d.slides.map((x, i) => i === nr - 1 ? { ...x, ui } : x) })
        return ok({ ...aus, folie: nr, hinweis: 'Der Bildnachweis steht auf der Folie.' })
      })
    }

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
