// Art „slides“: freie Folien mit Layouts, Design und Elementen (shared/slideels.js, shared/theme.js).
import { z } from 'zod'
import * as docs from '../../server/docs.js'
import * as sheetio from '../../server/sheetio.js'
import * as slidesio from '../../server/slidesio.js'
import { PUBLIC_URL } from '../../server/auth.js'
import { saveMedia } from '../../server/media.js'
import { KLASSE } from '../../server/mcpfelder.js'
import { slideThumb } from '../../server/thumbs.js'
import { CHART_TYPES } from '../../shared/analysis.js'
import { outlineToSlides } from '../../shared/outline.js'
import { neuErlaubt } from '../../server/plugins.js'
import { normalizeEls, normalizeFmt, EL_TYPES, MAX_ELS } from '../../shared/slideels.js'
import { normalizeTheme, applyPreset, contrastWarnings, PRESETS, FONTS, LOGO_POS, TRANSITIONS, DATE_MODES } from '../../shared/theme.js'

const LAYOUTS = ['title', 'section', 'text', 'two', 'quote', 'number', 'image', 'table', 'chart', 'cards', 'timeline', 'end', 'blank']
const hilfe = `Folien mit layout (${LAYOUTS.join(', ')}), title, body (Markdown, bei text: Stichpunkte), body2 (rechte Spalte bei two), image (https-URL), chart (bar | stacked | line | area | pie | doughnut | scatter | kpi bei Layout chart), notes (Sprechernotizen), hidden (ausgeblendet), fmt (Textgröße/-farbe/Ausrichtung je Feld), els (freie Elemente: Textfelder, Bilder, Formen, Linien, Pfeile in 1200×675). blank = leere Folie nur mit Elementen. Daten-Layouts: table = Markdown-Tabelle in body, chart = je Zeile „Bezeichnung: Zahl“ oder Markdown-Tabelle in body, cards = Liste „- **Titel** Text“, timeline = Liste „- 2025: Text“; from_sheet holt body aus einer CollabHub-Tabelle. Schnell aus Stichpunkten: create mit gliederung (Markdown) statt slides. Ändern mit slides_edit. Design für alle Folien (Farben, Schrift, Logo, Fußzeile, Nummern) mit slides_theme.`
const pptx = (room, meta) => slidesio.toPptx(room.slides.toArray().map(m => m.toJSON()), docs.themeOf(meta.id))

// Gespeicherter Stand: { design?, folien }; eine bloße Liste (neu angelegt, Import) sind nur Folien
const stand = text => { const d = JSON.parse(text || '[]'); return Array.isArray(d) ? { folien: d } : { ...d, folien: Array.isArray(d.folien) ? d.folien : [] } }
// Text neben Tabelle oder Diagramm zeigt diese Art nicht: dann in die Notizen
const sichtbar = s => { if (!['table', 'chart'].includes(s.layout) || !s.body2) return s; const { body2, ...r } = s; return { ...r, notes: [s.notes, body2].filter(Boolean).join('\n\n') } }

export default {
  id: 'slides', rang: 70, name: 'Folien', plural: 'Folien', zeichen: '▭', symbol: 'deck', kurz: 'Freie Folien selbst gestalten',
  praesentiert: true,
  tour: ['Präsentationen mit Sprechernotizen, als PowerPoint exportierbar.', 'Mach daraus Folien in CollabHub: fünf Folien mit Sprechernotizen.'],
  mcpKurz: 'slides (Folien)',
  hilfe,
  starter: t => JSON.stringify([{ layout: 'title', title: t, body: '' }]),
  suchtext: room => room.slides.toArray().map((sl, i) => `Folie ${i + 1}: ${[sl.get('title'), sl.get('body'), sl.get('body2'), sl.get('notes')].filter(Boolean).join(' – ')}`).join(' · '),
  abgeloest: 'presenton',
  // Format 2: mit Design. Format 1 war nur die Liste der Folien; beim Zurückholen bleibt dann das jetzige Design.
  format: 2,
  umstellen: { 2: { text: t => JSON.stringify({ folien: JSON.parse(t || '[]') }) } },
  sichern: room => JSON.stringify({ ...(room.theme.size ? { design: room.theme.toJSON() } : {}), folien: room.slides.toArray().map(m => m.toJSON()) }),
  laden (room, data) {
    const d = stand(data)
    if (d.design) { for (const k of [...room.theme.keys()]) if (!(k in d.design)) room.theme.delete(k); for (const [k, v] of Object.entries(d.design)) if (room.theme.get(k) !== v) room.theme.set(k, v) }
    room.slides.delete(0, room.slides.length)
    room.slides.push(d.folien.map(docs.slideMap))
  },
  // Kopie: neue Folien-IDs, dasselbe Design
  kopieren: {
    inhalt: data => { const d = stand(data); return JSON.stringify({ ...d, folien: d.folien.map(({ id: _, ...s }) => s) }) }
  },
  lesen: room => ({ design: normalizeTheme(room.theme.toJSON()), folien: room.slides.toArray().map((m, i) => ({ nr: i + 1, ...m.toJSON() })) }),
  oeffentlich: c => ({ slides: c.slides.filter(s => !s.hidden).map(({ notes, ...s }) => s), theme: c.theme }), // ausgeblendete Folien bleiben privat
  fassung (text, meta) { const d = stand(text); return { slides: d.folien, theme: d.design || docs.peek(meta.id).theme } },
  // Kommentare hängen an der Folien-ID (per id, Nummer ab 1 oder exaktem Titel)
  kommentarAnker (room, { slide, quote }) {
    const list = room.slides.toArray()
    const m = slide ? (list.find(x => x.get('id') === slide) || (/^\d+$/.test(slide) ? list[Number(slide) - 1] : null)) : quote ? list.find(x => x.get('title') === quote) : null
    if (slide && !m) throw new Error('Folie nicht gefunden.')
    return m ? { anchor: `slide:${m.get('id')}`, quote: m.get('title') } : null
  },
  vorschau: c => slideThumb(c.slides, c.theme),
  downloads: [['pptx', 'PowerPoint (.pptx)']],
  dateiname: 'folien',
  exporte: { pptx: async ({ room, meta }) => ({ typ: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', daten: await pptx(room, meta) }) },
  zip: 'pptx',
  importe: [{
    endungen: ['pptx'], hinweis: '.pptx',
    lesen ({ buf, name, person }) {
      let d
      try { d = slidesio.fromPptx(buf, { saveImage: saveMedia }) } catch { throw new Error('Die PowerPoint-Datei ließ sich nicht lesen.') }
      if (!d.slides.length) throw new Error('Keine Folien gefunden.')
      return { titel: name || 'Import', inhalt: JSON.stringify(d.slides.map(sichtbar)), hinweise: d.notes, danach: m => { if (d.theme) docs.setTheme(m.id, person, d.theme) } }
    }
  }],
  anlegen: {
    felder: {
      slides: z.array(z.object({ layout: z.enum(LAYOUTS).optional(), title: z.string().optional(), body: z.string().optional(), body2: z.string().optional(), image: z.string().optional(), notes: z.string().optional(), chart: z.enum(Object.keys(CHART_TYPES)).optional() })).optional().describe('slides: Folien'),
      gliederung: z.string().optional().describe('slides: statt slides eine Markdown-Gliederung (# Titel, ## Folie, Stichpunkte); Layouts werden passend gewählt')
    },
    bauen ({ title, slides, gliederung }) {
      if (!slides?.length && gliederung) slides = outlineToSlides(gliederung)
      return { inhalt: JSON.stringify((slides?.length ? slides : [{ layout: 'title', title }]).map(({ id, ...s }) => s)) }
    }
  },
  nurLesend: ['export_slides'],
  werkzeuge ({ tool, need, ok, fail, opened, withUi, actor, link }) {
    tool('export_slides', 'Folien als PowerPoint: gibt den Download-Link (pptx) zurück, den Menschen öffnen können.', { id: z.string() }, async ({ id }) => {
      const meta = need(id, ['slides'])
      return ok({ titel: meta.title, pptx: `${PUBLIC_URL}/d/${id}/export.pptx`, hinweis: 'Mit Design (Farben, Schrift, Logo, Fußzeile) und Sprechernotizen.' })
    })

    // Neues entsteht in der Präsentation (presenton_import), solange „Folien“ abgelöst ist
    if (neuErlaubt('slides')) tool('import_slides', 'Folien aus einer PowerPoint-Datei (pptx, Base64) anlegen: Titel, Texte, Stichpunkte, Sprechernotizen und Bilder (eins je Folie, als Folie „Bild“) werden übernommen.', {
      title: z.string(), base64: z.string().max(40_000_000)
    }, async ({ title, base64 }) => {
      const d = slidesio.fromPptx(Buffer.from(base64, 'base64'), { saveImage: saveMedia })
      if (!d.slides.length) return fail('Keine Folien gefunden.')
      const meta = docs.createDoc(actor, title, JSON.stringify(d.slides.map(sichtbar)), 'slides')
      if (d.theme) docs.setTheme(meta.id, actor, d.theme)
      return opened(meta, JSON.stringify({ id: meta.id, art: 'slides', link: link(meta.id), folien: d.slides.length, hinweise: d.notes }, null, 2))
    }, withUi)

    const HEXC = z.string().regex(/^#[0-9a-fA-F]{6}$/).optional()
    const slide = z.object({
      layout: z.enum(LAYOUTS).optional(), title: z.string().optional(), body: z.string().optional(),
      body2: z.string().optional(), image: z.string().optional(), notes: z.string().optional(),
      chart: z.enum(Object.keys(CHART_TYPES)).optional().describe('Diagrammart bei layout chart: bar = Säulen, stacked = gestapelte Säulen, line = Linie, area = Fläche, pie = Torte, doughnut = Ring, scatter = Streudiagramm (erste Spalte = x-Zahlen), kpi = Kennzahl (letzter Wert der ersten Reihe groß, mit Veränderung zum vorletzten)'),
      from_sheet: z.object({ doc: z.string(), range: z.string() }).optional().describe('Bei table/chart: body aus einem Bereich einer CollabHub-Tabelle füllen, z. B. {"doc":"<id>","range":"A1:C6"} (erste Zeile = Kopf/Reihennamen)'),
      hidden: z.boolean().optional().describe('true = beim Präsentieren und im PDF überspringen'),
      fmt: (() => { const f = z.object({ size: z.number().min(0.4).max(3).optional(), color: HEXC, align: z.enum(['left', 'center', 'right']).optional() }).optional(); return z.object({ title: f, body: f, body2: f }).optional() })().describe('Text eines Layout-Felds anpassen: size = Faktor (1 = normal), color = #rrggbb, align. Ersetzt fmt der Folie.'),
      els: z.array(z.object({
        type: z.enum(EL_TYPES), id: z.string().optional(),
        x: z.number().optional(), y: z.number().optional(), w: z.number().optional(), h: z.number().optional(),
        text: z.string().optional(), size: z.number().optional(), color: HEXC, align: z.enum(['left', 'center', 'right']).optional(), valign: z.enum(['top', 'middle', 'bottom']).optional(),
        fill: z.string().optional(), stroke: z.string().optional(), sw: z.number().optional(), radius: z.number().optional(), rot: z.number().optional(),
        src: z.string().optional(), alt: z.string().optional(), fit: z.enum(['cover', 'contain']).optional()
      })).max(MAX_ELS).optional().describe('Freie Elemente über dem Layout (ersetzt die Liste der Folie). Koordinaten in Einheiten einer 1200×675-Folie. type: text (Textfeld, text = Markdown, size = Schriftgröße, Standard 28), image (src = https-URL, alt), rect | round | ellipse (Form, fill = #rrggbb oder "none", stroke, sw, optional text in der Mitte), line | arrow (von x,y nach x+w,y+h; stroke = Farbe, sw = Stärke). Farben ohne Angabe = Design.')
    })
    // from_sheet: Werte jetzt lesen und als Markdown-Tabelle in body schreiben (Quelle bleibt in source)
    const resolveSheet = sl => {
      if (sl?.els) sl = { ...sl, els: normalizeEls(sl.els) }
      if (sl?.fmt) sl = { ...sl, fmt: normalizeFmt(sl.fmt) }
      if (!sl?.from_sheet) return sl
      const { from_sheet: fs, ...rest } = sl
      need(fs.doc, ['sheet'])
      return { ...rest, body: sheetio.rangeMarkdown(docs.getRoom(fs.doc).cells.toJSON(), fs.range), source: `${fs.doc}!${String(fs.range).toUpperCase()}` }
    }

    tool('slides_theme', `Folien: Design für alle Folien eines Satzes (wie eine Masterfolie), gilt auch im PowerPoint- und PDF-Export. Vorlagen: ${Object.entries(PRESETS).map(([k, p]) => `${k} (${p.label})`).join(', ')}. Mit preset werden Farben und Schrift der Vorlage gesetzt, einzelne Angaben überschreiben sie. Nur angegebene Felder ändern sich. Achte auf Kontrast (Text mindestens 4,5:1).`, {
      id: z.string(),
      preset: z.enum(Object.keys(PRESETS)).optional(),
      bg: HEXC, fg: HEXC, accent: HEXC, titleBg: HEXC, titleFg: HEXC, sectionBg: HEXC, sectionFg: HEXC,
      font: z.enum(Object.keys(FONTS)).optional().describe(Object.entries(FONTS).map(([k, f]) => `${k} = ${f.label}`).join(', ')),
      logo: z.string().max(500).optional().describe('https-URL eines Bildes oder "" zum Entfernen'),
      logoPos: z.enum(Object.keys(LOGO_POS)).optional(),
      footer: z.string().max(80).optional().describe('Fußzeile; {datum} darin zeigt immer den heutigen Tag'),
      klasse: KLASSE,
      numbers: z.boolean().optional().describe('Foliennummern zeigen (beim Master immer an)'),
      logoInv: z.string().max(500).optional().describe('Master: helles Logo für Titel-, Kapitel- und Abschlussfolie (sonst logo)'),
      logo2: z.string().max(500).optional().describe('Master: zweites Logo (Titelfolie unten links), https-URL oder ""'),
      showLogo2: z.boolean().optional().describe('Master: „75 Jahre FWU“ (oder das eigene zweite Logo) auf der Titelfolie zeigen, Standard true'),
      claim: z.string().max(60).optional().describe('Master: Zeile oben links auf der Titelfolie'),
      date: z.string().max(30).optional().describe('Master: fester Text statt des automatischen Datums unten rechts auf der Titelfolie; besser weglassen'),
      dateMode: z.enum(Object.keys(DATE_MODES)).optional().describe('Master: Datum der Titelfolie. auto = immer der heutige Tag (Standard, in PowerPoint ein Datumsfeld), fest = Text aus date, aus = keins'),
      transition: z.enum(Object.keys(TRANSITIONS)).optional().describe('Übergang beim Präsentieren: ' + Object.entries(TRANSITIONS).map(([k, l]) => `${k} = ${l}`).join(', '))
    }, async ({ id, preset, ...fields }) => {
      need(id, ['slides'])
      let t = docs.themeOf(id)
      if (preset) t = applyPreset(t, preset)
      for (const [k, v] of Object.entries(fields)) if (v !== undefined) t[k] = v
      if (fields.date !== undefined && fields.dateMode === undefined) t.dateMode = fields.date ? 'fest' : 'auto'
      if (['bg', 'fg', 'accent', 'titleBg', 'titleFg', 'sectionBg', 'sectionFg', 'font'].some(k => fields[k] !== undefined)) t.preset = 'eigen'
      const n = docs.setTheme(id, actor, t)
      const warn = contrastWarnings(n)
      return ok({ design: n, ...(warn.length ? { warnungen: warn } : {}) })
    })

    tool('slides_edit', `Folien: Änderungen als Liste von Operationen. Layouts: title (Titelfolie, body = Untertitel), section (Kapitel), text (Titel + Markdown-Stichpunkte), two (zwei Spalten body/body2), quote (body = Zitat, title = Quelle), number (title = große Zahl, body = Erklärung), image (image-URL, body = Bildunterschrift), table (body = Markdown-Tabelle, erste Zeile Kopf, höchstens 12 Zeilen × 6 Spalten), chart (body = je Zeile „Bezeichnung: Zahl“ oder Markdown-Tabelle mit Reihen als Spalten; chart = bar | line | pie; oder from_sheet), cards (body = Liste „- **Titel** Text“, 2–8 Karten), timeline (body = Liste „- 2025: Text“, bis 7 Schritte), end (Abschlussfolie: title z. B. „Vielen Dank“, body = Text, body2 = Anschrift/Kontakt), blank (leer). Beim Master (Design fwu) kommen Kapitelnummer und Kapiteltext oben links automatisch von der letzten section-Folie davor; section.body ist dort die Beschreibung, title.body die Zeile über dem Titel. Dazu wie in PowerPoint freie Elemente in els (Textfelder, Bilder, Formen, Linien, Pfeile), Textgröße/-farbe je Feld in fmt, hidden blendet aus. Im PowerPoint-Export werden Diagramme echte, bearbeitbare Diagramme. Eine Aussage pro Folie, höchstens 5 Stichpunkte.`, {
      id: z.string(),
      ops: z.array(z.discriminatedUnion('op', [
        z.object({ op: z.literal('add'), slide, after: z.string().optional().describe('ID der Folie davor'), index: z.number().int().optional() }),
        z.object({ op: z.literal('update'), id: z.string(), slide }),
        z.object({ op: z.literal('delete'), id: z.string() }),
        z.object({ op: z.literal('move'), id: z.string(), index: z.number().int() })
      ]))
    }, async ({ id, ops }) => {
      need(id, ['slides'])
      ops = ops.map(o => o.slide ? { ...o, slide: resolveSheet(o.slide) } : o)
      const done = await docs.agentSlides(id, actor, ops)
      return ok({ erledigt: done, folien: docs.getRoom(id).slides.toArray().map((m, i) => `${i + 1}. [${m.get('id')}] ${m.get('layout')}: ${m.get('title')}`) })
    })
  }
}
