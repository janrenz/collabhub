// „Was ist neu“ als Popover auf der Startseite: alles, was seit der zuletzt gesehenen Version dazukam, als Diashow.
// Gemerkt wird je Person (person.neuBis), also gleich auf allen Geräten. Erst Schließen oder /neu gilt als gesehen.
import { save } from './store.js'
import { NONCE } from './csp.js'
import { CHANGELOG } from './changelog.js'
import { APP_VERSION, SEMVER, cmpVersion } from './version.js'
import { icon } from '../shared/icons.js'
import { esc, medium, punkte } from './pages.js'

// Wer schon vor dieser Funktion dabei war, hat keinen gemerkten Stand und beginnt hier
const START = '0.66.0'
export const MAX_FOLIEN = 8

export const seit = p => SEMVER.test(p?.neuBis || '') ? p.neuBis : START
export const neueEintraege = (p, liste = CHANGELOG) => liste.filter(e => e.version && cmpVersion(e.version, seit(p)) > 0)
// Merken geht nur vorwärts und nie über die laufende Version hinaus
export function gesehen (p, version = APP_VERSION) {
  if (!p || p.kind !== 'human' || !SEMVER.test(version) || cmpVersion(version, APP_VERSION) > 0) return false
  if (p.neuBis && cmpVersion(version, p.neuBis) <= 0) return false
  p.neuBis = version; save(); return true
}

const tag = d => new Date(d + 'T12:00:00Z').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })
export function popover (p, liste = CHANGELOG) {
  const alle = neueEintraege(p, liste)
  if (!alle.length) return ''
  const zeigen = alle.slice(0, MAX_FOLIEN); const rest = alle.length - zeigen.length
  const folie = (e, i) => `<section class="wn-folie" aria-labelledby="wn-${i}"${i ? ' hidden' : ''}>${(e.medien || []).slice(0, 1).map(medium).join('')}
      <h3 id="wn-${i}" tabindex="-1">${esc(e.titel)}</h3><p class="muted small">${esc(tag(e.datum))}, Version ${esc(e.version)}</p>${punkte(e)}</section>`
  const schluss = rest ? `<section class="wn-folie" aria-labelledby="wn-rest" hidden><h3 id="wn-rest" tabindex="-1">Und noch ${rest} ${rest === 1 ? 'ältere Änderung' : 'ältere Änderungen'}</h3><p>Die ganze Liste steht unter <a href="/neu">Was ist neu</a>. Du findest sie jederzeit im Menü hinter deinem Namen.</p></section>` : ''
  const n = zeigen.length + (rest ? 1 : 0)
  return `<dialog id="wasneu" class="dlg wn" aria-labelledby="wasneu-t" data-version="${esc(alle[0].version)}"><div class="dlg-kopf"><h2 id="wasneu-t">Neu seit deinem letzten Besuch</h2><button type="button" class="ibtn" data-zu aria-label="Schließen">${icon('x')}</button></div>
    <div class="wn-folien" tabindex="0" role="group" aria-label="Neuerungen">${zeigen.map(folie).join('')}${schluss}</div>
    <div class="wn-fuss"><a href="/neu">Alle Änderungen</a>${n > 1 ? `<span class="wn-stand muted small" role="status">1 von ${n}</span><button type="button" class="btn" data-wn="-1" hidden>Zurück</button>` : ''}<button type="button" class="btn primary" data-wn="1">${n > 1 ? 'Weiter' : 'Fertig'}</button></div></dialog>${SCRIPT}`
}
const SCRIPT = `<script nonce="${NONCE}">(()=>{const d=document.getElementById('wasneu');if(!d||document.querySelector('dialog[open]'))return
const f=[...d.querySelectorAll('.wn-folie')],z=d.querySelector('[data-wn="-1"]'),w=d.querySelector('[data-wn="1"]'),st=d.querySelector('.wn-stand'),ruhig=matchMedia('(prefers-reduced-motion: reduce)').matches;let i=0
const clips=()=>{for(const [k,s] of f.entries())for(const v of s.querySelectorAll('video')){if(k!==i||ruhig){v.pause();if(ruhig)v.controls=true}else v.play().catch(()=>{})}}
const zeig=(n,fokus)=>{if(n<0)return;if(n>=f.length)return d.close();i=n;f.forEach((s,k)=>{s.hidden=k!==i});if(st)st.textContent=(i+1)+' von '+f.length;if(z)z.hidden=!i;w.textContent=i===f.length-1?'Fertig':'Weiter';f[i].parentNode.scrollTop=0;clips();if(fokus)f[i].querySelector('h3').focus()}
d.addEventListener('click',e=>{if(e.target===d)return d.close();const b=e.target.closest('[data-wn]');if(b)zeig(i+Number(b.dataset.wn),true)})
d.addEventListener('keydown',e=>{if(e.target.closest('video')||e.metaKey||e.ctrlKey||e.altKey)return;if(e.key==='ArrowRight'&&i<f.length-1)zeig(i+1,true);else if(e.key==='ArrowLeft')zeig(i-1,true)})
d.addEventListener('close',()=>{fetch('/neu/gesehen',{method:'POST',keepalive:true,headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({version:d.dataset.version})}).catch(()=>{})})
d.showModal();zeig(0,true)})()</script>`
