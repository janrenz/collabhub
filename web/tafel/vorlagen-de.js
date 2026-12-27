// Deutsche Texte der Vorlagen, Bausteine und Symbole. Das Original kennt [Englisch, Französisch]; hier kommt Deutsch als dritter Eintrag dazu.
import vorlagen from './vorlagen.json' with { type: 'json' }
import oberflaeche from './deutsch.json' with { type: 'json' }

export const satz = text => (typeof text === 'string' && (vorlagen[text] || oberflaeche[text])) || text
export const mitDeutsch = liste => {
  for (const e of liste) for (const k of ['name', 'description']) if (Array.isArray(e[k]) && e[k].length < 3) e[k].push(satz(e[k][0]))
  return liste
}
export const sprachIndex = lang => lang === 'fr' ? 1 : lang === 'de' ? 2 : 0
export const inhaltSprache = lang => lang === 'fr' ? 'fr-CA' : lang === 'de' ? 'de' : 'en'
// Vorlagen entstehen auf Englisch und werden danach übersetzt: So bleibt das Original unverändert.
export function uebersetze (items, lang) {
  if (lang !== 'de') return items
  for (const i of items) {
    if (i.text) i.text = satz(i.text)
    if (i.alt) i.alt = satz(i.alt)
    if (i.cells) i.cells = i.cells.map(z => z.map(satz))
  }
  return items
}
