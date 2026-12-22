// Vorlage FWU: Nummern und Kapitel füllen sich beim Anzeigen; wer die Folie bearbeitet, speichert trotzdem nur den Platzhalter
import { test, expect, BASE } from './fixtures.mjs'
import { mcpClient } from '../test/helpers.mjs'

test('Präsentation FWU: Folie bearbeiten lässt die automatischen Felder automatisch, Auswahl zeigt die neuen Layouts', async ({ person }) => {
  test.slow()
  const p = await person()
  const html = await (await p.request.post('/keys', { form: { name: 'FWU-Test' }, headers: { origin: BASE() } })).text()
  const mcp = mcpClient({ base: BASE() }, /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(html)[1])
  const r = await mcp('create', { kind: 'presenton', title: 'Automatik', vorlage: 'fwu', folien: [{ layout: 'inhalt' }, { layout: 'kapitel', content: { kapitel: { kapitel_titel: 'Eins' } } }] })
  expect(r.isError, r.text).toBeFalsy()
  await p.goto(`/d/${r.json.id}`)
  await expect(p.locator('.pres-stage[data-ready] canvas').first()).toBeVisible({ timeout: 30_000 })
  const box = await p.locator('.pres-stage').boundingBox()
  await p.mouse.dblclick(box.x + box.width * 0.25, box.y + box.height * 0.13)
  await expect(p.locator('.pres-stage .ProseMirror-focused, .pres-engine .ProseMirror-focused').first()).toBeVisible()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.type('Neuer Titel')
  await p.locator('textarea').first().click()
  const folie = async () => JSON.stringify((await (await p.request.get(`/d/${r.json.id}/export.json`)).json()).slides[0].ui)
  await expect.poll(folie).toContain('Neuer Titel')
  const ui = await folie()
  expect(ui).toContain('"text":"Kapitel"'); expect(ui).toContain('"text":"01"'); expect(ui).not.toContain('\u2060')
  await p.getByRole('button', { name: 'Layout wechseln' }).first().click()
  for (const n of ['Kapitel mit Bild', 'Inhaltsverzeichnis', 'Text mit Quellen', 'Galerie', 'Bild und Text', 'Bild mit Textbox']) await expect(p.locator('.pres-dlg').getByRole('button', { name: n, exact: true })).toBeVisible()
})
