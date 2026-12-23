# Suche v4: Schnellsuche

Stand 23.12.2026, von Jan abgenommen. Inhalte und Namen sind erfunden. Geprüft wurde CollabHub 0.65.0 lokal, ohne Nutzertest.

## Befunde heute
1. **Hoch:** Tippen im Suchfeld links tut auf Start, Projekt usw. nichts, erst Enter lädt `/suche`. Das Live-Skript hängt nur an der Suchseite (`server/pages.js`, `searchPage`).
2. **Hoch:** Projekte werden nicht gefunden. „Pädagogischer Tag“ ergibt 0 Treffer, obwohl das Projekt links steht. `searchDocs` durchsucht nur Assets.
3. **Hoch:** Die Markierung ist oft nicht zu sehen: Der Ausschnitt beginnt bis zu 60 Zeichen vor dem Treffer und wird einzeilig abgeschnitten. Fläche #E2F7EF auf #FAFAFA.
4. **Mittel:** Im Ausschnitt stehen Markdown-Zeichen (`**`, `##`).
5. **Mittel:** Wortfolge muss exakt stimmen („bauen filter“ findet nichts), Umlaute auch („padagogisch“).
6. **Mittel:** Reihenfolge nur nach Änderungsdatum, Titeltreffer stehen nicht oben.
7. **Niedrig:** Kein ⌘K. In Editoren gibt es keinen Weg zur Suche.

## Verhalten
- Feld links ist ein Knopf, der den Dialog öffnet. ⌘K / Strg+K und `/` ebenso. Im Texteditor bleibt ⌘K bei markiertem Text „Link“, ohne Markierung öffnet es die Suche.
- Ab dem ersten Zeichen Titel, ab zwei Zeichen auch Inhalte. Etwa 150 ms warten, veraltete Antworten verwerfen. Titeltreffer sofort, Inhalte nachladen (Screen „Lädt“).
- Reihenfolge: Titelanfang, Wortanfang im Titel, im Titel, im Inhalt; bei Gleichstand zuletzt geöffnet. Höchstens 5 je Gruppe.
- Mehrere Wörter: alle müssen vorkommen, Reihenfolge egal. Umlaute und Akzente beim Vergleich ignorieren, Markierung am Originaltext.
- Ausschnitt als reiner Text, höchstens etwa 25 Zeichen vor dem Treffer, damit er immer sichtbar ist.
- „Zuletzt geöffnet“ je Person im Browser speichern, mit „Leeren“.
- „Meintest du“ ist optional und kann später kommen.
- Rechte wie bisher: nur, was die Person sehen darf.

## Bedienung und Barrierefreiheit
- Dialog mit `role=combobox` + `listbox`, `aria-activedescendant`; Fokus bleibt im Feld, danach zurück zum Auslöser. Trefferzahl per `aria-live`.
- ↑ ↓ wählt, Enter öffnet, ⌘Enter in neuem Tab, Esc schließt.
- `<mark>`: Fläche `--main`, Schrift `--on-main`, halbfett (10:1 oder mehr).
- Handy: ganzer Bildschirm, Ziele mindestens 44 px, Filter waagerecht scrollbar.

## Vorbild
Schulcloud, `nuxt-client`, `src/modules/feature/quick-nav` (SVSDEV-371, #4374). Übernommen: Dialog, Kategorien mit Zahlen, Markierung, Tastatur, zuletzt geöffnet, Anlegen. Anders: CollabHub durchsucht auch Inhalte und zeigt dafür den Ausschnitt.
