// Vergleichen, Ordnen und Markieren für die Suche (Server und Browser). Groß/klein, Umlaute und Akzente zählen nicht,
// mehrere Wörter dürfen in beliebiger Reihenfolge stehen, alle müssen vorkommen.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const AKZENT = /\p{M}/gu
export const falte = t => String(t ?? '').normalize('NFD').replace(AKZENT, '').toLowerCase().replaceAll('ß', 'ss')

// Gefaltet mit Rückweg: orte[i] = Stelle des i-ten gefalteten Zeichens im Original
function mitOrten (t) {
  let s = ''; const orte = []; let i = 0
  for (const z of t) { const f = falte(z); for (let k = 0; k < f.length; k++) orte.push(i); s += f; i += z.length }
  orte.push(t.length)
  return { s, orte }
}
export const MAX_WORTE = 8
export const worte = q => [...new Set(falte(String(q ?? '').slice(0, 200)).split(/\s+/).filter(Boolean))].slice(0, MAX_WORTE)
const wortanfang = (s, w) => { for (let i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) if (!i || !/[\p{L}\p{N}]/u.test(s[i - 1])) return true; return false }

// 0 Titelanfang, 1 Wortanfang im Titel, 2 im Titel, 3 (auch) im Inhalt, -1 kein Treffer. titel und text sind gefaltet.
export function rang (w, titel, text = '') {
  if (!w.length || !w.every(x => titel.includes(x) || text.includes(x))) return -1
  if (!w.every(x => titel.includes(x))) return 3
  if (titel.startsWith(w[0])) return 0
  return w.every(x => wortanfang(titel, x)) ? 1 : 2
}

// Fundstellen als [von, bis] im Original, sortiert und ohne Überschneidung
export function stellen (t, w) {
  const { s, orte } = mitOrten(String(t ?? '')); const alle = []
  for (const x of w) for (let i = s.indexOf(x); i >= 0; i = s.indexOf(x, i + x.length)) {
    let bis = orte[i + x.length]; const von = orte[i]
    if (bis === von) bis = orte.find(o => o > von) ?? t.length // halbes ß
    while (bis < t.length && /\p{M}/u.test(t[bis])) bis++
    alle.push([von, bis])
  }
  alle.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const out = []
  for (const r of alle) { const l = out.at(-1); if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else out.push(r) }
  return out
}
// Text maskiert, Fundstellen in <mark>
export function markiert (t, q) {
  t = String(t ?? ''); let out = ''; let p = 0
  for (const [a, b] of stellen(t, Array.isArray(q) ? q : worte(q))) { out += esc(t.slice(p, a)) + '<mark>' + esc(t.slice(a, b)) + '</mark>'; p = b }
  return out + esc(t.slice(p))
}

// Markdown-Zeichen weg, Text bleibt
export const ohneMarkdown = t => String(t ?? '')
  .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1').replace(/^\s*(?:```|~~~).*$/gm, ' ').replace(/^\s*\|?[\s:|-]*-{3,}[\s:|-]*$/gm, ' ')
  .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/gm, '').replace(/\*\*|__|~~|`/g, '').replace(/(^|\s)[*_](\S[^*_\n]*?\S|\S)[*_](?=\W|$)/g, '$1$2').replace(/\s*\|\s*/g, ' ')
  .replace(/\s+/g, ' ').trim()

// Ausschnitt um die erste Fundstelle als reiner Text; höchstens `vor` Zeichen davor, damit der Treffer in einer Zeile sichtbar bleibt
export function ausschnitt (t, w, { vor = 25, nach = 110 } = {}) {
  t = String(t ?? '')
  const gefaltet = falte(t); let i = -1
  for (const x of w) { const k = gefaltet.indexOf(x); if (k >= 0 && (i < 0 || k < i)) i = k }
  if (i < 0) return ''
  // Falten ändert Längen nur selten; großzügiges Fenster im Original statt einer Karte über den ganzen Text
  const weite = 400 + Math.abs(gefaltet.length - t.length)
  const a = Math.max(0, i - weite); const zeile = a ? t.indexOf('\n', a) + 1 || a : 0
  const fenster = t.slice(zeile > i ? a : zeile, i + weite)
  let rein = ohneMarkdown(fenster); let [erste] = stellen(rein, w)
  if (!erste) { rein = fenster.replace(/\s+/g, ' ').trim(); [erste] = stellen(rein, w) }
  if (!erste) return ''
  let von = Math.max(0, erste[0] - vor)
  if (von) { const l = rein.indexOf(' ', von); if (l >= 0 && l < erste[0]) von = l + 1 }
  const bis = Math.min(rein.length, erste[1] + nach)
  return (von ? '… ' : '') + rein.slice(von, bis).trim() + (bis < rein.length ? ' …' : '')
}
