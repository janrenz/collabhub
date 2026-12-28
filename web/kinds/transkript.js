// Transkript: Mitschrift eines Gesprächs. Links die Stimmen (benennen, Vorschläge bestätigen), rechts die Abschnitte.
// Daten und Regeln in shared/transkriptmodel.js. Neue Abschnitte kommen vom mitschreibenden Programm über MCP.
import * as Y from 'yjs'
import { esc } from '../core.js'
import { icon } from '../../shared/icons.js'
import { stand, stimmen, abschnitte, stimmenName, stimmenVon, abschnitteVon, neuerAbschnitt, neueId, loesche, setzeText, cleanName, uhr, MAX_STIMMEN, MAX_TEXT, MAX_ABSCHNITTE } from '../../shared/transkriptmodel.js'

const TIPPEN = 'tk-tippen' // Herkunft eigener Eingaben: das Textfeld hat sie schon

export function mount (ctx) {
  const { conn, work } = ctx
  const doc = conn.ydoc
  const sp = stimmenVon(doc); const ab = abschnitteVon(doc)
  const undo = new Y.UndoManager([sp, ab], { captureTimeout: 500, trackedOrigins: new Set([null, TIPPEN]) })
  const aktiv = () => work.getRootNode().activeElement ?? document.activeElement

  work.classList.add('tk-work')
  work.innerHTML = `<details class="tk-stimmen" id="tkst"><summary>Stimmen <span class="muted" id="tkzahl"></span></summary><div id="tkliste"></div><datalist id="tknamen"></datalist></details>
    <div class="tk-lauf" id="tklauf" tabindex="-1"><p class="tk-leer muted" id="tkleer" hidden></p><ol class="tk-zeilen" id="tkzeilen" aria-label="Abschnitte"></ol></div>
    <button type="button" class="btn primary tk-neu" id="tkneu" hidden>${icon('chev', 18)} Neues am Ende</button>
    <div class="dropdown-menu tk-pop" id="tkpop" role="dialog" aria-label="Wer spricht hier?" hidden></div>`
  const el = id => work.querySelector('#' + id)
  const [liste, lauf, zeilen, leerEl, neuKnopf, pop] = ['tkliste', 'tklauf', 'tkzeilen', 'tkleer', 'tkneu', 'tkpop'].map(el)
  el('tkst').open = !matchMedia('(max-width: 760px)').matches

  ctx.tools.classList.add('tk-zeile')
  ctx.tools.innerHTML = `<label class="wahl"><span class="muted">Zeigen:</span> <select id="tkfilter" aria-label="Abschnitte zeigen von"></select></label><span class="spacer"></span>
    <button type="button" class="ibtn" id="undo" title="Rückgängig" aria-label="Rückgängig" disabled>${icon('undo')}</button><button type="button" class="ibtn" id="redo" title="Wiederholen" aria-label="Wiederholen" disabled>${icon('redo')}</button>
    <button type="button" class="btn" id="tkadd" aria-label="Abschnitt">${icon('plus', 18)}<span class="nur-breit">Abschnitt</span></button>`
  const $ = s => ctx.tools.querySelector(s)

  let s = stand(doc)
  let filter = ''
  let offen = null // { id, li, ta, text, horcht } Abschnitt, der gerade bearbeitet wird
  let bereit = false // erster vollständiger Stand ist gezeichnet
  const zeilenVon = new Map() // Abschnitt -> { li, sig }
  const farbe = id => id && s.sprecher[id] ? String((s.sprecher[id].o ?? 0) % 8) : 'none'
  // Gleicher Name, gleiche Farbe: Eine Person bekommt beim Mitschreiben manchmal zwei Stimmen
  const farbeVon = id => { const name = id && s.sprecher[id]?.name; return farbe(name ? stimmen(s).find(x => x.name === name).id : id) }
  const aendern = fn => { undo.stopCapturing(); doc.transact(fn); undo.stopCapturing() } // jede Aktion ein eigener Schritt, nur Tippen fasst zusammen

  // ---------- Stimmen ----------
  function zeichneStimmen () {
    const alle = stimmen(s); const zahl = new Map(); const probe = new Map()
    for (const a of abschnitte(s)) { zahl.set(a.s, (zahl.get(a.s) || 0) + 1); if ((a.text || '').length > (probe.get(a.s) || '').length && (probe.get(a.s) || '').length < 60) probe.set(a.s, a.text) }
    const ohne = alle.filter(x => !x.name).length
    el('tkzahl').textContent = alle.length ? `${alle.length}${ohne ? `, ${ohne} ohne Namen` : ''}` : ''
    el('tknamen').innerHTML = [...new Set([ctx.cfg.me?.name, ...da, ...alle.map(x => x.name)].filter(Boolean))].map(n => `<option value="${esc(n)}"></option>`).join('')
    // Während jemand hier einen Namen tippt, bleibt die Liste stehen
    if (liste.contains(aktiv()) && aktiv().tagName === 'INPUT') { listeOffen = true; return }
    listeOffen = false
    const fokus = liste.contains(aktiv()) ? aktiv().closest('[data-sp]')?.dataset.sp : null
    liste.innerHTML = alle.map(x => {
      const nr = `Stimme ${(x.o ?? 0) + 1}`; const n = zahl.get(x.id) || 0
      return `<div class="tk-st${x.name ? '' : ' offen'}" data-sp="${esc(x.id)}"><div class="tk-st-kopf"><i class="tk-punkt" data-c="${farbeVon(x.id)}"></i><input list="tknamen" value="${esc(x.name || '')}" placeholder="${nr}: Wer ist das?" aria-label="Name von ${nr}" maxlength="80" autocomplete="off"></div>
        ${!x.name && x.vorschlag ? `<div class="tk-vor"><span>Vielleicht <b>${esc(x.vorschlag)}</b>?</span><button type="button" class="btn small" data-ja aria-label="Ja, ${nr} ist ${esc(x.vorschlag)}">Ja</button><button type="button" class="btn ghost small" data-nein aria-label="Nein, ${nr} ist nicht ${esc(x.vorschlag)}">Nein</button></div>` : ''}
        <p class="small muted">${n === 1 ? '1 Abschnitt' : `${n} Abschnitte`}${!x.name && probe.get(x.id) ? `: „${esc(probe.get(x.id).slice(0, 90))}${probe.get(x.id).length > 90 ? ' …' : ''}“` : ''}</p></div>`
    }).join('') || '<p class="small muted">Noch keine Stimmen.</p>'
    if (fokus) liste.querySelector(`[data-sp="${CSS.escape(fokus)}"] input`)?.focus()
  }
  let listeOffen = false; let da = []
  ctx.onPresence(ps => {
    da = ps.filter(p => p.kind !== 'agent').map(p => p.name)
    // Wer gerade einen Abschnitt bearbeitet
    for (const n of zeilen.querySelectorAll('.tk-wer')) n.remove()
    for (const p of ps) { const id = !p.self && p.focus?.abschnitt; const z = id && zeilenVon.get(id); if (z) z.li.insertAdjacentHTML('beforeend', `<span class="tk-wer small">${esc(p.name)} schreibt hier</span>`) }
  })
  const benenne = (id, name) => { const m = sp.get(id); const n = cleanName(name); if (m && (m.get('name') || '') !== n) aendern(() => { m.set('name', n); if (n) m.delete('vorschlag') }) }
  liste.addEventListener('change', e => { if (e.target.tagName === 'INPUT') benenne(e.target.closest('[data-sp]').dataset.sp, e.target.value) })
  liste.addEventListener('keydown', e => {
    if (e.target.tagName !== 'INPUT') return
    if (e.key === 'Enter') { e.preventDefault(); e.target.blur() }
    if (e.key === 'Escape') { e.target.value = sp.get(e.target.closest('[data-sp]').dataset.sp)?.get('name') || ''; e.target.blur() }
  })
  liste.addEventListener('focusout', () => setTimeout(() => { if (listeOffen) zeichneStimmen() }))
  liste.addEventListener('click', e => {
    const b = e.target.closest('[data-ja],[data-nein]'); if (!b) return
    const id = b.closest('[data-sp]').dataset.sp; const m = sp.get(id); if (!m) return
    if ('ja' in b.dataset) benenne(id, m.get('vorschlag')); else aendern(() => m.delete('vorschlag'))
  })

  // ---------- Abschnitte ----------
  const sig = (a, vor, komm) => JSON.stringify([a.t, a.text, stimmenName(s, a.s), farbeVon(a.s), !!(a.kt || a.ks), vor, komm])
  const sprecherKnopf = a => `<button type="button" class="tk-s" data-c="${farbeVon(a.s)}" title="Andere Stimme zuordnen" aria-label="${esc(stimmenName(s, a.s))}, andere Stimme zuordnen"><i class="tk-punkt" data-c="${farbeVon(a.s)}"></i><span>${esc(stimmenName(s, a.s))}</span></button>`
  function fuelle (li, a, vor, komm) {
    li.className = `tk-z${vor ? ' gleich' : ''}${a.id === angesprungen ? ' da' : ''}`
    li.innerHTML = `<span class="tk-t">${uhr(a.t)}</span>${sprecherKnopf(a)}<div class="tk-x" role="button" tabindex="0" title="Zum Korrigieren anklicken">${esc(a.text || '') || '<span class="muted">Leer</span>'}</div><span class="tk-m">${a.kt || a.ks ? `<span title="Von Hand korrigiert">${icon('pen', 14)}<span class="sr-only">Korrigiert</span></span>` : ''}${komm ? `<span title="Offene Kommentare">${icon('chat', 14)} ${komm}<span class="sr-only"> offene Kommentare</span></span>` : ''}</span>`
  }
  let angesprungen = ''
  const amEnde = () => lauf.scrollHeight - lauf.scrollTop - lauf.clientHeight < 80
  function zeichneZeilen () {
    const folgen = bereit && !offen && amEnde()
    const komm = ctx.openComments?.() || new Map()
    const alle = abschnitte(s); const sicht = alle.filter(a => !filter || (filter === '-' ? !s.sprecher[a.s]?.name : stimmenName(s, a.s) === filter))
    const da = new Set(sicht.map(a => a.id)); let neue = 0
    for (const [id, z] of zeilenVon) if (!da.has(id)) { if (offen?.id === id) schliesse(false); z.li.remove(); zeilenVon.delete(id) }
    let platz = zeilen.firstElementChild; let vorName = null
    for (const a of sicht) {
      let z = zeilenVon.get(a.id)
      if (!z) { z = { li: document.createElement('li'), sig: '' }; z.li.dataset.id = a.id; zeilenVon.set(a.id, z); neue++ }
      const name = stimmenName(s, a.s); const vor = name === vorName; vorName = name
      const n = komm.get('tk:' + a.id) || 0; const neu = sig(a, vor, n)
      if (offen?.id === a.id) { const k = z.li.querySelector('.tk-s'); if (k) k.outerHTML = sprecherKnopf(a); z.sig = '' } else if (z.sig !== neu) {
        const warSprecher = z.li.contains(aktiv()) && aktiv().classList.contains('tk-s'); const warText = z.li.contains(aktiv()) && aktiv().classList.contains('tk-x')
        fuelle(z.li, a, vor, n); z.sig = neu
        if (warSprecher) z.li.querySelector('.tk-s').focus({ preventScroll: true }); else if (warText) z.li.querySelector('.tk-x').focus({ preventScroll: true })
      }
      if (platz === z.li) platz = platz.nextElementSibling; else zeilen.insertBefore(z.li, platz)
    }
    leerEl.hidden = sicht.length > 0
    if (!sicht.length) leerEl.textContent = alle.length ? 'Zu dieser Auswahl gibt es keine Abschnitte.' : 'Noch keine Mitschrift. Sie füllt sich, sobald ein verbundenes Programm oder dein Agent mitschreibt. Untertitel aus Teams oder Zoom (.vtt, .srt) holst du über „Neu → Datei importieren“.'
    if (folgen) lauf.scrollTop = lauf.scrollHeight; else if (bereit && neue && !offen) neuKnopf.hidden = amEnde()
  }
  neuKnopf.onclick = () => { lauf.scrollTop = lauf.scrollHeight; neuKnopf.hidden = true; lauf.focus({ preventScroll: true }) }
  lauf.addEventListener('scroll', () => { if (amEnde()) neuKnopf.hidden = true; pop.hidden = true }, { passive: true })

  // ---------- Text korrigieren ----------
  const hoehe = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px' }
  function oeffne (id, stelle = null) {
    if (offen) schliesse(false)
    const z = zeilenVon.get(id); const text = ab.get(id)?.get('text'); if (!z || !text) return
    const x = z.li.querySelector('.tk-x')
    const ta = document.createElement('textarea'); ta.className = 'tk-ta'; ta.value = text.toString(); ta.rows = 1; ta.maxLength = MAX_TEXT
    ta.setAttribute('aria-label', `Text von ${stimmenName(s, ab.get(id).get('s'))} bei ${uhr(ab.get(id).get('t'))}`)
    x.replaceWith(ta)
    const leiste = document.createElement('div'); leiste.className = 'tk-leiste'
    leiste.innerHTML = `<button type="button" class="btn primary small" data-a="fertig">Fertig</button><button type="button" class="btn small" data-a="teilen" title="Ab der Schreibmarke ein eigener Abschnitt, z. B. wenn dort jemand anderes spricht">Hier teilen</button>${ctx.openPanel ? '<button type="button" class="btn ghost small" data-a="kommentar">Kommentieren</button>' : ''}<button type="button" class="btn ghost small danger-text" data-a="weg">Löschen</button>`
    z.li.append(leiste); z.li.classList.add('offen')
    // Änderungen anderer im selben Abschnitt: übernehmen und die Schreibmarke mitführen
    const horcht = ev => {
      if (ev.transaction.origin === TIPPEN) return
      let von = ta.selectionStart; let bis = ta.selectionEnd; let i = 0
      for (const d of ev.delta) {
        if (d.retain) i += d.retain
        else if (d.insert) { const n = d.insert.length; if (i < von) von += n; if (i < bis) bis += n; i += n } else if (d.delete) { const n = d.delete; von -= Math.max(0, Math.min(von - i, n)); bis -= Math.max(0, Math.min(bis - i, n)) }
      }
      ta.value = text.toString(); if (aktiv() === ta) ta.setSelectionRange(von, bis); hoehe(ta)
    }
    text.observe(horcht)
    offen = { id, li: z.li, ta, text, horcht }
    ta.addEventListener('input', () => { doc.transact(() => { setzeText(text, ta.value); if (!ab.get(id).get('kt')) ab.get(id).set('kt', true) }, TIPPEN); hoehe(ta) })
    hoehe(ta); ta.focus({ preventScroll: true })
    const p = stelle ?? ta.value.length; ta.setSelectionRange(p, p)
    conn.awareness.setLocalStateField('focus', { abschnitt: id })
    ctx.setQuote(ta.value.slice(0, 140), 'tk:' + id)
  }
  function schliesse (fokus = true) {
    if (!offen) return
    const { id, li, text, horcht } = offen; offen = null
    text.unobserve(horcht)
    conn.awareness.setLocalStateField('focus', null)
    const z = zeilenVon.get(id); if (z) z.sig = ''
    const m = ab.get(id)
    // Leer geräumt heißt gelöscht
    if (m && !m.get('weg') && !m.get('text')?.toString().trim()) { aendern(() => loesche(ab, id)); return }
    s = stand(doc); zeichneZeilen()
    if (fokus) li.querySelector('.tk-x')?.focus({ preventScroll: true })
  }
  function teile () {
    const { id, ta } = offen; const p = ta.selectionStart; const vorn = ta.value.slice(0, p).trimEnd(); const hinten = ta.value.slice(p).trimStart()
    if (!vorn || !hinten) { ta.focus(); return }
    const m = ab.get(id); const t = m.get('t') || 0; const e = m.get('e') || t; const nid = neueId()
    // Der neue Teil beginnt anteilig später, mindestens aber direkt nach dem ersten
    const mitte = Math.round((t + Math.max(0.01, (e - t) * (vorn.length / ta.value.length))) * 100) / 100
    aendern(() => {
      setzeText(m.get('text'), vorn); m.set('kt', true); m.set('e', mitte)
      ab.set(nid, neuerAbschnitt({ s: m.get('s'), t: mitte, e: Math.max(e, mitte), kt: true, ks: true, text: hinten }))
    })
    schliesse(false); zeichne()
    const knopf = zeilenVon.get(nid)?.li.querySelector('.tk-s'); if (knopf) waehle(nid, knopf)
  }
  zeilen.addEventListener('pointerdown', e => { if (e.target.closest('.tk-leiste button')) e.preventDefault() }) // Textfeld behält Fokus und Marke
  zeilen.addEventListener('click', e => {
    const li = e.target.closest('li[data-id]'); if (!li) return
    const a = e.target.closest('[data-a]')?.dataset.a
    if (a === 'fertig') return schliesse()
    if (a === 'teilen') return teile()
    if (a === 'kommentar') { ctx.zeigePanel?.('comments'); ctx.side?.querySelector('#ctext')?.focus(); return }
    if (a === 'weg') { const id = offen.id; const n = li.nextElementSibling || li.previousElementSibling; schliesse(false); aendern(() => loesche(ab, id)); zeichne(); (n?.querySelector('.tk-x') || lauf).focus({ preventScroll: true }); return }
    const knopf = e.target.closest('.tk-s'); if (knopf) return waehle(li.dataset.id, knopf)
    const x = e.target.closest('.tk-x')
    const mark = getSelection()
    if (x && !(mark && !mark.isCollapsed && x.contains(mark.anchorNode))) { // wer Text markiert, will ihn kopieren
      const nur = mark?.rangeCount && x.firstChild?.nodeType === 3 && mark.anchorNode === x.firstChild ? mark.anchorOffset : null
      oeffne(li.dataset.id, nur)
    }
  })
  zeilen.addEventListener('keydown', e => {
    if (e.target.classList.contains('tk-x') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); oeffne(e.target.closest('li').dataset.id) }
    if (offen && offen.li.contains(e.target) && (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey && e.target === offen.ta && !e.isComposing))) { e.preventDefault(); e.stopPropagation(); schliesse() }
  })
  zeilen.addEventListener('focusout', e => { const o = offen; if (o && !o.li.contains(e.relatedTarget)) setTimeout(() => { if (offen === o && !o.li.contains(aktiv()) && document.hasFocus() && !ctx.side?.contains(aktiv()) && !pop.contains(aktiv())) schliesse(false) }) })

  // ---------- Stimme eines Abschnitts ----------
  let popFuer = null
  function waehle (id, knopf) {
    if (!pop.hidden && popFuer === id) { pop.hidden = true; return }
    popFuer = id
    const jetzt = ab.get(id)?.get('s') || null
    const gesehen = new Set()
    const wahl = stimmen(s).filter(x => !x.name || (!gesehen.has(x.name) && gesehen.add(x.name)))
    const an = x => x.id === jetzt || (x.name && x.name === s.sprecher[jetzt]?.name)
    pop.innerHTML = `<b class="small">Wer spricht hier?</b>${wahl.map(x => `<button type="button" class="btn ghost" data-s="${esc(x.id)}" aria-pressed="${!!an(x)}"><i class="tk-punkt" data-c="${farbeVon(x.id)}"></i><span>${esc(stimmenName(s, x.id))}</span>${an(x) ? icon('check', 16) : ''}</button>`).join('')}
      <hr><form class="row"><input placeholder="Andere Person" aria-label="Andere Person" list="tknamen" maxlength="80" autocomplete="off"><button class="btn small">Zuordnen</button></form>`
    pop.hidden = false
    const w = work.getBoundingClientRect(); const k = knopf.getBoundingClientRect()
    pop.style.left = Math.max(8, Math.min(k.left - w.left, w.width - pop.offsetWidth - 8)) + 'px'
    const unten = k.bottom - w.top + 4
    pop.style.top = (unten + pop.offsetHeight > w.height - 8 ? Math.max(8, k.top - w.top - pop.offsetHeight - 4) : unten) + 'px'
    ;(pop.querySelector('[aria-pressed=true]') || pop.querySelector('button, input')).focus({ preventScroll: true })
  }
  const zuPop = () => { const id = popFuer; pop.hidden = true; popFuer = null; zeilenVon.get(id)?.li.querySelector('.tk-s')?.focus({ preventScroll: true }) }
  const ordneZu = sid => { const m = ab.get(popFuer); if (m && !m.get('weg') && m.get('s') !== sid) aendern(() => { m.set('s', sid); m.set('ks', true) }); zeichne(); zuPop() }
  pop.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) ordneZu(b.dataset.s) })
  pop.addEventListener('submit', e => {
    e.preventDefault()
    const name = cleanName(pop.querySelector('input').value); if (!name) return
    const gibt = stimmen(s).find(x => x.name.toLowerCase() === name.toLowerCase())
    if (gibt) return ordneZu(gibt.id)
    if (sp.size >= MAX_STIMMEN) return
    const id = neueId()
    aendern(() => { const m = new Y.Map(); m.set('name', name); m.set('o', Math.max(-1, ...stimmen(s).map(x => x.o ?? 0)) + 1); sp.set(id, m) })
    ordneZu(id)
  })
  pop.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); zuPop() }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const alle = [...pop.querySelectorAll('button, input')]; const i = alle.indexOf(aktiv()); e.preventDefault(); alle[(i + (e.key === 'ArrowDown' ? 1 : -1) + alle.length) % alle.length].focus() }
  })
  document.addEventListener('pointerdown', e => { const t = e.composedPath?.()[0] ?? e.target; if (!pop.hidden && !pop.contains(t) && !t.closest?.('.tk-s')) pop.hidden = true })

  // ---------- Werkzeugzeile ----------
  $('#tkfilter').onchange = e => { filter = e.target.value; zeichneZeilen() }
  $('#tkadd').onclick = () => {
    const alle = abschnitte(s); if (alle.length >= MAX_ABSCHNITTE) return
    const letzter = alle.at(-1); const id = neueId(); const t = letzter ? Math.max(letzter.e || 0, (letzter.t || 0) + 0.01) : 0
    if (filter) { filter = ''; $('#tkfilter').value = '' }
    aendern(() => ab.set(id, neuerAbschnitt({ s: letzter?.s, t, e: t, kt: true, ks: true, text: '' })))
    zeichne(); lauf.scrollTop = lauf.scrollHeight; oeffne(id)
  }
  const syncUndo = () => { $('#undo').disabled = !undo.canUndo(); $('#redo').disabled = !undo.canRedo() }
  undo.on('stack-item-added', syncUndo); undo.on('stack-item-popped', syncUndo)
  $('#undo').onclick = () => { schliesse(false); undo.undo() }; $('#redo').onclick = () => { schliesse(false); undo.redo() }
  work.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && e.target.tagName !== 'INPUT') { e.preventDefault(); if (e.shiftKey) undo.redo(); else undo.undo() }
  })

  // Kommentare zu einem Abschnitt (Anker tk:<id>)
  ctx.anchorLabel = (a, q) => { const x = String(a).startsWith('tk:') && s.abschnitte[a.slice(3)]; return x && !x.weg ? `${uhr(x.t)} ${stimmenName(s, x.s)}: ${(x.text || '').slice(0, 80)}` : (q || 'Abschnitt (gelöscht)') }
  ctx.revealAnchor = a => {
    const id = String(a).slice(3); if (filter) { filter = ''; $('#tkfilter').value = ''; zeichneZeilen() }
    const z = zeilenVon.get(id); if (!z) return
    zeilenVon.get(angesprungen)?.li.classList.remove('da'); angesprungen = id
    z.li.classList.add('da'); z.li.scrollIntoView({ block: 'center' })
  }
  ctx.onComments = () => zeichneZeilen()
  ctx.describe = t => { try { const f = JSON.parse(t); return abschnitte(f).map(a => `${uhr(a.t)} ${stimmenName(f, a.s)}: ${a.text}`).join('\n') } catch { return t } }

  let geplant = false
  function zeichne () {
    geplant = false
    s = stand(doc)
    const namen = [...new Set(stimmen(s).map(x => x.name).filter(Boolean))]
    if (filter && filter !== '-' && !namen.includes(filter)) filter = ''
    $('#tkfilter').innerHTML = `<option value="">Alle</option>${namen.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}<option value="-">Noch ohne Namen</option>`
    $('#tkfilter').value = filter
    zeichneStimmen(); zeichneZeilen()
    if (!bereit && conn.provider.synced) bereit = true
  }
  const plane = () => { if (!geplant) { geplant = true; requestAnimationFrame(() => { if (geplant) zeichne() }) } }
  sp.observeDeep(plane); ab.observeDeep(plane)
  conn.provider.on?.('sync', plane)
  zeichne()
}
