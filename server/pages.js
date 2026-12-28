// Serverseitige Seiten. Alles, was von Nutzer:innen kommt, wird escaped.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { NONCE } from './csp.js'
import { PUBLIC_URL, SELF_LINK_MINUTES } from './auth.js'
import qrcode from 'qrcode-generator'
import { CHANGELOG } from './changelog.js'
import { APP_VERSION, COMMIT } from './version.js'
import { seitenTitel, dokTitel } from '../shared/titel.js'
import { paginate, order } from '../shared/page.js'
import { heroArt, kindArt, emptyArt, plugArt, whoArt } from '../shared/art.js'
import { icon, kindIcon, kindTile } from '../shared/icons.js'
import { stern, sternZeile } from '../shared/stern.js'
import { markiert } from '../shared/suche.js'
import { appIcon } from '../shared/appicon.js'
import { alle, aktive, gibt, plugin, importe, inUebersicht } from './plugins.js'
import { kannPdf, pdfBereit } from './pdf.js'
import * as chatdienst from './chat.js'

// Versionskennung der gebauten Dateien, damit Cloudflare nach einem Deploy keine alten Stände ausliefert.
// Version im Kopf: Git-Commit des Deploys (Coolify gibt SOURCE_COMMIT mit), sonst Hash der gebauten Dateien
const V = (() => { try { const h = crypto.createHash('sha1'); for (const f of ['app.css', 'editor.js', 'share.js', 'suche.js']) h.update(fs.readFileSync(new URL('../dist/' + f, import.meta.url))); return h.digest('hex').slice(0, 10) } catch { return String(Date.now()) } })()
export const VERSION = APP_VERSION
const BUILD = COMMIT || V.slice(0, 7) // Commit oder Bauhash, für Fehlerberichte

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const json = o => JSON.stringify(o).replace(/</g, '\\u003c')
const when = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin' })
const TZ = 'Europe/Berlin'
const dayNo = t => Math.floor(Date.parse(new Date(t).toLocaleDateString('sv-SE', { timeZone: TZ })) / 86400000)
// Kurze Zeitangabe für Listen: „vor 10 Min.“, „gestern“, „Freitag“, „17. Dez.“
export function ago (t, now = Date.now()) {
  if (!t) return ''
  const min = Math.floor((now - t) / 60000); const days = dayNo(now) - dayNo(t)
  if (min < 1) return 'gerade eben'
  if (min < 60) return `vor ${min} Min.`
  if (days <= 0) return `vor ${Math.floor(min / 60)} Std.`
  if (days === 1) return 'gestern'
  const d = new Date(t)
  if (days < 7) return d.toLocaleDateString('de-DE', { weekday: 'long', timeZone: TZ })
  const sameYear = d.toLocaleDateString('de-DE', { year: 'numeric', timeZone: TZ }) === new Date(now).toLocaleDateString('de-DE', { year: 'numeric', timeZone: TZ })
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), timeZone: TZ })
}
const time = t => `<time datetime="${t ? new Date(t).toISOString() : ''}" title="${t ? when(t) : ''}">${ago(t)}</time>`
const initials = n => esc(String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase())
const avatar = (p, extra = '') => `<span class="av${p.kind === 'agent' ? ' agent' : ''}" style="--c:${esc(p.color || '#64748b')}" title="${esc(p.name)}${p.kind === 'agent' ? ' (Agent)' : ''}"${extra}>${p.kind === 'agent' ? '✦' : initials(p.name)}</span>`

// QR-Code als SVG (ohne Skript), dunkle Module auf weiß, damit Kameras ihn auch im Dunkelmodus lesen
const qrSvg = text => {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make()
  return qr.createSvgTag({ cellSize: 4, margin: 3, scalable: true, alt: { text: 'QR-Code mit dem Login-Link' } })
}

export const FEEDBACK_URL = 'https://github.com/janrenz/collabhub/issues/new'
// Rechtliches liegt nicht im Code: jede Instanz pflegt ihre eigenen Links (IMPRESSUM_URL, DATENSCHUTZ_URL).
const httpUrl = v => { try { const u = new URL(String(v || '')); return /^https?:$/.test(u.protocol) ? u.href : '' } catch { return '' } }
export const LEGAL = [['Impressum', httpUrl(process.env.IMPRESSUM_URL)], ['Datenschutz', httpUrl(process.env.DATENSCHUTZ_URL)]].filter(([, u]) => u)
const legalLinks = () => LEGAL.map(([t, u]) => `<a class="small" href="${esc(u)}" rel="noopener">${t}</a>`).join('')
// AGPL-3.0, Abschnitt 13: Wer CollabHub nutzt, bekommt den Quelltext der laufenden Fassung. Eigene Fassungen setzen SOURCE_URL.
export const QUELLTEXT = httpUrl(process.env.SOURCE_URL) || `https://github.com/janrenz/collabhub${COMMIT ? `/tree/${COMMIT}` : ''}`
const footer = () => `<footer class="foot"><span class="muted small">CollabHub · Beta · Version ${VERSION} <span title="Stand (Commit)">(${BUILD})</span></span><nav class="legal" aria-label="Rechtliches">${legalLinks()}<a class="small" href="/sicherheit">Sicherheit und Löschung</a><a class="small" href="/quelltext">Quelltext (AGPL-3.0)</a></nav><a class="btn ghost small" href="${FEEDBACK_URL}" target="_blank" rel="noopener">Fehler oder Idee melden ↗</a></footer>`
// Installierbar als App (server/pwa.js). Öffentliche Links und Druckansichten bleiben ohne: strengere CSP, kein Konto.
const PWA_KOPF = `
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/static/icons/apple-180.png"><meta name="apple-mobile-web-app-title" content="CollabHub">
<meta name="theme-color" content="#fafafa" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0b151a" media="(prefers-color-scheme: dark)">
<script nonce="${NONCE}">if(top===self&&navigator.serviceWorker)navigator.serviceWorker.register('/sw.js').catch(()=>{})</script>`
export const layout = (title, body, { bodyClass = '', script = '', pwa = !bodyClass.includes('pub-body') } = {}) => `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(seitenTitel(title))}</title><link rel="stylesheet" href="/static/app.css?v=${V}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(appIcon())}">${pwa ? PWA_KOPF : ''}
</head><body class="${bodyClass}">${body}${bodyClass.includes('full') || body.includes('<aside class="sbar"') ? '' : footer()}${script}</body></html>`

// ---------- Rahmen für angemeldete Personen (Entwurf design/redesign-v1) ----------
// Ab 1200 px Leiste links, 760 bis 1199 px schmale Symbolleiste (dasselbe Markup), dazu die Titelleiste mit Suche, Hilfe
// und Konto (design/einstieg-v5). Darunter, am Handy, Kopf und Navigation unten.
// Die Daten liefert index.js (setSideData), pages.js liest nichts aus dem Speicher.
let sideData = () => null
export const setSideData = fn => { sideData = fn }
// Konto-Menü in Gruppen: [Adresse, Name, Symbol, Zusatz, nur für Admins]
const MENU = [
  [['/protokoll', 'Protokoll', 'list', 'Wer hat was gelesen oder geändert'], ['/papierkorb', 'Papierkorb', 'trash'], ['/personen', 'Personen verwalten', 'user', 'Nur für Admins sichtbar', 'admin'], ['/plugins', 'Plugins', 'app', 'Arten ein- und ausschalten', 'nuradmin']],
  [['/neu', 'Was ist neu', 'info'], ['/hilfe', 'Hilfe', 'help'], ['/hilfe/installieren', 'Als App installieren', 'download'], ['/los', 'Einstieg mit Assistent', 'sparkle'], ['/sicherheit', 'Sicherheit und Löschung', 'shield'], ['/quelltext', 'Quelltext', 'app', 'Freie Software, AGPL-3.0']]
]
const cur1 = on => on ? ' aria-current="page"' : ''
const navA = (cur, href, label, ic, cls = '', short = '') => `<a href="${href}"${cls ? ` class="${cls}"` : ''}${cur1(cur === href)}>${icon(ic)}<span class="lang">${esc(label)}</span>${short ? `<span class="kurz" aria-hidden="true">${esc(short)}</span>` : ''}</a>`
// Eingeschaltete Arten in der Reihenfolge des Dialogs „Neu anlegen“ (rang im Plugin)
const neueArten = () => aktive().filter(inUebersicht).map(p => [p.id, p.name, p.kurz])
const kindButton = ([k, label, text]) => `<button class="kwahl" name="kind" value="${k}">${kindTile(k, 'gross')}<span><b>${esc(label)}</b><span class="muted small">${esc(text)}</span></span></button>`

// Konto-Menü: ein Popover für alle Breiten (Knopf in der Leiste, „Mehr“, Bild oben am Handy)
const kontoMenu = (me, cur) => {
  const zeile = (href, label, ic, zusatz = '', attr = '') => `<a href="${esc(href)}"${attr}${cur1(cur === href)}>${icon(ic)}<span>${esc(label)}${zusatz ? `<small>${esc(zusatz)}</small>` : ''}</span><span class="konto-pfeil">${icon('chevr', 18)}</span></a>`
  const gruppen = MENU.map(g => g.filter(n => !n[4] || me.admin || (n[4] === 'admin' && me.orgAdmin)).map(([h, l, ic, z]) => zeile(h, l, ic, z)).join(''))
  return `<div id="konto" class="konto" popover aria-label="Einstellungen"><div class="konto-wer">${avatar(me)} <b>${esc(me.name)}</b></div>
    <div class="konto-g nicht-breit">${zeile('/assets?von=shared', 'Mit mir geteilt', 'users', '', ' class="nur-handy"')}${zeile('/agenten', 'Agenten', 'sparkle')}${zeile('/skills', 'Skills', 'book')}${chatdienst.allowed(me) ? zeile('/chat', 'Chat', 'chat') : ''}</div>
    <div class="konto-g">${gruppen[0]}</div>
    <div class="konto-g">${gruppen[1]}${zeile(FEEDBACK_URL, 'Fehler oder Idee melden', 'melden', '', ' target="_blank" rel="noopener"')}${LEGAL.map(([t, u]) => zeile(u, t, 'file', '', ' rel="noopener"')).join('')}</div>
    <div class="konto-ende"><form method="post" action="/logout"><button>${icon('logout')}<span>Abmelden</span></button></form>
    <p class="muted small konto-v">CollabHub Beta ${VERSION} <span title="Stand (Commit)">(${BUILD})</span></p></div></div>`
}
// Dialoge „Neu anlegen“ und „Neues Projekt“. loose: eigene Assets ohne Projekt (nur auf der Projektseite)
const importAccept = () => importe().filter(i => inUebersicht(i.art)).flatMap(i => i.endungen.map(e => '.' + e)).join(',')
const neuDialog = (d, { project = '', ordner = null, loose = [] } = {}) => {
  const targets = d?.targets || []
  return `<dialog id="neu" class="dlg" aria-labelledby="neu-t"><div class="dlg-kopf"><h2 id="neu-t">Neu anlegen</h2><button type="button" class="ibtn" data-zu aria-label="Schließen">${icon('x')}</button></div>
    <form method="post" action="/docs"><div class="kwahlen">${neueArten().map(kindButton).join('')}</div>
      <div class="ablegen"><label for="neu-projekt">Ablegen in</label><select id="neu-projekt" name="projekt"><option value="" data-n="Nur du kannst es öffnen">Ohne Projekt</option>${targets.map(p => `<option value="${esc(p.id)}"${p.id === project ? ' selected' : ''} data-n="${p.team ? 'Alle im Team können mitarbeiten' : p.n > 1 ? `${p.n} Personen können mitarbeiten` : 'Nur du kannst es öffnen'}">${esc(p.title)}${ordner && p.id === project ? ` › ${esc(ordner.title)}` : ''}</option>`).join('')}</select><span class="muted small" id="neu-wer" role="status"></span></div>${ordner ? `<input type="hidden" name="ordner" id="neu-ordner" value="${esc(ordner.id)}">` : ''}</form>
    <div class="dlg-fuss">${project && loose.length ? `<details class="vorhanden"><summary class="btn">${icon('folder', 18)} Vorhandenes auswählen</summary><form class="inline" method="post" action="/p/${esc(project)}/add">${ordner ? `<input type="hidden" name="ordner" value="${esc(ordner.id)}">` : ''}<select name="doc" aria-label="Vorhandenes Asset">${loose.map(x => `<option value="${esc(x.id)}">${esc(x.title)} (${artOf(x.kind)[1]})</option>`).join('')}</select><button class="btn">Hinzufügen</button></form><p class="muted small">Zur Auswahl stehen deine Assets, die noch in keinem Projekt liegen.</p></details>` : ''}
      <button type="button" class="btn" data-import>${icon('import', 18)} Datei importieren</button><input type="file" id="neu-datei" accept="${importAccept()}" aria-label="Datei importieren" hidden></div>
    <p class="muted small" id="neu-status" role="status"></p></dialog>
  <dialog id="neuproj" class="dlg schmal" aria-labelledby="neuproj-t"><div class="dlg-kopf"><h2 id="neuproj-t">Projekt anlegen</h2><button type="button" class="ibtn" data-zu aria-label="Schließen">${icon('x')}</button></div>
    <form method="post" action="/projekte" class="pform"><label>Name <input name="title" required maxlength="200" placeholder="z. B. Projektwoche Klima"></label><label>Beschreibung (freiwillig) <textarea name="description" rows="3" maxlength="2000" placeholder="Worum geht es?"></textarea></label><p class="muted small">Zuerst siehst nur du das Projekt. Mitglieder lädst du danach ein.</p><div class="dlg-ende"><button type="button" class="btn ghost" data-zu>Abbrechen</button><button class="btn primary">Anlegen</button></div></form></dialog>`
}
// Schnellsuche (web/suche.js): Dialog, ⌘K und /, auch in den Editoren
const SUCHE_SCRIPT = `<script type="module" src="/static/suche.js?v=${V}"></script>`
const FRAME_SCRIPT = `<script nonce="${NONCE}">(()=>{const $=i=>document.getElementById(i),neu=$('neu'),np=$('neuproj'),sel=$('neu-projekt'),wer=$('neu-wer'),datei=$('neu-datei'),st=$('neu-status')
const sag=()=>{wer.textContent=sel.selectedOptions[0]?.dataset.n||''};sel.onchange=sag;sag()
const auf=d=>{if(!d.open)d.showModal()}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-neu],[data-neuproj],[data-zu],[data-import]');if(e.target===neu||e.target===np){e.target.close();return}
if(!t)return;if(t.hasAttribute('data-zu'))t.closest('dialog').close();else if(t.hasAttribute('data-import'))datei.click();else{e.preventDefault();auf(t.hasAttribute('data-neu')?neu:np)}})
datei.onchange=async()=>{const f=datei.files[0];if(!f)return;auf(neu);st.classList.remove('error');st.textContent='Wird gelesen …';try{const r=await fetch('/import',{method:'POST',headers:{'x-filename':encodeURIComponent(f.name),'x-projekt':sel.value,'x-ordner':$('neu-ordner')?.value||''},body:f});const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);const n=j.notes&&j.notes.length;st.textContent=n?j.notes.join(' '):'Übernommen.';setTimeout(()=>location.href=j.url,n?2500:200)}catch(x){st.textContent='Import fehlgeschlagen: '+x.message;st.classList.add('error')}datei.value=''}
if(location.hash==='#neu'){if(location.pathname==='/projekte')auf(np);if(location.pathname==='/assets')auf(neu)}})()</script>${SUCHE_SCRIPT}`
// „Alle anzeigen“ klappt den Rest einer Liste auf (.fav-mehr, per CSS über [open]); geht ohne JavaScript
const favAlle = (mehr, offen = false) => `<details class="fav-alle"${offen ? ' open' : ''}><summary><span>${mehr}</span><span>Weniger anzeigen</span></summary></details>`
const LEISTE_FAVS = 8
// Favoriten und Projekte in der Seitenleiste; nach einem Klick auf den Stern schickt der Server genau diesen Teil neu
export const sideLists = (me, cur = '', d = undefined) => {
  if (d === undefined) try { d = sideData(me) } catch { d = null }
  const favs = d?.favs || []; const rest = d?.projects || []
  const eintrag = (t, p, ic, mehr = false) => `<li${mehr ? ' class="fav-mehr"' : ''}><a href="/${t}/${esc(p.id)}"${cur1(cur === `/${t}/${p.id}`)} title="${esc(p.title)}">${ic}<span>${esc(p.title)}</span></a></li>`
  const jetzt = favs.findIndex(f => cur === `/${f.t}/${f.id}`)
  return `${favs.length ? `<nav class="sbar-favs" aria-label="Favoriten"><div class="sbar-h"><h2>Favoriten</h2></div>
    <ul class="sbar-list">${favs.map((f, i) => eintrag(f.t, f, f.t === 'p' ? icon('folder') : kindIcon(f.kind), i >= LEISTE_FAVS)).join('')}</ul>${favs.length > LEISTE_FAVS ? favAlle('Alle anzeigen', jetzt >= LEISTE_FAVS) : ''}</nav>` : ''}
  <nav aria-label="Projekte"><div class="sbar-h"><a href="/projekte"${cur1(cur === '/projekte')}>${favs.length ? 'Weitere Projekte' : 'Projekte'}</a><button type="button" class="ibtn" data-neuproj aria-label="Projekt anlegen">${icon('plus', 18)}</button></div>
    ${rest.length ? `<ul class="sbar-list">${rest.map(p => eintrag('p', p, icon('folder'))).join('')}</ul>${d.more ? '<a class="sbar-more" href="/projekte">Alle anzeigen</a>' : ''}` : d && !d.leer ? '' : '<p class="muted small sbar-leer">Noch keine Projekte. Ein Projekt hält Assets und Menschen zusammen.</p>'}</nav>`
}
export const sideBar = (me, cur = '', opts = {}) => {
  if (!me) return ''
  let d = null
  try { d = sideData(me) } catch { d = null }
  const inProj = cur === '/projekte' || cur.startsWith('/p/')
  return `<aside class="sbar" aria-label="Seitenleiste">
  <a class="brand" href="/"><span class="logo">K</span><span class="lang">CollabHub</span> <span class="beta lang" title="Version ${VERSION}, Stand ${BUILD}">Beta</span></a>
  <button type="button" class="btn primary sbar-neu" data-neu aria-label="Neu">${icon('plus')}<span class="lang">Neu</span></button>
  <nav class="sbar-nav" aria-label="Hauptnavigation">${navA(cur, '/', 'Start', 'home')}${navA(cur, '/assets', 'Assets', 'file')}<a href="/projekte" class="nur-rail"${cur1(inProj)}>${icon('folder')}<span>Projekte</span></a>${navA(cur, '/assets?von=shared', 'Mit mir geteilt', 'users', '', 'Geteilt')}</nav>
  <div class="sbar-proj" data-cur="${esc(cur)}">${sideLists(me, cur, d)}</div>
  <nav class="sbar-unten" aria-label="Agenten und Skills">${navA(cur, '/agenten', 'Agenten', 'sparkle')}${navA(cur, '/skills', 'Skills', 'book')}${chatdienst.allowed(me) ? navA(cur, '/chat', 'Chat', 'chat') : ''}</nav>
</aside>
<nav class="bnav" aria-label="Hauptnavigation"><a href="/"${cur1(cur === '/')}>${icon('home', 22)}Start</a><a href="/assets"${cur1(cur.startsWith('/assets'))}>${icon('file', 22)}Assets</a><button type="button" class="bnav-neu" data-neu aria-label="Neu">${icon('plus', 24)}</button><a href="/projekte"${cur1(inProj)}>${icon('folder', 22)}Projekte</a><button type="button" popovertarget="konto">${icon('list', 22)}Mehr</button></nav>
${kontoMenu(me, cur)}${neuDialog(d, opts)}${FRAME_SCRIPT}`
}
// Titelleiste: Das Feld ist echt, die Treffer klappen darunter auf (web/suche.js). Auf der Suchseite steuert es die Liste dort.
const SUCHTEXT = 'Projekte, Assets oder ein Wort aus dem Text'
const titelleiste = (me, cur, opts) => `<header class="tleiste"><form class="tb-suche" role="search" aria-label="Suche" action="/suche"${cur === '/suche' ? '' : ' data-leiste'}><div class="tb-innen qs"><div class="qs-kopf"><span class="qs-lupe">${icon('search', 20)}</span>${cur === '/suche' ? `<input type="search" name="q" data-suche placeholder="${SUCHTEXT}" aria-label="Suchen" autocomplete="off" maxlength="200" value="${esc(opts.q || '')}"><button type="button" class="ibtn" data-leeren aria-label="Eingabe löschen">${icon('x')}</button>` : `<input type="text" inputmode="search" enterkeyhint="go" name="q" placeholder="${SUCHTEXT}" aria-label="${SUCHTEXT}" aria-keyshortcuts="Meta+K Control+K /" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200"><kbd class="tb-kbd" aria-hidden="true" data-kuerzel>/</kbd>`}</div></div></form>
  <div class="spacer"></div><a class="ibtn" href="/hilfe" aria-label="Hilfe" title="Hilfe">${icon('help', 22)}</a><button type="button" class="tb-ich" popovertarget="konto">${avatar(me, ' aria-hidden="true"')}<span class="sr-only">Einstellungen, angemeldet als ${esc(me.name)}</span>${icon('chev', 18)}</button></header>`
// Kopf: angemeldet Titelleiste, am Handy Marke, Suche und Konto; ohne Anmeldung die einfache Kopfzeile
export const top = (me, extra = '', cur = '', opts = {}) => me
  ? `${sideBar(me, cur, opts)}${titelleiste(me, cur, opts)}<header class="mtop"><a class="brand" href="/"><span class="logo">K</span> CollabHub</a><div class="spacer"></div>${extra}<a class="ibtn" href="/suche" data-suchen aria-label="Suchen">${icon('search', 22)}</a><button type="button" class="mtop-ich" popovertarget="konto">${avatar(me, ' aria-hidden="true"')}<span class="sr-only">Einstellungen</span></button></header>`
  : `<header class="top"><a class="brand" href="/"><span class="logo">K</span> <span class="hide-narrow">CollabHub</span> <span class="badge hide-narrow" title="Version ${VERSION}, Stand ${BUILD}">Beta · ${VERSION}</span></a><div class="spacer"></div>${extra}<a class="btn ghost small" href="/hilfe">Hilfe</a></header>`

export const message = (title, text, opt) => layout(title, `${top(null)}<main class="narrow"><div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p><p>${opt?.weiter ? `<a class="btn primary" href="${esc(opt.weiter)}">Whiteboard öffnen</a> ` : ''}<a class="btn" href="/">Zur Übersicht</a></p></div></main>`, opt)

export const login = ({ next, ms, error, needsSetup }) => layout('Anmelden', `${top(null)}
<main class="narrow"><div class="hero">${heroArt()}<span class="badge">Menschen + Agenten</span><h1>Gemeinsam arbeiten</h1><p class="muted">Texte, Tabellen, Folien und Apps, an denen Menschen und Agenten zusammen schreiben.</p></div>
<div class="card center">
  ${error ? `<p class="error">${esc(error)}</p>` : ''}
  ${ms ? `<p><a class="btn primary big" href="/login/microsoft?next=${encodeURIComponent(next)}">Mit Microsoft 365 anmelden</a></p>` : ''}
  <p class="muted small">${ms ? 'Oder' : 'Zum Anmelden'} mit deinem persönlichen Login-Link (bekommst du von einer Admin-Person). Einfach hier einfügen:</p>
  <form class="inline wide-form" method="post" action="/login/link"><input name="t" placeholder="Login-Link einfügen" required aria-label="Login-Link"><input type="hidden" name="next" value="${esc(next)}"><button class="btn primary">Anmelden</button></form>
  ${next && next.startsWith('/oauth/consent') ? '<p class="muted small">Danach geht es direkt weiter zur Freigabe für dein Programm.</p>' : ''}
  ${needsSetup ? '<p class="muted small">Noch niemand eingerichtet: Einrichtung über /setup mit dem Einrichtungsschlüssel.</p>' : ''}
</div></main>`)

export const confirmLink = ({ token, next = '/' }) => layout('Anmelden', `${top(null)}
<main class="narrow"><div class="hero"><span class="badge">Login-Link</span><h1>Willkommen</h1><p class="muted">Ein Klick, und du bist angemeldet. Der Link gilt nur einmal.</p></div>
<form class="plain" method="post" action="/login/link">
  <input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="next" value="${esc(next)}">
  <button class="btn primary big">Jetzt anmelden</button>
</form></main>`)

// Weiter zum Chat-Dienst; ohne Skript geht es über den Knopf
export const weiterZumChat = url => layout('Chat', `${top(null)}
<main class="narrow"><div class="card center"><h1>Chat wird geöffnet</h1><p><a class="btn primary" id="weiter" href="${esc(url)}">Weiter zum Chat</a></p></div></main>
<script nonce="${NONCE}">location.replace(document.getElementById('weiter').href)</script>`)

export const setup = ({ token }) => layout('Einrichtung', `${top(null)}
<main class="narrow"><form class="card" method="post" action="/setup">
  <h1>Einrichtung</h1><p class="muted">Die erste Person wird Admin.</p>
  <input type="hidden" name="token" value="${esc(token)}">
  <label>Name<input name="name" required autocomplete="name"></label>
  <label>E-Mail (für die spätere Microsoft-Anmeldung)<input name="email" type="email" required></label>
  <button class="btn primary">Einrichten</button>
</form></main>`)

export const consent = ({ me, reqId, client }) => layout('Zugriff erlauben', `${top(me)}
<main class="narrow"><form class="card" method="post" action="/oauth/consent">
  <h1>Zugriff erlauben?</h1>
  <p><b>${esc(client?.client_name || 'Ein Programm')}</b> möchte in deinem Namen mit den Werkzeugen arbeiten.
  Der Agent sieht und ändert, was du siehst und ändern darfst. Menschen sehen ihn in Dokumenten unter dem Namen unten, mit dem Zusatz „für ${esc(me.name)}“.</p>
  <input type="hidden" name="req" value="${esc(reqId)}">
  <label>Name des Agenten<input name="agent" value="${esc(client?.client_name || 'Agent')}" maxlength="60" required></label>
  <div class="row"><button class="btn primary" name="action" value="allow">Erlauben</button>
  <button class="btn ghost" name="action" value="deny">Ablehnen</button></div>
  <p class="muted small">Du kannst den Zugriff jederzeit unter „Agenten“ entziehen.</p>
</form></main>`)

const PAGE = 24
// Art für die Anzeige: [Zeichen, Name]
const artOf = kind => { const p = plugin(kind || 'text'); return [p.zeichen, esc(p.name)] }
// Mit PDF-Dienst (server/pdf.js) steht „PDF“ oben und ersetzt den Umweg über den Druckdialog („druck“)
export function downloadsOf (kind) {
  const p = plugin(kind)
  const pdf = kannPdf(kind)
  const liste = (p.downloads || []).filter(([f, , braucht]) => braucht === 'druck' ? pdf : !(f === 'druck' && pdf)).map(([f, label]) => [f, label])
  return pdf && !liste.some(([f]) => f.startsWith('pdf')) ? [['pdf', 'PDF'], ...liste] : liste
}
// Rücksprung nach einer Menü-Aktion: nur die Übersicht oder eine Projektseite (kein offener Redirect)
export const backPath = v => { const s = String(v || ''); return s === '/' || s === '/assets' || /^\/p\/[A-Za-z0-9_-]{1,40}(\/o\/[A-Za-z0-9_-]{1,40})?$/.test(s) ? s : '' }
// „…“-Menü an jedem Asset (Übersicht, Projektseite). Geht ohne JavaScript (details/summary, echte Links und Formulare);
// das Skript (MENU_SCRIPT) schließt andere Menüs, reagiert auf Escape und kopiert Links.
// ctx: { me, back, projects: [{id,title}] zum Hinzufügen, project: {id,title} wenn das Asset darin liegt, canRemove, auf der Projektseite sort: {up, down}, ordner: ID des offenen Ordners, ablegen: „Verschieben nach“ }
export function assetMenu (d, ctx) {
  const id = esc(d.id); const kind = d.kind || 'text'; const t = esc(d.title)
  const own = d.owner === ctx.me.id
  const back = `<input type="hidden" name="back" value="${esc(ctx.back || '/')}">`
  const dls = downloadsOf(kind)
  const sy = name => `<span class="blatt-ic">${icon(name, 18)}</span>` // Symbole nur im Blatt am Handy
  const proj = ctx.project
    ? `<a href="/p/${esc(ctx.project.id)}">${sy('folder')}Projekt „${esc(ctx.project.title)}“ öffnen</a>${ctx.canRemove ? `<form method="post" action="/d/${id}/projekt">${back}<input type="hidden" name="project" value=""><button>${sy('back')}Aus dem Projekt nehmen</button></form>` : ''}`
    : own ? `<form method="post" action="/d/${id}/projekt" class="amenu-form">${back}<label class="small muted">Zu Projekt hinzufügen <select name="project">${(ctx.projects || []).map(p => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('')}<option value="neu">In ein neues Projekt „${t}“</option></select></label><button class="btn primary small">Hinzufügen</button></form>` : ''
  // Am Handy öffnet sich das Menü als Blatt von unten, mit Titel und Schließen im Kopf
  return `<details class="amenu"><summary class="amenu-btn" aria-label="Aktionen für „${t}“" title="Aktionen"><svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16"><circle cx="3" cy="8" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="13" cy="8" r="1.5"/></svg></summary>
      <div class="amenu-list blatt">
        <div class="blatt-kopf">${kindTile(kind)}<span class="wcard-text"><b>${t}</b><span class="muted small">${artOf(kind)[1]}${d.projectTitle || ctx.project ? `, ${esc(d.projectTitle || ctx.project.title)}` : ''}</span></span><button type="button" class="ibtn" data-menuzu aria-label="Menü schließen">${icon('x', 22)}</button></div>
        ${sternZeile({ t: 'd', id: d.id, title: d.title, an: d.fav })}
        <a href="/d/${id}">${sy('file')}Öffnen</a>
        <a href="/d/${id}" target="_blank" rel="noopener">${sy('arrow')}In neuem Tab öffnen</a>
        <a href="/d/${id}?panel=share">${sy('share')}Teilen …</a>
        <button type="button" class="amenu-copy" data-href="/d/${id}" hidden>${sy('link')}<span>Link kopieren</span></button>
        ${dls.length ? '<hr>' + dls.map(([f, label]) => f === 'druck' ? `<a href="/d/${id}/druck" target="_blank" rel="noopener">${sy('download')}${esc(label)}</a>` : `<a href="/d/${id}/export.${esc(f)}" download>${sy('download')}Herunterladen: ${esc(label)}</a>`).join('') : ''}
        ${proj ? `<hr>${proj}` : ''}
        ${ctx.ablegen ? `<button type="button" data-ablegen="${id}" data-titel="${t}">${sy('folder')}Verschieben nach …</button>` : ''}
        ${ctx.sort ? ['up', 'down'].filter(x => ctx.sort[x]).map(x => `<form method="post" action="/p/${esc(ctx.project.id)}/move"><input type="hidden" name="doc" value="${id}"><input type="hidden" name="dir" value="${x}">${ctx.ordner ? `<input type="hidden" name="ordner" value="${esc(ctx.ordner)}">` : ''}<button>${sy(x === 'up' ? 'auf' : 'chev')}${x === 'up' ? 'Nach oben' : 'Nach unten'}</button></form>`).join('') : ''}
        <hr><form method="post" action="/d/${id}/copy"><button>${sy('copy')}Duplizieren</button></form>
        ${kind === 'board' ? `<form method="post" action="/d/${id}/copy"><input type="hidden" name="als" value="tafel"><button>${sy('board')}Als neues Whiteboard kopieren</button></form>` : ''}
        ${own ? `<details class="amenu-sub"><summary>${sy('pen')}Umbenennen …</summary><form method="post" action="/d/${id}/settings" class="amenu-form">${back}<label class="small muted">Neuer Titel <input name="title" value="${t}" required maxlength="200"></label><button class="btn primary small">Speichern</button></form></details>
        <details class="amenu-sub"><summary class="danger-text">${sy('trash')}In den Papierkorb …</summary><form method="post" action="/d/${id}/settings" class="amenu-form">${back}<input type="hidden" name="delete" value="1"><p class="small muted">Du kannst es 30 Tage lang aus dem Papierkorb zurückholen.</p><button class="btn small danger-text">Ja, „${t}“ in den Papierkorb</button></form></details>` : ''}
      </div></details>`
}
export const MENU_SCRIPT = `<script nonce="${NONCE}">(()=>{if(window.__amenu)return;window.__amenu=1
for(const b of document.querySelectorAll('.amenu-copy'))b.hidden=!navigator.clipboard
document.addEventListener('toggle',e=>{const d=e.target;if(!d.matches||!d.matches('details.amenu')||!d.open)return;for(const o of document.querySelectorAll('details.amenu[open]'))if(o!==d)o.open=false;for(const b of d.querySelectorAll('.amenu-copy'))b.hidden=!navigator.clipboard},true)
document.addEventListener('click',e=>{const c=e.target.closest&&e.target.closest('.amenu-copy');if(c){navigator.clipboard.writeText(location.origin+c.dataset.href).then(()=>{const w=c.lastElementChild;w.textContent='Link kopiert ✓';setTimeout(()=>{w.textContent='Link kopieren';const d=c.closest('details.amenu');if(d)d.open=false},1200)},()=>{c.lastElementChild.textContent='Kopieren nicht möglich'});return}
const z=e.target.closest&&e.target.closest('[data-menuzu]');if(z){const d=z.closest('details.amenu');d.open=false;d.querySelector('summary').focus();return}
for(const o of document.querySelectorAll('details.amenu[open]'))if(e.target===o||!o.contains(e.target))o.open=false})
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const o=document.querySelector('details.amenu[open]');if(o){o.open=false;o.querySelector('summary').focus()}})})()</script>`

const docStern = d => stern({ t: 'd', id: d.id, title: d.title, an: d.fav })
const tile = (d, ctx) => { const k = artOf(d.kind); return `<div class="tile akachel" data-kind="${esc(d.kind || 'text')}" data-own="${d.owner === ctx.me.id ? 'mine' : 'shared'}">
      <div class="tile-thumb">${thumb(d)}</div>
      <div class="akachel-text"><div class="tile-title"><a class="tile-link" href="/d/${esc(d.id)}" title="${esc(d.title)}">${esc(d.title)}</a></div>
      <div class="muted small akachel-art">${kindIcon(d.kind || 'text', 16)}<span>${k[1]}, ${time(d.updated)}</span></div></div>
      ${(d.here || []).length ? `<div class="avs">${d.here.map(u => avatar(u)).join('')}</div>` : ''}
      ${docStern(d)}${assetMenu(d, ctx)}</div>` }
// Woher der Zugriff kommt: Projekt, für alle, eigenes geteilt, mit dir geteilt, nur ich
const LIST_ACCESS = { projekt: ['users', 'Projektmitglieder'], alle: ['globe', 'Alle im Team'], geteilt: ['share', 'Geteilt'], mitdir: ['share', 'Mit mir geteilt'], ich: ['lock', 'Nur ich'] }
const thumb = d => `<img src="/d/${esc(d.id)}/thumb.svg?u=${esc(d.updated || 0)}-${esc(d.thumbAt || 0)}" alt="" loading="lazy" decoding="async">`
// Zeile der Asset-Liste (Assets, Suche); note: zweite Zeile statt der Art, z. B. der Textausschnitt eines Treffers
const listRow = (d, ctx, note = '') => { const k = artOf(d.kind); const a = LIST_ACCESS[d.access] || LIST_ACCESS.ich
  return `<li class="arow" data-kind="${esc(d.kind || 'text')}">${kindTile(d.kind || 'text')}
      <div class="arow-name"><a class="arow-link" href="/d/${esc(d.id)}">${ctx.q ? mark(d.title, ctx.q) : esc(d.title)}</a><span class="muted small">${k[1]}<span class="nur-handy">, ${time(d.updated)}</span>${note ? ` · ${note}` : ''}</span></div>
      <div class="arow-proj${d.projectTitle ? '' : ' muted'}">${esc(d.projectTitle || 'Ohne Projekt')}</div>
      <div class="arow-acc acc-${esc(d.access)} muted">${icon(a[0], 18)} ${a[1]}</div>
      <div class="arow-when muted">${time(d.updated)}</div>
      ${docStern(d)}${assetMenu(d, ctx)}</li>` }
const listHtml = rows => `<div class="alist-kopf muted small" aria-hidden="true"><span>Name</span><span>Projekt</span><span>Zugriff</span><span>Geändert</span></div><ul class="alist">${rows}</ul>`
// Suchtreffer (#1): Titel, Art, Ausschnitt mit markiertem Suchwort
const mark = markiert
export function searchHits (hits, q) {
  if (!hits.length) return `<p class="muted small">Nichts gefunden für „${esc(q)}“.</p>`
  return hits.map(h => { const k = artOf(h.art); return `<a class="hit" href="/d/${esc(h.id)}"><span class="tile-art" title="${k[1]}">${kindArt(h.art || 'text', 24)}</span><span class="hit-main"><span class="hit-title">${mark(h.titel, q)}</span>${h.ausschnitt ? `<span class="muted small hit-snip">${mark(h.ausschnitt, q)}</span>` : ''}</span><span class="muted small hit-when">${h.meta ? when(h.meta.updated) : ''}</span></a>` }).join('')
}

// Seitenleiste unter den Kacheln: echte Links (gehen auch ohne JavaScript), das Skript lädt sie nach.
const homeHref = (seite, own, kind, sort, projekt = '', fav = false) => { const q = new URLSearchParams(); if (seite > 1) q.set('seite', seite); if (own) q.set('von', own); if (kind) q.set('art', kind); if (projekt) q.set('projekt', projekt); if (fav) q.set('fav', '1'); if (sort) q.set('sortierung', sort); const s = q.toString(); return s ? `/assets?${s}` : '/assets' }
// Sortierung der Übersicht (#7): '' = zuletzt geändert
export const SORTS = { '': 'Zuletzt geändert', erstellt: 'Zuletzt erstellt', titel: 'Titel A–Z', art: 'Art' }
const kindLabel = d => artOf(d.kind)[1]
const byTitle = (a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'de', { numeric: true, sensitivity: 'base' })
const SORT_FN = {
  '': order,
  erstellt: (a, b) => ((b.created || 0) - (a.created || 0)) || order(a, b),
  titel: (a, b) => byTitle(a, b) || order(a, b),
  art: (a, b) => kindLabel(a).localeCompare(kindLabel(b), 'de') || order(a, b)
}
export function pager ({ page, pages, own = '', kind = '', sort = '', projekt = '', fav = false }) {
  if (pages <= 1) return ''
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b)
  const parts = []
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) parts.push('<span class="gap" aria-hidden="true">…</span>')
    parts.push(n === page ? `<a class="pg on" href="${esc(homeHref(n, own, kind, sort, projekt, fav))}" data-p="${n}" aria-current="page">${n}</a>` : `<a class="pg" href="${esc(homeHref(n, own, kind, sort, projekt, fav))}" data-p="${n}" aria-label="Seite ${n}">${n}</a>`)
  })
  const step = (n, label, cls) => n >= 1 && n <= pages ? `<a class="pg ${cls}" href="${esc(homeHref(n, own, kind, sort, projekt, fav))}" data-p="${n}">${label}</a>` : `<span class="pg ${cls} off" aria-disabled="true">${label}</span>`
  return `${step(page - 1, '‹ Zurück', 'prev')}${parts.join('')}${step(page + 1, 'Weiter ›', 'next')}`
}

// Eine Seite Kacheln, gefiltert nach own (mine|shared) und kind. Für die Übersicht und GET /api/docs.
// page: Seitennummer ab 1 (Übersicht); cursor: Keyset-Blättern wie bisher (für Skripte).
export function tilePage ({ me, docs, own = '', kind = '', sort = '', page, cursor, limit = PAGE, projects = [], projekt = '', fav = false, ansicht = 'kacheln' }) {
  const draw = ansicht === 'liste' ? listRow : tile
  const ctx = { me, back: '/assets', projects }
  if (own !== 'mine' && own !== 'shared') own = ''
  if (!gibt(kind)) kind = ''
  if (!SORT_FN[sort]) sort = ''
  const list = docs.filter(d => (!fav || d.fav) && (!own || (own === 'mine') === (d.owner === me.id)) && (!kind || (d.kind || 'text') === kind) && (!projekt || (projekt === 'ohne' ? !d.projectId : d.projectId === projekt)))
  if (cursor) {
    const pg = paginate(list, { limit, cursor })
    return { html: pg.items.map(d => draw(d, ctx)).join(''), next: pg.next, total: pg.total }
  }
  const pages = Math.max(1, Math.ceil(list.length / limit))
  const p = Math.max(1, Math.min(pages, parseInt(page, 10) || 1))
  const items = [...list].sort(SORT_FN[sort]).slice((p - 1) * limit, p * limit)
  return { html: items.map(d => draw(d, ctx)).join(''), page: p, pages, total: list.length, sort, pager: pager({ page: p, pages, own, kind, sort, projekt, fav }) }
}


// ---------- Projekte ----------
// Karte eines Projekts in der Übersicht: Titel, Beschreibung, Zahl der Assets, Mitglieder, Stern
const projectTile = p => `<li class="tile ptile"><div class="ptile-kopf"><span class="ktile gross">${icon('folder', 22)}</span><h3 class="tile-title"><a class="tile-link" href="/p/${esc(p.id)}">${esc(p.title)}</a></h3>
        ${stern({ t: 'p', id: p.id, title: p.title, an: p.fav })}</div>
      ${p.description ? `<p class="muted ptile-desc">${esc(p.description.slice(0, 300))}</p>` : ''}
      <div class="ptile-fuss"><span class="muted small">${p.count} ${p.count === 1 ? 'Asset' : 'Assets'}, geändert ${time(p.changed || p.updated)}${p.team ? ', für alle im Team' : ''}</span><span class="avs" role="group" aria-label="Mitglieder">${(p.people || []).slice(0, 4).map(x => avatar(x)).join('')}${(p.people || []).length > 4 ? `<span class="muted small">+${p.people.length - 4}</span>` : ''}</span></div></li>`
export function projectsPage ({ me, projects = [] }) {
  const favs = projects.filter(p => p.fav); const rest = projects.filter(p => !p.fav)
  const teil = (id, titel, list) => list.length ? `<section aria-labelledby="${id}"><h2 id="${id}"${titel ? '' : ' class="sr-only"'}>${titel || 'Alle Projekte'}</h2><ul class="ptiles">${list.map(projectTile).join('')}</ul></section>` : ''
  return layout('Projekte', `${top(me, '', '/projekte')}
<main class="projekte" data-favseite>
  <div class="section-head"><div><h1>Projekte</h1><p class="muted">Ein Projekt hält Assets und Menschen zusammen.</p></div>
    <button type="button" class="btn" data-neuproj aria-label="Projekt anlegen">${icon('plus', 18)} <span><span class="nur-breit-text">Projekt </span><span class="anlegen">anlegen</span></span></button></div>
  ${projects.length ? `${teil('pp-h', 'Favoriten', favs)}${teil('pr-h', favs.length ? 'Weitere' : '', rest)}` : `<div class="empty">${emptyArt()}<p class="muted">Noch kein Projekt. Lege eines an und sammle darin, was zusammengehört.</p></div>`}
</main>`)
}

// Projektseite mit Reitern: Assets, Skills, Mitglieder, Einstellungen (nur für die besitzende Person)
export function projectPage ({ me, project: pr, reiter = 'assets', ordner = null, verschoben = null, fav = false, owner, members = [], items = [], loose = [], candidates = [], waiting = [], isOwner = false, channelDocs = 0, error = '', skills = [], skillChoices = [] }) {
  const url = `/p/${esc(pr.id)}`
  const people = [owner, ...members].filter(Boolean)
  const alle = pr.folders || []
  const hier = items.filter(d => (d.folder || '') === (ordner?.id || ''))
  const pfad = `${url}${ordner ? `/o/${esc(ordner.id)}` : ''}`
  const anzahl = n => `${n} ${n === 1 ? 'Asset' : 'Assets'}`
  const row = (d, i) => { const k = artOf(d.kind); return `<li class="pitem" data-id="${esc(d.id)}">
      <span class="pgriff" aria-hidden="true" title="Ziehen zum Sortieren">${icon('drag', 18)}</span>
      <a class="pitem-main" href="/d/${esc(d.id)}"><span class="pitem-thumb">${thumb(d)}</span>${kindTile(d.kind || 'text', 'nur-handy')}
        <span class="pitem-text"><span class="tile-title">${esc(d.title)}</span><span class="muted small">${k[1]} · ${esc(d.ownerName)} · ${time(d.updated)}</span></span></a>
      <span class="avs">${(d.here || []).map(u => avatar(u)).join('')}</span>
      ${assetMenu(d, { me, back: `/p/${pr.id}${ordner ? `/o/${ordner.id}` : ''}`, project: { id: pr.id, title: pr.title }, canRemove: d.canRemove, sort: { up: i > 0, down: i < hier.length - 1 }, ordner: ordner?.id, ablegen: true })}</li>` }
  // Ordner: Zeile auf der Projektseite; dasselbe Menü steht im geöffneten Ordner neben dem Pfad
  const ordnerMenu = (f, n, i) => `<details class="amenu"><summary class="amenu-btn" aria-label="Aktionen für den Ordner „${esc(f.title)}“" title="Aktionen">${icon('more')}</summary><div class="amenu-list">
        ${ordner ? (items.length > hier.length ? '<button type="button" data-auswahl>Assets auswählen …</button>' : '') : `<a href="${url}/o/${esc(f.id)}">Öffnen</a>`}
        <details class="amenu-sub"><summary>Umbenennen …</summary><form method="post" action="${url}/o/${esc(f.id)}" class="amenu-form">${ordner ? '' : '<input type="hidden" name="back" value="projekt">'}<label class="small muted">Neuer Name <input name="title" value="${esc(f.title)}" required maxlength="80"></label><button class="btn primary small">Speichern</button></form></details>
        ${ordner ? '' : [i > 0 && ['up', 'Nach oben'], i < alle.length - 1 && ['down', 'Nach unten']].filter(Boolean).map(([dir, label]) => `<form method="post" action="${url}/o/${esc(f.id)}"><input type="hidden" name="dir" value="${dir}"><button>${label}</button></form>`).join('')}
        <hr>${n ? `<button type="button" class="danger-text" data-ordnerweg="${esc(f.id)}" data-titel="${esc(f.title)}" data-n="${n}">Ordner löschen …</button>` : `<form method="post" action="${url}/o/${esc(f.id)}"><input type="hidden" name="delete" value="1"><button class="danger-text">Ordner löschen</button></form>`}</div></details>`
  const ordnerRow = (f, i) => { const drin = items.filter(d => d.folder === f.id); return `<li class="pitem pordner" id="ordner-${esc(f.id)}" data-id="${esc(f.id)}" data-ziel="${esc(f.id)}">
      <span class="pgriff" aria-hidden="true" title="Ziehen zum Sortieren">${icon('drag', 18)}</span>
      <a class="pitem-main" href="${url}/o/${esc(f.id)}"><span class="pitem-thumb">${icon('folder', 22)}</span><span class="ktile nur-handy">${icon('folder', 20)}</span>
        <span class="pitem-text"><span class="tile-title">${esc(f.title)}</span><span class="muted small pordner-info">${anzahl(drin.length)}${drin.length ? `, geändert ${time(Math.max(...drin.map(d => d.updated || 0)))}` : ''}</span><span class="small pordner-ziel" aria-hidden="true">Loslassen, um hierher zu verschieben</span></span><span class="pordner-pfeil">${icon('chevr', 18)}</span></a>
      ${ordnerMenu(f, drin.length, i)}</li>` }
  const dazu = `<button type="button" class="btn" data-neu>${icon('plus', 18)} Asset hinzufügen</button>`
  const ordnerKnopf = `<button type="button" class="btn ghost" data-ordnerneu aria-expanded="false" aria-controls="ordner-neu">${icon('folderplus', 18)} Ordner anlegen</button>`
  // Dialoge: verschieben (auch per Tastatur und am Handy), Assets auswählen, Ordner mit Inhalt löschen
  const ordnerDialoge = () => `<dialog id="pverschieben" class="dlg schmal blatt" aria-labelledby="pverschieben-t"><div class="dlg-kopf"><h2 id="pverschieben-t">Verschieben</h2><button type="button" class="ibtn" data-zu aria-label="Schließen">${icon('x')}</button></div>
    <form method="post" action="${url}/ablegen"><input type="hidden" name="doc"><input type="hidden" name="von" value="${esc(ordner?.id || '')}"><ul class="pziele">${[null, ...alle].map(f => { const da = (f?.id || '') === (ordner?.id || ''); return `<li><button name="ordner" value="${esc(f?.id || '')}"${da ? ' disabled' : ''}>${icon(f ? 'folder' : 'file', 20)}<span>${esc(f ? f.title : `${pr.title}, oberste Ebene`)}${da ? '<small>Liegt gerade hier</small>' : ''}</span>${da ? icon('check', 20) : ''}</button></li>` }).join('')}</ul></form>
    <details class="pneuziel"><summary>${icon('folderplus', 20)}<span>Neuer Ordner</span></summary><form method="post" action="${url}/ablegen" class="inline"><input type="hidden" name="doc"><input type="hidden" name="von" value="${esc(ordner?.id || '')}"><input type="hidden" name="ordner" value="neu"><input name="title" aria-label="Name des neuen Ordners" placeholder="Name" required maxlength="80"><button class="btn primary">Anlegen und verschieben</button></form></details></dialog>
  <dialog id="pordnerweg" class="dlg schmal" aria-labelledby="pordnerweg-t" aria-describedby="pordnerweg-d"><h2 id="pordnerweg-t">Ordner löschen?</h2><p id="pordnerweg-d"></p><form method="post" data-o="${url}/o/"><input type="hidden" name="delete" value="1"><div class="dlg-ende"><button type="button" class="btn" data-zu autofocus>Abbrechen</button><button class="btn danger">${icon('trash', 18)} Ordner löschen</button></div></form></dialog>
  ${ordner ? `<dialog id="pauswahl" class="dlg schmal blatt" aria-labelledby="pauswahl-t"><div class="dlg-kopf"><h2 id="pauswahl-t">Assets auswählen</h2><button type="button" class="ibtn" data-zu aria-label="Schließen">${icon('x')}</button></div>
    <form method="post" action="${url}/ablegen"><input type="hidden" name="ordner" value="${esc(ordner.id)}"><input type="hidden" name="von" value="${esc(ordner.id)}"><fieldset class="pwahl"><legend class="muted small">Sie ziehen in den Ordner „${esc(ordner.title)}“ um.</legend>${items.filter(d => d.folder !== ordner.id).map(d => { const f = alle.find(x => x.id === d.folder); return `<label><input type="checkbox" name="doc" value="${esc(d.id)}">${kindTile(d.kind || 'text')}<span>${esc(d.title)}<small>${artOf(d.kind)[1]}${f ? `, aus „${esc(f.title)}“` : ''}</small></span></label>` }).join('')}</fieldset><div class="dlg-ende"><button type="button" class="btn ghost" data-zu>Abbrechen</button><button class="btn primary">Verschieben</button></div></form></dialog>` : ''}`
  const tabs = [['assets', '', 'Assets', items.length], ['skills', '/skills', 'Skills', skills.length], ['mitglieder', '/mitglieder', 'Mitglieder', people.length, waiting.length], ...(isOwner ? [['einstellungen', '/einstellungen', 'Einstellungen']] : [])]
  const settings = `${url}/settings`
  const body = {
    assets: () => {
      const liste = hier.length ? `<ol class="pitems" id="pitems" aria-label="Assets" data-move="${url}/move">${hier.map(row).join('')}</ol>` : ''
      const melden = verschoben ? `<p class="small pmeldung" role="status">${icon('check', 18)} <span>„${esc(verschoben.title)}“ liegt jetzt ${verschoben.ordner ? `in <a href="${url}/o/${esc(verschoben.ordner.id)}">${esc(verschoben.ordner.title)}</a>` : `direkt im <a href="${url}">Projekt</a>`}.</span></p>` : ''
      if (ordner) {
        return `<div class="ppfad"><nav aria-label="Pfad"><a href="${url}" data-ziel="">${esc(pr.title)}</a>${icon('chevr', 16)}</nav><h1>${icon('folder', 24)}${esc(ordner.title)}</h1>${ordnerMenu(ordner, hier.length, 0)}</div>${melden}${hier.length
          ? `${liste}<p class="padd">${dazu} <span class="muted small">Landet direkt in diesem Ordner</span></p>`
          : `<div class="card pleer"><span class="ktile gross">${icon('folder', 22)}</span><h2>Dieser Ordner ist leer</h2><p class="muted">Lege hier etwas Neues an${items.length ? ' oder verschiebe Assets aus dem Projekt' : ''}.</p><p class="row"><button type="button" class="btn" data-neu>${icon('plus', 18)} Neu anlegen</button>${items.length ? `<button type="button" class="btn ghost" data-auswahl>${icon('file', 18)} Assets auswählen</button>` : ''}</p></div>`}${ordnerDialoge()}${PROJEKT_SCRIPT}`
      }
      const neu = `<form class="pneu" id="ordner-neu" method="post" action="${url}/ordner" hidden><span class="pitem-thumb">${icon('folder', 22)}</span><input name="title" aria-label="Name des Ordners" placeholder="Name des Ordners" required maxlength="80" autocomplete="off"><button class="btn primary">Anlegen</button><button type="button" class="btn ghost" data-ordnerab>Abbrechen</button></form>`
      const oben = `${alle.length ? `<ol class="pitems" id="pordner" aria-label="Ordner">${alle.map(ordnerRow).join('')}</ol>` : ''}${neu}`
      return `${melden}<div>${oben}${items.length || alle.length ? liste : ''}</div>${items.length || alle.length
        ? `<p class="padd">${dazu}${ordnerKnopf}</p>`
        : `<div class="card leer"><h2>Dieses Projekt ist noch leer</h2><p class="muted">Lege ein Asset an oder hole ein vorhandenes dazu. Alle Mitglieder können dann daran arbeiten.</p><p class="padd">${dazu}${ordnerKnopf}</p></div>`}${ordnerDialoge()}${PROJEKT_SCRIPT}`
    },
    skills: () => {
      const verknuepfen = !isOwner ? '' : skillChoices.length
        ? `<details class="dropdown skill-dazu"><summary class="btn">${icon('plus', 18)} Skill verknüpfen</summary><form class="dropdown-menu" method="post" action="${url}/skills"><label class="stack small">Skill <select name="skill">${skillChoices.map(k => `<option value="${esc(k.id)}">${esc(k.title)}</option>`).join('')}</select></label><button class="btn primary">Verknüpfen</button><p class="muted small">Zur Auswahl stehen deine eigenen Skills und die für alle im Team.</p></form></details>`
        : `<a class="btn" href="/skills">${icon('book', 18)} Zu den Skills</a>`
      if (!skills.length) return `<div class="leer-mitte">${icon('book', 32)}<h2>Noch keine Skills in diesem Projekt</h2><p class="muted">${isOwner ? skillChoices.length ? 'Verknüpfe eine Anleitung, damit die Agenten aller Mitglieder gleich arbeiten.' : 'Lege zuerst unter „Skills“ eine Anleitung an. Danach kannst du sie hier verknüpfen.' : `Skills verknüpft ${esc(owner?.name || 'die besitzende Person')}, der das Projekt gehört.`}</p>${verknuepfen}</div>`
      const zeile = k => { const name = esc(k.name || k.title); const ok = k.status === 'geprueft'; return `<li class="pskill">${kindTile('einheit', 'gross')}
        <div class="pskill-text"><b>${k.access === 'voll' ? `<a href="/d/${esc(k.id)}">${name}</a>` : name}</b>${k.description ? `<span class="muted small">${esc(k.description)}</span>` : ''}<span class="muted small">Von ${esc(k.owner)}</span></div>
        <div class="pskill-stand"><span class="marke ${ok ? 'gut' : 'offen'}">${icon(ok ? 'check' : 'info', 16)} ${ok ? 'Geprüft' : 'Ungeprüft'}</span><span class="muted small">${ok ? 'Für alle Mitglieder nutzbar' : 'Für Mitglieder noch nicht nutzbar'}</span></div>
        ${isOwner ? `<form method="post" action="${url}/skills"><input type="hidden" name="skill" value="${esc(k.id)}"><input type="hidden" name="aktion" value="loesen"><button class="btn ghost" aria-label="Skill „${name}“ vom Projekt lösen">Lösen</button></form>` : ''}</li>` }
      return `<div class="pskill-kopf"><p class="muted">Skills sind Anleitungen für Agenten. Mitglieder können sie lesen, aber nicht ändern.</p>${verknuepfen}</div><ul class="pskills">${skills.map(zeile).join('')}</ul>`
    },
    mitglieder: () => `${isOwner && candidates.length ? `<form class="inline" method="post" action="${settings}"><select name="add" aria-label="Person hinzufügen">${candidates.map(p => `<option value="${esc(p.id)}">${esc(p.name)}${p.domain ? ` (${esc(p.domain)})` : ''}</option>`).join('')}</select><button class="btn">${icon('plus', 18)} Hinzufügen</button></form>` : ''}
    <p class="muted small">Mitglieder können alle Assets dieses Projekts öffnen und bearbeiten, auch mit ihren Agenten.${isOwner ? '' : ` Verwaltet von ${esc(owner?.name || '')}.`}</p>
    ${isOwner && waiting.length ? `<section class="pwartet" aria-labelledby="pwartet-h"><h2 id="pwartet-h">Warten auf deine Bestätigung</h2><p class="muted small">Über Buzz gemeldet, noch ohne Zugriff auf das Projekt. Bestätige nur, wen du kennst.</p>
    <ul class="plist">${waiting.map(w => `<li>${avatar(w)} <span class="plist-wer"><b>${esc(w.name)}</b><span class="muted small">${w.by ? `Gemeldet von ${esc(w.by)}` : 'Über Buzz gemeldet'}</span></span><form method="post" action="${settings}"><input type="hidden" name="bestaetigen" value="${esc(w.id)}"><button class="btn" aria-label="${esc(w.name)} bestätigen">Bestätigen</button></form><form method="post" action="${settings}"><input type="hidden" name="ablehnen" value="${esc(w.id)}"><button class="btn ghost" aria-label="${esc(w.name)} ablehnen">Ablehnen</button></form></li>`).join('')}</ul></section>` : ''}
    <ul class="plist">${people.map(p => `<li>${avatar(p)} <span class="plist-wer"><b>${esc(p.name)}</b><span class="muted small">${p.id === pr.owner ? 'Besitzt das Projekt' : 'Mitglied'}</span></span>${p.id !== pr.owner && isOwner ? `<form method="post" action="${settings}"><input type="hidden" name="remove" value="${esc(p.id)}"><button class="btn ghost" aria-label="${esc(p.name)} entfernen">Entfernen</button></form>` : ''}</li>`).join('')}</ul>
    ${isOwner || pr.team ? `<div class="schalter"><div><b id="team-l">Für alle im Team öffnen</b><p class="muted small">${pr.team ? 'An. Alle im Team können hinein und mitarbeiten.' : 'Aus. Nur die Mitglieder oben kommen hinein.'}</p></div>${isOwner ? `<form method="post" action="${settings}"><input type="hidden" name="team" value="${pr.team ? '0' : '1'}"><button class="switch" role="switch" aria-checked="${pr.team ? 'true' : 'false'}" aria-labelledby="team-l"></button></form>` : ''}</div>` : ''}`,
    einstellungen: () => `<div class="eins"><div><h2>Name und Beschreibung</h2><p class="muted small">Sehen alle Mitglieder auf der Projektseite.</p></div>
      <form method="post" action="${settings}" class="pform"><label>Titel <input name="title" value="${esc(pr.title)}" required maxlength="200"></label><label>Beschreibung <textarea name="description" rows="3" maxlength="2000">${esc(pr.description || '')}</textarea></label><button class="btn">Speichern</button></form></div>
    <div class="eins"><div><h2>Buzz-Kanal</h2><p class="muted small">Assets aus dem Kanal landen in diesem Projekt. Wer im Kanal ist, wird Mitglied. Ein Kanal gehört zu genau einem Projekt.</p></div>
      <div>${pr.buzz ? `<div class="card kanal">${icon('chat')}<div><b>Verbunden</b><p class="muted small">Kanal <code>${esc(pr.buzz.channel)}</code> auf <code>${esc(pr.buzz.relay)}</code></p></div><form method="post" action="${settings}"><input type="hidden" name="unlink" value="1"><button class="btn ghost">Trennen</button></form></div>`
    : `<form method="post" action="${settings}" class="pform"><label>Relay <input name="relay" placeholder="wss://…" pattern="wss://.+" title="Die Adresse muss mit wss:// beginnen." required></label><label>Kanal-ID <input name="channel" placeholder="z. B. 9bffc859-b4a7-…" required></label><button class="btn">Verbinden</button></form>`}
      ${channelDocs ? `<div class="small padopt">${channelDocs} ${channelDocs === 1 ? 'eigenes Asset' : 'eigene Assets'} aus dem Kanal liegen noch außerhalb. <form class="inline" method="post" action="${settings}"><input type="hidden" name="adopt" value="1"><button class="btn small">Ins Projekt holen</button></form></div>` : ''}</div></div>
    <div class="eins"><div><h2>Projekt löschen</h2><p class="muted small">Die Assets bleiben erhalten und gehören weiter ihren Besitzer:innen; nur die geerbten Rechte der Mitglieder entfallen.</p></div>
      <details class="email-edit"><summary class="btn danger">${icon('trash', 18)} In den Papierkorb</summary><form method="post" action="${settings}" class="row"><input type="hidden" name="delete" value="1"><button class="btn small danger-text">Ja, Projekt „${esc(pr.title)}“ in den Papierkorb</button></form></details></div>`
  }
  const now = body[reiter] ? reiter : 'assets'
  return layout(ordner ? `${ordner.title} · ${pr.title}` : now === 'assets' ? `${pr.title} · Projekt` : `${tabs.find(t => t[0] === now)[2]} · ${pr.title}`, `${top(me, '', '/p/' + pr.id, { project: pr.id, ordner, loose })}
<main class="projekt${ordner ? ' in-ordner' : ''}">
  <p class="small nur-handy">${ordner ? `<a href="${url}">← ${esc(pr.title)}</a>` : '<a href="/projekte">← Projekte</a>'}</p>
  <div class="phead">
    <div class="phead-text">${ordner ? `<p class="ptitel">${esc(pr.title)}</p>` : `<h1>${esc(pr.title)}</h1>`}${pr.description ? `<p class="muted pdesc">${esc(pr.description)}</p>` : ''}</div>
    <div class="phead-side"><div class="avs" role="group" aria-label="Mitglieder">${people.slice(0, 6).map(p => avatar(p)).join('')}${people.length > 6 ? `<span class="muted small">+${people.length - 6}</span>` : ''}${pr.team ? '<span class="badge">für alle</span>' : ''}</div>
      ${stern({ t: 'p', id: pr.id, title: pr.title, an: fav })}
      ${isOwner ? `<a class="btn" href="${url}/mitglieder">${icon('users', 18)} Einladen</a>` : ''}
      <details class="amenu"><summary class="amenu-btn" aria-label="Aktionen für das Projekt" title="Aktionen">${icon('more')}</summary><div class="amenu-list">
        ${pdfBereit() ? `<form method="post" action="${url}/export"><button name="format" value="pdf" title="Alle Assets hintereinander, mit Deckblatt und Inhaltsverzeichnis">Herunterladen: Ein PDF</button><button name="format" value="pdfzip" title="Jedes Asset als eigenes PDF">Herunterladen: ZIP mit PDFs</button></form>` : ''}
        <a href="${url}/export.zip" download title="Alle Assets als bearbeitbare Dateien (Markdown, Excel, PowerPoint …) und eine Übersicht">Herunterladen: ZIP zum Bearbeiten</a>
        <details class="amenu-sub"><summary>Als Vorlage kopieren</summary><form method="post" action="${url}/copy" class="amenu-form"><label class="small muted">Name der Kopie <input name="title" required maxlength="200" value="${esc(pr.title)} (Kopie)"></label><p class="muted small">Kopiert alle Assets, die du siehst, in ein neues Projekt, das dir gehört. Mitglieder, Kommentare, Freigaben und App-Daten kommen nicht mit.</p><button class="btn primary small">Kopie anlegen</button></form></details>
        ${isOwner ? `<hr><a href="${url}/einstellungen">Einstellungen</a>` : ''}</div></details>
    </div>
  </div>
  <nav class="reiter" aria-label="Bereiche des Projekts">${tabs.map(([id, path, label, n, wartet]) => `<a href="${url}${path}"${cur1(id === now)}>${label}${n === undefined ? '' : ` <span class="n">${n}</span>`}${wartet ? ` <span class="wartet-n">+${wartet}<span class="sr-only"> ${wartet === 1 ? 'wartet' : 'warten'} auf Bestätigung</span></span>` : ''}</a>`).join('')}</nav>
  ${error ? `<p class="error small" role="alert">${esc(error)}</p>` : ''}
  <section class="reiter-inhalt" aria-label="${tabs.find(t => t[0] === now)?.[2] || 'Einstellungen'}">${body[now]()}</section>
</main>${MENU_SCRIPT}`)
}
// Ziehen (Maus, Stift, Finger): sortieren, und Assets auf einen Ordner oder den Projektnamen im Pfad legen ([data-ziel]).
// Für die Tastatur stehen „Verschieben nach“ und „Nach oben/unten“ im „…“-Menü.
// Lauscht am Dokument: das Umhängen der Zeile im DOM würde setPointerCapture lösen
const PROJEKT_SCRIPT = `<script nonce="${NONCE}">(()=>{const $=i=>document.getElementById(i),dl=$('pverschieben')
const leg=(doc,ordner)=>{const f=dl.querySelector('form').cloneNode(true);f.querySelector('ul').remove();f.elements.doc.value=doc;const o=document.createElement('input');o.type='hidden';o.name='ordner';o.value=ordner;f.append(o);f.hidden=true;document.body.append(f);f.submit()}
for(const l of document.querySelectorAll('ol.pitems')){const ordner=l.id==='pordner',ziele=()=>ordner?[]:[...document.querySelectorAll('[data-ziel]')]
if(l.children.length<2&&!ziele().length)continue;l.classList.add('zieh')
l.addEventListener('pointerdown',e=>{const g=e.target.closest('.pgriff');if(!g||e.button)return;e.preventDefault();const li=g.closest('.pitem'),alt=li.nextElementSibling;let ziel=null,geist=null
li.classList.add('zieht')
const mv=m=>{if(!geist){geist=document.createElement('div');geist.className='pgeist';geist.textContent=li.querySelector('.tile-title').textContent;document.body.append(geist)}
geist.style.transform='translate('+(m.clientX+14)+'px,'+(m.clientY-18)+'px)'
const z=ziele().find(o=>{const r=o.getBoundingClientRect();return m.clientX>r.left-8&&m.clientX<r.right+8&&m.clientY>r.top&&m.clientY<r.bottom})||null
if(z!==ziel){ziel?.classList.remove('ziel');z?.classList.add('ziel');ziel=z}if(ziel){l.insertBefore(li,alt);return}
for(const o of l.children){if(o===li)continue;const r=o.getBoundingClientRect();if(m.clientY>r.top&&m.clientY<r.bottom){l.insertBefore(li,m.clientY<r.top+r.height/2?o:o.nextElementSibling);break}}}
const weg=()=>{document.removeEventListener('pointermove',mv);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',ab);document.removeEventListener('keydown',esc,true);li.classList.remove('zieht');geist?.remove();ziel?.classList.remove('ziel')}
const ab=()=>{weg();l.insertBefore(li,alt)},esc=k=>{if(k.key==='Escape'){k.preventDefault();k.stopPropagation();ab()}}
const end=async()=>{weg();if(ziel)return leg(li.dataset.id,ziel.dataset.ziel);const vor=li.nextElementSibling;if(vor===alt)return
try{const r=await fetch(ordner?location.pathname+'/o/'+li.dataset.id:l.dataset.move,{method:'POST',body:new URLSearchParams({doc:li.dataset.id,vor:vor?vor.dataset.id:''})});if(!r.ok)throw 0}catch{l.insertBefore(li,alt);alert('Die Reihenfolge ließ sich nicht speichern.')}}
document.addEventListener('pointermove',mv);document.addEventListener('pointerup',end);document.addEventListener('pointercancel',ab);document.addEventListener('keydown',esc,true)})}
const neu=$('ordner-neu'),kn=document.querySelector('[data-ordnerneu]'),zeig=an=>{neu.hidden=!an;kn.setAttribute('aria-expanded',an);if(an)neu.elements.title.focus();else{neu.reset();kn.focus()}}
neu?.addEventListener('keydown',e=>{if(e.key==='Escape')zeig(false)})
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-ordnerneu],[data-ordnerab],[data-ablegen],[data-auswahl],[data-ordnerweg]');if(!t){if(e.target.matches&&e.target.matches('#pverschieben,#pauswahl,#pordnerweg'))e.target.close();return}
const d=t.dataset,m=t.closest('details.amenu');if(m)m.open=false
if('ordnerneu' in d)zeig(true);else if('ordnerab' in d)zeig(false);else if('auswahl' in d)$('pauswahl').showModal()
else if('ablegen' in d){$('pverschieben-t').textContent='„'+d.titel+'“ verschieben';for(const i of dl.querySelectorAll('input[name=doc]'))i.value=d.ablegen;dl.querySelector('details').open=false;dl.showModal()}
else{const w=$('pordnerweg');$('pordnerweg-t').textContent='Ordner „'+d.titel+'“ löschen?';$('pordnerweg-d').textContent=(d.n==='1'?'Das Asset darin bleibt erhalten. Es liegt':'Die '+d.n+' Assets darin bleiben erhalten. Sie liegen')+' danach direkt im Projekt.';const f=w.querySelector('form');f.action=f.dataset.o+d.ordnerweg;w.showModal()}})
for(const w of [dl,$('pordnerweg'),$('pauswahl')])w?.addEventListener('close',()=>{const m=document.querySelector('details.amenu summary:focus');if(!m&&document.activeElement===document.body)kn?.focus()})
if(location.hash.startsWith('#ordner-'))addEventListener('load',()=>setTimeout(()=>document.getElementById(location.hash.slice(1))?.querySelector?.('.pitem-main')?.focus(),50))})()</script>`

// Start: woran man zuletzt war, dazu die Projekte. Ohne Assets ein Einstieg.
// Ab 1200 px stehen die Favoriten in der Seitenleiste; darunter hier als Abschnitt, und „Weiterarbeiten“ lässt sie weg
// (.nur-leiste: nur neben der Seitenleiste, .ohne-leiste: nur ohne sie).
const START_FAVS = 3
export function dashboard ({ me, recent = [], favs = [], favProjekte = [], projects = [], alle = [], assetCount = 0, neues = '' }) {
  const ort = d => esc(d.projectTitle || (LIST_ACCESS[d.access] || LIST_ACCESS.ich)[1])
  const wo = r => r.breit && r.schmal ? '' : r.breit ? ' nur-leiste' : ' ohne-leiste'
  const card = r => { const d = r.doc; return `<div class="wcard${wo(r)}"><span class="wcard-bild" aria-hidden="true">${thumb(d)}</span>${kindTile(d.kind || 'text', 'nur-handy')}<span class="wcard-text"><b><a class="wcard-link" href="/d/${esc(d.id)}">${esc(d.title)}</a></b><span class="muted small">${ort(d)}, ${time(r.at)}</span></span>${docStern(d)}${assetMenu(d, { me, back: '/', projects: alle })}</div>` }
  const pcard = p => `<div class="card pcard"><span class="ktile gross">${icon('folder', 22)}</span><span class="wcard-text"><b><a class="wcard-link" href="/p/${esc(p.id)}">${esc(p.title)}</a></b><span class="muted small">${p.count} ${p.count === 1 ? 'Asset' : 'Assets'}, ${p.team ? 'für alle im Team' : p.members.length ? `${p.members.length + 1} Mitglieder` : 'nur du'}</span></span><span class="avs" role="group" aria-label="Mitglieder">${(p.people || []).slice(0, 3).map(x => avatar(x)).join('')}</span>${stern({ t: 'p', id: p.id, title: p.title, an: p.fav })}</div>`
  const favZeile = (f, i) => `<li class="wcard${i >= START_FAVS ? ' fav-mehr' : ''}">${f.t === 'p' ? `<span class="ktile">${icon('folder')}</span>` : kindTile(f.kind || 'text')}<span class="wcard-text"><b><a class="wcard-link" href="/${f.t}/${esc(f.id)}">${esc(f.title)}</a></b><span class="muted small">${f.t === 'p' ? `Projekt, ${f.count} ${f.count === 1 ? 'Asset' : 'Assets'}, ${f.team ? 'für alle im Team' : f.members.length ? `${f.members.length + 1} Mitglieder` : 'nur du'}` : `${ort(f)}, ${time(f.updated)}`}</span></span></li>`
  const pros = favProjekte.length ? favProjekte : projects
  const hi = `Hallo ${esc(String(me.name || '').split(/\s+/)[0])}`
  if (!recent.length && !projects.length) {
    return layout('Start', `${top(me, '', '/')}
<main class="dash dash-first">
  <div><h1>${hi}</h1><p class="muted">Hier arbeiten du, dein Team und eure Agenten an denselben Dokumenten.</p></div>
  <section aria-labelledby="los-h"><h2 id="los-h">Womit möchtest du anfangen?</h2><form method="post" action="/docs" class="kwahlen">${neueArten().slice(0, 4).map(kindButton).join('')}</form></section>
  <div class="agentbox"><span class="ktile agent gross">${icon('sparkle', 22)}</span><div><b>Verbinde deinen Agenten</b><p class="small">Er kann dann Texte schreiben, Tabellen füllen und Kommentare beantworten. Er sieht nur, was du siehst.</p></div><a class="btn" href="/los">Agent verbinden</a></div>
</main>${neues}`)
  }
  return layout('Start', `${top(me, '', '/')}
<main class="dash" data-favseite>
  <h1>${hi}</h1>
  ${favs.length ? `<section class="start-favs ohne-leiste" aria-labelledby="favs-h">
    <div class="section-head"><h2 id="favs-h">Favoriten</h2>${favs.length > START_FAVS ? favAlle('Alle Favoriten') : ''}</div>
    <ul class="favzeilen">${favs.map(favZeile).join('')}</ul>
  </section>` : ''}
  <section${recent.length && !recent.some(r => r.schmal) ? ' class="nur-leiste"' : ''} aria-labelledby="recent-h">
    <div class="section-head"><h2 id="recent-h">Weiterarbeiten</h2><a href="/assets">Alle Assets${assetCount ? ` (${assetCount})` : ''}</a></div>
    ${recent.length ? `<div class="wcards">${recent.map(card).join('')}</div>` : '<p class="muted small">Noch keine Assets. Mit „Neu“ legst du das erste an.</p>'}
  </section>
  ${pros.length ? `<section${favProjekte.length ? ' class="nur-leiste"' : ''} aria-labelledby="pros-h">
    <div class="section-head"><h2 id="pros-h">Deine Projekte</h2><a href="/projekte">Alle Projekte</a></div>
    <div class="pcards">${pros.map(pcard).join('')}</div>
  </section>` : ''}
</main>${MENU_SCRIPT}${neues}`)
}

// Rechte-Vorschau vor dem Verschieben ins Projekt oder heraus: wer bekommt, wer verliert Zugriff.
// fields: dieselben Formularfelder noch einmal, dazu bestaetigt=1
const nameList = (names, max = 12) => names.length <= max ? names.map(esc).join(', ') : `${names.slice(0, max).map(esc).join(', ')} und ${names.length - max} weitere`
export function moveConfirm ({ me, title, from, to, diff, action, fields = {}, cancel = '/' }) {
  const hidden = Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('')
  const what = to ? `„${esc(title)}“ ins Projekt „${esc(to)}“ legen?` : `„${esc(title)}“ aus dem Projekt „${esc(from)}“ nehmen?`
  return layout('Zugriff ändert sich', `${top(me)}
<main class="narrow mvc">
  <div class="card stack">
    <span class="badge">Zugriff ändert sich</span>
    <h1>${what}</h1>
    ${diff.gain.length ? `<div class="mvc-box mvc-gain"><h2>${icon('userplus')} Bekommen Zugriff <span class="muted small">${diff.gain.length}</span></h2><p>${diff.everyoneGain ? '<b>Alle im Team</b> (das Projekt ist für alle geöffnet)' : nameList(diff.gain)}</p><p class="muted small">Sie können es öffnen und bearbeiten, auch mit ihren Agenten.</p></div>` : ''}
    ${diff.lose.length ? `<div class="mvc-box mvc-lose"><h2>${icon('userminus')} Verlieren Zugriff <span class="muted small">${diff.lose.length}</span></h2><p>${diff.everyoneLose ? '<b>Alle im Team</b> außer den direkt Geteilten' : nameList(diff.lose)}</p><p class="muted small">Sie (und ihre Agenten) können es danach nicht mehr öffnen. Direkt geteilte Personen behalten ihren Zugriff.</p></div>` : ''}
    <form method="post" action="${esc(action)}" class="row">${hidden}<input type="hidden" name="bestaetigt" value="1"><button class="btn primary">${to ? 'Ja, ins Projekt legen' : 'Ja, herausnehmen'}</button><a class="btn ghost" href="${esc(cancel)}">Abbrechen</a></form>
  </div>
</main>`)
}

// Auswahlfelder über der Liste (Assets und Suche). Ein normales GET-Formular; das Skript schickt es beim Ändern ab.
const artFilter = () => alle().filter(inUebersicht).map(p => [p.id, p.plural])
const pick = (name, label, opts, val) => `<label class="wahl"><span class="muted">${label}:</span> <select name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`
const listFilters = ({ action, art, von, projekt, projects, vorn = '', rest = '', hidden = '' }) => `<form class="lfilter" id="lfilter" action="${action}">${hidden}
    ${vorn}${pick('art', 'Art', [['', 'Alle'], ...artFilter()], art)}${pick('von', 'Von', [['', 'Allen'], ['mine', 'Mir'], ['shared', 'Anderen']], von)}${pick('projekt', 'Projekt', [['', 'Alle'], ['ohne', 'Ohne Projekt'], ...projects.map(p => [p.id, p.title])], projekt)}
    <span class="spacer"></span>${rest}<noscript><button class="btn">Anwenden</button></noscript></form>
  <script nonce="${NONCE}">document.getElementById('lfilter').addEventListener('change',e=>{const f=e.currentTarget;for(const s of f.querySelectorAll('select'))if(!s.value&&s.name!=='sortierung')s.disabled=true;f.submit()});addEventListener('pageshow',()=>{for(const s of document.querySelectorAll('#lfilter select'))s.disabled=false})</script>`

export function home ({ me, docs, projects = [], seite = 1, von = '', art = '', sortierung = '', projekt = '', fav = false, ansicht = 'liste' }) {
  if (ansicht !== 'kacheln') ansicht = 'liste'
  const plist = projects.map(p => ({ id: p.id, title: p.title }))
  const pg = tilePage({ me, docs, own: von, kind: art, sort: sortierung, page: seite, projekt, fav, ansicht, projects: plist })
  const view = (v, label, ic) => `<button name="ansicht" value="${v}" class="ibtn${v === ansicht ? ' on' : ''}" aria-pressed="${v === ansicht}" aria-label="${label}" title="${label}">${icon(ic)}</button>`
  const shared = von === 'shared' && !art && !projekt && !fav
  return layout(shared ? 'Mit mir geteilt' : 'Assets', `${top(me, '', von === 'shared' ? '/assets?von=shared' : '/assets')}
<main>
  <section aria-labelledby="assets-h">
    <div class="section-head"><h1 id="assets-h">${shared ? 'Mit mir geteilt' : 'Assets'}</h1><button type="button" class="btn" data-import>${icon('import', 18)} Importieren</button></div>
    ${listFilters({ action: '/assets', art, von, projekt, projects: plist, vorn: `<label class="wahl wahl-fav"><input type="checkbox" name="fav" value="1" class="sr-only"${fav ? ' checked' : ''}>${icon('star', 18)}<span>Favoriten</span></label>`, rest: `${pick('sortierung', 'Sortiert', Object.entries(SORTS), SORT_FN[sortierung] ? sortierung : '')}<span class="seg iseg" role="group" aria-label="Ansicht">${view('liste', 'Als Liste', 'list')}${view('kacheln', 'Als Kacheln', 'grid')}</span>` })}
    <div id="tiles">${!docs.length ? `<div class="empty">${emptyArt()}<p class="muted">Noch nichts da. Lege mit „Neu“ etwas an oder lass einen Agenten etwas anlegen.</p></div>` : fav && !docs.some(d => d.fav) ? `<div class="empty such-leer">${icon('star', 36)}<h2>Noch keine Favoriten</h2><p class="muted">Klick auf den Stern neben einem Asset. Dann findest du es hier und in der Seitenleiste.</p><p><a class="btn" href="/assets">Alle Assets zeigen</a></p></div>` : !pg.total ? '<p class="muted">Nichts passt zu dieser Auswahl.</p>' : ansicht === 'liste' ? listHtml(pg.html) : `<div class="tiles">${pg.html}</div>`}</div>
    <nav class="pager" id="pager" aria-label="Seiten">${pg.pager}</nav>
  </section>
  ${MENU_SCRIPT}
</main>`)
}

// Suche: das Feld steht in der Leiste, auf schmaleren Bildschirmen auf der Seite. Beim Tippen wird #treffer nachgeladen.
export function searchPage ({ me, q = '', hits = [], total = 0, found = [], projects = [], art = '', von = '', projekt = '' }) {
  const plist = projects.map(p => ({ id: p.id, title: p.title }))
  const ctx = { me, back: '/assets', projects: plist, q }
  const none = q.length < 2
    ? '<p class="muted">Gib mindestens zwei Zeichen ein. Gesucht wird in Projekten, Titeln und Inhalten.</p>'
    : `<div class="empty such-leer">${icon('search', 36)}<h2>Nichts zu „${esc(q)}“ gefunden</h2><p class="muted">Prüfe die Schreibweise oder suche nach einem Wort aus dem Text.</p><p><a class="btn" href="/suche">Suche zurücksetzen</a></p></div>`
  return layout(q ? `„${q.slice(0, 80)}“ · Suche` : 'Suche', `${top(me, '', '/suche', { q })}
<main>
  <section aria-labelledby="suche-h">
    <h1 id="suche-h">Suche</h1>
    <form class="such-feld" role="search" action="/suche">${icon('search', 18)}<input type="search" name="q" data-suche placeholder="Titel oder Wort aus dem Text" aria-label="Suchbegriff" autocomplete="off" value="${esc(q)}"></form>
    ${listFilters({ action: '/suche', art, von, projekt, projects: plist, hidden: `<input type="hidden" name="q" value="${esc(q)}">` })}
    <div id="treffer" aria-live="polite">${total ? `<p class="muted small">${total} Treffer für „${esc(q)}“, beste zuerst${hits.length + found.length < total ? `. Hier stehen die ersten ${hits.length + found.length}, ein genaueres Suchwort hilft weiter` : ''}</p>${found.length ? `<ul class="alist such-proj" aria-label="Projekte">${found.map(p => `<li class="arow"><span class="ktile">${icon('folder')}</span><div class="arow-name"><a class="arow-link" href="/p/${esc(p.id)}">${mark(p.title, q)}</a><span class="muted small">${esc(p.info)}</span></div></li>`).join('')}</ul>` : ''}${hits.length ? listHtml(hits.map(h => listRow(h.doc, ctx, h.ausschnitt ? mark(h.ausschnitt, q) : '')).join('')) : ''}` : none}</div>
  </section>
  ${MENU_SCRIPT}
  <script nonce="${NONCE}">(()=>{const ins=[...document.querySelectorAll('input[data-suche]')],hid=document.querySelector('#lfilter [name=q]');let t=0,n=0
const go=async v=>{const u=new URL(location.href);v?u.searchParams.set('q',v):u.searchParams.delete('q');const my=++n;try{const r=await fetch(u);if(!r.ok)throw 0;const d=new DOMParser().parseFromString(await r.text(),'text/html');if(my!==n)return;document.getElementById('treffer').innerHTML=d.getElementById('treffer').innerHTML;document.title=d.title;history.replaceState(null,'',u)}catch{if(my===n)document.getElementById('treffer').textContent='Die Suche hat nicht geklappt. Bitte versuche es noch einmal.'}}
for(const i of ins)i.addEventListener('input',()=>{for(const o of ins)if(o!==i)o.value=i.value;hid.value=i.value.trim();clearTimeout(t);t=setTimeout(go,250,i.value.trim())})
document.querySelector('[data-leeren]').addEventListener('click',e=>{const i=e.currentTarget.previousElementSibling;i.value='';i.dispatchEvent(new Event('input'));i.focus()})
const f=ins.find(i=>i.offsetParent);if(f&&!matchMedia('(pointer:coarse)').matches){f.focus();f.setSelectionRange(f.value.length,f.value.length)}})()</script>
</main>`)
}

// Unterseiten der Hauptnavigation (#8)
export function agentsPage ({ me, grants, newKey, kontoError, selfLink, nostrKeys = [] }) {
  const mcpUrl = `${PUBLIC_URL}/mcp`
  return layout('Agenten', `${top(me, '', '/agenten')}
<main>
  <h1>Agenten und Geräte</h1>
  <section id="geraet" class="card device-card">
    <div class="device-text">
      <h2>Auf einem anderen Gerät anmelden</h2>
      ${selfLink ? `<p class="small">Scanne den Code mit Handy oder Tablet oder öffne den Link auf dem anderen Rechner. Er gilt ${SELF_LINK_MINUTES} Minuten und nur einmal; danach bleibst du dort 30 Tage angemeldet.</p>
      ${copyRow(selfLink)}
      <form method="post" action="/login/link/selbst#geraet"><button class="btn ghost small">Neuen Link erzeugen</button></form>`
    : `<p class="muted small">Ein Klick erzeugt einen Login-Link nur für dich, als QR-Code und zum Kopieren. Er gilt ${SELF_LINK_MINUTES} Minuten und nur einmal.</p>
      <form method="post" action="/login/link/selbst#geraet"><button class="btn primary">Login-Link für mich erzeugen</button></form>`}
    </div>
    ${selfLink ? `<figure class="device-qr">${qrSvg(selfLink)}<figcaption class="muted small">QR-Code: Login-Link für ${esc(me.name)}</figcaption></figure>` : ''}
  </section>
  <section id="verbinden">
    <h2>Agenten verbinden</h2>
    <div class="cols">
      <div class="card">
        <div class="card-art">${plugArt()}</div><h3>Claude, Nod und andere MCP-Programme</h3>
        <p class="muted small">Adresse für jedes MCP-Programm. Die Anmeldung läuft über dieses Fenster, du erlaubst den Zugriff einmal.</p>
        <pre><code>${esc(mcpUrl)}</code></pre>
        <p><a class="btn small" href="/hilfe">Anleitungen für Claude, Nod und Kommandozeile</a></p>
      </div>
      <div class="card">
        <h3>Agenten-Schlüssel (für Buzz-Agenten und Skripte)</h3>
        ${newKey ? `<div class="notice" id="neuer-schluessel"><b>Schlüssel für ${esc(newKey.name)}</b>, wird nur jetzt angezeigt:
          ${copyRow(newKey.key)}
          <p class="small">Claude Code: <code>claude mcp add --transport http collabhub ${esc(mcpUrl)} --header "Authorization: Bearer ${esc(newKey.key)}"</code></p>
          <p class="small">Kommandozeile: <code>collabhub login ${esc(newKey.key)}</code></p></div>` : ''}
        <form class="inline" method="post" action="/keys#neuer-schluessel"><input name="name" placeholder="Name, z. B. Infra" required maxlength="60"><button class="btn">Schlüssel erzeugen</button></form>
      </div>
    </div>
    <div class="card">
      <h3>Zugriffe in deinem Namen</h3>
      ${grants.length ? `<table><tbody>${grants.map(g => `<tr><td>${esc(g.agent)}</td><td class="muted small">${g.type === 'key' ? 'Schlüssel' : 'Anmeldung (OAuth)'}</td><td class="muted small">${g.created ? when(g.created) : ''}</td>
        <td><form method="post" action="/keys/revoke"><input type="hidden" name="id" value="${esc(g.id)}"><button class="btn ghost small">Entziehen</button></form></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Noch keine.</p>'}
    </div>
  </section>
  <section id="nostr">
    <h2>Nostr-Schlüssel (Buzz)</h2>
    <div class="card">
      <p class="muted small">Buzz-Plugins melden sich mit einem Nostr-Schlüssel an. Einen neuen Schlüssel verbindest du einmal über den Link, den Buzz dir zeigt.</p>
      ${nostrKeys.length ? `<table><tbody>${nostrKeys.map(k => `<tr><td><code>${esc(k.pubkey.slice(0, 12))}…</code></td><td>${k.target.kind === 'agent' ? 'Agent ' + esc(k.target.name) : 'du selbst'}</td><td class="muted small">${k.lastUsed ? 'zuletzt ' + when(k.lastUsed) : when(k.created)}</td>
        <td><form method="post" action="/nostr/trennen"><input type="hidden" name="pubkey" value="${esc(k.pubkey)}"><button class="btn ghost small">Trennen</button></form></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Noch keiner verbunden.</p>'}
    </div>
  </section>
  <section id="konto">
    <h2>Konto löschen</h2>
    <div class="card">
      <p class="small">Löscht dein Konto mit allen Dokumenten, die dir gehören, deinen Agenten-Zugängen und deinen App-Daten. In Dokumenten anderer bleibt, was du dort geschrieben hast; dein Name verschwindet aus deren Versionsliste. Das lässt sich nicht rückgängig machen. Mehr dazu unter <a href="/sicherheit#loeschen">Sicherheit und Löschung</a>.</p>
      ${kontoError ? `<p class="error small" role="alert">${esc(kontoError)}</p>` : ''}
      <form method="post" action="/konto/loeschen#konto" class="row"><label class="small" for="konto-confirm">Zum Bestätigen LÖSCHEN eintippen</label><input id="konto-confirm" name="confirm" autocomplete="off" required maxlength="20"><button class="btn danger-text">Konto endgültig löschen</button></form>
    </div>
  </section>

</main>${COPY_SCRIPT}`)
}

export function activityPage ({ me, activity = [], scope = '', orgLabel = '' }) {
  return layout('Protokoll', `${top(me, '', '/protokoll')}
<main>
  <section id="aktivitaet">
    <h1>Protokoll</h1>
    ${me.admin || me.orgAdmin ? `<div class="chips" role="group" aria-label="Bereich"><a class="chip${scope ? '' : ' on'}" href="/protokoll"${scope ? '' : ' aria-current="page"'}>Meins</a><a class="chip${scope ? ' on' : ''}" href="/protokoll?bereich=org"${scope ? ' aria-current="page"' : ''}>${esc(orgLabel)}</a></div>` : ''}
    <div class="card">
      <p class="muted small">Wer was geändert hat: ${whoArt('human', 22)} Mensch · ${whoArt('agent', 22)} Agent · ${whoArt('both', 22)} gemeinsam (Agent arbeitet, während ein Mensch im Dokument ist, oder ein Mensch über die App im Agenten-Chat). Lesen wird nicht protokolliert.</p>
      ${activity.length ? `<table><tbody>${activity.map(e => `<tr><td class="who-cell">${whoArt(e.who, 30)}</td><td class="muted small">${when(e.at)}</td><td>${esc(e.actorName)}${e.kind === 'agent' && e.forName ? ` <span class="muted small">für ${esc(e.forName)}</span>` : ''}${e.via === 'app' || e.via === 'embed' ? ' <span class="badge">App</span>' : ''}</td><td><code>${esc(e.tool)}</code>${e.note && e.via === 'web' ? ` <span class="muted small">${esc(e.note)}</span>` : ''}${e.ok ? '' : ' <span class="error small">fehlgeschlagen</span>'}</td><td class="small">${e.doc && e.docTitle ? `<a href="/d/${esc(e.doc)}">${esc(e.docTitle)}</a>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Noch nichts.</p>'}
    </div>
  </section>

</main>`)
}

// Personen verwalten (#4): Admins alle, Org-Admins ihre Domain. Aktionen je Zeile nur, wo man darf.
const personRow = (me, p, people, chat) => {
  const act = (field, val, label, cls = 'ghost') => `<form method="post" action="/people/${esc(p.id)}"><input type="hidden" name="${field}" value="${val}"><button class="btn ${cls} small">${label}</button></form>`
  const targets = people.filter(t => t.id !== p.id && !t.blocked)
  const badges = [p.admin ? '<span class="badge">Admin</span>' : '', p.orgAdmin ? `<span class="badge">Org-Admin</span>` : '', p.blocked ? '<span class="badge danger">Gesperrt</span>' : '', chat && (p.chat || p.admin) && !p.blocked ? '<span class="badge">Chat</span>' : ''].join(' ')
  const emailForm = p.editEmail ? `<details class="email-edit"><summary class="btn ghost small">E-Mail ändern</summary><form method="post" action="/people/${esc(p.id)}" class="row"><input name="email" type="email" value="${esc(p.email)}" aria-label="Neue E-Mail-Adresse von ${esc(p.name)}" required><button class="btn primary small">Speichern</button></form></details>` : ''
  const actions = emailForm + (!p.manage ? '' : [
    p.blocked ? act('block', '0', 'Entsperren') : act('block', '1', 'Sperren', 'ghost danger-text'),
    me.admin && !p.admin && p.email ? act('orgadmin', p.orgAdmin ? '0' : '1', p.orgAdmin ? 'Org-Admin entziehen' : 'Zum Org-Admin') : '',
    chat && !p.admin && !p.blocked ? act('chat', p.chat ? '0' : '1', p.chat ? 'Chat entziehen' : 'Chat freischalten') : '',
    p.blocked && p.owned && targets.length ? `<form method="post" action="/people/${esc(p.id)}" class="row"><select name="transfer" aria-label="Übertragen an">${targets.map(t => `<option value="${esc(t.id)}"${t.id === me.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select><button class="btn ghost small">${p.owned} Dok. übertragen</button></form>` : '',
    p.blocked && !p.admin ? `<details class="email-edit"><summary class="btn ghost small danger-text">Löschen</summary><form method="post" action="/people/${esc(p.id)}" class="row"><input type="hidden" name="delete" value="1"><span class="small">${p.owned ? `Auch ${p.owned} eigene Dok. werden gelöscht. ` : ''}Endgültig?</span><button class="btn small danger-text">Ja, ${esc(p.name)} löschen</button></form></details>` : ''
  ].filter(Boolean).join(''))
  return `<tr${p.blocked ? ' class="blocked"' : ''}><td>${avatar(p)} ${esc(p.name)}</td><td class="muted small">${esc(p.email)}</td><td class="small">${badges}</td><td class="muted small">${p.owned ? `${p.owned} Dok.` : ''}</td><td><div class="row-actions">${actions}</div></td></tr>`
}
// Papierkorb: eigene gelöschte Dokumente, wiederherstellbar bis zum endgültigen Löschen
export function trashPage ({ me, docs, projects = [], days, neu = '', wieder = null }) {
  const DAY = 86400000
  const left = d => Math.max(0, Math.ceil((d.trashed.at + days * DAY - Date.now()) / DAY))
  const tage = n => `${n} ${n === 1 ? 'Tag' : 'Tage'}`
  const fresh = docs.find(d => d.id === neu) || projects.find(p => p.id === neu)
  const freshKind = fresh && projects.includes(fresh) ? 'projekt/' : ''
  // Läuft zuerst ab, steht zuerst
  const soon = (a, b) => a.trashed.at - b.trashed.at
  const clock = d => { const n = left(d); const pct = Math.round(Math.max(0, Math.min(1, n / days)) * 100); return `<div class="trash-clock${n <= 3 ? ' urgent' : ''}"><span class="trash-bar" aria-hidden="true"><span style="width:${pct}%"></span></span><span class="small">${n ? `noch ${tage(n)}` : 'wird heute gelöscht'}</span></div>` }
  const actions = (action, title, warn) => `<div class="trash-actions">
      <form method="post" action="${action}"><input type="hidden" name="aktion" value="wiederherstellen"><input type="hidden" name="ziel" value="liste"><button class="btn small primary" aria-label="„${esc(title)}“ wiederherstellen">↺ Wiederherstellen</button></form>
      <details class="trash-kill"><summary class="btn ghost small danger-text" aria-label="„${esc(title)}“ endgültig löschen">Endgültig löschen</summary>
        <form method="post" action="${action}" class="trash-confirm"><input type="hidden" name="aktion" value="endgueltig"><input type="hidden" name="confirm" value="1"><span class="small">${warn}</span><button class="btn small danger">Ja, endgültig löschen</button></form></details>
    </div>`
  const pcard = p => `<li class="tcard tcard-proj">
    <div class="tcard-head"><span class="badge">Projekt</span><span class="muted small">gelöscht ${when(p.trashed.at)}</span></div>
    <div class="tile-title">${esc(p.title)}</div>
    <p class="muted small">Die Assets darin bleiben erhalten, nur die Projektrechte sind weg.</p>
    ${clock(p)}${actions(`/papierkorb/projekt/${esc(p.id)}`, p.title, 'Nur das Projekt verschwindet, die Assets bleiben.')}</li>`
  const dcard = d => { const k = artOf(d.kind); return `<li class="tcard">
    <div class="tcard-thumb" aria-hidden="true"><img src="/d/${esc(d.id)}/thumb.svg?u=${esc(d.updated || 0)}-${esc(d.thumbAt || 0)}-t" alt="" loading="lazy" decoding="async"></div>
    <div class="tcard-head"><span class="tile-art" title="${k[1]}">${kindArt(d.kind || 'text', 24)}</span><span class="badge">${k[1]}</span></div>
    <div class="tile-title">${esc(d.title)}</div>
    <div class="muted small">gelöscht ${when(d.trashed.at)}${d.projectTitle ? ` · aus Projekt „${esc(d.projectTitle)}“` : ''}</div>
    ${clock(d)}${actions(`/papierkorb/${esc(d.id)}`, d.title, 'Lässt sich nicht rückgängig machen.')}</li>` }
  const n = docs.length + projects.length
  return layout('Papierkorb', `${top(me, '', '/papierkorb')}
<main class="trash-page">
  <div class="section-head"><h1>Papierkorb ${n ? `<span class="muted small">${n}</span>` : ''}</h1>
    ${n ? `<div class="row-actions">
      <form method="post" action="/papierkorb/alle"><input type="hidden" name="aktion" value="wiederherstellen"><button class="btn">↺ Alle wiederherstellen</button></form>
      <details class="trash-kill"><summary class="btn ghost danger-text">Papierkorb leeren</summary>
        <form method="post" action="/papierkorb/alle" class="trash-confirm trash-confirm-all"><input type="hidden" name="aktion" value="leeren"><input type="hidden" name="confirm" value="1"><span class="small">${n === 1 ? 'Ein Eintrag wird' : `Alle ${n} Einträge werden`} endgültig gelöscht. Das lässt sich nicht rückgängig machen.</span><button class="btn small danger">Ja, Papierkorb leeren</button></form></details>
    </div>` : ''}</div>
  ${fresh ? `<div class="trash-note" role="status">${icon('trash')}<span>„${esc(fresh.title)}“ liegt jetzt im Papierkorb.</span><form method="post" action="/papierkorb/${freshKind}${esc(fresh.id)}"><input type="hidden" name="aktion" value="wiederherstellen"><button class="btn small">Rückgängig</button></form></div>` : ''}
  ${wieder ? `<div class="trash-note ok" role="status">${icon('check')}<span>„${esc(wieder.title)}“ ist wiederhergestellt.</span><a class="btn small" href="${esc(wieder.href)}">Öffnen</a></div>` : ''}
  <p class="trash-info muted small">${icon('history', 18)}<span>Gelöschtes bleibt ${days} Tage hier, danach wird es automatisch endgültig gelöscht. Du siehst nur, was dir gehört. Solange etwas hier liegt, kann es niemand öffnen, auch kein Agent und kein öffentlicher Link.</span></p>
  ${projects.length ? `<section aria-labelledby="tp-h"><h2 id="tp-h">Projekte</h2><ul class="tcards">${[...projects].sort(soon).map(pcard).join('')}</ul></section>` : ''}
  ${docs.length ? `<section aria-labelledby="td-h">${projects.length ? '<h2 id="td-h">Assets</h2>' : '<h2 id="td-h" class="sr-only">Assets</h2>'}<ul class="tcards">${[...docs].sort(soon).map(dcard).join('')}</ul></section>` : ''}
  ${n ? '' : `<div class="empty trash-empty">${emptyArt()}<p><b>Der Papierkorb ist leer.</b></p><p class="muted small">Was du löschst, landet zuerst hier und lässt sich ${days} Tage lang wiederherstellen.</p><p><a class="btn" href="/">Zu den Assets</a></p></div>`}
</main>`)
}

export function peoplePage ({ me, people, domain = '', ms, chat = false, newLink, error }) {
  return layout('Personen', `${top(me, '', '/personen')}
<main>
    <section id="personen"><h1>Personen</h1>
    ${me.admin ? '' : `<p class="muted">Du bist Org-Admin für <b>@${esc(domain)}</b>: Du lädst Personen dieser Domain ein, sperrst und entsperrst sie und überträgst Dokumente gesperrter Personen. Inhalte siehst du nur, wenn sie mit dir geteilt sind.</p>`}
    <div class="card">
    ${error ? `<p class="warn">${esc(error)}</p>` : ''}
    ${newLink ? `<div class="notice" id="neuer-link">Einmaliger Login-Link für <b>${esc(newLink.name)}</b> (7 Tage gültig)${newLink.chat ? ', führt direkt in den Chat' : ''}:${copyRow(newLink.link)}</div>` : ''}
    <table class="people"><tbody>${people.map(p => personRow(me, p, people, chat)).join('')}</tbody></table>
    <div class="row small">Link für dich selbst, etwa für ein anderes Gerät? <form class="inline-form" method="post" action="/login/link/selbst#geraet"><button class="btn ghost small">Login-Link für mich (mit QR-Code)</button></form></div>
    <form class="inline" method="post" action="/people#neuer-link"><input name="name" placeholder="Name" required><input name="email" type="email" placeholder="${me.admin ? 'E-Mail' : `name@${esc(domain)}`}" required>${chat ? '<label class="haken"><input type="checkbox" name="chat" value="1"> Chat freischalten</label>' : ''}<button class="btn">Login-Link erzeugen</button></form>
    ${chat ? '<p class="muted small">Mit „Chat“ kann die Person im Browser mitchatten, ohne etwas zu installieren. Entziehst du den Chat oder sperrst du sie, wird sie dort innerhalb einer Minute abgemeldet.</p>' : ''}
    <p class="muted small">Gesperrte Personen können sich nicht mehr anmelden; ihre Agenten und Schlüssel verlieren sofort alle Rechte. Entsperren stellt alles wieder her.${me.admin ? ' Org-Admins verwalten die Personen ihrer E-Mail-Domain, aber keine Admins.' : ''}</p>
    <p class="muted small">${ms ? 'Microsoft-Anmeldung ist aktiv.' : 'Microsoft-Anmeldung ist noch nicht eingerichtet (Entra-App fehlt). Bis dahin: Login-Links.'}</p>
  </div></section>
</main>${COPY_SCRIPT}`)
}

// Plugins (nur Admins): Arten von Assets ein- und ausschalten
export function pluginsPage ({ me, plugins, fehlend = 0, fehler = [] }) {
  const zeile = p => `<li class="card plugin" id="plugin-${esc(p.id)}" data-an="${p.an ? '1' : '0'}">${kindTile(p.id, 'gross')}
      <div class="plugin-text"><h2>${esc(p.name)}</h2><p class="muted small">${esc(p.kurz)}</p>
      <p class="muted small">${p.eingebaut ? 'Eingebaut' : `Eigenes Plugin${p.version ? ` ${esc(p.version)}` : ''}`}, ${p.zahl} ${p.zahl === 1 ? 'Asset' : 'Assets'}, <b>${p.an ? 'eingeschaltet' : 'ausgeschaltet'}</b></p></div>
      ${p.fest ? '<span class="muted small">Immer an</span>' : `<form method="post" action="/plugins"><input type="hidden" name="id" value="${esc(p.id)}"><input type="hidden" name="an" value="${p.an ? '0' : '1'}"><button class="btn${p.an ? '' : ' primary'}" aria-label="${esc(p.name)} ${p.an ? 'ausschalten' : 'einschalten'}">${p.an ? 'Ausschalten' : 'Einschalten'}</button></form>`}</li>`
  return layout('Plugins', `${top(me, '', '/plugins')}
<main class="narrow">
  <h1>Plugins</h1>
  <p class="muted">Jede Art von Asset ist ein Plugin. Schaltest du eine Art aus, kann niemand mehr Neues davon anlegen, und Agenten können sie nur noch lesen. Vorhandene Assets bleiben erhalten und lassen sich weiter öffnen und bearbeiten.</p>
  ${fehler.length ? `<div class="warn"><b>Nicht geladen</b><ul>${fehler.map(f => `<li>${esc(f.id)}: ${esc(f.fehler)}</li>`).join('')}</ul></div>` : ''}
  ${fehlend ? `<p class="warn">${fehlend} ${fehlend === 1 ? 'Asset braucht' : 'Assets brauchen'} ein Plugin, das nicht installiert ist. Die Inhalte bleiben erhalten.</p>` : ''}
  <ul class="plugins">${plugins.map(zeile).join('')}</ul>
</main>`)
}

// Wert zum Kopieren: Feld plus Knopf „Kopieren“ (Login-Links, Agenten-Schlüssel)
export function copyRow (value) {
  return `<div class="copy-row"><pre><code>${esc(value)}</code></pre><button type="button" class="btn small copy-btn" data-copy="${esc(value)}">Kopieren</button></div>`
}
export const IMPORT_SCRIPT = `<script nonce="${NONCE}">document.getElementById('importfile').onchange=async e=>{const f=e.target.files[0];if(!f)return;const st=document.getElementById('importstatus');st.textContent='Wird gelesen …';try{const r=await fetch('/import',{method:'POST',headers:{'x-filename':encodeURIComponent(f.name)},body:f});const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);st.textContent=j.notes&&j.notes.length?j.notes.join(' '):'Übernommen.';setTimeout(()=>location.href=j.url,j.notes&&j.notes.length?2500:200)}catch(err){st.textContent='Import fehlgeschlagen: '+err.message;st.classList.add('error')}e.target.value=''}</script>`
export const COPY_SCRIPT = `<script nonce="${NONCE}">document.addEventListener('click',async e=>{const b=e.target.closest('.copy-btn');if(!b)return;const v=b.dataset.copy;let ok=false;try{await navigator.clipboard.writeText(v);ok=true}catch{const t=document.createElement('textarea');t.value=v;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();try{ok=document.execCommand('copy')}catch{}t.remove()}b.textContent=ok?'Kopiert ✓':'Bitte von Hand kopieren';setTimeout(()=>{b.textContent='Kopieren'},2000)})</script>`

export function editor ({ title, cfg }) {
  return layout(dokTitel(title, cfg.kind), '<div id="root" class="root"></div>', { bodyClass: 'full', script: `<script nonce="${NONCE}">window.WK=${json(cfg)}</script><script type="module" src="/static/editor.js?v=${V}"></script>${cfg.embed || !cfg.me ? '' : SUCHE_SCRIPT}` })
}

// ---------- Öffentliche Links (nur lesen, ohne Konto) ----------
// Kein Inline-Skript (strenge CSP), die Daten liegen als JSON im Dokument und werden von /static/share.js gezeigt.
const pubTop = (title, extra = '') => `<header class="top pub-top"><span class="brand"><span class="logo">K</span> <span class="hide-narrow">CollabHub</span></span>
  ${title ? `<h1 class="pub-title">${esc(title)}</h1>` : ''}<div class="spacer"></div>${extra}<span class="badge" title="Öffentlicher Link: nur lesen">Nur lesen</span></header>`
export const publicPass = ({ token, title, wrong, locked }) => layout('Passcode eingeben', `${pubTop('')}
<main class="narrow"><form class="card" method="post" action="/s/${esc(token)}">
  <h1>Passcode eingeben</h1>
  <p class="muted">Dieser Link ist mit einem Passcode geschützt. Du bekommst ihn von der Person, die ihn geteilt hat.</p>
  ${locked ? '<p class="warn">Zu viele Fehlversuche. Bitte in 15 Minuten noch einmal.</p>' : wrong ? '<p class="warn">Der Passcode stimmt nicht.</p>' : ''}
  <label class="stack">Passcode <input type="password" name="passcode" required autocomplete="off" autofocus ${locked ? 'disabled' : ''}></label>
  <button class="btn primary" ${locked ? 'disabled' : ''}>Öffnen</button>
</form></main>`, { pwa: false })
export const publicView = ({ title, kind, web, data, expires }) => layout(`${dokTitel(title, kind)} (nur lesen)`, `${pubTop(title, ['slides', 'presenton'].includes(kind) ? '<button class="btn small primary" id="pub-present" type="button">Präsentieren</button>' : '')}
<p class="pub-note muted small">Öffentlich geteilt, nur zum Lesen${expires ? `, gültig bis ${esc(when(expires))}` : ''}. Neu laden zeigt den aktuellen Stand.</p>
<main class="pub pub-${esc(kind)}" id="pub"><noscript><p>Bitte JavaScript einschalten.</p></noscript></main>
<script type="application/json" id="pub-data">${json({ kind, web, data })}</script>
<script type="module" src="/static/share.js?v=${V}"></script>`, { bodyClass: 'pub-body' })

// Frühere Fassung im Editor ansehen: dieselbe Leseansicht wie der öffentliche Link, im Rahmen und nur für Berechtigte
export const versionView = ({ title, kind, web, data, at }) => layout(dokTitel(title, kind, at ? `Fassung vom ${new Date(at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })}` : ''), `<main class="pub pub-${esc(kind)}" id="pub"></main>
<script type="application/json" id="pub-data">${json({ kind, web, data, alles: true })}</script>
<script type="module" src="/static/share.js?v=${V}"></script>`, { bodyClass: 'pub-body fassung-seite full' })

// Ansicht für den PDF-Dienst (server/pdf.js): Leseansicht ohne Knöpfe, web/share.js setzt Papierformat und meldet, wenn alles gezeichnet ist
export const pdfView = ({ titel, kind, web, data }) => layout(titel || 'Ohne Titel', `<main class="pub pub-${esc(kind)}" id="pub"></main>
<script type="application/json" id="pub-data">${json({ kind, web, titel, data, pdf: true })}</script>
<script type="module" src="/static/share.js?v=${V}"></script>`, { bodyClass: 'pub-body druck-seite pdf-seite full' })

// Export eines ganzen Projekts: Stand und Datei. Lädt sich ohne Skript selbst neu, bis alles fertig ist.
export const exportStand = ({ me, project: pr, auftrag: a }) => {
  const url = `/p/${pr.id}/export/${a.id}`
  const was = a.format === 'pdf' ? 'Ein PDF' : 'ZIP mit PDFs'
  const kopf = a.fehler ? '' : `<meta http-equiv="refresh" content="${a.datei ? `0;url=${url}?datei=1` : '2'}">`
  return layout(`Export · ${pr.title}`, `${top(me, '', '/p/' + pr.id, { project: pr.id })}<main class="narrow"><div class="card stack">
  <h1>${a.fehler ? 'Export nicht möglich' : a.datei ? 'Export ist fertig' : 'Export läuft'}</h1>
  <p>${was} aus „${esc(pr.title)}“</p>
  ${a.fehler ? `<p class="error" role="alert">${esc(a.fehler)}</p>`
    : a.datei ? `<p>Der Download startet von selbst. Die Datei liegt zehn Minuten bereit.</p><p><a class="btn primary" href="${url}?datei=1" download>Herunterladen</a></p>`
    : `<p role="status">${a.fertig} von ${a.gesamt} Assets fertig</p><progress max="${a.gesamt || 1}" value="${a.fertig}" aria-label="Fortschritt"></progress><p class="muted small">Du kannst diese Seite offen lassen und in einem anderen Tab weiterarbeiten.</p>`}
  <p><a class="btn" href="/p/${esc(pr.id)}">Zurück zum Projekt</a></p>
</div></main>${kopf}`)
}

// Druckansicht eines Textes, immer hell; web/share.js öffnet nach dem Laden den Druckdialog
export const printView = ({ title, data }) => layout(title, `<div class="druck-leiste"><button class="btn primary" id="drucken" type="button">Drucken oder als PDF sichern</button><span class="muted small">Im Druckdialog „Als PDF sichern“ wählen.</span></div>
<main class="pub pub-text" id="pub"></main>
<script type="application/json" id="pub-data">${json({ kind: 'text', data, druck: true })}</script>
<script type="module" src="/static/share.js?v=${V}"></script>`, { bodyClass: 'pub-body druck-seite full' })

// ---------- Hilfe: Einbinden in Claude, Nod, Kommandozeile ----------
// Skill-Katalog: alle Skills, auf die man Zugriff hat, mit Prüfstatus und Einrichtung für Agenten
export function skillsPage ({ me, list, base }) {
  const badge = s => s.status === 'geprueft' ? '<span class="skill-badge ok" title="Von Besitzer:in und Admin freigegeben">✓ Geprüft</span>' : '<span class="skill-badge" title="Nicht oder nicht in dieser Fassung freigegeben">Ungeprüft</span>'
  const rows = list.map(s => `<li class="skill-row">${s.ueber_projekt ? `<b>${esc(s.name || s.titel)}</b>` : `<a href="/d/${esc(s.id)}"><b>${esc(s.name || s.titel)}</b></a>`} ${badge(s)}
    <div class="muted small">${esc(s.description || 'Ohne Beschreibung')}</div>
    <div class="muted small">${esc(s.besitzer)} · ${s.dateien + 1} ${s.dateien ? 'Dateien' : 'Datei'} · geändert ${when(s.geaendert)}${s.ueber_projekt ? ` · über Projekt ${esc(s.ueber_projekt.join(', '))}, nur lesend` : ` · <a href="/d/${esc(s.id)}/export.zip">ZIP</a>`}</div></li>`).join('')
  const checked = list.filter(s => s.status === 'geprueft').length
  return layout('Skills', `${top(me, '', '/skills')}
<main>
  <h1>Skills</h1>
  <p class="muted">Skills sind Anleitungen für KI-Agenten im offenen Agent-Skills-Format (SKILL.md mit name und description, dazu Dateien). Sie funktionieren in Claude, Claude Code, Buzz und anderen Programmen. <b>Geprüft</b> ist ein Skill, wenn die Besitzer:in und ein Admin dieselbe Fassung freigegeben haben. Jede Änderung macht ihn wieder ungeprüft; Agenten bekommen dann weiter die zuletzt geprüfte Fassung.</p>
  <div class="row"><form class="inline" method="post" action="/docs"><input type="hidden" name="kind" value="skill"><input name="title" placeholder="Titel des neuen Skills" aria-label="Titel" required><button class="btn primary">Neuer Skill</button></form>
  <label class="btn" title="ZIP oder .skill mit SKILL.md">↑ Skill importieren<input type="file" id="importfile" accept=".zip,.skill" hidden></label><span class="muted small" id="importstatus" role="status"></span></div>
  <h2>${list.length} ${list.length === 1 ? 'Skill' : 'Skills'}, davon ${checked} geprüft</h2>
  ${list.length ? `<ul class="skill-list">${rows}</ul>` : `<div class="empty">${emptyArt()}<p class="muted">Noch keine Skills. Lege einen an oder importiere einen als ZIP.</p></div>`}
  <h2>Skills auf den eigenen Rechner holen</h2>
  <p>Mit der Kommandozeile (Schlüssel unter <a href="/agenten">Agenten</a>) holst du alle geprüften Skills in deinen Skill-Ordner. Vorhandene Ordner, die nicht von hier stammen, bleiben unberührt; vor dem Überschreiben zeigt der Befehl, was sich ändert.</p>
  ${copyRow(`curl -fsSL ${base}/cli.mjs -o collabhub.mjs && node collabhub.mjs skills pull ~/.claude/skills`)}
  <p class="muted small">Ungeprüfte dazu: <code>--auch-ungeprueft</code>. Agenten mit MCP-Zugang nutzen <code>skill_list</code> und <code>skill_get</code>.</p>
</main>`, { script: COPY_SCRIPT + IMPORT_SCRIPT })
}

export const TOOLS = [
  ['whoami', 'als wer der Agent arbeitet und für wen', 'liest'],
  ['list', 'Werkzeuge auflisten, optional nach Art', 'liest'],
  ['search', 'Volltextsuche über alles, worauf du Zugriff hast', 'liest'],
  ['read', 'Inhalt, offene Kommentare, wer gerade da ist', 'liest'],
  ['open', 'Werkzeug live im Chat anzeigen (MCP App)', 'liest'],
  ['create', 'Text, Tabelle, Folien, Präsentation, App, Datenbank, Lerneinheit, Whiteboard, Transkript oder Skill anlegen', 'ändert'],
  ['copy', 'als Vorlage kopieren (Blaupause)', 'ändert'],
  ['write / edit', 'Text oder App-Code ersetzen bzw. gezielt ändern', 'ändert'],
  ['suggest', 'Änderungen am Text vorschlagen, Menschen nehmen sie an', 'ändert'],
  ['replace_section / insert', 'Abschnitt unter einer Überschrift ersetzen, Markdown einfügen', 'ändert'],
  ['db_edit', 'Datenbank: Felder und Einträge anlegen, ändern, verschieben, löschen (alles oder nichts)', 'ändert'],
  ['presenton_templates', 'Präsentation: Vorlagen, ihre Layouts und Felder', 'liest'],
  ['presenton_edit', 'Präsentation: Folien mit Layouts der Vorlage anlegen, ändern, verschieben, löschen, Teile frei platzieren (alles oder nichts)', 'ändert'],
  ['presenton_template', 'Präsentation: Vorlage wechseln, Inhalte ziehen mit', 'ändert'],
  ['presenton_vorlage', 'Präsentation: eigene Vorlage aus einer PowerPoint-Datei anlegen, umbenennen, in den Papierkorb legen', 'ändert'],
  ['tafel_edit', 'Whiteboard: Notizen, Formen, Texte, Pfeile, Rahmen und Tabellen anlegen, ändern, löschen (alles oder nichts)', 'ändert'],
  ['tafel_preview', 'Whiteboard als Bild ansehen und prüfen lassen (Text zu groß, Überdeckungen)', 'liest'],
  ['board_edit', 'Whiteboard (klassisch): Formen, Notizen, Texte und Pfeile anlegen, ändern, löschen (alles oder nichts)', 'ändert'],
  ['board_preview', 'Whiteboard (klassisch) als Bild ansehen und prüfen lassen (Text zu groß, Überdeckungen)', 'liest'],
  ['einheit_edit', 'Lerneinheit: Kopf, Abschnitte und Blöcke (36 Typen wie Einstieg, Merksatz, Einfachauswahl, Lückentext) ändern', 'ändert'],
  ['transkript_edit', 'Transkript: Abschnitte anhängen, Stimmen benennen oder vorschlagen, Text korrigieren (Korrekturen von Menschen bleiben)', 'ändert'],
  ['transkript_corrections', 'Transkript: Namen und Korrekturen von Menschen abholen', 'liest'],
  ['sheet_set', 'Zellen und Formeln setzen, rund 140 Excel-Funktionen (deutsch oder englisch)', 'ändert'],
  ['sheet_structure', 'Zeilen/Spalten einfügen oder löschen, Bereich sortieren (Formeln passen sich an)', 'ändert'],
  ['sheet_view', 'Diagramm (Balken, gestapelt, Linie, Fläche, Torte, Ring, Streuung, Kennzahl) oder Pivot-Tabelle aus einem Bereich, rechnet live mit', 'ändert'],
  ['sheet_select', 'Auswahl-Spalte: feste Werte festlegen, aus denen Menschen und Agenten in dieser Spalte wählen', 'ändert'],
  ['sheet_format', 'Bedingte Formatierung: Zellen oder ganze Zeilen je nach Wert einfärben', 'ändert'],
  ['slides_edit', 'Folien anlegen, ändern, verschieben, löschen', 'ändert'],
  ['app_data', 'gemeinsamen Speicher einer App lesen oder setzen', 'liest/ändert'],
  ['comment', 'Kommentar an eine Stelle hängen', 'ändert'],
  ['history / restore', 'Versionen ansehen und wiederherstellen', 'liest/ändert'],
  ['activity', 'Protokoll: welche Agenten was geändert haben', 'liest'],
  ['rename', 'Titel ändern', 'ändert'],
  ['export_table', 'Tabelle als CSV, Links für xlsx/csv', 'liest'],
  ['import_table', 'Tabelle aus CSV oder xlsx anlegen', 'ändert'],
  ['export_slides / import_slides', 'Folien als PowerPoint exportieren bzw. aus pptx anlegen', 'liest/ändert'],
  ['app_guide', 'Leitfaden und Grundgerüst für Apps', 'liest'],
  ['skill_list / skill_get', 'Skills auflisten (mit Prüfstatus) und laden, auch einzelne Dateien oder alles zum Installieren', 'liest'],
  ['skill_files', 'Skill: weitere Dateien (references/, scripts/, assets/) anlegen, ändern, umbenennen, löschen', 'ändert'],
  ['import_skill', 'Skill aus einem ZIP-Archiv mit SKILL.md anlegen', 'ändert'],
  ['share', 'für das Team oder eine Person freigeben', 'ändert'],
  ['project_list / project_get', 'Projekte auflisten; ein Projekt mit allen Assets (mit Kurzinhalt) lesen', 'liest'],
  ['project_create / project_update', 'Projekt anlegen; Titel, Beschreibung, Mitglieder ändern', 'ändert'],
  ['project_add', 'Artefakt in ein Projekt oder einen Ordner legen oder herausnehmen', 'ändert'],
  ['project_folder', 'Ordner im Projekt anlegen, umbenennen, auflösen, Assets hineinlegen', 'ändert'],
  ['project_skill', 'Skill mit einem Projekt verknüpfen oder lösen (nur Besitzer:in des Projekts)', 'ändert'],
  ['project_copy / project_export', 'Projekt mit allen Assets als Vorlage kopieren; Download-Link für das ganze Projekt als ZIP', 'ändert/liest'],
  ['export', 'Download-Links für ein Asset in allen Formaten, auch als PDF', 'liest']
]
// Anleitungen je Programm: auf /hilfe alle, im Einstieg (/los) die passende
export const GUIDE_ORDER = ['claude', 'chatgpt', 'code', 'codex', 'cursor', 'nod', 'buzz', 'cli', 'andere']
export function guides () {
  const mcp = `${PUBLIC_URL}/mcp`
  const step = (n, t) => `<li><span class="nr">${n}</span><div>${t}</div></li>`
  return {
    claude: { title: 'Claude Desktop und claude.ai', html: `<div class="card"><ol class="steps">
    ${step(1, 'In Claude <b>Einstellungen → Konnektoren</b> öffnen und <b>Benutzerdefinierten Konnektor hinzufügen</b> wählen. In Team- und Enterprise-Organisationen macht das eine Person mit Admin-Rechten einmal für alle (<b>Organisationseinstellungen → Konnektoren</b>).')}
    ${step(2, `Name <b>CollabHub</b>, URL <code>${esc(mcp)}</code>. Client-ID und Secret leer lassen.`)}
    ${step(3, '<b>Verbinden</b> klicken. Es öffnet sich dieses Fenster: anmelden, Agentennamen prüfen, <b>Erlauben</b>.')}
    ${step(4, 'Im Chat über das Werkzeug-Symbol „CollabHub“ einschalten. Probier: <i>„Leg im CollabHub eine Tabelle mit unserem Budget an und öffne sie.“</i> Claude zeigt das Werkzeug dann direkt im Chat (MCP App), du kannst mittippen.')}
  </ol><p class="muted small">Lesende Werkzeuge sind als „nur lesen“ markiert. Du kannst sie in Claude auf „Immer erlauben“ stellen und Änderungen weiter einzeln bestätigen.</p></div>` },
    chatgpt: { title: 'ChatGPT', html: `<div class="card"><ol class="steps">
    ${step(1, 'In ChatGPT <b>Einstellungen → Apps &amp; Konnektoren → Erweitert</b> öffnen und den <b>Entwicklermodus</b> einschalten. In Business- und Enterprise-Arbeitsbereichen macht das eine Person mit Admin-Rechten.')}
    ${step(2, `Unter <b>Apps &amp; Konnektoren</b> auf <b>Erstellen</b> klicken: Name <b>CollabHub</b>, MCP-Server-URL <code>${esc(mcp)}</code>, Authentifizierung <b>OAuth</b>.`)}
    ${step(3, 'Speichern. Es öffnet sich dieses Fenster: anmelden, Agentennamen prüfen, <b>Erlauben</b>.')}
    ${step(4, 'Im Chat über <b>+ → Mehr → Entwicklermodus</b> den Konnektor CollabHub auswählen und loslegen.')}
  </ol><p class="muted small">Die Menüs heißen je nach Version etwas anders. Gesucht ist immer: eigener MCP-Konnektor mit der Adresse oben.</p></div>` },
    code: { title: 'Claude Code', html: `<div class="card">
    <pre><code>claude mcp add --transport http collabhub ${esc(mcp)}</code></pre>
    <p class="small">Danach in Claude Code <code>/mcp</code> → <b>collabhub</b> → <b>Authenticate</b>. Für Server, CI oder Buzz-Agenten ohne Browser einen Agenten-Schlüssel nutzen (Seite <a href="/agenten">Agenten</a>):</p>
    <pre><code>claude mcp add --transport http collabhub ${esc(mcp)} \\
  --header "Authorization: Bearer $COLLABHUB_KEY"</code></pre>
    <p class="small">Als Projektdatei <code>.mcp.json</code> (der Schlüssel kommt aus der Umgebung, nicht ins Repo):</p>
    <pre><code>{ "mcpServers": { "collabhub": { "type": "http", "url": "${esc(mcp)}",
  "headers": { "Authorization": "Bearer \${COLLABHUB_KEY}" } } } }</code></pre>
  </div>` },
    codex: { title: 'Codex', html: `<div class="card">
    <pre><code>codex mcp add collabhub --url ${esc(mcp)}
codex mcp login collabhub</code></pre>
    <p class="small">Die Anmeldung öffnet dieses Fenster im Browser: anmelden, <b>Erlauben</b>. Ohne Browser (Server, CI) mit einem Agenten-Schlüssel von der Seite <a href="/agenten">Agenten</a>, in <code>~/.codex/config.toml</code>:</p>
    <pre><code>[mcp_servers.collabhub]
url = "${esc(mcp)}"
bearer_token_env_var = "COLLABHUB_KEY"</code></pre>
  </div>` },
    cursor: { title: 'Cursor und VS Code', html: `<div class="card">
    <p class="small"><b>Cursor:</b> in <code>~/.cursor/mcp.json</code> (oder <code>.cursor/mcp.json</code> im Projekt) eintragen, danach in den Cursor-Einstellungen unter <b>MCP</b> auf <b>Anmelden</b> klicken.</p>
    <pre><code>{ "mcpServers": { "collabhub": { "url": "${esc(mcp)}" } } }</code></pre>
    <p class="small"><b>VS Code:</b> in <code>.vscode/mcp.json</code> eintragen und im Chat (Agent-Modus) unter den Werkzeugen <b>collabhub</b> starten. VS Code fragt einmal nach der Anmeldung.</p>
    <pre><code>{ "servers": { "collabhub": { "type": "http", "url": "${esc(mcp)}" } } }</code></pre>
  </div>` },
    nod: { title: 'Nod (n8n)', html: `<div class="card"><ol class="steps">
    ${step(1, 'In Nod <b>Apps</b> öffnen und <b>Connect MCP</b> wählen.')}
    ${step(2, `Name z. B. <b>CollabHub</b>, Server-URL <code>${esc(mcp)}</code>.`)}
    ${step(3, '<b>Browser sign-in</b> wählen (Client-ID leer lassen, Nod registriert sich selbst) und hier erlauben. Alternativ <b>Access token</b> mit einem Agenten-Schlüssel von der Seite Agenten.')}
    ${step(4, 'Jede ändernde Aktion geht in Nod zusätzlich durch dessen Trust-Check, hier landet sie im Protokoll.')}
  </ol></div>` },
    buzz: { title: 'Buzz-Agenten', html: `<div class="card"><ol class="steps">
    ${step(1, 'Auf der Seite <a href="/agenten"><b>Agenten</b></a> einen Agenten-Schlüssel mit dem Namen des Agenten erzeugen.')}
    ${step(2, `In Buzz die Einstellungen des Agenten öffnen, <b>MCP-Server</b> → hinzufügen: Transport <b>HTTP</b>, Name <code>collabhub</code>, URL <code>${esc(mcp)}</code>.`)}
    ${step(3, 'Header <code>Authorization</code> mit dem Wert <code>Bearer wk_…</code> eintragen. Der Wert bleibt auf deinem Gerät und wird nicht mit synchronisiert.')}
    ${step(4, 'Agent neu starten. Er sieht dann die Werkzeuge und arbeitet sichtbar unter seinem Namen mit.')}
  </ol><p class="muted small">Buzz zeigt MCP Apps (die Live-Ansicht im Chat) noch nicht an. Der Agent schickt dann den Link, und du arbeitest im Browser mit.</p></div>` },
    cli: { title: 'Kommandozeile', html: `<div class="card">
    <p class="small">Ein kleines Programm ohne Abhängigkeiten (Node 18 oder neuer). Gut für Skripte, Cronjobs und Agenten, die lieber Shell als MCP sprechen.</p>
    <pre><code>curl -fsSL ${esc(PUBLIC_URL)}/cli.mjs -o ~/.local/bin/collabhub && chmod +x ~/.local/bin/collabhub
collabhub login wk_…            # Agenten-Schlüssel von der Seite Agenten
collabhub list
collabhub search Budget
cat notizen.md | collabhub new text "Notizen aus dem Termin"
collabhub call sheet_set '{"id":"…","cells":{"B6":"=SUMME(B2:B5)"}}'
collabhub tools                 # alle Werkzeuge mit Beschreibung</code></pre>
    <p class="small">Ohne Programm, direkt per HTTP (JSON-RPC):</p>
    <pre><code>curl -s ${esc(mcp)} -H "Authorization: Bearer $COLLABHUB_KEY" \\
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list","arguments":{}}}'</code></pre>
  </div>` },
    andere: { title: 'Andere Programme', html: `<div class="card">
    <p class="small">Alles, was MCP über HTTP („Streamable HTTP“) spricht, funktioniert: Cursor, VS Code, ChatGPT-Konnektoren, n8n (MCP Client Tool), eigene Agenten mit dem MCP-SDK. Anmeldung per OAuth 2.1 mit dynamischer Registrierung und PKCE, oder per <code>Authorization: Bearer</code> mit Agenten-Schlüssel.</p>
    <p class="small">Zum Ausprobieren: <code>npx @modelcontextprotocol/inspector</code>, Transport „Streamable HTTP“, URL wie oben.</p>
  </div>` },
  }
}
export const guideSection = (id, g, tag = 'h2') => `<section id="${id}"><${tag}>${g.title}</${tag}>${g.html}</section>`

// module: HTML der Hilfe-Übersicht (server/hilfe.js)
export function help ({ me, module = '' }) {
  const mcp = `${PUBLIC_URL}/mcp`
  const step = (n, t) => `<li><span class="nr">${n}</span><div>${t}</div></li>`
  return layout('Hilfe', `${top(me)}
<main class="help">
  <div class="hero"><h1>Hilfe</h1>
    <p class="muted">Anleitungen zu allen Modulen und Plugins. Darunter steht, wie du deinen Agenten einbindest. Kommt etwas Neues dazu, zeigt es dir die Startseite beim nächsten Besuch. Alles zum Nachlesen: <a href="/neu">Was ist neu</a>.</p>${me ? `
    <p><a class="btn" href="/?willkommen=1">${icon('help', 18)} Kurze Einführung ansehen</a></p>` : ''}
    <nav class="chips toc" aria-label="Bereiche der Hilfe"><a class="chip" href="#module">Module</a><a class="chip" href="#gemeinsam">Zusammen arbeiten</a><a class="chip" href="#plugins">Plugins für Buzz</a><a class="chip" href="#einbinden">Agenten einbinden</a><a class="chip" href="#feedback">Feedback</a></nav>
  </div>

  ${module}

  <section id="einbinden" class="hgruppe"><h2>Agenten einbinden</h2>
    <p class="muted">Ein MCP-Server für alle Agenten: Claude, Nod, eigene Skripte. Jeder Agent arbeitet im Namen einer Person, mit genau ihren Rechten, und ist in den Dokumenten mit Namen sichtbar.</p>
    <p><code class="pill-code">${esc(mcp)}</code></p>
    <p class="row"><a class="btn primary" href="/einrichten">Vom eigenen Agenten einrichten lassen</a>${me ? ' <a class="btn" href="/los">Einstieg mit Assistent</a>' : ''}</p>
  </section>
  <nav class="chips toc" aria-label="Anleitungen je Programm"><a class="chip" href="#claude">Claude (App &amp; Web)</a><a class="chip" href="#chatgpt">ChatGPT</a><a class="chip" href="#code">Claude Code</a><a class="chip" href="#codex">Codex</a><a class="chip" href="#cursor">Cursor &amp; VS Code</a><a class="chip" href="#nod">Nod</a><a class="chip" href="#buzz">Buzz</a><a class="chip" href="#cli">Kommandozeile</a><a class="chip" href="#andere">Andere Programme</a><a class="chip" href="#werkzeuge">Werkzeuge</a><a class="chip" href="#sicherheit">Sicherheit</a></nav>

  ${(() => { const g = guides(); return GUIDE_ORDER.map(k => guideSection(k, g[k])).join('\n') })()}

  <section id="werkzeuge"><h2>Werkzeuge</h2><div class="card"><table><tbody>
    ${TOOLS.map(([n, d, k]) => `<tr><td><code>${n}</code></td><td class="small">${d}</td><td><span class="badge">${k}</span></td></tr>`).join('')}
  </tbody></table>
  <p class="muted small">Apps (wie Claude-Artefakte) können dieselben Werkzeuge nutzen: <code>collabhub.tools.call(name, args)</code>, mit den Rechten der Person, die die App gerade benutzt. Ändernde Aufrufe bestätigt die Person einzeln.</p></div></section>

  <section id="feedback"><h2>Fehler oder Idee melden</h2><div class="card"><p class="small">Etwas klappt nicht, oder dir fehlt eine Funktion? Schreib es als Issue ins öffentliche Code-Verzeichnis des Projekts. Beschreibe kurz, was du gemacht hast, was passiert ist und was du erwartet hättest; ein Screenshot hilft. Bitte keine vertraulichen Inhalte oder Zugangsdaten hineinschreiben, die Seite ist öffentlich.</p><p><a class="btn primary" href="${FEEDBACK_URL}" target="_blank" rel="noopener">Fehler oder Idee melden ↗</a></p></div></section>

  <section id="sicherheit"><h2>Sicherheit, wie bei Cloudflare OS</h2><div class="card"><ul class="small">
    <li><b>Im Namen einer Person:</b> jeder Agent hat höchstens die Rechte seiner Person und ist in Dokumenten als „Agent für …“ sichtbar.</li>
    <li><b>Geteilte Apps nutzen die Rechte der Betrachtenden</b>, nicht die der Erstellenden. Tool-Zugriff einer App wird einmal erlaubt, jede Änderung einzeln bestätigt.</li>
    <li><b>Keine Geheimnisse beim Agenten:</b> Zugänge liegen beim Server. Apps laufen abgeschottet, ohne Netzwerk nach außen.</li>
    <li><b>Protokoll:</b> jede ändernde Aktion von Agenten und Apps wird festgehalten (Startseite und Versionen-Leiste im Dokument).</li>
    <li><b>Entziehen:</b> Zugriffe und Schlüssel jederzeit auf der Startseite unter „Zugriffe in deinem Namen“.</li>
  </ul></div></section>
</main>`)
}

// ---------- Änderungsprotokoll ----------
const ART = { neu: 'Neu', besser: 'Besser', behoben: 'Behoben' }
const NEU_PAGE = 10
// Seitenweise: ?seite=N zeigt die neuesten N×10 Einträge (geht ohne Skript); mit Skript werden ältere angehängt.
// Liste der Änderungen eines Eintrags, auch für das Popover (server/neuigkeiten.js)
export const punkte = e => `<ul>${e.punkte.map(([a, t]) => `<li><span class="badge chg-${esc(a)}">${ART[a] || esc(a)}</span> ${esc(t)}</li>`).join('')}</ul>`
export const changelog = ({ me, seite = 1 }) => { const n = Math.max(1, Math.min(Math.ceil(CHANGELOG.length / NEU_PAGE) || 1, parseInt(seite, 10) || 1)); const shown = CHANGELOG.slice(0, n * NEU_PAGE); const more = CHANGELOG.length > shown.length; return layout('Was ist neu', `${top(me)}
<main class="help">
  <div class="hero"><span class="badge">Änderungen</span><h1>Was ist neu</h1><p class="muted">Was sich am CollabHub geändert hat, neueste zuerst.</p></div>
  <div id="changes">${shown.map((e, i) => `<section class="card changes" id="e${i + 1}">
    <h2>${esc(e.titel)} ${e.version ? `<span class="badge">${esc(e.version)}</span> ` : ''}<span class="muted small">${esc(new Date(e.datum + 'T12:00:00Z').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }))}</span></h2>
    ${punkte(e)}
    ${(e.medien || []).map(medium).join('')}
  </section>`).join('')}</div>
  ${more ? `<p class="more-neu"><a class="btn" id="older" href="/neu?seite=${n + 1}#e${shown.length + 1}">Ältere laden</a> <span class="muted small">${shown.length} von ${CHANGELOG.length}</span></p>` : ''}
</main>
<script nonce="${NONCE}">(()=>{const a=document.getElementById('older');if(!a)return;a.onclick=async ev=>{ev.preventDefault();a.setAttribute('aria-busy','true');try{const r=await fetch(a.href);const d=new DOMParser().parseFromString(await r.text(),'text/html');const box=document.getElementById('changes');const have=box.children.length;const neu=[...d.querySelectorAll('#changes > section')].slice(have);for(const sct of neu)box.appendChild(document.adoptNode(sct));const na=d.getElementById('older');if(na){a.href=na.getAttribute('href');a.nextElementSibling.textContent=na.nextElementSibling.textContent}else a.parentNode.remove();history.replaceState(null,'',new URL(a.href||location.href).pathname+'?seite='+Math.ceil(box.children.length/10));if(neu[0])neu[0].querySelector('h2').focus?.()}catch{location.href=a.href}a.removeAttribute('aria-busy')}})()</script>
<script nonce="${NONCE}">if (matchMedia('(prefers-reduced-motion: reduce)').matches) for (const v of document.querySelectorAll('.chg-media video')) { v.pause(); v.controls = true }</script>`) }
// Bild oder kurzer Clip zu einem Eintrag, passend zu hell/dunkel
export function medium (m) {
  const src = f => `/static/neu/${encodeURIComponent(f)}?v=${V}`
  if (/\.mp4$/.test(m.hell)) {
    const vid = (f, cls) => `<video class="${cls}" src="${src(f)}" autoplay muted loop playsinline preload="metadata" aria-label="${esc(m.alt)}"></video>`
    return `<figure class="chg-media">${m.dunkel ? vid(m.hell, 'only-light') + vid(m.dunkel, 'only-dark') : vid(m.hell, '')}<figcaption class="muted small">${esc(m.alt)}</figcaption></figure>`
  }
  return `<figure class="chg-media"><picture>${m.dunkel ? `<source srcset="${src(m.dunkel)}" media="(prefers-color-scheme: dark)">` : ''}<img src="${src(m.hell)}" alt="${esc(m.alt)}" loading="lazy"></picture><figcaption class="muted small">${esc(m.alt)}</figcaption></figure>`
}

// Sicherheit und Löschung: Kurzfassung für alle; die Langfassung liegt im Repository (docs/).
const REPO = 'https://github.com/janrenz/collabhub/blob/main'
export function security ({ me }) {
  const li = items => `<ul>${items.map(t => `<li>${t}</li>`).join('')}</ul>`
  return layout('Sicherheit und Löschung', `${top(me)}
<main class="legal-page">
  <h1>Sicherheit und Löschung</h1>
  <p class="muted">Kurzfassung. Die ausführlichen Fassungen stehen im öffentlichen Code: <a href="${REPO}/docs/SICHERHEIT.md" rel="noopener">Sicherheitskonzept</a> und <a href="${REPO}/docs/LOESCHKONZEPT.md" rel="noopener">Löschkonzept</a>.</p>
  <section id="sicherheit" class="card">
    <h2>Sicherheit</h2>
    ${li([
      'Anmeldung über Microsoft oder Einmal-Links, kein Passwortspeicher. Sitzungen, Schlüssel und Tokens liegen nur als Hash vor.',
      'Agenten arbeiten immer im Namen einer Person und nur mit ihren Rechten. Du siehst und entziehst ihre Zugriffe unter „Agenten“; jede Änderung durch Agenten steht im Protokoll.',
      'Apps laufen abgeschottet in einer Sandbox ohne Zugriff auf deine Anmeldung.',
      'Der Druckdienst für PDFs ist nicht aus dem Internet erreichbar und sieht nur die eine Einheit, die gerade gedruckt wird.',
      'Der PDF-Dienst für alle anderen Arten sieht nur das eine Asset, das gerade umgewandelt wird, speichert nichts und kommt nicht ins Internet.',
      'Sicherheits-Updates der verwendeten Bibliotheken werden automatisch eingespielt, getestet und ausgerollt. Zusätzlich prüfen automatische Scans Code, Abhängigkeiten und Container jede Woche.'
    ])}
    <p class="small">Lücke gefunden? Bitte vertraulich melden: <a href="https://github.com/janrenz/collabhub/security/advisories/new" rel="noopener">Sicherheitslücke melden</a>, nicht als öffentliches Issue.</p>
  </section>
  <section id="loeschen" class="card">
    <h2>Löschung</h2>
    ${li([
      'Löschst du ein Dokument, gehen sofort mit: alle Versionen, App-Daten, Vorschau und öffentlicher Link.',
      'Dein Konto löschst du selbst unter <a href="/agenten#konto">Agenten → Konto löschen</a>. Dabei gehen deine eigenen Dokumente, deine Agenten-Zugänge und deine App-Daten. Was du in Dokumenten anderer geschrieben hast, bleibt dort; dein Name verschwindet aus deren Versionsliste.',
      'Sitzungen enden nach 30 Tagen, Agenten-Zugriffe nach 90 Tagen ohne Erneuerung, Schlüssel nach einem Jahr.',
      'Täglich automatisch: abgelaufene öffentliche Links und nicht mehr verwendete Bilder werden entfernt, Protokolleinträge nach einem Jahr.',
      'Lesen wird nicht protokolliert. KI-Aufrufe aus Apps werden nicht gespeichert.'
    ])}
  </section>
  ${LEGAL.length ? `<p class="small">${LEGAL.map(([t, u]) => `<a href="${esc(u)}" rel="noopener">${t}</a>`).join(' · ')}</p>` : ''}
</main>`)
}

// Nostr-Schlüssel mit dem Konto oder einem eigenen Agenten verbinden (Buzz-Plugins)
export const nostrConnect = ({ me, r, pubkey, linked }) => layout('Nostr-Schlüssel verbinden', `${top(me)}
<main class="narrow"><div class="card">
  <h1>Nostr-Schlüssel verbinden</h1>
  <p>Ein Buzz-Plugin möchte sich mit diesem Schlüssel bei CollabHub anmelden:</p>
  <pre><code>${esc(pubkey)}</code></pre>
  ${linked ? '<p class="notice small">Dieser Schlüssel ist schon mit einem Konto verbunden. Bestätigst du, gehört er danach zu dir.</p>' : ''}
  <div class="notice warn">${icon('warnung')}<div><b>Verbinde nur, was du selbst oder dein eigener Agent gerade gestartet hat.</b>
    <p>Hat dir eine andere Person diesen Link geschickt? Dann nicht verbinden. Sie bekäme sonst Zugriff auf dein Konto und alles, was du darin sehen und ändern kannst.</p></div></div>
  <p class="small">Wer diesen Schlüssel hat, arbeitet danach in deinem Namen oder als dein Agent. Trennen kannst du ihn jederzeit unter <a href="/agenten#nostr">Agenten und Geräte</a>.</p>
  <form method="post" action="/nostr/verbinden">
    <input type="hidden" name="r" value="${esc(r)}">
    <fieldset class="nostr-als"><legend class="small">Der Schlüssel gehört</legend>
      <label><input type="radio" name="als" value="ich" checked> mir (${esc(me.name)})</label>
      <label><input type="radio" name="als" value="agent" id="als-agent"> meinem Agenten</label>
      <label class="nostr-agent" for="nostr-agent-name">Name des Agenten<input id="nostr-agent-name" name="agent" maxlength="60" placeholder="z. B. Infra"></label>
    </fieldset>
    <p><button class="btn primary">Verbinden</button> <a class="btn ghost" href="/">Abbrechen</a></p>
  </form>
</div></main>`)
