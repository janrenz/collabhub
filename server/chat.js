// Chat im Browser: ein eigener Dienst, der seine Anmeldung und seine Personen von hier bekommt.
// Nur aktiv mit CHAT_URL und CHAT_SECRET. Wer in den Chat darf, legt eine Admin-Person unter /personen fest;
// Admins dürfen immer. Ablauf: Der Dienst schickt den Browser nach /chat/anmelden, bekommt einen einmaligen, kurz gültigen
// Code zurück und tauscht ihn direkt von Server zu Server gegen Name und Rolle. Es gehen nie Sitzungen oder E-Mail-Adressen hinaus.
import crypto from 'node:crypto'
import { person, humans } from './store.js'

const SECRET = process.env.CHAT_SECRET || ''
export const CHAT_URL = (() => {
  try {
    const u = new URL(process.env.CHAT_URL || '')
    return u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === 'localhost') ? u.origin : ''
  } catch { return '' }
})()
export const enabled = () => !!CHAT_URL && SECRET.length >= 32
export const allowed = p => enabled() && !!p && p.kind === 'human' && !p.blocked && (!!p.admin || !!p.chat)

const hash = s => crypto.createHash('sha256').update(String(s)).digest()
// Schlüssel des Dienstes in konstanter Zeit vergleichen
export const serviceOk = req => {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '')
  return enabled() && !!m && crypto.timingSafeEqual(hash(m[1]), hash(SECRET))
}

// Einmal-Codes nur im Arbeitsspeicher, als Hash
const CODE_MS = 60 * 1000
const codes = new Map()
export const validState = s => typeof s === 'string' && /^[\w-]{16,128}$/.test(s)
export function createCode (personId) {
  const t = Date.now()
  for (const [k, c] of codes) if (c.expires < t) codes.delete(k)
  const code = crypto.randomBytes(32).toString('base64url')
  codes.set(hash(code).toString('hex'), { personId, expires: t + CODE_MS })
  return code
}
export function redeemCode (code) {
  const k = hash(code || '').toString('hex')
  const c = codes.get(k)
  codes.delete(k)
  const p = c && c.expires >= Date.now() ? person(c.personId) : null
  return allowed(p) ? view(p) : null
}
const view = p => ({ id: p.id, name: p.name, admin: !!p.admin })
export const people = () => humans().filter(allowed).map(view)
export const startUrl = () => `${CHAT_URL}/auth/anmelden`
export const returnUrl = (code, state) => `${CHAT_URL}/auth/zurueck?${new URLSearchParams({ code, state })}`
