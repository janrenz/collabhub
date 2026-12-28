import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import { startServer, session, mcpClient } from './helpers.mjs'
import { wende, leer, stand, schreibe, lesbar, abschnitte, stimmen, stimmenName, korrekturen, ausUntertiteln, alsVtt, alsMd, uhr, setzeText, MAX_STIMMEN } from '../shared/transkriptmodel.js'

const add = (segment, speaker, text, start, end) => ({ op: 'add', segment, speaker, text, start, end })
const basis = () => wende(leer(), [add('a', 'S1', 'Hallo zusammen', 0, 2), add('b', 'S2', 'Guten Morgen', 2, 4)]).neu

test('Mitschreiben: neue Stimmen entstehen, dieselbe Kennung aktualisiert statt zu verdoppeln', () => {
  const s = wende(basis(), [add('b', 'S2', 'Guten Morgen allerseits', 2, 5)]).neu
  assert.deepEqual(abschnitte(s).map(a => a.text), ['Hallo zusammen', 'Guten Morgen allerseits'])
  assert.deepEqual(stimmen(s).map(x => stimmenName(s, x.id)), ['Stimme 1', 'Stimme 2'])
})

test('Korrekturen von Menschen bleiben: Text, Stimme und Gelöschtes', () => {
  let s = wende(basis(), [{ op: 'update', segment: 'a', text: 'Hallo Anna' }, { op: 'update', segment: 'b', speaker: 'S1' }]).neu
  const r = wende(s, [add('a', 'S3', 'Hallo Panama', 0, 2), add('b', 'S2', 'Guten Morgen!', 2, 4)])
  s = r.neu
  assert.equal(s.abschnitte.a.text, 'Hallo Anna'); assert.equal(s.abschnitte.a.s, 'S3', 'nur der Text war korrigiert')
  assert.equal(s.abschnitte.b.s, 'S1'); assert.equal(s.abschnitte.b.text, 'Guten Morgen!')
  assert.deepEqual(r.behalten.sort(), ['a', 'b'])
  s = wende(s, [{ op: 'remove', segment: 'a' }]).neu
  assert.equal(JSON.stringify(s).includes('Hallo Anna'), false, 'gelöschter Text ist wirklich weg')
  s = wende(s, [add('a', 'S1', 'Hallo zusammen', 0, 2)]).neu
  assert.deepEqual(abschnitte(s).map(a => a.id), ['b'])
  assert.deepEqual(korrekturen(s), [{ segment: 'a', removed: true }, { segment: 'b', start: 2, speaker: 'S1' }])
})

test('Namen: Vorschlag wartet, fester Name gewinnt', () => {
  let s = wende(basis(), [{ op: 'speaker', speaker: 'S1', suggestion: 'Anna' }]).neu
  assert.equal(stimmenName(s, 'S1'), 'Stimme 1'); assert.equal(s.sprecher.S1.vorschlag, 'Anna')
  s = wende(s, [{ op: 'speaker', speaker: 'S1', name: 'Berta' }, { op: 'speaker', speaker: 'S1', suggestion: 'Anna' }]).neu
  assert.deepEqual(s.sprecher.S1, { name: 'Berta', o: 0 })
})

test('Fehler lassen den Stand unberührt, Grenzen gelten, sonderbare Kennungen schaden nicht', () => {
  const s = basis(); const vorher = JSON.stringify(s)
  assert.throws(() => wende(s, [add('c', 'S1', 'x', 5, 6), { op: 'update', segment: 'zz', text: 'y' }]), /nicht gefunden/)
  assert.equal(JSON.stringify(s), vorher)
  assert.throws(() => wende(leer(), Array.from({ length: MAX_STIMMEN + 1 }, (_, i) => add('x' + i, 'S' + i, 't', i))), /Höchstens/)
  const k = wende(leer(), [add('constructor', 'toString', 'geht', 1)]).neu
  assert.deepEqual(abschnitte(k).map(a => a.text), ['geht'])
})

test('Yjs: gleichzeitige Änderungen am selben Abschnitt bleiben beide erhalten, Sichern und Laden ist verlustfrei', () => {
  const a = new Y.Doc(); schreibe(a, basis()); const b = new Y.Doc(); Y.applyUpdate(b, Y.encodeStateAsUpdate(a))
  setzeText(a.getMap('tkabschnitte').get('a').get('text'), 'Hallo, zusammen')
  setzeText(b.getMap('tkabschnitte').get('a').get('text'), 'Hallo zusammen!')
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b)); Y.applyUpdate(b, Y.encodeStateAsUpdate(a))
  assert.equal(stand(a).abschnitte.a.text, 'Hallo, zusammen!'); assert.deepEqual(stand(a), stand(b))
  const c = new Y.Doc(); schreibe(c, lesbar(JSON.stringify(stand(a)))); assert.deepEqual(stand(c), stand(a))
})

test('Untertitel: Teams, Zoom und SRT; Export und Import passen zusammen', () => {
  const teams = 'WEBVTT\r\n\r\nid/1-0\r\n00:00:01.000 --> 00:00:02.500\r\n<v Anna Beispiel>Guten</v>\r\n\r\n00:00:02.600 --> 00:00:04.000\r\n<v Anna Beispiel>Morgen &amp; hallo</v>\r\n\r\n00:00:05.000 --> 00:00:06.000\r\n<v Bert>Hi</v>\r\n'
  const s = ausUntertiteln(teams)
  assert.deepEqual(abschnitte(s).map(a => [stimmenName(s, a.s), a.t, a.text]), [['Anna Beispiel', 1, 'Guten Morgen & hallo'], ['Bert', 5, 'Hi']])
  const wieder = ausUntertiteln(alsVtt(s)); assert.deepEqual(abschnitte(wieder).map(a => a.text), ['Guten Morgen & hallo', 'Hi'])
  const zoom = ausUntertiteln('WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000\nAnna: Los\n\n2\n00:00:05.000 --> 00:00:06.000\nBert: Also: gut\n')
  assert.deepEqual(abschnitte(zoom).map(a => [stimmenName(zoom, a.s), a.text]), [['Anna', 'Los'], ['Bert', 'Also: gut']])
  const srt = ausUntertiteln('1\n00:00:01,000 --> 00:00:02,000\nNur Text\n'); assert.equal(stimmenName(srt, abschnitte(srt)[0].s), 'Ohne Stimme')
  const marken = ausUntertiteln('1\n00:00:01,000 --> 00:00:02,000\n<i>Gut</i> so <scr<b>ipt>alert(1)</scr</b>ipt>\n'); assert.doesNotMatch(abschnitte(marken)[0].text, /</)
  assert.match(alsMd(s, 'Runde'), /^# Runde\n\n\*\*Anna Beispiel\*\* \(00:01\) {2}\nGuten Morgen & hallo/)
  assert.equal(uhr(3725), '1:02:05')
})

let srv, a, mcp
before(async () => { srv = await startServer(); a = await session(srv); mcp = mcpClient(srv, await a.agentKey()) })
after(async () => { await srv?.stop() })

test('MCP: anlegen, fortschreiben, Korrekturen abholen, lesen, suchen', async () => {
  const c = await mcp('create', { kind: 'transkript', title: 'Teamrunde', speakers: [{ speaker: 'S1', suggestion: 'Anna' }], segments: [{ segment: 'v1', speaker: 'S1', text: 'Wir starten', start: 0, end: 3 }] })
  assert.ok(!c.isError, c.text); const id = /\/d\/([\w-]+)/.exec(c.text)?.[1] || c.json.id
  const e = await mcp('transkript_edit', { id, ops: [{ op: 'add', segment: 'v2', speaker: 'S2', text: 'Quittenmarmelade steht auf der Liste', start: 3, end: 6 }, { op: 'speaker', speaker: 'S1', name: 'Anna' }] })
  assert.ok(!e.isError, e.text); assert.equal(e.json.anzahl, 2); assert.deepEqual(e.json.stimmen, [{ speaker: 'S1', name: 'Anna' }, { speaker: 'S2', name: null }])
  assert.ok(!(await mcp('transkript_edit', { id, ops: [{ op: 'update', segment: 'v2', text: 'Quittengelee steht auf der Liste' }] })).isError)
  const k = await mcp('transkript_corrections', { id }); assert.deepEqual(k.json.korrekturen, [{ segment: 'v2', start: 3, text: 'Quittengelee steht auf der Liste' }])
  const l = await mcp('read', { id }); assert.match(l.text, /Quittengelee/); assert.match(l.text, /Anna/)
  assert.match((await mcp('search', { query: 'Quittengelee' })).text, new RegExp(id))
  assert.ok((await mcp('transkript_edit', { id, ops: [{ op: 'remove', segment: 'fehlt' }] })).isError)
  const vtt = await a.req(`/d/${id}/export.vtt`); assert.equal(vtt.status, 200); assert.match(await vtt.text(), /<v Anna>Wir starten<\/v>/)
})

test('Fremde kommen nicht heran, ein öffentlicher Link lässt sich nicht anlegen', async () => {
  const { loginLink } = await import('./helpers.mjs')
  const id = await a.create('transkript', 'Vertraulich')
  const fremd = await session(srv, await loginLink(srv.base, 'Fremde Person')); const fm = mcpClient(srv, await fremd.agentKey())
  for (const [w, x] of [['transkript_edit', { ops: [{ op: 'add', text: 'x' }] }], ['transkript_corrections', {}]]) assert.ok((await fm(w, { id, ...x })).isError)
  await a.form(`/d/${id}/public`, { action: 'create', confirm: '1', days: '7' })
  assert.doesNotMatch(await (await a.req(`/d/${id}`)).text(), /"url":"[^"]*\/o\//)
  assert.match((await mcp('read', { id })).text, /"anzahl": ?0/)
})
