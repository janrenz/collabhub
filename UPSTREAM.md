# Vorbilder und übernommene Teile (regelmäßig auf Neuerungen prüfen)

Hier steht, was CollabHub von anderen Projekten übernimmt oder nachbaut, mit dem Stand, gegen den zuletzt verglichen wurde.
Beim Prüfen: Änderungen seit dem genannten Commit ansehen, Relevantes übernehmen, Stand hier aktualisieren.

## Cloudflare OS (Apache-2.0)

Repo: https://github.com/cloudflare/cloudflare-os · zuletzt verglichen: `f348329877` (2026-12-28, nichts Relevantes; davor 2026-12-21: Share-Preflight, Einzel-Links je Gadget in `docs/sharing.md`)

| Bereich bei Cloudflare OS | Pfad | Bei uns | Art |
|---|---|---|---|
| Blaupausen (Kopie ohne Daten) | `docs/blueprints.md` | Tool `copy`, „Als Vorlage kopieren“ | nachgebaut |
| Teilen mit Rechten der Empfangenden | `docs/sharing.md` | Apps laufen mit den Rechten der Betrachtenden, App-Rechte | nachgebaut |
| Gatekeeper (Zugänge zu Fremdsystemen, Regeln, Protokoll) | `docs/gatekeeper-*.md`, `.agents/skills/write-gatekeeper/` | Protokoll (`server/audit.js`); Gatekeeper selbst geplant | teilweise |
| KI über Gateway, Kosten je Person | `docs/ai-gateway-billing.md` | `/api/llm` mit Stundenlimit je Person, Protokoll | teilweise |
| Ungelesen-Stand | `docs/user-unread-*.md` | – | offen |
| Sheets-Blueprint | `packages/bundled-blueprints/blueprints/workspace-sheets/` (`lib/formula.ts`, `xlsx.ts`, `pivot.ts`, `charts.ts`) | `lib/formula.ts` übernommen als `shared/vendor/cf-formula.js` (Anpassung in `shared/formula.js`); xlsx/csv über `server/sheetio.js` | **übernommen** (formula.ts @ 19ad1723e2); `charts.ts` (valueAxis) und `pivot.ts` (Rechnung) **angepasst übernommen** in `shared/analysis.js` @ 19ad1723e2 |
| Slides-Blueprint | `packages/bundled-blueprints/blueprints/workspace-slides/` (`lib/layouts.ts`, `pptx.ts`, `branding.ts`) | eigene Folien (`web/kinds/slides.js`); PPTX-Renderer `libraries/pptx` + `libraries/zip` übernommen als `server/vendor/cf-pptx.js`, Anpassung `server/slidesio.js` | **übernommen** (pptx/zip @ 19ad1723e2); `lib/layouts.ts` beobachten |
| Docs-Blueprint | `packages/bundled-blueprints/blueprints/workspace-docs/` | eigener Texteditor (`web/kinds/text.js`) | beobachten |
| Agenten-Regeln für sichtbares Editieren | README der Blueprints („How agents should edit“) | schrittweises Tippen/Setzen (`server/docs.js` agentWrite/agentSetCells) | nachgebaut |

Übernommener Code muss den Apache-2.0-Hinweis behalten (Datei-Kopf + Eintrag in `NOTICE`).

## nod (n8n Labs, Apache-2.0)

Repo: https://github.com/n8n-io/nod · zuletzt verglichen: `e993bbc713` (2026-12-28, nichts Relevantes)

| Bereich bei nod | Pfad | Bei uns | Art |
|---|---|---|---|
| PPTX im Browser lesen und zeichnen | `src/web/components/attachment-slides.tsx` | Folien-Import `server/slidesio.js` (fromPptx, serverseitig) | nachgebaut |
| xlsx/csv-Import, Format- und Datumserkennung, Warnung bei nicht unterstützten Teilen | `src/web/lib/sheet-edit.ts`, `src/web/lib/convert.tsx` | `server/sheetio.js` (gleiche Bibliothek @e965/xlsx, Trennzeichen-Erkennung) | nachgebaut |
| Regeln und Vorlage für HTML-Seiten von Agenten | `src/runtime/skills/artifacts/references/pages.md` | `shared/app-guide.js` (Tool app_guide, Grundgerüst neuer Apps) | nachgebaut |
| Artefakte mit Versionen, gleicher Pfad = neue Version | `src/server/artifacts.ts` | Versionen je Dokument | nachgebaut |

## HeyPuter/everything (Whiteboard AGPL-3.0, Umfrage MIT, PDF AGPL-3.0)

Repo: https://github.com/HeyPuter/everything · zuletzt verglichen: `29453aee8c` (2026-12-28, unverändert) · geprüft wird wöchentlich

| Bereich im Original | Pfad | Bei uns | Art |
|---|---|---|---|
| Whiteboard | `src/whiteboard` | `vendor/whiteboard` (Art `tafel`); Anbindung in `web/tafel/`, `web/kinds/tafel.js`, `plugins/tafel/` | **übernommen**, Stand in `vendor/whiteboard/STAND` |
| Umfrage | `src/survey` | – | Backlog |
| PDF bearbeiten | `src/pdf` | – | geplant |
| Tabellen, Präsentation, Notizen | `src/spreadsheet`, `src/presentation`, `src/notes` | eigene Arten | beobachten |

Abgleich des Whiteboards: `node scripts/whiteboard-abgleich.mjs` zeigt Neues, `--uebernehmen` mischt es mit unseren Änderungen.
Danach `node build.mjs`, `node --test test/tafel.test.mjs` und `npx playwright test e2e/tafel.spec.mjs`.
Neue Texte erscheinen auf Englisch, bis sie in `web/tafel/deutsch.json` stehen (`globalThis.tafelFehlt` im Rahmen listet sie).

Unsere Änderungen am Original sind klein zu halten; alles andere gehört nach `web/tafel/`. Geändert sind nur:

- `collaboration/document.js`: Namen der Yjs-Maps mit `t` davor (CollabHub nutzt `comments` schon selbst)
- `storage.js`: Ablage aus `web/tafel/speicher.js` statt IndexedDB
- `i18n.js`: Deutsch aus `web/tafel/deutsch.js`
- `templates.js`, `component-library.js`, `icon-library.js`, `features.js`: deutsche Namen und Inhalte aus `web/tafel/vorlagen-de.js` und `vorlagen.json`
- `planning/task.js`: deutsche Spaltennamen als Aufgabenstatus
- `model.js`, `collaboration/session.js`, `resize.js`, `render.js`, `export-svg.js`, `export-pdf-vector.js`: Druck des Stifts je Punkt
- `bulk-content.js`: eingefügte Tabellen vor dem Lesen mit DOMPurify gesäubert
- `navigation.js`, `main.js`: Stift zeichnet sofort, Handballen und Finger daneben zählen nicht
- `comments-ui.js`, `file-details.js`, `export*.js`, `planning/timeline.js`, `facilitation/*.js`: Datum und Zahlen deutsch
- `commands.js`: Befehle ohne Gegenstück bei uns ausgelassen (`OHNE`)
- `render.js`: Bild, das noch hochlädt, nicht als Adresse laden
- `main.js`: `HubSession`, Farbschema, öffnet genau ein Whiteboard

## MCP Apps (Spezifikation 2026-01-26)

https://modelcontextprotocol.io/extensions/apps/overview · Ressource `ui://werkzeuge/view.html`, `web/view.js`. Prüfen: neue Host-Nachrichten, Anzeige-Modi, CSP-Felder.
Zuletzt verglichen: ext-apps v2.2.0 (2026-12-28). Übernommen (0.73.0, in der Spezifikation noch Entwurf): Anzeige-Modi an der UI-Ressource (`_meta.ui.availableDisplayModes`, `preferredDisplayMode: fullscreen`); `appCapabilities.availableDisplayModes` in `web/view.js` bleibt für ältere Clients. Nicht übernommen: `_meta.ui.entrypoints`, `ui/set-view-state`.

## Gestaltung

- nod.n8n.io (n8n Labs): Farben, Pills, Mono-Großbuchstaben, nur nachempfunden (Code-Kandidaten siehe Abschnitt nod).
- Schriften Geist und Geist Mono (SIL OFL 1.1, Paket `geist` 1.10.0), `web/fonts/`.

## Bibliotheken

Yjs, y-protocols, y-websocket, y-codemirror.next, CodeMirror 6, @modelcontextprotocol/sdk, marked, DOMPurify: über `package.json`, Updates per `npm outdated`.
