// Tabellen direkt bearbeiten: reine Funktionen auf dem Markdown-Text. Jede gibt kleine Änderungen zurück
// ([{ from, to, insert }]), damit gleichzeitiges Schreiben anderer in derselben Tabelle erhalten bleibt.
import { tableAt, zellen } from './mdlisten.js'

const roh = s => String(s).replace(/\r?\n/g, ' ').trim()
export const zellText = s => s.replace(/\\\|/g, '|')
// Vor „|“ und am Zellenende muss die Zahl der Backslashes stimmen, sonst verschiebt sich die Spaltengrenze
export const maske = s => roh(s).replace(/(\\*)(\||$)/g, (_, b, strich) => b + (b.length % 2 === (strich ? 1 : 0) ? '' : '\\') + strich)

// { from, to, rows: [{ from, to, cells }], trenn: { from, to, cells }, spalten, richtung: ['', 'l', 'm', 'r'] }
export function lies (text, pos) {
  const t = tableAt(text, pos)
  if (!t) return null
  const from = t.rows[0].to + 1
  const e = text.indexOf('\n', from)
  const trenn = { from, to: e < 0 ? text.length : e }
  trenn.cells = zellen(text.slice(trenn.from, trenn.to), trenn.from)
  const richtung = trenn.cells.map(c => { const s = text.slice(c.from, c.to); return s.startsWith(':') ? s.endsWith(':') && s.length > 1 ? 'm' : 'l' : s.endsWith(':') ? 'r' : '' })
  return { ...t, trenn, spalten: t.rows[0].cells.length, richtung }
}
const zeile = n => '|' + '  |'.repeat(n)

export function setzeZelle (text, t, r, c, wert) {
  const row = t.rows[r]
  const w = maske(wert)
  const z = row.cells[c]
  if (z) {
    if (text.slice(z.from, z.to) === w) return []
    // ohne Leerzeichen am Rand („|a|“) bleibt die Zelle lesbar
    const vor = z.from === z.von ? ' ' : ''; const nach = z.to === z.bis ? ' ' : ''
    return [{ from: z.from, to: z.to, insert: vor + w + nach }]
  }
  // Zeile mit fehlenden Zellen auffüllen
  const s = text.slice(row.from, row.to).trimEnd()
  const fehlt = c - row.cells.length
  return [{ from: row.from + s.length, to: row.to, insert: (s.endsWith('|') && !s.endsWith('\\|') ? '' : ' |') + '  |'.repeat(fehlt) + ` ${w} |` }]
}
// neue Zeile unter r (0 = Kopfzeile)
export function neueZeile (text, t, r) {
  const at = r === 0 ? t.trenn.to : t.rows[r].to
  return [{ from: at, to: at, insert: '\n' + zeile(t.spalten) }]
}
export function loescheZeile (text, t, r) {
  if (r < 1 || !t.rows[r]) return []
  return [{ from: t.rows[r].from - 1, to: t.rows[r].to, insert: '' }]
}
const alle = t => [t.rows[0], t.trenn, ...t.rows.slice(1)]
// neue Spalte rechts von c
export function neueSpalte (text, t, c) {
  return alle(t).flatMap(z => {
    const x = z.cells[c]
    if (!x) return []
    const strich = text[x.bis] === '|'
    return [{ from: x.bis, to: x.bis, insert: (strich ? '|' : ' |') + (z === t.trenn ? ' --- ' : '  ') + (strich ? '' : '|') }]
  })
}
export function loescheSpalte (text, t, c) {
  if (t.spalten < 2) return []
  return alle(t).flatMap(z => {
    const x = z.cells[c]
    if (!x) return []
    return text[x.von - 1] === '|' && x.von > z.from ? [{ from: x.von - 1, to: x.bis, insert: '' }] : [{ from: x.von, to: Math.min(x.bis + 1, z.to), insert: '' }]
  })
}
export function richteAus (text, t, c, wie) {
  const x = t.trenn.cells[c]
  return x ? [{ from: x.from, to: x.to, insert: { l: ':---', m: ':---:', r: '---:' }[wie] || '---' }] : []
}
