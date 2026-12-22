// Design einer PowerPoint-Datei auslesen: Farben, Schriften, Logo und Hintergrund aus Theme, Master und Layouts.
// Nur lesen, kein XML-Parser mit Entitäten, keine externen Verweise. Suche mit indexOf statt verschachtelter
// Ausdrücke, damit absichtlich kaputte Dateien den Server nicht aufhalten.
import { unzipSync, strFromU8 } from 'fflate'
import { checkZip } from './guard.js'
import { bildpunkte, alsPng } from './boardrender.js'
import { passendeSchrift } from '../shared/presenton/eigen.js'
import { kontrast, mische } from '../shared/presenton/einfuegen.js'

const MAX_XML = 3_000_000; const MAX_BILD = 8_000_000; const MAX_FOLIEN = 60; const MAX_PUNKTE = 25_000_000

// ---------- XML in Stücken ----------
/** Alle Elemente <tag …>…</tag> (auch leere <tag …/>), ohne gleichnamige Verschachtelung */
function stuecke (xml, tag, max = 2000) {
  const out = []
  let i = 0
  while (out.length < max) {
    const a = xml.indexOf('<' + tag, i)
    if (a < 0) break
    if (!/[\s/>]/.test(xml[a + tag.length + 1] || '')) { i = a + tag.length; continue }
    const kopf = xml.indexOf('>', a); if (kopf < 0) break
    if (xml[kopf - 1] === '/') { out.push(xml.slice(a, kopf + 1)); i = kopf + 1; continue }
    const z = xml.indexOf(`</${tag}>`, kopf); if (z < 0) break
    out.push(xml.slice(a, z + tag.length + 3)); i = z + 1
  }
  return out
}
const erstes = (xml, tag) => stuecke(xml, tag, 1)[0] || ''
const kopfVon = s => s.slice(0, s.indexOf('>') + 1)
const attr = (s, name) => { const m = new RegExp(`\\s${name}="([^"]{0,400})"`).exec(kopfVon(s)); return m ? m[1] : null }

// ---------- Farben ----------
const klemme = v => Math.max(0, Math.min(1, v))
function hsl (hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; const d = max - min
  if (!d) return [0, 0, l]
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, d / (1 - Math.abs(2 * l - 1)), l]
}
function ausHsl (h, s, l) {
  const f = n => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }
  return '#' + [f(0), f(8), f(4)].map(v => Math.round(klemme(v) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()
}
/** Sättigung, wie man sie wahrnimmt: Abstand zwischen größtem und kleinstem Farbanteil */
const bunt = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return (Math.max(...c) - Math.min(...c)) / 255 }
const FARB_TAGS = ['a:srgbClr', 'a:schemeClr', 'a:sysClr', 'a:prstClr']
function farbeIn (xml, schema) {
  const t = FARB_TAGS.map(tag => [xml.indexOf('<' + tag + ' '), tag]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0])[0]
  if (!t) return null
  const s = erstes(xml.slice(t[0]), t[1]); const val = attr(s, 'val') || ''
  let c = t[1] === 'a:srgbClr' ? (/^[0-9a-f]{6}$/i.test(val) ? '#' + val.toUpperCase() : null)
    : t[1] === 'a:schemeClr' ? schema(val)
      : t[1] === 'a:sysClr' ? (/^[0-9a-f]{6}$/i.test(attr(s, 'lastClr') || '') ? '#' + attr(s, 'lastClr').toUpperCase() : null)
        : { white: '#FFFFFF', black: '#000000' }[val] || null
  if (!c) return null
  const wert = tag => { const e = erstes(s, tag); return e ? Number(attr(e, 'val')) / 100000 : null }
  const [mod, off, shade, tint] = ['a:lumMod', 'a:lumOff', 'a:shade', 'a:tint'].map(wert)
  if (mod !== null || off !== null) { const [h, sa, l] = hsl(c); c = ausHsl(h, sa, klemme(l * (mod ?? 1) + (off ?? 0))) }
  if (shade !== null) c = mische('#000000', c, klemme(shade))
  if (tint !== null) c = mische('#FFFFFF', c, klemme(tint))
  return c
}

// ---------- Bilder ----------
function bildart (b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'gif'
  return null
}
export function bildmasse (b) {
  const art = bildart(b); const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  try {
    if (art === 'png') return { b: v.getUint32(16), h: v.getUint32(20) }
    if (art === 'gif') return { b: v.getUint16(6, true), h: v.getUint16(8, true) }
    if (art === 'jpg') {
      for (let i = 2; i < b.length - 9;) {
        if (b[i] !== 0xff) { i++; continue }
        const m = b[i + 1]
        if (m === 0xff) { i++; continue }
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { b: v.getUint16(i + 7), h: v.getUint16(i + 5) }
        i += 2 + v.getUint16(i + 2)
      }
    }
  } catch {}
  return null
}
const ausRgb = (r, g, b) => '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase()
const hell = p => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]
/** toene: fünf typische Töne der sichtbaren Bildpunkte von dunkel nach hell, [] bei einem Logo mit eigenem Hintergrund; voll: Anteil sichtbarer Punkte */
async function toene (bild) {
  const px = await bildpunkte(bild, bildart(bild), 64, 64)
  if (!px) return { toene: [], voll: 1 }
  const da = []; let klar = 0; let alle = 0
  for (let i = 0; i < px.length; i += 4) { alle++; if (px[i + 3] < 40) klar++; else if (px[i + 3] > 160) da.push([px[i], px[i + 1], px[i + 2]]) }
  const voll = 1 - klar / alle
  if (!da.length || voll > 0.97) return { toene: [], voll }
  da.sort((a, b) => hell(a) - hell(b))
  return { toene: [0.1, 0.3, 0.5, 0.7, 0.9].map(q => ausRgb(...da[Math.floor(q * (da.length - 1))])), voll }
}
/** Mittlerer Ton des Bereichs, in dem Text steht, wenn das Bild dort ruhig genug ist; sonst null */
async function ruhigerTon (bild, text) {
  const B = 64; const H = 36
  const px = await bildpunkte(bild, bildart(bild), B, H, true)
  if (!px) return null
  const p = []
  for (let y = 2; y < H - 1; y++) for (let x = 4; x < B - 4; x++) { const i = (y * B + x) * 4; const a = px[i + 3] / 255; p.push([0, 1, 2].map(k => px[i + k] * a + 255 * (1 - a))) }
  const ton = ausRgb(...[0, 1, 2].map(k => p.reduce((s, q) => s + q[k], 0) / p.length))
  return p.filter(q => kontrast(ausRgb(...q), text) >= 4.5).length / p.length >= 0.98 ? ton : null
}

/** Großes Logo auf Bildschirmgröße bringen. In Halbierungen, sonst verlieren feine Linien und kleine Schrift Teile */
async function verkleinert (b) {
  let { bytes, art, masse } = b
  const ziel = Math.min(1, 480 / masse.b, 240 / masse.h)
  if (ziel > 0.75) return b
  try {
    let [w, h] = [masse.b, masse.h]; const [zb, zh] = [Math.round(w * ziel), Math.round(h * ziel)]
    while (w > zb) {
      [w, h] = w / 2 > zb ? [Math.round(w / 2), Math.round(h / 2)] : [zb, zh]
      bytes = await alsPng(bytes, art === 'jpg' ? 'image/jpeg' : `image/${art}`, Math.max(1, w), Math.max(1, h)); art = 'png'
    }
    return { bytes, art, masse: { b: Math.max(1, w), h: Math.max(1, h) } }
  } catch { return b }
}

// ---------- Datei lesen ----------
const KEIN = 'Die Datei ist keine PowerPoint-Präsentation (.pptx oder .potx).'
/** saveImage(bytes, ext) → URL. Ergebnis: { name, design, gefunden: { farben, schriften }, hinweise } */
export async function designAusPptx (buf, { saveImage, name = '' } = {}) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf || [])
  if (u8[0] !== 0x50 || u8[1] !== 0x4b) throw new Error(KEIN)
  checkZip(u8)
  let xmlSumme = 0
  const entpacke = pruefe => { try { return unzipSync(u8, { filter: pruefe }) } catch { throw new Error('Die Datei ist beschädigt.') } }
  const teile = entpacke(f => {
    const m = /^ppt\/(?:(?:theme|slideMasters|slideLayouts|slides)\/(?:_rels\/)?(theme|slideMaster|slideLayout|slide)(\d+)\.xml(?:\.rels)?|presentation\.xml|_rels\/presentation\.xml\.rels)$/.exec(f.name)
    if (!m || f.originalSize > MAX_XML || (m[1] === 'slide' && Number(m[2]) > MAX_FOLIEN)) return false
    return (xmlSumme += f.originalSize) < 60_000_000
  })
  const lies = n => (teile[n] ? strFromU8(teile[n]) : '')
  const verweise = pfad => {
    const i = pfad.lastIndexOf('/'); const ordner = pfad.slice(0, i)
    const out = new Map()
    for (const r of stuecke(lies(`${ordner}/_rels${pfad.slice(i)}.rels`), 'Relationship')) {
      if (attr(r, 'TargetMode') === 'External') continue
      const ziel = attr(r, 'Target') || ''
      const weg = ziel.startsWith('/') ? [] : ordner.split('/')
      for (const s of ziel.split('/')) if (s === '..') weg.pop(); else if (s && s !== '.') weg.push(s)
      out.set(attr(r, 'Id'), { art: (attr(r, 'Type') || '').split('/').pop(), pfad: weg.join('/') })
    }
    return out
  }
  const zu = (pfad, art) => [...verweise(pfad).values()].find(v => v.art === art)?.pfad
  const pres = lies('ppt/presentation.xml')
  if (!pres) throw new Error(KEIN)
  const presRels = verweise('ppt/presentation.xml')
  const groesse = erstes(pres, 'p:sldSz')
  const SB = Number(attr(groesse, 'cx')) || 12192000; const SH = Number(attr(groesse, 'cy')) || 6858000

  // Master: der, den die meisten Folien benutzen, sonst der erste
  const master = stuecke(pres, 'p:sldMasterId', 50).map(m => presRels.get(attr(m, 'r:id'))?.pfad).filter(p => p && lies(p))
  if (!master.length) throw new Error('In der Datei fehlt der Folienmaster. Bitte in PowerPoint öffnen und neu speichern.')
  const folien = Object.keys(teile).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
  const layoutVon = new Map(folien.map(f => [f, zu(f, 'slideLayout')]))
  const zahl = new Map(master.map(m => [m, 0]))
  for (const l of layoutVon.values()) { const m = l && zu(l, 'slideMaster'); if (zahl.has(m)) zahl.set(m, zahl.get(m) + 1) }
  const mPfad = [...zahl].sort((a, b) => b[1] - a[1])[0][0]
  const mXml = lies(mPfad)
  const layouts = [...verweise(mPfad).values()].filter(v => v.art === 'slideLayout' && lies(v.pfad)).map(v => v.pfad)
  const eigene = folien.filter(f => layouts.includes(layoutVon.get(f)))
  const theme = lies(zu(mPfad, 'theme') || '') || lies('ppt/theme/theme1.xml')

  // Farben des Themes, Namen wie bg1 und tx1 über die Zuordnung des Masters
  const schemaXml = erstes(theme, 'a:clrScheme'); const themeFarbe = {}
  for (const k of ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink']) { const c = farbeIn(erstes(schemaXml, 'a:' + k), () => null); if (c) themeFarbe[k] = c }
  const karte = erstes(mXml, 'p:clrMap')
  const schema = n => themeFarbe[attr(karte, n) || { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }[n] || n] || null

  const hintergrund = (xml, pfad) => {
    const bg = erstes(xml, 'p:bg'); if (!bg) return null
    const blip = erstes(erstes(bg, 'a:blipFill') || erstes(bg, 'p:blipFill'), 'a:blip')
    if (blip) return { bild: verweise(pfad).get(attr(blip, 'r:embed'))?.pfad || null }
    return { farbe: farbeIn(bg, schema) }
  }
  const mBg = hintergrund(mXml, mPfad)
  const grund = mBg?.farbe || schema('bg1') || '#FFFFFF'
  let text = farbeIn(erstes(erstes(mXml, 'p:bodyStyle'), 'a:solidFill'), schema) || schema('tx1') || '#000000'
  if (kontrast(text, grund) < 4.5) text = [schema('tx1'), schema('bg1'), schema('tx2')].find(c => c && kontrast(c, grund) >= 4.5) || (kontrast('#000000', grund) > 4.5 ? '#111111' : '#FFFFFF')

  // Hauptfarbe: die kräftige Farbe, die Master, Layouts und Folien am häufigsten benutzen; Akzent 1 mit Vorsprung
  const wie = new Map()
  const zaehle = (c, n) => { if (c && bunt(c) >= 0.25) wie.set(c, (wie.get(c) || 0) + n) }
  for (const pfad of [mPfad, ...layouts, ...eigene]) {
    const xml = lies(pfad); const jeDatei = new Map()
    for (const tag of ['a:schemeClr', 'a:srgbClr']) for (const s of stuecke(xml, tag)) { const c = tag === 'a:srgbClr' ? farbeIn(s, schema) : schema(attr(s, 'val') || ''); if (c) jeDatei.set(c, (jeDatei.get(c) || 0) + 1) }
    for (const [c, n] of jeDatei) zaehle(c, Math.min(n, 6)) // eine einzelne bunte Grafik soll nicht entscheiden
  }
  zaehle(themeFarbe.accent1, 6 + eigene.length); zaehle(themeFarbe.dk2, 2); zaehle(themeFarbe.accent2, 1)
  for (const k of ['accent3', 'accent4', 'accent5', 'accent6']) zaehle(themeFarbe[k], 0.1)
  const rang = [...wie].sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(c => kontrast(c, grund) >= 1.25)
  const haupt = rang[0] || (themeFarbe.accent1 && kontrast(themeFarbe.accent1, grund) >= 1.5 ? themeFarbe.accent1 : text)
  const zweit = rang.find(c => c !== haupt && kontrast(c, grund) >= 1.6 && Math.abs(hsl(c)[0] - hsl(haupt)[0]) > 0.04) || mische(haupt, text, 0.35)

  // Titelfolie: das Layout der ersten Folie, dazu das Layout vom Typ „title“
  const ersteFolie = presRels.get(attr(erstes(pres, 'p:sldId'), 'r:id'))?.pfad
  const titelLayouts = [...new Set([layoutVon.get(ersteFolie), layouts.find(l => attr(erstes(lies(l), 'p:sldLayout'), 'type') === 'title')])].filter(l => layouts.includes(l))
  const tBgs = titelLayouts.map(l => hintergrund(lies(l), l)).filter(Boolean)
  const tFarbe = tBgs.map(b => b.farbe).find(c => c && kontrast(c, grund) >= 1.6)
  const dk2 = themeFarbe.dk2
  const flaeche = tFarbe || (dk2 && bunt(dk2) >= 0.08 && kontrast(dk2, '#FFFFFF') >= 7 && kontrast(dk2, grund) >= 1.6 ? dk2 : haupt)

  // ---------- Bilder in Master, Layouts und Folien ----------
  const bilder = new Map() // Pfad → { orte, b, h, x, y, logo }
  const sammle = (pfad, art) => {
    const rel = verweise(pfad); const xml = lies(pfad)
    for (const p of stuecke(xml, 'p:pic', 60)) {
      const ziel = rel.get(attr(erstes(p, 'a:blip'), 'r:embed'))?.pfad; if (!ziel) continue
      const x = erstes(p, 'a:xfrm'); const aus = erstes(x, 'a:off'); const ext = erstes(x, 'a:ext')
      const e = bilder.get(ziel) || { orte: new Set(), art: new Set(), logo: false }
      e.orte.add(pfad); e.art.add(art)
      const m = { b: (Number(attr(ext, 'cx')) || 0) / SB, h: (Number(attr(ext, 'cy')) || 0) / SH, x: (Number(attr(aus, 'x')) || 0) / SB, y: (Number(attr(aus, 'y')) || 0) / SH }
      if (!e.masse || m.b * m.h > e.masse.b * e.masse.h) e.masse = m
      const cn = erstes(p, 'p:cNvPr')
      if (/logo|signet|wortmarke/i.test(`${attr(cn, 'name')} ${attr(cn, 'descr')} ${attr(cn, 'title')}`)) e.logo = true
      bilder.set(ziel, e)
    }
  }
  sammle(mPfad, 'master'); for (const l of layouts) sammle(l, titelLayouts.includes(l) ? 'titel' : 'layout'); for (const f of eigene) sammle(f, 'folie')
  const liste = [...bilder].map(([pfad, e]) => ({ pfad, ...e, flaeche: e.masse.b * e.masse.h }))
  const imMaster = b => b.art.has('master') || b.art.has('titel') || b.art.has('layout')
  const amRand = m => m.y + m.h / 2 < 0.25 || m.y + m.h / 2 > 0.75
  const logos = liste.filter(b => b.flaeche > 0.0008 && b.flaeche < 0.16 && b.masse.b < 0.6 && (b.logo || amRand(b.masse)) && (imMaster(b) || b.logo || (eigene.length >= 3 && b.orte.size >= eigene.length / 2)))
    .sort((a, b) => wert(b) - wert(a))
  function wert (b) { return (b.logo ? 40 : 0) + (b.art.has('master') ? 12 : 0) + (b.art.has('titel') ? 6 : 0) + Math.min(b.orte.size, 20) + (b.masse.x < 0.25 || b.masse.x + b.masse.b > 0.75 ? 3 : 0) }
  const titelbild = tBgs.find(b => b.bild)?.bild || liste.find(b => b.art.has('titel') && b.masse.b > 0.6 && b.masse.h > 0.25)?.pfad || null
  const flaechig = mBg?.bild || liste.find(b => b.art.has('master') && b.masse.b > 0.9 && b.masse.h > 0.9)?.pfad || null

  const gesucht = new Set([...logos.slice(0, 6).map(l => l.pfad), titelbild, flaechig].filter(p => p && /^ppt\/media\/[^/]+$/.test(p)))
  const medien = gesucht.size ? entpacke(f => gesucht.has(f.name) && f.originalSize <= MAX_BILD) : {}
  const hinweise = []
  const nimm = pfad => {
    const b = pfad && medien[pfad]; const art = b && bildart(b); const m = art && bildmasse(b)
    if (!m || !m.b || !m.h || m.b * m.h > MAX_PUNKTE) return null
    return { bytes: b, art, masse: m }
  }
  // Bis zu vier Logos zur Auswahl; vorn steht, was sich vom Hintergrund abhebt
  let logoWahl = []
  for (const l of logos.slice(0, 6)) {
    const b = nimm(l.pfad); if (!b || b.masse.b < 12 || b.masse.h < 12) continue
    const { toene: t, voll } = await toene(b.bytes)
    // fast leere Bilder sind Zierecken und Linien, kein Logo
    logoWahl.push({ b, toene: t, wert: wert(l) + (!t.length || t.filter(c => kontrast(c, grund) >= 1.6).length > 2 ? 60 : 0) - (voll < 0.08 ? 60 : 0) })
  }
  logoWahl = logoWahl.sort((a, b) => b.wert - a.wert).slice(0, 4)
  for (const l of logoWahl) l.b = await verkleinert(l.b)
  logoWahl = logoWahl.map(({ b, toene }) => ({ url: saveImage?.(Buffer.from(b.bytes), b.art), b: b.masse.b, h: b.masse.h, toene })).filter(l => l.url)
  const logo = logoWahl[0] || null
  if (!logo) hinweise.push(logos.length ? 'Das Logo liegt in einem Format vor, das CollabHub nicht lesen kann (etwa EMF). Als PNG im Folienmaster klappt es.' : 'Im Folienmaster steht kein Logo als Bild.')
  let titel = null
  const tb = nimm(titelbild)
  if (tb) { const url = saveImage?.(Buffer.from(tb.bytes), tb.art); if (url) titel = { url } }
  let boden = null
  const fb = nimm(flaechig)
  if (fb) {
    const ton = await ruhigerTon(fb.bytes, text)
    const url = ton && saveImage?.(Buffer.from(fb.bytes), fb.art)
    if (url) boden = { url, ton }
    else hinweise.push('Das Hintergrundbild ist zu unruhig für gut lesbaren Text. Die Folien bekommen die Hintergrundfarbe.')
  }

  // ---------- Schriften ----------
  const themenschrift = k => attr(erstes(erstes(theme, `a:${k}Font`), 'a:latin'), 'typeface') || ''
  const stil = (tag, k) => { const s = attr(erstes(erstes(mXml, tag), 'a:latin'), 'typeface') || ''; return !s || s.startsWith('+') ? themenschrift(k) : s }
  const klar = s => s.replace(/&amp;/g, '&').replace(/&[#\w]+;/g, '').slice(0, 60)
  const original = { titel: klar(stil('p:titleStyle', 'major')), text: klar(stil('p:bodyStyle', 'minor')) }
  const schrift = { titel: passendeSchrift(original.titel || original.text), text: passendeSchrift(original.text || original.titel) }
  for (const s of new Set([original.titel, original.text].filter(Boolean))) { const p = passendeSchrift(s); if (p.toLowerCase() !== s.toLowerCase()) hinweise.push(`Die Schrift „${s}“ gibt es in CollabHub nicht. Dafür steht „${p}“.`) }

  const farben = [...new Set([haupt, zweit, flaeche, ...rang, ...['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'dk2', 'lt2'].map(k => themeFarbe[k]), text, grund].filter(Boolean))].slice(0, 14)
  const reihe = [...new Set([haupt, zweit, ...['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(k => themeFarbe[k])].filter(Boolean))].slice(0, 8)
  return {
    name: String(name).replace(/\.(pptx|potx)$/i, '').replace(/[_\s]+/g, ' ').trim().slice(0, 60) || 'Eigene Vorlage',
    design: { farben: { haupt, flaeche, zweit, text, grund, reihe }, schrift, logo, titelbild: titel, hintergrundbild: boden },
    gefunden: { farben, schriften: original, logos: logoWahl }, hinweise
  }
}
