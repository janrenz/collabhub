# v6: Favoriten für Assets und Projekte

Abgenommen von Jan am 25.12.2026, mit der Vorgabe, Projekte und Assets zu vereinheitlichen. Inhalte und Namen sind erfunden. Kein Nutzertest.

## Ein Zeichen
- Der Stern ersetzt die Nadel überall. Aus „Anheften“ und „Angeheftet“ wird „Favorit“ und „Favoriten“, auch in Hilfe und Hinweisen.
- Bisher angeheftete Projekte werden automatisch Favoriten.
- Favoriten sind persönlich. Andere sehen sie nicht.
- Gefüllt = Favorit, leer = kein Favorit. Die Form trägt die Bedeutung, nicht nur die Farbe. Klickfläche 40 px, am Handy 44 px.

## Wo der Stern sitzt
- **Asset-Liste, Kacheln, Startkarten**: gefüllter Stern immer sichtbar, leerer bei Zeigen oder Tastaturfokus. Auf Geräten ohne Zeiger geht das Hinzufügen über „…“.
- **Editor**: neben dem Titel, immer sichtbar.
- **Projekte**: auf der Karte und im Projektkopf, immer sichtbar, an der Stelle der Nadel.
- **Menü „…“**: „Zu Favoriten hinzufügen“ oder „Aus Favoriten entfernen“.

## Wo Favoriten stehen
- **Seitenleiste**: Abschnitt „Favoriten“ mit Assets und Projekten gemischt, neueste zuerst. Ab 8 Einträgen klappt „Alle anzeigen“ den Rest an Ort und Stelle auf. Darunter „Weitere Projekte“ ohne die Favoriten. Ohne Favoriten entfällt der Abschnitt und die Überschrift heißt „Projekte“. Nach einem Klick auf den Stern aktualisiert sich die Leiste sofort. (In den Bildern stehen die Projekte unten, weil sie zuerst markiert wurden.)
- **Startseite breit**: Sterne auf den Karten. „Deine Projekte“ zeigt Favoriten, sonst wie bisher die zuletzt geänderten.
- **Startseite ohne Seitenleiste** (unter 1200 px und Handy): Abschnitt „Favoriten“ ganz oben, 3 Einträge, „Alle Favoriten“ klappt auf. „Weiterarbeiten“ wiederholt Favoriten nicht. Der Abschnitt „Angeheftete Projekte“ entfällt dort.
- **Seite Projekte**: Abschnitte „Favoriten“ und „Weitere“.
- **Filter „Favoriten“** in der Asset-Liste, kombinierbar mit den anderen Filtern. Wer dort einen Stern löst, sieht die Zeile bis zum Neuladen weiter (Schutz vor Fehlklicks).
- Kein Zugriff mehr oder im Papierkorb: ausgeblendet, nach dem Wiederherstellen wieder da.

## Technik
- Umschalter als `button` mit `aria-pressed`, Name „Favorit: <Titel>“. Geht wie das Anheften auch als Formular ohne JavaScript.
- Im Code: `server/merken.js` (`pins`, `togglePin`, `forget`) kennt bisher nur Projekt-IDs. Die Obergrenze `MAX_PINS` wirft beim Überschreiten still den ältesten Eintrag weg; bei Favoriten besser höher setzen oder einen Hinweis zeigen.
