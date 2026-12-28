// Transkript: gemeinsam zuordnen und korrigieren, während ein Programm mitschreibt
import { test, expect, createDoc, BASE } from './fixtures.mjs'
import { session, mcpClient } from '../test/helpers.mjs'

const programm = async () => { const s = await session({ base: BASE() }); return mcpClient({ base: BASE() }, await s.agentKey('Mitschrift')) }
const add = (segment, speaker, text, start) => ({ op: 'add', segment, speaker, text, start, end: start + 4 })
const zeile = (p, text) => p.locator('.tk-z', { hasText: text })
const bereit = p => expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')

test('Zwei Personen korrigieren, das Programm schreibt weiter und überschreibt nichts', async ({ person }) => {
  const mcp = await programm(); const p = await person()
  await createDoc(p, 'transkript', 'Teamrunde'); await bereit(p)
  await expect(p.getByText('Noch keine Mitschrift.')).toBeVisible()
  const id = new URL(p.url()).pathname.split('/').pop()
  await mcp('transkript_edit', { id, ops: [add('1', 'S1', 'Willkommen zur Runde', 0), add('2', 'S2', 'Danke, ich habe das Budge dabei', 5), { op: 'speaker', speaker: 'S1', suggestion: 'Anna' }] })
  const q = await person(); await q.goto(`/d/${id}`); await bereit(q)
  // Vorschlag bestätigen, die andere Person sieht den Namen
  await p.getByRole('button', { name: 'Ja, Stimme 1 ist Anna' }).click()
  await expect(zeile(q, 'Willkommen').getByRole('button', { name: /^Anna/ })).toBeVisible()
  await q.getByRole('combobox', { name: 'Name von Stimme 2' }).fill('Bert'); await q.keyboard.press('Enter')
  await expect(zeile(p, 'Budge').getByRole('button', { name: /^Bert/ })).toBeVisible()
  // Text korrigieren, während im selben Moment Neues kommt
  await zeile(p, 'Budge').locator('.tk-x').click()
  const feld = p.getByRole('textbox', { name: /^Text von Bert/ })
  await feld.fill('Danke, ich habe das Budget')
  await mcp('transkript_edit', { id, ops: [add('2', 'S2', 'Danke ich hab das Bad geh dabei', 5), add('3', 'S1', 'Sehr gut', 10)] })
  await expect(zeile(p, 'Sehr gut')).toBeVisible()
  await expect(feld).toBeFocused(); await p.keyboard.type(' dabei')
  await p.keyboard.press('Enter')
  await expect(zeile(q, 'Danke, ich habe das Budget dabei')).toBeVisible()
  const k = await mcp('transkript_corrections', { id })
  expect(k.json.korrekturen).toEqual([{ segment: '2', start: 5, text: 'Danke, ich habe das Budget dabei' }])
})

test('Teilen, andere Stimme, löschen, rückgängig, filtern, Fassung ansehen', async ({ person }) => {
  const mcp = await programm(); const p = await person()
  await createDoc(p, 'transkript', 'Teilen'); await bereit(p)
  const id = new URL(p.url()).pathname.split('/').pop()
  await mcp('transkript_edit', { id, ops: [add('1', 'S1', 'Wer macht das? Ich mache das.', 0), add('2', 'S1', 'Ähm', 6), { op: 'speaker', speaker: 'S1', name: 'Anna' }] })
  await zeile(p, 'Wer macht').locator('.tk-x').press('Enter')
  await p.getByRole('textbox', { name: /^Text von Anna/ }).evaluate(t => t.setSelectionRange(14, 14))
  await p.getByRole('button', { name: 'Hier teilen' }).click()
  const wahl = p.getByRole('dialog', { name: 'Wer spricht hier?' })
  await wahl.getByRole('combobox', { name: 'Andere Person' }).fill('Bert'); await p.keyboard.press('Enter')
  await expect(zeile(p, 'Ich mache das.').getByRole('button', { name: /^Bert/ })).toBeVisible()
  await expect(zeile(p, 'Wer macht das?').getByRole('button', { name: /^Anna/ })).toBeVisible()
  await zeile(p, 'Ähm').locator('.tk-x').click(); await p.getByRole('button', { name: 'Löschen' }).click()
  await expect(zeile(p, 'Ähm')).toHaveCount(0)
  await p.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(zeile(p, 'Ähm')).toBeVisible()
  await p.getByLabel('Abschnitte zeigen von').selectOption('Bert')
  await expect(p.locator('.tk-z')).toHaveCount(1)
  // Kommentar hängt am Abschnitt
  await zeile(p, 'Ich mache das.').locator('.tk-x').click(); await p.getByRole('button', { name: 'Kommentieren' }).first().click()
  await p.getByLabel('Kommentar', { exact: true }).fill('Bis wann?'); await p.locator('#cform button').click()
  await expect(p.locator('#clist')).toContainText('Bert: Ich mache das.')
  await mcp('transkript_edit', { id, ops: [{ op: 'update', segment: '2', text: 'Also' }] })
  await p.goto(`/d/${id}/fassung/2`) // 1 ist das leere Transkript vom Anlegen
  await expect(p.locator('.pub-tk')).toContainText('Anna')
})

test('Teams-Untertitel importieren; HTML im Text bleibt Text', async ({ person }) => {
  const p = await person(); await p.goto('/assets')
  await p.setInputFiles('input[type=file]', { name: 'Sitzung.vtt', mimeType: 'text/vtt', buffer: Buffer.from('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n<v Anna Beispiel>Hallo &lt;img src=x onerror=alert(1)&gt;</v>\n') })
  await p.waitForURL(/\/d\//); await bereit(p)
  await expect(zeile(p, 'Hallo <img src=x onerror=alert(1)>').getByRole('button', { name: /^Anna Beispiel/ })).toBeVisible()
  await expect(p.locator('.tk-lauf img')).toHaveCount(0)
})
