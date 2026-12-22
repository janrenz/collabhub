// App (generisches Artefakt): HTML-Code in Y.Text 'md', läuft abgeschottet im iframe (sandbox ohne same-origin).
// Schnittstelle in der App: window.collabhub (siehe BRIDGE; window.werkzeuge bleibt als Alias für ältere Apps). Alles läuft über postMessage an diese Seite.
import { icon } from '../../shared/icons.js'
import { EditorView, basicSetup } from 'codemirror'
import { DEFAULT_POLICY, READ_TOOLS, toolBlocked } from '../../shared/policy.js'
import { html } from '@codemirror/lang-html'
import { EditorState } from '@codemirror/state'
import { yCollab } from 'y-codemirror.next'
import { editorTheme } from './text.js'
import { api, esc, store } from '../core.js'
import { cspFor, SANDBOX_FLAGS } from '../../shared/sandbox.js'

export const VIEWS = [['code', 'Code'], ['split', 'Beides'], ['run', 'App']]
export const NARROW_VIEW = 'run'
// Wer die App nicht besitzt, will sie benutzen, nicht den Code lesen
export const defaultView = cfg => cfg.isOwner ? 'split' : 'run'
const READ_ONLY = new Set(READ_TOOLS)

// Wird vor den App-Code gesetzt und läuft als erstes Skript im Dokument. Es baut einen eigenen MessageChannel
// und gibt dem Host einen Port. Nur über diesen Port spricht der Host mit der App: Navigiert die App weg,
// hat die neue Seite den Port nicht und bekommt keine Antworten, Daten oder Werkzeuge.
const BRIDGE = `<script>(()=>{let n=0;const w=new Map(),L=new Set();const ch=new MessageChannel(),port=ch.port1;
parent.postMessage({wk:1,hello:1},'*',[ch.port2]);
addEventListener('pagehide',()=>{try{port.postMessage({op:'leaving'})}catch(x){}});
const call=(op,args)=>new Promise((ok,no)=>{const id=++n;w.set(id,{ok,no});port.postMessage({id,op,args})});
port.onmessage=e=>{const d=e.data||{};
if(d.change){for(const f of L)try{f(d.change.key,d.change.value)}catch(x){console.error(x)}return}
const p=w.get(d.id);if(!p)return;w.delete(d.id);d.error?p.no(new Error(d.error)):p.ok(d.result)};
const api={get:k=>call('get',{k}),set:(k,v)=>call('set',{k,v}),delete:k=>call('del',{k}),keys:()=>call('keys',{}),
entries:p=>call('entries',{p}),onChange:f=>{L.add(f);return()=>L.delete(f)},me:()=>call('me',{}),open:id=>call('open',{id}),
mine:{get:k=>call('mine.get',{k}),set:(k,v)=>call('mine.set',{k,v})},
llm:{complete:o=>call('llm',typeof o==='string'?{prompt:o}:o)},
tools:{list:()=>call('tools.list',{}),call:(name,args)=>call('tools.call',{name,args:args||{}})}};
Object.freeze(api.mine);Object.freeze(api.llm);Object.freeze(api.tools);Object.freeze(api);
window.collabhub=api;window.werkzeuge=api;window.claude=window.claude||{complete:p=>api.llm.complete(p)};
addEventListener('error',e=>port.postMessage({op:'log',args:{level:'error',msg:String(e.message)}}));
addEventListener('unhandledrejection',e=>port.postMessage({op:'log',args:{level:'error',msg:String(e.reason&&e.reason.message||e.reason)}}));
const snap=()=>{try{const b=document.body;if(!b)return;const c=b.cloneNode(true);const src=b.querySelectorAll('canvas'),dst=c.querySelectorAll('canvas');
src.forEach((cv,i)=>{try{const k=Math.min(1,600/(cv.width||1)),t=document.createElement('canvas');t.width=Math.max(1,cv.width*k|0);t.height=Math.max(1,cv.height*k|0);t.getContext('2d').drawImage(cv,0,0,t.width,t.height);
const im=document.createElement('img');im.src=t.toDataURL('image/png');im.style.cssText='width:'+cv.clientWidth+'px;height:'+cv.clientHeight+'px';dst[i].replaceWith(im)}catch(x){}});
c.querySelectorAll('script,iframe,object,embed,link').forEach(n=>n.remove());
b.querySelectorAll('input,textarea,select').forEach((n,i)=>{const m=c.querySelectorAll('input,textarea,select')[i];if(m&&n.type!=='password'){m.setAttribute('value',n.value);if(n.tagName==='TEXTAREA')m.textContent=n.value}});
const css=[...document.querySelectorAll('style')].map(s=>s.textContent).join('\\n');
const html=new XMLSerializer().serializeToString(c);if(html.length+css.length>500000)return;
port.postMessage({op:'snap',args:{html,css,w:innerWidth,h:innerHeight}})}catch(x){}};
addEventListener('load',()=>setTimeout(snap,1800));})()</script>`

export function wrapApp (code, media = '') {
  const head = `<meta http-equiv="Content-Security-Policy" content="${cspFor(media)}"><meta charset="utf-8">${BRIDGE}`
  const m = /^\s*<!doctype[^>]*>/i.exec(code)
  return m ? m[0] + head + code.slice(m[0].length) : head + code
}
export const declaredTools = code => {
  const m = /<meta\s+name=["'](?:collabhub|werkzeuge)-tools["']\s+content=["']([^"']*)["']/i.exec(code)
  return m ? m[1].split(/[\s,]+/).filter(Boolean) : []
}

// SHA-256 des App-Codes (für die Zustimmung); ohne WebCrypto (unsicherer Kontext) ein Zeichen, das nie passt
function sha (text) {
  if (!globalThis.crypto?.subtle) return Promise.resolve(`unsicher-${Math.random()}`)
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''))
}

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const policy = { ...DEFAULT_POLICY, ...(cfg.policy || {}) }
  const ytext = conn.ydoc.getText('md')
  const data = conn.ydoc.getMap('data')
  work.classList.add('split-work', 'app-work')
  work.innerHTML = `<div class="pane editor-pane"></div>
    <div class="pane run-pane"><div class="gate" id="gate" hidden></div><div class="applog small" id="applog" hidden></div><iframe id="frame" title="App" sandbox="${SANDBOX_FLAGS}" allow="clipboard-write *; fullscreen *"></iframe></div>`
  const [edEl, runEl] = work.children
  let frame = runEl.querySelector('#frame')
  const gate = runEl.querySelector('#gate')
  const log = runEl.querySelector('#applog')
  if (ctx.zeile) ctx.tools.innerHTML = `<button type="button" class="btn ghost" id="reload" title="App neu starten">${icon('refresh')}<span class="nur-breit">Neu starten</span></button>`
  else ctx.tools.innerHTML = `<button class="btn small" id="reload" title="App neu starten">↻</button><a class="btn small" href="${cfg.embed ? (cfg.base || '') : ''}/d/${encodeURIComponent(cfg.docId)}/export.html" target="_blank" rel="noopener" title="App als HTML-Datei herunterladen (ohne gespeicherte Daten), z. B. zum Importieren in einem anderen Konto">↓ HTML</a>`
  const view = new EditorView({
    parent: edEl,
    state: EditorState.create({ doc: ytext.toString(), extensions: [basicSetup, html(), EditorView.lineWrapping, EditorView.contentAttributes.of({ 'aria-label': 'App-Code (HTML)' }), editorTheme, yCollab(ytext, conn.awareness)] })
  })

  let last = null
  let timer = 0
  let lastSnap = 0
  // Verbindung zur laufenden App: genau ein Port je Start (siehe BRIDGE)
  let port = null; let hello = false; let loads = 0; let strikes = 0
  const media = `${cfg.embed ? (cfg.base || '') : location.origin}/media/`
  const send = msg => { try { port?.postMessage(msg) } catch {} }
  const showLog = msg => { log.hidden = false; log.textContent = msg }
  const run = (force, restart) => {
    if (!force && !conn.provider.synced) return // erst nach dem Laden starten, nicht mit leerem Code
    const code = ytext.toString()
    if (!force && code === last) return
    last = code
    log.hidden = true; log.textContent = ''
    port?.close(); port = null; hello = false; loads = 0
    if (force && !restart) strikes = 0
    load(wrapApp(code, media))
  }
  // Die App hat eine andere Seite geladen (Wegnavigieren = möglicher Datenabfluss): Verbindung kappen, neu starten
  function navigated () {
    port?.close(); port = null
    strikes++
    if (strikes > 2) { last = null; load('<meta charset="utf-8"><p style="font:14px system-ui;padding:16px">Angehalten.</p>'); showLog('Die App versucht immer wieder, eine andere Seite zu laden. Sie ist angehalten; ↻ startet sie neu.'); return }
    run(true, true)
    showLog('Die App wollte eine andere Seite laden. Das ist nicht erlaubt, darum wurde sie neu gestartet.')
  }
  // Jedes Mal ein frisches iframe: WebKit (Safari, Buzz) zeigt sonst manchmal eine leere Seite,
  // wenn srcdoc kurz hintereinander zweimal gesetzt wird. Ein neues iframe hat auch ein neues Fenster,
  // Nachrichten des alten werden dadurch ignoriert.
  // Im Hub läuft die App auf der Sandbox-Seite (/sandbox, strenge Regeln als HTTP-Kopfzeilen, eigener Ursprung);
  // eingebettet (MCP App in fremden Oberflächen) als srcdoc, weil die einbettende Seite fremde Rahmen oft sperrt.
  const loader = cfg.embed ? null : (cfg.sandbox || '/sandbox')
  function load (html) {
    const fresh = frame.cloneNode(false)
    fresh.removeAttribute('src'); fresh.removeAttribute('srcdoc')
    if (loader) {
      let sent = false
      fresh.src = loader
      fresh.addEventListener('load', () => { if (fresh === frame && !sent) { sent = true; fresh.contentWindow?.postMessage({ wk: 1, code: html }, '*') } })
    } else {
      fresh.srcdoc = html
      fresh.addEventListener('load', () => { if (fresh === frame && ++loads > 1) navigated() })
    }
    frame.replaceWith(fresh)
    frame = fresh
  }
  ytext.observe(() => { clearTimeout(timer); timer = setTimeout(() => { if (work.dataset.view !== 'code') run() }, 700) })
  ctx.onView = v => { if (v !== 'code') run() }
  ctx.tools.querySelector('#reload').onclick = () => run(true)
  data.observe(ev => { for (const key of ev.keysChanged) send({ change: { key, value: data.get(key) ?? null } }) })

  // Zustimmung und Bestätigung in der Oberfläche des Hosts (nicht in der App)
  const ask = (html) => new Promise(resolve => {
    gate.innerHTML = html + '<div class="row"><button class="btn primary small" data-a="1">Erlauben</button><button class="btn ghost small" data-a="0">Ablehnen</button></div>'
    gate.hidden = false
    gate.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; gate.hidden = true; resolve(b.dataset.a === '1') }
  })
  // Zustimmung der Person, die die App benutzt: pro Werkzeug abwählbar, gespeichert pro Dokument, Werkzeugliste
  // und Code (SHA-256). Ändert jemand anderes (oder ein Agent) den Code, wird neu gefragt; eigene Änderungen
  // übernehmen die Zustimmung.
  const consentKey = () => `wk.consent3.${cfg.docId}`
  const usable = () => declaredTools(ytext.toString()).filter(t => !toolBlocked(policy, t))
  const readConsent = () => { try { return JSON.parse(store.get(consentKey()) || 'null') } catch { return null } }
  let codeHash = sha(ytext.toString())
  ytext.observe(ev => {
    const local = ev.transaction.local
    const prev = codeHash
    codeHash = sha(ytext.toString())
    if (local) Promise.all([prev, codeHash]).then(([a, b]) => { const c = readConsent(); if (c && c.hash === a) store.set(consentKey(), JSON.stringify({ ...c, hash: b })) })
  })
  async function consented (tools) {
    const c = readConsent()
    if (c && c.want === [...tools].sort().join(',') && c.hash === await codeHash) return c.allowed
    return null
  }
  async function consent (tools) {
    const have = await consented(tools)
    if (have) return have
    const allowed = await new Promise(resolve => {
      gate.innerHTML = `<b>Diese App möchte Werkzeuge in deinem Namen nutzen.</b> Wähle ab, was sie nicht darf:
        <div class="tool-checks">${tools.map(t => `<label class="check"><input type="checkbox" value="${esc(t)}" checked> <code>${esc(t)}</code> <span class="badge">${READ_TOOLS.includes(t) ? 'liest' : 'ändert'}</span></label>`).join('')}</div>
        <span class="muted small">Lesen geht danach ohne Rückfrage, jede Änderung bestätigst du einzeln. Zurücksetzen unter „Teilen“.</span>
        <div class="row"><button class="btn primary small" data-a="1">Auswahl erlauben</button><button class="btn ghost small" data-a="0">Nichts erlauben</button></div>`
      gate.hidden = false
      gate.onclick = e => {
        const b = e.target.closest('[data-a]'); if (!b) return
        gate.hidden = true
        resolve(b.dataset.a === '1' ? [...gate.querySelectorAll('input:checked')].map(i => i.value) : [])
      }
    })
    store.set(consentKey(), JSON.stringify({ want: [...tools].sort().join(','), allowed, hash: await codeHash }))
    return allowed
  }
  // KI-Aufrufe (Audit #9): einmal je App-Code fragen, denn Eingaben gehen an den KI-Anbieter
  const llmKey = () => `wk.consentllm.${cfg.docId}`
  let llmAsk = null
  async function llmConsent () {
    const h = await codeHash
    if (store.get(llmKey()) === h) return true
    if (store.get(llmKey()) === 'nein:' + h) return false
    llmAsk = llmAsk || new Promise(resolve => {
      gate.innerHTML = `<b>Diese App möchte KI nutzen.</b> Was sie dafür sendet (z. B. deine Eingaben), geht an den KI-Anbieter dieses Servers. Erlauben?
        <div class="row"><button class="btn primary small" data-a="1">KI erlauben</button><button class="btn ghost small" data-a="0">Nicht erlauben</button></div>`
      gate.hidden = false
      gate.onclick = e => {
        const b = e.target.closest('[data-a]'); if (!b) return
        gate.hidden = true
        const ok = b.dataset.a === '1'
        store.set(llmKey(), ok ? h : 'nein:' + h)
        resolve(ok)
      }
    }).finally(() => { llmAsk = null })
    return llmAsk
  }
  ctx.resetConsent = () => { store.set(consentKey(), ''); store.set(llmKey(), '') }

  const handlers = {
    get: ({ k }) => data.get(String(k)) ?? null,
    set: ({ k, v }) => { if (policy.shared === 'ro') throw new Error('Gemeinsamer Speicher ist für diese App nur lesbar.'); const s = JSON.stringify(v ?? null); if (s.length > 256 * 1024) throw new Error('Wert zu groß (max. 256 KB)'); data.set(String(k), JSON.parse(s)); return true },
    del: ({ k }) => { if (policy.shared === 'ro') throw new Error('Gemeinsamer Speicher ist für diese App nur lesbar.'); data.delete(String(k)); return true },
    keys: () => [...data.keys()],
    entries: ({ p }) => Object.fromEntries([...data.entries()].filter(([k]) => k.startsWith(String(p ?? '')))),
    me: () => ({ name: cfg.me.name, id: cfg.me.id, isOwner: !!cfg.isOwner }),
    // Nur Dokumente dieses Hubs öffnen (gleiche Herkunft), keine fremden Adressen
    open: ({ id }) => { const m = /(?:^|\/d\/)([a-f0-9]{8,32})(?:[/?#]|$)/.exec(String(id ?? '')); if (!m) throw new Error('Unbekanntes Dokument'); if (cfg.embed && cfg.host) cfg.host.openLink(`${cfg.base}/d/${m[1]}`); else location.href = `/d/${m[1]}`; return true },
    'mine.get': async ({ k }) => (await (await api(cfg, `/api/kv/${cfg.docId}?k=${encodeURIComponent(k)}`)).json()).value ?? null,
    'mine.set': async ({ k, v }) => { const r = await api(cfg, `/api/kv/${cfg.docId}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ k, v }) }); if (!r.ok) throw new Error((await r.json()).error); return true },
    llm: async (args) => { if (!(await llmConsent())) throw new Error('Du hast dieser App die KI nicht erlaubt.'); const r = await api(cfg, '/api/llm', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ ...args, doc: cfg.docId }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j.text },
    'tools.list': async () => { const u = usable(); const c = await consented(u); return c ? u.filter(t => c.includes(t)) : u },
    'tools.call': async ({ name, args }) => {
      const declared = declaredTools(ytext.toString())
      if (!declared.includes(name)) throw new Error(`Tool ${name} ist nicht in <meta name="collabhub-tools"> erklärt`)
      const blocked = toolBlocked(policy, name, args)
      if (blocked) throw new Error(blocked)
      if (!(await consent(usable())).includes(name)) throw new Error(`Du hast ${name} für diese App nicht erlaubt.`)
      if (!READ_ONLY.has(name) && !(await ask(`<b>Die App möchte ändern:</b> <code>${esc(name)}</code><pre>${esc(JSON.stringify(args, null, 1).slice(0, 600))}</pre>`))) throw new Error('Abgelehnt')
      const r = await api(cfg, '/api/tool', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ name, args, doc: cfg.docId }) })
      const j = await r.json()
      if (!r.ok || j.isError) throw new Error(j.error || j.text)
      try { return JSON.parse(j.text) } catch { return j.text }
    }
  }
  // Nur die erste Begrüßung je Start zählt; sie kommt immer von BRIDGE, dem ersten Skript im Dokument.
  addEventListener('message', e => {
    if (e.source !== frame.contentWindow) return
    const d = e.data || {}
    if (d.wk !== 1 || !d.hello) return
    if (hello || !e.ports?.[0]) { navigated(); return }
    hello = true
    port = e.ports[0]
    const mine = port
    port.onmessage = async ev => {
      if (mine !== port) return
      const m = ev.data || {}
      if (m.op === 'snap') {
        // Abbild für die Kachel: nur von der eigenen App, höchstens alle 30 s
        if (cfg.isOwner && !cfg.embed && Date.now() - lastSnap > 30e3 && typeof m.args?.html === 'string') {
          lastSnap = Date.now()
          api(cfg, `/d/${encodeURIComponent(cfg.docId)}/thumb`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(m.args) }).catch(() => {})
        }
        return
      }
      if (m.op === 'leaving') { if (mine === port) navigated(); return }
      if (m.op === 'log') { showLog(`Fehler in der App: ${String(m.args?.msg || '').slice(0, 500)}`); return }
      const fn = handlers[m.op]
      try {
        if (!fn) throw new Error(`Unbekannt: ${m.op}`)
        const result = await fn(m.args || {})
        try { mine.postMessage({ id: m.id, result }) } catch {}
      } catch (err) {
        try { mine.postMessage({ id: m.id, error: err.message }) } catch {}
      }
    }
  })
  conn.provider.on('sync', () => { if (work.dataset.view !== 'code') run() })
  ctx.reveal = q => { const i = ytext.toString().indexOf(q); if (i >= 0) { view.dispatch({ selection: { anchor: i, head: i + q.length }, scrollIntoView: true }); view.focus() } }
  ctx.initView()
}
