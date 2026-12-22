// Folienrahmen wie eine PowerPoint-Masterfolie (theme.master). Bisher: FWU-Master (Statusbericht).
// Maße aus der Vorlage (13,33″ × 7,5″): 1″ = 7,5cqw, 1 pt = 0,104cqw. Die Positionen stehen in app.css (.m-fwu).
// Inhalte bleiben in denselben Feldern (data-field), damit Bearbeiten, Export und MCP unverändert funktionieren.

import { FWU_ART } from '../../shared/masterart.js'
import { themeDate } from '../../shared/theme.js'
import { heute } from '../../shared/datum.js'

const two = n => String(n).padStart(2, '0')
const get = (s, k) => (typeof s?.get === 'function' ? s.get(k) : s?.[k]) // Y.Map oder einfaches Objekt

// Kapitelfolien (mit und ohne Bild) und Folien auf einer Farbfläche
export const CHAPTER_LAYOUTS = new Set(['section', 'sectionimg', 'sectionnude'])
export const BIG_LAYOUTS = new Set(['title', 'titlenude', 'section', 'sectionimg', 'sectionnude', 'end'])
// Layouts, die nur der FWU-Master anbietet (andere Designs zeigen sie einfach, bieten sie aber nicht an)
export const FWU_LAYOUTS = new Set(['titlenude', 'sectionimg', 'sectionnude', 'toc', 'sources', 'statement', 'gallery', 'imagetext', 'imagebox'])

// Kapitel je Folie: Nummer und Titel der letzten Kapitelfolie davor (01, 02, …)
export function chapters (list) {
  let n = 0; let title = ''
  return list.map(s => {
    if (CHAPTER_LAYOUTS.has(get(s, 'layout'))) { n++; title = get(s, 'title') || '' }
    return n ? { nr: two(n), title } : null
  })
}

// Inhaltsverzeichnis: alle Kapitelfolien mit Nummer, Titel, Beschreibung und Foliennummer
export function tocEntries (list) {
  const out = []; let n = 0
  list.forEach((s, i) => {
    if (!CHAPTER_LAYOUTS.has(get(s, 'layout'))) return
    n++
    out.push({ nr: two(n), title: get(s, 'title') || '', desc: get(s, 'body') || '', slide: i + 1 })
  })
  return out
}

// inner: der normale Inhalt des Layouts; h: { esc, md, F, safeUrl, fig }
export function fwuSlide (s, th, pos, inner, h) {
  const { esc, md, F, safeUrl, fig } = h
  const nude = s.layout === 'titlenude' || s.layout === 'sectionnude'
  const big = BIG_LAYOUTS.has(s.layout)
  // eigene Logos (hochgeladen) vor den Logos der Vorlage; Farbflächen bekommen die helle Fassung, Nude die orange
  const src = big && !nude ? (safeUrl(th.logoInv) || safeUrl(th.logo) || FWU_ART.logoInv) : (safeUrl(th.logo) || FWU_ART.logo)
  const logo = `<img class="fm-logo" src="${esc(src)}" alt="">`
  const logo2 = th.showLogo2 === false ? '' : `<img class="fm-logo2" src="${esc(safeUrl(th.logo2) || (nude ? FWU_ART.logo2Orange : FWU_ART.logo2))}" alt="">`
  const T = F('title'); const B = F('body')
  const ch = pos.chapter
  const lines = '<i class="fm-v"></i><i class="fm-h"></i>'
  const date = themeDate(th, heute())
  switch (s.layout) {
    case 'title': case 'titlenude':
      return {
        inner: `<div class="fm-over" ${B}>${md(s.body)}</div><h1 ${T}>${esc(s.title)}</h1>`,
        frame: `${lines}${th.claim ? `<div class="fm-claim">${esc(th.claim)}</div>` : ''}${logo}${logo2}${date ? `<div class="fm-date">${esc(date)}</div>` : ''}`
      }
    case 'section': case 'sectionimg': case 'sectionnude':
      return {
        inner: `<h1 ${T}>${esc(s.title)}</h1><div class="fm-desc" ${B}>${md(s.body)}</div>${s.layout === 'section' ? '' : fig(s, 'fm-pic')}`,
        frame: `${lines}${ch ? `<div class="fm-bignr">${ch.nr}</div>` : ''}${logo}`
      }
    case 'end':
      return {
        inner: `<h1 ${T}>${esc(s.title)}</h1><div class="fm-desc" ${B}>${md(s.body)}</div><div class="fm-addr" ${F('body2')}>${md(s.body2)}</div>`,
        frame: `${lines}${logo}`
      }
    default:
      // Bildseite mit Textbox: Bild über die ganze Folie, ohne Raster
      return {
        inner,
        frame: `${s.layout === 'imagebox' ? '' : `${lines}<i class="fm-n"></i>`}${ch ? `<div class="fm-ch"><b>${ch.nr}</b><span>${esc(ch.title)}</span></div>` : ''}${logo}${th.footer && s.layout !== 'imagebox' ? `<div class="fm-foot">${esc(th.footer)}</div>` : ''}${pos.nr ? `<div class="fm-nr">${pos.nr}</div>` : ''}`
      }
  }
}
