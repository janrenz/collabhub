// Vorschläge im Text: vorschlagen, annehmen, ablehnen, rückgängig; zwei Personen; Handy; Barrierefreiheit
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc as anlegen, modus, BASE } from './fixtures.mjs'
import { mcpClient } from '../test/helpers.mjs'

const createDoc = async (p, titel) => { const url = await anlegen(p, 'text', titel); await expect(p.locator('.cm-content')).toContainText(titel); return url }
const inhalt = async (p, url) => (await p.request.get(url + '/export.md')).text()
const ist = (p, url, soll) => expect.poll(() => inhalt(p, url), { timeout: 6000 }).toBe(soll)
const ed = p => p.locator('.cm-content')
async function setze (p, text) {
  await ed(p).focus(); await p.keyboard.press('ControlOrMeta+a')
  await ed(p).evaluate((el, t) => { const dt = new DataTransfer(); dt.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })) }, text)
}
async function waehle (p, text, imWeg = false) {
  await ed(p).focus()
  await ed(p).evaluate((el, [t, imWeg]) => { const w = document.createTreeWalker(el, 4); let k; while ((k = w.nextNode())) { const i = k.data.indexOf(t); if (i >= 0 && !!k.parentElement.closest('del') === imWeg) { const s = getSelection(); s.removeAllRanges(); const r = document.createRange(); r.setStart(k, i); r.setEnd(k, i + t.length); s.addRange(r); return } } throw new Error('nicht im Text: ' + t) }, [text, imWeg])
  await p.waitForTimeout(60)
}
const TEXT = '# Brief\n\nWir treffen uns um 8:15 Uhr. Bitte unbedingt beachten!\n\n- Heft\n- Stift'
const zahl = (p, n) => expect(p.locator('#ccount')).toHaveText(n ? String(n) : '')
const karte = (p, t) => p.locator('.vs-karte', { hasText: t })

test('Vorschlagen: Text bleibt, Karten, annehmen, ablehnen, alle, rückgängig', async ({ person }) => {
  const p = await person(); const url = await createDoc(p, 'Vorschlag')
  await setze(p, TEXT); await ist(p, url, TEXT)
  await modus(p, 'Vorschlagen')
  await waehle(p, '8:15'); await p.keyboard.type('8:30')
  await waehle(p, ' Bitte unbedingt beachten!'); await p.keyboard.press('Backspace')
  await p.waitForTimeout(700) // eigener Schritt für „Rückgängig“
  await ed(p).focus(); await p.keyboard.press('ControlOrMeta+End'); await p.keyboard.press('Enter'); await p.keyboard.type('Jacke')
  await zahl(p, 3); expect(await inhalt(p, url)).toBe(TEXT)
  // Rückgängig nimmt nur den eigenen Entwurf zurück
  await p.keyboard.press('ControlOrMeta+z'); await zahl(p, 2); await p.keyboard.press('ControlOrMeta+Shift+Z'); await zahl(p, 3)
  await modus(p, 'Bearbeiten')
  await expect(ed(p).locator('del')).toHaveText(['8:15', 'Bitte unbedingt beachten!']); await expect(ed(p).locator('ins').first()).toHaveText('8:30')
  await ed(p).locator('ins', { hasText: '8:30' }).click()
  await expect(p.locator('.vs-karte.vs-an')).toContainText('8:30'); await expect(p.locator('.vs h3')).toHaveText('3 Vorschläge')
  const axe = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze(); expect(axe.violations.map(v => v.id + ' ' + v.nodes.map(n => n.target).join(' '))).toEqual([])
  await karte(p, '8:30').getByRole('button', { name: 'Annehmen' }).click()
  await ist(p, url, TEXT.replace('8:15', '8:30')); await zahl(p, 2)
  await karte(p, 'Bitte').getByRole('button', { name: 'Zurückziehen' }).click(); await zahl(p, 1); await ist(p, url, TEXT.replace('8:15', '8:30'))
  await p.getByRole('button', { name: 'Rückgängig machen' }).click(); await zahl(p, 2)
  await p.getByRole('button', { name: 'Alle annehmen' }).click()
  const fertig = '# Brief\n\nWir treffen uns um 8:30 Uhr.\n\n- Heft\n- Stift\n- Jacke'
  await ist(p, url, fertig); await expect(p.locator('.vs-fertig')).toContainText('2 Vorschläge angenommen'); await expect(p.locator('.vs-fertig')).toContainText('Der Stand davor liegt in den Versionen.')
  await p.getByRole('button', { name: 'Rückgängig machen' }).click(); await ist(p, url, TEXT.replace('8:15', '8:30')); await zahl(p, 2)
  // auch nach dem Neuladen passen die wiederhergestellten Vorschläge
  await p.reload(); await zahl(p, 2); await p.locator('[data-panel=comments]').click(); await expect(p.getByText('Passt nicht mehr')).toHaveCount(0)
  await p.getByRole('button', { name: 'Alle annehmen' }).click(); await ist(p, url, fertig)
  // Strg+Z nach dem Annehmen nimmt die Entscheidung zurück
  await ed(p).focus(); await p.keyboard.press('ControlOrMeta+z'); await ist(p, url, TEXT.replace('8:15', '8:30'))
})

test('Zwei Personen: eine schlägt vor, die andere schreibt weiter und entscheidet', async ({ person }) => {
  const a = await person(); const url = await createDoc(a, 'Zu zweit'); await setze(a, TEXT); await ist(a, url, TEXT)
  const b = await person(); await b.goto(url); await expect(ed(b)).toContainText('Stift')
  await modus(b, 'Vorschlagen'); await waehle(b, '8:15'); await b.keyboard.type('8:30'); await zahl(a, 1)
  // A ändert den Text davor und danach, B schreibt weiter an ihrem Entwurf
  await waehle(a, 'Wir'); await a.keyboard.type('Alle Kinder und wir'); await waehle(a, 'Stift'); await a.keyboard.type('Stifte')
  await expect(ed(b)).toContainText('Alle Kinder und wir'); await expect(ed(b)).toContainText('Stifte'); await expect(ed(b).locator('ins')).toHaveText('8:30')
  await waehle(b, 'Heft'); await b.keyboard.type('Block'); await zahl(a, 2)
  await a.locator('[data-panel=comments]').click()
  await karte(a, '8:30').getByRole('button', { name: 'Annehmen' }).click(); await zahl(b, 1)
  await expect(ed(b)).toContainText('um 8:30 Uhr'); await expect(ed(b).locator('ins')).toHaveText('Block')
  await karte(a, 'Block').getByRole('button', { name: /Zurückziehen|Ablehnen/ }).click(); await zahl(b, 0); await expect(ed(b)).toContainText('Heft'); await expect(ed(b).locator('ins')).toHaveCount(0)
  const soll = '# Brief\n\nAlle Kinder und wir treffen uns um 8:30 Uhr. Bitte unbedingt beachten!\n\n- Heft\n- Stifte'
  await ist(a, url, soll)
  // zwei Vorschläge an derselben Stelle: nur einer kann gelten
  await waehle(b, '8:30'); await b.keyboard.type('9:00'); await zahl(a, 1)
  await modus(a, 'Vorschlagen'); await waehle(a, 'um '); await a.keyboard.type('erst gegen '); await a.waitForTimeout(500)
  await modus(b, 'Bearbeiten'); await ist(b, url, soll)
  // geänderte Stelle: Vorschlag passt nicht mehr, nur ablehnen
  await waehle(b, '8:30', true); await b.keyboard.type('10:00'); await b.locator('[data-panel=comments]').click()
  await a.waitForTimeout(1200) // der offene Entwurf bei A hat sich inzwischen neu gespeichert
  await expect(ed(a)).toContainText('um 10:00 Uhr'); expect(await ed(a).textContent()).not.toContain('9:00'); await expect(karte(b, '10:00')).toHaveCount(0)
  await expect(karte(b, 'Passt nicht mehr').first().getByRole('button', { name: 'Entfernen' })).toBeVisible(); await expect(karte(b, 'Passt nicht mehr').first().getByRole('button', { name: 'Annehmen' })).toHaveCount(0)
})

test('Zwei Vorschläge an derselben Stelle: nur einer im Text, „Alle annehmen“ wählt nicht aus', async ({ person }) => {
  const p = await person(); const key = /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(await (await p.request.post('/keys', { form: { name: 'Jonas' }, headers: { origin: BASE() } })).text())[1]
  const mcp = mcpClient({ base: BASE() }, key); const id = (await mcp('create', { kind: 'text', title: 'Streit', markdown: TEXT })).json.id; const url = `/d/${id}`
  for (const [find, replace] of [['8:15 Uhr', '8:30 Uhr'], ['um 8:15 Uhr', 'gegen neun Uhr'], ['- Heft', '- Block']]) await mcp('suggest', { id, vorschlaege: [{ find, replace }] })
  await p.goto(url); await expect(ed(p).locator('ins')).toHaveText(['8:30', 'Block'])
  const mehrere = p.getByRole('button', { name: '2 Vorschläge an dieser Stelle, nächsten zeigen' })
  await mehrere.click(); await expect(ed(p).locator('ins')).toHaveText(['gegen neun', 'Block']); await expect(p.locator('.vs-karte.vs-an')).toContainText('Überschneidet sich mit einem zweiten Vorschlag von Jonas. Nur einer kann gelten.')
  await mehrere.focus(); await p.keyboard.press('Enter'); await expect(ed(p).locator('ins').first()).toHaveText('8:30')
  const axe = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze(); expect(axe.violations.map(v => v.id + ' ' + v.nodes.map(n => n.target).join(' '))).toEqual([])
  await p.getByRole('button', { name: 'Alle annehmen' }).click(); await ist(p, url, TEXT.replace('Heft', 'Block')); await zahl(p, 2)
  await expect(p.locator('.vs-fertig')).toContainText('1 Vorschlag angenommen'); await expect(p.locator('.vs-fertig')).toContainText('2 überschneiden sich, bitte einzeln entscheiden.'); await expect(p.getByRole('button', { name: 'Alle annehmen' })).toHaveCount(0)
  // einen annehmen: der andere passt nicht mehr; rückgängig: beide gelten wieder, auch nach dem Neuladen
  await karte(p, '8:30').getByRole('button', { name: 'Annehmen' }).click(); await expect(p.locator('.vs-karte')).toContainText('Passt nicht mehr, weil die Stelle inzwischen geändert wurde.')
  await p.getByRole('button', { name: 'Rückgängig machen' }).click(); await expect(mehrere).toBeVisible(); await p.waitForTimeout(400)
  await p.reload(); await expect(mehrere).toBeVisible(); await zahl(p, 2)
  await p.locator('[data-panel=comments]').click(); await p.getByRole('button', { name: 'Alle ablehnen' }).click(); await zahl(p, 0); await ist(p, url, TEXT.replace('Heft', 'Block'))
})

test('Neu laden im Modus „Vorschlagen“: der Entwurf ist wieder da; Tabelle und Quelltext', async ({ person }) => {
  const p = await person(); const url = await createDoc(p, 'Entwurf'); const T = 'Hallo Welt\n\n| A | B |\n| --- | --- |\n| eins | zwei |\n\nEnde'
  await setze(p, T); await ist(p, url, T); await modus(p, 'Vorschlagen')
  await waehle(p, 'Welt'); await p.keyboard.type('Leute'); await ed(p).locator('.lv-tabelle td').first().click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('drei'); await zahl(p, 2)
  await p.reload(); await expect(ed(p)).toContainText('Leute'); await expect(ed(p).locator('.lv-tabelle textarea').nth(2)).toHaveValue('drei'); await zahl(p, 2); expect(await inhalt(p, url)).toBe(T)
  await waehle(p, 'Leute'); await p.keyboard.type('Leser'); await p.locator('[data-panel=comments]').click(); await expect(karte(p, 'Leser')).toBeVisible(); await zahl(p, 2)
  await modus(p, 'Markdown-Quelltext'); await expect(ed(p).locator('del').first()).toHaveText('Welt'); expect(await inhalt(p, url)).toBe(T)
  await p.getByRole('button', { name: 'Alle annehmen' }).click(); await ist(p, url, T.replace('Welt', 'Leser').replace('eins', 'drei'))
})

test('Handy: Vorschläge nacheinander im Blatt unten', async ({ person }) => {
  const p = await person({ width: 390 }); const url = await createDoc(p, 'Handy'); await setze(p, TEXT); await ist(p, url, TEXT)
  await p.getByRole('button', { name: 'Formate' }).click(); await p.getByRole('button', { name: 'Vorschlagen' }).click(); await expect(p.getByText('Du schlägst vor.')).toBeVisible()
  await waehle(p, '8:15'); await p.keyboard.type('8:30'); await waehle(p, 'Heft'); await p.keyboard.type('Block'); await zahl(p, 2)
  await p.getByRole('button', { name: 'Fertig' }).click(); await ed(p).locator('ins', { hasText: '8:30' }).click()
  const blatt = p.getByRole('region', { name: 'Vorschläge' }); await expect(blatt.getByRole('heading')).toHaveText('Vorschlag 1 von 2')
  const axe = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze(); expect(axe.violations.map(v => v.id + ' ' + v.nodes.map(n => n.target).join(' '))).toEqual([])
  await blatt.getByRole('button', { name: 'Nächster Vorschlag' }).click(); await expect(blatt).toContainText('Block'); await blatt.getByRole('button', { name: 'Annehmen' }).click()
  await expect(blatt.getByRole('heading')).toHaveText('Vorschlag 1 von 1'); await blatt.getByRole('button', { name: 'Annehmen' }).click(); await expect(blatt).toBeHidden()
  await ist(p, url, TEXT.replace('8:15', '8:30').replace('Heft', 'Block'))
})
