// Bausteine für den Editor-Kopf, die mehrere Arten brauchen (design/redesign-v2)
import { icon } from '../shared/icons.js'
import { KLASSEN, KLASSEN_INFO, klasseOf, klasseText, skalaHtml } from '../shared/klassifizierung.js'

// „Präsentieren“ mit Auswahl daneben. referent leer: ohne zweites Fenster (eingebettet)
export const praesentierKnopf = ({ start, anfang, referent }) => `<span class="split"><button type="button" class="btn primary" id="${start}" title="Präsentieren ab dieser Folie">${icon('play', 18)}<span class="ek-text">Präsentieren</span></button><details class="dropdown"><summary class="btn primary" title="Weitere Arten zu präsentieren" aria-label="Weitere Arten zu präsentieren">${icon('chev', 16)}</summary><div class="dropdown-menu mzeilen"><button type="button" data-start="${start}">${icon('play')}<span><b>Ab dieser Folie</b><small>Taste F5</small></span></button><button type="button" id="${anfang}">${icon('slides')}<span><b>Von Anfang an</b><small>Umschalt und F5</small></span></button>${referent ? `<button type="button" id="${referent}">${icon('slides')}<span><b>Mit Referentenansicht</b><small>Notizen, nächste Folie und Zeit</small></span></button>` : ''}</div></details></span>`

// Klassifizierung (Folien und Präsentation): Stufe als Knopf im Kopf, Auswahl im Dialog
export const klasseInhalt = v => klasseOf(v) ? `${skalaHtml(v)}<span>${klasseText(v)}</span>` : `${icon('shield', 16)}<span>Klassifizieren</span>`
export function klasseDialog (work, jetzt, setze) {
  const dlg = document.createElement('dialog')
  dlg.className = 'outline-dlg klasse-dlg'
  dlg.setAttribute('aria-labelledby', 'klasse-t')
  const wahl = (k, l, info) => `<label class="klasse-wahl"><input type="radio" name="klasse" value="${k}"${k === klasseOf(jetzt) ? ' checked' : ''}><span><b>${l}</b><span class="muted small">${info}</span></span>${k ? skalaHtml(k) : ''}</label>`
  dlg.innerHTML = `<form method="dialog" class="stack"><h2 id="klasse-t">Klassifizierung</h2><p class="muted small">Gilt für alle Folien, auch in PowerPoint und PDF. Es ist nur eine Kennzeichnung: Wer das Deck öffnen darf, regelst du unter „Teilen“.</p>
    ${wahl('', 'Keine Kennzeichnung', 'Auf den Folien steht keine Einstufung.')}${Object.entries(KLASSEN).map(([k, l]) => wahl(k, l, KLASSEN_INFO[k])).join('')}
    <div class="row"><span class="spacer"></span><button class="btn ghost small" value="">Abbrechen</button><button class="btn primary small" value="ok">Übernehmen</button></div></form>`
  dlg.addEventListener('close', () => {
    const v = dlg.querySelector('input:checked')?.value ?? ''
    if (dlg.returnValue === 'ok' && v !== klasseOf(jetzt)) setze(v)
    dlg.remove()
  })
  const root = work.getRootNode()
  ;(root instanceof ShadowRoot ? root : document.body).append(dlg)
  dlg.showModal(); dlg.querySelector('input:checked')?.focus()
}
// Chip an seinen Platz setzen (Kopf; eingebettet ohne diesen Kopf: vor die Werkzeuge). Liefert { zeige, oeffne }
export function klasseChip (ctx, { hole, setze, nurLesen = false }) {
  let platz = ctx.klasse
  if (!platz) { platz = document.createElement('span'); platz.className = 'ek-klasse'; ctx.tools.prepend(platz) }
  else {
    // Schmal ist im Kopf kein Platz: dann steht der Knopf in der Zeile „Folie 7 von 12“ über der Folie
    const heim = platz.parentNode; const nach = platz.nextSibling
    const schmal = matchMedia('(max-width: 759px)')
    const setzen = () => { const zeile = ctx.work.querySelector('.folienzeile'); if (schmal.matches && zeile) zeile.append(platz); else heim.insertBefore(platz, nach) }
    schmal.addEventListener('change', setzen); setzen()
  }
  const oeffne = () => klasseDialog(ctx.work, hole(), setze)
  platz.onclick = e => { if (e.target.closest('button')) oeffne() }
  let war = null
  const zeige = () => {
    const v = klasseOf(hole())
    if (v === war) return
    war = v
    if (nurLesen) { platz.innerHTML = v ? `<span class="klasse-chip" title="Klassifizierung">${klasseInhalt(v)}</span>` : ''; return }
    if (!platz.firstChild) platz.innerHTML = '<button type="button" class="klasse-chip" aria-haspopup="dialog"></button>'
    const b = platz.firstChild
    b.innerHTML = `${klasseInhalt(v)}${icon('chev', 16)}`
    b.title = v ? 'Klassifizierung ändern' : 'Vertraulichkeit der Folien kennzeichnen'
    b.setAttribute('aria-label', v ? `Klassifizierung: ${klasseText(v)}` : 'Klassifizieren')
  }
  zeige()
  return { zeige, oeffne }
}
