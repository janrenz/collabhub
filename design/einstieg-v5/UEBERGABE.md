# v5: Einstieg in die Suche und Willkommen

Abgenommen am 23.12.2026: Suche Richtung A (Titelleiste) und Willkommen. Live seit 0.69.0 (#117). Richtung B bleibt nur zum Vergleich. Inhalte und Namen sind erfunden. Kein Nutzertest.

## Suche, Richtung A: Titelleiste (gewählt)
- Titelleiste 56 px, rechts neben der Seitenleiste. Suche beginnt an der Inhaltskante (640 px breit, mittel 520), rechts Hilfe und Konto.
- Das Feld ist echt: Klick setzt die Schreibmarke, darunter klappt die Liste an derselben Stelle auf. Kein zweites Feld, kein Schleier. ⌘K und `/` setzen den Fokus dorthin.
- Muster: `role=combobox` am Feld, `listbox` darunter, nicht modal. Esc oder Klick daneben schließt. Tab geht zu „Eingabe löschen“ und den Filtern, danach schließt die Liste (so gebaut, besser als im ersten Entwurf).
- Aus der Seitenleiste fallen weg: Suche und Konto. „Neu“, Navigation, Projekte, Agenten und Skills bleiben.
- 760 bis 1199 px: gleiche Titelleiste; in der Symbolleiste entfallen „Suchen“, „Mehr“ und das Konto (steckt im Konto-Menü oben).
- Handy: Kopf mit Lupe bleibt, Suche füllt den Bildschirm wie bisher.
- Editoren: keine Titelleiste. Neue Lupe in der Editor-Leiste, sie und ⌘K öffnen den heutigen Dialog in der Mitte.
- `/suche`: das Suchwort steht im Feld der Titelleiste, das Feld in der Seitenleiste entfällt. Tippen aktualisiert dort die Liste auf der Seite, ohne Aufklappen.

## Suche, Richtung B: Menüzeile (nicht gewählt)
- „Suchen ⌘K“ ist eine Zeile in der Navigation, ohne Rahmen. Der Dialog bleibt wie heute. Kleinster Umbau.
- `/suche` bekommt dann ein echtes Feld auf der Seite statt in der Seitenleiste.

## Willkommen
- Erstes Anmelden landet auf der Startseite, darüber das Fenster mit drei Schritten. `/los` leitet nicht mehr automatisch um, bleibt im Konto-Menü.
- Erscheint einmal. Überspringen, Esc, Los geht’s und „Agent jetzt verbinden“ (nach `/los`) gelten als gesehen. In der Hilfe wieder aufrufbar.
- Erstes Anmelden setzt „Was ist neu“ auf die aktuelle Version, damit keine alten Neuigkeiten kommen.
- Wer über einen geteilten Link kommt, sieht zuerst das Dokument, das Willkommen erst beim ersten Besuch der Startseite.
- Hilfe-Links: Schritt 1 `/hilfe`, Schritt 2 Hilfe „Projekte und Ordner“. In neuem Tab öffnen.
- Feste Höhe, damit die Knöpfe beim Weiterklicken nicht springen. Dialog modal, Fokus auf die Überschrift.

## Dateien
- Klickbar im Browser: `prototyp-suche-a.html`, `prototyp-suche-b.html`, `prototyp-willkommen.html`, `prototyp-willkommen-m.html`
- `tokens.css`: unverändert gegenüber v4
