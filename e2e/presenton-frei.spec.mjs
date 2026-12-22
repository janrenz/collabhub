// Freier Modus der Präsentation: leere Folie, Layout auflösen, Ausrichten, Tasten, fester Hintergrund
import { test, expect, createDoc } from './fixtures.mjs'

const ready = p => expect(p.locator('.pres-stage[data-ready] canvas').first()).toBeVisible({ timeout: 30_000 })
const deck = (p, url) => p.evaluate(async u => (await fetch(u + '/export.json')).json(), url)
const teile = async (p, url, nr = 0) => (await deck(p, url)).slides[nr].ui.components.map(c => ({ id: c.id, x: Math.round(c.position?.x || 0), y: Math.round(c.position?.y || 0) }))
async function buehne (p) {
  const b = await p.locator('.pres-stage').boundingBox()
  const at = (x, y) => [b.x + b.width * x / 1280, b.y + b.height * y / 720]
  return { klick: (x, y) => p.mouse.click(...at(x, y)), ziehe: async (x, y, x2, y2) => { await p.mouse.move(...at(x, y)); await p.mouse.down(); await p.mouse.move(...at((x + x2) / 2, (y + y2) / 2), { steps: 4 }); await p.mouse.move(...at(x2, y2), { steps: 4 }); await p.mouse.up() } }
}
const ordne = async (p, was) => { await p.locator('#ordnenmenu > summary').click(); await p.locator(`[data-frei=${was}]`).click() }

test('Freier Modus: Teile mit Tasten verschieben, duplizieren, löschen; der Hintergrund bleibt', async ({ person }) => {
  test.slow()
  const p = await person()
  const url = await createDoc(p, 'presenton', `Frei Tasten ${Date.now()}`)
  await ready(p)
  const vorher = await teile(p, url)
  const s = await buehne(p)
  await s.klick(300, 360)
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Shift+ArrowDown')
  await expect.poll(async () => (await teile(p, url))[1]).toEqual({ ...vorher[1], x: vorher[1].x + 1, y: vorher[1].y + 10 })
  await p.keyboard.press('ControlOrMeta+d')
  await expect.poll(async () => (await teile(p, url)).length).toBe(vorher.length + 1)
  // Entf nimmt das Teil, nicht die Folie
  await p.keyboard.press('Delete')
  await expect.poll(async () => (await teile(p, url)).length).toBe(vorher.length)
  await expect(p.locator('.pres-ri')).toHaveCount(1)
  // Hintergrund: Ziehen und Entf ändern nichts
  const stand = await teile(p, url)
  await s.ziehe(20, 20, 200, 160)
  await p.keyboard.press('Delete')
  await p.keyboard.press('Escape')
  await s.ziehe(300, 360, 320, 360) // Danach geht Ziehen am Bild weiter
  await expect.poll(async () => (await teile(p, url))[1].x).toBeGreaterThan(stand[1].x)
  expect((await teile(p, url))[0]).toEqual(stand[0])
  await expect(p.locator('.pres-ri')).toHaveCount(1)
})

test('Freier Modus: Layout auflösen, ausrichten, rückgängig, Layout ordnet wieder ein', async ({ person }) => {
  test.slow()
  const p = await person()
  const url = await createDoc(p, 'presenton', `Frei auflösen ${Date.now()}`)
  await ready(p)
  await p.locator('#ordnenmenu > summary').click()
  await expect(p.locator('[data-frei=links]')).toBeDisabled() // nichts ausgewählt
  await p.locator('[data-frei=aufloesen]').click()
  await expect(p.locator('#pres-toast')).toContainText('Layout aufgelöst')
  await expect.poll(async () => (await deck(p, url)).slides[0].ui.frei).toBe(true)
  const frei = await teile(p, url)
  expect(frei.length).toBeGreaterThan(8)
  await ordne(p, 'alles')
  await ordne(p, 'links')
  await expect.poll(async () => new Set((await teile(p, url)).slice(1).map(c => c.x)).size).toBe(1)
  await p.getByRole('button', { name: 'Rückgängig' }).click()
  await expect.poll(() => teile(p, url)).toEqual(frei)
  // Text eines einzelnen Teils bleibt bearbeitbar, danach ordnet „Layout“ alles wieder ein
  const box = await p.locator('.pres-stage').boundingBox()
  await p.mouse.dblclick(box.x + box.width * 0.62, box.y + box.height * 0.27)
  await expect(p.locator('.pres-engine .ProseMirror-focused').first()).toBeVisible()
  await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('Mein Titel')
  await p.locator('[data-act=relayout]').click()
  await p.locator('.pres-lay[data-l=title_intro]').click()
  await expect.poll(async () => { const u = (await deck(p, url)).slides[0].ui; return [!!u.frei, u.components.some(c => c.id.startsWith('user_')), JSON.stringify(u).includes('Mein Titel')] }).toEqual([false, false, true])
})

test('Freier Modus: leere Folie, Eingefügtes ist gleich ausgewählt', async ({ person }) => {
  test.slow()
  const p = await person()
  const url = await createDoc(p, 'presenton', `Frei leer ${Date.now()}`)
  await ready(p)
  await p.locator('#pres-add').click()
  await p.getByRole('button', { name: 'Leere Folie' }).click()
  await expect(p.locator('.pres-ri')).toHaveCount(2)
  for (const [i, form] of ['rect', 'line'].entries()) {
    await p.locator('#formmenu > summary').click()
    await p.locator(`[data-ins=${form}]`).click()
    await p.locator('#ordnenmenu > summary').click()
    await expect(p.locator('[data-frei=links]')).toBeEnabled()
    await p.locator('[data-frei=links]').click()
    await expect.poll(async () => (await teile(p, url, 1))[i + 1]?.x).toBe(0)
  }
})

test('Layout auflösen lässt die Folie gleich aussehen', async ({ person }) => {
  test.slow()
  const p = await person()
  await createDoc(p, 'presenton', `Frei gleich ${Date.now()}`)
  await ready(p)
  // Formen in Zeilen und Spalten, eingepasste Texte, umbrochene Texte, Karten mit Fläche, gedrehte Formen
  const abweichung = await p.evaluate(async faelle => {
    const eng = await import('/static/presenton-engine/engine.js')
    const punkte = async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 640, 360); return x.getImageData(0, 0, 640, 360).data }
    const aus = {}
    for (const [tid, id] of faelle) {
      const t = await eng.loadTemplate(tid); eng.bridge.template = tid
      const l = t.layouts.find(x => x.id === id)
      const bild = async ui => punkte((await eng.captureSlide({ layout: ui, template: tid, fonts: t.fonts, external: true, slideId: 'x' + Math.random(), index: 0 }, { pixelRatio: 0.5, type: 'image/png' })).image)
      await bild(l) // verworfen: die erste Aufnahme weicht in WebKit unter Linux um einige Punkte ab, auch gegen dieselbe Folie
      const [a, b] = [await bild(l), await bild(eng.loeseLayout(l))]
      let n = 0
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++
      if (n > 25) aus[id] = n
    }
    return aus
  }, [['dynamic', 'center_title_description_indicator_9624'], ['dynamic', 'cover_title_left_image_right_8271'], ['executive', 'centered_title_metadata_6418'], ['general', 'title_description_team_cards'], ['swift', 'left_cover_text_right_image_2459'], ['fwu', 'karten']])
  expect(abweichung).toEqual({})
})
