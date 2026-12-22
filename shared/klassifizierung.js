// Klassifizierung von Informationen je Foliensatz, mit den üblichen vier Stufen für ISO/IEC 27001 (die Norm verlangt
// eine Einstufung und Kennzeichnung, die Namen legt jede Organisation selbst fest). Ohne Auswahl keine Kennzeichnung.
export const KLASSEN = { oeffentlich: 'Öffentlich', intern: 'Intern', vertraulich: 'Vertraulich', streng: 'Streng vertraulich' }
export const KLASSEN_INFO = {
  oeffentlich: 'Darf jede Person sehen, auch außerhalb der Organisation.',
  intern: 'Nur für Mitarbeitende der eigenen Organisation.',
  vertraulich: 'Nur für einen festgelegten Kreis, der es für die Arbeit braucht.',
  streng: 'Nur für namentlich benannte Personen.'
}
export const klasseOf = v => (typeof v === 'string' && Object.hasOwn(KLASSEN, v) ? v : '')
export const klasseText = v => KLASSEN[klasseOf(v)] || ''
export const stufeOf = v => Object.keys(KLASSEN).indexOf(klasseOf(v)) + 1 // 1 bis 4, 0 ohne Kennzeichnung

// Marke auf jeder Folie (design/klassifizierung/UEBERGABE.md), Maße auf der 1280 × 720 großen Folie: vier Quadrate, so viele gefüllt wie
// die Stufe hoch ist, darunter das Wort. app.css (.klasse-marke, .skala) hat dieselben Maße.
export const MARKE = { quadrat: 8, luecke: 4, strich: 1.2, wort: 13.5, zeile: 18, schrift: 15, breite: 142, farbe: '#1f2328', hell: '#ffffff' }
// Linke obere Ecke, bündig mit dem Raster der jeweiligen Vorlage
const FWU = { titel: { x: 293, y: 657.5 }, kapitel: { x: 73, y: 657.5 }, abschluss: { x: 111, y: 657.5 }, inhalt: { x: 23, y: 661.5 } }
// Folien (HTML): Layoutnamen aus web/kinds/slides.js
export const platzFolien = (th, layout) => th.master === 'fwu'
  ? FWU[{ title: 'titel', titlenude: 'titel', section: 'kapitel', sectionimg: 'kapitel', sectionnude: 'kapitel', end: 'abschluss' }[layout] || 'inhalt']
  : { x: th.logo && th.logoPos === 'bl' ? 307 : 102, y: 647.5 }
// Wo die Fußzeile neben der Marke beginnt (nur Vorlagen ohne Master)
export const FUSS_NEBEN_MARKE = MARKE.breite + 24
// Präsentation (Presenton): Layoutnamen aus presenton/<vorlage>/template.json
const PRES = { general: 80, modern: 64, executive: 52, petrol: 80, momentum: 56, verdant: 44, editorial: 80, swift: 48, standard: 48, dynamic: 72 }
export const platzPresenton = (vorlage, layout) => vorlage === 'fwu'
  ? FWU[{ titel_orange: 'titel', titel_nude: 'titel', kapitel: 'kapitel', abschluss: 'abschluss' }[layout] || 'inhalt']
  : { x: layout === 'centered_title_metadata_6418' ? 60 : PRES[vorlage] ?? PRES.general, y: { swift: 689, verdant: 684 }[vorlage] ?? 678 } // dort steht links unten schon Text

// Farbe nach der hellsten und dunkelsten Stelle (relative Leuchtdichte 0 bis 1) unter der Marke: dunkel, sonst weiß,
// jeweils ab 4,5:1; sonst dunkel auf einem weißen Feld
export function tonAus (dunkelste, hellste = dunkelste) {
  if ((dunkelste + 0.05) / (0.0165 + 0.05) >= 4.5) return { farbe: MARKE.farbe, feld: false }
  if (1.05 / (hellste + 0.05) >= 4.5) return { farbe: MARKE.hell, feld: false }
  return { farbe: MARKE.farbe, feld: true }
}
export const FELD = { x: 8, y: 6 } // Rand des weißen Felds

// Die vier Quadrate als HTML (Kopf, Dialog, Folie); das Wort steht immer daneben, deshalb für Vorlesehilfen ausgeblendet
export const skalaHtml = v => `<span class="skala" aria-hidden="true">${[1, 2, 3, 4].map(n => `<i${n <= stufeOf(v) ? ' class="an"' : ''}></i>`).join('')}</span>`
// Auf der Folie als SVG: CSS-Rahmen sind mindestens 1 px dick, kleine Folien (Handy, Miniatur) zeigten sonst jedes Quadrat gefüllt
const { quadrat: Q, luecke: L, strich: S } = MARKE
const skalaSvg = v => `<svg viewBox="0 0 ${4 * Q + 3 * L} ${Q}" aria-hidden="true">${[0, 1, 2, 3].map(i => i < stufeOf(v)
  ? `<rect class="an" x="${i * (Q + L)}" y="0" width="${Q}" height="${Q}" fill="currentColor"/>`
  : `<rect x="${i * (Q + L) + S / 2}" y="${S / 2}" width="${Q - S}" height="${Q - S}" fill="none" stroke="currentColor" stroke-width="${S}"/>`).join('')}</svg>`
// ton: { farbe, feld } aus tonAus
export const markeHtml = (v, { x, y }, { farbe, feld }) => stufeOf(v) ? `<div class="klasse-marke${feld ? ' feld' : ''}" style="--mx:${x};--my:${y};color:${farbe}">${skalaSvg(v)}<span>${klasseText(v)}</span></div>` : ''
