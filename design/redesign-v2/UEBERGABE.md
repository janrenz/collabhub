# CollabHub-Redesign v2: die fehlenden Ansichten

Ergänzt [v1](../redesign-v1/UEBERGABE.md). Das Grundlayout ist unverändert; die FigCraft-Datei enthält v1 und v2 zusammen, damit der Prototyp durchgehend klickbar ist. In `screens/` liegen nur die neuen Bilder. Alle Namen und Inhalte sind erfunden. Es gab keine Nutzertests.

## Editoren
Gemeinsam: derselbe Kopf wie beim Text (60 px), darunter eine Werkzeugzeile (48 px). Heute belegen Kopf und Werkzeuge der Tabelle bei 390 px Breite rund 280 px, bevor der Inhalt beginnt; neu sind es 60 px, die Werkzeuge liegen unten.

| Art | Bilder | Entscheidung |
|---|---|---|
| Tabelle | 111, 112, 205, 306 | Diagramm, Pivot und Farbskala unter „Einfügen“. xlsx und csv im „…“-Menü. Schmal liegt die Formelzeile unten über den Werkzeugen. |
| Präsentation | 113, 114, 206, 307 | „Präsentieren“ ist der einzige grüne Knopf, „Teilen“ wird grau. Rechteck, Ellipse und Pfeil unter „Form“. PowerPoint und PDF im „…“-Menü. |
| Folien | 115, 207, 308 | wie Präsentation. Schriftwerkzeuge stehen nur in der Zeile, wenn Text gewählt ist. Ausrichtung sowie Liste und Einzug sind je ein Menü. Rechts Folie/Design, 320 px. |
| Whiteboard | 116, 208, 309 | Nur unser Kopf ist neu, keine eigene Werkzeugzeile. Alles mit dem Ebenennamen „Excalidraw: …“ ist nur angedeutet und bleibt, wie Excalidraw es liefert. |

- **Rechte Leiste:** immer nur eine. Öffnet jemand Kommentare, ersetzt das bei Folien die Leiste Folie/Design; beim Schließen kommt sie zurück.
- **Schmal, Präsentation und Folien:** Im Kopf steht „Präsentieren“ statt „Teilen“; „Teilen“ steht im „…“-Menü. Layout und Vorlage oder Design öffnen als Blatt von unten.
- **Eingebettet in Buzz** (408, 409): kein Kopf. „Präsentieren“ und „…“ (Herunterladen, Vollbild) rücken in die Werkzeugzeile.
- **Folien im Dunkelmodus** behalten ihre eigenen Farben.
- Symbolknöpfe ohne Text brauchen `aria-label` und Tooltip; die Namen stehen als Ebenennamen in der Datei.

## Übrige Ansichten
- **Konto-Menü** (117, schmal als „Mehr“ 209, 311): Die Fußzeile entfällt, Version, Sicherheit und Melden stehen hier. „Personen verwalten“ nur für Admins.
- **Versionen** (118, 210, 310): nach Tagen gruppiert. Ein Klick zeigt die alte Fassung im Dokument, mit Hinweis und „Wiederherstellen“. Die Aktionen von Agenten und Apps bleiben unten in der Leiste.
- **Projekt, Reiter Skills** (119, leer 407): „Geprüft“ und „Ungeprüft“ mit Symbol und Klartext, was das für Mitglieder heißt. „Lösen“ und „Verknüpfen“ sieht nur die besitzende Person.
- **Projekte** (120, 211) und **Projekt anlegen** (121): Angeheftete zuerst. Der Link „Papierkorb“ entfällt, er steht im Konto-Menü.
- **Assets als Kacheln** (122) und schmale Liste (212): Titel einzeilig gekürzt, damit die Reihen gleich hoch bleiben.

## Bitte beim Bau beachten
- **Wiederherstellen:** `POST /d/:id/restore` ersetzt den Inhalt und legt danach eine Version an, davor aber keine. Automatisch entsteht eine Version nur etwa alle 5 Minuten. Nach dem Code zu urteilen, können Änderungen aus der Zwischenzeit fehlen (nicht getestet). Vorschlag: vor dem Ersetzen einen Stand sichern.
- **Neue Variablen:** `--person-1-linie` bis `--person-3-linie` für Zellrahmen und Mauszeiger anderer Personen. Die Personenfarben selbst sind im Dunkeln als dünne Linie zu schwach.

## Geprüft
- 67 Farbpaare gerechnet (hell und dunkel): Text mindestens 4,5:1, Rahmen und Fokus mindestens 3:1.
- Klickwege im exportierten Prototyp: 29 von 29 führen zur richtigen Ansicht.
- Nicht geprüft: Tastatur und Screenreader (erst in der Umsetzung möglich).

## Nicht gezeichnet
Lerneinheit und App im neuen Kopf, die Menüs „Zeilen und Spalten“, „Form“ und „…“ je Art, Filter-Fenster der Tabelle, Raster aller Folien, Reiter „Design“, Seiten Agenten, Skills, Protokoll und Papierkorb.
