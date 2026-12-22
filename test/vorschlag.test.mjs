// Vorschläge: Stelle wandert mit, Annehmen, Konflikte, Agenten über MCP
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import * as V from '../shared/vorschlag.js'
import { ChangeSet } from '@codemirror/state'
import * as E from '../web/kinds/mdentwurf.js'
import { startServer, session, mcpClient } from './helpers.mjs'

const neu = t => { const d = new Y.Doc(); d.getText('md').insert(0, t); return d }
const ich = { id: 'a', name: 'Ada' }
test('kuerze: nur die Änderung, ganze Wörter', () => {
  assert.deepEqual(V.kuerze('um 8:15 Uhr da', 'um 8:30 Uhr da'), { von: 3, alt: '8:15', neu: '8:30' })
  assert.deepEqual(V.kuerze('ein Heft', 'ein Heft und Stifte'), { von: 8, alt: '', neu: ' und Stifte' })
  assert.deepEqual(V.kuerze('Haus', 'Häuser'), { von: 0, alt: 'Haus', neu: 'Häuser' })
  assert.deepEqual(V.kuerze('a b c', 'a c'), { von: 2, alt: 'b ', neu: '' })
  assert.deepEqual(V.kuerze('gleich', 'gleich'), { von: 6, alt: '', neu: '' })
})
test('Stelle wandert mit, Annehmen ändert nur diese Stelle, Konflikte bleiben stehen', () => {
  const d = neu('Treffen um 8:15 Uhr. Bitte beachten!'); const t = d.getText('md')
  V.setze(d, { id: '1', from: 11, to: 15, neu: '8:30', grund: 'Bus' }, ich)
  V.setze(d, { id: '2', from: 20, to: 36, neu: '' }, ich)
  V.setze(d, { id: '3', from: 36, to: 36, neu: ' Danke.' }, ich)
  V.setze(d, { id: '4', from: 8, to: 15, neu: 'gegen neun' }, ich)
  t.insert(0, 'Hallo! '); assert.deepEqual(V.liste(d).map(v => [v.id, v.from, v.passt, v.strittig]), [['1', 18, true, true], ['4', 15, true, true], ['2', 27, true, false], ['3', 43, true, false]])
  assert.deepEqual(V.nimmAn(d, ['1', '2', '3', '4']), ['1', '2', '3'])
  assert.equal(t.toString(), 'Hallo! Treffen um 8:30 Uhr. Danke.')
  assert.equal(V.liste(d)[0].passt, false); V.entferne(d, ['4']); assert.equal(V.liste(d).length, 0)
  V.setze(d, { id: '5', from: 0, to: 6, neu: 'Hi!' }, ich); t.delete(0, 3); assert.equal(V.liste(d)[0].passt, false); assert.deepEqual(V.nimmAn(d, ['5']), [])
  // unbrauchbare Einträge (jeder darf in das Dokument schreiben) stören nicht
  const m = new Y.Map(); m.set('id', 'x'); m.set('von', '{'); V.vorschlaegeOf(d).push([m, 'Unsinn']); assert.equal(V.liste(d).find(v => v.id === 'x').passt, false)
})
test('lesbar', () => assert.equal(V.lesbar('\n- [ ] **Regenjacke**, falls\n- [x] [Link](http://a)'), '☐ Regenjacke, falls\n☑ Link'))
test('MCP: suggest legt an, read zeigt sie, der Text bleibt', async () => {
  const srv = await startServer()
  try {
    const mcp = mcpClient(srv, await (await session(srv)).agentKey('Lernbegleiter'))
    const id = (await mcp('create', { kind: 'text', title: 'Brief', markdown: 'Wir treffen uns um 8:15 Uhr.\n\n- Heft' })).json.id
    const r = await mcp('suggest', { id, vorschlaege: [{ find: 'um 8:15 Uhr', replace: 'um 8:30 Uhr', grund: 'Der Bus fährt später.' }, { find: '- Heft', replace: '- Heft\n- Stift' }] })
    assert.equal(r.json.vorschlaege.length, 2, JSON.stringify(r))
    const l = (await mcp('read', { id })).json
    assert.match(JSON.stringify(l), /8:15 Uhr/); assert.deepEqual(l.offene_vorschlaege.map(v => [v.alt, v.neu, v.grund || '', v.von]), [['8:15', '8:30', 'Der Bus fährt später.', 'Lernbegleiter'], ['', '\n- Stift', '', 'Lernbegleiter']])
    assert.match(JSON.stringify(await mcp('suggest', { id, vorschlaege: [{ find: 'gibt es nicht', replace: 'x' }, { find: 'Heft', replace: 'Buch' }] }).catch(e => ({ e: e.message }))), /Vorschlag 1: Stelle nicht gefunden/)
    assert.equal((await mcp('read', { id })).json.offene_vorschlaege.length, 2)
    await mcp('suggest', { id, zurueckziehen: [l.offene_vorschlaege[0].id] })
    assert.equal((await mcp('read', { id })).json.offene_vorschlaege.length, 1)
  } finally { await srv.stop() }
})
test('Fremde Änderung an der ersetzten Stelle: Vorschlag passt nicht mehr und übernimmt nichts davon', () => {
  const text = 'uns um 8:30 Uhr'; const D = ChangeSet.of([{ from: 4, to: 11, insert: 'erst gegen 9:00' }], text.length)
  const entwurf = E.wende(D, text); const st = E.stuecke(D, text, entwurf)
  const trifft = c => E.getroffen(st, ChangeSet.of([c], text.length), text).length
  assert.equal(trifft({ from: 7, to: 11, insert: '10:00' }), 1); assert.equal(trifft({ from: 6, insert: 'x' }), 1)
  assert.equal(trifft({ from: 0, to: 3, insert: 'euch' }), 0); assert.equal(trifft({ from: 11, insert: ' bis 9' }), 0); assert.equal(trifft({ from: 12, to: 15 }), 0)
  assert.equal(trifft({ from: 0, to: 15, insert: 'euch um 8:30 Uhr' }), 0, 'alles neu geschrieben, Stelle gleich')
  const R = ChangeSet.of([{ from: 7, to: 11, insert: '10:00' }], text.length); const n = E.nachziehen(D, text, entwurf, R, () => false)
  assert.equal(E.wende(ChangeSet.of(n.aenderung, entwurf.length), entwurf), 'uns um 10:00 Uhr'); assert.ok(n.D.empty)
  const d = neu('uns um 10:00 Uhr') // schon geändert, der Vorschlag war noch nicht gespeichert
  V.halteFest(d, { id: 'x', from: 4, to: 12, alt: 'um 8:30', neu: 'erst gegen 9:00' }, ich)
  const [v] = V.liste(d); assert.deepEqual([v.alt, v.neu, v.passt], ['um 8:30', 'erst gegen 9:00', false]); assert.deepEqual(V.nimmAn(d, ['x']), [])
})
test('Entwurf: Stücke mit ganzen Wörtern, auch zufällig zusammengesetzt', () => {
  const md = 'Wir treffen uns um 8:15 Uhr im Haus. Bitte beachten!'
  const D = ChangeSet.of([{ from: 21, to: 23, insert: '30' }, { from: 32, to: 33, insert: 'ä' }, { from: 35, insert: 'er' }, { from: 36, to: 52 }], md.length)
  assert.deepEqual(E.stuecke(D, md, E.wende(D, md)).map(s => [s.alt, s.neu]), [['8:15', '8:30'], ['Haus', 'Häuser'], [' Bitte beachten!', '']])
  let z = 7; const r = n => { z = (z * 1103515245 + 12345) % 2147483648; return Math.floor(z / 65536) % n }
  const wuerfel = l => { const a = r(l + 1); return { from: a, to: Math.min(l, a + r(4)), insert: ['', 'a', 'bc ', ' d', '\n', 'x y'][r(6)] } }
  for (let lauf = 0; lauf < 3000; lauf++) {
    let text = 'ab cd. ef\ngh ij kl'.slice(0, 5 + r(14)); let D = ChangeSet.empty(text.length); let entwurf = text
    for (let i = 0; i < 12; i++) {
      if (r(3)) { const c = ChangeSet.of([wuerfel(entwurf.length)], entwurf.length); entwurf = E.wende(c, entwurf); D = D.compose(c) } else {
        // von außen: Text geändert, manchmal fällt ein eigenes Stück weg oder wird angenommen
        const st = E.stuecke(D, text, entwurf); const s = r(2) && st[0]; const an = s && r(2)
        const R = an ? ChangeSet.of([{ from: s.from, to: s.to, insert: s.neu }], text.length) : ChangeSet.of([wuerfel(text.length)], text.length)
        const n = E.nachziehen(D, text, entwurf, R, x => !s || x.from !== s.from || x.fromB !== s.fromB)
        const e2 = n.aenderung.length ? E.wende(ChangeSet.of(n.aenderung, entwurf.length), entwurf) : entwurf
        if (an) assert.equal(e2, entwurf, 'Annehmen ändert den Entwurf nicht')
        text = n.text; D = n.D; entwurf = e2
      }
      assert.equal(E.wende(D, text), entwurf)
      const st = E.stuecke(D, text, entwurf)
      assert.equal(E.wende(E.aus(st, text.length), text), entwurf); for (const s of st) { assert.equal(text.slice(s.from, s.to), s.alt); assert.equal(entwurf.slice(s.fromB, s.toB), s.neu) }
    }
  }
})
