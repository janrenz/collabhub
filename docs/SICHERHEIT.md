# Sicherheitskonzept CollabHub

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
- Chat im Browser (nur mit `CHAT_URL` und `CHAT_SECRET`): Der Chat-Dienst bekommt nach der Anmeldung einen einmaligen Code (60 Sekunden gültig) und tauscht ihn mit seinem Geheimnis gegen interne ID, Name und Rolle. Er erhält keine Sitzung, keine E-Mail-Adresse und keinen Zugriff auf Dokumente. Freigeschaltet wird je Person durch Admins; Sperren und Entziehen wirken dort innerhalb einer Minute.
- Pro Dokument kann die Besitzerin Agenten-Werkzeuge sperren (Richtlinie); Verstöße werden abgelehnt und protokolliert.
- Buzz-Kanäle: Der Server kann die Mitgliederliste eines Kanals nicht prüfen. Deshalb gilt nur die Liste, die das Plugin der Besitzerin meldet. Was andere Mitglieder melden, wartet auf ihre Bestätigung („Teilen“ bzw. Mitglieder des Projekts) und gibt bis dahin keinen Zugriff.

## Inhalte und Browser

- Strenge Header: `X-Frame-Options`, `frame-ancestors`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- Apps (von Agenten geschriebenes HTML/JS) laufen in einer eigenen Sandbox-Seite mit eigener CSP, ohne Zugriff auf Cookies der Hauptseite. Sie sprechen nur über eine begrenzte Schnittstelle mit dem Server (eigener Speicher, Werkzeuge nach Richtlinie, KI-Aufrufe mit Stundenlimit).
- Öffentliche Links sind lesend, optional mit Passcode und Ablaufdatum; Apps sind nicht öffentlich teilbar. Interne Hinweise (z. B. Lehrkraft-Blöcke) werden serverseitig entfernt.
- Hochgeladene Bilder werden nach Inhalt benannt, mit `Content-Security-Policy: default-src 'none'` und `nosniff` ausgeliefert.
- Content-Security-Policy auch für die Seiten selbst: Skripte nur vom eigenen Server oder mit einem Nonce je Anfrage, keine Inline-Handler, `object-src 'none'`, `base-uri 'none'`. Die E2E-Tests schlagen bei jedem CSP-Verstoß fehl.
- Alle persönlichen Antworten (Seiten, Exporte, Schnittstellen) tragen `Cache-Control: no-store` oder `private`, damit kein CDN oder Proxy sie speichert und ohne Anmeldung weitergibt. Der Server setzt das als Voreinstellung; nur öffentliche Dateien weichen davon ab. Tests prüfen das für jedes Exportformat.
- Markdown-Vorschauen laufen durch DOMPurify mit strenger Einstellung: kein `<style>`, keine Formulare, Knöpfe, iframes oder `style`-Attribute, Checkboxen nur deaktiviert.
- Nutzereingaben werden serverseitig escaped; Importe (xlsx, pptx, YAML) haben Größen- und Mengengrenzen. Office-Dateien werden vor dem Entpacken auf ihre entpackte Größe geprüft (höchstens 200 MB, 5000 Einträge), damit Zip-Bomben den Server nicht lahmlegen.
- **Eigene Vorlagen aus PowerPoint**: Aus der Datei liest der Server nur Farben, Schriftnamen und Bilder aus Theme, Master, Layouts und Folien (höchstens 40 MB, 3 MB je XML-Teil, 8 MB und 25 Megapixel je Bild), ohne XML-Entitäten und ohne externe Verweise; die Datei selbst wird nicht gespeichert. In der Auswahl sieht eine Vorlage nur die Person, der sie gehört. Die Vorlage liegt wie Bilder unter einer nicht erratbaren Adresse (128 Bit), damit Mitbearbeitende und öffentliche Links die Folien richtig zeichnen; dort stehen Farben, Schriften und Bilder, aber weder Name noch Person.
- Bilder für den PowerPoint-Export holt der Server nur von öffentlichen https-Adressen, ohne Weiterleitungen; private, lokale und Metadaten-Netze sind gesperrt (SSRF).
- Live-Bearbeitung (Yjs): je Verbindung höchstens 300 Nachrichten pro Sekunde und 32 MB pro Minute, Präsenz-Nachrichten höchstens 64 KB; Dokumente über 40 MB (`MAX_DOC_MB`) nehmen keine Änderungen mehr an. Eine Nur-Lese-Rolle gibt es bewusst nicht: Wer ein Dokument sehen darf, darf es bearbeiten.
- KI in Apps: Die App fragt einmal je App-Fassung, ob sie KI nutzen darf. Der Server nimmt nur Text-Nachrichten an (höchstens 20 Nachrichten, 100 000 Zeichen) und begrenzt die Aufrufe je Person und Stunde.
- **Bildsuche bei MUNDO** (mundo.schule): Der Server fragt an, nie der Browser. Übertragen wird nur das Suchwort, keine Person, keine IP-Adresse der Nutzenden. Abgerufen werden nur mundo.schule, images.sodix.de, img.sodix.de und download.sodix.de per https, ohne Weiterleitungen, mit Größen- und Zeitlimit; der Bildtyp wird am Inhalt geprüft. Übernommene Bilder liegen unter /media und zählen zum Tageskontingent. Es erscheinen nur Lizenzen, die Bearbeiten erlauben, der Nachweis kommt auf die Folie. Abschalten mit `MUNDO=aus`.
- Bild-Uploads haben ein Tageskontingent je Person (`MEDIA_MB_PER_DAY`, Standard 300 MB). „Gemeinsamer Speicher nur lesen“ gilt auch auf dem Server.
- Bewusst erlaubt: Apps dürfen Dialoge (`alert`, `confirm`) und Downloads nutzen, weil viele von Agenten geschriebene Apps darauf bauen. Die Dialoge kommen aus einem eigenen, leeren Ursprung.

## Betrieb und Abschottung

- Container als Nicht-Root (`USER node`), Daten nur im Volume `/data`, Healthcheck.
- **Druckdienst** (PDF für Lerneinheiten): eigene Instanz ohne Domain und ohne veröffentlichten Port. Läuft als Nicht-Root (65534), read-only-Dateisystem mit tmpfs für /tmp, `cap_drop: ALL`, `no-new-privileges`, Limits für Speicher (1 GB, ohne Swap), CPU und Prozesse, kein Volume, keine KI-Vorschau. Er hat keine eigene Netzschnittstelle, sondern nutzt die eines kleinen Firewall-Containers (`network_mode: service:fw`). Dessen Regeln lassen standardmäßig nichts durch, eingehend nur TCP 7405 von CollabHub und ausgehend nur TCP 3000 zu CollabHub. Zusätzlich sperrt eine Proxy-Einstellung jeden anderen Abruf. Die eigentliche Zugriffsgrenze ist der geheime Pfad `/druck-werk/<DRUCK_SECRET>` (Vergleich in konstanter Zeit) plus eine Einmal-Marke je PDF (2 Minuten gültig): Der Dienst sieht nur die eine Einheit, die gerade gedruckt wird. Restrisiko: Der Firewall-Container braucht `NET_ADMIN` (aber keinen offenen Port). Fällt er aus, schlägt nur der PDF-Export fehl. Der Druckdienst kommt aus einem eigenen Branch des Lehrwerk-Repositorys, der regelmäßig auf dessen `main` nachgezogen werden muss.
- **PDF-Dienst** (`pdf/`, PDF für alle Arten): eigener Container ohne Domain. Chromium öffnet nur die Leseansicht zu einer zufälligen Marke, die höchstens 3 Minuten gilt; abrufbar ist sie nur mit `PDF_SECRET`. Der Browser hat kein eigenes Netz: Jede Anfrage beantwortet der Dienst, und nur aus CollabHub (`/static`, `/media`, Plugin-Oberflächen). Bilder von außen holt CollabHub mit SSRF-Schutz, und nur Adressen, die im Inhalt stehen. Apps werden nie ausgeführt. Chromiums eigene Sandbox ist im Container aus, weil er keine Capabilities hat; die Grenze ist der Container (Nicht-Root, read-only, `cap_drop: ALL`, Firewall wie beim Druckdienst). Externe Namen kann der Dienst nicht auflösen (`dns: 127.0.0.1` am Firewall-Container), Daten lassen sich also auch nicht in DNS-Anfragen hinausschmuggeln.
- Geheimnisse (Tokens, `PDF_SECRET`, `DRUCK_SECRET`, API-Schlüssel) stehen nur in der Umgebung der Instanz (Coolify), nie im Repository. Jeder Commit wird vorher mit gitleaks geprüft, zusätzlich läuft gitleaks in CI.
- Rechtliches (Impressum, Datenschutz) liegt nicht im Code, sondern wird je Instanz als Link gepflegt (`IMPRESSUM_URL`, `DATENSCHUTZ_URL`).

## Automatisches Schließen von Lücken

| Was | Wie | Wann |
|---|---|---|
| npm-Abhängigkeiten, GitHub Actions, Docker-Basisimage | Dependabot (Sicherheits- und Versions-Updates) | täglich / wöchentlich |
| Prüfen | `.github/workflows/test.yml`: Unit-, Integrations- und E2E-Tests (Chromium, WebKit) inkl. Barrierefreiheit; das fertige Container-Abbild startet und besteht `scripts/container-probe.mjs`, erst dann wird ausgerollt | jeder Push und PR |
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
