// Vorschaubilder für die Kacheln der Übersicht: kleines SVG aus dem Inhalt (erste Folie, Tabellenausschnitt,
// Textanfang, App-Fenster). Zwischengespeichert je Dokument und Änderungszeit.
import fs from 'node:fs'
import path from 'node:path'
import { peek } from './docs.js'
import { plugin } from './plugins.js'
import { orderedRecords, showValue } from '../shared/dbmodel.js'
import { isTask } from '../shared/lehrmodel.js'
import { orderedElements, bounds } from '../shared/boardmodel.js'
import { save, DATA_DIR } from './store.js'
import { normalizeTheme, FONTS } from '../shared/theme.js'
import { datumEinsetzen, heute } from '../shared/datum.js'
import { computeAll, display, colName, isErr } from '../shared/formula.js'

const W = 320; const H = 180
const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const plain = s => {
  const t = String(s || '').replace(/[*_`#>|]/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  const item = /^\s*(?:[-+]\s*)+(\[[ xX]\]\s+)?/.test(t)
  const rest = t.replace(/^\s*(?:[-+]\s*)+(\[[ xX]\]\s+)?/, '').replace(/^\s*\d+[.)]\s+/, '').trim()
  return rest ? (item ? '• ' + rest : rest) : ''
}
const svg = (body, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"><rect width="${W}" height="${H}" fill="${bg}"/>${body}</svg>`
// helle Fläche wie Papier; Farben fest, damit das Bild in hell und dunkel gleich lesbar ist
const PAPER = '#ffffff'; const INK = '#1f2328'; const SOFT = '#8b949e'; const LINE = '#e6e8eb'; const MINT = '#7ddcbc'

// Whiteboard: Formen vereinfacht (ohne Handzeichnungs-Stil), auf die Kachel eingepasst
export function boardThumb (byId) {
  const els = orderedElements(byId).slice(-400)
  const b = bounds(els)
  if (!b) return svg(`<text x="${W / 2}" y="${H / 2 + 5}" text-anchor="middle" font-size="13" fill="${SOFT}">Leeres Whiteboard</text>`, '#fbfbf8')
  const pad = 14
  const k = Math.min((W - 2 * pad) / Math.max(b.width, 1), (H - 2 * pad) / Math.max(b.height, 1), 1.5)
  const ox = pad + ((W - 2 * pad) - b.width * k) / 2 - b.x * k; const oy = pad + ((H - 2 * pad) - b.height * k) / 2 - b.y * k
  const P = (px, py) => `${(ox + px * k).toFixed(1)},${(oy + py * k).toFixed(1)}`
  const col = c => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : 'none'
  let out = ''
  for (const e of els) {
    const st = `stroke="${col(e.strokeColor)}" stroke-width="${Math.max(0.6, (e.strokeWidth || 2) * k * 0.8).toFixed(2)}" fill="${col(e.backgroundColor)}" opacity="${(e.opacity ?? 100) / 100}"`
    const bx = ox + e.x * k; const by = oy + e.y * k; const bw = e.width * k; const bh = e.height * k
    if (e.type === 'rectangle' || e.type === 'frame' || e.type === 'embeddable') out += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${e.roundness ? Math.min(bw, bh) * 0.12 : 0}" ${st}/>`
    else if (e.type === 'ellipse') out += `<ellipse cx="${(bx + bw / 2).toFixed(1)}" cy="${(by + bh / 2).toFixed(1)}" rx="${(bw / 2).toFixed(1)}" ry="${(bh / 2).toFixed(1)}" ${st}/>`
    else if (e.type === 'diamond') out += `<polygon points="${P(e.x + e.width / 2, e.y)} ${P(e.x + e.width, e.y + e.height / 2)} ${P(e.x + e.width / 2, e.y + e.height)} ${P(e.x, e.y + e.height / 2)}" ${st}/>`
    else if (e.type === 'image') out += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${LINE}"/>`
    else if (Array.isArray(e.points) && e.points.length > 1) out += `<polyline points="${e.points.slice(0, 300).map(p => P(e.x + p[0], e.y + p[1])).join(' ')}" ${st.replace(/fill="[^"]*"/, 'fill="none"')} stroke-linecap="round" stroke-linejoin="round"/>`
    else if (e.type === 'text' && e.text) {
      const fs = Math.max(4, (e.fontSize || 20) * k)
      e.text.split('\n').slice(0, 6).forEach((l, i) => { out += `<text x="${(e.textAlign === 'center' ? bx + bw / 2 : bx).toFixed(1)}" y="${(by + fs * (i + 1)).toFixed(1)}" font-size="${fs.toFixed(1)}" ${e.textAlign === 'center' ? 'text-anchor="middle" ' : ''}fill="${col(e.strokeColor)}">${x(cut(l, 60))}</text>` })
    }
  }
  return svg(out, '#fbfbf8')
}

export function textThumb (md) {
  const lines = String(md || '').split('\n').filter(l => plain(l) && !/^\s*(```|---|\|?\s*:?-{3})/.test(l)).slice(0, 8)
  if (!lines.length) return svg(`<text x="24" y="40" font-size="14" fill="${SOFT}">Leer</text>`, PAPER)
  let y = 22; let out = ''
  for (const l of lines) {
    const h = /^\s{0,3}(#{1,3})\s/.exec(l)
    const size = h ? [0, 20, 16, 14][h[1].length] : 11.5
    y += size + (h ? 10 : 7)
    if (y > H - 8) break
    out += `<text x="24" y="${y}" font-size="${size}" font-weight="${h ? 600 : 400}" fill="${h ? INK : '#57606a'}">${x(cut(plain(l), h ? 30 : 48))}</text>`
  }
  return svg(out, PAPER)
}

export function sheetThumb (cells) {
  let vals = {}
  try { vals = computeAll(cells) } catch {}
  const cols = 4; const rows = 6; const cw = (W - 28) / cols; const rh = (H - 20) / rows
  let out = `<rect x="14" y="10" width="${W - 28}" height="${rh}" fill="#eef7f3"/>`
  for (let r = 0; r <= rows; r++) out += `<line x1="14" x2="${W - 14}" y1="${10 + r * rh}" y2="${10 + r * rh}" stroke="${LINE}"/>`
  for (let c = 0; c <= cols; c++) out += `<line y1="10" y2="${H - 10}" x1="${14 + c * cw}" x2="${14 + c * cw}" stroke="${LINE}"/>`
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = vals[colName(c) + (r + 1)]
      if (v == null || v === '') continue
      const num = typeof v === 'number'
      const t = cut(isErr(v) ? String(v.value) : display(v), Math.floor(cw / 7))
      out += `<text x="${num ? 14 + (c + 1) * cw - 6 : 14 + c * cw + 6}" y="${10 + r * rh + rh * 0.66}" font-size="11" text-anchor="${num ? 'end' : 'start'}" font-weight="${r === 0 ? 600 : 400}" fill="${INK}">${x(t)}</text>`
    }
  }
  return svg(out, PAPER)
}

export function slideThumb (slides, themeRaw) {
  const th = normalizeTheme(themeRaw)
  const s = slides[0] || { layout: 'title', title: '' }
  const dark = s.layout === 'title' || s.layout === 'titlenude'; const sec = s.layout === 'section' || s.layout === 'sectionimg' || s.layout === 'sectionnude'
  const bg = dark ? th.titleBg : sec ? th.sectionBg : th.bg
  const fg = dark ? th.titleFg : sec ? th.sectionFg : th.fg
  const ff = x(FONTS[th.font]?.css || 'sans-serif').replace(/&quot;/g, "'")
  let out = dark || sec ? '' : `<rect width="${W}" height="5" fill="${th.accent}"/>`
  const title = cut(s.title || '', 34)
  const centered = dark || sec || s.layout === 'number' || s.layout === 'quote'
  out += `<text x="24" y="${centered ? 92 : 42}" font-size="${dark || sec ? 22 : 17}" font-weight="600" fill="${fg}" font-family="${ff}">${x(title)}</text>`
  if (dark && s.body) out += `<text x="24" y="118" font-size="12" fill="${fg}" opacity=".8" font-family="${ff}">${x(cut(plain(s.body), 44))}</text>`
  if (!centered) {
    const lines = String(s.body || '').split('\n').map(plain).filter(Boolean).slice(0, 4)
    lines.forEach((l, i) => { out += `<text x="24" y="${70 + i * 20}" font-size="11.5" fill="${fg}" opacity=".85" font-family="${ff}">${x(cut(l, 46))}</text>` })
  }
  if (slides.length > 1) out += `<rect x="${W - 46}" y="${H - 26}" width="36" height="18" rx="9" fill="${fg}" opacity=".12"/><text x="${W - 28}" y="${H - 13}" font-size="10.5" text-anchor="middle" fill="${fg}">${slides.length}</text>`
  return svg(out, bg)
}

// Abbild der laufenden App (XHTML + CSS aus dem iframe). Wird bereinigt gespeichert und als SVG mit
// foreignObject gezeigt; als <img> lädt es weder Skripte noch fremde Inhalte, die Antwort hat zusätzlich CSP sandbox.
const SHOTS = path.join(DATA_DIR, 'appshots')
const shotFile = id => path.join(SHOTS, `${String(id).replace(/[^a-z0-9]/gi, '')}.json`)
export function cleanMarkup (html) {
  return String(html)
    .replace(/<(script|iframe|object|embed|link|meta|base|foreignObject|audio|video|form)\b[^>]*\/>/gi, '')
    .replace(/<(script|iframe|object|embed|link|meta|base|foreignObject|audio|video|form)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/\s(on[a-z]+|formaction|srcset|xlink:href)\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\s(href|src|action|poster)\s*=\s*("|')\s*(?!data:image\/(?:png|jpeg|gif|webp);)[^"']*\2/gi, '')
}
export const cleanCss = css => String(css).replace(/(^|[{},;\s])(html\s+)?body\b/g, '$1.__b').replace(/@import[^;]*;?/gi, '').replace(/url\(\s*(['"]?)(?!data:image\/)[^)]*\)/gi, 'none').replace(/<\//g, '<\\/').replace(/]]>/g, '')
export function saveAppShot (meta, b) {
  const html = cleanMarkup(b.html || '')
  if (!/^<body[\s>]/i.test(html.trim())) throw new Error('Kein Abbild')
  fs.mkdirSync(SHOTS, { recursive: true })
  fs.writeFileSync(shotFile(meta.id), JSON.stringify({ html, css: cleanCss(b.css || '').slice(0, 200000) }))
  meta.thumbAt = Date.now(); save()
}
export function shotThumb (id) {
  let s; try { s = JSON.parse(fs.readFileSync(shotFile(id), 'utf8')) } catch { return null }
  const w = 720; const h = Math.round(w * H / W) // feste Breite, damit die App die Kachel füllt
  // body → div, damit das Abbild in foreignObject als normaler Block gilt
  const inner = s.html.trim().replace(/^<body/i, '<div class="__b"').replace(/<\/body>\s*$/i, '</div>')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${w}" height="${h}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px;overflow:hidden"><style><![CDATA[${s.css}\n.__b{margin:0;min-height:${h}px}.__b img{max-width:100%;height:auto}]]></style>${inner}</div></foreignObject></svg>`
}

// Datenbank: kleine Tabelle mit den ersten Feldern und Einträgen
export function dbThumb (fields, records) {
  const fs = (fields || []).slice(0, 3); const rs = orderedRecords(records).slice(0, 5)
  const cw = (W - 28) / Math.max(1, fs.length)
  let out = `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="8" fill="#ffffff" stroke="${LINE}"/>`
  fs.forEach((f, i) => { out += `<text x="${22 + i * cw}" y="34" font-size="11" font-weight="600" fill="${SOFT}">${x(cut(f.name, 16))}</text>` })
  out += `<line x1="14" x2="${W - 14}" y1="42" y2="42" stroke="${LINE}"/>`
  rs.forEach((r, j) => {
    const y = 60 + j * 22
    fs.forEach((f, i) => {
      const v = showValue(f, r[f.id])
      out += f.type === 'select' && v ? `<rect x="${20 + i * cw}" y="${y - 12}" width="${Math.min(cw - 10, 8 + v.length * 6)}" height="16" rx="8" fill="${MINT}" opacity=".55"/><text x="${24 + i * cw}" y="${y}" font-size="10.5" fill="${INK}">${x(cut(v, 14))}</text>`
        : `<text x="${22 + i * cw}" y="${y}" font-size="11" fill="${INK}">${x(cut(v, 18))}</text>`
    })
    out += `<line x1="14" x2="${W - 14}" y1="${y + 8}" y2="${y + 8}" stroke="${LINE}"/>`
  })
  if (!rs.length) out += `<text x="${W / 2}" y="${H / 2 + 10}" text-anchor="middle" font-size="12" fill="${SOFT}">Noch keine Einträge</text>`
  return svg(out, '#f6f8fa')
}

export function einheitThumb (meta, items) {
  const its = items || []
  const secs = its.filter(b => b._k === 'abschnitt').slice(0, 4)
  const tasks = its.filter(b => isTask(b.typ)).length
  let out = `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="8" fill="#ffffff" stroke="${LINE}"/>`
  const sub = [meta?.fach, meta?.stufe ? `Klasse ${meta.stufe}` : '', meta?.dauer_minuten ? `${meta.dauer_minuten} min` : ''].filter(Boolean).join(' · ')
  out += `<text x="28" y="40" font-size="11" font-weight="600" fill="${SOFT}">${x(cut(sub || 'Lerneinheit', 34))}</text>`
  secs.forEach((s, i) => {
    const y = 64 + i * 24
    out += `<circle cx="34" cy="${y - 4}" r="8" fill="${MINT}" opacity=".6"/><text x="34" y="${y}" text-anchor="middle" font-size="10" font-weight="700" fill="${INK}">${i + 1}</text><text x="50" y="${y}" font-size="12" fill="${INK}">${x(cut(s.titel || 'Abschnitt', 26))}</text>`
  })
  if (!secs.length) out += `<text x="${W / 2}" y="${H / 2 + 10}" text-anchor="middle" font-size="12" fill="${SOFT}">Noch leer</text>`
  if (tasks) out += `<rect x="${W - 104}" y="${H - 44}" width="78" height="20" rx="10" fill="${MINT}" opacity=".55"/><text x="${W - 65}" y="${H - 30}" text-anchor="middle" font-size="10.5" fill="${INK}">${tasks} ${tasks === 1 ? 'Aufgabe' : 'Aufgaben'}</text>`
  return svg(out, '#f6f8fa')
}

export function appThumb (html) {
  const t = (/<title>([^<]*)<\/title>/i.exec(html || '') || [])[1] || (/<h1[^>]*>([^<]*)</i.exec(html || '') || [])[1] || 'App'
  const out = `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="10" fill="#ffffff" stroke="${LINE}"/>` +
    `<rect x="14" y="14" width="${W - 28}" height="24" rx="10" fill="#f3f4f6"/><rect x="14" y="30" width="${W - 28}" height="8" fill="#f3f4f6"/>` +
    [0, 1, 2].map(i => `<circle cx="${30 + i * 13}" cy="26" r="4" fill="${['#ff5f57', '#febc2e', '#28c840'][i]}"/>`).join('') +
    `<text x="32" y="72" font-size="16" font-weight="600" fill="${INK}">${x(cut(t, 28))}</text>` +
    `<rect x="32" y="88" width="150" height="8" rx="4" fill="${LINE}"/><rect x="32" y="104" width="110" height="8" rx="4" fill="${LINE}"/><rect x="32" y="128" width="70" height="22" rx="11" fill="${MINT}"/>`
  return svg(out, '#f6f8fa')
}

// Präsentation (Presenton): erste sichtbare Folie vereinfacht (Flächen, Bildplatzhalter, Texte in Position)
const HEX = /^#[0-9a-f]{3,8}$/i
export function presentonThumb (slides) {
  const s = (slides || []).find(x => !x.hidden) || slides?.[0]
  if (!s) return svg(`<text x="${W / 2}" y="${H / 2 + 5}" text-anchor="middle" font-size="13" fill="${SOFT}">Leere Präsentation</text>`, PAPER)
  const k = W / 1280
  const ui = datumEinsetzen(s.ui, heute())
  let out = ''
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0)
  for (const c of Array.isArray(ui?.components) ? ui.components : []) {
    const ox = num(c?.position?.x); const oy = num(c?.position?.y)
    for (const e of Array.isArray(c?.elements) ? c.elements : []) {
      if (!e || typeof e !== 'object') continue
      const ex = ox + num(e.position?.x); const ey = oy + num(e.position?.y)
      const w = num(e.size?.width); const h = num(e.size?.height)
      if (e.type === 'vector' && Array.isArray(e.points) && e.points.length > 2 && HEX.test(e.fill?.color || '')) {
        out += `<polygon points="${e.points.slice(0, 200).map(p => `${((ex + num(p.x)) * k).toFixed(1)},${((ey + num(p.y)) * k).toFixed(1)}`).join(' ')}" fill="${e.fill.color}"/>`
      } else if (e.type === 'image' && !e.decorative && !e.is_icon && w && h) {
        out += `<rect x="${(ex * k).toFixed(1)}" y="${(ey * k).toFixed(1)}" width="${(w * k).toFixed(1)}" height="${(h * k).toFixed(1)}" rx="3" fill="#d0d7de" opacity=".6"/>`
      } else if (e.type === 'text' && w) {
        const run = Array.isArray(e.runs) ? e.runs : []
        const text = run.map(r => (typeof r?.text === 'string' ? r.text : '')).join('').split('\n')[0]
        const font = run[0]?.font || e.font || {}
        const size = Math.max(4, num(font.size) * k)
        if (!text.trim() || size < 4.5) continue
        const color = HEX.test(font.color || '') ? font.color : INK
        out += `<text x="${(ex * k).toFixed(1)}" y="${(ey * k + size).toFixed(1)}" font-size="${size.toFixed(1)}" font-weight="${font.bold ? 700 : 400}" fill="${color}">${x(cut(text, Math.max(4, Math.floor(w * k / (size * 0.55)))))}</text>`
      }
    }
  }
  return svg(out, PAPER)
}

const cache = new Map()
export function thumbSvg (meta, kind) {
  const key = `${meta.id}:${meta.updated || 0}:${meta.thumbAt || 0}`
  if (cache.has(key)) return cache.get(key)
  const c = peek(meta.id)
  let out
  try {
    const p = plugin(kind)
    // SVG oder eine Liste von Textzeilen (Markdown)
    const v = p.vorschau ? p.vorschau(c, meta) : [c.text]
    out = Array.isArray(v) ? textThumb(v.join('\n')) : v || svg('', PAPER)
  } catch { out = svg('', PAPER) }
  for (const k of cache.keys()) if (k.startsWith(meta.id + ':')) cache.delete(k)
  if (cache.size > 2000) cache.delete(cache.keys().next().value)
  cache.set(key, out)
  return out
}
