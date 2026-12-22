// Folienrahmen wie eine PowerPoint-Masterfolie (theme.master). Bisher: FWU-Master (Statusbericht).
// Maße aus der Vorlage (13,33″ × 7,5″): 1″ = 7,5cqw, 1 pt = 0,104cqw. Die Positionen stehen in app.css (.m-fwu).
// Inhalte bleiben in denselben Feldern (data-field), damit Bearbeiten, Export und MCP unverändert funktionieren.

import { FWU_ART } from '../../shared/masterart.js'
import { themeDate } from '../../shared/theme.js'
import { heute } from '../../shared/datum.js'

const two = n => String(n).padStart(2, '0')

// Kapitel je Folie: Nummer und Titel der letzten Kapitelfolie davor (01, 02, …)
export function chapters (list) {
  let n = 0; let title = ''
  const get = (s, k) => (typeof s?.get === 'function' ? s.get(k) : s?.[k]) // Y.Map oder einfaches Objekt
  return list.map(s => {
    if (get(s, 'layout') === 'section') { n++; title = get(s, 'title') || '' }
    return n ? { nr: two(n), title } : null
  })
}

// inner: der normale Inhalt des Layouts; h: { esc, md, F, safeUrl }
export function fwuSlide (s, th, pos, inner, h) {
  const { esc, md, F, safeUrl } = h
  const big = s.layout === 'title' || s.layout === 'section' || s.layout === 'end'
  // eigene Logos (hochgeladen) vor den Logos der Vorlage; Farbflächen bekommen die helle Fassung
  const src = big ? (safeUrl(th.logoInv) || safeUrl(th.logo) || FWU_ART.logoInv) : (safeUrl(th.logo) || FWU_ART.logo)
  const logo = `<img class="fm-logo" src="${esc(src)}" alt="">`
  const logo2 = th.showLogo2 === false ? '' : `<img class="fm-logo2" src="${esc(safeUrl(th.logo2) || FWU_ART.logo2)}" alt="">`
  const T = F('title'); const B = F('body')
  const ch = pos.chapter
  const date = themeDate(th, heute())
  switch (s.layout) {
    case 'title':
      return {
        inner: `<div class="fm-over" ${B}>${md(s.body)}</div><h1 ${T}>${esc(s.title)}</h1>`,
        frame: `<i class="fm-v"></i><i class="fm-h"></i>${th.claim ? `<div class="fm-claim">${esc(th.claim)}</div>` : ''}${logo}${logo2}${date ? `<div class="fm-date">${esc(date)}</div>` : ''}`
      }
    case 'section':
      return {
        inner: `<h1 ${T}>${esc(s.title)}</h1><div class="fm-desc" ${B}>${md(s.body)}</div>`,
        frame: `<i class="fm-v"></i><i class="fm-h"></i>${ch ? `<div class="fm-bignr">${ch.nr}</div>` : ''}${logo}`
      }
    case 'end':
      return {
        inner: `<h1 ${T}>${esc(s.title)}</h1><div class="fm-desc" ${B}>${md(s.body)}</div><div class="fm-addr" ${F('body2')}>${md(s.body2)}</div>`,
        frame: `<i class="fm-v"></i><i class="fm-h"></i>${logo}`
      }
    default:
      return {
        inner,
        frame: `<i class="fm-v"></i><i class="fm-h"></i><i class="fm-n"></i>${ch ? `<div class="fm-ch"><b>${ch.nr}</b><span>${esc(ch.title)}</span></div>` : ''}${logo}${th.footer ? `<div class="fm-foot">${esc(th.footer)}</div>` : ''}${pos.nr ? `<div class="fm-nr">${pos.nr}</div>` : ''}`
      }
  }
}
