# Sicherheitskonzept KI-CollabHub

Kurzfassung für Betreiber und Prüfende. Das Löschkonzept steht in [LOESCHKONZEPT.md](LOESCHKONZEPT.md), Meldewege für Lücken in [../SECURITY.md](../SECURITY.md).

## Ziele

1. Nur angemeldete Personen und die Agenten, die sie ausdrücklich zugelassen haben, sehen und ändern Dokumente.
2. Jede Änderung durch Agenten ist nachvollziehbar (wer, für wen, was).
3. Bekannte Sicherheitslücken in Abhängigkeiten werden automatisch geschlossen und ausgerollt, ohne auf einen Menschen zu warten, solange alle Tests grün sind.
4. Kein Dienst kann mehr erreichen, als er für seine Aufgabe braucht.

## Anmeldung und Rechte

- Anmeldung über Microsoft (OIDC, PKCE, erlaubte Tenants/Domains konfigurierbar) oder Einmal-Login-Links, die Admins erzeugen. Kein Passwortspeicher.
- Sitzungs-Cookie `HttpOnly`, `Secure`, `SameSite=Lax`; ändernde Formulare prüfen zusätzlich die Herkunft (`sameOrigin`).
- Alle Geheimnisse (Sitzungen, Login-Links, OAuth-Codes und -Tokens, Agenten-Schlüssel) liegen nur als SHA-256-Hash vor.
- Rollen: Admin, Org-Admin (nur eigene E-Mail-Domain), Person. Gesperrte Personen und deren Agenten verlieren sofort alle Rechte.
- Agenten verbinden sich per MCP mit OAuth 2.1 (dynamische Client-Registrierung, PKCE, Zustimmung durch die Person) oder mit einem Schlüssel, den die Person erzeugt und jederzeit entzieht. Agenten handeln immer im Namen genau einer Person und nur mit deren Rechten.
- Pro Dokument kann die Besitzerin Agenten-Werkzeuge sperren (Richtlinie); Verstöße werden abgelehnt und protokolliert.

## Inhalte und Browser

- Strenge Header: `X-Frame-Options`, `frame-ancestors`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- Apps (von Agenten geschriebenes HTML/JS) laufen in einer eigenen Sandbox-Seite mit eigener CSP, ohne Zugriff auf Cookies der Hauptseite. Sie sprechen nur über eine begrenzte Schnittstelle mit dem Server (eigener Speicher, Werkzeuge nach Richtlinie, KI-Aufrufe mit Stundenlimit).
- Öffentliche Links sind lesend, optional mit Passcode und Ablaufdatum; Apps sind nicht öffentlich teilbar. Interne Hinweise (z. B. Lehrkraft-Blöcke) werden serverseitig entfernt.
- Hochgeladene Bilder werden nach Inhalt benannt, mit `Content-Security-Policy: default-src 'none'` und `nosniff` ausgeliefert.
- Nutzereingaben werden serverseitig escaped; Importe (xlsx, pptx, YAML) haben Größen- und Mengengrenzen.

## Betrieb und Abschottung

- Container als Nicht-Root (`USER node`), Daten nur im Volume `/data`, Healthcheck.
- **Druckdienst** (PDF für Lerneinheiten): eigene Instanz ohne Domain und ohne veröffentlichten Port. Läuft als Nicht-Root (65534), read-only-Dateisystem mit tmpfs für /tmp, `cap_drop: ALL`, `no-new-privileges`, Limits für Speicher (1 GB, ohne Swap), CPU und Prozesse, kein Volume, keine KI-Vorschau. Er hat keine eigene Netzschnittstelle, sondern nutzt die eines kleinen Firewall-Containers (`network_mode: service:fw`). Dessen Regeln lassen standardmäßig nichts durch, eingehend nur TCP 7405 von CollabHub und ausgehend nur TCP 3000 zu CollabHub. Zusätzlich sperrt eine Proxy-Einstellung jeden anderen Abruf. Die eigentliche Zugriffsgrenze ist der geheime Pfad `/druck-werk/<DRUCK_SECRET>` (Vergleich in konstanter Zeit) plus eine Einmal-Marke je PDF (2 Minuten gültig): Der Dienst sieht nur die eine Einheit, die gerade gedruckt wird. Restrisiko: Der Firewall-Container braucht `NET_ADMIN` (aber keinen offenen Port). Fällt er aus, schlägt nur der PDF-Export fehl. Der Druckdienst kommt aus einem eigenen Branch des Lehrwerk-Repositorys, der regelmäßig auf dessen `main` nachgezogen werden muss.
- Geheimnisse (Tokens, `DRUCK_SECRET`, API-Schlüssel) stehen nur in der Umgebung der Instanz (Coolify), nie im Repository. Jeder Commit wird vorher mit gitleaks geprüft, zusätzlich läuft gitleaks in CI.
- Rechtliches (Impressum, Datenschutz) liegt nicht im Code, sondern wird je Instanz als Link gepflegt (`IMPRESSUM_URL`, `DATENSCHUTZ_URL`).

## Automatisches Schließen von Lücken

| Was | Wie | Wann |
|---|---|---|
| npm-Abhängigkeiten, GitHub Actions, Docker-Basisimage | Dependabot (Sicherheits- und Versions-Updates) | täglich / wöchentlich |
| Prüfen | `.github/workflows/test.yml`: Unit-, Integrations- und E2E-Tests (Chromium, WebKit) inkl. Barrierefreiheit | jeder Push und PR |
| Zusammenführen | `.github/workflows/auto-merge.yml`: Dependabot-PRs für Patch- und Minor-Updates (auch Sicherheits-Updates) werden nach grünen Tests automatisch gemergt und sofort ausgerollt | sobald die Tests grün sind |
| Ausrollen | Deploy-Job nach grünen Tests auf `main`: signierter Webhook, der nur diese App ausrollen kann, danach Prüfung, dass der Commit live ist | jeder grüne Stand von `main` |
| Finden | CodeQL (JavaScript), `npm audit` (hoch/kritisch), gitleaks, Trivy-Scan des Images | jeder Push und wöchentlich |
| Basisimage auffrischen | Basisimage per Digest gepinnt, Dependabot meldet jede neue Fassung (Alpine-Patches) als PR, der nach grünen Tests gemergt und ausgerollt wird | täglich |

Major-Updates werden nicht automatisch gemergt; sie bleiben als PR offen und werden von Hand geprüft. Rote Tests stoppen jedes automatische Ausrollen.

## Nachvollziehbarkeit

- Protokoll jeder ändernden Aktion von Agenten und Apps sowie von Verwaltungsaktionen (sperren, übertragen, löschen), 365 Tage.
- Versionen je Dokument (bis zu 100) mit Wiederherstellen.
- Die Version (Commit) steht im Seitenfuß.

## Offene Punkte

- Branch des Druckdienstes regelmäßig nachziehen (noch von Hand).
- Backup-Frist der Instanz dokumentieren.
- Rate-Limits für Login-Versuche über den Reverse-Proxy (Cloudflare) statt im Code.
