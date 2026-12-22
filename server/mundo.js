// Bildsuche bei MUNDO (mundo.schule, die freie Mediathek der Länder). Der Server fragt an, nicht der Browser:
// MUNDO sieht weder IP-Adresse noch Konto der suchenden Person. Abschalten mit MUNDO=aus.
import { lizenzName, lizenzKurz, urheberVon, sauber } from '../shared/bildnachweis.js'
import { MAX_MEDIA } from './media.js'

const SUCHE = 'https://mundo.schule/api/search'
// Nur diese Adressen werden abgerufen, ohne Weiterleitungen (SSRF)
const HOSTS = new Set(['images.sodix.de', 'img.sodix.de', 'download.sodix.de'])
// Ohne „Copyright“ und „keine Bearbeitung“ (ND): Auf Folien werden Bilder zugeschnitten
const LIZENZEN = ['CC0', 'Gemeinfrei / Public Domain', 'CC BY', 'CC BY-SA', 'CC BY-NC', 'CC BY-NC-SA']
const TYPEN = new Set(['image/jpeg', 'image/png', 'image/gif'])
const KENNUNG = /^[\w.:-]{3,80}$/
export const PRO_SEITE = 24
export const mundoAn = () => String(process.env.MUNDO || '').toLowerCase() !== 'aus'

const text = (v, n) => sauber(v).slice(0, n)
const erlaubt = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && !x.username && HOSTS.has(x.hostname) ? x.href : null } catch { return null } }
const web = u => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '' } catch { return '' } }

// Treffer der Schnittstelle in unsere Form; null, wenn er sich nicht als Bild nutzen lässt
export function treffer (t) {
  const id = String(t?.identifier || '')
  if (!KENNUNG.test(id) || !LIZENZEN.includes(t.license?.name) || !TYPEN.has(t.dataType) || t.cost !== 'FREE' || t.downloadRight === false) return null
  const klein = erlaubt(t.thumbPreview) || erlaubt(t.thumbDetails); const original = erlaubt(t.downloadUrl)
  if (!klein || !original) return null
  const bild = { titel: text(t.title, 200) || 'Ohne Titel', beschreibung: text(t.description, 300), lizenz: lizenzName(t.license.name, text(t.license.version, 8)), lizenzUrl: web(t.license.url), quelle: text(t.source?.name, 80), seite: `https://mundo.schule/details/${encodeURIComponent(id)}` }
  bild.urheber = urheberVon(t)
  return { id, bild, klein, original, typ: t.dataType }
}

const gemerkt = new Map() // Kennung -> Treffer, damit Vorschau und Übernehmen nicht erneut suchen
const merke = t => { gemerkt.delete(t.id); gemerkt.set(t.id, t); if (gemerkt.size > 3000) gemerkt.delete(gemerkt.keys().next().value); return t }

async function frage (body) {
  let r
  try { r = await fetch(SUCHE, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) }) } catch { throw new Error('MUNDO antwortet gerade nicht. Bitte später noch einmal versuchen.') }
  if (!r.ok) throw new Error('MUNDO antwortet gerade nicht. Bitte später noch einmal versuchen.')
  return r.json()
}
export async function suche (q, seite = 0) {
  q = text(q, 120)
  if (!q) return { bilder: [], weiter: false, gesamt: 0 }
  seite = Math.min(200, Math.max(0, Math.trunc(Number(seite)) || 0))
  const d = await frage({ search: q, filters: { mediaTypes: ['BILD'], licensees: LIZENZEN }, page: seite, size: PRO_SEITE })
  const bilder = (Array.isArray(d.tiles) ? d.tiles : []).map(treffer).filter(Boolean).map(merke)
  return { bilder: bilder.map(t => ({ id: t.id, ...t.bild })), weiter: seite + 1 < (Number(d.totalPages) || 0), gesamt: Number(d.totalHits) || 0 }
}
async function finde (id) {
  id = String(id || '')
  if (!KENNUNG.test(id)) return null
  if (gemerkt.has(id)) return gemerkt.get(id)
  const d = await frage({ search: id, filters: { mediaTypes: ['BILD'], licensees: LIZENZEN }, page: 0, size: 5 })
  const t = (Array.isArray(d.tiles) ? d.tiles : []).find(x => x?.identifier === id)
  const x = t && treffer(t)
  return x ? merke(x) : null
}

// Bytes eines Bilds; null bei falschem Typ, Fehler oder zu großer Datei
async function lade (url, max) {
  if (!erlaubt(url)) return null
  try {
    const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20_000) })
    if (!r.ok || Number(r.headers.get('content-length')) > max) { await r.body?.cancel(); return null }
    const teile = []; let n = 0
    for await (const c of r.body) { n += c.length; if (n > max) return null; teile.push(c) }
    const b = Buffer.concat(teile)
    return art(b) ? { bytes: b, ext: art(b) } : null
  } catch { return null }
}
// Dateityp am Inhalt erkennen, nicht am Kopf der Antwort
export function art (b) {
  if (!Buffer.isBuffer(b) || b.length < 12) return null
  if (b.readUInt32BE(0) === 0x89504e47) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b.toString('ascii', 0, 4) === 'GIF8') return 'gif'
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  return null
}
export async function vorschau (id) { const t = await finde(id); return t && lade(t.klein, 1_000_000) }

/** Bild zum Ablegen: { bytes, ext, bild }. PNG im Original (Transparenz), Fotos auf höchstens 1920 Pixel verkleinert. */
export async function hole (id) {
  const t = await finde(id)
  if (!t) return null
  const gross = /^https:\/\/images\.sodix\.de\/download\/\d+\/\d+\//.test(t.klein) ? t.klein.replace(/\/download\/\d+\/\d+\//, '/download/1920/1920/') : null
  for (const u of t.typ === 'image/png' ? [t.original, gross] : [gross, t.original]) {
    const b = u && await lade(u, MAX_MEDIA)
    if (b) return { ...b, bild: { id: t.id, ...t.bild }, nachweis: lizenzKurz(t.bild) }
  }
  return null
}
