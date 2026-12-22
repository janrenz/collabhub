// Was sich in eine Präsentation einfügen lässt (Tabelle, Diagramm, Infografik, Formel) und mit welchem deutschen
// Beispielinhalt. Die Form der Elemente kommt aus Presentons Einfüge-Code (vendor/…/insert/insert-elements.ts),
// hier stehen nur Auswahl, Namen, Inhalte und die Farben zur Folie. web/presenton/insert.ts setzt beides zusammen.
const i = (heading, description) => ({ heading, description })
const schritte = [i('Ankommen', 'Thema vorstellen und Vorwissen sammeln.'), i('Erarbeiten', 'Material lesen und Wichtiges notieren.'), i('Üben', 'Aufgaben allein oder zu zweit lösen.'), i('Vorstellen', 'Ergebnisse zeigen und besprechen.'), i('Sichern', 'Das Wichtigste gemeinsam festhalten.')]
const monate = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun']
const balken = (label, c1, o1, c2, o2) => ({ label, items: [{ name: label, start: { column: c1, offset: o1 }, end: { column: c2, offset: o2 } }] })
const person = (id, parent_id, heading, description) => ({ id, parent_id, heading, ...(description ? { description } : {}) })

export const GRUPPEN = [
  { id: 'tabelle', name: 'Tabelle', arten: [
    { id: 'simple-table', name: 'Einfach', spalten: ['Thema', 'Stand', 'Ziel'], zeilen: [['Lesen', '68 %', '75 %'], ['Rechnen', '42 %', '50 %']] },
    { id: 'comparison-table', name: 'Vergleich', spalten: ['Merkmal', 'Variante A', 'Variante B'], zeilen: [['Dauer', '2 Wochen', '4 Wochen'], ['Aufwand', 'gering', 'mittel'], ['Wirkung', 'kurzfristig', 'dauerhaft']] },
    { id: 'project-table', name: 'Aufgabenplan', spalten: ['Aufgabe', 'Wer', 'Stand', 'Bis'], zeilen: [['Material sammeln', 'Gruppe 1', 'fertig', '4. Juni'], ['Plakat gestalten', 'Gruppe 2', 'läuft', '12. Juni'], ['Vorstellen', 'alle', 'offen', '24. Juni']] }
  ] },
  { id: 'diagramm', name: 'Diagramm', arten: [
    { id: 'bar', name: 'Säulen' }, { id: 'horizontal_bar', name: 'Balken' }, { id: 'stacked_bar', name: 'Gestapelt' },
    { id: 'line', name: 'Linie' }, { id: 'area', name: 'Fläche' }, { id: 'pie', name: 'Kreis' }, { id: 'donut', name: 'Ring' }
  ] },
  { id: 'infografik', name: 'Infografik', arten: [
    { id: 'timeline', name: 'Zeitstrahl', daten: { items: schritte } },
    { id: 'milestone_timeline', name: 'Meilensteine', daten: { items: ['2022', '2023', '2024', '2025', '2026'].map((j, n) => i(j, ['Idee entsteht und Team findet sich.', 'Erste Schulen probieren es aus.', 'Rückmeldungen fließen ein.', 'Weitere Schulen kommen dazu.', 'Regelbetrieb für alle.'][n])) } },
    { id: 'roadmap', name: 'Fahrplan', daten: { items: [...schritte, i('Weiterdenken', 'Offene Fragen und nächste Schritte klären.')] } },
    { id: 'gantt', name: 'Zeitplan', daten: { columns: monate.map(label => ({ label })), rows: [balken('Planung', 0, 0, 1, 0.5), balken('Material', 1, 0, 2, 0.8), balken('Erprobung', 2, 0.3, 4, 0.2), balken('Auswertung', 4, 0, 5, 0.3), balken('Abschluss', 5, 0.3, 5, 1)] } },
    { id: 'chevron_process', name: 'Ablauf', daten: { items: schritte } },
    { id: 'radial_cycle', name: 'Kreislauf', daten: { center_image: null, items: [i('Fragen', 'Was wollen wir herausfinden?'), i('Vermuten', 'Was könnte passieren?'), i('Planen', 'Wie gehen wir vor?'), i('Versuchen', 'Experiment durchführen.'), i('Beobachten', 'Was sehen und messen wir?'), i('Auswerten', 'Was bedeutet das Ergebnis?')] } },
    { id: 'staircase', name: 'Stufen', daten: { items: [i('Anwenden', 'Gelerntes in neuen Situationen nutzen.'), i('Verstehen', 'Zusammenhänge erklären können.'), i('Üben', 'Sicherer werden durch Wiederholen.'), i('Kennenlernen', 'Neue Begriffe und Beispiele.'), i('Einsteigen', 'Neugier wecken und Fragen stellen.')] } },
    { id: 'pyramid', name: 'Pyramide', daten: { items: [i('Grundlage', 'Worauf alles andere aufbaut.'), i('Können', 'Was sicher beherrscht wird.'), i('Anwendung', 'Wo das Gelernte gebraucht wird.'), i('Ziel', 'Was am Ende erreicht ist.')] } },
    { id: 'vertical_funnel', name: 'Trichter', daten: { items: [['Eingeladen', 'Alle, die angesprochen wurden.', 100], ['Angemeldet', 'Haben sich eingetragen.', 60], ['Teilgenommen', 'Waren wirklich dabei.', 35], ['Abgeschlossen', 'Haben alles beendet.', 20]].map(([h, d, value]) => ({ value, ...i(h, d) })) } },
    { id: 'before_after', name: 'Vorher und nachher', daten: { before_label: 'Vorher', after_label: 'Nachher', items: [i('Auf Papier', 'Vieles wird doppelt erfasst.'), i('Digital', 'Einmal eintragen, alle sehen es.'), i('Unklar', 'Wer macht was bis wann?'), i('Übersichtlich', 'Aufgaben und Fristen an einem Ort.'), i('Allein', 'Jede Person arbeitet für sich.'), i('Gemeinsam', 'Zusammen am selben Stand.')] } },
    { id: 'org_chart', name: 'Organigramm', daten: { items: [person('a', null, 'Schulleitung', 'Leitung'), person('b', 'a', 'Unterstufe', 'Klassen 5 und 6'), person('c', 'a', 'Mittelstufe', 'Klassen 7 bis 9'), person('d', 'a', 'Oberstufe', 'Klassen 10 bis 13'), person('e', 'b', 'Team A', 'Koordination'), person('f', 'c', 'Team B', 'Koordination'), person('g', 'd', 'Team C', 'Koordination')] } },
    { id: 'mind_map', name: 'Mindmap', daten: { items: [i('Ursachen', 'Woher kommt es?'), i('Folgen', 'Was löst es aus?'), i('Beispiele', 'Wo begegnet es uns?'), i('Lösungen', 'Was können wir tun?'), i('Fragen', 'Was ist noch offen?')].map(x => ({ ...x, items: [] })) } },
    { id: 'decision_tree', name: 'Entscheidungsbaum', daten: { items: [person('a', null, 'Brauchen wir das?'), person('b', 'a', 'Ja'), person('c', 'a', 'Nein'), person('d', 'b', 'Selbst machen'), person('e', 'b', 'Hilfe holen'), person('f', 'c', 'Später prüfen'), person('g', 'c', 'Weglassen')] } },
    { id: 'impact_effort_matrix', name: 'Nutzen und Aufwand', daten: { x_axis_label: 'Nutzen', y_axis_label: 'Aufwand', low_label: 'gering', high_label: 'hoch', items: [i('Sofort machen', 'Bringt viel und geht schnell.'), i('Gut planen', 'Lohnt sich, braucht aber Zeit und Leute.'), i('Lassen', 'Viel Arbeit für wenig Wirkung.'), i('Nebenbei', 'Kleine Verbesserungen, wenn Zeit bleibt.')] } },
    { id: 'comparison_matrix', name: 'Vergleich', daten: { criteria: ['Kosten', 'Dauer', 'Qualität', 'Aufwand'], items: [['Variante A', 'gering', 'kurz', 'mittel', 'gering'], ['Variante B', 'mittel', 'mittel', 'hoch', 'mittel'], ['Variante C', 'hoch', 'lang', 'sehr hoch', 'hoch']].map(([heading, ...values]) => ({ heading, values })) } },
    { id: 'progress_bar', name: 'Fortschritt' }, { id: 'gauge', name: 'Tacho' }
  ] },
  { id: 'formel', name: 'Formel', arten: [
    { id: 'equation', name: 'Gleichung' }, { id: 'equation-quadratic', name: 'Bruch und Wurzel' }, { id: 'equation-summation', name: 'Summe' },
    { id: 'equation-integral', name: 'Integral' }, { id: 'equation-matrix', name: 'Matrix' }
  ] }
]
export const artVon = (gruppe, id) => GRUPPEN.find(g => g.id === gruppe)?.arten.find(a => a.id === id)

// Beispielwerte der Diagramme
export function diagrammDaten (id) {
  if (id === 'pie' || id === 'donut') return { titel: 'So kommen wir zur Schule', kategorien: ['Bus', 'Fahrrad', 'zu Fuß', 'Auto'], reihen: [{ name: 'Anteil', values: [42, 28, 18, 12] }] }
  if (id === 'stacked_bar') return { titel: 'Teilnahme je Quartal', kategorien: ['Q1', 'Q2', 'Q3', 'Q4'], reihen: [{ name: 'Online', values: [18, 24, 30, 36] }, { name: 'Vor Ort', values: [30, 28, 22, 26] }] }
  return { titel: 'Teilnahme je Monat', kategorien: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun'], reihen: [{ name: 'Teilnahmen', values: [38, 54, 47, 68, 72, 85] }] }
}

// ---------- Farben, die auf der Folie lesbar sind ----------
const hex6 = h => { const m = /^#?([0-9a-f]{6})/i.exec(String(h || '')); return m ? '#' + m[1].toUpperCase() : null }
const teile = h => [1, 3, 5].map(n => parseInt(h.slice(n, n + 2), 16))
const licht = h => { const [r, g, b] = teile(h).map(v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const kontrast = (a, b) => { const [x, y] = [licht(a), licht(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
export const mische = (a, b, t) => { const [x, y] = [teile(a), teile(b)]; return '#' + x.map((v, n) => Math.round(v * (1 - t) + y[n] * t).toString(16).padStart(2, '0')).join('').toUpperCase() }
const lesbar = (grund, ...wahl) => wahl.map(hex6).find(f => f && kontrast(f, grund) >= 4.5) || (kontrast('#111827', grund) >= kontrast('#FFFFFF', grund) ? '#111827' : '#FFFFFF')

// Achsenbeschriftung: zurückhaltend, aber lesbar (ab 4,5:1)
function achseAuf (bg, text) { for (let t = 0.6; t < 1; t += 0.05) { const f = mische(bg, text, t); if (kontrast(f, bg) >= 4.5) return f } return text }

/** Farben der Vorlage, angepasst an den Grund der Folie (#rrggbb): Text ab 4,5:1, Flächen heben sich ab. */
export function farbenFuer (template, grund = '#FFFFFF') {
  const c = template?.theme?.colors || {}
  const bg = hex6(grund) || '#FFFFFF'
  const text = lesbar(bg, c.background_text, c.primary_text)
  const wahl = [c.primary, ...Array.from({ length: 10 }, (_, n) => c[`graph_${n}`])].map(hex6)
  const primary = wahl.find(f => f && kontrast(f, bg) >= 2.5) || wahl.find(f => f && kontrast(f, bg) >= 1.6) || text
  const card = [c.card].map(hex6).find(f => f && f !== bg && kontrast(f, text) >= 4.5) || mische(bg, text, 0.07)
  const auf = lesbar(primary, c.primary_text, c.background_text) // Text und Icons auf farbigen Flächen
  const reihe = [primary, ...Array.from({ length: 10 }, (_, n) => hex6(c[`graph_${n}`]))].filter((f, n, l) => f && kontrast(f, bg) >= 1.6 && kontrast(f, auf) >= 2.5 && l.indexOf(f) === n)
  for (let t = 0.25; reihe.length < 3; t += 0.2) reihe.push(mische(primary, kontrast(auf, '#FFFFFF') < 2 ? '#000000' : '#FFFFFF', t)) // Abstufungen der Hauptfarbe
  const graph = Object.fromEntries(Array.from({ length: 10 }, (_, n) => [`graph_${n}`, reihe[n % reihe.length]]))
  const font = template?.theme?.fonts?.textFont
  return { primary, background: bg, card, stroke: mische(bg, text, 0.2), achse: achseAuf(bg, text), primary_text: auf, background_text: text, ...graph, ...(font?.name ? { fonts: { textFont: font } } : {}) }
}
