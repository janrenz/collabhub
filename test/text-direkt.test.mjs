// Direkt im fertigen Text schreiben: Tabellen, Schriftstil und Reparatur von Markierungen
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parser, GFM } from '@lezer/markdown'
import { ChangeSet, Text } from '@codemirror/state'
import * as T from '../web/kinds/mdtabelle.js'
import { stilUmschalten, ausgleich } from '../web/kinds/mdstil.js'
import { mdToHtml } from '../shared/markdown.js'

const md = parser.configure(GFM)
const text = t => Text.of(t.split('\n'))
const wende = (t, changes) => ChangeSet.of(changes, t.length).apply(text(t)).toString()

test('Tabelle: Zellen, Zeilen, Spalten, Ausrichtung', () => {
  const t = 'Vor\n\n| A | B |\n| --- | :-: |\n| 1 | x\\|y |\n| 2 |\n\nnach'
  const l = T.lies(t, 6)
  assert.equal(l.spalten, 2); assert.deepEqual(l.richtung, ['', 'm']); assert.equal(l.rows.length, 3)
  assert.match(wende(t, T.setzeZelle(t, l, 1, 1, 'a|b\nc')), /\| 1 \| a\\\|b c \|/)
  assert.match(wende(t, T.setzeZelle(t, l, 2, 1, 'neu')), /\n\| 2 \| neu \|\n/)
  assert.deepEqual(T.setzeZelle(t, l, 1, 1, 'x|y'), [])
  // Backslashes verschieben keine Spaltengrenze
  for (const w of ['a\\', 'a\\\\', 'a\\|b', 'a\\\\|b', '|', '\\alpha']) {
    const n = wende(t, T.setzeZelle(t, l, 1, 0, w)); const m = T.lies(n, 6)
    assert.equal(m.rows[1].cells.length, 2, w); assert.equal(n.slice(m.rows[1].cells[1].from, m.rows[1].cells[1].to), 'x\\|y', w)
  }
  assert.match(wende(t, T.neueZeile(t, l, 0)), /:-: \|\n\| {2}\| {2}\|\n\| 1/)
  assert.match(wende(t, T.neueZeile(t, l, 2)), /\| 2 \|\n\| {2}\| {2}\|\n\nnach/)
  assert.match(wende(t, T.loescheZeile(t, l, 1)), /:-: \|\n\| 2 \|/); assert.deepEqual(T.loescheZeile(t, l, 0), [])
  const s = wende(t, T.neueSpalte(t, l, 0))
  assert.match(s, /\| A \| {2}\| B \|\n\| --- \| --- \| :-: \|\n\| 1 \| {2}\| x\\\|y \|/)
  assert.match(wende(t, T.neueSpalte(t, l, 1)), /\| A \| B \| {2}\|\n\| --- \| :-: \| --- \|/)
  assert.match(wende(t, T.loescheSpalte(t, l, 0)), /\n\| B \|\n\| :-: \|\n\| x\\\|y \|\n/)
  assert.match(wende(t, T.loescheSpalte(t, l, 1)), /\n\| A \|\n\| --- \|\n\| 1 \|\n/)
  assert.match(wende(t, T.richteAus(t, l, 0, 'r')), /\| ---: \| :-: \|/)
  // ohne Striche am Rand
  const o = 'A | B\n--- | ---\n1|2'
  const m = T.lies(o, 0)
  assert.match(mdToHtml(wende(o, T.neueSpalte(o, m, 1))), /<th><\/th>/)
  assert.equal(wende(o, T.loescheSpalte(o, m, 0)), ' B\n ---\n2')
  assert.equal(wende(o, T.setzeZelle(o, m, 2 - 1, 1, 'neu')), 'A | B\n--- | ---\n1| neu ')
})

const stil = (t, art) => {
  const a = t.indexOf('['); const s = t.replace('[', ''); const b = s.indexOf(']'); const u = s.replace(']', '')
  const r = stilUmschalten(u, md.parse(u), a, b, art)
  if (!r) return null
  const n = wende(u, r.changes)
  return n.slice(0, r.anchor) + '[' + n.slice(r.anchor, r.head) + ']' + n.slice(r.head)
}
test('Fett und Co.: an, aus, teilweise, überkreuz, über Absätze', () => {
  for (const [vor, art, nach] of [
    ['ein [Wort] hier', 'bold', 'ein **[Wort]** hier'],
    ['ein **[Wort]** hier', 'bold', 'ein [Wort] hier'],
    ['**ein [Wort] hier**', 'bold', '**ein** [Wort] **hier**'],
    ['a[ b ]c', 'bold', 'a **[b]** c'],
    ['[aa *bb] cc* dd', 'bold', '**[aa _bb]_** *cc* dd'],
    ['**aa** [bb]', 'bold', '**aa [bb]**'],
    ['**a[a** bb]', 'bold', '**a[a bb]**'],
    ['**[Wort]**', 'italic', '**_[Wort]_**'],
    ['ein ~~[W]ort~~', 'strike', 'ein [W]~~ort~~'],
    ['[    ]', 'bold', null]
  ]) assert.equal(stil(vor, art), nach, vor)
  const t = '# Titel\n\n- [ ] Aufgabe\n- Punkt\n\n> Zitat\n> weiter\n\n| a | b |\n| - | - |'
  const r = stilUmschalten(t, md.parse(t), 0, t.length, 'bold')
  assert.equal(wende(t, r.changes), '# **Titel**\n\n- [ ] **Aufgabe**\n- **Punkt**\n\n> **Zitat\n> weiter**\n\n| a | b |\n| - | - |')
  const l = 'x siehe [Link](https://a.b/_c_) da'
  assert.equal(wende(l, stilUmschalten(l, md.parse(l), 9, 11, 'bold').changes), 'x siehe **[Link](https://a.b/_c_)** da')
})
test('Fett und Co.: zufällige Folgen ergeben immer genau den gewünschten Stil', () => {
  let z = 7; const zufall = n => (z = (z * 48271) % 2147483647) % n
  const sicht = h => { // HTML → Zeichen mit Stil
    const an = { strong: 0, em: 0, del: 0 }; const out = []
    for (const m of h.replace(/<\/?p>|\n$/g, '').matchAll(/<(\/?)(strong|em|del)>|[^<]/g)) if (m[2]) an[m[2]] += m[1] ? -1 : 1; else out.push([m[0], +!!an.strong, +!!an.em, +!!an.del])
    return out
  }
  for (let lauf = 0; lauf < 200; lauf++) {
    let t = 'eins zwei drei vier fünf'; const soll = [...t].map(c => [c, 0, 0, 0])
    for (let i = 0; i < 8; i++) {
      // ganze Wörter: mitten im Wort kennt Markdown nicht jede Mischung
      const [w1, w2] = [zufall(5), zufall(5)].sort(); const a = [0, 5, 10, 15, 20][w1]; const b = [4, 9, 14, 19, 24][w2]
      const art = ['bold', 'italic', 'strike'][zufall(3)]; const k = { bold: 1, italic: 2, strike: 3 }[art]
      // sichtbare Stelle → Stelle im Text
      const stellen = []; const tree = md.parse(t); const weg = new Set()
      tree.iterate({ enter: n => { if (/Mark$/.test(n.name)) for (let p = n.from; p < n.to; p++) weg.add(p) } })
      for (let p = 0; p < t.length; p++) if (!weg.has(p)) stellen.push(p)
      const r = stilUmschalten(t, tree, stellen[a], stellen[b - 1] + 1, art)
      if (!r) continue
      const teil = soll.slice(a, b).filter(x => x[0] !== ' ')
      const an = teil.every(x => x[k]); for (let p = a; p < b; p++) soll[p][k] = an ? 0 : 1
      t = wende(t, r.changes)
      const ist = sicht(mdToHtml(t))
      const nurZeichen = l => l.filter(x => x[0] !== ' ').map(x => x.join('')).join(' ')
      assert.equal(nurZeichen(ist), nurZeichen(soll), t)
    }
  }
})

const tippe = (t, from, to, insert) => {
  const c = ChangeSet.of([{ from, to, insert }], t.length); const n = c.apply(text(t)).toString()
  const r = ausgleich(md.parse(t), c, n, from + insert.length)
  return [r ? ChangeSet.of(r.changes, n.length).apply(text(n)).toString() : n, r?.offen]
}
test('Reparatur: leere, halbe und an Leerzeichen grenzende Markierungen', () => {
  assert.deepEqual(tippe('ein **a** b', 6, 7, ''), ['ein  b', { marken: ['**'], weiter: false }])
  assert.deepEqual(tippe('ein **ab**', 8, 8, ' '), ['ein **ab** ', { marken: ['**'], weiter: true }])
  assert.deepEqual(tippe('ein ***ab***', 9, 9, ' '), ['ein ***ab*** ', { marken: ['***'], weiter: true }])
  assert.equal(tippe('ein **ab cd**', 9, 11, '')[0], 'ein **ab** ')
  assert.equal(tippe('aa **bold** bb', 0, 7, '')[0], '**ld** bb')
  assert.equal(tippe('aa **bold** bb', 7, 14, '')[0], 'aa **bo**')
  assert.equal(tippe('aa **bold** bb', 2, 14, '')[0], 'aa')
  assert.equal(tippe('**ab**', 3, 3, 'x\n\ny')[0], '**ax**\n\n**yb**')
  assert.equal(tippe('normal **x** da', 2, 3, '')[0], 'nomal **x** da')
})
