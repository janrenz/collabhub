# Klassifizierung auf Folien: Stufenskala

Von Jan am 22.12.2026 gewählt (Richtung C). Alle Maße in px auf einer 1280 × 720 großen Folie. Entwurf: `klassifizierung-v2.figcraft`.

## Marke

- Vier Quadrate, je 8 px, Abstand 4 px, eckig. Gefüllt: Öffentlich 1, Intern 2, Vertraulich 3, Streng vertraulich 4. Leere Quadrate: Rahmen 1,2 px innen.
- Wort darunter: Rethink Sans fett, 15 px, Zeilenhöhe 18 px. Die Textzeile beginnt 13,5 px unter der Oberkante der Quadrate.
- Quadrate und Wort haben dieselbe Farbe. Nur Rechtecke und Text, damit Folie, PDF und PowerPoint gleich aussehen.

## Platz

| Vorlage | Folie | x | y Quadrate |
|---|---|---|---|
| FWU | Titel | 293 | 657,5 |
| FWU | Kapitel | 73 | 657,5 |
| FWU | Inhalt | 23 | 661,5 |
| FWU | Abschluss | 111 | 657,5 |
| Folien, übrige | alle | 102 | 647,5 |
| Allgemein | alle | 80 | 678 |
| Modern | alle | 64 | 678 |
| Executive | alle | 52, Titelfolie 60 | 678 |
| Petrol | alle | 80 | 678 |

In den übrigen Folien-Vorlagen rückt die Fußzeile hinter die Marke.

## Farbe

1. `#1F2328`, wenn der Kontrast zum Grund unter der Marke mindestens 4,5:1 ist.
2. Sonst Weiß, wenn das 4,5:1 erreicht.
3. Sonst weißes Feld (8 px Rand links und rechts, 6 px oben und unten, eckig) mit `#1F2328`.

Maßgeblich ist die ungünstigste Stelle unter der Marke. In den 68 Layouts von Allgemein, Modern, Executive und Petrol reichen mit Beispielinhalt Fall 1 und 2. Weiß brauchen `general` Layout 9 und `petrol` Layouts 1, 6 und 13. Fall 3 ist für eigene Bilder.

## Auswahl

- Breit: Knopf mit Skala, Wort und Pfeil neben dem Titel im Editor-Kopf. Ohne Stufe: Schild und „Klassifizieren“.
- Schmal: derselbe Knopf, 44 px hoch, in der Zeile „Folie 7 von 12“ über der Folie. Die Auswahl öffnet als Blatt von unten.
- Folien und Präsentationen nutzen denselben Dialog. Die Skala ist Schmuck neben dem Wort, für Screenreader ausblenden.
- Echte Radioknöpfe, sichtbarer Fokus, Escape schließt ohne Änderung.
