// Große Dateien in Teilen annehmen: Buzz-Plugins können je Anfrage höchstens 1 MiB schicken.
// Ablauf: mehrmals POST /d/:id/media?vorgang=<ID>&teil=<0…>&von=<Anzahl>. Die Antwort auf den letzten fehlenden Teil ist
// dieselbe wie beim Hochladen am Stück. Teile liegen nur im Speicher und verfallen nach zwei Minuten.
import { MAX_MEDIA } from './media.js'

export const MAX_TEILE = 24
const DAUER = 2 * 60_000
const JE_PERSON = 4 // gleichzeitig offene Uploads je Person und Asset
const GESAMT = 64_000_000 // Bytes im Speicher über alle offenen Uploads
const offen = new Map() // `${wer}:${vorgang}` -> { wer, von, teile: Map, bytes, bis }

const weg = k => offen.delete(k)
const belegt = () => { let n = 0; for (const v of offen.values()) n += v.bytes; return n }
export const raeumeAuf = (jetzt = Date.now()) => { for (const [k, v] of offen) if (v.bis < jetzt) weg(k) }
setInterval(raeumeAuf, 30_000).unref()
const nein = (fehler, status = 400) => ({ fehler, status })

/** @returns {{teil: number} | {fertig: Buffer} | {fehler: string, status: number}} */
export function nimm (wer, { vorgang, teil, von }, bytes, jetzt = Date.now()) {
  raeumeAuf(jetzt)
  const n = Number(teil); const anzahl = Number(von)
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(String(vorgang)) || !Number.isInteger(anzahl) || anzahl < 1 || anzahl > MAX_TEILE || !Number.isInteger(n) || n < 0 || n >= anzahl) return nein('Upload in Teilen: vorgang, teil und von passen nicht.')
  if (!Buffer.isBuffer(bytes) || !bytes.length) return nein('Dieser Teil ist leer.')
  const k = `${wer}:${vorgang}`
  let v = offen.get(k)
  if (v && v.von !== anzahl) return nein('Upload in Teilen: von hat sich geändert.')
  if (!v && [...offen.values()].filter(o => o.wer === wer).length >= JE_PERSON) return nein('Es laufen schon mehrere Uploads. Bitte gleich noch einmal.', 429)
  const mehr = bytes.length - (v?.teile.get(n)?.length || 0)
  if ((v?.bytes || 0) + mehr > MAX_MEDIA) { weg(k); return nein('Die Datei ist zu groß (höchstens 8 MB).') }
  if (belegt() + mehr > GESAMT) return nein('Gerade laden sehr viele etwas hoch. Bitte gleich noch einmal.', 503)
  if (!v) offen.set(k, v = { wer, von: anzahl, teile: new Map(), bytes: 0 })
  v.teile.set(n, bytes); v.bytes += mehr; v.bis = jetzt + DAUER
  if (v.teile.size < anzahl) return { teil: n }
  weg(k)
  return { fertig: Buffer.concat(Array.from({ length: anzahl }, (_, i) => v.teile.get(i))) }
}
