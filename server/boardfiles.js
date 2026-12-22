// Bilder des Whiteboards beim Export, in der öffentlichen Ansicht und beim Import.
import { PUBLIC_URL as URL_ } from './auth.js'
import { saveMedia } from './media.js'

// Whiteboard-Bilder: nur eigene /media-Adressen weitergeben (Export und öffentliche Ansicht)
export function boardFiles (files) {
  const out = {}
  for (const [id, f] of Object.entries(files || {})) if (f && typeof f.url === 'string' && f.url.startsWith(URL_.replace(/\/$/, '') + '/media/') && /\/media\/[a-f0-9]{40}\.(png|jpe?g|gif|webp)$/.test(f.url)) out[id] = { id, mimeType: { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }[f.url.split('.').pop()], dataURL: f.url, created: Number(f.created) || 0 }
  return out
}
// Excalidraw-Datei: Bilder (data:-URLs) unter /media ablegen, im Dokument nur die Adresse
export function importFiles (files) {
  const out = {}
  for (const [id, f] of Object.entries(files || {}).slice(0, 200)) {
    const m = /^data:image\/(png|jpeg|gif|webp);base64,(.+)$/.exec(String(f?.dataURL || ''))
    if (!m) continue
    const url = saveMedia(Buffer.from(m[2], 'base64'), m[1] === 'jpeg' ? 'jpg' : m[1])
    if (url) out[String(id).slice(0, 80)] = { id: String(id).slice(0, 80), mimeType: `image/${m[1]}`, url, created: Number(f.created) || Date.now() }
  }
  return out
}
