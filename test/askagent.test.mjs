// „Agent fragen“: Text zum Kopieren für Agenten (shared/askagent.js)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agentPrompt } from '../shared/askagent.js'

const base = { base: 'https://hub.example/', docId: 'abc123', kind: 'sheet', title: 'Noten 7b' }

test('enthält Auftrag, Titel, Art, Link und Werkzeug-Hinweis', () => {
  const t = agentPrompt({ ...base, task: '  Summiere Spalte B  ' })
  assert.ok(t.startsWith('Summiere Spalte B\n'))
  assert.match(t, /„Noten 7b“ \(Tabelle\)/)
  assert.match(t, /^https:\/\/hub\.example\/d\/abc123$/m)
  assert.match(t, /read \(id abc123\)/)
  assert.match(t, /https:\/\/hub\.example\/einrichten\.md/)
  assert.doesNotMatch(t, /Kommentar/)
})

test('ohne Auftrag nur der Bezug (Auftrag schreibt die Person beim Agenten), unbekannte Art wird Text', () => {
  const t = agentPrompt({ ...base, kind: 'quatsch', title: '' })
  assert.ok(t.startsWith('Artefakt in KI-CollabHub: „Ohne Titel“ (Text)\nhttps://hub.example/d/abc123\n'))
  assert.doesNotMatch(t, /^\s/)
})

test('Bezug wird einzeilig und gekürzt', () => {
  const t = agentPrompt({ ...base, quote: 'a\n\nb   c' })
  assert.match(t, /Es geht um diese Stelle: „a b c“/)
  const long = agentPrompt({ ...base, quote: 'x'.repeat(1000) })
  assert.match(long, /„x{399}…“/)
})

test('aus einem Kommentar: Erwähnung bleibt vorn, Bitte um Antwort als Kommentar', () => {
  const t = agentPrompt({ ...base, task: '@Crafti prüf die Formeln', comment: true })
  assert.ok(t.startsWith('@Crafti prüf die Formeln'))
  assert.match(t, /Werkzeug comment/)
})
