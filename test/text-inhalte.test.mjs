// Formeln, Hinweise, Inhaltsverzeichnis, Fußnote einfügen, Word-Export dazu
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { mdToHtml } from '../shared/markdown.js'
import { insertBlock, insertFootnote } from '../web/kinds/mdformat.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'collabhub-inhalte-'))
const { toDocx } = await import('../server/textdocx.js')

const tex = md => [...mdToHtml(md).matchAll(/md-formel[^>]*><code>([^<]*)</g)].map(m => m[1])
test('Formeln: im Satz und als Block, Geldbeträge und Code bleiben', () => {
  assert.deepEqual(tex('Es gilt $a<b$ und $$c$$ hier.'), ['a&lt;b', 'c'])
  assert.deepEqual(tex('$$\n\\frac{1}{2}\n$$\n\ndanach'), ['\\frac{1}{2}']); assert.deepEqual(tex('$$x$$'), ['x'])
  for (const s of ['kostet 5 $ und 6 $', '$5 und $6', 'nur $ allein', '`$x$`', '\\$x\\$', '```\n$$\nx\n$$\n```']) assert.deepEqual(tex(s), [], s)
  assert.match(mdToHtml('$$\nnie zu'), /\$\$/)
})
test('Hinweise und Inhaltsverzeichnis', () => {
  const h = mdToHtml('> [!TIP] Eigener <b>Titel\n> **Text**\n>\n> - Punkt\n\nweiter')
  assert.match(h, /md-h-tipp" role="note"><p class="md-hinweis-t">Eigener &lt;b&gt;Titel<\/p><p><strong>Text<\/strong><\/p>\n<ul>/); assert.match(h, /<\/div>\n<p>weiter/)
  assert.match(mdToHtml('> [!NOTE]\n> x'), /Hinweis</); assert.match(mdToHtml('> [!QUATSCH]\n> x'), /<blockquote>/)
  const t = mdToHtml('[TOC]\n\n# A & B\n\n## Teil\n\n## Teil\n\n#### tief')
  assert.match(t, /href="#k-a-b">A &amp; B<[^]*href="#k-teil">[^]*href="#k-teil-2">/); assert.match(t, /<h2 id="k-teil-2">/); assert.ok(!/<li[^>]*><a[^>]*>tief/.test(t))
  assert.match(mdToHtml('[TOC]'), /sobald der Text Überschriften hat/)
})
test('Bösartige Eingaben bleiben schnell', () => {
  const t0 = performance.now()
  for (const s of ['$'.repeat(20000), '$a'.repeat(10000), '$$\n'.repeat(5000), '> [!TIP]\n'.repeat(3000), '\\$'.repeat(10000), '[TOC]\n'.repeat(2000) + '# x\n'.repeat(2000)]) mdToHtml(s)
  assert.ok(performance.now() - t0 < 6000, `${performance.now() - t0} ms`)
})
test('Einfügen: Blöcke und Fußnoten', () => {
  for (const k of ['formel', 'diagramm', 'hinweis', 'codeblock', 'inhalt']) { const r = insertBlock('Text', 4, 4, k); assert.ok(r.insert.startsWith('\n\n'), k) }
  const h = insertBlock('', 0, 0, 'hinweis'); assert.equal(h.insert.slice(h.anchor, h.head), 'Text des Hinweises')
  const mach = (t, p) => { const r = insertFootnote(t, p, p); let o = t; for (const c of [...r.changes].reverse()) o = o.slice(0, c.from) + c.insert + o.slice(c.to ?? c.from); return [o, o.slice(r.anchor, r.head)] }
  assert.deepEqual(mach('Eins zwei', 4), ['Eins[^1] zwei\n\n[^1]: Erklärung\n', 'Erklärung'])
  assert.deepEqual(mach('A[^1] B\n\n[^1]: x\n', 7), ['A[^1] B[^2]\n\n[^1]: x\n[^2]: Erklärung\n', 'Erklärung'])
  assert.deepEqual(mach('Ende  \n', 6), ['Ende  [^1]\n\n[^1]: Erklärung\n', 'Erklärung'])
})
test('Word: echte Formeln, Hinweise, Verzeichnis', async () => {
  const z = unzipSync(new Uint8Array(await toDocx('[TOC]\n\n# Kapitel\n\n$\\frac{a}{b}$ und $\\vec{v}$\n\n> [!TIP]\n> Probiert es', 'T')))
  const x = strFromU8(z['word/document.xml'])
  assert.match(x, /<m:f>[^]*<m:num>/); assert.match(x, /\\vec\{v\}/); assert.match(x, /Tipp</); assert.equal(x.match(/>Kapitel</g).length, 2)
})
