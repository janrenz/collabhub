// Folien: Gliederung → Foliensatz und Kommentare, die an der Folie (ID) hängen
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { outlineToSlides } from '../shared/outline.js'
import { startServer, session, mcpClient, loginLink } from './helpers.mjs'

const lay = md => outlineToSlides(md).map(s => s.layout)

test('Gliederung: Titel, Kapitel und passende Layouts', () => {
  const s = outlineToSlides(`# Vortrag
Untertitel

## Warum?
- eins
- zwei
Notiz: an die Umfrage denken

## 87 %
der Schulen

## Plan
- 2025: Idee
- 2026: Pilot

## Vorteile
- **Schnell** gemacht
- **Sicher** gespeichert

## Umfrage
- Ja: 40
- Nein: 12

## Pro und Contra
- billig
---
- aufwendig

## Stimme
> Gut so.

## Tabelle
| A | B |
| --- | --- |
| 1 | 2 |

## Foto
![Schule](https://example.org/a.jpg)
Unser Gebäude`)
  assert.deepEqual(s.map(x => x.layout), ['title', 'text', 'number', 'timeline', 'cards', 'chart', 'two', 'quote', 'table', 'image'])
  assert.equal(s[0].body, 'Untertitel')
  assert.equal(s[1].notes, 'an die Umfrage denken')
  assert.equal(s[1].body, '- eins\n- zwei')
  assert.equal(s[5].body, 'Ja: 40\nNein: 12')
  assert.equal(s[6].body2, '- aufwendig')
  assert.equal(s[8].body.split('\n').length, 3)
  assert.equal(s[9].image, 'https://example.org/a.jpg')
  assert.equal(s[9].body, 'Unser Gebäude')
})

test('Gliederung: Kapitel, reine Stichpunkte, lange Listen, Leeres', () => {
  assert.deepEqual(lay('# Teil 1\n## A\n- x\n# Teil 2\n## B\n- y'), ['section', 'text', 'section', 'text'])
  assert.deepEqual(lay('## A\n- x\n## B\n- y'), ['text', 'text'])
  const b = outlineToSlides('Mein Vortrag\n- Einstieg\n  - Frage\n  - Bild\n- Schluss')
  assert.deepEqual(b.map(x => [x.layout, x.title, x.body]), [['title', 'Mein Vortrag', ''], ['text', 'Einstieg', '- Frage\n- Bild'], ['text', 'Schluss', '']])
  const long = outlineToSlides('## Viele\n' + Array.from({ length: 10 }, (_, i) => `- Punkt ${i + 1}`).join('\n'))
  assert.deepEqual(long.map(x => x.title), ['Viele', 'Viele (Forts.)'])
  assert.equal(long[1].body.split('\n').length, 3)
  assert.deepEqual(outlineToSlides(''), [])
  assert.deepEqual(outlineToSlides('   \n\n'), [])
  // Nur https-Bilder; Code-Blöcke sind keine Überschriften
  assert.equal(outlineToSlides('## Bild\n![x](http://example.org/a.jpg)')[0].layout, 'text')
  assert.deepEqual(lay('## Code\n```\n# kein Titel\n```'), ['text'])
  assert.ok(outlineToSlides(Array.from({ length: 200 }, (_, i) => `## F${i}\n- x`).join('\n')).length <= 80)
})

let srv
before(async () => { srv = await startServer() })
after(async () => { await srv?.stop() })

test('MCP: Foliensatz aus Gliederung, Kommentar an Folie per ID oder Nummer', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Folienmensch'))
  const call = mcpClient(srv, await s.agentKey())
  const r = await call('create', { kind: 'slides', title: 'Aus Stichpunkten', gliederung: '# Start\nHallo\n\n## Zahlen\n- A: 1\n- B: 2\n\n## Ende\n- Danke' })
  assert.equal(r.isError, false, r.text)
  const id = r.json.id
  const read = await call('read', { id })
  const slides = JSON.parse(read.text).folien ?? JSON.parse(read.text).slides ?? JSON.parse(read.text).inhalt
  assert.ok(Array.isArray(slides), read.text.slice(0, 300))
  assert.deepEqual(slides.map(x => x.layout), ['title', 'chart', 'text'])
  const second = slides[1].id
  assert.equal((await call('comment', { id, text: 'Quelle?', slide: second })).isError, false)
  assert.equal((await call('comment', { id, text: 'Schön', slide: '3' })).isError, false)
  assert.equal((await call('comment', { id, text: 'Titel', quote: 'Start' })).isError, false)
  const bad = await call('comment', { id, text: 'x', slide: 'gibtsnicht' })
  assert.equal(bad.isError, true)
  assert.match(bad.text, /Folie nicht gefunden/)
  const offen = JSON.parse((await call('read', { id })).text).offene_kommentare
  const by = Object.fromEntries(offen.map(c => [c.text, c]))
  assert.equal(by['Quelle?'].anchor, `slide:${second}`)
  assert.equal(by['Quelle?'].quote, 'Zahlen')
  assert.equal(by.Schön.anchor, `slide:${slides[2].id}`)
  assert.equal(by.Titel.anchor, `slide:${slides[0].id}`)
})
