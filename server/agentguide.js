// Öffentliche Einrichtungs-Anleitung für Agenten. Jede Instanz setzt ihre eigene Adresse ein.
// Menschen sagen ihrem Agenten nur: „Richte CollabHub für mich ein: <URL>/einrichten.md“,
// der Agent liest diese Datei und richtet Verbindung, Anmeldung und Probelauf selbst ein.
import { PUBLIC_URL } from './auth.js'
import { APP_VERSION } from './version.js'
import { TOOLS, layout, top, esc, copyRow, COPY_SCRIPT } from './pages.js'

export const base = () => PUBLIC_URL.replace(/\/$/, '')
export const guideUrl = () => `${base()}/einrichten.md`
export const setupPrompt = () => `Richte CollabHub für mich ein. Die Anleitung steht hier: ${guideUrl()}`

// Markdown für Agenten: klar gegliedert, ohne HTML, mit allen Befehlen zum Kopieren
export function markdown () {
  const b = base()
  const mcp = `${b}/mcp`
  const tools = TOOLS.map(([n, d, k]) => `- \`${n}\`: ${d} (${k})`).join('\n')
  return `# CollabHub einrichten (Anleitung für Agenten)

Instanz: ${b}
MCP-Server: ${mcp}
Version: ${APP_VERSION}

Du bist ein KI-Agent und sollst CollabHub für deine Person einrichten. CollabHub ist ein gemeinsamer Arbeitsplatz für Menschen und Agenten: Texte, Tabellen, Folien, Präsentationen, Apps, Datenbanken, Whiteboards, Lerneinheiten und Skills, live im Browser geteilt. Du arbeitest dort immer im Namen deiner Person, mit genau ihren Rechten, und bist mit deinem Namen sichtbar.

Arbeite die Schritte der Reihe nach ab. Erledige selbst, was du kannst; sag deiner Person genau, was nur sie tun kann (Anmelden, Erlauben, Klicks in Programmen, auf die du keinen Zugriff hast).

## Regeln

- Zugangsschlüssel (\`wk_…\`) sind Geheimnisse: nie in ein Repository, in Projektdateien, Chats oder Logs schreiben. Nur in Umgebungsvariablen, im Schlüsselbund oder in Dateien mit Rechten 600 ablegen.
- Bevorzuge die Anmeldung im Browser (OAuth). Einen Schlüssel brauchst du nur, wo kein Browser zur Verfügung steht (Server, CI, Hintergrund-Agenten).
- Ändere keine fremden Einstellungen ohne Rückfrage. Frag, bevor du eine bestehende Konfiguration überschreibst.
- Bei Problemen: \`${b}/hilfe\` lesen oder ein Issue melden (https://github.com/janrenz/collabhub/issues/new), ohne vertrauliche Inhalte.

## Schritt 1: Herausfinden, wo du läufst

Wähle den passenden Abschnitt in Schritt 2:

- Claude Code (Terminal, IDE): 2a
- Codex (OpenAI-Kommandozeile): 2b
- Cursor oder VS Code: 2c
- Claude (claude.ai, Claude Desktop) oder ChatGPT: 2d (deine Person klickt, du führst sie)
- Buzz-Agent: 2e
- Anderes MCP-Programm oder eigener Agent: 2f
- Kein MCP möglich, aber eine Shell: 2g (Kommandozeile)

Hast du schon eine Verbindung namens \`collabhub\`? Dann gleich zu Schritt 3.

## Schritt 2: Verbinden

### 2a Claude Code

\`\`\`bash
claude mcp add --transport http --scope user collabhub ${mcp}
\`\`\`

Danach muss deine Person einmal in Claude Code \`/mcp\` eingeben, \`collabhub\` wählen und **Authenticate** klicken. Im Browser anmelden, Agentennamen prüfen, **Erlauben**. Ohne Browser (Server, CI) stattdessen mit Schlüssel (siehe „Schlüssel besorgen“):

\`\`\`bash
claude mcp add --transport http --scope user collabhub ${mcp} --header "Authorization: Bearer \${COLLABHUB_KEY}"
\`\`\`

### 2b Codex

\`\`\`bash
codex mcp add collabhub --url ${mcp}
codex mcp login collabhub
\`\`\`

Ohne Browser in \`~/.codex/config.toml\`:

\`\`\`toml
[mcp_servers.collabhub]
url = "${mcp}"
bearer_token_env_var = "COLLABHUB_KEY"
\`\`\`

### 2c Cursor oder VS Code

Cursor: in \`~/.cursor/mcp.json\` den Eintrag ergänzen (bestehende Einträge behalten), dann in den Cursor-Einstellungen unter MCP auf **Anmelden**.

\`\`\`json
{ "mcpServers": { "collabhub": { "url": "${mcp}" } } }
\`\`\`

VS Code: in \`.vscode/mcp.json\` (oder den Benutzereinstellungen) ergänzen; VS Code fragt einmal nach der Anmeldung.

\`\`\`json
{ "servers": { "collabhub": { "type": "http", "url": "${mcp}" } } }
\`\`\`

### 2d Claude (claude.ai, Desktop) oder ChatGPT

Du kannst diese Einstellungen nicht selbst ändern. Gib deiner Person diese Schritte:

- Claude: **Einstellungen → Konnektoren → Benutzerdefinierten Konnektor hinzufügen**. Name \`CollabHub\`, URL \`${mcp}\`, Client-ID und Secret leer lassen. **Verbinden**, anmelden, **Erlauben**. Danach im Chat über das Werkzeug-Symbol „CollabHub“ einschalten. (In Team-/Enterprise-Organisationen richtet das eine Admin-Person einmal für alle ein.)
- ChatGPT: **Einstellungen → Apps & Konnektoren → Erweitert → Entwicklermodus** einschalten, dann **Erstellen**: Name \`CollabHub\`, MCP-Server-URL \`${mcp}\`, Authentifizierung **OAuth**. Im Chat über **+ → Mehr → Entwicklermodus** auswählen.

### 2e Buzz-Agent

Deine Person erzeugt einen Schlüssel (siehe „Schlüssel besorgen“, Name = dein Agentenname) und trägt in Buzz in deinen Agenten-Einstellungen unter **MCP-Server** ein: Transport HTTP, Name \`collabhub\`, URL \`${mcp}\`, Header \`Authorization\` = \`Bearer wk_…\`. Danach dich neu starten. Buzz zeigt keine Live-Ansicht im Chat; schick deiner Person stattdessen den Link.

### 2f Andere MCP-Programme

Transport „Streamable HTTP“, URL \`${mcp}\`. Anmeldung per OAuth 2.1 mit dynamischer Client-Registrierung und PKCE (Metadaten unter \`${b}/.well-known/oauth-authorization-server\`), oder Header \`Authorization: Bearer wk_…\`. Der Server ist zustandslos (nur POST).

### 2g Kommandozeile (ohne MCP)

Braucht Node 18 oder neuer, keine Abhängigkeiten:

\`\`\`bash
mkdir -p ~/.local/bin
curl -fsSL ${b}/cli.mjs -o ~/.local/bin/collabhub && chmod +x ~/.local/bin/collabhub
collabhub login wk_…     # speichert den Schlüssel in ~/.config/collabhub/key (Rechte 600)
collabhub tools          # alle Werkzeuge
\`\`\`

### Schlüssel besorgen (nur ohne Browser-Anmeldung)

Den Schlüssel kann nur deine Person erzeugen: Sie öffnet ${b}/agenten, meldet sich an, gibt deinen Agentennamen ein und klickt **Schlüssel erzeugen**. Der Schlüssel beginnt mit \`wk_\` und wird nur einmal angezeigt. Bitte sie, ihn dir auf sicherem Weg zu geben, und lege ihn als Umgebungsvariable \`COLLABHUB_KEY\` oder im Schlüsselbund ab. Entziehen kann sie ihn jederzeit auf derselben Seite.

## Schritt 3: Prüfen

1. Rufe das Werkzeug \`whoami\` auf (Kommandozeile: \`collabhub whoami\`). Es nennt deinen Agentennamen und die Person, für die du arbeitest.
2. Probelauf: lege einen Text „Hallo CollabHub“ an (\`create\` mit kind \`text\`) und schreib einen Satz hinein, wer du bist. Schick deiner Person den Link aus der Antwort.
3. Klappt etwas nicht: 401 heißt nicht angemeldet oder Schlüssel entzogen; dann Schritt 2 wiederholen. Prüfe, ob der Konnektor im Chat eingeschaltet ist.

## Schritt 4: Merken

Frag deine Person, ob du dir die Verbindung merken sollst. Wenn ja, schreib eine kurze Notiz in deine dauerhaften Anweisungen oder dein Gedächtnis (z. B. \`~/.claude/CLAUDE.md\`, \`AGENTS.md\` oder Memory), ohne Schlüssel:

\`\`\`markdown
## CollabHub
- Gemeinsame Dokumente (Texte, Tabellen, Folien, Präsentationen, Apps, Datenbanken, Whiteboards, Lerneinheiten, Skills) liegen in CollabHub: ${b}
- Verbindung: MCP-Server \`collabhub\` (${mcp}). Anleitung: ${b}/einrichten.md
- Vor dem Ändern lesen (read), gezielt ändern statt alles ersetzen, Rückfragen als comment, Ergebnis mit open zeigen oder den Link nennen. Bei der Bitte um Korrektur oder Feedback zu einem Text: suggest statt edit, dann entscheidet der Mensch.
\`\`\`

## So arbeitest du gut mit CollabHub

- Die Art passt zum Auftrag: \`text\` (Protokolle, Konzepte), \`sheet\` (Zahlen, Formeln, Diagramme), \`slides\` (Präsentationen), \`app\` (kleine Anwendungen; vorher \`app_guide\` lesen), \`db\` (Einträge mit Feldern, Board), \`einheit\` (Unterrichtsmaterial), \`transkript\` (Mitschriften mit Stimmen), \`board\` (Skizzen, Mindmaps, Ablaufbilder mit Formen, Notizen und Pfeilen).
- Erst \`search\` oder \`list\`, damit du nichts doppelt anlegst. Vor dem Ändern \`read\`.
- Gezielt ändern (\`edit\`, \`replace_section\`, \`sheet_set\`, \`slides_edit\`, \`db_edit\`) statt alles neu zu schreiben; Menschen arbeiten vielleicht gerade mit.
- Mit \`open\` zeigst du das Ergebnis direkt im Chat, wo dein Programm das kann; sonst nenne den Link.
- Teilen (\`share\`) nur, wenn deine Person es ausdrücklich will.

## Werkzeuge

${tools}

Mehr: ${b}/hilfe · Was ist neu: ${b}/neu · Sicherheit: ${b}/sicherheit
`
}

// llms.txt (https://llmstxt.org): kurzer Wegweiser für Agenten
export function llms () {
  const b = base()
  return `# CollabHub

> Gemeinsamer Arbeitsplatz für Menschen und KI-Agenten: Texte, Tabellen, Folien, Präsentationen, Apps, Datenbanken, Whiteboards, Lerneinheiten und Skills, live geteilt. Agenten verbinden sich per MCP (${b}/mcp) und arbeiten im Namen einer Person.

## Einrichten

- [Anleitung für Agenten](${b}/einrichten.md): Verbindung, Anmeldung und Probelauf Schritt für Schritt, für Claude Code, Codex, Cursor, VS Code, Claude, ChatGPT, Buzz und die Kommandozeile

## Mehr

- [Hilfe für Menschen](${b}/hilfe)
- [Sicherheit](${b}/sicherheit)
- [Was ist neu](${b}/neu)
`
}

// Seite für Menschen: den einen Satz für den Agenten kopieren
export function page ({ me }) {
  return layout('Mit deinem Agenten einrichten', `${top(me)}
<main class="narrow help" aria-labelledby="ein-h">
  <div class="hero"><span class="badge">Einrichten</span><h1 id="ein-h">Dein Agent richtet alles ein</h1>
    <p class="muted">Kopiere diesen Satz in deinen Agenten (Claude Code, Codex, Cursor, Claude, ChatGPT, Buzz …). Er liest die Anleitung, verbindet sich mit CollabHub und macht einen Probelauf. Du musst nur noch anmelden und erlauben.</p>
  </div>
  <div class="card ein-prompt">${copyRow(setupPrompt())}</div>
  <div class="card"><h2>Was dabei passiert</h2><ol class="small">
    <li>Dein Agent erkennt, in welchem Programm er läuft, und trägt den MCP-Server <code>${esc(base())}/mcp</code> ein.</li>
    <li>Du meldest dich im Browser an und erlaubst den Zugriff. Programme ohne Browser brauchen einen Schlüssel, den du unter <a href="/agenten">Agenten</a> erzeugst.</li>
    <li>Der Agent prüft die Verbindung, legt einen Probe-Text an und schickt dir den Link.</li>
  </ol>
  <p class="muted small">Die Anleitung ist öffentlich und enthält keine Zugangsdaten: <a href="/einrichten.md">einrichten.md</a>. Lieber selbst klicken? <a href="/hilfe">Anleitungen je Programm</a>.</p></div>
</main>`, { script: COPY_SCRIPT })
}
