// Ersatz für MUNDO in Tests (per --import vor dem Server geladen): Es geht nie eine Anfrage ins Netz.
import zlib from 'node:zlib'
const echt = globalThis.fetch
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const stueck = (typ, d) => { const t = Buffer.concat([Buffer.from(typ), d]); const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(t)); return Buffer.concat([l, t, c]) }
// Einfarbiges PNG
export function png (w, h, [r, g, b]) {
  const kopf = Buffer.alloc(13); kopf.writeUInt32BE(w, 0); kopf.writeUInt32BE(h, 4); kopf[8] = 8; kopf[9] = 2
  const zeile = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(w).fill(Buffer.from([r, g, b])))])
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), stueck('IHDR', kopf), stueck('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(zeile)))), stueck('IEND', Buffer.alloc(0))])
}
export const kachel = (n, mehr = {}) => ({
  identifier: `TEST-${n}`, title: `Vulkan ${n}`, description: 'Ein Berg', authors: ['Kim Muster'], publishers: [{ name: 'Verlag' }], dataType: 'image/png', cost: 'FREE', downloadRight: true,
  license: { name: 'CC BY-SA', version: '3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/deed.de' }, source: { name: 'Sammlung' },
  thumbPreview: `https://images.sodix.de/download/256/256/ds/media/TEST-${n}.jpg`, downloadUrl: `https://download.sodix.de/dlms/${n}`, ...mehr
})
const alle = [kachel(1), kachel(2), kachel(3, { license: { name: 'Copyright' } }), kachel(4, { downloadUrl: 'https://boese.example/x.png' }), kachel(5, { downloadUrl: 'https://download.sodix.de/dlms/html' })]
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u === 'https://mundo.schule/api/search') {
    const { search, page } = JSON.parse(opts.body)
    if (search === 'kaputt') return new Response('nein', { status: 500 })
    const tiles = /^TEST-/.test(search) ? alle.filter(t => t.identifier === search) : /vulkan/i.test(search) ? (page ? [kachel(20)] : alle) : []
    return Response.json({ tiles, totalPages: /vulkan/i.test(search) ? 2 : 1, totalHits: tiles.length })
  }
  if (/\/dlms\/html$/.test(u)) return new Response('<html>'.padEnd(200), { headers: { 'content-type': 'image/png' } })
  if (/^https:\/\/(images|download)\.sodix\.de\//.test(u)) return /1920\/1920.*TEST-5/.test(u) ? new Response('weg', { status: 404 }) : new Response(png(64, 48, [30, 120, 90]))
  if (/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(u)) return echt(url, opts)
  throw new Error('Im Test nicht erlaubt: ' + u)
}
