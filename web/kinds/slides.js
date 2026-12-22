// Folien: Y.Array 'slides' mit Y.Map je Folie {id, layout, title, body, body2, image, notes, chart, source, hidden, fmt, els}.
// Bedienung wie in PowerPoint: Leiste über der Folie (neue Folie, Einfügen, Text formatieren), Text direkt auf der
// Folie bearbeiten (WYSIWYG, gespeichert als Markdown), freie Elemente (Textfelder, Bilder, Formen, Linien, Pfeile)
// zum Verschieben und Skalieren mit Hilfslinien, Folienleiste mit „+“, Mehrfachauswahl, Kopieren/Einfügen,
// Ausblenden und Kontextmenü, Notizen unter der Folie.
import { icon } from '../../shared/icons.js'
import { praesentierKnopf, klasseChip, klasseInhalt } from '../kopf.js'
import * as Y from 'yjs'
import { marked } from 'marked'
import { clean } from '../purify.js'
import { esc, api } from '../core.js'
import { parseTable, parseItems, parseTiles, slideChartSvg, EXAMPLES, CHART_TYPES, MAX_ROWS, MAX_COLS } from '../../shared/slidedata.js'
import { outlineToSlides } from '../../shared/outline.js'
import { toggleInline, toggleLines, insertLink } from './mdformat.js'
import { normalizeTheme, applyPreset, themeStyle, contrastWarnings, PRESETS, FONTS, LOGO_POS, COLOR_FIELDS, TRANSITIONS, MASTERS, DATE_MODES, markeTon } from '../../shared/theme.js'
import { normalizeEls, normalizeFmt, fmtStyle, elHtml, newEl, elBox, snap, EL_LABEL, SW, SH, hexOr, MAX_ELS } from '../../shared/slideels.js'
import { makeRich, caretEnd, RICH, richState, tableToMd } from './richtext.js'
import { fwuSlide, chapters, tocEntries, FWU_LAYOUTS } from './slidemaster.js'
import { FUSS_NEBEN_MARKE, markeHtml, platzFolien } from '../../shared/klassifizierung.js'
import { mitDatum, heute } from '../../shared/datum.js'
export { chapters, tocEntries }

export const LAYOUTS = [
  ['title', 'Titelfolie'], ['section', 'Kapitel'], ['text', 'Titel + Text'], ['two', 'Zwei Spalten'],
  ['quote', 'Zitat'], ['number', 'Große Zahl'], ['image', 'Bild'],
  ['table', 'Tabelle'], ['chart', 'Diagramm'], ['cards', 'Karten'], ['timeline', 'Zeitstrahl'], ['end', 'Abschluss'], ['blank', 'Leer'],
  // nur beim FWU-Master angeboten (Layouts aus template.pptx)
  ['titlenude', 'Titelfolie hell'], ['sectionimg', 'Kapitel mit Bild'], ['sectionnude', 'Kapitel mit Bild hell'], ['toc', 'Inhaltsverzeichnis'],
  ['sources', 'Text mit Quellen'], ['statement', 'Plakativer Text'], ['gallery', 'Text und Galerie'], ['imagetext', 'Bild und Text'], ['imagebox', 'Bild mit Textbox']
]
// Layouts, die das Design anbietet (FWU-Layouts nur beim FWU-Master)
export const layoutsFor = th => LAYOUTS.filter(([v]) => th?.master === 'fwu' || !FWU_LAYOUTS.has(v))
// Layouts mit einem Bild (Feld image)
const IMG_LAYOUTS = new Set(['image', 'sectionimg', 'sectionnude', 'imagetext', 'imagebox'])
const LNAME = Object.fromEntries(LAYOUTS)
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
const KM = MAC ? '⌘' : 'Strg+'
const SHK = MAC ? '⇧' : 'Umschalt+'
// Markdown-Befehle für die Daten-Felder (Karten, Zeitstrahl, Diagrammdaten), die als Text bearbeitet werden
const SLIDE_FMT = {
  bold: (t, a, b) => toggleInline(t, a, b, 'bold'),
  italic: (t, a, b) => toggleInline(t, a, b, 'italic'),
  strike: (t, a, b) => toggleInline(t, a, b, 'strike'),
  link: insertLink,
  bullet: (t, a, b) => toggleLines(t, a, b, 'bullet'),
  number: (t, a, b) => toggleLines(t, a, b, 'number')
}
const md = s => clean(marked.parse(String(s || '')))
const mdi = s => clean(marked.parseInline(String(s || '')))
// https-Bilder; dazu eigene Medien beim lokalen Testen (http://localhost/media/…)
const safeUrl = u => (/^https:\/\/|^http:\/\/localhost(:\d+)?\/media\//.test(u || '') ? u : '')

const DATA_LAYOUTS = new Set(['table', 'chart', 'cards', 'timeline', 'gallery'])
const MD_LAYOUTS = new Set(['chart', 'cards', 'timeline', 'gallery']) // werden als Text (Markdown) auf der Folie bearbeitet
const BODY_LABEL = { table: 'Tabelle (Markdown)', chart: 'Daten', cards: 'Karten', timeline: 'Schritte', gallery: 'Kacheln' }
const BODY_HINT = {
  table: 'Am einfachsten direkt auf der Folie: Zellen anklicken, Tab springt weiter. Hier als Markdown.',
  chart: 'Je Zeile „Bezeichnung: Zahl“. Mehrere Reihen als Tabelle: erste Spalte Bezeichnungen, jede weitere Spalte eine Reihe.',
  cards: 'Je Listenpunkt eine Karte: „- **Titel** Text“. Bis zu 8 Karten.',
  timeline: 'Je Listenpunkt ein Schritt: „- 2025: Text“. Bis zu 7 Schritte.',
  gallery: 'Je Listenpunkt eine Kachel: Text oder ein Bild „- ![Beschreibung](https://…)“. Bis zu 6 Kacheln. „Bild als Kachel“ lädt ein Bild hoch.'
}
// Platzhalter wie in PowerPoint
const EMPTY = { title: 'Klicken, um Titel hinzuzufügen', body: 'Klicken, um Text hinzuzufügen', body2: 'Klicken, um Text hinzuzufügen' }
// Beispielinhalt für die Layout-Vorschau
const SAMPLE = { title: { body: 'Untertitel' }, text: { body: '- Punkt\n- Punkt\n- Punkt' }, two: { body: '- Links', body2: '- Rechts' }, quote: { title: 'Quelle', body: 'Zitat' }, number: { title: '87 %', body: 'Erklärung' }, image: { body: '' }, titlenude: { body: 'Untertitel' }, sources: { body: '- Punkt\n- Punkt', body2: '1. Quelle\n2. Quelle' }, statement: { body: 'Eine Kernaussage in wenigen Sätzen.' }, imagetext: { body: '- Punkt\n- Punkt' }, imagebox: { body: 'Text zum Bild' }, sectionimg: { body: 'Beschreibung' }, sectionnude: { body: 'Beschreibung' } }

// Textfarbe je Layout (für freie Elemente): Farbflächen in ihrer Farbe, Nude-Folien in Akzent/Text
const layoutFg = (l, th) => l === 'title' || l === 'end' ? th.titleFg : l === 'titlenude' ? th.accent : l === 'section' || l === 'sectionimg' ? th.sectionFg : th.fg

// theme: Design des Foliensatzes (wie ein Master); pos: { nr, total, chapter, toc } für Foliennummern, Kapitel und Inhaltsverzeichnis
export function renderSlide (s, theme = {}, pos = {}) {
  const th = normalizeTheme(theme)
  th.footer = mitDatum(th.footer)
  // data-field: welches Feld ein Bereich zeigt (für das Bearbeiten direkt auf der Folie); fmt: Größe/Farbe/Ausrichtung
  const F = f => { const st = fmtStyle(s.fmt, f); return `data-field="${f}"${st ? ` style="${esc(st)}"` : ''}` }
  const T = F('title'); const B = F('body')
  const t = `<h2 ${T}>${esc(s.title)}</h2>`
  // Bildfläche (Layouts mit Feld image)
  const fig = (x, cls = '') => `<figure class="pic ${cls}">${safeUrl(x.image) ? `<img src="${esc(safeUrl(x.image))}" alt="">` : '<div class="noimg">Bild fehlt (rechts hochladen)</div>'}</figure>`
  let inner
  switch (s.layout) {
    case 'title': case 'titlenude': case 'end': inner = `<h1 ${T}>${esc(s.title)}</h1><div class="sub" ${B}>${md(s.body)}</div>`; break
    case 'section': inner = `<div class="kicker">Kapitel</div><h1 ${T}>${esc(s.title)}</h1>`; break
    case 'sectionimg': case 'sectionnude': inner = `<div class="kicker">Kapitel</div><h1 ${T}>${esc(s.title)}</h1><div class="sub" ${B}>${md(s.body)}</div>${fig(s)}`; break
    case 'toc': {
      const list = pos.toc || []
      inner = `${t}<ol class="toc">${list.map(e => `<li><b>${e.nr}</b><span>${esc(e.title)}</span><i>${e.slide}</i></li>`).join('') || '<li class="hint">Füllt sich von selbst aus den Kapitelfolien.</li>'}</ol>`
      break
    }
    case 'sources': inner = `${t}<div class="srcwrap"><div class="body" ${B}>${md(s.body)}</div><div class="srcs" ${F('body2')}>${md(s.body2)}</div></div>`; break
    case 'statement': inner = `${t}<div class="body stmt" ${B}>${md(s.body)}</div>`; break
    case 'gallery': {
      const tiles = parseTiles(s.body)
      inner = `${t}<div class="gal n${tiles.length}" ${B}>${tiles.map(x => `<div class="gtile${x.img && safeUrl(x.img) ? ' has-img' : ''}">${x.img && safeUrl(x.img) ? `<img src="${esc(safeUrl(x.img))}" alt="${esc(x.alt)}">` : ''}${x.text ? `<span>${mdi(x.text)}</span>` : ''}</div>`).join('') || '<p class="hint">Je Listenpunkt eine Kachel mit Text oder Bild (rechts „Bild als Kachel“).</p>'}</div>`
      break
    }
    case 'imagetext': inner = `<div class="imgtext">${fig(s)}<div class="itx"><h2 ${T}>${esc(s.title)}</h2><div class="body" ${B}>${md(s.body)}</div></div></div>`; break
    case 'imagebox': inner = `${fig(s, 'bleed')}<div class="ibox"><h2 ${T}>${esc(s.title)}</h2><div class="body" ${B}>${md(s.body)}</div></div>`; break
    case 'two': inner = `${t}<div class="cols2"><div ${B}>${md(s.body)}</div><div ${F('body2')}>${md(s.body2)}</div></div>`; break
    case 'quote': inner = `<blockquote ${B}>${md(s.body)}</blockquote><div class="src" ${T}>${esc(s.title)}</div>`; break
    case 'number': inner = `<div class="big${String(s.title || '').length > 8 ? ' long' : ''}" ${T}>${esc(s.title)}</div><div class="sub" ${B}>${md(s.body)}</div>`; break
    case 'image': inner = `<h2 ${T}>${esc(s.title)}</h2><figure>${safeUrl(s.image) ? `<img src="${esc(safeUrl(s.image))}" alt="">` : '<div class="noimg">Bild fehlt (rechts hochladen)</div>'}<figcaption ${B}>${md(s.body)}</figcaption></figure>`; break
    case 'table': {
      const rows = parseTable(s.body)
      inner = `${t}<div class="data-table" ${B}>${rows ? `<table><thead><tr>${rows[0].map(c => `<th>${mdi(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${mdi(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="hint">Tabelle in Markdown: | Kopf | Kopf |, darunter | --- | --- |</p>'}</div>`
      break
    }
    case 'chart': inner = `${t}<div class="chart-wrap" ${B}>${slideChartSvg(s.body, s.chart, { ...th, fontCss: FONTS[th.font].css })}</div>`; break
    case 'cards': {
      const items = parseItems(s.body, 'cards')
      inner = `${t}<div class="cards n${Math.min(items.length, 8)}" ${B}>${items.map(it => `<div class="scard"><b>${mdi(it.title)}</b>${it.text ? `<span>${mdi(it.text)}</span>` : ''}</div>`).join('') || '<p class="hint">Je Listenpunkt eine Karte: - **Titel** Text</p>'}</div>`
      break
    }
    case 'timeline': {
      const items = parseItems(s.body, 'timeline')
      inner = `${t}<ol class="timeline n${items.length}" ${B}>${items.map(it => `<li><b>${mdi(it.title)}</b><span>${mdi(it.text)}</span></li>`).join('') || '<li class="hint">Je Listenpunkt ein Schritt: - 2025: Text</li>'}</ol>`
      break
    }
    case 'blank': inner = ''; break
    default: inner = `${t}<div class="body" ${B}>${md(s.body)}</div>`
  }
  const fg = layoutFg(s.layout, th)
  const els = normalizeEls(s.els)
  const platz = platzFolien(th, s.layout)
  const marke = markeHtml(th.klasse, platz, markeTon(th, s.layout, els))
  const layer = els.length ? `<div class="els">${els.map(e => elHtml(e, { md, esc, accent: th.accent, fg })).join('')}</div>` : ''
  // Master-Rahmen (z. B. FWU): eigenes Raster, Logo-Plätze, Kapitelblock, Fußzeile und Nummer statt der allgemeinen
  if (th.master === 'fwu') {
    const m = fwuSlide(s, th, pos, inner, { esc, md, F, safeUrl, fig })
    return `<div class="slide m-fwu l-${esc(s.layout || 'text')}" style="${esc(themeStyle(th))}"><div class="fm" aria-hidden="true">${m.frame}</div><div class="slide-in">${m.inner}</div>${layer}${marke}</div>`
  }
  const logo = th.logo && safeUrl(th.logo) ? `<img class="slide-logo pos-${th.logoPos}" src="${esc(safeUrl(th.logo))}" alt="">` : ''
  const foot = th.footer || (th.numbers && pos.nr) ? `<div class="slide-foot${th.klasse ? ' neben' : ''}"${th.klasse ? ` style="--fl:${(platz.x + FUSS_NEBEN_MARKE) / 12.8}cqw"` : ''}><span>${esc(th.footer)}</span>${th.numbers && pos.nr ? `<span class="slide-nr">${pos.nr}${pos.total ? ` / ${pos.total}` : ''}</span>` : ''}</div>` : ''
  return `<div class="slide l-${esc(s.layout || 'text')}" style="${esc(themeStyle(th))}"><div class="slide-in">${inner}</div>${layer}${logo}${foot}${marke}</div>`
}

// Kleine Symbole (SVG, currentColor) für die Leiste
const ico = d => `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const I = {
  text: ico('<path d="M4 5V3.5h12V5M10 3.5v13M7.5 16.5h5"/>'),
  image: ico('<rect x="2.5" y="3.5" width="15" height="13" rx="2"/><circle cx="7" cy="8" r="1.5"/><path d="m3 15 4.5-4.5 3 3 2-2 4.5 4.5"/>'),
  shape: ico('<rect x="2.5" y="8" width="8" height="8.5" rx="1"/><circle cx="13" cy="7" r="4.5"/>'),
  rect: ico('<rect x="3" y="5" width="14" height="10"/>'),
  round: ico('<rect x="3" y="5" width="14" height="10" rx="3"/>'),
  ellipse: ico('<ellipse cx="10" cy="10" rx="7" ry="5.5"/>'),
  line: ico('<path d="M3.5 16.5 16.5 3.5"/>'),
  arrow: ico('<path d="M3.5 16.5 16.5 3.5M9.5 3.5h7v7"/>'),
  left: ico('<path d="M3 5h14M3 8.5h9M3 12h14M3 15.5h9"/>'),
  center: ico('<path d="M3 5h14M5.5 8.5h9M3 12h14M5.5 15.5h9"/>'),
  right: ico('<path d="M3 5h14M8 8.5h9M3 12h14M8 15.5h9"/>'),
  bullet: ico('<circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="14" r="1" fill="currentColor"/><path d="M8 6h9M8 14h9"/>'),
  number: ico('<path d="M3 4.5h1.5V9M3 9h3M3 12.5h2.5l-2.5 3h3M8.5 6.5h8.5M8.5 14h8.5"/>'),
  outdent: ico('<path d="M8 5h9M8 10h9M8 15h9M6 7.5 3 10l3 2.5"/>'),
  indent: ico('<path d="M8 5h9M8 10h9M8 15h9M3 7.5 6 10l-3 2.5"/>'),
  link: ico('<path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-1 1M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l1-1"/>'),
  undo: ico('<path d="M7 4 3.5 7.5 7 11"/><path d="M4 7.5h7.5a4.5 4.5 0 0 1 0 9H8"/>'),
  redo: ico('<path d="m13 4 3.5 3.5L13 11"/><path d="M16 7.5H8.5a4.5 4.5 0 0 0 0 9H12"/>'),
  plus: ico('<path d="M10 4v12M4 10h12"/>')
}
const rb = (attrs, label, inner, key = '') => `<button type="button" class="rb" ${attrs} title="${label}${key ? ` (${key})` : ''}" aria-label="${label}">${inner}</button>`

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const slides = conn.ydoc.getArray('slides')
  const themeMap = conn.ydoc.getMap('theme')
  let theme = normalizeTheme(themeMap.toJSON())
  let tab = 'slide' // Seitenbereich: Folie oder Design
  work.classList.add('slides-work')
  const layoutBtns = attr => LAYOUTS.map(([v, l]) => `<button type="button" class="lay" ${attr}="${v}" title="${l}"${FWU_LAYOUTS.has(v) ? ` data-fwu${theme.master === 'fwu' ? '' : ' hidden'}` : ''}><span class="lay-mini" data-mini="${v}" aria-hidden="true"></span><span class="lay-l">${l}</span></button>`).join('')
  // Web-Ansicht (design/redesign-v2, 115): Ausrichtung und Liste sind je ein Menü, sonst stehen die Knöpfe nebeneinander
  const gruppe = (id, label, ic, knoepfe) => ctx.zeile ? `<details class="dropdown" id="${id}"><summary class="rb" title="${label}" aria-label="${label}">${ic}${icon('chev', 14)}</summary><div class="dropdown-menu quer">${knoepfe}</div></details>` : knoepfe
  work.innerHTML = `<nav class="rail" id="rail" aria-label="Folien" aria-describedby="rail-help"></nav>
    <p id="rail-help" class="sr-only">Pfeiltasten wählen, Umschalt oder ${KM} für Mehrfachauswahl, ${KM}D dupliziert, Entf löscht, ${MAC ? '⌥' : 'Alt+'}Pfeil verschiebt, ${KM}C und ${KM}V kopieren und einfügen. Rechtsklick öffnet das Menü.</p>
    <div class="stage-col">
      <div class="ribbon" role="toolbar" aria-label="Folien bearbeiten">
        <div class="rg">${rb('data-act="undo"', 'Rückgängig', I.undo, `${KM}Z`)}${rb('data-act="redo"', 'Wiederholen', I.redo, `${KM}${SHK}Z`)}</div>
        <span class="rsep"></span>
        <div class="rg"><button type="button" class="btn small primary" id="addslide" title="Neue Folie (${KM}${SHK}M)">${I.plus} Neue Folie</button><details class="dropdown" id="newmenu"><summary class="btn small" title="Layout wählen oder aus einer Gliederung" aria-label="Weitere Arten, Folien anzulegen">${ctx.zeile ? icon('chev', 14) : '▾'}</summary><div class="dropdown-menu layout-menu"><div class="lgrid">${layoutBtns('data-new')}</div><hr><button type="button" class="btn ghost small" id="outline" title="Stichpunkte oder Gliederung einfügen, daraus werden Folien">Aus Gliederung …</button></div></details></div>
        <span class="rsep"></span>
        <div class="rg" role="group" aria-label="Einfügen">
          ${rb('data-ins="text"', 'Textfeld einfügen', `${I.text}<span>Textfeld</span>`)}
          ${rb('data-ins="image"', 'Bild einfügen', `${I.image}<span>Bild</span>`)}
          <details class="dropdown" id="shapemenu"><summary class="rb" title="Form einfügen" aria-label="Form einfügen">${I.shape}<span>Form</span>${ctx.zeile ? icon('chev', 14) : ''}</summary><div class="dropdown-menu shapes">${['rect', 'round', 'ellipse', 'line', 'arrow'].map(k => `<button type="button" class="btn ghost small" data-ins="${k}">${I[k]} ${EL_LABEL[k]}</button>`).join('')}</div></details>
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" id="elimg" hidden>
        </div>
        <span class="rsep"></span>
        <div class="rg" role="group" aria-label="Text" id="textgruppe">
          ${rb('data-box="smaller"', 'A− Schrift verkleinern', '<span class="aa">A<small>−</small></span>', `${KM}${SHK}<`)}${ctx.zeile ? '<output id="slpt" class="slpt" aria-label="Schriftgröße in Punkt"></output>' : ''}${rb('data-box="bigger"', 'A+ Schrift vergrößern', '<span class="aa">A<small>+</small></span>', `${KM}${SHK}>`)}
          ${rb('data-rich="bold"', 'Fett', '<b>F</b>', `${KM}B`)}${rb('data-rich="italic"', 'Kursiv', '<i>K</i>', `${KM}I`)}${rb('data-rich="underline"', 'Unterstrichen', '<u>U</u>', `${KM}U`)}${rb('data-rich="strike"', 'Durchgestrichen', '<s>S</s>', `${KM}${SHK}X`)}
          <details class="dropdown" id="colormenu"><summary class="rb" title="Textfarbe" aria-label="Textfarbe"><span class="tcol">A<i id="tcolbar"></i></span></summary><div class="dropdown-menu colors-menu" id="colors"></div></details>
          ${gruppe('alignmenu', 'Ausrichtung', I.left, rb('data-box="align-left"', 'Linksbündig', I.left) + rb('data-box="align-center"', 'Zentriert', I.center) + rb('data-box="align-right"', 'Rechtsbündig', I.right))}
          ${gruppe('listmenu', 'Liste und Einzug', I.bullet, rb('data-rich="bullet"', 'Aufzählung', I.bullet) + rb('data-rich="number"', 'Nummerierung', I.number) + rb('data-rich="outdent"', 'Einzug verkleinern', I.outdent, `${SHK}Tab`) + rb('data-rich="indent"', 'Einzug vergrößern', I.indent, 'Tab'))}${rb('data-rich="link"', 'Link', I.link, `${KM}K`)}
        </div>
      </div>
      <div class="folienzeile"><p class="foliennr muted small" id="foliennr"></p></div><div class="stage-wrap" id="stagewrap"><div class="stage" id="stage"></div></div>
      <div class="notes-pane"><textarea id="slnotes" rows="3" aria-label="Sprechernotizen" placeholder="${ctx.zeile ? 'Notizen, nur für Vortragende' : 'Klicken, um Notizen hinzuzufügen'}"></textarea></div>
    </div>
    <div class="inspector" id="insp"></div>
    <div class="sl-toast" id="sltoast" role="status" aria-live="polite" hidden></div>`
  const rail = work.querySelector('#rail')
  const stage = work.querySelector('#stage')
  const stageWrap = work.querySelector('#stagewrap')
  const insp = work.querySelector('#insp')
  const ribbon = work.querySelector('.ribbon')
  const T = s => (ctx.zeile ? ctx.app : ctx.tools).querySelector(s)
  const notes = work.querySelector('#slnotes')
  const toastEl = work.querySelector('#sltoast')
  const elImg = work.querySelector('#elimg')
  const pdfFertig = !!cfg.menu?.downloads?.some(([f]) => f === 'pdf') // fertiges PDF vom Server, sonst Druckdialog
  const inspOffen = an => { work.classList.toggle('insp-zu', !an); T('#inspbtn')?.setAttribute('aria-pressed', String(an)) }

  if (ctx.zeile) {
    ctx.zeile.classList.add('unten', 'menues')
    ctx.tools.replaceChildren(ribbon)
    for (const b of ribbon.querySelectorAll('#addslide, #newmenu > summary')) b.classList.replace('primary', 'ghost') || b.classList.add('ghost')
    ctx.tools.insertAdjacentHTML('beforeend', `<button type="button" class="ibtn" id="inspbtn" title="Folie und Design" aria-label="Folie und Design" aria-pressed="true">${icon('layout')}</button>`)
    ctx.haupt.innerHTML = praesentierKnopf({ start: 'present', anfang: 'fromstart', referent: cfg.embed ? '' : 'presenter' })
    ctx.haupt.querySelector('[data-start]').onclick = () => ctx.haupt.querySelector('#present').click()
    ctx.menue(`${pdfFertig || (cfg.embed && cfg.exportPptx) ? '' : `<button type="button" id="pdf">${icon('download', 18)}<span>Herunterladen: PDF (Drucken)</span></button>`}`)
    // Rechts steht immer nur eine Leiste: Folie/Design oder Kommentare. Schmal liegt sie als Blatt unten.
    const schmal = matchMedia('(max-width: 759px)')
    inspOffen(!schmal.matches)
    schmal.addEventListener('change', () => inspOffen(!schmal.matches))
    T('#inspbtn').onclick = () => { const an = work.classList.contains('insp-zu') || !ctx.side.hidden; if (!ctx.side.hidden) ctx.schliesse(); inspOffen(an) }
  } else {
    const base = cfg.embed ? (cfg.base || '') : ''
    ctx.tools.innerHTML =
      // Einbettung (z. B. Buzz-Plugin): Download über cfg.exportPptx (eigener Netzweg); kein Druckfenster, Plugins dürfen keine Fenster öffnen
      `<details class="dropdown"><summary class="btn small" title="Herunterladen">↓</summary><div class="dropdown-menu">${cfg.exportPptx ? '<button class="btn ghost small" id="pptx">PowerPoint (.pptx)</button>' : `<a class="btn ghost small" href="${base}/d/${encodeURIComponent(cfg.docId || '')}/export.pptx" target="_blank" rel="noopener">PowerPoint (.pptx)</a>`}${pdfFertig ? `<a class="btn ghost small" href="${base}/d/${encodeURIComponent(cfg.docId || '')}/export.pdf" target="_blank" rel="noopener">PDF</a>` : cfg.embed && cfg.exportPptx ? '' : '<button class="btn ghost small" id="pdf">PDF (Drucken)</button>'}</div></details>` +
      `<button class="btn small primary" id="present" title="Präsentieren ab dieser Folie (F5)">Präsentieren</button>` +
      `${cfg.embed ? '' : '<details class="dropdown"><summary class="btn small primary" title="Weitere Arten zu präsentieren" aria-label="Weitere Arten zu präsentieren">▾</summary><div class="dropdown-menu"><button class="btn ghost small" id="fromstart">Von Anfang an</button><button class="btn ghost small" id="presenter" title="Zweites Fenster mit Notizen, nächster Folie und Zeit">Mit Referentenansicht</button></div></details>'}`
  }

  const klasse = klasseChip(ctx, { hole: () => themeMap.get('klasse'), setze: v => { step(); themeMap.set('klasse', v); step() } })

  let current = null // aktive Folie
  let picked = [] // Mehrfachauswahl in der Leiste (enthält current)
  let anchor = null
  let selEl = null // ausgewähltes Element auf der Folie
  let target = null // Ziel für Größe/Farbe/Ausrichtung: { kind: 'field', f } oder { kind: 'el', id }
  let editing = null // laufende Bearbeitung { el, kind: 'title'|'rich'|'md'|'table'|'el', f?, id?, api? }
  let drag = null // laufendes Ziehen/Skalieren eines Elements
  let peers = []
  // Rückgängig/Wiederholen: nur eigene Änderungen (nicht die anderer Personen oder Agenten).
  const undo = new Y.UndoManager([slides, themeMap], { captureTimeout: 600 })
  const step = () => undo.stopCapturing()
  const list = () => slides.toArray()
  const find = id => list().find(m => m.get('id') === id)
  const cur = () => current && find(current)
  const idx = id => list().findIndex(m => m.get('id') === id)
  const newId = () => Math.random().toString(16).slice(2, 18)
  const toMap = obj => { const m = new Y.Map(); for (const [k, v] of Object.entries(obj)) if (v !== undefined) m.set(k, v); return m }
  const rs = (s, i) => { const l = list(); return renderSlide(s, theme, { nr: i + 1, total: l.length, chapter: chapters(l)[i], toc: s.layout === 'toc' ? tocEntries(l) : null }) }
  const getEls = m => normalizeEls(m?.get('els'))
  const fgOf = m => layoutFg(m?.get('layout'), theme)
  const elOpts = m => ({ md, esc, accent: theme.accent, fg: fgOf(m) })
  const cssId = id => (window.CSS?.escape ? CSS.escape(id) : String(id).replace(/["\\]/g, ''))
  let toastT = null
  function toast (text, action) {
    toastEl.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button" class="btn small ghost" data-toast="1">${esc(action.label)}</button>` : ''}`
    toastEl.hidden = false
    toastEl.querySelector('[data-toast]')?.addEventListener('click', () => { action.run(); toastEl.hidden = true })
    clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true }, 6000)
  }

  // ---------- Folienleiste ----------
  const slotHtml = new WeakMap()
  function renderRail () {
    const nr = work.querySelector('#foliennr'); if (nr) nr.textContent = list().length ? `Folie ${idx(current) + 1} von ${list().length}` : ''
    const byFocus = new Map(peers.filter(p => p.focus?.slide).map(p => [p.focus.slide, p]))
    const open = ctx.openComments?.() || new Map()
    const all = list()
    const pk = new Set(picked)
    // Nur geänderte Folien neu zeichnen: ein Neubau der ganzen Leiste bei jeder Änderung
    // (Tastendruck, Klick, Änderungen anderer) ließ den Hover-Zustand springen und Bilder neu laden
    const want = all.map((m, i) => {
      const s = m.toJSON(); const p = byFocus.get(s.id); const c = open.get(`slide:${s.id}`)
      // Name für Screenreader: „Folie 2: Titel“ (Vorschau selbst ist verborgen, sonst würde der ganze Folientext vorgelesen)
      return [s.id, `<button class="thumb${s.id === current ? ' on' : ''}${pk.has(s.id) && pk.size > 1 ? ' picked' : ''}${p ? ' peer' : ''}${s.hidden ? ' hid' : ''}" data-id="${esc(s.id)}" draggable="true"${s.id === current ? ' aria-current="true"' : ''}${p ? ` style="--c:${esc(p.color)}" data-who="${esc(p.name)}"` : ''}>
        <span class="nr" aria-hidden="true">${i + 1}${s.hidden ? '<span class="hidmark" title="Ausgeblendet">⊘</span>' : ''}</span><span class="sr-only">Folie ${i + 1}${s.title ? `: ${esc(String(s.title).slice(0, 80))}` : ''}${s.hidden ? ' (ausgeblendet)' : ''}</span>${c ? `<span class="cbadge" title="${c} offene Kommentare">💬 ${c}</span>` : ''}<div class="mini" aria-hidden="true">${rs(s, i)}</div></button><button type="button" class="rail-ins" data-at="${i + 1}" tabindex="-1" title="Neue Folie hier einfügen" aria-label="Neue Folie nach Folie ${i + 1}">+</button>`]
    })
    const old = new Map([...rail.querySelectorAll(':scope > .tslot')].map(el => [el.dataset.sid, el]))
    let add = rail.querySelector(':scope > .rail-add')
    if (!add) { rail.insertAdjacentHTML('beforeend', `<button type="button" class="rail-add">${I.plus}<span>Neue Folie</span></button>`); add = rail.querySelector(':scope > .rail-add') }
    add.dataset.at = String(all.length); add.title = `Neue Folie am Ende (${KM}${SHK}M)`
    let ref = rail.firstElementChild
    for (const [id, html] of want) {
      let el = old.get(id)
      if (el) old.delete(id)
      else { el = document.createElement('div'); el.className = 'tslot'; el.dataset.sid = id }
      if (slotHtml.get(el) !== html) { el.innerHTML = html; slotHtml.set(el, html) }
      if (el !== ref) rail.insertBefore(el, ref); else ref = ref.nextElementSibling
    }
    for (const el of old.values()) el.remove()
  }
  function pick (id, mode) {
    const ids = list().map(m => m.get('id'))
    if (mode === 'toggle') {
      const s = new Set(picked.length ? picked : [current]); if (s.has(id) && s.size > 1) s.delete(id); else s.add(id)
      picked = ids.filter(x => s.has(x)); anchor = id
      select(s.has(id) ? id : picked[0], true)
      return
    }
    if (mode === 'range' && anchor) {
      const a = ids.indexOf(anchor); const b = ids.indexOf(id)
      if (a >= 0 && b >= 0) { picked = ids.slice(Math.min(a, b), Math.max(a, b) + 1); select(id, true); return }
    }
    picked = [id]; anchor = id
    select(id, true)
  }
  const pickedIds = () => { const s = new Set(picked.length ? picked : [current]); return list().map(m => m.get('id')).filter(x => s.has(x)) }
  rail.addEventListener('click', e => {
    const ins = e.target.closest('[data-at]')
    if (ins) { addSlide('text', Number(ins.dataset.at)); return }
    const b = e.target.closest('.thumb'); if (!b) return
    pick(b.dataset.id, e.shiftKey ? 'range' : (e.metaKey || e.ctrlKey) ? 'toggle' : null)
  })
  rail.addEventListener('dblclick', e => { if (e.target.closest('.thumb')) stage.querySelector('[data-field]')?.focus() })
  // Ziehen zum Umsortieren (auch mehrere), Einfügemarke zwischen den Folien
  let dragIds = null
  const clearDrop = () => rail.querySelectorAll('.drop-before, .drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after'))
  rail.addEventListener('dragstart', e => {
    const id = e.target.closest('.thumb')?.dataset.id; if (!id) return
    dragIds = pickedIds().includes(id) ? pickedIds() : [id]
    e.dataTransfer.effectAllowed = 'move'
    try { e.dataTransfer.setData('text/plain', dragIds.join(',')) } catch {}
  })
  const dropAt = e => {
    const t = e.target.closest('.thumb'); if (!t) return null
    const r = t.getBoundingClientRect(); const horiz = getComputedStyle(rail).flexDirection === 'row'
    const after = horiz ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2
    return { t, after, index: idx(t.dataset.id) + (after ? 1 : 0) }
  }
  rail.addEventListener('dragover', e => {
    if (!dragIds) return
    e.preventDefault(); clearDrop()
    const d = dropAt(e); if (d) d.t.classList.add(d.after ? 'drop-after' : 'drop-before')
  })
  rail.addEventListener('dragleave', e => { if (!rail.contains(e.relatedTarget)) clearDrop() })
  rail.addEventListener('drop', e => {
    e.preventDefault(); clearDrop()
    const d = dropAt(e); const ids = dragIds; dragIds = null
    if (!d || !ids) return
    step(); moveMany(ids, d.index); step()
  })
  rail.addEventListener('dragend', () => { dragIds = null; clearDrop() })
  function moveMany (ids, to) {
    const all = list(); const set = new Set(ids)
    const before = all.slice(0, Math.max(0, to)).filter(m => !set.has(m.get('id'))).length
    const moving = all.filter(m => set.has(m.get('id'))).map(m => m.toJSON())
    if (!moving.length) return
    conn.ydoc.transact(() => {
      for (let i = slides.length - 1; i >= 0; i--) if (set.has(slides.get(i).get('id'))) slides.delete(i, 1)
      slides.insert(Math.min(before, slides.length), moving.map(toMap))
    })
  }
  function nudgeSlides (dir) {
    const ids = pickedIds(); const all = list().map(m => m.get('id'))
    const pos = ids.map(id => all.indexOf(id)).sort((a, b) => a - b)
    if (!pos.length) return
    if (dir < 0 && pos[0] === 0) return
    if (dir > 0 && pos[pos.length - 1] === all.length - 1) return
    step(); moveMany(ids, dir < 0 ? pos[0] - 1 : pos[pos.length - 1] + 2); step()
    rail.querySelector('.thumb.on')?.focus()
  }
  function duplicateSlides () {
    const ids = pickedIds(); if (!ids.length) return
    const last = Math.max(...ids.map(idx))
    const copies = ids.map(id => ({ ...find(id).toJSON(), id: newId() }))
    step(); slides.insert(last + 1, copies.map(toMap)); step()
    picked = copies.map(c => c.id); select(copies[0].id, true)
  }
  function deleteSlides () {
    const ids = pickedIds(); if (!ids.length) return
    const first = Math.min(...ids.map(idx))
    step()
    conn.ydoc.transact(() => { for (let i = slides.length - 1; i >= 0; i--) if (ids.includes(slides.get(i).get('id'))) slides.delete(i, 1) })
    step()
    const next = list()[Math.min(first, list().length - 1)]
    picked = []; current = next?.get('id') || null
    if (current) select(current, true); else all()
    toast(ids.length === 1 ? 'Folie gelöscht' : `${ids.length} Folien gelöscht`, { label: 'Rückgängig', run: () => { undo.undo(); renderInspector(true) } })
  }
  function toggleHidden () {
    const ids = pickedIds(); if (!ids.length) return
    const hide = !ids.every(id => find(id)?.get('hidden'))
    step(); conn.ydoc.transact(() => { for (const id of ids) find(id)?.set('hidden', hide) }); step()
    renderInspector(true)
  }
  rail.addEventListener('keydown', e => {
    if (!e.target.closest('.thumb')) return
    const mod = e.metaKey || e.ctrlKey
    const ids = list().map(m => m.get('id')); const i = ids.indexOf(current)
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !mod) {
      e.preventDefault()
      const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1
      if (e.altKey) { nudgeSlides(d); return }
      const n = ids[Math.max(0, Math.min(ids.length - 1, i + d))]
      if (n) { pick(n, e.shiftKey ? 'range' : null); rail.querySelector('.thumb.on')?.focus() }
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSlides(); rail.querySelector('.thumb.on')?.focus(); return }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSlides(); rail.querySelector('.thumb.on')?.focus(); return }
    if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); picked = ids.slice(); renderRail(); rail.querySelector('.thumb.on')?.focus(); return }
    if (e.key === 'Enter') { e.preventDefault(); stage.querySelector('[data-field]')?.focus() }
  })

  // ---------- Kontextmenü (Leiste und Folie) ----------
  let menu = null
  const closeMenu = () => { menu?.remove(); menu = null }
  function openMenu (x, y, items) {
    closeMenu()
    menu = document.createElement('div')
    menu.className = 'ctxmenu'; menu.setAttribute('role', 'menu')
    menu.innerHTML = items.map(it => it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-m="${it[0]}"${it[3] ? ' disabled' : ''}><span>${esc(it[1])}</span>${it[2] ? `<kbd>${esc(it[2])}</kbd>` : ''}</button>`).join('')
    document.body.append(menu)
    const r = menu.getBoundingClientRect()
    menu.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'
    menu.style.top = Math.min(y, innerHeight - r.height - 8) + 'px'
    menu.querySelector('button:not([disabled])')?.focus()
    const acts = Object.fromEntries(items.filter(it => it !== '-').map(it => [it[0], it[4]]))
    menu.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b && !b.disabled) { closeMenu(); acts[b.dataset.m]?.() } })
    menu.addEventListener('keydown', e => {
      const bs = [...menu.querySelectorAll('button:not([disabled])')]; const k = bs.indexOf(document.activeElement)
      if (e.key === 'Escape') { e.preventDefault(); closeMenu() }
      if (e.key === 'ArrowDown') { e.preventDefault(); bs[(k + 1) % bs.length]?.focus() }
      if (e.key === 'ArrowUp') { e.preventDefault(); bs[(k - 1 + bs.length) % bs.length]?.focus() }
    })
  }
  document.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target)) closeMenu() }, true)
  rail.addEventListener('contextmenu', e => {
    const t = e.target.closest('.thumb'); if (!t) return
    e.preventDefault()
    if (!pickedIds().includes(t.dataset.id)) pick(t.dataset.id)
    const n = pickedIds().length; const hid = pickedIds().every(id => find(id)?.get('hidden'))
    openMenu(e.clientX, e.clientY, [
      ['new', 'Neue Folie', `${KM}${SHK}M`, false, () => addSlide('text')],
      ['dup', n > 1 ? `${n} Folien duplizieren` : 'Folie duplizieren', `${KM}D`, false, duplicateSlides],
      '-',
      ['cut', 'Ausschneiden', `${KM}X`, false, () => { copySlides(); deleteSlides() }],
      ['copy', 'Kopieren', `${KM}C`, false, copySlides],
      ['paste', 'Einfügen', `${KM}V`, !readClip()?.slides, () => pasteClip(readClip())],
      '-',
      ['hide', hid ? 'Folie einblenden' : 'Folie ausblenden', '', false, toggleHidden],
      ['up', 'Nach oben', MAC ? '⌥↑' : 'Alt+↑', false, () => nudgeSlides(-1)],
      ['down', 'Nach unten', MAC ? '⌥↓' : 'Alt+↓', false, () => nudgeSlides(1)],
      '-',
      ['del', n > 1 ? `${n} Folien löschen` : 'Folie löschen', 'Entf', false, deleteSlides]
    ])
  })

  // ---------- Zwischenablage (Folien und Elemente, auch zwischen Foliensätzen) ----------
  const CLIP = 'collabhub-folien-clip'
  const readClip = () => { try { return JSON.parse(localStorage.getItem(CLIP) || 'null') } catch { return null } }
  const writeClip = c => { try { localStorage.setItem(CLIP, JSON.stringify({ ...c, at: Date.now() })) } catch {} }
  function copySlides () {
    const data = pickedIds().map(id => { const s = find(id).toJSON(); delete s.id; return s })
    writeClip({ slides: data })
    toast(data.length === 1 ? 'Folie kopiert' : `${data.length} Folien kopiert`)
  }
  function copyEl () {
    const m = cur(); const e = getEls(m).find(x => x.id === selEl); if (!e) return
    writeClip({ els: [e] })
  }
  function pasteClip (c) {
    if (!c) return false
    if (c.slides?.length) {
      const at = idx(current) + 1
      const ms = c.slides.map(s => toMap({ ...s, id: newId() }))
      step(); slides.insert(Math.max(0, at), ms); step()
      picked = ms.map(m => m.get('id')); select(picked[0], true)
      return true
    }
    if (c.els?.length) {
      const m = cur(); if (!m) return false
      const els = getEls(m)
      if (els.length >= MAX_ELS) { toast(`Höchstens ${MAX_ELS} Elemente je Folie.`); return true }
      // gleiche Stelle wie das Original? Dann leicht versetzt
      const copies = c.els.map(e => ({ ...e, id: newId().slice(0, 10), ...(els.some(x => x.x === e.x && x.y === e.y) ? { x: e.x + 24, y: e.y + 24 } : {}) }))
      setEls(m, a => [...a, ...copies])
      selectEl(copies[copies.length - 1].id)
      return true
    }
    return false
  }

  // ---------- Bühne: Text direkt auf der Folie bearbeiten ----------
  const plainOk = (() => { try { const d = document.createElement('div'); d.contentEditable = 'plaintext-only'; return d.contentEditable === 'plaintext-only' } catch { return false } })()
  function endEditing () { if (editing?.el && document.activeElement && editing.el.contains(document.activeElement)) document.activeElement.blur() }
  function startEdit (el, selectAll = false) {
    const m = cur(); const f = el.dataset.field
    if (!m || !f || editing) return
    selectEl(null, true)
    target = { kind: 'field', f }
    step()
    const layout = m.get('layout')
    if (f === 'title') {
      el.contentEditable = plainOk ? 'plaintext-only' : 'true'
      el.spellcheck = true
      editing = { el, kind: 'title', f }
      el.focus(); caretEnd(el, selectAll)
      el.oninput = () => { m.set('title', el.innerText.replace(/\s*\n\s*/g, ' ').trim()); ctx.setQuote(m.get('title') || '', `slide:${m.get('id')}`) }
      el.onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); el.blur() } }
      el.onblur = () => {
        editing = null; step(); el.removeAttribute('contenteditable'); el.oninput = el.onkeydown = el.onblur = null
        if (!el.textContent.trim()) el.dataset.empty = EMPTY.title; else delete el.dataset.empty
        syncRibbon()
      }
      syncRibbon()
      return
    }
    if (layout === 'table') return editTable(el, m)
    if (MD_LAYOUTS.has(layout)) return editMd(el, m, f)
    // Fließtext: WYSIWYG
    delete el.dataset.empty
    el.classList.add('editing')
    editing = { el, kind: 'rich', f }
    editing.api = makeRich(el, {
      onChange: v => { if (v !== (m.get(f) || '')) m.set(f, v) },
      onEnd: () => {
        editing = null; step()
        el.classList.remove('editing')
        el.innerHTML = md(m.get(f) || '')
        if (!el.textContent.trim()) el.dataset.empty = EMPTY[f] || 'Text'
        syncRibbon()
      }
    })
    caretEnd(el, selectAll)
    syncRibbon()
  }
  // Daten-Folien (Diagramm, Karten, Zeitstrahl): Text in Markdown an Ort und Stelle
  function editMd (el, m, f) {
    const ta = document.createElement('textarea')
    ta.className = 'inline-md'
    ta.value = m.get(f) || ''
    ta.setAttribute('aria-label', BODY_LABEL[m.get('layout')] || 'Text (Markdown)')
    el.replaceChildren(ta)
    el.classList.add('editing')
    editing = { el, kind: 'md', f, ta }
    const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px' }
    fit(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length)
    ta.oninput = () => { m.set(f, ta.value); fit() }
    ta.onkeydown = e => {
      if (e.key === 'Escape') { e.preventDefault(); ta.blur(); return }
      const k = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && { b: 'bold', i: 'italic', k: 'link' }[e.key.toLowerCase()]
      if (k && SLIDE_FMT[k]) { e.preventDefault(); applyMdFmt(ta, SLIDE_FMT[k]) }
    }
    ta.onblur = () => { editing = null; step(); renderStage(true); syncRibbon() }
    syncRibbon()
  }
  function applyMdFmt (ta, fn) {
    const r = fn && fn(ta.value, ta.selectionStart, ta.selectionEnd)
    if (!r) return
    ta.focus()
    ta.setRangeText(r.insert, r.from, r.to, 'preserve')
    ta.setSelectionRange(Math.min(r.anchor, r.head), Math.max(r.anchor, r.head))
    ta.dispatchEvent(new Event('input'))
  }
  // Tabelle: Zellen direkt bearbeiten, Tab springt weiter (in der letzten Zelle: neue Zeile)
  function editTable (el, m) {
    // Noch keine Tabelle: vorhandene Zeilen (z. B. Stichpunkte) werden die erste Spalte
    const lines = String(m.get('body') || '').split('\n').map(l => l.replace(/^\s*([-*+]|\d+[.)])\s+/, '').trim()).filter(Boolean).slice(0, MAX_ROWS)
    const rows = parseTable(m.get('body')) || [['Spalte 1', 'Spalte 2', 'Spalte 3'], ...(lines.length ? lines.map(l => [l, '', '']) : [['', '', ''], ['', '', '']])]
    el.classList.add('editing')
    el.innerHTML = `<table class="tedit"><thead><tr>${rows[0].map(c => `<th contenteditable="true">${mdi(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td contenteditable="true">${mdi(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <div class="tbar" role="toolbar" aria-label="Tabelle"><button type="button" class="btn small" data-t="row+">+ Zeile</button><button type="button" class="btn small" data-t="col+">+ Spalte</button><button type="button" class="btn small ghost" data-t="row-">− Zeile</button><button type="button" class="btn small ghost" data-t="col-">− Spalte</button><span class="spacer"></span><button type="button" class="btn small primary" data-t="done">Fertig</button></div>`
    const table = el.querySelector('table')
    editing = { el, kind: 'table', f: 'body' }
    let t = null
    const save = () => { clearTimeout(t); t = null; const v = tableToMd(table); if (v !== m.get('body')) m.set('body', v) }
    const later = () => { clearTimeout(t); t = setTimeout(save, 200) }
    const cells = () => [...table.querySelectorAll('th, td')]
    const cellAt = c => { const tr = c.closest('tr'); return { r: [...table.querySelectorAll('tr')].indexOf(tr), c: [...tr.children].indexOf(c) } }
    const focusCell = (r, c) => { const cell = table.querySelectorAll('tr')[r]?.children[c]; if (cell) { cell.focus(); caretEnd(cell) } }
    const ncols = () => table.querySelector('tr').children.length
    const addRow = after => {
      const tr = document.createElement('tr'); tr.innerHTML = Array.from({ length: ncols() }, () => '<td contenteditable="true"></td>').join('')
      const rowsEl = [...table.querySelectorAll('tr')]
      if (after >= rowsEl.length - 1) table.tBodies[0].append(tr); else rowsEl[after + 1].before(tr)
      save()
    }
    let last = cells()[0]
    table.addEventListener('focusin', e => { if (e.target.matches('th, td')) last = e.target })
    table.addEventListener('input', later)
    table.addEventListener('paste', e => { const tx = e.clipboardData?.getData('text/plain'); if (tx != null) { e.preventDefault(); document.execCommand('insertText', false, tx.replace(/\s*\n\s*/g, ' ')) } })
    table.addEventListener('keydown', e => {
      const cell = e.target.closest('th, td'); if (!cell) return
      const all = cells(); const k = all.indexOf(cell)
      if (e.key === 'Tab') {
        e.preventDefault()
        if (!e.shiftKey && k === all.length - 1 && table.querySelectorAll('tr').length <= MAX_ROWS) { addRow(table.querySelectorAll('tr').length - 1); focusCell(table.querySelectorAll('tr').length - 1, 0); return }
        const n = all[k + (e.shiftKey ? -1 : 1)]; if (n) { n.focus(); caretEnd(n, true) }
        return
      }
      if (e.key === 'Enter') { e.preventDefault(); const p = cellAt(cell); focusCell(p.r + 1, p.c); return }
      if (e.key === 'Escape') { e.preventDefault(); finish() }
      const mod = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey
      const fk = mod && { b: 'bold', i: 'italic', u: 'underline' }[e.key.toLowerCase()]
      if (fk) { e.preventDefault(); RICH[fk](); later() }
    })
    el.querySelector('.tbar').addEventListener('mousedown', e => e.preventDefault())
    el.querySelector('.tbar').addEventListener('click', e => {
      const a = e.target.closest('[data-t]')?.dataset.t; if (!a) return
      const p = last ? cellAt(last) : { r: 0, c: 0 }
      const trs = [...table.querySelectorAll('tr')]
      if (a === 'done') { finish(); return }
      if (a === 'row+' && trs.length <= MAX_ROWS) { addRow(p.r); focusCell(p.r + 1, p.c) }
      if (a === 'row-' && trs.length > 2 && p.r > 0) { trs[p.r].remove(); save(); focusCell(Math.min(p.r, trs.length - 2), p.c) }
      if (a === 'col+' && ncols() < MAX_COLS) { for (const tr of trs) { const c = document.createElement(tr.parentElement.tagName === 'THEAD' ? 'th' : 'td'); c.contentEditable = 'true'; tr.children[p.c].after(c) } save(); focusCell(p.r, p.c + 1) }
      if (a === 'col-' && ncols() > 1) { for (const tr of trs) tr.children[p.c]?.remove(); save(); focusCell(p.r, Math.max(0, p.c - 1)) }
    })
    const finish = () => {
      if (!editing || editing.el !== el) return
      if (t) save(); else save()
      editing = null; step(); el.classList.remove('editing'); renderStage(true); syncRibbon()
    }
    el.addEventListener('focusout', function out (e) {
      if (el.contains(e.relatedTarget)) return
      el.removeEventListener('focusout', out)
      setTimeout(() => { if (!el.contains(document.activeElement)) finish() }, 0)
    })
    focusCell(0, 0)
    syncRibbon()
  }
  let justDragged = false
  stage.addEventListener('click', e => {
    if (justDragged) return
    const el = e.target.closest('[data-field]')
    if (el && stage.contains(el) && !el.isContentEditable && !e.target.closest('textarea') && !el.classList.contains('editing') && !e.target.closest('.el')) startEdit(el)
  })
  stage.addEventListener('keydown', e => {
    if (e.defaultPrevented) return
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-field]') && !editing) { e.preventDefault(); startEdit(e.target) }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.el') && !editing) { e.preventDefault(); editElText(e.target.dataset.el) }
  })

  function renderStage (force) {
    if (!force && editing && stage.contains(editing.el)) return
    if (drag) return
    const m = cur()
    stage.innerHTML = m ? rs(m.toJSON(), list().indexOf(m)) : `<div class="stage-empty"><p class="muted">Noch keine Folien.</p><button type="button" class="btn primary" data-first>${I.plus} Erste Folie anlegen</button></div>`
    stage.querySelector('[data-first]')?.addEventListener('click', () => addSlide('title'))
    for (const el of stage.querySelectorAll('[data-field]')) {
      el.tabIndex = 0
      const f = el.dataset.field
      el.title = 'Klicken zum Bearbeiten'
      if (!el.textContent.trim() && !el.querySelector('img, svg, table')) el.dataset.empty = EMPTY[f] || 'Text'
    }
    for (const el of stage.querySelectorAll('.el')) {
      el.tabIndex = 0
      const e = getEls(m).find(x => x.id === el.dataset.el)
      el.setAttribute('role', 'group')
      el.setAttribute('aria-roledescription', 'Element')
      el.setAttribute('aria-label', `${EL_LABEL[e?.type] || 'Element'}${e?.text ? `: ${String(e.text).slice(0, 60)}` : ''}`)
      el.addEventListener('focus', () => { if (selEl !== el.dataset.el && !drag) selectEl(el.dataset.el) })
    }
    if (selEl && !getEls(m).some(x => x.id === selEl)) selEl = null
    drawSel()
  }

  // ---------- Elemente: auswählen, verschieben, skalieren ----------
  const scale = () => (stage.querySelector('.slide')?.getBoundingClientRect().width || stage.clientWidth || 1) / SW
  function setEls (m, fn, quiet) {
    const next = normalizeEls(fn(getEls(m)))
    if (!quiet) step()
    m.set('els', next)
    if (!quiet) step()
  }
  function selectEl (id, keepTarget) {
    if (id && editing && editing.kind !== 'el') endEditing()
    selEl = id || null
    if (id) target = { kind: 'el', id }
    else if (!keepTarget && target?.kind === 'el') target = null
    drawSel(); renderInspector(true); syncRibbon()
  }
  function drawSel (tmp) {
    stage.querySelector('.selbox')?.remove()
    const m = cur(); if (!m || !selEl) return
    const e = tmp || getEls(m).find(x => x.id === selEl); if (!e) return
    const k = scale(); const sl = stage.querySelector('.slide'); if (!sl) return
    const off = { x: sl.offsetLeft, y: sl.offsetTop }
    const box = document.createElement('div')
    box.className = 'selbox' + (editing?.kind === 'el' ? ' editing' : '')
    const line = e.type === 'line' || e.type === 'arrow'
    if (line) {
      box.classList.add('selline')
      box.innerHTML = `<i data-h="p1" style="left:${off.x + e.x * k}px;top:${off.y + e.y * k}px"></i><i data-h="p2" style="left:${off.x + (e.x + e.w) * k}px;top:${off.y + (e.y + e.h) * k}px"></i>`
    } else {
      Object.assign(box.style, { left: off.x + e.x * k + 'px', top: off.y + e.y * k + 'px', width: e.w * k + 'px', height: e.h * k + 'px', transform: e.rot ? `rotate(${e.rot}deg)` : '' })
      box.innerHTML = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => `<i data-h="${h}"></i>`).join('')
    }
    stage.append(box)
  }
  function guides (sn) {
    stage.querySelectorAll('.guide').forEach(g => g.remove())
    if (!sn) return
    const k = scale(); const sl = stage.querySelector('.slide'); if (!sl) return
    if (sn.gx != null) { const g = document.createElement('div'); g.className = 'guide gv'; g.style.left = sl.offsetLeft + sn.gx * k + 'px'; g.style.top = sl.offsetTop + 'px'; g.style.height = SH * k + 'px'; stage.append(g) }
    if (sn.gy != null) { const g = document.createElement('div'); g.className = 'guide gh'; g.style.top = sl.offsetTop + sn.gy * k + 'px'; g.style.left = sl.offsetLeft + 'px'; g.style.width = SW * k + 'px'; stage.append(g) }
  }
  function paintEl (e) {
    const m = cur(); const node = stage.querySelector(`.el[data-el="${cssId(e.id)}"]`)
    if (!node) return
    const tmp = document.createElement('div'); tmp.innerHTML = elHtml(e, elOpts(m))
    const fresh = tmp.firstElementChild; if (!fresh) return
    fresh.tabIndex = 0
    for (const a of ['role', 'aria-roledescription', 'aria-label']) if (node.hasAttribute(a)) fresh.setAttribute(a, node.getAttribute(a))
    const had = node.contains(document.activeElement)
    node.replaceWith(fresh)
    if (had) fresh.focus({ preventScroll: true })
    drawSel(e)
  }
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !cur()) return
    const h = e.target.closest('[data-h]')
    if (h && selEl) { e.preventDefault(); startDrag(e, h.dataset.h); return }
    const node = e.target.closest('.el')
    if (node) {
      if (editing?.kind === 'el' && node.contains(editing.el)) return // Text im Element wird gerade bearbeitet
      const was = selEl === node.dataset.el
      if (!was) selectEl(node.dataset.el)
      e.preventDefault()
      node.focus({ preventScroll: true })
      startDrag(e, 'move', was)
      return
    }
    if (!e.target.closest('[data-field]') && !e.target.closest('.selbox') && !e.target.closest('.tbar')) { selectEl(null); target = null; syncRibbon() }
  })
  stage.addEventListener('dblclick', e => { const node = e.target.closest('.el'); if (node) editElText(node.dataset.el) })
  function startDrag (ev, mode, wasSelected) {
    const m = cur(); const els = getEls(m); const orig = els.find(x => x.id === selEl); if (!orig) return
    const k = scale(); const sx = ev.clientX; const sy = ev.clientY
    const others = els.filter(x => x.id !== orig.id).map(elBox)
    const line = orig.type === 'line' || orig.type === 'arrow'
    drag = { moved: false }
    let now = orig
    const onMove = e => {
      const dx = (e.clientX - sx) / k; const dy = (e.clientY - sy) / k
      if (!drag.moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 3) return
      drag.moved = true
      let n = { ...orig }
      const tol = 6 / k
      if (mode === 'move') {
        n.x = orig.x + dx; n.y = orig.y + dy
        if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) n.y = orig.y; else n.x = orig.x } // nur waagerecht/senkrecht
        const sn = e.altKey ? null : snap(elBox(n), others, tol)
        if (sn) { n.x += sn.dx; n.y += sn.dy }
        guides(sn)
      } else if (mode === 'p1' || mode === 'p2') {
        let px = (mode === 'p1' ? orig.x : orig.x + orig.w) + dx; let py = (mode === 'p1' ? orig.y : orig.y + orig.h) + dy
        const ox = mode === 'p1' ? orig.x + orig.w : orig.x; const oy = mode === 'p1' ? orig.y + orig.h : orig.y
        if (e.shiftKey) { // in 45°-Schritten
          const a = Math.round(Math.atan2(py - oy, px - ox) / (Math.PI / 4)) * (Math.PI / 4); const len = Math.hypot(px - ox, py - oy)
          px = ox + Math.cos(a) * len; py = oy + Math.sin(a) * len
        }
        n = mode === 'p1' ? { ...orig, x: px, y: py, w: ox - px, h: oy - py } : { ...orig, w: px - ox, h: py - oy }
      } else {
        let { x, y, w, h } = orig
        if (mode.includes('e')) w = orig.w + dx
        if (mode.includes('s')) h = orig.h + dy
        if (mode.includes('w')) { w = orig.w - dx; x = orig.x + dx }
        if (mode.includes('n')) { h = orig.h - dy; y = orig.y + dy }
        const corner = mode.length === 2
        // Bilder behalten an den Ecken ihr Seitenverhältnis (Umschalt hebt es auf), Formen mit Umschalt
        if (corner && (orig.type === 'image') !== e.shiftKey) {
          const r = orig.w / orig.h
          if (Math.abs(w / orig.w) > Math.abs(h / orig.h)) h = w / r; else w = h * r
          if (mode.includes('w')) x = orig.x + orig.w - w
          if (mode.includes('n')) y = orig.y + orig.h - h
        }
        if (w < 10) { if (mode.includes('w')) x -= 10 - w; w = 10 }
        if (h < 10) { if (mode.includes('n')) y -= 10 - h; h = 10 }
        n = { ...orig, x, y, w, h }
      }
      now = n
      paintEl(n)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp)
      guides(null)
      const moved = drag.moved
      drag = null
      // der Klick nach dem Ziehen soll kein Feld zum Bearbeiten öffnen
      if (moved) { justDragged = true; setTimeout(() => { justDragged = false }, 0) }
      if (moved) {
        const fin = { ...now }; delete fin._
        setEls(m, a => a.map(x => x.id === fin.id ? fin : x))
        renderInspector(true)
        stage.querySelector(`.el[data-el="${cssId(fin.id)}"]`)?.focus({ preventScroll: true })
      } else if (wasSelected && mode === 'move' && orig.type !== 'image' && orig.type !== 'line' && orig.type !== 'arrow') {
        editElText(orig.id)
      }
    }
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp)
  }
  function editElText (id, selectAll) {
    const m = cur(); const e = getEls(m).find(x => x.id === id)
    if (!e || !['text', 'rect', 'round', 'ellipse'].includes(e.type)) return
    if (editing) endEditing()
    selEl = id; target = { kind: 'el', id }
    const node = stage.querySelector(`.el[data-el="${cssId(id)}"] .el-text`)
    if (!node) return
    node.parentElement.classList.add('editing')
    editing = { el: node, kind: 'el', id }
    drawSel()
    step()
    editing.api = makeRich(node, {
      onChange: v => setEls(m, a => a.map(x => x.id === id ? { ...x, text: v } : x), true),
      onEnd: () => { editing = null; step(); renderStage(true); syncRibbon() }
    })
    caretEnd(node, selectAll)
    syncRibbon()
  }
  function insertEl (type, extra = {}) {
    const m = cur(); if (!m) return
    const els = getEls(m)
    if (els.length >= MAX_ELS) { toast(`Höchstens ${MAX_ELS} Elemente je Folie.`); return }
    endEditing()
    const e = newEl(type, els.length, extra)
    setEls(m, a => [...a, e])
    selectEl(e.id)
    if (type === 'text') editElText(e.id, true)
  }
  function elAction (act) {
    const m = cur(); if (!m || !selEl) return
    const els = getEls(m); const i = els.findIndex(x => x.id === selEl); if (i < 0) return
    if (act === 'del') { setEls(m, a => a.filter(x => x.id !== selEl)); selectEl(null); return }
    if (act === 'dup') { const c = { ...els[i], id: newId().slice(0, 10), x: els[i].x + 24, y: els[i].y + 24 }; setEls(m, a => [...a, c]); selectEl(c.id); return }
    const a = els.slice(); const [e] = a.splice(i, 1)
    const to = { front: a.length, fwd: Math.min(a.length, i + 1), back: Math.max(0, i - 1), bottom: 0 }[act]
    if (to == null) return
    a.splice(to, 0, e); setEls(m, () => a); drawSel()
  }
  async function uploadImage (f) {
    if (f.size > 8_000_000) throw new Error('Das Bild ist größer als 8 MB.')
    if (cfg.uploadImage) return cfg.uploadImage(f) // Einbettung ohne direkten Netzzugang (Buzz-Plugin)
    const r = await api(cfg, `/d/${encodeURIComponent(cfg.docId)}/media`, { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f })
    const j = await r.json()
    if (!r.ok) throw new Error(j.error || r.status)
    return j.url
  }
  const imgSize = url => new Promise(res => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res(null); i.src = url })
  async function insertImageFile (f, at) {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { toast('Nur Bilder (PNG, JPG, GIF, WebP).'); return }
    toast('Bild wird hochgeladen …')
    try {
      const url = await uploadImage(f)
      if (!url) throw new Error('keine Adresse erhalten')
      const sz = await imgSize(url)
      let w = 480; let h = 300
      if (sz?.w && sz?.h) { const r = sz.w / sz.h; w = Math.min(720, sz.w); h = w / r; if (h > 500) { h = 500; w = h * r } }
      const extra = { src: url, alt: '', w: Math.round(w), h: Math.round(h), fit: 'contain' }
      if (at) { extra.x = Math.round(at.x - w / 2); extra.y = Math.round(at.y - h / 2) }
      toastEl.hidden = true
      insertEl('image', extra)
    } catch (err) { toast('Hochladen fehlgeschlagen: ' + err.message) }
  }
  elImg.addEventListener('change', async () => {
    const f = elImg.files?.[0]; elImg.value = ''
    const rep = replacing; replacing = false
    if (!f) return
    if (!rep) { insertImageFile(f); return }
    const m = cur(); const id = selEl; if (!m || !id) return
    try { const url = await uploadImage(f); if (url) setEls(m, a => a.map(x => x.id === id ? { ...x, src: url } : x)) } catch (err) { toast('Hochladen fehlgeschlagen: ' + err.message) }
  })
  // Bilder auf die Folie ziehen
  stageWrap.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) { e.preventDefault(); stageWrap.classList.add('dropping') } })
  stageWrap.addEventListener('dragleave', e => { if (!stageWrap.contains(e.relatedTarget)) stageWrap.classList.remove('dropping') })
  stageWrap.addEventListener('drop', e => {
    stageWrap.classList.remove('dropping')
    const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith('image/')); if (!f) return
    e.preventDefault()
    const sl = stage.querySelector('.slide'); const r = sl?.getBoundingClientRect(); const k = scale()
    insertImageFile(f, r ? { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k } : null)
  })
  stage.addEventListener('contextmenu', e => {
    const node = e.target.closest('.el'); const m = cur(); if (!m) return
    e.preventDefault()
    if (node) {
      selectEl(node.dataset.el)
      const t = getEls(m).find(x => x.id === selEl)?.type
      openMenu(e.clientX, e.clientY, [
        ['edit', 'Text bearbeiten', 'Enter', !['text', 'rect', 'round', 'ellipse'].includes(t), () => editElText(selEl)],
        '-',
        ['cut', 'Ausschneiden', `${KM}X`, false, () => { copyEl(); elAction('del') }],
        ['copy', 'Kopieren', `${KM}C`, false, copyEl],
        ['paste', 'Einfügen', `${KM}V`, !readClip(), () => pasteClip(readClip())],
        ['dup', 'Duplizieren', `${KM}D`, false, () => elAction('dup')],
        '-',
        ['front', 'In den Vordergrund', '', false, () => elAction('front')],
        ['fwd', 'Eine Ebene nach vorne', '', false, () => elAction('fwd')],
        ['back', 'Eine Ebene nach hinten', '', false, () => elAction('back')],
        ['bottom', 'In den Hintergrund', '', false, () => elAction('bottom')],
        '-',
        ['del', 'Löschen', 'Entf', false, () => elAction('del')]
      ])
      return
    }
    const sl = stage.querySelector('.slide'); const r = sl?.getBoundingClientRect(); const k = scale()
    const at = r ? { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k } : null
    openMenu(e.clientX, e.clientY, [
      ['text', 'Textfeld hier einfügen', '', false, () => insertEl('text', at ? { x: Math.round(at.x), y: Math.round(at.y) } : {})],
      ['paste', 'Einfügen', `${KM}V`, !readClip(), () => pasteClip(readClip())],
      '-',
      ['hide', m.get('hidden') ? 'Folie einblenden' : 'Folie ausblenden', '', false, () => { picked = [current]; toggleHidden() }],
      ['design', 'Design ändern …', '', false, () => { tab = 'design'; inspOffen(true); renderInspector(true) }]
    ])
  })

  // ---------- Leiste: Formatieren, Einfügen, neue Folie ----------
  const boxOf = () => {
    const m = cur(); if (!m) return null
    if (target?.kind === 'el') { const e = getEls(m).find(x => x.id === target.id); return e && e.type !== 'image' && e.type !== 'line' && e.type !== 'arrow' ? { m, e } : (e ? { m, e, noText: true } : null) }
    if (target?.kind === 'field') return { m, f: target.f }
    return null
  }
  function applyBox (kind, val) {
    const b = boxOf(); if (!b) return
    const { m } = b
    if (b.e) {
      const e = b.e
      const upd = { ...e }
      if (kind === 'bigger' || kind === 'smaller') { if (b.noText) return; upd.size = Math.round(Math.max(8, Math.min(200, e.size * (kind === 'bigger' ? 1.15 : 1 / 1.15)))) }
      if (kind.startsWith('align-')) { if (b.noText) return; upd.align = kind.slice(6) }
      if (kind === 'color') { if (e.type === 'line' || e.type === 'arrow') upd.stroke = val || ''; else if (e.type === 'image') return; else upd.color = val || '' }
      setEls(m, a => a.map(x => x.id === e.id ? upd : x), editing?.kind === 'el')
      if (editing?.kind === 'el') { const p = editing.el.parentElement; p.style.fontSize = `${Math.round(upd.size / 12 * 1000) / 1000}cqw`; p.style.textAlign = upd.align; p.style.color = upd.color || '' } else renderStage(true)
      renderInspector(true)
      return
    }
    const f = b.f
    const fmt = normalizeFmt(m.get('fmt')); const o = { ...(fmt[f] || {}) }
    if (kind === 'bigger' || kind === 'smaller') o.size = Math.round(Math.max(0.4, Math.min(3, (o.size || 1) * (kind === 'bigger' ? 1.15 : 1 / 1.15))) * 100) / 100
    if (kind.startsWith('align-')) o.align = kind.slice(6)
    if (kind === 'color') { if (val) o.color = val; else delete o.color }
    const next = normalizeFmt({ ...fmt, [f]: o })
    if (!editing) step()
    m.set('fmt', next)
    if (!editing) step()
    const node = editing?.el && editing.f === f ? editing.el : null
    if (node) { const st = fmtStyle(next, f); node.style.cssText = st } else renderStage(true)
  }
  ribbon.addEventListener('mousedown', e => { if (e.target.closest('button, summary')) e.preventDefault() })
  ribbon.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return
    const dd = b.closest('details'); if (dd && !b.matches('summary')) dd.removeAttribute('open')
    if (b.id === 'addslide') { addSlide(cur()?.get('layout') === 'title' ? 'text' : (cur()?.get('layout') || 'text')); return }
    if (b.dataset.new) { addSlide(b.dataset.new); return }
    if (b.dataset.ins === 'image') { elImg.click(); return }
    if (b.dataset.ins) { insertEl(b.dataset.ins); return }
    if (b.dataset.act === 'undo' || b.dataset.act === 'redo') { endEditing(); undo[b.dataset.act](); renderInspector(true); return }
    if (b.dataset.box) { applyBox(b.dataset.box); syncRibbon(); return }
    if (b.dataset.color != null) { applyBox('color', b.dataset.color); return }
    const r = b.dataset.rich
    if (r) {
      if (editing?.kind === 'md') { if (SLIDE_FMT[r]) applyMdFmt(editing.ta, SLIDE_FMT[r]); return }
      if (editing && (editing.kind === 'rich' || editing.kind === 'el' || editing.kind === 'table')) { RICH[r](); syncRibbon(); return }
      // Nichts in Bearbeitung: wie in PowerPoint auf den ganzen Text anwenden
      const box = boxOf(); if (!box || box.noText) return
      if (box.e) editElText(box.e.id, true)
      else { const el = stage.querySelector(`[data-field="${box.f}"]`); if (el) startEdit(el, true) }
      if (editing && editing.kind !== 'title' && editing.kind !== 'md') { RICH[r](); syncRibbon() }
    }
  })
  ribbon.querySelector('#colormenu').addEventListener('toggle', e => {
    if (!e.target.open) return
    const sw = [...new Set([theme.fg, theme.accent, theme.titleBg, theme.sectionBg, theme.bg, '#191919', '#ffffff', '#e5484d', '#f76b15', '#ffc53d', '#30a46c', '#0090ff', '#8e4ec6'])]
    ribbon.querySelector('#colors').innerHTML = `<div class="swatches">${sw.map(c => `<button type="button" class="swatch" data-color="${c}" style="background:${c}" title="${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
      <button type="button" class="btn ghost small" data-color="">Automatisch (Design)</button>
      <label class="small colorpick">Eigene Farbe <input type="color" id="owncolor" value="${esc(theme.accent)}"></label>`
    ribbon.querySelector('#owncolor').addEventListener('change', ev => { applyBox('color', ev.target.value); e.target.removeAttribute('open') })
  })
  for (const sel of ['#newmenu', '#shapemenu', '#colormenu', '#alignmenu', '#listmenu']) {
    const d = ribbon.querySelector(sel); if (!d) continue
    d.addEventListener('toggle', () => { if (d.open) for (const o of ribbon.querySelectorAll('details[open]')) if (o !== d) o.removeAttribute('open') })
  }
  function syncRibbon () {
    const rich = editing && ['rich', 'el', 'table', 'md'].includes(editing.kind)
    const box = boxOf()
    const textOk = rich || (box && !box.noText && !(box.f === 'title' && !editing))
    for (const b of ribbon.querySelectorAll('[data-rich]')) {
      const r = b.dataset.rich
      b.disabled = !(textOk && !(editing?.kind === 'title') && !(editing?.kind === 'md' && !SLIDE_FMT[r]) && !(box?.f === 'title'))
    }
    for (const b of ribbon.querySelectorAll('[data-box]')) b.disabled = !box || (box.noText && !b.dataset.box.startsWith('color'))
    ribbon.querySelector('#colormenu summary').classList.toggle('off', !box || (box.noText && box.e?.type === 'image'))
    for (const b of ribbon.querySelectorAll('[data-ins]')) b.disabled = !cur()
    if (ctx.zeile) {
      ribbon.querySelector('#textgruppe').hidden = !(editing || (box && !box.noText))
      // Größe in Punkt, bezogen auf eine 13,33 Zoll breite Folie (960 pt)
      const n = editing?.el || (box?.f ? stage.querySelector(`[data-field="${box.f}"]`) : box?.e ? stage.querySelector(`[data-el="${cssId(box.e.id)}"] .el-text`) : null)
      const w = stage.getBoundingClientRect().width
      ribbon.querySelector('#slpt').textContent = n && w ? String(Math.round(parseFloat(getComputedStyle(n).fontSize) / w * 960)) : ''
    }
    ribbon.querySelector('[data-act=undo]').disabled = !undo.canUndo()
    ribbon.querySelector('[data-act=redo]').disabled = !undo.canRedo()
    // gedrückter Zustand
    const st = rich && editing.kind !== 'md' ? richState() : {}
    for (const b of ribbon.querySelectorAll('[data-rich]')) b.setAttribute('aria-pressed', String(!!st[b.dataset.rich]))
    let al = null; let col = ''
    if (box?.e) { al = box.e.align; col = box.e.color || box.e.stroke || '' } else if (box?.f) { const f = normalizeFmt(box.m.get('fmt'))[box.f] || {}; al = f.align || null; col = f.color || '' }
    for (const k of ['left', 'center', 'right']) ribbon.querySelector(`[data-box="align-${k}"]`).setAttribute('aria-pressed', String(al === k))
    ribbon.querySelector('#tcolbar').style.background = col || 'currentColor'
  }
  document.addEventListener('selectionchange', () => { if (editing && work.isConnected) syncRibbon() })

  function addSlide (layout = 'text', at) {
    endEditing()
    const i = at ?? (idx(current) + 1)
    const body = layout === 'text' ? '' : layout === 'two' ? '' : (EXAMPLES[layout] || '')
    const m = toMap({ id: newId(), layout, title: '', body, body2: '', image: '', notes: '' })
    step(); slides.insert(Math.max(0, Math.min(i, slides.length)), [m]); step()
    picked = [m.get('id')]
    select(m.get('id'), true)
    // wie in PowerPoint: gleich in den Titel
    const t = stage.querySelector('[data-field="title"]'); if (t && layout !== 'blank') startEdit(t)
  }

  // ---------- Seitenbereich (Inspektor) ----------
  const tabs = () => `<div class="seg" role="tablist"><button class="btn small${tab === 'slide' ? ' on' : ' ghost'}" data-tab="slide" role="tab" aria-selected="${tab === 'slide'}">Folie</button><button class="btn small${tab === 'design' ? ' on' : ' ghost'}" data-tab="design" role="tab" aria-selected="${tab === 'design'}" title="Design für alle Folien (wie ein Master)">Design</button></div>${ctx.zeile ? `<button type="button" class="ibtn insp-x" data-inspx aria-label="Leiste schließen">${icon('x', 20)}</button>` : ''}`
  function renderDesign (force) {
    const t = theme
    if (!force && insp.dataset.id === '__design') {
      for (const el of insp.querySelectorAll('[data-t]')) {
        if (el === document.activeElement) continue
        const v = t[el.dataset.t]
        if (el.type === 'checkbox') el.checked = !!v; else if (el.value !== String(v ?? '')) el.value = v ?? ''
      }
      for (const b of insp.querySelectorAll('[data-preset]')) b.classList.toggle('on', b.dataset.preset === t.preset)
      const kl = insp.querySelector('[data-act=klasse]'); if (kl) kl.innerHTML = klasseInhalt(t.klasse)
      const w = insp.querySelector('[data-warn]'); if (w) w.innerHTML = warnHtml()
      const lg = insp.querySelector('[data-logo]'); if (lg) lg.innerHTML = logoHtml()
      const lg2 = insp.querySelector('[data-logo2]'); if (lg2) { lg2.innerHTML = logoHtml('logo2'); insp.querySelector('[data-logo2w]').hidden = !t.showLogo2 }
      const lgi = insp.querySelector('[data-logoinv]'); if (lgi) lgi.innerHTML = logoHtml('logoInv')
      if (!!insp.querySelector('[data-master]') !== !!t.master || (t.master && !!insp.querySelector('[data-t=date]') !== (t.dateMode === 'fest'))) return renderDesign(true)
      return
    }
    insp.dataset.id = '__design'
    insp.innerHTML = `${tabs()}
      <p class="muted small">Gilt für alle Folien dieses Satzes, auch im Export (PowerPoint, PDF).</p>
      <div class="presets">${Object.entries(PRESETS).map(([k, p]) => `<button class="preset${k === t.preset ? ' on' : ''}" data-preset="${k}" title="Vorlage ${esc(p.label)}"><span class="sw" style="background:${p.bg};color:${p.fg};font-family:${esc(FONTS[p.font].css)}"><b style="background:${p.titleBg};color:${p.titleFg}">Aa</b><i style="background:${p.accent}"></i></span>${esc(p.label)}</button>`).join('')}</div>
      <div class="colors">${COLOR_FIELDS.map(([k, l]) => `<label class="color"><input type="color" data-t="${k}" value="${esc(t[k])}"><span>${esc(l)}</span></label>`).join('')}</div>
      <div data-warn>${warnHtml()}</div>
      <label>Schrift<select data-t="font">${Object.entries(FONTS).map(([k, f]) => `<option value="${k}"${k === t.font ? ' selected' : ''}>${esc(f.label)}</option>`).join('')}</select></label>
      <div class="stack small"><b>Logo</b><div data-logo>${logoHtml()}</div>
        ${t.master ? '<p class="muted small">Steht an den Plätzen des Masters: groß auf Titel-, Kapitel- und Abschlussfolie, klein oben rechts.</p>' : `<label>Position<select data-t="logoPos">${Object.entries(LOGO_POS).map(([k, l]) => `<option value="${k}"${k === t.logoPos ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`}</div>
      ${t.master ? `<div class="stack small" data-master><b>Master ${esc(MASTERS[t.master])}</b>
        <span class="muted">Logo auf Farbflächen (Titel, Kapitel, Abschluss)</span><div data-logoinv>${logoHtml('logoInv')}</div>
        <label class="check"><input type="checkbox" data-t="showLogo2"${t.showLogo2 ? ' checked' : ''}> „75 Jahre FWU“ auf der Titelfolie</label>
        <div class="stack small" data-logo2w${t.showLogo2 ? '' : ' hidden'}><span class="muted">Eigenes Logo stattdessen (Titelfolie unten links)</span><div data-logo2>${logoHtml('logo2')}</div></div>
        <label>Zeile oben links (Titelfolie)<input data-t="claim" maxlength="60" value="${esc(t.claim)}"></label>
        <label>Datum (Titelfolie unten rechts)<select data-t="dateMode">${Object.entries(DATE_MODES).map(([k, l]) => `<option value="${k}"${k === t.dateMode ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        ${t.dateMode === 'fest' ? `<label>Text für das Datum<input data-t="date" maxlength="30" placeholder="z. B. 20.02.2026" value="${esc(t.date)}"></label>` : `<span class="muted">${t.dateMode === 'auto' ? `Zeigt immer den heutigen Tag (${heute()}), auch in PowerPoint.` : 'Die Titelfolie zeigt kein Datum.'}</span>`}
        <span class="muted">Kapitelnummer und Kapiteltext oben links kommen von der letzten Kapitelfolie davor.</span></div>` : ''}
      <div class="stack small"><b>Klassifizierung</b><button type="button" class="klasse-chip" data-act="klasse" aria-haspopup="dialog">${klasseInhalt(t.klasse)}</button></div>
      <label>Fußzeile<input data-t="footer" maxlength="80" placeholder="z. B. Name der Veranstaltung" value="${esc(t.footer)}"><span class="muted small">{datum} zeigt den heutigen Tag.</span></label>
      <label class="check"><input type="checkbox" data-t="numbers"${t.numbers ? ' checked' : ''}> Foliennummern</label>
      <label>Übergang beim Präsentieren<select data-t="transition">${Object.entries(TRANSITIONS).map(([k, l]) => `<option value="${k}"${k === t.transition ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`
  }
  const warnHtml = () => { const w = contrastWarnings(theme); return w.length ? `<div class="warn small">⚠ Schwer lesbar: ${w.map(esc).join('; ')}</div>` : '' }
  const logoHtml = (k = 'logo') => `${theme[k] ? `<img class="logo-prev" src="${esc(safeUrl(theme[k]))}" alt="${k === 'logo2' ? 'Zweites Logo' : k === 'logoInv' ? 'Logo auf Farbflächen' : 'Logo'}"> <button class="btn ghost small" data-act="${k}-del">Entfernen</button>` : ''}<label class="btn small upload">${theme[k] ? 'Anderes Logo …' : 'Logo hochladen …'}<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-upload="${k}" hidden></label><span class="muted small" data-upstat></span>`
  const num = (k, l, v, step = 1) => `<label class="numf"><span>${l}</span><input type="number" data-e="${k}" value="${Math.round(v * 10) / 10}" step="${step}"></label>`
  function elPanel (m) {
    const e = getEls(m).find(x => x.id === selEl); if (!e) return ''
    const line = e.type === 'line' || e.type === 'arrow'
    const texty = ['text', 'rect', 'round', 'ellipse'].includes(e.type)
    const colorIn = (k, l, v, none) => `<div class="colrow"><label class="color"><input type="color" data-e="${k}" value="${esc(hexOr(v, k === 'color' ? fgOf(m) : theme.accent))}"><span>${l}</span></label>${none ? `<label class="check small"><input type="checkbox" data-none="${k}"${v === 'none' ? ' checked' : ''}> ${none}</label>` : ''}${k === 'color' || (k === 'fill' && e.type !== 'text') || (k === 'stroke' && line) ? `<button type="button" class="btn ghost small" data-auto="${k}" title="Farbe aus dem Design">Auto</button>` : ''}</div>`
    return `<section class="elpanel" aria-label="Ausgewähltes Element"><h3 class="small">${esc(EL_LABEL[e.type])}</h3>
      ${texty ? `<div class="grid2">${num('size', 'Schriftgröße', e.size)}<label class="numf"><span>Vertikal</span><select data-e="valign">${[['top', 'Oben'], ['middle', 'Mitte'], ['bottom', 'Unten']].map(([v, l]) => `<option value="${v}"${v === e.valign ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>${colorIn('color', 'Textfarbe', e.color)}` : ''}
      ${['rect', 'round', 'ellipse', 'text'].includes(e.type) ? `${colorIn('fill', 'Füllung', e.fill, 'Keine')}${colorIn('stroke', 'Rahmen', e.stroke, 'Kein')}${e.stroke !== 'none' ? `<div class="grid2">${num('sw', 'Rahmenstärke', e.sw)}${e.type === 'round' ? num('radius', 'Rundung', e.radius) : ''}</div>` : (e.type === 'round' ? `<div class="grid2">${num('radius', 'Rundung', e.radius)}</div>` : '')}` : ''}
      ${line ? `${colorIn('stroke', 'Farbe', e.stroke)}<div class="grid2">${num('sw', 'Stärke', e.sw)}<label class="numf"><span>Art</span><select data-e="type"><option value="line"${e.type === 'line' ? ' selected' : ''}>Linie</option><option value="arrow"${e.type === 'arrow' ? ' selected' : ''}>Pfeil</option></select></label></div>` : ''}
      ${e.type === 'image' ? `<label>Alternativtext<input data-e="alt" value="${esc(e.alt)}" placeholder="Was zeigt das Bild?"></label><div class="grid2"><label class="numf"><span>Einpassen</span><select data-e="fit"><option value="contain"${e.fit === 'contain' ? ' selected' : ''}>Ganzes Bild</option><option value="cover"${e.fit === 'cover' ? ' selected' : ''}>Füllen (zuschneiden)</option></select></label><button type="button" class="btn small" data-eact="replace">Bild ersetzen …</button></div>` : ''}
      <details class="pos"><summary class="small">Position und Größe</summary><div class="grid2">${num('x', 'X', e.x)}${num('y', 'Y', e.y)}${num('w', line ? 'Δ X' : 'Breite', e.w)}${num('h', line ? 'Δ Y' : 'Höhe', e.h)}${line ? '' : num('rot', 'Drehung °', e.rot || 0)}</div></details>
      <div class="row wrap"><button type="button" class="btn ghost small" data-z="front" title="In den Vordergrund">⤒ Vorne</button><button type="button" class="btn ghost small" data-z="back" title="Eine Ebene nach hinten">↓ Ebene</button><button type="button" class="btn ghost small" data-z="bottom" title="In den Hintergrund">⤓ Hinten</button></div>
      <div class="row"><button type="button" class="btn ghost small" data-eact="dup">Duplizieren</button><span class="spacer"></span><button type="button" class="btn danger small" data-eact="del">Element löschen</button></div></section>`
  }
  function renderInspector (force) {
    if (tab === 'design') return renderDesign(force)
    const m = cur()
    if (!m) { insp.innerHTML = tabs(); insp.dataset.id = ''; return }
    const s = m.toJSON()
    const key = `${s.id}|${s.layout}|${selEl || ''}`
    // Felder, in denen gerade getippt wird, nicht überschreiben
    if (!force && insp.dataset.id === key) {
      for (const el of insp.querySelectorAll('[data-f]')) {
        if (el === document.activeElement) continue
        if (el.type === 'checkbox') el.checked = !!s[el.dataset.f]; else if (el.value !== (s[el.dataset.f] ?? '')) el.value = s[el.dataset.f] ?? ''
      }
      return
    }
    if (insp.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]):not([type=color]), textarea') && insp.dataset.id === key) return
    insp.dataset.id = key
    const data = DATA_LAYOUTS.has(s.layout)
    insp.innerHTML = `${tabs()}
      ${selEl ? elPanel(m) : ''}
      <div class="stack"><b class="small">Layout</b><div class="lgal" role="group" aria-label="Layout">${layoutsFor(theme).map(([v, l]) => `<button type="button" class="lay${v === (s.layout || 'text') ? ' on' : ''}" data-layout="${v}" aria-pressed="${v === (s.layout || 'text')}" title="${l}"><span class="lay-mini" data-mini="${v}" aria-hidden="true"></span><span class="lay-l">${l}</span></button>`).join('')}</div></div>
      ${s.layout === 'chart' ? `<label>Diagrammart<select data-f="chart">${Object.entries(CHART_TYPES).map(([v, l]) => `<option value="${v}"${v === (s.chart || 'bar') ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      ${data ? `<label>${BODY_LABEL[s.layout]}<textarea data-f="body" rows="8" class="mono-area">${esc(s.body)}</textarea></label><p class="muted small hint-line">${BODY_HINT[s.layout]}</p>` : ''}
      ${(s.layout === 'chart' || s.layout === 'table') && !cfg.embed ? `<details class="from-sheet"${s.source ? ' open' : ''}><summary class="small">Aus einer CollabHub-Tabelle übernehmen</summary><div class="stack">
        <label>Tabelle<select data-sheet><option value="">Wird geladen …</option></select></label>
        <label>Bereich<input data-range placeholder="A1:B6" value="${esc(String(s.source || '').split('!')[1] || '')}"></label>
        <div class="row"><button class="btn small" data-act="from-sheet">Übernehmen</button><span class="muted small" data-sheetstat>${s.source ? 'Verknüpft: „Übernehmen“ holt die aktuellen Werte.' : ''}</span></div></div></details>` : ''}
      ${IMG_LAYOUTS.has(s.layout) ? `<label>Bild-URL (https)<input data-f="image" value="${esc(s.image)}"></label><label class="btn small upload">Bild hochladen …<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-upload hidden></label><span class="muted small" data-upstat></span>` : ''}
      ${s.layout === 'gallery' ? `<label class="btn small upload">Bild als Kachel …<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-upload="tile" hidden></label><span class="muted small" data-upstat></span>` : ''}
      <label class="check"><input type="checkbox" data-f="hidden"${s.hidden ? ' checked' : ''}> Folie ausblenden (beim Präsentieren überspringen)</label>
      <div class="row"><button class="btn ghost small" data-act="dup">Folie duplizieren</button><span class="spacer"></span><button class="btn danger small" data-act="del">Folie löschen</button></div>`
    // Layout-Vorschauen im Design des Satzes
    for (const mini of insp.querySelectorAll('[data-mini]')) mini.innerHTML = layoutMini(mini.dataset.mini)
    fillSheets(m)
  }
  // (große Zahl in Textfarbe: in der winzigen Vorschau wäre die Akzentfarbe zu kontrastarm)
  const MINI_TOC = [{ nr: '01', title: 'Kapitel', slide: 3 }, { nr: '02', title: 'Kapitel', slide: 7 }, { nr: '03', title: 'Kapitel', slide: 12 }]
  const layoutMini = v => renderSlide({ layout: v, title: v === 'number' ? '87 %' : v === 'quote' ? 'Quelle' : LNAME[v], body: EXAMPLES[v] || SAMPLE[v]?.body || '', body2: SAMPLE[v]?.body2 || '', ...(v === 'number' ? { fmt: { title: { color: theme.fg } } } : {}) }, { ...theme, klasse: '' }, v === 'toc' ? { toc: MINI_TOC } : {})
  ribbon.querySelector('#newmenu').addEventListener('toggle', e => {
    if (!e.target.open) return
    for (const b of e.target.querySelectorAll('[data-fwu]')) b.hidden = theme.master !== 'fwu' // FWU-Layouts nur beim FWU-Master
    for (const mini of e.target.querySelectorAll('[data-mini]')) mini.innerHTML = layoutMini(mini.dataset.mini)
  })
  // „Aus einer CollabHub-Tabelle übernehmen“: Liste der Tabellen einmal laden
  let sheetList = null
  async function fillSheets (m) {
    const sel = insp.querySelector('[data-sheet]')
    if (!sel) return
    try {
      if (!sheetList) { const r = await api(cfg, '/api/sheets'); if (!r.ok) throw new Error(r.status); sheetList = await r.json() }
    } catch { sel.innerHTML = '<option value="">Liste nicht verfügbar</option>'; return }
    const c = String(m.get('source') || '').split('!')[0]
    sel.innerHTML = sheetList.length ? `<option value="">Tabelle wählen …</option>${sheetList.map(d => `<option value="${esc(d.id)}"${d.id === c ? ' selected' : ''}>${esc(d.title)}</option>`).join('')}` : '<option value="">Noch keine Tabelle angelegt</option>'
  }
  async function fromSheet () {
    const m = cur()
    const id = insp.querySelector('[data-sheet]')?.value; const range = insp.querySelector('[data-range]')?.value.trim()
    const st = insp.querySelector('[data-sheetstat]')
    if (!m || !st) return
    if (!id || !range) { st.textContent = 'Bitte Tabelle und Bereich angeben, z. B. A1:B6.'; return }
    st.textContent = 'Wird geholt …'
    try {
      const r = await api(cfg, `/d/${encodeURIComponent(id)}/range.md?range=${encodeURIComponent(range)}`)
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || r.status)
      step(); conn.ydoc.transact(() => { m.set('body', j.markdown); m.set('source', `${id}!${range.toUpperCase()}`) }); step()
      renderInspector(true)
      const st2 = insp.querySelector('[data-sheetstat]'); if (st2) st2.textContent = 'Übernommen. Erneut klicken holt die aktuellen Werte.'
    } catch (err) { st.textContent = 'Ging nicht: ' + err.message }
  }

  function select (id, keepPicked) {
    if (id !== current) { step(); if (editing) endEditing(); selEl = null; target = null }
    current = id
    if (!keepPicked) { picked = [id]; anchor = id }
    conn.awareness.setLocalStateField('focus', { slide: id })
    const m = find(id); if (m) ctx.setQuote(m.get('title') || '', `slide:${id}`)
    renderRail(); renderStage(); renderInspector(true); renderNotes(); syncRibbon()
    rail.querySelector('.thumb.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  const all = () => {
    if (current && !find(current)) current = list()[0]?.get('id') || null
    if (!current && list().length) current = list()[0].get('id')
    picked = picked.filter(id => find(id))
    renderRail(); renderStage(); renderInspector(); renderNotes(); syncRibbon()
  }
  function renderNotes () {
    const m = cur()
    notes.disabled = !m
    if (document.activeElement !== notes) notes.value = m?.get('notes') || ''
  }
  notes.addEventListener('input', () => { const m = cur(); if (m) m.set('notes', notes.value) })
  notes.addEventListener('focus', step)
  notes.addEventListener('blur', step)

  insp.addEventListener('input', e => {
    const tk = e.target.dataset.t
    if (tk) {
      conn.ydoc.transact(() => {
        themeMap.set(tk, e.target.type === 'checkbox' ? e.target.checked : e.target.value)
        // ältere Sätze: Datum gelöscht heißt weiter „fester Text“, nicht plötzlich automatisch
        if (tk === 'date') themeMap.set('dateMode', 'fest')
        if (tk === 'font' || COLOR_FIELDS.some(([k]) => k === tk)) themeMap.set('preset', 'eigen') // eigene Farben/Schrift
      })
      return
    }
    const m = cur(); if (!m) return
    const ek = e.target.dataset.e
    if (ek) {
      const v = e.target.type === 'number' ? Number(e.target.value) : e.target.value
      if (e.target.type === 'number' && !Number.isFinite(v)) return
      setEls(m, a => a.map(x => x.id === selEl ? { ...x, [ek]: v } : x), e.target.type === 'color' || e.target.type === 'number')
      if (ek === 'type' || e.target.tagName === 'SELECT') renderInspector(true)
      return
    }
    const nk = e.target.dataset.none
    if (nk) {
      const def = nk === 'fill' ? (getEls(m).find(x => x.id === selEl)?.type === 'text' ? '#ffffff' : '') : (theme.fg)
      setEls(m, a => a.map(x => x.id === selEl ? { ...x, [nk]: e.target.checked ? 'none' : def } : x))
      renderInspector(true)
      return
    }
    const f = e.target.dataset.f
    if (!f) return
    if (f === 'hidden') { step(); m.set('hidden', e.target.checked); step(); return }
    m.set(f, e.target.value)
  })
  // Farb- und Zahlenfelder: ein Rückgängig-Schritt je Änderung
  insp.addEventListener('change', e => { if (e.target.dataset.e) step() })
  insp.addEventListener('click', e => {
    const tb = e.target.closest('[data-tab]')?.dataset.tab
    if (tb) { tab = tb; renderInspector(true); return }
    if (e.target.closest('[data-inspx]')) { inspOffen(false); T('#inspbtn').focus(); return }
    const pr = e.target.closest('[data-preset]')?.dataset.preset
    if (pr) { step(); const n = applyPreset(themeMap.toJSON(), pr); conn.ydoc.transact(() => { for (const [k, v] of Object.entries(n)) themeMap.set(k, v) }); step(); return }
    const m = cur()
    const lay = e.target.closest('[data-layout]')?.dataset.layout
    if (lay && m) {
      step()
      conn.ydoc.transact(() => {
        m.set('layout', lay)
        if (EXAMPLES[lay] && !String(m.get('body') || '').replace(/^[-\s]*$/, '')) m.set('body', EXAMPLES[lay])
      })
      step(); renderInspector(true)
      return
    }
    const z = e.target.closest('[data-z]')?.dataset.z; if (z) { elAction(z); return }
    const ea = e.target.closest('[data-eact]')?.dataset.eact
    if (ea === 'replace') { replacing = true; elImg.click(); return }
    if (ea) { elAction(ea); return }
    const au = e.target.closest('[data-auto]')?.dataset.auto
    if (au && m) { setEls(m, a => a.map(x => x.id === selEl ? { ...x, [au]: '' } : x)); renderInspector(true); return }
    const act = e.target.closest('[data-act]')?.dataset.act
    if (act === 'klasse') { klasse.oeffne(); return }
    if (['logo-del', 'logo2-del', 'logoInv-del'].includes(act)) { themeMap.set(act.slice(0, -4), ''); return }
    if (act === 'from-sheet') { fromSheet(); return }
    if (act === 'dup') { picked = [current]; duplicateSlides(); return }
    if (act === 'del') { picked = [current]; deleteSlides() }
  })
  // „Bild ersetzen“ nutzt dieselbe Dateiauswahl wie „Bild einfügen“
  let replacing = false
  // Bild hochladen (Layout „Bild“ und Logo): landet unter /media (inhaltsadressiert)
  insp.addEventListener('change', async e => {
    if (!e.target.matches('[data-upload]')) return
    const logoKey = ['logo', 'logo2', 'logoInv'].includes(e.target.dataset.upload) ? e.target.dataset.upload : ''
    const forLogo = !!logoKey
    const f = e.target.files?.[0]; const m = forLogo ? themeMap : cur()
    const st = e.target.closest('[data-logo], .inspector')?.querySelector('[data-upstat]') || insp.querySelector('[data-upstat]')
    if (!f || !m) return
    st.textContent = 'Wird hochgeladen …'
    try {
      const url = await uploadImage(f)
      if (!url) throw new Error('keine Adresse erhalten')
      step()
      // Galerie: Bild als neue Kachel ans Ende der Liste
      if (e.target.dataset.upload === 'tile') m.set('body', `${String(m.get('body') || '').replace(/\s+$/, '')}\n- ![](${url})`.replace(/^\n/, ''))
      else m.set(forLogo ? logoKey : 'image', url)
      step(); st.textContent = ''; renderInspector(true)
    } catch (err) { st.textContent = 'Hochladen fehlgeschlagen: ' + err.message }
    e.target.value = ''
  })

  for (const ev of ['stack-item-added', 'stack-item-popped', 'stack-cleared']) undo.on(ev, () => syncRibbon())

  // ---------- Tastatur auf der ganzen Seite ----------
  const inField = t => t?.closest?.('input, textarea, select, [contenteditable], dialog')
  let pasteSeen = false
  const keys = e => {
    if (!work.isConnected || document.querySelector('.present') || menu) return
    const mod = e.metaKey || e.ctrlKey
    const k = e.key.toLowerCase()
    if (mod && e.shiftKey && k === 'm') { e.preventDefault(); addSlide('text'); return }
    if (e.key === 'F5' || (mod && e.key === 'Enter')) { e.preventDefault(); present(false, e.shiftKey ? 0 : null); return }
    if (inField(e.target)) return
    if (mod && k === 'z') { e.preventDefault(); (e.shiftKey ? undo.redo() : undo.undo()); renderInspector(true); return }
    if (mod && k === 'y') { e.preventDefault(); undo.redo(); renderInspector(true); return }
    if (mod && e.shiftKey && (e.key === '>' || e.key === '<' || e.key === '.' || e.key === ',')) { e.preventDefault(); applyBox(e.key === '>' || e.key === '.' ? 'bigger' : 'smaller'); return }
    const inRail = rail.contains(e.target)
    if (mod && (k === 'c' || k === 'x')) {
      if (selEl && !inRail) { copyEl(); if (k === 'x') elAction('del') } else { copySlides(); if (k === 'x') deleteSlides() }
      e.preventDefault(); return
    }
    if (mod && k === 'v') {
      // Erst das paste-Ereignis abwarten (Bilder, Text von außen); kommt keins, die eigene Ablage nehmen
      pasteSeen = false
      setTimeout(() => { if (!pasteSeen) pasteClip(readClip()) }, 60)
      return
    }
    if (!selEl || inRail) return
    const m = cur(); const el = getEls(m).find(x => x.id === selEl); if (!el) return
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); elAction('del'); return }
    if (mod && k === 'd') { e.preventDefault(); elAction('dup'); return }
    if (e.key === 'Escape') { e.preventDefault(); selectEl(null); return }
    if (e.key === 'Enter' && !mod) { e.preventDefault(); editElText(selEl); return }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (d) {
      e.preventDefault()
      const s = e.shiftKey ? 20 : 2
      setEls(m, a => a.map(x => x.id === selEl ? { ...x, x: x.x + d[0] * s, y: x.y + d[1] * s } : x))
      stage.querySelector(`.el[data-el="${cssId(selEl)}"]`)?.focus({ preventScroll: true })
    }
  }
  document.addEventListener('keydown', keys)
  // Von außen einfügen: Bild → Bildelement, Text → Textfeld; eigene Kopien von Folien/Elementen
  const onPaste = e => {
    if (!work.isConnected || document.querySelector('.present') || inField(e.target)) return
    pasteSeen = true
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'))
    if (f && cur()) { e.preventDefault(); insertImageFile(f); return }
    const c = readClip(); const text = e.clipboardData?.getData('text/plain') || ''
    if (c && (Date.now() - c.at < 3_600_000) && (!text.trim() || text === c.text)) { e.preventDefault(); pasteClip(c); return }
    if (text.trim() && cur()) { e.preventDefault(); insertEl('text', { text: text.trim().slice(0, 5000) }); endEditing() }
  }
  document.addEventListener('paste', onPaste)
  // Beim Kopieren auch reinen Text in die Ablage (für andere Programme); die eigene Ablage merkt sich den Text
  const onCopy = e => {
    if (!work.isConnected || inField(e.target) || document.querySelector('.present')) return
    const c = readClip(); if (!c) return
    const text = c.els ? c.els.map(x => x.text || '').join('\n') : (c.slides || []).map(s => s.title || '').join('\n')
    try { e.clipboardData.setData('text/plain', text || ' '); e.preventDefault(); writeClip({ ...c, text: text || ' ' }) } catch {}
  }
  document.addEventListener('copy', onCopy)
  document.addEventListener('cut', onCopy)

  // ---------- PDF ----------
  const pptxBtn = T('#pptx')
  if (pptxBtn) {
    pptxBtn.onclick = async () => {
      T('.dropdown[open]')?.removeAttribute('open')
      const label = pptxBtn.textContent
      pptxBtn.disabled = true; pptxBtn.textContent = 'Wird erstellt …'
      try { await cfg.exportPptx() } catch (err) { alert('PowerPoint-Export fehlgeschlagen: ' + err.message) } finally { pptxBtn.disabled = false; pptxBtn.textContent = label }
    }
  }
  const pdfBtn = T('#pdf')
  if (pdfBtn) {
    pdfBtn.onclick = () => {
      T('.dropdown')?.removeAttribute('open')
      const w = window.open('', '_blank')
      if (!w) { alert('Das Druckfenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.'); return }
      const css = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => `<link rel="stylesheet" href="${esc(l.href)}">`).join('')
      // ausgeblendete Folien gehören nicht ins PDF
      const shown = list().map((m, j) => [m, j]).filter(([m]) => !m.get('hidden'))
      w.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(cfg.title || 'Folien')}</title>${css}
        <style>@page{size:13.333in 7.5in;margin:0}html,body{margin:0;background:#fff}.pdf-page{width:13.333in;height:7.5in;break-after:page;overflow:hidden}.pdf-page .slide{width:100%;height:100%}.pdf-hint{font:14px system-ui;padding:12px;background:#fffbe6}@media print{.pdf-hint{display:none}}</style></head>
        <body><div class="pdf-hint">Im Druckdialog „Als PDF sichern“ wählen. Hintergrundgrafiken einschalten, falls Farben fehlen.</div>${shown.map(([m, j]) => `<div class="pdf-page">${rs(m.toJSON(), j)}</div>`).join('')}</body></html>`)
      w.document.close()
      const ready = () => Promise.all([...w.document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }))).then(() => w.document.fonts?.ready)
      w.addEventListener('load', () => ready().then(() => { w.focus(); w.print() }))
    }
  }

  // Gliederung → Foliensatz: Stichpunkte einfügen, Vorschau sehen, Folien anhängen oder ersetzen
  ribbon.querySelector('#outline').onclick = e => {
    e.target.closest('details')?.removeAttribute('open')
    const dlg = document.createElement('dialog')
    dlg.className = 'outline-dlg'
    dlg.setAttribute('aria-labelledby', 'outline-h')
    dlg.innerHTML = `<form method="dialog" class="stack">
      <h2 id="outline-h">Folien aus einer Gliederung</h2>
      <p class="muted small">Überschriften (# Titel, ## Folie) oder Stichpunkte einfügen. Unterpunkte werden zum Inhalt. Das Layout wird passend gewählt: „## 87 %“ wird eine große Zahl, „- 2025: …“ ein Zeitstrahl, „- **Titel** Text“ Karten, „- Name: 12“ ein Diagramm, „&gt; …“ ein Zitat, „---“ teilt in zwei Spalten. „Notiz: …“ landet in den Notizen.</p>
      <label>Gliederung<textarea id="outline-src" rows="12" class="mono-area" placeholder="# Titel des Vortrags&#10;Untertitel&#10;&#10;## Erste Folie&#10;- Punkt eins&#10;- Punkt zwei"></textarea></label>
      <p id="outline-prev" class="muted small" aria-live="polite">Noch keine Folien.</p>
      <fieldset class="outline-mode"><legend class="small">Bestehende Folien</legend>
        <label class="small"><input type="radio" name="mode" value="append" checked> Neue Folien anhängen</label>
        <label class="small"><input type="radio" name="mode" value="replace"> Alle Folien ersetzen</label></fieldset>
      <div class="row"><button class="btn primary" value="ok" id="outline-ok" disabled>Folien erstellen</button><button class="btn" value="cancel" formnovalidate>Abbrechen</button></div>
    </form>`
    document.body.append(dlg)
    const src = dlg.querySelector('#outline-src'); const prev = dlg.querySelector('#outline-prev'); const ok = dlg.querySelector('#outline-ok')
    let made = []
    src.oninput = () => {
      made = outlineToSlides(src.value)
      ok.disabled = !made.length
      prev.textContent = made.length ? `${made.length} Folie${made.length === 1 ? '' : 'n'}: ${made.map(x => LNAME[x.layout] || x.layout).join(', ')}` : 'Noch keine Folien.'
    }
    dlg.addEventListener('close', () => {
      if (dlg.returnValue === 'ok' && made.length) {
        const replace = dlg.querySelector('input[name=mode]:checked')?.value === 'replace'
        if (!replace || list().length <= 1 || confirm(`Alle ${list().length} Folien ersetzen? Rückgängig geht mit ${KM}Z.`)) {
          step()
          const ms = made.map(x => toMap({ id: newId(), ...x }))
          conn.ydoc.transact(() => { if (replace) slides.delete(0, slides.length); slides.insert(slides.length, ms) })
          step()
          select(ms[0].get('id'))
        }
      }
      dlg.remove()
    })
    dlg.showModal()
    src.focus()
  }

  // ---------- Präsentieren ----------
  // Vollbild im Hauptfenster; mit Referentenansicht zusätzlich ein zweites Fenster mit aktueller und nächster Folie,
  // Notizen, Zeit. Ausgeblendete Folien werden übersprungen. B/W: schwarzer/weißer Bildschirm.
  function present (withPresenter, startAt = null) {
    if (document.querySelector('.present')) return
    endEditing()
    const ov = document.createElement('div')
    ov.className = 'present'
    document.body.append(ov)
    const vis = () => list().map((m, j) => [m, j]).filter(([m]) => !m.get('hidden'))
    let i = startAt ?? Math.max(0, vis().findIndex(([m]) => idx(m.get('id')) >= idx(current)))
    const started = Date.now()
    let pw = null; let tick = null; let blank = ''; let lastShown = null
    const fmt = ms => { const t = Math.floor(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }
    const show = () => {
      const v = vis(); const n = v.length
      i = Math.max(0, Math.min(i, n - 1))
      const [m, j] = v[i] || []
      const s = m?.toJSON()
      const changed = lastShown !== s?.id
      ov.innerHTML = s ? `${rs(s, j)}<div class="pnr">${i + 1} / ${n}</div>${blank ? `<div class="pblank ${blank}"></div>` : ''}` : '<p class="pend">Keine sichtbaren Folien.</p>'
      if (changed && theme.transition !== 'none') ov.querySelector('.slide')?.classList.add(`tr-${theme.transition}`)
      lastShown = s?.id
      if (pw && !pw.closed) {
        const nx = v[i + 1]
        const d = pw.document
        d.getElementById('cur').innerHTML = s ? rs(s, j) : ''
        d.getElementById('next').innerHTML = nx ? rs(nx[0].toJSON(), nx[1]) : '<p class="muted">Ende</p>'
        d.getElementById('notes').innerHTML = s?.notes ? md(s.notes) : '<p class="muted">Keine Notizen.</p>'
        d.getElementById('pos').textContent = `${i + 1} / ${n}`
      }
    }
    const go = d => { blank = ''; i = Math.max(0, Math.min(i + d, vis().length - 1)); show() }
    const key = e => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(e.key)) { e.preventDefault(); go(1) }
      if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(e.key)) { e.preventDefault(); go(-1) }
      if (e.key === 'Home') { i = 0; show() }
      if (e.key === 'End') { i = vis().length - 1; show() }
      if (e.key === 'b' || e.key === 'B' || e.key === '.') { blank = blank === 'black' ? '' : 'black'; show() }
      if (e.key === 'w' || e.key === 'W' || e.key === ',') { blank = blank === 'white' ? '' : 'white'; show() }
      if (e.key === 'Escape') close()
    }
    const close = () => {
      document.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fsOff); slides.unobserveDeep(show); themeMap.unobserve(show); clearInterval(tick); ov.remove()
      if (pw && !pw.closed) pw.close()
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      const id = vis()[i]?.[0]?.get('id'); if (id) select(id)
    }
    ov.onclick = e => go(e.clientX > innerWidth / 3 ? 1 : -1)
    document.addEventListener('keydown', key)
    slides.observeDeep(show)
    themeMap.observe(show)
    if (withPresenter) {
      pw = window.open('', 'collabhub-referent', 'width=1100,height=720')
      if (pw) {
        const css = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => `<link rel="stylesheet" href="${esc(l.href)}">`).join('')
        pw.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Referentenansicht · ${esc(cfg.title || '')}</title>${css}</head>
          <body class="presenter"><div class="pv-main"><div class="pv-label">Jetzt</div><div id="cur"></div></div>
          <aside class="pv-side"><div class="pv-label">Als Nächstes</div><div id="next" class="pv-next"></div>
          <div class="pv-label">Notizen</div><div id="notes" class="pv-notes"></div></aside>
          <footer class="pv-bar"><button class="btn small" id="prev">← Zurück</button><button class="btn small primary" id="fwd">Weiter →</button>
          <span id="pos" class="pv-pos"></span><span class="spacer"></span><span class="pv-time" title="Seit Beginn">⏱ <b id="timer">0:00</b></span><span class="pv-clock" id="clock"></span>
          <button class="btn small" id="reset" title="Zeit neu starten">↺</button><button class="btn small danger" id="end">Beenden</button></footer></body></html>`)
        pw.document.close()
        let t0 = started
        const d = pw.document
        d.getElementById('prev').onclick = () => go(-1)
        d.getElementById('fwd').onclick = () => go(1)
        d.getElementById('reset').onclick = () => { t0 = Date.now() }
        d.getElementById('end').onclick = close
        pw.addEventListener('keydown', key)
        pw.addEventListener('beforeunload', () => { pw = null })
        tick = setInterval(() => {
          if (!pw || pw.closed) return
          d.getElementById('timer').textContent = fmt(Date.now() - t0)
          d.getElementById('clock').textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
        }, 500)
      } else alert('Das zweite Fenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.')
    }
    show()
    // Esc beendet im Vollbild zuerst das Vollbild (die Taste kommt dann nicht an): dann auch die Präsentation
    const fsOff = () => { if (!document.fullscreenElement) { document.removeEventListener('fullscreenchange', fsOff); if (ov.isConnected) close() } }
    if (!cfg.embed) ov.requestFullscreen?.().then(() => document.addEventListener('fullscreenchange', fsOff)).catch(() => {})
  }
  T('#present').onclick = () => present(false)
  T('#fromstart')?.addEventListener('click', e => { e.target.closest('details')?.removeAttribute('open'); present(false, 0) })
  T('#presenter')?.addEventListener('click', e => { e.target.closest('details')?.removeAttribute('open'); present(true) })

  // Größe der Bühne geändert: Auswahlrahmen neu setzen
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => drawSel()).observe(stage)

  slides.observeDeep(all)
  slides.observeDeep(() => ctx.refreshComments?.())
  themeMap.observe(() => { theme = normalizeTheme(themeMap.toJSON()); klasse.zeige(); renderRail(); renderStage(); renderInspector() })
  conn.provider.on('sync', () => { theme = normalizeTheme(themeMap.toJSON()); klasse.zeige(); all() })
  ctx.onPresence(ps => {
    const next = ps.filter(p => !p.self && p.focus?.slide)
    if (JSON.stringify(next.map(p => [p.name, p.focus.slide])) !== JSON.stringify(peers.map(p => [p.name, p.focus.slide]))) { peers = next; renderRail() }
  })
  ctx.reveal = q => { const m = list().find(x => x.get('title') === q); if (m) select(m.get('id')) }
  // Kommentare hängen an der Folien-ID: Titeländerungen oder Umsortieren lösen sie nicht mehr
  ctx.anchorLabel = (a, quote) => {
    const id = String(a).replace(/^slide:/, ''); const i = idx(id)
    return i < 0 ? `Folie gelöscht${quote ? ` („${quote.slice(0, 60)}“)` : ''}` : `Folie ${i + 1}${list()[i].get('title') ? `: ${String(list()[i].get('title')).slice(0, 80)}` : ''}`
  }
  ctx.revealAnchor = a => { const id = String(a).replace(/^slide:/, ''); if (find(id)) select(id) }
  ctx.onComments = () => renderRail()
  ctx.onCommented = () => { const m = cur(); if (m) ctx.setQuote(m.get('title') || '', `slide:${current}`) }
  ctx.describe = data => { try { return JSON.parse(data).map((s, i) => `${i + 1}. ${s.title}\n${s.body || ''}${(s.els || []).filter(e => e.text).map(e => `\n${e.text}`).join('')}`).join('\n\n') } catch { return data } }
  all()
}
