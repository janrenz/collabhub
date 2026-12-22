# PDF-Dienst

Wandelt die Leseansicht eines Assets mit Chromium in ein PDF um. CollabHub ruft ihn auf (`server/pdf.js`), Menschen nie direkt.

1. CollabHub legt für höchstens 3 Minuten eine Marke an und schickt sie an `POST /pdf`.
2. Der Dienst öffnet `/pdf-ansicht/<Marke>` und wartet, bis alles gezeichnet ist.
3. Er schickt das PDF zurück und vergisst alles.

| Variable | Bedeutung |
|---|---|
| `HUB_URL` | interne Adresse von CollabHub, z. B. `http://collabhub-web:3000` |
| `HUB_PUBLIC_URL` | `PUBLIC_URL` von CollabHub |
| `PDF_SECRET` | wie in CollabHub, mindestens 24 Zeichen |
| `PDF_GLEICHZEITIG` | gleichzeitige Umwandlungen (Standard 2) |

In CollabHub: `PDF_URL=http://collabhub-pdf:7406` und dasselbe `PDF_SECRET`.

Betrieb: `docker-compose.yml` (Basisordner `pdf`). Der Dienst braucht kein Internet, keine Domain und kein Volume; bitte keinen Port veröffentlichen.
