// Schriften des FWU-Masters: Nummern in JetBrains Mono fett, kleine Angaben in Rethink Sans Medium
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import { fwuSchrift } from '../shared/fwuschrift.js'

const json = f => JSON.parse(fs.readFileSync(new URL(`../presenton/${f}`, import.meta.url), 'utf8'))
const el = (name, font) => ({ type: 'text', name, font, runs: [{ text: 'x', font }] })
const RS = { family: 'Rethink Sans', size: 11, bold: false }

test('Präsentation: ältere FWU-Folien bekommen die Schriften des Masters, eigene bleiben', () => {
  const f = (name, font = RS, tpl = 'fwu') => fwuSchrift({ elements: [el(name, font)] }, tpl).elements[0]
  for (const n of ['kapitel_nummer', 'foliennummer']) {
    assert.deepEqual(f(n).font, { family: 'JetBrains Mono', size: 11, bold: true })
    assert.equal(f(n).runs[0].font.family, 'JetBrains Mono')
  }
  assert.equal(f('fusszeile').runs[0].font.family, 'Rethink Sans Medium')
  assert.equal(f('fusszeile', { ...RS, bold: true }).font.family, 'Rethink Sans')
  assert.equal(f('titel').font.family, 'Rethink Sans')
  assert.equal(f('foliennummer', { family: 'Geist', size: 11 }).font.family, 'Geist')
  assert.equal(f('foliennummer', RS, 'petrol').font.family, 'Rethink Sans')
})

test('Vorlage fwu: ist schon umgestellt, und jede Schrift darin ist hinterlegt und liegt als Datei bei', () => {
  const t = json('fwu/template.json'); const fams = json('fonts.json').families
  assert.deepEqual(fwuSchrift(t.layouts, 'fwu'), t.layouts)
  const used = new Set([...JSON.stringify(t.layouts).matchAll(/"family":"([^"]+)"/g)].map(m => m[1]))
  assert.deepEqual([...used].sort(), ['JetBrains Mono', 'Rethink Sans', 'Rethink Sans Medium'])
  for (const f of used) {
    assert.ok(t.fonts[f], f)
    for (const x of fams[f]) assert.ok(fs.existsSync(new URL(`../presenton/${x.file}`, import.meta.url)), x.file)
  }
})

test('PowerPoint im FWU-Master: Nummern in JetBrains Mono, kleine Angaben in Rethink Sans Medium', async () => {
  process.env.DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), 'fwuschrift-'))
  const { toPptx } = await import('../server/slidesio.js')
  const chunks = []
  for await (const c of await toPptx([{ layout: 'title', title: 'T', body: 'Oben' }, { layout: 'section', title: 'Kap', body: 'Worum es geht' }, { layout: 'text', title: 'Inhalt', body: 'Text' }], { preset: 'fwu', footer: 'Fuß' })) chunks.push(c)
  const z = unzipSync(new Uint8Array(Buffer.concat(chunks)))
  const font = (n, text) => {
    const r = [...strFromU8(z[`ppt/slides/slide${n}.xml`]).matchAll(/<a:r>[\s\S]*?<\/a:r>/g)].map(m => m[0]).find(m => m.includes(`>${text}</a:t>`))
    return r?.match(/latin typeface="([^"]+)"/)?.[1]
  }
  assert.equal(font(1, 'Oben'), 'Rethink Sans Medium')
  assert.equal(font(1, 'T'), 'Rethink Sans')
  assert.equal(font(2, '01'), 'JetBrains Mono')
  assert.equal(font(2, 'Worum es geht'), 'Rethink Sans Medium')
  assert.equal(font(3, '01'), 'JetBrains Mono')
  assert.equal(font(3, '3'), 'JetBrains Mono')
  assert.equal(font(3, 'Fuß'), 'Rethink Sans Medium')
  assert.equal(font(3, 'Inhalt'), 'Rethink Sans')
})
