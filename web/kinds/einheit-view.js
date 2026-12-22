// Lerneinheit ansehen: Fassung für Lernende (Aufgaben zum Prüfen) und für Lehrkräfte (mit Lösungen
// und Hinweisen). Wird im Editor (Vorschau) und auf öffentlichen Links genutzt.
import { marked } from 'marked'
import { clean } from '../purify.js'
import { icon } from '../../shared/icons.js'
import { TYPES, LAENDER, NIVEAUS, typeName, isTask, gaps } from '../../shared/lehrmodel.js'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const md = s => clean(marked.parse(String(s || '')))
const mdi = s => clean(marked.parseInline(String(s || '')))
const safeUrl = u => (/^https:\/\//i.test(String(u || '')) ? String(u) : '')
const HINWEIS = { didaktik: 'Didaktik', organisation: 'Organisation', differenzierung: 'Differenzierung', erwartungshorizont: 'Erwartungshorizont' }

// Stabile Mischung je Block (gleiche Reihenfolge bei jedem Zeichnen)
function shuffle (arr, seed) {
  let h = 2166136261
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const a = arr.map((x, i) => [x, i])
  for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]] }
  // Nie die Lösungsreihenfolge zeigen, wenn es anders geht
  if (a.length > 1 && a.every(([, i], k) => i === k)) a.push(a.shift())
  return a
}

const visible = (b, lk) => lk || (b.typ !== 'lehrkraft-hinweis' && b.fuer !== 'lehrkraft')

export function unitHtml (title, meta = {}, items = [], { lk = false } = {}) {
  const zielText = Object.fromEntries((meta.lernziele || []).map((z, i) => [z.id || 'z' + (i + 1), z.text]))
  const head = [meta.fach, meta.stufe ? `Klasse ${meta.stufe}` : '', LAENDER[meta.land] || '', meta.schulart, meta.dauer_minuten ? `${meta.dauer_minuten} Minuten` : ''].filter(Boolean)
  let out = `<header class="lu-head"><p class="lu-kicker">${esc(head.join(' · '))}</p><h1>${esc(title)}</h1>${meta.untertitel ? `<p class="lu-sub">${esc(meta.untertitel)}</p>` : ''}`
  const ziele = (meta.lernziele || []).filter(z => String(z?.text || '').trim())
  if (ziele.length) out += `<section class="lu-ziele"><h2>Das lernst du</h2><ul>${ziele.map(z => `<li>${esc(z.text)}</li>`).join('')}</ul></section>`
  out += '</header>'
  let n = 0; let open = false; let task = 0
  for (const it of items) {
    if (it._k === 'abschnitt') {
      if (open) out += '</section>'
      out += `<section class="lu-sec${it.zusatz ? ' zusatz' : ''}" data-sid="${esc(it.id)}"><h2>${it.zusatz ? '<span class="lu-tag">Weiter üben</span> ' : `<span class="lu-num">${++n}</span> `}${esc(it.titel || '')}</h2>`
      open = true; continue
    }
    if (!visible(it, lk)) continue
    if (isTask(it.typ)) task++
    out += blockHtml(it, { lk, nr: isTask(it.typ) ? task : 0, zielText })
  }
  if (open) out += '</section>'
  return out
}

function taskHead (b, nr, lk, zielText) {
  const chips = [b.niveau ? `<span class="lu-chip lv-${esc(b.niveau)}">${esc(NIVEAUS[b.niveau] || b.niveau)}</span>` : '', b.operator ? `<span class="lu-chip op">${esc(b.operator)}</span>` : '']
  if (lk && (b.ziele || []).length) chips.push(`<span class="lu-chip zl" title="${esc((b.ziele || []).map(z => zielText[z] || z).join(' · '))}">Ziel ${esc((b.ziele || []).join(', '))}</span>`)
  return `<div class="lu-task-h"><strong>Aufgabe ${nr}</strong>${chips.join('')}</div>${md(b.auftrag)}${(b.material || []).length ? `<p class="lu-muted">Material: ${esc(b.material.join(', '))}</p>` : ''}`
}
const hints = (b, lk) => (b.hilfen || []).length ? `<div class="lu-hints">${b.hilfen.map((h, i) => `<details${lk ? ' open' : ''}><summary>Hilfe ${i + 1}</summary>${mdi(h)}</details>`).join('')}</div>` : ''
const checkRow = '<div class="lu-check"><button type="button" class="btn small" data-lu="check">Prüfen</button><span class="lu-fb" role="status"></span></div>'
const lic = l => l && l.name ? `<span class="lu-lic">${esc([l.urheber, l.name, l.quelle].filter(Boolean).join(' · '))}</span>` : ''

function mediumHtml (m) {
  const url = safeUrl(m.url)
  if (!url) return `<div class="lu-ph">${esc(m.alt || m.bildunterschrift || 'Medium ohne https-Adresse')}</div>`
  const cap = m.bildunterschrift || (m.lizenz ? '' : '')
  const media = m.art === 'video' ? `<video controls preload="metadata" src="${esc(url)}"${safeUrl(m.poster) ? ` poster="${esc(m.poster)}"` : ''}></video>`
    : m.art === 'audio' ? `<audio controls preload="metadata" src="${esc(url)}"></audio>`
      : `<img src="${esc(url)}" alt="${esc(m.alt || '')}" loading="lazy" referrerpolicy="no-referrer">`
  return `<figure class="lu-fig">${media}${cap || m.lizenz ? `<figcaption>${esc(cap)} ${lic(m.lizenz)}</figcaption>` : ''}${m.transkript ? `<details><summary>Transkript</summary>${md(m.transkript)}</details>` : ''}</figure>`
}

export function blockHtml (b, { lk = false, nr = 0, zielText = {} } = {}) {
  const t = b.typ
  const id = esc(b.id)
  const L = (x) => (lk ? x : '')
  const wrap = (cls, inner, label) => `<div class="lu-b lu-${esc(t)} ${cls || ''}${b.fuer === 'lehrkraft' ? ' lu-lk' : ''}" data-bid="${id}">${label ? `<div class="lu-label">${label}</div>` : ''}${inner}</div>`
  if (!TYPES[t]) return ''
  switch (t) {
    case 'einstieg': return wrap('box', md(b.impuls) + (b.denkzeit_sekunden ? `<p class="lu-muted">Denkzeit: ${esc(b.denkzeit_sekunden)} Sekunden</p>` : ''), 'Einstieg')
    case 'text': return wrap('', md(b.text))
    case 'definition': return wrap('box', `<p><strong>${esc(b.begriff)}</strong></p>${md(b.erklaerung)}${(b.beispiele || []).length ? `<p class="lu-muted">Beispiele</p><ul>${b.beispiele.map(x => `<li>${mdi(x)}</li>`).join('')}</ul>` : ''}${b.abgrenzung ? `<p class="lu-muted">Abgrenzung</p>${md(b.abgrenzung)}` : ''}`, 'Definition')
    case 'merksatz': return wrap('merk', md(b.text), 'Merke')
    case 'loesungsbeispiel': return wrap('box', `${md(b.aufgabe)}${b.strategie ? `<p class="lu-muted">Strategie: ${esc(b.strategie)}</p>` : ''}<ol class="lu-steps">${(b.schritte || []).map(s => `<li>${md(s.text)}${s.warum ? `<p class="lu-muted">Warum? ${esc(s.warum)}</p>` : ''}</li>`).join('')}</ol><p><strong>Ergebnis:</strong> ${mdi(b.ergebnis)}</p>`, 'Lösungsbeispiel')
    case 'fehlvorstellung': return wrap('box', `<p class="lu-muted">Häufige Annahme</p><div class="lu-wrong">${md(b.annahme)}</div><p class="lu-muted">Richtig ist</p><div class="lu-right">${md(b.richtig)}</div><p class="lu-muted">Warum</p>${md(b.warum)}`, 'Vorsicht, Denkfalle')
    case 'medium': return wrap('', mediumHtml(b))
    case 'diagramm': return wrap('box', `<p>${esc(b.beschreibung)}</p><details><summary>Diagramm-Quelltext</summary><pre><code>${esc(b.quelle)}</code></pre></details>`, 'Diagramm')
    case 'formel': return wrap('', `<div class="lu-formula" aria-label="${esc(b.gesprochen)}"><code>${esc(b.latex)}</code></div><p class="lu-muted">${esc(b.gesprochen)}</p>${(b.legende || []).length ? `<ul class="lu-legend">${b.legende.map(l => `<li><code>${esc(l.symbol)}</code> ${esc(l.bedeutung)}</li>`).join('')}</ul>` : ''}`)
    case 'code': return wrap('', `<pre><code>${esc(b.code)}</code></pre>${b.ausgabe ? `<p class="lu-muted">Ausgabe</p><pre class="out"><code>${esc(b.ausgabe)}</code></pre>` : ''}${b.erklaerung ? md(b.erklaerung) : ''}`, esc(b.sprache || 'Code'))
    case 'vergleich': return wrap('', `<div class="lu-tw"><table class="lu-table"><thead><tr>${(b.kopf || []).map(h => `<th>${mdi(h)}</th>`).join('')}</tr></thead><tbody>${(b.zeilen || []).map(r => `<tr>${r.map(c => `<td>${mdi(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${b.fazit ? md(b.fazit) : ''}`)
    case 'zeitleiste': return wrap('', `<ol class="lu-time">${(b.ereignisse || []).map(e => `<li><span class="lu-when">${esc(e.zeit)}</span><strong>${esc(e.titel)}</strong>${e.text ? md(e.text) : ''}</li>`).join('')}</ol>`, 'Zeitleiste')
    case 'ki-dialog': return wrap('box', `<p class="lu-muted">${esc([b.modell, b.datum].filter(Boolean).join(' · '))}</p><div class="lu-chat">${(b.zuege || []).map(z => `<div class="lu-say ${z.rolle === 'modell' ? 'ai' : 'me'}">${md(z.text)}</div>`).join('')}</div>${md(b.einordnung)}`, 'Dialog mit einer KI')
    case 'umformung': return wrap('', `${b.einleitung ? md(b.einleitung) : ''}<table class="lu-eq">${(b.schritte || []).map(s => `<tr><td class="r"><code>${esc(s.links)}</code></td><td><code>${esc(s.zeichen || (s.rechts ? '=' : ''))}</code></td><td><code>${esc(s.rechts || '')}</code></td><td class="lu-muted">${esc(s.umformung || '')}${s.erklaerung ? ` ${esc(s.erklaerung)}` : ''}</td></tr>`).join('')}</table>`, b.art === 'term' ? 'Term umformen' : 'Gleichung lösen')
    case 'material': return wrap('box mat', `<p><strong>${esc(b.kennung)}</strong>${b.titel ? ` ${esc(b.titel)}` : ''}</p>${md(b.text)}${b.quelle ? `<p class="lu-muted">${esc([b.quelle.urheber, b.quelle.titel, b.quelle.jahr, b.quelle.lizenz].filter(Boolean).join(', '))}</p>` : ''}`)
    case 'einbettung': return wrap('box', `<p><strong>${esc(b.titel)}</strong></p>${md(b.beschreibung)}${safeUrl(b.url) ? `<p><a class="btn small" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">Öffnen (${esc({ geogebra: 'GeoGebra', phet: 'PhET', h5p: 'H5P' }[b.anbieter] || b.anbieter)}) ↗</a></p>` : ''}`, 'Interaktiv')
    case 'simulation': return wrap('box', `<p><strong>${esc(b.titel || 'Simulation')}</strong></p>${md(b.auftrag)}<p class="lu-muted">${esc(b.beschreibung || '')} (Simulation, im Lernportal interaktiv)</p>`, 'Simulation')
    case 'roboter': return wrap('task', `${taskHead(b, nr, lk, zielText)}<p class="lu-muted">Roboter-Aufgabe auf einem Feld ${esc(b.breite)} × ${esc(b.hoehe)} (im Lernportal interaktiv).</p>${L(`<p class="lu-sol">Lösung: ${esc((b.loesung || []).join(', '))}</p>`)}`)
    case 'selbsteinschaetzung': return wrap('box', `<table class="lu-self"><thead><tr><th>Ich kann …</th><th>sicher</th><th>teils</th><th>noch nicht</th></tr></thead><tbody>${(b.aussagen || []).map((a, i) => `<tr><td>${esc(a.text)}</td>${[0, 1, 2].map(k => `<td><input type="radio" name="se-${id}-${i}" aria-label="${['sicher', 'teils', 'noch nicht'][k]}"></td>`).join('')}</tr>`).join('')}</tbody></table>`, 'Wie sicher bist du?')
    case 'reflexion': return wrap('box', `${md(b.impuls)}<textarea class="lu-answer" rows="3" aria-label="Deine Gedanken"></textarea>`, 'Nachdenken')
    case 'kooperation': return wrap('box', `<p><strong>${esc(b.methode)}</strong>${b.gruppengroesse ? ` · Gruppen zu ${esc(b.gruppengroesse)}` : ''}</p><ol class="lu-steps">${(b.phasen || []).map(p => `<li><strong>${esc(p.name)}</strong> <span class="lu-muted">${esc(p.minuten)} min</span>${md(p.auftrag)}</li>`).join('')}</ol>`, 'Gemeinsam')
    case 'experiment': return wrap('box', `${md(b.frage)}${b.vermutung ? `<p class="lu-muted">Vermutung</p>${md(b.vermutung)}` : ''}${(b.material || []).length ? `<p class="lu-muted">Material</p><ul>${b.material.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${(b.sicherheit || []).length ? `<div class="lu-safety"><strong>${icon('warnung', 18)} Sicherheit</strong><ul>${b.sicherheit.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${(b.durchfuehrung || []).length ? `<p class="lu-muted">Durchführung</p><ol>${b.durchfuehrung.map(x => `<li>${mdi(x)}</li>`).join('')}</ol>` : ''}${lk ? `<p class="lu-muted">Beobachtung</p>${md(b.beobachtung)}<p class="lu-muted">Auswertung</p>${md(b.auswertung)}` : '<p class="lu-muted">Beobachtung</p><textarea class="lu-answer" rows="2" aria-label="Beobachtung"></textarea><p class="lu-muted">Auswertung</p><textarea class="lu-answer" rows="2" aria-label="Auswertung"></textarea>'}`, 'Experiment')
    case 'lehrkraft-hinweis': return wrap('lk-note', md(b.text), `Für Lehrkräfte · ${esc(HINWEIS[b.art] || b.art)}`)
  }
  // Aufgaben
  let body = ''
  const fb = b.rueckmeldung && lk ? `<p class="lu-muted">Rückmeldung: ${esc([b.rueckmeldung.richtig && `richtig: ${b.rueckmeldung.richtig}`, b.rueckmeldung.falsch && `falsch: ${b.rueckmeldung.falsch}`].filter(Boolean).join(' · '))}</p>` : ''
  switch (t) {
    case 'einfachauswahl': case 'mehrfachauswahl': {
      const multi = t === 'mehrfachauswahl'
      body = `<ul class="lu-opts">${(b.optionen || []).map((o, i) => `<li${lk && o.richtig ? ' class="ok"' : ''}><label><input type="${multi ? 'checkbox' : 'radio'}" name="o-${id}" value="${i}"${lk ? ` disabled${o.richtig ? ' checked' : ''}` : ''}> ${mdi(o.text)}</label>${lk && (o.rueckmeldung || o.fehlvorstellung) ? `<span class="lu-muted"> ${esc(o.rueckmeldung || o.fehlvorstellung)}</span>` : ''}<span class="lu-ofb"></span></li>`).join('')}</ul>${multi && !lk ? '<p class="lu-muted">Mehrere Antworten können richtig sein.</p>' : ''}`
      break
    }
    case 'wahr-falsch':
      body = `<table class="lu-tf"><thead><tr><th></th><th>wahr</th><th>falsch</th></tr></thead><tbody>${(b.aussagen || []).map((a, i) => `<tr${lk ? ` class="${a.wahr ? 'ok' : ''}"` : ''}><td>${mdi(a.text)}${lk && a.begruendung ? `<div class="lu-muted">${esc(a.begruendung)}</div>` : ''}<div class="lu-ofb"></div></td><td><input type="radio" name="tf-${id}-${i}" value="1" aria-label="wahr"${lk ? ` disabled${a.wahr ? ' checked' : ''}` : ''}></td><td><input type="radio" name="tf-${id}-${i}" value="0" aria-label="falsch"${lk ? ` disabled${!a.wahr ? ' checked' : ''}` : ''}></td></tr>`).join('')}</tbody></table>`
      break
    case 'lueckentext': {
      const parts = gaps(b.text)
      const words = parts.filter(p => typeof p === 'object').map(p => p.answers[0]).concat(b.ablenker || [])
      let gi = 0
      const html = parts.map(p => typeof p === 'string' ? esc(p) : lk ? `<mark class="lu-gap">${esc(p.answers.join(' / '))}</mark>` : `<input class="lu-gapin" data-gap="${gi++}" size="${Math.max(6, Math.min(24, p.answers[0].length + 2))}" aria-label="Lücke ${gi}" autocomplete="off">`).join('')
      body = `${(b.wortliste || b.modus === 'ziehen') && !lk ? `<p class="lu-words">${shuffle(words, b.id).map(([w]) => `<span class="lu-chip">${esc(w)}</span>`).join(' ')}</p>` : ''}<div class="lu-gaptext">${clean(marked.parse(html), { addAttr: ['data-gap', 'size', 'autocomplete'], gapInputs: true })}</div>`
      break
    }
    case 'kurzantwort': body = lk ? `<p class="lu-sol">Akzeptiert: ${esc((b.akzeptiert || []).join(' · '))}</p>` : '<input class="lu-short" aria-label="Antwort" autocomplete="off">'; break
    case 'zahlenantwort': body = lk ? `<p class="lu-sol">${esc(String(b.wert).replace('.', ','))}${b.toleranz ? ` (± ${esc(String(b.toleranz).replace('.', ','))})` : ''} ${esc(b.einheit || '')}</p>` : `<input class="lu-num" inputmode="decimal" aria-label="Zahl" autocomplete="off"> ${esc(b.einheit || '')}`; break
    case 'reihenfolge': {
      const els = b.elemente || []
      body = lk ? `<ol class="lu-order">${els.map(e => `<li>${b.code ? `<code>${esc(e)}</code>` : mdi(e)}</li>`).join('')}</ol>`
        : `<ol class="lu-order" data-order>${shuffle(els, b.id).map(([e, i]) => `<li data-i="${i}"><span>${b.code ? `<code>${esc(e)}</code>` : mdi(e)}</span><span class="lu-mv"><button type="button" class="btn ghost small" data-lu="up" aria-label="nach oben">↑</button><button type="button" class="btn ghost small" data-lu="down" aria-label="nach unten">↓</button></span></li>`).join('')}</ol>`
      break
    }
    case 'zuordnung': {
      const pairs = b.paare || []
      const right = shuffle(pairs.map(p => p.rechts), b.id + 'r')
      body = `<table class="lu-match">${pairs.map((p, i) => `<tr><td>${mdi(p.links)}</td><td>${lk ? `<strong>${mdi(p.rechts)}</strong>` : `<select data-pair="${i}" aria-label="Zuordnung für ${esc(p.links)}"><option value="">– wählen –</option>${right.map(([r]) => `<option>${esc(r)}</option>`).join('')}</select><span class="lu-ofb"></span>`}</td></tr>`).join('')}</table>`
      break
    }
    case 'sortieren': {
      const cats = b.kategorien || []
      if (lk) { body = `<div class="lu-cats">${cats.map(c => `<div><strong>${esc(c.name)}</strong><ul>${(c.elemente || []).map(e => `<li>${mdi(e)}</li>`).join('')}</ul></div>`).join('')}</div>`; break }
      const all = cats.flatMap((c, ci) => (c.elemente || []).map(e => [e, ci]))
      body = `<table class="lu-match">${shuffle(all, b.id).map(([[e, ci]]) => `<tr><td>${mdi(e)}</td><td><select data-cat="${ci}" aria-label="Kategorie für ${esc(e)}"><option value="">– wählen –</option>${cats.map((c, k) => `<option value="${k}">${esc(c.name)}</option>`).join('')}</select><span class="lu-ofb"></span></td></tr>`).join('')}</table>`
      break
    }
    case 'offene-aufgabe':
      body = `${b.umfang || b.minuten ? `<p class="lu-muted">${esc([b.umfang, b.minuten ? `${b.minuten} Minuten` : ''].filter(Boolean).join(' · '))}</p>` : ''}${lk ? `<p class="lu-muted">Musterlösung</p><div class="lu-sol">${md(b.musterloesung)}</div>${(b.kriterien || []).length ? `<p class="lu-muted">Kriterien</p><ul>${b.kriterien.map(k => `<li>${esc(k.text)} <span class="lu-muted">(${esc(k.punkte ?? 1)} P.)</span></li>`).join('')}</ul>` : ''}` : '<textarea class="lu-answer" rows="4" aria-label="Deine Antwort"></textarea>'}`
      break
    case 'lernkarten':
      return wrap('', `${b.titel ? `<p><strong>${esc(b.titel)}</strong></p>` : ''}<div class="lu-cards">${(b.karten || []).map(k => `<button type="button" class="lu-card" data-lu="flip"><span class="f">${mdi(k.vorne)}</span><span class="b">${mdi(k.hinten)}</span></button>`).join('')}</div><p class="lu-muted">Karte antippen zum Umdrehen.</p>`, 'Lernkarten')
    case 'bild-beschriften': {
      const zs = b.zonen || []
      const labels = shuffle(zs.map(z => z.beschriftung).concat(b.ablenker || []), b.id)
      body = `<div class="lu-labelimg">${mediumHtml({ ...(b.bild || {}), art: 'bild' })}${zs.map((z, i) => `<span class="lu-pin" style="left:${Math.max(0, Math.min(100, +z.x || 0))}%;top:${Math.max(0, Math.min(100, +z.y || 0))}%">${i + 1}</span>`).join('')}</div><table class="lu-match">${zs.map((z, i) => `<tr><td>${i + 1}</td><td>${lk ? `<strong>${esc(z.beschriftung)}</strong>` : `<select data-zone="${i}" aria-label="Beschriftung ${i + 1}"><option value="">– wählen –</option>${labels.map(([l]) => `<option>${esc(l)}</option>`).join('')}</select><span class="lu-ofb"></span>`}</td></tr>`).join('')}</table>`
      break
    }
  }
  const checkable = ['einfachauswahl', 'mehrfachauswahl', 'wahr-falsch', 'lueckentext', 'kurzantwort', 'zahlenantwort', 'reihenfolge', 'zuordnung', 'sortieren', 'bild-beschriften'].includes(t)
  return wrap('task', `${taskHead(b, nr, lk, zielText)}${body}${fb}${hints(b, lk)}${checkable && !lk ? checkRow : ''}`)
}

// ---------- Prüfen (Fassung für Lernende) ----------
const norm = (s, ci = true) => { const x = String(s ?? '').trim().replace(/\s+/g, ' '); return ci ? x.toLowerCase() : x }
function grade (el, b) {
  const q = s => [...el.querySelectorAll(s)]
  const mark = (node, ok) => { const f = node?.querySelector?.('.lu-ofb') || node; if (f) { f.textContent = ok ? ' ✓' : ' ✗'; f.className = 'lu-ofb ' + (ok ? 'good' : 'bad') } }
  let right = 0, total = 0, any = false
  const t = b.typ
  if (t === 'einfachauswahl' || t === 'mehrfachauswahl') {
    const opts = b.optionen || []
    const chosen = new Set(q('input').filter(i => i.checked).map(i => +i.value))
    any = chosen.size > 0
    q('.lu-opts li').forEach((li, i) => { const f = li.querySelector('.lu-ofb'); f.textContent = ''; f.className = 'lu-ofb'; if (chosen.has(i) || (t === 'mehrfachauswahl' && opts[i]?.richtig)) { const ok = !!opts[i]?.richtig === chosen.has(i); if (chosen.has(i)) { f.textContent = (ok ? ' ✓ ' : ' ✗ ') + (opts[i]?.rueckmeldung || ''); f.className = 'lu-ofb ' + (ok ? 'good' : 'bad') } } })
    total = 1; right = opts.every((o, i) => !!o.richtig === chosen.has(i)) ? 1 : 0
  } else if (t === 'wahr-falsch') {
    (b.aussagen || []).forEach((a, i) => { const c = el.querySelector(`input[name="tf-${CSS.escape(b.id)}-${i}"]:checked`); total++; if (c) { any = true; const ok = (c.value === '1') === !!a.wahr; if (ok) right++; const row = c.closest('tr'); mark(row, ok); if (!ok && a.begruendung) row.querySelector('.lu-ofb').textContent += ' ' + a.begruendung } })
  } else if (t === 'lueckentext') {
    const gs = gaps(b.text).filter(p => typeof p === 'object')
    q('.lu-gapin').forEach(inp => { const g = gs[+inp.dataset.gap]; total++; if (inp.value.trim()) any = true; const ok = !!g && g.answers.some(a => norm(a) === norm(inp.value)); if (ok) right++; inp.classList.toggle('good', ok); inp.classList.toggle('bad', !ok && !!inp.value.trim()) })
  } else if (t === 'kurzantwort') {
    const inp = el.querySelector('.lu-short'); total = 1; any = !!inp.value.trim()
    const ci = b.gross_klein_egal !== false
    right = (b.akzeptiert || []).some(a => norm(a, ci) === norm(inp.value, ci)) ? 1 : 0
    inp.classList.toggle('good', !!right); inp.classList.toggle('bad', !right && any)
  } else if (t === 'zahlenantwort') {
    const inp = el.querySelector('.lu-num'); total = 1; any = !!inp.value.trim()
    const v = parseFloat(inp.value.replace(',', '.'))
    right = Number.isFinite(v) && Math.abs(v - Number(b.wert)) <= Math.abs(Number(b.toleranz) || 0) + 1e-9 ? 1 : 0
    inp.classList.toggle('good', !!right); inp.classList.toggle('bad', !right && any)
  } else if (t === 'reihenfolge') {
    const lis = q('[data-order] li'); any = true; total = 1
    right = lis.every((li, k) => +li.dataset.i === k) ? 1 : 0
  } else if (t === 'zuordnung' || t === 'sortieren' || t === 'bild-beschriften') {
    q('select').forEach(s => {
      total++
      if (s.value) any = true
      const ok = t === 'zuordnung' ? s.value === b.paare?.[+s.dataset.pair]?.rechts : t === 'sortieren' ? s.value === s.dataset.cat : s.value === b.zonen?.[+s.dataset.zone]?.beschriftung
      if (ok) right++
      if (s.value) mark(s.parentElement, ok); else { const f = s.parentElement.querySelector('.lu-ofb'); if (f) { f.textContent = ''; f.className = 'lu-ofb' } }
    })
  }
  const out = el.querySelector('.lu-fb')
  if (!any) { out.textContent = 'Erst antworten, dann prüfen.'; out.className = 'lu-fb'; return }
  const all = right === total
  out.textContent = all ? `Richtig! ${b.rueckmeldung?.richtig || ''}` : `${total > 1 ? `${right} von ${total} richtig. ` : 'Noch nicht richtig. '}${b.rueckmeldung?.falsch || (b.hilfen?.length ? 'Schau dir die Hilfe an.' : '')}`
  out.className = 'lu-fb ' + (all ? 'good' : 'bad')
}

// Ereignisse für Aufgaben; getBlock(id) liefert den Block
export function attach (root, getBlock) {
  root.addEventListener('click', e => {
    const btn = e.target.closest('[data-lu]'); if (!btn || !root.contains(btn)) return
    const el = btn.closest('[data-bid]')
    const a = btn.dataset.lu
    if (a === 'flip') { btn.classList.toggle('on'); return }
    if (a === 'up' || a === 'down') {
      const li = btn.closest('li'); const sib = a === 'up' ? li.previousElementSibling : li.nextElementSibling
      if (sib) { if (a === 'up') sib.before(li); else sib.after(li); btn.focus() }
      return
    }
    if (a === 'check' && el) { const b = getBlock(el.dataset.bid); if (b) grade(el, b) }
  })
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('.lu-short, .lu-num, .lu-gapin')) { e.preventDefault(); e.target.closest('[data-bid]')?.querySelector('[data-lu="check"]')?.click() } })
}
