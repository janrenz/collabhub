// Freie Elemente auf Folien (wie in PowerPoint): Textfelder, Bilder, Formen, Linien und Pfeile.
// Sie liegen über dem Layout in einer Liste `els` je Folie. Koordinaten in Folien-Einheiten 1200×675
// (dieselben wie im PowerPoint-Export). Linie/Pfeil: von (x, y) nach (x + w, y + h), w/h dürfen negativ sein.
// Dazu `fmt`: Textgröße, -farbe und Ausrichtung je Layout-Feld (title, body, body2).
// Alles hier ist geprüft (Farben nur #rrggbb, Zahlen begrenzt), denn es landet in style-Attributen.

export const SW = 1200
export const SH = 675
export const EL_TYPES = ['text', 'image', 'rect', 'round', 'ellipse', 'line', 'arrow']
export const EL_LABEL = { text: 'Textfeld', image: 'Bild', rect: 'Rechteck', round: 'Abgerundetes Rechteck', ellipse: 'Ellipse', line: 'Linie', arrow: 'Pfeil' }
export const ALIGNS = ['left', 'center', 'right']
export const FMT_FIELDS = ['title', 'body', 'body2']
export const MAX_ELS = 60

const HEX = /^#[0-9a-f]{6}$/i
export const hexOr = (v, d = '') => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : d)
const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n)) * 10) / 10 : d }
// Bilder: https oder eigene Medien (lokal beim Testen über localhost)
export const safeSrc = u => (typeof u === 'string' && /^(https:\/\/|http:\/\/localhost(:\d+)?\/media\/|\/media\/)[^\s"'<>]{1,800}$/.test(u) ? u : '')
const isLine = t => t === 'line' || t === 'arrow'

// Ein Element prüfen und vervollständigen; null, wenn es keins ist
export function normalizeEl (e) {
  if (!e || typeof e !== 'object' || !EL_TYPES.includes(e.type)) return null
  const line = isLine(e.type)
  const out = {
    id: /^[\w-]{1,40}$/.test(String(e.id || '')) ? String(e.id) : Math.random().toString(16).slice(2, 12),
    type: e.type,
    x: num(e.x, 100, -SW, 2 * SW),
    y: num(e.y, 100, -SH, 2 * SH),
    w: line ? num(e.w, 300, -2 * SW, 2 * SW) : num(e.w, 300, 8, 2 * SW),
    h: line ? num(e.h, 0, -2 * SH, 2 * SH) : num(e.h, 120, 8, 2 * SH)
  }
  if (e.type === 'image') {
    out.src = safeSrc(e.src)
    out.alt = String(e.alt ?? '').slice(0, 300)
    out.fit = e.fit === 'contain' ? 'contain' : 'cover'
  }
  if (e.type === 'text' || ['rect', 'round', 'ellipse'].includes(e.type)) {
    out.text = String(e.text ?? '').slice(0, 5000)
    out.size = num(e.size, e.type === 'text' ? 28 : 24, 8, 200)
    out.color = hexOr(e.color)
    out.align = ALIGNS.includes(e.align) ? e.align : (e.type === 'text' ? 'left' : 'center')
    out.valign = ['top', 'middle', 'bottom'].includes(e.valign) ? e.valign : (e.type === 'text' ? 'top' : 'middle')
  }
  if (['rect', 'round', 'ellipse', 'text'].includes(e.type)) {
    // Formen ohne Angabe: Akzentfarbe des Designs (leer = Design), Textfelder ohne Füllung
    out.fill = e.fill === 'none' ? 'none' : hexOr(e.fill, e.type === 'text' ? 'none' : '')
    out.stroke = e.stroke === 'none' ? 'none' : hexOr(e.stroke, 'none')
    out.sw = num(e.sw, 2, 0, 40)
  }
  if (line) {
    out.stroke = hexOr(e.stroke)
    out.sw = num(e.sw, 4, 1, 40)
  }
  if (e.type === 'round') out.radius = num(e.radius, 24, 0, 300)
  if (e.rot != null && !line) out.rot = num(e.rot, 0, -360, 360)
  return out
}

export function normalizeEls (list) {
  return (Array.isArray(list) ? list : []).map(normalizeEl).filter(Boolean).slice(0, MAX_ELS)
}

// fmt je Feld: { size: Faktor 0.4–3, color: #rrggbb, align }
export function normalizeFmt (f) {
  const out = {}
  if (!f || typeof f !== 'object') return out
  for (const k of FMT_FIELDS) {
    const v = f[k]
    if (!v || typeof v !== 'object') continue
    const o = {}
    if (v.size != null && Number.isFinite(Number(v.size)) && Number(v.size) !== 1) o.size = Math.round(Math.min(3, Math.max(0.4, Number(v.size))) * 100) / 100
    if (hexOr(v.color)) o.color = hexOr(v.color)
    if (ALIGNS.includes(v.align)) o.align = v.align
    if (Object.keys(o).length) out[k] = o
  }
  return out
}

// style-Attribut für ein Layout-Feld (Faktor über --fs, siehe app.css)
export function fmtStyle (fmt, field) {
  const f = normalizeFmt(fmt)[field]
  if (!f) return ''
  return [f.size ? `--fs:${f.size}` : '', f.color ? `color:${f.color}` : '', f.align ? `text-align:${f.align}` : ''].filter(Boolean).join(';')
}

// Folien-Einheiten in Container-Breite (100cqw = 1200 Einheiten), damit es in jeder Größe passt
const u = v => `${Math.round(v / 12 * 1000) / 1000}cqw`

// HTML eines Elements. md: Markdown → sicheres HTML (aus dem Aufrufer, dort mit DOMPurify), esc: HTML-Escape
export function elHtml (raw, { md, esc, accent = '#7ddcbc', fg = '#191919' }) {
  const e = normalizeEl(raw)
  if (!e) return ''
  const rot = e.rot ? `;transform:rotate(${e.rot}deg)` : ''
  if (isLine(e.type)) {
    // SVG über die umschließende Box; Pfeilspitze als eigenes Dreieck (kein marker-id nötig)
    const x0 = Math.min(0, e.w); const y0 = Math.min(0, e.h)
    const bw = Math.max(Math.abs(e.w), 1); const bh = Math.max(Math.abs(e.h), 1)
    const pad = e.sw * 3 + 6
    const col = e.stroke || fg
    const x1 = -x0 + pad; const y1 = -y0 + pad; const x2 = e.w - x0 + pad; const y2 = e.h - y0 + pad
    let head = ''
    let lx2 = x2; let ly2 = y2
    if (e.type === 'arrow') {
      const a = Math.atan2(y2 - y1, x2 - x1); const L = e.sw * 3 + 8; const Wd = e.sw * 2 + 6
      const bx = x2 - Math.cos(a) * L; const by = y2 - Math.sin(a) * L
      const p = (dx, dy) => `${Math.round((bx + dx) * 10) / 10},${Math.round((by + dy) * 10) / 10}`
      head = `<polygon points="${Math.round(x2 * 10) / 10},${Math.round(y2 * 10) / 10} ${p(-Math.sin(a) * Wd, Math.cos(a) * Wd)} ${p(Math.sin(a) * Wd, -Math.cos(a) * Wd)}" fill="${col}"/>`
      lx2 = bx + Math.cos(a) * 1; ly2 = by + Math.sin(a) * 1
    }
    const vw = bw + 2 * pad; const vh = bh + 2 * pad
    return `<div class="el el-${e.type}" data-el="${esc(e.id)}" style="left:${u(e.x + x0 - pad)};top:${u(e.y + y0 - pad)};width:${u(vw)};height:${u(vh)}"><svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none" aria-hidden="true"><line x1="${x1}" y1="${y1}" x2="${Math.round(lx2 * 10) / 10}" y2="${Math.round(ly2 * 10) / 10}" stroke="${col}" stroke-width="${e.sw}" stroke-linecap="round"/>${head}</svg></div>`
  }
  const box = `left:${u(e.x)};top:${u(e.y)};width:${u(e.w)};height:${u(e.h)}${rot}`
  if (e.type === 'image') {
    return `<div class="el el-image" data-el="${esc(e.id)}" style="${box}">${e.src ? `<img src="${esc(e.src)}" alt="${esc(e.alt)}" style="object-fit:${e.fit}" draggable="false">` : '<div class="noimg">Bild</div>'}</div>`
  }
  const fill = e.fill === 'none' ? 'transparent' : (e.fill || accent)
  const stroke = e.stroke && e.stroke !== 'none' && e.sw ? `;border:${u(e.sw)} solid ${e.stroke}` : ''
  const shape = e.type === 'ellipse' ? ';border-radius:50%' : e.type === 'round' ? `;border-radius:${u(e.radius)}` : ''
  const text = `font-size:${u(e.size)};text-align:${e.align};justify-content:${{ top: 'flex-start', middle: 'center', bottom: 'flex-end' }[e.valign]}${e.color ? `;color:${e.color}` : ''}`
  return `<div class="el el-${e.type}" data-el="${esc(e.id)}" style="${box};background:${fill}${stroke}${shape};${text}"><div class="el-text">${md(e.text)}</div></div>`
}

// Neues Element mit sinnvollen Vorgaben, mittig (n: wie viele schon da sind, damit sie nicht genau übereinanderliegen)
export function newEl (type, n = 0, extra = {}) {
  const off = (n % 6) * 24
  const base = {
    text: { w: 520, h: 90, text: 'Text eingeben' },
    image: { w: 480, h: 300 },
    rect: { w: 300, h: 180 },
    round: { w: 300, h: 180, radius: 24 },
    ellipse: { w: 220, h: 220 },
    line: { w: 300, h: 0 },
    arrow: { w: 300, h: 0 }
  }[type] || { w: 300, h: 180 }
  const w = extra.w ?? base.w; const h = extra.h ?? base.h
  const x = isLine(type) ? (SW - w) / 2 + off : (SW - w) / 2 + off
  const y = isLine(type) ? SH / 2 + off : (SH - h) / 2 + off
  return normalizeEl({ type, ...base, x, y, ...extra, w, h, id: Math.random().toString(16).slice(2, 12) })
}

// Umschließendes Rechteck (für Auswahl, Hilfslinien, Export)
export function elBox (e) {
  if (isLine(e.type)) return { x: Math.min(e.x, e.x + e.w), y: Math.min(e.y, e.y + e.h), w: Math.abs(e.w), h: Math.abs(e.h) }
  return { x: e.x, y: e.y, w: e.w, h: e.h }
}

// Einrasten an Folienrand/-mitte und an Kanten/Mitten anderer Elemente. Gibt Verschiebung und Hilfslinien zurück.
export function snap (box, others, tol = 8) {
  const xs = [0, SW / 2, SW]; const ys = [0, SH / 2, SH]
  for (const o of others) { xs.push(o.x, o.x + o.w / 2, o.x + o.w); ys.push(o.y, o.y + o.h / 2, o.y + o.h) }
  const best = (cands, edges) => {
    let r = null
    for (const c of cands) for (const e of edges) { const d = c - e; if (Math.abs(d) <= tol && (!r || Math.abs(d) < Math.abs(r.d))) r = { d, at: c } }
    return r
  }
  const bx = best(xs, [box.x, box.x + box.w / 2, box.x + box.w])
  const by = best(ys, [box.y, box.y + box.h / 2, box.y + box.h])
  return { dx: bx ? bx.d : 0, dy: by ? by.d : 0, gx: bx ? bx.at : null, gy: by ? by.at : null }
}
