// Schriften im FWU-Master: Text in Rethink Sans, Nummern (Kapitel, Folie) in JetBrains Mono fett,
// kleine Angaben (Überzeile, Datum, Kapiteltext, Beschreibung, Fußzeile) in Rethink Sans Medium.
export const FWU_MONO = 'JetBrains Mono'
export const FWU_MEDIUM = 'Rethink Sans Medium'
const NUMMER = /^(kapitel_nummer|foliennummer)(_\d+)?$/
const KLEIN = /^(ueberzeile|datum|kapitel_text|beschreibung|fusszeile)(_\d+)?$/

// Präsentation (Vorlage fwu): auch ältere Folien, die noch überall Rethink Sans gespeichert haben, zeigen die Schriften des Masters.
// Eine andere, selbst gewählte Schrift bleibt.
export function fwuSchrift (v, template) {
  if (template !== 'fwu') return v
  if (Array.isArray(v)) return v.map(x => fwuSchrift(x, template))
  if (!v || typeof v !== 'object') return v
  if (v.type === 'text') {
    const neu = NUMMER.test(v.name || '') ? { family: FWU_MONO, bold: true } : KLEIN.test(v.name || '') ? { family: FWU_MEDIUM } : null
    if (!neu) return v
    // „Medium“ fett gibt es nicht: fett Gesetztes bleibt in Rethink Sans
    const font = f => f?.family === 'Rethink Sans' && (neu.bold || !f.bold) ? { ...f, ...neu } : f
    return { ...v, ...(v.font ? { font: font(v.font) } : {}), ...(Array.isArray(v.runs) ? { runs: v.runs.map(r => r?.font ? { ...r, font: font(r.font) } : r) } : {}) }
  }
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fwuSchrift(x, template)]))
}
