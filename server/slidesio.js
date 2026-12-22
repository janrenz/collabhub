// Folien als PowerPoint exportieren und importieren.
// Export: PPTX-Renderer aus Cloudflare OS (Apache-2.0, server/vendor/cf-pptx.js), unsere Layouts als Blöcke.
// Import: wie in nod (n8n, Apache-2.0) die pptx entpacken und Texte je Platzhalter lesen.
import { Readable } from 'node:stream'
import { readFileSync } from 'node:fs'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { checkZip, publicGet } from './guard.js'
import { deckToPptx } from './vendor/cf-pptx.js'
import { localMedia } from './media.js'
import { normalizeTheme, themeFromOoxml, themeDate, FONTS, markeTon } from '../shared/theme.js'
import { klasseText, stufeOf, platzFolien, FUSS_NEBEN_MARKE, MARKE, FELD } from '../shared/klassifizierung.js'
import { FWU_MONO, FWU_MEDIUM } from '../shared/fwuschrift.js'
import { mitDatum, markiert, pptxDatumsfelder } from '../shared/datum.js'
import { parseTable, parseItems, parseSeries, parseTiles, mix } from '../shared/slidedata.js'
import { withCharts, CHART_MARK, PPTX_CHARTS } from './pptxchart.js'
import { kpiOf } from '../shared/analysis.js'
import { normalizeEls, normalizeFmt, safeSrc } from '../shared/slideels.js'

const W = 1200; const H = 675; const M = 80

// Markdown grob zu Text: Stichpunkte als Zeilen, Hervorhebungen weg
function plain (md = '') {
  return String(md).replace(/\r/g, '').split('\n').map(l => l
    .replace(/^\s{0,3}#{1,6}\s+/, '')
    .replace(/^\s*[-*+]\s+/, '')
    .replace(/^\s*\d+[.)]\s+/, '')
    .replace(/\*\*(.+?)\*\*|__(.+?)__/g, '$1$2')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')).join('\n').trim()
}
const isList = md => String(md || '').split('\n').filter(l => l.trim()).every(l => /^\s*([-*+]|\d+[.)])\s+/.test(l))

async function imageData (url) {
  const own = localMedia(url)
  if (own) return /^image\/(png|jpeg)$/.test(own.type) ? `data:${own.type};base64,${own.data.toString('base64')}` : null
  if (!/^https:\/\//i.test(url || '')) return null
  try {
    // Keine Weiterleitungen, nur öffentliche Hosts, Verbindung genau zur geprüften Adresse (SSRF, Audit #10 und #77)
    const r = await publicGet(url, { timeout: 6000, maxBytes: 8_000_000 })
    if (!r || r.status < 200 || r.status > 299 || !/^image\/(png|jpeg)$/.test(r.type)) return null
    return `data:${r.type};base64,${r.body.toString('base64')}`
  } catch { return null }
}

function bodyBlocks (md, x, y, w, h, th, f = {}) {
  if (!String(md || '').trim()) return []
  // Stichpunkte als Text mit „•“: größer und in unserer Farbe statt der festen Liste des Renderers
  const text = isList(md)
    ? String(md).split('\n').filter(l => l.trim()).map(l => `${'    '.repeat(Math.floor((/^\s*/.exec(l)[0].length) / 2))}•  ${plain(l)}`).join('\n')
    : plain(md)
  return [{ type: 'text', x, y, w, h, props: { text, fontSize: Math.round((w < 700 ? 24 : 28) * (f.size || 1)), lineHeight: 1.5, color: f.color || th.fg, fontFamily: th.ff, ...(f.align ? { align: f.align } : {}) } }]
}

// th: geprüftes Design (shared/theme.js) plus ff = Schriftname für PowerPoint
async function slideBlocks (s, th) {
  const t = s.title || ''
  const ff = th.ff
  const bar = { type: 'shape', x: 0, y: 0, w: W, h: 10, props: { kind: 'rect', fill: th.accent } }
  // fmt: Größe (Faktor), Farbe und Ausrichtung je Feld wie im Editor
  const fm = normalizeFmt(s.fmt); const ft = fm.title || {}
  const title = (y, fontSize, extra = {}) => t ? [{ type: ft.align ? 'text' : 'title', x: M, y, w: W - 2 * M, props: { text: t, fontSize: Math.round(fontSize * (ft.size || 1)), weight: 650, color: th.fg, fontFamily: ff, ...extra, ...(ft.color ? { color: ft.color } : {}), ...(ft.align ? { align: ft.align } : {}) } }] : []
  const body = (md, x, y, w, h, field = 'body') => bodyBlocks(md, x, y, w, h, th, fm[field] || {})
  switch (s.layout) {
    // wie in der Oberfläche: Titelfolie und Kapitel in den Farben des Designs
    case 'title': case 'titlenude': case 'end': return [...title(240, 64, { color: th.titleFg }), ...(s.body ? [{ type: 'subtitle', x: M, y: 400, w: W - 2 * M, props: { text: plain(s.body), fontSize: 26, color: th.titleFg, fontFamily: ff } }] : [])]
    case 'section': case 'sectionimg': case 'sectionnude': return [{ type: 'shape', x: M, y: 250, w: 80, h: 8, props: { kind: 'rect', fill: th.sectionFg } }, ...title(280, 54, { color: th.sectionFg })]
    case 'two': return [bar, ...title(56, 40), ...body(s.body, M, 170, 500, 440), ...body(s.body2, 620, 170, 500, 440, 'body2')]
    case 'quote': return [bar, { type: 'text', x: M + 40, y: 180, w: W - 2 * M - 80, props: { text: `„${plain(s.body)}“`, fontSize: 38, lineHeight: 1.3, color: th.fg, fontFamily: ff } }, ...(t ? [{ type: 'subtitle', x: M + 40, y: 470, w: W - 2 * M - 80, props: { text: `– ${t}`, fontSize: 22, color: th.fg, fontFamily: ff } }] : [])]
    case 'number': return [bar, ...title(150, 120, { color: th.accent }), ...body(s.body, M, 360, W - 2 * M, 220)]
    case 'image': case 'imagetext': case 'imagebox': {
      const src = await imageData(s.image)
      return [bar, ...title(40, 36), src ? { type: 'image', x: M, y: 120, w: W - 2 * M, h: 460, props: { src, fit: 'contain', alt: plain(s.body) || t } } : { type: 'box', x: M, y: 120, w: W - 2 * M, h: 460, props: { title: 'Bild', body: s.image || '' } }, ...(s.body ? [{ type: 'subtitle', x: M, y: 600, w: W - 2 * M, props: { text: plain(s.body), fontSize: 18, color: th.fg, fontFamily: ff } }] : [])]
    }
    case 'table': return [bar, ...title(56, 40), ...tableBlocks(s.body, th)]
    // Platzhalter, den withCharts durch ein echtes PowerPoint-Diagramm ersetzt
    case 'chart': {
      const data = parseSeries(s.body)
      // Kennzahl: als Text (große Zahl, Veränderung), kein PowerPoint-Diagramm
      const k = s.chart === 'kpi' && !data.error ? kpiOf(data) : null
      if (k) {
        const fmt = v => v.toLocaleString('de-DE', { maximumFractionDigits: 2 })
        const d = k.delta == null ? '' : `${k.delta > 0 ? '▲ +' : k.delta < 0 ? '▼ ' : '● '}${fmt(k.delta)}${k.pct != null && Number.isFinite(k.pct) ? ` (${k.pct > 0 ? '+' : ''}${fmt(Math.round(k.pct * 10) / 10)} %)` : ''} ggü. ${k.beforeLabel}`
        return [bar, ...title(56, 40),
          { type: 'text', x: M, y: 190, w: W - 2 * M, props: { text: `${k.name} · ${k.label}`, fontSize: 22, color: th.fg, fontFamily: ff, align: 'center' } },
          { type: 'text', x: M, y: 250, w: W - 2 * M, props: { text: fmt(k.value), fontSize: 120, weight: 700, color: th.accent, fontFamily: ff, align: 'center' } },
          ...(d ? [{ type: 'text', x: M, y: 450, w: W - 2 * M, props: { text: d, fontSize: 24, color: k.delta > 0 ? '#2a9d78' : k.delta < 0 ? '#e5484d' : th.fg, fontFamily: ff, align: 'center' } }] : [])]
      }
      return [bar, ...title(56, 40), data.error ? { type: 'box', x: M, y: 150, w: W - 2 * M, h: 450, props: { title: 'Diagramm', body: data.error } } : { type: 'shape', x: M, y: 150, w: W - 2 * M, h: 460, props: { kind: 'rect', fill: CHART_MARK } }]
    }
    case 'cards': return [bar, ...title(56, 40), ...cardBlocks(s.body, th)]
    case 'timeline': return [bar, ...title(56, 40), ...timelineBlocks(s.body, th)]
    case 'blank': return []
    default: return [bar, ...title(56, 40), ...body(s.body, M, 170, W - 2 * M, 440)]
  }
}

const txt = (x, y, w, h, text, th, extra = {}) => ({ type: 'text', x, y, w, h, props: { text, fontSize: 18, lineHeight: 1.3, color: th.fg, fontFamily: th.ff, ...extra } })

// Tabelle: Kopfzeile in Akzent-Tönung, dünne Linien zwischen den Zeilen
function tableBlocks (md, th) {
  const rows = parseTable(md)
  if (!rows) return bodyBlocks(md, M, 170, W - 2 * M, 440, th)
  const top = 160; const avail = 470
  const rh = Math.min(64, Math.floor(avail / rows.length)); const cw = (W - 2 * M) / rows[0].length
  const fs = Math.max(11, Math.min(22, Math.round(rh * 0.36)))
  const out = [{ type: 'shape', x: M, y: top, w: W - 2 * M, h: rh, props: { kind: 'rect', fill: mix(th.accent, th.bg, 0.22) } },
    { type: 'shape', x: M, y: top + rh - 3, w: W - 2 * M, h: 3, props: { kind: 'rect', fill: th.accent } }]
  rows.forEach((r, i) => {
    const y = top + i * rh
    if (i > 1) out.push({ type: 'shape', x: M, y, w: W - 2 * M, h: 1, props: { kind: 'rect', fill: mix(th.fg, th.bg, 0.15) } })
    r.forEach((c, j) => out.push(txt(M + j * cw + 12, y + Math.max(4, (rh - fs * 1.4) / 2), cw - 24, rh - 8, plain(c), th, { fontSize: fs, ...(i === 0 ? { weight: 650 } : {}) })))
  })
  return out
}

// Karten im Raster (wie im Editor: 1–3 nebeneinander, 4 als 2×2, 7–8 als 4×2)
function cardBlocks (md, th) {
  const items = parseItems(md, 'cards')
  if (!items.length) return []
  const n = items.length
  const cols = n === 1 ? 1 : n === 2 || n === 4 ? 2 : n >= 7 ? 4 : 3
  const rowsN = Math.ceil(n / cols); const gap = 24
  const top = 160; const avail = 450
  const cw = (W - 2 * M - gap * (cols - 1)) / cols; const ch = Math.min(210, (avail - gap * (rowsN - 1)) / rowsN)
  const y0 = top + (avail - (ch * rowsN + gap * (rowsN - 1))) / 2
  const small = cols >= 4
  return items.flatMap((it, i) => {
    const x = M + (i % cols) * (cw + gap); const y = y0 + Math.floor(i / cols) * (ch + gap)
    return [
      { type: 'shape', x, y, w: cw, h: ch, props: { kind: 'rect', fill: mix(th.accent, th.bg, 0.14), radius: 14 } },
      { type: 'shape', x, y, w: cw, h: 6, props: { kind: 'rect', fill: th.accent } },
      txt(x + 22, y + 24, cw - 44, 40, plain(it.title), th, { fontSize: small ? 18 : 26, weight: 650 }),
      ...(it.text ? [txt(x + 22, y + (small ? 60 : 72), cw - 44, ch - (small ? 76 : 90), plain(it.text), th, { fontSize: small ? 14 : 20, lineHeight: 1.4 })] : [])
    ]
  })
}

// Zeitstrahl: Linie in Akzentfarbe, Punkte, darüber das Datum, darunter der Text
function timelineBlocks (md, th) {
  const items = parseItems(md, 'timeline')
  if (!items.length) return []
  const mid = 390; const n = items.length; const cw = (W - 2 * M) / n
  const out = [{ type: 'shape', x: M, y: mid - 3, w: W - 2 * M, h: 6, props: { kind: 'rect', fill: th.accent, radius: 3 } }]
  items.forEach((it, i) => {
    const x = M + i * cw
    out.push({ type: 'shape', x, y: mid - 13, w: 26, h: 26, props: { kind: 'ellipse', fill: th.bg, stroke: th.accent, strokeWidth: 6 } })
    if (it.title) out.push(txt(x, mid - 70, cw - 16, 44, plain(it.title), th, { fontSize: n > 5 ? 20 : 26, weight: 650 }))
    if (it.text) out.push(txt(x, mid + 30, cw - 16, 170, plain(it.text), th, { fontSize: n > 5 ? 14 : 18, lineHeight: 1.35 }))
  })
  return out
}

// Freie Elemente (Textfelder, Bilder, Formen, Linien, Pfeile) in der Reihenfolge der Ebenen
const mdLines = md => isList(md)
  ? String(md).split('\n').filter(l => l.trim()).map(l => `${'    '.repeat(Math.floor((/^\s*/.exec(l)[0].length) / 2))}•  ${plain(l)}`).join('\n')
  : plain(md)
export async function elBlocks (els, th, fg) {
  const out = []
  for (const e of normalizeEls(els)) {
    if (e.type === 'line' || e.type === 'arrow') {
      out.push({ type: 'arrow', props: { x1: e.x, y1: e.y, x2: e.x + e.w, y2: e.y + e.h, color: e.stroke || fg, width: e.sw, noHead: e.type === 'line' } })
      continue
    }
    if (e.type === 'image') {
      const src = safeSrc(e.src) ? await imageData(e.src) : null
      if (src) out.push({ type: 'image', x: e.x, y: e.y, w: e.w, h: e.h, props: { src, fit: e.fit, alt: e.alt || 'Bild' } })
      continue
    }
    const fill = e.fill === 'none' ? null : (e.fill || th.accent)
    const stroke = e.stroke && e.stroke !== 'none' ? e.stroke : null
    if (fill || stroke) out.push({ type: 'shape', x: e.x, y: e.y, w: e.w, h: e.h, props: { kind: e.type === 'ellipse' ? 'ellipse' : 'rect', fill: fill || undefined, stroke: stroke || undefined, strokeWidth: stroke ? e.sw : undefined, radius: e.type === 'round' ? e.radius : 0 } })
    const text = mdLines(e.text)
    if (text) {
      // Vertikale Lage grob schätzen (Zeilen × Zeilenhöhe), die Box selbst ist oben verankert
      const lines = text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length * e.size * 0.5 / Math.max(40, e.w - 24))), 0)
      const th2 = Math.min(e.h, lines * e.size * 1.3 + 12)
      const y = e.valign === 'middle' ? e.y + (e.h - th2) / 2 : e.valign === 'bottom' ? e.y + e.h - th2 : e.y
      out.push({ type: 'text', x: e.x + 8, y, w: Math.max(20, e.w - 16), h: th2, props: { text, fontSize: e.size, lineHeight: 1.3, color: e.color || fg, align: e.align, fontFamily: th.ff } })
    }
  }
  return out
}

// Platz der Klassifizierung (1280er Maße): ohne Master hat PowerPoint einen etwas schmaleren Rand und eine tiefere Fußzeile
const markePlatz = (th, layout) => { const p = platzFolien(th, layout); return th.master ? p : { x: p.x === 102 ? M * 1280 / W : p.x, y: p.y + 5 } }
// Wiederkehrende Teile wie auf einer Masterfolie: Logo, Fußzeile, Foliennummer
function masterBlocks (th, logoSrc, layout, nr, total) {
  const fg = layout === 'title' || layout === 'end' ? th.titleFg : layout === 'section' ? th.sectionFg : th.fg
  const out = []
  if (logoSrc) {
    const lw = 200; const lh = 70
    const x = th.logoPos.endsWith('l') ? 40 : W - 40 - lw
    const y = th.logoPos.startsWith('t') ? 26 : H - 26 - lh
    out.push({ type: 'image', x, y, w: lw, h: lh, props: { src: logoSrc, fit: 'contain', alt: 'Logo' } })
  }
  const left = th.klasse ? (markePlatz(th, layout).x + FUSS_NEBEN_MARKE) * W / 1280 : logoSrc && th.logoPos === 'bl' ? 260 : M
  const right = logoSrc && th.logoPos === 'br' ? W - 260 : W - M
  if (th.footer) out.push({ type: 'text', x: left, y: H - 50, w: Math.max(200, right - left - 140), h: 30, props: { text: th.footer.toUpperCase(), fontSize: 14, color: fg, fontFamily: th.ff } })
  if (th.numbers) out.push({ type: 'text', x: right - 120, y: H - 50, w: 120, h: 30, props: { text: `${nr} / ${total}`, fontSize: 14, color: fg, align: 'right', fontFamily: th.ff } })
  return out
}

// ---------- FWU-Master (theme.master 'fwu'): Raster und Plätze wie in der Vorlage, 1″ = 90 Einheiten, 1 pt = 1,25 ----------
const IN = 90; const PT = 1.25
// Logos der FWU-Vorlage als PNG (shared/masterart.js hat die SVG-Fassung für den Browser)
const FWU_PNG = name => { try { return 'data:image/png;base64,' + readFileSync(new URL(`./assets/fwu/${name}.png`, import.meta.url)).toString('base64') } catch { return null } }
// wie web/kinds/slidemaster.js: Kapitelfolien mit und ohne Bild
const CHAPTER = new Set(['section', 'sectionimg', 'sectionnude'])
const chapterList = list => { let n = 0; let t = ''; return list.map(s => { if (CHAPTER.has(s.layout)) { n++; t = s.title || '' } return n ? { nr: String(n).padStart(2, '0'), title: t } : null }) }
const tocList = list => { let n = 0; const out = []; list.forEach((s, i) => { if (CHAPTER.has(s.layout)) { n++; out.push({ nr: String(n).padStart(2, '0'), title: s.title || '', slide: i + 1 }) } }); return out }
const dotted = (x1, y1, x2, y2, color) => ({ type: 'arrow', props: { x1, y1, x2, y2, color, width: 1, noHead: true, dashed: true } })
const ftxt = (x, y, w, h, text, size, color, th, extra = {}) => ({ type: 'text', x: x * IN, y: y * IN, w: w * IN, h: h * IN, props: { text, fontSize: Math.round(size * PT * 10) / 10, lineHeight: 1.2, color, fontFamily: th.ff, ...extra } })
const fimg = (x, y, w, h, src, alt, fit = 'contain') => ({ type: 'image', x: x * IN, y: y * IN, w: w * IN, h: h * IN, props: { src, fit, alt } })
const frect = (x, y, w, h, fill, radius = 0) => ({ type: 'shape', x: x * IN, y: y * IN, w: w * IN, h: h * IN, props: { kind: 'rect', fill, radius } })
// Bildfläche: Bild (zugeschnitten wie in der Oberfläche) oder ein leerer Platz in Nude
const fpic = async (x, y, w, h, url, alt) => { const src = url ? await imageData(url) : null; return src ? fimg(x, y, w, h, src, alt, 'cover') : frect(x, y, w, h, '#fef3e9') }
// Schriften des Masters: Nummern immer JetBrains Mono, kleine Angaben in Medium (gibt es nur für Rethink Sans)
const mono = { fontFamily: FWU_MONO, weight: 700 }
const medium = th => th.font === 'rethink' ? { fontFamily: FWU_MEDIUM } : {}

function fwuFrame (th, logos, layout, nr, ch) {
  const nude = layout === 'titlenude' || layout === 'sectionnude'
  const line = nude ? th.accent : layout === 'title' || layout === 'end' ? th.titleFg : layout === 'section' || layout === 'sectionimg' ? th.sectionFg : th.accent
  const out = []
  if (layout === 'title' || layout === 'titlenude') {
    out.push(dotted(2.38 * IN, 0, 2.38 * IN, H, line), dotted(0, 2.11 * IN, W, 2.11 * IN, line))
    if (th.claim) out.push(ftxt(0.44, 0.59, 1.5, 0.8, th.claim, 14, line, th))
    const lg = nude ? logos.logo : logos.logoInv; const lg2 = nude ? logos.logo2Nude : logos.logo2
    if (lg) out.push(fimg(11.72, 0.39, 1.18, 1.18, lg, 'Logo'))
    if (lg2) out.push(fimg(0.54, 6.33, 1.07, 0.8, lg2, 'Logo'))
    const date = themeDate(th, markiert())
    if (date) out.push(ftxt(10.9, 6.98, 2, 0.3, date, 9, line, th, { ...medium(th), align: 'right' }))
    return out
  }
  if (CHAPTER.has(layout)) {
    out.push(dotted(4.06 * IN, 0, 4.06 * IN, H, line), dotted(0, 2.54 * IN, W, 2.54 * IN, line))
    if (ch) out.push(ftxt(0.76, 0.61, 3, 1.49, ch.nr, 110, nude ? th.fg : '#ffffff', th, { ...mono, lineHeight: 1 }))
    const lg = nude ? logos.logo : logos.logoInv
    if (lg) out.push(fimg(11.72, 0.39, 1.18, 1.18, lg, 'Logo'))
    return out
  }
  // Bildseite mit Textbox: ohne Raster und Fußzeile
  if (layout === 'imagebox') {
    if (logos.logo) out.push(fimg(12.45, 0.32, 0.51, 0.51, logos.logo, 'Logo'))
    if (ch) out.push(ftxt(0.19, 0.26, 1.3, 0.8, ch.nr, 42, th.fg, th, { ...mono, lineHeight: 1 }), ftxt(0.24, 1.06, 1.0, 0.8, ch.title, 8, th.fg, th, medium(th)))
    out.push(ftxt(12.64, 7.02, 0.61, 0.3, String(nr), 9, th.fg, th, { ...mono, align: 'center' }))
    return out
  }
  if (layout === 'end') {
    out.push(dotted(10.18 * IN, 0, 10.18 * IN, H, line), dotted(0, 2.29 * IN, W, 2.29 * IN, line))
    if (logos.logoInv) out.push(fimg(11.05, 0.64, 1.22, 1.22, logos.logoInv, 'Logo'))
    return out
  }
  out.push(dotted(1.65 * IN, 0, 1.65 * IN, H, line), dotted(0, 6.78 * IN, W, 6.78 * IN, line), dotted(12.59 * IN, 6.8 * IN, 12.59 * IN, H, line))
  if (logos.logo) out.push(fimg(12.45, 0.32, 0.51, 0.51, logos.logo, 'Logo'))
  if (ch) out.push(ftxt(0.19, 0.26, 1.3, 0.8, ch.nr, 42, th.accent, th, { ...mono, lineHeight: 1 }), ftxt(0.24, 1.06, 1.0, 0.8, ch.title, 8, th.accent, th, medium(th)))
  if (th.footer) out.push(ftxt(2.24, 7.02, 8.95, 0.3, th.footer, 9, th.accent, th, medium(th)))
  out.push(ftxt(12.64, 7.02, 0.61, 0.3, String(nr), 9, th.accent, th, { ...mono, align: 'center' }))
  return out
}

// Inhalt im Raster des Masters: Titel 33 pt fett bei 2,24″/0,76″, Inhalt 2,24″–11,19″
async function fwuSlideBlocks (s, th, toc = []) {
  const fm = normalizeFmt(s.fmt); const sz = f => (fm[f]?.size || 1)
  const t = s.title || ''
  const head = (x = 2.24, y = 0.76, w = 8.95, size = 33) => t ? [ftxt(x, y, w, 0.9, t, size * sz('title'), th.fg, th, { weight: 700, lineHeight: 1.1 })] : []
  const text = (field, x, y, w, h, size, color = th.fg, extra = {}) => s[field] ? [ftxt(x, y, w, h, isList(s[field]) ? String(s[field]).split('\n').filter(l => l.trim()).map(l => `•  ${plain(l)}`).join('\n') : plain(s[field]), size * sz(field), color, th, { lineHeight: 1.35, ...extra })] : []
  if (s.layout === 'title' || s.layout === 'titlenude') {
    const c = s.layout === 'titlenude' ? th.accent : th.titleFg
    return [...(s.body ? [ftxt(3.05, 2.82, 5.22, 0.4, plain(s.body), 18 * sz('body'), c, th, medium(th))] : []),
      ...(t ? [ftxt(3.05, 3.4, 7.72, 2.19, t, 44 * sz('title'), c, th, { weight: 700, lineHeight: 1.1 })] : [])]
  }
  if (s.layout === 'sectionimg' || s.layout === 'sectionnude') {
    const c = s.layout === 'sectionnude' ? th.fg : th.sectionFg
    return [await fpic(4.95, 1.61, 5.53, 3.66, s.image, t),
      ...(t ? [ftxt(0.76, 4.61, 3.16, 2.19, t, 32 * sz('title'), c, th, { weight: 700, lineHeight: 1.1 })] : []),
      ...text('body', 4.96, 5.27, 3.96, 1.52, 12, c, medium(th))]
  }
  if (s.layout === 'toc') {
    return [...head(), ...toc.slice(0, 6).flatMap((e, i) => {
      const y = 1.5 + 0.87 * i
      return [ftxt(2.24, y, 1.6, 0.62, e.nr, 40, th.fg, th, { ...mono, lineHeight: 1 }), ftxt(5.69, y + 0.12, 4.6, 0.5, e.title, 19, th.fg, th),
        ftxt(10.3, y + 0.17, 0.9, 0.4, String(e.slide), 12, th.accent, th, { align: 'right' }), dotted(2.24 * IN, (y + 0.76) * IN, 11.19 * IN, (y + 0.76) * IN, th.fg)]
    })]
  }
  if (s.layout === 'sources') {
    const src = String(s.body2 || '').split('\n').map(l => l.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim()).filter(Boolean).slice(0, 4)
    return [...head(), ...text('body', 2.24, 1.91, 5.75, 4.4, 14),
      ...src.map((q, i) => ftxt(11.63, 3.09 + 1.07 * i - (src.length > 3 ? 1.07 : 0), 1.45, 0.87, `${i + 1}  ${plain(q)}`, 8 * sz('body2'), th.fg, th, { lineHeight: 1.25 }))]
  }
  if (s.layout === 'statement') return [...head(), ...text('body', 2.24, 1.94, 7.49, 4.23, 20)]
  if (s.layout === 'gallery') {
    const tiles = parseTiles(s.body)
    const out = [...head()]
    for (const [i, x] of tiles.entries()) {
      const gx = [2.25, 5.33, 8.42][i % 3]; const gy = i < 3 ? 2.01 : 4.27
      out.push(frect(gx, gy, 2.56, 1.77, '#fef3e9', 10))
      const src = x.img ? await imageData(x.img) : null
      if (src) out.push(fimg(gx, gy, 2.56, 1.77, src, x.alt || plain(x.text), 'cover'))
      if (src && x.text) out.push(frect(gx + 0.08, gy + 1.29, Math.min(2.4, 0.16 + plain(x.text).length * 0.11), 0.36, '#ffffff', 4)) // heller Grund wie im Browser
      if (x.text) out.push(ftxt(gx + 0.12, src ? gy + 1.3 : gy + 0.1, 2.32, src ? 0.4 : 1.57, plain(x.text), 14, th.fg, th, { lineHeight: 1.25 }))
    }
    return out
  }
  if (s.layout === 'imagetext') {
    return [await fpic(2.24, 1.14, 5.2, 4.86, s.image, t), ...head(8.04, 1.14, 3.85, 24), ...text('body', 8.04, 2.29, 3.85, 3.71, 12)]
  }
  if (s.layout === 'imagebox') {
    return [await fpic(0, 0, 13.33, 7.5, s.image, t), frect(7.94, 1.11, 4.25, 4.87, '#ffffff', 14), ...head(8.31, 1.38, 3.46, 28), ...text('body', 8.31, 2.62, 3.46, 3.18, 14)]
  }
  if (s.layout === 'section') {
    return [...(t ? [ftxt(0.76, 4.61, 3.16, 2.19, t, 32 * sz('title'), th.sectionFg, th, { weight: 700, lineHeight: 1.1 })] : []),
      ...(s.body ? [ftxt(4.96, 4.22, 3.96, 2.58, plain(s.body), 12 * sz('body'), th.sectionFg, th, { ...medium(th), lineHeight: 1.35 })] : [])]
  }
  if (s.layout === 'end') {
    return [...(t ? [ftxt(1.16, 1.08, 5.59, 1.54, t, 60 * sz('title'), th.titleFg, th, { weight: 700, lineHeight: 1 })] : []),
      ...(s.body ? [ftxt(1.16, 3.36, 2.47, 2.41, plain(s.body), 12 * sz('body'), th.titleFg, th, { lineHeight: 1.35 })] : []),
      ...(s.body2 ? [ftxt(10.45, 5.61, 2.76, 1.8, plain(s.body2), 10 * sz('body2'), th.titleFg, th, { lineHeight: 1.6 })] : [])]
  }
  // übrige Layouts: allgemeine Blöcke ohne Leiste, waagerecht in die Spalte des Masters gesetzt
  const k = (8.95 * IN) / (W - 2 * M)
  // ohne Leiste oben und ohne Akzentstreifen über Karten/Tabellenkopf; Flächen in Nude wie die Galerie-Kacheln
  const blocks = (await slideBlocks(s, th)).filter(b => !(b.type === 'shape' && b.props?.fill === th.accent && b.h <= 10 && s.layout !== 'timeline'))
  return blocks.map(b => {
    if (b.type === 'arrow') return b
    if (b.type === 'shape' && b.props?.kind === 'rect' && b.h > 20 && b.props.fill && b.props.fill !== th.accent && b.props.fill !== CHART_MARK) return { ...b, x: 2.24 * IN + (b.x - M) * k, w: b.w * k, props: { ...b.props, fill: '#fef3e9' } }
    const isTitle = (b.type === 'title' || b.type === 'text') && b.props?.text === t && b.y != null && b.y < 100
    const p = { ...b.props }
    if (p.fontSize) p.fontSize = isTitle ? Math.round(33 * PT * (fm.title?.size || 1) * 100) / 100 : Math.round(p.fontSize * 8) / 10
    if (isTitle) { p.weight = 700; p.letterSpacing = 0 }
    return { ...b, ...(b.x != null ? { x: 2.24 * IN + (b.x - M) * k } : {}), ...(b.w != null ? { w: b.w * k } : {}), ...(isTitle ? { y: 0.76 * IN } : {}), props: p }
  })
}

// Klassifizierung wie .klasse-marke im Browser: vier Quadrate, darunter das Wort
function markeBlocks (th, layout, els) {
  const text = klasseText(th.klasse); if (!text) return []
  const k = W / 1280; const { x, y } = markePlatz(th, layout); const { farbe: color, feld } = markeTon(th, layout, normalizeEls(els))
  const { quadrat: q, luecke, strich: s } = MARKE
  const grund = feld ? [{ type: 'shape', x: (x - FELD.x) * k, y: (y - FELD.y) * k, w: (text.length * MARKE.schrift * 0.56 + 2 * FELD.x) * k, h: (MARKE.wort + MARKE.zeile + 2 * FELD.y) * k, props: { kind: 'rect', fill: MARKE.hell } }] : []
  return [...grund, ...[0, 1, 2, 3].map(i => {
    const voll = i < stufeOf(th.klasse); const r = voll ? 0 : s / 2
    return { type: 'shape', x: (x + i * (q + luecke) + r) * k, y: (y + r) * k, w: (q - 2 * r) * k, h: (q - 2 * r) * k, props: { kind: 'rect', ...(voll ? { fill: color } : { stroke: color, strokeWidth: s * k }) } }
  }), { type: 'text', x: x * k, y: (y + MARKE.wort) * k, w: (MARKE.breite + 20) * k, h: MARKE.zeile * k, props: { text, fontSize: MARKE.schrift * k, lineHeight: 1.2, weight: 700, color, fontFamily: th.ff } }]
}

export async function toPptx (slides, theme = {}) {
  const th = { ...normalizeTheme(theme) }
  th.ff = FONTS[th.font].pptx
  th.footer = mitDatum(th.footer, markiert())
  // Layouts, die es nur im FWU-Master gibt, bekommen in anderen Designs die Farben von Titelfolie und Kapitel
  const einfach = { titlenude: 'title', sectionimg: 'section', sectionnude: 'section' }
  const list = (slides.length ? slides : [{ layout: 'title', title: '' }]).map(s => th.master !== 'fwu' && einfach[s.layout] ? { ...s, layout: einfach[s.layout] } : s)
  const logoSrc = th.logo ? await imageData(th.logo) : null
  const bg = { title: th.titleBg, section: th.sectionBg, end: th.titleBg, ...(th.master === 'fwu' ? { titlenude: th.titleFg, sectionimg: th.sectionBg, sectionnude: th.titleFg } : {}) }
  const fgOf = l => l === 'title' || l === 'end' ? th.titleFg : l === 'titlenude' ? th.accent : l === 'section' || l === 'sectionimg' ? th.sectionFg : th.fg
  const fwu = th.master === 'fwu'
  const logo2Src = fwu && th.showLogo2 ? (th.logo2 && await imageData(th.logo2)) || FWU_PNG('jahre75') : null
  const logoInvSrc = fwu ? (th.logoInv && await imageData(th.logoInv)) || logoSrc || FWU_PNG('lampLight') : null
  const logoMain = fwu ? logoSrc || FWU_PNG('lampOrange') : logoSrc
  const chs = fwu ? chapterList(list) : []
  const toc = fwu ? tocList(list) : []
  const logo2Nude = fwu && th.showLogo2 ? (th.logo2 && await imageData(th.logo2)) || FWU_PNG('jahre75Orange') : null
  const deck = { slides: await Promise.all(list.map(async (s, i) => ({ background: { color: bg[s.layout] || th.bg, inset: false }, blocks: fwu
    ? [...await fwuSlideBlocks(s, th, toc), ...await elBlocks(s.els, th, fgOf(s.layout)), ...fwuFrame(th, { logo: logoMain, logo2: logo2Src, logo2Nude, logoInv: logoInvSrc }, s.layout, i + 1, chs[i]), ...markeBlocks(th, s.layout, s.els)]
    : [...await slideBlocks(s, th), ...await elBlocks(s.els, th, fgOf(s.layout)), ...masterBlocks(th, logoSrc, s.layout, i + 1, list.length), ...markeBlocks(th, s.layout, s.els)] }))) }
  let buf = Buffer.from(await new Response(deckToPptx(deck)).arrayBuffer())
  const charts = list.map((s, i) => s.layout === 'chart' && s.chart !== 'kpi' ? { slide: i, data: parseSeries(s.body), type: PPTX_CHARTS.includes(s.chart) ? s.chart : 'bar' } : null).filter(c => c && !c.data.error)
  buf = withCharts(buf, charts, th)
  buf = withTheme(buf, th)
  buf = Buffer.from(pptxDatumsfelder(new Uint8Array(buf)))
  if (list.some(s => String(s.notes || '').trim())) buf = withNotes(buf, list.map(s => plain(s.notes || '')))
  return Readable.from([buf])
}

// Design in den Master der pptx schreiben (ppt/theme/theme1.xml): Farben und Schriften.
// So passen neue Folien, die man in PowerPoint anlegt, zum Satz.
export function withTheme (buf, th) {
  const files = unzipSync(new Uint8Array(buf))
  const name = 'ppt/theme/theme1.xml'
  if (!files[name]) return buf
  const c = h => h.replace('#', '').toUpperCase()
  const set = (xml, tag, hex) => xml.replace(new RegExp(`<a:${tag}>[\\s\\S]*?</a:${tag}>`), `<a:${tag}><a:srgbClr val="${c(hex)}"/></a:${tag}>`)
  let x = strFromU8(files[name])
  x = set(x, 'dk1', th.fg); x = set(x, 'lt1', th.bg); x = set(x, 'dk2', th.titleBg); x = set(x, 'lt2', th.sectionBg); x = set(x, 'accent1', th.accent)
  x = x.replace(/(<a:(?:major|minor)Font><a:latin typeface=")[^"]*"/g, `$1${th.ff}"`)
  x = x.replace(/<a:clrScheme name="[^"]*"/, '<a:clrScheme name="CollabHub"').replace(/<a:fontScheme name="[^"]*"/, `<a:fontScheme name="${th.ff}"`)
  files[name] = strToU8(x)
  const ordered = { '[Content_Types].xml': files['[Content_Types].xml'] }
  for (const [k, v] of Object.entries(files)) if (k !== '[Content_Types].xml') ordered[k] = v
  return Buffer.from(zipSync(ordered))
}

// ---------- Sprechernotizen ----------
// Der Renderer aus Cloudflare OS schreibt keine Notizen. Wir ergänzen sie im Zip nach OOXML:
// Notizenmaster (mit eigenem Theme), je Folie eine notesSlide, Verweise in presentation.xml und den Folien.
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const CT = 'application/vnd.openxmlformats-officedocument.presentationml'
const xesc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const rels = items => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`
const sp = (id, name, type, idx, x, y, cx, cy, body = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"${type === 'sldImg' ? ' noRot="1" noChangeAspect="1"' : ''}/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx != null ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${type === 'sldImg' ? '<a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln>' : ''}</p:spPr>${type === 'sldImg' ? '' : `<p:txBody><a:bodyPr/><a:lstStyle/>${body || '<a:p><a:endParaRPr lang="de-DE"/></a:p>'}</p:txBody>`}</p:sp>`
const tree = shapes => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld>`
const NOTES_MASTER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:notesMaster ${NS}>${tree(sp(2, 'Folienbild', 'sldImg', 2, 381000, 685800, 6096000, 3429000) + sp(3, 'Notizen', 'body', 3, 685800, 4343400, 5486400, 4114800))}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:notesMaster>`
const notesSlide = text => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:notes ${NS}>${tree(sp(2, 'Folienbild', 'sldImg', 2, 381000, 685800, 6096000, 3429000) + sp(3, 'Notizen', 'body', 3, 685800, 4343400, 5486400, 4114800, text.split('\n').map(l => `<a:p><a:r><a:rPr lang="de-DE" dirty="0"/><a:t>${xesc(l)}</a:t></a:r></a:p>`).join('')))}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`

export function withNotes (buf, notes) {
  const files = unzipSync(new Uint8Array(buf))
  const str = n => strFromU8(files[n])
  const put = (n, t) => { files[n] = strToU8(t) }
  // Folien in der Reihenfolge von presentation.xml
  const presRels = str('ppt/_rels/presentation.xml.rels')
  const relMap = Object.fromEntries([...presRels.matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map(m => [m[1], m[2]]))
  const order = [...str('ppt/presentation.xml').matchAll(/<p:sldId [^>]*r:id="([^"]+)"/g)].map(m => relMap[m[1]])
  const ids = Object.keys(relMap).map(k => Number(k.replace(/\D/g, '')) || 0)
  const nmId = `rId${Math.max(0, ...ids) + 1}`
  files['ppt/theme/theme2.xml'] = files['ppt/theme/theme1.xml']
  put('ppt/notesMasters/notesMaster1.xml', NOTES_MASTER)
  put('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels([['rId1', 'theme', '../theme/theme2.xml']]))
  put('ppt/_rels/presentation.xml.rels', presRels.replace('</Relationships>', `<Relationship Id="${nmId}" Type="${REL}/notesMaster" Target="notesMasters/notesMaster1.xml"/></Relationships>`))
  put('ppt/presentation.xml', str('ppt/presentation.xml').replace('</p:sldMasterIdLst>', `</p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="${nmId}"/></p:notesMasterIdLst>`))
  let types = str('[Content_Types].xml').replace('</Types>', `<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="${CT}.notesMaster+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`)
  order.forEach((target, i) => {
    const text = String(notes[i] || '').trim()
    if (!text) return
    const slideFile = target.replace(/^.*\//, '')
    const n = i + 1
    put(`ppt/notesSlides/notesSlide${n}.xml`, notesSlide(text))
    put(`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`, rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/${slideFile}`]]))
    const relPath = `ppt/slides/_rels/${slideFile}.rels`
    const sr = str(relPath)
    const next = Math.max(0, ...[...sr.matchAll(/Id="rId(\d+)"/g)].map(m => +m[1])) + 1
    put(relPath, sr.replace('</Relationships>', `<Relationship Id="rId${next}" Type="${REL}/notesSlide" Target="../notesSlides/notesSlide${n}.xml"/></Relationships>`))
    types = types.replace('</Types>', `<Override PartName="/ppt/notesSlides/notesSlide${n}.xml" ContentType="${CT}.notesSlide+xml"/></Types>`)
  })
  put('[Content_Types].xml', types)
  // [Content_Types].xml muss vorn stehen
  const ordered = { '[Content_Types].xml': files['[Content_Types].xml'], ...files }
  return Buffer.from(zipSync(ordered, { level: 6 }))
}

// ---------- Import ----------
const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&')
function paragraphs (xml) {
  const out = []
  for (const p of xml.match(/<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g) || []) {
    const lvl = Number((/<a:pPr[^>]*\blvl="(\d+)"/.exec(p) || [])[1] || 0)
    const noBullet = /<a:buNone\/>/.test(p)
    const text = (p.match(/<a:t(?:\s[^>]*)?>[\s\S]*?<\/a:t>|<a:br\b/g) || []).map(t => t.startsWith('<a:br') ? '\n' : unxml(t.replace(/<a:t(?:\s[^>]*)?>|<\/a:t>/g, ''))).join('')
    // Zeilenumbrüche innerhalb eines Absatzes: jede Zeile als eigener Absatz; „•“ am Anfang = Stichpunkt
    for (const line of text.split('\n')) {
      const m = /^(\s*)[•▪◦‣-]\s+(.*)$/.exec(line)
      if (m) out.push({ text: m[2].trim(), lvl: lvl + Math.floor(m[1].length / 4), noBullet: false, marked: true })
      else if (line.trim()) out.push({ text: line.trim(), lvl, noBullet })
    }
  }
  return out
}
function shapes (xml) {
  return (xml.match(/<p:sp>[\s\S]*?<\/p:sp>|<p:sp [\s\S]*?<\/p:sp>/g) || []).map(sp => {
    const ph = /<p:ph\b([^>]*)\/?>/.exec(sp)
    const type = ph ? ((/type="(\w+)"/.exec(ph[1]) || [])[1] || 'body') : null
    const y = Number((/<a:off x="-?\d+" y="(-?\d+)"/.exec(sp) || [])[1] || 0)
    const x = Number((/<a:off x="(-?\d+)"/.exec(sp) || [])[1] || 0)
    return { type, x, y, paras: paragraphs(sp) }
  }).filter(s => s.paras.length)
}
const asMd = (paras, bullets) => paras.map(p => (bullets && !p.noBullet) || p.marked ? `${'  '.repeat(p.lvl)}- ${p.text}` : p.text).join('\n')

// saveImage(bytes, ext) -> URL (optional): übernimmt das erste Bild einer Folie als Folie „Bild“.
export function fromPptx (buf, { saveImage } = {}) {
  checkZip(buf)
  const files = unzipSync(new Uint8Array(buf), { filter: f => /^ppt\/(theme\/theme1\.xml|presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml|slides\/_rels\/slide\d+\.xml\.rels|notesSlides\/notesSlide\d+\.xml)$/.test(f.name) || (!!saveImage && /^ppt\/media\/[^/]+\.(png|jpe?g|gif)$/i.test(f.name) && f.originalSize < 8_000_000) })
  const read = n => files[n] ? strFromU8(files[n]) : ''
  const rels = Object.fromEntries([...read('ppt/_rels/presentation.xml.rels').matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)].map(m => [m[1], m[2]]))
  const order = [...read('ppt/presentation.xml').matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map(m => 'ppt/' + rels[m[1]].replace(/^\/?ppt\//, '').replace(/^\.\.\//, ''))
  const notes = []
  const slideH = Number((/<p:sldSz\b[^>]*cy="(\d+)"/.exec(read('ppt/presentation.xml')) || [])[1]) || 6858000
  let images = 0; let taken = 0
  const slides = order.map(path => {
    const xml = read(path)
    const relXml = read(path.replace('slides/', 'slides/_rels/') + '.rels')
    // Logos aus unserem Export (descr="Logo") sind Teil des Designs, kein Folienbild
    const pics = (xml.match(/<p:pic>[\s\S]*?<\/p:pic>/g) || []).filter(p => !/descr="Logo"/.test(p))
    images += pics.length
    // Erstes Bild der Folie (r:embed -> ../media/imageN.ext)
    let picUrl = null
    if (saveImage && pics.length) {
      const rid = (/r:embed="([^"]+)"/.exec(pics[0]) || [])[1]
      const target = rid && (new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${rid}"`).exec(relXml) || [])
      const t = target && (target[1] || target[2])
      const name = t && 'ppt/media/' + t.replace(/^.*\/media\//, '')
      if (name && files[name]) picUrl = saveImage(Buffer.from(files[name]), name.split('.').pop())
    }
    const notesPath = (/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/.exec(relXml) || [])[1]
    const noteText = notesPath ? shapes(read('ppt/notesSlides/' + notesPath)).filter(s => s.type === 'body').map(s => s.paras.map(p => p.text).join('\n')).join('\n') : ''
    // Fußzeile und Foliennummer aus unserem Export (unterster Rand, kurz) nicht als Inhalt übernehmen
    const sh = shapes(xml).filter(x => !(x.type == null && x.y > slideH * 0.91 && x.paras.map(p => p.text).join(' ').length <= 90))
    const titleSh = sh.find(s => s.type === 'title' || s.type === 'ctrTitle')
    const sub = sh.find(s => s.type === 'subTitle')
    const bodies = sh.filter(s => s !== titleSh && s !== sub && s.type !== 'sldNum' && s.type !== 'dt' && s.type !== 'ftr').sort((a, b) => a.x - b.x || a.y - b.y)
    const title = titleSh ? titleSh.paras.map(p => p.text).join(' ') : ''
    const base = { title, notes: noteText }
    // Folie mit Bild und wenig Text -> Layout „Bild“, Text wird Bildunterschrift
    if (picUrl && titleSh?.type !== 'ctrTitle') {
      const caption = [sub, ...bodies].filter(Boolean).flatMap(b => b.paras.map(p => p.text)).join(' ')
      if (caption.length <= 240) { taken++; return { ...base, layout: 'image', image: picUrl, body: caption } }
    }
    if (titleSh?.type === 'ctrTitle' || (sub && !bodies.length)) return { ...base, layout: 'title', body: sub ? asMd(sub.paras, false) : '' }
    // Zwei Textblöcke nebeneinander (ähnliche Höhe, deutlich versetzt) -> zwei Spalten
    if (bodies.length === 2 && Math.abs(bodies[0].y - bodies[1].y) < 400000 && Math.abs(bodies[0].x - bodies[1].x) > 3000000) return { ...base, layout: 'two', body: asMd(bodies[0].paras, false), body2: asMd(bodies[1].paras, false) }
    // Titel weit unten (z. B. Titelfolie oder Kapitel): Titel-Layout bzw. Kapitel
    if (titleSh && titleSh.y > 1_800_000 && bodies.length <= 1) return bodies.length ? { ...base, layout: 'title', body: asMd(bodies[0].paras, false) } : { ...base, layout: 'section', body: '' }
    if (!bodies.length) return { ...base, layout: 'section', body: '' }
    const all = bodies.flatMap(b => b.paras)
    return { ...base, layout: 'text', body: asMd(all, all.length > 1 && bodies.some(b => b.type)) }
  })
  if (taken) notes.push(`${taken} Bild(er) als Folie „Bild“ übernommen.`)
  if (images > taken) notes.push(`${images - taken} Bild(er) wurden nicht übernommen (nur ein Bild je Folie, und nur auf Folien mit wenig Text).`)
  // Design aus dem Master übernehmen (Farben, Schriftart)
  const th = themeFromOoxml(read('ppt/theme/theme1.xml'))
  if (th) notes.push(`Design aus der Vorlage übernommen (Farben${th.fontName ? `, Schrift ähnlich „${th.fontName}“` : ''}).`)
  return { slides, notes, theme: th?.theme || null }
}
