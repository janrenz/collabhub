// Willkommen beim ersten Anmelden (design/einstieg-v5): drei kurze Schritte über der Startseite, jederzeit zu überspringen.
// Geschlossen gilt als gesehen (POST /willkommen/gesehen). In der Hilfe lässt es sich wieder öffnen (/?willkommen=1).
import { NONCE } from './csp.js'
import { icon, kindTile } from '../shared/icons.js'

const balken = (x, y, w, farbe = 'var(--border)', h = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${farbe}"/>`
const BILD_ARTEN = `<svg viewBox="0 0 480 176"><rect x="34.5" y="44.5" width="150" height="102" rx="8" fill="var(--panel)" stroke="var(--border)"/><path d="M35 60V52.5a7.5 7.5 0 0 1 7.5-7.5h134a7.5 7.5 0 0 1 7.5 7.5V60z" fill="var(--main-10)"/><path d="M35 60h149M35 73h149M35 86h149M35 99h149M35 112h149M35 125h149M102 45v101" stroke="var(--border)"/>${[64, 77, 90, 103, 116, 129].map((y, i) => balken(44, y, [42, 38, 34, 30, 28, 24][i]) + balken(114, y, 12)).join('')}
  <rect x="300" y="44" width="146" height="103" rx="8" fill="var(--text)"/>${balken(326, 74, 68, 'var(--panel)', 9)}${balken(326, 90, 32, 'var(--border-strong)')}
  <rect x="152.5" y="26.5" width="175" height="127" rx="8" fill="var(--panel)" stroke="var(--border)"/>${balken(167, 41, 81, 'var(--text)', 8)}${[[58, 140], [67, 130], [77, 136], [86, 66], [105, 118], [115, 96], [125, 110]].map(([y, w]) => balken(167, y, w)).join('')}</svg>`
const BILD_PROJEKT = `<div class="wk-karte"><div class="wk-reihe"><span class="ktile">${icon('folder')}</span><b>Projektwoche Wasser</b></div><div class="wk-reihe">${['text', 'sheet', 'board'].map(k => kindTile(k)).join('')}<span class="spacer"></span><span class="wk-av">MA</span><span class="wk-av">JP</span><span class="wk-av">LH</span></div></div>`
const BILD_AGENT = `<div class="wk-karte"><b>Elternbrief Projektwoche</b><p>Liebe Eltern, vom 18. bis 22. Januar …</p><span class="wk-agent"><span class="ktile agent">${icon('sparkle', 16)}</span>Dein Agent schreibt mit</span></div>`
const hilfe = href => `<a class="wk-link" href="${href}" target="_blank" rel="noopener">${icon('help')} Kurz erklärt in der Hilfe</a>`
const SCHRITTE = [
  [BILD_ARTEN, 'Willkommen bei CollabHub', 'Hier schreibt ihr Texte, füllt Tabellen und gestaltet Präsentationen. Alle arbeiten gleichzeitig daran, und gespeichert wird von allein.', hilfe('/hilfe')],
  [BILD_PROJEKT, 'Projekte halten alles zusammen', 'Ein Projekt sammelt Assets und Menschen zu einem Thema. Zuerst siehst nur du es. Danach lädst du ein, wen du brauchst.', hilfe('/hilfe/projekte')],
  [BILD_AGENT, 'Dein KI-Agent kann mitarbeiten', 'Verbinde zum Beispiel Claude oder ChatGPT. Der Agent sieht nur, was du siehst. Das ist freiwillig und geht auch später.', `<a class="wk-link" href="/los" data-gesehen>${icon('sparkle')} Agent jetzt verbinden</a>`]
]
const n = SCHRITTE.length
export const willkommen = () => `<dialog id="willkommen" class="dlg wk" aria-labelledby="wk-0">${SCHRITTE.map(([bild], i) => `<div class="wk-bild" aria-hidden="true" data-s="${i}"${i ? ' hidden' : ''}>${bild}</div>`).join('')}
  <div class="wk-text">${SCHRITTE.map(([, titel, text, link], i) => `<section${i ? ' data-aus' : ''}><div class="wk-stand">${SCHRITTE.map((_, k) => `<i${k === i ? ' class="da"' : ''}></i>`).join('')}<span>${i + 1} von ${n}</span></div><h2 id="wk-${i}" tabindex="-1">${titel}</h2><p>${text}</p>${link}</section>`).join('')}</div>
  <div class="wk-fuss"><button type="button" class="btn ghost" data-wk="zu">Überspringen</button><a class="btn ghost" href="/hilfe" target="_blank" rel="noopener" hidden>Hilfe öffnen</a><button type="button" class="btn" data-wk="-1" hidden>Zurück</button><button type="button" class="btn primary" data-wk="1">Weiter</button></div></dialog>
<script nonce="${NONCE}">(()=>{const d=document.getElementById('willkommen');if(!d||document.querySelector('dialog[open]'))return
const [skip,hilfe,zur,vor]=d.querySelector('.wk-fuss').children,N=${n};let i=0,da=false
const zeig=n=>{if(n<0)return;if(n>=N)return d.close();i=n;for(const e of d.querySelectorAll('[data-s]'))e.hidden=Number(e.dataset.s)!==i;d.querySelectorAll('section').forEach((e,k)=>e.toggleAttribute('data-aus',k!==i));const ende=i===N-1;skip.hidden=ende;hilfe.hidden=!ende;zur.hidden=!i;vor.textContent=ende?'Los geht’s':'Weiter';d.setAttribute('aria-labelledby','wk-'+i);d.querySelector('.wk-text').scrollTop=0;document.getElementById('wk-'+i).focus()}
const gesehen=()=>{if(da)return;da=true;fetch('/willkommen/gesehen',{method:'POST',keepalive:true}).catch(()=>{})}
d.addEventListener('click',e=>{if(e.target.closest('[data-gesehen]'))return gesehen();const b=e.target.closest('[data-wk]');if(b)b.dataset.wk==='zu'?d.close():zeig(i+Number(b.dataset.wk))})
d.addEventListener('close',gesehen)
const u=new URL(location.href);if(u.searchParams.has('willkommen')){u.searchParams.delete('willkommen');history.replaceState(null,'',u)}
d.showModal();zeig(0)})()</script>`
