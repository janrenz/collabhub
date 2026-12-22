// Schutz bei Importen und Abrufen von außen (Sicherheits-Audit #6 Zip-Bomben, #10 SSRF).
import { unzipSync } from 'fflate'
import dns from 'node:dns/promises'
import net from 'node:net'
import http from 'node:http'
import https from 'node:https'

// Office-Dateien sind Zip-Archive. Vor dem Entpacken die angegebenen Größen aller Einträge summieren:
// Eine kleine Datei, die sich auf Gigabytes aufbläht, wird abgelehnt, bevor Speicher belegt wird.
export const ZIP_MAX_BYTES = 200 * 1024 * 1024
export const ZIP_MAX_FILES = 5000
export function checkZip (buf, { maxBytes = ZIP_MAX_BYTES, maxFiles = ZIP_MAX_FILES } = {}) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  if (u8[0] !== 0x50 || u8[1] !== 0x4b) return // kein Zip (z. B. altes .xls), nichts zu prüfen
  let total = 0; let count = 0
  try {
    unzipSync(u8, { filter: f => { total += f.originalSize || 0; count++; return false } })
  } catch { throw new Error('Die Datei ist beschädigt oder kein gültiges Office-Dokument.') }
  if (count > maxFiles || total > maxBytes) throw new Error('Die Datei ist entpackt zu groß. Bitte eine kleinere Datei verwenden.')
}

// Nur öffentliche Adressen abrufen: keine privaten, lokalen oder Metadaten-Netze.
export function privateIp (ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  }
  const v = ip.toLowerCase()
  if (v.startsWith('::ffff:')) return privateIp(v.slice(7))
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('ff')
}
export async function publicHost (hostname) {
  const h = hostname.replace(/^\[|\]$/g, '')
  if (net.isIP(h)) return !privateIp(h)
  try {
    const all = await dns.lookup(h, { all: true })
    return all.length > 0 && all.every(a => !privateIp(a.address))
  } catch { return false }
}

// Geprüfte Adresse eines Hosts ({ address, family }) oder null, wenn er nicht (nur) öffentlich auflöst
export async function publicAddress (hostname) {
  const h = String(hostname || '').replace(/^\[|\]$/g, '')
  if (net.isIP(h)) return privateIp(h) ? null : { address: h, family: net.isIP(h) }
  try {
    const all = await dns.lookup(h, { all: true })
    if (!all.length || all.some(a => privateIp(a.address))) return null
    // IPv4 bevorzugen: Container haben oft keine IPv6-Route, und es gibt hier nur einen Verbindungsversuch
    const a = all.find(x => x.family === 4) || all[0]
    return { address: a.address, family: a.family }
  } catch { return null }
}
// GET an genau die übergebene Adresse (kein zweites Auflösen des Namens, keine Weiterleitungen).
// Ergebnis { status, type, body } oder null bei Fehler, Zeitüberschreitung oder zu großer Antwort.
export function pinnedGet (url, addr, { timeout = 6000, maxBytes = 8_000_000 } = {}) {
  return new Promise(resolve => {
    let done = false
    const finish = v => { if (!done) { done = true; clearTimeout(timer); resolve(v) } }
    let u
    try { u = new URL(url) } catch { return finish(null) }
    const lookup = (host, opts, cb) => (opts?.all ? cb(null, [{ address: addr.address, family: addr.family }]) : cb(null, addr.address, addr.family))
    const req = (u.protocol === 'https:' ? https : http).request(u, { method: 'GET', lookup, agent: false, headers: { accept: 'image/png, image/jpeg', 'user-agent': 'KI-CollabHub' } }, res => {
      const chunks = []; let size = 0
      res.on('data', c => { size += c.length; if (size > maxBytes) { req.destroy(); finish(null) } else chunks.push(c) })
      res.on('end', () => finish({ status: res.statusCode, type: String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase(), body: Buffer.concat(chunks) }))
      res.on('error', () => finish(null))
    })
    const timer = setTimeout(() => { req.destroy(); finish(null) }, timeout)
    req.on('error', () => finish(null))
    req.end()
  })
}
// Bild o. Ä. von außen holen: nur https, nur öffentliche Hosts, Verbindung zur geprüften Adresse (SSRF, auch per DNS-Rebinding, #77)
export async function publicGet (url, opts) {
  let u
  try { u = new URL(url) } catch { return null }
  if (u.protocol !== 'https:' || u.username || u.password) return null
  const addr = await publicAddress(u.hostname)
  return addr ? pinnedGet(u, addr, opts) : null
}
