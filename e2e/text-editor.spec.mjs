import { test, expect, createDoc, modus } from './fixtures.mjs'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const inhalt = async (p, url) => (await p.request.get(url + '/export.md')).text()
// Text leeren und tippen (ohne die Hilfen beim Zeilenwechsel)
async function setze (p, text) {
  await p.locator('.cm-content').click()
  await p.keyboard.press('ControlOrMeta+a')
  await fuege(p, { 'text/plain': text })
}
// Einfügen wie aus der Zwischenablage; bild: Datei dabei
async function fuege (p, daten, bild = '') {
  await p.locator('.cm-content').evaluate((el, [daten, bild]) => {
    const dt = new DataTransfer()
    for (const [t, v] of Object.entries(daten)) dt.setData(t, v)
    if (bild) dt.items.add(new File([Uint8Array.from(atob(bild), c => c.charCodeAt(0))], 'image.png', { type: 'image/png' }))
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, [daten, bild])
}

test('Text: formatierten Text einfügen wird Markdown', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Einfügen')
  await setze(p, 'x')
  await p.keyboard.press('ControlOrMeta+a')
  await fuege(p, {
    'text/plain': 'egal',
    'text/html': `<meta charset="utf-8"><b style="font-weight:normal" id="docs-internal-guid-1"><h2><span style="font-weight:700">Über * uns</span></h2>
      <p>Wir <span style="font-weight:700">sind</span> <i>hier</i>, <a href="https://example.org/a_b">Link</a> und https://example.org/c_d</p>
      <ul><li><p>eins</p></li><ul><li>unter</li></ul><li>zwei</li></ul>
      <ol><li>a<ol><li>b</li></ol></li></ol>
      <table><tr><td>K</td><td>L</td></tr><tr><td>1|2</td><td><p>x</p><p>y</p></td></tr></table>
      <pre>let a = 1\n  b</pre><blockquote><p>Zitat</p></blockquote><script>alert(1)</script><p class="MsoNormal">1. keine Liste<o:p></o:p></p></b>`
  })
  const soll = '## Über \\* uns\n\nWir **sind** *hier*, [Link](https://example.org/a_b) und https://example.org/c_d\n\n- eins\n  - unter\n- zwei\n\n1. a\n   1. b\n\n| K | L |\n| --- | --- |\n| 1\\|2 | x y |\n\n```\nlet a = 1\n  b\n```\n\n> Zitat\n\n1\\. keine Liste'
  await expect.poll(() => inhalt(p, url)).toBe(soll)
  // Code aus einem Editor bleibt, wie er ist
  await p.keyboard.press('ControlOrMeta+a')
  await fuege(p, { 'text/plain': '**roh**', 'text/html': '<div style="color:#fff"><span style="color:#f00">**roh**</span></div>' })
  await expect.poll(() => inhalt(p, url)).toBe('**roh**')
})

test('Text: Bild einfügen, ziehen und auswählen', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Bilder')
  await setze(p, 'Davor')
  await p.keyboard.press('ControlOrMeta+End')
  await fuege(p, { 'text/html': '<img src="https://example.org/x.png">' }, PNG)
  await expect.poll(() => inhalt(p, url)).toMatch(/^Davor\n\n!\[Bild\]\(http:\/\/localhost:\d+\/media\/[0-9a-f]{40}\.png\)$/)
  await p.locator('#txbild').setInputFiles({ name: 'Foto [Hof].png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') })
  await expect.poll(() => inhalt(p, url)).toMatch(/!\[Foto {2}Hof\]\(/)
  await p.locator('.cm-content').evaluate((el, b) => {
    const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], 'Skizze.png', { type: 'image/png' }))
    const r = el.getBoundingClientRect()
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 40 }))
  }, PNG)
  await expect.poll(() => inhalt(p, url)).toMatch(/!\[Skizze\]\(/)
  await modus(p, 'Nur lesen')
  await expect(p.locator('.preview-pane img')).toHaveCount(3)
  await expect.poll(() => p.locator('.preview-pane img').first().evaluate(i => i.naturalWidth)).toBe(1)
})

test('Text: Aufgaben in der Vorschau abhaken, Fußnoten springen', async ({ person }) => {
  const a = await person(); const b = await person()
  const url = await createDoc(a, 'text', 'Aufgaben')
  await setze(a, '- [ ] Milch\n- [x] Brot\n\n```\n- [ ] Code\n```\n\nSatz[^1].\n\n[^1]: Erklärung')
  await b.goto(url)
  for (const p of [a, b]) await modus(p, 'Nur lesen')
  const milch = p => p.getByRole('checkbox', { name: 'Milch' })
  await expect(milch(b)).not.toBeChecked()
  await milch(a).focus(); await a.keyboard.press('Space')
  await expect(milch(b)).toBeChecked()
  await expect(milch(a)).toBeFocused()
  await b.getByRole('checkbox', { name: 'Brot' }).click()
  await expect.poll(() => inhalt(a, url)).toContain('- [x] Milch\n- [ ] Brot\n\n```\n- [ ] Code')
  await a.getByRole('link', { name: 'Fußnote 1', exact: true }).click()
  await expect(a.locator('#fn-1')).toBeFocused()
  await expect(a.locator('#fn-1')).toContainText('Erklärung')
})

test('Text: Tab in Liste und Tabelle, Enter beendet die Liste, Formate sind zu sehen', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Tasten')
  await setze(p, '- eins')
  await p.keyboard.press('ControlOrMeta+End')
  await p.keyboard.press('Enter'); await p.keyboard.type('zwei'); await p.keyboard.press('Tab')
  await expect.poll(() => inhalt(p, url)).toBe('- eins\n  - zwei')
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('drei')
  await expect.poll(() => inhalt(p, url)).toBe('- eins\n- zwei\n\ndrei')
  await modus(p, 'Markdown-Quelltext')
  await setze(p, '| A | B |\n| --- | --- |\n| 1 | 2 |')
  await p.keyboard.press('ControlOrMeta+Home'); await p.keyboard.press('Tab'); await p.keyboard.type('Neu')
  await expect.poll(() => inhalt(p, url)).toBe('| A | Neu |\n| --- | --- |\n| 1 | 2 |')
  await setze(p, 'ein **fettes** Wort')
  await p.keyboard.press('ControlOrMeta+Home')
  const fett = p.getByRole('button', { name: 'Fett', exact: true })
  await expect(fett).toHaveAttribute('aria-pressed', 'false')
  for (let i = 0; i < 8; i++) await p.keyboard.press('ArrowRight')
  await expect(fett).toHaveAttribute('aria-pressed', 'true')
  // außerhalb verlässt Tab den Text
  await p.keyboard.press('Tab')
  await expect(p.locator('.cm-content')).not.toBeFocused()
  // Suche auf Deutsch
  await p.locator('.cm-content').click(); await p.keyboard.press('ControlOrMeta+f')
  await expect(p.getByRole('textbox', { name: 'Suchen' })).toBeVisible()
  await expect(p.getByRole('button', { name: 'Alle ersetzen' })).toBeVisible()
})

test('Text: als Word laden, Druckansicht', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Export')
  await setze(p, '# Kopf\n\nText')
  await expect.poll(() => inhalt(p, url)).toContain('Kopf')
  await p.locator('#emenu > summary').click()
  await expect(p.locator('#emenu').getByRole('link', { name: 'Herunterladen: PDF' })).toHaveAttribute('href', /\/export\.pdf$/)
  const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: /Word/ }).click()])
  expect(d.suggestedFilename()).toBe('Export.docx')
  // Ohne PDF-Dienst führt das Menü auf die Druckansicht; sie bleibt erreichbar
  await p.addInitScript(() => { window.print = () => { window.gedruckt = (window.gedruckt || 0) + 1 } })
  await p.goto(url + '/druck')
  await expect.poll(() => p.evaluate(() => window.gedruckt)).toBe(1)
  await expect(p.getByRole('heading', { name: 'Kopf' })).toBeVisible()
  await p.emulateMedia({ media: 'print' })
  await expect(p.locator('.druck-leiste')).toBeHidden()
})

test('Text am Handy: Blatt „Format“ und Vorschau', async ({ person }) => {
  const p = await person({ width: 390 })
  const url = await createDoc(p, 'text', 'Handy')
  await setze(p, 'Titel')
  await p.keyboard.press('ControlOrMeta+a')
  await p.getByRole('button', { name: 'Formate' }).click()
  const blatt = p.getByRole('dialog', { name: 'Format' })
  await expect(blatt.getByRole('button', { name: 'Text', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await blatt.getByRole('button', { name: 'Überschrift 1' }).click()
  await expect(blatt).toHaveCount(0)
  await expect.poll(() => inhalt(p, url)).toBe('# Titel')
  await p.getByRole('button', { name: 'Formate' }).click()
  await expect(blatt.getByRole('button', { name: 'Überschrift 1' })).toHaveAttribute('aria-pressed', 'true')
  await p.keyboard.press('Escape')
  await expect(blatt).toHaveCount(0)
  expect(await p.evaluate(() => { const z = document.querySelector('#ezeile'); return z.scrollWidth <= z.clientWidth })).toBe(true)
  await p.locator('.fmt-auge').click()
  await expect(p.getByRole('heading', { name: 'Titel' })).toBeVisible()
  await expect(p.locator('.fmtbar')).toBeHidden()
  await p.getByText('Weiterschreiben').click()
  await expect(p.locator('.cm-content')).toBeVisible()
})
