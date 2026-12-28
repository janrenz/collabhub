// Einfacher Speicher: eine JSON-Datei für Personen, Sitzungen, OAuth und Dokument-Metadaten.
// Geheimnisse (Sitzungen, Tokens, Schlüssel, Login-Links) liegen nur als SHA-256-Hash vor.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { APP_VERSION } from './version.js'

export const DATA_DIR = process.env.DATA_DIR || '/data'
fs.mkdirSync(path.join(DATA_DIR, 'docs'), { recursive: true })
const FILE = path.join(DATA_DIR, 'state.json')

const empty = () => ({
  people: {},      // id -> { id, name, email, color, kind: 'human'|'agent', principal?, admin?, created }
  sessions: {},    // hash -> { personId, expires }
  loginLinks: {},  // hash -> { personId, expires }
  clients: {},     // client_id -> OAuth-Client (dynamische Registrierung)
  pending: {},     // id -> { clientId, params, expires }
  codes: {},       // hash -> { clientId, personId, agentId, challenge, redirectUri, resource, expires }
  tokens: {},      // hash -> { type: 'access'|'refresh'|'key', agentId, clientId, expires }
  plugins: {},     // id -> true|false, von Admins geschaltet (server/plugins.js); ohne Eintrag gilt der Standard
  docs: {},        // id -> { id, title, owner, team, editors: [], project?, created, updated }
  vorlagen: {},    // id -> eigene Präsentationsvorlage { id, owner, name, design, created, trashed? } (server/vorlagen.js)
  projects: {}     // id -> { id, title, description, owner, members: [], team, items: [Dokument-IDs in Reihenfolge], buzz?, trashed?, created, updated }
})

let state = empty()
try { state = { ...empty(), ...JSON.parse(fs.readFileSync(FILE, 'utf8')) } } catch {}

let timer = null
export function save () {
  clearTimeout(timer)
  timer = setTimeout(flush, 200)
}
export function flush () {
  clearTimeout(timer)
  const tmp = FILE + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1))
  fs.renameSync(tmp, FILE)
}

export const db = () => state
export const hash = s => crypto.createHash('sha256').update(s).digest('hex')
export const secret = (prefix = '') => prefix + crypto.randomBytes(24).toString('base64url')
export const newId = () => crypto.randomBytes(8).toString('hex')
export const now = () => Date.now()

// Kräftige Töne: weiße Initialen darauf erreichen mindestens 4,5:1 (WCAG AA).
export const COLORS = ['#2563eb', '#be185d', '#047857', '#b45309', '#7c3aed', '#0e7490', '#dc2626', '#4d7c0f']
// Frühere, zu helle Töne bestehender Personen beim Laden ersetzen.
const DARKER = { '#db2777': '#be185d', '#059669': '#047857', '#d97706': '#b45309', '#0891b2': '#0e7490', '#65a30d': '#4d7c0f' }
for (const p of Object.values(state.people || {})) if (DARKER[p.color]) p.color = DARKER[p.color]
export const pickColor = seed => COLORS[parseInt(hash(seed).slice(0, 6), 16) % COLORS.length]

export function createPerson ({ name, email = '', kind = 'human', principal = null, admin = false }) {
  const id = newId()
  state.people[id] = { id, name, email: email.toLowerCase(), kind, principal, admin, color: pickColor(id), created: now(), ...(kind === 'human' ? { neuBis: APP_VERSION } : {}) }
  save()
  return state.people[id]
}
export const person = id => Object.hasOwn(state.people, String(id)) ? state.people[id] : undefined
export const personByEmail = email => Object.values(state.people).find(p => p.kind === 'human' && p.email && p.email === email.toLowerCase())
export const humans = () => Object.values(state.people).filter(p => p.kind === 'human')

// Menschliche Person hinter einem Akteur (Agenten handeln im Auftrag)
// Gesperrte Personen (#4) und ihre Agenten haben keine Rechte mehr: principalOf liefert dann null.
export const principalOf = p => { const q = p && p.kind === 'agent' ? person(p.principal) : p; return q && !q.blocked ? q : null }

export function gc () {
  const t = now()
  for (const key of ['sessions', 'loginLinks', 'pending', 'codes', 'tokens', 'nostrChallenges', 'nostrPending']) {
    for (const [k, v] of Object.entries(state[key] || {})) if (v.expires && v.expires < t) delete state[key][k]
  }
  save()
}
setInterval(gc, 60 * 60 * 1000).unref()
// E-Mail-Domain einer Person ('' ohne E-Mail). Ohne eigene Domain gilt jede als passend.
export const domainOf = p => String(p?.email || '').toLowerCase().split('@')[1] || ''
export const sameDomain = (me, p) => !domainOf(me) || domainOf(me) === domainOf(p)
// Verwaltung von Personen (#4): Admins alle Menschen, Org-Admins die Menschen ihrer E-Mail-Domain (ohne Admins)
export const isPeopleAdmin = me => !!me && !me.blocked && (!!me.admin || (!!me.orgAdmin && !!domainOf(me)))
export const managedHumans = me => !isPeopleAdmin(me) ? [] : humans().filter(p => me.admin || domainOf(p) === domainOf(me))
export const canManage = (me, p) => isPeopleAdmin(me) && !!p && p.kind === 'human' && p.id !== me.id && (me.admin || (domainOf(p) === domainOf(me) && !p.admin))
