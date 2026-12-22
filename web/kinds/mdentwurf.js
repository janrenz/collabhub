// Entwurf im Modus „Vorschlagen“: Man schreibt in einer eigenen Fassung, der gemeinsame Text bleibt unverändert.
// D ist die Änderung vom gemeinsamen Text zum Entwurf (ChangeSet). Reine Funktionen, ohne Editor und Netz.
import { ChangeSet, Text } from '@codemirror/state'
import { kuerze, wort } from '../../shared/vorschlag.js'

const alsText = s => Text.of(s.split('\n'))
export const wende = (cs, s) => cs.apply(alsText(s)).toString()
export const aus = (stuecke, laenge) => ChangeSet.of(stuecke.map(s => ({ from: s.from, to: s.to, insert: s.neu })), laenge)

// Änderungen als lesbare Stücke, ganze Wörter: [{ from, to, alt (im Text), fromB, toB, neu (im Entwurf) }]
export function stuecke (D, text, entwurf) {
  const roh = []; D.iterChanges((from, to, fromB, toB) => roh.push({ from, to, fromB, toB }))
  const links = s => (s.to > s.from && wort(text, s.from)) || (s.toB > s.fromB && wort(entwurf, s.fromB))
  const rechts = s => (s.to > s.from && wort(text, s.to - 1)) || (s.toB > s.fromB && wort(entwurf, s.toB - 1))
  const out = []
  for (let i = 0; i < roh.length; i++) {
    let s = roh[i]; const l = out[out.length - 1]
    // bis zum Wortanfang, höchstens bis zum Stück davor (dann eins daraus machen)
    if (links(s)) while (s.from > (l ? l.to : 0) && wort(text, s.from - 1)) { s.from--; s.fromB-- }
    if (l && l.to === s.from) { l.to = s.to; l.toB = s.toB; s = l } else out.push(s)
    while (rechts(s)) {
      const n = roh[i + 1]; const ende = n ? n.from : text.length
      while (s.to < ende && wort(text, s.to)) { s.to++; s.toB++ }
      if (!n || s.to < ende) break
      s.to = n.to; s.toB = n.toB; i++
    }
  }
  return out.map(s => {
    const k = kuerze(text.slice(s.from, s.to), entwurf.slice(s.fromB, s.toB))
    const from = s.from + k.von; const fromB = s.fromB + k.von
    return { from, to: from + k.alt.length, alt: k.alt, fromB, toB: fromB + k.neu.length, neu: k.neu }
  }).filter(s => s.alt !== s.neu)
}
// Stücke den schon gespeicherten Vorschlägen zuordnen (gleiche Stelle): setzt id
export function zuordnen (liste, meine) {
  const frei = meine.slice()
  for (const s of liste) { const i = frei.findIndex(m => m.from <= s.to && s.from <= m.to); if (i >= 0) s.id = frei.splice(i, 1)[0].id }
  return liste
}
// Änderung ohne Leerlauf: Stücke, die nichts ändern, fallen weg; der Rest auf das Nötige gekürzt
export function knapp (cs, s) {
  const out = []
  cs.iterChanges((a, b, c, d, ins) => { const k = kuerze(s.slice(a, b), ins.toString()); if (k.alt || k.neu) out.push({ from: a + k.von, to: a + k.von + k.alt.length, insert: k.neu }) })
  return out
}
// Stücke, deren ersetzte Stelle eine fremde Änderung R trifft: Sie passen nicht mehr. Änderungen direkt daneben stören nicht.
export function getroffen (liste, R, text) {
  const ch = knapp(R, text)
  return liste.filter(s => ch.some(c => c.from < s.to && c.to > s.from))
}
// Der gemeinsame Text hat sich geändert (r) und/oder eigene Vorschläge sind weg (angenommen, abgelehnt).
// → { D, text, aenderung: [{ from, to, insert }] am Entwurf }
export function nachziehen (D, text, entwurf, r, bleibt = () => true) {
  const alle = stuecke(D, text, entwurf); const weg = alle.filter(s => !bleibt(s))
  const D1 = weg.length ? aus(alle.filter(s => !weg.includes(s)), text.length) : D
  const zurueck = ChangeSet.of(weg.map(s => ({ from: s.fromB, to: s.toB, insert: s.alt })), entwurf.length)
  const R = r || ChangeSet.empty(text.length)
  return { D: D1.map(R, true), text: wende(R, text), aenderung: knapp(zurueck.compose(R.map(D1)), entwurf) }
}
// Y.Text-Änderung (delta) als ChangeSet
export function ausDelta (delta, laenge) {
  let p = 0; const ch = []
  for (const d of delta) if (d.retain) p += d.retain; else if (d.delete) { ch.push({ from: p, to: p + d.delete }); p += d.delete } else if (typeof d.insert === 'string') ch.push({ from: p, insert: alsText(d.insert) })
  return ChangeSet.of(ch, laenge)
}
