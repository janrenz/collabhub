# Versionierung

KI-CollabHub folgt [Semantic Versioning 2.0.0](https://semver.org/lang/de/): `MAJOR.MINOR.PATCH`.

| Teil | Steigt bei | Beispiele |
|------|-----------|-----------|
| MAJOR | Änderungen, die Bestehendes brechen | MCP-Werkzeug umbenannt oder Pflichtparameter geändert, App-Schnittstelle (`collabhub.*`) inkompatibel, Datenformat ohne automatische Migration, entfernte Umgebungsvariable |
| MINOR | neue Funktionen, abwärtskompatibel | neue Art, neues Layout, neues MCP-Werkzeug oder optionaler Parameter, neue Seite |
| PATCH | Fehlerbehebungen und Kleinigkeiten | Bugfix, Text, Barrierefreiheit, Sicherheits-Update einer Abhängigkeit |

Solange KI-CollabHub in der Beta ist, bleibt MAJOR bei `0`. Brechende Änderungen erhöhen dann MINOR und werden im Changelog ausdrücklich genannt. `1.0.0` erscheint mit dem Ende der Beta.

## Ablauf

1. Jede sichtbare Änderung bekommt einen Eintrag oben in `server/changelog.js` mit `version`.
2. Die Version in `package.json` (und `package-lock.json`) passend erhöhen, z. B. `npm version minor --no-git-tag-version`. Mehrere Einträge können dieselbe Version tragen, solange sie noch nicht veröffentlicht ist.
3. Nach grünen Tests auf `main` rollt CI aus und legt für eine neue Version automatisch den Tag `vX.Y.Z` und ein GitHub-Release an. Der Text kommt aus dem Changelog (`node scripts/release-notes.mjs X.Y.Z`). Versionen unter `1.0.0` erscheinen als Vorabversion.
4. Dependabot-Updates ohne sichtbare Änderung gehen ohne neue Nummer live und landen im nächsten Release.

`test/version.test.mjs` prüft, dass `package.json`, `package-lock.json` und der neueste Changelog-Eintrag dieselbe Version tragen und die Versionen im Changelog absteigen.

## Anzeige

- Kopfzeile: „Beta · 0.9.0“, Fußzeile zusätzlich der Commit des Deploys.
- `GET /healthz` liefert `{ ok, version, commit }`; der Deploy-Workflow prüft darüber, ob der neue Stand live ist.
- Der MCP-Server meldet die Version in `serverInfo`.
