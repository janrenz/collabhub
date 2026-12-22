// Öffentliche Links: jede Person mit dem Link kann den aktuellen Stand LESEN, ohne Konto.
// Nie bearbeiten, keine Live-Verbindung, keine Notizen, Kommentare oder Versionen.
// Optional mit Passcode (scrypt) und Ablaufdatum; jederzeit widerrufbar oder erneuerbar.
import crypto from 'node:crypto'
import { db, save, hash, secret, now } from './store.js'

export const KINDS = ['text', 'sheet', 'slides', 'db', 'einheit', 'board'] // Apps führen Code aus: vorerst nicht öffentlich
export const DAYS = { 1: '1 Tag', 7: '7 Tage', 30: '30 Tage', 0: 'unbegrenzt' }
export const PASS_MIN = 6
const DAY = 24 * 3600 * 1000
const COOKIE_MS = 12 * 3600 * 1000

const serverKey = () => {
  const s = db()
  if (!s.pubKey) { s.pubKey = crypto.randomBytes(32).toString('hex'); save() }
  return s.pubKey
}
const scrypt = (pass, salt) => crypto.scryptSync(String(pass), salt, 32).toString('hex')

export function active (meta) {
  const p = meta?.pub
  // Im Papierkorb gilt auch der öffentliche Link nicht (#73); nach dem Wiederherstellen wieder
  if (!p || !p.token || meta.trashed) return null
  if (p.expires && p.expires < now()) return null
  return p
}

// Legt einen neuen Link an (ersetzt einen alten). Rückgabe: { ok } oder { error }
export function create (meta, actor, { passcode = '', days = 30 } = {}) {
  passcode = String(passcode || '')
  if (passcode && passcode.length < PASS_MIN) return { error: `Der Passcode braucht mindestens ${PASS_MIN} Zeichen.` }
  if (passcode.length > 200) return { error: 'Der Passcode ist zu lang.' }
  const d = Number(days)
  const dd = Object.hasOwn(DAYS, String(d)) ? d : 30
  const token = secret('')
  const salt = passcode ? crypto.randomBytes(16).toString('hex') : null
  meta.pub = {
    token, th: hash(token), created: now(), by: actor.id,
    expires: dd ? now() + dd * DAY : null,
    pass: passcode ? { salt, h: scrypt(passcode, salt) } : null,
    views: 0, lastView: null
  }
  save()
  return { ok: true }
}

export function revoke (meta) { delete meta.pub; save() }

export const find = token => {
  if (typeof token !== 'string' || token.length < 20 || token.length > 64) return null
  const th = hash(token)
  return Object.values(db().docs).find(m => m.pub?.th === th && active(m)) || null
}

// Fehlversuche je Link begrenzen (gegen Durchprobieren): 10 je 15 Minuten
const fails = new Map()
const WINDOW = 15 * 60 * 1000
export function locked (meta) {
  const f = fails.get(meta.pub.th)
  return !!(f && f.n >= 10 && now() - f.t < WINDOW)
}
export function checkPass (meta, pass) {
  const p = meta.pub.pass
  if (!p) return true
  if (locked(meta)) return false
  const a = Buffer.from(scrypt(String(pass || '').slice(0, 200), p.salt), 'hex')
  const ok = crypto.timingSafeEqual(a, Buffer.from(p.h, 'hex'))
  if (!ok) {
    const f = fails.get(meta.pub.th)
    fails.set(meta.pub.th, f && now() - f.t < WINDOW ? { n: f.n + 1, t: f.t } : { n: 1, t: now() })
  } else fails.delete(meta.pub.th)
  return ok
}

// Nachweis „Passcode eingegeben“ als signiertes Cookie; ein neuer Passcode oder Link macht alte ungültig
const sig = (meta, exp) => crypto.createHmac('sha256', serverKey()).update(`${meta.pub.th}.${meta.pub.pass?.h || ''}.${exp}`).digest('base64url')
export const cookieName = meta => `wk_pub_${meta.pub.th.slice(0, 12)}`
export function passCookie (meta) {
  const exp = now() + COOKIE_MS
  return { value: `${exp}.${sig(meta, exp)}`, maxAge: COOKIE_MS }
}
export function cookieOk (meta, value) {
  if (!meta.pub.pass) return true
  const [exp, s] = String(value || '').split('.')
  if (!exp || !s || Number(exp) < now()) return false
  const want = Buffer.from(sig(meta, exp))
  const got = Buffer.from(s)
  return want.length === got.length && crypto.timingSafeEqual(want, got)
}

export function counted (meta) { meta.pub.views = (meta.pub.views || 0) + 1; meta.pub.lastView = now(); save() }

// Was die besitzende Person im Teilen-Bereich sieht
export const info = (meta, base) => {
  const p = active(meta)
  if (!p) return meta.pub ? { expired: true } : null
  return { url: `${base}/s/${p.token}`, expires: p.expires, pass: !!p.pass, views: p.views || 0, lastView: p.lastView, created: p.created }
}
