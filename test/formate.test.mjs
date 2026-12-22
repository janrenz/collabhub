// Formate: neutraler Foliensatz, Sperren statt Überschreiben, Umstellen mit Sicherung, CollabHub-Datei, Umwandeln (docs/FORMATE.md)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import * as Y from 'yjs'
import { zipSync, strToU8, unzipSync } from 'fflate'
import { startServer, session, loginLink, mcpClient, ROOT } from './helpers.mjs'
import { ausPresenton, zuPresenton, ausFolien } from '../shared/foliensatz.js'
import { slideFromLayout, slideTexts, cleanSlide } from '../shared/presenton/model.js'
import { applyOps } from '../shared/presenton/ops.js'

const tpl = id => ({ ...JSON.parse(fs.readFileSync(`${ROOT}/presenton/${id}/template.json`, 'utf8')), id })
const VORLAGEN = ['general', 'modern', 'executive', 'fwu', 'petrol'].map(tpl)
const lade = id => VORLAGEN.find(t => t.id === id) || null
const glatt = t => String(t).replace(/\s+/g, ' ').trim()
const strings = o => { const out = []; JSON.stringify(o, (k, v) => { if (typeof v === 'string') out.push(glatt(v)); return v }); return out.join(' ¦ ') }
const klon = o => JSON.parse(JSON.stringify(o))

// ---------- Foliensatz ----------
test('Foliensatz: jedes Layout jeder Vorlage geht unverändert hin und zurück, und jeder Text steht neutral dabei', () => {
  for (const t of VORLAGEN) for (const l of t.layouts) {
    const s = { ...slideFromLayout(l), notes: 'Notiz', hidden: true }
    const satz = klon(ausPresenton({ template: t.id, klasse: 'intern', slides: [s] }))
    const { engine, ...neutral } = satz.folien[0]
    const alle = strings(neutral)
    for (const x of slideTexts(s.ui)) assert.ok(alle.includes(glatt(x)), `${t.id}/${l.id}: „${x}“ fehlt`)
    const zurueck = zuPresenton(satz, () => { throw new Error('Vorlage wird dafür nicht gebraucht') }).deck
    assert.deepEqual(klon(zurueck), klon({ template: t.id, klasse: 'intern', slides: [s] }), `${t.id}/${l.id}`)
  }
})

test('Foliensatz: ohne Engine-Daten entsteht jede Folie neu, kein eigener Text geht verloren', () => {
  for (const t of VORLAGEN) for (const l of t.layouts) {
    const satz = klon(ausPresenton({ template: 'fwu', slides: [slideFromLayout(l)] }))
    const f = satz.folien[0]; delete f.engine
    const { slide } = { slide: zuPresenton(satz, lade).deck.slides[0] }
    const da = strings(ausPresenton({ template: 'fwu', slides: [slide] }).folien.map(({ engine, ...x }) => x)) + glatt(slide.notes)
    for (const b of f.bloecke) {
      if (b.art === 'liste') for (const p of b.punkte) assert.ok(da.includes(glatt(p)), `${t.id}/${l.id}: „${p}“`)
      if (b.art === 'tabelle') for (const z of b.zeilen.flat()) assert.ok(da.includes(glatt(z)), `${t.id}/${l.id}: Zelle „${z}“`)
      if (b.art === 'diagramm') assert.deepEqual(ausPresenton({ slides: [slide] }).folien[0].bloecke.find(x => x.art === 'diagramm').reihen.map(r => r.werte), b.reihen.map(r => r.werte), `${t.id}/${l.id}`)
    }
  }
})

test('Foliensatz: geänderter neutraler Inhalt gewinnt gegen alte Engine-Daten', () => {
  const satz = klon(ausPresenton({ template: 'fwu', slides: [slideFromLayout(lade('fwu').layouts.find(l => l.id === 'inhalt'))] }))
  satz.folien[0].titel = 'Neuer Titel'
  satz.folien[0].bloecke.find(b => b.art === 'liste').punkte = ['Nur einer']
  const s = zuPresenton(satz, lade).deck.slides[0]
  assert.equal(s.layout, 'inhalt')
  assert.ok(slideTexts(s.ui).includes('Neuer Titel') && slideTexts(s.ui).includes('Nur einer'))
  assert.ok(!slideTexts(s.ui).includes('Dritter Punkt'))
  assert.throws(() => zuPresenton({ ...satz, version: 99 }, lade), /neueren Version/)
})

test('Unbekannte Angaben an Folien bleiben, auch beim Layoutwechsel', () => {
  const s = cleanSlide({ ...slideFromLayout(lade('fwu').layouts.find(l => l.id === 'inhalt')), zukunft: { a: 1 }, ['__proto__x']: 1 })
  assert.deepEqual(s.zukunft, { a: 1 })
  assert.deepEqual(applyOps(lade('fwu'), [s], [{ op: 'set', nr: 1, layout: 'karten' }]).slides[0].zukunft, { a: 1 })
  assert.deepEqual(zuPresenton(klon(ausPresenton({ template: 'fwu', spaeter: 7, slides: [s] })), lade).deck.spaeter, 7)
})

// ---------- Folien umwandeln ----------
const FOLIEN = [
  { layout: 'title', title: 'Jahresbericht', body: 'Stand Dezember', notes: 'Begrüßen' },
  { layout: 'section', title: 'Zahlen' },
  { layout: 'two', title: 'Vergleich', body: '- Alt A\n- Alt B', body2: '- Neu A' },
  { layout: 'table', title: 'Plan', body: '| Was | Bis |\n| --- | --- |\n' + Array.from({ length: 15 }, (_, i) => `| Schritt ${i + 1} | Tag ${i + 1} |`).join('\n') },
  { layout: 'chart', title: 'Nutzung', chart: 'line', body: 'Januar: 12\nFebruar: 1.234,5' },
  { layout: 'cards', title: 'Gründe', body: '- **Schnell** In Minuten\n- **Sicher** Bleibt hier\n- **Gemeinsam** Live' },
  { layout: 'text', title: 'Skizze', body: 'Siehe [Seite](https://fwu.de)', hidden: true, els: [{ type: 'rect', x: 100, y: 300, w: 200, h: 100, text: 'Kasten' }, { type: 'arrow', x: 700, y: 400, w: -200, h: 50 }] },
  { layout: 'end', title: 'Vielen Dank', body: 'Fragen?' }
]
test('Umwandeln: Inhalt, Reihenfolge, Notizen, Tabelle, Diagramm und freie Elemente kommen in jeder Vorlage an', () => {
  for (const t of VORLAGEN) {
    const { satz } = ausFolien(FOLIEN, {}, t.id)
    const { deck } = zuPresenton(satz, lade)
    assert.equal(deck.slides.length, FOLIEN.length)
    const f = ausPresenton(deck).folien.map(({ engine, ...x }) => x)
    const steht = (i, ...texte) => { for (const x of texte) assert.ok((strings(f[i]) + glatt(deck.slides[i].notes || '')).includes(x), `${t.id}, Folie ${i + 1}: „${x}“ fehlt`) }
    steht(0, 'Jahresbericht', 'Stand Dezember', 'Begrüßen'); steht(1, 'Zahlen'); steht(2, 'Alt A', 'Alt B', 'Neu A')
    steht(3, 'Plan', 'Schritt 15', 'Tag 15'); steht(5, 'Schnell', 'In Minuten', 'Gemeinsam', 'Live'); steht(6, 'Kasten', 'https://fwu.de'); steht(7, 'Vielen Dank', 'Fragen?')
    const d = f[4].bloecke.find(b => b.art === 'diagramm') || f[4].frei.find(b => b.art === 'diagramm')
    assert.equal(d.form, 'linie'); assert.deepEqual(d.reihen[0].werte, [12, 1234.5]); assert.deepEqual(d.kategorien, ['Januar', 'Februar'])
    assert.ok(deck.slides[6].hidden); assert.ok(f[6].frei.some(e => e.art === 'pfeil' && e.b < 0), 'Pfeil zeigt nach links')
    // Kein Beispieltext der Vorlage auf umgewandelten Folien
    assert.doesNotMatch(strings(f), /Folientitel|Erster Punkt|Lorem|Überzeile|Präsentationstitel/)
  }
})

test('Oberfläche und Agenten: umwandeln legt daneben an, Neues entsteht als Präsentation, Vorhandenes bleibt bearbeitbar', async () => {
  const srv = await startServer({ frisch: true })
  try {
    const a = await session(srv); const mcp = mcpClient(srv, await a.agentKey())
    assert.doesNotMatch(await (await a.req('/assets')).text(), /name="kind" value="slides"/)
    assert.equal((await a.form('/docs', { kind: 'slides', title: 'Neu' })).status, 403)
    assert.ok((await mcp('create', { kind: 'slides', title: 'Neu' })).isError)
    assert.match(await (await a.req('/plugins')).text(), /nur Vorhandenes/)
    await a.form('/plugins', { id: 'slides', an: '1' })
    const id = (await mcp('create', { kind: 'slides', title: 'Bericht', slides: [{ layout: 'title', title: 'Hallo' }, { layout: 'text', title: 'Punkte', body: '- eins\n- zwei', notes: 'leise' }] })).json.id
    await a.form('/plugins', { id: 'slides', an: '0' }); await a.form('/plugins', { id: 'slides', an: '1' })
    const vorher = await (await a.req(`/d/${id}/export.collabhub`)).json()
    const r = await mcp('presenton_from_slides', { id, vorlage: 'fwu' })
    assert.ok(!r.isError, r.text)
    const p = (await mcp('read', { id: r.json.id })).json
    assert.equal(p.vorlage, 'fwu'); assert.match(JSON.stringify(p.folien), /eins.*zwei/); assert.equal(p.folien[1].notes, 'leise')
    assert.equal((await (await a.req(`/d/${id}/export.collabhub`)).json()).inhalt, vorher.inhalt, 'Original unverändert')
    const web = await a.form(`/d/${id}/umwandeln`, {}); assert.ok([200, 303].includes(web.status))
    const fremd = await session(srv, await loginLink(srv.base, 'Fremd'))
    assert.equal((await fremd.form(`/d/${id}/umwandeln`, {})).status, 404)
  } finally { await srv.stop() }
})

// ---------- PowerPoint ----------
test('PowerPoint: Tabellen und Diagramme kommen als Daten in der Präsentation an', async () => {
  const srv = await startServer({ frisch: true })
  try {
    const a = await session(srv); const mcp = mcpClient(srv, await a.agentKey())
    process.env.DATA_DIR = srv.dir // slidesio lädt den Speicher mit: nie in den echten Datenordner
    const { toPptx } = await import('../server/slidesio.js')
    const teile = []; for await (const c of await toPptx([{ layout: 'title', title: 'Start' }, { layout: 'chart', title: 'Nutzung', chart: 'line', body: 'Jan: 12\nFeb: 1.234,5' }], {})) teile.push(Buffer.from(c))
    const zip = unzipSync(new Uint8Array(Buffer.concat(teile)))
    // echte PowerPoint-Tabelle in die erste Folie setzen
    const zelle = t => `<a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>${t}</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc>`
    const tabelle = `<p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tblPr/><a:tr h="1">${zelle('Was')}${zelle('Wer | Wo')}</a:tr><a:tr h="1">${zelle('Entwurf')}<a:tc/></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
    zip['ppt/slides/slide1.xml'] = strToU8(new TextDecoder().decode(zip['ppt/slides/slide1.xml']).replace('</p:spTree>', tabelle + '</p:spTree>'))
    const r = await a.req('/import', { method: 'POST', headers: { 'x-filename': 'Bericht.pptx' }, body: Buffer.from(zipSync(zip)) })
    const j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j))
    assert.equal((await mcp('read', { id: j.id })).json.art, 'presenton')
    const satz = JSON.parse((await (await a.req(`/d/${j.id}/export.collabhub`)).json()).inhalt)
    const alle = satz.folien.flatMap(f => [...f.bloecke, ...(f.frei || [])])
    assert.deepEqual(alle.find(b => b.art === 'tabelle').zeilen, [['Was', 'Wer | Wo'], ['Entwurf', '']])
    assert.deepEqual(alle.find(b => b.art === 'diagramm').reihen[0].werte, [12, 1234.5])
  } finally { await srv.stop() }
})

// ---------- CollabHub-Datei ----------
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
test('CollabHub-Datei: jede Art zieht verlustfrei auf einen anderen Server um, samt Bildern und App-Speicher', async () => {
  const A = await startServer(); const B = await startServer()
  try {
    const a = await session(A); const b = await session(B); const mcp = mcpClient(A, await a.agentKey()); const mcpB = mcpClient(B, await b.agentKey())
    const bild = 'a'.repeat(40) // falscher Name: der Zielserver benennt nach dem Inhalt
    fs.writeFileSync(path.join(A.dir, 'media', `${bild}.png`), PNG)
    const url = `${A.base}/media/${bild}.png`
    const muster = {
      text: { markdown: `# Hallo\n\n![Bild](${url})\n\nfremd: https://anders.example/media/${bild}.png` },
      sheet: { cells: { A1: 'Note', A2: '=1+1', B1: 'ü"\\' } },
      slides: { slides: [{ layout: 'image', title: 'Bild', image: url, notes: 'n' }] },
      app: { html: '<!doctype html><title>Quiz</title><p>x</p>' },
      db: {}, einheit: {}, board: {}, presenton: { vorlage: 'fwu' }, skill: {}
    }
    for (const [kind, felder] of Object.entries(muster)) {
      const r = await mcp('create', { kind, title: `Mein ${kind}`, ...felder }); assert.ok(!r.isError, `${kind}: ${r.text}`)
      const id = r.json.id
      if (kind === 'sheet') await mcp('sheet_format', { id, range: 'A2:A9', condition: 'ge', value: 5 })
      if (kind === 'slides') await mcp('slides_theme', { id, accent: '#123456', footer: 'Fuß' })
      if (kind === 'app') await mcp('app_data', { id, set: { stand: { punkte: 3 } } })
      const datei = await (await a.req(`/d/${id}/export.collabhub`)).text()
      assert.ok(!datei.includes(A.base), `${kind}: keine Adresse des alten Servers`)
      const imp = await b.req('/import', { method: 'POST', headers: { 'x-filename': 'x.collabhub' }, body: datei }); const j = await imp.json()
      assert.equal(imp.status, 200, `${kind}: ${j.error}`)
      const neu = await (await b.req(`/d/${j.id}/export.collabhub`)).json(); const alt = JSON.parse(datei)
      const ohneName = t => t.replace(/collabhub-bild:[a-f0-9]{40}/g, 'BILD')
      assert.equal(ohneName(neu.inhalt), ohneName(alt.inhalt), kind); assert.equal(neu.titel, `Mein ${kind}`); assert.deepEqual(neu.zusatz, alt.zusatz)
      if (kind === 'text') { assert.match(neu.inhalt, /anders\.example/); const u = new RegExp(`${B.base}/media/([a-f0-9]{40}\\.png)`).exec((await mcpB('read', { id: j.id })).json.inhalt ?? (await mcpB('read', { id: j.id })).text); assert.ok(u); assert.deepEqual(Buffer.from(await (await fetch(u[0])).arrayBuffer()), PNG) }
      if (kind === 'app') assert.deepEqual((await mcpB('app_data', { id: j.id })).json, { stand: { punkte: 3 } })
    }
  } finally { await A.stop(); await B.stop() }
})

test('CollabHub-Datei: fremde, neuere und kaputte Dateien werden abgelehnt, ohne etwas anzulegen', async () => {
  const srv = await startServer({ frisch: true })
  try {
    const a = await session(srv); const mcp = mcpClient(srv, await a.agentKey())
    const gut = { format: 'collabhub-datei', version: 1, art: 'text', artFormat: 1, titel: 'x', inhalt: 'y' }
    const n = (await mcp('list', {})).json.gesamt
    for (const [d, re] of [['{', /lesbare/], [{ ...gut, format: 'x' }, /keine CollabHub-Datei/], [{ ...gut, version: 2 }, /neueren/], [{ ...gut, artFormat: 9 }, /älter/], [{ ...gut, art: '__proto__' }, /Plugin/], [{ ...gut, art: 'slides', inhalt: '[]' }, /abgelöst/], [{ ...gut, art: 'presenton', artFormat: 2, inhalt: 'kaputt' }, /beschädigt/]]) {
      const r = await a.req('/import', { method: 'POST', headers: { 'x-filename': 'x.collabhub' }, body: typeof d === 'string' ? d : JSON.stringify(d) })
      assert.equal(r.status, 400); assert.match((await r.json()).error, re)
    }
    assert.equal((await mcp('list', {})).json.gesamt, n)
  } finally { await srv.stop() }
})

// ---------- Sperren, Reparieren, Umstellen: zwei Serverläufe auf demselben Datenordner ----------
// Ein Lauf im eigenen Prozess: code bekommt docs, store, me
const lauf = (dir, code, env = {}) => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    const store = await import('${ROOT}/server/store.js'); const plugins = await import('${ROOT}/server/plugins.js'); await plugins.lade({ Y: await import('yjs') })
    const docs = await import('${ROOT}/server/docs.js'); const fs = await import('node:fs'); const loeschen = await import('${ROOT}/server/loeschen.js')
    const me = Object.values(store.db().people)[0] || store.createPerson({ name: 'T', email: 't@t.de' })
    const aus = await (async () => { ${code} })(); store.flush(); console.log('ERGEBNIS' + JSON.stringify(aus ?? null)); process.exit(0)`],
  { cwd: ROOT, env: { ...process.env, DATA_DIR: dir, PUBLIC_URL: 'http://localhost:1', ...env }, encoding: 'utf8' })
  const m = /ERGEBNIS(.*)/.exec(r.stdout); assert.ok(m, r.stderr + r.stdout); return JSON.parse(m[1])
}
const ordner = () => fs.mkdtempSync(path.join(os.tmpdir(), 'collabhub-format-'))

test('Kennungen aus der Anfrage führen zu keiner Datei', () => {
  const dir = ordner(); fs.mkdirSync(path.join(dir, 'docs'), { recursive: true }); fs.writeFileSync(path.join(dir, 'geheim.versions.json'), '[{"v":1,"text":"x"}]')
  assert.deepEqual(lauf(dir, "return [docs.versions('../geheim'), docs.gesperrt('../geheim'), docs.peek('../state').text, docs.repariere('../geheim', me)]"), [[], null, '', false])
  fs.rmSync(dir, { recursive: true })
})

test('Beschädigte Datei: gesperrt statt überschrieben, aus der letzten Fassung wiederherstellbar', () => {
  for (const kaputt of [b => Buffer.from([9, 9, 9, 255, 255]), b => b.subarray(0, Math.floor(b.length / 2)), () => Buffer.alloc(0)]) {
    const dir = ordner()
    const id = lauf(dir, "const m = docs.createDoc(me, 'T', 'Wichtiger Text, der bleiben muss'); docs.persistAll(); return m.id")
    const f = path.join(dir, 'docs', id + '.bin'); const b = kaputt(fs.readFileSync(f)); fs.writeFileSync(f, b)
    const r = lauf(dir, `const g = docs.gesperrt('${id}'); let wirft = false; try { docs.getRoom('${id}') } catch { wirft = true }; docs.searchDocs(me, 'Wichtiger'); docs.peek('${id}'); docs.persistAll(); return { grund: g?.grund, wirft }`)
    assert.deepEqual(r, { grund: 'beschaedigt', wirft: true })
    assert.deepEqual(fs.readFileSync(f), b, 'Datei bleibt, wie sie ist')
    const h = lauf(dir, `const ok = docs.repariere('${id}', me); docs.persistAll(); return { ok, text: docs.getRoom('${id}').text.toString() }`)
    assert.deepEqual(h, { ok: true, text: 'Wichtiger Text, der bleiben muss' })
    assert.equal(lauf(dir, `return docs.getRoom('${id}').text.toString()`), 'Wichtiger Text, der bleiben muss')
    const neben = fs.readdirSync(path.join(dir, 'docs')).filter(x => /defekt/.test(x)); assert.equal(neben.length, 1); assert.deepEqual(fs.readFileSync(path.join(dir, 'docs', neben[0])), b)
    lauf(dir, `loeschen.deleteDocFully('${id}')`); assert.deepEqual(fs.readdirSync(path.join(dir, 'docs')), [], 'Löschen nimmt die Sicherung mit')
    fs.rmSync(dir, { recursive: true })
  }
})

test('Datei fehlt nach einem Absturz: der Inhalt kommt aus der letzten Fassung', () => {
  const dir = ordner()
  const id = lauf(dir, "return docs.createDoc(me, 'T', 'Angelegt und abgestürzt').id") // ohne persistAll
  assert.ok(!fs.existsSync(path.join(dir, 'docs', id + '.bin')))
  assert.equal(lauf(dir, `return docs.getRoom('${id}').text.toString()`), 'Angelegt und abgestürzt')
  fs.rmSync(dir, { recursive: true })
})

test('Ältere Stände: Folien und Präsentationen aus Format 1 öffnen, alte Fassungen lassen sich zurückholen', () => {
  const dir = ordner()
  const ids = lauf(dir, `const a = docs.createDoc(me, 'F', [{ layout: 'text', title: 'Neu' }], 'slides'); docs.setTheme(a.id, me, { accent: '#123456' }); const b = docs.createDoc(me, 'P', { template: 'fwu', slides: [] }, 'presenton'); docs.persistAll(); return [a.id, b.id]`)
  // so sahen Metadaten und Fassungen vorher aus
  const sf = path.join(dir, 'state.json'); const s = JSON.parse(fs.readFileSync(sf, 'utf8')); for (const i of ids) delete s.docs[i].format; fs.writeFileSync(sf, JSON.stringify(s))
  const alt = { [ids[0]]: JSON.stringify([{ id: 'x1', layout: 'text', title: 'Alte Folie' }]), [ids[1]]: JSON.stringify({ template: 'petrol', slides: [slideFromLayout(lade('petrol').layouts[0])] }) }
  for (const i of ids) fs.writeFileSync(path.join(dir, 'docs', i + '.versions.json'), JSON.stringify([{ v: 1, at: 1, by: [], note: '', text: alt[i] }]))
  const r = lauf(dir, `docs.restoreVersion('${ids[0]}', me, 1); docs.restoreVersion('${ids[1]}', me, 1); docs.persistAll(); return { titel: docs.getRoom('${ids[0]}').slides.get(0).get('title'), farbe: docs.themeOf('${ids[0]}').accent, vorlage: docs.deckOf(docs.getRoom('${ids[1]}')).template, format: docs.getMeta('${ids[1]}').format, fassung: docs.versions('${ids[1]}').at(-1).format, neutral: JSON.parse(docs.versions('${ids[1]}').at(-1).text).format }`)
  assert.deepEqual(r, { titel: 'Alte Folie', farbe: '#123456', vorlage: 'petrol', format: 2, fassung: 2, neutral: 'foliensatz' })
  fs.rmSync(dir, { recursive: true })
})

test('Eigenes Plugin: Umstellen mit Sicherung, Fehler und neuere Stände sperren', () => {
  const dir = ordner(); const pd = path.join(dir, 'plugins'); fs.mkdirSync(path.join(pd, 'zettel/web'), { recursive: true }); fs.writeFileSync(path.join(pd, 'zettel/web/view.js'), '')
  const plugin = (format, umstellen) => fs.writeFileSync(path.join(pd, 'zettel/plugin.js'), `export default { api: 1, id: 'zettel', name: 'Zettel', format: ${format}, umstellen: ${umstellen}, sichern: r => JSON.stringify(r.doc.getMap('zettel').toJSON()), laden (r, t) { for (const [k, v] of Object.entries(JSON.parse(t || '{}'))) r.doc.getMap('zettel').set(k, v) } }`)
  const env = { PLUGINS_DIR: pd }
  plugin(1, '{}'); const id = lauf(dir, "const m = docs.createDoc(me, 'Z', '{\"text\":\"a\"}', 'zettel'); docs.persistAll(); return m.id", env)
  const f = path.join(dir, 'docs', id + '.bin'); const vorher = fs.readFileSync(f)
  // Fehler beim Umstellen: nichts wird geschrieben
  plugin(2, "{ 2: { raum (r) { r.doc.getMap('zettel').delete('text'); throw new Error('kaputt') } } }")
  assert.equal(lauf(dir, `const g = docs.gesperrt('${id}').grund; docs.persistAll(); return g`, env), 'umstellung'); assert.deepEqual(fs.readFileSync(f), vorher)
  // Gelungen: Sicherung liegt daneben, alte Fassung passt sich an
  plugin(2, "{ 2: { raum (r) { const m = r.doc.getMap('zettel'); m.set('inhalt', m.get('text')); m.delete('text') }, text: t => JSON.stringify({ inhalt: JSON.parse(t).text }) } }")
  assert.deepEqual(lauf(dir, `const r = docs.getRoom('${id}'); const jetzt = r.doc.getMap('zettel').toJSON(); docs.restoreVersion('${id}', me, 1); docs.persistAll(); return [jetzt, r.doc.getMap('zettel').toJSON(), docs.getMeta('${id}').format]`, env), [{ inhalt: 'a' }, { inhalt: 'a' }, 2])
  const bak = fs.readdirSync(path.join(dir, 'docs')).filter(x => /vor-format-2/.test(x)); assert.equal(bak.length, 1)
  assert.ok(fs.readdirSync(path.join(dir, 'docs')).some(x => x === bak[0]))
  // Rückschritt auf den alten Server: sperren statt falsch lesen
  plugin(1, '{}'); const jetzt = fs.readFileSync(f)
  assert.equal(lauf(dir, `const g = docs.gesperrt('${id}').grund; docs.persistAll(); return g`, env), 'neuer'); assert.deepEqual(fs.readFileSync(f), jetzt)
  // Aufräumen nach 30 Tagen
  assert.equal(lauf(dir, 'return loeschen.pruneBackups()', env), 0); assert.equal(lauf(dir, 'return loeschen.pruneBackups(-1)', env), 1)
  fs.rmSync(dir, { recursive: true })
})

test('Gesperrtes Dokument: Seite erklärt es, nur die besitzende Person stellt wieder her, Agenten bekommen eine klare Meldung', async () => {
  const srv = await startServer()
  try {
    const a = await session(srv); const mcp = mcpClient(srv, await a.agentKey()); const andere = await session(srv, await loginLink(srv.base, 'Andere'))
    const id = (await mcp('create', { kind: 'text', title: 'Wichtig', markdown: 'Der Inhalt', fuer_alle: true })).json.id
    await mcp('write', { id, content: 'Der letzte Stand' })
    // Papierkorb und zurück: speichert und entlädt das Dokument, danach liest der Server die Datei neu
    await a.form(`/d/${id}/settings`, { delete: '1' })
    const f = path.join(srv.dir, 'docs', id + '.bin'); fs.writeFileSync(f, fs.readFileSync(f).subarray(0, 12))
    await a.form(`/papierkorb/${id}`, { aktion: 'wiederherstellen' })
    const seite = await a.req(`/d/${id}`); assert.equal(seite.status, 503); assert.match(await seite.text(), /beschädigt[\s\S]*Diese Fassung wiederherstellen/)
    const fremd = await andere.req(`/d/${id}`); assert.equal(fremd.status, 503); assert.doesNotMatch(await fremd.text(), /reparieren/)
    assert.equal((await a.req(`/d/${id}/versions`)).status, 503)
    const r = await mcp('read', { id }); assert.ok(r.isError); assert.match(r.text, /beschädigt/)
    assert.equal((await a.req('/assets')).status, 200, 'Übersicht geht weiter')
    assert.equal((await andere.form(`/d/${id}/reparieren`, {})).status, 403)
    assert.equal((await a.form(`/d/${id}/reparieren`, {})).status, 303)
    assert.match((await mcp('read', { id })).text, /Der letzte Stand/)
  } finally { await srv.stop() }
})
