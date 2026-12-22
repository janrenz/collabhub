// Eigene Vorlagen aus PowerPoint: Auslesen, Vorlage bauen, Rechte, Papierkorb, MCP
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { startServer, session, mcpClient } from './helpers.mjs'
import { pptx, kreis, flaeche, unruhig, png } from './pptxbau.mjs'
import { designAusPptx, bildmasse } from '../server/pptxvorlage.js'
import { vorlageAus, normalisiere, passendeSchrift, lesbarAuf, SCHRIFTEN } from '../shared/presenton/eigen.js'
import { kontrast, mische } from '../shared/presenton/einfuegen.js'

const basis = JSON.parse(fs.readFileSync(new URL('../presenton/petrol/template.json', import.meta.url)))
const lies = (opts = {}) => designAusPptx(pptx(opts), { name: 'Schule_2026.pptx', saveImage: (b, e) => `/media/${b.length}.${e}` })

test('PowerPoint: Farben, Schriften, Logo und Bilder werden gefunden', async () => {
  const g = await lies({ bilder: { logo: kreis([194, 24, 91]), titel: flaeche([20, 80, 160]), grund: flaeche([245, 245, 250]) } })
  assert.equal(g.name, 'Schule 2026')
  assert.deepEqual({ ...g.design.farben, reihe: 0 }, { haupt: '#C2185B', flaeche: '#20124D', zweit: g.design.farben.zweit, text: '#1A1A1A', grund: '#FFFFFF', reihe: 0 })
  assert.notEqual(g.design.farben.zweit, '#C2185B')
  assert.deepEqual(g.design.schrift, { titel: 'Tinos', text: 'Lato' })
  assert.equal(g.gefunden.schriften.titel, 'Georgia')
  assert.ok(g.hinweise.some(h => h.includes('Georgia') && h.includes('Tinos')))
  assert.equal(g.design.logo.toene.length, 5)
  assert.ok(g.design.titelbild.url)
  assert.equal(g.design.hintergrundbild.ton, '#F5F5FA')
})

test('PowerPoint: dunkler Master, geänderte Farben und unruhiges Hintergrundbild', async () => {
  const dunkel = await lies({ karte: 'bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2"' })
  assert.equal(dunkel.design.farben.grund, '#1A1A1A'); assert.equal(dunkel.design.farben.text, '#FFFFFF')
  const heller = await lies({ bg: '<p:bg><p:bgPr><a:solidFill><a:schemeClr val="accent1"><a:lumMod val="20000"/><a:lumOff val="80000"/></a:schemeClr></a:solidFill></p:bgPr></p:bg>' })
  assert.ok(kontrast(heller.design.farben.grund, '#FFFFFF') < 1.5 && heller.design.farben.grund !== '#FFFFFF')
  const wild = await lies({ bilder: { grund: unruhig() } })
  assert.equal(wild.design.hintergrundbild, null)
  assert.ok(wild.hinweise.some(h => h.includes('unruhig')))
  const ohne = await lies()
  assert.equal(ohne.design.logo, null); assert.ok(ohne.hinweise.some(h => h.includes('kein Logo')))
})

test('PowerPoint: falsche, kaputte und bösartige Dateien scheitern sauber und schnell', async () => {
  await assert.rejects(designAusPptx(Buffer.from('kein Zip')), /keine PowerPoint/)
  await assert.rejects(designAusPptx(Buffer.alloc(0)), /keine PowerPoint/)
  await assert.rejects(designAusPptx(Buffer.from('PK\x03\x04kaputt')), /beschädigt/)
  await assert.rejects(designAusPptx(Buffer.from(zipSync({ 'word/document.xml': strToU8('<x/>') }))), /keine PowerPoint/)
  await assert.rejects(lies({ extra: { 'ppt/slideMasters/slideMaster1.xml': null } }), /Folienmaster/)
  // offene Tags ohne Ende, Verweise aus dem Archiv hinaus und nach außen
  const t = Date.now()
  const g = await lies({ extra: { 'ppt/slideLayouts/slideLayout1.xml': '<p:sldLayout type="title">' + '<p:pic>'.repeat(300_000), 'ppt/slideLayouts/_rels/slideLayout1.xml.rels': '<Relationships><Relationship Id="rId3" Type="x/image" Target="../../../../etc/passwd"/><Relationship Id="rId4" Type="x/image" Target="https://example.org/a.png" TargetMode="External"/></Relationships>' } })
  assert.ok(Date.now() - t < 3000, 'zu langsam')
  assert.equal(g.design.titelbild, null)
  // Bild, das riesig vorgibt zu sein
  const riesig = kreis([1, 2, 3]); riesig.writeUInt32BE(60000, 16); riesig.writeUInt32BE(60000, 20)
  assert.deepEqual(bildmasse(riesig), { b: 60000, h: 60000 })
  assert.equal((await lies({ bilder: { logo: riesig } })).design.logo, null)
})

// Schrift und der Grund, auf dem sie steht, wie gezeichnet
function kontraste (t) {
  const out = []
  for (const l of t.layouts) {
    const fl = []
    for (const c of l.components) for (const e of c.elements) {
      if (e.type === 'vector' && e.fill?.color) { const xs = e.points.map(p => p.x); const ys = e.points.map(p => p.y); const r = { a: Math.min(...xs), b: Math.max(...xs), c: Math.min(...ys), d: Math.max(...ys) }; const u = fl.findLast(q => (r.a + r.b) / 2 >= q.a && (r.a + r.b) / 2 <= q.b && (r.c + r.d) / 2 >= q.c && (r.c + r.d) / 2 <= q.d); fl.push({ ...r, f: mische(u?.f || '#FFFFFF', e.fill.color, e.fill.opacity ?? 1) }) }
    }
    for (const c of l.components) for (const e of c.elements) {
      if (!['text', 'text-list'].includes(e.type)) continue
      const x = e.position.x + e.size.width / 2; const y = e.position.y + e.size.height / 2
      const g = fl.findLast(q => x >= q.a && x <= q.b && y >= q.c && y <= q.d)?.f
      for (const f of [e.font, ...(e.runs || []).map(r => r.font), ...(e.items || []).flat().map(r => r.font)]) out.push([l.id, e.name, f.color, g, kontrast(f.color, g)])
    }
  }
  return out
}
test('Eigene Vorlage: jeder Text ist lesbar (4,5:1), egal welche Farben die Datei hat', () => {
  const F = ['#FE7235', '#FFCC00', '#000000', '#FFFFFF', '#808080', '#0A2A66', '#E0F7FA']
  for (const haupt of F) for (const tf of F) for (const [text, grund] of [['#111111', '#FFFFFF'], ['#FFFFFF', '#101820'], ['#777777', '#7F7F7F']]) {
    const t = vorlageAus(basis, normalisiere({ farben: { haupt, flaeche: tf, zweit: '#00A3BC', text, grund } }), { id: 'x' })
    const schlecht = kontraste(t).filter(k => k[4] < 4.49)
    assert.deepEqual(schlecht.slice(0, 2), [], `${haupt} ${tf} ${text}`)
  }
  assert.ok(kontrast(lesbarAuf('#FFCC00', '#FFFFFF'), '#FFFFFF') >= 4.5)
})

test('Eigene Vorlage: alle Layouts, Logo mit Feld auf dunklem Grund, Titelbild als Streifen, Basis bleibt unberührt', () => {
  const vorher = JSON.stringify(basis)
  const d = normalisiere({ farben: { haupt: '#C2185B', flaeche: '#20124D', zweit: '#00796B', text: '#1A1A1A', grund: '#FFFFFF' }, schrift: { titel: 'Montserrat', text: 'Lato' }, logo: { url: '/l.png', b: 100, h: 50, toene: ['#111111', '#111111', '#111111', '#222222', '#222222'] }, titelbild: { url: '/t.png' }, hintergrundbild: { url: '/h.png', ton: '#FAFAFA' } })
  const t = vorlageAus(basis, d, { id: 'eigen-1', name: 'Test' })
  assert.equal(JSON.stringify(basis), vorher)
  assert.deepEqual(t.layouts.map(l => l.id), [...basis.layouts.map(l => l.id), 'leer', 'nur_titel'])
  assert.deepEqual(Object.keys(t.fonts).sort(), ['Lato', 'Montserrat'])
  const teile = id => t.layouts.find(l => l.id === id).components.find(c => c.id === 'rahmen').elements
  assert.equal(teile('titel').filter(e => e.data === '/t.png').length, 1)
  assert.equal(teile('drei_zeilen')[1].data, '/h.png')
  assert.ok(!teile('vier_felder_dunkel').some(e => e.data === '/h.png'))
  const logo = e => e.data === '/l.png'
  assert.deepEqual(teile('drei_zeilen').find(logo).size, { width: 120, height: 60 })
  assert.equal(teile('drei_zeilen').at(-2).type, 'image') // helle Folie: kein Feld
  assert.equal(teile('vier_felder_dunkel').at(-2).fill.color, '#FFFFFF') // dunkle Folie: weißes Feld
  assert.ok(!JSON.stringify(t).includes('blank.png'))
  assert.ok(!/#(1B6467|364F56|13262D)/i.test(JSON.stringify(t)), 'Farbe von Petrol übrig')
})

test('Design: nur bekannte Werte, Schriften mit Ersatz', () => {
  const d = normalisiere({ farben: { haupt: 'red;url(x)', reihe: ['#123456', 'x'] }, schrift: { titel: '__proto__' }, logo: { url: 'https://boese.example/x.png' }, extra: 1 }, () => false)
  assert.match(d.farben.haupt, /^#/); assert.deepEqual(d.farben.reihe, ['#123456']); assert.equal(d.schrift.titel, 'Source Sans 3'); assert.equal(d.logo, null); assert.equal(d.extra, undefined)
  for (const [a, b] of [['Calibri Light', 'Lato'], ['Times New Roman', 'Tinos'], ['Century Gothic', 'Montserrat'], ['Consolas', 'JetBrains Mono'], ['Rethink Sans Medium', 'Rethink Sans'], ['Microsoft Sans Serif', 'Source Sans 3'], ['Unbekannt', 'Source Sans 3']]) assert.equal(passendeSchrift(a), b, a)
  const da = JSON.parse(fs.readFileSync(new URL('../presenton/fonts.json', import.meta.url))).families
  for (const s of Object.keys(SCHRIFTEN)) assert.ok(da[s]?.length, `${s} wird nicht ausgeliefert`)
})

// ---------- Server ----------
let srv, anna, ben, deck
before(async () => {
  srv = await startServer()
  anna = await session(srv)
  const html = await (await anna.form('/people', { name: 'Ben', email: 'ben@schule.example' })).text()
  ben = await session(srv, /(http:\/\/localhost:\d+\/login\/link\?t=[^"<\s]+)/.exec(html)[1].replace(/&amp;/g, '&'))
  deck = await anna.create('presenton', 'Deck')
})
after(() => srv?.stop())
const sende = async (p, pfad, d) => { const r = await p.req(pfad, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) }); return { status: r.status, j: await r.json().catch(() => null) } }
const hochladen = async (p, d, buf) => { const r = await p.req(`/d/${d}/vorlagen/lesen?name=Schule.pptx`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: buf }); return { status: r.status, j: await r.json() } }

test('Server: hochladen, anlegen, nur für die eigene Person sichtbar, im Dokument für alle zeichenbar', async () => {
  const g = await hochladen(anna, deck, pptx({ bilder: { logo: kreis([194, 24, 91]) } }))
  assert.equal(g.status, 200); assert.equal(g.j.name, 'Schule')
  assert.equal((await (await anna.req(`/d/${deck}/vorlagen`)).json()).vorlagen.length, 0, 'Lesen legt nichts an')
  const v = await sende(anna, `/d/${deck}/vorlagen`, { name: 'Unsere Schule', design: g.j.design })
  assert.match(v.j.id, /^eigen-[a-f0-9]{32}$/)
  assert.deepEqual((await (await anna.req(`/d/${deck}/vorlagen`)).json()).vorlagen.map(x => x.name), ['Unsere Schule'])
  // Ben: kein Zugriff auf Annas Dokument, eigene Liste leer, fremde Vorlage nicht änderbar
  assert.equal((await ben.req(`/d/${deck}/vorlagen`)).status, 404)
  const seins = await ben.create('presenton', 'Bens Deck')
  assert.deepEqual(await (await ben.req(`/d/${seins}/vorlagen`)).json(), { vorlagen: [], papierkorb: [] })
  for (const was of ['name', 'weg', 'zurueck']) assert.equal((await sende(ben, `/d/${seins}/vorlagen/${v.j.id}`, { was, name: 'x' })).status, 404)
  // Vorlage selbst: mit der nicht erratbaren Adresse, ohne Namen und Besitz
  const r = await fetch(`${srv.base}/static/presenton/${v.j.id}/template.json`)
  assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), '*')
  const t = await r.text()
  assert.ok(!t.includes('Unsere Schule') && !t.includes('owner')); assert.ok(JSON.parse(t).layouts.length >= 16)
  assert.equal((await fetch(`${srv.base}/static/presenton/eigen-${'0'.repeat(32)}/template.json`)).status, 404)
  // ohne Anmeldung, falsche Datei, falsche Art, fremdes Bild im Design
  assert.equal((await fetch(`${srv.base}/d/${deck}/vorlagen/lesen`, { method: 'POST', body: 'x' })).status, 404)
  assert.equal((await hochladen(anna, deck, Buffer.from('x'))).status, 400)
  const text = await anna.create('text', 'Text')
  assert.equal((await anna.req(`/d/${text}/vorlagen`)).status, 404)
  const fremd = await sende(anna, `/d/${deck}/vorlagen`, { name: 'Fremd', design: { ...g.j.design, logo: { url: 'https://boese.example/l.png', b: 1, h: 1 } } })
  assert.ok(!(await (await fetch(`${srv.base}/static/presenton/${fremd.j.id}/template.json`)).text()).includes('boese.example'))
  // Papierkorb und zurück; die Vorlage bleibt für Präsentationen da
  await sende(anna, `/d/${deck}/vorlagen/${v.j.id}`, { was: 'weg' })
  let l = await (await anna.req(`/d/${deck}/vorlagen`)).json()
  assert.deepEqual([l.vorlagen.map(x => x.name), l.papierkorb.map(x => x.name)], [['Fremd'], ['Unsere Schule']])
  assert.equal((await fetch(`${srv.base}/static/presenton/${v.j.id}/template.json`)).status, 200)
  await sende(anna, `/d/${deck}/vorlagen/${v.j.id}`, { was: 'zurueck' })
  await sende(anna, `/d/${deck}/vorlagen/${v.j.id}`, { was: 'name', name: '  Neue   Schule ' })
  l = await (await anna.req(`/d/${deck}/vorlagen`)).json()
  assert.ok(l.vorlagen.some(x => x.name === 'Neue Schule')); assert.equal(l.papierkorb.length, 0)
})

test('MCP: Vorlage anlegen, benutzen, wechseln, löschen; fremde Agenten sehen sie nicht', async () => {
  const call = mcpClient(srv, await anna.agentKey('Annas Agent')); const fremd = mcpClient(srv, await ben.agentKey('Bens Agent'))
  const v = await call('presenton_vorlage', { aktion: 'neu', name: 'Agentenvorlage', base64: pptx().toString('base64'), farben: { haupt: '#0A7A3B' }, schrift_text: 'DM Sans' })
  assert.equal(v.isError, false, v.text); assert.equal(v.json.uebernommen.farben.haupt, '#0A7A3B')
  assert.ok((await call('presenton_templates')).json.eigene_vorlagen.some(x => x.id === v.json.id))
  assert.deepEqual((await fremd('presenton_templates')).json.eigene_vorlagen, [])
  assert.equal((await fremd('presenton_vorlage', { aktion: 'loeschen', id: v.json.id })).isError, true)
  assert.ok((await call('presenton_templates', { vorlage: v.json.id })).json)
  const d = await call('create', { title: 'Mit eigener Vorlage', kind: 'presenton', vorlage: v.json.id })
  assert.equal(d.isError, false, d.text)
  const id = d.json.id
  const e = await call('presenton_edit', { id, ops: [{ op: 'insert', layout: 'nur_titel', content: { titel: { titel: 'Hallo' } } }] })
  assert.equal(e.isError, false, e.text); assert.equal(e.json.vorlage, v.json.id)
  assert.equal((await call('presenton_template', { id, vorlage: 'modern' })).json.vorlage, 'modern')
  assert.equal((await call('presenton_template', { id, vorlage: v.json.id })).json.vorlage, v.json.id)
  assert.equal((await call('presenton_vorlage', { aktion: 'loeschen', id: v.json.id })).isError, false)
  assert.equal((await call('presenton_edit', { id, ops: [{ op: 'insert', layout: 'titel', content: {} }] })).isError, false, 'gelöschte Vorlage bleibt im Dokument nutzbar')
})

test('Aufräumen: Vorlagen im Papierkorb gehen nach der Frist, genutzte bleiben; Kontolöschung nimmt Name und Besitz', async () => {
  const dir = fs.mkdtempSync('/tmp/hub-vorl-'); process.env.DATA_DIR = dir
  const { db, createPerson, flush } = await import('../server/store.js')
  const V = await import('../server/vorlagen.js'); const L = await import('../server/loeschen.js'); const { saveMedia } = await import('../server/media.js')
  const p = createPerson({ name: 'Eva' }); const a = createPerson({ name: 'Agent', kind: 'agent', principal: p.id })
  const url = saveMedia(png(20, 20, () => [1, 2, 3, 255]), 'png')
  const [x, y, z] = ['X', 'Y', 'Z'].map(name => V.anlegen(a, { name, design: { logo: { url, b: 20, h: 20 } } }))
  assert.equal(V.liste(p).length, 3, 'Agent legt für seine Person an')
  V.loeschen(p, x.id); V.loeschen(p, y.id)
  fs.writeFileSync(path.join(dir, 'docs', 'abc.bin'), Buffer.from(`\x01\x02template w&${y.id}\x00`, 'latin1'))
  assert.equal(L.pruneVorlagen(), 0, 'Frist läuft noch')
  db().vorlagen[x.id].trashed.at = db().vorlagen[y.id].trashed.at = 1
  assert.equal(L.pruneVorlagen(), 1)
  assert.equal(V.vorlage(x.id), null); assert.ok(V.vorlage(y.id)); assert.ok(V.vorlage(z.id))
  const datei = path.join(dir, 'media', url.split('/').pop()); fs.utimesSync(datei, 1, 1)
  assert.equal(L.pruneMedia(), 0, 'Logo einer Vorlage bleibt')
  L.deletePerson(p.id)
  assert.equal(db().vorlagen[z.id].owner, null); assert.equal(db().vorlagen[z.id].name, '')
  assert.equal(L.pruneVorlagen(), 1); assert.ok(V.vorlage(y.id), 'noch in einer Präsentation')
  flush(); fs.rmSync(dir, { recursive: true, force: true })
})
