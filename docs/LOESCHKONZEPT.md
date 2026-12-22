# Löschkonzept CollabHub

Dieses Dokument beschreibt, welche Daten CollabHub speichert, wie lange sie bleiben und wie sie gelöscht werden. Es gilt für den Code in diesem Repository; jede Instanz ergänzt ihre Betriebsangaben (Backups, Protokolle des Hosters) selbst.

## Datenarten und Fristen

| Daten | Wo | Frist / Löschung |
|---|---|---|
| Konto (Name, E-Mail, Farbe, Rollen) | `state.json` → `people` | bis die Person ihr Konto löscht oder eine Admin-Person sie nach dem Sperren löscht |
| Sitzungen (Browser) | `state.json` → `sessions`, nur Hash | 30 Tage, dann stündlich entfernt; beim Abmelden sofort |
| Login-Links | `loginLinks`, nur Hash | 7 Tage oder bei Benutzung |
| OAuth-Zugriffe von Agenten | `tokens`, `codes`, `pending`, nur Hash | Access 7 Tage, Refresh 90 Tage, Codes 5 Min.; jederzeit unter „Agenten“ entziehbar |
| Agenten-Schlüssel | `tokens`, nur Hash | 365 Tage; jederzeit entziehbar |
| Dokumente (Inhalt) | `docs/<id>.bin` | bis Löschen durch die Besitzerin (erst Papierkorb, dort `TRASH_DAYS` Tage, Standard 30) oder Kontolöschung |
| Versionen | `docs/<id>.versions.json` | höchstens 100 je Dokument, ältere fallen heraus; mit dem Dokument gelöscht |
| App-Daten je Person | `appdata/<id>.json` | mit dem Dokument oder dem Konto gelöscht |
| App-Vorschaubilder | `appshots/<id>.json` | mit dem Dokument gelöscht |
| Bilder (Import, Upload) | `media/<hash>` | täglich: nicht mehr verwendete Bilder nach 7 Tagen Schonfrist gelöscht |
| Eigene Präsentationsvorlagen (Name, Farben, Schriften, Logo) | `state.json` → `vorlagen` | bis zum Löschen durch die Person (erst Papierkorb, dort `TRASH_DAYS` Tage). Nutzt eine Präsentation die Vorlage noch, bleibt das Design, bis das nicht mehr so ist; bei Kontolöschung verschwinden Name und Besitz sofort |
| Öffentliche Links | Dokument-Metadaten `pub` | Laufzeit 1, 7 oder 30 Tage oder unbegrenzt; abgelaufene täglich entfernt; jederzeit widerrufbar |
| Protokoll (wer hat was geändert) | `audit.jsonl` | 365 Tage (`AUDIT_TAGE`, mindestens 30), täglich bereinigt; enthält IDs, keine Inhalte |
| PDF-Export | nur im Speicher | Einmal-Marke höchstens 3 Minuten, der PDF-Dienst speichert nichts; fertige Projekt-Exporte 10 Minuten |
| PDF-Druck | nur im Speicher | Einmal-Marke 2 Minuten, der Druckdienst speichert nichts |
| KI-Aufrufe aus Apps (`/api/llm`) | nicht gespeichert | werden an den konfigurierten KI-Anbieter weitergereicht, nur ein Zähler pro Stunde |

Lesezugriffe werden nicht protokolliert.

## Löschen eines Dokuments

Die Besitzerin legt ein Dokument in den Einstellungen in den **Papierkorb**. Dort ist es für niemanden mehr erreichbar (auch nicht für Agenten oder über öffentliche Links) und lässt sich unter `/papierkorb` wiederherstellen. Nach `TRASH_DAYS` Tagen (Standard 30) löscht das tägliche Aufräumen es endgültig; die Besitzerin kann es im Papierkorb auch sofort endgültig löschen. Die Kontolöschung leert den Papierkorb sofort mit.

Beim endgültigen Löschen gehen sofort: Inhalt, alle Versionen, App-Daten aller Personen, App-Vorschau, öffentlicher Link. Offene Verbindungen werden getrennt. Bilder werden beim nächsten täglichen Aufräumen nach der Schonfrist entfernt, wenn kein anderes Dokument sie nutzt.

## Löschen eines Projekts

Ein Projekt ist nur eine Klammer um Dokumente (`state.json` → `projects`, je Dokument `project`). Die besitzende Person legt es in den **Papierkorb**: Es ist dann unsichtbar und vererbt keine Rechte mehr; die Dokumente darin bleiben unverändert und für ihre Besitzer:innen (und direkt Freigegebene) erreichbar. Endgültiges Löschen (sofort im Papierkorb oder nach `TRASH_DAYS`) entfernt nur den Projekteintrag; die Dokumente werden wieder lose Dokumente. Bei einer Kontolöschung verschwinden die eigenen Projekte, in fremden Projekten fällt die Mitgliedschaft weg.

## Löschen eines Kontos

- **Selbst:** unter „Agenten“ → „Konto löschen“ (Bestätigung durch Eintippen von LÖSCHEN). Die letzte Admin-Person kann sich nicht selbst löschen.
- **Durch Admins / Org-Admins:** Person zuerst sperren (beendet alle Sitzungen und Agenten-Zugriffe), bei Bedarf ihre Dokumente an eine andere Person übertragen, dann löschen.

Beim Löschen gehen: das Konto, alle Agenten der Person und ihre Zugänge (Sitzungen, Login-Links, OAuth, Schlüssel), alle Dokumente, die ihr noch gehören, ihre App-Daten in fremden Dokumenten. In fremden Dokumenten wird sie aus den Mitarbeitenden und aus der Versionsliste entfernt (dort steht „Gelöschte Person“).

**Bleibt bestehen:** Text, den die Person in fremden Dokumenten geschrieben hat, sowie Kommentare darin. Das ist gemeinsamer Inhalt der anderen. Wer das nicht möchte, entfernt es vor der Kontolöschung. Protokolleinträge behalten die interne ID bis zum Ablauf der Protokollfrist; ein Name lässt sich darüber nicht mehr auflösen.

## Automatisches Aufräumen

Der Server räumt kurz nach dem Start und danach täglich auf (`server/loeschen.js`): abgelaufene öffentliche Links, nicht mehr verwendete Bilder, Protokolleinträge älter als die Frist. Abgelaufene Sitzungen und Tokens entfernt er stündlich (`server/store.js`).

## Betrieb (pro Instanz zu ergänzen)

- **Backups:** Gelöschte Daten können in Backups des Volumes bis zu deren Ablauf weiter vorhanden sein. Die Instanz nennt hier ihre Backup-Frist.
- **Server-Logs** des Hosters und Reverse-Proxys (IP-Adressen) folgen dessen Fristen.
- **Auskunft und Löschung auf Anfrage:** Kontakt über das Impressum der Instanz (`IMPRESSUM_URL`).

## Offene Entscheidungen

- Automatisches Löschen inaktiver Konten (z. B. nach 12 Monaten ohne Anmeldung) ist nicht eingebaut.
