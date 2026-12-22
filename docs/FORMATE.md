# Formate

Ziel: Editoren und andere Komponenten lassen sich austauschen, ohne dass Inhalte verloren gehen.

## Wo was liegt

| Ort | Inhalt | Format |
|---|---|---|
| `docs/<id>.bin` | Arbeitsstand als Yjs-Dokument, wie ihn der Editor der Art braucht | je Art, gezählt in `state.json` unter `docs[id].format` |
| `docs/<id>.versions.json` | Fassungen, je Eintrag `text` aus `sichern` und `format` | neutral, siehe unten |
| `.collabhub` | ein Asset zum Umziehen und Sichern | JSON, siehe unten |

Fehlt `format`, gilt 1. Der Arbeitsstand einer Präsentation enthält weiter die Daten des jetzigen Editors (Presenton). Neutral sind Fassungen und Dateien. Wer den Editor tauscht, liest daraus oder ruft `ausPresenton` im Umstellungsschritt auf.

| Art | Format | `sichern` liefert |
|---|---|---|
| Text, App | 1 | Markdown, HTML |
| Tabelle | 1 | `{ "A1": Rohwert, …, __views, __selects, __formats }` |
| Datenbank | 1 | `{ fields, records }` |
| Lerneinheit | 1 | `{ meta, items }` nach dem offenen Lehrwerk-Format |
| Whiteboard | 1 | `{ elements, files }`, Elemente wie in `.excalidraw` |
| Skill | 1 | `{ md, files }` |
| Folien | 2 | `{ design, folien }` (Format 1: nur die Liste) |
| Präsentation | 2 | Foliensatz (Format 1: `{ template, slides }`) |

## Foliensatz

`shared/foliensatz.js`. Beschreibt, was auf einer Folie steht, nicht wie eine Engine es zeichnet.

```json
{ "format": "foliensatz", "version": 1, "design": { "vorlage": "fwu", "klasse": "intern" },
  "folien": [{ "id": "a1", "rolle": "inhalt", "titel": "Nutzung", "ueberzeile": "Bericht",
    "bloecke": [{ "art": "liste", "punkte": ["…"] }, { "art": "diagramm", "form": "linie", "kategorien": ["Jan"], "reihen": [{ "name": "A", "werte": [12] }] }],
    "frei": [{ "art": "rechteck", "x": 0.1, "y": 0.5, "b": 0.2, "h": 0.1 }],
    "notizen": "…", "ausgeblendet": true,
    "engine": { "presenton": { "layout": "…", "ui": {} } } }] }
```

- `rolle`: titel, verzeichnis, kapitel, inhalt, abschluss, leer.
- `bloecke[].art`: text, liste, karten, spalten, zahl, zitat, name, bild, icon, diagramm, tabelle, beiwerk (Fußzeile, Nummern, Texte in Ziergrafik).
- `frei`: selbst platzierte Elemente, Lage als Anteil der Folie (0 bis 1).
- `engine`: Gestaltung einer Engine. Sie gilt nur, solange der neutrale Inhalt dazu passt. Fehlt sie oder wurde der Inhalt geändert, baut die Engine die Folie neu. Andere Engines ignorieren sie.
- `mehr`: Angaben, die diese Version nicht kennt. Sie bleiben erhalten.

Getestet für jedes Layout jeder Vorlage: Mit `engine` kommt die Folie unverändert zurück, und jeder Text steht im neutralen Teil. Ohne `engine` bleibt der Inhalt, die Gestaltung entsteht neu aus der Vorlage.

## Ein Format ändern

In `plugin.js` `format` erhöhen und den Schritt dazu angeben:

```js
format: 2,
umstellen: { 2: { raum (room) { /* Arbeitsstand */ }, text (alt) { /* Fassung, Datei */ return neu } } }
```

Beim Öffnen laufen die fehlenden Schritte der Reihe nach. Vorher entsteht eine Kopie `docs/<id>.vor-format-<n>-<zeit>.bin`, sie wird nach 30 Tagen gelöscht. Schlägt ein Schritt fehl, bleibt die Datei unverändert und das Dokument gesperrt.

## Sperren statt überschreiben

Ein Dokument geht nicht auf und wird nicht geschrieben, wenn

- die Datei beschädigt oder unvollständig ist. Die besitzende Person kann die letzte Fassung wiederherstellen; Änderungen danach und Kommentare fehlen dann. Die beschädigte Datei bleibt 30 Tage als `<id>.defekt-<zeit>.bin` liegen.
- es mit einer neueren Version gespeichert wurde (nach einem Rückschritt des Servers).
- das Umstellen fehlgeschlagen ist.

Geschrieben wird immer erst in eine Datei daneben, dann umbenannt.

## CollabHub-Datei

`server/hubdatei.js`, Endung `.collabhub`: `{ format: "collabhub-datei", version, art, artFormat, titel, inhalt, zusatz?, bilder? }`. `inhalt` ist der Text aus `sichern`, eigene Bilder liegen als Base64 bei. `zusatz` ist bei Apps der gemeinsame Speicher.

Nicht dabei: Kommentare, Fassungen, Freigaben, App-Rechte, der Prüfstand von Skills und persönliche App-Daten.
