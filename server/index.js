import { cspFor, SANDBOX_FLAGS, LOADER_HTML } from '../shared/sandbox.js'
import { withNonce, formTarget } from './csp.js'
import http from 'node:http'
import fs from 'node:fs'
import crypto from 'node:crypto'
import express from 'express'
import { z } from 'zod'
import * as Y from 'yjs'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { WebSocketServer } from 'ws'
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/sdk/server/auth/router.js'
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { cleanRefs } from '../shared/dbmodel.js'
import * as loeschen from './loeschen.js'
import { APP_VERSION, COMMIT } from './version.js'
import * as mundo from './mundo.js'
import * as einheit from './einheit.js'
import * as pdf from './pdf.js'
import { db, save, person, principalOf, humans, createPerson, personByEmail, flush, domainOf, sameDomain, isPeopleAdmin, managedHumans, canManage } from './store.js'
import * as auth from './auth.js'
import * as docs from './docs.js'
import * as projects from './projects.js'
import * as merken from './merken.js'
import * as warten from './warten.js'
import * as projectio from './projectio.js'
import { buildServer } from './mcp.js'
import * as agentguide from './agentguide.js'
import * as hilfe from './hilfe.js'
import * as kv from './kv.js'
import * as pages from './pages.js'
import { pwaRoutes } from './pwa.js'
import * as audit from './audit.js'
import * as chat from './chat.js'
import * as onboarding from './onboarding.js'
import * as suche from './suche.js'
import * as neuigkeiten from './neuigkeiten.js'
import { willkommen } from './willkommen.js'
import * as sheetio from './sheetio.js'
import { saveMedia, mediaRoute } from './media.js'
import * as teilupload from './teilupload.js'
import * as vorlagen from './vorlagen.js'
import { designAusPptx } from './pptxvorlage.js'
import { istEigeneVorlage } from '../shared/presenton/eigen.js'
import * as slidesio from './slidesio.js'
import { thumbSvg, saveAppShot } from './thumbs.js'
import { lade, alle, an, gibt, plugin, schalte, ausHinweis, inUebersicht, importe, oeffentlich, mitFassung, fuerBrowser, fehlerListe, FEHLT } from './plugins.js'
import { skillState } from '../plugins/skill/plugin.js'
import * as publink from './publink.js'
import * as skills from './skills.js'
import { skillInfo } from '../shared/skillmodel.js'
import { handleHuddle } from './huddle.js'
import { policyOf, toolBlocked, DEFAULT_POLICY, EMBED_TOOLS, foreignRef } from '../shared/policy.js'

// Erst alle Arten laden, dann Anfragen annehmen
await lade({ z, Y, basis: auth.PUBLIC_URL })

const PORT = Number(process.env.PORT || 3000)
const URL_ = auth.PUBLIC_URL
const app = express()
app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(cookieParser())
app.use('/static/fonts', (req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next() })
// Whiteboard-Bündel lädt auch in MCP Apps (fremder Ursprung): Module und Schriften brauchen CORS
app.use(['/static/board', '/static/md'], (req, res, next) => { res.set({ 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' }); next() })
// Presenton-Vorlagen (Art „presenton“): Layouts, Schriften, Icons; auch für das Buzz-Plugin (fremder Ursprung)
// Eigene Vorlagen (server/vorlagen.js): die Adresse ist nicht erratbar und steht nur in Präsentationen, die sie nutzen
app.get('/static/presenton/:id/template.json', (req, res, next) => {
  if (!istEigeneVorlage(req.params.id)) return next()
  const v = vorlagen.vorlage(req.params.id)
  res.set({ 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Cache-Control': v ? 'private, max-age=3600' : 'no-store' })
  if (!v) return res.status(404).json({ error: 'Diese Vorlage gibt es nicht mehr.' })
  res.json(v)
})
app.use('/static/presenton', (req, res, next) => { res.set({ 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' }); next() }, express.static(new URL('../presenton', import.meta.url).pathname, { maxAge: '1h', dotfiles: 'ignore', index: false, fallthrough: false }))
// Oberflächen eigener Plugins (nur ihr Ordner web/, nie der Servercode); auch für MCP Apps (fremder Ursprung)
app.use('/plugins/:id', (req, res, next) => {
  const p = gibt(req.params.id) ? plugin(req.params.id) : null
  if (!p?.dir || req.path === '/') return next()
  res.set({ 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" })
  express.static(p.dir, { maxAge: '1h', dotfiles: 'ignore', index: false, fallthrough: false })(req, res, next)
})
app.use('/static', express.static(new URL('../dist', import.meta.url).pathname, { maxAge: '1h' }))
app.get('/healthz', (_, res) => res.json({ ok: true, version: APP_VERSION, commit: COMMIT }))
pwaRoutes(app)
// Sandbox für Apps: leere Startseite, die App-Code per postMessage bekommt. Die Regeln stehen als HTTP-Kopfzeilen
// fest (CSP mit „sandbox“: eigener, leerer Ursprung ohne Cookies und Speicher, auch wenn jemand die Seite direkt
// öffnet), kein Netz, keine fremden Bilder. Nur der Hub selbst darf sie einbetten.
app.get('/sandbox', (req, res) => {
  res.set({
    'Content-Security-Policy': `${cspFor(URL_.replace(/\/$/, '') + '/media/')}; sandbox ${SANDBOX_FLAGS}; frame-ancestors 'self' ${new URL(URL_).origin}`,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'public, max-age=300'
  }).type('html').send(LOADER_HTML)
})

// Seiten dürfen nicht in fremde Rahmen (Clickjacking, z. B. auf der OAuth-Zustimmung).
// Bilder unter /media bleiben einbettbar (MCP App).
// Seiten-CSP (Sicherheits-Audit #11): Skripte nur von hier oder mit Nonce (eigene Inline-Skripte der Seiten),
// keine Inline-Handler, keine Plugins, keine fremde <base>. Bilder dürfen von https kommen (Markdown).
// Einzelne Routen (Sandbox, öffentliche Links, Medien, Exporte) setzen danach ihre eigene, strengere CSP.
const pageCsp = (nonce, formAction = '') => [
  "default-src 'self'", `script-src 'self' 'nonce-${nonce}'`, "style-src 'self' 'unsafe-inline'", `form-action 'self'${formAction ? ' ' + formAction : ''}`,
  "img-src 'self' data: blob: https:", "media-src 'self' blob: https:", "font-src 'self' data:",
  "connect-src 'self' ws: wss:", "frame-src 'self'", "worker-src 'self' blob:", "object-src 'none'",
  "base-uri 'none'", "frame-ancestors 'self'"
].join('; ')
app.use((req, res, next) => {
  if (req.path.startsWith('/media/')) return next()
  const nonce = res.locals.nonce = crypto.randomBytes(16).toString('base64')
  const send = res.send.bind(res)
  // Nur eigene Skripte bekommen das Nonce: Die Vorlagen kennzeichnen sie mit einer Marke je Prozess (csp.js, #78)
  res.send = body => send(withNonce(body, nonce))
  next()
})
app.use((req, res, next) => {
  // Alles ab hier gilt nur für die Person, die fragt: nie in fremden Zwischenspeichern (Proxy, CDN) ablegen. Ohne diese
  // Kopfzeile speichern CDNs Adressen mit Dateiendung (export.pdf) von sich aus. Öffentliche Routen setzen danach ihre eigene.
  if (!req.path.startsWith('/media/')) res.set('Cache-Control', 'private, no-store')
  if (!req.path.startsWith('/media/')) res.set({ 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': pageCsp(res.locals.nonce || ''), 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Content-Type-Options': 'nosniff', 'Permissions-Policy': 'camera=(), geolocation=(), payment=()', ...(URL_.startsWith('https:') ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}) })
  next()
})
app.get('/media/:file', mediaRoute)
// Druckdienst für Lerneinheiten holt die Einheit hier ab (geheimer Pfad, kurzlebige Marke)
einheit.werkRoutes(app)
// PDF-Dienst (pdf/) holt die Leseansicht hier ab (Geheimnis im Kopf, kurzlebige Marke)
pdf.pdfRoutes(app)
// QR-Codes auf gedruckten Arbeitsblättern führen zurück zur Lerneinheit
app.get(['/lernen/:id', '/r/:id'], (req, res) => res.redirect(302, `/d/${encodeURIComponent(String(req.params.id).slice(0, 40))}`))

// Alte Adresse (direkt auf den Ursprung): Seiten im Browser auf die öffentliche Adresse umleiten.
// Sonst fehlen dort Anmeldung und Live-Verbindung (Cookies gelten nur für die öffentliche Adresse).
// Der Weg über die öffentliche Adresse läuft durch den Cloudflare-Worker, erkennbar an „cf-worker“
// (Host und X-Forwarded-Host zeigen hinter Tunnel und Proxy immer den Ursprung).
// Schnittstellen (/mcp, /api, OAuth, WebSockets) bleiben unter beiden Adressen erreichbar.
const OLD_HOST = process.env.OLD_HOST || 'collabhub.uds.university'
app.use((req, res, next) => {
  if (req.get('cf-worker') || req.get('host') !== OLD_HOST) return next()
  if ((req.method === 'GET' || req.method === 'HEAD') && /text\/html/.test(req.get('accept') || '') && !/^\/(mcp|api|oauth|\.well-known|authorize|token|register|healthz)\b/.test(req.path)) {
    return res.redirect(302, URL_.replace(/\/$/, '') + req.originalUrl)
  }
  next()
})

// ---------- OAuth für MCP-Clients ----------
app.use(mcpAuthRouter({
  provider: auth.provider,
  issuerUrl: new URL(URL_),
  resourceServerUrl: new URL(`${URL_}/mcp`),
  scopesSupported: ['werkzeuge'],
  resourceName: 'CollabHub'
}))

const form = express.urlencoded({ extended: false })
const json = express.json({ limit: '2mb' })
const needLogin = (req, res, next) => {
  req.person = auth.currentPerson(req) || auth.bearerPerson(req)
  if (req.person && req.person.kind === 'human') return next()
  // Buzz-Plugins schicken einen Bearer-Schlüssel: ungültig -> 401 statt Umleitung
  if (/^Bearer /.test(req.get('authorization') || '')) return res.status(401).json({ error: 'Schlüssel ungültig oder abgelaufen' })
  res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`)
}
// SETUP_TOKEN in konstanter Zeit vergleichen
const setupTokenOk = t => {
  const want = process.env.SETUP_TOKEN
  if (!want || typeof t !== 'string' || !t) return false
  const a = crypto.createHash('sha256').update(t).digest()
  const b = crypto.createHash('sha256').update(want).digest()
  return crypto.timingSafeEqual(a, b)
}
// Nur Pfade auf diesem Server (#74): kein „//“, kein Backslash (Browser lesen „/\\x“ wie „//x“), keine Steuerzeichen
const ORIGIN = new URL(URL_).origin
const safeNext = n => {
  if (typeof n !== 'string' || !n.startsWith('/') || n.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(n)) return '/'
  try { return new URL(n, ORIGIN).origin === ORIGIN ? n : '/' } catch { return '/' }
}
const tooMany = (res, text) => res.status(429).set('Retry-After', '60').json({ error: text })

// Einfacher Schutz gegen fremde Formular-Posts
const sameOrigin = (req, res, next) => {
  const o = req.get('origin')
  if (o && o !== new URL(URL_).origin) return res.status(403).send('Falscher Ursprung')
  next()
}

// ---------- Anmeldung ----------
app.get('/login', (req, res) => {
  if (auth.currentPerson(req)) return res.redirect(safeNext(req.query.next))
  res.send(pages.login({ next: safeNext(req.query.next), ms: auth.msEnabled(), error: req.query.error, needsSetup: humans().length === 0 }))
})
// Login-Link: GET verbraucht nichts (Vorschauen, Link-Scanner), erst der Klick auf „Anmelden“ (POST) löst ihn ein
app.get('/login/link', (req, res) => {
  const t = String(req.query.t || '')
  if (!auth.peekLoginLink(t)) return res.status(400).send(pages.message('Link ungültig', 'Dieser Login-Link ist abgelaufen oder wurde schon benutzt. Bitte um einen neuen.'))
  res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex').send(pages.confirmLink({ token: t, next: safeNext(req.query.next) }))
})
app.post('/login/link', form, sameOrigin, (req, res) => {
  // Feld akzeptiert den ganzen Link oder nur den Schlüssel
  let t = String(req.body.t || '').trim()
  const m = /[?&]t=([\w-]+)/.exec(t); if (m) t = m[1]
  const p = auth.redeemLoginLink(t)
  if (!p) return res.status(400).send(pages.message('Link ungültig', 'Dieser Login-Link ist abgelaufen oder wurde schon benutzt. Bitte um einen neuen.'))
  auth.startSession(res, p.id)
  res.redirect(303, safeNext(req.body.next))
})
// ---------- Chat im Browser (siehe chat.js) ----------
// Zwischenseite statt Umleitung: Nach einem Formular (Login-Link) prüft Chromium form-action auch für jede Umleitung.
// Nur mit echter Sitzung im Browser: ein Plugin-Schlüssel (Bearer) bekommt keinen Zugang zum Chat.
const zumChat = (req, res, url) => chat.allowed(auth.currentPerson(req))
  ? res.send(pages.weiterZumChat(url()))
  : res.status(403).send(pages.message('Kein Zugang zum Chat', 'Für dich ist der Chat noch nicht freigeschaltet. Bitte frage die Person, die dich eingeladen hat.'))
const nurChat = (req, res, next) => chat.enabled() ? next() : res.status(404).send(pages.message('Nicht gefunden', 'Diese Seite gibt es nicht.'))
app.get('/chat', nurChat, needLogin, (req, res) => zumChat(req, res, chat.startUrl))
app.get('/chat/anmelden', nurChat, needLogin, (req, res) => {
  if (!chat.validState(req.query.state)) return res.status(400).send(pages.message('Anmeldung ungültig', 'Bitte öffne den Chat noch einmal.'))
  zumChat(req, res, () => chat.returnUrl(chat.createCode(req.person.id), req.query.state))
})
// Nur für den Chat-Dienst selbst (CHAT_SECRET)
// Geheimnis zuerst, dann je Weg eine eigene Grenze: Fremde und Anmeldeversuche dürfen die Personenliste nie blockieren
const chatLimit = () => rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false, message: { error: 'Zu viele Anfragen.' } })
const chatDienst = (req, res, next) => chat.serviceOk(req) ? next() : res.status(401).json({ error: 'Nicht erlaubt' })
app.post('/api/chat/einloesen', chatDienst, chatLimit(), express.json({ limit: '2kb' }), (req, res) => {
  const p = chat.redeemCode(String(req.body?.code || ''))
  if (!p) return res.status(400).json({ error: 'Code ungültig oder abgelaufen' })
  audit.log(person(p.id), { tool: 'chat_anmelden', via: 'web' })
  res.json(p)
})
app.get('/api/chat/personen', chatDienst, chatLimit(), (_, res) => res.json({ personen: chat.people() }))

app.get('/login/microsoft', (req, res) => {
  if (!auth.msEnabled()) return res.redirect('/login')
  res.redirect(auth.msStart(safeNext(req.query.next)))
})
app.get('/login/microsoft/callback', async (req, res) => {
  try {
    if (req.query.error) throw new Error(String(req.query.error_description || req.query.error))
    const { who, next } = await auth.msCallback(req.query)
    auth.startSession(res, who.id)
    res.redirect(next || '/')
  } catch (e) {
    res.redirect(`/login?error=${encodeURIComponent(e.message)}`)
  }
})
// ---------- Nostr-Anmeldung für Buzz-Plugins (siehe auth.js) ----------
// Ohne Anmeldung erreichbar (#75): je Adresse begrenzt, dazu eine Obergrenze für offene Einträge (auth.js)
const nostrLimit = rateLimit({ windowMs: 60 * 1000, limit: Number(process.env.NOSTR_PER_MIN) || 120, standardHeaders: true, legacyHeaders: false, message: { error: 'Zu viele Anmeldeversuche. Bitte gleich noch einmal.' } })
app.get('/api/nostr/challenge', nostrLimit, (req, res) => {
  let c
  try { c = auth.nostrChallenge() } catch (e) { return tooMany(res, e.message) }
  res.set('Cache-Control', 'no-store').json({ ...c, kind: auth.NOSTR_KIND, kinds: auth.NOSTR_KINDS, d: auth.NOSTR_D, origin: new URL(URL_).origin })
})
app.post('/api/nostr/login', nostrLimit, json, (req, res) => {
  let pubkey
  try { pubkey = auth.verifyNostrLogin(req.body?.event, req.body?.secret) } catch (e) { return res.status(401).json({ error: e.message }) }
  let r
  try { r = auth.nostrLogin(pubkey) } catch (e) { return tooMany(res, e.message) }
  if (r.needsLink) return res.status(403).json({ error: 'Dieser Nostr-Schlüssel ist noch mit keinem Konto verbunden.', link: r.link })
  audit.log({ id: auth.nostrLinkOf(pubkey).personId, kind: r.person.kind }, { tool: 'nostr_login', via: 'buzz' })
  res.set('Cache-Control', 'no-store').json(r)
})
app.get('/nostr/verbinden', needLogin, (req, res) => {
  const pend = auth.nostrPending(String(req.query.r || ''))
  if (!pend) return res.status(404).send(pages.message('Link abgelaufen', 'Dieser Verbindungslink ist abgelaufen oder schon benutzt. Starte die Anmeldung in Buzz noch einmal.'))
  res.set('Cache-Control', 'no-store').send(pages.nostrConnect({ me: req.person, r: String(req.query.r), pubkey: pend.pubkey, linked: auth.nostrLinkOf(pend.pubkey) }))
})
app.post('/nostr/verbinden', needLogin, form, sameOrigin, (req, res) => {
  const agent = req.body.als === 'agent' ? String(req.body.agent || '').trim() : ''
  if (req.body.als === 'agent' && !agent) return res.status(400).send(pages.message('Name fehlt', 'Bitte gib den Namen des Agenten an.'))
  const r = auth.confirmNostrLink(String(req.body.r || ''), req.person, agent)
  if (!r) return res.status(404).send(pages.message('Link abgelaufen', 'Dieser Verbindungslink ist abgelaufen oder schon benutzt. Starte die Anmeldung in Buzz noch einmal.'))
  audit.log(req.person, { tool: 'nostr_verbinden', via: 'web', note: `${r.pubkey.slice(0, 8)}… -> ${r.target.name}` })
  res.send(pages.message('Verbunden', `Der Nostr-Schlüssel ${r.pubkey.slice(0, 8)}… gehört jetzt zu ${r.target.kind === 'agent' ? 'deinem Agenten ' + r.target.name : 'deinem Konto'}. Du kannst zurück zu Buzz wechseln und die Anmeldung dort wiederholen.`))
})
app.post('/nostr/trennen', needLogin, form, sameOrigin, (req, res) => {
  if (auth.unlinkNostrKey(req.person, String(req.body.pubkey || ''))) audit.log(req.person, { tool: 'nostr_trennen', via: 'web' })
  res.redirect(303, '/agenten')
})
app.post('/logout', sameOrigin, (req, res) => { auth.endSession(req, res); res.redirect('/login') })

// Ersteinrichtung: erste Person wird Admin (nur mit SETUP_TOKEN, nur solange niemand existiert)
app.get('/setup', (req, res) => {
  if (humans().length) return res.redirect('/login')
  res.send(pages.setup({ token: String(req.query.token || '') }))
})
app.post('/setup', form, sameOrigin, (req, res) => {
  if (humans().length || !setupTokenOk(req.body.token)) return res.status(403).send(pages.message('Nicht erlaubt', 'Einrichtung ist abgeschlossen oder der Schlüssel stimmt nicht.'))
  const p = createPerson({ name: req.body.name, email: req.body.email, admin: true })
  auth.startSession(res, p.id)
  res.redirect('/')
})

// Notzugang: neuer Login-Link für die Admin-Person, nur mit SETUP_TOKEN (wenn ein Link verbraucht oder abgelaufen ist)
// Fehlversuche je Adresse begrenzt (10 in 15 Minuten), jeder Erfolg steht im Protokoll (#76)
// skipSuccessfulRequests: gezählt werden nur abgelehnte Aufrufe; während der Sperre geht auch der richtige Schlüssel nicht
const setupLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false, message: { error: 'Zu viele Fehlversuche. Bitte später noch einmal.' } })
if (process.env.SETUP_TOKEN && process.env.SETUP_TOKEN.length < 16) console.warn('Warnung: SETUP_TOKEN ist kürzer als 16 Zeichen. Er öffnet dauerhaft den Notzugang zum Admin-Konto (/admin/login-link); bitte einen langen Zufallswert setzen.')
app.post('/admin/login-link', setupLimit, (req, res) => {
  const tok = req.get('authorization')?.replace(/^Bearer /, '')
  if (!setupTokenOk(tok)) {
    console.warn('Notzugang: falscher SETUP_TOKEN')
    return res.status(403).json({ error: 'Nicht erlaubt' })
  }
  const p = humans().find(h => h.admin)
  if (!p) return res.status(404).json({ error: 'Keine Admin-Person' })
  audit.log(p, { tool: 'notzugang_login_link', via: 'setup-token' })
  res.json({ link: auth.createLoginLink(p.id), name: p.name })
})

// ---------- OAuth-Zustimmung ----------
app.get('/oauth/consent', needLogin, (req, res) => {
  const info = auth.pendingInfo(String(req.query.req))
  if (!info) return res.status(400).send(pages.message('Anfrage abgelaufen', 'Bitte im Programm noch einmal verbinden.'))
  // Das Formular leitet nach der Entscheidung zum Client weiter: nur dieses eine Ziel zusätzlich erlauben
  res.set('Content-Security-Policy', pageCsp(res.locals.nonce, formTarget(info.redirectUri)))
  res.send(pages.consent({ me: req.person, reqId: req.query.req, client: info.client }))
})
app.post('/oauth/consent', needLogin, form, sameOrigin, (req, res) => {
  try {
    if (req.body.action !== 'allow') return res.redirect(auth.denyPending(req.body.req) || '/')
    const name = String(req.body.agent || 'Agent').trim().slice(0, 60) || 'Agent'
    res.redirect(auth.approvePending(req.body.req, req.person, name))
  } catch (e) {
    res.status(400).send(pages.message('Fehler', e.message))
  }
})

// ---------- Oberfläche ----------
// Übersicht ohne Skills (Jan 21.12.): die stehen nur unter /skills.
// Dokumente in einem Projekt, das man sieht, stehen in der Projektkarte, nicht noch einmal lose darunter.
// Assets: alles, was die Person öffnen darf (ohne Skills); liegt es in einem sichtbaren Projekt, steht dessen Name auf der Kachel
const visibleProject = (me, m) => { const pr = m.project && projects.get(m.project); return pr && !pr.trashed && projects.canSee(me, pr) ? pr : null }
// Zugriff auf der Kachel: über ein Projekt, für alle, geteilt (eigenes mit anderen), mit dir geteilt, nur ich
const accessOf = (me, m, pr) => pr ? 'projekt' : m.team ? 'alle' : m.owner !== me.id ? 'mitdir' : ((m.editors || []).length || m.pub?.on || m.pub?.url) ? 'geteilt' : 'ich'
const tileDoc = (me, m, fav = merken.istFavorit(me.id, 'd', m.id)) => { const pr = visibleProject(me, m); return { ...m, fav, ownerName: person(m.owner)?.name, here: docs.presence(m.id), projectId: pr?.id || '', projectTitle: pr?.title || '', access: accessOf(me, m, pr) } }
// Arten, die nicht in der Übersicht stehen (Skills), fehlen auch in Suche, Start und Verweisen
const sichtbar = m => inUebersicht(plugin(docs.kindOf(m)))
const homeDocs = me => { const favs = new Set(merken.favoriten(me.id).filter(e => e.t === 'd').map(e => e.id)); return docs.listDocs(me).filter(m => sichtbar(m)).map(m => tileDoc(me, m, favs.has(m.id))) }
// Favoriten, die die Person gerade öffnen darf: [{ t, id, m }]. Papierkorb und entzogener Zugriff blenden nur aus
const favoriten = me => merken.favoriten(me.id).map(e => {
  const m = e.t === 'p' ? projects.get(e.id) : docs.getMeta(e.id)
  return m && (e.t === 'p' ? !m.trashed && projects.canSee(me, m) : docs.canAccess(me, m) && sichtbar(m)) ? { t: e.t, id: e.id, m } : null
}).filter(Boolean)
const mitglieder = pr => [pr.owner, ...(pr.members || [])].map(person).filter(Boolean)
const karte = (me, pr, fav) => ({ ...projects.summary(me, pr), people: mitglieder(pr), fav })
// Start: zuletzt geöffnete Assets und Favoriten
function renderStart (req, res) {
  const me = req.person
  const items = []
  for (const e of merken.recent(me.id)) {
    const m = e.t === 'd' && docs.getMeta(e.id)
    if (m && docs.canAccess(me, m) && sichtbar(m)) items.push({ at: e.at, doc: tileDoc(me, m) })
  }
  // Zuerst das zuletzt Geöffnete, bis sechs aufgefüllt mit den zuletzt geänderten Assets.
  // Ohne Seitenleiste stehen die Favoriten in einem eigenen Abschnitt, dort zählen nur die übrigen (schmal)
  const all = homeDocs(me); const da = new Set(items.map(i => i.doc.id))
  for (const m of all) if (!da.has(m.id)) items.push({ at: m.updated, doc: m })
  const breit = new Set(items.slice(0, 6)); const schmal = new Set(items.filter(i => !i.doc.fav).slice(0, 6))
  const favs = favoriten(me)
  const mine = projects.list(me)
  const favProjekte = favs.filter(f => f.t === 'p').map(f => karte(me, f.m, true))
  res.set('Cache-Control', 'no-store').send(pages.dashboard({
    me, recent: items.filter(i => breit.has(i) || schmal.has(i)).map(i => ({ ...i, breit: breit.has(i), schmal: schmal.has(i) })),
    favs: favs.map(f => f.t === 'p' ? { t: 'p', ...projects.summary(me, f.m) } : { t: 'd', ...tileDoc(me, f.m, true) }),
    favProjekte, projects: mine.slice(0, 4).map(pr => karte(me, pr, false)), alle: mine.map(pr => ({ id: pr.id, title: pr.title })), assetCount: all.length, neues: onboarding.needsOnboarding(me) || req.query.willkommen === '1' ? willkommen() : neuigkeiten.popover(me)
  }))
}
function renderHome (req, res, extra = {}) {
  const me = req.person
  res.set('Cache-Control', 'no-store').send(pages.home({
    me,
    docs: homeDocs(me),
    projects: projects.list(me).map(pr => projects.summary(me, pr)),
    
    ...extra
  }))
}
// Seitenleiste: Favoriten (Assets und Projekte), danach die zuletzt geänderten übrigen Projekte (höchstens 8)
const SIDE_MAX = 8
pages.setSideData(me => {
  const all = projects.list(me).filter(pr => !pr.trashed)
  const favs = favoriten(me)
  const rest = all.filter(pr => !favs.some(f => f.t === 'p' && f.id === pr.id))
  return { favs: favs.map(f => ({ t: f.t, id: f.id, title: f.m.title, kind: f.t === 'd' ? docs.kindOf(f.m) : '' })), leer: !all.length, projects: rest.slice(0, SIDE_MAX).map(pr => ({ id: pr.id, title: pr.title })), more: rest.length > SIDE_MAX, targets: all.map(pr => ({ id: pr.id, title: pr.title, n: 1 + (pr.members || []).length, team: !!pr.team })) }
})
// Unterseiten der Hauptnavigation (#8)
const renderAgents = (req, res, extra = {}) => res.set('Cache-Control', 'no-store').send(pages.agentsPage({ me: req.person, grants: auth.listGrants(req.person.id), nostrKeys: auth.nostrKeysFor(req.person), ...extra }))
const renderPeople = (req, res, extra = {}) => {
  const me = req.person
  const owned = {}
  for (const m of Object.values(db().docs)) owned[m.owner] = (owned[m.owner] || 0) + 1
  const people = managedHumans(me).sort((a, b) => String(a.name).localeCompare(String(b.name), 'de'))
    .map(p => ({ ...p, owned: owned[p.id] || 0, manage: canManage(me, p), editEmail: me.admin || canManage(me, p) }))
  res.set('Cache-Control', 'no-store').send(pages.peoplePage({ me, people, domain: domainOf(me), ms: auth.msEnabled(), chat: me.admin && chat.enabled(), ...extra }))
}
app.get('/agenten', needLogin, (req, res) => renderAgents(req, res))
// Protokoll: eigenes; Admins und Org-Admins (#4) zusätzlich das ihrer Personen. Titel nur von Dokumenten, die man sehen darf.
app.get('/protokoll', needLogin, (req, res) => {
  const me = req.person
  const scope = isPeopleAdmin(me) && req.query.bereich === 'org' ? 'org' : ''
  const rows = scope ? audit.recent({ forPeople: new Set(managedHumans(me).filter(p => p.id === me.id || canManage(me, p)).map(p => p.id)), limit: 200 }) : audit.recent({ forPerson: me.id, limit: 100 })
  res.set('Cache-Control', 'no-store').send(pages.activityPage({
    me, scope, orgLabel: me.admin ? 'Alle Personen' : `Domain ${domainOf(me)}`,
    activity: rows.map(e => { const m = docs.getMeta(e.doc); return { ...e, docTitle: m && docs.canAccess(me, m) ? m.title : (m ? '(nicht mit dir geteilt)' : '') } })
  }))
})
app.get('/personen', needLogin, (req, res) => isPeopleAdmin(req.person) ? renderPeople(req, res) : res.status(403).send(pages.message('Nicht erlaubt', 'Diese Seite ist nur für Admins und Org-Admins.')))
// Plugins ein- und ausschalten: gilt für die ganze Instanz, deshalb nur Admins (nicht Org-Admins)
const nurAdmin = (req, res, next) => req.person.admin ? next() : res.status(403).send(pages.message('Nicht erlaubt', 'Diese Seite ist nur für Admins.'))
app.get('/plugins', needLogin, nurAdmin, (req, res) => {
  const zahl = {}
  for (const m of Object.values(db().docs)) if (!m.trashed) { const k = docs.kindOf(m); zahl[k] = (zahl[k] || 0) + 1 }
  res.set('Cache-Control', 'no-store').send(pages.pluginsPage({ me: req.person, plugins: alle().map(p => ({ ...p, an: an(p.id), zahl: zahl[p.id] || 0 })), fehlend: zahl[FEHLT] || 0, fehler: fehlerListe() }))
})
app.post('/plugins', needLogin, nurAdmin, form, sameOrigin, (req, res) => {
  const id = String(req.body.id || ''); const ein = req.body.an === '1'
  try { schalte(id, ein) } catch (e) { return res.status(400).send(pages.message('Nicht möglich', e.message)) }
  audit.log(req.person, { tool: ein ? 'plugin_an' : 'plugin_aus', via: 'web', note: plugin(id).name })
  res.redirect(303, `/plugins#plugin-${id}`)
})
// Einstieg mit Assistent: Agent wählen, verbinden, testen, Arten kennenlernen
app.get('/los', needLogin, (req, res) => res.set('Cache-Control', 'no-store').send(onboarding.page({ me: req.person, agent: String(req.query.agent || ''), schritt: req.query.schritt })))
app.post('/los/fertig', needLogin, form, sameOrigin, (req, res) => { onboarding.finish(req.person, req.body.skip === '1'); res.redirect(303, '/') })
app.get('/api/los/test', needLogin, (req, res) => {
  const hit = onboarding.agentSince(req.person, Number(req.query.seit) || Date.now() - 15 * 60 * 1000)
  const meta = hit?.doc ? db().docs[hit.doc] : null
  res.set('Cache-Control', 'no-store').json(hit ? { ok: true, agent: hit.agent, doc: meta ? meta.id : null, title: meta?.title || '' } : { ok: false })
})
// Willkommen beim ersten Besuch der Startseite: gesehen, sobald es geschlossen wird. Ein zweites Ansehen ändert nichts
app.post('/willkommen/gesehen', needLogin, sameOrigin, (req, res) => { if (onboarding.needsOnboarding(req.person)) onboarding.finish(req.person); res.status(204).end() })
// Früher stand die Asset-Liste unter / (Lesezeichen mit Filtern führen jetzt zu /assets)
app.get('/', needLogin, (req, res) => {
  const q = new URLSearchParams(); for (const k of ['seite', 'von', 'art', 'sortierung', 'q']) if (typeof req.query[k] === 'string' && req.query[k]) q.set(k, req.query[k].slice(0, 200))
  if ([...q.keys()].length) return res.redirect(302, '/assets?' + q)
  renderStart(req, res)
})
// Sortierung und Ansicht merkt sich der Browser (Cookie nur für /assets), Filter stehen in der Adresse
const listPref = (req, res, key, allowed) => {
  const v = typeof req.query[key] === 'string' ? req.query[key] : undefined
  if (v !== undefined && allowed.includes(v)) { res.cookie(`hub_${key}`, v, { path: '/assets', maxAge: 365 * 864e5, httpOnly: true, sameSite: 'lax', secure: URL_.startsWith('https') }); return v }
  const c = req.cookies?.[`hub_${key}`]
  return allowed.includes(c) ? c : ''
}
const q1 = (req, k, max = 40) => typeof req.query[k] === 'string' ? req.query[k].slice(0, max) : ''
app.get('/assets', needLogin, (req, res) => {
  if (q1(req, 'q', 200)) return res.redirect(302, '/suche?' + new URLSearchParams({ q: q1(req, 'q', 200) }))
  renderHome(req, res, { seite: q1(req, 'seite') || '1', von: q1(req, 'von'), art: q1(req, 'art'), projekt: q1(req, 'projekt'), fav: q1(req, 'fav') === '1', sortierung: listPref(req, res, 'sortierung', Object.keys(pages.SORTS)), ansicht: listPref(req, res, 'ansicht', ['liste', 'kacheln']) })
})
// Suche über Titel und Inhalt; Filter wirken auf die Treffer, deshalb seitenweise lesen, bis genug zusammen sind
app.get('/suche', needLogin, (req, res) => {
  const me = req.person
  const q = q1(req, 'q', 200).trim(); const art = gibt(q1(req, 'art')) ? q1(req, 'art') : ''; const von = q1(req, 'von'); const projekt = q1(req, 'projekt')
  const passt = m => {
    if (!sichtbar(m) || (art && docs.kindOf(m) !== art) || (von === 'mine' && m.owner !== me.id) || (von === 'shared' && m.owner === me.id)) return false
    const pid = projekt ? visibleProject(me, m)?.id || '' : ''
    return !projekt || (projekt === 'ohne' ? !pid : pid === projekt)
  }
  const alle = q.length >= 2 ? docs.finde(me, q, { filter: passt, offen: suche.offen(me) }) : []
  // Projekte haben keine Art und keinen Zugriff wie Assets: nur ohne Filter
  const prs = q.length >= 2 && !art && !von && !projekt ? suche.projekte(me, q) : []
  const hits = alle.slice(0, 50).map(h => ({ doc: { ...tileDoc(me, h.m), kind: docs.kindOf(h.m) }, ausschnitt: h.ausschnitt }))
  res.set('Cache-Control', 'no-store').send(pages.searchPage({ me, q, hits, total: alle.length + prs.length, found: prs, projects: projects.list(me), art, von, projekt }))
})
// Schnellsuche (web/suche.js): Projekte, Assets, Agenten und Skills, je Gruppe die besten. Ohne q: zuletzt geöffnet.
app.get('/api/schnell', needLogin, (req, res) => {
  const me = req.person; const q = q1(req, 'q', 200).trim()
  res.set('Cache-Control', 'no-store').json(q ? suche.schnell(me, q, { inhalt: req.query.inhalt === '1' && q.length >= 2, sichtbar, projektVon: m => visibleProject(me, m) }) : suche.zuletzt(me, { sichtbar, projektVon: m => visibleProject(me, m) }))
})
// Weitere Kacheln der Übersicht (seitenweise, gefiltert nach own=mine|shared und kind)
app.get('/api/docs', needLogin, (req, res) => {
  const me = req.person
  const list = homeDocs(me)
  try {
    res.set('Cache-Control', 'no-store').json(pages.tilePage({ me, docs: list, projects: projects.list(me).map(pr => ({ id: pr.id, title: pr.title })),  own: String(req.query.own || ''), kind: String(req.query.kind || ''), sort: String(req.query.sort || ''), page: String(req.query.page || '1'), cursor: req.query.cursor ? String(req.query.cursor) : undefined }))
  } catch (e) { res.status(400).json({ error: e.message }) }
})
// Suche über alle zugänglichen Artefakte (#1); dieselbe Suche wie das MCP-Werkzeug search
app.get('/api/search', needLogin, (req, res) => {
  try {
    const { hits, next } = docs.searchDocs(req.person, String(req.query.q || ''), { kind: gibt(req.query.kind) ? String(req.query.kind) : undefined, limit: 50, cursor: req.query.cursor ? String(req.query.cursor) : undefined })
    const shown = hits.map(h => ({ ...h, meta: docs.getMeta(h.id) })).filter(h => sichtbar(h.meta))
    res.set('Cache-Control', 'no-store').json({ html: pages.searchHits(shown, String(req.query.q || '')), count: shown.length, next })
  } catch (e) { res.status(400).json({ error: e.message }) }
})
const starterFor = (kind, t, opts = {}) => plugin(kind).starter?.(t, opts) || ''
// Neue Assets nur in eingeschalteten Arten; unbekannte Angaben werden wie bisher zu Text
const neueArt = (k, res) => { const kind = gibt(k) ? k : 'text'; if (an(kind)) return kind; res.status(403).send(pages.message('Ausgeschaltet', ausHinweis(kind))); return null }
app.post('/docs', needLogin, form, sameOrigin, (req, res) => {
  // Ohne Titel (Dialog „Neu anlegen“): leer anfangen, der Titel kommt im Editor (?neu=1 wählt ihn aus)
  const given = String(req.body.title || '').trim(); const t = given || 'Unbenannt'
  const kind = neueArt(req.body.kind, res); if (!kind) return
  // Zielort: ein Projekt, in dem die Person Mitglied ist, sonst ohne Projekt
  const pr = req.body.projekt ? projects.get(String(req.body.projekt)) : null
  if (req.body.projekt && !(pr && projects.canSee(req.person, pr))) return res.status(404).send(pages.message('Nicht gefunden', 'Dieses Projekt gibt es nicht oder du bist kein Mitglied.'))
  const m = docs.createDoc(req.person, t, !given && plugin(kind).leerOhneTitel ? '' : starterFor(kind, t), kind)
  if (pr) projects.move(m, pr, projects.folder(pr, req.body.ordner))
  res.redirect(`/d/${m.id}${given ? '' : '?neu=1'}`)
})

// ---------- Projekte (mehrere Assets, Rechte über die Mitgliedschaft) ----------
app.get('/projekte', needLogin, (req, res) => res.set('Cache-Control', 'no-store').send(pages.projectsPage({ me: req.person, projects: projects.list(req.person).map(pr => ({ ...projects.summary(req.person, pr), people: mitglieder(pr), changed: Math.max(pr.updated || 0, ...projects.items(req.person, pr).map(m => m.updated || 0)), fav: merken.istFavorit(req.person.id, 'p', pr.id) })) })))
app.post('/projekte', needLogin, form, sameOrigin, (req, res) => {
  const pr = projects.create(req.person, { title: req.body.title, description: req.body.description })
  audit.log(req.person, { tool: 'project_create', via: 'web', note: pr.title })
  res.redirect(303, `/p/${pr.id}`)
})
const projectFor = (req, res) => {
  const pr = projects.get(req.params.id)
  if (pr?.trashed && projects.isOwner(req.person, pr)) { res.status(404).send(pages.message('Im Papierkorb', `Das Projekt „${pr.title}“ liegt im Papierkorb. Unter Papierkorb kannst du es wiederherstellen.`)); return null }
  if (!pr || !projects.canSee(req.person, pr)) { res.status(404).send(pages.message('Nicht gefunden', 'Dieses Projekt gibt es nicht oder du bist kein Mitglied.')); return null }
  return pr
}
const ownChannelDocs = (me, pr) => pr.buzz ? Object.values(db().docs).filter(m => !m.trashed && !m.project && m.buzz && m.buzz.relay === pr.buzz.relay && m.buzz.channel === pr.buzz.channel && docs.isOwner(me, m)) : []
function renderProject (req, res, pr, extra = {}) {
  const me = req.person
  const isOwner = projects.isOwner(me, pr)
  const items = projects.items(me, pr).map(m => ({ ...m, fav: merken.istFavorit(me.id, 'd', m.id), folder: projects.folderOf(pr, m)?.id || '', kind: docs.kindOf(m), ownerName: person(m.owner)?.name, here: docs.presence(m.id), canRemove: projects.canMove(me, m, null) }))
  const loose = docs.listDocs(me).filter(m => !m.project && docs.isOwner(me, m) && sichtbar(m)).map(m => ({ ...m, kind: docs.kindOf(m) }))
  res.set('Cache-Control', 'no-store').send(pages.projectPage({
    me, project: pr, fav: merken.istFavorit(me.id, 'p', pr.id), owner: person(pr.owner), members: (pr.members || []).map(person).filter(Boolean), items, loose, isOwner,
    waiting: isOwner ? warten.view(pr).filter(w => !(pr.members || []).includes(w.id) && w.id !== pr.owner) : [],
    candidates: isOwner ? projects.candidates(pr).map(p => ({ id: p.id, name: p.name, domain: sameDomain(me, p) ? '' : domainOf(p) })).sort((a, b) => a.name.localeCompare(b.name, 'de')) : [],
    channelDocs: isOwner ? ownChannelDocs(me, pr).length : 0,
    skills: skills.ofProject(pr).map(m => { const a = skills.access(me, m); const d = a ? skills.delivery(m) : null; return { id: m.id, title: m.title, name: d ? skillInfo(d.md).name : '', description: d ? skillInfo(d.md).description : '', status: d?.status || 'ungeprueft', access: a, owner: person(m.owner)?.name || '' } }),
    skillChoices: isOwner ? docs.listDocs(me).filter(m => skills.linkable(pr, m) && !(pr.skills || []).includes(m.id)).map(m => ({ id: m.id, title: m.title })) : [],
    
    ...extra
  }))
}
// Nach dem Verschieben: Meldung, was jetzt wo liegt (?verschoben=ID)
const verschoben = (req, pr) => { const m = req.query.verschoben && docs.getMeta(String(req.query.verschoben)); return m && !m.trashed && m.project === pr.id && docs.canAccess(req.person, m) ? { title: m.title, ordner: projects.folderOf(pr, m) } : null }
app.get('/p/:id', needLogin, (req, res) => { const pr = projectFor(req, res); if (!pr) return; merken.visit(req.person.id, 'p', pr.id); renderProject(req, res, pr, { error: String(req.query.fehler || '').slice(0, 200), verschoben: verschoben(req, pr) }) })
// Ordner im Projekt: eigene Adresse; jedes Mitglied darf anlegen, umbenennen, sortieren, auflösen (Rechte ändern sich nie)
const ordnerPfad = (pr, f) => `/p/${pr.id}${f ? `/o/${f.id}` : ''}`
const mitFehler = (pfad, e) => `${pfad}?fehler=${encodeURIComponent(e.message)}`
app.get('/p/:id/o/:fid', needLogin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const f = projects.folder(pr, req.params.fid)
  if (!f) return res.redirect(302, `/p/${pr.id}?fehler=${encodeURIComponent('Diesen Ordner gibt es nicht mehr. Seine Assets liegen direkt im Projekt.')}`)
  merken.visit(req.person.id, 'p', pr.id)
  renderProject(req, res, pr, { ordner: f, error: String(req.query.fehler || '').slice(0, 200), verschoben: verschoben(req, pr) })
})
app.post('/p/:id/ordner', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  let f
  try { f = projects.addFolder(pr, req.body.title) } catch (e) { return res.redirect(303, mitFehler(`/p/${pr.id}`, e)) }
  audit.log(req.person, { tool: 'project_folder', via: 'web', note: `${pr.title}: Ordner ${f.title} angelegt` })
  res.redirect(303, `/p/${pr.id}#ordner-${f.id}`)
})
app.post('/p/:id/o/:fid', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const f = projects.folder(pr, req.params.fid); const b = req.body
  if (typeof b.vor === 'string') return res.sendStatus(f && projects.placeFolder(pr, f, b.vor) ? 204 : 409)
  if (!f) return res.redirect(303, `/p/${pr.id}`)
  if (b.delete === '1') {
    projects.removeFolder(pr, f)
    audit.log(req.person, { tool: 'project_folder', via: 'web', note: `${pr.title}: Ordner ${f.title} gelöscht` })
    return res.redirect(303, `/p/${pr.id}`)
  }
  if (b.dir === 'up' || b.dir === 'down') {
    const all = projects.folders(pr); const i = all.indexOf(f)
    if (b.dir === 'up' ? i > 0 : i < all.length - 1) projects.placeFolder(pr, f, b.dir === 'up' ? all[i - 1].id : all[i + 2]?.id || '')
    return res.redirect(303, `/p/${pr.id}`)
  }
  const back = b.back === 'projekt' ? `/p/${pr.id}` : ordnerPfad(pr, f)
  try { projects.renameFolder(pr, f, b.title) } catch (e) { return res.redirect(303, mitFehler(back, e)) }
  audit.log(req.person, { tool: 'project_folder', via: 'web', note: `${pr.title}: Ordner heißt jetzt ${f.title}` })
  res.redirect(303, back)
})
// Assets des Projekts in einen Ordner legen: ordner = ID, 'neu' (mit title) oder leer (direkt ins Projekt)
app.post('/p/:id/ablegen', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const ids = [].concat(req.body.doc || []).map(String).slice(0, 500)
  const metas = projects.items(req.person, pr).filter(m => ids.includes(m.id))
  const von = projects.folder(pr, String(req.body.von || '')); const back = ordnerPfad(pr, von)
  const want = String(req.body.ordner || '')
  let f = null
  try {
    if (!metas.length) throw new Error('Bitte wähle mindestens ein Asset aus.')
    f = want === 'neu' ? projects.addFolder(pr, req.body.title) : projects.folder(pr, want)
    if (want && !f) throw new Error('Diesen Ordner gibt es nicht mehr.')
  } catch (e) { return res.redirect(303, mitFehler(back, e)) }
  if (projects.setFolder(pr, metas, f)) audit.log(req.person, { tool: 'project_folder', doc: metas.length === 1 ? metas[0].id : undefined, via: 'web', note: `${pr.title}: ${metas.length} ${metas.length === 1 ? 'Asset' : 'Assets'} nach ${f?.title || 'oberste Ebene'}` })
  res.redirect(303, `${back}${metas.length === 1 && f !== von ? `?verschoben=${metas[0].id}` : ''}`)
})
for (const reiter of ['skills', 'mitglieder', 'einstellungen']) {
  app.get(`/p/:id/${reiter}`, needLogin, (req, res) => {
    const pr = projectFor(req, res); if (!pr) return
    if (reiter === 'einstellungen' && !projects.isOwner(req.person, pr)) return res.redirect(302, `/p/${pr.id}`)
    renderProject(req, res, pr, { reiter, error: String(req.query.fehler || '').slice(0, 200) })
  })
}
// Skills mit dem Projekt verknüpfen oder lösen (nur Besitzer:in des Projekts; Regeln in projects.linkSkill)
app.post('/p/:id/skills', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  if (!projects.isOwner(req.person, pr)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur die Besitzer:in des Projekts kann Skills verknüpfen.'))
  const id = String(req.body.skill || '').slice(0, 40)
  const loesen = req.body.aktion === 'loesen'
  try {
    if (loesen) projects.unlinkSkill(pr, id)
    else projects.linkSkill(req.person, pr, docs.getMeta(id))
  } catch (e) { return res.redirect(303, `/p/${pr.id}/skills?fehler=${encodeURIComponent(e.message)}`) }
  audit.log(req.person, { tool: loesen ? 'projekt_skill_loesen' : 'projekt_skill', doc: id, via: 'web', note: pr.id })
  res.redirect(303, `/p/${pr.id}/skills`)
})
// Favorit setzen oder lösen (jede Person für sich). Das Skript bekommt die Listen der Seitenleiste zurück,
// ohne JavaScript geht es zurück auf die Seite, von der der Klick kam.
const vonSeite = req => { try { const u = new URL(req.get('referer')); return u.origin === new URL(URL_).origin && /^\/(?!\/)/.test(u.pathname) ? u.pathname + u.search : '' } catch { return '' } }
function favorit (req, res, t, id) {
  const js = req.accepts(['html', 'json']) === 'json'
  let an
  try { an = merken.setzeFavorit(req.person.id, t, id, req.body.an === undefined ? undefined : req.body.an === '1') } catch (e) {
    return js ? res.status(409).json({ error: e.message }) : res.status(409).send(pages.message('Nicht möglich', e.message))
  }
  if (js) return res.set('Cache-Control', 'no-store').json({ an, leiste: pages.sideLists(req.person, String(req.body.cur || '').slice(0, 100)) })
  res.redirect(303, vonSeite(req) || `/${t}/${id}`)
}
app.post('/d/:id/favorit', needLogin, form, sameOrigin, (req, res) => {
  const m = docs.getMeta(req.params.id)
  if (!m || !docs.canAccess(req.person, m) || !sichtbar(m)) return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  favorit(req, res, 'd', m.id)
})
// /pin: Seiten, die beim Umstieg auf den Stern noch offen waren
app.post(['/p/:id/favorit', '/p/:id/pin'], needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  favorit(req, res, 'p', pr.id)
})
app.post('/p/:id/docs', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const t = String(req.body.title || '').trim().slice(0, 200) || 'Ohne Titel'
  const kind = neueArt(inUebersicht(plugin(req.body.kind)) ? req.body.kind : 'text', res); if (!kind) return
  const m = docs.createDoc(req.person, t, starterFor(kind, t), kind)
  projects.move(m, pr, projects.folder(pr, req.body.ordner))
  res.redirect(303, `/d/${m.id}`)
})
// Rechte-Vorschau: ändert sich, wer Zugriff hat, erst eine Bestätigungsseite zeigen (dasselbe Formular mit bestaetigt=1)
function needsConfirm (req, res, meta, pr, action, fields, cancel) {
  if (req.body.bestaetigt === '1') return false
  const diff = projects.accessDiff(meta, pr)
  if (projects.diffEmpty(diff)) return false
  const from = projects.get(meta.project)
  res.set('Cache-Control', 'no-store').send(pages.moveConfirm({ me: req.person, title: meta.title, from: from?.title || '', to: pr?.title || '', diff, action, fields, cancel }))
  return true
}
app.post('/p/:id/add', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const meta = docs.getMeta(String(req.body.doc || '')); const f = projects.folder(pr, req.body.ordner)
  if (!meta || meta.project || !projects.canMove(req.person, meta, pr)) return res.redirect(303, `/p/${pr.id}?fehler=${encodeURIComponent('Nur eigene Artefakte, die noch in keinem Projekt liegen, lassen sich hinzufügen.')}`)
  if (needsConfirm(req, res, meta, pr, `/p/${pr.id}/add`, { doc: meta.id, ...(f ? { ordner: f.id } : {}) }, ordnerPfad(pr, f))) return
  projects.move(meta, pr, f)
  audit.log(req.person, { tool: 'project_add', doc: meta.id, via: 'web', note: pr.title })
  res.redirect(303, ordnerPfad(pr, f))
})
app.post('/p/:id/remove', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const meta = docs.getMeta(String(req.body.doc || ''))
  if (!meta || meta.project !== pr.id || !projects.canMove(req.person, meta, null)) return res.redirect(303, `/p/${pr.id}?fehler=${encodeURIComponent('Herausnehmen dürfen nur die Besitzer:in des Artefakts und die des Projekts.')}`)
  if (needsConfirm(req, res, meta, null, `/p/${pr.id}/remove`, { doc: meta.id }, `/p/${pr.id}`)) return
  projects.move(meta, null)
  audit.log(req.person, { tool: 'project_remove', doc: meta.id, via: 'web', note: pr.title })
  res.redirect(303, `/p/${pr.id}`)
})
// Ganzes Projekt als ZIP (jedes Asset im Standardformat + LIESMICH.md); nur, was man sehen darf
app.get('/p/:id/export.zip', needLogin, async (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  try {
    const z = await projectio.projectZip(req.person, pr, { base: URL_ })
    audit.log(req.person, { tool: 'export', via: 'web', note: `Projekt ${pr.title} (${z.count} Assets, zip)` })
    res.type('application/zip').set('Cache-Control', 'no-store').set('Content-Disposition', `attachment; filename="projekt.zip"; filename*=UTF-8''${encodeURIComponent(z.name)}.zip`).send(z.data)
  } catch (e) { res.status(e.status || 500).send(pages.message('Export nicht möglich', e.message)) }
})
// Ganzes Projekt als ein PDF (pdf) oder als ZIP mit einzelnen PDFs (pdfzip): läuft im Hintergrund, die Seite zeigt den Stand
app.post('/p/:id/export', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const format = req.body.format === 'pdfzip' ? 'pdfzip' : 'pdf'
  if (!pdf.pdfBereit()) return res.status(503).send(pages.message('PDF nicht möglich', 'Der PDF-Dienst ist auf diesem Server noch nicht eingerichtet.'))
  if (!projects.items(req.person, pr).length) return res.status(400).send(pages.message('Noch nichts zu exportieren', 'In diesem Projekt liegt noch kein Asset, das du sehen darfst.'))
  try {
    const a = pdf.starte(req.person, pr, format)
    audit.log(req.person, { tool: 'export', via: 'web', note: `Projekt ${pr.title} (${format})` })
    res.redirect(303, `/p/${pr.id}/export/${a.id}`)
  } catch (e) { res.status(e.status || 500).send(pages.message('Export nicht möglich', e.message)) }
})
app.get('/p/:id/export/:auftrag', needLogin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const a = pdf.auftrag(req.params.auftrag, req.person, pr)
  if (!a) return res.status(404).send(pages.message('Export abgelaufen', 'Fertige Exporte liegen nur zehn Minuten bereit. Bitte starte ihn im Projekt noch einmal.'))
  res.set('Cache-Control', 'no-store')
  if (!req.query.datei || !a.datei) return res.send(pages.exportStand({ me: req.person, project: pr, auftrag: a }))
  res.type(a.datei.typ).set('Content-Disposition', `attachment; filename="projekt.${a.format === 'pdf' ? 'pdf' : 'zip'}"; filename*=UTF-8''${encodeURIComponent(a.datei.name)}`).send(a.datei.data)
})
// Als Vorlage kopieren: jedes Mitglied darf; die Kopie gehört der kopierenden Person
app.post('/p/:id/copy', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  const { project: copy, count } = projectio.copyProject(req.person, pr, String(req.body.title || '').trim().slice(0, 200) || `${pr.title} (Kopie)`)
  audit.log(req.person, { tool: 'project_copy', via: 'web', note: `${pr.title} → ${copy.title} (${count} Assets)` })
  res.redirect(303, `/p/${copy.id}`)
})
app.post('/p/:id/move', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  // Ziehen: vor = ID des Assets, vor dem es stehen soll (leer = ans Ende); Menü: dir = up | down
  if (typeof req.body.vor === 'string') return res.sendStatus(projects.place(req.person, pr, String(req.body.doc || ''), req.body.vor) ? 204 : 409)
  projects.reorder(req.person, pr, String(req.body.doc || ''), req.body.dir === 'up' ? -1 : 1)
  res.redirect(303, ordnerPfad(pr, projects.folder(pr, req.body.ordner)))
})
app.post('/p/:id/settings', needLogin, form, sameOrigin, (req, res) => {
  const pr = projectFor(req, res); if (!pr) return
  if (!projects.isOwner(req.person, pr)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur die besitzende Person kann das Projekt ändern.'))
  const b = req.body
  const tab = b.add || b.remove || b.bestaetigen || b.ablehnen || b.team !== undefined ? '/mitglieder' : b.adopt === '1' ? '' : '/einstellungen'
  const back = err => res.redirect(303, `/p/${pr.id}${tab}${err ? `?fehler=${encodeURIComponent(err)}` : ''}`)
  if (b.delete === '1') {
    projects.trash(req.person, pr)
    audit.log(req.person, { tool: 'papierkorb', via: 'web', note: `Projekt ${pr.title}` })
    return res.redirect(303, '/papierkorb?neu=' + encodeURIComponent(pr.id))
  }
  if (b.title !== undefined || b.description !== undefined) projects.update(pr, { title: b.title, description: b.description })
  if (b.team === '1' || b.team === '0') projects.update(pr, { team: b.team === '1' })
  if (b.add) { const p = person(String(b.add)); if (!p || p.kind !== 'human') return back('Diese Person gibt es nicht.'); projects.addMember(pr, p.id); warten.take(pr, p.id) }
  // Wartende aus dem Buzz-Abgleich (#79)
  if (typeof b.bestaetigen === 'string') { const w = warten.take(pr, b.bestaetigen); if (w) { projects.addMember(pr, w.id); audit.log(req.person, { tool: 'zugriff_bestaetigt', via: 'web', note: `Projekt ${pr.title}` }) } }
  if (typeof b.ablehnen === 'string' && warten.decline(pr, b.ablehnen)) audit.log(req.person, { tool: 'zugriff_abgelehnt', via: 'web', note: `Projekt ${pr.title}` })
  if (b.remove) projects.removeMember(pr, String(b.remove))
  if (b.unlink === '1') { delete pr.buzz; save() }
  if (b.relay || b.channel) {
    let c
    try { c = buzzChannel(b) } catch (e) { return back(e.message) }
    const other = projects.byChannel(c)
    if (other && other.id !== pr.id) return back('Dieser Kanal gehört schon zu einem anderen Projekt.')
    pr.buzz = c
    save()
  }
  if (b.adopt === '1') for (const m of ownChannelDocs(req.person, pr)) projects.move(m, pr)
  audit.log(req.person, { tool: 'project_update', via: 'web', note: pr.title })
  back()
})

// ---------- Buzz-Kanäle (Buzz-Plugins, Bearer nt_ für Menschen oder wk_ für Agenten) ----------
// Ein Dokument gehört zu höchstens einem Kanal (meta.buzz). Zugriff bleibt CollabHub-Zugriff:
// Das Plugin eines Mitglieds mit Zugriff meldet die Kanalmitglieder (/api/buzz/members): Die Liste der Besitzer:in gilt,
// was andere melden, wartet auf ihre Bestätigung (warten.js).
const buzzActor = req => {
  const p = auth.bearerPerson(req)
  if (p) return p
  const tok = req.get('authorization')?.match(/^Bearer (wk_\S+)$/)?.[1]
  const t = tok && db().tokens[auth.tokenHash(tok)]
  if (!t || (t.type !== 'key' && t.type !== 'access') || t.expires < Date.now()) return null
  const a = person(t.agentId)
  return a && a.kind === 'agent' && principalOf(a) ? a : null
}
const needBuzz = (req, res, next) => {
  req.actor = buzzActor(req)
  if (!req.actor) return res.status(401).json({ error: 'Schlüssel ungültig oder abgelaufen' })
  next()
}
// ---------- Skills ----------
app.get('/skills', needLogin, (req, res) => res.set('Cache-Control', 'no-store').send(pages.skillsPage({ me: req.person, list: skills.list(req.person), base: URL_ })))
// Freigabe (nur Menschen in der Oberfläche): Besitzer:in + Admin = geprüft
app.post('/d/:id/skill/approve', needLogin, sameOrigin, express.json({ limit: '4kb' }), (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta) || docs.kindOf(meta) !== 'skill') return res.status(404).json({ error: 'Nicht gefunden' })
  const role = req.body?.role === 'admin' ? 'admin' : 'owner'
  try {
    skills.approve(req.person, meta, { hash: String(req.body?.hash || ''), role, revoke: !!req.body?.revoke })
    audit.log(req.person, { tool: req.body?.revoke ? 'skill_freigabe_zurueck' : 'skill_freigabe', doc: meta.id, via: 'web', note: role })
    res.json(skillState(req.person, meta))
  } catch (e) { res.status(400).json({ error: e.message, ...skillState(req.person, meta) }) }
})
app.get('/d/:id/skill/state', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta) || docs.kindOf(meta) !== 'skill') return res.status(404).json({ error: 'Nicht gefunden' })
  res.set('Cache-Control', 'no-store').json(skillState(req.person, meta))
})
const buzzChannel = (src, { optional = false } = {}) => {
  // Schrägstriche am Ende ohne Regex abschneiden (CodeQL: polynomielle Regex auf Nutzereingaben), Länge begrenzt
  let relay = String(src?.relay || '').slice(0, 300).trim().toLowerCase()
  while (relay.endsWith('/')) relay = relay.slice(0, -1)
  const channel = String(src?.channel || '').trim().toLowerCase()
  if (!/^wss:\/\/[a-z0-9.-]+(:\d+)?$/.test(relay) || !((optional && !channel) || /^[0-9a-f-]{8,64}$/.test(channel))) throw new Error('relay (wss://…) und channel nötig')
  return { relay, channel }
}
// ohne channel: alle Kanäle dieser Community
const sameChannel = (m, c) => m.buzz && m.buzz.relay === c.relay && (!c.channel || m.buzz.channel === c.channel) && !m.trashed
const buzzDoc = (m, wer) => ({ id: m.id, channel: m.buzz?.channel, kind: docs.kindOf(m), title: m.title, owner: person(m.owner)?.name || '', updated: new Date(m.updated).toISOString(), url: `${URL_}/d/${m.id}`, thumb: `${URL_}/d/${m.id}/thumb.svg`, ...(plugin(docs.kindOf(m)).buzzCfg ? { cfg: plugin(docs.kindOf(m)).buzzCfg({ meta: m, me: wer }) } : {}) })
app.get('/api/buzz/me', needBuzz, (req, res) => res.set('Cache-Control', 'no-store').json({ id: req.actor.id, name: req.actor.name, color: req.actor.color, kind: req.actor.kind, base: URL_ }))
// Projekt eines Kanals (null, wenn keins oder ohne Mitgliedschaft)
app.get('/api/buzz/project', needBuzz, (req, res) => {
  let c
  try { c = buzzChannel(req.query) } catch (e) { return res.status(400).json({ error: e.message }) }
  const pr = projects.byChannel(c)
  res.set('Cache-Control', 'no-store').json({ project: pr && projects.canSee(req.actor, pr) ? { ...projects.summary(req.actor, pr), url: `${URL_}/p/${pr.id}` } : null })
})
// Kanal mit einem Projekt verbinden (project: ID) oder ein neues anlegen (title). Nur die besitzende Person des Projekts.
app.post('/api/buzz/project', needBuzz, json, (req, res) => {
  let c
  try { c = buzzChannel(req.body) } catch (e) { return res.status(400).json({ error: e.message }) }
  const taken = projects.byChannel(c)
  let pr = req.body.project ? projects.get(String(req.body.project)) : null
  if (req.body.project && (!pr || !projects.isOwner(req.actor, pr) || pr.trashed)) return res.status(404).json({ error: 'Projekt nicht gefunden oder nicht deins' })
  if (taken && taken.id !== pr?.id) return res.status(409).json({ error: 'Dieser Kanal gehört schon zu einem Projekt', project: projects.canSee(req.actor, taken) ? taken.id : null })
  if (!pr) pr = projects.create(req.actor, { title: String(req.body.title || '').trim() || 'Projekt aus Buzz', description: req.body.description })
  pr.buzz = c
  // Eigene Artefakte dieses Kanals, die noch lose sind, ziehen mit ins Projekt
  for (const m of Object.values(db().docs)) if (!m.trashed && !m.project && sameChannel(m, c) && docs.isOwner(req.actor, m)) projects.move(m, pr)
  save()
  audit.log(req.actor, { tool: 'project_link', via: 'buzz', note: pr.title })
  res.status(201).json({ ...projects.summary(req.actor, pr), url: `${URL_}/p/${pr.id}` })
})
app.get('/api/buzz/docs', needBuzz, (req, res) => {
  let c
  try { c = buzzChannel(req.query, { optional: true }) } catch (e) { return res.status(400).json({ error: e.message }) }
  const kind = gibt(req.query.kind) ? String(req.query.kind) : null
  const all = Object.values(db().docs).filter(m => sameChannel(m, c) && (!kind || docs.kindOf(m) === kind))
  const mine = all.filter(m => docs.canAccess(req.actor, m)).sort((a, b) => b.updated - a.updated)
  // hidden: Dokumente des Kanals ohne Zugriff (noch nicht abgeglichen); nur die Zahl, keine Titel
  res.set('Cache-Control', 'no-store').json({ docs: mine.map(m => buzzDoc(m, req.actor)), hidden: all.length - mine.length })
})
app.post('/api/buzz/docs', needBuzz, json, (req, res) => {
  let c
  try { c = buzzChannel(req.body) } catch (e) { return res.status(400).json({ error: e.message }) }
  const t = String(req.body.title || '').trim().slice(0, 200) || 'Ohne Titel'
  const kind = gibt(req.body.kind) ? req.body.kind : 'text'
  if (!an(kind)) return res.status(403).json({ error: ausHinweis(kind) })
  const m = docs.createDoc(req.actor, t, starterFor(kind, t, { template: typeof req.body.template === 'string' ? req.body.template : undefined }), kind)
  m.buzz = c
  // Gehört der Kanal zu einem Projekt, in dem die Person Mitglied ist, landet das Artefakt dort
  const pr = projects.byChannel(c)
  if (pr && projects.canSee(req.actor, pr)) projects.move(m, pr)
  save()
  audit.log(req.actor, { tool: 'buzz_create', via: 'buzz', doc: m.id })
  res.status(201).json(buzzDoc(m, req.actor))
})
// Dateien für Plugins (Buzz kann Binärantworten nur ohne Anmeldung laden): JSON mit Base64. PDF für alle Arten, PowerPoint für Folien
app.get('/api/buzz/docs/:id/export.:fmt', needBuzz, async (req, res) => {
  const meta = docs.getMeta(req.params.id); const fmt = req.params.fmt
  if (!meta || meta.trashed || !docs.canAccess(req.actor, meta)) return res.status(404).json({ error: 'Nicht gefunden oder kein Zugriff' })
  const kind = docs.kindOf(meta)
  if (!(fmt === 'pdf' ? pdf.kannPdf(kind) : fmt === 'pptx' && kind === 'slides')) return res.status(404).json({ error: 'Dieses Format gibt es hier nicht' })
  try {
    let data
    if (fmt === 'pdf') data = await pdf.assetPdf(meta)
    else { const chunks = []; for await (const c of await slidesio.toPptx(docs.getRoom(meta.id).slides.toArray().map(m => m.toJSON()), docs.themeOf(meta.id))) chunks.push(Buffer.from(c)); data = Buffer.concat(chunks) }
    const name = (meta.title || 'Folien').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'Folien'
    audit.log(req.actor, { tool: 'export', doc: meta.id, via: 'buzz', note: fmt })
    res.set('Cache-Control', 'no-store').json({ name: `${name}.${fmt}`, data: data.toString('base64') })
  } catch (e) { res.status(e.status || 500).json({ error: 'Export fehlgeschlagen: ' + e.message }) }
})
app.post('/api/buzz/members', needBuzz, json, (req, res) => {
  let c
  try { c = buzzChannel(req.body) } catch (e) { return res.status(400).json({ error: e.message }) }
  const pubkeys = Array.isArray(req.body.pubkeys) ? [...new Set(req.body.pubkeys.map(String).filter(k => /^[0-9a-f]{64}$/.test(k)))] : null
  if (!pubkeys || pubkeys.length > 2000) return res.status(400).json({ error: 'pubkeys (Liste) nötig' })
  const people = new Set(); const unlinked = []
  for (const k of pubkeys) {
    const p = principalOf(person(auth.nostrLinkOf(k)?.personId))
    p ? people.add(p.id) : unlinked.push(k)
  }
  let changed = 0; let waiting = 0; let touched = false
  const by = principalOf(req.actor)?.id
  const pr = projects.byChannel(c)
  for (const m of Object.values(db().docs)) {
    if (!sameChannel(m, c) || !docs.canAccess(req.actor, m)) continue
    // Der Server kann die gemeldete Liste nicht prüfen (#79). Besitzer:in: ihre Liste gilt genau.
    // Alle anderen: Neue warten, bis die Besitzer:in bestätigt (warten.js); entfernt wird dabei niemand.
    if (docs.isOwner(req.actor, m)) {
      const next = [...people].filter(id => id !== m.owner).sort()
      if (JSON.stringify(next) !== JSON.stringify([...(m.editors || [])].sort())) { m.editors = next; changed++ }
      if (warten.clear(m)) touched = true
    } else if (!(pr && m.project === pr.id)) {
      // Liegt das Dokument im Projekt des Kanals, entscheidet die Bestätigung am Projekt
      waiting += warten.propose(m, [...people].filter(id => !docs.canAccess(person(id), m)), by)
    }
  }
  // Projekt des Kanals: Kanalmitglieder = Projektmitglieder, nach derselben Regel
  let project = false
  if (pr && projects.canSee(req.actor, pr)) {
    if (projects.isOwner(req.actor, pr)) { project = projects.setMembers(pr, [...people]); if (warten.clear(pr)) touched = true } else if (!pr.team) waiting += warten.propose(pr, [...people].filter(id => id !== pr.owner && !(pr.members || []).includes(id)), by)
  }
  if (changed || project || waiting || touched) save()
  if (changed || project || waiting) audit.log(req.actor, { tool: 'buzz_members', via: 'buzz', note: `${changed} Dokumente${project ? ', Projekt ' + pr.title : ''}, ${people.size} Personen${waiting ? `, ${waiting} warten auf Bestätigung` : ''}` })
  // waiting: so viele warten neu auf die Bestätigung durch die Besitzer:in
  res.json({ changed, project: !!project, linked: people.size, unlinked, waiting })
})

// Akteur für API-Aufrufe: Browser-Sitzung oder Einbett-Schlüssel (MCP App, nur für dieses Dokument)
const cors = (req, res, next) => {
  if (req.query.t) { res.set('Access-Control-Allow-Origin', '*'); res.set('Access-Control-Allow-Headers', 'content-type') }
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
}
const textJson = express.text({ type: ['text/plain', 'application/json'], limit: '1mb' })
function actorFor (req, docId) {
  if (req.query.t) return auth.embedPerson(String(req.query.t), docId)
  // Buzz-Plugins: Bearer im Kopf (kein Cookie, daher kein CSRF-Risiko, Herkunft egal)
  const bp = auth.bearerPerson(req)
  if (bp) return bp.kind === 'human' ? bp : null
  const p = auth.currentPerson(req)
  if (!p) return null
  const o = req.get('origin')
  if (req.method !== 'GET' && o && o !== new URL(URL_).origin) return null
  return p
}
const body = req => { try { return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}) } catch { return {} } }
function docAccess (req, res, id) {
  const meta = docs.getMeta(id)
  const who = actorFor(req, id)
  if (!who || !meta || !docs.canAccess(who, meta) || docs.kindOf(meta) === FEHLT) { res.status(404).json({ error: 'Nicht gefunden oder kein Zugriff' }); return null }
  return { meta, who }
}

// App-Rechte festlegen (nur Besitzer:in)
app.post('/d/:id/policy', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.isOwner(req.person, meta)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur die besitzende Person kann die Rechte der App ändern.'))
  const b = req.body
  meta.policy = {
    tools: ['none', 'read', 'write'].includes(b.tools) ? b.tools : DEFAULT_POLICY.tools,
    deny: String(b.deny || '').split(/[\s,]+/).filter(Boolean).slice(0, 50),
    llm: b.llm === '1', mine: b.mine === '1', shared: b.shared === 'ro' ? 'ro' : 'rw'
  }
  save()
  audit.log(req.person, { tool: 'app_rechte', doc: meta.id, via: 'web' })
  res.redirect(303, `/d/${meta.id}?panel=share`)
})

// Papierkorb: eigene gelöschte Dokumente ansehen, wiederherstellen oder endgültig löschen
app.get('/papierkorb', needLogin, (req, res) => {
  const me = req.person
  // Gerade wiederhergestellt: Hinweis mit „Öffnen“ (nur Eigenes)
  const w = String(req.query.wieder || '')
  const wd = docs.getMeta(w); const wp = projects.get(w)
  const wieder = wd && !wd.trashed && docs.isOwner(me, wd) ? { title: wd.title, href: `/d/${wd.id}` } : wp && !wp.trashed && projects.isOwner(me, wp) ? { title: wp.title, href: `/p/${wp.id}` } : null
  const projectTitle = m => { const pr = m.project && projects.get(m.project); return pr && projects.canSee(me, pr) ? pr.title : '' }
  res.set('Cache-Control', 'no-store').send(pages.trashPage({ me, docs: docs.listTrash(me).map(m => ({ ...m, kind: docs.kindOf(m), projectTitle: projectTitle(m) })), projects: projects.listTrash(me), days: loeschen.TRASH_DAYS, neu: String(req.query.neu || ''), wieder }))
})
// Alles auf einmal: wiederherstellen oder (mit Bestätigung) endgültig leeren; nur Eigenes
app.post('/papierkorb/alle', needLogin, form, sameOrigin, (req, res) => {
  const me = req.person
  const ds = docs.listTrash(me); const ps = projects.listTrash(me)
  if (req.body.aktion === 'wiederherstellen') {
    for (const pr of ps) { if (pr.buzz && projects.byChannel(pr.buzz)) delete pr.buzz; projects.restore(pr) }
    for (const m of ds) docs.restoreDoc(m.id)
    audit.log(me, { tool: 'wiederherstellen', via: 'web', note: `alle (${ds.length + ps.length})` })
    return res.redirect(303, '/papierkorb')
  }
  if (req.body.aktion === 'leeren' && req.body.confirm === '1') {
    audit.log(me, { tool: 'delete', via: 'web', note: `Papierkorb geleert (${ds.length + ps.length})` })
    for (const pr of ps) projects.remove(pr)
    for (const m of ds) loeschen.deleteDocFully(m.id)
    return res.redirect(303, '/papierkorb')
  }
  res.status(400).send(pages.message('Nicht ausgeführt', 'Unbekannte Aktion.'))
})
app.post('/papierkorb/projekt/:id', needLogin, form, sameOrigin, (req, res) => {
  const pr = projects.get(req.params.id)
  if (!pr?.trashed || !projects.isOwner(req.person, pr)) return res.status(404).send(pages.message('Nicht gefunden', 'Das liegt nicht in deinem Papierkorb.'))
  if (req.body.aktion === 'wiederherstellen') {
    if (pr.buzz && projects.byChannel(pr.buzz)) delete pr.buzz // Kanal inzwischen anderswo verbunden
    projects.restore(pr)
    audit.log(req.person, { tool: 'wiederherstellen', via: 'web', note: `Projekt ${pr.title}` })
    return res.redirect(303, req.body.ziel === 'liste' ? `/papierkorb?wieder=${encodeURIComponent(pr.id)}` : `/p/${pr.id}`)
  }
  if (req.body.aktion === 'endgueltig' && req.body.confirm === '1') {
    audit.log(req.person, { tool: 'delete', via: 'web', note: `Projekt ${pr.title}` })
    projects.remove(pr)
    return res.redirect(303, '/papierkorb')
  }
  res.status(400).send(pages.message('Nicht ausgeführt', 'Unbekannte Aktion.'))
})
app.post('/papierkorb/:id', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta?.trashed || !docs.isOwner(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Das liegt nicht in deinem Papierkorb.'))
  if (req.body.aktion === 'wiederherstellen') {
    docs.restoreDoc(meta.id)
    audit.log(req.person, { tool: 'wiederherstellen', doc: meta.id, via: 'web' })
    return res.redirect(303, req.body.ziel === 'liste' ? `/papierkorb?wieder=${encodeURIComponent(meta.id)}` : `/d/${meta.id}`)
  }
  if (req.body.aktion === 'endgueltig' && req.body.confirm === '1') {
    audit.log(req.person, { tool: 'delete', doc: meta.id, via: 'web', note: meta.title })
    loeschen.deleteDocFully(meta.id)
    return res.redirect(303, '/papierkorb')
  }
  res.status(400).send(pages.message('Nicht ausgeführt', 'Unbekannte Aktion.'))
})

// Als Vorlage kopieren (Blaupause)
app.post('/d/:id/copy', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  if (!an(docs.kindOf(meta))) return res.status(403).send(pages.message('Ausgeschaltet', ausHinweis(docs.kindOf(meta))))
  // Klassisches Whiteboard als neues Whiteboard: eine Kopie, das Original bleibt unverändert
  if (req.body.als === 'tafel' && docs.kindOf(meta) === 'board' && an('tafel')) {
    const { inhalt, verloren } = plugin('tafel').ausKlassisch(docs.getRoom(meta.id))
    const neu = docs.createDoc(req.person, `${meta.title} (neu)`, inhalt, 'tafel')
    audit.log(req.person, { tool: 'copy', doc: meta.id, via: 'web', note: 'als neues Whiteboard' })
    if (verloren.length) return res.send(pages.message('Whiteboard übernommen', `„${neu.title}“ ist angelegt, das Original bleibt wie es ist. Nicht oder nur vereinfacht übernommen: ${verloren.join(', ')}.`, { weiter: `/d/${neu.id}` }))
    return res.redirect(303, `/d/${neu.id}`)
  }
  const m = docs.copyDoc(req.person, meta.id, `${meta.title} (Kopie)`)
  audit.log(req.person, { tool: 'copy', doc: meta.id, via: 'web' })
  res.redirect(303, `/d/${m.id}`)
})

// „…“-Menü: Asset in ein Projekt legen (project=<id>), in ein neues Projekt (project=neu) oder herausnehmen (project leer)
app.post('/d/:id/projekt', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  const want = String(req.body.project || '')
  const fail = text => res.status(403).send(pages.message('Nicht möglich', text))
  if (!want) {
    const cur = projects.get(meta.project)
    if (!cur || !projects.canMove(req.person, meta, null)) return fail('Herausnehmen dürfen nur die Besitzer:in des Artefakts und die des Projekts.')
    if (needsConfirm(req, res, meta, null, `/d/${meta.id}/projekt`, { project: '', back: pages.backPath(req.body.back) }, pages.backPath(req.body.back) || `/p/${cur.id}`)) return
    projects.move(meta, null)
    audit.log(req.person, { tool: 'project_remove', doc: meta.id, via: 'web', note: cur.title })
    return res.redirect(303, pages.backPath(req.body.back) || `/p/${cur.id}`)
  }
  if (want === meta.project) return fail('Das Artefakt liegt schon in diesem Projekt.')
  if (!docs.isOwner(req.person, meta) || docs.kindOf(meta) === 'skill') return fail('Nur eigene Artefakte lassen sich einem Projekt hinzufügen.')
  let pr
  if (want === 'neu') {
    pr = projects.create(req.person, { title: meta.title })
    audit.log(req.person, { tool: 'project_create', via: 'web', note: pr.title })
  } else pr = projects.get(want)
  if (!pr || pr.trashed || !projects.canMove(req.person, meta, pr)) return fail('Dieses Projekt gibt es nicht oder du bist kein Mitglied.')
  if (want !== 'neu' && needsConfirm(req, res, meta, pr, `/d/${meta.id}/projekt`, { project: pr.id, back: pages.backPath(req.body.back) }, pages.backPath(req.body.back) || '/assets')) return
  projects.move(meta, pr)
  audit.log(req.person, { tool: 'project_add', doc: meta.id, via: 'web', note: pr.title })
  res.redirect(303, `/p/${pr.id}`)
})

// Tabellen: Export als xlsx/csv, Import aus xlsx/xls/ods/csv
app.get('/d/:id/export.:fmt', needLogin, async (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  const p = plugin(docs.kindOf(meta))
  const fmt = req.params.fmt
  const alsPdf = fmt === 'pdf' && !Object.hasOwn(p.exporte || {}, 'pdf') && pdf.kannPdf(p.id)
  if (!alsPdf && !Object.hasOwn(p.exporte || {}, fmt)) return res.status(404).send(pages.message('Nicht möglich', 'Dieses Format gibt es für diese Art nicht.'))
  const name = (meta.title || p.name).replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || p.name
  audit.log(req.person, { tool: 'export', doc: meta.id, via: 'web', note: fmt })
  // Der Export liefert { typ, daten (Text, Puffer oder Datenstrom), kopf?, dateiname?, name?, inline? } oder wirft
  let x
  try { x = alsPdf ? { typ: 'application/pdf', daten: await pdf.assetPdf(meta) } : await p.exporte[fmt]({ meta, room: docs.getRoom(meta.id), name, query: req.query }) } catch (e) {
    if (!e.titel) console.error(`Export ${p.id}.${fmt}`, e)
    return res.status(e.status || 500).send(pages.message(e.titel || 'Export nicht möglich', e.titel || p.eingebaut ? e.message : 'Der Export ist fehlgeschlagen.'))
  }
  if (!p.eingebaut) res.set({ 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox' })
  res.set(x.kopf || {}).type(x.typ).set('Content-Disposition', `${x.inline && p.eingebaut ? 'inline' : 'attachment'}; filename="${x.dateiname || `${p.dateiname}.${fmt}`}"; filename*=UTF-8''${encodeURIComponent(x.name || `${name}.${fmt}`)}`)
  if (typeof x.daten?.pipe === 'function') return x.daten.pipe(res)
  res.send(typeof x.daten === 'string' || Buffer.isBuffer(x.daten) ? x.daten : Buffer.from(x.daten))
})
// Text drucken oder als PDF sichern: Leseansicht, die gleich den Druckdialog des Browsers öffnet
app.get('/d/:id/druck', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta) || docs.kindOf(meta) !== 'text') return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  audit.log(req.person, { tool: 'export', doc: meta.id, via: 'web', note: 'pdf' })
  res.set('Cache-Control', 'no-store').send(pages.printView({ title: meta.title, data: { md: docs.getRoom(meta.id).text.toString() } }))
})
// Tabellen, die man sehen darf (für „Aus einer Tabelle übernehmen“ in Folien)
app.get('/api/sheets', needLogin, (req, res) => {
  res.set('Cache-Control', 'no-store').json(docs.listDocs(req.person).filter(m => docs.kindOf(m) === 'sheet').slice(0, 200).map(m => ({ id: m.id, title: m.title || 'Ohne Titel' })))
})
// Werte eines Tabellenbereichs als Markdown-Tabelle
app.get('/d/:id/range.md', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta) || docs.kindOf(meta) !== 'sheet') return res.status(404).json({ error: 'Tabelle nicht gefunden.' })
  try {
    res.set('Cache-Control', 'no-store').json({ markdown: sheetio.rangeMarkdown(docs.getRoom(meta.id).cells.toJSON(), String(req.query.range || '')) })
  } catch (e) { res.status(400).json({ error: e.message }) }
})
app.post('/import', needLogin, sameOrigin, express.raw({ type: () => true, limit: '10mb' }), async (req, res) => {
  const filename = decodeURIComponent(String(req.get('x-filename') || 'Import.xlsx'))
  const ext = /\.([a-z0-9]+)$/i.exec(filename)?.[1].toLowerCase() || ''
  const weg = importe().find(i => i.endungen.includes(ext))
  if (!weg) {
    const aus = alle().find(p => !an(p.id) && (p.importe || []).some(i => i.endungen.includes(ext)))
    return res.status(400).json({ error: aus ? ausHinweis(aus.id) : `Bitte eine Datei ${importe().map(i => i.hinweis || i.endungen.map(e => '.' + e).join(', ')).join(', ').replace(/, ([^,]*)$/, ' oder $1')} wählen.` })
  }
  // Zielprojekt aus dem Dialog „Neu anlegen“ (leer = ohne Projekt); Skills gehören nie direkt in ein Projekt
  const ziel = String(req.get('x-projekt') || '').slice(0, 40)
  const zielPr = ziel ? projects.get(ziel) : null
  if (ziel && !(zielPr && projects.canSee(req.person, zielPr))) return res.status(404).json({ error: 'Dieses Projekt gibt es nicht oder du bist kein Mitglied.' })
  const ablegen = m => { if (zielPr) projects.move(m, zielPr, projects.folder(zielPr, String(req.get('x-ordner') || ''))); return m }
  let r
  try { r = await weg.lesen({ buf: req.body, filename, name: filename.replace(/\.[^.]+$/, ''), person: req.person }) } catch (e) { return res.status(400).json({ error: e.message || 'Die Datei ließ sich nicht lesen.' }) }
  const m = docs.createDoc(req.person, r.titel, r.inhalt, weg.art.id)
  r.danach?.(m)
  if (sichtbar(m)) ablegen(m)
  audit.log(req.person, { tool: weg.protokoll || 'import', doc: m.id, via: 'web', note: filename })
  res.json({ id: m.id, url: `/d/${m.id}`, notes: r.hinweise || [] })
})

// Hilfe und Kommandozeile (öffentlich)
app.get('/neu', (req, res) => { const me = auth.currentPerson(req); neuigkeiten.gesehen(me); res.send(pages.changelog({ me, seite: req.query.seite })) })
app.post('/neu/gesehen', needLogin, form, sameOrigin, (req, res) => { neuigkeiten.gesehen(req.person, String(req.body.version || '')); res.status(204).end() })
app.get('/hilfe', (req, res) => res.send(pages.help({ me: auth.currentPerson(req), module: hilfe.uebersicht() })))
app.get('/hilfe/:id', (req, res) => {
  const s = hilfe.findeSeite(req.params.id)
  if (!s) return res.redirect(302, '/hilfe')
  if (s.id !== req.params.id) return res.redirect(301, `/hilfe/${s.id}`)
  res.send(hilfe.seite({ me: auth.currentPerson(req), s }))
})
// Einrichten mit dem eigenen Agenten: Seite mit dem Satz zum Kopieren, Anleitung als Markdown, llms.txt
app.get('/einrichten', (req, res) => res.send(agentguide.page({ me: auth.currentPerson(req) })))
app.get('/einrichten.md', (req, res) => res.type('text/markdown; charset=utf-8').set('Cache-Control', 'public, max-age=300').send(agentguide.markdown()))
app.get('/llms.txt', (req, res) => res.type('text/plain; charset=utf-8').set('Cache-Control', 'public, max-age=300').send(agentguide.llms()))
const CLI = fs.readFileSync(new URL('../dist/cli.mjs', import.meta.url), 'utf8').replace('__PUBLIC_URL__', URL_)
app.get('/cli.mjs', (req, res) => res.type('text/javascript; charset=utf-8').set('Cache-Control', 'no-cache').send(CLI))

// App-Vorschau: Abbild der laufenden App, von der Besitzer:in gesendet (siehe web/kinds/app.js, snap)
app.post('/d/:id/thumb', needLogin, sameOrigin, express.text({ type: () => true, limit: '700kb' }), (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || docs.kindOf(meta) !== 'app' || !docs.isOwner(req.person, meta)) return res.status(404).json({ error: 'Nicht gefunden' })
  let b; try { b = JSON.parse(req.body || '{}') } catch { return res.status(400).json({ error: 'Ungültig' }) }
  try { saveAppShot(meta, b); res.json({ ok: true }) } catch (e) { res.status(400).json({ error: e.message }) }
})
// Vorschaubild für die Kachel (SVG, ohne Skripte; Version im Query, daher lange cachebar)
app.get('/d/:id/thumb.svg', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  // Im Papierkorb sieht nur die Besitzerin das Vorschaubild (für die Karte im Papierkorb)
  if (!meta || !(docs.canAccess(req.person, meta) || (meta.trashed && docs.isOwner(req.person, meta)))) return res.status(404).end()
  res.set('Cache-Control', 'private, max-age=86400').set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox").set('X-Content-Type-Options', 'nosniff').type('image/svg+xml').send(thumbSvg(meta, docs.kindOf(meta)))
})
app.get('/d/:id', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (meta?.trashed && docs.isOwner(req.person, meta)) return res.status(404).send(pages.message('Im Papierkorb', `„${meta.title}“ liegt im Papierkorb. Unter Papierkorb kannst du es wiederherstellen.`))
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  if (docs.kindOf(meta) === FEHLT) return res.status(503).send(pages.message('Plugin fehlt', `„${meta.title}“ braucht das Plugin „${meta.kind}“. Es ist auf diesem Server gerade nicht installiert. Der Inhalt bleibt erhalten.`))
  merken.visit(req.person.id, 'd', meta.id)
  const owner = person(meta.owner)
  const editors = (meta.editors || []).map(person).filter(Boolean)
  res.send(pages.editor({
    title: meta.title,
    cfg: {
      docId: meta.id, kind: docs.kindOf(meta), title: meta.title, popout: req.query.popout === '1',
      me: { id: req.person.id, name: req.person.name, color: req.person.color },
      isOwner: docs.isOwner(req.person, meta), ownerId: meta.owner,
      ...(sichtbar(meta) ? { fav: merken.istFavorit(req.person.id, 'd', meta.id) } : {}), // Stern neben dem Titel
      policy: policyOf(meta),
      buzz: !!meta.buzz, // mit einem Buzz-Kanal verknüpft (Hinweis bei „Agent fragen“)
      // Projekt (nur wenn man es sieht): Zurück-Pfeil und Brotkrume führen dorthin
      ...(() => { const pr = projects.get(meta.project); return pr && projects.canSee(req.person, pr) ? { project: { id: pr.id, title: pr.title, ...(projects.folderOf(pr, meta) ? { ordner: { id: meta.folder, title: projects.folderOf(pr, meta).title } } : {}) } } : {} })(),
      // Was die Art zusätzlich braucht (Datenbank: Personen, Lerneinheit: Druckdienst, Skill: Prüfstatus)
      ...plugin(docs.kindOf(meta)).editorCfg?.({ meta, me: req.person, owner, editors }),
      plugin: fuerBrowser(docs.kindOf(meta)),
      // „…“-Menü im Kopf: Downloads und Projekte, in die man es legen kann
      menu: { downloads: pages.downloadsOf(docs.kindOf(meta)), projekte: projects.list(req.person).filter(p => !p.trashed && p.id !== meta.project && projects.canMove(req.person, meta, p)).map(p => ({ id: p.id, title: p.title })), raus: !!projects.get(meta.project) && projects.canMove(req.person, meta, null) },
      share: {
        owner: owner?.name, team: meta.team,
        // Zugriff über das Projekt (zusätzlich zu den direkt Geteilten); nur wenn man das Projekt sieht
        via: (() => { const pr = projects.get(meta.project); if (!pr || pr.trashed || !projects.canSee(req.person, pr)) return null; const ppl = [pr.owner, ...(pr.members || [])].map(person).filter(Boolean); return { id: pr.id, title: pr.title, team: !!pr.team, people: ppl.map(p => ({ id: p.id, name: p.name, color: p.color, kind: p.kind })) } })(),
        editors: editors.map(e => ({ id: e.id, name: e.name, color: e.color, kind: e.kind })),
        // Aus dem Buzz-Abgleich gemeldet, noch ohne Zugriff: sieht und entscheidet nur die besitzende Person
        waiting: docs.isOwner(req.person, meta) ? warten.view(meta).filter(w => !docs.canAccess(person(w.id), meta)) : [],
        // Vorschläge zuerst aus der eigenen E-Mail-Domain (#2); andere Domains nur auf Wunsch
        candidates: humans().filter(p => p.id !== owner?.id && !editors.some(e => e.id === p.id))
          .map(p => ({ id: p.id, name: p.name, own: sameDomain(req.person, p), domain: domainOf(p) || '' }))
          .sort((a, b) => a.name.localeCompare(b.name, 'de')),
        // Öffentlicher Link: alle sehen, DASS er besteht; Adresse und Zahlen nur die besitzende Person
        pub: (() => { const i = publink.info(meta, URL_); return i && !docs.isOwner(req.person, meta) ? { on: !i.expired, pass: i.pass, expires: i.expires } : i })(),
        pubOk: oeffentlich(docs.kindOf(meta)), pubDays: publink.DAYS, passMin: publink.PASS_MIN,
        pubError: req.query.puberr ? String(req.query.puberr).slice(0, 200) : ''
      }
    }
  }))
})
app.post('/d/:id/settings', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.isOwner(req.person, meta)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur die besitzende Person kann das ändern.'))
  if (req.body.title) docs.setTitle(meta, String(req.body.title).slice(0, 200))
  audit.log(req.person, { tool: req.body.delete ? 'papierkorb' : req.body.title ? 'rename' : req.body.bestaetigen ? 'zugriff_bestaetigt' : req.body.ablehnen ? 'zugriff_abgelehnt' : 'share', doc: meta.id, via: 'web' })
  if (req.body.team) meta.team = req.body.team === '1'
  // Whiteboard: Wer darf moderieren? Die Mitarbeitenden laden neu und bekommen ihre neue Rolle
  if (typeof req.body.moderation === 'string') { if (req.body.moderation === 'alle') meta.moderation = 'alle'; else delete meta.moderation; docs.trenne(meta.id, docs.ABGELEHNT, 'rolle', c => c.id !== meta.owner) }
  // Wartende aus dem Buzz-Abgleich (#79): bestätigen gibt Zugriff, ablehnen merkt sich die Entscheidung
  if (typeof req.body.bestaetigen === 'string') { const w = warten.take(meta, req.body.bestaetigen); if (w && w.id !== meta.owner) meta.editors = [...new Set([...(meta.editors || []), w.id])] }
  if (typeof req.body.ablehnen === 'string') warten.decline(meta, req.body.ablehnen)
  // Nur Menschen, die es gibt (#80): keine beliebigen Werte in der Zugriffsliste
  if (req.body.add) {
    const p = typeof req.body.add === 'string' && Object.hasOwn(db().people, req.body.add) ? person(req.body.add) : null
    if (!p || p.kind !== 'human') return res.status(400).send(pages.message('Nicht möglich', 'Diese Person gibt es nicht.'))
    if (p.id !== meta.owner) meta.editors = [...new Set([...(meta.editors || []), p.id])]
    warten.take(meta, p.id)
  }
  if (req.body.remove) { meta.editors = (meta.editors || []).filter(e => e !== req.body.remove); dropStale() }
  if (req.body.team === '0') dropStale()
  const back = pages.backPath(req.body.back) // Aktion aus dem „…“-Menü: zurück zur Liste
  if (req.body.delete === '1') { docs.trashDoc(meta.id, req.person); return res.redirect(303, back || '/papierkorb?neu=' + encodeURIComponent(meta.id)) }
  save()
  res.redirect(303, back || `/d/${meta.id}`)
})
// ---------- Öffentliche Links (nur lesen) ----------
app.post('/d/:id/public', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.isOwner(req.person, meta)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur die besitzende Person kann einen öffentlichen Link anlegen.'))
  const back = err => res.redirect(303, `/d/${meta.id}?panel=share${err ? `&puberr=${encodeURIComponent(err)}` : ''}#oeffentlich`)
  if (req.body.action === 'revoke') {
    publink.revoke(meta)
    audit.log(req.person, { tool: 'link_widerrufen', doc: meta.id, via: 'web' })
    return back()
  }
  if (!oeffentlich(docs.kindOf(meta))) return back(plugin(docs.kindOf(meta)).nichtOeffentlich || 'Diese Art lässt sich nicht öffentlich teilen.')
  if (req.body.confirm !== '1') return back('Bitte bestätige, dass du die Hinweise gelesen hast.')
  const r = publink.create(meta, req.person, { passcode: req.body.passcode, days: req.body.days })
  if (r.error) return back(r.error)
  audit.log(req.person, { tool: 'link_oeffentlich', doc: meta.id, via: 'web', note: req.body.passcode ? 'mit Passcode' : 'ohne Passcode' })
  back()
})
const pubHeaders = res => res.set({
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer', // der Link (das Geheimnis) darf nicht über angeklickte Links abfließen
  'X-Frame-Options': 'DENY',
  // connect-src 'self': das Whiteboard bettet beim Darstellen seine Schriften ein (lädt sie von /static/board)
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
})
const pubGone = res => res.status(404).send(pages.message('Link nicht gültig', 'Dieser öffentliche Link ist abgelaufen, wurde zurückgezogen oder hat nie existiert.', { pwa: false }))
app.get('/s/:token', (req, res) => {
  pubHeaders(res)
  const meta = publink.find(String(req.params.token))
  if (!meta || !oeffentlich(docs.kindOf(meta))) return pubGone(res)
  const p = meta.pub
  if (!publink.cookieOk(meta, req.cookies?.[publink.cookieName(meta)])) return res.send(pages.publicPass({ token: p.token, title: meta.title, locked: publink.locked(meta) }))
  const kind = docs.kindOf(meta)
  // Nur, was man sieht: keine Notizen, Kommentare, Versionen, Personen (oeffentlich im Plugin entscheidet)
  const data = plugin(kind).oeffentlich(docs.peek(meta.id), meta)
  publink.counted(meta)
  res.send(pages.publicView({ title: meta.title, kind, web: fuerBrowser(kind)?.web, data, expires: p.expires }))
})
// Wegen „Referrer-Policy: no-referrer“ schicken Browser hier „Origin: null“; fremde Ursprünge bleiben gesperrt
const sameOrNull = (req, res, next) => { const o = req.get('origin'); if (o && o !== 'null' && o !== new URL(URL_).origin) return res.status(403).send('Falscher Ursprung'); next() }
app.post('/s/:token', form, sameOrNull, (req, res) => {
  pubHeaders(res)
  const meta = publink.find(String(req.params.token))
  if (!meta) return pubGone(res)
  if (!publink.checkPass(meta, req.body.passcode)) {
    return res.status(publink.locked(meta) ? 429 : 403).send(pages.publicPass({ token: meta.pub.token, title: meta.title, wrong: true, locked: publink.locked(meta) }))
  }
  const c = publink.passCookie(meta)
  res.cookie(publink.cookieName(meta), c.value, { httpOnly: true, secure: URL_.startsWith('https:'), sameSite: 'lax', maxAge: c.maxAge, path: `/s/${meta.pub.token}` })
  res.redirect(303, `/s/${meta.pub.token}`)
})
app.options(/^\/(d|api)\//, cors)
// Jetzigen Stand als Version sichern (z. B. bevor alle Vorschläge angenommen werden)
app.post('/d/:id/sichern', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  docs.checkpoint(docs.getRoom(a.meta.id), 'Vor dem Annehmen der Vorschläge')
  res.json({ ok: true })
})
app.get('/d/:id/versions', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const jetzt = docs.serialize(docs.getRoom(a.meta.id))
  res.json(docs.versions(a.meta.id).reverse().map((v, i) => ({ v: v.v, at: v.at, by: v.by.map(b => ({ ...b, color: person(b.id)?.color || '' })), note: v.note, text: v.text, ...(i === 0 && v.text === jetzt ? { aktuell: true } : {}) })))
})
// Eine frühere Fassung zum Ansehen, im Rahmen des Editors (nur mit Anmeldung, nicht mit Einbett-Schlüssel)
app.get('/d/:id/fassung/:v', needLogin, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const ver = docs.versions(a.meta.id).find(x => x.v === Number(req.params.v))
  const kind = docs.kindOf(a.meta)
  if (!ver || !mitFassung(kind)) return res.status(404).send(pages.message('Nicht gefunden', 'Diese Fassung gibt es nicht mehr.'))
  let data
  try { data = plugin(kind).fassung(ver.text, a.meta) } catch (e) { console.error(`Fassung ${kind}`, e.message); return res.status(500).send(pages.message('Nicht lesbar', 'Diese Fassung lässt sich nicht anzeigen.')) }
  res.set('Cache-Control', 'no-store').send(pages.versionView({ title: a.meta.title, kind, web: fuerBrowser(kind)?.web, data, at: ver.at }))
})
app.get('/d/:id/activity', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  res.json(audit.recent({ doc: a.meta.id, limit: 40 }).map(e => ({ at: e.at, by: e.who, who: e.actorName, kind: e.kind, for: e.forName, tool: e.tool, via: e.via, ok: e.ok })))
})
// Verknüpfte Assets (Datenbank-Einträge, z. B. Tickets): Titel auflösen und Ziele suchen.
// Titel nur für Assets, auf die die Person selbst Zugriff hat; Einbett-Schlüssel (?t=) gelten nur für ihr Dokument → keine fremden Titel, keine Suche
const eigeneArt = m => { const p = fuerBrowser(docs.kindOf(m)); return p ? { art: p.name } : {} } // Name der Art, wenn der Browser sie nicht kennt
const refInfo = (who, id) => {
  const m = docs.getMeta(id)
  return m && !m.trashed && docs.canAccess(who, m) && sichtbar(m) ? { id, title: m.title || 'Ohne Titel', kind: docs.kindOf(m), ...eigeneArt(m) } : { id, title: null }
}
app.get('/d/:id/verweise', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const ids = cleanRefs(String(req.query.ids || '').split(','), a.meta.id)
  res.set('Cache-Control', 'no-store').json(ids.map(id => req.query.t ? { id, title: null } : refInfo(a.who, id)))
})
app.get('/d/:id/verweise/suche', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  if (req.query.t) return res.status(403).json({ error: 'Mit einem Einbett-Schlüssel nicht möglich' })
  const q = String(req.query.q || '').trim().toLowerCase().slice(0, 200)
  const hits = docs.listDocs(a.who).filter(m => m.id !== a.meta.id && !m.trashed && sichtbar(m) && (!q || String(m.title || '').toLowerCase().includes(q))).slice(0, 12)
  res.set('Cache-Control', 'no-store').json(hits.map(m => ({ id: m.id, title: m.title || 'Ohne Titel', kind: docs.kindOf(m), ...eigeneArt(m) })))
})
app.post('/d/:id/restore', cors, textJson, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  let ver
  try { ver = docs.restoreVersion(a.meta.id, a.who, Number(body(req).v)) } catch (e) { return res.status(403).json({ error: e.message }) }
  if (!ver) return res.status(404).json({ error: 'Version nicht gefunden' })
  audit.log(a.who, { tool: 'restore', doc: a.meta.id, via: req.query.t ? 'embed' : 'web', who: req.query.t ? 'both' : 'human' })
  res.json({ ok: true })
})

// Bilder für Folien hochladen (Browser oder MCP App). Typ wird am Inhalt erkannt, nicht am Kopf.
const imageExt = b => {
  if (!Buffer.isBuffer(b) || b.length < 12) return null
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b.toString('ascii', 0, 4) === 'GIF8') return 'gif'
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  return null
}
const mediaUse = new Map()
// Buzz-Plugins können nur Text schicken: dann JSON { data: <Base64> }
const mediaBody = req => {
  if (!/^application\/json\b/i.test(req.get('content-type') || '')) return req.body
  try { const d = JSON.parse(req.body.toString('utf8'))?.data; return typeof d === 'string' ? Buffer.from(d, 'base64') : null } catch { return null }
}
// Tageskontingent je Person für Bilder (Audit #12); false, wenn es aufgebraucht ist
const mediaPlatz = (who, bytes) => {
  const day = `${who.id}:${new Date().toISOString().slice(0, 10)}`
  const usedMb = (mediaUse.get(day) || 0) + bytes / 1048576
  if (usedMb > Number(process.env.MEDIA_MB_PER_DAY || 300)) return false
  mediaUse.set(day, usedMb)
  if (mediaUse.size > 5000) mediaUse.clear()
  return true
}
// Whiteboard als Bild für eingebettete Ansichten (Chat), wo sich der Editor nicht verbinden lässt
app.get('/d/:id/vorschau.png', cors, async (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  if (docs.kindOf(a.meta) !== 'tafel') return res.status(404).json({ error: 'Für diese Art gibt es kein Bild.' })
  try { res.set('Cache-Control', 'no-store').type('image/png').send((await plugin('tafel').exporte.png({ room: docs.getRoom(a.meta.id) })).daten) } catch { res.status(204).end() }
})
app.post('/d/:id/media', cors, express.raw({ type: () => true, limit: '12mb' }), (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  req.body = mediaBody(req)
  if (req.query.vorgang !== undefined) {
    const t = teilupload.nimm(`${a.who.id}:${a.meta.id}`, req.query, req.body)
    if (t.fehler) return res.status(t.status).json({ error: t.fehler })
    if (!t.fertig) return res.status(202).json({ teil: t.teil })
    req.body = t.fertig
  }
  // Das Whiteboard nimmt auch andere Dateien als Anhang (nur zum Herunterladen)
  const ext = imageExt(req.body) || (req.query.anhang === '1' && docs.kindOf(a.meta) === 'tafel' && Buffer.isBuffer(req.body) && req.body.length ? 'bin' : null)
  if (!ext) return res.status(400).json({ error: 'Bitte ein Bild als PNG, JPEG, GIF oder WebP wählen.' })
  if (!mediaPlatz(a.who, req.body.length)) return res.status(429).json({ error: 'Heute wurden schon sehr viele Bilder hochgeladen. Bitte morgen weitermachen.' })
  const url = saveMedia(req.body, ext)
  if (!url) return res.status(400).json({ error: `${ext === 'bin' ? 'Die Datei' : 'Das Bild'} ist zu groß (höchstens 8 MB).` })
  audit.log(a.who, { tool: 'bild_hochladen', doc: a.meta.id, via: req.query.t ? 'embed' : 'web', who: req.query.t ? 'both' : 'human' })
  res.json({ url })
})

// Eigene Präsentationsvorlagen aus PowerPoint (server/vorlagen.js). Wege am Dokument, damit sie auch eingebettet gehen;
// jede Person sieht und ändert nur ihre eigenen.
const vorlagenLimit = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Das waren viele Dateien auf einmal. Bitte gleich noch einmal.' } })
const praesentation = (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return null
  if (docs.kindOf(a.meta) !== 'presenton') { res.status(404).json({ error: 'Nicht gefunden oder kein Zugriff' }); return null }
  return a
}
const vorlagenLog = (req, a, tool) => audit.log(a.who, { tool, doc: a.meta.id, via: req.query.t ? 'embed' : 'web', who: req.query.t ? 'both' : 'human' })
app.get('/d/:id/vorlagen', cors, (req, res) => {
  const a = praesentation(req, res); if (!a) return
  res.set('Cache-Control', 'no-store').json({ vorlagen: vorlagen.liste(a.who), papierkorb: vorlagen.liste(a.who, true) })
})
// Datei lesen, noch nichts anlegen: Design zum Ansehen und Anpassen
app.post('/d/:id/vorlagen/lesen', vorlagenLimit, cors, express.raw({ type: () => true, limit: '40mb' }), async (req, res) => {
  const a = praesentation(req, res); if (!a) return
  const buf = mediaBody(req)
  if (!buf?.length) return res.status(400).json({ error: 'Bitte eine PowerPoint-Datei wählen.' })
  if (!mediaPlatz(a.who, 2 * 1048576)) return res.status(429).json({ error: 'Heute wurden schon sehr viele Dateien hochgeladen. Bitte morgen weitermachen.' })
  let name = ''; try { name = decodeURIComponent(String(req.get('x-filename') || req.query.name || '')) } catch {}
  try { res.set('Cache-Control', 'no-store').json(await designAusPptx(buf, { saveImage: saveMedia, name })) } catch (e) { res.status(400).json({ error: e.message || 'Die Datei ließ sich nicht lesen.' }) }
})
app.post('/d/:id/vorlagen', vorlagenLimit, cors, json, (req, res) => {
  const a = praesentation(req, res); if (!a) return
  try { const v = vorlagen.anlegen(a.who, req.body || {}); vorlagenLog(req, a, 'vorlage_anlegen'); res.json(v) } catch (e) { res.status(400).json({ error: e.message }) }
})
// was: name | weg | zurueck
app.post('/d/:id/vorlagen/:vorlage', cors, json, (req, res) => {
  const a = praesentation(req, res); if (!a) return
  const { was, name } = req.body || {}
  const v = was === 'name' ? vorlagen.umbenennen(a.who, req.params.vorlage, name) : was === 'weg' ? vorlagen.loeschen(a.who, req.params.vorlage) : was === 'zurueck' ? vorlagen.zurueck(a.who, req.params.vorlage) : null
  if (!v) return res.status(404).json({ error: 'Diese Vorlage gibt es nicht.' })
  vorlagenLog(req, a, `vorlage_${was}`)
  res.json(v)
})

// Bildsuche bei MUNDO (server/mundo.js). Vorschauen laufen über den Server, damit MUNDO keine IP-Adressen sieht.
const mundoLimit = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false, message: { error: 'Das waren viele Suchen auf einmal. Bitte gleich noch einmal.' } })
const vorschauLimit = rateLimit({ windowMs: 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false, message: { error: 'Zu viele Anfragen. Bitte gleich noch einmal.' } })
const mundoDa = (_req, res, next) => mundo.mundoAn() ? next() : res.status(404).json({ error: 'Die Bildsuche ist hier ausgeschaltet.' })
app.get('/d/:id/mundo', mundoLimit, cors, mundoDa, async (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  try { res.set('Cache-Control', 'no-store').json(await mundo.suche(req.query.q, req.query.seite)) } catch (e) { res.status(502).json({ error: e.message }) }
})
app.get('/d/:id/mundo/:bild', vorschauLimit, cors, mundoDa, async (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const b = await mundo.vorschau(req.params.bild).catch(() => null)
  if (!b) return res.status(404).json({ error: 'Vorschau nicht gefunden.' })
  // Buzz-Plugins können nur Text empfangen: dann JSON { data: <Base64> }
  if (req.query.als === 'json') return res.json({ ext: b.ext, data: b.bytes.toString('base64') })
  res.set({ 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" }).type(b.ext).send(b.bytes)
})
app.post('/d/:id/mundo/:bild', mundoLimit, cors, mundoDa, async (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const b = await mundo.hole(req.params.bild).catch(() => null)
  if (!b) return res.status(502).json({ error: 'Dieses Bild ließ sich nicht von MUNDO laden. Bitte ein anderes wählen.' })
  if (!mediaPlatz(a.who, b.bytes.length)) return res.status(429).json({ error: 'Heute wurden schon sehr viele Bilder hochgeladen. Bitte morgen weitermachen.' })
  const url = saveMedia(b.bytes, b.ext)
  if (!url) return res.status(502).json({ error: 'Das Bild ist zu groß.' })
  audit.log(a.who, { tool: 'bild_mundo', doc: a.meta.id, via: req.query.t ? 'embed' : 'web', who: req.query.t ? 'both' : 'human' })
  res.json({ url, titel: b.bild.titel, nachweis: b.nachweis })
})

// Einbettung (MCP App): wer bin ich, was ist das
app.get('/api/embed/:id', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  res.json({ docId: a.meta.id, kind: docs.kindOf(a.meta), title: a.meta.title, me: { id: a.who.id, name: a.who.name, color: a.who.color }, isOwner: docs.isOwner(a.who, a.meta), policy: policyOf(a.meta), plugin: fuerBrowser(docs.kindOf(a.meta)), menu: { downloads: pages.downloadsOf(docs.kindOf(a.meta)) } })
})

// App-Schnittstelle: Speicher pro Person
app.get('/api/kv/:id', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  if (!policyOf(a.meta).mine) return res.status(403).json({ error: 'Diese App darf keinen persönlichen Speicher nutzen.' })
  res.json({ value: kv.get(a.meta.id, a.who.id, String(req.query.k || '')) })
})
app.post('/api/kv/:id', cors, textJson, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const { k, v } = body(req)
  if (!policyOf(a.meta).mine) return res.status(403).json({ error: 'Diese App darf keinen persönlichen Speicher nutzen.' })
  try { kv.set(a.meta.id, a.who.id, String(k || ''), v); res.json({ ok: true }) } catch (e) { res.status(400).json({ error: e.message }) }
})

// App-Schnittstelle: KI-Aufruf über das Gateway (nur mit ANTHROPIC_API_KEY)
const llmUse = new Map()
app.post('/api/llm', cors, textJson, async (req, res) => {
  const b = body(req)
  const a = docAccess(req, res, String(b.doc || '')); if (!a) return
  if (!policyOf(a.meta).llm) return res.status(403).json({ error: 'Diese App darf keine KI nutzen.' })
  if (!process.env.ANTHROPIC_API_KEY) return res.status(501).json({ error: 'KI ist auf diesem Server noch nicht eingerichtet.' })
  const hour = Math.floor(Date.now() / 3600e3)
  const key = `${a.who.id}:${hour}`
  const used = (llmUse.get(key) || 0) + 1
  if (used > Number(process.env.LLM_PER_HOUR || 30)) return res.status(429).json({ error: 'Zu viele KI-Aufrufe in dieser Stunde.' })
  llmUse.set(key, used)
  for (const k of llmUse.keys()) if (!k.endsWith(`:${hour}`)) llmUse.delete(k)
  audit.log(a.who, { tool: 'llm', doc: a.meta.id, via: 'app', who: req.query.t ? 'both' : 'human' })
  // Nur Text-Nachrichten mit gültiger Rolle, begrenzt in Zahl und Gesamtlänge (Audit #9)
  const text = c => typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x?.type === 'text').map(x => String(x.text || '')).join('\n') : ''
  const messages = (Array.isArray(b.messages) ? b.messages.slice(-20) : [{ role: 'user', content: b.prompt }])
    .map(m => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: text(m?.content).slice(0, 20000) }))
    .filter(m => m.content)
  if (!messages.length) return res.status(400).json({ error: 'Keine Nachricht.' })
  if (messages.reduce((n, m) => n + m.content.length, 0) > 100000) return res.status(413).json({ error: 'Zu viel Text für einen KI-Aufruf.' })
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.LLM_MODEL || 'claude-sonnet-5-5', max_tokens: Math.min(Number(b.max_tokens) || 1024, 4096), system: b.system ? String(b.system).slice(0, 8000) : undefined, messages })
    })
    const j = await r.json()
    if (!r.ok) return res.status(502).json({ error: j.error?.message || 'KI-Fehler' })
    res.json({ text: (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('') })
  } catch (e) { res.status(502).json({ error: e.message }) }
})

// App-Schnittstelle: Werkzeuge des Gateways als die Person, die die App benutzt
app.post('/api/tool', cors, textJson, async (req, res) => {
  const b = body(req)
  const a = docAccess(req, res, String(b.doc || '')); if (!a) return
  const t = buildServer(a.who, { via: req.query.t ? 'embed' : 'app' }).handlers[String(b.name)]
  if (!t || ['share', 'open', 'whoami'].includes(b.name)) return res.status(404).json({ error: `Unbekanntes Tool ${b.name}` })
  // Einbett-Schlüssel gelten für genau ein Dokument: Werkzeuge nur für dieses, nichts Kontoweites (list, search, create …)
  // Erlaubt-Liste statt nur „id passt“: ein überflüssiges id in den Argumenten öffnete sonst list, search, create … (#71)
  if (req.query.t && (!EMBED_TOOLS.includes(String(b.name)) || typeof b.args?.id !== 'string' || b.args.id !== a.meta.id || foreignRef(b.args, a.meta.id))) {
    audit.log(a.who, { tool: String(b.name).slice(0, 60), doc: a.meta.id, via: 'embed', ok: false, note: 'außerhalb der Einbettung' })
    return res.status(403).json({ error: 'In der Einbettung gehen Werkzeuge nur für dieses Dokument.' })
  }
  const blocked = toolBlocked(policyOf(a.meta), String(b.name), b.args)
  if (blocked) { audit.log(a.who, { tool: String(b.name), doc: a.meta.id, via: req.query.t ? 'embed' : 'app', ok: false, note: blocked }); return res.status(403).json({ error: blocked }) }
  const r = await t(b.args || {})
  res.json({ text: r.content?.[0]?.text ?? '', isError: !!r.isError })
})

// Agenten-Schlüssel und Zugriffe
app.post('/keys', needLogin, form, sameOrigin, (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 60) || 'Agent'
  const { key } = auth.createAgentKey(req.person, name)
  renderAgents(req, res, { newKey: { key, name } })
})
app.post('/keys/revoke', needLogin, form, sameOrigin, (req, res) => {
  auth.revokeGrant(req.person.id, String(req.body.id || 'x'))
  res.redirect(303, '/agenten')
})

// Personen einladen (Admins; Org-Admins nur in ihrer Domain)
const peopleErr = (req, res, error) => res.status(400) && renderPeople(req, res, { error })
const peopleLimit = rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false, message: { error: 'Das waren viele Änderungen auf einmal. Bitte gleich noch einmal.' } })
app.post('/people', peopleLimit, needLogin, form, sameOrigin, (req, res) => {
  const me = req.person
  if (!isPeopleAdmin(me)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur Admins und Org-Admins.'))
  const email = String(req.body.email || '').trim().toLowerCase()
  if (!me.admin && email.split('@')[1] !== domainOf(me)) return peopleErr(req, res, `Du kannst nur Personen mit einer E-Mail-Adresse @${domainOf(me)} einladen.`)
  const found = email && personByEmail(email)
  if (found && found.id !== me.id && !canManage(me, found)) return peopleErr(req, res, 'Diese Person verwaltest du nicht.')
  if (found?.blocked) return peopleErr(req, res, `${found.name} ist gesperrt. Erst entsperren, dann einen Link erzeugen.`)
  const p = found || createPerson({ name: String(req.body.name || email).trim().slice(0, 100), email })
  audit.log(me, { tool: 'login_link', via: 'web', note: p.name })
  const mitChat = req.body.chat === '1' && me.admin && chat.enabled()
  if (mitChat && !p.admin && !p.chat) { p.chat = true; save(); audit.log(me, { tool: 'chat_an', via: 'web', note: p.name }) }
  renderPeople(req, res, { newLink: { link: auth.createLoginLink(p.id) + (mitChat ? '&next=/chat' : ''), name: p.name, chat: mitChat } })
})
// Sperren/Entsperren, Org-Admin vergeben, Dokumente übertragen (#4)
app.post('/people/:id', peopleLimit, needLogin, form, sameOrigin, (req, res) => {
  const me = req.person
  const p = person(req.params.id)
  if (!p || !isPeopleAdmin(me)) return res.status(403).send(pages.message('Nicht erlaubt', 'Diese Person verwaltest du nicht.'))
  const b = req.body
  // E-Mail ändern: Admins bei allen Menschen (auch sich selbst), Org-Admins nur innerhalb ihrer Domain
  if (typeof b.email === 'string' && p?.kind === 'human' && (me.admin || canManage(me, p))) {
    const email = b.email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return peopleErr(req, res, 'Bitte eine gültige E-Mail-Adresse eingeben.')
    if (!me.admin && email.split('@')[1] !== domainOf(me)) return peopleErr(req, res, `Die Adresse muss auf @${domainOf(me)} enden.`)
    const other = personByEmail(email)
    if (other && other.id !== p.id) return peopleErr(req, res, `${other.name} hat diese Adresse schon.`)
    const old = p.email
    p.email = email
    if (p.orgAdmin && domainOf(p) !== String(old || '').split('@')[1]) p.orgAdmin = false
    audit.log(me, { tool: 'email_aendern', via: 'web', note: `${p.name}: ${old || '–'} → ${email}` })
    save()
    return res.redirect(303, '/personen')
  }
  if (!canManage(me, p)) return res.status(403).send(pages.message('Nicht erlaubt', 'Diese Person verwaltest du nicht.'))
  if (b.block === '1' || b.block === '0') {
    p.blocked = b.block === '1'
    if (p.blocked) { auth.endAllSessions(p.id); dropStale() }
    audit.log(me, { tool: p.blocked ? 'person_sperren' : 'person_entsperren', via: 'web', note: p.name })
  } else if (b.orgadmin === '1' || b.orgadmin === '0') {
    if (!me.admin) return res.status(403).send(pages.message('Nicht erlaubt', 'Org-Admins ernennen nur Admins.'))
    if (b.orgadmin === '1' && !domainOf(p)) return peopleErr(req, res, `${p.name} hat keine E-Mail-Adresse, also keine Domain.`)
    p.orgAdmin = b.orgadmin === '1'
    audit.log(me, { tool: p.orgAdmin ? 'org_admin_an' : 'org_admin_aus', via: 'web', note: `${p.name} (${domainOf(p)})` })
  } else if (b.chat === '1' || b.chat === '0') {
    if (!me.admin || !chat.enabled()) return res.status(403).send(pages.message('Nicht erlaubt', 'Den Chat schalten nur Admins frei.'))
    p.chat = b.chat === '1'
    audit.log(me, { tool: p.chat ? 'chat_an' : 'chat_aus', via: 'web', note: p.name })
  } else if (b.delete === '1') {
    if (!p.blocked) return peopleErr(req, res, 'Löschen geht nur bei gesperrten Personen. Vorher bei Bedarf Dokumente übertragen.')
    if (p.admin) return peopleErr(req, res, 'Admins können nicht gelöscht werden. Erst die Admin-Rolle entziehen.')
    const name = p.name
    const r = loeschen.deletePerson(p.id)
    audit.log(me, { tool: 'person_loeschen', via: 'web', note: `${name}: ${r.docs} eigene Dokumente, ${r.agents} Agenten gelöscht` })
  } else if (b.transfer) {
    const to = person(String(b.transfer))
    if (!p.blocked) return peopleErr(req, res, 'Übertragen geht nur bei gesperrten Personen.')
    if (!to || to.kind !== 'human' || to.blocked || !(to.id === me.id || canManage(me, to))) return peopleErr(req, res, 'An diese Person kannst du nicht übertragen.')
    let n = 0
    for (const m of Object.values(db().docs)) if (m.owner === p.id) { m.owner = to.id; m.editors = (m.editors || []).filter(e => e !== to.id); n++ }
    audit.log(me, { tool: 'dokumente_uebertragen', via: 'web', note: `${n} von ${p.name} an ${to.name}` })
  }
  save()
  res.redirect(303, '/personen')
})

// Login-Link für mich selbst (anderes Gerät): ein Klick, kurz gültig, einmalig, mit QR-Code
app.post('/login/link/selbst', needLogin, sameOrigin, (req, res) => {
  const link = auth.createLoginLink(req.person.id, auth.SELF_LINK_MINUTES * 60 * 1000)
  audit.log(req.person, { tool: 'login_link_selbst', via: 'web' })
  renderAgents(req, res, { selfLink: link })
})

// Eigenes Konto löschen (Löschkonzept): eigene Dokumente, Agenten, Zugänge und App-Daten gehen mit
app.post('/konto/loeschen', needLogin, form, sameOrigin, (req, res) => {
  const me = req.person
  if (String(req.body.confirm || '').trim().toUpperCase() !== 'LÖSCHEN') return renderAgents(req, res, { kontoError: 'Zum Bestätigen bitte LÖSCHEN eintippen.' })
  if (me.admin && humans().filter(h => h.admin && !h.blocked).length <= 1) return renderAgents(req, res, { kontoError: 'Du bist die einzige Admin-Person. Ernenne erst eine weitere, dann kannst du dein Konto löschen.' })
  const r = loeschen.deletePerson(me.id)
  audit.log({ id: me.id, kind: 'human' }, { tool: 'konto_loeschen', via: 'web', note: `${r.docs} eigene Dokumente, ${r.agents} Agenten gelöscht` })
  auth.endSession(req, res)
  res.send(pages.message('Konto gelöscht', `Dein Konto, deine ${r.docs} eigenen Dokumente und deine ${r.agents} Agenten-Zugänge sind gelöscht. In geteilten Dokumenten anderer bleibt, was du dort geschrieben hast; dein Name steht in deren Versionsliste nicht mehr.`))
})

app.get('/quelltext', (req, res) => res.redirect(pages.QUELLTEXT))
app.get('/sicherheit', (req, res) => res.send(pages.security({ me: auth.currentPerson(req) })))

// ---------- MCP ----------
const bearer = requireBearerAuth({
  verifier: auth.provider,
  resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(new URL(`${URL_}/mcp`))
})
app.post('/mcp', bearer, json, async (req, res) => {
  const actor = person(req.auth.extra.agentId)
  const server = buildServer(actor)
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  res.on('close', () => { transport.close(); server.close() })
  await server.connect(transport)
  await transport.handleRequest(req, res, req.body)
})
const noSession = (_, res) => res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Nur POST (zustandslos)' }, id: null })
app.get('/mcp', bearer, noSession)
app.delete('/mcp', bearer, noSession)

// ---------- Server + WebSocket ----------
const server = http.createServer(app)
const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 })
const hwss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 })
// Cookie-Kopf robust lesen: kaputte Kodierung (z. B. „%E0“) darf den Server nicht abstürzen lassen
const safeDecode = s => { try { return decodeURIComponent(s) } catch { return s } }
const parseCookies = h => Object.fromEntries(String(h || '').split(';').map(c => {
  const i = c.indexOf('=')
  return i < 0 ? [] : [c.slice(0, i).trim(), safeDecode(c.slice(i + 1).trim())]
}).filter(p => p.length === 2))
const reject = socket => { try { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n') } catch {} socket.destroy() }
server.on('upgrade', (req, socket, head) => {
  try { upgrade(req, socket, head) } catch (e) { console.error('upgrade', e.message); reject(socket) }
})
function upgrade (req, socket, head) {
  const m = /^\/(ws|huddle)\/([a-f0-9]+)(?:\?.*)?$/.exec(req.url || '')
  const cookies = parseCookies(req.headers.cookie)
  const meta = m && docs.getMeta(m[2])
  const token = m ? new URL(req.url, URL_).searchParams.get('t') : null
  const origin = req.headers.origin
  // Mit Einbett-Schlüssel (MCP App) von jedem Ursprung, mit Cookie nur vom eigenen
  // Buzz-Brücke (lokaler Prozess, kein Browser): Bearer nt_ im Kopf, ohne Origin
  const bearer = !token && !origin ? auth.bearerPerson({ get: h => req.headers[h.toLowerCase()] }) : null
  const who = bearer || (token ? (meta && auth.embedPerson(token, meta.id)) : (origin && origin !== new URL(URL_).origin ? null : auth.sessionPerson(cookies.wk_session)))
  if (!who || !meta || !docs.canAccess(who, meta) || docs.kindOf(meta) === FEHLT) return reject(socket)
  // Zugriff gilt nicht nur beim Verbinden (#72): Rechte, Sperre und Einbett-Schlüssel laufend neu prüfen
  const still = () => { const now = docs.getMeta(meta.id); return !!now && docs.canAccess(person(who.id), now) && (!token || !!auth.embedPerson(token, meta.id)) }
  const watch = ws => { live.set(ws, still); ws.on('close', () => live.delete(ws)) }
  if (m[1] === 'huddle') return hwss.handleUpgrade(req, socket, head, ws => { watch(ws); handleHuddle(ws, meta.id, who) })
  wss.handleUpgrade(req, socket, head, ws => { watch(ws); docs.handleConnection(ws, meta.id, who, { titel: new URL(req.url, URL_).searchParams.get('titel') === '1', still }) })
}
// Offene Live-Verbindungen (Dokument und Huddle) mit ihrer Zugriffsprüfung; trennt, wer keinen Zugriff mehr hat
const live = new Map()
const dropStale = () => { for (const [ws, ok] of live) if (!ok()) ws.close(docs.NO_ACCESS, 'Kein Zugriff mehr') }
setInterval(dropStale, Number(process.env.LIVE_CHECK_MS) || 5000).unref()
server.listen(PORT, () => console.log(`CollabHub auf ${URL_} (Port ${PORT})`))
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { docs.persistAll(); flush(); process.exit(0) })
// Letzte Rettung: bei einem unerwarteten Fehler erst alles speichern, dann neu starten lassen
process.on('uncaughtException', e => {
  console.error('Unerwarteter Fehler:', e)
  try { docs.persistAll(); flush() } catch {}
  process.exit(1)
})
