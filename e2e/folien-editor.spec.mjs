// Folien-Editor wie PowerPoint: Plus in der Leiste, Text direkt formatieren, freie Elemente, Tabelle, Kontextmenü
import AxeBuilder from '@axe-core/playwright'
import { test, expect, createDoc } from './fixtures.mjs'

test('Folien: Plus in der Leiste, Text fett, Textfeld und Form, Tabelle, Löschen mit Rückgängig', async ({ person, colorScheme }) => {
  const p = await person({ width: 1440 })
  await createDoc(p, 'slides', `E2E Editor ${colorScheme}`)
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  const thumbs = p.locator('.rail .thumb')
  const n0 = await thumbs.count()

  // „+ Neue Folie“ am Ende der Leiste: neue Folie, Schreibmarke im Titel
  await p.locator('.rail-add').click()
  await expect(thumbs).toHaveCount(n0 + 1)
  await p.keyboard.type('Unsere Ziele')
  await p.keyboard.press('Enter')
  await expect(thumbs.last()).toHaveAccessibleName(/Unsere Ziele/)

  // Text direkt auf der Folie: Liste per „- “, ein Wort fett über die Leiste
  await p.locator('.stage [data-field=body]').click()
  await p.keyboard.type('- Erstens')
  await p.keyboard.press('Enter')
  await p.keyboard.type('Zweitens')
  for (let i = 0; i < 'Zweitens'.length; i++) await p.keyboard.press('Shift+ArrowLeft')
  await p.getByRole('button', { name: 'Fett' }).click()
  await expect(p.getByRole('button', { name: 'Fett' })).toHaveAttribute('aria-pressed', 'true')
  await p.locator('#slnotes').click()
  await p.locator('#slnotes').fill('Hier die Zahlen nennen')
  await expect(p.locator('.stage [data-field=body] li')).toHaveCount(2)
  await expect(p.locator('.stage [data-field=body] strong')).toHaveText('Zweitens')

  // Schrift größer für das ganze Feld (wie PowerPoint, ohne Bearbeitung)
  await p.locator('.stage [data-field=body]').click()
  await p.getByRole('button', { name: 'Schrift vergrößern' }).click()
  await p.locator('#slnotes').click()
  await expect(p.locator('.stage [data-field=body]')).toHaveAttribute('style', /--fs:\s*1\.15/)

  // Textfeld einfügen und tippen, Form einfügen und verschieben
  await p.getByRole('button', { name: 'Textfeld einfügen' }).click()
  await p.keyboard.type('Frei platziert')
  await p.locator('#slnotes').click()
  await expect(p.locator('.stage .el-text').first()).toHaveText('Frei platziert')
  await p.locator('summary[aria-label="Form einfügen"]').click()
  await p.locator('.shapes').getByRole('button', { name: 'Ellipse' }).click()
  const el = p.locator('.stage .el-ellipse')
  await expect(el).toHaveCount(1)
  await expect(p.locator('.selbox i')).toHaveCount(8)
  const b0 = await el.boundingBox()
  await p.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2)
  await p.mouse.down()
  await p.mouse.move(b0.x + b0.width / 2 + 120, b0.y + b0.height / 2 + 40, { steps: 6 })
  await p.mouse.up()
  await expect.poll(async () => Math.round((await el.boundingBox()).x - b0.x)).toBeGreaterThan(80)
  // Pfeiltaste schiebt, Entf löscht das Element
  await p.keyboard.press('Delete')
  await expect(el).toHaveCount(0)
  await p.keyboard.press('ControlOrMeta+Z')
  await expect(el).toHaveCount(1)

  // Seitenbereich ohne Barrierefreiheits-Fehler
  const axe = await new AxeBuilder({ page: p }).include('.slides-work').withTags(['wcag2a', 'wcag2aa']).disableRules(['color-contrast', 'nested-interactive']).analyze()
  expect(axe.violations.map(v => `${v.id}: ${v.nodes.map(x => x.target).join(' ')}`)).toEqual([])

  // Tabelle: Layout wählen, Zellen direkt bearbeiten, Spalte anfügen
  await p.locator('.lgal [data-layout=table]').click()
  await p.locator('.stage .data-table').click({ position: { x: 10, y: 10 } })
  // die Stichpunkte stehen jetzt in der ersten Spalte
  await expect(p.locator('.stage .tedit td').first()).toHaveText('Erstens')
  await p.keyboard.press('ControlOrMeta+A')
  await p.keyboard.type('Ziel')
  await p.keyboard.press('Tab')
  await p.keyboard.press('ControlOrMeta+A')
  await p.keyboard.type('Wer')
  await p.locator('.tbar').getByRole('button', { name: '+ Spalte' }).click()
  await p.keyboard.type('Wann')
  await p.locator('.tbar').getByRole('button', { name: 'Fertig' }).click()
  await expect(p.locator('.stage .data-table th')).toHaveText(['Ziel', 'Wer', 'Wann', 'Spalte 3'])

  // Kontextmenü: duplizieren, dann löschen; Rückgängig über die Meldung
  const before = await thumbs.count()
  await thumbs.last().click({ button: 'right' })
  await p.getByRole('menuitem', { name: 'Folie duplizieren' }).click()
  await expect(thumbs).toHaveCount(before + 1)
  await thumbs.last().click({ button: 'right' })
  await p.getByRole('menuitem', { name: 'Folie ausblenden' }).click()
  await expect(thumbs.last()).toHaveClass(/\bhid\b/)
  await thumbs.last().click({ button: 'right' })
  await p.getByRole('menuitem', { name: 'Folie löschen' }).click()
  await expect(thumbs).toHaveCount(before)
  await p.locator('#sltoast').getByRole('button', { name: 'Rückgängig' }).click()
  await expect(thumbs).toHaveCount(before + 1)
  if (process.env.SHOT_DIR) {
    await thumbs.nth(before - 1).click()
    await p.screenshot({ path: `${process.env.SHOT_DIR}/folien-editor-${colorScheme === 'dark' ? 'dark' : 'light'}.png` })
  }
})

test('Folien: Präsentieren überspringt ausgeblendete Folien', async ({ person }) => {
  const p = await person()
  await createDoc(p, 'slides', 'E2E Ausblenden')
  await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
  const thumbs = p.locator('.rail .thumb')
  for (const t of ['Zwei', 'Drei']) {
    await p.locator('.rail-add').click()
    await p.keyboard.type(t)
    await p.keyboard.press('Enter')
  }
  await thumbs.nth(1).click()
  await p.getByLabel('Folie ausblenden (beim Präsentieren überspringen)').check()
  await thumbs.nth(0).click()
  await p.locator('#present').click()
  await expect(p.locator('.present .pnr')).toHaveText('1 / 2')
  await p.keyboard.press('ArrowRight')
  await expect(p.locator('.present .slide h2')).toHaveText('Drei')
  await p.keyboard.press('b')
  await expect(p.locator('.present .pblank.black')).toHaveCount(1)
  await p.keyboard.press('Escape')
  await expect(p.locator('.present')).toHaveCount(0)
})

test('Folien: Leiste zeichnet nur geänderte Folien neu (kein Flackern unter der Maus)', async ({ person, colorScheme }) => {
  const a = await person({ width: 1440 }); const b = await person({ width: 1440 })
  const url = await createDoc(a, 'slides', `E2E Leiste ${colorScheme}`)
  await expect(a.locator('#status')).toHaveAttribute('data-s', 'connected')
  for (let i = 0; i < 3; i++) await a.locator('.rail-add').click()
  await b.goto(url)
  await expect(b.locator('.rail .thumb')).toHaveCount(await a.locator('.rail .thumb').count())
  // A zeigt mit der Maus auf Folie 3 und merkt sich die Elemente der Leiste
  await a.locator('.rail .thumb').nth(2).hover()
  await a.evaluate(() => { window.__slots = [...document.querySelectorAll('.rail .tslot')]; window.__mut = 0; new MutationObserver(ms => { window.__mut += ms.length }).observe(document.querySelector('#rail'), { childList: true }) })
  // B tippt in Folie 1: bei A wird nur deren Vorschau neu gezeichnet
  await b.locator('.rail .thumb').first().click()
  await b.locator('.stage [data-field=title]').click()
  await b.keyboard.type('Geändert')
  await expect(a.locator('.rail .thumb').first()).toHaveAccessibleName(/Geändert/)
  const st = await a.evaluate(() => {
    const now = [...document.querySelectorAll('.rail .tslot')]
    return { same: now.every((el, i) => el === window.__slots[i]), mut: window.__mut, thumb3: now[2].querySelector('.thumb') === window.__slots[2].querySelector('.thumb'), hover: !!document.querySelector('.rail .tslot:hover') }
  })
  expect(st).toEqual({ same: true, mut: 0, thumb3: true, hover: true })
  // Reihenfolge ändern und löschen gleicht die Leiste ebenfalls ab
  await a.locator('.rail .thumb').nth(3).click()
  await a.keyboard.press('Delete')
  await expect(a.locator('.rail .thumb')).toHaveCount(await b.locator('.rail .thumb').count())
  await expect(a.locator('.rail .thumb .nr').last()).toHaveText(String(await a.locator('.rail .thumb').count()))
})

test('Folien: öffentlicher Link zeigt die Folien und lässt sich präsentieren', async ({ person, browser }) => {
  const p = await person()
  const url = await createDoc(p, 'slides', `Folien öffentlich ${Date.now()}`)
  await p.goto(`${url}?panel=share`)
  await p.locator('summary', { hasText: 'Öffentlichen Link anlegen' }).click()
  await p.locator('input[name=confirm]').check()
  await p.getByRole('button', { name: 'Öffentlichen Link anlegen' }).click()
  const link = await p.locator('#publink').inputValue()
  const anon = await browser.newContext()
  const q = await anon.newPage()
  await q.goto(link)
  const titel = await q.locator('.pub-stage .slide').first().innerText()
  await q.getByRole('button', { name: 'Präsentieren' }).click()
  await expect(q.locator('.present .pnr')).toHaveText(/^1 \/ \d+$/)
  expect(await q.locator('.present .slide').innerText()).toBe(titel)
  await q.keyboard.press('Escape')
  await expect(q.locator('.present')).toHaveCount(0)
  await anon.close()
})
