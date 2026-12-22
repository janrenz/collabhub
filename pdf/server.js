// PDF-Dienst für CollabHub: öffnet eine Leseansicht in Chromium und gibt sie als PDF zurück.
// Er kennt keine Dokumente und keine Personen. CollabHub nennt nur eine kurzlebige Marke; die Seite dazu holt der
// Dienst selbst ab. Der Browser hat kein eigenes Netz: Jede Anfrage beantwortet dieser Prozess, und zwar nur aus
// CollabHub (Seite zur Marke, /static, /media, Plugin-Oberflächen). Bilder von außen holt CollabHub mit SSRF-Schutz.
import http from 'node:http'
import crypto from 'node:crypto'
import { chromium } from 'playwright-core'

const PORT = Number(process.env.PORT || 7406)
const HOST = process.env.HOST || '0.0.0.0'
const HUB = (process.env.HUB_URL || '').replace(/\/$/, '') // interne Adresse, z. B. http://collabhub-web:3000
const PUBLIC = new URL(process.env.HUB_PUBLIC_URL || HUB || 'http://localhost').origin // Adresse, die in den Seiten steht
const SECRET = process.env.PDF_SECRET || ''
const GLEICHZEITIG = Number(process.env.PDF_GLEICHZEITIG || 2)
const WARTEND = 30
const ZEIT = 60_000
if (!HUB || SECRET.length < 24) { console.error('HUB_URL und PDF_SECRET (mindestens 24 Zeichen) sind nötig.'); process.exit(1) }

const gleich = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)) }
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

let browser = null
let gedruckt = 0
async function hole () {
  // Ab und zu frisch starten, damit Chromium keinen Speicher ansammelt
  if (browser?.isConnected() && gedruckt >= 200 && laufend <= 1) { const alt = browser; browser = null; gedruckt = 0; await alt.close().catch(() => {}) }
  if (!browser?.isConnected()) {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
      // Im Container ist Chromiums eigene Sandbox gesperrt (keine Capabilities); die Grenze ist der Container
      chromiumSandbox: process.env.CHROMIUM_SANDBOX === '1',
      args: ['--disable-dev-shm-usage', '--disable-gpu', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--force-color-profile=srgb', '--font-render-hinting=none']
    })
  }
  return browser
}

const ERLAUBT = /^\/(static|media|plugins)\//
async function antworte (route, marke) {
  const req = route.request()
  const u = new URL(req.url())
  try {
    if (req.method() !== 'GET') return await route.abort()
    let pfad = null
    if (u.origin === PUBLIC && (u.pathname === `/pdf-ansicht/${marke}` || ERLAUBT.test(u.pathname))) pfad = u.pathname + u.search
    else if (u.protocol === 'https:' && req.resourceType() === 'image') pfad = `/pdf-ansicht/${marke}/bild?u=${encodeURIComponent(u.href)}`
    if (!pfad) return await route.abort()
    const geheim = pfad.startsWith('/pdf-ansicht/')
    const r = await fetch(HUB + pfad, { redirect: 'manual', headers: geheim ? { 'x-pdf-dienst': SECRET } : {}, signal: AbortSignal.timeout(20_000) })
    const headers = Object.fromEntries([...r.headers].filter(([k]) => !['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie'].includes(k)))
    await route.fulfill({ status: r.status, headers, body: Buffer.from(await r.arrayBuffer()) })
  } catch { await route.abort().catch(() => {}) }
}

async function drucke ({ marke, fuss }) {
  const ctx = await (await hole()).newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light', locale: 'de-DE', timezoneId: 'Europe/Berlin', reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: false })
  const uhr = setTimeout(() => ctx.close().catch(() => {}), ZEIT)
  try {
    await ctx.route('**/*', r => antworte(r, marke))
    const page = await ctx.newPage()
    page.setDefaultTimeout(ZEIT)
    await page.emulateMedia({ media: 'print' })
    const r = await page.goto(`${PUBLIC}/pdf-ansicht/${marke}`, { waitUntil: 'domcontentloaded' })
    if (!r?.ok()) throw new Error('Die Ansicht ist nicht abrufbar.')
    await page.waitForSelector('html[data-pdf]', { state: 'attached' })
    const stand = await page.evaluate(() => ({ fehler: document.documentElement.dataset.pdfFehler || '', randlos: document.documentElement.dataset.pdf === 'randlos' }))
    if (stand.fehler) throw new Error(stand.fehler)
    const mitFuss = !!fuss && !stand.randlos
    return await page.pdf({
      preferCSSPageSize: true, printBackground: true, tagged: true, outline: true,
      ...(mitFuss ? {
        displayHeaderFooter: true, headerTemplate: '<span></span>',
        footerTemplate: `<div style="width:100%;box-sizing:border-box;padding:0 18mm;display:flex;justify-content:space-between;gap:10mm;font:8px sans-serif;color:#57606a"><span style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(fuss)}</span><span style="white-space:nowrap">Seite <span class="pageNumber"></span> von <span class="totalPages"></span></span></div>`
      } : {})
    })
  } finally { clearTimeout(uhr); await ctx.close().catch(() => {}) }
}

let laufend = 0
const schlange = []
async function platz () {
  if (laufend >= GLEICHZEITIG) {
    if (schlange.length >= WARTEND) throw Object.assign(new Error('Gerade werden sehr viele PDFs erstellt. Bitte gleich noch einmal.'), { status: 503 })
    await new Promise(resolve => schlange.push(resolve))
  } else laufend++
}
const frei = () => { const n = schlange.shift(); if (n) n(); else laufend-- }

const lies = req => new Promise((resolve, reject) => { let s = ''; req.on('data', d => { s += d; if (s.length > 10_000) { reject(Object.assign(new Error('Zu groß'), { status: 413 })); req.destroy() } }); req.on('end', () => resolve(s)); req.on('error', reject) })
const json = (res, status, o) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)) }

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') return json(res, 200, { ok: true })
  if (req.method !== 'POST' || req.url !== '/pdf' || !gleich(req.headers['x-pdf-dienst'] || '', SECRET)) return json(res, 404, { fehler: 'Nicht gefunden' })
  try {
    const b = JSON.parse(await lies(req))
    if (!/^[A-Za-z0-9_-]{20,60}$/.test(b.marke || '')) return json(res, 400, { fehler: 'Marke fehlt' })
    await platz()
    let pdf
    try { pdf = await drucke({ marke: b.marke, fuss: String(b.fuss || '').slice(0, 200) }); gedruckt++ } finally { frei() }
    res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': pdf.length })
    res.end(pdf)
  } catch (e) {
    console.error('PDF', e.message)
    if (!res.headersSent) json(res, e.status || 500, { fehler: String(e.message || e).split('\n')[0].slice(0, 300) })
  }
})
server.requestTimeout = 120_000
server.listen(PORT, HOST, () => console.log(`PDF-Dienst auf Port ${server.address().port}`))
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { server.close(); await browser?.close().catch(() => {}); process.exit(0) })
