// Lerneinheit (Art „einheit“) im offenen Lehrwerk-Format: Kopf (Fach, Stufe, Lernziele …),
// Abschnitte mit Blöcken. Ein Schema je Blocktyp steuert Editor, Prüfung, Vorschau und Export.
// Im Raum liegt alles flach: Y.Map „lmeta“ (Kopf) und Y.Array „litems“ (Abschnitt-Köpfe und Blöcke
// in Reihenfolge; ein Block gehört zum Abschnitt davor).

const rid = () => Math.random().toString(36).slice(2, 8)
export const newBlockId = () => 'b' + rid()
export const newSectionId = () => 'a' + rid()

export const LAENDER = { BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen', MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland', SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen' }
export const NIVEAUS = { basis: 'Basis', standard: 'Standard', erweitert: 'Erweitert' }
export const MAX_ITEMS = 400

// Feld: k Schlüssel, t Typ (str, md, code, int, num, bool, enum, list, objs, obj, table), l Beschriftung,
// req Pflicht, opts Auswahl (enum), sub Unterfelder (objs/obj), loes = Lösung (nur in der Lehrkraftfassung sichtbar)
const f = (k, t, l, more = {}) => ({ k, t, l, ...more })
const LIZ = [f('name', 'str', 'Lizenz', { req: 1, ph: 'CC BY-SA 4.0' }), f('urheber', 'str', 'Urheber:in', { req: 1 }), f('quelle', 'str', 'Quelle', { req: 1 }), f('url', 'str', 'Lizenz-Link')]
const MEDIUM = [
  f('art', 'enum', 'Art', { req: 1, opts: { bild: 'Bild', video: 'Video', audio: 'Audio' } }),
  f('url', 'str', 'Adresse (https)', { req: 1 }),
  f('alt', 'str', 'Alternativtext (Pflicht bei Bildern)'),
  f('bildunterschrift', 'str', 'Bildunterschrift'),
  f('transkript', 'md', 'Transkript'),
  f('untertitel_url', 'str', 'Untertitel (WebVTT-Adresse)'),
  f('poster', 'str', 'Vorschaubild (Video)'),
  f('kapitel', 'objs', 'Kapitel', { sub: [f('zeit', 'str', 'Zeit', { req: 1, ph: '01:30' }), f('titel', 'str', 'Titel', { req: 1 })] }),
  f('lizenz', 'obj', 'Lizenz', { sub: LIZ })
]
const TASK = [
  f('auftrag', 'md', 'Auftrag', { req: 1 }),
  f('operator', 'str', 'Operator', { ph: 'nennen, erklären, beurteilen …' }),
  f('hilfen', 'list', 'Gestufte Hilfen (eine je Zeile, von vorsichtig bis fast Lösung)'),
  f('rueckmeldung', 'obj', 'Rückmeldung', { sub: [f('richtig', 'str', 'Bei richtiger Antwort'), f('falsch', 'str', 'Bei falscher Antwort')] }),
  f('material', 'list', 'Material (Kennungen von Material-Blöcken, eine je Zeile)')
]

export const GROUPS = { erschliessen: 'Erschließen', ueben: 'Üben und Prüfen', prozess: 'Lernprozess', lehrkraft: 'Für Lehrkräfte' }

// typ: [Name, Gruppe, Felder, Aufgabe?]
export const TYPES = {
  einstieg: ['Einstieg', 'erschliessen', [f('impuls', 'md', 'Impuls (Frage oder Situation)', { req: 1 }), f('denkzeit_sekunden', 'int', 'Denkzeit in Sekunden')]],
  text: ['Text', 'erschliessen', [f('text', 'md', 'Text', { req: 1 })]],
  definition: ['Definition', 'erschliessen', [f('begriff', 'str', 'Begriff', { req: 1 }), f('erklaerung', 'md', 'Erklärung', { req: 1 }), f('beispiele', 'list', 'Beispiele (eins je Zeile)'), f('abgrenzung', 'md', 'Abgrenzung')]],
  merksatz: ['Merksatz', 'erschliessen', [f('text', 'md', 'Merksatz', { req: 1 })]],
  loesungsbeispiel: ['Lösungsbeispiel', 'erschliessen', [f('aufgabe', 'md', 'Aufgabe', { req: 1 }), f('strategie', 'str', 'Strategie in einem Satz'), f('schritte', 'objs', 'Schritte', { req: 1, sub: [f('text', 'md', 'Schritt', { req: 1 }), f('warum', 'str', 'Warum?')] }), f('ergebnis', 'str', 'Ergebnis', { req: 1 })]],
  fehlvorstellung: ['Fehlvorstellung', 'erschliessen', [f('annahme', 'md', 'Verbreitete Annahme', { req: 1 }), f('richtig', 'md', 'Richtig ist', { req: 1 }), f('warum', 'md', 'Warum', { req: 1 })]],
  medium: ['Bild, Video, Audio', 'erschliessen', MEDIUM],
  diagramm: ['Diagramm (Mermaid)', 'erschliessen', [f('quelle', 'code', 'Mermaid-Quelltext', { req: 1 }), f('beschreibung', 'md', 'Beschreibung (Textalternative)', { req: 1 })]],
  formel: ['Formel', 'erschliessen', [f('latex', 'code', 'Formel (LaTeX)', { req: 1 }), f('gesprochen', 'str', 'Gesprochen (für Bildschirmleser)', { req: 1 }), f('legende', 'objs', 'Legende', { sub: [f('symbol', 'str', 'Symbol', { req: 1 }), f('bedeutung', 'str', 'Bedeutung', { req: 1 })] })]],
  code: ['Code', 'erschliessen', [f('sprache', 'str', 'Sprache', { req: 1, ph: 'python' }), f('code', 'code', 'Code', { req: 1 }), f('ausgabe', 'code', 'Ausgabe'), f('erklaerung', 'md', 'Erklärung')]],
  vergleich: ['Vergleich (Tabelle)', 'erschliessen', [f('_tabelle', 'table', 'Tabelle (erste Zeile = Kopf, Spalten mit | trennen)', { req: 1 }), f('fazit', 'md', 'Fazit')]],
  zeitleiste: ['Zeitleiste', 'erschliessen', [f('ereignisse', 'objs', 'Ereignisse', { req: 1, sub: [f('zeit', 'str', 'Zeit', { req: 1 }), f('titel', 'str', 'Titel', { req: 1 }), f('text', 'md', 'Text')] })]],
  'ki-dialog': ['KI-Dialog', 'erschliessen', [f('modell', 'str', 'Modell'), f('datum', 'str', 'Datum'), f('zuege', 'objs', 'Wortwechsel', { req: 1, sub: [f('rolle', 'enum', 'Rolle', { req: 1, opts: { mensch: 'Mensch', modell: 'Modell' } }), f('text', 'md', 'Text', { req: 1 })] }), f('einordnung', 'md', 'Einordnung', { req: 1 })]],
  umformung: ['Umformung', 'erschliessen', [f('art', 'enum', 'Art', { req: 1, opts: { gleichung: 'Gleichung', term: 'Term' } }), f('einleitung', 'md', 'Einleitung'), f('schritte', 'objs', 'Schritte', { req: 1, sub: [f('links', 'str', 'Links', { req: 1 }), f('zeichen', 'str', 'Zeichen', { ph: '=' }), f('rechts', 'str', 'Rechts'), f('umformung', 'str', 'Umformung', { ph: '| −3' }), f('erklaerung', 'str', 'Erklärung'), f('gesprochen', 'str', 'Gesprochen', { req: 1 })] })]],
  material: ['Material', 'erschliessen', [f('kennung', 'str', 'Kennung', { req: 1, ph: 'M1' }), f('titel', 'str', 'Titel'), f('text', 'md', 'Text', { req: 1 }), f('quelle', 'obj', 'Quelle', { sub: [f('urheber', 'str', 'Urheber:in', { req: 1 }), f('titel', 'str', 'Titel', { req: 1 }), f('jahr', 'str', 'Jahr'), f('url', 'str', 'Adresse'), f('lizenz', 'str', 'Lizenz', { req: 1 })] })]],
  einbettung: ['Einbettung (GeoGebra, PhET, H5P)', 'erschliessen', [f('anbieter', 'enum', 'Anbieter', { req: 1, opts: { geogebra: 'GeoGebra', phet: 'PhET', h5p: 'H5P' } }), f('url', 'str', 'Adresse', { req: 1 }), f('titel', 'str', 'Titel', { req: 1 }), f('beschreibung', 'md', 'Beschreibung', { req: 1 }), f('hoehe', 'int', 'Höhe in Pixeln'), f('lizenz', 'obj', 'Lizenz', { sub: LIZ })]],
  simulation: ['Simulation', 'erschliessen', null],
  einfachauswahl: ['Einfachauswahl', 'ueben', [f('optionen', 'objs', 'Antworten', { req: 1, sub: [f('text', 'str', 'Antwort', { req: 1 }), f('richtig', 'bool', 'richtig', { loes: 1 }), f('rueckmeldung', 'str', 'Rückmeldung'), f('fehlvorstellung', 'str', 'Fehlvorstellung')] })], 1],
  mehrfachauswahl: ['Mehrfachauswahl', 'ueben', [f('optionen', 'objs', 'Antworten', { req: 1, sub: [f('text', 'str', 'Antwort', { req: 1 }), f('richtig', 'bool', 'richtig', { loes: 1 }), f('rueckmeldung', 'str', 'Rückmeldung'), f('fehlvorstellung', 'str', 'Fehlvorstellung')] })], 1],
  'wahr-falsch': ['Wahr oder falsch', 'ueben', [f('aussagen', 'objs', 'Aussagen', { req: 1, sub: [f('text', 'str', 'Aussage', { req: 1 }), f('wahr', 'bool', 'wahr', { req: 1, loes: 1 }), f('begruendung', 'str', 'Begründung')] })], 1],
  lueckentext: ['Lückentext', 'ueben', [f('text', 'md', 'Text mit Lücken {{Antwort|Alternative}}', { req: 1 }), f('wortliste', 'bool', 'Wortliste zeigen'), f('modus', 'enum', 'Eingabe', { opts: { tippen: 'tippen', ziehen: 'ziehen' } }), f('ablenker', 'list', 'Ablenker (falsche Wörter für die Liste)')], 1],
  kurzantwort: ['Kurzantwort', 'ueben', [f('akzeptiert', 'list', 'Akzeptierte Antworten (eine je Zeile)', { req: 1, loes: 1 }), f('gross_klein_egal', 'bool', 'Groß-/Kleinschreibung egal', { def: true })], 1],
  zahlenantwort: ['Zahlenantwort', 'ueben', [f('wert', 'num', 'Richtiger Wert', { req: 1, loes: 1 }), f('toleranz', 'num', 'Toleranz'), f('einheit', 'str', 'Einheit')], 1],
  reihenfolge: ['Reihenfolge', 'ueben', [f('elemente', 'list', 'Elemente in richtiger Reihenfolge (eins je Zeile)', { req: 1 }), f('code', 'bool', 'Elemente sind Code')], 1],
  zuordnung: ['Zuordnung', 'ueben', [f('paare', 'objs', 'Paare', { req: 1, sub: [f('links', 'str', 'Links', { req: 1 }), f('rechts', 'str', 'Rechts', { req: 1 })] })], 1],
  sortieren: ['Sortieren', 'ueben', [f('kategorien', 'objs', 'Kategorien', { req: 1, sub: [f('name', 'str', 'Kategorie', { req: 1 }), f('elemente', 'list', 'Elemente (eins je Zeile)', { req: 1 })] })], 1],
  'offene-aufgabe': ['Offene Aufgabe', 'ueben', [f('musterloesung', 'md', 'Musterlösung', { req: 1, loes: 1 }), f('kriterien', 'objs', 'Bewertungskriterien', { sub: [f('text', 'str', 'Kriterium', { req: 1 }), f('punkte', 'int', 'Punkte', { def: 1 })] }), f('umfang', 'str', 'Umfang', { ph: '3–5 Sätze' }), f('minuten', 'int', 'Minuten')], 1],
  lernkarten: ['Lernkarten', 'ueben', [f('titel', 'str', 'Titel'), f('karten', 'objs', 'Karten', { req: 1, sub: [f('vorne', 'str', 'Vorne', { req: 1 }), f('hinten', 'str', 'Hinten', { req: 1 })] })]],
  'bild-beschriften': ['Bild beschriften', 'ueben', [f('bild', 'obj', 'Bild', { req: 1, sub: MEDIUM }), f('zonen', 'objs', 'Beschriftungen (Position in Prozent)', { req: 1, sub: [f('x', 'num', 'x %', { req: 1 }), f('y', 'num', 'y %', { req: 1 }), f('beschriftung', 'str', 'Beschriftung', { req: 1 })] }), f('ablenker', 'list', 'Ablenker')], 1],
  roboter: ['Roboter', 'ueben', null],
  selbsteinschaetzung: ['Selbsteinschätzung', 'prozess', [f('aussagen', 'objs', '„Ich kann …“', { req: 1, sub: [f('text', 'str', 'Ich kann …', { req: 1 }), f('ziel', 'str', 'Lernziel (ID)', { req: 1, ph: 'z1' })] })]],
  reflexion: ['Reflexion', 'prozess', [f('impuls', 'md', 'Impuls', { req: 1 })]],
  kooperation: ['Kooperation', 'prozess', [f('methode', 'str', 'Methode', { req: 1, ph: 'Think-Pair-Share' }), f('gruppengroesse', 'int', 'Gruppengröße'), f('phasen', 'objs', 'Phasen', { req: 1, sub: [f('name', 'str', 'Phase', { req: 1 }), f('minuten', 'int', 'Minuten', { req: 1 }), f('auftrag', 'md', 'Auftrag', { req: 1 })] })]],
  experiment: ['Experiment', 'prozess', [f('frage', 'md', 'Frage', { req: 1 }), f('vermutung', 'md', 'Vermutung'), f('material', 'list', 'Material'), f('sicherheit', 'list', 'Sicherheit'), f('durchfuehrung', 'list', 'Durchführung (ein Schritt je Zeile)'), f('beobachtung', 'md', 'Beobachtung', { req: 1, loes: 1 }), f('auswertung', 'md', 'Auswertung', { req: 1, loes: 1 })]],
  'lehrkraft-hinweis': ['Hinweis für Lehrkräfte', 'lehrkraft', [f('art', 'enum', 'Art', { req: 1, opts: { didaktik: 'Didaktik', organisation: 'Organisation', differenzierung: 'Differenzierung', erwartungshorizont: 'Erwartungshorizont' } }), f('text', 'md', 'Text', { req: 1 })]]
}
export const typeName = t => TYPES[t]?.[0] || t
export const isTask = t => !!TYPES[t]?.[3]
export const fieldsOf = t => {
  const d = TYPES[t]
  if (!d || !d[2]) return null
  return d[3] ? [...TASK, ...d[2]] : d[2]
}
export const COMMON = ['id', 'ziele', 'niveau', 'fuer', 'herkunft', 'typ']

export const META = [
  f('untertitel', 'str', 'Untertitel'),
  f('fach', 'str', 'Fach', { req: 1, ph: 'Mathematik' }),
  f('stufe', 'int', 'Klassenstufe', { req: 1 }),
  f('land', 'enum', 'Land', { req: 1, opts: LAENDER }),
  f('schulart', 'str', 'Schulart', { req: 1, ph: 'Gymnasium' }),
  f('dauer_minuten', 'int', 'Dauer in Minuten', { req: 1 }),
  f('lernziele', 'objs', 'Lernziele', { sub: [f('id', 'str', 'ID', { ph: 'z1' }), f('text', 'str', 'Lernziel', { req: 1 }), f('operator', 'str', 'Operator')] }),
  f('schlagworte', 'list', 'Schlagworte (eins je Zeile)'),
  f('voraussetzungen', 'list', 'Voraussetzungen (eine je Zeile)'),
  f('lehrplan', 'list', 'Lehrplan-Bezüge (Adressen, eine je Zeile)'),
  f('autorinnen', 'objs', 'Autor:innen', { sub: [f('name', 'str', 'Name', { req: 1 }), f('rolle', 'str', 'Rolle')] }),
  f('lizenz', 'str', 'Lizenz', { req: 1, def: 'CC-BY-SA-4.0' })
]
const META_KEEP = ['quellen', 'bezuege', 'id'] // aus Importen unverändert mitführen

export const defaultMeta = () => ({ fach: '', stufe: 5, land: 'BE', schulart: 'Gymnasium', dauer_minuten: 45, lizenz: 'CC-BY-SA-4.0', lernziele: [], schlagworte: [] })

// ---------- Werte bereinigen ----------
const empty = v => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.values(v).some(x => !empty(x)))
function defaultOf (fd) {
  if (fd.def !== undefined) return fd.def
  return { str: '', md: '', code: '', int: 0, num: 0, bool: false, list: [], objs: [] }[fd.t] ?? (fd.t === 'enum' ? Object.keys(fd.opts)[0] : fd.t === 'obj' ? cleanFields(fd.sub, {}, true) : '')
}
function cleanValue (fd, v, strict) {
  switch (fd.t) {
    case 'str': case 'md': case 'code': return v === undefined || v === null ? v : String(v)
    case 'int': { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(0, n) : undefined }
    case 'num': { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : undefined }
    case 'bool': return v === undefined || v === null || v === '' ? undefined : v === true || v === 'true' || v === 1
    case 'enum': return v && fd.opts[v] ? v : undefined
    case 'list': return (Array.isArray(v) ? v : String(v ?? '').split('\n')).map(x => (typeof x === 'string' ? x : JSON.stringify(x)).replace(/\s+$/, '')).filter(x => x.trim())
    case 'objs': return (Array.isArray(v) ? v : []).filter(o => o && typeof o === 'object').map(o => cleanFields(fd.sub, o, strict)).filter(o => !empty(o))
    case 'obj': return v && typeof v === 'object' ? cleanFields(fd.sub, v, strict) : undefined
    default: return v
  }
}
// strict: Pflichtfelder mit Standardwert füllen (für Export/Druck), sonst leere weglassen
export function cleanFields (fields, obj, strict = false) {
  const out = {}
  for (const fd of fields) {
    if (fd.t === 'table') continue
    let v = cleanValue(fd, obj?.[fd.k], strict)
    if (empty(v) && fd.t !== 'bool' && !(fd.t === 'int' || fd.t === 'num') ) v = undefined
    if (v === undefined && fd.def !== undefined && strict && fd.req) v = fd.def
    if (v === undefined && strict && fd.req) v = defaultOf(fd)
    if (v !== undefined) out[fd.k] = v
  }
  // Unbekannte Schlüssel behalten (Rundreise mit neueren Formaten)
  for (const [k, v] of Object.entries(obj || {})) if (!(k in out) && !fields.some(fd => fd.k === k) && v !== undefined && !k.startsWith('_')) out[k] = v
  return out
}

// Vergleich: Tabelle als Text (Kopf | Kopf \n Zelle | Zelle)
export const tableText = b => [b.kopf || [], ...(b.zeilen || [])].filter(r => r.length).map(r => r.join(' | ')).join('\n')
export const parseTable = s => { const rows = String(s || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => l.replace(/^\||\|$/g, '').split('|').map(c => c.trim())); return { kopf: rows[0] || [], zeilen: rows.slice(1).filter(r => !r.every(c => /^:?-+:?$/.test(c))) } }

// Ein Block für Export/Druck: Reihenfolge wie im Format, Pflichtfelder gefüllt
export function cleanBlock (b, strict = true) {
  const typ = TYPES[b.typ] ? b.typ : 'text'
  const out = { id: String(b.id || newBlockId()) }
  const ziele = cleanValue({ t: 'list' }, b.ziele)
  if (ziele.length) out.ziele = ziele
  if (b.niveau && NIVEAUS[b.niveau]) out.niveau = b.niveau
  if (b.fuer === 'lehrkraft' && typ !== 'lehrkraft-hinweis') out.fuer = 'lehrkraft'
  const h = b.herkunft && typeof b.herkunft === 'object' ? b.herkunft : {}
  out.herkunft = { von: ['mensch', 'ki', 'ki+mensch'].includes(h.von) ? h.von : 'mensch', ...(h.autor ? { autor: String(h.autor) } : {}), ...(h.modell ? { modell: String(h.modell) } : {}), ...(Array.isArray(h.quellen) && h.quellen.length ? { quellen: h.quellen } : {}) }
  out.typ = typ
  const fields = fieldsOf(typ)
  if (!fields) { for (const [k, v] of Object.entries(b)) if (!COMMON.includes(k) && v !== undefined && !k.startsWith('_')) out[k] = v; return out }
  if (typ === 'vergleich') { out.kopf = (b.kopf || []).map(String); out.zeilen = (b.zeilen || []).map(r => (Array.isArray(r) ? r : []).map(String)) }
  const rest = Object.fromEntries(Object.entries(b).filter(([k]) => !COMMON.includes(k)))
  Object.assign(out, cleanFields(fields, rest, strict))
  return out
}

// ---------- Umwandeln ----------
export const slug = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'einheit'

export function cleanMeta (meta, strict = true) {
  const m = cleanFields(META, meta || {}, strict)
  if (m.stufe !== undefined) m.stufe = Math.min(13, Math.max(1, m.stufe || 1))
  ;(m.lernziele || []).forEach((z, i) => { if (!z.id) z.id = 'z' + (i + 1) })
  for (const k of META_KEEP) if (meta?.[k] !== undefined && !empty(meta[k])) m[k] = meta[k]
  return m
}

// Raum-Inhalt ({ meta, items }) → Einheit im Format
export function toUnit (title, meta, items, strict = true) {
  const m = cleanMeta(meta, strict)
  const unit = { id: m.id || slug(title), titel: String(title || 'Ohne Titel') }
  const order = ['untertitel', 'fach', 'stufe', 'land', 'schulart', 'dauer_minuten', 'lehrplan', 'lernziele', 'voraussetzungen', 'schlagworte', 'lizenz', 'autorinnen', 'quellen', 'bezuege']
  for (const k of order) if (m[k] !== undefined) unit[k] = m[k]
  if (!unit.lehrplan) unit.lehrplan = []
  if (!unit.lernziele) unit.lernziele = []
  unit.abschnitte = []
  let cur = null
  for (const it of items || []) {
    if (it._k === 'abschnitt') { cur = { id: String(it.id || newSectionId()), titel: String(it.titel || ''), bloecke: [] }; if (it.zusatz) cur.zusatz = true; unit.abschnitte.push(cur); continue }
    if (!cur) { cur = { id: 'a0', titel: '', bloecke: [] }; unit.abschnitte.push(cur) }
    cur.bloecke.push(cleanBlock(it, strict))
  }
  return unit
}

// Einheit im Format → { title, meta, items }
export function fromUnit (unit) {
  if (!unit || typeof unit !== 'object') throw new Error('Keine Lerneinheit erkannt.')
  const meta = {}
  for (const fd of META) if (unit[fd.k] !== undefined) meta[fd.k] = unit[fd.k]
  for (const k of META_KEEP) if (unit[k] !== undefined) meta[k] = unit[k]
  const items = []
  const seen = new Set()
  const uid = (id, mk) => { let x = String(id || mk()); while (seen.has(x)) x = mk(); seen.add(x); return x }
  for (const s of Array.isArray(unit.abschnitte) ? unit.abschnitte : []) {
    items.push({ _k: 'abschnitt', id: uid(s.id, newSectionId), titel: String(s.titel || ''), ...(s.zusatz ? { zusatz: true } : {}) })
    for (const b of Array.isArray(s.bloecke) ? s.bloecke : []) {
      if (!b || typeof b !== 'object') continue
      items.push({ ...b, id: uid(b.id, newBlockId), typ: TYPES[b.typ] ? b.typ : 'text' })
    }
  }
  if (items.length > MAX_ITEMS) throw new Error(`Zu viele Blöcke (höchstens ${MAX_ITEMS}).`)
  return { title: String(unit.titel || 'Lerneinheit'), meta: cleanMeta(meta, false), items }
}

// Neue, leere Einheit mit Gerüst
export function starter (title) {
  return {
    meta: { ...defaultMeta(), lernziele: [{ id: 'z1', text: '' }] },
    items: [
      { _k: 'abschnitt', id: newSectionId(), titel: 'Einstieg' },
      { id: newBlockId(), typ: 'einstieg', impuls: '' },
      { _k: 'abschnitt', id: newSectionId(), titel: 'Erarbeitung' },
      { id: newBlockId(), typ: 'text', text: '' },
      { id: newBlockId(), typ: 'merksatz', text: '' },
      { _k: 'abschnitt', id: newSectionId(), titel: 'Übung' },
      { id: newBlockId(), typ: 'einfachauswahl', auftrag: '', optionen: [{ text: '', richtig: true }, { text: '' }] }
    ]
  }
}

export function newBlock (typ) {
  const b = { id: newBlockId(), typ: TYPES[typ] ? typ : 'text' }
  const fields = fieldsOf(b.typ)
  if (!fields) b.typ === 'simulation' ? Object.assign(b, { titel: '', auftrag: '', beschreibung: '', modell: { art: 'eva' } }) : Object.assign(b, { auftrag: '', breite: 5, hoehe: 5, start: { x: 0, y: 0, richtung: 'osten' }, ziel: { x: 4, y: 4 }, hindernisse: [], loesung: [] })
  if (b.typ === 'einfachauswahl' || b.typ === 'mehrfachauswahl') b.optionen = [{ text: '', richtig: true }, { text: '' }]
  if (b.typ === 'medium') b.art = 'bild'
  if (b.typ === 'lehrkraft-hinweis') b.art = 'didaktik'
  return b
}

// ---------- Prüfen ----------
export function check (meta, items) {
  const out = []
  const warn = (id, text) => out.push({ id, text })
  if (!String(meta?.fach || '').trim()) warn('kopf', 'Fach fehlt')
  if (!(meta?.lernziele || []).some(z => String(z?.text || '').trim())) warn('kopf', 'Noch kein Lernziel')
  const zielIds = new Set((meta?.lernziele || []).map((z, i) => z?.id || 'z' + (i + 1)))
  for (const b of items || []) {
    if (b._k === 'abschnitt') { if (!String(b.titel || '').trim()) warn(b.id, 'Abschnitt ohne Titel'); continue }
    const fields = fieldsOf(b.typ)
    if (!fields) continue
    const miss = (fd, o, pre = '') => {
      if (fd.t === 'table') { if (!(b.kopf || []).length) warn(b.id, `${pre}${fd.l} fehlt`); return }
      const v = o?.[fd.k]
      if (fd.req && fd.t !== 'bool' && empty(typeof v === 'string' ? v.trim() : v)) warn(b.id, `${pre}${fd.l.replace(/ \(.*$/, '')} fehlt`)
      if (fd.t === 'obj' && v && typeof v === 'object') for (const s of fd.sub) miss(s, v, fd.l + ': ')
      if (fd.t === 'objs' && Array.isArray(v)) v.forEach((x, i) => { for (const s of fd.sub) if (s.req && s.t !== 'bool' && empty(typeof x?.[s.k] === 'string' ? x[s.k].trim() : x?.[s.k])) warn(b.id, `${fd.l} ${i + 1}: ${s.l} fehlt`) })
    }
    for (const fd of fields) miss(fd, b)
    if (b.typ === 'einfachauswahl' && (b.optionen || []).filter(o => o?.richtig).length !== 1) warn(b.id, 'Genau eine Antwort muss richtig sein')
    if (b.typ === 'mehrfachauswahl' && !(b.optionen || []).some(o => o?.richtig)) warn(b.id, 'Mindestens eine Antwort muss richtig sein')
    if (b.typ === 'lueckentext' && !/\{\{[^}]+\}\}/.test(b.text || '')) warn(b.id, 'Keine Lücke: Antworten in {{doppelte Klammern}} setzen')
    if ((b.typ === 'medium' && b.art === 'bild' && !String(b.alt || '').trim())) warn(b.id, 'Alternativtext fehlt')
    for (const z of b.ziele || []) if (!zielIds.has(z)) warn(b.id, `Lernziel ${z} gibt es nicht`)
  }
  return out
}

// Klartext (Suche, Vorschaubilder)
export function plainText (meta, items) {
  const vals = []
  const walk = v => { if (typeof v === 'string') vals.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => { if (!['id', 'herkunft', 'typ', '_k', 'ziele'].includes(k)) walk(x) }) }
  walk([meta?.untertitel, meta?.fach, (meta?.lernziele || []).map(z => z?.text)])
  for (const it of items || []) walk(it)
  return vals.filter(Boolean).join(' · ').replace(/\s+/g, ' ')
}

// Lückentext: Teile und Lösungen
export function gaps (text) {
  const parts = []; const re = /\{\{([^}]+)\}\}/g; let last = 0, m
  while ((m = re.exec(String(text || '')))) { parts.push(text.slice(last, m.index)); parts.push({ answers: m[1].split('|').map(s => s.trim()).filter(Boolean) }); last = re.lastIndex }
  parts.push(String(text || '').slice(last))
  return parts
}
