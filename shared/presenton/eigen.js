// Eigene Vorlagen aus einer PowerPoint-Datei: Aus einem Design (Farben, Schriften, Logo, Hintergrund) und den Layouts der
// Vorlage „Petrol“ wird eine vollständige Vorlage. Reine Funktionen für Server und Browser (Vorschau im Dialog).
// Gespeichert wird nur das Design; die Vorlage entsteht daraus immer gleich.
import { mitFreien } from './frei.js'
import { kontrast, mische } from './einfuegen.js'
import { SLIDE_W, SLIDE_H } from './insert.js'

export const BASIS = 'petrol'
export const EIGEN_ID = /^eigen-[a-f0-9]{32}$/
export const istEigeneVorlage = id => EIGEN_ID.test(String(id || ''))

// Schriften, die CollabHub ausliefert, mit ihrer Breite im Vergleich zu Source Sans 3 (gemessen): breitere werden kleiner gesetzt
export const SCHRIFTEN = {
  'Source Sans 3': 1, Lato: 1.06, 'Albert Sans': 1.1, 'DM Sans': 1, 'Rethink Sans': 1.1, Montserrat: 1.2, Poppins: 1.18,
  Tinos: 0.98, 'Playfair Display': 1.09, 'JetBrains Mono': 1.46
}
const AEHNLICH = [
  [/mono|courier|consol|menlo|code/i, 'JetBrains Mono'],
  [/playfair|didot|bodoni|abril/i, 'Playfair Display'],
  [/times|georgia|cambria|garamond|palatino|book antiqua|bookman|baskerville|caslon|minion|merriweather|constantia|charter|serif(?! sans)|roman|slab|rockwell/i, 'Tinos'],
  [/montserrat|gotham|proxima|avenir|futura|century gothic|raleway|josefin|metropolis|gilroy/i, 'Montserrat'],
  [/poppins|quicksand|nunito|rounded|comfortaa/i, 'Poppins'],
  [/rethink/i, 'Rethink Sans'], [/dm sans|circular/i, 'DM Sans'],
  [/calibri|carlito|lato|corbel|candara/i, 'Lato'],
  [/arial|helvetica|inter|roboto|aptos|liberation sans|albert/i, 'Albert Sans']
]
/** Passende Schrift, die CollabHub mitbringt. Gleicher Name zuerst, sonst eine ähnliche. */
export function passendeSchrift (name) {
  const n = String(name || '').trim().toLowerCase()
  const gleich = Object.keys(SCHRIFTEN).find(s => n === s.toLowerCase() || n.startsWith(s.toLowerCase() + ' '))
  if (gleich) return gleich
  if (/sans[ -]?serif/.test(n)) return 'Source Sans 3'
  return AEHNLICH.find(([re]) => re.test(n))?.[1] || 'Source Sans 3'
}

// ---------- Design prüfen ----------
const hex = v => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toUpperCase() : null)
const mass = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(max, Math.round(v)) : null)
export const FARBEN = [['haupt', 'Hauptfarbe'], ['flaeche', 'Titelfläche'], ['zweit', 'Zweite Farbe'], ['text', 'Text'], ['grund', 'Hintergrund']]
const STANDARD = { haupt: '#1B6467', flaeche: '#142A30', zweit: '#2E8A8C', text: '#13262D', grund: '#FFFFFF' }
/** Nur bekannte Felder mit gültigen Werten. eigenesBild(url) sagt, ob das Bild auf diesem Server liegt. */
export function normalisiere (d, eigenesBild = () => true) {
  const url = u => (typeof u === 'string' && u.length < 500 && eigenesBild(u) ? u : null)
  const f = d?.farben || {}; const farben = {}
  for (const [k] of FARBEN) farben[k] = hex(f[k]) || STANDARD[k]
  farben.reihe = (Array.isArray(f.reihe) ? f.reihe : []).map(hex).filter(Boolean).slice(0, 8)
  const schrift = k => (Object.hasOwn(SCHRIFTEN, d?.schrift?.[k]) ? d.schrift[k] : 'Source Sans 3')
  const l = d?.logo; const t = d?.titelbild; const h = d?.hintergrundbild
  return {
    farben, schrift: { titel: schrift('titel'), text: schrift('text') },
    logo: url(l?.url) ? { url: l.url, b: mass(l.b, 20000) || 200, h: mass(l.h, 20000) || 60, toene: (Array.isArray(l.toene) ? l.toene : []).map(hex).filter(Boolean).slice(0, 5) } : null,
    titelbild: url(t?.url) ? { url: t.url } : null,
    hintergrundbild: url(h?.url) && hex(h.ton) ? { url: h.url, ton: hex(h.ton) } : null
  }
}

// ---------- Lesbare Farben ----------
const besser = (grund, ...wahl) => wahl.reduce((a, b) => (kontrast(b, grund) > kontrast(a, grund) ? b : a))
/** farbe so weit abdunkeln oder aufhellen, bis sie auf grund mindestens ziel erreicht; der Farbton bleibt möglichst */
export function lesbarAuf (farbe, grund, ziel = 4.5) {
  if (kontrast(farbe, grund) >= ziel) return farbe
  const zu = besser(grund, '#000000', '#FFFFFF')
  for (let t = 0.05; t < 1; t += 0.05) { const f = mische(farbe, zu, t); if (kontrast(f, grund) >= ziel) return f }
  return zu
}

// ---------- Vorlage bauen ----------
const kopie = v => JSON.parse(JSON.stringify(v))
const LOGO = { rechts: 1200, y: 24, b: 200, h: 60 }
const rahmen = e => {
  const xs = (e.points || []).map(p => p.x); const ys = (e.points || []).map(p => p.y)
  const o = { x: e.position?.x || 0, y: e.position?.y || 0 }
  return { x1: o.x + Math.min(...xs), y1: o.y + Math.min(...ys), x2: o.x + Math.max(...xs), y2: o.y + Math.max(...ys) }
}
const bild = (url, x, y, width, height, fit) => ({ type: 'image', position: { x, y }, size: { width, height }, rotation: 0, data: url, fit, decorative: true, is_icon: false })
const flaeche = (x, y, b, h, color, radius) => ({ type: 'vector', shape: 'polygon', fill: { color }, points: [{ x, y }, { x: x + b, y }, { x: x + b, y: y + h }, { x, y: y + h }], closed: true, ...(radius ? { corner_radii: [radius, radius, radius, radius] } : {}) })
const HELL = '#FFFFFF'

/** basis: Vorlage Petrol, design: aus normalisiere(), kopf: { id, name } */
export function vorlageAus (basis, design, { id, name = 'Eigene Vorlage' } = {}) {
  const t = kopie(mitFreien({ ...basis, id: BASIS }))
  const { farben: f, schrift } = design
  const zart = mische(f.grund, f.haupt, 0.09)
  const linie = mische(f.grund, f.text, 0.18)
  const FUELL = { '#FFFFFF': f.grund, '#EDF4F2': zart, '#C6DCD9': mische(f.grund, f.haupt, 0.22), '#142A30': f.flaeche, '#13262D': f.flaeche, '#1B6467': f.haupt, '#D1DFDB': linie, '#2E8A8C': f.zweit, '#A1D7D1': f.zweit }
  // Schriftfarbe nach Aufgabe und dem Grund, auf dem der Text wirklich steht
  const textfarbe = (alt, grund) => {
    const dunkel = kontrast(HELL, grund) >= kontrast(f.text, grund) ? HELL : f.text
    switch (alt) {
      case '#FFFDFC': case '#FFFFFF': return lesbarAuf(dunkel, grund)
      case '#C6DCD9': return lesbarAuf(mische(dunkel, grund, 0.15), grund)
      case '#A1D7D1': return lesbarAuf(mische(f.zweit, dunkel, 0.35), grund)
      case '#1B6467': return lesbarAuf(f.haupt, grund)
      case '#364F56': return lesbarAuf(mische(f.text, grund, 0.18), grund)
      default: return lesbarAuf(f.text, grund)
    }
  }
  for (const l of t.layouts) {
    const boden = design.hintergrundbild ? design.hintergrundbild.ton : f.grund
    const flaechen = [] // gezeichnete Flächen in Reihenfolge, für den Grund unter einem Text
    const grundBei = (x, y) => flaechen.findLast(r => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2)?.farbe || boden
    const teil = l.components.find(c => c.id === 'rahmen')
    const logoTeil = teil?.elements.findIndex(e => e.type === 'image' && e.name === 'logo') ?? -1
    if (logoTeil >= 0) teil.elements.splice(logoTeil, 1)
    // Titelfolie mit Bild: Kopf mit Logo, Bild als Streifen, darunter die Titelfläche mit den Texten
    if (l.id === 'titel' && design.titelbild && teil) {
      teil.elements[1] = flaeche(0, 350, SLIDE_W, SLIDE_H - 350, '#142A30')
      teil.elements.splice(1, 0, bild(design.titelbild.url, 0, 108, SLIDE_W, 242, 'cover'))
      for (const e of l.components.flatMap(c => c.elements)) if (e.name === 'titel') e.position.y = 392; else if (e.name === 'untertitel') e.position.y = 518
    }
    for (const c of l.components) {
      for (const e of c.elements) {
        if (e.type !== 'vector') continue
        if (e.fill?.color) {
          const alt = e.fill.color.toUpperCase()
          e.fill.color = FUELL[alt] || e.fill.color
          const r = rahmen(e)
          const [mx, my] = [(r.x1 + r.x2) / 2, (r.y1 + r.y2) / 2]
          // Hauptfarbe auf einer Fläche in fast derselben Farbe (Titelfläche = Hauptfarbe): abheben
          if (['#1B6467', '#2E8A8C'].includes(alt)) { const g = grundBei(mx, my); if (kontrast(e.fill.color, g) < 1.3) e.fill.color = mische(e.fill.color, besser(g, '#000000', HELL), 0.3) }
          const voll = r.x1 <= 0 && r.y1 <= 0 && r.x2 >= SLIDE_W && r.y2 >= SLIDE_H
          flaechen.push({ ...r, farbe: voll && alt === '#FFFFFF' ? boden : mische(grundBei(mx, my), e.fill.color, e.fill.opacity ?? 1) })
        }
        if (e.stroke?.color) e.stroke.color = FUELL[e.stroke.color.toUpperCase()] || e.stroke.color
      }
    }
    const setze = (font, grund) => {
      if (!font) return
      font.color = textfarbe(String(font.color || '').toUpperCase(), grund)
      font.family = font.bold ? schrift.titel : schrift.text
      // Kleine Schrift (Überzeile, Seitenzahl) bleibt, wie sie ist
      if (font.size > 20) font.size = Math.round(font.size * Math.min(1, 1.04 / SCHRIFTEN[font.family]) * 10) / 10
    }
    for (const c of l.components) {
      for (const e of c.elements) {
        if (e.type !== 'text' && e.type !== 'text-list') continue
        const p = { x: (c.position?.x || 0) + e.position.x, y: (c.position?.y || 0) + e.position.y }
        const grund = grundBei(p.x + e.size.width / 2, p.y + e.size.height / 2)
        setze(e.font, grund)
        for (const r of [...(e.runs || []), ...(e.items || []).flat()]) setze(r.font, grund)
      }
    }
    if (!teil) continue
    // Hintergrundbild nur unter hellen Folien, nicht unter Titelflächen
    if (design.hintergrundbild && l.id !== 'titel' && flaechen[0]?.farbe === boden) teil.elements.splice(1, 0, bild(design.hintergrundbild.url, 0, 0, SLIDE_W, SLIDE_H, 'cover'))
    // Logo oben rechts, in seinem Seitenverhältnis. Hebt es sich vom Grund nicht ab, bekommt es ein eigenes Feld
    if (design.logo && logoTeil >= 0) {
      const { b, h, toene, url } = design.logo
      const k = Math.min(LOGO.b / b, LOGO.h / h)
      const [w2, h2] = [Math.max(1, Math.round(b * k)), Math.max(1, Math.round(h * k))]
      const x = LOGO.rechts - w2; const y = LOGO.y + Math.round((LOGO.h - h2) / 2)
      const sichtbar = g => !toene.length || toene.filter(q => kontrast(q, g) >= (kontrast(g, f.grund) < 1.3 ? 1.5 : 2.5)).length > toene.length / 2
      const g = grundBei(x + w2 / 2, y + h2 / 2)
      if (!sichtbar(g)) teil.elements.push(flaeche(x - 12, y - 8, w2 + 24, h2 + 16, sichtbar(HELL) ? HELL : f.flaeche, 8))
      teil.elements.push(bild(url, x, y, w2, h2, 'contain'))
    }
  }
  const reihe = [...new Set([f.haupt, f.zweit, ...f.reihe])].filter(x => kontrast(x, f.grund) >= 1.5)
  for (const m of [0.3, 0.55, 0.75]) for (const x of [f.haupt, f.zweit, f.text]) reihe.push(mische(x, f.grund, m))
  const farben = { primary: f.haupt, background: f.grund, card: zart, stroke: linie, primary_text: lesbarAuf(f.text, f.grund), background_text: lesbarAuf(f.text, f.grund) }
  for (let i = 0; i < 10; i++) farben[`graph_${i}`] = reihe[i % reihe.length]
  const quelle = s => `https://fonts.googleapis.com/css2?family=${encodeURIComponent(s).replace(/%20/g, '+')}&display=swap`
  return {
    ...t, id, name, description: 'Eigene Vorlage mit Farben, Schriften, Logo und Hintergrund aus einer PowerPoint-Datei.',
    fonts: Object.fromEntries([...new Set([schrift.text, schrift.titel])].map(s => [s, quelle(s)])),
    theme: { ...t.theme, colors: farben, fonts: { textFont: { name: schrift.text, url: quelle(schrift.text) } } }
  }
}
