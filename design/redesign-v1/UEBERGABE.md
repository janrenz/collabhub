---
title: "CollabHub-Redesign v1: Übergabe"
tags: [collabhub, redesign, figcraft]
status: active
created: 2026-12-22
---
# CollabHub-Redesign v1

Stand: am 22.12.2026 abgenommen, Umsetzung läuft. Grundlage: CollabHub 0.36.0 (`origin/main` 993620e), lokal mit erfundenen Inhalten aufgenommen (Bilder `ist/` liegen nicht im Repo). Es gab keine Nutzertests; Bewertungen sind Experteneinschätzungen.

## Dateien
- `collabhub-redesign-v1.figcraft`: Seiten „1 Prototyp breit“, „2 Prototyp schmal“, „3 Dunkel“, „4 Weitere Zustände“. Farben, Radien und Abstände sind Variablen (Sammlungen „Farbe“ Hell/Dunkel und „Maß“).
- `tokens.css`: Export der Variablen. Die Farbnamen entsprechen, wo vorhanden, denen in `web/app.css` (`farbe/bg` = `--bg`).
- `screens/`: PNG je Screen. Schrift Geist aus `web/fonts` (OFL).

## Befunde am Ist-Stand (nach Schwere)
1. **Editor-Kopf:** 9 bis 12 gleich laute Knöpfe, Umbruch in zwei Zeilen schon bei 1440 px (`ist/text-1440-light.png`), auf 390 px fünf Zeilen vor der Werkzeugleiste.
2. **Projektseite:** 2256 px hoch bei 5 Assets, Einstellungen und Mitglieder stehen immer offen darunter (390 px: 2754 px).
3. **Anlegen:** drei verschiedene Formulare (Start, Assets, Projekt), Titel ist Pflicht, bevor man loslegt.
4. **Suche** gibt es nur auf „Assets“.
5. **Assets:** 12 Filterknöpfe in zwei Reihen, Inhalte beginnen erst bei 338 px. Schmal 4296 px für 9 Assets.
6. **Fokus und Feldrahmen:** Fokusring #7ddcbc auf #fafafa hat etwa 1,6:1, nötig sind 3:1. Feldrahmen #d6d6d6 liegt ebenfalls darunter.
7. **Datenbank:** „Erledigt“ ist orange, „Offen“ grün; das liest sich verkehrt herum.
8. **Seitenleiste:** Die Trennlinie endet auf kurzen Seiten mitten im Fenster (`ist/start-1440-light.png`).
9. Knöpfe in Großbuchstaben und Mono wirken alle gleich wichtig und machen lange deutsche Wörter breit.

## Was sich ändert
| Stelle | Heute | Neu |
|---|---|---|
| Rahmen ab 1200 px | Kopfzeile und Leiste 248 px | nur Leiste 264 px, volle Höhe |
| Neu | drei Formulare | ein Knopf, ein Dialog: Art wählen, öffnet sofort „Unbenannt“, Titel im Editor |
| Suche | auf Assets | in der Leiste, Taste `/`; Treffer auf eigener Seite mit Filtern |
| Assets | Kacheln, Filterknöpfe | Liste als Standard, Kacheln umschaltbar, 3 Auswahlfelder |
| Projekt | eine lange Seite | Reiter Assets, Skills, Mitglieder, Einstellungen (eigene URLs, z. B. `/p/:id/mitglieder`) |
| Sortieren im Projekt | Pfeile | Ziehen; „Nach oben/unten“ bleibt für die Tastatur im „…“-Menü |
| Editor-Kopf | bis zu 12 Knöpfe | eine Zeile, 60 px: Zurück, Titel und Projekt, Anwesende, Kommentare, Für Agent kopieren, Teilen, „…“ |
| „…“ im Editor | – | Versionen, Huddle, Vollbild, neues Fenster, Herunterladen, Duplizieren, Verschieben, Papierkorb |
| Rechte Leiste | je Panel eigene | eine Leiste 360 px mit Kommentare, Teilen, Versionen |
| Werkzeuge der Art | im Kopf | eigene Zeile darunter; eingebettet in Buzz bleibt nur diese Zeile |
| Texteditor | Mono, Ansicht „Beides“ | Geist, Ansicht „Schreiben“ als Standard; „Beides“ bleibt |
| Schrift in Knöpfen | Mono, Großbuchstaben | Geist, normale Schreibung |
| Radien | 16/24 | 8, 10, 14 und Pille |
| Fokus | mint | `accent-text`, 2 px |

## Abweichungen von früheren Entscheidungen
- **Unter 1200 px** keine Navigation oben mehr: 760 bis 1199 px schmale Symbolleiste (80 px), darunter Leiste unten.
- **Agenten und Skills** stehen in der Seitenleiste statt unter „Einstellungen“. In den Übersichten erscheinen Skills weiterhin nicht.
- „Schnell anlegen“ und die Fußzeile entfallen auf Start; Version, Sicherheit und Fehler melden kommen ins Konto-Menü.
Unverändert: Hauptfarbe #7ddcbc, Geist, markenneutral, großer Einstieg nur ohne Assets.

## Barrierefreiheit
55 verwendete Farbpaare gerechnet (hell und dunkel): Text mindestens 4,5:1, Feldrahmen und Fokus mindestens 3:1. Touch-Ziele in der schmalen Fassung 44 px. Tastaturbedienung und Screenreader sind erst in der Umsetzung prüfbar (axe).

## Noch nicht gezeichnet
Reiter Skills im Projekt, Projektübersicht, Konto-Menü, Tabelle, Folien, Präsentation und Whiteboard im neuen Kopf, Kachelansicht der Assets, Versionen-Leiste.
