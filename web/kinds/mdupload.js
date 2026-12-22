// Bilder hochladen: Platzhalter an der Einfügestelle, der übrige Text bleibt bedienbar (design/text-ordner-v3, Bild 312)
import { EditorView, Decoration, WidgetType } from '@codemirror/view'
import { StateEffect, StateField } from '@codemirror/state'
import { icon } from '../../shared/icons.js'

export const karteAuf = StateEffect.define({ map: (k, c) => ({ ...k, pos: c.mapPos(k.pos, 1) }) })
export const karteNeu = StateEffect.define() // { id, … } ändert, { id, weg: true } entfernt
export const karten = StateField.define({
  create: () => [],
  update (v, tr) {
    if (tr.docChanged) v = v.map(k => ({ ...k, pos: tr.changes.mapPos(k.pos, 1) }))
    for (const e of tr.effects) { if (e.is(karteAuf)) v = [...v, e.value]; if (e.is(karteNeu)) v = e.value.weg ? v.filter(k => k.id !== e.value.id) : v.map(k => k.id === e.value.id ? { ...k, ...e.value } : k) }
    return v
  },
  provide: f => EditorView.decorations.compute([f, 'doc'], s => Decoration.set(s.field(f).map(k => Decoration.widget({ widget: new Karte(k), block: true, side: 1 }).range(s.doc.lineAt(Math.min(k.pos, s.doc.length)).to)), true))
})
class Karte extends WidgetType {
  constructor (k) { super(); this.k = k }
  eq (o) { return o.k.id === this.k.id && o.k.fehler === this.k.fehler && o.k.anteil === this.k.anteil }
  toDOM () {
    const el = document.createElement('div'); el.className = 'lv-karte'; el.contentEditable = 'false'
    this.updateDOM(el); return el
  }
  updateDOM (el) {
    const k = this.k; const art = k.fehler ? 'f' : 'l'
    if (el.dataset.karte !== k.id + art) {
      el.dataset.karte = k.id + art; el.classList.toggle('lv-karte-f', !!k.fehler)
      el.innerHTML = k.fehler
        ? `<div class="lv-karte-kopf">${icon('info', 18)}<b role="alert"></b><button type="button" class="btn small" data-k="neu">Anderes Bild wählen</button><button type="button" class="ibtn" data-k="zu" aria-label="Meldung schließen">${icon('x', 18)}</button></div><p></p>`
        : `<div class="lv-karte-kopf">${icon('image', 18)}<b></b><span class="muted" role="status"></span><button type="button" class="btn ghost small" data-k="ab">Abbrechen</button></div><progress max="100" aria-label="Hochladen"></progress>`
      el.onclick = e => { const b = e.target.closest('[data-k]'); if (b) this.k.tun(b.dataset.k) }
    }
    if (k.fehler) { el.querySelector('b').textContent = `${k.name} wurde nicht eingefügt`; el.querySelector('p').textContent = k.fehler } else {
      el.querySelector('b').textContent = k.name
      const st = el.querySelector('[role=status]'); if (!st.textContent) st.textContent = 'wird hochgeladen'
      const p = el.querySelector('progress'); if (k.anteil) p.value = k.anteil; else p.removeAttribute('value')
    }
    return true
  }
  ignoreEvent () { return true }
}
