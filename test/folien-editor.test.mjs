// Folien-Editor wie PowerPoint: freie Elemente, Textformat je Feld, WYSIWYG → Markdown, Export
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { normalizeEl, normalizeEls, normalizeFmt, fmtStyle, elHtml, newEl, snap, elBox, MAX_ELS } from '../shared/slideels.js'
import { htmlToMd, inlineMd } from '../shared/htmlmd.js'
import { normalizeTheme } from '../shared/theme.js'
import { heute } from '../shared/datum.js'
import { startServer, session, mcpClient, loginLink } from './helpers.mjs'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const md = s => `<p>${esc(s)}</p>`

test('Elemente: unbekannte Arten fallen weg, Werte werden begrenzt', () => {
  assert.equal(normalizeEl({ type: 'script' }), null)
  assert.equal(normalizeEl(null), null)
  const e = normalizeEl({ type: 'rect', x: 1e9, y: -1e9, w: 0, h: 'x', fill: 'red;background:url(x)', stroke: '#ABCDEF', sw: 99 })
  assert.equal(e.x, 2400); assert.equal(e.y, -675); assert.equal(e.w, 8); assert.equal(e.h, 120)
  assert.equal(e.fill, '', 'keine CSS-Einschleusung über Farben')
  assert.equal(e.stroke, '#abcdef'); assert.equal(e.sw, 40)
  const img = normalizeEl({ type: 'image', src: 'javascript:alert(1)' })
  assert.equal(img.src, '')
  assert.equal(normalizeEl({ type: 'image', src: 'https://example.org/a.png' }).src, 'https://example.org/a.png')
  assert.equal(normalizeEl({ type: 'image', src: 'https://e.org/a.png" onerror="x' }).src, '')
  // Linien dürfen negative Ausdehnung haben
  const l = normalizeEl({ type: 'arrow', x: 100, y: 100, w: -50, h: -20 })
  assert.equal(l.w, -50); assert.equal(l.h, -20)
  assert.equal(normalizeEls(Array.from({ length: 80 }, () => ({ type: 'text' }))).length, MAX_ELS)
  assert.equal(normalizeEl({ type: 'text', id: '"><x' }).id.includes('"'), false)
})

test('Elemente: HTML ist escaped und nutzt Folien-Einheiten', () => {
  const h = elHtml({ type: 'text', id: 'a1', x: 600, y: 0, w: 300, h: 60, text: '<img src=x onerror=1>', color: '#ff0000', align: 'center' }, { md, esc })
  assert.match(h, /left:50cqw/)
  assert.match(h, /width:25cqw/)
  assert.match(h, /text-align:center/)
  assert.match(h, /color:#ff0000/)
  assert.ok(!h.includes('<img src=x'), 'Text kommt nur über md (im Browser mit DOMPurify)')
  const a = elHtml({ type: 'arrow', id: 'p', x: 0, y: 0, w: 100, h: 0, stroke: '#00ff00' }, { md, esc })
  assert.match(a, /<line /); assert.match(a, /<polygon /); assert.match(a, /stroke="#00ff00"/)
  assert.ok(!elHtml({ type: 'line', id: 'l', w: 100 }, { md, esc }).includes('<polygon'))
  const img = elHtml({ type: 'image', id: 'i', src: 'https://e.org/x.png', alt: 'Ein "Bild"' }, { md, esc })
  assert.match(img, /alt="Ein &quot;Bild&quot;"/)
  assert.equal(elHtml({ type: 'nope' }, { md, esc }), '')
})

test('Elemente: neue liegen mittig, Einrasten an Mitte und Kanten', () => {
  const t = newEl('text')
  assert.equal(t.x + t.w / 2, 600)
  const r = newEl('rect', 1)
  assert.equal(r.x, (1200 - 300) / 2 + 24)
  const s = snap({ x: 495, y: 5, w: 200, h: 100 }, [], 8)
  assert.equal(s.dx, 5); assert.equal(s.gx, 600) // Mitte der Box an Folienmitte
  assert.equal(s.dy, -5); assert.equal(s.gy, 0)
  const o = snap({ x: 103, y: 300, w: 50, h: 50 }, [{ x: 100, y: 0, w: 200, h: 10 }], 8)
  assert.equal(o.dx, -3); assert.equal(o.gx, 100)
  assert.deepEqual(elBox({ type: 'line', x: 100, y: 100, w: -40, h: 20 }), { x: 60, y: 100, w: 40, h: 20 })
})

test('Textformat je Feld: Größe, Farbe, Ausrichtung', () => {
  assert.deepEqual(normalizeFmt({ title: { size: 1.5, color: '#112233', align: 'center' }, body: { size: 1 }, evil: { color: '#000000' } }), { title: { size: 1.5, color: '#112233', align: 'center' } })
  assert.deepEqual(normalizeFmt({ body: { color: 'red', align: 'justify', size: 99 } }), { body: { size: 3 } })
  assert.equal(fmtStyle({ title: { size: 1.2, align: 'right' } }, 'title'), '--fs:1.2;text-align:right')
  assert.equal(fmtStyle({}, 'body'), '')
  assert.equal(normalizeTheme({ transition: 'fade' }).transition, 'fade')
  assert.equal(normalizeTheme({ transition: 'explode' }).transition, 'none')
})

// Kleines DOM-Modell für den HTML→Markdown-Test (Node hat kein DOM)
const T = text => ({ nodeType: 3, nodeName: '#text', textContent: text, childNodes: [] })
const E = (name, kids = [], attrs = {}) => ({ nodeType: 1, nodeName: name, childNodes: kids.map(k => typeof k === 'string' ? T(k) : k), getAttribute: a => attrs[a] ?? null, get textContent () { return this.childNodes.map(c => c.textContent).join('') } })

test('WYSIWYG: HTML aus dem Editor wird sauberes Markdown', () => {
  const root = E('DIV', [
    E('P', ['Hallo ', E('B', ['fett']), ' und ', E('I', ['kursiv ']), E('U', ['unten']), ' ', E('S', ['weg'])]),
    E('UL', [E('LI', ['eins']), E('LI', ['zwei', E('UL', [E('LI', ['tief'])])])]),
    E('OL', [E('LI', ['a']), E('LI', [E('A', ['Link'], { href: 'https://example.org/x y' })])]),
    E('P', ['Zeile', E('BR'), 'umbrochen']),
    E('DIV', ['- kein Stichpunkt, *kein* Stern'])
  ])
  assert.equal(htmlToMd(root), [
    'Hallo **fett** und *kursiv* <u>unten</u> ~~weg~~',
    '',
    '- eins',
    '- zwei',
    '  - tief',
    '',
    '1. a',
    '2. [Link](https://example.org/x%20y)',
    '',
    'Zeile\\',
    'umbrochen',
    '',
    '\\- kein Stichpunkt, \\*kein\\* Stern'
  ].join('\n'))
  // Stile aus eingefügtem HTML (span mit font-weight) und unsichere Links
  assert.equal(inlineMd(E('P', [E('SPAN', ['x'], { style: 'font-weight: 700' }), E('A', ['böse'], { href: 'javascript:alert(1)' })])), '**x**böse')
  assert.equal(htmlToMd(E('DIV', [E('P', [E('BR')])])), '')
  assert.equal(htmlToMd(E('DIV', [E('BLOCKQUOTE', [E('P', ['Zitat'])])])), '> Zitat')
})

let srv
before(async () => { srv = await startServer() })
after(async () => { await srv?.stop() })

test('MCP und PowerPoint: Elemente, Ausblenden und Format kommen in den Export', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Elementmensch'))
  const call = mcpClient(srv, await s.agentKey())
  const r = await call('create', { kind: 'slides', title: 'Elemente' })
  assert.equal(r.isError, false, r.text)
  const id = r.json.id
  const e = await call('slides_edit', { id, ops: [
    { op: 'add', slide: { layout: 'text', title: 'Groß', body: '- Punkt', fmt: { title: { size: 2, color: '#123456' } }, els: [
      { type: 'text', x: 100, y: 500, w: 400, h: 80, text: 'Freier **Text**', size: 30, color: '#aa0000' },
      { type: 'ellipse', x: 800, y: 300, w: 200, h: 200, fill: '#00aa00' },
      { type: 'arrow', x: 100, y: 100, w: 300, h: 0, stroke: '#0000ff', sw: 4 },
      { type: 'line', x: 100, y: 200, w: 300, h: 50 }
    ] } },
    { op: 'add', slide: { layout: 'blank', hidden: true, els: [{ type: 'rect', x: 0, y: 0, w: 100, h: 100, fill: 'none', stroke: '#333333' }] } }
  ] })
  assert.equal(e.isError, false, e.text)
  const folien = JSON.parse((await call('read', { id })).text).folien.slice(-2) // neue Sätze beginnen mit einer Titelfolie
  assert.equal(folien[0].els.length, 4)
  assert.equal(folien[0].els[0].type, 'text')
  assert.deepEqual(folien[0].fmt, { title: { size: 2, color: '#123456' } })
  assert.equal(folien[1].hidden, true)
  assert.equal(folien[1].layout, 'blank')
  // Unsichere Farbe lehnt das Schema ab
  const bad = await call('slides_edit', { id, ops: [{ op: 'update', id: folien[0].id, slide: { els: [{ type: 'text', color: 'red;x:y' }] } }] })
  assert.equal(bad.isError, true)

  const res = await s.req(`/d/${id}/export.pptx`)
  assert.equal(res.status, 200)
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
  const x1 = strFromU8(files['ppt/slides/slide2.xml'])
  assert.match(x1, /Freier Text/)
  assert.match(x1, /AA0000/i, 'Textfarbe des Textfelds')
  assert.match(x1, /prstGeom prst="ellipse"/)
  assert.match(x1, /00AA00/i)
  assert.match(x1, /0000FF/i, 'Pfeilfarbe')
  assert.match(x1, /prst="triangle"/, 'Pfeilspitze')
  assert.match(x1, /123456/i, 'Titelfarbe aus fmt')
  assert.match(x1, /sz="6400"/, "Titel doppelt so groß (40 px → 80 px = 64 pt)")
  const x2 = strFromU8(files['ppt/slides/slide3.xml'])
  assert.match(x2, /333333/)
})

test('FWU-Master: PowerPoint im Raster der Vorlage (Punktlinien, Kapitelnummer, Fußzeile, Abschluss)', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Mastermensch'))
  const call = mcpClient(srv, await s.agentKey())
  const id = (await call('create', { kind: 'slides', title: 'FWU-Master' })).json.id
  const th = await call('slides_theme', { id, preset: 'fwu', footer: 'Stg AIS, 20.2', date: '20.02.2026' })
  assert.equal(th.isError, false, th.text)
  assert.equal(th.json.design.master, 'fwu')
  const e = await call('slides_edit', { id, ops: [
    { op: 'add', slide: { layout: 'section', title: 'Programm Status', body: 'Aktueller Stand' } },
    { op: 'add', slide: { layout: 'text', title: 'AIS Programm Status', body: '- Sprint 3' } },
    { op: 'add', slide: { layout: 'end', title: 'Vielen Dank', body: 'Fragen?', body2: 'Musterstraße 1' } }
  ] })
  assert.equal(e.isError, false, e.text)
  const res = await s.req(`/d/${id}/export.pptx`)
  assert.equal(res.status, 200)
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
  const slide = n => strFromU8(files[`ppt/slides/slide${n}.xml`])
  const n = Object.keys(files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).length
  const sec = slide(n - 2); const txt = slide(n - 1); const end = slide(n)
  // Datum: eingetragener Text bleibt fest, sonst ein Datumsfeld mit dem heutigen Tag; {datum} in der Fußzeile ebenso
  assert.match(slide(1), />20\.02\.2026</); assert.doesNotMatch(slide(1), /<a:fld/)
  const auto = await call('slides_theme', { id, dateMode: 'auto', footer: 'Stand {datum}, Stg AIS' })
  assert.equal(auto.json.design.dateMode, 'auto')
  const f2 = unzipSync(new Uint8Array(await (await s.req(`/d/${id}/export.pptx`)).arrayBuffer()))
  const feld = new RegExp(`<a:fld id="\\{[0-9A-F-]{36}\\}" type="datetime1"><a:rPr lang="de-DE"[\\s\\S]*?<a:t>${heute().replaceAll('.', '\\.')}</a:t></a:fld>`)
  assert.match(strFromU8(f2['ppt/slides/slide1.xml']), feld)
  const fuss = strFromU8(f2[`ppt/slides/slide${n - 1}.xml`])
  assert.match(fuss, feld); assert.match(fuss, />Stand </); assert.match(fuss, />, Stg AIS</); assert.doesNotMatch(fuss, /\u2060/)
  // „75 Jahre FWU“ auf der Titelfolie: Standard an, abschaltbar
  const bilder = f => (strFromU8(f['ppt/slides/slide1.xml']).match(/<p:pic>/g) || []).length
  assert.equal(auto.json.design.showLogo2, true)
  assert.equal((await call('slides_theme', { id, showLogo2: false })).json.design.showLogo2, false)
  const f4 = unzipSync(new Uint8Array(await (await s.req(`/d/${id}/export.pptx`)).arrayBuffer()))
  assert.equal(bilder(f4), bilder(f2) - 1)
  // Klassifizierung: auf jeder Folie, unbekannte Stufe wird abgelehnt
  assert.equal((await call('slides_theme', { id, klasse: 'geheim' })).isError, true)
  assert.equal((await call('slides_theme', { id, klasse: 'streng' })).json.design.klasse, 'streng')
  const f3 = unzipSync(new Uint8Array(await (await s.req(`/d/${id}/export.pptx`)).arrayBuffer()))
  for (let i = 1; i <= n; i++) assert.match(strFromU8(f3[`ppt/slides/slide${i}.xml`]), />Streng vertraulich</)
  assert.doesNotMatch(sec, /vertraulich/)
  assert.match(sec, />01</, 'große Kapitelnummer')
  assert.match(sec, /FE7235/i, 'orange Kapitelfolie')
  assert.match(txt, /custDash/, 'Punktlinien des Rasters')
  assert.match(txt, /Stg AIS, 20\.2/, 'Fußzeile')
  assert.match(txt, />Programm Status</, 'Kapiteltext oben links')
  assert.match(txt, /sz="3300"/, 'Titel 33 pt wie im Master')
  assert.match(txt, /Rethink Sans/)
  assert.match(end, /Vielen Dank/); assert.match(end, /Musterstraße 1/)
})

test('FWU-Master: weitere Layouts aus der Vorlage (Titel hell, Kapitel mit Bild, Inhaltsverzeichnis, Quellen, Galerie, Bildseiten)', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Layoutmensch'))
  const call = mcpClient(srv, await s.agentKey())
  const id = (await call('create', { kind: 'slides', title: 'FWU-Layouts' })).json.id
  assert.equal((await call('slides_theme', { id, preset: 'fwu' })).isError, false)
  const cur = JSON.parse((await call('read', { id })).text).folien
  const e = await call('slides_edit', { id, ops: [
    ...cur.map(f => ({ op: 'delete', id: f.id })),
    { op: 'add', slide: { layout: 'titlenude', title: 'Programmpläne', body: 'Statusbericht' } },
    { op: 'add', slide: { layout: 'toc', title: 'Inhaltsverzeichnis' } },
    { op: 'add', slide: { layout: 'sectionimg', title: 'Programm Status', body: 'Stand' } },
    { op: 'add', slide: { layout: 'sources', title: 'Begleitung', body: '- Studie', body2: '1. Quelle Alpha\n2. Quelle Beta' } },
    { op: 'add', slide: { layout: 'sectionnude', title: 'Ausblick', body: 'Was kommt' } },
    { op: 'add', slide: { layout: 'statement', title: 'Kernaussage', body: 'Eine starke Aussage.' } },
    { op: 'add', slide: { layout: 'gallery', title: 'Pilotschulen', body: '- **Schule B** Brandenburg\n- Schule C' } },
    { op: 'add', slide: { layout: 'imagetext', title: 'Neues Design', body: 'Text rechts' } },
    { op: 'add', slide: { layout: 'imagebox', title: 'Zu Besuch', body: 'Im Kasten' } }
  ] })
  assert.equal(e.isError, false, e.text)
  const res = await s.req(`/d/${id}/export.pptx`)
  assert.equal(res.status, 200)
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
  const slide = n => strFromU8(files[`ppt/slides/slide${n}.xml`])
  assert.equal(Object.keys(files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).length, 9)
  assert.match(slide(1), /FEF3E9/i, 'Titelfolie hell: Nude-Hintergrund')
  assert.match(slide(1), /Programmpläne/)
  // Inhaltsverzeichnis aus den Kapitelfolien: Nummer, Titel, Foliennummer
  const toc = slide(2)
  assert.match(toc, />01</); assert.match(toc, />Programm Status</); assert.match(toc, />02</); assert.match(toc, />Ausblick</); assert.match(toc, />5</)
  assert.match(slide(3), />01</, 'Kapitel mit Bild zählt als Kapitel')
  assert.match(slide(4), /Quelle Alpha/); assert.match(slide(4), /Quelle Beta/)
  assert.match(slide(4), />Programm Status</, 'Kapiteltext oben links')
  assert.match(slide(5), />02</); assert.match(slide(5), /FEF3E9/i)
  assert.match(slide(6), /sz="2000"/, 'plakativer Text 20 pt wie im Master')
  assert.match(slide(7), /Schule B/); assert.match(slide(7), /Schule C/)
  assert.match(slide(8), /Text rechts/)
  assert.match(slide(9), /Im Kasten/)
  assert.doesNotMatch(slide(9), /custDash/, 'Bildseite ohne Punktraster')
})

test('FWU-Layouts: Kacheln lesen, Inhaltsverzeichnis und Kapitel zählen', async () => {
  const { parseTiles } = await import('../shared/slidedata.js')
  const t = parseTiles('- ![Schule A](https://example.org/a.png) Schule A\n- **B** Text\n- ![x](javascript:alert(1))\n- 4\n- 5\n- 6\n- 7')
  assert.equal(t.length, 6, 'höchstens 6 Kacheln')
  assert.deepEqual(t[0], { img: 'https://example.org/a.png', alt: 'Schule A', text: 'Schule A' })
  assert.equal(t[1].img, ''); assert.equal(t[1].text, '**B** Text')
  assert.equal(t[2].img, '', 'nur https- oder eigene Bilder')
  const { chapters, tocEntries } = await import('../web/kinds/slidemaster.js')
  const list = [{ layout: 'title' }, { layout: 'toc' }, { layout: 'section', title: 'A' }, { layout: 'text' }, { layout: 'sectionimg', title: 'B', body: 'b' }, { layout: 'sectionnude', title: 'C' }]
  assert.deepEqual(chapters(list).map(c => c?.nr || null), [null, null, '01', '01', '02', '03'])
  assert.deepEqual(tocEntries(list).map(e => [e.nr, e.title, e.slide]), [['01', 'A', 3], ['02', 'B', 5], ['03', 'C', 6]])
})

test('Öffentlicher Link: ausgeblendete Folien und Notizen bleiben privat', async () => {
  const s = await session(srv, await loginLink(srv.base, 'Linkmensch'))
  const call = mcpClient(srv, await s.agentKey())
  const id = (await call('create', { kind: 'slides', title: 'Öffentlich' })).json.id
  await call('slides_edit', { id, ops: [
    { op: 'add', slide: { title: 'Für alle sichtbar', notes: 'Notiz geheim' } },
    { op: 'add', slide: { title: 'Nur intern', hidden: true } }
  ] })
  assert.equal((await s.form(`/d/${id}/public`, { confirm: '1', days: '7' })).status, 303)
  const link = /\/s\/[\w-]{10,}/.exec(await (await s.req(`/d/${id}`)).text())?.[0]
  assert.ok(link)
  const html = await (await fetch(srv.base + link)).text()
  assert.match(html, /Für alle sichtbar/)
  assert.doesNotMatch(html, /Nur intern/)
  assert.doesNotMatch(html, /Notiz geheim/)
})
