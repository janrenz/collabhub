// CollabHub-Datei (.collabhub): ein Asset vollständig und verlustfrei als eine JSON-Datei, zum Umziehen und Sichern
// (docs/FORMATE.md). Inhalt = plugin.sichern im Format der Art, dazu die Bilder und bei Apps der gemeinsame Speicher.
// Nicht dabei, weil es an Personen und Rechten hängt: Kommentare, frühere Fassungen, Freigaben, App-Rechte, persönliche App-Daten.
import { localMedia, saveMedia } from './media.js'
import { PUBLIC_URL } from './auth.js'
import { APP_VERSION } from './version.js'
import { plugin, gibt, neuErlaubt, neuHinweis } from './plugins.js'
import { formatVon } from './format.js'
import { MAX_DOC_BYTES, serialize, kindOf } from './docs.js'

export const VERSION = 1
export const ENDUNG = 'collabhub'
export const MAX_DATEI = '80mb'
const MARKE = 'collabhub-bild:'
const DATEI = '[a-f0-9]{40}\\.(?:png|jpe?g|gif|webp)'
const re = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

export function exportiere (meta, room) {
  const p = plugin(kindOf(meta))
  const basis = PUBLIC_URL.replace(/\/$/, '')
  const bilder = {}
  // Eigene Bilder mitgeben. Adressen anderer Server bleiben, wie sie sind.
  const mitBildern = text => text.replace(new RegExp(`(?:${re(basis)}|(?<![\\w.:%-]))/media/(${DATEI})`, 'g'), (alles, name) => {
    if (!bilder[name]) { const m = localMedia(`${basis}/media/${name}`); if (!m) return alles; bilder[name] = m.data.toString('base64') }
    return MARKE + name
  })
  const inhalt = mitBildern(serialize(room))
  const zusatz = p.zusatz?.(room)
  return JSON.stringify({
    format: 'collabhub-datei', version: VERSION, app: APP_VERSION, erstellt: new Date().toISOString(),
    art: p.id, artFormat: formatVon(p), titel: meta.title || '', inhalt,
    ...(zusatz ? { zusatz: JSON.parse(mitBildern(JSON.stringify(zusatz))) } : {}),
    ...(Object.keys(bilder).length ? { bilder } : {})
  })
}

// Rückgabe wie bei den Importen der Arten: { art, titel, inhalt, format, danach }
export function lies (buf) {
  let d
  try { d = JSON.parse(buf.toString('utf8')) } catch { throw new Error('Das ist keine lesbare CollabHub-Datei.') }
  if (d?.format !== 'collabhub-datei' || typeof d.inhalt !== 'string') throw new Error('Das ist keine CollabHub-Datei.')
  if (!(Number(d.version) <= VERSION)) throw new Error('Diese Datei stammt aus einer neueren Version von CollabHub.')
  if (!gibt(d.art)) throw new Error(`Für die Art „${String(d.art).slice(0, 40)}“ fehlt auf diesem Server das Plugin.`)
  if (!neuErlaubt(d.art)) throw new Error(neuHinweis(d.art))
  const p = plugin(d.art)
  const format = Number(d.artFormat) || 1
  if (format > formatVon(p)) throw new Error(`„${p.name}“ ist auf diesem Server älter als die Datei.`)
  if (Buffer.byteLength(d.inhalt) > MAX_DOC_BYTES) throw new Error('Der Inhalt ist zu groß.')
  const neu = new Map(); let fehlt = 0
  // Name und Adresse eines Bilds bestimmt der Inhalt (Hash), nicht die Datei
  for (const [name, b64] of Object.entries(d.bilder && typeof d.bilder === 'object' ? d.bilder : {})) {
    if (!new RegExp(`^${DATEI}$`).test(name) || typeof b64 !== 'string') continue
    neu.set(name, saveMedia(Buffer.from(b64, 'base64'), name.split('.').pop()))
  }
  const zurueck = text => text.replace(new RegExp(`${MARKE}(${DATEI})`, 'g'), (alles, name) => { const url = neu.get(name); if (!url) fehlt++; return url || '' })
  const inhalt = zurueck(d.inhalt)
  const zusatz = d.zusatz && typeof d.zusatz === 'object' ? JSON.parse(zurueck(JSON.stringify(d.zusatz))) : null
  return { art: p, titel: String(d.titel || 'Import').slice(0, 200), inhalt, format, zusatz, hinweise: fehlt ? [`${fehlt} ${fehlt === 1 ? 'Bild fehlt' : 'Bilder fehlen'} in der Datei.`] : [] }
}
