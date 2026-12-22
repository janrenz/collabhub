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
// Marke unten in der Mitte jeder Folie, auf der 1280 × 720 großen Folie (app.css: .klasse-marke): eigene helle Fläche,
// damit sie auf jedem Hintergrund lesbar ist
export const MARKE = { h: 18, unten: 4, schrift: 12, rand: 10, farbe: '#1f2328', flaeche: '#ffffff' }
