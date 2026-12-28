import fs from 'node:fs'
import { PDFDocument, PDFName } from '@cantoo/pdf-lib'
import { unzipSync } from 'fflate'
import { test, expect, createDoc, createProject, BASE } from './fixtures.mjs'
import { mcpClient } from '../test/helpers.mjs'

// Der Dienst druckt immer mit Chromium; ein Browser genügt
test.skip(({ browserName }) => browserName !== 'chromium', 'nur einmal nötig')

const lade = async (page, id) => { const r = await page.request.get(`/d/${id}/export.pdf`); expect(r.status()).toBe(200); expect(r.headers()['content-type']).toBe('application/pdf'); return PDFDocument.load(await r.body()) }
const id = url => url.split('/').pop()
const agentKey = async (page, name) => {
  const html = await (await page.request.post('/keys', { form: { name }, headers: { origin: BASE() } })).text()
  return /id="neuer-schluessel"[\s\S]*?data-copy="([^"]+)"/.exec(html)[1]
}
const mass = p => { const { width, height } = p.getPage(0).getSize(); return [Math.round(width), Math.round(height)] }

test('Jede Art außer App gibt es als fertiges PDF im passenden Format', async ({ person }) => {
  const p = await person()
  for (const [kind, w, h] of [['text', 595, 842], ['sheet', 595, 842], ['db', 595, 842], ['slides', 960, 540], ['presenton', 960, 540], ['board', 842, 595], ['tafel', 842, 595], ['skill', 595, 842], ['transkript', 595, 842]]) {
    const pdf = await lade(p, id(await createDoc(p, kind, `PDF ${kind}`)))
    const [bw, bh] = mass(pdf)
    expect(Math.abs(bw - w) + Math.abs(bh - h), `${kind}: ${bw}×${bh}`).toBeLessThan(4)
    if (kind !== 'presenton') expect(pdf.getPageCount(), kind).toBe(1)
  }
  const app = id(await createDoc(p, 'app', 'PDF app'))
  expect((await p.request.get(`/d/${app}/export.pdf`)).status()).toBe(404)
})

test('Datenbank: lange Texte der Einträge brechen um, statt aus der Seite zu laufen', async ({ person }) => {
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, `PDF ${Date.now()}`))
  const c = await mcp('create', { kind: 'db', title: `Lang ${Date.now()}`, fields: [{ name: 'Name', type: 'text' }], records: [{ Name: 'Eintrag', _seite: 'Langer Text im Eintrag. '.repeat(400) }] })
  const pdf = await lade(p, c.json.id)
  expect(pdf.getPageCount()).toBeGreaterThan(1) // ohne Umbruch stünde alles in einer Zeile auf Seite 1
})

test('Whiteboard: erst das Ganze, dann jeder Rahmen auf einer eigenen Seite', async ({ person }) => {
  const p = await person()
  const mcp = mcpClient({ base: BASE() }, await agentKey(p, `PDF ${Date.now()}`))
  const c = await mcp('create', { kind: 'tafel', title: `Retro ${Date.now()}`, vorlage: 'retro-ssc' })
  expect((await lade(p, c.json.id)).getPageCount()).toBe(5)
})

test('PDF steht im Menü und ersetzt den Druckdialog', async ({ person }) => {
  const p = await person()
  for (const kind of ['text', 'slides', 'presenton']) {
    await createDoc(p, kind, `Menü ${kind}`)
    await p.locator('#emenu > summary').click()
    const link = p.locator('#emenu').getByText('Herunterladen: PDF', { exact: true })
    await expect(link).toHaveCount(1)
    await expect(p.locator('#emenu').getByText(/PDF \(Drucken\)/)).toHaveCount(0)
    if (kind === 'text') { const [d] = await Promise.all([p.waitForEvent('download'), link.click()]); expect(d.suggestedFilename()).toBe('Menü text.pdf') }
  }
})

test('Projekt als ein PDF mit Lesezeichen und als ZIP mit PDFs', async ({ person }) => {
  const p = await person()
  await createProject(p, 'PDF-Projekt')
  const pr = id(p.url())
  for (const kind of ['text', 'slides', 'app']) {
    const d = id(await createDoc(p, kind, `Teil ${kind}`))
    expect((await p.request.post(`/d/${d}/projekt`, { form: { project: pr }, headers: { origin: new URL(p.url()).origin } })).ok()).toBe(true)
  }
  const hole = async name => {
    await p.goto(`/p/${pr}`)
    await p.locator('.phead .amenu > summary').click()
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 40_000 }), p.getByRole('button', { name }).click()])
    return [d.suggestedFilename(), fs.readFileSync(await d.path())]
  }
  const [name, buf] = await hole('Herunterladen: Ein PDF')
  expect(name).toBe('PDF-Projekt.pdf')
  const pdf = await PDFDocument.load(buf)
  expect(pdf.getPageCount()).toBe(3) // Deckblatt, Text, Folie
  const gliederung = pdf.context.lookup(pdf.catalog.get(PDFName.of('Outlines')))
  expect(Number(gliederung.get(PDFName.of('Count')).toString())).toBe(3)
  const [zip, zbuf] = await hole('Herunterladen: ZIP mit PDFs')
  expect(zip).toBe('PDF-Projekt (PDF).zip')
  expect(Object.keys(unzipSync(new Uint8Array(zbuf))).map(n => n.split('.').pop()).sort()).toEqual(['html', 'md', 'pdf', 'pdf'])
})

test('Ansicht und Exporte sind geschützt', async ({ person }) => {
  const p = await person()
  expect((await p.request.get('/pdf-ansicht/' + 'a'.repeat(32))).status()).toBe(404)
  const d = id(await createDoc(p, 'text', 'Privat'))
  const andere = await person({ onboarding: '' })
  await andere.context().clearCookies()
  const r = await andere.request.get(`/d/${d}/export.pdf`, { maxRedirects: 0 })
  expect(r.status()).toBe(302)
})
