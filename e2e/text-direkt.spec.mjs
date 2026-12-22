// Direkt im fertigen Text schreiben: Tippen, Löschen, Bausteine. Geprüft wird, was gespeichert wird.
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc as anlegen, modus } from './fixtures.mjs'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
// erst tippen, wenn der Anfangstext (die Überschrift) vom Server da ist
const createDoc = async (p, art, titel) => { const url = await anlegen(p, art, titel); await expect(p.locator('.cm-content')).toContainText(titel); return url }
const inhalt = async (p, url) => (await p.request.get(url + '/export.md')).text()
const ist = (p, url, soll) => expect.poll(() => inhalt(p, url), { timeout: 6000 }).toBe(soll)
const ed = p => p.locator('.cm-content')
const taste = async (p, ...k) => { for (const x of k) await p.keyboard.press(x) }
async function setze (p, text) {
  await ed(p).focus(); await p.keyboard.press('ControlOrMeta+a')
  await ed(p).evaluate((el, t) => { const dt = new DataTransfer(); dt.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })) }, text)
}
const oben = async p => { await ed(p).focus(); await p.keyboard.press('ControlOrMeta+Home') }
const sichtbar = p => ed(p).evaluate(e => { const k = e.cloneNode(true); k.querySelectorAll('[class*="cm-ySelection"], textarea').forEach(x => x.remove()); return [...k.querySelectorAll('.cm-line')].map(l => l.textContent.replace(/[\u2060\u200b]/g, '')).filter(Boolean).join('|') })

test('Direkt schreiben: Absätze, Überschrift, Liste, Fett ohne sichtbare Zeichen', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Direkt')
  await setze(p, 'x'); await taste(p, 'Backspace')
  await p.keyboard.type('# Titel'); await taste(p, 'Enter')
  await p.keyboard.type('Erster Satz'); await taste(p, 'Enter')
  await p.keyboard.type('- eins'); await taste(p, 'Enter'); await p.keyboard.type('zwei'); await taste(p, 'Enter', 'Enter')
  await p.keyboard.type('Das ist '); await taste(p, 'ControlOrMeta+b'); await expect(p.getByRole('button', { name: 'Fett', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await p.keyboard.type('sehr wichtig'); await taste(p, 'ControlOrMeta+b'); await p.keyboard.type(' heute.')
  await ist(p, url, '# Titel\n\nErster Satz\n\n- eins\n- zwei\n\nDas ist **sehr wichtig** heute.')
  expect(await sichtbar(p)).toBe('Titel|Erster Satz|•eins|•zwei|Das ist sehr wichtig heute.')
  // Umbruch im Absatz und Enter mitten im Fetten
  await setze(p, 'aa **bold** bb'); await oben(p); for (let i = 0; i < 6; i++) await taste(p, 'ArrowRight')
  await taste(p, 'Enter')
  await expect.poll(() => inhalt(p, url)).toMatch(/^aa \*\*b(o)?\*\*\n\n\*\*(o)?ld\*\* bb$/)
  await setze(p, 'eins'); await taste(p, 'ControlOrMeta+End', 'Shift+Enter'); await p.keyboard.type('zwei')
  await ist(p, url, 'eins\\\nzwei')
  expect(await sichtbar(p)).toBe('eins|zwei')
})

test('Direkt schreiben: Löschen lässt keine Zeichen zurück', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Löschen')
  // Rücktaste am Anfang: Überschrift und Punkt werden normaler Text
  await setze(p, '# Titel\n\nText'); await oben(p); await taste(p, 'Backspace'); await ist(p, url, 'Titel\n\nText')
  await setze(p, '- a\n- b'); await taste(p, 'ControlOrMeta+End', 'Home', 'Backspace'); await ist(p, url, '- a\n\nb')
  // Absätze verbinden
  await setze(p, 'eins\n\nzwei'); await taste(p, 'ControlOrMeta+End', 'Home', 'Backspace'); await ist(p, url, 'einszwei')
  await setze(p, 'eins\n\n## zwei'); await oben(p); await taste(p, 'End', 'Delete'); await ist(p, url, 'einszwei')
  // Fettes Wort bis zum letzten Zeichen löschen und neu tippen
  await setze(p, 'ein **ab**'); await taste(p, 'ControlOrMeta+End', 'Backspace'); await ist(p, url, 'ein **a**')
  await taste(p, 'Backspace'); await ist(p, url, 'ein ')
  await p.keyboard.type('neu'); await ist(p, url, 'ein **neu**')
  // Leerzeichen im Fetten
  await p.keyboard.type(' und mehr'); await ist(p, url, 'ein **neu und mehr**')
  // Zitat verlassen
  await setze(p, '> Zitat'); await taste(p, 'ControlOrMeta+End', 'Enter'); await p.keyboard.type('zwei'); await ist(p, url, '> Zitat\n>\n> zwei')
  await taste(p, 'Enter', 'Enter'); await p.keyboard.type('raus'); await ist(p, url, '> Zitat\n>\n> zwei\n\nraus')
})

test('Tabelle: Zellen direkt bearbeiten, Zeile, Spalte, Ausrichten, Tasten', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Tabelle')
  await setze(p, 'Vor\n\n| Tag | Ort |\n| --- | --- |\n| Mo | **Aula** |\n\nNach')
  const t = p.locator('.lv-tabelle')
  await expect(t.locator('strong')).toHaveText('Aula')
  await t.locator('td').first().click(); await taste(p, 'End'); await p.keyboard.type('ntag | früh')
  await expect.poll(() => inhalt(p, url)).toContain('| Montag \\| früh | **Aula** |')
  await taste(p, 'Tab'); await p.keyboard.type('Hof'); await taste(p, 'Tab'); await p.keyboard.type('Di')
  await expect.poll(() => inhalt(p, url)).toContain('| Hof |\n| Di |  |\n\nNach')
  await t.getByRole('button', { name: 'Spalte', exact: true }).click(); await p.keyboard.type('Neu')
  await expect.poll(() => inhalt(p, url)).toContain('| Tag |  | Ort |\n| --- | --- | --- |\n')
  await expect.poll(() => inhalt(p, url)).toContain('| Di | Neu |  |')
  await t.locator('summary', { hasText: 'Ausrichten' }).click(); await t.getByRole('button', { name: 'Rechts' }).click()
  await expect.poll(() => inhalt(p, url)).toContain('| --- | ---: | --- |')
  await t.locator('summary[aria-label="Löschen"]').click(); await t.getByRole('button', { name: 'Zeile löschen' }).click()
  await expect.poll(() => inhalt(p, url)).not.toContain('Di')
  await t.locator('summary[aria-label="Löschen"]').click(); await t.getByRole('button', { name: 'Spalte löschen' }).click()
  await expect.poll(() => inhalt(p, url)).toContain('| Tag | Ort |\n| --- | --- |')
  // Pfeile führen hinein und hinaus
  await taste(p, 'Escape'); await expect(ed(p)).toBeFocused(); await p.keyboard.type('X'); await expect.poll(() => inhalt(p, url)).toMatch(/\n\nXNach$/)
  await taste(p, 'ArrowUp'); await expect(t.locator('textarea:focus')).toHaveCount(1)
  await taste(p, 'ArrowUp', 'ArrowUp'); await expect(ed(p)).toBeFocused(); await p.keyboard.type('Y'); await expect.poll(() => inhalt(p, url)).toMatch(/^VorY\n\n\|/)
  // Tippen direkt hinter der Tabelle zerstört sie nicht; Rücktaste danach wählt die Tabelle
  await taste(p, 'ControlOrMeta+End', 'Home', 'Backspace'); await expect(t.locator('textarea:focus')).toHaveCount(1)
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(r.violations.map(x => `${x.id}: ${x.nodes[0]?.target}`)).toEqual([])
  await t.locator('summary[aria-label="Löschen"]').click(); await t.getByRole('button', { name: 'Tabelle löschen' }).click()
  await ist(p, url, 'VorY\n\nXNach')
})

test('Zwei Personen in derselben Tabelle', async ({ person }) => {
  const a = await person(); const b = await person()
  const url = await createDoc(a, 'text', 'Zu zweit')
  await setze(a, '| A | B |\n| --- | --- |\n| 1 | 2 |'); await b.goto(url)
  await expect(b.locator('.lv-tabelle td')).toHaveCount(2)
  await a.locator('.lv-tabelle td').first().click(); await b.locator('.lv-tabelle td').nth(1).click()
  await Promise.all([a.keyboard.type('abcdef', { delay: 30 }), b.keyboard.type('uvwxyz', { delay: 30 })])
  await ist(a, url, '| A | B |\n| --- | --- |\n| 1abcdef | 2uvwxyz |')
  await expect(a.locator('.lv-tabelle textarea:focus')).toHaveValue('1abcdef')
  await a.keyboard.press('ControlOrMeta+z'); await expect.poll(() => inhalt(a, url)).toContain('2uvwxyz')
  await expect.poll(() => inhalt(a, url)).not.toContain('abcdef')
})

test('„/“-Menü, Bild mit Größe und Beschreibung, falsches Format', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Bild')
  await setze(p, 'Text'); await taste(p, 'ControlOrMeta+End', 'Enter'); await p.keyboard.type('/')
  const menue = p.locator('.lv-ac [role=option]')
  await expect(menue.first()).toContainText('Überschrift 1')
  await p.keyboard.type('zit'); await expect(menue).toHaveCount(1); await taste(p, 'Enter'); await p.keyboard.type('Zitat')
  await ist(p, url, 'Text\n\n> Zitat')
  await taste(p, 'Enter', 'Enter'); await p.keyboard.type('/'); await expect(menue.first()).toBeVisible(); await taste(p, 'Escape'); await expect(menue).toHaveCount(0); await ist(p, url, 'Text\n\n> Zitat\n\n/')
  await setze(p, 'Davor'); await taste(p, 'ControlOrMeta+End')
  await p.locator('#txbild').setInputFiles({ name: 'Hof.heic', mimeType: 'image/heic', buffer: Buffer.from('x') })
  await expect(p.getByRole('alert')).toHaveText('Hof.heic wurde nicht eingefügt'); await p.getByRole('button', { name: 'Meldung schließen' }).click(); await expect(p.getByRole('alert')).toHaveCount(0)
  await p.locator('#txbild').setInputFiles({ name: 'Hof.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') })
  const bild = p.locator('.lv-bild'); await expect(bild.locator('.lv-rahmen')).toBeFocused()
  await bild.getByRole('button', { name: 'Klein' }).click(); await expect.poll(() => inhalt(p, url)).toMatch(/^Davor\n\n!\[Hof\]\(\S+\.png#klein\)$/)
  await bild.getByRole('button', { name: /beschreiben/ }).click()
  await p.getByRole('dialog', { name: 'Bild beschreiben' }).getByLabel('Beschreibung').fill('Der [Schul]hof'); await p.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(bild.locator('img')).toHaveAttribute('alt', 'Der [Schul]hof')
  await expect(bild.locator('.lv-rahmen')).toBeFocused(); await taste(p, 'Enter'); await p.keyboard.type('Danach')
  await expect.poll(() => inhalt(p, url)).toMatch(/#klein\)\n\nDanach$/)
  await taste(p, 'Home', 'Backspace'); await expect(bild.locator('.lv-rahmen')).toBeFocused(); await taste(p, 'Delete')
  await ist(p, url, 'Davor\n\nDanach')
})

test('Link, Formel und Codeblock: anlegen, ändern, verlassen', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Mehr')
  await setze(p, 'Siehe hier'); await taste(p, 'ControlOrMeta+End', 'Shift+ControlOrMeta+ArrowLeft'.replace('ControlOrMeta', process.platform === 'darwin' ? 'Alt' : 'Control'), 'ControlOrMeta+k')
  const dlg = p.getByRole('dialog'); await expect(dlg.getByLabel('Text')).toHaveValue('hier'); await dlg.getByLabel('Adresse').fill('example.org/a_(b)'); await taste(p, 'Enter')
  await ist(p, url, 'Siehe [hier](https://example.org/a_%28b%29)')
  await p.locator('.lv-link').click(); await p.getByRole('button', { name: 'Link entfernen' }).click(); await ist(p, url, 'Siehe hier')
  await setze(p, 'x'); await taste(p, 'ControlOrMeta+End', 'Enter'); await p.keyboard.type('/formel'); await taste(p, 'Enter')
  await expect(p.getByRole('dialog', { name: 'Formel' }).locator('math')).toBeVisible(); await p.getByLabel('LaTeX').fill('\\frac{1}{2}'); await p.getByRole('button', { name: 'Übernehmen' }).click()
  await expect.poll(() => inhalt(p, url)).toMatch(/^x\n\n\$\$\n\\frac\{1\}\{2\}\n\$\$/); await expect(p.locator('.lv-block mfrac')).toBeVisible()
  await setze(p, '```\ncode\n```'); await oben(p); await taste(p, 'ArrowDown', 'End', 'Enter', 'Enter'); await p.keyboard.type('danach')
  await ist(p, url, '```\ncode\n```\n\ndanach')
})

test('Modus: Nur lesen und Markdown-Quelltext; Kopieren nimmt das Format mit', async ({ person }) => {
  const p = await person()
  const url = await createDoc(p, 'text', 'Modus')
  await setze(p, 'Ein **Wort**')
  await modus(p, 'Markdown-Quelltext'); await expect(ed(p)).toContainText('**Wort**')
  await modus(p, 'Nur lesen'); await expect(ed(p)).toBeHidden(); await expect(p.locator('.preview-pane strong')).toHaveText('Wort')
  await modus(p, 'Bearbeiten'); await expect(ed(p)).not.toContainText('**')
  const html = await ed(p).evaluate(el => { const dt = new DataTransfer(); el.focus(); document.execCommand('selectAll'); return new Promise(resolve => setTimeout(() => { el.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true })); resolve([dt.getData('text/html'), dt.getData('text/plain')]) }, 50)) })
  expect(html[0]).toContain('<strong>Wort</strong>'); expect(html[1]).toBe('Ein **Wort**')
  await taste(p, 'ControlOrMeta+End', 'Enter')
  await ed(p).evaluate((el, h) => { const dt = new DataTransfer(); dt.setData('text/html', h); dt.setData('text/plain', 'x'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })) }, html[0])
  await ist(p, url, 'Ein **Wort**\n\nEin **Wort**')
})
