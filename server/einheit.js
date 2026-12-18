// Lerneinheiten: Export (YAML im offenen Lehrwerk-Format), Import und Druck (PDF) über einen
// eigenen Druckdienst. Der Druckdienst holt die Einheit hier ab, über einen geheimen Pfad und
// eine Marke, die nur kurz gilt und nur diesen einen Stand zeigt.
import crypto from 'node:crypto'
import YAML from 'yaml'
import { toUnit, fromUnit, check } from '../shared/lehrmodel.js'

export const DRUCK_URL = (process.env.DRUCK_URL || '').replace(/\/$/, '')
const SECRET = process.env.DRUCK_SECRET || ''
export const druckBereit = () => !!(DRUCK_URL && SECRET.length >= 24)
const HERAUSGEBER = process.env.DRUCK_HERAUSGEBER || 'KI-CollabHub'
const TTL = 120_000
const marks = new Map() // Marke -> { unit, until }

export const contentOf = room => ({ meta: room.lmeta.toJSON(), items: room.litems.toArray().map(m => m.toJSON()) })
export const unitOf = (meta, room) => { const c = contentOf(room); return toUnit(meta.title, c.meta, c.items) }
export const warningsOf = room => { const c = contentOf(room); return check(c.meta, c.items) }

export const toYaml = unit => YAML.stringify(unit, { lineWidth: 0, aliasDuplicateObjects: false })

// YAML oder JSON → { title, meta, items }
export function parseUnit (text) {
  let data
  try { data = YAML.parse(String(text || ''), { maxAliasCount: 50 }) } catch (e) { throw new Error('Die Datei ist kein gültiges YAML: ' + String(e.message).split('\n')[0]) }
  if (data && data.einheit && !data.abschnitte) data = data.einheit
  if (!data || typeof data !== 'object' || !Array.isArray(data.abschnitte)) throw new Error('Keine Lerneinheit erkannt (es fehlt „abschnitte“).')
  return fromUnit(data)
}

const sweep = () => { const t = Date.now(); for (const [k, v] of marks) if (v.until < t) marks.delete(k) }

// PDF erzeugen: fassung lernende | lehrkraft
export async function pdf (docId, unit, fassung) {
  if (!druckBereit()) throw Object.assign(new Error('Der Druckdienst ist noch nicht eingerichtet.'), { status: 503 })
  sweep()
  const mark = crypto.randomBytes(18).toString('base64url')
  // Kennung = Dokument: QR-Codes führen zurück zu dieser Lerneinheit
  marks.set(mark, { unit: { ...unit, id: docId }, until: Date.now() + TTL })
  try {
    const r = await fetch(`${DRUCK_URL}/einheiten/${mark}/pdf?fassung=${fassung === 'lehrkraft' ? 'lehrkraft' : 'lernende'}`, { signal: AbortSignal.timeout(90_000) })
    if (!r.ok) {
      let msg = ''
      try { msg = (await r.json()).fehler || '' } catch {}
      throw Object.assign(new Error('Der Druckdienst konnte das PDF nicht setzen' + (msg ? ': ' + String(msg).slice(0, 300) : '.')), { status: 502 })
    }
    return Buffer.from(await r.arrayBuffer())
  } catch (e) {
    if (e.status) throw e
    throw Object.assign(new Error('Der Druckdienst ist gerade nicht erreichbar.'), { status: 502 })
  } finally { marks.delete(mark) }
}

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y) }

// Schnittstelle, die der Druckdienst als „Werk“ anspricht: /druck-werk/<geheim>/…
export function werkRoutes (app) {
  const gate = (req, res, next) => (druckBereit() && same(req.params.secret, SECRET) ? next() : res.status(404).json({ fehler: 'Nicht gefunden' }))
  app.get('/druck-werk/:secret/', gate, (req, res) => res.json({ dienst: 'werk', herausgeber: HERAUSGEBER }))
  app.get('/druck-werk/:secret/einheiten/:mark/json', gate, (req, res) => {
    sweep()
    const m = marks.get(String(req.params.mark))
    if (!m) return res.status(404).json({ fehler: 'Unbekannte Einheit' })
    res.json(m.unit)
  })
  app.get('/druck-werk/:secret/quellen/:q', gate, (req, res) => res.status(404).json({ fehler: 'Keine Quellen' }))
}
