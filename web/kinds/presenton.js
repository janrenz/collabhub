// Presenton-Foliensätze (Art „presenton“). Y.Doc: pmeta = Y.Map {template}, pslides = Y.Array mit Y.Map je Folie
// {id, layout, ui, notes, hidden}; ui ist das Presenton-Layout (Template V2) samt Inhalt, wird je Folie als Ganzes gesetzt.
// Die Folie selbst rendert und bearbeitet Presentons Konva-Editor (vendor in web/presenton, Apache 2.0). React und
// Editor kommen aus einem eigenen Bündel (dist/presenton-engine/engine.js) und laden erst hier.
// Drumherum: Folienleiste mit Miniaturen (Ziehen, Mehrfachauswahl, ⌘D, Entf, ⌘Z), Notizen, neue Folie und Layout
// wechseln aus der Layout-Galerie der Vorlage, Vorlage wechseln, Rasteransicht, Präsentieren mit Referentenansicht,
// Export als PowerPoint und PDF im Browser, Bilder und Formen einfügen.
import * as Y from 'yjs'
import { api, adresse, avatar, esc } from '../core.js'
import { icon } from '../../shared/icons.js'
import { praesentierKnopf, klasseChip } from '../kopf.js'
import { BASIS, istEigeneVorlage, vorlageAus } from '../../shared/presenton/eigen.js'
import { oeffneVorlagen } from './presenton-vorlage.js'
import { cleanSlide, slideFromLayout, newSlideId, slideTexts, TEMPLATE_ID, DEFAULT_TEMPLATE } from '../../shared/presenton/model.js'
import { klasseOf, klasseText, markeHtml, platzPresenton, MARKE } from '../../shared/klassifizierung.js'
import { jubilaeumAn } from '../../shared/presenton/jubilaeum.js'
import { relayout } from '../../shared/presenton/relayout.js'
import { moveSlides, nudgeSlides, duplicateSlides, deleteSlides, selectAfterClick, createHistory } from '../../shared/presenton/rail.js'
import { EDIT_IDLE, peersOf, lockOf, lockedChange, keepLocked } from '../../shared/presenton/presence.js'
import { insertElement, makeElement, themeOf } from '../../shared/presenton/insert.js'
import { mitFreien, istFreiesLayout, LEER } from '../../shared/presenton/frei.js'
import { farbenFuer } from '../../shared/presenton/einfuegen.js'
import { oeffneEinfuegen, waehleIcon } from './presenton-einfuegen.js'
import { waehleBild } from './presenton-bild.js'
import { mitNachweisen } from '../../shared/bildnachweis.js'

const LOCAL = 'presenton-local' // Herkunft eigener Transaktionen
const SW = 1280
const SH = 720
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
const KM = MAC ? '⌘' : 'Strg+'
const plain = v => JSON.parse(JSON.stringify(v ?? null))
const inField = t => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))
const ico = d => `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const I = {
  undo: ico('<path d="M8 13 4 9l4-4"/><path d="M4 9h8a4 4 0 0 1 0 8h-1"/>'),
  redo: ico('<path d="m12 13 4-4-4-4"/><path d="M16 9H8a4 4 0 0 0 0 8h1"/>'),
  plus: ico('<path d="M10 4v12M4 10h12"/>'),
  layout: ico('<rect x="3" y="4" width="14" height="12" rx="1.5"/><path d="M3 8h14M8 8v8"/>'),
  text: ico('<path d="M5 5h10M10 5v10"/>'),
  image: ico('<rect x="3" y="4" width="14" height="12" rx="1.5"/><circle cx="7.5" cy="8.5" r="1.2"/><path d="m3 14 4-4 3 3 2-2 5 5"/>'),
  rect: ico('<rect x="3" y="5" width="14" height="10" rx="1.5"/>'),
  round: ico('<rect x="3" y="5" width="14" height="10" rx="4"/>'),
  line: ico('<path d="M3 15 17 5"/>'),
  ordnen: ico('<path d="M3 3v14M6 5h8v3H6zM6 12h11v3H6z"/>'),
  loesen: ico('<path d="M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z"/>'),
  alles: ico('<path d="M3 6V3h3M14 3h3v3M17 14v3h-3M6 17H3v-3M7 7h6v6H7z"/>'),
  links: ico('<path d="M3 3v14M6 5h10v3H6zM6 12h6v3H6z"/>'),
  mitte: ico('<path d="M10 3v14M4 5h12v3H4zM7 12h6v3H7z"/>'),
  rechts: ico('<path d="M17 3v14M4 5h10v3H4zM8 12h6v3H8z"/>'),
  oben: ico('<path d="M3 3h14M5 6v10h3V6zM12 6v6h3V6z"/>'),
  hoehe: ico('<path d="M3 10h14M5 4v12h3V4zM12 7v6h3V7z"/>'),
  unten: ico('<path d="M3 17h14M5 4v10h3V4zM12 8v6h3V8z"/>'),
  waagerecht: ico('<path d="M3 3v14M17 3v14M8 6h4v8H8z"/>'),
  senkrecht: ico('<path d="M3 3h14M3 17h14M6 8h8v4H6z"/>'),
  ellipse: ico('<ellipse cx="10" cy="10" rx="7" ry="5"/>'),
  arrow: ico('<path d="M3 10h13M12 6l4 4-4 4"/>'),
  dup: ico('<rect x="6" y="6" width="10" height="10" rx="1.5"/><path d="M4 13V5a1 1 0 0 1 1-1h8"/>'),
  del: ico('<path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10"/>'),
  hide: ico('<path d="M3 10s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><path d="M4 16 16 4"/>'),
  grid: ico('<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>')
}
// Menü „Anordnen“ (freier Modus): [Aktion für shims/frei.ts, Beschriftung, Taste, ab so vielen ausgewählten Teilen]
const ORDNEN = [['alles', 'Alles auswählen', `${KM}A`, 0], null, ['links', 'Links ausrichten', '', 1], ['mitte', 'Waagerecht zentrieren', '', 1], ['rechts', 'Rechts ausrichten', '', 1], ['oben', 'Oben ausrichten', '', 1], ['hoehe', 'Senkrecht zentrieren', '', 1], ['unten', 'Unten ausrichten', '', 1], null, ['waagerecht', 'Waagerecht verteilen', '', 3], ['senkrecht', 'Senkrecht verteilen', '', 3]]
const rb = (attrs, label, inner, key = '') => `<button type="button" class="rb" ${attrs} title="${label}${key ? ` (${key})` : ''}" aria-label="${label}">${inner}</button>`

// Inhalt für die Versionsliste: Texte je Folie statt JSON
export function describe (text) {
  try {
    const d = JSON.parse(text || '{}')
    const slides = Array.isArray(d) ? d : (d.slides || [])
    return `Vorlage: ${d.template || DEFAULT_TEMPLATE}\n\n` + slides.map((s, i) => `${i + 1}. ${slideTexts(s.ui).join(' – ') || s.layout || ''}${s.notes ? `\n   Notizen: ${s.notes}` : ''}`).join('\n')
  } catch { return text }
}

// Bündel einmal je Seite laden. Einbettungen ohne Netz-import (Buzz-Plugin) geben es über cfg.presentonEngine()
let enginePromise = null
function loadEngine (cfg, base) {
  if (cfg.presentonEngine) return Promise.resolve(cfg.presentonEngine())
  if (!enginePromise) {
    enginePromise = import(/* @vite-ignore */ `${base}/static/presenton-engine/engine.js`)
    enginePromise.catch(() => { enginePromise = null })
  }
  return enginePromise
}

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const ydoc = conn.ydoc
  const yslides = ydoc.getArray('pslides')
  const ymeta = ydoc.getMap('pmeta')
  const base = cfg.base || ''
  const readonly = !!cfg.readonly
  ctx.describe = describe
  work.classList.add('pres-work')
  work.innerHTML = `<nav class="pres-rail" id="presrail" aria-label="Folien" aria-describedby="presrail-help"></nav>
    <p id="presrail-help" class="sr-only">Pfeiltasten wählen, Umschalt oder ${KM} für Mehrfachauswahl, ${KM}D dupliziert, Entf löscht, Ziehen sortiert um.</p>
    <div class="pres-col">
      ${readonly ? '' : `<div class="ribbon pres-ribbon" role="toolbar" aria-label="Folien bearbeiten">
        <div class="rg">${rb('data-act="undo"', 'Rückgängig', I.undo, `${KM}Z`)}${rb('data-act="redo"', 'Wiederholen', I.redo, `${KM}⇧Z`)}</div>
        <span class="rsep"></span>
        <div class="rg"><button type="button" class="btn small primary" id="pres-add" title="Neue Folie mit Layout der Vorlage">${I.plus} Neue Folie</button>
          ${rb('data-act="relayout"', 'Layout wechseln', `${I.layout}<span>Layout</span>`)}</div>
        <span class="rsep"></span>
        <div class="rg" role="group" aria-label="Einfügen">
          ${rb('data-ins="text"', 'Textfeld einfügen', `${I.text}<span>Textfeld</span>`)}
          ${rb('data-ins="image" aria-haspopup="dialog"', 'Bild einfügen', `${I.image}<span>Bild</span>`)}
          ${ctx.zeile
            ? `<details class="dropdown" id="formmenu"><summary class="rb" title="Form einfügen" aria-label="Form einfügen">${icon('shape', 18)}<span>Form</span>${icon('chev', 14)}</summary><div class="dropdown-menu shapes">${[['rect', 'Rechteck'], ['round', 'Abgerundetes Rechteck'], ['ellipse', 'Ellipse'], ['line', 'Linie'], ['arrow', 'Pfeil']].map(([k, l]) => `<button type="button" class="btn ghost small" data-ins="${k}">${I[k]} ${l}</button>`).join('')}</div></details>`
            : `${rb('data-ins="rect"', 'Rechteck einfügen', I.rect)}${rb('data-ins="round"', 'Abgerundetes Rechteck einfügen', I.round)}${rb('data-ins="ellipse"', 'Ellipse einfügen', I.ellipse)}${rb('data-ins="line"', 'Linie einfügen', I.line)}${rb('data-ins="arrow"', 'Pfeil einfügen', I.arrow)}`}
          ${rb('data-ins="mehr" aria-haspopup="dialog"', 'Tabelle, Diagramm, Infografik, Formel oder Icon einfügen', `${icon('chart', 18)}<span>Element</span>`)}
        </div>
        <span class="rsep"></span>
        <div class="rg" data-inline-edit-ignore="true"><details class="dropdown" id="ordnenmenu"><summary class="rb" title="Frei anordnen" aria-label="Frei anordnen">${I.ordnen}<span>Anordnen</span>${icon('chev', 14)}</summary><div class="dropdown-menu shapes pres-ordnen">
          <button type="button" class="btn ghost small" data-frei="aufloesen">${I.loesen} <span>Layout auflösen</span></button>
          <p class="muted small">Danach lässt sich jedes Teil der Folie einzeln verschieben.</p><hr>
          ${ORDNEN.map(o => o ? `<button type="button" class="btn ghost small" data-frei="${o[0]}" data-ab="${o[3]}">${I[o[0]]} <span>${o[1]}</span>${o[2] ? `<kbd>${o[2]}</kbd>` : ''}</button>` : '<hr>').join('')}
        </div></details></div>
        <span class="rsep"></span>
        <div class="rg folie-akt">${rb('data-act="dup"', 'Folie duplizieren', I.dup, `${KM}D`)}${rb('data-act="hide"', 'Folie aus-/einblenden', I.hide)}${rb('data-act="del"', 'Folie löschen', I.del, 'Entf')}</div>
        <span class="rsep"></span>
        <label class="pres-tpl small${ctx.zeile ? ' wahl' : ''}"><span class="muted">Vorlage:</span> <select id="pres-tpl" aria-label="Vorlage"></select></label>
        ${ctx.zeile ? '' : rb('data-act="vorlagen" aria-haspopup="dialog"', 'Eigene Vorlagen, auch aus PowerPoint', icon('import', 18))}
      </div>`}
      <div class="pres-lock" id="pres-lock" role="status" hidden></div>
      <div class="folienzeile"><p class="foliennr muted small" id="foliennr"></p></div><div class="pres-stagewrap" id="pres-stagewrap"><div class="pres-stage" id="pres-stage"><p class="muted pres-msg" role="status">Folien werden geladen …</p></div></div>
      <div class="pres-grid" id="pres-grid" hidden></div>
      <div class="notes-pane"><textarea id="pres-notes" rows="3" aria-label="Sprechernotizen" placeholder="${ctx.zeile ? 'Notizen, nur für Vortragende' : 'Klicken, um Notizen hinzuzufügen'}" ${readonly ? 'readonly' : ''}></textarea></div>
    </div>
    <div class="sl-toast" id="pres-toast" role="status" aria-live="polite" hidden></div>`
  const $ = s => work.querySelector(s)
  const rail = $('#presrail')
  const stage = $('#pres-stage')
  const stageWrap = $('#pres-stagewrap')
  // Klick außerhalb der Folie (Leiste, Notizen, Folienleiste) übernimmt den gerade bearbeiteten Text, bevor Presenton
  // die Auswahl aufhebt (sonst wäre die Änderung verloren). Vor dem Einhängen der Folie registriert, damit es zuerst läuft;
  // meldet sich selbst ab, sobald der Editor nicht mehr im Dokument hängt (es gibt keinen Aufräum-Haken).
  const commitOutside = e => {
    if (!stage.isConnected) { document.removeEventListener('pointerdown', commitOutside, true); return }
    if (!e.composedPath().includes(stage)) window.dispatchEvent(new Event('presenton:commit-template-v2-inline-text'))
  }
  document.addEventListener('pointerdown', commitOutside, true)
  const gridEl = $('#pres-grid')
  const lockEl = $('#pres-lock')
  const notes = $('#pres-notes')
  const toastEl = $('#pres-toast')
  const tplSel = $('#pres-tpl')

  const T = s => (ctx.zeile ? ctx.app : ctx.tools).querySelector(s)
  const ribbon = $('.pres-ribbon')
  // Fertiges PDF vom Server (Text markierbar) steht schon im Menü; ohne PDF-Dienst und in Einbettungen entsteht es hier im Browser
  const pdfFertig = !cfg.embed && !!cfg.menu?.downloads?.some(([f]) => f === 'pdf')
  if (ctx.zeile) {
    // Kopf der Web-Ansicht (design/redesign-v2, 113): Werkzeuge in der Zeile, Export im „…“-Menü
    ctx.zeile.classList.add('unten', 'menues')
    if (ribbon) { ctx.tools.replaceChildren(ribbon); ribbon.querySelector('#pres-add').classList.replace('primary', 'ghost') }
    ctx.tools.insertAdjacentHTML('beforeend', `<button type="button" class="ibtn" id="pres-gridbtn" aria-pressed="false" title="Rasteransicht" aria-label="Rasteransicht">${icon('grid')}</button>`)
    ctx.haupt.innerHTML = praesentierKnopf({ start: 'pres-present', anfang: 'pres-fromstart', referent: cfg.embed ? '' : 'pres-presenter' })
    ctx.haupt.querySelector('[data-start]').onclick = () => ctx.haupt.querySelector('#pres-present').click()
    const eintrag = (attr, ic, text, cls = '') => `<button type="button" ${attr}${cls ? ` class="${cls}"` : ''}>${icon(ic, 18)}<span>${text}</span></button>`
    ctx.menue((readonly || cfg.vorlagen === null ? '' : eintrag('id="pres-vorlagen"', 'import', 'Eigene Vorlagen (PowerPoint) …')) + (readonly ? '' : eintrag('id="pres-jubi" hidden', 'image', '75-Jahre-Logo ausblenden')) + eintrag('id="pres-pptx"', 'download', 'Herunterladen: PowerPoint (.pptx)') + (pdfFertig ? '' : eintrag('id="pres-pdf"', 'download', 'Herunterladen: PDF')) +
      (readonly ? '' : eintrag('data-folie="dup"', 'copy', 'Folie duplizieren', 'nur-schmal') + eintrag('data-folie="hide"', 'eyeoff', 'Folie aus-/einblenden', 'nur-schmal') + eintrag('data-folie="del"', 'trash', 'Folie löschen', 'nur-schmal')))
    ctx.app.querySelector('#emenu').addEventListener('click', e => { const b = e.target.closest('[data-folie]'); if (b) ribbon.querySelector(`[data-act="${b.dataset.folie}"]`).click() })
  } else {
    ctx.tools.innerHTML =
      `<button class="btn small" id="pres-gridbtn" aria-pressed="false" title="Rasteransicht">${I.grid}<span class="sr-only">Rasteransicht</span></button>` +
      '<details class="dropdown"><summary class="btn small" title="Herunterladen">↓</summary><div class="dropdown-menu"><button class="btn ghost small" id="pres-pptx">PowerPoint (.pptx)</button><button class="btn ghost small" id="pres-pdf">PDF</button>' + (readonly ? '' : '<button class="btn ghost small" id="pres-jubi" hidden>75-Jahre-Logo ausblenden</button>') + '</div></details>' +
      '<button class="btn small primary" id="pres-present" title="Präsentieren ab dieser Folie (F5)">Präsentieren</button>' +
      '<details class="dropdown"><summary class="btn small primary" title="Weitere Arten zu präsentieren" aria-label="Weitere Arten zu präsentieren">▾</summary><div class="dropdown-menu"><button class="btn ghost small" id="pres-fromstart">Von Anfang an</button>' +
      `${cfg.embed ? '' : '<button class="btn ghost small" id="pres-presenter" title="Zweites Fenster mit Notizen, nächster Folie und Zeit">Mit Referentenansicht</button>'}</div></details>`
  }

  const stufe = klasseChip(ctx, { hole: () => ymeta.get('klasse'), nurLesen: readonly, setze: v => { ydoc.transact(() => ymeta.set('klasse', v), LOCAL); renderAll() } })

  if (!readonly) T('#pres-vorlagen')?.addEventListener('click', () => eigeneVorlagen())

  // „75 Jahre FWU“ auf den Titelfolien ein- und ausblenden, nur bei der Vorlage FWU
  const jubiBtn = readonly ? null : T('#pres-jubi')
  function zeigeJubi () {
    if (!jubiBtn) return
    jubiBtn.hidden = template() !== 'fwu'
    ;(jubiBtn.querySelector('span') || jubiBtn).textContent = jubilaeum() ? '75-Jahre-Logo ausblenden' : '75-Jahre-Logo einblenden'
  }
  if (jubiBtn) {
    jubiBtn.onclick = () => {
      jubiBtn.closest('details[open]')?.removeAttribute('open')
      window.dispatchEvent(new Event('presenton:commit-template-v2-inline-text')) // offenen Text erst übernehmen
      const an = !jubilaeum()
      ydoc.transact(() => ymeta.set('jubilaeum', an), LOCAL)
      renderAll()
      toast(an ? 'Titelfolien zeigen „75 Jahre FWU“.' : 'Titelfolien zeigen „75 Jahre FWU“ nicht mehr, auch nicht in PowerPoint und PDF.')
    }
  }

  function toast (text) {
    toastEl.textContent = text; toastEl.hidden = !text
    clearTimeout(toastEl._t)
    if (text) toastEl._t = setTimeout(() => { toastEl.hidden = true }, 5000)
  }

  // ---------- Modell ----------
  const klasse = () => klasseOf(ymeta.get('klasse'))
  const jubilaeum = () => jubilaeumAn(ymeta.get('jubilaeum')) // „75 Jahre FWU“ (Vorlage FWU)
  const template = () => (TEMPLATE_ID.test(ymeta.get('template') || '') ? ymeta.get('template') : DEFAULT_TEMPLATE)
  const toPlain = m => ({ id: m.get('id'), layout: m.get('layout'), ui: m.get('ui'), ...(m.get('notes') ? { notes: m.get('notes') } : {}), ...(m.get('hidden') ? { hidden: true } : {}) })
  const list = () => yslides.toArray().map(toPlain)
  const findMap = id => yslides.toArray().find(m => m.get('id') === id)
  const idx = id => yslides.toArray().findIndex(m => m.get('id') === id)
  const slideMap = s => { const m = new Y.Map(); for (const [k, v] of Object.entries(cleanSlide(s))) m.set(k, v); return m }

  // Ganze Liste setzen (Rückgängig, Umsortieren …): gleiche Reihenfolge → nur geänderte Felder, sonst neu aufbauen
  function writeAll (next) {
    const now = yslides.toArray()
    ydoc.transact(() => {
      const same = now.length === next.length && now.every((m, i) => m.get('id') === next[i].id)
      if (same) {
        next.forEach((s, i) => {
          const m = now[i]
          for (const k of ['layout', 'ui', 'notes', 'hidden']) {
            const v = s[k]
            if (v === undefined || v === false || v === '') { if (m.has(k)) m.delete(k) } else if (JSON.stringify(m.get(k)) !== JSON.stringify(v)) m.set(k, plain(v))
          }
        })
      } else {
        yslides.delete(0, yslides.length)
        yslides.push(next.map(slideMap))
      }
    }, LOCAL)
  }
  // ---------- Wer ist wo? (flüchtige Awareness, nichts davon wird gespeichert) ----------
  // Ansehen sperrt nie. Wer eine Folie ändert, meldet edit: true; für andere ist sie dann gesperrt, bis EDIT_IDLE nach der
  // letzten Änderung, einem Folienwechsel oder dem Verlassen. „Trotzdem bearbeiten“ hebt die Sperre für mich auf.
  let peers = []
  let editing = null // Folie, die ich gerade ändere
  let editTimer = null
  let focusSent = ''
  const allowed = new Set() // „Trotzdem bearbeiten“
  const lockFor = id => (readonly ? null : lockOf(peers, id, { mine: editing, allowed }))
  const isLocked = id => !!lockFor(id)
  function publishFocus () {
    if (editing && editing !== current) { clearTimeout(editTimer); editing = null }
    const f = current ? { slide: current, ...(editing ? { edit: true } : {}) } : null
    const key = JSON.stringify(f)
    if (key === focusSent) return
    focusSent = key
    conn.awareness.setLocalStateField('focus', f)
  }
  function markEdit (id) {
    if (readonly || !id || id !== current || isLocked(id)) return
    editing = id
    clearTimeout(editTimer)
    editTimer = setTimeout(() => {
      // Offenen Text erst übernehmen, dann freigeben (sonst überschreibt er später die Änderungen der anderen)
      window.dispatchEvent(new Event('presenton:commit-template-v2-inline-text'))
      setTimeout(() => { clearTimeout(editTimer); editing = null; publishFocus(); applyLock() }, 300)
    }, EDIT_IDLE)
    publishFocus()
  }
  const lockedToast = id => toast(`${lockFor(id)?.name || 'Jemand'} bearbeitet Folie ${idx(id) + 1} gerade.`)
  // Tippen auf der Folie zählt als Bearbeiten, noch bevor der Text übernommen ist
  const onStageInput = e => {
    if (!stage.isConnected) { document.removeEventListener('focusin', onStageInput, true); document.removeEventListener('input', onStageInput, true); return }
    const path = e.composedPath()
    if (path.includes(stage) && inField(path[0])) markEdit(current)
  }
  document.addEventListener('focusin', onStageInput, true)
  document.addEventListener('input', onStageInput, true)

  function facesHtml (id) {
    const ps = peers.filter(p => p.slide === id)
    return ps.slice(0, 3).map(p => `<span class="pres-face${p.edit ? ' edit' : ''}">${avatar(p)}</span>`).join('') + (ps.length > 3 ? `<span class="pres-more">+${ps.length - 3}</span>` : '')
  }
  const facesText = id => peers.filter(p => p.slide === id).map(p => `${p.name} ${p.edit ? 'bearbeitet' : 'ist hier'}`).join(', ')
  // Nur die Gesichter tauschen, nicht die Leiste neu bauen (Tastaturfokus und Ziehen bleiben)
  function renderFaces () {
    for (const el of [rail, gridEl]) {
      for (const f of el.querySelectorAll('.pres-faces')) {
        const id = f.closest('[data-id]').dataset.id
        const html = facesHtml(id)
        if (f.innerHTML !== html) f.innerHTML = html
        const b = f.parentElement.querySelector('.pres-thumb')
        b.setAttribute('aria-label', [b.dataset.label, facesText(id)].filter(Boolean).join(', '))
      }
    }
  }
  let lockShown = null
  function applyLock () {
    const by = lockFor(current)
    const key = by ? `${current}|${by.who}|${by.name}` : ''
    if (key === lockShown) return
    lockShown = key
    lockEl.hidden = !by
    lockEl.innerHTML = by ? `${avatar(by)}<span class="pres-locktext"><b>${esc(by.name)}</b> bearbeitet diese Folie gerade. Damit ihr euch nicht überschreibt, ist sie für dich gesperrt.</span><button type="button" class="btn small" id="pres-anyway">Trotzdem bearbeiten</button>` : ''
    const anyway = lockEl.querySelector('#pres-anyway')
    if (anyway) anyway.onclick = () => { allowed.add(current); markEdit(current); applyLock(); work.querySelector('.pres-ri.on .pres-thumb')?.focus() }
    document.querySelectorAll('.pres-ribbon [data-act="relayout"], .pres-ribbon [data-act="hide"], .pres-ribbon [data-act="del"], .pres-ribbon [data-ins], .pres-ribbon [data-frei="aufloesen"], #emenu [data-folie="hide"], #emenu [data-folie="del"]').forEach(b => { b.disabled = !!by })
    if (!readonly) notes.readOnly = !!by
    renderStage()
  }
  function readPeers () {
    const next = peersOf(conn.awareness.getStates(), ydoc.clientID, cfg.me?.id)
    if (JSON.stringify(next) === JSON.stringify(peers)) return
    peers = next
    // Freigabe gilt nur, solange die andere Person wirklich noch bearbeitet
    for (const id of [...allowed]) if (!peers.some(p => p.slide === id && p.edit)) allowed.delete(id)
    renderFaces()
    applyLock()
  }

  // Rückgängig/Wiederholen über Schnappschüsse der Folienliste (shared/presenton/rail.js)
  const history = createHistory()
  const syncUndo = () => { // sperrt Rückgängig/Wiederholen, wenn es nichts gibt
    for (const [act, kann] of [['undo', history.canUndo], ['redo', history.canRedo]]) for (const b of document.querySelectorAll(`.pres-ribbon [data-act="${act}"]`)) b.disabled = !kann
  }
  function change (fn, kind = 'rail') {
    if (readonly) return
    const before = list()
    const after = fn(plain(before))
    if (!after) return
    const hit = lockedChange(before, after, isLocked)
    if (hit) { lockedToast(hit.id); return }
    history.record(before, kind); syncUndo()
    writeAll(after)
    return true
  }
  function setField (id, key, value, kind = 'edit') {
    if (readonly) return
    const m = findMap(id); if (!m) return
    if (isLocked(id)) { lockedToast(id); return }
    markEdit(id)
    history.record(list(), kind); syncUndo()
    ydoc.transact(() => { if (value === undefined || value === '' || value === false) m.delete(key); else m.set(key, plain(value)) }, LOCAL)
  }
  function undo (redo = false) {
    const cur = list()
    const prev = redo ? history.redo(cur) : history.undo(cur)
    if (prev) { writeAll(keepLocked(cur, prev, isLocked)); if (!find(current)) current = prev[0]?.id || null; renderAll() }
  }
  const find = id => list().find(s => s.id === id)

  // ---------- Vorlagen und Bündel ----------
  let eng = null
  const tpls = new Map() // Vorlagen-ID -> template.json
  async function tplOf (id) {
    if (!tpls.has(id)) tpls.set(id, await eng.loadTemplate(id).then(t => mitFreien({ ...t, id })).catch(() => ({ id, layouts: [], fonts: {} })))
    return tpls.get(id)
  }
  // Freier Modus: Befehle an den Folien-Editor (shims/frei.ts), Antwort = Zahl der Teile. auswahl = Teile, die gerade gewählt sind
  let freiSchritt = false
  let auswahl = { anzahl: 0, beweglich: 0 }
  function frei (aktion) {
    const detail = { aktion }
    freiSchritt = true
    try { window.dispatchEvent(new CustomEvent('presenton:frei', { detail })) } finally { freiSchritt = false }
    return detail.ergebnis || 0
  }
  const onAuswahl = e => {
    if (!stage.isConnected) { window.removeEventListener('presenton:frei-auswahl', onAuswahl); return }
    auswahl = e.detail
    ribbon?.querySelectorAll('[data-ab]').forEach(b => { b.disabled = auswahl.beweglich < Number(b.dataset.ab) })
  }
  window.addEventListener('presenton:frei-auswahl', onAuswahl)
  onAuswahl({ detail: auswahl })
  // Eingefügtes gleich auswählen, sobald der Editor es gezeichnet hat
  const waehleNeues = () => setTimeout(() => { if (stage.isConnected) frei('letztes') }, 80)
  const layName = l => String(l?.name || l?.id || '').replace(/_+/g, ' ').replace(/^./, c => c.toUpperCase())
  const layoutOf = (t, id) => (t?.layouts || []).find(l => l?.id === id)

  async function uploadBlob (blob) {
    if (cfg.uploadImage) return cfg.uploadImage(blob) // Einbettung ohne direkten Netzzugang (Buzz-Plugin)
    const r = await api(cfg, `/d/${encodeURIComponent(cfg.docId)}/media`, { method: 'POST', body: blob })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.url) throw new Error(j.error || `Fehler ${r.status}`)
    return j.url
  }

  // ---------- Miniaturen (Bilder aus Presentons Darstellung, je Inhalt zwischengespeichert) ----------
  const shots = new Map() // Schlüssel -> data:-URL
  const queue = []
  let busy = false
  const sig = (s, tid, kl = klasse()) => `${tid}|${kl}|${jubilaeum()}|${s.id}|${JSON.stringify(s.ui)}`
  function shot (s, tid, ratio = 0.3, kl = klasse(), nochNoetig = null) {
    const key = `${ratio}|${sig(s, tid, kl)}`
    if (shots.has(key)) return Promise.resolve(shots.get(key))
    return new Promise(resolve => { queue.push({ s, tid, ratio, key, resolve, klasse: kl, jubilaeum: jubilaeum(), nochNoetig }); pump() })
  }
  async function pump () {
    if (busy || !eng) return
    busy = true
    try {
      while (queue.length) {
        // Folien zuerst; Vorschauen im Dialog danach und nur, solange er offen ist
        const job = queue.splice(Math.max(0, queue.findIndex(j => !j.nochNoetig)), 1)[0]
        if (job.nochNoetig && !job.nochNoetig()) { job.resolve(null); continue }
        if (shots.has(job.key)) { job.resolve(shots.get(job.key)); continue }
        try {
          const t = await tplOf(job.tid)
          eng.bridge.template = job.tid
          const cap = await eng.captureSlide({ layout: job.s.ui, template: job.tid, fonts: t.fonts, external: true, klasse: job.klasse, jubilaeum: job.jubilaeum, slideId: `shot-${job.s.id}`, index: 0 }, { pixelRatio: job.ratio, type: 'image/jpeg' })
          if (shots.size > 600) shots.clear()
          shots.set(job.key, cap.image)
          job.resolve(cap.image)
        } catch { job.resolve(null) }
      }
    } finally { busy = false }
  }
  function fillShot (img, s, tid, ratio, kl = klasse(), nebenbei = false) {
    const key = `${ratio}|${sig(s, tid, kl)}`
    img.dataset.key = key
    if (shots.has(key)) { img.src = shots.get(key); img.hidden = false; return }
    shot(s, tid, ratio, kl, nebenbei ? () => img.isConnected && img.dataset.key === key : null).then(src => { if (src && img.isConnected && img.dataset.key === key) { img.src = src; img.hidden = false } })
  }

  // ---------- Auswahl und Folienleiste ----------
  let current = null
  let picked = []
  let anchor = null
  let grid = false
  function select (id, mode = 'plain') {
    const r = selectAfterClick(list(), picked.length ? picked : (current ? [current] : []), anchor, id, mode)
    picked = r.selected; anchor = r.anchor
    current = id
    renderAll()
    if (ctx.setQuote && !readonly) ctx.setQuote('', `slide:${id}`)
  }
  const label = (s, i) => `Folie ${i + 1}${slideTexts(s.ui)[0] ? `: ${slideTexts(s.ui)[0].slice(0, 60)}` : ''}`
  function thumbs (el, ratio, cls) {
    const all = list()
    const tid = template()
    const open = ctx.openComments ? ctx.openComments() : new Map()
    el.innerHTML = all.map((s, i) => `<div class="${cls}${s.id === current ? ' on' : ''}${picked.includes(s.id) && all.length > 1 && picked.length > 1 ? ' picked' : ''}${s.hidden ? ' hid' : ''}" data-id="${esc(s.id)}" draggable="${readonly ? 'false' : 'true'}">
      <span class="pres-nr">${i + 1}</span>
      <button type="button" class="pres-thumb" data-id="${esc(s.id)}" data-label="${esc(label(s, i))}" aria-label="${esc([label(s, i), facesText(s.id)].filter(Boolean).join(', '))}" aria-current="${s.id === current ? 'true' : 'false'}"><img alt="" hidden><span class="pres-ph">${esc(slideTexts(s.ui)[0] || s.layout || '')}</span></button>
      ${open.get(`slide:${s.id}`) ? `<span class="pres-cbadge" title="Offene Kommentare">${open.get(`slide:${s.id}`)}</span>` : ''}
      <span class="pres-faces">${facesHtml(s.id)}</span>
    </div>`).join('') || `<p class="muted small pres-empty">${readonly ? 'Keine Folien.' : 'Noch keine Folien.'}</p>`
    el.querySelectorAll('.pres-thumb').forEach(b => { const s = all.find(x => x.id === b.dataset.id); if (s) fillShot(b.querySelector('img'), s, tid, ratio) })
  }
  function renderRail () { const n = list().length; $('#foliennr').textContent = n ? `Folie ${Math.max(0, idx(current)) + 1} von ${n}` : ''; thumbs(rail, 0.18, 'pres-ri'); if (ctx.zeile && !readonly && n) rail.insertAdjacentHTML('beforeend', `<button type="button" class="rail-add" data-neu>${icon('plus', 18)}<span>Neue Folie</span></button>`) }
  function renderGrid () { if (grid) thumbs(gridEl, 0.25, 'pres-gi') }

  function wireThumbs (el) {
    el.addEventListener('click', e => {
      if (e.target.closest('[data-neu]')) { openGallery('add', list().length); return }
      const b = e.target.closest('.pres-thumb'); if (!b) return
      select(b.dataset.id, e.shiftKey ? 'range' : (e.metaKey || e.ctrlKey) ? 'toggle' : 'plain')
    })
    el.addEventListener('dblclick', e => { if (el === gridEl && e.target.closest('.pres-thumb')) setGrid(false) })
    // Ziehen zum Umsortieren (auch mehrere ausgewählte)
    let dragIds = null
    el.addEventListener('dragstart', e => {
      const it = e.target.closest('[data-id]'); if (!it || readonly) return
      const id = it.dataset.id
      dragIds = picked.includes(id) && picked.length > 1 ? [...picked] : [id]
      try { e.dataTransfer.setData('text/plain', dragIds.join(',')); e.dataTransfer.effectAllowed = 'move' } catch {}
    })
    el.addEventListener('dragover', e => { if (dragIds) { e.preventDefault(); const it = e.target.closest('[data-id]'); el.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); it?.classList.add('drop') } })
    el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')) })
    el.addEventListener('drop', e => {
      if (!dragIds) return
      e.preventDefault()
      const it = e.target.closest('[data-id]')
      const all = list()
      let to = it ? all.findIndex(s => s.id === it.dataset.id) : all.length
      if (it) { const r = it.getBoundingClientRect(); const after = el === gridEl ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2; if (after) to++ }
      const ids = dragIds; dragIds = null
      change(s => moveSlides(s, ids, to))
      renderAll()
    })
    el.addEventListener('dragend', () => { dragIds = null; el.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')) })
  }
  wireThumbs(rail)
  wireThumbs(gridEl)

  function setGrid (on) {
    grid = on
    gridEl.hidden = !on
    stageWrap.hidden = on
    rail.hidden = on
    work.classList.toggle('pres-gridmode', on)
    T('#pres-gridbtn').setAttribute('aria-pressed', String(on))
    T('#pres-gridbtn').classList.toggle('on', on)
    if (on) { teardownStage(); renderGrid() } else renderStage()
  }
  T('#pres-gridbtn').onclick = () => setGrid(!grid)

  // ---------- Bühne: Presentons Editor ----------
  let handle = null
  let handleFor = null // "id|template|bearbeitbar"
  let shown = null // Layout, das der Editor gerade zeigt (übergeben oder selbst gemeldet)
  let shownIndex = -1
  let scale = 0.5
  function teardownStage () { handle?.destroy(); handle = null; handleFor = null; shown = null }
  function fit () {
    const r = stageWrap.getBoundingClientRect()
    if (!r.width || !r.height) return scale
    return Math.max(0.1, Math.min((r.width - 32) / SW, (r.height - 32) / SH))
  }
  // Klassifizierung über der Folie (im Editor als eigenes Element, damit offener Text unberührt bleibt). Die Farbe
  // richtet sich nach dem Hintergrund, deshalb wird sie nachgezogen, sobald die Folie (und ihre Bilder) gemalt ist.
  let markeZeit = 0
  let markeTon = { farbe: MARKE.farbe, feld: false }
  function zeigeMarke (runde = 0) {
    clearTimeout(markeZeit)
    let m = stage.querySelector('.klasse-marke')
    const s = find(current)
    if (!s || !klasse()) { m?.remove(); return }
    const platz = platzPresenton(template(), s.ui?.id)
    const ton = eng.markeTon(stage, platz)
    if (ton) markeTon = ton
    m?.remove()
    stage.insertAdjacentHTML('beforeend', markeHtml(klasse(), platz, markeTon))
    m = stage.querySelector('.klasse-marke')
    m.style.setProperty('--k', `${scale}px`)
    if (!ton) m.style.visibility = 'hidden'
    if (runde < 5) markeZeit = setTimeout(() => { if (stage.isConnected) zeigeMarke(runde + 1) }, [60, 200, 500, 1200, 3000][runde])
  }
  async function renderStage () {
    if (!eng || grid) return
    const s = find(current)
    if (!s) { teardownStage(); stage.innerHTML = `<div class="pres-msg">${readonly ? '<p class="muted">Keine Folien.</p>' : '<p class="muted">Dieser Foliensatz ist leer.</p><button type="button" class="btn primary small" id="pres-first">Erste Folie anlegen</button>'}</div>`; stage.querySelector('#pres-first')?.addEventListener('click', () => openGallery('add')); return }
    const tid = template()
    const t = await tplOf(tid)
    if (find(current)?.id !== s.id) return // inzwischen andere Folie gewählt
    scale = fit()
    stage.style.width = `${SW * scale}px`; stage.style.height = `${SH * scale}px`
    const edit = !readonly && !isLocked(s.id)
    const key = `${s.id}|${tid}|${edit}|${jubilaeum()}`
    const props = () => ({
      layout: find(current)?.ui ?? s.ui, template: tid, fonts: t.fonts, external: true, jubilaeum: jubilaeum(), edit, scale, slideId: s.id, index: idx(s.id),
      onChange: !edit ? undefined : l => {
        const id = s.id; const neu = mitNachweisen(find(id)?.ui, l, nachweise, stil)
        shown = l
        setField(id, 'ui', neu, freiSchritt ? 'rail' : 'edit') // Anordnen ist ein eigener Schritt beim Rückgängigmachen
        if (neu !== l) renderStage() // Bildnachweis kam dazu oder fiel weg: auch auf der Folie zeigen
      }
    })
    eng.bridge.template = tid
    if (handleFor !== key) {
      teardownStage()
      stage.innerHTML = ''
      const host = document.createElement('div')
      host.className = 'pres-host'
      stage.append(host)
      const p = props()
      shown = p.layout; shownIndex = p.index
      handle = eng.mountSlide(host, p)
      handleFor = key
    } else if (handle) {
      // Gleicher Inhalt: Editor in Ruhe lassen. Ein neues Layout-Objekt würde gerade offenen Text verwerfen,
      // z. B. wenn jemand gleichzeitig eine andere Folie ändert.
      const p = props()
      const same = JSON.stringify(p.layout) === JSON.stringify(shown)
      if (!same || p.index !== shownIndex) handle.update(same ? { ...p, layout: shown } : p)
      if (!same) shown = p.layout
      shownIndex = p.index
    }
    zeigeMarke()
    notes.value === (s.notes || '') || document.activeElement === notes || (notes.value = s.notes || '')
  }
  new ResizeObserver(() => { if (handle && Math.abs(fit() - scale) > 0.01) { const id = current; handleFor = null; teardownStage(); current = id; renderStage() } }).observe(stageWrap)

  notes.addEventListener('input', () => { if (current) setField(current, 'notes', notes.value, 'edit') })

  function renderAll () {
    stufe.zeige()
    syncUndo()
    publishFocus()
    applyLock()
    renderRail()
    renderGrid()
    renderStage()
    const s = find(current)
    if (s && document.activeElement !== notes) notes.value = s.notes || ''
    if (tplSel && eng) { tplSel.value = template(); if (tplSel.value !== template()) fuelleVorlagen() } // jemand anderes hat eine eigene Vorlage gewählt
    zeigeJubi()
  }

  // ---------- Layout-Galerie (neue Folie / Layout wechseln) ----------
  async function openGallery (mode, stelle) {
    if (readonly || !eng) return
    const tid = template()
    const t = await tplOf(tid)
    const dlg = document.createElement('dialog')
    dlg.className = 'outline-dlg pres-dlg'
    dlg.setAttribute('aria-labelledby', 'pres-gal-h')
    dlg.innerHTML = `<h2 id="pres-gal-h">${mode === 'add' ? 'Neue Folie' : 'Layout wechseln'}</h2>
      <p class="muted small">${mode === 'add' ? 'Layout der Vorlage wählen oder auf einer leeren Folie alles frei platzieren.' : 'Der Inhalt wird nach Bedeutung ins neue Layout übernommen; was keinen Platz findet, landet in den Notizen.'}</p>
      ${ctx.zeile && mode !== 'add' ? `<label class="wahl${cfg.embed ? '' : ' nur-schmal-zeile'}"><span class="muted">Vorlage:</span> <select id="pres-tpl2">${tplSel.innerHTML}</select></label>` : ''}
      <div class="pres-gal">${[...(t.layouts || [])].sort((a, b) => istFreiesLayout(b) - istFreiesLayout(a)).map(l => `<button type="button" class="pres-lay" data-l="${esc(l.id)}" title="${esc(layName(l))}"><span class="pres-layimg"><img alt="" hidden></span><span>${esc(layName(l))}</span></button>`).join('') || '<p class="muted">Diese Vorlage hat keine Layouts.</p>'}</div>
      <div class="row"><span class="spacer"></span><button type="button" class="btn small" id="pres-gal-x">Abbrechen</button></div>`
    work.append(dlg)
    dlg.querySelectorAll('.pres-lay').forEach(b => { const l = layoutOf(t, b.dataset.l); if (l) fillShot(b.querySelector('img'), slideFromLayout(l), tid, 0.2, klasse(), true) })
    const close = () => { dlg.close(); dlg.remove() }
    dlg.querySelector('#pres-gal-x').onclick = close
    const t2 = dlg.querySelector('#pres-tpl2')
    if (t2) { t2.value = tid; t2.onchange = () => { close(); switchTemplate(t2.value) } }
    dlg.addEventListener('cancel', e => { e.preventDefault(); close() })
    dlg.querySelector('.pres-gal').addEventListener('click', e => {
      const b = e.target.closest('.pres-lay'); if (!b) return
      const l = layoutOf(t, b.dataset.l); if (!l) return
      if (mode === 'add') {
        const at = stelle ?? (current ? idx(current) + 1 : list().length)
        const ns = slideFromLayout(l)
        change(s => { s.splice(at, 0, ns); return s })
        current = ns.id; picked = [ns.id]; anchor = ns.id
      } else {
        const cur = find(current); if (!cur) return close()
        const r = relayout(cur, layoutOf(t, cur.layout), l, { notes: true })
        if (isLocked(cur.id)) { close(); return lockedToast(cur.id) }
        markEdit(cur.id)
        change(s => s.map(x => (x.id === cur.id ? { ...r.slide, hidden: cur.hidden } : x)))
        if (r.dropped?.length) toast(`${r.dropped.length} Text(e) passten nicht ins Layout und stehen jetzt in den Notizen.`)
      }
      close(); renderAll()
    })
    dlg.showModal()
    dlg.querySelector('.pres-lay')?.focus()
  }

  // ---------- Vorlage wechseln: jede Folie auf das gleichnamige (sonst erste passende) Layout der neuen Vorlage ----------
  async function switchTemplate (to) {
    const from = template()
    if (readonly || to === from || !TEMPLATE_ID.test(to)) return
    const [a, b] = await Promise.all([tplOf(from), tplOf(to)])
    if (!b.layouts?.length) { toast('Vorlage konnte nicht geladen werden.'); tplSel.value = from; return }
    let dropped = 0
    const before = list()
    const busySlide = before.find(s => isLocked(s.id))
    if (busySlide) { toast(`Vorlage jetzt nicht wechselbar: ${lockFor(busySlide.id).name} bearbeitet Folie ${idx(busySlide.id) + 1}.`); tplSel.value = from; return }
    const next = before.map((s, i) => {
      const target = layoutOf(b, s.ui?.frei ? LEER : s.layout) || b.layouts[Math.min(i === 0 ? 0 : 1, b.layouts.length - 1)] // Aufgelöste Folien bleiben frei
      const r = relayout(s, layoutOf(a, s.layout), target, { notes: true })
      dropped += r.dropped?.length || 0
      return { ...r.slide, ...(s.hidden ? { hidden: true } : {}) }
    })
    history.record(before, 'rail'); syncUndo()
    ydoc.transact(() => { ymeta.set('template', to) }, LOCAL)
    writeAll(next)
    teardownStage()
    renderAll()
    if (dropped) toast(`Vorlage gewechselt. ${dropped} Text(e) passten nicht und stehen in den Notizen.`)
  }

  // ---------- Leiste ----------
  if (ribbon) {
    ribbon.addEventListener('mousedown', e => { if (e.target.closest('button, summary')) e.preventDefault() }) // Auswahl auf der Folie behalten
    ribbon.querySelector('#pres-add').onclick = () => openGallery('add')
    ribbon.addEventListener('click', async e => {
      const a = e.target.closest('[data-act]')?.dataset.act
      if (a === 'undo') undo(false)
      if (a === 'redo') undo(true)
      if (a === 'relayout') openGallery('relayout')
      if (a === 'vorlagen') eigeneVorlagen()
      if (a === 'dup') duplicate()
      if (a === 'del') remove()
      if (a === 'hide' && current) { const s = find(current); setField(current, 'hidden', !s?.hidden, 'rail'); renderRail() }
      const fr = e.target.closest('[data-frei]')?.dataset.frei
      if (fr) {
        ribbon.querySelector('#ordnenmenu').removeAttribute('open')
        if (fr === 'aufloesen') window.dispatchEvent(new Event('presenton:commit-template-v2-inline-text')) // offenen Text erst übernehmen
        const n = frei(fr)
        if (fr === 'aufloesen') toast(n ? 'Layout aufgelöst: Jedes Teil lässt sich jetzt einzeln verschieben. „Layout“ ordnet den Inhalt wieder ein.' : 'Auf dieser Folie ist schon alles frei verschiebbar.')
      }
      const ins = e.target.closest('[data-ins]')?.dataset.ins
      if (ins) ribbon.querySelector('#formmenu')?.removeAttribute('open')
      if (ins === 'mehr') { if (current && eng) await einfuegen() } else if (ins === 'image') { if (current && eng) await bildEinfuegen() }
      else if (ins && current) {
        const t = await tplOf(template())
        const s = find(current); if (!s) return
        setField(current, 'ui', insertElement(s.ui, makeElement(ins, themeOf(t))), 'rail')
        renderStage(); waehleNeues()
      }
    })
    tplSel.addEventListener('change', () => switchTemplate(tplSel.value))
  }
  // ---------- Bilder: vom Gerät oder von MUNDO, dann mit Nachweis auf der Folie ----------
  const nachweise = new Map() // Bildadresse -> Text, für Bilder aus dieser Sitzung
  const stil = () => { const f = farbenFuer(tpls.get(template()), eng.grundfarbe(stage)); return { font: f.fonts?.textFont?.name || 'Inter', text: f.background_text, grund: f.background } }
  const mundoPfad = rest => `/d/${encodeURIComponent(cfg.docId)}/mundo${rest}`
  const mundoApi = async (pfad, opts) => { const r = await api(cfg, mundoPfad(pfad), opts); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`); return j }
  const mundo = cfg.mundo !== undefined ? cfg.mundo : { // Einbettung ohne direkten Netzzugang (Buzz-Plugin) bringt eigene Wege mit oder null
    suche: (q, seite) => mundoApi(`?q=${encodeURIComponent(q)}&seite=${seite}`),
    vorschau: id => adresse(cfg, mundoPfad(`/${encodeURIComponent(id)}`)),
    hole: id => mundoApi(`/${encodeURIComponent(id)}`, { method: 'POST' })
  }
  // Dialog, dann Bild ablegen: { url, titel?, width, height } oder null
  async function holeBild (titel) {
    const w = await waehleBild({ ...dialogHost, mundo }, titel)
    if (!w) return null
    toast(w.datei ? 'Bild wird hochgeladen …' : 'Bild wird von MUNDO geholt …')
    try {
      if (w.datei) { const img = await eng.prepareImage(w.datei); const url = await uploadBlob(img.file); toast(''); return { url, width: img.width, height: img.height } }
      const b = await mundo.hole(w.mundo)
      nachweise.set(b.url, b.nachweis)
      const mass = new Image(); mass.src = b.url
      await mass.decode().catch(() => {})
      toast('')
      return { url: b.url, titel: b.titel, width: mass.naturalWidth, height: mass.naturalHeight }
    } catch (err) { toast(`Bild konnte nicht gespeichert werden: ${err.message}`); return null }
  }
  async function bildEinfuegen () {
    const id = current
    const b = await holeBild('Bild einfügen')
    if (!b) return
    const t = await tplOf(template())
    const s = find(id); if (!s) return
    const el = { ...makeElement('image', themeOf(t), b), ...(b.titel ? { prompt: b.titel } : {}) }
    setField(id, 'ui', mitNachweisen(s.ui, insertElement(s.ui, el), nachweise, stil), 'rail')
    renderStage(); if (!b.titel) waehleNeues() // mit Bildnachweis ist das Bild nicht das letzte Teil
  }
  const dialogHost = { get eng () { return eng }, work, esc,
    farben: async () => farbenFuer(await tplOf(template()), eng.grundfarbe(stage)),
    // Vorschau: Element groß und mittig auf leerer Folie, ohne Klassifizierung
    folie: (el, id) => ({ id, ui: insertElement({ id: 'vorschau', components: [] }, el, () => 0) }),
    zeigen: (img, folie) => fillShot(img, folie, template(), 0.3, '', true) }
  // ---------- Eigene Vorlagen aus PowerPoint (server/vorlagen.js) ----------
  const vorlagenApi = async (rest = '', opts) => { const r = await api(cfg, `/d/${encodeURIComponent(cfg.docId)}/vorlagen${rest}`, opts); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || (r.status === 413 ? 'Die Datei ist zu groß.' : `Fehler ${r.status}`)); return j }
  const alsJson = d => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) })
  const meineVorlagen = cfg.vorlagen !== undefined ? cfg.vorlagen : { // wie mundo: Einbettungen bringen eigene Wege mit oder null
    liste: () => vorlagenApi(),
    lesen: datei => vorlagenApi(`/lesen?name=${encodeURIComponent(datei.name)}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: datei }),
    anlegen: v => vorlagenApi('', alsJson(v)),
    aendern: (id, was, name) => vorlagenApi(`/${encodeURIComponent(id)}`, alsJson({ was, name }))
  }
  // Auswahl „Vorlage“: mitgelieferte, darunter die eigenen
  async function fuelleVorlagen () {
    if (!tplSel) return
    const [all, eigen] = await Promise.all([eng.listTemplates().catch(() => []), meineVorlagen ? meineVorlagen.liste().then(r => r.vorlagen).catch(() => []) : []])
    const opt = t => `<option value="${esc(t.id)}">${esc(t.name || t.id)}</option>`
    tplSel.innerHTML = eigen.length ? `<optgroup label="Eigene">${eigen.map(opt).join('')}</optgroup><optgroup label="CollabHub">${all.map(opt).join('')}</optgroup>` : all.map(opt).join('')
    // Vorlage einer anderen Person oder aus dem Papierkorb: ohne Namen nennen
    if (![...all, ...eigen].some(t => t.id === template())) tplSel.insertAdjacentHTML('afterbegin', opt({ id: template(), name: istEigeneVorlage(template()) ? 'Vorlage dieser Präsentation' : template() }))
    tplSel.value = template()
  }
  let vorschauNr = 0
  async function eigeneVorlagen () {
    if (!meineVorlagen || !eng || readonly) return
    const basis = await eng.loadTemplate(BASIS)
    let letztes = null; let tid = ''
    const w = await oeffneVorlagen({ ...dialogHost, vorlagen: meineVorlagen, aktiv: template,
      vorschau: async (img, layout, design) => {
        if (letztes !== design) {
          letztes = design; tpls.delete(tid); tid = `vorschau-${++vorschauNr}`
          const t = vorlageAus(basis, design, { id: tid }); tpls.set(tid, t)
          t.bereit = eng.loadFonts(Object.keys(t.fonts))
        }
        const id = tid; const t = tpls.get(id)
        await t.bereit
        const l = layoutOf(t, layout)
        if (l && img.isConnected && id === tid) fillShot(img, { ...slideFromLayout(l), id: `v-${layout}` }, id, 0.4, '', true)
      } }, fuelleVorlagen)
    tpls.delete(tid)
    if (w) { await fuelleVorlagen(); await switchTemplate(w.id) }
  }
  function einfuegen () {
    const id = current
    return oeffneEinfuegen(dialogHost, el => {
      const s = find(id); if (!s) return
      setField(id, 'ui', insertElement(s.ui, el), 'rail')
      renderStage(); waehleNeues()
    }).catch(e => toast(`Einfügen ging nicht: ${e.message}`))
  }
  function duplicate () {
    const ids = picked.length ? picked : current ? [current] : []
    if (!ids.length) return
    let out = []
    change(s => { const r = duplicateSlides(s, ids, newSlideId); out = r.ids; return r.slides })
    if (out.length) { picked = out; current = out[0]; anchor = out[0] }
    renderAll()
  }
  function remove () {
    const ids = picked.length ? picked : current ? [current] : []
    if (!ids.length) return
    let at = 0
    if (!change(s => { const r = deleteSlides(s, ids); at = r.at; return r.slides })) return
    const all = list()
    current = all[at]?.id || null; picked = current ? [current] : []; anchor = current
    teardownStage(); renderAll()
  }

  // Tastatur: Leiste/Raster haben den Fokus oder nichts Bestimmtes
  const onKey = e => {
    if (!work.isConnected || document.querySelector('.pres-show') || inField(e.target) || e.target.closest?.('dialog')) return
    if (e.target.closest?.('.pres-stage')) return // Tasten gehören dem Folien-Editor
    // Ist auf der Folie etwas ausgewählt, gehört die Taste dem Editor. Sonst löschte Entf die ganze Folie statt des Teils.
    if (auswahl.anzahl && e.target === document.body && (e.key === 'Delete' || e.key === 'Backspace')) return
    const mod = e.metaKey || e.ctrlKey
    if (e.key === 'F5' || (mod && e.key === 'Enter')) { e.preventDefault(); present(false, e.shiftKey ? 0 : null); return }
    if (readonly) return
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(e.shiftKey); return }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); undo(true); return }
    const inList = rail.contains(e.target) || gridEl.contains(e.target) || e.target === document.body
    if (!inList) return
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicate(); return }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); return }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); const ids = picked.length ? picked : [current]; change(s => nudgeSlides(s, ids, e.key === 'ArrowUp' ? -1 : 1)); renderAll(); return }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const all = list(); const i = all.findIndex(s => s.id === current)
      const n = all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1)))]
      if (n) { e.preventDefault(); select(n.id, e.shiftKey ? 'range' : 'plain'); (grid ? gridEl : rail).querySelector(`.pres-thumb[data-id="${CSS.escape(n.id)}"]`)?.focus() }
    }
    if (grid && e.key === 'Enter') { e.preventDefault(); setGrid(false) }
    if (grid && e.key === 'Escape') { e.preventDefault(); setGrid(false) }
  }
  document.addEventListener('keydown', onKey)

  // ---------- Export ----------
  const deck = () => ({ template: template(), klasse: klasse(), jubilaeum: jubilaeum(), slides: list().filter(s => !s.hidden) })
  async function exportAs (kind, btn) {
    T('.dropdown[open]')?.removeAttribute('open')
    if (!eng) return
    const beschr = btn.querySelector('span') || btn; const lbl = beschr.textContent
    btn.disabled = true
    try {
      const m = await eng.loadExport()
      const step = (k, n) => { beschr.textContent = `Folie ${k} von ${n} …`; toast(`Exportiere Folie ${k} von ${n} …`) }
      const blob = kind === 'pdf' ? await m.deckToPdf(cfg.title, deck(), step) : await m.deckToPptxV2(cfg.title, deck(), step)
      const name = `${m.safeName(cfg.title)}.${kind === 'pdf' ? 'pdf' : 'pptx'}`
      if (cfg.download) await cfg.download(blob, name); else m.download(blob, name)
      toast(`${kind === 'pdf' ? 'PDF' : 'PowerPoint'} heruntergeladen: ${name}`)
    } catch (err) { toast(`Export fehlgeschlagen: ${err.message}`) } finally { btn.disabled = false; beschr.textContent = lbl }
  }
  T('#pres-pptx').onclick = e => exportAs('pptx', e.currentTarget)
  if (T('#pres-pdf')) T('#pres-pdf').onclick = e => exportAs('pdf', e.currentTarget)

  // ---------- Präsentieren ----------
  // Vollbild mit Folienbildern (Presentons Darstellung); mit Referentenansicht ein zweites Fenster mit aktueller und
  // nächster Folie, Notizen und Zeit. Ausgeblendete Folien werden übersprungen. B/W: schwarzer/weißer Bildschirm.
  async function present (withPresenter, startAt = null) {
    if (document.querySelector('.pres-show') || !eng) return
    const ov = document.createElement('div')
    ov.className = 'pres-show'
    ov.tabIndex = -1
    ;(work.getRootNode() instanceof ShadowRoot ? work.getRootNode() : document.body).append(ov)
    const vis = () => list().filter(s => !s.hidden)
    let i = startAt ?? Math.max(0, vis().findIndex(s => idx(s.id) >= idx(current)))
    const started = Date.now()
    let pw = null; let tick = null; let blank = ''
    const tid = () => template()
    const big = s => shot(s, tid(), 1.5)
    const fmt = ms => { const t = Math.floor(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }
    async function show () {
      const v = vis(); const n = v.length
      i = Math.max(0, Math.min(i, n - 1))
      const s = v[i]
      if (!s) { ov.innerHTML = '<p class="pres-end">Keine sichtbaren Folien.</p>'; return }
      ov.innerHTML = `<img class="pres-slideimg" alt="${esc([label(s, idx(s.id)), klasseText(klasse())].filter(Boolean).join(', '))}" hidden><p class="pres-wait">Folie wird vorbereitet …</p><div class="pres-pnr">${i + 1} / ${n}</div>${blank ? `<div class="pres-blank ${blank}"></div>` : ''}`
      const want = s.id
      const src = await big(s)
      const img = ov.querySelector('.pres-slideimg')
      if (img && vis()[i]?.id === want && src) { img.src = src; img.hidden = false; ov.querySelector('.pres-wait')?.remove() }
      if (v[i + 1]) big(v[i + 1]) // nächste vorbereiten
      if (pw && !pw.closed) {
        const d = pw.document
        const nx = v[i + 1]
        d.getElementById('cur').innerHTML = src ? `<img src="${src}" alt="">` : ''
        d.getElementById('next').innerHTML = nx ? '<img alt="">' : '<p class="muted">Ende</p>'
        if (nx) big(nx).then(u => { const im = d.querySelector('#next img'); if (im && u) im.src = u })
        d.getElementById('notes').textContent = s.notes || 'Keine Notizen.'
        d.getElementById('pos').textContent = `${i + 1} / ${n}`
      }
    }
    const go = d => { blank = ''; i = Math.max(0, Math.min(i + d, vis().length - 1)); show() }
    const key = e => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(e.key)) { e.preventDefault(); go(1) }
      if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(e.key)) { e.preventDefault(); go(-1) }
      if (e.key === 'Home') { i = 0; show() }
      if (e.key === 'End') { i = vis().length - 1; show() }
      if (e.key === 'b' || e.key === 'B' || e.key === '.') { blank = blank === 'black' ? '' : 'black'; show() }
      if (e.key === 'w' || e.key === 'W' || e.key === ',') { blank = blank === 'white' ? '' : 'white'; show() }
      if (e.key === 'Escape') close()
    }
    const onRemote = () => show()
    const close = () => {
      document.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fsOff); yslides.unobserveDeep(onRemote); ymeta.unobserve(onRemote); clearInterval(tick); ov.remove()
      if (pw && !pw.closed) pw.close()
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      const id = vis()[i]?.id; if (id) select(id)
    }
    ov.onclick = e => go(e.clientX > innerWidth / 3 ? 1 : -1)
    document.addEventListener('keydown', key)
    yslides.observeDeep(onRemote); ymeta.observe(onRemote)
    if (withPresenter) {
      pw = window.open('', 'collabhub-referent', 'width=1100,height=720')
      if (pw) {
        const css = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => `<link rel="stylesheet" href="${esc(l.href)}">`).join('')
        pw.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Referentenansicht · ${esc(cfg.title || '')}</title>${css}</head>
          <body class="presenter pres-presenter"><div class="pv-main"><div class="pv-label">Jetzt</div><div id="cur"></div></div>
          <aside class="pv-side"><div class="pv-label">Als Nächstes</div><div id="next" class="pv-next"></div>
          <div class="pv-label">Notizen</div><div id="notes" class="pv-notes"></div></aside>
          <footer class="pv-bar"><button class="btn small" id="prev">← Zurück</button><button class="btn small primary" id="fwd">Weiter →</button>
          <span id="pos" class="pv-pos"></span><span class="spacer"></span><span class="pv-time" title="Seit Beginn">⏱ <b id="timer">0:00</b></span><span class="pv-clock" id="clock"></span>
          <button class="btn small" id="reset" title="Zeit neu starten">↺</button><button class="btn small danger" id="end">Beenden</button></footer></body></html>`)
        pw.document.close()
        let t0 = started
        const d = pw.document
        d.getElementById('prev').onclick = () => go(-1)
        d.getElementById('fwd').onclick = () => go(1)
        d.getElementById('reset').onclick = () => { t0 = Date.now() }
        d.getElementById('end').onclick = close
        pw.addEventListener('keydown', key)
        pw.addEventListener('beforeunload', () => { pw = null })
        tick = setInterval(() => {
          if (!pw || pw.closed) return
          d.getElementById('timer').textContent = fmt(Date.now() - t0)
          d.getElementById('clock').textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
        }, 500)
      } else toast('Das zweite Fenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.')
    }
    show()
    ov.focus()
    const fsOff = () => { if (!document.fullscreenElement) { document.removeEventListener('fullscreenchange', fsOff); if (ov.isConnected) close() } }
    if (!cfg.embed) ov.requestFullscreen?.().then(() => document.addEventListener('fullscreenchange', fsOff)).catch(() => {})
  }
  T('#pres-present').onclick = () => present(false)
  T('#pres-fromstart').addEventListener('click', e => { e.target.closest('details')?.removeAttribute('open'); present(false, 0) })
  T('#pres-presenter')?.addEventListener('click', e => { e.target.closest('details')?.removeAttribute('open'); present(true) })

  // ---------- Kommentare an Folien ----------
  ctx.anchorLabel = a => { const id = String(a).replace(/^slide:/, ''); const i = idx(id); return i >= 0 ? label(find(id), i) : 'Gelöschte Folie' }
  ctx.revealAnchor = a => { const id = String(a).replace(/^slide:/, ''); if (find(id)) { if (grid) setGrid(false); select(id) } }
  ctx.reveal = q => { const s = list().find(x => slideTexts(x.ui).some(t => t.includes(q))); if (s) select(s.id) }
  ctx.onComments = () => { renderRail(); renderGrid() }
  ctx.onCommented = () => { if (current && ctx.setQuote) ctx.setQuote('', `slide:${current}`) }

  // ---------- Fremde Änderungen ----------
  let remoteTimer = null
  yslides.observeDeep((evs, tr) => {
    if (tr.origin === LOCAL) { renderRail(); renderGrid(); return }
    clearTimeout(remoteTimer)
    remoteTimer = setTimeout(() => {
      if (current && !find(current)) { current = list()[0]?.id || null; picked = current ? [current] : []; teardownStage() }
      if (!current) current = list()[0]?.id || null
      renderAll()
    }, 30)
  })
  ymeta.observe((ev, tr) => { if (tr.origin !== LOCAL) { if (ev.keysChanged.has('template')) teardownStage(); renderAll() } })

  // ---------- Start ----------
  const synced = new Promise(resolve => {
    if (conn.provider.synced) return resolve()
    const on = s => { if (s) { conn.provider.off('sync', on); resolve() } }
    conn.provider.on('sync', on)
  })
  Promise.all([loadEngine(cfg, base), synced]).then(async ([m]) => {
    eng = m
    eng.bridge.assetBase = `${base || location.origin}/static/presenton`
    eng.bridge.fetchBytes = cfg.fetchBytes ? url => cfg.fetchBytes(url) : null
    eng.bridge.media = cfg.mediaUrl ? url => cfg.mediaUrl(url) : null
    eng.bridge.upload = async file => uploadBlob((await eng.prepareImage(file)).file)
    eng.bridge.pickImage = () => holeBild('Bild ersetzen')
    eng.bridge.pickIcon = aktuell => waehleIcon(dialogHost, aktuell)
    const root = work.getRootNode()
    eng.setPortalHost(root instanceof ShadowRoot ? root : null)
    if (tplSel) {
      await fuelleVorlagen()
    }
    current = list()[0]?.id || null
    picked = current ? [current] : []; anchor = current
    stage.dataset.ready = '1'
    renderAll()
    conn.awareness.on('change', readPeers)
    readPeers()
    pump()
  }).catch(err => {
    stage.innerHTML = `<p class="error pres-msg" role="alert">Der Folien-Editor konnte nicht geladen werden: ${esc(err?.message || err)}</p>`
  })
}
