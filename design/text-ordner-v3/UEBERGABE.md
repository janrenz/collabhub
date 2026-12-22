# Ordner in Projekten, direkt im fertigen Text schreiben, Vorschläge (v3)

Stand 22.12.2026, Entwurf von Pixel. Datei: `collabhub-text-ordner-v3.figcraft`, Bilder in `screens/`. Farben und Maße wie `redesign-v2/tokens.css`. Es gab keinen Nutzertest.

**Abgenommen von Jan am 22.12.2026:** Schreiben nach Richtung A (mit „/“-Menü), Vorschläge, Ordner mit einer Ebene. B und C bleiben nur als Vergleich in der Datei.

## 1 Ordner (Bilder 1xx, 2xx)
- Annahme: eine Ebene, keine Ordner in Ordnern. Rechte bleiben die des Projekts.
- Ordner stehen über den Assets. Ein Klick öffnet den Ordner als eigene Ansicht mit eigener Adresse und Pfadzeile „Projektwoche Wasser › Stationen“.
- „Ordner anlegen“ öffnet eine Zeile mit Namensfeld. Enter legt an, Esc bricht ab, der Fokus springt danach auf den neuen Ordner.
- Verschieben geht mit Ziehen und immer auch über das Menü „⋯ › Verschieben nach“ (Tastatur, Handy). Beim Ziehen zeigt das Ziel Rand, Fläche und den Text „Loslassen, um hierher zu verschieben“.
- „Asset hinzufügen“ in einem Ordner legt direkt dort an.
- Ordner löschen (107): Assets bleiben erhalten und liegen danach direkt im Projekt. Der Fokus liegt im Dialog zuerst auf „Abbrechen“. Bei einem leeren Ordner reicht das Löschen ohne Rückfrage.
- Die Zahl am Reiter „Assets“ zählt alle, auch die in Ordnern.

## 2 Schreiben: drei Richtungen (301–306, 401–403) – gewählt: A
- **A Feste Leiste:** fertiger Text, alle Werkzeuge oben. Tabellen in der Zelle bearbeiten (305).
- **B Ruhige Seite:** keine Leiste, Menü an der Auswahl, `/` und Griff am Rand (306).
- **C Markdown am Cursor:** fertiger Text, nur im Absatz mit der Schreibmarke sind die Zeichen sichtbar.
- In A gibt es statt „Schreiben / Beides / Vorschau“ einen Modus-Knopf: Bearbeiten, Vorschlagen, Nur lesen, Markdown-Quelltext (304).
- Gespeichert wird in allen drei Richtungen weiter Markdown.

### Ergänzungen zu A (310–313, 407)
- **„/“-Menü (310):** erscheint nur, wenn „/“ am Zeilenanfang oder nach einem Leerzeichen steht. Weitertippen filtert, Pfeile und Enter wählen, Esc schließt und lässt den „/“ stehen. Fehlt unten Platz, klappt es nach oben. Gleiche Einträge wie „Einfügen“ plus Absatzformate.
- **Bild (311, 407):** Klick wählt aus. Klein, Mittel, Volle Breite; die Griffe an den Seiten sind nur eine Zugabe. „Bild beschreiben“ öffnet ein Feld für den Alternativtext. Offen: Markdown kennt keine Bildbreite, wie sie gespeichert wird, entscheidet Crafti.
- **Bild lädt / Fehler (312):** Platzhalter an der Einfügestelle, der übrige Text bleibt bedienbar. Die erlaubten Formate im Fehlertext an das anpassen, was der Server annimmt. Meldung per `role="status"`, Fehler per `role="alert"`.
- **Agent schreibt mit (313):** Marke im Kopf und Schreibmarke mit Namen im Text. Die eigene Ansicht springt nicht mit.

## 3 Handy-Blatt „Format“ (404) – passt zu A und C, auch zur heutigen Leiste
- Das erste Symbol der Leiste („T“) öffnet das Blatt. Alle Formate, die heute am Handy fehlen, stehen dort. Kacheln 64 px hoch, aktive Formate mit `aria-pressed`.
- Leiste über der Tastatur: Formate, Fett, Kursiv, Aufzählung, Aufgaben, Rückgängig, Tastatur schließen. Link und Wiederholen: Link liegt im Blatt, Wiederholen fehlt dort noch.

## 4 Vorschläge (307–309, 405–406)
- Neu: unterstrichen und halbfett in `accent-text`. Gelöscht: durchgestrichen in `danger-text`. Nie nur Farbe. Für Screenreader `<ins>` und `<del>`.
- Breit: Karten in der Leiste „Kommentare“ mit Art, Änderung, Grund. Der aktive Vorschlag hat Rand und gefüllten Knopf.
- Handy: ein Vorschlag nach dem anderen im Blatt unten, Pfeile zum Blättern, Knöpfe 48 px.
- Nach „Alle annehmen“: Meldung mit „Rückgängig machen“, der Stand davor liegt in den Versionen.

## Bekannte Grenzen
- Farben einzelner Textstellen (Links, Vorschläge) sind in FigCraft feste Werte, keine Variablen.
- Nicht gezeichnet: widersprüchliche Vorschläge (zwei Vorschläge an derselben Stelle).
