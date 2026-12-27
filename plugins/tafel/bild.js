// Whiteboard als SVG und PNG, auf dem Server gezeichnet: öffentlicher Link, frühere Fassungen, PDF, Kachel, Agenten.
import { exportRegions } from '../../vendor/whiteboard/src/export.js'
import { exportSVG } from '../../vendor/whiteboard/src/export-svg.js'
import { concealment } from '../../vendor/whiteboard/src/facilitation/model.js'
import { localMedia } from '../../server/media.js'
import { svgPng } from '../../server/boardrender.js'
import { messen, schriften } from './schrift.js'

const LEER = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
export const BREIT = 1400; export const HOCH = 1000

/** Was alle sehen dürfen: ohne verdeckte Notizen, ausgeblendete Objekte und noch nicht gezeigte Rahmen */
export function sichtbares (b) {
  const c = concealment(b, '', false)
  return { ...b, items: b.items.filter(i => !c.notes.has(i.id) && !c.frames.has(i.id) && !c.hidden.has(i.id)) }
}
// Bilder stehen als „asset:<Prüfsumme>“ im Dokument, die Dateien liegen unter /media
function mitBildern (b, dateien) {
  const adressen = new Map()
  const items = b.items.map(i => {
    if (!/^asset:/.test(i.src || '')) return i
    const url = dateien?.[i.src.slice(6)]?.url; const m = localMedia(url)
    if (!m) return { ...i, src: LEER, crop: undefined }
    const data = `data:${m.type};base64,${m.data.toString('base64')}`
    adressen.set(data, url)
    return { ...i, src: data }
  })
  return { b: { ...b, items, comments: [] }, adressen }
}
/** @returns {{svg: string, breite: number, hoehe: number, name: string}[]} ganzes Whiteboard, danach auf Wunsch jeder Rahmen */
export function zeichne (board, dateien, { ausschnitt = null, rahmen = false, eingebettet = false } = {}) {
  if (!board.items.length) return []
  const { b, adressen } = mitBildern(board, dateien)
  const ctx = messen()
  const teil = (region, nr) => {
    let svg = exportSVG(b, [region], { ctx, lang: 'de' }).replace(/^<\?xml[^>]*>\s*/, '').replace('xml:lang="en-CA"', 'xml:lang="de"').replace(/<desc>[^<]*<\/desc>/, '')
    // Mehrere Bilder auf einer Seite: Kennungen müssen verschieden sein, sonst schneidet das erste Bild die anderen zu
    if (nr) svg = svg.replace(/( id="| aria-labelledby="| clip-path="url\(#|xlink:href="#)/g, `$1s${nr}-`)
    if (!eingebettet) for (const [data, url] of adressen) svg = svg.replaceAll(data, url)
    return { svg, breite: region.rect.w, hoehe: region.rect.h, name: region.name || '' }
  }
  if (ausschnitt) return exportRegions(b, { scope: 'region', region: ausschnitt }).map((r, n) => teil(r, n))
  const alles = exportRegions(b, {})
  const ids = rahmen ? b.items.filter(i => i.type === 'frame').map(i => i.id) : []
  return [...alles, ...(ids.length > 1 ? exportRegions(b, { scope: 'frames', frameIds: ids }) : [])].map(teil)
}
export async function png (board, dateien, ausschnitt = null) {
  const [t] = zeichne(board, dateien, { ausschnitt, eingebettet: true })
  if (!t) return null
  const k = Math.min(2, BREIT / t.breite, HOCH / t.hoehe)
  // Die Schriftdatei nennt sich „DM Sans 9pt“
  return svgPng(t.svg.replaceAll("&apos;DM Sans&apos;", "&apos;DM Sans 9pt&apos;"), Math.max(1, Math.round(t.breite * k)), [...schriften().values()], 'DM Sans 9pt')
}
