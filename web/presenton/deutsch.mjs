// Deutsche Texte für Presentons Werkzeugleisten und Dialoge. Dort steht Englisch fest im Code (nicht in messages/de.json);
// ersetzt wird beim Bauen (build-options.mjs), die Kopie in vendor/ bleibt unverändert. test/presenton-deutsch.test.mjs prüft,
// dass jeder Eintrag noch vorkommt und nichts Englisches übrig bleibt.
const ORDNER = "components/slide-editor/";
export const DATEIEN = [
  "charts/ChartToolbar.tsx", "charts/ChartEditorContent.tsx", "charts/ChartColorPalette.tsx",
  "infographics/InfographicEditorContent.tsx", "infographics/InfographicItemToolbar.tsx", "infographics/InfographicPlainTextEditor.tsx", "infographics/infographic-editing.ts",
  "images/IconToolbar.tsx", "images/ImageToolbar.tsx", "tables/TableToolbar.tsx",
  "selection/ComponentActionsMenu.tsx", "selection/MultiSelectionToolbar.tsx",
  "layout/ContainerToolbarControls.tsx", "layout/InfographicToolbarControls.tsx", "layout/LayoutToolbar.tsx",
  "shapes/ShapeToolbar.tsx", "text/TextToolbar.tsx", "surface/TemplateV2KonvaSlide.tsx",
].map((f) => ORDNER + f);

export const TEXTE = {
  // Diagramme
  "Bar Chart": "Säulen", "Horizontal Bar": "Balken", "Stacked Bar": "Gestapelte Säulen", "Horizontal Stack Bar": "Gestapelte Balken", "Line Chart": "Linien", "Area Chart": "Fläche",
  "Pie Chart": "Kreis", "Donut Chart": "Ring", "Scatter Chart": "Punkte", "Radar Chart": "Netz", "Polar Area": "Polarfläche",
  "Chart type": "Diagrammart", "Edit chart data": "Diagrammdaten bearbeiten", "Edit data": "Daten bearbeiten", "Chart colors": "Diagrammfarben",
  Base: "Unten", Middle: "Mitte", Top: "Oben", Outside: "Außen", "Close chart editor": "Diagramm-Editor schließen", "Data labels": "Werte anzeigen", "Data label position": "Position der Werte",
  Title: "Titel", "Chart title": "Diagrammtitel", "Title color": "Titelfarbe", "Show axis": "Achsen anzeigen", "Show grid": "Gitterlinien anzeigen", "Category labels": "Kategorien", Spokes: "Speichen",
  "Value labels": "Wertebeschriftung", Rings: "Ringe", Settings: "Einstellungen", "Show legend": "Legende anzeigen", "Legend color": "Farbe der Legende", "Axis color": "Farbe der Achsen", "Grid color": "Farbe des Gitters",
  "Add chart color": "Diagrammfarbe hinzufügen", "Close data editor": "Dateneditor schließen", "Series 1": "Reihe 1", "Delete selected series": "Ausgewählte Reihe löschen", "More column actions": "Mehr für diese Spalte",
  "Delete Row": "Zeile löschen", "Delete Column": "Spalte löschen", "Add Row": "Zeile hinzufügen", "Add Column": "Spalte hinzufügen", "Move Column Right": "Spalte nach rechts", "Move Column Left": "Spalte nach links",
  "Edit Charts": "Diagramm bearbeiten", Data: "Daten", Customize: "Anpassen", "Edit Data Table": "Datentabelle bearbeiten", "Clear data": "Daten leeren", Save: "Speichern", Charts: "Diagramme",
  "Close color palette": "Farbpalette schließen", "Custom chart color": "Eigene Diagrammfarbe", "Custom color": "Eigene Farbe", Theme: "Vorlage", "System colors": "Standardfarben",
  "X Axis": "Waagerechte Achse", "Y Axis": "Senkrechte Achse", "X-axis title": "Titel der waagerechten Achse", "Y-axis title": "Titel der senkrechten Achse",
  // Infografiken
  "Progress Bar": "Fortschritt", Gauge: "Tacho", "Gantt Chart": "Zeitplan", Timeline: "Zeitstrahl", Roadmap: "Fahrplan", "Milestone Timeline": "Meilensteine", Staircase: "Stufen", "Supply Chain": "Lieferkette",
  "Step Blocks": "Schrittblöcke", "Maturity Model": "Reifegradmodell", "Diagonal Circles": "Diagonale Kreise", "Pillar Framework": "Säulenmodell", "Transformation Hub": "Wandel im Zentrum", "Risk Matrix": "Risikomatrix",
  "Chevron Process": "Ablauf", "Radial Cycle": "Kreislauf", "Conversion Funnel": "Trichter mit Anteilen", "Vertical Funnel": "Trichter", Pyramid: "Pyramide", "Segmented Wheel": "Rad mit Segmenten",
  "Customer Journey": "Reise in Etappen", "Before & After": "Vorher und nachher", "Impact / Effort Matrix": "Nutzen und Aufwand", "Comparison Matrix": "Vergleich", "Organization Chart": "Organigramm", "Decision Tree": "Entscheidungsbaum", "Mind Map": "Mindmap",
  "Edit Infographic": "Infografik bearbeiten", "Edit infographic": "Infografik bearbeiten", "Edit infographic text": "Text der Infografik bearbeiten", "Delete infographic item": "Eintrag löschen", Delete: "Löschen",
  "Close infographic editor": "Infografik-Editor schließen", Appearance: "Aussehen", "Color palette": "Farbpalette", "Applied to items in order": "Gilt der Reihe nach für die Einträge", "Text color": "Textfarbe",
  "Infographic text color": "Textfarbe der Infografik", "Labels and descriptions": "Beschriftungen und Beschreibungen", "The slide background remains visible behind the infographic.": "Der Folienhintergrund bleibt hinter der Infografik sichtbar.",
  Content: "Inhalt", "Edit copy, icons, order, and relationships.": "Texte, Icons, Reihenfolge und Verbindungen bearbeiten.", "Add palette color": "Farbe hinzufügen", "Track color": "Farbe der Bahn", "Progress color": "Farbe des Fortschritts",
  Track: "Bahn", Progress: "Fortschritt", "Move color up": "Farbe nach oben", "Move color down": "Farbe nach unten", "Delete color": "Farbe löschen", Values: "Werte", "Set the displayed value and range.": "Angezeigten Wert und Bereich festlegen.",
  Minimum: "Kleinster Wert", Maximum: "Größter Wert", Value: "Wert", "Timeline columns": "Spalten", "Add column": "Spalte hinzufügen", "Move column left": "Spalte nach links", "Move column right": "Spalte nach rechts", "Delete column": "Spalte löschen",
  "Rows and tasks": "Zeilen und Aufgaben", "Add row": "Zeile hinzufügen", "Delete row": "Zeile löschen", "Row label": "Name der Zeile", "Add task": "Aufgabe hinzufügen", "Delete task": "Aufgabe löschen", "Task name": "Name der Aufgabe", Task: "Aufgabe",
  "New task": "Neue Aufgabe", Start: "Anfang", End: "Ende", Column: "Spalte", "Position (%)": "Position (%)", "Schedule preview": "Vorschau", "Column 1": "Spalte 1", "Row 1": "Zeile 1",
  "Edit every stop's heading, description, and order.": "Überschrift, Beschreibung und Reihenfolge jeder Station.",
  "Edit each milestone's label, description, and order.": "Name, Beschreibung und Reihenfolge jedes Meilensteins.",
  "Edit every staircase step's icon, heading, description, and order.": "Icon, Überschrift, Beschreibung und Reihenfolge jeder Stufe.",
  "Edit every supply-chain stage, icon, label, and description.": "Icon, Name und Beschreibung jeder Etappe.",
  "Edit every step block's icon, heading, and description.": "Icon, Überschrift und Beschreibung jedes Blocks.",
  "Edit every maturity level's icon, heading, and explanation.": "Icon, Überschrift und Erklärung jeder Stufe.",
  "Edit each overlapping circle's icon, heading, and callout.": "Icon, Überschrift und Hinweis jedes Kreises.",
  "Edit every chevron stage's heading, description, and order.": "Überschrift, Beschreibung und Reihenfolge jedes Schritts.",
  "Edit each pyramid level's icon, heading, description, and order.": "Icon, Überschrift, Beschreibung und Reihenfolge jeder Ebene.",
  "Edit every wheel segment's icon, heading, description, and order.": "Icon, Überschrift, Beschreibung und Reihenfolge jedes Segments.",
  "Edit every visible journey stage's icon, heading, description, and order.": "Icon, Überschrift, Beschreibung und Reihenfolge jeder sichtbaren Etappe.",
  "Edit each step's icon, heading, description, and order.": "Icon, Überschrift, Beschreibung und Reihenfolge jedes Schritts.",
  "Edit every cycle stage's heading, description, and order.": "Überschrift, Beschreibung und Reihenfolge jeder Phase.",
  "Edit each funnel stage's percentage, heading, description, and order.": "Anteil, Überschrift, Beschreibung und Reihenfolge jeder Stufe.",
  "Edit each before-and-after pair, including both icons and descriptions.": "Jedes Paar aus Vorher und Nachher mit Icons und Beschreibungen.",
  "Edit every visible node's icon, heading, description, and order.": "Icon, Überschrift, Beschreibung und Reihenfolge jedes sichtbaren Knotens.",
  "Edit each pillar's icon, title, description, and focus label.": "Icon, Titel, Beschreibung und Schwerpunkt jeder Säule.",
  "Edit the title displayed inside the roof.": "Titel, der im Dach steht.", "Edit the transformation hub label.": "Beschriftung in der Mitte.", "Edit the capability names connected to the central hub.": "Namen der Punkte rund um die Mitte.",
  "Use four characters for the central risk mark.": "Vier Zeichen für das Kürzel in der Mitte.", "Edit the four risk activities and their icons. Their positions stay fixed.": "Die vier Felder und ihre Icons. Ihre Plätze bleiben fest.",
  "Edit the impact and effort axis captions and their range labels.": "Beschriftung der beiden Achsen und ihrer Enden.", "Edit the four quadrant titles and explanations. Their positions stay fixed.": "Titel und Erklärung der vier Felder. Ihre Plätze bleiben fest.",
  "Add, rename, or remove the criteria shown as matrix rows.": "Kriterien hinzufügen, umbenennen oder entfernen.", "Edit every option's icon, heading, and value for each criterion.": "Icon, Überschrift und Werte jeder Variante.",
  "Edit the labels shown above the two comparison columns.": "Beschriftung über den beiden Spalten.", "Edit each node and choose its parent to control the hierarchy.": "Einträge bearbeiten und festlegen, worunter sie stehen.",
  "Add a description.": "Beschreibung ergänzen.", "Center image": "Bild in der Mitte", "Choose the image displayed at the center of the cycle.": "Bild, das in der Mitte des Kreislaufs steht.", "Change center image": "Bild in der Mitte ändern", "Add center image": "Bild in die Mitte setzen",
  "Search, upload, or select a presentation image.": "Bild suchen, hochladen oder auswählen.", "Column labels": "Spalten", "Before comparison label": "Beschriftung der linken Spalte", "After comparison label": "Beschriftung der rechten Spalte", "Pillar framework title": "Titel im Dach", "Transformation hub center label": "Beschriftung in der Mitte", "Risk matrix center label": "Kürzel in der Mitte", "Before label": "Linke Spalte", "After label": "Rechte Spalte", Before: "Vorher", After: "Nachher",
  "Comparison rows": "Zeilen", Comparison: "Vergleich", "Delete comparison": "Vergleich löschen", Heading: "Überschrift", Description: "Beschreibung", "Framework title": "Titel im Dach", "Focus area": "Schwerpunkt", Focus: "Schwerpunkt", "Center label": "Mitte",
  Activity: "Feld", "Axis labels": "Achsen", Quadrant: "Feld", Criteria: "Kriterien", "Add criterion": "Kriterium hinzufügen", "Delete criterion": "Kriterium löschen", Options: "Varianten", "Add option": "Variante hinzufügen", "Delete option": "Variante löschen",
  Untitled: "Ohne Titel", "New item": "Neuer Eintrag", Role: "Rolle", "People and reporting lines": "Personen und Zuordnung", "Decision nodes": "Entscheidungen", "Add item": "Eintrag hinzufügen", Label: "Beschriftung", Parent: "Gehört unter", "Delete item": "Eintrag löschen", "Top level": "Oberste Ebene",
  "Icon color": "Farbe des Icons", Percentage: "Anteil", "Change icon": "Icon wechseln", Foundation: "Grundlage", Efficiency: "Vereinfachung", Innovation: "Neues", "Step 1": "Schritt 1", "Stage 1": "Etappe 1", "Option 1": "Variante 1", "Node 1": "Knoten 1",
  "Quick Wins": "Sofort machen", "High-impact initiatives requiring relatively low effort.": "Bringt viel und geht schnell.", "Strategic Priorities": "Gut planen", "High-impact initiatives requiring significant investment.": "Lohnt sich, braucht aber Zeit.",
  Deprioritize: "Lassen", "Low-impact initiatives requiring substantial effort.": "Viel Arbeit für wenig Wirkung.", "Fill-ins": "Nebenbei", "Low-impact initiatives that are easy to implement.": "Kleine Verbesserungen, die leicht gehen.",
  Leader: "Leitung", Decision: "Entscheidung", Customer: "Menschen", "Experience & Value": "Erlebnis und Nutzen", Strategy: "Strategie", Process: "Ablauf",
  Range: "Bereich", Min: "Von", Max: "Bis", Items: "Einträge", "Add Item": "Eintrag dazu", "Last Item": "Letzten entfernen",
  // Bilder
  Fill: "Füllung", Contain: "Einpassen", Stretch: "Strecken", "Top left resize handle": "Anfasser oben links", "Top resize handle": "Anfasser oben", "Top right resize handle": "Anfasser oben rechts", "Right resize handle": "Anfasser rechts",
  "Bottom right resize handle": "Anfasser unten rechts", "Bottom resize handle": "Anfasser unten", "Bottom left resize handle": "Anfasser unten links", "Left resize handle": "Anfasser links",
  "Upload failed": "Hochladen fehlgeschlagen", "Upload did not return an image URL.": "Das Bild wurde nicht gespeichert.", "Image uploaded": "Bild hochgeladen", "Could not upload image.": "Das Bild ließ sich nicht hochladen.", "Upload image": "Bild hochladen", "Replace image": "Bild ersetzen",
  "Crop image": "Bild zuschneiden", "Flip horizontally": "Waagerecht spiegeln", "Flip vertically": "Senkrecht spiegeln", "Image border radius": "Eckenradius des Bildes", "Image opacity": "Deckkraft des Bildes", "Reset crop": "Zuschnitt zurücksetzen", "Apply crop": "Zuschnitt übernehmen",
  "Close crop controls": "Zuschneiden beenden", "Border radius": "Eckenradius", "Border Radius": "Eckenradius", "Invalid image file type": "Dieses Bildformat geht nicht", "Invalid file": "Diese Datei geht nicht", "Image file too large": "Das Bild ist zu groß", "File too large": "Die Datei ist zu groß",
  "Image updated": "Bild ausgetauscht", "Failed to upload image. Please try again.": "Das Bild ließ sich nicht hochladen. Bitte noch einmal versuchen.", "Loading slide layout...": "Folie wird geladen …", "Uploading image...": "Bild wird hochgeladen …",
  // Tabellen, Anordnen, Formen, Text
  "Cell background color": "Hintergrundfarbe der Zelle", "Cell background": "Hintergrund der Zelle", "Table alignment": "Ausrichtung der Tabelle", "Table cell actions": "Mehr für diese Zelle",
  "Bring to Front": "Ganz nach vorn", "Bring Forward": "Nach vorn", "Send Backward": "Nach hinten", "Send Back": "Ganz nach hinten", More: "Mehr", Duplicate: "Duplizieren", "Delete Component": "Löschen", Ungroup: "Gruppe lösen", Group: "Gruppieren",
  Color: "Farbe", Opacity: "Deckkraft", Stroke: "Rahmen", Width: "Breite", "Corner Radius": "Eckenradius", Radius: "Radius", Shadow: "Schatten", Position: "Position", Blur: "Weichzeichnen", "Layout Settings": "Anordnung", Alignment: "Ausrichtung",
  Gap: "Abstand", "Increase gap": "Abstand vergrößern", "Decrease gap": "Abstand verkleinern",
  None: "Keine", Arrow: "Pfeil", "Stealth arrow": "Schmaler Pfeil", "Filled arrow": "Gefüllter Pfeil", Circle: "Kreis", Square: "Quadrat", Diamond: "Raute", "Shape fill": "Füllung der Form", "Fill color": "Füllfarbe", "Fill opacity": "Deckkraft der Füllung",
  "Shape border": "Rahmen der Form", "Border color": "Rahmenfarbe", "Border width": "Rahmenbreite", "Border opacity": "Deckkraft des Rahmens", "Line start and end": "Linienanfang und Linienende", "Double-click the line to drag its vector endpoints.": "Doppelklick auf die Linie, dann die Enden ziehen.",
  "Vector path": "Pfad", "Closed path": "Geschlossener Pfad", On: "An", Off: "Aus", Curve: "Kurve", Straight: "Gerade", Tension: "Spannung", Smoothness: "Rundung", "Shape shadow": "Schatten der Form", "Shape opacity": "Deckkraft der Form", Amount: "Stärke",
  "Font size": "Schriftgröße", "Increase font size": "Schrift größer", "Decrease font size": "Schrift kleiner", Bold: "Fett", Italic: "Kursiv", Underline: "Unterstrichen", "Convert LaTeX to text": "Formel in Text umwandeln", "Convert selected text to LaTeX": "Auswahl in Formel umwandeln",
  "Alignment is unavailable for list text": "Listen lassen sich nicht ausrichten", "Horizontal alignment": "Ausrichtung", "List marker": "Aufzählungszeichen", "All Fonts": "Alle Schriften", "Template Fonts": "Schriften der Vorlage", "Local Fonts": "Weitere Schriften",
  "Font family": "Schriftart", "Search fonts": "Schrift suchen", "Clear font search": "Suche leeren", Clear: "Leeren", "Swap font source": "Quelle der Schriften wechseln", "Letter spacing": "Zeichenabstand", "Line height": "Zeilenabstand",
  "Bullet list": "Aufzählung", "Numbered list": "Nummerierung", "No list": "Keine Liste", "No fonts": "Keine Schriften",
};
// Nur in dieser Datei anders
const JE_DATEI = { [ORDNER + "images/ImageToolbar.tsx"]: { Fill: "Füllen" } };
// Gleich in beiden Sprachen
export const GLEICH = new Set(["Name", "Text", "Position (%)", "Position", "Radius", "Minimum", "Maximum", "Icon", "Aa"]);

// Zusammengesetzte Texte: [Datei, gesucht, ersetzt]; ersetzt wird jedes Vorkommen
const E = ORDNER + "infographics/InfographicEditorContent.tsx", G = ORDNER + "infographics/infographic-editing.ts", C = ORDNER + "charts/ChartEditorContent.tsx", P = ORDNER + "charts/ChartColorPalette.tsx", B = ORDNER + "images/ImageToolbar.tsx", T = ORDNER + "tables/TableToolbar.tsx";
const NAMEN = { Row: "Zeile", Column: "Spalte", Stop: "Station", Milestone: "Meilenstein", Step: "Schritt", Stage: "Etappe", Level: "Stufe", Pillar: "Säule", Segment: "Segment", Before: "Vorher", After: "Nachher", Node: "Knoten", Capability: "Punkt", Criterion: "Kriterium", Option: "Variante", Item: "Eintrag", Workstream: "Bereich" };
export const VORLAGEN = [
  [C, "`Change chart color ${target.index + 1}`", "`Diagrammfarbe ${target.index + 1} ändern`"],
  [C, "`Chart color ${target.index + 1}`", "`Diagrammfarbe ${target.index + 1}`"],
  [C, "`Item ${", "`Eintrag ${"], [C, "`Series ${", "`Reihe ${"],
  [C, "`Delete ${category || `row ${rowIndex + 1}`}`", "`${category || `Zeile ${rowIndex + 1}`} löschen`"],
  [P, "`Select theme color ${index + 1}`", "`Farbe ${index + 1} der Vorlage`"], [P, "`Set chart color #${color}`", "`Diagrammfarbe #${color}`"],
  [E, '{itemCount === 1 ? "item" : "items"}', '{itemCount === 1 ? "Eintrag" : "Einträge"}'],
  [E, "{capitalize(itemLabel)} {index + 1}", "Eintrag {index + 1}"],
  [E, "`Palette color ${visibleIndex + 1}`", "`Farbe ${visibleIndex + 1} der Palette`"], [E, "`Color ${visibleIndex + 1}`", "`Farbe ${visibleIndex + 1}`"],
  [E, "`${data.rows.length} rows. Expand one row to edit its tasks and schedule.`", "`${data.rows.length} Zeilen. Zum Bearbeiten eine Zeile aufklappen.`"],
  [E, '`${isExpanded ? "Collapse" : "Expand"} row ${rowIndex + 1}`', '`Zeile ${rowIndex + 1} ${isExpanded ? "zuklappen" : "aufklappen"}`'],
  [E, "`Row ${rowIndex + 1} label`", "`Name der Zeile ${rowIndex + 1}`"], [E, "`Task ${taskIndex + 1} name`", "`Name der Aufgabe ${taskIndex + 1}`"],
  [E, "`${label} column`", "`${label}: Spalte`"], [E, "`${label} position percentage`", "`${label}: Position in Prozent`"],
  [E, "`Change ${sideLabel} row ${rowIndex + 1} icon`", "`${sideLabel}, Zeile ${rowIndex + 1}: Icon wechseln`"],
  [E, "`${sideLabel} row ${rowIndex + 1} icon color`", "`${sideLabel}, Zeile ${rowIndex + 1}: Farbe des Icons`"],
  [E, "`${sideLabel} row ${rowIndex + 1} heading`", "`${sideLabel}, Zeile ${rowIndex + 1}: Überschrift`"],
  [E, "`${sideLabel} row ${rowIndex + 1} description`", "`${sideLabel}, Zeile ${rowIndex + 1}: Beschreibung`"],
  [E, "`Change option ${index + 1} icon`", "`Variante ${index + 1}: Icon wechseln`"], [E, "`Option ${index + 1} icon color`", "`Variante ${index + 1}: Farbe des Icons`"], [E, "`Option ${index + 1} heading`", "`Variante ${index + 1}: Überschrift`"],
  [E, "`Item ${index + 1} heading`", "`Eintrag ${index + 1}: Überschrift`"],
  [E, "`${capitalize(itemLabel)}s`", '"Einträge"'], [E, "`Add ${itemLabel}`", '"Eintrag hinzufügen"'], [E, "`Delete ${itemLabel}`", '"Eintrag löschen"'],
  [E, '`${isExpanded ? "Collapse" : "Expand"} ${itemLabel} ${index + 1}`', '`Eintrag ${index + 1} ${isExpanded ? "zuklappen" : "aufklappen"}`'],
  [E, "`Change ${itemLabel} ${index + 1} icon`", "`Eintrag ${index + 1}: Icon wechseln`"],
  [E, "`${capitalize(itemLabel)} ${index + 1} icon color`", "`Eintrag ${index + 1}: Farbe des Icons`"], [E, "`${capitalize(itemLabel)} ${index + 1} heading`", "`Eintrag ${index + 1}: Überschrift`"],
  [E, "`${capitalize(itemLabel)} ${index + 1} description`", "`Eintrag ${index + 1}: Beschreibung`"], [E, "`${capitalize(itemLabel)} ${index + 1} focus`", "`Eintrag ${index + 1}: Schwerpunkt`"],
  [E, "label={itemLabel}", 'label="Eintrag"'], [E, 'label="row"', 'label="Zeile"'], [E, 'label="comparison"', 'label="Vergleich"'],
  [E, "`Move ${label} up`", "`${label} nach oben`"], [E, "`Move ${label} down`", "`${label} nach unten`"],
  ...Object.entries(NAMEN).flatMap(([en, de]) => [[E, "`" + en + " ${", "`" + de + " ${"], [G, "`" + en + " ${", "`" + de + " ${"]]).filter(([f, en]) => !(f === E && /Workstream/.test(en)) && !(f === G && /(Row|Column|Criterion|Item|Before|After) /.test(en))),
  [B, "`Image type: ${FIT_LABELS[fit]}`", "`Bild im Rahmen: ${FIT_LABELS[fit]}`"], [B, "`Crop image. Zoom ${Math.round(cropDraft.scale * 100)} percent.`", "`Bild zuschneiden. Vergrößerung ${Math.round(cropDraft.scale * 100)} Prozent.`"],
  [ORDNER + "selection/MultiSelectionToolbar.tsx", "{count} selected", "{count} ausgewählt"],
  [T, "`Align ${nextAlignmentLabel(activeCellAlignment)}`", '`Ausrichten: ${({ left: "links", center: "zentriert", right: "rechts", justify: "Blocksatz" } as Record<string, string>)[nextAlignmentLabel(activeCellAlignment)] ?? ""}`'],
];

const flucht = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tabelle = (datei) => ({ ...TEXTE, ...JE_DATEI[datei] });
// Reihenfolge: lange Texte zuerst, damit „Color“ nicht in „Color palette“ greift (Muster sind ohnehin vollständig verankert)
const MUSTER = Object.keys(TEXTE).sort((a, b) => b.length - a.length).map(flucht).join("|");
// "Text" als ganze Zeichenkette (nicht als Tastenname in einem Vergleich) oder als ganzer JSX-Text
const ZEICHEN = new RegExp(`((?:[=!]==\\s*)?)"(${MUSTER})"`, "g");
const JSXTEXT = new RegExp(`((?<!=)>\\s*)(${MUSTER})(\\s*(?:</|\\{))`, "g");

/** Quelltext einer Datei mit deutschen Texten; genutzt sammelt, welche Einträge vorkamen (für den Test) */
export function deutsch(datei, text, genutzt = new Set()) {
  if (!DATEIEN.includes(datei)) return text;
  for (const [f, von, zu] of VORLAGEN) {
    if (f !== datei) continue;
    if (!text.includes(von)) throw new Error(`Übersetzung passt nicht mehr: ${datei}: ${von}`);
    text = text.replaceAll(von, () => zu);
  }
  const t = tabelle(datei);
  return text
    .replace(ZEICHEN, (alles, vergleich, en) => { if (vergleich && en !== "Series 1") return alles; genutzt.add(en); return vergleich + JSON.stringify(t[en]); })
    .replace(JSXTEXT, (_a, vor, en, nach) => { genutzt.add(en); return vor + t[en] + nach; });
}
