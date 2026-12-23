// CollabHub als installierte App (PWA): Manifest, Service Worker und Offline-Seite.
// Der Service Worker speichert nur die Offline-Seite, nie Inhalte: Seiten sind „no-store“ und gehören der angemeldeten
// Person, auf gemeinsam genutzten Geräten darf nach dem Abmelden nichts liegen bleiben.
import crypto from 'node:crypto'
import { APP_ICONS, appIcon } from '../shared/appicon.js'

const manifest = {
  id: '/', name: 'CollabHub', short_name: 'CollabHub', lang: 'de', dir: 'ltr',
  description: 'Texte, Tabellen, Folien und Apps, an denen Menschen und Agenten zusammen arbeiten.',
  start_url: '/', scope: '/', display: 'standalone', background_color: '#fafafa', theme_color: '#fafafa',
  icons: APP_ICONS.filter(([f]) => f.startsWith('app-')).map(([f, n, form]) => ({ src: `/static/icons/${f}`, sizes: `${n}x${n}`, type: 'image/png', purpose: form === 'voll' ? 'maskable' : 'any' }))
}

// Alles in einer Datei und ohne Skript: offline lädt nichts nach. Der leere Link ruft dieselbe Adresse noch einmal auf.
const offline = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · CollabHub</title>
<style>:root{color-scheme:light dark;--bg:#fafafa;--text:#191919;--muted:#5c6260}@media(prefers-color-scheme:dark){:root{--bg:#141414;--text:#f1f1f1;--muted:#a9afac}}
body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,sans-serif}main{max-width:26rem;padding:24px;text-align:center}
svg{width:72px;height:72px}h1{font-size:24px;margin:16px 0 8px}p{margin:0 0 24px;color:var(--muted)}a{display:inline-block;padding:12px 20px;border-radius:10px;background:#7ddcbc;color:#191919;font-weight:600;text-decoration:none}a:focus-visible{outline:3px solid var(--text);outline-offset:2px}</style></head>
<body><main>${appIcon().replace('<svg ', '<svg aria-hidden="true" ')}<h1>Du bist offline</h1><p>CollabHub braucht eine Internetverbindung. Sobald du wieder verbunden bist, geht es hier weiter.</p><a href="">Erneut versuchen</a></main></body></html>`

// Der Name des Speichers hängt am Inhalt: Ändert sich die Offline-Seite, ändert sich sw.js, und der Browser holt sie neu.
const CACHE = 'collabhub-offline-' + crypto.createHash('sha256').update(offline).digest('hex').slice(0, 10)
const sw = `const CACHE = '${CACHE}'
self.addEventListener('install', e => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then(c => c.add(new Request('/offline', { cache: 'reload', credentials: 'omit' }))))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('collabhub-offline-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
// Nur ganze Seiten, immer zuerst aus dem Netz. Alles andere (API, Live-Verbindung, Bilder, Rahmen) läuft am Service Worker vorbei.
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate' || e.request.method !== 'GET' || e.request.destination !== 'document') return
  e.respondWith(fetch(e.request).catch(async err => { const r = await caches.match('/offline', { cacheName: CACHE }); if (r) return r; throw err }))
})
`

export function pwaRoutes (app) {
  // no-cache: Browser und CDN fragen immer nach, damit eine neue Fassung sofort ankommt
  app.get('/manifest.webmanifest', (_, res) => res.set('Cache-Control', 'no-cache').type('application/manifest+json').send(JSON.stringify(manifest)))
  // Bei .js macht Cloudflare aus no-cache vier Stunden, nur no-store bleibt unverändert
  app.get('/sw.js', (_, res) => res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).type('text/javascript').send(sw))
  app.get('/offline', (_, res) => res.set({ 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" }).type('html').send(offline))
}
