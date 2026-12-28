# CollabHub (Prototyp)

MCP-Gateway mit Anmeldung für Menschen und Agenten und einem gemeinsamen Markdown-Editor.

- Menschen melden sich im Browser an: Login-Link (Admin erzeugt ihn) oder Microsoft 365 (wenn `MS_CLIENT_ID`/`MS_CLIENT_SECRET` gesetzt sind).
- Agenten verbinden sich per MCP unter `/mcp`: per OAuth (Claude Code, Claude Desktop: `claude mcp add --transport http werkzeuge <url>/mcp`) oder mit einem Agenten-Schlüssel (`Authorization: Bearer wk_…`). Agenten handeln immer im Auftrag einer Person und haben deren Rechte.
- Sechs Arten, alle live gemeinsam (Yjs): **Datenbank** (Felder mit Typ, Tabelle und Board), **Lerneinheit** (offenes Lehrwerk-Format mit Abschnitten, Aufgaben und Lösungen; YAML-Import und -Export, PDF über einen Druckdienst), **Text** (Markdown), **Tabelle** (rund 140 Excel-Funktionen aus Cloudflare OS, deutsch und englisch; Import und Export als xlsx/csv; Diagramme und Pivot-Tabellen, die live mitrechnen), **Folien** (Layouts, Präsentieren), **App** (HTML/JS wie ein Claude-Artefakt, abgeschottet im iframe). Menschen arbeiten im Browser, Agenten über MCP-Tools; man sieht live, wer woran arbeitet.
- **MCP App:** `create` und `open` liefern eine Oberfläche (`ui://werkzeuge/view.html`), die Clients mit MCP-Apps-Unterstützung direkt im Chat zeigen. Sie verbindet sich mit einem kurzlebigen Schlüssel nur für dieses Dokument.
- **App-Rechte** (Besitzer:in, im Teilen-Bereich): Werkzeuge keine/nur lesen/lesen+ändern, einzelne sperren, KI, persönlicher Speicher, gemeinsamer Speicher nur lesen; serverseitig erzwungen. Nutzer:innen wählen bei der Zustimmung einzelne Werkzeuge ab.
- **App-Schnittstelle** (`window.collabhub` in Apps, `window.werkzeuge` als Alias): `get/set/delete/keys/onChange` (gemeinsamer Speicher, live), `mine.get/set` (pro Person, serverseitig), `me()`, `llm.complete()` (nur mit `ANTHROPIC_API_KEY`), `tools.list/call()` (Gateway-Werkzeuge als die Person, die die App nutzt; die App erklärt sie in `<meta name="collabhub-tools" content="list,read">`, Zustimmung einmal, Änderungen pro Aufruf bestätigen). Kein Netzwerk nach außen (CSP).

## Umgebungsvariablen

| Name | Bedeutung |
|---|---|
| `PUBLIC_URL` | öffentliche Adresse, z. B. `https://collabhub.example.org` |
| `SETUP_TOKEN` | Schlüssel für die Ersteinrichtung unter `/setup?token=…` (erste Person wird Admin) |
| `DATA_DIR` | Datenordner (Standard `/data`, als Volume einbinden) |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT_ID` | optional: Entra-App für die Microsoft-Anmeldung, Redirect-URI `<PUBLIC_URL>/login/microsoft/callback` |
| `MS_ALLOWED_TENANTS` | optional: erlaubte Entra-Tenant-IDs (kommagetrennt). Ohne Angabe gilt nur `MS_TENANT_ID`, wenn das eine Tenant-ID ist; sonst ist die Microsoft-Anmeldung gesperrt. Konten werden an die feste Microsoft-ID gebunden, nicht an die E-Mail. |
| `ANTHROPIC_API_KEY`, `LLM_MODEL`, `LLM_PER_HOUR` | optional: KI-Aufrufe aus Apps über das Gateway |
| `MUNDO` | optional: `aus` schaltet die Bildsuche bei MUNDO (mundo.schule) in Präsentationen ab |
| `DRUCK_URL`, `DRUCK_SECRET` | optional: PDF für Lerneinheiten. `DRUCK_URL` zeigt auf eine eigene Instanz des Lehrwerk-Druckdiensts; der holt die Einheit unter `<collabhub>/druck-werk/<DRUCK_SECRET>` ab (Dienst-Variable `WERK_URL`). `DRUCK_SECRET` mindestens 24 Zeichen. `DRUCK_HERAUSGEBER` setzt den Namen im Fuß. |
| `PDF_URL`, `PDF_SECRET` | optional: PDF für alle Arten und ganze Projekte über den eigenen Dienst in [pdf/](pdf/README.md). `PDF_SECRET` mindestens 24 Zeichen, auf beiden Seiten gleich. Ohne Angabe bleibt nur der Druckdialog. |
| `CHAT_URL`, `CHAT_SECRET` | optional: eigener Chat-Dienst im Browser, der Anmeldung und Personen von hier bekommt (`server/chat.js`). `CHAT_SECRET` mindestens 32 Zeichen, auf beiden Seiten gleich. Wer in den Chat darf, legen Admins unter „Personen“ fest. |
| `SOURCE_URL` | optional: Adresse des Quelltexts, wenn du eine geänderte Fassung betreibst (AGPL-3.0). Ohne Angabe führt „Quelltext“ zu diesem Repository. |
| `IMPRESSUM_URL`, `DATENSCHUTZ_URL` | optional: Links auf Impressum und Datenschutzerklärung der Instanz (im Fuß jeder Seite). Rechtliches liegt bewusst nicht im Code. |
| `TRASH_DAYS` | optional: Tage im Papierkorb bis zum endgültigen Löschen (Standard 30). |
| `AUDIT_TAGE` | optional: Aufbewahrung des Protokolls in Tagen (Standard 365, mindestens 30). |
| `PLUGINS_DIR` | optional: Ordner mit eigenen Plugins (je Plugin ein Unterordner). Ihr Code läuft im Server, also nur Vertrauenswürdiges einbinden und den Ordner nur lesbar einhängen. |
| `ALLOWED_EMAIL_DOMAINS` | optional: Domains, deren Microsoft-Konten automatisch angelegt werden (kommagetrennt) |

## Plugins

Jede Art von Asset ist ein Plugin (`plugins/<id>/plugin.js`). Admins schalten Arten unter `/plugins` aus und ein; die eingebauten sind an. Eigene Arten kommen aus `PLUGINS_DIR`. Anleitung: [docs/PLUGINS.md](docs/PLUGINS.md), Beispiel: [beispiele/plugins/checkliste](beispiele/plugins/checkliste).

## Lokal

```bash
npm install
SETUP_TOKEN=test npm run dev   # http://localhost:3000/setup?token=test
```

## Tests

```bash
npm test        # Unit- und Integrationstests (node:test, startet echte Server mit leerem Datenordner)
npx playwright install chromium webkit   # einmalig
npm run e2e     # Ende-zu-Ende in Chromium und WebKit, inkl. Barrierefreiheit (axe, WCAG 2.1 AA) und 390 px
```

Beide laufen bei jedem Push in GitHub Actions (`.github/workflows/test.yml`). Neue Funktionen bekommen Tests: Logik in `test/`, Abläufe im Browser in `e2e/`.

## Versionen

Semantic Versioning, Ablauf und Regeln: [docs/VERSIONIERUNG.md](docs/VERSIONIERUNG.md). Änderungen stehen unter `/neu` und als [Releases](../../releases).

## Lizenz

CollabHub als Ganzes steht unter der GNU Affero General Public License 3.0 (`LICENSE`), weil das Whiteboard aus einem AGPL-Projekt stammt. Wer eine geänderte Fassung betreibt, muss den Nutzenden deren Quelltext anbieten: `SOURCE_URL` setzen, der Link „Quelltext“ in der App führt dann dorthin.

Der eigene Quelltext, also alles außer `vendor/` und den in `NOTICE` genannten Teilen, darf weiterhin auch unter der Apache License 2.0 genutzt werden (`LICENSES/Apache-2.0.txt`). Übernommene Teile und Schriften stehen in `NOTICE`.

## Änderungsprotokoll

Sichtbare Änderungen in `server/changelog.js` eintragen; sie erscheinen unter `/neu`.

## Sicherheit und Löschung

[Sicherheitskonzept](docs/SICHERHEIT.md), [Löschkonzept](docs/LOESCHKONZEPT.md), Lücken vertraulich melden: [SECURITY.md](SECURITY.md). Automatisches Ausrollen braucht im Repository die Geheimnisse `COOLIFY_URL` und `COOLIFY_WEBHOOK_SECRET` (Webhook-Geheimnis nur dieser App) sowie die Variable `PUBLIC_URL`.
