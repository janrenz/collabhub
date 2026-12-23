import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const lum = h => {
  const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

test('Avatarfarben: weiße Initialen mit mindestens 4,5:1 Kontrast', async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-farben-'))
  const { COLORS } = await import('../server/store.js')
  for (const c of COLORS) assert.ok(1.05 / (lum(c) + 0.05) >= 4.5, `${c} zu hell`)
})

test('Whiteboard dunkel: Farben wie Excalidraws Filter, Zettel bleiben gelb', async () => {
  const { dunkel, zettel, istZettel } = await import('../web/board-farben.js')
  assert.equal(dunkel('#ffffff'), '#121212')
  assert.equal(dunkel('#1e1e1e'), '#d3d3d3')
  assert.equal(dunkel('rgba(0, 0, 0, 0.5)'), 'rgba(237, 237, 237, 0.5)')
  assert.equal(dunkel('unbekannt'), 'unbekannt')
  assert.equal(zettel('#ffec99'), '#e9cf6e')
  assert.ok(istZettel({ customData: { sticky: true }, backgroundColor: '#ffec99' }))
  assert.ok(!istZettel({ customData: { sticky: true }, backgroundColor: 'transparent' }))
  assert.ok(!istZettel({ backgroundColor: '#ffec99' }) && !istZettel(null))
})

test('Dunkelmodus: Text und Hilfstext mit mindestens 4,5:1 auf allen Flächen', () => {
  const css = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8')
  const block = /@media \(prefers-color-scheme: dark\) \{\s*:root \{([\s\S]*?)\}/.exec(css)[1]
  const v = n => new RegExp(`--${n}: (#[0-9a-f]{6})`).exec(block)[1]
  const k = (a, b) => { const [h, d] = [lum(a), lum(b)].sort((x, y) => y - x); return (h + 0.05) / (d + 0.05) }
  for (const vorn of ['text', 'muted', 'accent-text']) for (const grund of ['bg', 'seite', 'panel', 'gray', 'main-10']) assert.ok(k(v(vorn), v(grund)) >= 4.5, `${vorn} auf ${grund}: ${k(v(vorn), v(grund)).toFixed(2)}`)
})
