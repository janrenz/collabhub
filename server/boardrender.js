// Vorschaubild eines Whiteboards als PNG, damit Agenten nach jeder Änderung sehen, was entstanden ist
// (Texte zu groß für ihre Form, Überdeckungen, Pfeile ins Leere). Zeichnet die Elemente vereinfacht als SVG
// (ohne Handzeichnungs-Stil, aber mit Excalidraws Schriften und Umbrüchen) und rastert es mit resvg (WASM).
import fs from 'node:fs'
import { initWasm, Resvg } from '@resvg/resvg-wasm'
import { orderedElements, bounds, LINE_HEIGHT } from '../shared/boardmodel.js'

const FONT_DIR = new URL('../dist/render-fonts/', import.meta.url)
const FAMILY = { 1: 'Virgil', 2: 'Liberation Sans', 3: 'Cascadia Code', 5: 'Excalifont', 6: 'Nunito', 7: 'Lilita One', 8: 'Comic Shanns', 9: 'Liberation Sans' }
const MAX_W = 1400; const MAX_H = 1000; const PAD = 40

let ready = null
// Einmal laden: WASM und Schriften (fehlen die Schriften, z. B. ohne Build, zeichnet resvg keinen Text)
function init () {
  if (!ready) {
    ready = (async () => {
      await initWasm(fs.readFileSync(new URL('../node_modules/@resvg/resvg-wasm/index_bg.wasm', import.meta.url)))
      let fonts = []
      // Excalidraws Schriften sind in Teilstücke (Unicode-Bereiche) zerlegt. resvg nimmt für eine Familie das erste
      // Teilstück und sucht fehlende Zeichen in der Reihenfolge der Schriften. Deshalb zuerst Excalifont, je Familie
      // das größte Teilstück vorn; Assistant (nur Oberfläche von Excalidraw) bleibt weg.
      try {
        const files = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf') && !f.startsWith('Assistant'))
          .map(f => ({ f, size: fs.statSync(new URL(f, FONT_DIR)).size, first: f.startsWith('Excalifont') ? 0 : 1 }))
          .sort((a, b) => a.first - b.first || a.f.split('-')[0].localeCompare(b.f.split('-')[0]) || b.size - a.size)
        fonts = files.map(({ f }) => new Uint8Array(fs.readFileSync(new URL(f, FONT_DIR))))
      } catch { fonts = [] }
      return fonts
    })()
    ready.catch(() => { ready = null })
  }
  return ready
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const col = (c, d = 'none') => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : d
const n = v => (Number.isFinite(v) ? v : 0).toFixed(1)

// Excalidraws Eckenradius (adaptiv: 32 px, bei kleinen Formen 25 % der kürzeren Seite)
const radius = e => e.roundness ? Math.min(32, Math.min(e.width, e.height) * 0.25) : 0

function arrowHead (pts, at, kind, stroke, sw) {
  if (!kind || pts.length < 2) return ''
  const [tip, prev] = at === 'end' ? [pts[pts.length - 1], pts[pts.length - 2]] : [pts[0], pts[1]]
  const a = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]); const len = 18; const spread = 0.45
  const p1 = [tip[0] - len * Math.cos(a - spread), tip[1] - len * Math.sin(a - spread)]
  const p2 = [tip[0] - len * Math.cos(a + spread), tip[1] - len * Math.sin(a + spread)]
  if (kind === 'triangle') return `<polygon points="${n(tip[0])},${n(tip[1])} ${n(p1[0])},${n(p1[1])} ${n(p2[0])},${n(p2[1])}" fill="${stroke}" stroke="${stroke}" stroke-width="${sw}"/>`
  if (kind === 'dot' || kind === 'circle') return `<circle cx="${n(tip[0])}" cy="${n(tip[1])}" r="5" fill="${stroke}"/>`
  if (kind === 'bar') { const q1 = [tip[0] - 9 * Math.sin(a), tip[1] + 9 * Math.cos(a)]; const q2 = [tip[0] + 9 * Math.sin(a), tip[1] - 9 * Math.cos(a)]; return `<line x1="${n(q1[0])}" y1="${n(q1[1])}" x2="${n(q2[0])}" y2="${n(q2[1])}" stroke="${stroke}" stroke-width="${sw}"/>` }
  return `<polyline points="${n(p1[0])},${n(p1[1])} ${n(tip[0])},${n(tip[1])} ${n(p2[0])},${n(p2[1])}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`
}

// SVG in Board-Koordinaten (viewBox = Ausschnitt). area: optional { x, y, width, height }
export function boardSvg (byId, area = null) {
  const els = orderedElements(byId)
  const b = area || bounds(els) || { x: 0, y: 0, width: 400, height: 300 }
  const vx = b.x - PAD; const vy = b.y - PAD; const vw = Math.max(b.width, 1) + 2 * PAD; const vh = Math.max(b.height, 1) + 2 * PAD
  const k = Math.min(1, MAX_W / vw, MAX_H / vh)
  const W = Math.max(1, Math.round(vw * k)); const H = Math.max(1, Math.round(vh * k))
  let out = ''
  for (const e of els) {
    if (area && (e.x > b.x + b.width + PAD || e.y > b.y + b.height + PAD || e.x + e.width < b.x - PAD || e.y + e.height < b.y - PAD)) continue
    const stroke = col(e.strokeColor, 'none'); const fill = col(e.backgroundColor, 'none')
    const sw = Math.max(1, e.strokeWidth || 2)
    const dash = e.strokeStyle === 'dashed' ? ` stroke-dasharray="${sw * 4} ${sw * 3}"` : e.strokeStyle === 'dotted' ? ` stroke-dasharray="${sw} ${sw * 2.5}"` : ''
    const op = (e.opacity ?? 100) < 100 ? ` opacity="${(e.opacity ?? 100) / 100}"` : ''
    const st = `stroke="${stroke}" stroke-width="${sw}" fill="${fill}"${dash}${op}`
    const rot = e.angle ? ` transform="rotate(${n(e.angle * 180 / Math.PI)} ${n(e.x + e.width / 2)} ${n(e.y + e.height / 2)})"` : ''
    if (e.type === 'rectangle' || e.type === 'embeddable') out += `<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.width)}" height="${n(e.height)}" rx="${n(radius(e))}" ${st}${rot}/>`
    else if (e.type === 'frame' || e.type === 'magicframe') out += `<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.width)}" height="${n(e.height)}" rx="8" stroke="#bbb" stroke-width="1.5" fill="none"/><text x="${n(e.x)}" y="${n(e.y - 8)}" font-family="Liberation Sans" font-size="14" fill="#888">${esc(e.name || 'Rahmen')}</text>`
    else if (e.type === 'ellipse') out += `<ellipse cx="${n(e.x + e.width / 2)}" cy="${n(e.y + e.height / 2)}" rx="${n(e.width / 2)}" ry="${n(e.height / 2)}" ${st}${rot}/>`
    else if (e.type === 'diamond') out += `<polygon points="${n(e.x + e.width / 2)},${n(e.y)} ${n(e.x + e.width)},${n(e.y + e.height / 2)} ${n(e.x + e.width / 2)},${n(e.y + e.height)} ${n(e.x)},${n(e.y + e.height / 2)}" stroke-linejoin="round" ${st}${rot}/>`
    else if (e.type === 'image') out += `<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.width)}" height="${n(e.height)}" fill="#e9ecef" stroke="#adb5bd" stroke-width="1"/><text x="${n(e.x + e.width / 2)}" y="${n(e.y + e.height / 2 + 6)}" text-anchor="middle" font-family="Liberation Sans" font-size="16" fill="#868e96">Bild</text>`
    else if (Array.isArray(e.points) && e.points.length > 1) {
      const pts = e.points.slice(0, 2000).map(p => [e.x + (Number(p[0]) || 0), e.y + (Number(p[1]) || 0)])
      const line = pts.map(p => `${n(p[0])},${n(p[1])}`).join(' ')
      const closed = e.type === 'line' && pts.length > 2 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 1
      out += `<polyline points="${line}" stroke="${stroke}" stroke-width="${e.type === 'freedraw' ? sw * 1.5 : sw}" fill="${closed ? fill : 'none'}" stroke-linecap="round" stroke-linejoin="round"${dash}${op}/>`
      if (e.type === 'arrow') out += arrowHead(pts, 'end', e.endArrowhead, stroke, sw) + arrowHead(pts, 'start', e.startArrowhead, stroke, sw)
    } else if (e.type === 'text' && e.text) {
      const fs = e.fontSize || 20; const lh = fs * (e.lineHeight || LINE_HEIGHT)
      const anchor = e.textAlign === 'center' ? 'middle' : e.textAlign === 'right' ? 'end' : 'start'
      const tx = e.textAlign === 'center' ? e.x + e.width / 2 : e.textAlign === 'right' ? e.x + e.width : e.x
      const fam = FAMILY[e.fontFamily] || 'Excalifont'
      // Grundlinie wie im Browser: Zeile mittig in der Zeilenhöhe, Grundlinie bei etwa 0,8 der Schriftgröße
      // Beschriftung eines Pfeils: Linie dahinter aussparen wie in Excalidraw
      const host = e.containerId && byId[e.containerId]
      if (host && !host.isDeleted && (host.type === 'arrow' || host.type === 'line')) out += `<rect x="${n(e.x - 4)}" y="${n(e.y - 2)}" width="${n(e.width + 8)}" height="${n(e.height + 4)}" fill="#ffffff"/>`
      String(e.text).split('\n').slice(0, 200).forEach((l, i) => {
        out += `<text x="${n(tx)}" y="${n(e.y + i * lh + (lh - fs) / 2 + fs * 0.8)}" font-family="${fam}, Excalifont, Liberation Sans" font-size="${n(fs)}" text-anchor="${anchor}" fill="${stroke === 'none' ? '#1e1e1e' : stroke}"${op}${rot}>${esc(l)}</text>`
      })
    }
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${n(vx)} ${n(vy)} ${n(vw)} ${n(vh)}"><rect x="${n(vx)}" y="${n(vy)}" width="${n(vw)}" height="${n(vh)}" fill="#ffffff"/>${out}</svg>`, width: W, height: H, scale: k, area: { x: Math.round(vx), y: Math.round(vy), width: Math.round(vw), height: Math.round(vh) } }
}

// PNG (Buffer) des ganzen Whiteboards oder eines Ausschnitts
export async function boardPng (byId, area = null) {
  const fonts = await init()
  const r = boardSvg(byId, area)
  const png = new Resvg(r.svg, { font: { fontBuffers: fonts, defaultFontFamily: 'Excalifont', loadSystemFonts: false }, fitTo: { mode: 'original' } }).render().asPng()
  return { png: Buffer.from(png), width: r.width, height: r.height, scale: r.scale, area: r.area }
}

// Fertiges SVG rastern; eigene Schriften (TTF) haben Vorrang vor denen von Excalidraw
export async function svgPng (svg, breite, schriften = [], standard = 'Excalifont') {
  const r = new Resvg(svg, { font: { fontBuffers: [...schriften.map(b => new Uint8Array(b)), ...await init()], defaultFontFamily: standard, sansSerifFamily: 'Liberation Sans', loadSystemFonts: false }, fitTo: { mode: 'width', value: breite } })
  const img = r.render()
  try { return Buffer.from(img.asPng()) } finally { img.free(); r.free() }
}

// Bild in PNG umwandeln (Word kennt kein WebP), höchstens 1600 px breit
export async function alsPng (data, type, w, h) {
  await init()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image width="${w}" height="${h}" xlink:href="data:${type};base64,${Buffer.from(data).toString('base64')}"/></svg>`
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: Math.min(1600, w) } })
  const img = r.render()
  try { return Buffer.from(img.asPng()) } finally { img.free(); r.free() }
}

/** Bild auf b × h Bildpunkte verkleinern (RGBA, nicht vormultipliziert), um Farben zu messen. fuellen: beschneiden statt einpassen */
export async function bildpunkte (bytes, art, b, h, fuellen = false) {
  await init()
  const mime = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif' }[art]
  if (!mime) return null
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}"><image width="${b}" height="${h}" preserveAspectRatio="${fuellen ? 'xMidYMid slice' : 'none'}" href="data:${mime};base64,${Buffer.from(bytes).toString('base64')}"/></svg>`
  let r, img
  try {
    r = new Resvg(svg, { fitTo: { mode: 'original' } }); img = r.render()
    const px = Uint8Array.from(img.pixels)
    for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (a && a < 255) for (let k = 0; k < 3; k++) px[i + k] = Math.min(255, Math.round(px[i + k] * 255 / a)) }
    return px
  } catch { return null } finally { img?.free(); r?.free() }
}
