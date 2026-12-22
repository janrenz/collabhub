// Präsentation: Anwesenheit je Folie und weiche Sperre (reine Logik; Browser-Test in e2e/presenton-anwesenheit.spec.mjs)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { peersOf, lockOf, lockedChange, keepLocked } from '../shared/presenton/presence.js'

const st = (id, name, focus, extra = {}) => ({ user: { id, name, color: '#112233', kind: 'human', ...extra }, focus })
const s = (id, text = id) => ({ id, layout: 'x', ui: { components: [{ text }] } })

test('Andere je Folie: ohne mich, ohne meine anderen Fenster, jede Person einmal, Bearbeiten gewinnt', () => {
  const peers = peersOf(new Map([
    [1, st('ich', 'Ich', { slide: 'a', edit: true })],
    [2, st('ich', 'Ich', { slide: 'b', edit: true })],
    [3, st('mia', 'Mia', { slide: 'a' })],
    [4, st('mia', 'Mia', { slide: 'a', edit: true })],
    [5, st('ben', 'Ben', undefined)],
    [6, { focus: { slide: 'a' } }]
  ]), 1, 'ich')
  assert.deepEqual(peers.map(p => [p.name, p.slide, p.edit]), [['Mia', 'a', true]])
})

test('Fremde Angaben werden bereinigt, zwei Personen gleichen Namens bleiben zwei', () => {
  const peers = peersOf(new Map([
    [2, st('m1', 'Mia', { slide: 'a' }, { color: 'red;background:url(x)' })],
    [3, st('m2', 'Mia', { slide: 'a' })],
    [4, st('m3', 'Mia', { slide: { böse: 1 }, edit: true })]
  ]), 1, 'ich')
  assert.equal(peers.length, 2)
  assert.equal(peers[0].color, '#64748b')
})

test('Sperre: nur beim Bearbeiten, nicht für mich selbst, nicht nach „Trotzdem“, nie durch Agenten', () => {
  const peers = peersOf(new Map([
    [2, st('mia', 'Mia', { slide: 'a', edit: true })],
    [3, st('ben', 'Ben', { slide: 'b' })],
    [4, st('bot', 'Bot', { slide: 'c', edit: true }, { kind: 'agent' })]
  ]), 1, 'ich')
  assert.equal(lockOf(peers, 'a').name, 'Mia')
  assert.equal(lockOf(peers, 'b'), null)
  assert.equal(lockOf(peers, 'c'), null)
  assert.equal(lockOf(peers, null), null)
  assert.equal(lockOf(peers, 'a', { mine: 'a' }), null)
  assert.equal(lockOf(peers, 'a', { allowed: new Set(['a']) }), null)
})

test('Listenänderung: gesperrte Folie ändern oder löschen geht nicht, umsortieren schon', () => {
  const locked = id => id === 'b'
  const now = [s('a'), s('b'), s('c')]
  assert.equal(lockedChange(now, [s('b'), s('c'), s('a')], locked), null)
  assert.equal(lockedChange(now, [s('a', 'neu'), s('b'), s('c')], locked), null)
  assert.equal(lockedChange(now, [s('a'), s('b', 'neu'), s('c')], locked).id, 'b')
  assert.equal(lockedChange(now, [s('a'), s('c')], locked).id, 'b')
})

test('Rückgängig lässt gesperrte Folien, wie sie jetzt sind', () => {
  const locked = id => id === 'b'
  const now = [s('a', 'neu'), s('b', 'von Mia'), s('c')]
  assert.deepEqual(keepLocked(now, [s('a'), s('b'), s('c')], locked), [s('a'), s('b', 'von Mia'), s('c')])
  assert.deepEqual(keepLocked(now, [s('a'), s('c')], locked).map(x => x.id), ['a', 'b', 'c'])
})
