// Einstieg mit Assistent (/los): Agent wählen, passende Anleitung, Live-Test, Rundgang durch die Arten.
// Beim ersten Besuch der Startseite leitet der Server hierher, bis die Person fertig ist oder überspringt.
import { save, now } from './store.js'
import * as audit from './audit.js'
import { NONCE } from './csp.js'
import { KINDS } from './docs.js'
import { kindArt } from '../shared/art.js'
import { layout, top, esc, guides, guideSection, copyRow, COPY_SCRIPT } from './pages.js'

// Programme und die Anleitungen, die dazu passen (Schlüssel aus pages.guides())
export const AGENTS = [
  ['claude', 'Claude', 'claude.ai oder Claude Desktop', ['claude']],
  ['claude-code', 'Claude Code', 'im Terminal oder in der IDE', ['code']],
  ['chatgpt', 'ChatGPT', 'mit eigenem Konnektor', ['chatgpt']],
  ['codex', 'Codex', 'Kommandozeile von OpenAI', ['codex']],
  ['cursor', 'Cursor / VS Code', 'Agent im Editor', ['cursor']],
  ['andere', 'Sonstige (MCP)', 'Nod, Buzz, Skripte, eigene Agenten', ['andere', 'nod', 'buzz', 'cli']]
]
const agentOf = id => AGENTS.find(a => a[0] === id) || null

export const TEST_PROMPT = 'Leg in CollabHub einen Text „Hallo CollabHub“ an und schreib einen Satz hinein, wer du bist.'

// Wofür jede Art gut ist und wie man den Agenten dorthin lenkt
export const TOUR = [
  ['text', 'Protokolle, Konzepte, Briefe: alles, was man liest. Mit Kommentaren und Versionen.', 'Schreib in CollabHub einen Text mit dem Protokoll unserer Sitzung von heute.'],
  ['sheet', 'Zahlen, Listen und Rechnungen mit Formeln, Diagrammen und Pivot-Tabellen. Import und Export als Excel.', 'Leg in CollabHub eine Tabelle mit unserem Budget an, mit Summenzeile und Balkendiagramm.'],
  ['slides', 'Präsentationen mit Sprechernotizen, als PowerPoint exportierbar.', 'Mach daraus Folien in CollabHub: fünf Folien mit Sprechernotizen.'],
  ['app', 'Kleine Anwendungen wie Quiz, Umfrage oder Rechner, die alle gemeinsam benutzen.', 'Bau in CollabHub eine App: ein Quiz mit zehn Fragen, das die Punkte speichert.'],
  ['db', 'Einträge mit festen Feldern, als Tabelle, Board oder eigene Seite je Eintrag.', 'Leg in CollabHub eine Datenbank für unsere Aufgaben an, mit Status und Board-Ansicht.'],
  ['einheit', 'Unterrichtsmaterial im offenen Lehrwerk-Format, mit Aufgaben zum Prüfen und Druckfassung.', 'Erstelle in CollabHub eine Lerneinheit zu Brüchen für Klasse 6, mit Einstieg, Merksatz und Übungen.'],
  ['board', 'Whiteboard zum gemeinsamen Skizzieren: Formen, Haftnotizen, Pfeile, Freihand und Bilder.', 'Zeichne in CollabHub ein Whiteboard mit einer Mindmap zu unseren Projektideen.']
]

export const needsOnboarding = p => !!p && p.kind === 'human' && !p.onboarded
export function finish (p, skipped = false) { p.onboarded = now(); if (skipped) p.onboardingSkipped = true; save() }

// Live-Test: hat ein Agent dieser Person seit `since` etwas geändert?
export function agentSince (p, since) {
  const hit = audit.recent({ forPerson: p.id, limit: 200 }).find(e => e.kind === 'agent' && e.for === p.id && e.at >= since && e.ok)
  return hit ? { agent: hit.actorName, tool: hit.tool, doc: hit.doc || null, at: hit.at } : null
}

const STEPS = ['Agent wählen', 'Verbinden', 'Testen', 'Arten kennenlernen']
const progress = n => `<ol class="los-steps" aria-label="Fortschritt">${STEPS.map((t, i) => `<li${i + 1 === n ? ' aria-current="step" class="on"' : i + 1 < n ? ' class="done"' : ''}><span class="nr">${i + 1}</span> <span>${t}</span></li>`).join('')}</ol>`
const skip = `<form method="post" action="/los/fertig" class="los-skip"><input type="hidden" name="skip" value="1"><button class="btn ghost small">Überspringen</button></form>`
const nav = (back, next, label = 'Weiter') => `<div class="row los-nav">${back ? `<a class="btn ghost" href="${back}">Zurück</a>` : ''}<span class="spacer"></span>${next}</div>`
const q = (agent, schritt) => `/los?${new URLSearchParams({ agent, schritt: String(schritt) })}`

export function page ({ me, agent: aid = '', schritt = 1 }) {
  const a = agentOf(aid)
  const n = a ? Math.min(Math.max(Number(schritt) || 2, 2), 4) : 1
  let body
  if (n === 1) {
    body = `<h1 id="los-h">Welchen Agenten nutzt du?</h1>
    <p class="muted">Dann zeigen wir dir genau die Anleitung, die du brauchst. Du kannst später jederzeit weitere verbinden.</p>
    <p class="small">Noch einfacher: <a href="/einrichten">Lass deinen Agenten alles selbst einrichten</a>, mit einem Satz zum Kopieren.</p>
    <ul class="los-agents">${AGENTS.map(([id, name, sub]) => `<li><a class="los-agent" href="${q(id, 2)}"><b>${esc(name)}</b><span class="muted small">${esc(sub)}</span></a></li>`).join('')}</ul>`
  } else if (n === 2) {
    const g = guides()
    body = `<h1 id="los-h">${esc(a[1])} verbinden</h1>
    <p class="muted">Folge den Schritten. Danach probieren wir gemeinsam aus, ob dein Agent CollabHub erreicht.</p>
    ${a[3].map(k => guideSection(`anleitung-${k}`, g[k], 'h2')).join('')}
    ${nav('/los', `<a class="btn primary" href="${q(a[0], 3)}">Verbunden, jetzt testen</a>`)}`
  } else if (n === 3) {
    const since = now() - 15 * 60 * 1000
    body = `<h1 id="los-h">Probelauf</h1>
    <p>Schick deinem Agenten diesen Auftrag:</p><div class="los-prompt">${copyRow(TEST_PROMPT)}</div>
    <div class="notice los-wait" id="los-status" role="status" aria-live="polite" data-since="${since}"><span class="spin" aria-hidden="true"></span> Warte auf deinen Agenten …</div>
    <p class="muted small">Klappt es nicht? Prüfe, ob der Konnektor im Chat eingeschaltet ist, und ob du den Zugriff in dem Fenster erlaubt hast. Unter <a href="/agenten">Agenten</a> siehst du alle Zugriffe in deinem Namen.</p>
    ${nav(q(a[0], 2), `<a class="btn primary" id="los-next" href="${q(a[0], 4)}">Weiter</a>`)}`
  } else {
    body = `<h1 id="los-h">Sechs Arten von Artefakten</h1>
    <p class="muted">Dein Agent wählt die Art nach deinem Auftrag. Am sichersten klappt es, wenn du <b>CollabHub</b> und die <b>Art</b> nennst. Mit „und öffne es“ zeigen Claude und andere MCP-Apps das Ergebnis gleich im Chat.</p>
    <div class="los-tour">${TOUR.map(([k, what, prompt]) => `<div class="card los-kind" data-kind="${k}"><div class="row">${kindArt(k, 40)}<h2>${esc(KINDS[k].label)}</h2></div><p class="small">${esc(what)}</p><div class="los-prompt">${copyRow(prompt)}</div></div>`).join('')}</div>
    <form method="post" action="/los/fertig">${nav(q(a[0], 3), '<button class="btn primary">Fertig, los geht’s</button>')}</form>`
  }
  const script = n === 3 ? `<script nonce="${NONCE}">(()=>{const st=document.getElementById('los-status');const since=st.dataset.since;let stop=false;const tick=async()=>{if(stop)return;try{const r=await fetch('/api/los/test?seit='+since,{cache:'no-store'});const j=await r.json();if(j.ok){stop=true;st.classList.remove('los-wait');st.classList.add('ok');st.innerHTML='';const b=document.createElement('b');b.textContent='Geschafft! '+j.agent+' hat in CollabHub gearbeitet.';st.append(b);if(j.doc){st.append(' ');const l=document.createElement('a');l.href='/d/'+encodeURIComponent(j.doc);l.textContent=j.title?'„'+j.title+'“ öffnen':'Ergebnis öffnen';st.append(l)}document.getElementById('los-next').focus();return}}catch{}setTimeout(tick,2500)};tick()})()</script>` : ''
  return layout('Einstieg', `${top(me)}<main class="narrow los" aria-labelledby="los-h">${progress(n)}${skip}<div class="card los-card">${body}</div></main>`, { script: COPY_SCRIPT + script })
}
