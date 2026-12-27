// PDF für alle Arten: Ein eigener Dienst (pdf/) öffnet die Leseansicht in Chromium und druckt sie. Er bekommt nur eine
// Marke, die kurz gilt und genau diesen einen Stand zeigt, und kommt sonst an nichts heran.
// Dazu: ein ganzes Projekt als ein PDF (Deckblatt, Inhalt, Lesezeichen) oder als ZIP mit einzelnen PDFs.
import crypto from 'node:crypto'
import { PDFDocument, PDFName, PDFHexString, PDFNumber, StandardFonts, rgb } from '@cantoo/pdf-lib'
import * as docs from './docs.js'
import * as projects from './projects.js'
import { person } from './store.js'
import { plugin, fuerBrowser } from './plugins.js'
import { publicGet } from './guard.js'
import { safeName, projectZip, MAX_ZIP_BYTES } from './projectio.js'
import * as pages from './pages.js'

const PDF_URL = (process.env.PDF_URL || '').replace(/\/$/, '')
const SECRET = process.env.PDF_SECRET || ''
export const pdfBereit = () => !!(PDF_URL && SECRET.length >= 24)
const TTL = 180_000
const marken = new Map() // Marke -> { titel, kind, web, data, bilder, bis }
const fehler = (text, status) => Object.assign(new Error(text), { status, titel: 'PDF nicht möglich' })
const gleich = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)) }
const fege = () => { const t = Date.now(); for (const [k, v] of marken) if (v.bis < t) marken.delete(k) }

// Was gedruckt wird: pdfAnsicht im Plugin, sonst die Daten des öffentlichen Links. Arten mit eigenem PDF-Export
// (Lerneinheit über den Druckdienst) bleiben dabei.
const ansichtVon = p => (p.pdfAnsicht || p.oeffentlich)?.bind(p)
const eigenes = p => Object.hasOwn(p.exporte || {}, 'pdf')
export const kannPdf = kind => { const p = plugin(kind); return eigenes(p) ? !p.pdfBereit || p.pdfBereit() : pdfBereit() && !!ansichtVon(p) }

// Bildadressen, die im Inhalt stehen: Nur die holt der Server für den Dienst, keine beliebigen
const bildAdressen = data => new Set((JSON.stringify(data).match(/https:\/\/[^\s"'<>\\)]+/g) || []).flatMap(u => { try { const x = new URL(u); x.hash = ''; return [x.href] } catch { return [] } }))

async function drucke ({ titel, kind, web, data, fuss = '' }) {
  if (!pdfBereit()) throw fehler('Der PDF-Dienst ist auf diesem Server noch nicht eingerichtet.', 503)
  fege()
  const marke = crypto.randomBytes(24).toString('base64url')
  marken.set(marke, { titel, kind, web, data, bilder: bildAdressen(data), bis: Date.now() + TTL })
  try {
    let r
    try { r = await fetch(PDF_URL + '/pdf', { method: 'POST', headers: { 'content-type': 'application/json', 'x-pdf-dienst': SECRET }, body: JSON.stringify({ marke, fuss }), signal: AbortSignal.timeout(TTL - 10_000) }) } catch { throw fehler('Der PDF-Dienst ist gerade nicht erreichbar. Bitte gleich noch einmal versuchen.', 502) }
    if (!r.ok) {
      const j = await r.json().catch(() => ({}))
      console.error('PDF-Dienst', r.status, j.fehler || '')
      throw fehler(r.status === 503 ? j.fehler : 'Das PDF ließ sich nicht erstellen. Bitte noch einmal versuchen.', r.status === 503 ? 503 : 502)
    }
    return Buffer.from(await r.arrayBuffer())
  } finally { marken.delete(marke) }
}

// Ein Asset als PDF. fuss: Titel und Seitenzahl unten (im Projekt-PDF kommen sie erst nach dem Zusammenfügen)
export async function assetPdf (meta, { fuss = true } = {}) {
  const kind = docs.kindOf(meta)
  const p = plugin(kind)
  if (!kannPdf(kind)) throw fehler(`Für „${p.name}“ gibt es kein PDF.`, 404)
  if (eigenes(p)) return Buffer.from((await p.exporte.pdf({ meta, room: docs.getRoom(meta.id), name: safeName(meta.title), query: { download: '1' } })).daten)
  return drucke({ titel: meta.title, kind, web: fuerBrowser(kind)?.web, data: await ansichtVon(p)(docs.peek(meta.id), meta), fuss: fuss ? meta.title || p.name : '' })
}

// Seiten für den Dienst, vor Anmeldung und Umleitungen eingehängt: nur mit Geheimnis und gültiger Marke
export function pdfRoutes (app) {
  const tor = (req, res, next) => {
    fege()
    req.auftrag = pdfBereit() && gleich(req.get('x-pdf-dienst') || '', SECRET) ? marken.get(String(req.params.marke)) : null
    if (!req.auftrag) return res.status(404).json({ fehler: 'Nicht gefunden' })
    res.set('Cache-Control', 'no-store')
    next()
  }
  app.get('/pdf-ansicht/:marke', tor, (req, res) => res.send(pages.pdfView(req.auftrag)))
  // Bilder von außen: der Dienst hat kein Netz, geholt wird hier (nur öffentliche https-Adressen, SSRF-Schutz)
  app.get('/pdf-ansicht/:marke/bild', tor, async (req, res) => {
    let u; try { u = new URL(String(req.query.u || '')); u.hash = '' } catch {}
    if (!u || !req.auftrag.bilder.has(u.href)) return res.status(404).end()
    const r = await publicGet(u.href, { timeout: 8000, maxBytes: 15_000_000 }).catch(() => null)
    if (!r || r.status < 200 || r.status > 299 || !/^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/.test(r.type)) return res.status(404).end()
    res.type(r.type).set({ 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" }).send(r.body)
  })
}

// ---------- Projekt ----------
// Lesezeichen (Gliederung) im PDF: eine Ebene, je Asset eines
function lesezeichen (pdf, eintraege) {
  if (!eintraege.length) return
  const { context } = pdf
  const wurzel = context.nextRef()
  const refs = eintraege.map(() => context.nextRef())
  const seiten = pdf.getPages()
  eintraege.forEach((e, i) => context.assign(refs[i], context.obj({
    Title: PDFHexString.fromText(e.titel), Parent: wurzel, Dest: [seiten[e.seite - 1].ref, PDFName.of('Fit')],
    ...(i ? { Prev: refs[i - 1] } : {}), ...(i < refs.length - 1 ? { Next: refs[i + 1] } : {})
  })))
  context.assign(wurzel, context.obj({ Type: 'Outlines', First: refs[0], Last: refs.at(-1), Count: PDFNumber.of(refs.length) }))
  pdf.catalog.set(PDFName.of('Outlines'), wurzel)
  pdf.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'))
}

const RANDLOS = new Set(['slides', 'presenton', 'board', 'tafel'])
const druckbar = s => String(s || '').replace(/[^\x20-\x7e\xa0-\xff„“–…]/g, '').trim()

// melde(fertig, gesamt) nach jedem Asset
export async function projektPdf (actor, pr, { melde = () => {} } = {}) {
  const liste = projects.items(actor, pr)
  const gruppen = [...projects.folders(pr), null].map(f => ({ ordner: f, metas: liste.filter(m => projects.folderOf(pr, m) === f) })).filter(g => g.metas.length)
  const teile = []; const ohne = []
  let bytes = 0; let fertig = 0
  for (const g of gruppen) {
    for (const m of g.metas) {
      const art = plugin(docs.kindOf(m)).name
      const kopf = { titel: m.title || 'Ohne Titel', art, ordner: g.ordner?.title || '' }
      if (!kannPdf(docs.kindOf(m))) ohne.push({ ...kopf, grund: 'als PDF nicht möglich' })
      else {
        try {
          const buf = await assetPdf(m, { fuss: false })
          bytes += buf.length
          if (bytes > MAX_ZIP_BYTES) throw Object.assign(fehler('Das Projekt ist zu groß für ein PDF.', 413), { ende: true })
          teile.push({ ...kopf, fuss: !eigenes(plugin(docs.kindOf(m))) && !RANDLOS.has(docs.kindOf(m)), pdf: await PDFDocument.load(buf) })
        } catch (e) {
          if (e.ende || (e.status === 503 && !pdfBereit())) throw e
          console.error('Projekt-PDF', m.id, e.message)
          ohne.push({ ...kopf, grund: 'ließ sich nicht umwandeln' })
        }
      }
      melde(++fertig, liste.length)
    }
  }
  // Das Deckblatt nennt Seitenzahlen, seine eigene Länge steht aber erst nach dem Drucken fest: höchstens dreimal setzen
  const deckblatt = async versatz => {
    let seite = versatz + 1
    const inhalt = teile.map(t => { const e = { titel: t.titel, art: t.art, ordner: t.ordner, seite }; seite += t.pdf.getPageCount(); return e })
    const data = { titel: pr.title, beschreibung: pr.description || '', besitzt: person(pr.owner)?.name || '', am: new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' }), inhalt, ohne }
    return { pdf: await PDFDocument.load(await drucke({ titel: pr.title, kind: 'deckblatt', data })), inhalt }
  }
  let d = await deckblatt(1)
  for (let i = 0, n = 1; i < 2 && d.pdf.getPageCount() !== n; i++) { n = d.pdf.getPageCount(); d = await deckblatt(n) }

  const out = await PDFDocument.create()
  for (const t of [d, ...teile]) for (const s of await out.copyPages(t.pdf, t.pdf.getPageIndices())) out.addPage(s)
  // Fußzeile mit durchgehender Seitenzahl. Folien und Whiteboards füllen die Seite, Lerneinheiten haben eine eigene.
  const schrift = await out.embedFont(StandardFonts.Helvetica)
  const alle = out.getPages(); const vorn = d.pdf.getPageCount()
  let k = vorn
  for (const t of teile) {
    for (let i = 0; i < t.pdf.getPageCount(); i++, k++) {
      if (!t.fuss) continue
      const s = alle[k]; const { width } = s.getSize()
      const nr = `${k + 1} / ${alle.length}`
      let links = druckbar(t.titel)
      while (links.length > 3 && schrift.widthOfTextAtSize(links, 8) > width - 200) links = links.slice(0, -2).trimEnd()
      const farbe = rgb(0.34, 0.38, 0.42)
      s.drawText(links, { x: 51, y: 24, size: 8, font: schrift, color: farbe })
      s.drawText(nr, { x: width - 51 - schrift.widthOfTextAtSize(nr, 8), y: 24, size: 8, font: schrift, color: farbe })
    }
  }
  lesezeichen(out, [{ titel: 'Inhalt', seite: 1 }, ...d.inhalt])
  out.setTitle(pr.title, { showInWindowTitleBar: true }); out.setLanguage('de'); out.setCreator('CollabHub'); out.setProducer('CollabHub')
  return { name: `${safeName(pr.title, 'Projekt')}.pdf`, typ: 'application/pdf', data: Buffer.from(await out.save()) }
}

// Aufträge für ganze Projekte laufen im Hintergrund; die Seite zeigt den Stand und lädt am Ende die Datei.
const auftraege = new Map() // ID -> { person, projekt, format, titel, fertig, gesamt, datei?, fehler?, bis }
const HALTEN = 10 * 60_000
const raeume = () => { const t = Date.now(); for (const [k, a] of auftraege) if (a.bis < t) auftraege.delete(k) }
setInterval(raeume, 60_000).unref()
export function starte (actor, pr, format) {
  raeume()
  const meine = [...auftraege.values()].filter(a => a.person === actor.id)
  const da = meine.find(a => a.projekt === pr.id && a.format === format && !a.datei && !a.fehler)
  if (da) return da
  if (meine.filter(a => !a.datei && !a.fehler).length >= 2) throw fehler('Es laufen schon zwei Exporte für dich. Bitte warte, bis einer fertig ist.', 429)
  for (const a of meine) if (a.datei || a.fehler) auftraege.delete(a.id) // je Person liegt höchstens das letzte Ergebnis im Speicher
  const a = { id: crypto.randomBytes(18).toString('base64url'), person: actor.id, projekt: pr.id, format, titel: pr.title, fertig: 0, gesamt: projects.items(actor, pr).length, bis: Date.now() + 60 * 60_000 }
  auftraege.set(a.id, a)
  const melde = (f, g) => { a.fertig = f; a.gesamt = g }
  const lauf = format === 'pdf' ? projektPdf(actor, pr, { melde }) : projectZip(actor, pr, { base: process.env.PUBLIC_URL, melde, datei: async m => kannPdf(docs.kindOf(m)) ? { ext: 'pdf', data: new Uint8Array(await assetPdf(m)) } : null }).then(z => ({ name: `${z.name} (PDF).zip`, typ: 'application/zip', data: z.data }))
  lauf.then(d => { a.datei = d }, e => { if (!e.titel) console.error('Projekt-Export', e); a.fehler = e.titel ? e.message : 'Der Export ist fehlgeschlagen. Bitte noch einmal versuchen.' }).finally(() => { a.bis = Date.now() + HALTEN })
  return a
}
export const auftrag = (id, actor, pr) => { const a = auftraege.get(String(id)); return a && a.person === actor.id && a.projekt === pr.id ? a : null }
