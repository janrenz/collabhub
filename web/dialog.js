// Kleiner Dialog mit Feldern: frage({ titel, felder: [{ name, label, wert, info, mehr, mono, platz }], vorschau }) → Werte oder null
import { icon } from '../shared/icons.js'
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
let nr = 0
export function frage (root, { titel, felder, vorschau, ok = 'Übernehmen' }, base) {
  return new Promise(resolve => {
    const id = `fr${++nr}`; const dlg = document.createElement('dialog')
    dlg.className = 'dlg frage'; dlg.setAttribute('aria-labelledby', id)
    dlg.innerHTML = `<form method="dialog"><div class="fb-kopf"><h2 id="${id}">${esc(titel)}</h2><button type="button" class="ibtn" data-zu aria-label="Schließen">${icon('x', 22)}</button></div>
      ${felder.map((f, i) => `<label for="${id}-${i}">${esc(f.label)}</label>${f.mehr ? `<textarea id="${id}-${i}" name="${f.name}" rows="6" ${f.mono ? 'class="mono" spellcheck="false" autocapitalize="off"' : ''} ${f.info ? `aria-describedby="${id}-${i}i"` : ''}>${esc('\n' + f.wert)}</textarea>` : `<input id="${id}-${i}" name="${f.name}" value="${esc(f.wert)}" autocomplete="off" ${f.platz ? `placeholder="${esc(f.platz)}"` : ''} ${f.mono ? 'class="mono" spellcheck="false" autocapitalize="off"' : ''} ${f.info ? `aria-describedby="${id}-${i}i"` : ''}>`}${f.info ? `<p class="small muted" id="${id}-${i}i">${esc(f.info)}</p>` : ''}`).join('')}
      ${vorschau ? '<div class="frage-schau md" role="group" aria-label="Vorschau"></div>' : ''}
      <div class="frage-fuss"><button type="button" class="btn ghost" data-zu>Abbrechen</button><button class="btn primary">${esc(ok)}</button></div></form>`
    const form = dlg.firstChild; const werte = () => Object.fromEntries(felder.map(f => [f.name, form.elements[f.name].value]))
    let erg = null; let t = 0
    const zeige = () => { if (vorschau) vorschau(dlg.querySelector('.frage-schau'), werte(), base) }
    form.addEventListener('submit', e => { e.preventDefault(); erg = werte(); dlg.close() })
    form.addEventListener('input', () => { clearTimeout(t); t = setTimeout(zeige, 250) })
    form.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); form.requestSubmit() } })
    dlg.addEventListener('click', e => { if (e.target.closest('[data-zu]')) dlg.close() })
    dlg.addEventListener('close', () => { clearTimeout(t); dlg.remove(); resolve(erg) })
    ;(root instanceof ShadowRoot ? root : document.body).append(dlg)
    dlg.showModal(); zeige()
    const erstes = felder.findIndex(f => f.fokus && felder[0].wert); const el = form.elements[felder[Math.max(0, erstes)].name]
    el.focus(); el.select()
  })
}
