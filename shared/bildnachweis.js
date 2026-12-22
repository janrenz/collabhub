// Bildnachweis für Bilder aus freien Quellen (MUNDO): Text und Platz auf der Folie.
import { SLIDE_W, SLIDE_H } from './presenton/insert.js'

// Angaben in MUNDO enthalten teils HTML-Kürzel („NASA &amp;“)
export const sauber = v => String(v ?? '').replace(/&amp;?/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, '’').replace(/\s+/g, ' ').replace(/[\s&]+$/, '').trim()
const LEER = /^(k\. ?a\.?|n\/a|unbekannt|unknown|-+)$/i
const namen = l => [...new Set((Array.isArray(l) ? l : []).map(x => sauber(x?.name ?? x)).filter(x => x && !LEER.test(x)))].join(', ').slice(0, 160)
/** Wer zu nennen ist: Urheber:innen, sonst Anbieter, sonst Quelle */
export const urheberVon = t => namen(t?.authors) || namen(t?.publishers) || sauber(t?.source?.name).slice(0, 160)
export const lizenzName = (name, version = '') => (/^CC0/.test(name) ? 'CC0' : /gemeinfrei|public domain/i.test(name) ? 'gemeinfrei' : `${name}${version ? ` ${version}` : ''}`)
/** „Titel“ von Urheber, CC BY-SA 3.0 (creativecommons.org/licenses/by-sa/3.0), über mundo.schule */
export function lizenzKurz (b) {
  const url = /^https?:\/\/creativecommons\.org\//.test(b.lizenzUrl || '') ? b.lizenzUrl.replace(/^https?:\/\//, '').replace(/\/(deed(\.\w+)?|legalcode)?$/, '') : ''
  return `„${b.titel}“${b.urheber ? ` von ${b.urheber}` : ''}, ${b.lizenz}${url ? ` (${url})` : ''}, über mundo.schule`
}

// ---------- Nachweis auf der Folie ----------
const PRE = 'nachweis_'
// Kennung aus der Bildadresse (Dateiname unter /media ist ein Hash)
const kennung = url => (/([\w-]{8,})\.\w+$/.exec(String(url || ''))?.[1] || '').slice(0, 24)
const alsText = ui => JSON.stringify((ui?.components || []).filter(c => !String(c?.id).startsWith(PRE)))

function rahmen (ui, url) {
  let fund = null
  const geh = (o, x, y) => {
    if (fund || !o || typeof o !== 'object') return
    if (Array.isArray(o)) { for (const e of o) geh(e, x, y); return }
    const nx = x + (Number(o.position?.x) || 0); const ny = y + (Number(o.position?.y) || 0)
    if (o.type === 'image' && o.data === url && o.size && o.position) { fund = { x: nx, y: ny, w: Number(o.size.width) || 0, h: Number(o.size.height) || 0 }; return }
    for (const k of ['elements', 'children', 'child', 'items']) if (o[k]) geh(o[k], nx, ny)
  }
  for (const c of ui.components || []) geh(c, 0, 0)
  return fund && fund.w > 0 && fund.h > 0 ? fund : null
}

/** Komponente mit dem Nachweis: unter dem Bild, ohne Platz dort auf dessen unterem Rand. stil: { font, text, grund } */
export function nachweisTeil (ui, url, text, stil) {
  const b = rahmen(ui, url) || { x: 24, y: 0, w: 640, h: SLIDE_H }
  const width = Math.min(SLIDE_W - 16, Math.max(260, Math.min(b.w, 720)))
  const zeilen = Math.max(1, Math.ceil(text.length * 4.9 / (width - 12))); const height = zeilen * 14 + 6
  const x = Math.round(Math.max(8, Math.min(b.x, SLIDE_W - width - 8)))
  const unten = b.y + b.h + 4
  const y = Math.round(Math.max(0, unten + height <= SLIDE_H - 8 ? unten : Math.min(b.y + b.h, SLIDE_H) - height - 4))
  const font = { size: 10, family: stil.font, color: stil.text, bold: false, italic: false, line_height: 1.3 }
  return { id: PRE + kennung(url), position: { x, y }, elements: [
    { type: 'vector', name: 'grund', shape: 'polygon', closed: true, points: [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }], fill: { color: stil.grund, opacity: 0.85 }, corner_radii: [4, 4, 4, 4], decorative: true },
    { type: 'text', name: 'bildnachweis', decorative: false, position: { x: 6, y: 3 }, size: { width: width - 12, height: height - 6 }, font, alignment: { horizontal: 'left', vertical: 'top' }, runs: [{ text, font: { ...font } }] }
  ] }
}

/** Nachweise nach einer Änderung nachziehen: neu hinzugekommene Bilder bekommen ihren, verschwundene verlieren ihn.
 *  Von Hand gelöschte kommen nicht zurück. bekannt: Map Bildadresse -> Text, stil: () => { font, text, grund }. Ohne Änderung kommt dasselbe Objekt zurück. */
export function mitNachweisen (vorher, nachher, bekannt, stil) {
  if (!nachher || !Array.isArray(nachher.components)) return nachher
  if (!bekannt.size && !nachher.components.some(c => String(c?.id).startsWith(PRE))) return nachher
  const alt = alsText(vorher); const neu = alsText(nachher)
  let teile = nachher.components.filter(c => !String(c?.id).startsWith(PRE) || neu.includes(String(c.id).slice(PRE.length)) || !alt.includes(String(c.id).slice(PRE.length)))
  for (const [url, text] of bekannt) {
    if (!kennung(url) || !neu.includes(url) || alt.includes(url) || teile.some(c => c.id === PRE + kennung(url))) continue
    teile = [...teile, nachweisTeil(nachher, url, text, stil())]
  }
  return teile.length === nachher.components.length && teile.every((c, i) => c === nachher.components[i]) ? nachher : { ...nachher, components: teile }
}

/** Nachweis für ein Bild, das schon auf der Folie steht; null, wenn es dort nicht steht */
export function nachweisSetzen (ui, url, text, stil) {
  if (!url || !alsText(ui).includes(url)) return null
  if (ui.components.some(c => c?.id === PRE + kennung(url))) return ui
  return { ...ui, components: [...ui.components, nachweisTeil(ui, url, text, stil())] }
}
