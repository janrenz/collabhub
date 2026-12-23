// Präsentation (Presenton-Vorlagen): Editor lädt nach, Text auf der Folie bearbeiten, Folien anlegen, Notizen,
// Rasteransicht, Vorlage wechseln, Präsentieren, PowerPoint-Export, Agent per MCP live
import { test, expect, createDoc, BASE } from './fixtures.mjs'
import fs from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { mcpClient } from '../test/helpers.mjs'

const agentKey = async (page, name) => {
  const html = await (await page.request.post('/keys', { form: { name }, headers: { origin: BASE() } })).text()
  return /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(html)[1]
}
const ready = async p => {
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  await expect(p.locator('.pres-stage[data-ready] canvas').first()).toBeVisible({ timeout: 30_000 })
}
const deck = (p, url) => p.evaluate(async u => (await fetch(u + '/export.json')).json(), url)

test('Präsentation: Text auf der Folie bearbeiten, Folie anlegen, Notizen bleiben nach dem Neuladen', async ({ person }) => {
  test.slow() // WebKit unter Linux (CI) zeichnet Konva-Folien langsam
  const p = await person()
  const url = await createDoc(p, 'presenton', `Präsentation ${Date.now()}`)
  await ready(p)
  await expect(p.locator('.pres-ri')).toHaveCount(1)
  // Miniatur erscheint (Bild aus Presentons Darstellung)
  await expect(p.locator('.pres-ri img:not([hidden])')).toHaveCount(1, { timeout: 20_000 })

  // Titel direkt auf der Folie bearbeiten (Presentons Texteditor)
  const box = await p.locator('.pres-stage').boundingBox()
  await p.mouse.dblclick(box.x + box.width * 0.62, box.y + box.height * 0.27)
  await expect(p.locator('.pres-stage .ProseMirror-focused, .pres-engine .ProseMirror-focused').first()).toBeVisible()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.type('Hallo Präsentation')
  await p.mouse.click(box.x + 10, box.y + box.height - 10)
  await expect.poll(async () => JSON.stringify(await deck(p, url)), { timeout: 10_000 }).toContain('Hallo Präsentation')

  // Neue Folie aus der Layout-Galerie
  await p.locator('#pres-add').click()
  await expect(p.locator('.pres-dlg')).toBeVisible()
  await p.locator('.pres-lay').nth(2).click()
  await expect(p.locator('.pres-ri')).toHaveCount(2)
  await p.fill('#pres-notes', 'Hier erzähle ich etwas.')
  await expect.poll(async () => (await deck(p, url)).slides?.[1]?.notes, { timeout: 10_000 }).toBe('Hier erzähle ich etwas.')

  // Rückgängig nimmt die neue Folie wieder weg (Fokus in der Leiste)
  await p.locator('.pres-ri .pres-thumb').nth(0).focus()
  await p.getByRole('button', { name: 'Rückgängig' }).click()
  await p.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(p.locator('.pres-ri')).toHaveCount(1)
  await p.getByRole('button', { name: 'Wiederholen' }).click()
  await p.getByRole('button', { name: 'Wiederholen' }).click()
  await expect(p.locator('.pres-ri')).toHaveCount(2)

  await p.reload()
  await ready(p)
  await expect(p.locator('.pres-ri')).toHaveCount(2)
  await p.locator('.pres-ri .pres-thumb').nth(1).click()
  await expect(p.locator('#pres-notes')).toHaveValue('Hier erzähle ich etwas.', { timeout: 20_000 })
})

test('Präsentation: Klick außerhalb der Folie übernimmt den bearbeiteten Text', async ({ person }) => {
  test.slow()
  const p = await person()
  const url = await createDoc(p, 'presenton', `Präsentation Klick ${Date.now()}`)
  await ready(p)
  await expect(p.locator('.pres-ri img:not([hidden])')).toHaveCount(1, { timeout: 20_000 })
  const box = await p.locator('.pres-stage').boundingBox()
  await p.mouse.dblclick(box.x + box.width * 0.62, box.y + box.height * 0.27)
  await expect(p.locator('.pres-stage .ProseMirror-focused, .pres-engine .ProseMirror-focused').first()).toBeVisible()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.type('Außerhalb geklickt')
  await p.locator('#pres-notes').click()
  await expect.poll(async () => JSON.stringify(await deck(p, url)), { timeout: 10_000 }).toContain('Außerhalb geklickt')
})

test('Präsentation: Raster, Vorlage wechseln, Präsentieren und PowerPoint-Export', async ({ person }) => {
  test.slow()
  const p = await person()
  const url = await createDoc(p, 'presenton', `Präsentation Export ${Date.now()}`)
  await ready(p)
  // Duplizieren per Leiste, dann Rasteransicht
  await p.getByRole('button', { name: 'Folie duplizieren' }).click()
  await expect(p.locator('.pres-ri')).toHaveCount(2)
  await p.locator('#pres-gridbtn').click()
  await expect(p.locator('.pres-gi')).toHaveCount(2)
  await expect(p.locator('.pres-stagewrap')).toBeHidden()
  await p.locator('#pres-gridbtn').click()
  await expect(p.locator('.pres-stagewrap')).toBeVisible()

  // Vorlage wechseln
  await expect(p.locator('#pres-tpl option[value="fwu"]')).toHaveCount(1)
  await p.selectOption('#pres-tpl', 'fwu')
  await expect.poll(async () => (await deck(p, url)).template, { timeout: 10_000 }).toBe('fwu')

  // Präsentieren ab der gewählten Folie: Folienbild im Vollbild, Esc beendet
  await p.locator('.pres-ri .pres-thumb').nth(0).click()
  await p.locator('#pres-present').click()
  await expect(p.locator('.pres-show .pres-slideimg')).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('.pres-show .pres-pnr')).toHaveText('1 / 2')
  await p.keyboard.press('ArrowRight')
  await expect(p.locator('.pres-show .pres-pnr')).toHaveText('2 / 2')
  await p.keyboard.press('Escape')
  await expect(p.locator('.pres-show')).toHaveCount(0)

  // Bild einfügen: landet unter /media, auf der Folie nur die Adresse
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8DwHwyBNIMDhAEA4+8H+dWgngAAAABJRU5ErkJggg==', 'base64')
  await p.getByRole('button', { name: 'Bild einfügen' }).click()
  await p.locator('.pres-einf [data-datei]').setInputFiles({ name: 'punkt.png', mimeType: 'image/png', buffer: png })
  await expect.poll(async () => JSON.stringify(await deck(p, url)), { timeout: 10_000 }).toMatch(/\/media\/[0-9a-f]{40}\.png/)

  // PowerPoint im Browser erzeugt
  await p.getByLabel('Weitere Aktionen').click()
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 40_000 }), p.locator('#pres-pptx').click()])
  expect(dl.suggestedFilename()).toMatch(/\.pptx$/)
})

test('Präsentation: Agent ändert per MCP, Mensch sieht es sofort', async ({ person }) => {
  const p = await person()
  const key = await agentKey(p, 'Folienagent')
  const url = await createDoc(p, 'presenton', `Präsentation Agent ${Date.now()}`)
  await ready(p)
  const id = url.split('/').pop()
  const mcp = mcpClient({ base: BASE() }, key)
  const t = await mcp('presenton_templates', { vorlage: 'general' })
  expect(t.isError, t.text).toBe(false)
  const layout = t.text.match(/"(title_description_bullet_points)"/)?.[1] || 'title_description_bullet_points'
  const r = await mcp('presenton_edit', { id, ops: [{ op: 'insert', layout, notes: 'vom Agenten' }] })
  expect(r.isError, r.text).toBe(false)
  await expect(p.locator('.pres-ri')).toHaveCount(2, { timeout: 10_000 })
  await p.locator('.pres-ri .pres-thumb').nth(1).click()
  await expect(p.locator('#pres-notes')).toHaveValue('vom Agenten')
})

test('Präsentation FWU: Datum auf der Titelfolie ist der heutige Tag, gespeichert bleibt der Platzhalter, PowerPoint bekommt ein Datumsfeld', async ({ person, colorScheme }) => {
  test.slow()
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, `Datum ${colorScheme} ${Date.now()}`))
  const c = await mcp('create', { kind: 'presenton', title: `Datum ${Date.now()}`, vorlage: 'fwu', folien: [{ layout: 'titel_orange', content: { titelblock: { praesentationstitel: 'Statusbericht', ueberzeile: 'AIS' } } }] })
  const url = `${BASE()}/d/${c.json.id}`
  await p.goto(url)
  await ready(p)
  // Titel bearbeiten: das eingesetzte Datum darf dabei nicht mitgespeichert werden
  const box = await p.locator('.pres-stage').boundingBox()
  await p.mouse.dblclick(box.x + box.width * 0.3, box.y + box.height * 0.5)
  await expect(p.locator('.pres-stage .ProseMirror-focused, .pres-engine .ProseMirror-focused').first()).toBeVisible()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.type('Neuer Titel')
  await p.mouse.click(box.x + 10, box.y + box.height - 10)
  await expect.poll(async () => JSON.stringify(await deck(p, url)), { timeout: 10_000 }).toContain('Neuer Titel')
  const j = JSON.stringify(await deck(p, url))
  expect(j).toContain('"text":"Datum"'); expect(j).not.toContain('\u2060')
  if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/pres-datum-${colorScheme}.png` })
  await p.getByLabel('Weitere Aktionen').click()
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), p.locator('#pres-pptx').click()])
  const xml = strFromU8(unzipSync(new Uint8Array(fs.readFileSync(await dl.path())))['ppt/slides/slide1.xml'])
  expect(xml).toMatch(/<a:fld [^>]*type="datetime1">[\s\S]*?<a:t>\d\d\.\d\d\.\d{4}<\/a:t><\/a:fld>/)
})

test('Präsentation FWU: „75 Jahre FWU“ ausblenden, offener Text bleibt, Logo bleibt gespeichert und kommt zurück', async ({ person, colorScheme }) => {
  test.slow()
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, `Jubiläum ${colorScheme} ${Date.now()}`))
  const c = await mcp('create', { kind: 'presenton', title: `Jubiläum ${Date.now()}`, vorlage: 'fwu', folien: [{ layout: 'titel_orange', content: { titelblock: { praesentationstitel: 'Statusbericht', ueberzeile: 'AIS' } } }] })
  const url = `${BASE()}/d/${c.json.id}`
  await p.goto(url)
  await ready(p)
  // Helle Bildpunkte unten links, wo das Logo steht (52,600 bis 162,682 auf der Folie)
  const hell = () => p.locator('.pres-stage').evaluate(st => {
    let n = 0
    for (const cv of st.querySelectorAll('canvas')) {
      const k = cv.width / 1280; if (!k || cv.height < 10) continue
      const d = cv.getContext('2d').getImageData(52 * k, 600 * k, 110 * k, 82 * k).data
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i + 2] > 180 && d[i + 2] < 248) n++ // Nude #fef3e9, nicht reines Weiß
    }
    return n
  })
  await expect.poll(hell, { timeout: 20_000 }).toBeGreaterThan(50)
  // Schalten, während Text offen ist: der Text wird übernommen
  const box = await p.locator('.pres-stage').boundingBox()
  await p.mouse.dblclick(box.x + box.width * 0.3, box.y + box.height * 0.5)
  await expect(p.locator('.pres-stage .ProseMirror-focused, .pres-engine .ProseMirror-focused').first()).toBeVisible()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.type('Neuer Titel')
  await p.getByLabel('Weitere Aktionen').click()
  if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/pres-75-menue-${colorScheme}.png` })
  await p.getByRole('button', { name: '75-Jahre-Logo ausblenden' }).click()
  await expect.poll(async () => (await deck(p, url)).jubilaeum).toBe(false)
  await expect.poll(hell).toBe(0)
  await expect.poll(async () => JSON.stringify(await deck(p, url))).toContain('Neuer Titel')
  // Ohne Logo weiterbearbeiten: gespeichert bleibt es
  await p.mouse.dblclick(box.x + box.width * 0.3, box.y + box.height * 0.5)
  await expect(p.locator('.pres-stage .ProseMirror-focused, .pres-engine .ProseMirror-focused').first()).toBeVisible()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.type('Zweiter Titel')
  await p.mouse.click(box.x + 10, box.y + box.height - 10)
  await expect.poll(async () => JSON.stringify(await deck(p, url)), { timeout: 10_000 }).toContain('Zweiter Titel')
  expect(JSON.stringify(await deck(p, url)).match(/75-jahre-hell/g)).toHaveLength(1)
  await expect.poll(hell).toBe(0)
  if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/pres-75-aus-${colorScheme}.png` })
  await p.getByLabel('Weitere Aktionen').click()
  await p.getByRole('button', { name: '75-Jahre-Logo einblenden' }).click()
  await expect.poll(hell, { timeout: 20_000 }).toBeGreaterThan(50)
  // Andere Vorlage: kein Eintrag im Menü
  await p.locator('#pres-tpl').selectOption('general')
  await expect(p.locator('#pres-jubi')).toHaveAttribute('hidden', '')
})

test('Präsentation: Klassifizierung wählen, steht auf der Folie, bei der zweiten Person und als Text in PowerPoint', async ({ person, colorScheme }) => {
  test.slow()
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, `Klasse ${colorScheme} ${Date.now()}`))
  const c = await mcp('create', { kind: 'presenton', title: `Statusbericht ${Date.now()}`, vorlage: 'fwu', folien: [{ layout: 'titel_orange', content: { titelblock: { praesentationstitel: 'Statusbericht', ueberzeile: 'AIS' } } }, { layout: 'inhalt' }] })
  const url = `${BASE()}/d/${c.json.id}`
  await p.goto(url); await ready(p)
  const q = await p.context().newPage(); await q.goto(url); await ready(q)
  await expect(p.locator('.klasse-marke')).toHaveCount(0)
  await p.locator('#ek-klasse button').click()
  const dlg = p.getByRole('dialog', { name: 'Klassifizierung' })
  await dlg.getByRole('radio', { name: /^Intern/ }).check()
  await dlg.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(p.locator('.pres-stage .klasse-marke')).toHaveText('Intern')
  await expect(p.locator('#ek-klasse')).toHaveText('Intern')
  await expect(q.locator('.pres-stage .klasse-marke')).toHaveText('Intern')
  await expect(q.locator('#ek-klasse')).toHaveText('Intern')
  await expect.poll(async () => (await deck(p, url)).klasse).toBe('intern')
  await q.close()
  // Schmal: derselbe Knopf in der Zeile „Folie 1 von 2“ über der Folie
  const breit = p.viewportSize()
  await p.setViewportSize({ width: 390, height: 844 })
  await expect(p.locator('.folienzeile #ek-klasse button')).toBeVisible()
  await p.setViewportSize(breit)
  await expect(p.locator('.ekopf #ek-klasse button')).toBeVisible()
  // Abbrechen ändert nichts
  await p.locator('#ek-klasse button').click()
  await dlg.getByRole('radio', { name: /^Vertraulich/ }).check()
  if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/pres-klasse-dlg-${colorScheme}.png` })
  await dlg.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(p.locator('.pres-stage .klasse-marke')).toHaveText('Intern')
  await p.locator('.pres-ri .pres-thumb').nth(1).click()
  await expect(p.locator('.pres-stage .klasse-marke')).toHaveText('Intern')
  await p.getByLabel('Weitere Aktionen').click()
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), p.locator('#pres-pptx').click()])
  const files = unzipSync(new Uint8Array(fs.readFileSync(await dl.path())))
  for (const n of [1, 2]) expect(strFromU8(files[`ppt/slides/slide${n}.xml`])).toContain('<a:t>Intern</a:t>')
  // an derselben Stelle wie im Editor (Titelfolie x = 293 px), nicht am Folienrand
  const xml = strFromU8(files['ppt/slides/slide1.xml']); const x = Number(/<a:off x="(\d+)"/.exec(xml.slice(xml.lastIndexOf('<p:sp>', xml.indexOf('<a:t>Intern'))))[1]) / 9525
  expect(Math.abs(x - 293)).toBeLessThan(3)
  if (process.env.SHOT_DIR) { fs.writeFileSync(`${process.env.SHOT_DIR}/pres-${colorScheme}.pptx`, fs.readFileSync(await dl.path())); await p.locator('#pres-present').click(); await expect(p.locator('.pres-slideimg:not([hidden])')).toBeVisible({ timeout: 30_000 }); await p.screenshot({ path: `${process.env.SHOT_DIR}/pres-klasse-show-${colorScheme}.png` }) }
})

test('Präsentation: öffentlicher Link zeigt die Folien ohne Anmeldung und lässt sich präsentieren', async ({ person, browser }) => {
  test.slow()
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, 'Redner'))
  const c = await mcp('create', { kind: 'presenton', title: `Öffentlich ${Date.now()}`, vorlage: 'fwu', folien: [
    { layout: 'titel_orange', content: { titelblock: { praesentationstitel: 'Photosynthese' } } },
    { layout: 'kapitel', content: {}, notes: 'nur für mich' },
    { layout: 'inhalt', content: { inhalt: { titel: 'Was passiert?', punkte: ['Licht', 'Wasser'] } } }
  ] })
  const id = c.json.id
  await mcp('presenton_edit', { id, ops: [{ op: 'set', nr: 2, hidden: true }], klasse: 'intern' })
  await p.goto(`/d/${id}?panel=share`)
  await p.locator('summary', { hasText: 'Öffentlichen Link anlegen' }).click()
  await p.locator('input[name=confirm]').check()
  await p.getByRole('button', { name: 'Öffentlichen Link anlegen' }).click()
  const link = await p.locator('#publink').inputValue()

  const anon = await browser.newContext({ viewport: { width: 390, height: 800 } })
  const errors = []
  const q = await anon.newPage()
  q.on('pageerror', e => errors.push(e.message))
  q.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) errors.push(m.text()) })
  q.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`) })
  await q.goto(link)
  const bilder = q.locator('.pub-folie img')
  await expect(bilder).toHaveCount(2, { timeout: 60_000 }) // die ausgeblendete fehlt
  await expect(bilder.first()).toHaveAttribute('alt', /^Folie 1: .*Photosynthese/)
  expect(await bilder.first().evaluate(i => i.decode().then(() => i.naturalWidth))).toBe(1920)
  expect(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await q.getByRole('button', { name: 'Präsentieren' }).click()
  await expect(q.locator('.present .pub-vollbild')).toHaveAttribute('alt', /Photosynthese/)
  await q.keyboard.press('ArrowRight')
  await expect(q.locator('.present .pub-vollbild')).toHaveAttribute('alt', /Was passiert\?/)
  await expect(q.locator('.present .pnr')).toHaveText('2 / 2')
  await q.keyboard.press('Escape')
  await expect(q.locator('.present')).toHaveCount(0)
  await anon.close()
  expect(errors).toEqual([])
})

test('Präsentation: Diagramm, Formel und Icon einfügen, Leisten deutsch, Icon tauschen', async ({ person }) => {
  test.slow()
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, 'Einfüger'))
  const id = (await mcp('create', { kind: 'presenton', title: `Einfügen ${Date.now()}`, vorlage: 'fwu', folien: [{ layout: 'inhalt', content: { inhalt: { titel: 'Zahlen' } } }] })).json.id
  await p.goto(`/d/${id}`)
  await ready(p)
  const text = async () => JSON.stringify((await deck(p, `/d/${id}`)).slides[0].ui)
  const oeffne = async reiter => {
    await p.locator('[data-ins=mehr]').click()
    await p.getByRole('tab', { name: reiter }).click()
    await expect(p.getByRole('tab', { name: reiter })).toHaveAttribute('aria-selected', 'true')
  }
  // Mitte des zuletzt eingefügten Elements anklicken (es liegt leicht versetzt), bis seine Leiste da ist
  const waehle = async knopf => expect(async () => {
    const b = await p.locator('.pres-stage').boundingBox()
    const { position: o, elements: [{ size: g }] } = (await deck(p, `/d/${id}`)).slides[0].ui.components.at(-1)
    await p.mouse.click(b.x + (o.x + g.width / 2) * b.width / 1280, b.y + (o.y + g.height / 2) * b.height / 720)
    await expect(p.getByRole('button', { name: knopf })).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 20_000 })

  // Diagramm: Vorschau erscheint, Klick fügt ein, Leiste und Datendialog sind deutsch
  await oeffne('Diagramm')
  await expect(p.locator('#einf-inhalt img:not([hidden])').first()).toBeVisible({ timeout: 30_000 })
  await p.locator('#einf-inhalt .pres-lay').first().click()
  await expect(p.locator('.pres-einf')).toHaveCount(0)
  await expect.poll(text, { timeout: 10_000 }).toContain('Teilnahme je Monat')
  await waehle('Diagrammdaten bearbeiten')
  await p.getByRole('button', { name: 'Diagrammdaten bearbeiten' }).click()
  await expect(p.getByText('Waagerechte Achse')).toBeVisible()
  await p.getByRole('button', { name: 'Dateneditor schließen' }).click()

  // Formel: liegt als Zeichnung auf der Leinwand und kommt deshalb auch in Miniatur und Vollbild an
  await oeffne('Formel')
  await p.locator('#einf-inhalt .pres-lay').first().click()
  await expect.poll(text, { timeout: 10_000 }).toContain('"latex"')

  // Icon über die deutsche Suche, danach über die Leiste tauschen
  await oeffne('Icon')
  await p.getByLabel('Icon suchen').fill('Rakete')
  await p.getByRole('button', { name: 'rocket', exact: true }).click()
  await expect.poll(text, { timeout: 10_000 }).toContain('rocket-bold.svg')
  await waehle('Icon wechseln')
  await p.getByRole('button', { name: 'Icon wechseln' }).click()
  await expect(p.getByRole('dialog', { name: 'Icon wählen' })).toBeVisible()
  await p.getByLabel('Icon suchen').fill('Schule')
  await p.getByRole('button', { name: 'graduation cap', exact: true }).click()
  await expect.poll(text, { timeout: 10_000 }).toContain('graduation-cap-bold.svg')
  expect(await text()).not.toContain('rocket-bold.svg')

  // Rückgängig nimmt den Tausch zurück
  await p.locator('.pres-ri .pres-thumb').first().focus()
  await p.getByRole('button', { name: 'Rückgängig' }).click()
  await expect.poll(text, { timeout: 10_000 }).toContain('rocket-bold.svg')
})

test('Präsentation: Formel erscheint im Bild der Folie (Miniatur, Präsentieren, Export)', async ({ person }) => {
  test.slow()
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, 'Formel'))
  const id = (await mcp('create', { kind: 'presenton', title: `Formel ${Date.now()}`, vorlage: 'fwu', folien: [{ layout: 'inhalt', content: { inhalt: { titel: 'Formel' } } }] })).json.id
  await p.goto(`/d/${id}`)
  await ready(p)
  const bild = p.locator('.pres-ri img:not([hidden])')
  await expect(bild).toHaveCount(1, { timeout: 30_000 })
  // Summe der Abweichungen beider Miniaturen im mittleren Bereich, dort liegt die Formel
  const pixel = () => bild.evaluate(async i => { await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(c.width * 0.3, c.height * 0.4, c.width * 0.4, c.height * 0.2).data] })
  const vorher = await pixel()
  await p.locator('[data-ins=mehr]').click()
  await p.getByRole('tab', { name: 'Formel' }).click()
  await p.locator('#einf-inhalt .pres-lay').first().click()
  await expect.poll(async () => { const n = await pixel(); return n.filter((v, k) => Math.abs(v - vorher[k]) > 60).length }, { timeout: 30_000 }).toBeGreaterThan(30)
})

test('Präsentation: Dialog „Einfügen“ mit Tastatur, auf dem Handy und ohne Barrieren', async ({ person }) => {
  test.slow()
  const p = await person()
  await createDoc(p, 'presenton', `Dialog ${Date.now()}`)
  await ready(p)
  const knopf = p.locator('[data-ins=mehr]')
  await knopf.focus(); await p.keyboard.press('Enter')
  const dlg = p.getByRole('dialog', { name: 'Einfügen' })
  await expect(dlg).toBeVisible()
  await expect(p.getByRole('tab', { selected: true })).toBeFocused()
  await p.keyboard.press('End')
  await expect(p.getByRole('tab', { name: 'Icon' })).toHaveAttribute('aria-selected', 'true')
  await expect(p.locator('.pres-icons button').first()).toBeVisible()
  await p.setViewportSize({ width: 390, height: 800 })
  expect(await dlg.evaluate(d => d.scrollWidth <= d.clientWidth + 1 && d.getBoundingClientRect().right <= innerWidth + 1)).toBe(true)
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  const funde = (await new AxeBuilder({ page: p }).include('.pres-einf').analyze()).violations
  expect(funde.map(v => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
  await p.keyboard.press('Escape')
  await expect(dlg).toHaveCount(0)
})

test('Präsentation: Bild bei MUNDO suchen, einfügen, ersetzen, Nachweis kommt und geht', async ({ person }) => {
  test.slow()
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, 'Bilder'))
  const id = (await mcp('create', { kind: 'presenton', title: `Bilder ${Date.now()}`, vorlage: 'fwu', folien: [{ layout: 'text_und_bild', content: { inhalt: { titel: 'Vulkane' } } }] })).json.id
  await p.goto(`/d/${id}`)
  await ready(p)
  const teile = async () => (await deck(p, `/d/${id}`)).slides[0].ui.components
  const nachweise = async () => (await teile()).filter(c => c.id.startsWith('nachweis_')).map(c => c.elements[1].runs[0].text)
  const suche = async wort => { await p.getByLabel('Bilder bei MUNDO suchen').fill(wort); await dlg.getByRole('button', { name: 'Suchen', exact: true }).click() }
  const dlg = p.getByRole('dialog')

  // Suche: nichts gefunden, Fehler, Treffer mit Vorschau und „Mehr Bilder“
  await p.getByRole('button', { name: 'Bild einfügen' }).click()
  await expect(p.getByLabel('Bilder bei MUNDO suchen')).toBeFocused()
  await suche('xyz'); await expect(dlg.getByRole('status')).toContainText('Nichts gefunden')
  await suche('kaputt'); await expect(dlg.getByRole('status')).toContainText('MUNDO antwortet gerade nicht')
  await suche('Vulkan')
  await expect(p.locator('.pres-bilder button')).toHaveCount(3)
  await expect(p.locator('.pres-bilder button').first()).toContainText('CC BY-SA 3.0 · Kim Muster')
  expect(await p.locator('.pres-bilder img').first().evaluate(i => i.decode().then(() => i.naturalWidth))).toBe(64)
  await p.setViewportSize({ width: 390, height: 800 })
  expect(await dlg.evaluate(d => d.scrollWidth <= d.clientWidth + 1)).toBe(true)
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  expect((await new AxeBuilder({ page: p }).include('.pres-einf').analyze()).violations.map(v => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
  await p.setViewportSize({ width: 1280, height: 860 })
  await dlg.getByRole('button', { name: 'Mehr Bilder' }).click()
  await expect(p.locator('.pres-bilder button')).toHaveCount(4)
  await p.keyboard.press('Escape')
  await expect(dlg).toHaveCount(0)

  // Bildfeld der Vorlage ersetzen: Doppelklick wählt das Bild
  await expect(async () => {
    const b = await p.locator('.pres-stage').boundingBox()
    await p.mouse.dblclick(b.x + b.width * 0.74, b.y + b.height * 0.5)
    await expect(p.getByRole('button', { name: 'Bild ersetzen' })).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 20_000 })
  await p.getByRole('button', { name: 'Bild ersetzen' }).click()
  await suche('Vulkan')
  await p.locator('.pres-bilder button').first().click()
  await expect.poll(nachweise, { timeout: 15_000 }).toEqual(['„Vulkan 1“ von Kim Muster, CC BY-SA 3.0 (creativecommons.org/licenses/by-sa/3.0), über mundo.schule'])
  expect(JSON.stringify(await teile())).toMatch(/\/media\/[0-9a-f]{40}\.png/)

  // Rückgängig nimmt Bild und Nachweis zurück
  await p.locator('.pres-ri .pres-thumb').first().focus()
  await expect(async () => {
    await p.getByRole('button', { name: 'Rückgängig' }).click()
    expect(await nachweise()).toEqual([])
  }).toPass({ timeout: 10_000 })
  expect(JSON.stringify(await teile())).not.toContain('/media/')
})

test('Präsentation: alle Vorlagen lassen sich wählen, jede Titelfolie zeichnet sich ohne fehlende Dateien', async ({ person }) => {
  test.slow()
  const p = await person()
  const fehlt = []
  p.on('response', r => { if (r.status() >= 400 && r.url().includes('/static/')) fehlt.push(r.url()) })
  const url = await createDoc(p, 'presenton', `Vorlagen ${Date.now()}`)
  await ready(p)
  const ids = (await p.locator('#pres-tpl option').evaluateAll(o => o.map(x => x.value))).filter(x => !x.startsWith('eigen-')) // eigene Vorlagen aus anderen Tests
  expect(ids).toHaveLength(11)
  for (const id of [...ids.filter(x => x !== 'general'), 'general']) {
    await p.selectOption('#pres-tpl', id)
    await expect.poll(async () => (await deck(p, url)).template, { timeout: 15_000 }).toBe(id)
  }
  // jede Titelfolie als Bild, wie Miniatur und Export sie zeichnen
  const leer = await p.evaluate(async ids => {
    const eng = await import(`${location.origin}/static/presenton-engine/engine.js`)
    const schlecht = []
    for (const id of ids) {
      eng.bridge.template = id
      const t = await eng.loadTemplate(id)
      const { image } = await eng.captureSlide({ layout: t.layouts[0], template: id, fonts: t.fonts, external: true, slideId: `v-${id}`, index: 0 }, { pixelRatio: 0.3, type: 'image/jpeg' })
      if (image.length < 4000) schlecht.push(id)
    }
    return schlecht
  }, ids)
  expect(leer).toEqual([])
  expect(fehlt).toEqual([])
})
