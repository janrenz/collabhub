// Vorlage FWU: Foliennummer, Kapitelnummer, Kapiteltext und Inhaltsverzeichnis füllen sich selbst, wie im PowerPoint-Master.
// Eingesetzt wird nur beim Anzeigen (wie das Datum, shared/datum.js), gespeichert bleibt der Platzhalter der Vorlage.
// Wer ein Feld überschreibt, bekommt festen Text. Gezählt werden nur sichtbare Folien.
const J = '\u2060' // unsichtbare Klammer: daran erkennt der Rückweg, was eingesetzt war
const GEFUELLT = /^\s*\u2060[^\u2060]*\u2060\s*$/
const zwei = n => String(n).padStart(2, '0')
export const ZEILEN = 6

// Platzhalter der Vorlage (scripts/fwu.py) je Feldname; null = kein automatisches Feld
export function platzhalter (name) {
  const m = /^verzeichnis_(nummer|titel|seite)_(\d)$/.exec(name || '')
  if (m) return m[1] === 'nummer' ? `0${m[2]}` : m[1] === 'titel' ? `Kapitel ${m[2]}` : '0'
  return { foliennummer: '1', kapitel_nummer: '01', kapitel_text: 'Kapitel' }[name] ?? null
}
const textVon = e => (Array.isArray(e?.runs) ? e.runs.map(r => r?.text ?? '').join('') : e?.text ?? '')
const mitText = (e, t) => (Array.isArray(e.runs) ? { ...e, runs: [{ ...e.runs[0], text: t }] } : { ...e, text: t })
const elemente = ui => (Array.isArray(ui?.components) ? ui.components : []).flatMap(c => (Array.isArray(c?.elements) ? c.elements : []))
const feld = (ui, name) => elemente(ui).find(e => e?.type === 'text' && e.name === name)
const istKapitel = s => !!feld(s?.ui, 'kapitel_titel')

// Angaben für jede Folie des Satzes: Map id -> { nr, kapitel: { nr, titel } | null, eigen?, verzeichnis? }
export function angaben (slides, template) {
  const out = new Map()
  if (template !== 'fwu') return out
  let nr = 0; let kapitel = null; const verzeichnis = []
  for (const s of slides || []) {
    const zeigt = !s.hidden
    if (zeigt) nr++
    if (istKapitel(s)) {
      const k = { nr: (verzeichnis.at(-1)?.nr || 0) + 1, titel: textVon(feld(s.ui, 'kapitel_titel')).replace(/\s+/g, ' ').trim() }
      if (zeigt) { kapitel = k; verzeichnis.push({ ...k, seite: nr }) }
      // ohne Titel: sonst zeichnet sich die Kapitelfolie beim Tippen ihres eigenen Titels neu
      out.set(s.id, { nr: Math.max(1, nr), kapitel: { nr: k.nr }, eigen: true })
    } else out.set(s.id, { nr: Math.max(1, nr), kapitel })
  }
  for (const s of slides || []) if (feld(s?.ui, 'verzeichnis_titel_1')) out.get(s.id).verzeichnis = verzeichnis.slice(0, ZEILEN)
  return out
}

export function einsetzen (ui, a) {
  if (!a || !Array.isArray(ui?.components)) return ui
  const frei = name => { const e = feld(ui, name); return !e || textVon(e).trim() === platzhalter(name) }
  const zeileFrei = i => ['nummer', 'titel', 'seite'].every(k => frei(`verzeichnis_${k}_${i}`))
  const wert = name => {
    if (name === 'foliennummer') return frei(name) ? String(a.nr) : null
    if (name === 'kapitel_nummer') return frei(name) && (a.eigen || frei('kapitel_text')) ? (a.kapitel ? zwei(a.kapitel.nr) : '') : null
    if (name === 'kapitel_text') return !a.eigen && frei(name) && frei('kapitel_nummer') ? a.kapitel?.titel || '' : null
    const m = /^verzeichnis_(nummer|titel|seite)_(\d)$/.exec(name || '')
    // Noch keine Kapitel: die Vorlage bleibt sichtbar, damit man sieht, was hier entsteht
    if (!m || !a.verzeichnis?.length || !zeileFrei(m[2])) return null
    const k = a.verzeichnis[m[2] - 1]
    return !k ? '' : m[1] === 'nummer' ? zwei(k.nr) : m[1] === 'titel' ? k.titel : String(k.seite)
  }
  return {
    ...ui,
    components: ui.components.map(c => !Array.isArray(c?.elements) ? c : {
      ...c,
      elements: c.elements.map(e => {
        if (e?.type === 'text') { const w = wert(e.name); return w === null ? e : mitText(e, J + w + J) }
        const l = e?.type === 'vector' && /^verzeichnis_linie_(\d)$/.exec(e.name || '')
        return l && a.verzeichnis?.length && !a.verzeichnis[l[1] - 1] && zeileFrei(l[1]) ? { ...e, stroke: { ...e.stroke, opacity: 0 } } : e
      })
    })
  }
}

// Rückweg aus dem Editor: unverändert Eingesetztes wird wieder zum Platzhalter
export function zuruecknehmen (ui) {
  if (!Array.isArray(ui?.components)) return ui
  return {
    ...ui,
    components: ui.components.map(c => !Array.isArray(c?.elements) ? c : {
      ...c,
      elements: c.elements.map(e => {
        if (e?.type === 'text' && GEFUELLT.test(textVon(e)) && platzhalter(e.name) !== null) return mitText(e, platzhalter(e.name))
        if (e?.type === 'vector' && /^verzeichnis_linie_/.test(e.name || '') && e.stroke?.opacity === 0) { const { opacity, ...stroke } = e.stroke; return { ...e, stroke } }
        return e
      })
    })
  }
}
