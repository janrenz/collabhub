// Formeln, Diagramme, Hinweise und Inhaltsverzeichnis im Text
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc, modus } from './fixtures.mjs'

const inhalt = async (p, url) => (await p.request.get(url + '/export.md')).text()
async function setze (p, text) {
  await p.locator('.cm-content').click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.locator('.cm-content').evaluate((el, t) => {
    const dt = new DataTransfer(); dt.setData('text/plain', t)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, text)
}
const MD = '# Wasser\n\n[TOC]\n\n## Filter\n\nFläche $A = \\pi r^2$ für 5 $ oder 6 $.\n\n$$\n\\frac{a}{b}\n$$\n\n$\\kaputt{$\n\n> [!WARNING]\n> Kein Trinkwasser!\n\n```mermaid\nflowchart LR\n  A[Schmutz] --> B[Klar]\n```\n\n```mermaid\nquatsch\n```\n'

test('Text: Formeln, Diagramm, Hinweis und Inhaltsverzeichnis in Vorschau und Druck', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Inhalte')
  await setze(p, MD)
  await expect.poll(() => inhalt(p, url)).toContain('quatsch')
  await modus(p, 'Nur lesen')
  const v = p.locator('.preview-pane')
  await expect(v.locator('.md-diagramm img')).toHaveCount(1, { timeout: 15_000 })
  await expect.poll(() => v.locator('.md-diagramm img').evaluate(i => i.naturalWidth)).toBeGreaterThan(50)
  await expect(v.locator('math')).toHaveCount(2)
  await expect(v.locator('mfrac')).toHaveCount(1)
  await expect(v.locator('.md-formel.md-fehler')).toHaveCount(1)
  await expect(v.getByText(/^Diagramm nicht lesbar/)).toBeVisible()
  await expect(v.getByRole('note')).toContainText('Achtung')
  await v.getByRole('link', { name: 'Filter' }).click()
  await expect(v.getByRole('heading', { name: 'Filter' })).toBeInViewport()
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(r.violations.map(x => `${x.id}: ${x.nodes[0]?.target}`)).toEqual([])
  // Gedruckt wird erst, wenn alles gezeichnet ist
  await p.addInitScript(() => { window.print = () => { window.gedruckt = document.querySelectorAll('.md-diagramm img, math').length } })
  await p.goto(url + '/druck')
  await expect.poll(() => p.evaluate(() => window.gedruckt), { timeout: 15_000 }).toBe(3)
})

test('Text: Menü „Einfügen“', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Einfügen-Menü')
  const nimm = async name => { await p.locator('.tx-einf > summary').click(); await p.locator('.tx-einf').getByRole('button', { name }).click(); await expect(p.locator('.tx-einf')).not.toHaveAttribute('open') }
  for (const [name, soll] of [[/^Tabelle/, /\| --- \|/], [/^Hinweis/, /^> \[!/m], [/^Formel/, /^\$\$$/m], [/^Diagramm/, /^```mermaid$/m], [/^Inhaltsverzeichnis/, /^\[TOC\]$/m], [/^Codeblock/, /^```$/m], [/^Trennlinie/, /^---$/m]]) {
    await setze(p, 'x'); await p.keyboard.press('ControlOrMeta+End'); await nimm(name)
    await expect.poll(() => inhalt(p, url), String(name)).toMatch(soll)
    await expect(p.locator('.cm-content')).toBeFocused()
  }
  await setze(p, 'Satz'); await p.keyboard.press('ControlOrMeta+End'); await nimm(/^Fußnote/); await p.keyboard.type('Quelle')
  await expect.poll(() => inhalt(p, url)).toMatch(/^Satz\[\^1\]\n\n\[\^1\]: Quelle/)
})

test('Text: Diagramm lädt nichts von fremden Servern', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Fremdes Bild')
  const fremd = []
  p.on('request', r => { if (r.url().includes('boese.example')) fremd.push(r.url()) })
  await setze(p, '```mermaid\nflowchart LR\n  A@{ img: "https://boese.example/a.png", label: "Bild", w: 60, h: 60 }\n  A --> B[Ziel]\n```\n')
  await expect.poll(() => inhalt(p, url)).toContain('Ziel')
  await modus(p, 'Nur lesen')
  await expect.poll(() => p.locator('.preview-pane .md-diagramm img').evaluate(i => i.naturalWidth), { timeout: 15_000 }).toBeGreaterThan(50)
  expect(fremd).toEqual([])
})
