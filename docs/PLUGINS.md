# Plugins

Jede Art von Asset ist ein Plugin, auch Text, Tabelle und Whiteboard. Das Register steht in `server/plugins.js`.

| | Eingebaut | Eigenes Plugin |
|---|---|---|
| Ort | `plugins/<id>/plugin.js` | `PLUGINS_DIR/<id>/plugin.js` und `web/view.js` |
| Standard | an | aus, bis ein Admin es unter `/plugins` einschaltet |
| Oberfläche | im Bündel (`web/kinds/<id>.js`) | wird beim Öffnen geladen |

**Ausgeschaltet** heißt: Niemand legt Neues dieser Art an (Oberfläche, Import, Duplizieren, MCP, Buzz), und ihre MCP-Werkzeuge fehlen. Vorhandene Assets bleiben: Menschen öffnen und bearbeiten sie weiter, Agenten können sie lesen. Kopiert jemand ein ganzes Projekt, kommen sie mit. „Text“ ist immer an.

**Fehlt** ein eigenes Plugin (Ordner entfernt oder fehlerhaft), sind seine Assets gesperrt, aber nicht verloren. Sobald es wieder geladen wird, gehen sie wieder auf.

## Sicherheit

Ein eigenes Plugin ist Code mit vollen Rechten: `plugin.js` läuft im Serverprozess (auch solange es ausgeschaltet ist), `web/view.js` in der Sitzung der angemeldeten Person. Es gibt keine Sandbox. Deshalb kommen Plugins nur über den Ordner der betreibenden Person in den Server, nicht über einen Upload. Für fremden oder von Agenten geschriebenen Code gibt es die Art „App“, die abgeschottet läuft.

## Einrichten

1. `PLUGINS_DIR` setzen und den Ordner nur lesbar einhängen, je Plugin ein Unterordner, der wie seine `id` heißt.
2. Server neu starten.
3. Als Admin unter `/plugins` einschalten. Ladefehler stehen auf derselben Seite.

Lokal mit dem Beispiel: `PLUGINS_DIR=beispiele/plugins npm run dev`

## `plugin.js`

`export default` ist das Plugin oder eine Funktion `hub => plugin`. `hub` enthält `api`, `z` (zod), `Y` (Yjs) und `basis` (öffentliche Adresse). Aus dem Kern importiert ein eigenes Plugin nichts.

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `api` | ja | `1`. Steigt nur, wenn sich die Schnittstelle inkompatibel ändert |
| `id` | ja | Kleinbuchstaben und Ziffern, wie der Ordner. Steht in jedem Asset, also nie ändern |
| `name` | ja | Name der Art |
| `sichern(room)`, `laden(room, text)` | ja* | Inhalt als Zeichenkette und zurück: Versionen, Kopieren, Wiederherstellen |
| `textInhalt` | * | `'markdown'` oder `'code'`: Inhalt ist `room.text`. Dann sind `sichern`/`laden` nicht nötig, und `write`, `edit` usw. funktionieren |
| `plural`, `kurz`, `symbol`, `zeichen`, `rang`, `version` | | Anzeige; `symbol` ist ein Name aus `shared/icons.js`, `rang` die Reihenfolge |
| `starter(titel)` | | Anfangsinhalt im Format von `sichern` |
| `suchtext(room)` | | Text für die Suche |
| `lesen(room)` | | Was Agenten mit `read` bekommen |
| `hilfe`, `mcpKurz` | | Erklärung für Agenten |
| `vorschau(inhalt, meta)` | | Kachelbild: SVG oder Liste von Textzeilen |
| `oeffentlich(inhalt, meta)` | | Daten für den öffentlichen Link. Fehlt es, lässt sich die Art nicht öffentlich teilen. Nur zurückgeben, was alle sehen dürfen |
| `fassung(text, meta)` | | Daten für die Ansicht früherer Fassungen |
| `pdfAnsicht(inhalt, meta)` | | Daten für das PDF, gezeichnet mit `lesen` aus `web/view.js`. Fehlt es, gelten die Daten aus `oeffentlich`. Ein eigener Eintrag `pdf` in `exporte` geht vor |
| `downloads`, `exporte`, `zip` | | Menüeinträge `[format, Beschriftung]`, je Format eine Funktion `({ room, meta, name, query }) => ({ typ, daten })`, Format im Projekt-ZIP |
| `importe` | | `[{ endungen, lesen({ buf, filename, name }) => ({ titel, inhalt, hinweise? }) }]` |
| `anlegen` | | `felder` (zod) und `bauen(args, k) => ({ inhalt, antwort? })` für `create` |
| `werkzeuge(k)` | | MCP-Werkzeuge anmelden. Namen beginnen mit `<id>_` |
| `nurLesend` | | Namen der Werkzeuge, die nichts ändern |
| `buzzCfg({ meta, me })` | | Zusätzliche Angaben für den Editor im Buzz-Plugin; kommen als `cfg` in `/api/buzz/docs` mit. Beispiel: Rollen in `plugins/tafel/plugin.js` |
| `pruefeAenderung({ … })`, `uebernommen({ … })` | | Regeln für Live-Änderungen: `pruefeAenderung` sieht jede Änderung vor dem Übernehmen und kann sie ablehnen (die Verbindung schließt mit 4409, der Editor lädt den gültigen Stand). Beispiel: Moderation in `plugins/tafel/regeln.js` |
| `pruefeErsatz({ room, … })` | | Dasselbe für das Wiederherstellen einer Fassung |
| `tour` | | `[wofür, Beispielauftrag]` für den Einstieg |

`room.doc` ist das Yjs-Dokument. Eigene Daten liegen dort unter einem eigenen Namen, am besten der `id`. `inhalt.doc` ist dasselbe zum Lesen.

`k` in `werkzeuge` und `bauen`: `tool(name, beschreibung, felder, funktion)`, `ok(daten)`, `fail(text)`, `raum(id, arten)` (prüft Zugriff und Art, liefert den Raum), `aendern(room, fn)` (ändert im Namen des Agenten und legt eine Version an), `need(id, arten)`, `opened(meta, text)`, `withUi`, `link(id)`, `actor`, `z`. Jede Änderung geht über `raum` oder `need`, sonst fehlt die Zugriffsprüfung.

## `web/view.js`

Ein ES-Modul, das der Browser direkt lädt (kein Build nötig). Weitere Dateien in `web/` sind unter `/plugins/<id>/…` öffentlich abrufbar, also nichts Vertrauliches ablegen.

- `mount(ctx)`: baut den Editor in `ctx.work`. `ctx.conn.ydoc` ist das Live-Dokument, `ctx.conn.awareness` die Präsenz, `ctx.tools` die Werkzeugleiste, `ctx.cfg` die Angaben zum Dokument, `ctx.Y` Yjs, `ctx.esc` maskiert HTML.
- `lesen(root, data, { alles, esc })`: Leseansicht mit den Daten aus `oeffentlich` oder `fassung` (dann `alles: true`). Nötig, sobald eines davon angegeben ist.
- `VIEWS` (optional): Umschalter `[[schlüssel, Beschriftung], …]`, dazu `ctx.onView`.

Nutzereingaben immer mit `textContent` oder `esc` ausgeben.

## Eingebaute Art ergänzen

`plugins/<id>/plugin.js` anlegen (darf aus `server/` und `shared/` importieren), Oberfläche nach `web/kinds/<id>.js`, dort in `web/main.js` sowie in `web/core.js`, `shared/icons.js`, `shared/art.js` und `shared/titel.js` eintragen.
