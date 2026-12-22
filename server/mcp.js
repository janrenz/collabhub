// MCP-Werkzeuge. Jeder Aufruf läuft als Agent im Auftrag einer Person und hat höchstens deren Rechte.
import fs from 'node:fs'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { person, principalOf, personByEmail, humans, save, newId } from './store.js'
import { PUBLIC_URL, createEmbedToken } from './auth.js'
import * as docs from './docs.js'
import * as projects from './projects.js'
import * as projectio from './projectio.js'
import * as audit from './audit.js'
import { computeAll, display, parseRef, colName, spills } from '../shared/formula.js'
import { shiftCells, shiftRangeText, sortRange } from '../shared/sheetops.js'
import { parseRange as parseBox } from '../shared/analysis.js'
import * as sheetio from './sheetio.js'
import { cleanSelect, byColumn, fitCells, misfits, renameCells, shiftSelects, selectsView } from '../shared/sheetselect.js'
import { cleanFormat, formatList, formatsView, shiftFormats, nextOrder, areaText, FORMAT_OPS, FORMAT_COLORS, MAX_FORMATS } from '../shared/sheetformat.js'
import * as slidesio from './slidesio.js'
import { saveMedia } from './media.js'
import { chartData, pivotTable, pivotText, cleanView, CHART_TYPES, AGGREGATES, MAX_VIEWS, SCALES, scaleCells } from '../shared/analysis.js'
import { APP_BASE, APP_GUIDE } from '../shared/app-guide.js'
import { FIELD_TYPES, MAX_FIELDS, MAX_RECORDS, cleanField, cleanValue, defaultFields, findField, newRecordId, recordsByName, orderedRecords, cleanRefs } from '../shared/dbmodel.js'
import { TYPES, GROUPS, fieldsOf, toUnit, fromUnit, check, newBlock, newBlockId, newSectionId, starter as einheitStarter, cleanMeta, MAX_ITEMS } from '../shared/lehrmodel.js'
import { parseUnit } from './einheit.js'
import { applyOps as boardOps, summarize as boardSummary, checkLayout as boardCheck, SHAPES as BOARD_SHAPES, MAX_OPS as BOARD_MAX_OPS, COLORS as BOARD_COLORS } from '../shared/boardmodel.js'
import { boardPng } from './boardrender.js'
import { normalizeTheme, applyPreset, contrastWarnings, PRESETS, FONTS, LOGO_POS, TRANSITIONS, DATE_MODES } from '../shared/theme.js'
import { normalizeEls, normalizeFmt, EL_TYPES, MAX_ELS } from '../shared/slideels.js'
import { paginate, order, decodeCursor, encodeCursor, DEFAULT_LIMIT, MAX_LIMIT } from '../shared/page.js'
import { outlineToSlides } from '../shared/outline.js'
import { APP_VERSION } from './version.js'
import { KLASSEN } from '../shared/klassifizierung.js'
import * as presenton from './presenton.js'
import { templateInfo, layoutInfo, slideOut, buildSlides, applyOps as presentonOps, switchTemplate } from '../shared/presenton/ops.js'
import * as skills from './skills.js'
import { starterSkill, checkSkill, skillInfo, isBinary, MAX_FILE_BYTES } from '../shared/skillmodel.js'

const ok = (data, extra = {}) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }], ...extra })
const fail = (msg) => ({ content: [{ type: 'text', text: msg }], isError: true })
// Whiteboard: Vorschaubild (PNG) an ein Ergebnis hängen, damit Agenten das Ergebnis sehen und prüfen.
// Schlägt das Zeichnen fehl, bleibt das Ergebnis gültig (mit Hinweis statt Bild).
async function withBoardImage (result, byId, area = null) {
  try {
    const r = await boardPng(byId, area)
    result.content.push({ type: 'image', data: r.png.toString('base64'), mimeType: 'image/png' })
  } catch (e) {
    result.content.push({ type: 'text', text: `Vorschaubild nicht verfügbar (${e.message}). Prüfe das Whiteboard mit read.` })
  }
  return result
}
const BOARD_LOOK = 'Sieh dir das Vorschaubild an: Passen alle Texte in ihre Formen, überdeckt sich nichts, zeigen die Pfeile richtig? Sonst mit board_edit korrigieren.'
const link = id => `${PUBLIC_URL}/d/${id}`
const UI = 'ui://werkzeuge/view.html'
const UI_MIME = 'text/html;profile=mcp-app'
const KIND = z.enum(['text', 'sheet', 'slides', 'app', 'db', 'einheit', 'board', 'presenton', 'skill'])
// 75-Jahre-Logo nur bei der Vorlage nennen, die es hat
const jubiOut = d => (d.template === 'fwu' ? { jubilaeum: d.jubilaeum !== false } : {})
const KLASSE = z.enum(['', ...Object.keys(KLASSEN)]).optional().describe(`Klassifizierung des ganzen Satzes, steht auf jeder Folie: ${Object.entries(KLASSEN).map(([k, l]) => `${k} = ${l}`).join(', ')}, "" = keine. Nur setzen, wenn ein Mensch die Stufe nennt.`)
const LAYOUTS = ['title', 'section', 'text', 'two', 'quote', 'number', 'image', 'table', 'chart', 'cards', 'timeline', 'end', 'blank',
  // Layouts des FWU-Masters (Design fwu)
  'titlenude', 'sectionimg', 'sectionnude', 'toc', 'sources', 'statement', 'gallery', 'imagetext', 'imagebox']

const TYPE_HELP = Object.entries(GROUPS).map(([g, gl]) => `${gl}: ${Object.entries(TYPES).filter(([, d]) => d[1] === g).map(([k, d]) => d[2] ? `${k} (${(d[3] ? ['auftrag'] : []).concat(d[2].map(fd => fd.t === 'table' ? 'kopf[], zeilen[[]]' : fd.k + (fd.req ? '' : '?'))).join(', ')})` : `${k} (frei)`).join('; ')}`).join('\n')
const HOW = {
  presenton: 'Präsentation mit Presenton-Vorlagen: fertig gestaltete Layouts (Titel, Kapitel, Karten, Spalten, Zahlen, Diagramme, Zitate …) einer Vorlage (Design). Inhalt je Folie hat die Form des Layouts: {<Bereich>: {<Feld>: Text | {icon} | {url} | [Einträge]}}. Ablauf: presenton_templates (Vorlagen), presenton_templates mit vorlage (Layouts mit Feldern), mit vorlage + layout (Schema und Beispiel); anlegen mit create (kind presenton, vorlage, folien [{layout, content, notes}]); ändern mit presenton_edit (set/insert/delete/move, Layout wechseln), Vorlage wechseln mit presenton_template. Fülle alle Textfelder (sonst bleibt Beispieltext; Ausnahme: das Feld datum der Vorlage fwu weglassen, „Datum“ zeigt dort immer den heutigen Tag), halte die Längen ein, Icons sind Phosphor-Namen (rocket, users, chart-line, lightbulb …), Bilder nur als Adresse. Eine Aussage pro Folie, Details in notes. Präsentieren und Export (PowerPoint, PDF) machen Menschen im Editor.',
  skill: 'Skill im Agent-Skills-Format (wie Claude-Skills): SKILL.md mit YAML-Kopf (name: kleinbuchstaben-mit-bindestrich, description: was der Skill tut und wann ein Agent ihn nutzt), danach die Anleitung. SKILL.md ändern mit edit, replace_section, insert oder write; weitere Dateien (references/, scripts/, assets/) mit skill_files. Geprüft ist ein Skill erst, wenn Besitzer:in und ein Admin dieselbe Fassung in der Oberfläche freigeben; jede Änderung macht ihn wieder ungeprüft. Nutzen mit skill_list und skill_get.',
  board: `Whiteboard (Excalidraw) zum gemeinsamen Skizzieren: Formen, Haftnotizen, Texte, Pfeile, Freihand und Bilder. Koordinaten in Pixeln, x nach rechts, y nach unten. Ändern mit board_edit: add mit elements [{type (${BOARD_SHAPES.join(' | ')}), x, y, width?, height?, text?, strokeColor?, backgroundColor?, ref?}], Pfeile/Linien mit start und end (ID oder ref) verbinden Formen. Farben als #hex oder Name (${Object.keys(BOARD_COLORS).filter(k => !/[äöüß]/.test(k)).join(', ')}). update mit id und werte, remove mit id, clear. Plane genug Abstand (z. B. 220 px Raster). Texte in Formen werden umgebrochen, und die Form wächst, bis der Text passt (fontSize ändert die Schriftgröße). Jede Änderung liefert ein Vorschaubild und eine Prüfung (Text zu groß, Überdeckungen); board_preview zeigt das Whiteboard oder einen Ausschnitt.`,
  einheit: 'Lerneinheit im offenen Lehrwerk-Format: Kopf (fach, stufe, land, schulart, dauer_minuten, lernziele [{id,text,operator}], schlagworte, lizenz) und Abschnitte mit Blöcken. Jeder Block hat typ, optional ziele (Lernziel-IDs), niveau (basis|standard|erweitert), fuer (lehrkraft = nur in der Lehrkraftfassung). Aufgaben haben zusätzlich auftrag, operator?, hilfen[]?, rueckmeldung {richtig,falsch}?. Lückentext: Lücken als {{Antwort|Alternative}}. Ändern mit einheit_edit. Menschen laden YAML und PDF (Arbeitsblatt, Lehrkraftfassung) herunter. Blocktypen:\n' + TYPE_HELP,
  db: 'Datenbank wie in Notion: Felder mit Typ (text, number, date YYYY-MM-DD, select mit options, person, link, checkbox) und Einträge. Menschen sehen sie als Tabelle oder Board (gruppiert nach einem Auswahlfeld). Jeder Eintrag kann eine eigene Textseite haben (_seite, Markdown) und auf andere Assets verweisen (_assets, Liste von Dokument-IDs). Ändern mit db_edit; Werte über Feldnamen.',
  text: 'Markdown (GFM) mit Fußnoten [^1], Formeln in LaTeX ($x^2$ im Satz, $$…$$ als Block), Diagrammen als Mermaid-Codeblock, Hinweisen (> [!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION]), Bildgrößen (![Beschreibung](adresse#klein) oder #mittel) und Inhaltsverzeichnis ([TOC] allein in einer Zeile). Ändern mit replace_section, edit, insert oder write; nur vorschlagen mit suggest.',
  sheet: 'Zellen "A1" -> Wert oder Formel. Rund 140 Funktionen wie in Excel (SUM, AVERAGE, IF, IFERROR, VLOOKUP, INDEX/MATCH, SUMIFS, COUNTIFS, TEXT, DATE, …), englisch mit Komma (=IF(A1>5,"ja","nein")) oder deutsch mit Semikolon (=WENN(A1>5;"ja";"nein"), =SUMME(B2:B9)). & verbindet Text. Ändern mit sheet_set; Zeilen/Spalten einfügen, löschen und sortieren mit sheet_structure; Diagramme und Pivot-Tabellen mit sheet_view; Spalten mit festen Werten zum Auswählen (Status, Priorität …) mit sheet_select; Zellen oder Zeilen je nach Wert einfärben (bedingte Formatierung) mit sheet_format; Export/Import mit export_table/import_table.',
  slides: `Folien mit layout (${LAYOUTS.join(', ')}), title, body (Markdown, bei text: Stichpunkte), body2 (rechte Spalte bei two), image (https-URL), chart (bar | stacked | line | area | pie | doughnut | scatter | kpi bei Layout chart), notes (Sprechernotizen), hidden (ausgeblendet), fmt (Textgröße/-farbe/Ausrichtung je Feld), els (freie Elemente: Textfelder, Bilder, Formen, Linien, Pfeile in 1200×675). blank = leere Folie nur mit Elementen. Daten-Layouts: table = Markdown-Tabelle in body, chart = je Zeile „Bezeichnung: Zahl“ oder Markdown-Tabelle in body, cards = Liste „- **Titel** Text“, timeline = Liste „- 2025: Text“; from_sheet holt body aus einer CollabHub-Tabelle. Schnell aus Stichpunkten: create mit gliederung (Markdown) statt slides. Ändern mit slides_edit. Design für alle Folien (Farben, Schrift, Logo, Fußzeile, Nummern) mit slides_theme.`,
  app: 'Eine HTML-Datei (mit <style> und <script>), läuft abgeschottet wie ein Claude-Artefakt. Gemeinsamer Speicher für alle, die die App offen haben: await collabhub.get(key), await collabhub.set(key, value), collabhub.onChange(fn); pro Person collabhub.mine.get/set; KI collabhub.llm.complete(prompt); Werkzeuge collabhub.tools.call(name, args), vorher in <meta name="collabhub-tools" content="list,read"> erklären. Kein Netzwerkzugriff nach außen. Vor dem Bauen app_guide lesen (Regeln + Grundgerüst hell/dunkel). Ändern mit write oder edit.'
}

// Herkunft eines Blocks, den ein Agent schreibt
const agentOrigin = actor => ({ von: 'ki', autor: `agent:${String(actor?.name || 'agent').slice(0, 60)}` })

// ---------- Hilfen ----------
function headings (md) {
  const out = []
  let pos = 0
  let fence = false
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    const m = !fence && /^(#{1,6})\s+(.*)$/.exec(line)
    if (m) out.push({ level: m[1].length, text: m[2].trim(), start: pos, end: pos + line.length })
    pos += line.length + 1
  }
  return out
}
function findSection (md, heading) {
  const hs = headings(md)
  const want = heading.replace(/^#+\s*/, '').trim().toLowerCase()
  const i = hs.findIndex(h => h.text.toLowerCase() === want)
  if (i < 0) return null
  const h = hs[i]
  const next = hs.slice(i + 1).find(n => n.level <= h.level)
  return { heading: h, bodyStart: Math.min(h.end + 1, md.length), end: next ? next.start : md.length }
}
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
function content (room, opts = {}) {
  if (room.kind === 'sheet') return sheetView(room.cells.toJSON(), room.views.toArray(), { ...opts, selects: room.selects.toJSON(), formats: room.formats.toJSON() })
  if (room.kind === 'slides') return { design: normalizeTheme(room.theme.toJSON()), folien: room.slides.toArray().map((m, i) => ({ nr: i + 1, ...m.toJSON() })) }
  if (room.kind === 'app') return { code: room.text.toString(), daten: room.data.toJSON() }
  if (room.kind === 'einheit') { const c = { meta: room.lmeta.toJSON(), items: room.litems.toArray().map(m => m.toJSON()) }; const meta = docs.getMeta(room.id); return { einheit: toUnit(meta?.title, c.meta, c.items, false), warnungen: check(c.meta, c.items).map(w => `${w.id}: ${w.text}`) } }
  if (room.kind === 'presenton') { const d = docs.deckOf(room); return { vorlage: d.template, klassifizierung: d.klasse || '', ...jubiOut(d), folien: d.slides.map(slideOut) } }
  if (room.kind === 'board') { const els = boardSummary(room.board.toJSON()); return { elemente: els, anzahl: els.length, bilder: room.bfiles.size } }
  if (room.kind === 'skill') {
    const c = skills.contentOf(room); const st = skills.statusOf(docs.getMeta(room.id), room)
    return { pruefung: { status: st.status, text: st.text }, skill_md: c.md, dateien: Object.entries(c.files).map(([p, v]) => ({ pfad: p, bytes: isBinary(v) ? Math.floor(v.base64.length * 3 / 4) : String(v).length, binaer: isBinary(v) })), pruefliste: checkSkill(c.md, c.files).map(w => `${w.level}: ${w.text}`) }
  }
  if (room.kind === 'db') { const fields = room.fields.toArray(); return { felder: fields.map(({ id, ...f }) => ({ ...f, id })), eintraege: recordsByName(fields, room.records.toJSON(), docs.personNames()), anzahl: room.records.size } }
  const md = room.text.toString()
  return { gliederung: headings(md).map(h => `${'#'.repeat(h.level)} ${h.text}`), markdown: md }
}

// Oberfläche für MCP Apps: dieselbe Bündel-Datei wie im Browser, eingebettet
let viewHtml = null
function view () {
  if (viewHtml && process.env.NODE_ENV === 'production') return viewHtml
  const dist = new URL('../dist/', import.meta.url)
  const css = fs.readFileSync(new URL('app.css', dist), 'utf8').replace(/url\(fonts\//g, `url(${PUBLIC_URL}/static/fonts/`)
  const js = fs.readFileSync(new URL('view.js', dist), 'utf8')
  viewHtml = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>` +
    `<body class="embed"><div id="root"><p class="muted" style="padding:16px">Werkzeug wird geladen…</p></div><script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
  return viewHtml
}

// Nur lesende Werkzeuge: Clients dürfen sie ohne Rückfrage erlauben, sie landen nicht im Protokoll
// Apps ohne collabhub-Speicher verlieren ihren Zustand beim Neuladen (Zähler, Listen …). Hinweis an den Agenten.
export function appStateHint (html) {
  const code = String(html || '')
  const interactive = /<script\b|\son(click|input|change|submit)\s*=/i.test(code)
  if (!interactive || /collabhub\.(get|set|mine|entries|keys)|werkzeuge\.(get|set)/.test(code)) return ''
  return 'Achtung: Die App speichert nichts. Variablen und der Seiteninhalt gehen beim Neuladen verloren. Zustand, der bleiben soll (Zähler, Einträge, Stimmen), mit await collabhub.set(key, value) speichern, beim Start mit await collabhub.get(key) laden und mit collabhub.onChange live halten. Siehe app_guide.'
}
const READ = new Set(['project_list', 'project_get', 'project_export', 'presenton_templates', 'whoami', 'list', 'read', 'open', 'history', 'search', 'activity', 'export_table', 'export_slides', 'app_guide', 'skill_list', 'skill_get'])
const DESTRUCTIVE = new Set(['write', 'restore'])

export function buildServer (actor, { via = 'mcp' } = {}) {
  const server = new McpServer({ name: 'collabhub', title: 'CollabHub', version: APP_VERSION }, {
    instructions: 'CollabHub: gemeinsame Werkzeuge für Menschen und Agenten: Texte, Tabellen, Folien, Apps (wie Claude-Artefakte), Datenbanken, Lerneinheiten und Skills. ' +
      'Mehrere Artefakte können zu einem Projekt gehören (project_list, project_get liefert alle auf einmal). ' +
      'Alles ist live geteilt: Menschen sehen im Browser deinen Namen und was du gerade änderst. Lies vor dem Ändern (read), ändere gezielt ' +
      'statt alles zu ersetzen, und nutze comment für Rückfragen. Mit open zeigst du ein Werkzeug direkt im Chat an (wo der Client das kann); ' +
      'nenne Menschen sonst den Link.'
  })
  const principal = principalOf(actor)
  const need = (id, kinds) => {
    const meta = docs.getMeta(id)
    if (!meta || !docs.canAccess(actor, meta)) throw new Error(`Dokument ${id} nicht gefunden oder kein Zugriff`)
    if (kinds && !kinds.includes(docs.kindOf(meta))) throw new Error(`Dieses Werkzeug passt nicht zu „${docs.KINDS[docs.kindOf(meta)].label}“. ${HOW[docs.kindOf(meta)]}`)
    return meta
  }
  // handlers: dieselben Werkzeuge für Apps (/api/tool), mit Prüfung der Eingaben
  const handlers = {}
  server.handlers = handlers
  const tool = (name, description, schema, fn, extra = {}) => {
    const run = async (args) => {
      let r
      try { r = await fn(args) } catch (e) { r = fail(e.message) }
      const writes = !READ.has(name) && !(name === 'app_data' && !args?.set)
      if (writes) {
        const doc = args?.id || r?._meta?.['werkzeuge/embed']?.id
        // gemeinsam: ein Agent ändert, während ein Mensch im Dokument ist, oder ein Mensch arbeitet über die App im Agenten-Chat
        const humanHere = doc && docs.presence(doc).some(u => u.kind !== 'agent')
        const who = via === 'embed' ? 'both' : actor.kind === 'agent' ? (humanHere ? 'both' : 'agent') : 'human'
        audit.log(actor, { tool: name, doc, via, who, ok: !r?.isError, note: r?.isError ? r.content?.[0]?.text : undefined })
      }
      return r
    }
    const obj = z.object(schema)
    handlers[name] = async (args) => { const p = obj.safeParse(args); return p.success ? run(p.data) : fail(`Ungültige Eingabe: ${p.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`) }
    const annotations = { readOnlyHint: READ.has(name), destructiveHint: DESTRUCTIVE.has(name), openWorldHint: false }
    return server.registerTool(name, { description, inputSchema: schema, annotations, ...extra }, run)
  }
  const opened = (meta, text) => ok(text, {
    structuredContent: { id: meta.id, kind: docs.kindOf(meta), title: meta.title, link: link(meta.id) },
    _meta: { 'werkzeuge/embed': { base: PUBLIC_URL, id: meta.id, kind: docs.kindOf(meta), token: createEmbedToken(actor, meta.id) } }
  })
  const withUi = { _meta: { ui: { resourceUri: UI }, 'ui/resourceUri': UI } }
  // Projekt eines Dokuments, nur wenn actor es sieht
  const ordnerOut = f => ({ id: f.id, name: f.title })
  // Ordner per ID oder Name; wirft, wenn es ihn nicht gibt
  const needFolder = (pr, want) => {
    const f = projects.folder(pr, want) || projects.folders(pr).find(x => x.title.toLowerCase() === String(want).trim().toLowerCase())
    if (!f) throw new Error(`Ordner „${want}“ gibt es in „${pr.title}“ nicht. ${projects.folders(pr).length ? `Vorhanden: ${projects.folders(pr).map(x => x.title).join(', ')}.` : 'Das Projekt hat noch keine Ordner.'} Anlegen mit project_folder.`)
    return f
  }
  const projectRef = m => { const pr = projects.get(m.project); return pr && projects.canSee(actor, pr) ? { id: pr.id, titel: pr.title, ...(projects.folderOf(pr, m) ? { ordner: ordnerOut(projects.folderOf(pr, m)) } : {}) } : null }
  const needProject = id => {
    const pr = projects.get(id)
    if (!pr || !projects.canSee(actor, pr)) throw new Error(`Projekt ${id} nicht gefunden oder du bist kein Mitglied. Siehe project_list.`)
    return pr
  }
  const plink = id => `${PUBLIC_URL}/p/${id}`
  const projectOut = pr => { const sm = projects.summary(actor, pr); return { id: pr.id, titel: sm.title, beschreibung: sm.description, besitzer: sm.owner, mitglieder: sm.members, fuer_alle: sm.team, assets: sm.count, arten: sm.kinds, buzz_kanal: sm.buzz?.channel || null, geaendert: new Date(pr.updated).toISOString(), link: plink(pr.id) } }

  server.registerResource('werkzeuge-view', UI, { mimeType: UI_MIME, description: 'Live-Ansicht eines Werkzeugs (Text, Tabelle, Folien, App)' }, async () => ({
    contents: [{
      uri: UI,
      mimeType: UI_MIME,
      text: view(),
      // Freigaben als einzelne Ursprünge (MCP Apps): Schriften und Medien kommen von hier. Ein bloßes „https:“
      // lehnen strenge Clients (AIS.ChatCraft) ab und es würde Skripte von überall erlauben.
      _meta: { ui: { prefersBorder: true, csp: { connectDomains: [PUBLIC_URL, PUBLIC_URL.replace(/^http/, 'ws')], resourceDomains: [PUBLIC_URL] } } }
    }]
  }))

  tool('whoami', 'Zeigt, als wer du hier arbeitest und für wen.', {}, async () =>
    ok({ du: actor.name, art: actor.kind, im_auftrag_von: principal?.name, oberflaeche: PUBLIC_URL }))

  const PAGE = {
    limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`Höchstens so viele (Standard ${DEFAULT_LIMIT}, max. ${MAX_LIMIT})`),
    cursor: z.string().max(200).optional().describe('Für die nächste Seite: next aus der vorigen Antwort')
  }
  tool('list', 'Listet Texte, Tabellen, Folien, Apps, Datenbanken und Lerneinheiten, auf die du Zugriff hast, zuletzt geänderte zuerst. Seitenweise: gibt next zurück, wenn es mehr gibt (dann mit cursor weiterlesen).', { kind: KIND.optional(), projekt: z.string().max(40).optional().describe('Nur Artefakte dieses Projekts (ID aus project_list)'), ...PAGE }, async ({ kind, projekt, limit, cursor }) => {
    const page = paginate(docs.listDocs(actor).filter(m => (!kind || docs.kindOf(m) === kind) && (!projekt || m.project === projekt)), { limit, cursor })
    return ok({
      eintraege: page.items.map(m => ({
        id: m.id, art: docs.kindOf(m), titel: m.title, besitzer: person(m.owner)?.name, fuer_alle: m.team, ...(projectRef(m) ? { projekt: projectRef(m) } : {}),
        geaendert: new Date(m.updated).toISOString(), gerade_da: docs.presence(m.id).map(u => u.name), link: link(m.id)
      })),
      gesamt: page.total,
      next: page.next
    })
  })

  tool('create', 'Legt ein Werkzeug an und zeigt es an. Arten: text (Markdown), sheet (Tabelle mit Formeln), slides (Folien), presenton (Präsentation mit fertig gestalteten Presenton-Vorlagen; vorher presenton_templates), app (HTML-App wie ein Claude-Artefakt), db (Datenbank mit Feldern und Einträgen), einheit (Lerneinheit mit Abschnitten und Aufgaben, als PDF druckbar), board (Whiteboard zum Skizzieren mit Formen, Notizen und Pfeilen), skill (Skill für Agenten: SKILL.md + Dateien). Besitzer ist die Person, für die du arbeitest.', {
    kind: KIND,
    title: z.string(),
    markdown: z.string().optional().describe('text: Anfangsinhalt; skill: SKILL.md mit YAML-Kopf (name, description)'),
    cells: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe('sheet: {"A1":"Name","B1":"=SUMME(B2:B9)"}'),
    auswahl: z.record(z.string(), z.array(z.string())).optional().describe('sheet: Auswahl-Spalten mit festen Werten ab Zeile 2, z. B. {"C":["Offen","In Arbeit","Erledigt"]}'),
    slides: z.array(z.object({ layout: z.enum(LAYOUTS).optional(), title: z.string().optional(), body: z.string().optional(), body2: z.string().optional(), image: z.string().optional(), notes: z.string().optional(), chart: z.enum(Object.keys(CHART_TYPES)).optional() })).optional().describe('slides: Folien'),
    gliederung: z.string().optional().describe('slides: statt slides eine Markdown-Gliederung (# Titel, ## Folie, Stichpunkte); Layouts werden passend gewählt'),
    html: z.string().optional().describe('app: vollständige HTML-Datei. Zustand, der bleiben soll, mit collabhub.get/set speichern, nicht nur in Variablen.'),
    fields: z.array(z.object({ name: z.string(), type: z.enum(Object.keys(FIELD_TYPES)).optional(), options: z.array(z.string()).optional() })).optional().describe('db: Felder; ohne Angabe Name, Status (Offen/In Arbeit/Erledigt), Verantwortlich, Fällig'),
    einheit: z.union([z.string(), z.record(z.string(), z.any())]).optional().describe('einheit: ganze Lerneinheit als Objekt oder YAML (Kopf + abschnitte mit bloecke); ohne Angabe ein Gerüst'),
    records: z.array(z.record(z.string(), z.any())).optional().describe('db: Einträge als {"Feldname": Wert, "_seite": "Markdown", "_assets": ["Dokument-ID"]}'),
    elements: z.array(z.record(z.string(), z.any())).max(BOARD_MAX_OPS).optional().describe('board: Elemente wie bei board_edit add, z. B. [{"type":"sticky","x":0,"y":0,"text":"Idee","ref":"a"},{"type":"arrow","start":"a","end":"b"}]'),
    vorlage: z.string().max(40).optional().describe('presenton: Vorlage (Design), siehe presenton_templates; Standard general'),
    folien: z.array(z.object({ layout: z.string().max(80), content: z.record(z.string(), z.any()).optional(), notes: z.string().max(8000).optional() })).max(200).optional().describe('presenton: Folien [{layout, content, notes}], content in der Form des Layouts (presenton_templates)'),
    fuer_alle: z.boolean().optional().describe('Für alle im Team sichtbar (Standard: nein)'),
    projekt: z.string().max(40).optional().describe('Direkt in diesem Projekt anlegen (ID aus project_list); alle Mitglieder können dann mitarbeiten'),
    ordner: z.string().max(80).optional().describe('Mit projekt: in diesen Ordner des Projekts legen (ID oder Name)')
  }, async ({ kind, title, markdown, cells, auswahl, slides, gliederung, html, fields, records, einheit, elements, vorlage, folien, fuer_alle, projekt, ordner }) => {
    const pr = projekt ? projects.get(projekt) : null
    if (projekt && (!pr || !projects.canSee(actor, pr))) return fail(`Projekt ${projekt} nicht gefunden oder du bist kein Mitglied. Siehe project_list.`)
    if (ordner && !pr) return fail('ordner geht nur zusammen mit projekt.')
    const zielOrdner = ordner ? needFolder(pr, ordner) : null
    if (kind === 'slides' && !slides?.length && gliederung) slides = outlineToSlides(gliederung)
    let initial = ''
    if (kind === 'einheit') {
      let u
      try { u = einheit ? (typeof einheit === 'string' ? parseUnit(einheit) : fromUnit({ titel: title, ...einheit })) : { ...einheitStarter(title) } } catch (e) { return fail(e.message) }
      if (einheit) u.items = u.items.map(b => (b._k || b.herkunft ? b : { ...b, herkunft: agentOrigin(actor) }))
      initial = JSON.stringify({ meta: u.meta, items: u.items })
    }
    let board
    if (kind === 'board' && elements?.length) {
      try { board = boardOps({}, [{ op: 'add', elements }]) } catch (e) { return fail(e.message) }
      initial = JSON.stringify({ elements: board.changed, files: {} })
    }
    let hinweise
    if (kind === 'presenton') {
      const tid = vorlage || 'general'
      const t = presenton.loadTemplate(tid)
      if (!t) return fail(`Vorlage ${tid} gibt es nicht. Mögliche: ${presenton.listTemplates().map(x => x.id).join(', ')}`)
      if (folien?.length) {
        let r
        try { r = buildSlides(t, folien) } catch (e) { return fail(`${e.message} Nichts wurde angelegt.`) }
        const missing = presenton.missingIcons(r.slides)
        if (missing.length) return fail(`Diese Icons gibt es nicht: ${missing.join(', ')}. Phosphor-Namen verwenden, z. B. rocket, users, chart-line. Nichts wurde angelegt.`)
        initial = JSON.stringify({ template: t.id, slides: r.slides })
        if (r.warnings.length) hinweise = r.warnings
      } else initial = JSON.stringify(presenton.starterDeck(t.id))
    }
    if (kind === 'text') initial = markdown || `# ${title}\n\n`
    if (kind === 'skill') initial = JSON.stringify({ md: markdown || starterSkill(title), files: {} })
    if (kind === 'sheet') {
      initial = Object.fromEntries(Object.entries(cells || {}).map(([k, v]) => [k.toUpperCase(), String(v)]))
      const selects = {}
      for (const [c, options] of Object.entries(auswahl || {})) {
        const r = cleanSelect({ col: selectCol(c), options })
        if (r.error) return fail(`auswahl ${c}: ${r.error}`)
        selects[r.rule.id] = r.rule
      }
      const f = fitCells(selects, initial)
      if (f.error) return fail(`${f.error}\nNichts wurde angelegt.`)
      initial = sheetio.initial({ cells: f.cells, selects })
    }
    if (kind === 'slides') initial = (slides?.length ? slides : [{ layout: 'title', title }]).map(s => ({ ...s, id: undefined }))
    if (kind === 'app') initial = html || APP_BASE(title)
    if (kind === 'slides') initial = JSON.stringify(initial.map(({ id, ...s }) => s))
    if (kind === 'db') {
      const fs = []
      for (const f of (fields?.length ? fields : defaultFields()).slice(0, MAX_FIELDS)) { const r = cleanField(f, fs); if (r.error) return fail(r.error); fs.push(r.field) }
      const recs = {}
      for (const [i, r] of (records || []).slice(0, MAX_RECORDS).entries()) recs[newRecordId()] = { ...dbValues(fs, r), _o: i }
      initial = JSON.stringify({ fields: fs, records: recs })
    }
    const meta = docs.createDoc(actor, title, initial, kind)
    if (fuer_alle) { meta.team = true; save() }
    if (pr) projects.move(meta, pr, zielOrdner)
    if (kind === 'db') {
      const room = docs.getRoom(meta.id); const names = docs.personNames(); const d = JSON.parse(initial)
      for (const f of d.fields.filter(f => f.type === 'person')) for (const r of Object.values(d.records)) if (r[f.id] && names[r[f.id]]) room.dbpeople.set(r[f.id], names[r[f.id]])
    }
    if (board) {
      const pruefung = boardCheck(board.changed)
      const res = opened(meta, JSON.stringify({ id: meta.id, art: kind, link: link(meta.id), hinweis: HOW[kind], refs: board.refs, ...(board.notes.length ? { angepasst: board.notes } : {}), pruefung: pruefung.length ? pruefung : ['Keine Auffälligkeiten.'], kontrolle: BOARD_LOOK }, null, 2))
      return withBoardImage(res, board.changed)
    }
    return opened(meta, JSON.stringify({ id: meta.id, art: kind, link: link(meta.id), hinweis: HOW[kind], ...(hinweise ? { warnungen: hinweise } : {}), ...(kind === 'skill' ? { pruefliste: checkSkill(JSON.parse(initial).md, {}).map(w => `${w.level}: ${w.text}`) } : {}), ...(kind === 'app' && appStateHint(initial) ? { achtung: appStateHint(initial) } : {}) }, null, 2))
  }, withUi)

  tool('open', 'Zeigt ein Werkzeug live im Chat an (MCP App), damit Menschen zusehen und mitarbeiten können. Gibt auch den Link zurück.', { id: z.string() }, async ({ id }) => {
    const meta = need(id)
    return opened(meta, `„${meta.title}“ ist geöffnet: ${link(id)}`)
  }, withUi)

  tool('read', 'Liest ein Werkzeug: Inhalt (Text, Tabelle mit berechneten Werten, Folien oder App-Code), offene Kommentare und wer gerade darin ist. Große Tabellen: mit range (z. B. "A1:F200") einen Ausschnitt lesen.', {
    id: z.string(), range: z.string().max(40).optional().describe('Nur Tabellen: Bereich wie "A1:F200"')
  }, async ({ id, range }) => {
    const meta = need(id)
    if (range && docs.kindOf(meta) !== 'sheet') return fail('range gibt es nur für Tabellen.')
    const room = docs.getRoom(id)
    return ok({
      id, art: docs.kindOf(meta), titel: meta.title, link: link(id), ...(projectRef(meta) ? { projekt: projectRef(meta) } : {}), so_aendern: HOW[docs.kindOf(meta)],
      gerade_da: docs.presence(id), offene_kommentare: docs.comments(id).filter(c => !c.resolved), ...(docs.kindOf(meta) === 'text' && docs.suggestions(id).length ? { offene_vorschlaege: docs.suggestions(id) } : {}),
      ...content(room, { range })
    })
  })

  // ---------- Text und App-Code ----------
  tool('write', 'Ersetzt den ganzen Inhalt eines Textes (Markdown) oder einer App (HTML). Für kleine Änderungen lieber edit.', {
    id: z.string(), content: z.string()
  }, async ({ id, content: c }) => {
    need(id, ['text', 'app', 'skill'])
    const room = docs.getRoom(id)
    docs.checkpoint(room, 'Vor dem Ersetzen durch einen Agenten')
    await docs.agentWrite(id, actor, 0, room.text.length, c)
    const hint = docs.kindOf(docs.getMeta(id)) === 'app' ? appStateHint(c) : ''
    return ok(hint ? `Ersetzt. ${hint}` : 'Ersetzt.')
  })

  tool('edit', 'Ersetzt in einem Text oder App-Code eine Stelle, die genau einmal vorkommt.', {
    id: z.string(), find: z.string().min(1), replace: z.string()
  }, async ({ id, find, replace }) => {
    need(id, ['text', 'app', 'skill'])
    const md = docs.getRoom(id).text.toString()
    const i = md.indexOf(find)
    if (i < 0) return fail('Stelle nicht gefunden. Erst read aufrufen.')
    if (md.indexOf(find, i + 1) >= 0) return fail('Stelle kommt mehrfach vor. Mehr Kontext angeben.')
    await docs.agentWrite(id, actor, i, i + find.length, replace)
    return ok('Geändert.')
  })

  tool('suggest', 'Text: schlägt Änderungen vor, statt sie gleich zu machen. Menschen sehen sie im Text (neu unterstrichen, gelöscht durchgestrichen) und nehmen sie an oder lehnen ab. Gut, wenn du um Korrektur oder Feedback gebeten wirst oder der Text jemand anderem gehört. Lieber mehrere kleine Vorschläge als ein großer.', {
    id: z.string(),
    vorschlaege: z.array(z.object({ find: z.string().min(1).describe('Stelle, die genau einmal vorkommt'), replace: z.string().max(100000).describe('neuer Text; leer = löschen; zum Ergänzen die Stelle wiederholen und anfügen'), grund: z.string().max(500).optional().describe('ein kurzer Satz, warum') })).max(50).optional(),
    zurueckziehen: z.array(z.string()).max(200).optional().describe('IDs eigener Vorschläge, die wegfallen sollen')
  }, async ({ id, vorschlaege, zurueckziehen }) => {
    need(id, ['text'])
    try { return ok({ vorschlaege: docs.suggest(id, actor, vorschlaege, zurueckziehen), link: link(id) }) } catch (e) { return fail(e.message) }
  })

  tool('replace_section', 'Text: ersetzt den Inhalt unter einer Überschrift (bis zur nächsten gleicher oder höherer Ebene). Die Überschrift bleibt.', {
    id: z.string(), heading: z.string().describe('Text der Überschrift, ohne #'), markdown: z.string()
  }, async ({ id, heading, markdown }) => {
    need(id, ['text', 'skill'])
    const md = docs.getRoom(id).text.toString()
    const s = findSection(md, heading)
    if (!s) return fail(`Überschrift „${heading}“ nicht gefunden. Vorhanden: ${headings(md).map(h => h.text).join(' | ')}`)
    const body = '\n' + markdown.trim() + '\n' + (s.end < md.length ? '\n' : '')
    await docs.agentWrite(id, actor, s.bodyStart, s.end, body)
    return ok(`Abschnitt „${s.heading.text}“ ersetzt.`)
  })

  tool('insert', 'Text: fügt Markdown ein, am Ende, am Anfang oder am Ende eines Abschnitts.', {
    id: z.string(), markdown: z.string(),
    where: z.enum(['end', 'start', 'section_end']).optional().describe('Standard: end'),
    heading: z.string().optional().describe('Bei section_end: Überschrift des Abschnitts')
  }, async ({ id, markdown, where = 'end', heading }) => {
    need(id, ['text', 'skill'])
    const md = docs.getRoom(id).text.toString()
    let at = md.length
    if (where === 'start') at = 0
    if (where === 'section_end') {
      const s = heading && findSection(md, heading)
      if (!s) return fail('Abschnitt nicht gefunden.')
      at = s.end
    }
    let text = markdown
    if (at > 0 && md[at - 1] !== '\n') text = '\n' + text
    if (!text.endsWith('\n')) text += '\n'
    if (at < md.length) text += '\n'
    await docs.agentWrite(id, actor, at, at, text)
    return ok('Eingefügt.')
  })

  // ---------- Tabellen ----------
  // ---------- Datenbank (#6) ----------
  // Werte über Feldnamen; Person per Name oder E-Mail
  let dbRoom = null
  function dbValues (fields, obj, self) {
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
          room.records.set(nid, docs.recordMap({ ...dbValues(fields, o.values, id), _o: max + 1 })); done.push(`Eintrag ${nid} angelegt`)
        } else if (o.op === 'update') {
          const m = recOf(o.record)
          for (const [k, v] of Object.entries(dbValues(fields, o.values, id))) { if (v === null) m.delete(k); else m.set(k, v) }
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
    return ok({ erledigt: done, ...content(room) })
  })

  // ---------- Präsentation (Presenton) ----------
  tool('presenton_templates', 'Präsentation: Vorlagen (Designs) auflisten. Mit vorlage: ihre Layouts mit Feldern. Mit vorlage + layout: volles Inhalts-Schema und Beispielinhalt.', {
    vorlage: z.string().max(40).optional(), layout: z.string().max(80).optional()
  }, async ({ vorlage, layout }) => {
    if (!vorlage) return ok({ vorlagen: presenton.listTemplates(), hinweis: HOW.presenton })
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

  tool('board_edit', 'Whiteboard: Elemente anlegen, ändern, löschen. ops nacheinander: {"op":"add","elements":[{"type":"rectangle|ellipse|diamond|text|arrow|line|sticky","x","y","width?","height?","text?","fontSize?","strokeColor?","backgroundColor?","ref?"}]} (Pfeile mit "start"/"end" = ID oder ref verbinden Formen), {"op":"update","id","werte":{"x?","y?","width?","height?","text?","fontSize?","strokeColor?","backgroundColor?","link?","locked?"}}, {"op":"remove","id"}, {"op":"clear"}. Texte in Formen werden umgebrochen, die Form wächst bis der Text passt. Alles oder nichts. Gibt die Elemente, eine Prüfung (Text zu groß, Überdeckungen) und ein Vorschaubild zurück: Bild immer ansehen und bei Bedarf korrigieren.', {
    id: z.string(),
    ops: z.array(z.object({
      op: z.enum(['add', 'update', 'remove', 'clear']),
      elements: z.array(z.record(z.string(), z.any())).optional(),
      id: z.string().optional().describe('Element-ID bei update/remove'),
      werte: z.record(z.string(), z.any()).optional()
    })).min(1).max(BOARD_MAX_OPS)
  }, async ({ id, ops }) => {
    need(id, ['board'])
    const room = docs.getRoom(id)
    let r
    try { r = boardOps(room.board.toJSON(), ops) } catch (e) { return fail(`${e.message} Nichts wurde geändert.`) }
    if (ops.some(o => o.op === 'clear')) docs.checkpoint(room, 'Vor dem Leeren durch einen Agenten')
    room.doc.transact(() => { for (const [eid, e] of Object.entries(r.changed)) room.board.set(eid, e) }, { actor: actor.id })
    docs.addVersion(room, [actor.id])
    const byId = room.board.toJSON()
    const pruefung = boardCheck(byId, Object.keys(r.changed))
    return withBoardImage(ok({ erledigt: r.done, ...(r.notes.length ? { angepasst: r.notes } : {}), pruefung: pruefung.length ? pruefung : ['Keine Auffälligkeiten.'], kontrolle: BOARD_LOOK, ...(Object.keys(r.refs).length ? { refs: r.refs } : {}), ...content(room) }), byId)
  })

  tool('board_preview', 'Whiteboard als Bild ansehen (PNG) und prüfen lassen: Texte, die über ihre Form ragen, und Überdeckungen. Ohne Ausschnitt das ganze Whiteboard; große Whiteboards werden verkleinert, dann mit x, y, width, height einen Ausschnitt in Board-Koordinaten wählen.', {
    id: z.string(),
    x: z.number().optional(), y: z.number().optional(),
    width: z.number().positive().max(20000).optional(), height: z.number().positive().max(20000).optional()
  }, async ({ id, x, y, width, height }) => {
    need(id, ['board'])
    const byId = docs.getRoom(id).board.toJSON()
    const area = x != null && y != null && width && height ? { x, y, width, height } : null
    const pruefung = boardCheck(byId)
    return withBoardImage(ok({ pruefung: pruefung.length ? pruefung : ['Keine Auffälligkeiten.'], ...(area ? { ausschnitt: area } : {}) }), byId, area)
  })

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
    return ok({ erledigt: done, ...content(room) })
  })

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
      if (r.view.kind === 'pivot') { const t = pivotTable(computeAll(room.cells.toJSON()), r.view); if (t.error && /^Feld|Zeilenfeld|Kopfzeile/.test(t.error)) return fail(t.error) }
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

  tool('export_slides', 'Folien als PowerPoint: gibt den Download-Link (pptx) zurück, den Menschen öffnen können.', { id: z.string() }, async ({ id }) => {
    const meta = need(id, ['slides'])
    return ok({ titel: meta.title, pptx: `${PUBLIC_URL}/d/${id}/export.pptx`, hinweis: 'Mit Design (Farben, Schrift, Logo, Fußzeile) und Sprechernotizen.' })
  })

  tool('import_slides', 'Folien aus einer PowerPoint-Datei (pptx, Base64) anlegen: Titel, Texte, Stichpunkte, Sprechernotizen und Bilder (eins je Folie, als Folie „Bild“) werden übernommen.', {
    title: z.string(), base64: z.string().max(40_000_000)
  }, async ({ title, base64 }) => {
    const d = slidesio.fromPptx(Buffer.from(base64, 'base64'), { saveImage: saveMedia })
    if (!d.slides.length) return fail('Keine Folien gefunden.')
    const meta = docs.createDoc(actor, title, JSON.stringify(d.slides), 'slides')
    if (d.theme) docs.setTheme(meta.id, actor, d.theme)
    return opened(meta, JSON.stringify({ id: meta.id, art: 'slides', link: link(meta.id), folien: d.slides.length, hinweise: d.notes }, null, 2))
  }, withUi)

  tool('app_guide', 'Leitfaden für Apps (Art app): was die abgeschottete Umgebung erlaubt, die Schnittstelle collabhub.*, Gestaltungsregeln und ein Grundgerüst (HTML, hell/dunkel) zum Weiterbauen. Vor dem Bauen einer App lesen.', {}, async () =>
    ok(`${APP_GUIDE}\n## Grundgerüst\n\n\`\`\`html\n${APP_BASE('Titel')}\`\`\`\n`))

  // ---------- Folien ----------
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

  tool('slides_edit', `Folien: Änderungen als Liste von Operationen. Layouts: title (Titelfolie, body = Untertitel), section (Kapitel), text (Titel + Markdown-Stichpunkte), two (zwei Spalten body/body2), quote (body = Zitat, title = Quelle), number (title = große Zahl, body = Erklärung), image (image-URL, body = Bildunterschrift), table (body = Markdown-Tabelle, erste Zeile Kopf, höchstens 12 Zeilen × 6 Spalten), chart (body = je Zeile „Bezeichnung: Zahl“ oder Markdown-Tabelle mit Reihen als Spalten; chart = bar | line | pie; oder from_sheet), cards (body = Liste „- **Titel** Text“, 2–8 Karten), timeline (body = Liste „- 2025: Text“, bis 7 Schritte), end (Abschlussfolie: title z. B. „Vielen Dank“, body = Text, body2 = Anschrift/Kontakt), blank (leer). Nur für Design fwu (FWU-Master): titlenude (Titelfolie hell), sectionimg / sectionnude (Kapitel mit Bild, orange / hell: title, body = Beschreibung, image), toc (Inhaltsverzeichnis, füllt sich selbst aus den Kapitelfolien, nur title), sources (Text mit Quellen: body = Text, body2 = nummerierte Liste mit bis zu 4 Quellen), statement (plakativer Fließtext in body), gallery (body = Liste mit bis zu 6 Kacheln, je Text oder „![Beschreibung](https-URL)“), imagetext (Bild links, title + body rechts), imagebox (Bild über die ganze Folie, title + body im Kasten). Beim Master (Design fwu) kommen Kapitelnummer und Kapiteltext oben links automatisch von der letzten section-Folie davor; section.body ist dort die Beschreibung, title.body die Zeile über dem Titel. Dazu wie in PowerPoint freie Elemente in els (Textfelder, Bilder, Formen, Linien, Pfeile), Textgröße/-farbe je Feld in fmt, hidden blendet aus. Im PowerPoint-Export werden Diagramme echte, bearbeitbare Diagramme. Eine Aussage pro Folie, höchstens 5 Stichpunkte.`, {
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

  tool('app_data', 'App: liest oder setzt den gemeinsamen Speicher einer App (dieselben Schlüssel wie collabhub.get/set in der App). Ohne set nur lesen.', {
    id: z.string(), set: z.record(z.string(), z.any()).optional().describe('{"schluessel": Wert}; Wert null löscht')
  }, async ({ id, set }) => {
    need(id, ['app'])
    const room = docs.getRoom(id)
    if (set) room.doc.transact(() => { for (const [k, v] of Object.entries(set)) { if (v === null) room.data.delete(k); else room.data.set(k, v) } }, { actor: actor.id })
    return ok(room.data.toJSON())
  })

  // ---------- Allgemein ----------
  tool('comment', 'Schreibt einen Kommentar, optional zu einer Stelle (quote: Textstelle oder Zelle wie B4; bei Folien besser slide: Folien-ID oder Nummer ab 1). Gut für Fragen und Vorschläge an Menschen.', {
    id: z.string(), text: z.string(), quote: z.string().optional(), slide: z.string().optional()
  }, async ({ id, text, quote, slide }) => {
    need(id)
    let c
    try { c = docs.addComment(id, actor, quote, text, { slide }) } catch (e) { return fail(e.message) }
    return ok({ kommentar: c.id })
  })

  tool('history', 'Listet die Versionen (wer, wann).', { id: z.string() }, async ({ id }) => {
    need(id)
    return ok(docs.versions(id).map(v => ({ v: v.v, wann: new Date(v.at).toISOString(), wer: v.by.map(b => b.name), notiz: v.note })))
  })

  tool('restore', 'Stellt eine frühere Version wieder her (als neue Änderung, nichts geht verloren).', { id: z.string(), v: z.number().int() }, async ({ id, v }) => {
    need(id)
    if (!docs.restoreVersion(id, actor, v)) return fail('Version nicht gefunden.')
    return ok(`Version ${v} wiederhergestellt.`)
  })

  tool('search', 'Sucht in allen Werkzeugen, auf die du Zugriff hast (Titel und Inhalt, ohne Groß-/Kleinschreibung), zuletzt geänderte zuerst. Gibt Treffer mit Ausschnitt zurück; next, wenn weiter gesucht werden kann (dann mit cursor).', {
    query: z.string().min(2), kind: KIND.optional(), ...PAGE
  }, async ({ query, kind, limit, cursor }) => {
    const { hits, next } = docs.searchDocs(actor, query, { kind, limit: Math.min(MAX_LIMIT, limit || 25), cursor })
    hits.forEach(h => { h.link = link(h.id) })
    if (!hits.length) return ok(`Nichts ${cursor ? 'mehr ' : ''}gefunden für „${query}“.`)
    return ok({ treffer: hits, next })
  })

  tool('copy', 'Kopiert ein Werkzeug als Vorlage (Blaupause): neuer Besitzer ist die Person, für die du arbeitest. Bei Apps wird nur der Code kopiert, nicht die gespeicherten Daten.', {
    id: z.string(), title: z.string().optional()
  }, async ({ id, title }) => {
    const src = need(id)
    const meta = docs.copyDoc(actor, id, title || `${src.title} (Kopie)`)
    return opened(meta, JSON.stringify({ id: meta.id, art: docs.kindOf(meta), link: link(meta.id), kopie_von: id }, null, 2))
  }, withUi)

  tool('activity', 'Protokoll: welche Agenten und Apps zuletzt etwas geändert haben (wer, für wen, welches Werkzeug, wann). Optional nur für ein Dokument.', {
    id: z.string().optional(), limit: z.number().int().min(1).max(200).optional()
  }, async ({ id, limit }) => {
    if (id) need(id)
    const rows = audit.recent({ doc: id, forPerson: id ? undefined : principal?.id, limit: limit || 30 })
    return ok(rows.map(e => ({ wann: new Date(e.at).toISOString(), wer: e.actorName, fuer: e.forName, werkzeug: e.tool, dokument: e.doc, ueber: e.via, ok: e.ok, ...(e.note ? { fehler: e.note } : {}) })))
  })

  tool('rename', 'Benennt ein Werkzeug um (Titel in Übersicht und Kopfzeile).', { id: z.string(), title: z.string().min(1).max(200) }, async ({ id, title }) => {
    const meta = need(id)
    docs.setTitle(meta, title.trim())
    save()
    return ok(`Heißt jetzt „${meta.title}“.`)
  })

  // ---------- Skills ----------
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

  // ---------- Projekte ----------
  tool('project_list', 'Listet Projekte, in denen die Person, für die du arbeitest, Mitglied ist. Ein Projekt hält mehrere Artefakte (Assets) zusammen; alle Mitglieder dürfen an alle Assets.', {}, async () =>
    ok({ projekte: projects.list(actor).map(projectOut) }))

  tool('project_get', 'Liest ein Projekt mit seinen Ordnern und allen Assets in ihrer Reihenfolge: je Asset ID, Ordner, Art, Titel, Link und Kurzinhalt (die ersten Zeichen als Text). Gut, um mit einem Aufruf den ganzen Kontext zu bekommen; Einzelheiten dann mit read.', {
    id: z.string().max(40), kurz: z.number().int().min(0).max(4000).optional().describe('Zeichen Kurzinhalt je Asset (Standard 400, 0 = keiner)')
  }, async ({ id, kurz = 400 }) => {
    const pr = needProject(id)
    const assets = projects.items(actor, pr).map(m => {
      let text = ''
      if (kurz) { try { text = docs.docText(docs.getRoom(m.id)).replace(/\s+/g, ' ').trim() } catch {} }
      return { id: m.id, art: docs.kindOf(m), titel: m.title, ...(projects.folderOf(pr, m) ? { ordner: ordnerOut(projects.folderOf(pr, m)) } : {}), besitzer: person(m.owner)?.name, geaendert: new Date(m.updated).toISOString(), link: link(m.id), ...(kurz ? { kurz: text.length > kurz ? text.slice(0, kurz) + ' …' : text } : {}) }
    })
    const sk = skills.ofProject(pr).map(m => { const a = skills.access(actor, m); const d = a ? skills.delivery(m) : null; const info = d ? skillInfo(d.md) : {}; return { id: m.id, name: info.name || m.title, description: info.description || '', status: d?.status || 'ungeprueft', nutzbar: !!a } })
    return ok({ ...projectOut(pr), ordner: projects.folders(pr).map(f => ({ ...ordnerOut(f), assets: assets.filter(a => a.ordner?.id === f.id).length })), assets, skills: sk })
  })

  tool('project_skill', 'Verknüpft einen Skill mit einem Projekt oder löst ihn (nur die Besitzer:in des Projekts). Verknüpfbar sind eigene Skills und solche, die für alle im Team geteilt sind. Mitglieder bekommen verknüpfte Skills nur lesend und nur in der geprüften Fassung (skill_list, skill_get).', {
    id: z.string().max(40).describe('Projekt-ID'), skill: z.string().min(1).max(200).describe('ID oder name des Skills'), aktion: z.enum(['verknuepfen', 'loesen'])
  }, async ({ id, skill, aktion }) => {
    const pr = needProject(id)
    if (!projects.isOwner(actor, pr)) return fail('Nur die Besitzer:in des Projekts kann Skills verknüpfen oder lösen.')
    const meta = aktion === 'loesen' && (pr.skills || []).includes(skill) ? docs.getMeta(skill) : skills.find(actor, skill)
    if (!meta) return fail(`Skill „${skill}“ nicht gefunden oder kein Zugriff.`)
    try { aktion === 'loesen' ? projects.unlinkSkill(pr, meta.id) : projects.linkSkill(actor, pr, meta) } catch (e) { return fail(e.message) }
    audit.log(actor, { tool: aktion === 'loesen' ? 'projekt_skill_loesen' : 'projekt_skill', doc: meta.id, via: 'mcp', note: pr.id })
    return ok({ projekt: pr.id, skills: skills.ofProject(pr).map(m => ({ id: m.id, titel: m.title })) })
  })

  tool('project_create', 'Legt ein Projekt an. Besitzer ist die Person, für die du arbeitest. Mitglieder per E-Mail (nur bekannte Personen). Danach Assets mit create (projekt) anlegen oder vorhandene mit project_add hineinlegen.', {
    titel: z.string().min(1).max(projects.MAX_TITLE), beschreibung: z.string().max(projects.MAX_DESC).optional(),
    mitglieder: z.array(z.string().max(200)).max(50).optional().describe('E-Mail-Adressen'), fuer_alle: z.boolean().optional()
  }, async ({ titel, beschreibung, mitglieder = [], fuer_alle }) => {
    const unknown = mitglieder.filter(e => !personByEmail(e))
    if (unknown.length) return fail(`Unbekannt: ${unknown.join(', ')}. Nichts wurde angelegt.`)
    const pr = projects.create(actor, { title: titel, description: beschreibung, team: fuer_alle })
    projects.setMembers(pr, mitglieder.map(e => personByEmail(e).id))
    return ok(projectOut(pr))
  })

  tool('project_update', 'Ändert ein Projekt (nur wenn die Person, für die du arbeitest, es besitzt): Titel, Beschreibung, für alle, Mitglieder hinzufügen oder entfernen (E-Mail). Nur angegebene Felder ändern sich.', {
    id: z.string().max(40), titel: z.string().min(1).max(projects.MAX_TITLE).optional(), beschreibung: z.string().max(projects.MAX_DESC).optional(), fuer_alle: z.boolean().optional(),
    hinzufuegen: z.array(z.string().max(200)).max(50).optional().describe('E-Mail-Adressen'), entfernen: z.array(z.string().max(200)).max(50).optional().describe('E-Mail-Adressen')
  }, async ({ id, titel, beschreibung, fuer_alle, hinzufuegen = [], entfernen = [] }) => {
    const pr = needProject(id)
    if (!projects.isOwner(actor, pr)) return fail('Nur die besitzende Person kann das Projekt ändern.')
    const unknown = [...hinzufuegen, ...entfernen].filter(e => !personByEmail(e))
    if (unknown.length) return fail(`Unbekannt: ${unknown.join(', ')}. Nichts wurde geändert.`)
    projects.update(pr, { title: titel, description: beschreibung, team: fuer_alle })
    const drop = new Set(entfernen.map(e => personByEmail(e).id))
    projects.setMembers(pr, [...(pr.members || []), ...hinzufuegen.map(e => personByEmail(e).id)].filter(m => !drop.has(m)))
    return ok(projectOut(pr))
  })

  tool('project_add', 'Legt ein Artefakt in ein Projekt (projekt = ID) oder nimmt es heraus (projekt weglassen). Hineinlegen: nur eigene Artefakte der Person, für die du arbeitest, und nur in Projekte, in denen sie Mitglied ist; ein Artefakt liegt in höchstens einem Projekt. Herausnehmen löscht nichts. In einen Ordner desselben Projekts: project_folder.', {
    id: z.string().max(40), projekt: z.string().max(40).optional(), ordner: z.string().max(80).optional().describe('Mit projekt: Ordner darin (ID oder Name)')
  }, async ({ id, projekt, ordner }) => {
    const meta = need(id)
    const pr = projekt ? needProject(projekt) : null
    if (ordner && !pr) return fail('ordner geht nur zusammen mit projekt.')
    const f = ordner ? needFolder(pr, ordner) : null
    if (f && meta.project === pr.id) projects.setFolder(pr, [meta], f)
    if (pr && meta.project === pr.id) return ok({ id, projekt: projectRef(meta) })
    if (pr && meta.project) return fail(`„${meta.title}“ liegt schon in einem anderen Projekt. Erst herausnehmen (project_add ohne projekt).`)
    if (!projects.canMove(actor, meta, pr)) return fail(pr ? 'Nur eigene Artefakte lassen sich in ein Projekt legen.' : 'Herausnehmen dürfen nur die Besitzer:in des Artefakts und die des Projekts.')
    projects.move(meta, pr, f)
    return ok({ id, titel: meta.title, projekt: projectRef(meta) })
  })

  tool('project_folder', 'Ordner in einem Projekt (eine Ebene, keine Ordner in Ordnern). anlegen (name, optional gleich assets hineinlegen), umbenennen (ordner, name), hineinlegen (ordner, assets), herausnehmen (assets liegen danach direkt im Projekt), loeschen (nur der Ordner, seine Assets bleiben im Projekt). Rechte ändern sich dadurch nie.', {
    id: z.string().max(40).describe('Projekt-ID'), aktion: z.enum(['anlegen', 'umbenennen', 'hineinlegen', 'herausnehmen', 'loeschen']),
    ordner: z.string().max(80).optional().describe('ID oder Name des Ordners'), name: z.string().max(80).optional().describe('Neuer Name'),
    assets: z.array(z.string().max(40)).max(200).optional().describe('IDs von Assets dieses Projekts')
  }, async ({ id, aktion, ordner, name, assets = [] }) => {
    const pr = needProject(id)
    const drin = projects.items(actor, pr)
    const fehlt = assets.filter(a => !drin.some(m => m.id === a))
    if (fehlt.length) return fail(`Nicht in diesem Projekt: ${fehlt.join(', ')}. Erst mit project_add hineinlegen. Nichts wurde geändert.`)
    if (['hineinlegen', 'herausnehmen'].includes(aktion) && !assets.length) return fail('assets fehlt (IDs der Assets).')
    if (['umbenennen', 'hineinlegen', 'loeschen'].includes(aktion) && !ordner) return fail('ordner fehlt (ID oder Name).')
    const metas = drin.filter(m => assets.includes(m.id))
    let f = null
    if (aktion === 'anlegen') f = projects.addFolder(pr, name)
    else if (aktion !== 'herausnehmen') f = needFolder(pr, ordner)
    if (aktion === 'umbenennen') projects.renameFolder(pr, f, name)
    if (aktion === 'loeschen') { const n = projects.removeFolder(pr, f); return ok({ geloescht: f.title, assets_jetzt_direkt_im_projekt: n }) }
    if (metas.length) projects.setFolder(pr, metas, f)
    return ok({ projekt: pr.id, ordner: projects.folders(pr).map(x => ({ ...ordnerOut(x), assets: drin.filter(m => projects.folderOf(pr, m) === x).length })), ...(f ? { link: `${plink(pr.id)}/o/${f.id}` } : {}) })
  })

  tool('project_copy', 'Kopiert ein Projekt als Vorlage (Blaupause): neues Projekt mit Kopien aller Assets, die du siehst, in derselben Reihenfolge. Besitzer ist die Person, für die du arbeitest; Mitglieder, Kommentare, Freigaben und App-Daten kommen nicht mit.', {
    id: z.string().max(40), titel: z.string().min(1).max(projects.MAX_TITLE).optional()
  }, async ({ id, titel }) => {
    const pr = needProject(id)
    const { project: copy, count } = projectio.copyProject(actor, pr, titel)
    return ok({ ...projectOut(copy), kopiert: count, aus: pr.id })
  })

  tool('project_export', 'Gibt den Download-Link für das ganze Projekt als ZIP zurück (jedes Asset im Standardformat: Text .md, Tabelle .xlsx, Folien .pptx, Datenbank .csv, Lerneinheit .yaml, Whiteboard .excalidraw, dazu LIESMICH.md). Der Link funktioniert für angemeldete Menschen mit Zugriff.', {
    id: z.string().max(40)
  }, async ({ id }) => {
    const pr = needProject(id)
    return ok({ id: pr.id, titel: pr.title, zip: `${plink(pr.id)}/export.zip`, formate: projectio.FORMAT })
  })

  tool('share', 'Teilt ein Werkzeug (nur wenn die Person, für die du arbeitest, es besitzt): für alle im Team oder mit einer Person per E-Mail.', {
    id: z.string(), fuer_alle: z.boolean().optional(), email: z.string().optional()
  }, async ({ id, fuer_alle, email }) => {
    const meta = need(id)
    if (!docs.isOwner(actor, meta)) return fail('Nur die besitzende Person kann teilen.')
    if (typeof fuer_alle === 'boolean') meta.team = fuer_alle
    if (email) {
      const p = personByEmail(email)
      if (!p) return fail(`Keine Person mit ${email}. Bekannt: ${humans().map(h => h.name).join(', ')}`)
      meta.editors = [...new Set([...(meta.editors || []), p.id])]
    }
    save()
    return ok({ fuer_alle: meta.team, personen: (meta.editors || []).map(e => person(e)?.name) })
  })

  return server
}
