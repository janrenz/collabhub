// Text: Fußnoten, Aufgaben, Listen und Tabellen im Editor, Word-Export
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { mdToHtml } from '../shared/markdown.js'
import { istFormatiert } from '../shared/htmldoc.js'
import { taskMarks, indentList, endList, tableAt, tableTab } from '../web/kinds/mdlisten.js'
import { startServer, session, mcpClient } from './helpers.mjs'

const tu = (text, r) => text.slice(0, r.from) + r.insert + text.slice(r.to)
const bei = (text, fn, ...a) => { const i = text.indexOf('|'); const t = text.slice(0, i) + text.slice(i + 1); const r = fn(t, i, i, ...a); if (!r) return r; const n = tu(t, r); return n.slice(0, r.head) + '|' + n.slice(r.head) }

test('Fußnoten: Nummern in Lesereihenfolge, mehrfach genutzt, ohne Erklärung bleibt der Text', () => {
  const h = mdToHtml('A[^b] und B[^a], noch einmal[^b], leer[^x].\n\n[^a]: Erste **Erklärung**\n[^b]: Zweite\n  weiter <b>\n\nDanach')
  assert.match(h, /A<sup class="fn-ref"><a href="#fn-1" id="fnref-1"/)
  assert.match(h, /B<sup class="fn-ref"><a href="#fn-2" id="fnref-2"/)
  assert.match(h, /id="fnref-1-2"/)
  assert.match(h, /leer\[\^x\]/)
  assert.match(h, /<li id="fn-1"><p>Zweite\nweiter/); assert.match(h, /<li id="fn-2"><p>Erste <strong>Erklärung<\/strong>/)
  assert.match(h, /<p>Danach<\/p>[\s\S]*<section class="fussnoten"/)
  assert.ok(!h.includes('[^a]:'))
  // Direkt unter einem Absatz, im Code nicht, sich selbst nennend ohne Endlosschleife
  assert.match(mdToHtml('Text[^1]\n[^1]: Fuß'), /<li id="fn-1">/)
  assert.match(mdToHtml('`a[^1]`\n\n[^1]: Fuß'), /<code>a\[\^1\]<\/code>/)
  assert.match(mdToHtml('x[^1]\n\n[^1]: siehe[^1]'), /id="fnref-1-2"/)
  assert.equal(mdToHtml('ohne').includes('fussnoten'), false)
  assert.ok(!mdToHtml('x[^<img src=y>]').includes('<sup'))
})

test('Aufgaben: Stellen im Text passen zur Vorschau, Code zählt nicht', () => {
  const t = '- [ ] eins\n  - [x] zwei\n\n```\n- [ ] Code\n```\n\n1. [X] drei\n\n> - [ ] vier\n\n- [] keine\n'
  const m = taskMarks(t)
  assert.deepEqual(m.map(i => t[i]), [' ', 'x', 'X', ' '])
  assert.equal((mdToHtml(t).match(/class="md-task"/g) || []).length, 4)
})

test('Listen: Tab rückt ein und aus, Unterpunkte wandern mit, Nummern stimmen', () => {
  assert.equal(bei('- a\n- b|', indentList, 1), '- a\n  - b|')
  assert.equal(bei('- a\n  - x\n- b|\n  - c\n- d', indentList, 1), '- a\n  - x\n  - b|\n    - c\n- d')
  assert.equal(bei('1. a\n2. b|', indentList, 1), '1. a\n   1. b|')
  assert.equal(bei('1. a\n   1. x\n2. b|', indentList, 1), '1. a\n   1. x\n   2. b|')
  assert.equal(bei('1. a\n   1. b|', indentList, -1), '1. a\n2. b|')
  assert.equal(bei('- a|', indentList, 1), '- a|', 'erster Punkt bleibt')
  assert.equal(bei('Text|', indentList, 1), null, 'außerhalb von Listen nicht zuständig')
  const t = '- a\n- b\n- c'
  assert.equal(tu(t, indentList(t, 4, t.length, 1)), '- a\n  - b\n  - c')
})

test('Listen: Enter auf leerem Punkt beendet die Liste mit Leerzeile', () => {
  assert.equal(bei('- zwei\n- |', endList), '- zwei\n\n|')
  assert.equal(bei('- [x] zwei\n- [ ] |', endList), '- [x] zwei\n\n|')
  assert.equal(bei('- a\n  - b\n  - |', endList), '- a\n  - b\n- |')
  assert.equal(bei('> a\n> |', endList), '> a\n\n|')
  assert.equal(bei('- zwei|', endList), null)
})

test('Tabelle: Tab geht durch die Zellen und legt am Ende eine Zeile an', () => {
  const t = '| A | B |\n| --- | --- |\n| 1 | a \\| b |'
  assert.equal(tableAt(t, 3).rows.length, 2)
  let r = tableTab(t, 2, 2, 1); assert.equal(t.slice(r.anchor, r.head), 'B')
  r = tableTab(t, r.anchor, r.head, 1); assert.equal(t.slice(r.anchor, r.head), '1')
  r = tableTab(t, r.anchor, r.head, 1); assert.equal(t.slice(r.anchor, r.head), 'a \\| b')
  assert.equal(tu(t, tableTab(t, r.anchor, r.head, 1)), t + '\n|  |  |')
  r = tableTab(t, r.anchor, r.head, -1); assert.equal(t.slice(r.anchor, r.head), '1')
  assert.equal(tableAt('a | b\nkein', 1), null)
})

test('Einfügen: nur wirklich formatierter Text wird umgewandelt', () => {
  assert.ok(istFormatiert('<h2>T</h2>')); assert.ok(istFormatiert('<p>a <b>b</b></p>')); assert.ok(istFormatiert('<p class=MsoTitle>x</p>'))
  assert.ok(!istFormatiert('<div style="color:#fff"><span style="color:#f00">**x**</span></div>'))
  assert.ok(!istFormatiert('<b style="font-weight:normal;" id="docs-internal-guid-1"><p>x</p></b>'))
})

let srv, s
before(async () => { srv = await startServer(); s = await session(srv) })
after(() => srv?.stop())

test('Word-Export: Überschriften, Listen, Tabelle, Fußnote, Kästchen, Bilder; fremde Bilder als Link', async () => {
  const call = mcpClient(srv, await s.agentKey())
  const id = await s.create('text', 'Bericht')
  const png = await s.req(`/d/${id}/media`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
  const webpFile = fs.readdirSync('web/neu').find(f => f.endsWith('.webp'))
  const webp = await s.req(`/d/${id}/media`, { method: 'POST', headers: { 'content-type': 'image/webp' }, body: fs.readFileSync('web/neu/' + webpFile) })
  const md = `# Titel & mehr\n\nFett **ja** mit &amp; und Note[^1], nochmal[^1].\n\n- a\n  - b\n\n3. drei\n4. vier\n\n- [x] fertig\n- [ ] offen\n\n| K | L |\n| --- | ---: |\n| 1 | 2 |\n\n> Zitat\n\n\`\`\`\ncode <x>\n\`\`\`\n\n![P](${(await png.json()).url})\n\n![W](${(await webp.json()).url})\n\n![Fremd](https://example.org/x.png)\n\n[Link](https://example.org)\n\n[^1]: Die *Erklärung*\n\u0001`
  assert.ok(!(await call('write', { id, content: md })).isError)
  const r = await s.req(`/d/${id}/export.docx`)
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /wordprocessingml/); assert.match(r.headers.get('content-disposition'), /Bericht\.docx/)
  const zip = unzipSync(new Uint8Array(await r.arrayBuffer()))
  const doc = strFromU8(zip['word/document.xml'])
  assert.match(doc, /Heading1/); assert.match(doc, /Titel &amp; mehr/); assert.match(doc, /<w:tbl>/); assert.match(doc, /<w:footnoteReference w:id="1"/)
  assert.match(doc, /w14:checkbox/); assert.match(doc, /\[Bild: Fremd\]/); assert.match(doc, /code &lt;x&gt;/)
  assert.equal((doc.match(/<w:footnoteReference /g) || []).length, 1)
  assert.match(strFromU8(zip['word/footnotes.xml']), /Erklärung/)
  assert.match(strFromU8(zip['word/numbering.xml']), /w:start w:val="3"/)
  const bilder = Object.keys(zip).filter(f => /^word\/media\/.+/.test(f))
  assert.equal(bilder.length, 2); for (const b of bilder) assert.equal(zip[b][0], 0x89, 'PNG (WebP umgewandelt)')
})

test('Druckansicht: nur mit Zugriff und nur für Texte', async () => {
  const id = await s.create('text', 'Drucken'); const sheet = await s.create('sheet', 'T')
  const html = await (await s.req(`/d/${id}/druck`)).text()
  assert.match(html, /druck-seite/); assert.match(html, /"druck":true/)
  assert.equal((await s.req(`/d/${sheet}/druck`)).status, 404)
  assert.ok([302, 303].includes((await fetch(`${srv.base}/d/${id}/druck`, { redirect: 'manual' })).status))
  assert.match(await (await s.req(`/d/${id}`)).text(), /"druck"/)
})
