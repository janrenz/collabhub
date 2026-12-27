// Schriftmaße für das Zeichnen auf dem Server: liest Zeichenbreiten aus den TTF-Dateien (cmap, hmtx) in dist/tafel-ttf.
// Ersatz für den Canvas des Browsers, mit dem das Whiteboard dort Texte misst und umbricht.
import fs from 'node:fs'

const ORDNER = new URL('../../dist/tafel-ttf/', import.meta.url)
const NAMEN = { 'DM Sans': 'dm-sans', 'Noto Sans': 'noto-sans', 'EB Garamond': 'eb-garamond', 'Roboto Mono': 'roboto-mono', Caveat: 'caveat' }

export function liesTtf (b) {
  const tab = {}
  for (let i = 0; i < b.readUInt16BE(4); i++) { const o = 12 + i * 16; tab[b.toString('latin1', o, o + 4)] = b.readUInt32BE(o + 8) }
  const einheit = b.readUInt16BE(tab.head + 18); const oben = b.readInt16BE(tab.hhea + 4); const unten = -b.readInt16BE(tab.hhea + 6)
  const metriken = b.readUInt16BE(tab.hhea + 34)
  const breite = g => b.readUInt16BE(tab.hmtx + 4 * Math.min(g, metriken - 1)) / einheit
  const zeichen = new Map()
  for (let i = 0; i < b.readUInt16BE(tab.cmap + 2); i++) {
    const t = tab.cmap + b.readUInt32BE(tab.cmap + 8 + i * 8)
    if (b.readUInt16BE(t) === 12) {
      for (let k = 0; k < b.readUInt32BE(t + 12); k++) { const g = t + 16 + k * 12; for (let c = b.readUInt32BE(g), n = b.readUInt32BE(g + 8); c <= b.readUInt32BE(g + 4); c++, n++) zeichen.set(c, breite(n)) }
    } else if (b.readUInt16BE(t) === 4) {
      const n = b.readUInt16BE(t + 6) / 2; const ende = t + 14; const start = ende + 2 * n + 2
      for (let k = 0; k < n; k++) {
        const s = b.readUInt16BE(start + 2 * k); const e = b.readUInt16BE(ende + 2 * k); const d = b.readUInt16BE(start + 2 * n + 2 * k); const rp = start + 4 * n + 2 * k; const r = b.readUInt16BE(rp)
        for (let c = s; c <= e && c < 0xffff; c++) { const g = r ? b.readUInt16BE(rp + r + 2 * (c - s)) : c; if (g || !r) zeichen.set(c, breite(r ? (g + d) & 0xffff : (c + d) & 0xffff)) }
      }
    }
  }
  return { zeichen, oben: oben / einheit, unten: unten / einheit }
}

let geladen = null
export function schriften () {
  if (geladen) return geladen
  geladen = new Map()
  try { for (const f of fs.readdirSync(ORDNER).filter(f => f.endsWith('.ttf')).sort()) geladen.set(f.replace('.ttf', ''), fs.readFileSync(new URL(f, ORDNER))) } catch { /* ohne Build: Breiten werden geschätzt */ }
  return geladen
}
const masse = new Map()
function mass (font) {
  if (masse.has(font)) return masse.get(font)
  const groesse = +(/([\d.]+)px/.exec(font)?.[1] || 16)
  const familie = Object.entries(NAMEN).find(([n]) => font.includes(n))?.[1] || 'dm-sans'
  const gewicht = +(/(?:^|\s)([1-9]00)\s/.exec(font)?.[1] || 400) >= 600 ? 600 : 400
  const art = /italic/.test(font) ? 'italic' : 'normal'
  const alle = schriften()
  const datei = [`${familie}-${gewicht}-${art}`, `${familie}-${gewicht}-normal`, `${familie}-400-normal`].find(n => alle.has(n))
  if (datei && !masse.has(datei)) masse.set(datei, liesTtf(alle.get(datei)))
  const m = { groesse, ttf: masse.get(datei) }
  if (masse.size > 500) masse.clear()
  masse.set(font, m); return m
}
/** Messfläche mit dem Teil der Canvas-Schnittstelle, den das Whiteboard zum Umbrechen braucht */
export function messen () {
  return {
    font: '400 16px "DM Sans"', textBaseline: 'top',
    measureText (text) {
      const { groesse, ttf } = mass(this.font)
      let w = 0
      for (const z of String(text)) w += ttf?.zeichen.get(z.codePointAt(0)) ?? (z.codePointAt(0) > 0x2e80 ? 1 : 0.55)
      return { width: w * groesse }
    }
  }
}
