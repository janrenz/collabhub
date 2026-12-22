# Ordner in Projekten, direkt im fertigen Text schreiben, Vorschläge (v3)

Stand 22.12.2026, Entwurf von Pixel. Datei: `collabhub-text-ordner-v3.figcraft`, Bilder in `screens/`. Farben und Maße wie `redesign-v2/tokens.css`. Es gab keinen Nutzertest.

## 1 Ordner (Bilder 1xx, 2xx) – noch nicht abgenommen
- Annahme: eine Ebene, keine Ordner in Ordnern. Rechte bleiben die des Projekts.
- Ordner stehen über den Assets. Ein Klick öffnet den Ordner als eigene Ansicht mit eigener Adresse und Pfadzeile „Projektwoche Wasser › Stationen“.
- „Ordner anlegen“ öffnet eine Zeile mit Namensfeld. Enter legt an, Esc bricht ab, der Fokus springt danach auf den neuen Ordner.
- Verschieben geht mit Ziehen und immer auch über das Menü „⋯ › Verschieben nach“ (Tastatur, Handy). Beim Ziehen zeigt das Ziel Rand, Fläche und den Text „Loslassen, um hierher zu verschieben“.
- „Asset hinzufügen“ in einem Ordner legt direkt dort an.
- Vorschlag fürs Löschen: Assets wandern auf die oberste Ebene, nichts landet mit im Papierkorb. Nicht gezeichnet.
- Die Zahl am Reiter „Assets“ zählt alle, auch die in Ordnern.

## 2 Schreiben: drei Richtungen (301–306, 401–403) – Jan wählt
- **A Feste Leiste:** fertiger Text, alle Werkzeuge oben. Tabellen in der Zelle bearbeiten (305).
- **B Ruhige Seite:** keine Leiste, Menü an der Auswahl, `/` und Griff am Rand (306).
- **C Markdown am Cursor:** fertiger Text, nur im Absatz mit der Schreibmarke sind die Zeichen sichtbar.
- In A gibt es statt „Schreiben / Beides / Vorschau“ einen Modus-Knopf: Bearbeiten, Vorschlagen, Nur lesen, Markdown-Quelltext (304).
- Gespeichert wird in allen drei Richtungen weiter Markdown.

## 3 Handy-Blatt „Format“ (404) – passt zu A und C, auch zur heutigen Leiste
- Das erste Symbol der Leiste („T“) öffnet das Blatt. Alle Formate, die heute am Handy fehlen, stehen dort. Kacheln 64 px hoch, aktive Formate mit `aria-pressed`.
- Leiste über der Tastatur: Formate, Fett, Kursiv, Aufzählung, Aufgaben, Rückgängig, Tastatur schließen. Link und Wiederholen: Link liegt im Blatt, Wiederholen fehlt dort noch.

## 4 Vorschläge (307–309, 405–406) – noch nicht abgenommen
- Neu: unterstrichen und halbfett in `accent-text`. Gelöscht: durchgestrichen in `danger-text`. Nie nur Farbe. Für Screenreader `<ins>` und `<del>`.
- Breit: Karten in der Leiste „Kommentare“ mit Art, Änderung, Grund. Der aktive Vorschlag hat Rand und gefüllten Knopf.
- Handy: ein Vorschlag nach dem anderen im Blatt unten, Pfeile zum Blättern, Knöpfe 48 px.
- Nach „Alle annehmen“: Meldung mit „Rückgängig machen“, der Stand davor liegt in den Versionen.

## Bekannte Grenzen
- Farben einzelner Textstellen (Links, Vorschläge) sind in FigCraft feste Werte, keine Variablen.
- Nicht gezeichnet: Agent schreibt gerade mit, widersprüchliche Vorschläge, Bild im Text, Ordner löschen.
