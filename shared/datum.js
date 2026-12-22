// Dynamisches Datum auf Folien, wie „Automatisch aktualisieren“ in PowerPoint: gezeigt wird immer der heutige Tag.
// Folien: theme.dateMode (shared/theme.js) und {datum} in der Fußzeile. Präsentation: Feld „datum“ mit dem Platzhalter „Datum“.
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'

export const heute = (d = new Date()) => new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' }).format(d)

// Unsichtbare Klammer (U+2060) um ein eingesetztes Datum: daran erkennen Editor und PowerPoint-Export, dass es automatisch ist
const J = '\u2060'
const AUTO = /\u2060(\d{2}\.\d{2}\.\d{4})\u2060/
export const markiert = d => J + heute(d) + J

// {datum} in einer Zeile (Fußzeile) einsetzen
export const mitDatum = (text, datum = heute()) => String(text ?? '').replace(/\{datum\}/gi, () => datum)

// Präsentation: Platzhalter „Datum“ im Feld „datum“ zeigt den heutigen Tag, gespeichert bleibt der Platzhalter
const PLATZHALTER = 'Datum'
const map = (v, f) => {
  if (Array.isArray(v)) return v.map(x => map(x, f))
  if (!v || typeof v !== 'object') return v
  const own = f(v)
  return own !== v ? own : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, map(x, f)]))
}
export function datumEinsetzen (ui, datum = markiert()) {
  return map(ui, e => {
    if (e.type !== 'text' || !/^datum(_\d+)?$/.test(e.name || '')) return e
    const text = Array.isArray(e.runs) ? e.runs.map(r => r?.text ?? '').join('') : e.text
    if (String(text ?? '').trim() !== PLATZHALTER) return e
    return Array.isArray(e.runs) ? { ...e, runs: [{ ...e.runs[0], text: datum }] } : { ...e, text: datum }
  })
}
// Rückweg aus dem Editor: unverändertes Datum → Platzhalter; wer es überschreibt, bekommt festen Text
export function datumZuruecknehmen (v) {
  if (typeof v === 'string') return v.includes(J) ? v.replace(new RegExp(`^\\s*${AUTO.source}\\s*$`), PLATZHALTER).replaceAll(J, '') : v
  if (Array.isArray(v)) return v.map(datumZuruecknehmen)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, datumZuruecknehmen(x)]))
  return v
}

// PowerPoint: markierte Daten werden echte Datumsfelder, die PowerPoint beim Öffnen aktualisiert.
// Deutsche Sprache am Feld, damit „datetime1“ TT.MM.JJJJ zeigt.
export function datumsfelder (xml) {
  let n = 0
  return xml.replace(/<a:r>((?:(?!<\/a:r>)[\s\S])*?)<a:t([^>]*)>([^<]*)<\/a:t><\/a:r>/g, (all, pr, attr, text) => {
    if (!AUTO.test(text)) return all
    const de = pr.replace(/(<a:rPr\b[^>]*?\blang=")[^"]*"/, '$1de-DE"')
    return text.split(new RegExp(AUTO.source)).map((t, i) => {
      if (i % 2) return `<a:fld id="{5C0D8A7E-4B1F-4E52-9A36-${(++n).toString(16).toUpperCase().padStart(12, '0')}}" type="datetime1">${de}<a:t>${t}</a:t></a:fld>`
      return t ? `<a:r>${pr}<a:t${attr}>${t}</a:t></a:r>` : ''
    }).join('')
  })
}
export function pptxDatumsfelder (bytes) {
  const files = unzipSync(bytes)
  let changed = false
  for (const name of Object.keys(files)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(name)) continue
    const xml = strFromU8(files[name])
    if (!AUTO.test(xml)) continue
    files[name] = strToU8(datumsfelder(xml)); changed = true
  }
  if (!changed) return bytes
  // [Content_Types].xml muss vorn stehen
  const { '[Content_Types].xml': ct, ...rest } = files
  return zipSync({ '[Content_Types].xml': ct, ...rest })
}
