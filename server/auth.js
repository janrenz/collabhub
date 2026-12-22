// Anmeldung: Menschen per Login-Link oder Microsoft 365, Agenten per OAuth (MCP-Spezifikation) oder Agenten-Schlüssel.
import crypto from 'node:crypto'
import { db, save, hash, secret, newId, now, person, personByEmail, createPerson } from './store.js'
import { schnorr } from '@noble/curves/secp256k1.js'
import { InvalidGrantError, InvalidTokenError, InvalidRequestError } from '@modelcontextprotocol/sdk/server/auth/errors.js'

const DAY = 24 * 3600 * 1000
export const PUBLIC_URL = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '')
const SECURE = PUBLIC_URL.startsWith('https://')
const COOKIE = 'wk_session'

// ---------- Sitzungen (Browser) ----------
export function startSession (res, personId) {
  const s = secret()
  db().sessions[hash(s)] = { personId, expires: now() + 30 * DAY }
  save()
  res.cookie(COOKIE, s, { httpOnly: true, secure: SECURE, sameSite: 'lax', maxAge: 30 * DAY, path: '/' })
}
export function sessionPerson (cookieValue) {
  if (!cookieValue) return null
  const s = db().sessions[hash(cookieValue)]
  if (!s || s.expires < now()) return null
  const p = person(s.personId)
  return p && !p.blocked ? p : null
}
export function currentPerson (req) { return sessionPerson(req.cookies?.[COOKIE]) }
export function endSession (req, res) {
  const c = req.cookies?.[COOKIE]
  if (c) { delete db().sessions[hash(c)]; save() }
  res.clearCookie(COOKIE, { path: '/' })
}

// ---------- Login-Links (einmalig; Einladungen 7 Tage, für sich selbst kürzer) ----------
export const SELF_LINK_MINUTES = 15
export function createLoginLink (personId, ttl = 7 * DAY) {
  const s = secret('ll_')
  db().loginLinks[hash(s)] = { personId, expires: now() + ttl }
  save()
  return `${PUBLIC_URL}/login/link?t=${s}`
}
export function peekLoginLink (token) {
  const l = db().loginLinks[hash(token || '')]
  return Boolean(l && l.expires >= now() && !person(l.personId)?.blocked)
}
export function redeemLoginLink (token) {
  const h = hash(token || '')
  const l = db().loginLinks[h]
  if (!l || l.expires < now() || person(l.personId)?.blocked) return null
  delete db().loginLinks[h]
  save()
  return person(l.personId)
}

// ---------- Microsoft 365 (optional, per Umgebungsvariablen) ----------
const MS = {
  tenant: process.env.MS_TENANT_ID || 'organizations',
  clientId: process.env.MS_CLIENT_ID,
  clientSecret: process.env.MS_CLIENT_SECRET,
  domains: (process.env.ALLOWED_EMAIL_DOMAINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
  // Erlaubte Entra-Tenants (IDs). Ohne Angabe: nur der Tenant aus MS_TENANT_ID, falls das eine konkrete ID ist.
  tenants: (process.env.MS_ALLOWED_TENANTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
}
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const allowedTenants = () => MS.tenants.length ? MS.tenants : (GUID.test(MS.tenant.toLowerCase()) ? [MS.tenant.toLowerCase()] : [])
export const msEnabled = () => Boolean(MS.clientId && MS.clientSecret)
const msPending = new Map() // state -> { verifier, next, expires }

export function msStart (next) {
  const state = secret()
  const verifier = secret()
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url')
  for (const [k, v] of msPending) if (v.expires < now()) msPending.delete(k)
  if (msPending.size > 10000) throw new Error('Zu viele Anmeldungen gleichzeitig, bitte gleich noch einmal.')
  msPending.set(state, { verifier, next, expires: now() + 10 * 60 * 1000 })
  const u = new URL(`https://login.microsoftonline.com/${MS.tenant}/oauth2/v2.0/authorize`)
  u.search = new URLSearchParams({
    client_id: MS.clientId, response_type: 'code', redirect_uri: `${PUBLIC_URL}/login/microsoft/callback`,
    response_mode: 'query', scope: 'openid profile email', state, code_challenge: challenge, code_challenge_method: 'S256'
  })
  return u.toString()
}
export async function msCallback ({ code, state }) {
  const p = msPending.get(state)
  msPending.delete(state)
  if (!p || p.expires < now()) throw new Error('Anmeldung abgelaufen, bitte noch einmal.')
  const r = await fetch(`https://login.microsoftonline.com/${MS.tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: MS.clientId, client_secret: MS.clientSecret, grant_type: 'authorization_code', code,
      redirect_uri: `${PUBLIC_URL}/login/microsoft/callback`, code_verifier: p.verifier
    })
  })
  const t = await r.json()
  if (!t.id_token) throw new Error('Microsoft hat die Anmeldung abgelehnt.')
  // id_token kommt direkt vom Token-Endpunkt über TLS; für den Prototyp genügt das Auslesen.
  let claims
  try { claims = JSON.parse(Buffer.from(String(t.id_token).split('.')[1] || '', 'base64url').toString()) } catch { throw new Error('Microsoft-Antwort unlesbar.') }
  // Nur Konten aus freigegebenen Tenants: E-Mail und preferred_username kann man in einem fremden
  // Tenant frei setzen („nOAuth“). Deshalb Tenant prüfen und das Konto an die feste Objekt-ID (tid/oid) binden.
  const tid = String(claims.tid || '').toLowerCase()
  const oid = String(claims.oid || '')
  if (claims.aud !== MS.clientId || !tid || !oid) throw new Error('Microsoft-Antwort passt nicht zu dieser Anwendung.')
  if (!allowedTenants().includes(tid)) throw new Error('Diese Organisation ist hier nicht freigeschaltet.')
  const msId = `${tid}:${oid}`
  const email = (claims.email || claims.preferred_username || '').toLowerCase()
  let who = Object.values(db().people).find(x => x.kind === 'human' && x.msId === msId)
  if (!who) {
    who = email && personByEmail(email)
    if (who?.msId) throw new Error('Dieses Konto ist schon mit einer anderen Microsoft-Anmeldung verknüpft.')
    if (!who) {
      const domain = email.split('@')[1]
      if (!email || !MS.domains.includes(domain)) throw new Error(`${email || 'Dieses Konto'} ist hier noch nicht freigeschaltet.`)
      who = createPerson({ name: claims.name || email, email })
    }
    who.msId = msId
    save()
  }
  if (who.blocked) throw new Error('Dieses Konto ist gesperrt. Bitte wende dich an die Verwaltung deiner Organisation.')
  return { who, next: p.next }
}

// ---------- Einbettung (MCP App): kurzlebiger Schlüssel für genau ein Dokument ----------
// Die Oberfläche in Claude o. Ä. arbeitet als die Person, in deren Auftrag der Agent handelt.
export function createEmbedToken (actor, docId) {
  const t = secret('em_')
  const principal = actor.kind === 'agent' ? actor.principal : actor.id
  db().tokens[hash(t)] = { type: 'embed', agentId: principal, docId, clientId: 'embed', expires: now() + 2 * 3600 * 1000 }
  save()
  return t
}
export function embedPerson (token, docId) {
  const t = token && db().tokens[hash(token)]
  if (!t || t.type !== 'embed' || t.expires < now() || t.docId !== docId) return null
  const p = person(t.agentId)
  return p && !p.blocked ? p : null
}

// ---------- Agenten ----------
export function agentFor (principal, name) {
  const existing = Object.values(db().people).find(p => p.kind === 'agent' && p.principal === principal.id && p.name === name)
  return existing || createPerson({ name, kind: 'agent', principal: principal.id })
}
export function createAgentKey (principal, name) {
  const agent = agentFor(principal, name)
  const key = secret('wk_')
  db().tokens[hash(key)] = { type: 'key', agentId: agent.id, clientId: 'agent-key', label: name, created: now(), expires: now() + 365 * DAY }
  save()
  return { agent, key }
}
export function listGrants (principalId) {
  return Object.entries(db().tokens)
    .filter(([, t]) => (t.type === 'key' || t.type === 'refresh') && person(t.agentId)?.principal === principalId)
    .map(([h, t]) => ({ id: h.slice(0, 12), type: t.type, agent: person(t.agentId)?.name, created: t.created, expires: t.expires }))
}
// Gesperrte Person (#4): alle Sitzungen und Login-Links sofort ungültig
export function endAllSessions (personId) {
  for (const key of ['sessions', 'loginLinks']) for (const [k, v] of Object.entries(db()[key])) if (v.personId === personId) delete db()[key][k]
  save()
}
export function revokeGrant (principalId, shortId) {
  const tokens = db().tokens
  for (const [h, t] of Object.entries(tokens)) {
    if (h.startsWith(shortId) && person(t.agentId)?.principal === principalId) {
      // mit dem Refresh-Token auch die Access-Tokens desselben Zugriffs entfernen
      for (const [h2, t2] of Object.entries(tokens)) if (t2.grant && t2.grant === t.grant && t.grant) delete tokens[h2]
      delete tokens[h]
    }
  }
  save()
}

// ---------- OAuth-Server für MCP-Clients (Claude Code, Claude Desktop, …) ----------
export const clientsStore = {
  getClient: id => db().clients[id],
  registerClient (client) {
    const full = { ...client, client_id: newId() + newId(), client_id_issued_at: Math.floor(now() / 1000) }
    db().clients[full.client_id] = full
    save()
    return full
  }
}

function issueTokens (agentId, clientId, grant = newId()) {
  const access = secret('at_')
  const refresh = secret('rt_')
  db().tokens[hash(access)] = { type: 'access', agentId, clientId, grant, expires: now() + 7 * DAY }
  db().tokens[hash(refresh)] = { type: 'refresh', agentId, clientId, grant, created: now(), expires: now() + 90 * DAY }
  save()
  return { access_token: access, token_type: 'bearer', expires_in: 7 * 24 * 3600, refresh_token: refresh }
}

export const provider = {
  clientsStore,
  async authorize (client, params, res) {
    const id = newId()
    db().pending[id] = { clientId: client.client_id, params: { ...params, resource: params.resource?.href }, expires: now() + 15 * 60 * 1000 }
    save()
    res.redirect(`${PUBLIC_URL}/oauth/consent?req=${id}`)
  },
  async challengeForAuthorizationCode (client, code) {
    const c = db().codes[hash(code)]
    if (!c || c.clientId !== client.client_id) throw new InvalidGrantError('Unbekannter Code')
    return c.challenge
  },
  async exchangeAuthorizationCode (client, code, _verifier, redirectUri) {
    const h = hash(code)
    const c = db().codes[h]
    if (!c || c.clientId !== client.client_id || c.expires < now()) throw new InvalidGrantError('Code ungültig oder abgelaufen')
    if (redirectUri && redirectUri !== c.redirectUri) throw new InvalidGrantError('redirect_uri passt nicht')
    delete db().codes[h]
    return issueTokens(c.agentId, client.client_id)
  },
  async exchangeRefreshToken (client, refreshToken) {
    const h = hash(refreshToken)
    const t = db().tokens[h]
    if (!t || t.type !== 'refresh' || t.clientId !== client.client_id || t.expires < now()) throw new InvalidGrantError('Refresh-Token ungültig')
    delete db().tokens[h]
    for (const [h2, t2] of Object.entries(db().tokens)) if (t2.grant === t.grant && t2.type === 'access') delete db().tokens[h2]
    return issueTokens(t.agentId, client.client_id, t.grant)
  },
  async verifyAccessToken (token) {
    const t = db().tokens[hash(token)]
    if (!t || (t.type !== 'access' && t.type !== 'key') || t.expires < now()) throw new InvalidTokenError('Token ungültig oder abgelaufen')
    const agent = person(t.agentId)
    if (!agent || !person(agent.principal)) throw new InvalidTokenError('Agent nicht mehr vorhanden')
    if (person(agent.principal).blocked) throw new InvalidTokenError('Die Person, für die der Agent arbeitet, ist gesperrt')
    return { token, clientId: t.clientId, scopes: ['werkzeuge'], expiresAt: Math.floor(t.expires / 1000), extra: { agentId: agent.id } }
  },
  async revokeToken (client, { token }) {
    const h = hash(token)
    if (db().tokens[h]?.clientId === client.client_id) { delete db().tokens[h]; save() }
  }
}

// Nach Zustimmung im Browser: Code ausstellen und zum Client zurückleiten
export function approvePending (reqId, principal, agentName) {
  const p = db().pending[reqId]
  if (!p || p.expires < now()) throw new InvalidRequestError('Anfrage abgelaufen, bitte im Client neu verbinden.')
  delete db().pending[reqId]
  const agent = agentFor(principal, agentName)
  const code = secret('ac_')
  db().codes[hash(code)] = {
    clientId: p.clientId, agentId: agent.id, challenge: p.params.codeChallenge,
    redirectUri: p.params.redirectUri, expires: now() + 5 * 60 * 1000
  }
  // Zugriff in der Übersicht sichtbar machen
  save()
  const u = new URL(p.params.redirectUri)
  u.searchParams.set('code', code)
  if (p.params.state) u.searchParams.set('state', p.params.state)
  return u.toString()
}
export function denyPending (reqId) {
  const p = db().pending[reqId]
  if (!p) return null
  delete db().pending[reqId]
  save()
  const u = new URL(p.params.redirectUri)
  u.searchParams.set('error', 'access_denied')
  if (p.params.state) u.searchParams.set('state', p.params.state)
  return u.toString()
}
export const pendingInfo = reqId => {
  const p = Object.hasOwn(db().pending, reqId) ? db().pending[reqId] : null
  if (!p || p.expires < now()) return null
  return { client: db().clients[p.clientId], redirectUri: p.params?.redirectUri }
}

// ---------- Nostr-Anmeldung (Buzz-Plugins) ----------
// Ablauf: GET /api/nostr/challenge -> das Plugin veröffentlicht über Buzz ein signiertes
// Ereignis kind 30078 (d=collabhub-login, content={challenge, origin}) und schickt es an
// POST /api/nostr/login. Ein unbekannter Schlüssel muss einmal im Browser von einer
// angemeldeten Person verbunden werden (für sich selbst oder für einen eigenen Agenten).
export const NOSTR_KIND = 30078
export const NOSTR_KINDS = [30078, 45010]
export const NOSTR_D = 'collabhub-login'
// NIP-AR verlangt einen Typ mit Punkt; Buzz-Relays lehnen 45010 ohne vollständigen Umschlag ab.
export const NOSTR_TYPES = [NOSTR_D, 'collabhub.login']
const CHALLENGE_TTL = 5 * 60 * 1000
const LINK_TTL = 10 * 60 * 1000
const NOSTR_TOKEN_TTL = 30 * DAY
const HEX64 = /^[0-9a-f]{64}$/
const store = name => (db()[name] ||= {})

// Das Ereignis liegt danach öffentlich auf dem Relay. Damit es niemand abfängt und selbst
// einlöst, gehört zur Herausforderung ein Geheimnis, das nur der Anfragende kennt und
// beim Login mitschickt (es steht nie im Ereignis).
// Obergrenze für offene Herausforderungen und Verbindungsanfragen (#75): beide entstehen ohne Anmeldung
export const NOSTR_MAX_OPEN = Number(process.env.NOSTR_MAX_OPEN) || 5000
const BUSY = 'Gerade laufen zu viele Anmeldungen. Bitte gleich noch einmal.'
export function nostrChallenge () {
  const all = store('nostrChallenges')
  for (const [h, v] of Object.entries(all)) if (v.expires < now()) delete all[h]
  if (Object.keys(all).length >= NOSTR_MAX_OPEN) throw new Error(BUSY)
  const c = secret('nc_')
  const k = secret('nk_')
  all[hash(c)] = { expires: now() + CHALLENGE_TTL, key: hash(k) }
  save()
  return { challenge: c, secret: k }
}

const hexToBytes = h => Uint8Array.from(Buffer.from(h, 'hex'))
export function nostrEventId (ev) {
  const ser = JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content])
  return crypto.createHash('sha256').update(ser).digest('hex')
}
// Prüft Form, Signatur, Frische und Herausforderung (einmalig). Gibt den Pubkey zurück oder wirft.
export function verifyNostrLogin (ev, key) {
  if (!ev || typeof ev !== 'object') throw new Error('Kein Ereignis')
  const { id, pubkey, sig, kind, created_at: at, tags, content } = ev
  if (!HEX64.test(id || '') || !HEX64.test(pubkey || '') || !/^[0-9a-f]{128}$/.test(sig || '')) throw new Error('Ereignis unvollständig')
  // 30078 (allgemein) oder 45010 (NIP-AR): Buzz-Plugins können für die Person nur Artefakte (45010)
  // signieren, und zwar ohne sie zu veröffentlichen. Kennzeichen: Tag d = collabhub-login oder
  // type = collabhub-login / collabhub.login (NIP-AR-Umschlag mit ar, d, h, type, title, op).
  if (!NOSTR_KINDS.includes(kind) || !Array.isArray(tags) || typeof content !== 'string') throw new Error('Falsche Ereignisart')
  if (!tags.some(t => Array.isArray(t) && ((t[0] === 'd' && t[1] === NOSTR_D) || (t[0] === 'type' && NOSTR_TYPES.includes(t[1]))))) throw new Error('Falsches Ereignis')
  if (!Number.isInteger(at) || Math.abs(Date.now() / 1000 - at) > CHALLENGE_TTL / 1000) throw new Error('Ereignis zu alt')
  if (nostrEventId(ev) !== id) throw new Error('Ereignis-ID passt nicht')
  if (!schnorr.verify(hexToBytes(sig), hexToBytes(id), hexToBytes(pubkey))) throw new Error('Signatur ungültig')
  let body
  try { body = JSON.parse(content) } catch { throw new Error('Inhalt unlesbar') }
  if (body.origin !== new URL(PUBLIC_URL).origin) throw new Error('Falsche Adresse')
  const all = store('nostrChallenges')
  const h = hash(String(body.challenge || ''))
  if (!all[h] || all[h].expires < now()) throw new Error('Herausforderung unbekannt oder abgelaufen')
  const okKey = all[h].key === hash(String(key || ''))
  delete all[h]
  save()
  if (!okKey) throw new Error('Geheimnis passt nicht zur Herausforderung')
  save()
  return pubkey
}

export const nostrLinkOf = pubkey => store('nostrKeys')[pubkey] || null
export function nostrLogin (pubkey) {
  const link = nostrLinkOf(pubkey)
  const p = link && person(link.personId)
  if (!p || p.blocked || (p.kind === 'agent' && (!person(p.principal) || person(p.principal).blocked))) {
    const pend = store('nostrPending')
    for (const [h, v] of Object.entries(pend)) if (v.expires < now()) delete pend[h]
    if (Object.keys(pend).length >= NOSTR_MAX_OPEN) throw new Error(BUSY)
    const r = secret('nl_')
    pend[hash(r)] = { pubkey, expires: now() + LINK_TTL }
    save()
    return { needsLink: true, link: `${PUBLIC_URL}/nostr/verbinden?r=${r}` }
  }
  const t = secret(p.kind === 'agent' ? 'wk_' : 'nt_')
  // Agenten bekommen einen MCP-tauglichen Schlüssel, Menschen eine Sitzung für /api.
  db().tokens[hash(t)] = p.kind === 'agent'
    ? { type: 'key', agentId: p.id, clientId: 'nostr', label: `Nostr ${pubkey.slice(0, 8)}`, created: now(), expires: now() + NOSTR_TOKEN_TTL }
    : { type: 'nostr', personId: p.id, pubkey, created: now(), expires: now() + NOSTR_TOKEN_TTL }
  link.lastUsed = now()
  save()
  return { token: t, expiresIn: NOSTR_TOKEN_TTL / 1000, person: { name: p.name, kind: p.kind } }
}
export function nostrPending (r) {
  const x = store('nostrPending')[hash(r || '')]
  return x && x.expires >= now() ? x : null
}
// Verbindet den Schlüssel aus einer offenen Anfrage mit der Person selbst oder einem ihrer Agenten.
export function confirmNostrLink (r, me, agentName = '') {
  const pend = nostrPending(r)
  if (!pend) return null
  delete store('nostrPending')[hash(r)]
  const target = agentName ? agentFor(me, agentName.trim().slice(0, 60)) : me
  store('nostrKeys')[pend.pubkey] = { personId: target.id, by: me.id, created: now() }
  save()
  return { pubkey: pend.pubkey, target }
}
export function nostrKeysFor (me) {
  return Object.entries(store('nostrKeys'))
    .map(([pubkey, l]) => ({ pubkey, ...l, target: person(l.personId) }))
    .filter(k => k.target && (k.target.id === me.id || k.target.principal === me.id))
}
export function unlinkNostrKey (me, pubkey) {
  const k = nostrKeysFor(me).find(x => x.pubkey === pubkey)
  if (!k) return false
  delete store('nostrKeys')[pubkey]
  for (const [h, t] of Object.entries(db().tokens)) if (t.pubkey === pubkey || (t.clientId === 'nostr' && t.agentId === k.target.id)) delete db().tokens[h]
  save()
  return true
}
// Bearer-Sitzung für Menschen (nur Header, nie Cookie; daher kein CSRF-Risiko)
export function bearerPerson (req) {
  const tok = req.get?.('authorization')?.match(/^Bearer (nt_\S+)$/)?.[1]
  if (!tok) return null
  const t = db().tokens[hash(tok)]
  if (!t || t.type !== 'nostr' || t.expires < now()) return null
  const p = person(t.personId)
  return p && !p.blocked ? p : null
}

export const tokenHash = hash
