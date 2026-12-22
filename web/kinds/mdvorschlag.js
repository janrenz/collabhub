// Vorschläge im Text (design/text-ordner-v3, Bilder 307, 308, 405): Anzeige im Editor, Karten in der Seitenleiste,
// Blatt auf dem Handy und der Modus „Vorschlagen“ (Entwurf in mdentwurf.js, Daten in shared/vorschlag.js).
import { EditorView, Decoration, WidgetType } from '@codemirror/view'
import { EditorState, StateEffect, StateField, Transaction } from '@codemirror/state'
import * as Y from 'yjs'
import { yCollab } from 'y-codemirror.next'
import { icon } from '../../shared/icons.js'
import { inlineHtml } from '../../shared/markdown.js'
import * as V from '../../shared/vorschlag.js'
import { clean } from '../purify.js'
import { api } from '../core.js'
import { aus, ausDelta, getroffen, nachziehen, stuecke, wende, zuordnen } from './mdentwurf.js'
import { live } from './mdlive.js'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const vorZeit = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.floor(m / 60)} Std.` : new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) }
const kuerzel = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
const imSatz = md => (/^\s/.test(md) ? ' ' : '') + clean(inlineHtml(md.trim())) + (/\s$/.test(md) ? ' ' : '')
const zeigeText = md => { const t = V.lesbar(md) || md.trim(); return t ? esc(t.includes('\n') ? t : t.replace(/^[☐☑•] /, '')) : /\n/.test(md) ? '¶' : '␣' }

// ---------- Anzeige im Editor ----------
const setBild = StateEffect.define() // { fremde, aktiv, D, text, meine }
class Neu extends WidgetType {
  constructor (id, md, aktiv, abstand) { super(); Object.assign(this, { id, md, aktiv, abstand }) }
  eq (o) { return o.id === this.id && o.md === this.md && o.aktiv === this.aktiv && o.abstand === this.abstand }
  toDOM () { const s = document.createElement('ins'); s.className = `vs-ins${this.aktiv ? ' vs-an' : ''}${this.abstand ? ' vs-nach' : ''}`; s.dataset.vs = this.id; if (this.md.trim().includes('\n')) s.textContent = V.lesbar(this.md); else s.innerHTML = imSatz(this.md); return s }
  ignoreEvent () { return false }
}
// Neue Zeilen: jede so, wie sie nach dem Annehmen aussieht
class NeueZeilen extends Neu {
  toDOM () {
    const d = document.createElement('div'); d.className = `vs-zeilen${this.aktiv ? ' vs-an' : ''}`; d.dataset.vs = this.id
    d.innerHTML = this.md.replace(/^\n+|\s+$/g, '').split('\n').filter(z => z.trim()).map(z => z.replace(/^[ \t>]*\[![A-Za-z]+\][ \t]*/, 'Hinweis: ')).map(z => {
      const m = /^(\s*)(?:([-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?)?(#{1,6}\s+)?(?:>\s?)?(.*)$/.exec(z); const ein = m[2] ? 1 + Math.floor(m[1].length / 2) : 0
      const punkt = m[3] !== undefined ? `<span class="lv-punkt vs-kasten" aria-hidden="true">${m[3] === ' ' ? '' : icon('check', 14)}</span>` : m[2] ? `<span class="lv-punkt">${/\d/.test(m[2]) ? m[2] : '•'}</span>` : ''
      return `<div class="${m[4] ? `lv-h lv-h${Math.min(4, m[4].trim().length)}` : ''}"${ein ? ` style="padding-left:${ein * 1.7}em;text-indent:-1.7em"` : ''}>${punkt}<ins class="vs-ins">${clean(inlineHtml(m[5]))}</ins></div>`
    }).join('')
    return d
  }
}
class Weg extends WidgetType {
  constructor (id, md, aktiv) { super(); Object.assign(this, { id, md, aktiv }) }
  eq (o) { return o.id === this.id && o.md === this.md && o.aktiv === this.aktiv }
  toDOM () { const s = document.createElement('del'); s.className = `vs-del${this.aktiv ? ' vs-an' : ''}`; if (this.id) s.dataset.vs = this.id; const t = V.lesbar(this.md); s.textContent = t ? (/^ /.test(this.md) ? ' ' : '') + t : /\n/.test(this.md) ? '¶' : ' '; return s }
  ignoreEvent () { return false }
}
// Mehrere Vorschläge an einer Stelle: Der Text zeigt einen, der Knopf wechselt zum nächsten
class Mehrere extends WidgetType {
  constructor (n, naechster) { super(); this.n = n; this.naechster = naechster }
  eq (o) { return o.n === this.n && o.naechster === this.naechster }
  toDOM () { const k = document.createElement('button'); k.type = 'button'; k.className = 'vs-mehrere'; k.dataset.vs = this.naechster; k.textContent = `${this.n} Vorschläge`; k.setAttribute('aria-label', `${this.n} Vorschläge an dieser Stelle, nächsten zeigen`); k.onmousedown = e => e.preventDefault(); return k }
  ignoreEvent (e) { return e.type !== 'click' }
}
function male (state, b) {
  const out = []; const doc = state.doc; const bloecke = state.field(live, false)?.bloecke || []
  const imBlock = (a, z) => bloecke.some(x => a < x.to && z > x.from)
  const eigene = b.D ? zuordnen(stuecke(b.D, b.text, doc.toString()), b.meine) : []
  for (const s of eigene) {
    const an = !!s.id && s.id === b.aktiv
    if (s.alt && !imBlock(s.fromB, s.fromB + 1)) out.push(Decoration.widget({ widget: new Weg(s.id, s.alt, an), side: 1 }).range(s.fromB))
    if (s.neu) out.push(Decoration.mark({ tagName: 'ins', class: `vs-ins${an ? ' vs-an' : ''}`, attributes: s.id ? { 'data-vs': s.id } : {} }).range(s.fromB, s.toB))
  }
  for (const v of b.fremde) {
    if (!v.passt) continue
    const g = v.gruppe ? b.fremde.filter(x => x.gruppe === v.gruppe) : []
    if (g.length > 1 && v !== (g.find(x => x.id === b.aktiv) || g[0])) continue
    let { from, to } = v
    if (b.D) { if (eigene.some(s => s.from <= to && from <= s.to)) continue; from = b.D.mapPos(from, 1); to = Math.max(from, b.D.mapPos(to, -1)) }
    if (to > doc.length || imBlock(from, to)) continue
    const an = v.id === b.aktiv
    const rand = /^\s*/.exec(v.alt)[0].length // Leerraum am Anfang nicht durchstreichen
    if (to > from) out.push(Decoration.mark({ tagName: 'del', class: `vs-del${an ? ' vs-an' : ''}`, attributes: { 'data-vs': v.id } }).range(to > from + rand ? from + rand : from, to))
    if (g.length > 1) out.push(Decoration.widget({ widget: new Mehrere(g.length, g[(g.indexOf(v) + 1) % g.length].id), side: 2 }).range(to))
    if (!v.neu) continue
    const l = doc.lineAt(to); const nach = to === l.to; const vor = from === to && to === l.from && /\n$/.test(v.neu)
    const z = v.neu.search(/\n/)
    if (vor) out.push(Decoration.widget({ widget: new NeueZeilen(v.id, v.neu, an), block: true, side: -1 }).range(to)); else if (nach && z >= 0 && v.neu.trim()) {
      if (v.neu.slice(0, z).trim()) out.push(Decoration.widget({ widget: new Neu(v.id, v.neu.slice(0, z), an, to > from), side: 1 }).range(to))
      if (v.neu.slice(z).trim()) out.push(Decoration.widget({ widget: new NeueZeilen(v.id, v.neu.slice(z), an), block: true, side: 1 }).range(to))
    } else out.push(Decoration.widget({ widget: new Neu(v.id, v.neu, an, to > from), side: 1 }).range(to))
  }
  return Decoration.set(out, true)
}
let vonAussen = false // Änderung kommt aus dem gemeinsamen Text, nicht von hier
const bild = StateField.define({
  create: () => ({ b: { fremde: [], aktiv: null, D: null, text: '', meine: [] }, deko: Decoration.none }),
  update (v, tr) {
    let { b, deko } = v
    if (tr.docChanged) {
      if (b.D && !vonAussen) { b = { ...b, D: b.D.compose(tr.changes) }; deko = null } else deko = deko.map(tr.changes)
    }
    for (const e of tr.effects) if (e.is(setBild)) { b = { ...b, ...e.value }; deko = null }
    return b === v.b && deko === v.deko ? v : { b, deko: deko || male(tr.state, b) }
  },
  provide: f => EditorView.decorations.from(f, v => v.deko)
})

// ---------- Zusammenbau ----------
// o: { ctx, work, abgleich (Compartment), normal (Abgleich mit dem gemeinsamen Text), undoManager, meldung }
export function vorschlaege (o) {
  const { ctx, work } = o; const { conn, cfg } = ctx; const { ydoc } = conn
  const ytext = ydoc.getText('md'); const arr = V.vorschlaegeOf(ydoc)
  const me = cfg.me || {}
  let view; let aktiv = null; let liste = []
  let an = false; let wartet = false; let um = null; let schreibt = false; let takt = 0; let r = null // Modus „Vorschlagen“
  const ENTSCHEIDUNG = {}; const LEISE = {}
  const zurueckM = new Y.UndoManager([ytext, arr], { trackedOrigins: new Set([ENTSCHEIDUNG]), captureTimeout: 0 })
  let vorher = null // für „Rückgängig machen“ der letzten Entscheidung
  const feld = () => view.state.field(bild).b
  const setzeBild = w => { if (view) view.dispatch({ effects: setBild.of(w), annotations: Transaction.addToHistory.of(false) }) }

  // ---------- Modus „Vorschlagen“ ----------
  const eigen = v => me.id && v.author === me.id && v.kind !== 'agent'
  function betrete () {
    if (an) return
    if (conn.provider.synced === false) { // erst wenn der Text da ist; bis dahin nichts annehmen
      if (wartet) return
      wartet = true; view.dispatch({ effects: o.abgleich.reconfigure([o.normal, EditorState.readOnly.of(true)]) })
      const los = s => { if (s === false) return; conn.provider.off('sync', los); if (wartet) { wartet = false; betrete() } }
      conn.provider.on('sync', los); return
    }
    const text = ytext.toString(); const mein = []
    for (const v of V.liste(ydoc)) if (eigen(v) && v.passt && !mein.some(m => v.from < m.to || (v.from === m.from && v.to > v.from && m.to > m.from))) mein.push(v)
    const D = aus(mein, text.length); const entwurf = wende(D, text)
    const lokal = new Y.Doc().getText('md'); lokal.insert(0, entwurf)
    view.dispatch({ effects: o.abgleich.reconfigure([]) })
    view.dispatch({ changes: D, annotations: Transaction.addToHistory.of(false) })
    um = new Y.UndoManager(lokal)
    an = true; o.lokal = lokal
    view.dispatch({ effects: [o.abgleich.reconfigure(yCollab(lokal, null, { undoManager: um })), setBild.of({ D, text, meine: mein.map(({ id, from, to }) => ({ id, from, to })), fremde: [] })] })
    lies()
  }
  function verlasse () {
    if (wartet) { wartet = false; view.dispatch({ effects: o.abgleich.reconfigure(o.normal) }); return }
    if (!an) return
    sichere()
    const { D, text } = feld()
    view.dispatch({ effects: o.abgleich.reconfigure([]) })
    vonAussen = true
    try { view.dispatch({ changes: D.invert(view.state.toText(text)), effects: setBild.of({ D: null, text: '', meine: [] }), annotations: Transaction.addToHistory.of(false) }) } finally { vonAussen = false }
    const soll = ytext.toString(); if (view.state.doc.toString() !== soll) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: soll }, annotations: Transaction.addToHistory.of(false) })
    an = false; r = null; um.destroy(); um = null
    view.dispatch({ effects: o.abgleich.reconfigure(o.normal) })
    lies()
  }
  // Entwurf als Vorschläge speichern
  function sichere () {
    clearTimeout(takt); takt = 0
    if (!an) return
    const { D, text, meine } = feld()
    const st = zuordnen(stuecke(D, text, view.state.doc.toString()), meine)
    const weg = meine.filter(m => !st.some(s => s.id === m.id)).map(m => m.id)
    schreibt = true
    try {
      ydoc.transact(() => {
        if (weg.length) V.entferne(ydoc, weg)
        for (const s of st) { const neu = !s.id; if (neu) s.id = Math.random().toString(36).slice(2, 12); V.setze(ydoc, s, { id: me.id, name: me.name, kind: 'human', color: me.color }) }
      }, LEISE)
      setzeBild({ meine: st.map(({ id, from, to }) => ({ id, from, to })) })
    } catch (e) { o.meldung(e.message, 8000) } finally { schreibt = false }
    lies()
  }
  ytext.observe(e => { if (an) r = r ? r.compose(ausDelta(e.delta, r.newLength)) : ausDelta(e.delta, feld().text.length) })
  ydoc.on('afterTransaction', () => {
    if (!an || schreibt) return
    const { D, text, meine } = feld(); const da = new Set(arr.toArray().map(m => m.get?.('id')))
    const fort = meine.filter(m => !da.has(m.id)); if (!r && !fort.length) return
    const R = r; r = null
    const entwurf = view.state.doc.toString(); const st = zuordnen(stuecke(D, text, entwurf), meine); const ort = s => s.from + ':' + s.fromB
    const erledigt = st.filter(s => fort.some(m => m.id === s.id))
    // Jemand hat genau die ersetzte Stelle geändert: raus aus dem Entwurf, als „passt nicht mehr“ aufheben
    const alt = R ? getroffen(st.filter(s => !erledigt.includes(s)), R, text) : []
    for (const s of alt) { da.delete(s.id); s.id ||= Math.random().toString(36).slice(2, 12) }
    const raus = new Set([...erledigt, ...alt].map(ort))
    const n = nachziehen(D, text, entwurf, R, s => !raus.has(ort(s)))
    vonAussen = true
    try {
      o.lokal.doc.transact(() => { for (const c of n.aenderung.slice().reverse()) { if (c.to > c.from) o.lokal.delete(c.from, c.to - c.from); if (c.insert) o.lokal.insert(c.from, c.insert) } }, 'aussen')
      setzeBild({ D: n.D, text: n.text, meine: meine.filter(m => da.has(m.id)).map(m => (R ? { id: m.id, from: R.mapPos(m.from, 1), to: Math.max(R.mapPos(m.from, 1), R.mapPos(m.to, -1)) } : m)) })
    } finally { vonAussen = false }
    if (alt.length) {
      schreibt = true
      try { ydoc.transact(() => { for (const s of alt) V.halteFest(ydoc, { ...s, from: R.mapPos(s.from, -1), to: R.mapPos(s.to, 1) }, { id: me.id, name: me.name, kind: 'human', color: me.color }) }, LEISE) } catch (e) { o.meldung(e.message, 8000) } finally { schreibt = false }
      bald()
    }
    if (R) plane()
  })
  const plane = () => { clearTimeout(takt); takt = setTimeout(sichere, 350) }
  addEventListener('pagehide', () => { if (takt) sichere() })

  // ---------- Liste, Karten, Blatt ----------
  let geplant = 0
  const bald = () => { if (!geplant) geplant = requestAnimationFrame(() => { geplant = 0; lies() }) }
  function lies () {
    if (!view) return
    liste = V.liste(ydoc)
    if (aktiv && !liste.some(v => v.id === aktiv)) aktiv = null
    const meine = new Set(an ? feld().meine.map(m => m.id) : [])
    const fremde = liste.filter(v => !meine.has(v.id)); const b = feld()
    const gleich = b.aktiv === aktiv && b.fremde.length === fremde.length && fremde.every((v, i) => { const x = b.fremde[i]; return x.id === v.id && x.neu === v.neu && x.from === v.from && x.to === v.to && x.passt === v.passt && x.gruppe === v.gruppe })
    if (!gleich) setzeBild({ fremde, aktiv })
    zeichne(); ctx.zaehle?.()
  }
  const streit = v => { const a = liste.filter(x => x.gruppe === v.gruppe && x !== v); return a.length > 1 ? `${a.length} anderen Vorschlägen` : a[0].name === v.name ? `einem zweiten Vorschlag von ${v.name}` : `dem Vorschlag von ${a[0].name}` }
  const karteInnen = v => {
    const was = !v.alt ? 'Ergänzen' : !v.neu ? 'Löschen' : 'Ersetzen'
    const nach = v.passt && v.alt.length + v.neu.length < 24 && !/\n/.test(v.alt + v.neu) && /^ ?[\p{L}\p{N}]{1,20}/u.exec(ytext.toString().slice(v.to, v.to + 22))?.[0]
    return `<div class="vs-wer"><span class="av${v.kind === 'agent' ? ' agent' : ''}" style="--c:${/^#[0-9a-f]{3,8}$/i.test(v.color) ? v.color : '#0e7a57'}" aria-hidden="true">${v.kind === 'agent' ? icon('sparkle', 16) : esc(kuerzel(v.name))}</span><b>${esc(v.name)}</b><span class="muted small">${vorZeit(v.at)}</span></div>
      <button type="button" class="vs-was" data-tu="zeig" title="Im Text zeigen"><span class="muted">${was}:</span> ${v.alt ? `<del class="vs-del">${zeigeText(v.alt)}</del> ` : ''}${v.neu ? `<ins class="vs-ins">${zeigeText(v.neu)}</ins>` : ''}${nach ? esc(nach) : ''}</button>
      ${v.grund ? `<p>${esc(v.grund)}</p>` : ''}
      ${v.passt ? v.strittig ? `<p class="muted small">Überschneidet sich mit ${esc(streit(v))}. Nur einer kann gelten.</p>` : '' : '<p class="muted small">Passt nicht mehr, weil die Stelle inzwischen geändert wurde.</p>'}`
  }
  const knoepfe = (v, gross) => { const ja = v.passt ? `<button type="button" class="btn${gross || v.id === aktiv ? ' primary' : ' vs-ja'}" data-tu="ja">${icon('check', 18)}<span>Annehmen</span></button>` : ''; const nein = `<button type="button" class="btn${gross ? '' : ' ghost'}" data-tu="nein">${icon('x', 18)}<span>${!v.passt ? 'Entfernen' : eigen(v) ? 'Zurückziehen' : 'Ablehnen'}</span></button>`; return `<div class="vs-kn">${gross ? nein + ja : ja + nein}</div>` }
  const ort = () => ctx.side?.querySelector('[data-vorschlaege]')
  let fertig = '' // Meldung nach einer Entscheidung
  function zeichne () {
    const el = ort(); blattZeichne(); if (!el) return
    const f = el.getRootNode().activeElement; const war = f && el.contains(f) ? [f.closest('[data-id]')?.dataset.id, f.dataset.tu] : null
    el.hidden = !liste.length && !fertig
    const n = liste.length
    el.innerHTML = (fertig ? `<div class="vs-fertig">${fertig}</div>` : '') + (n ? `<h3>${n === 1 ? '1 Vorschlag' : `${n} Vorschläge`}</h3>
      ${n > 1 ? `<div class="vs-kn">${liste.some(v => v.passt && !v.strittig) ? `<button type="button" class="btn vs-ja" data-tu="alle-ja">${icon('check', 18)}<span>Alle annehmen</span></button>` : ''}<button type="button" class="btn ghost" data-tu="alle-nein">${icon('x', 18)}<span>Alle ablehnen</span></button></div>` : ''}
      ${liste.map(v => `<article class="vs-karte${v.id === aktiv ? ' vs-an' : ''}" data-id="${esc(v.id)}" aria-label="Vorschlag von ${esc(v.name)}">${karteInnen(v)}${knoepfe(v)}</article>`).join('')}` : '')
    if (war) ([...el.querySelectorAll('[data-tu]')].find(b => b.dataset.tu === war[1] && b.closest('[data-id]')?.dataset.id === war[0]) || null)?.focus({ preventScroll: true })
  }
  const schmal = () => matchMedia('(max-width: 759px)').matches
  function waehle (id, { zeigen = false, blatt = false } = {}) {
    aktiv = id; const v = liste.find(x => x.id === id)
    if (blatt && schmal()) { blattAuf = true; ctx.schliesse?.() }
    lies()
    if (zeigen && v?.passt && work.dataset.view !== 'preview') {
      const b = feld(); const eig = an && zuordnen(stuecke(b.D, b.text, view.state.doc.toString()), b.meine).find(s => s.id === id)
      const p = eig ? eig.fromB : b.D ? b.D.mapPos(v.from, 1) : v.from
      requestAnimationFrame(() => { const c = view.coordsAtPos(Math.min(p, view.state.doc.length)); const w = work.getBoundingClientRect(); if (schmal() && c && c.top > w.top + 60 && c.bottom < w.bottom - blatt.offsetHeight - 30) return; view.dispatch({ effects: EditorView.scrollIntoView(Math.min(p, view.state.doc.length), { y: schmal() ? 'start' : 'center', yMargin: 90 }) }) })
    }
  }
  const zahl = (n, t) => `${n === 1 ? '1 Vorschlag' : `${n} Vorschläge`} ${t}`
  async function entscheide (ids, ja) {
    if (an) sichere()
    const alle = ids.length > 1; const offen = V.liste(ydoc)
    // „Alle annehmen“ wählt nie zwischen zwei Vorschlägen an derselben Stelle
    const strittig = alle && ja ? offen.filter(v => v.strittig && ids.includes(v.id)).length : 0; if (strittig) ids = ids.filter(id => !offen.find(v => v.id === id)?.strittig)
    const pos = liste.findIndex(v => v.id === ids[0])
    let gesichert = false
    if (alle && ja) { try { gesichert = (await api(cfg, `/d/${encodeURIComponent(cfg.docId)}/sichern`, { method: 'POST' })).ok } catch {} }
    let ok = offen.filter(v => ids.includes(v.id)).map(v => v.id)
    zurueckM.stopCapturing(); zurueckM.clear()
    ydoc.transact(() => { if (ja) ok = V.nimmAn(ydoc, ids); else V.entferne(ydoc, ids) }, ENTSCHEIDUNG)
    vorher = ok.length ? offen.filter(v => v.passt).map(v => v.id) : null // auch die anderen: Passten sie davor, passen sie nach dem Rückgängigmachen wieder
    const rest = ids.length - ok.length
    fertig = `<div role="status">${icon(ja ? 'check' : 'x', 20)}<b>${ok.length ? zahl(ok.length, ja ? 'angenommen' : 'abgelehnt') : 'Nichts geändert'}</b></div>${rest ? `<p>${zahl(rest, rest === 1 ? 'passt nicht mehr und bleibt offen' : 'passen nicht mehr und bleiben offen')}.</p>` : ''}${strittig ? `<p>${strittig} überschneiden sich, bitte einzeln entscheiden.</p>` : ''}${gesichert ? '<p>Der Stand davor liegt in den Versionen.</p>' : ''}${ok.length ? `<button type="button" class="btn vs-ja" data-tu="zurueck">${icon('undo', 18)}<span>Rückgängig machen</span></button>` : ''}`
    liste = V.liste(ydoc); aktiv = null
    // auf dem Handy und mit der Tastatur geht es mit dem nächsten weiter
    if (!alle && liste.length) waehle(liste[Math.min(pos, liste.length - 1)].id, { zeigen: blattAuf }); else { if (blattAuf) o.meldung(ok.length ? zahl(ok.length, ja ? 'angenommen' : 'abgelehnt') : 'Nichts geändert', 4000); blattAuf = false; lies() }
  }
  function zurueck () {
    if (!vorher) return false
    const ids = vorher; vorher = null; fertig = ''
    zurueckM.undo()
    // Nur hier ist bekannt, welcher wiederhergestellte Text der alte ist: Stellen für alle neu schreiben
    ydoc.transact(() => { for (const v of V.liste(ydoc)) if (ids.includes(v.id) && v.passt) V.setze(ydoc, { id: v.id, from: v.from, to: v.to, neu: v.neu }, me, true) }, LEISE)
    if (an) { verlasse(); betrete() }
    lies(); return true
  }
  function klick (e) {
    const b = e.target.closest('[data-tu]'); if (!b) return
    const el = b.closest('.vs-blatt') || ort(); const id = b.closest('[data-id]')?.dataset.id; const tu = b.dataset.tu
    if (tu === 'zeig') waehle(id, { zeigen: true, blatt: true })
    if (tu === 'zurueck') { zurueck(); ort()?.querySelector('[data-tu]')?.focus() }
    if (tu === 'weiter' || tu === 'davor') { const i = liste.findIndex(v => v.id === aktiv); waehle(liste[(i + (tu === 'weiter' ? 1 : liste.length - 1)) % liste.length].id, { zeigen: true }) }
    if (tu === 'zu') { blattAuf = false; aktiv = null; lies(); view.focus() }
    if (['ja', 'nein', 'alle-ja', 'alle-nein'].includes(tu)) entscheide(id ? [id] : liste.map(v => v.id), /ja$/.test(tu)).then(() => { const z = blattAuf ? blatt : el; (z.querySelector(aktiv ? `[data-id="${CSS.escape(aktiv)}"] [data-tu="zeig"]` : '[data-tu="zurueck"]') || z.querySelector('[data-tu]'))?.focus({ preventScroll: !blattAuf && !aktiv }) })
  }
  // Handy: ein Vorschlag nach dem anderen, der Text bleibt sichtbar
  let blattAuf = false
  const blatt = document.createElement('section'); blatt.className = 'vs-blatt'; blatt.hidden = true; blatt.setAttribute('aria-label', 'Vorschläge')
  blatt.addEventListener('click', klick); work.append(blatt)
  function blattZeichne () {
    const i = liste.findIndex(v => v.id === aktiv)
    if (!schmal() || i < 0) blattAuf = false
    blatt.hidden = !blattAuf; work.classList.toggle('vs-mit-blatt', blattAuf); if (!blattAuf) { blatt.textContent = ''; return }
    const f = blatt.getRootNode().activeElement; const war = f && blatt.contains(f) && f.dataset.tu; const v = liste[i]
    blatt.innerHTML = `<div class="vs-kopf"><h2 aria-live="polite">Vorschlag ${i + 1} von ${liste.length}</h2>${liste.length > 1 ? `<button type="button" class="ibtn" data-tu="davor" aria-label="Voriger Vorschlag"><span class="vs-hoch">${icon('chev', 22)}</span></button><button type="button" class="ibtn" data-tu="weiter" aria-label="Nächster Vorschlag">${icon('chev', 22)}</button>` : ''}<button type="button" class="ibtn" data-tu="zu" aria-label="Schließen">${icon('x', 22)}</button></div><div data-id="${esc(v.id)}">${karteInnen(v)}${knoepfe(v, true)}</div>`
    if (war) blatt.querySelector(`[data-tu="${war}"]`)?.focus({ preventScroll: true })
  }
  // Handy: Der Modus steht sonst nirgends
  const streifen = document.createElement('div'); streifen.className = 'vs-streifen'; streifen.hidden = true
  streifen.innerHTML = `${icon('vorschlag', 18)}<span>Du schlägst vor. Andere entscheiden.</span><button type="button" class="btn ghost small">Fertig</button>`
  streifen.querySelector('button').onclick = () => ctx.setView('edit')
  work.prepend(streifen)

  const erweiterung = [bild, EditorView.updateListener.of(u => {
    if (!u.docChanged) return
    if (u.transactions.some(t => t.isUserEvent('input') || t.isUserEvent('delete'))) vorher = null
    if (an && !vonAussen) plane()
  }), EditorView.domEventHandlers({ click (e) { const id = e.target.closest?.('[data-vs]')?.dataset.vs; if (!id) return false; const knopf = e.target.closest('.vs-mehrere') && e.detail === 0; if (schmal()) waehle(id, { blatt: true, zeigen: true }); else { waehle(id); ctx.zeigePanel?.('comments'); ort()?.querySelector('.vs-karte.vs-an')?.scrollIntoView({ block: 'nearest' }) } if (knopf) view.contentDOM.querySelector('.vs-mehrere')?.focus(); return false } })]

  return {
    erweiterung,
    starte (v) {
      view = v; ctx.zusatz = () => liste.length
      ort()?.addEventListener('click', klick)
      arr.observeDeep(bald); ytext.observe(() => { if (arr.length) bald() })
      conn.provider.on?.('sync', bald); lies()
    },
    modus (ja) { streifen.hidden = !ja; if (ja) betrete(); else verlasse() },
    undoManager: () => (an ? um : o.undoManager),
    zurueck,
    get an () { return an }
  }
}
