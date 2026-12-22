// Vorschläge für Texte: Änderungen, die erst gelten, wenn jemand sie annimmt. Sie liegen neben dem Text
// (Y.Array 'vorschlaege'), der Text selbst bleibt bis dahin unverändert: Export, Links und Druck bleiben sauber.
// Browser (web/kinds/mdvorschlag.js) und Server (MCP-Werkzeug suggest) nutzen dieselben Funktionen.
import * as Y from 'yjs'

export const wort = (s, i) => i >= 0 && i < s.length && (/[\p{L}\p{N}]/u.test(s[i]) || (/[:.,]/.test(s[i]) && /\d/.test(s[i - 1] || '') && /\d/.test(s[i + 1] || '')))
// Gemeinsamen Anfang und Schluss abziehen, aber ganze Wörter behalten: „um 8:15 Uhr“ → „um 8:30 Uhr“ wird „8:15“ → „8:30“
export function kuerze (alt, neu) {
  let p = 0; const m = Math.min(alt.length, neu.length)
  while (p < m && alt[p] === neu[p]) p++
  while (p > 0 && wort(alt, p - 1) && (wort(alt, p) || wort(neu, p))) p--
  let s = 0
  while (s < m - p && alt[alt.length - 1 - s] === neu[neu.length - 1 - s]) s++
  while (s > 0 && wort(alt, alt.length - s) && (wort(alt, alt.length - s - 1) || wort(neu, neu.length - s - 1)) && (alt.length - s - 1 >= p || neu.length - s - 1 >= p)) s--
  return { von: p, alt: alt.slice(p, alt.length - s), neu: neu.slice(p, neu.length - s) }
}

export const vorschlaegeOf = ydoc => ydoc.getArray('vorschlaege')
const stelle = (ydoc, json) => { try { return Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(JSON.parse(json)), ydoc)?.index ?? null } catch { return null } }
const setzeStelle = (m, ytext, from, to) => {
  const r = (i, a) => JSON.stringify(Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(ytext, i, a)))
  m.set('von', from === to ? r(from, -1) : r(from, 0)); m.set('bis', r(to, -1))
}
// Alle offenen Vorschläge mit ihrer jetzigen Stelle; passt: Der Text dort ist noch der, für den der Vorschlag galt
export function liste (ydoc) {
  const text = ydoc.getText('md').toString()
  const out = vorschlaegeOf(ydoc).toArray().filter(m => m instanceof Y.Map).map((m, nr) => {
    const { von, bis, ...v } = m.toJSON()
    const a = stelle(ydoc, von); const b = stelle(ydoc, bis)
    const alt = String(v.alt || '')
    let from = a ?? 0; let to = Math.max(from, b ?? from)
    let passt = a !== null && b !== null && text.slice(from, to) === alt
    // Stelle verloren (gelöscht und wiederhergestellt): ein längerer Text, den es genau einmal gibt, ist sie
    if (!passt && alt.length >= 12) { const i = text.indexOf(alt); if (i >= 0 && text.indexOf(alt, i + 1) < 0) { from = i; to = i + alt.length; passt = true } }
    return { ...v, id: String(v.id || ''), nr, alt, neu: String(v.neu || ''), from, to, passt }
  })
  out.sort((x, y) => x.from - y.from || x.nr - y.nr)
  // Überschneidungen: gruppe = gemeinsame Nummer, von jeder Gruppe kann nur einer gelten
  for (const v of out) { v.strittig = v.passt && out.some(o => o !== v && o.passt && v.from < o.to && o.from < v.to); v.start = v.from }
  let g = null; let gruppe = 0
  for (const v of out) { if (!v.strittig) continue; if (!g || v.from >= g.to) g = { from: v.from, to: v.to, nr: ++gruppe }; g.to = Math.max(g.to, v.to); v.gruppe = g.nr; v.start = g.from }
  return out.sort((x, y) => x.start - y.start || (x.gruppe || 0) - (y.gruppe || 0) || x.nr - y.nr)
}
const finde = (arr, id) => arr.toArray().findIndex(m => m.get?.('id') === id)
export const MAX_OFFEN = 500
// Neu anlegen oder (mit gleicher id) ändern. wer: { id, name, kind, color }. frisch: Stelle neu schreiben, auch wenn sie stimmt
export function setze (ydoc, { id, from, to, neu, grund }, wer, frisch = false) {
  const ytext = ydoc.getText('md'); const arr = vorschlaegeOf(ydoc)
  const alt = ytext.toString().slice(from, to); const i = finde(arr, id); const da = i >= 0 ? arr.get(i) : null
  if (!da && arr.length >= MAX_OFFEN) throw new Error('Es gibt schon sehr viele offene Vorschläge. Bitte zuerst einige annehmen oder ablehnen.')
  const m = da || new Y.Map()
  const s = (k, w) => { if (!da || da.get(k) !== w) m.set(k, w) }
  s('alt', alt); s('neu', neu)
  if (!da) { m.set('id', id); m.set('author', wer.id || ''); m.set('name', wer.name || 'Unbekannt'); m.set('kind', wer.kind || 'human'); m.set('color', wer.color || ''); m.set('at', Date.now()) }
  if (grund !== undefined) s('grund', grund)
  if (!da || frisch || stelle(ydoc, da.get('von')) !== from || stelle(ydoc, da.get('bis')) !== to) setzeStelle(m, ytext, from, to)
  if (!da) arr.push([m])
}
// Die Stelle hat jemand geändert: Der Vorschlag bleibt mit dem alten Wortlaut stehen und passt damit nicht mehr
export function halteFest (ydoc, { id, from, to, alt, neu }, wer) {
  const arr = vorschlaegeOf(ydoc); const i = finde(arr, id); const da = i >= 0 ? arr.get(i) : null
  if (da && da.get('alt') === alt) { if (da.get('neu') !== neu) da.set('neu', neu); return }
  setze(ydoc, { id, from, to, neu }, wer); arr.get(finde(arr, id)).set('alt', alt)
}
export function entferne (ydoc, ids) { const arr = vorschlaegeOf(ydoc); for (const id of ids) { const i = finde(arr, id); if (i >= 0) arr.delete(i) } }
// Annehmen in der Reihenfolge der Entstehung; was danach nicht mehr passt, bleibt stehen. → angenommene ids
export function nimmAn (ydoc, ids) {
  const ytext = ydoc.getText('md'); const ok = []
  for (const { id } of liste(ydoc).filter(v => ids.includes(v.id)).sort((a, b) => a.nr - b.nr)) {
    const v = liste(ydoc).find(x => x.id === id); if (!v?.passt) continue
    if (v.to > v.from) ytext.delete(v.from, v.to - v.from)
    if (v.neu) ytext.insert(v.from, v.neu)
    entferne(ydoc, [id]); ok.push(id)
  }
  return ok
}
// Markdown kurz und lesbar für Karten und Einblendungen
export const lesbar = s => s.replace(/^[ \t>]*\[![A-Za-z]+\][ \t]*/gm, 'Hinweis: ').replace(/^\s*[-*+] \[ \] /gm, '☐ ').replace(/^\s*[-*+] \[[xX]\] /gm, '☑ ').replace(/^\s*[-*+] /gm, '• ').replace(/^\s{0,3}(#{1,6}|>) ?/gm, '').replace(/!\[([^\]]*)\]\([^)]*\)/g, '[Bild: $1]').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|~~|`)(?=\S)(.+?)\1/g, '$2').replace(/(^|[^*\w])[*_](?=\S)([^*_\n]+)[*_](?!\w)/g, '$1$2').replace(/\\\n/g, '\n').replace(/\n{2,}/g, '\n').trim()
