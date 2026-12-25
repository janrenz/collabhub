// Schnellsuche (design/suche-v4, einstieg-v5): Treffer beim Tippen. Eigenes kleines Bündel für den Rahmen und die Editoren.
// Im Rahmen ist das Feld der Titelleiste echt, und die Liste klappt darunter auf (nicht modal). Am Handy und in den
// Editoren gibt es keine Titelleiste, dort öffnet sich derselbe Aufbau als Dialog.
// Auslöser: [data-suchen], Links auf /suche, ⌘K / Strg+K und „/“. Ohne JavaScript führt der Link auf die Suchseite.
import { icon } from '../shared/icons.js'
import './stern.js' // Favoriten: läuft überall, wo auch die Suche läuft

const GRUPPEN = [['projekte', 'Projekte'], ['assets', 'Assets'], ['agenten', 'Agenten'], ['skills', 'Skills']]
const JE_GRUPPE = 5; const WARTEN = 150
const mac = /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const LEER_SEIT = 'suche-leer-seit' // „Leeren“ blendet Älteres nur in diesem Browser aus
const seit = () => { try { return Number(localStorage.getItem(LEER_SEIT)) || 0 } catch { return 0 } }

const TEXT = 'Projekte, Assets oder ein Wort aus dem Text'

// form: das Suchformular der Titelleiste, ohne form ein Dialog
function baue (form = null) {
  let filter = ''; let daten = null; let laedt = false; let fehler = false; let aktiv = ''; let lauf = 0; let takt = 0; let gleich = ''; let ausloeser = null; let auf = false; let haelt = false; let offen = false
  const pre = form ? 'ts' : 'qs' // Kennungen: Beide Fassungen können auf einer Seite stehen
  const dlg = form ? form.querySelector('.tb-innen') : document.createElement('dialog')
  const LOESCHEN = `<button type="button" class="ibtn" data-qs="loeschen" aria-label="Eingabe löschen" hidden>${icon('x')}</button>`
  const REST = `<div class="qs-filter" role="group" aria-label="Wo suchen">${[['', 'Alle'], ...GRUPPEN].map(([id, t]) => `<button type="button" data-filter="${id}" aria-pressed="${!id}">${t}<span></span></button>`).join('')}</div>
      <div class="qs-rumpf" tabindex="-1"><button type="button" class="qs-leeren" data-qs="leeren" hidden>Leeren</button><div class="qs-extra" hidden></div><div id="${pre}-liste" role="listbox" aria-label="Treffer"></div></div>
      <div class="qs-fuss"><span role="status"></span><span class="qs-tasten" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> auswählen <kbd>↵</kbd> öffnen <kbd>Esc</kbd> schließen</span></div>`
  if (form) {
    dlg.querySelector('.qs-kopf').insertAdjacentHTML('beforeend', '<kbd class="qs-esc" aria-hidden="true">Esc</kbd>' + LOESCHEN)
    dlg.insertAdjacentHTML('beforeend', REST)
  } else {
    dlg.className = 'qs'; dlg.id = 'schnellsuche'; dlg.setAttribute('aria-label', 'Suche')
    dlg.innerHTML = `<div class="qs-kopf"><button type="button" class="ibtn qs-zurueck" data-qs="zu" aria-label="Suche schließen">${icon('back', 22)}</button><span class="qs-lupe">${icon('search', 22)}</span>
        <input type="text" inputmode="search" enterkeyhint="go" aria-label="${TEXT}" placeholder="${TEXT}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200">
        <kbd class="qs-esc" aria-hidden="true">Esc</kbd>${LOESCHEN}</div>${REST}`
    document.body.append(dlg)
  }
  const feld = dlg.querySelector('input'); const liste = dlg.querySelector('[role=listbox]'); const info = dlg.querySelector('[role=status]'); const extra = dlg.querySelector('.qs-extra'); const leeren = dlg.querySelector('.qs-leeren')
  for (const [k, v] of [['role', 'combobox'], ['aria-expanded', String(!form)], ['aria-controls', pre + '-liste'], ['aria-autocomplete', 'list']]) feld.setAttribute(k, v)
  feld.addEventListener('input', () => { aktiv = ''; if (auf) frage(false); else oeffne() })
  dlg.addEventListener('keydown', taste)
  dlg.addEventListener('click', klick)
  // Neu gezeichnet wird erst nach dem Loslassen: Sonst verschwindet der Treffer unter dem Finger, und der Klick geht verloren
  liste.addEventListener('pointerdown', () => { haelt = true })
  for (const n of ['pointerup', 'pointercancel', 'dragend']) window.addEventListener(n, () => { if (haelt) setTimeout(() => { haelt = false; if (offen) zeige() }) })
  liste.addEventListener('mousemove', e => { const o = e.target.closest('[role=option]'); if (o && o.id !== feld.getAttribute('aria-activedescendant')) waehle(o, false) })
  if (form) {
    feld.addEventListener('click', () => oeffne())
    document.addEventListener('pointerdown', e => { if (auf && !dlg.contains(e.target)) schliesse() })
    dlg.addEventListener('focusout', e => { if (auf && e.relatedTarget && !dlg.contains(e.relatedTarget)) schliesse() })
  } else dlg.addEventListener('close', () => { if (!dlg.open) raeume() }) // z. B. Zurück-Geste; kommt verspätet, die Leiste kann schon wieder offen sein

  function raeume () {
    auf = false; lauf++; clearTimeout(takt); gleich = ''
    if (form) return
    const a = ausloeser; ausloeser = null; if (a?.isConnected) a.focus(); else feld.blur() // WebKit ließe den Fokus sonst im geschlossenen Dialog
  }
  function schliesse () {
    if (!auf) return
    if (form) { form.classList.remove('offen'); feld.setAttribute('aria-expanded', 'false'); feld.removeAttribute('aria-activedescendant') } else dlg.close()
    raeume()
  }
  function oeffne (von) {
    if (auf) return
    auf = true; filter = ''; aktiv = ''
    if (form) { form.classList.add('offen'); feld.setAttribute('aria-expanded', 'true') } else { ausloeser = von && von !== document.body ? von : null; feld.value = ''; dlg.showModal() }
    feld.focus()
    frage(true)
  }

  const hole = async u => { const r = await fetch(u, { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(String(r.status)); return r.json() }
  // Titel sofort, Inhalte danach. Antworten zu einer älteren Eingabe verfallen.
  function frage (sofort) {
    clearTimeout(takt); gleich = ''; const my = ++lauf; const q = feld.value.trim()
    const los = async () => {
      fehler = false; laedt = q.length > 1
      const u = `/api/schnell?q=${encodeURIComponent(q)}`
      const nimm = d => { if (my !== lauf) return false; daten = { q, ...d }; return true }
      let voll = false
      const titel = hole(u).then(d => { if (!voll && nimm(d)) zeige() }, () => { if (my === lauf && !laedt) { fehler = true; if (daten?.q !== q) daten = { q, gruppen: [] }; zeige() } })
      if (q.length > 1) {
        try { const d = await hole(u + '&inhalt=1'); voll = true; if (my === lauf) laedt = false; if (nimm(d)) zeige() } catch { await titel; if (my === lauf) { laedt = false; fehler = true; if (daten?.q !== q) daten = { q, gruppen: [] }; zeige() } }
      }
    }
    knoepfe()
    if (sofort) { daten = null; zeige(); los() } else takt = setTimeout(los, WARTEN)
  }

  function knoepfe () { dlg.querySelector('[data-qs=loeschen]').hidden = !feld.value; dlg.querySelector('.qs-esc').hidden = !!feld.value }

  const HINWEIS = `<span class="qs-auf" aria-hidden="true">Öffnen ↵</span>`
  const option = (z, i) => `<a role="option" tabindex="-1" id="${pre}-o${i}" class="qs-zeile" href="${esc(z.href)}"${z.tun ? ` data-tun="${z.tun}"` : ''} aria-selected="false">${z.html}${HINWEIS}</a>`
  const knopf = (tun, ic, titel, text, href) => ({ tun, href, html: `<span class="ktile">${icon(ic)}</span><span class="qs-text"><b>${esc(titel)}</b><small>${esc(text)}</small></span>` })
  const hier = href => (location.pathname + '/').startsWith(href + '/') // das offene Asset oder Projekt nicht anbieten
  const SKELETT = '<div class="qs-skelett" aria-hidden="true"><i></i><span></span></div>'.repeat(3)

  function zeige () {
    if (haelt) { offen = true; return }
    offen = false
    let nr = 0; let html = ''; let oben = ''
    const q = daten?.q || ''
    const block = (id, titel, zeilen, dazu = '') => { if (zeilen.length || dazu) html += `<div role="group" aria-labelledby="${pre}-g-${id}"><div class="qs-titel" id="${pre}-g-${id}" role="presentation">${titel}</div>${zeilen.map(z => option(z, nr++)).join('')}${dazu}</div>` }
    const gruppen = daten?.gruppen || []; const summe = gruppen.reduce((n, g) => n + g.zahl, 0)
    leeren.hidden = true
    if (daten && !q) {
      const z = (daten.zuletzt || []).filter(e => e.at > seit() && !hier(e.href) && (!filter || e.art === filter)).slice(0, JE_GRUPPE)
      block('zuletzt', 'Zuletzt geöffnet', z); leeren.hidden = !z.length
      block('neu', 'Schnell anlegen', [knopf('neu', 'plus', 'Neues Asset', 'Text, Tabelle, Präsentation, Whiteboard …', '/assets#neu'), knopf('neuproj', 'folderplus', 'Neues Projekt', 'Zuerst siehst nur du es', '/projekte#neu')])
      info.textContent = 'Durchsucht Titel und Inhalte'
    } else if (daten) {
      const zahl = filter ? gruppen.find(g => g.id === filter)?.zahl || 0 : summe
      for (const [id, titel] of GRUPPEN) {
        const g = gruppen.find(x => x.id === id); if (filter && filter !== id) continue
        block(id, titel, (g?.zeilen || []).slice(0, filter ? undefined : JE_GRUPPE), laedt && id === (filter || 'assets') && id !== 'projekte' && id !== 'agenten' && !g?.zahl ? SKELETT : '')
      }
      if (!laedt && !fehler && !zahl) {
        oben = `<div class="qs-nichts">${icon('search', 32)}<b>Nichts zu „${esc(q)}“ gefunden</b><p>Durchsucht wurden Titel und Inhalte von allem, was du sehen darfst.</p></div>`
        if (daten.text) block('statt', 'Stattdessen anlegen', [knopf('text', 'file', `Neuer Text „${q}“`, 'Nur du siehst ihn, bis du ihn teilst', '/assets#neu')])
      }
      if (zahl && !laedt) block('alle', '', [{ href: `/suche?q=${encodeURIComponent(q)}`, html: `<span class="qs-alle">${icon('sliders')} Alle Treffer mit Filtern für Art und Person</span>` }])
      if (fehler) oben = `<div class="qs-fehler">${icon('warnung')}<span><b>${q.length > 1 ? 'Inhalte konnten nicht durchsucht werden' : 'Die Suche hat nicht geklappt'}</b><small>Dein Suchwort bleibt stehen.</small></span><button type="button" class="btn small" data-qs="nochmal">${icon('refresh', 18)} Erneut versuchen</button></div>`
      info.textContent = fehler ? 'Unvollständig' : laedt ? 'Inhalte werden durchsucht …' : zahl === 1 ? '1 Treffer' : `${zahl} Treffer`
    } else { info.textContent = '' }
    extra.innerHTML = oben; extra.hidden = !oben; liste.innerHTML = html
    for (const b of dlg.querySelectorAll('[data-filter]')) {
      const id = b.dataset.filter; const n = id ? gruppen.find(g => g.id === id)?.zahl || 0 : summe
      b.setAttribute('aria-pressed', String(id === filter)); b.lastElementChild.textContent = q && !laedt ? ` ${n}` : ''; b.classList.toggle('null', !!q && !laedt && !n)
    }
    const os = optionen(); waehle(os.find(o => aktiv && schluessel(o) === aktiv) || os[0], false)
    if (gleich && daten?.q === feld.value.trim() && (summe || !laedt)) { const wo = gleich; gleich = ''; if (summe && !fehler) nimm(os[0], wo === 'tab') }
  }
  const optionen = () => [...liste.querySelectorAll('[role=option]')]
  const schluessel = o => (o.dataset.tun || '') + o.getAttribute('href')
  function waehle (o, merken = true) {
    for (const x of liste.querySelectorAll('[aria-selected=true]')) x.setAttribute('aria-selected', 'false')
    if (!o) return feld.removeAttribute('aria-activedescendant')
    o.setAttribute('aria-selected', 'true'); feld.setAttribute('aria-activedescendant', o.id)
    if (merken) { aktiv = schluessel(o); o.scrollIntoView({ block: 'nearest' }) }
  }
  function taste (e) {
    if (!auf) { // Titelleiste, zugeklappt: Enter führt auf die Suchseite (Formular)
      if (e.target === feld && e.key === 'ArrowDown') { e.preventDefault(); oeffne() } else if (e.target === feld && e.key === 'Escape') { feld.value = ''; knoepfe() }
      return
    }
    e.stopPropagation() // Kürzel der Editoren hören am Dokument mit
    if (e.isComposing) return
    if (kuerzel(e) || e.key === 'Escape') { e.preventDefault(); schliesse(); if (form) feld.focus(); return }
    if (e.target !== feld) return
    const os = optionen(); const i = os.findIndex(o => o.getAttribute('aria-selected') === 'true')
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && os.length) { e.preventDefault(); waehle(os[(i + (e.key === 'ArrowDown' ? 1 : -1) + os.length) % os.length]) } else if (e.key === 'Enter') {
      e.preventDefault()
      // Schneller als die Antwort: Die gezeigten Treffer gehören noch zur alten Eingabe. Öffnet, sobald der beste Treffer da ist (zeige)
      if (!daten || daten.q !== feld.value.trim()) { gleich = e.metaKey || e.ctrlKey ? 'tab' : 'hier'; return }
      if (os[i]) nimm(os[i], e.metaKey || e.ctrlKey)
    }
  }
  function nimm (o, neuerTab = false) {
    const tun = o.dataset.tun
    if (tun === 'text') {
      const f = document.createElement('form'); f.method = 'post'; f.action = '/docs'; f.hidden = true
      for (const [k, v] of [['kind', 'text'], ['title', daten.q]]) { const x = document.createElement('input'); x.name = k; x.value = v; f.append(x) }
      document.body.append(f); f.submit(); return
    }
    const da = tun && document.querySelector(`[data-${tun}]`) // im Rahmen gibt es die Dialoge schon
    if (da) { ausloeser = null; schliesse(); da.click(); return }
    if (neuerTab) window.open(o.href, '_blank', 'noopener'); else { ausloeser = null; schliesse(); location.href = o.href }
  }
  function klick (e) {
    if (e.target === dlg && !form) return schliesse()
    const o = e.target.closest('[role=option]')
    if (o) { if (o.dataset.tun || !(e.metaKey || e.ctrlKey || e.shiftKey)) { e.preventDefault(); nimm(o) } return }
    const f = e.target.closest('[data-filter]')
    if (f) { filter = f.dataset.filter; aktiv = ''; zeige(); return feld.focus() }
    const b = e.target.closest('[data-qs]')?.dataset.qs
    if (b === 'zu') schliesse()
    else if (b === 'loeschen') { feld.value = ''; if (auf) frage(true); else knoepfe(); feld.focus() } else if (b === 'nochmal') { frage(false); feld.focus() } else if (b === 'leeren') { try { localStorage.setItem(LEER_SEIT, String(Date.now())) } catch {} zeige(); feld.focus() }
  }

  return { oeffne, sichtbar: () => !!form.getClientRects().length, tippe: () => { oeffne(); feld.select() } }
}

const kuerzel = e => (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k'
const schreibt = el => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)
const leistenform = document.querySelector('[data-leiste]')
const leiste = leistenform && baue(leistenform); let dialog = null
function oeffne (von = document.activeElement) {
  if (document.querySelector('dialog[open]')) return
  if (leiste?.sichtbar()) leiste.tippe(); else (dialog ??= baue()).oeffne(von)
}
const seitenfeld = () => location.pathname === '/suche' ? [...document.querySelectorAll('input[data-suche]')].find(i => i.offsetParent) : null
// Am Fenster und erst nach allen anderen: Wer das Kürzel selbst braucht (Link bei markiertem Text, Whiteboard), hat es dann schon verhindert
window.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.isComposing) return
  const slash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !schreibt(e.target) && (!document.body.classList.contains('full') || e.target === document.body)
  if (!slash && !kuerzel(e)) return
  if (document.querySelector('dialog[open]')) return
  e.preventDefault()
  const f = seitenfeld(); if (f) { f.focus(); f.select(); return }
  oeffne()
})
document.addEventListener('click', e => {
  const a = e.target.closest?.('[data-suchen], a[href="/suche"]')
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || location.pathname === '/suche') return
  e.preventDefault()
  const menue = a.closest('details[open]'); if (menue) { menue.open = false; menue.querySelector('summary').focus() }
  oeffne(menue ? menue.querySelector('summary') : a)
})
for (const k of document.querySelectorAll('[data-kuerzel]')) k.textContent = mac ? '⌘K' : 'Strg K'
