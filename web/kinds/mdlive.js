// Direkt im fertigen Text schreiben (design/text-ordner-v3, Richtung A). Gespeichert wird weiter Markdown:
// CodeMirror zeigt den Text fertig an, die Zeichen („**“, „#“, „- “) sind ausgeblendet und werden beim Schreiben
// sauber gehalten. Tabellen, Bilder, Formeln und Diagramme sind Bausteine, die man direkt bedient.
import { EditorView, Decoration, WidgetType, keymap, showTooltip } from '@codemirror/view'
import { EditorState, Facet, Prec, RangeSet, StateEffect, StateField } from '@codemirror/state'
import { ensureSyntaxTree, syntaxTree, HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { insertNewlineContinueMarkup } from '@codemirror/lang-markdown'
import { deleteCharBackward, deleteCharForward, deleteGroupBackward, deleteLineBoundaryBackward } from '@codemirror/commands'
import { acceptCompletion, completionStatus } from '@codemirror/autocomplete'
import { tags } from '@lezer/highlight'
import { icon } from '../../shared/icons.js'
import { HINWEISE, hinweisArt, mdToHtml, inlineHtml } from '../../shared/markdown.js'
import { clean } from '../purify.js'
import { belebe } from '../mdbelebt.js'
import { endList, indentList } from './mdlisten.js'
import { ausgleich, marken, stilUmschalten, umgebend } from './mdstil.js'
import * as T from './mdtabelle.js'

const FORMEL = /\$\$(?!\$)((?:\\[^\n]|[^\\$\n]){1,2000}?)\$\$|\$(?!\s|\$)((?:\\[^\n]|[^\\$\n]){1,2000}?)(?<![\s\\])\$(?!\d)/g
const FORMELBLOCK = /(?:^|\n)( {0,3}\$\$[ \t]*\n?((?:(?!\$\$)[^\n]*\n?){1,200}?)\$\$[ \t]*)(?=\n|$)/g
const FNDEF = /^ {0,3}\[\^([^\]\s]{1,80})\]:[ \t]*/

// Was die Bausteine von außen brauchen: { base, undo, redo, bildErsetzen, frage, meldung }
export const WERK = Facet.define({ combine: v => v[0] || {} })

// ---------- Text lesen: was ausblenden, welche Bausteine ----------
const baum = state => ensureSyntaxTree(state, state.doc.length, 80) || syntaxTree(state)

function lesen (state) {
  const doc = state.doc; const text = doc.toString(); const tree = baum(state)
  const bloecke = []; const deko = []; const atome = []; const praefix = new Map(); const zeilen = new Map(); const kapitel = []; const zaeune = []; const links = []
  const zeile = pos => { const l = doc.lineAt(pos); let z = zeilen.get(l.from); if (!z) zeilen.set(l.from, z = { k: new Set(), ein: 0, haengt: false }); return z }
  const weg = (from, to, widget) => { if (to > from) { deko.push(Decoration.replace(widget ? { widget } : {}).range(from, to)); atome.push({ from, to }) } }
  const vorne = (from, to, widget) => { if (to > from) { weg(from, to, widget); const l = doc.lineAt(from).from; praefix.set(l, Math.max(to, praefix.get(l) || 0)) } }
  const block = (from, to, art, daten = {}) => bloecke.push({ from: doc.lineAt(from).from, to: doc.lineAt(to).to, art, text: text.slice(doc.lineAt(from).from, doc.lineAt(to).to), ...daten })

  // Formelblöcke und Inhaltsverzeichnis kennt der Markdown-Leser nicht
  const inCode = pos => { for (let n = tree.resolveInner(pos, 1); n; n = n.parent) if (/^(FencedCode|CodeBlock)$/.test(n.name)) return true; return false }
  if (text.includes('$$')) for (const m of text.matchAll(FORMELBLOCK)) { const p = m.index + m[0].indexOf(m[1]); if (m[2].trim() && !inCode(p)) block(p, p + m[1].length, 'formel', { tex: m[2].trim() }) }
  if (/\[TOC|\[\[_TOC/i.test(text)) for (const m of text.matchAll(/^ {0,3}\[(?:TOC|\[_TOC_\])\][ \t]*$/gim)) if (!inCode(m.index)) block(m.index, m.index + m[0].length, 'inhalt')
  const extra = bloecke.slice()
  const imBlock = (a, b) => extra.some(x => a < x.to && b > x.from)
  const zu = [] // schon ausgeblendete Umbrüche: [from, to]

  tree.iterate({
    enter: n => {
      const { name, from, to } = n
      if (name === 'Document') return
      if (extra.length && imBlock(from, to) && extra.some(x => from >= x.from && to <= x.to)) return false
      const oben = n.node.parent?.name === 'Document'
      let m
      if ((m = /^(?:ATX|Setext)Heading(\d)$/.exec(name))) {
        const h = Number(m[1])
        const mark = n.node.getChildren('HeaderMark')
        if (name[0] === 'A') {
          const e = doc.lineAt(from).to
          if (!/\s/.test(text[mark[0].to] || '')) return
          let p = mark[0].to; while (p < e && /[ \t]/.test(text[p])) p++
          vorne(from, p)
          if (mark[1]) { let a = mark[1].from; while (a > p && /[ \t]/.test(text[a - 1])) a--; weg(a, mark[1].to) }
          kapitel.push({ h, from: p, text: text.slice(p, mark[1]?.from ?? to).trim() })
        } else {
          const e = doc.lineAt(mark[0].from).from - 1
          weg(e, to); kapitel.push({ h, from, text: text.slice(from, e).trim() })
        }
        for (let p = doc.lineAt(from).from; p <= Math.min(to, doc.length); p = doc.lineAt(p).to + 1) zeile(p).k.add('lv-h lv-h' + Math.min(h, 4))
        return
      }
      if (name === 'Table') { if (oben && T.lies(text, from)) { block(from, to, 'tabelle'); return false } return }
      if (name === 'HorizontalRule') { if (oben) { block(from, to, 'linie'); return false } return }
      if (name === 'FencedCode') {
        const cm = n.node.getChildren('CodeMark'); const info = n.node.getChild('CodeInfo'); const sprache = info ? text.slice(info.from, info.to) : ''
        const geschlossen = cm.length > 1
        if (oben && geschlossen && sprache.toLowerCase() === 'mermaid') { block(from, to, 'diagramm', { code: text.slice(doc.lineAt(from).to + 1, Math.max(doc.lineAt(from).to + 1, doc.lineAt(cm[1].from).from - 1)) }); return false }
        const l1 = doc.lineAt(from); const l2 = doc.lineAt(to)
        for (let i = l1.number; i <= l2.number; i++) zeile(doc.line(i).from).k.add('lv-code' + (i === l1.number ? ' lv-code-a' : '') + (i === l2.number ? ' lv-code-z' : ''))
        weg(cm[0].from, l1.to, new Sprache(sprache))
        if (geschlossen) { weg(cm[1].from, cm[1].to); if (cm[1].from > l1.to + 1) atome.push({ from: doc.lineAt(cm[1].from).from - 1, to: cm[1].to }) }
        if (l1.to < l2.from) atome.push({ from: cm[0].from, to: l1.to + 1 })
        if (oben) zaeune.push({ from, to, innen: l1.to + 1, ende: geschlossen ? Math.max(l1.to + 1, doc.lineAt(cm[1].from).from - 1) : to, geschlossen })
        // Zeilen in Zitaten und Listen: Zeichen am Anfang ausblenden
        for (const q of n.node.getChildren('QuoteMark')) vorne(q.from, q.to + (text[q.to] === ' ' ? 1 : 0))
        return false
      }
      if (name === 'CodeBlock') { for (let p = from; p <= to; p = doc.lineAt(p).to + 1) zeile(p).k.add('lv-code'); return false }
      if (/^(HTMLBlock|CommentBlock|ProcessingInstructionBlock|LinkReference)$/.test(name) && !(name === 'LinkReference' && FNDEF.test(text.slice(from, to)))) { for (let p = from; p <= Math.min(to, doc.length); p = doc.lineAt(p).to + 1) zeile(p).k.add('lv-roh'); return false }
      if (name === 'Blockquote') {
        const l1 = doc.lineAt(from)
        const hm = /^ {0,3}> ?\[!([A-Za-z]{2,12})\][ \t]*/.exec(l1.text)
        const art = oben && hm && hinweisArt(hm[1])
        for (let p = l1.from; p <= to; p = doc.lineAt(p).to + 1) zeile(p).k.add(art ? `lv-hinweis lv-hin-${art}${p === l1.from ? ' lv-hin-a' : ''}${doc.lineAt(p).to >= to ? ' lv-hin-z' : ''}` : 'lv-zitat')
        if (art) { const e = l1.from + hm[0].length; const q = text.indexOf('[', from); vorne(q, e, l1.to > e ? undefined : new Wort(HINWEISE[art])) }
        return
      }
      if (name === 'QuoteMark') { if (!zu.some(([a, b]) => from >= a && from < b)) vorne(from, to + (text[to] === ' ' ? 1 : 0)); return }
      if (name === 'ListItem') {
        const mark = n.node.getChild('ListMark'); const l = doc.lineAt(from)
        let p = mark.to; if (p < l.to && !/[ \t]/.test(text[p])) return
        if (p === l.to && !/[ \t]/.test(text[p - 1] || '')) return // „-“ allein: noch kein Punkt
        while (p < l.to && /[ \t]/.test(text[p])) p++
        let tiefe = 0; for (let x = n.node; x; x = x.parent) if (x.name === 'ListItem') tiefe++
        const vor = l.text.slice(0, from - l.from)
        const a = from - /[ \t]*$/.exec(vor)[0].length
        const task = /^\[([ xX])\](?:[ \t]+|$)/.exec(text.slice(p, l.to))
        const z = zeile(from); z.k.add('lv-li'); z.ein = tiefe; z.haengt = true
        if (task) { const inh = text.slice(p + task[0].length, l.to); if (task[1] !== ' ') z.k.add('lv-fertig'); vorne(a, p + task[0].length, new Haken(task[1] !== ' ', p + 1 - a, inh.replace(/[*_~`]/g, '').slice(0, 200))) } else vorne(a, p, new Punkt(/\d/.test(text[mark.from]) ? text.slice(mark.from, mark.to) : ['•', '◦', '▪'][(tiefe - 1) % 3], tiefe))
        // weitere Absätze im Punkt: auf gleicher Höhe
        for (let i = l.number + 1; i <= doc.lines && doc.line(i).from < to; i++) { const w = doc.line(i); if (!w.text.trim()) continue; const y = zeile(w.from); if (y.ein < tiefe) y.ein = tiefe }
        return
      }
      if (name === 'Paragraph') {
        const l = doc.lineAt(from)
        const bild = oben && n.node.firstChild
        if (bild && bild.name === 'Image' && bild.from === from && !text.slice(bild.to, to).trim()) { const b = bildVon(text, bild); if (b) { block(from, to, 'bild', b); return false } }
        // Einfache Umbrüche im Absatz sind in Markdown Leerzeichen
        if (l.to < to) {
          for (let nr = l.number; doc.line(nr).to < to; nr++) {
            const a = doc.line(nr); const b = doc.line(nr + 1)
            if (FNDEF.test(b.text) || imBlock(a.from, b.to + 1) || /^ {0,3}(?:> ?)+\[![A-Za-z]+\]/.test(a.text)) { if (!/>/.test(b.text.slice(0, 4))) { const v = /^[ \t]*/.exec(b.text)[0].length; if (v) vorne(b.from, b.from + v) } continue }
            const v = /^[ \t]*(?:>[ \t]?)*[ \t]*/.exec(b.text)[0].length
            const hart = /(\\| {2,})$/.exec(a.text)
            if (hart) { weg(a.to - hart[0].length, a.to); if (v) vorne(b.from, b.from + v) } else { const w = /[ \t]*$/.exec(a.text)[0].length; weg(a.to - w, b.from + v, new Leer()); zu.push([a.to - w, b.from + v]) }
            if (hart) zu.push([b.from, b.from + v])
          }
        } else if (/\\$/.test(l.text) && to === l.to && l.to < doc.length) weg(l.to - 1, l.to)
        // Einrückung am Anfang (Absatz in einem Listenpunkt)
        const v = /^[ \t]+/.exec(l.text)
        if (v && from === l.from + v[0].length && !praefix.has(l.from)) vorne(l.from, from)
        return
      }
      if (name === 'Escape') { weg(from, from + 1); return false }
      if (name === 'InlineCode' || name === 'StrongEmphasis' || name === 'Emphasis' || name === 'Strikethrough') {
        const k = marken(n.node); if (!k) return
        weg(k.a0, k.a1); weg(k.b0, k.b1)
        if (name === 'InlineCode') { deko.push(Decoration.mark({ class: 'lv-c' }).range(k.a1, k.b0)); return false }
        return
      }
      if (name === 'Image') { const b = bildVon(text, n.node); if (b) weg(from, to, new BildImSatz(b)); return false }
      if (name === 'Link') {
        const fn = /^\[\^([^\]\s]{1,80})\]$/.exec(text.slice(from, to))
        if (fn) {
          const l = doc.lineAt(from); const d = FNDEF.exec(l.text)
          if (d && l.from + d[0].indexOf('[') === from) { vorne(l.from, l.from + d[0].length, new Punkt(fn[1] + '.', 1)); const z = zeile(from); z.k.add('lv-fn'); z.ein = 1; z.haengt = true } else weg(from, to, new Fuss(fn[1]))
          return false
        }
        const url = n.node.getChild('URL'); const lm = n.node.getChildren('LinkMark')
        if (!url || lm.length < 3 || lm[1].from <= lm[0].to) return
        weg(from, lm[0].to); weg(lm[1].from, to)
        deko.push(Decoration.mark({ class: 'lv-link' }).range(lm[0].to, lm[1].from))
        links.push({ from, to, a: lm[0].to, b: lm[1].from, url: text.slice(url.from, url.to), art: 'link' })
        return
      }
      if (name === 'Autolink') { weg(from, from + 1); weg(to - 1, to); deko.push(Decoration.mark({ class: 'lv-link' }).range(from + 1, to - 1)); links.push({ from, to, a: from + 1, b: to - 1, url: text.slice(from + 1, to - 1), art: 'roh' }); return false }
      if (name === 'URL') { deko.push(Decoration.mark({ class: 'lv-link' }).range(from, to)); links.push({ from, to, a: from, b: to, url: text.slice(from, to), art: 'roh' }) }
    }
  })
  // Formeln im Satz
  if (text.includes('$')) {
    for (const m of text.matchAll(FORMEL)) {
      const a = m.index; const b = a + m[0].length
      if (imBlock(a, b) || text[a - 1] === '\\') continue
      const n = tree.resolveInner(a, 1)
      let ok = true; for (let x = n; x; x = x.parent) if (/Code|Table|URL|HTML/.test(x.name)) ok = false
      if (!ok) continue
      // was der Markdown-Leser darin gefunden hat, gilt nicht
      for (let i = deko.length - 1; i >= 0; i--) if (deko[i].from < b && deko[i].to > a) deko.splice(i, 1)
      for (let i = atome.length - 1; i >= 0; i--) if (atome[i].from < b && atome[i].to > a) atome.splice(i, 1)
      weg(a, b, new FormelImSatz((m[1] ?? m[2]).trim()))
    }
  }
  bloecke.sort((a, b) => a.from - b.from)
  const inhalt = kapitel.filter(k => k.h <= 3)
  for (const b of bloecke) { if (b.art === 'inhalt') b.kapitel = inhalt; deko.push(Decoration.replace({ widget: new Baustein(b), block: true }).range(b.from, b.to)); atome.push({ from: b.from, to: b.to }) }

  // Leere Zeilen zwischen Absätzen sind nur Abstand
  const drin = pos => bloecke.some(b => pos > b.from && pos < b.to) || zaeune.some(z => pos >= z.from && pos <= z.to)
  const leer = l => /^[ \t]*(?:>[ \t]*)*$/.test(l.text)
  for (let i = 1; i <= doc.lines; i++) {
    if (!leer(doc.line(i)) || drin(doc.line(i).from)) continue
    let j = i; while (j < doc.lines && leer(doc.line(j + 1))) j++
    const davor = i > 1 && !/\\$/.test(doc.line(i - 1).text)
    const klein = new Set()
    if (davor && j < doc.lines + (j > i ? 1 : 0)) klein.add(i)
    if (j < doc.lines && (j - i >= 2 || (i === 1 && j > i))) klein.add(j)
    for (const k of klein) {
      const l = doc.line(k); zeile(l.from).k.add('lv-abstand')
      atome.push({ from: k > 1 ? doc.line(k - 1).to : l.from, to: Math.min(doc.length, l.to + 1) })
    }
    i = j
  }
  for (const [from, z] of zeilen) {
    if (bloecke.some(b => from >= b.from && from <= b.to)) continue
    const attributes = z.ein ? { style: `padding-left:${z.ein * 1.7}em${z.haengt ? ';text-indent:-1.7em' : ''}` } : undefined
    if (z.k.size || attributes) deko.push(Decoration.line({ class: [...z.k].join(' '), attributes }).range(from))
  }
  atome.sort((a, b) => a.from - b.from || a.to - b.to)
  const at = RangeSet.of(atome.map(a => ATOM.range(a.from, a.to)), true)
  return { deko: Decoration.set(deko, true), atome, at, bloecke, praefix, zaeune, links, tree }
}
const ATOM = Decoration.mark({})

export function bildVon (text, n) {
  const url = n.getChild('URL'); const lm = n.getChildren('LinkMark')
  if (!url || lm.length < 2) return null
  let src = text.slice(url.from, url.to); if (src.startsWith('<')) src = src.slice(1, -1)
  const g = /#(klein|mittel)$/.exec(src)
  return { src, alt: text.slice(lm[0].to, lm[1].from).replace(/\\(.)/g, '$1'), gross: g ? g[1] : '', a: lm[0].to, b: lm[1].from, u0: url.from, u1: url.to, ab: n.from, bis: n.to }
}

export const live = StateField.define({
  create: lesen,
  update: (v, tr) => tr.docChanged || syntaxTree(tr.state) !== syntaxTree(tr.startState) ? lesen(tr.state) : v,
  provide: f => [EditorView.decorations.from(f, v => v.deko), EditorView.atomicRanges.of(view => view.state.field(f, false)?.at || RangeSet.empty)]
})

// ---------- Kleine Zeichen im Text ----------
class Klein extends WidgetType { eq (o) { return JSON.stringify(o) === JSON.stringify(this) } }
class Leer extends Klein { toDOM () { const s = document.createElement('span'); s.textContent = ' '; return s } }
class Punkt extends Klein {
  constructor (t, tiefe) { super(); this.t = t; this.tiefe = tiefe }
  toDOM () { const s = document.createElement('span'); s.className = 'lv-punkt'; s.textContent = this.t; return s }
}
class Wort extends Klein { constructor (t) { super(); this.t = t } toDOM () { const s = document.createElement('span'); s.className = 'lv-wort'; s.textContent = this.t; return s } }
class Sprache extends Klein { constructor (t) { super(); this.t = t } toDOM () { const s = document.createElement('span'); s.className = 'lv-sprache'; s.textContent = this.t || 'Code'; return s } }
class Fuss extends Klein { constructor (t) { super(); this.t = t } toDOM () { const s = document.createElement('sup'); s.className = 'lv-fuss'; s.textContent = this.t; s.setAttribute('aria-label', `Fußnote ${this.t}`); return s } }
class Haken extends WidgetType {
  constructor (an, stelle, text) { super(); this.an = an; this.stelle = stelle; this.text = text }
  eq (o) { return o.an === this.an && o.stelle === this.stelle && o.text === this.text }
  toDOM (view) {
    const s = document.createElement('span'); s.className = 'lv-punkt lv-haken'
    const i = document.createElement('input'); i.type = 'checkbox'; i.className = 'md-task'; s.append(i)
    i.onchange = () => { const p = view.posAtDOM(s) + s.lv.stelle; if (/^[ xX]$/.test(view.state.sliceDoc(p, p + 1))) view.dispatch({ changes: { from: p, to: p + 1, insert: i.checked ? 'x' : ' ' }, userEvent: 'input.task' }) }
    this.fuelle(s); return s
  }
  fuelle (s) { s.lv = this; const i = s.firstChild; i.checked = this.an; i.setAttribute('aria-label', this.text.trim() || 'Aufgabe') }
  updateDOM (s) { if (!s.classList.contains('lv-haken')) return false; this.fuelle(s); return true }
  ignoreEvent () { return true }
}
class FormelImSatz extends Klein {
  constructor (tex) { super(); this.tex = tex }
  toDOM (view) {
    const s = document.createElement('button'); s.type = 'button'; s.className = 'lv-formel md'; s.title = 'Formel bearbeiten'
    s.innerHTML = '<span class="md-formel"><code></code></span>'; s.querySelector('code').textContent = this.tex
    belebe(s, { base: view.state.facet(WERK).base })
    s.onclick = async () => {
      const neu = await formelFrage(view, this.tex, false); if (neu === null) return
      const p = view.posAtDOM(s); const alt = view.state.field(live).atome.find(a => a.from === p); if (!alt) return
      view.dispatch({ changes: { from: p, to: alt.to, insert: neu ? `$${neu}$` : '' }, userEvent: 'input' }); view.focus()
    }
    return s
  }
  ignoreEvent () { return true }
}
class BildImSatz extends Klein {
  constructor (b) { super(); this.src = b.src; this.alt = b.alt; this.gross = b.gross }
  toDOM (view) { const i = document.createElement('img'); i.src = sicher(this.src, view); i.alt = this.alt; i.className = `lv-imsatz${this.gross ? ` bild-${this.gross}` : ''}`; return i }
}
const sicher = (src, view) => { try { const u = new URL(src, view.state.facet(WERK).base); return /^(https?|data|blob):$/.test(u.protocol) && !(u.protocol === 'data:' && !/^data:image\//i.test(src)) ? u.href : '' } catch { return '' } }

// ---------- Bausteine ----------
const HOEHE = { tabelle: 130, bild: 300, formel: 60, diagramm: 200, linie: 34, inhalt: 160 }
class Baustein extends WidgetType {
  constructor (b) { super(); this.b = b; this.key = b.art + '\n' + (b.art === 'inhalt' ? JSON.stringify(b.kapitel.map(k => [k.h, k.text])) : b.text) }
  eq (o) { return o.key === this.key }
  get estimatedHeight () { return this.b.art === 'tabelle' ? this.b.text.split('\n').length * 38 : HOEHE[this.b.art] }
  toDOM (view) {
    const el = document.createElement('div')
    el.className = `lv-block lv-${this.b.art} md`; el.dataset.art = this.b.art; el.contentEditable = 'false'
    ART[this.b.art].bau(el, this.b, view)
    return el
  }
  updateDOM (el, view) { if (el.dataset.art !== this.b.art || !ART[this.b.art].neu) return false; return ART[this.b.art].neu(el, this.b, view) !== false }
  ignoreEvent () { return true }
}
const holeBlock = (view, el) => { const p = view.posAtDOM(el); return view.state.field(live, false)?.bloecke.find(b => b.from === p) }
export const domVon = (view, b) => [...view.contentDOM.querySelectorAll('.lv-block')].find(el => view.posAtDOM(el) === b.from)

// Raus aus dem Baustein: in den Absatz davor oder danach, den es sonst neu gibt
export function verlasse (view, b, dir, neu = false) {
  const { state } = view; const text = state.doc
  if (dir > 0) {
    if (neu || b.to === text.length || !state.sliceDoc(b.to).trim()) {
      const rest = state.sliceDoc(b.to)
      if (!rest.trim()) view.dispatch({ changes: { from: b.to, to: text.length, insert: '\n\n' }, selection: { anchor: b.to + 2 }, scrollIntoView: true, userEvent: 'input' })
      else view.dispatch({ changes: { from: b.to, insert: '\n\n' }, selection: { anchor: b.to + 2 }, scrollIntoView: true, userEvent: 'input' })
      view.focus(); return
    }
    let p = b.to + 1; while (p < text.length && !text.lineAt(p).text.trim() && text.lineAt(p).to < text.length) p = text.lineAt(p).to + 1
    const l = text.lineAt(p); const n = state.field(live).bloecke.find(x => x.from === l.from)
    if (n) { fokus(view, n, 1); return }
    view.dispatch({ selection: { anchor: state.field(live).praefix.get(l.from) ?? l.from }, scrollIntoView: true })
  } else {
    let p = b.from - 1; while (p > 0 && !text.lineAt(p).text.trim()) p = text.lineAt(p).from - 1
    if (p < 0 || !text.lineAt(p).text.trim()) { view.dispatch({ changes: { from: 0, to: b.from, insert: '\n\n' }, selection: { anchor: 0 }, scrollIntoView: true, userEvent: 'input' }); view.focus(); return }
    const l = text.lineAt(p); const n = state.field(live).bloecke.find(x => x.to === l.to)
    if (n) { fokus(view, n, -1); return }
    const z = state.field(live).zaeune.find(x => x.to === l.to)
    view.dispatch({ selection: { anchor: z ? z.ende : l.to }, scrollIntoView: true })
  }
  view.focus()
}
export function entferne (view, b) {
  const s = view.state.doc; let to = b.to; let from = b.from
  if (s.sliceString(to, to + 2) === '\n\n') to += 2; else if (s.sliceString(from - 2, from) === '\n\n') from -= 2
  view.dispatch({ changes: { from, to }, selection: { anchor: Math.min(from, s.length - (to - from)) }, scrollIntoView: true, userEvent: 'delete' })
  view.focus()
}
function fokus (view, b, dir = 1, pos = null) {
  const el = domVon(view, b); if (!el) return
  if (b.art === 'tabelle') { const t = T.lies(view.state.doc.toString(), b.from); let r = dir > 0 ? 0 : t.rows.length - 1; let c = 0; if (pos !== null && pos > b.from && pos < b.to) t.rows.forEach((z, i) => z.cells.forEach((x, j) => { if (pos >= x.von && pos <= x.bis) { r = i; c = j } })); el.zelle(r, c, pos !== null && pos > b.from) } else (el.querySelector('[data-fokus]') || el).focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest' })
}
// Tasten an einem gewählten Baustein (Bild, Linie, Formel …)
function tasten (el, view, mehr = {}) {
  el.addEventListener('keydown', e => {
    if (e.target !== (el.querySelector('[data-fokus]') || el)) { if (e.key === 'Escape') { e.preventDefault(); (el.querySelector('[data-fokus]') || el).focus() } return }
    const b = holeBlock(view, el); if (!b) return
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? view.state.facet(WERK).redo() : view.state.facet(WERK).undo(); return }
    if (mod || e.altKey) return
    const f = { Backspace: () => entferne(view, b), Delete: () => entferne(view, b), ArrowUp: () => verlasse(view, b, -1), ArrowLeft: () => verlasse(view, b, -1), ArrowDown: () => verlasse(view, b, 1), ArrowRight: () => verlasse(view, b, 1), Escape: () => verlasse(view, b, 1), Enter: () => mehr.enter ? mehr.enter(b) : verlasse(view, b, 1, true) }[e.key]
    if (f) { e.preventDefault(); e.stopPropagation(); f() }
  })
}
const knopf = (label, ic, attr = '', text = '') => `<button type="button" ${attr} ${text ? '' : `aria-label="${label}" title="${label}"`}>${ic ? icon(ic, 18) : ''}${text ? `<span>${text}</span>` : ''}</button>`

const ART = {
  linie: { bau (el, b, view) { el.innerHTML = '<div tabindex="0" data-fokus role="separator" aria-label="Trennlinie"><hr></div>'; tasten(el, view) } },
  inhalt: {
    bau (el, b, view) {
      const h = document.createElement('div'); h.innerHTML = clean(mdToHtml('[TOC]\n\n' + b.kapitel.map(k => `${'#'.repeat(k.h)} ${k.text}`).join('\n\n')))
      const nav = h.querySelector('nav') || document.createElement('nav'); nav.tabIndex = 0; nav.dataset.fokus = ''
      el.replaceChildren(nav); tasten(el, view)
      nav.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); const k = holeBlock(view, el)?.kapitel[[...nav.querySelectorAll('a')].indexOf(a)]; if (k) { view.dispatch({ selection: { anchor: k.from }, effects: EditorView.scrollIntoView(k.from, { y: 'start', yMargin: 24 }) }); view.focus() } })
    }
  },
  formel: {
    bau (el, b, view) {
      el.innerHTML = '<div tabindex="0" data-fokus role="button"><p class="md-formel md-block"><code></code></p></div>'
      el.querySelector('code').textContent = b.tex; el.firstChild.setAttribute('aria-label', `Formel bearbeiten: ${b.tex.slice(0, 200)}`)
      belebe(el, { base: view.state.facet(WERK).base }).then(() => view.requestMeasure())
      const auf = async () => { const alt = holeBlock(view, el); const neu = await formelFrage(view, alt.tex, true); ersetze(view, el, neu, t => `$$\n${t}\n$$`) }
      el.oeffne = auf; el.firstChild.onclick = auf; tasten(el, view, { enter: auf })
    }
  },
  diagramm: {
    bau (el, b, view) {
      el.innerHTML = `<div tabindex="0" data-fokus role="button" aria-label="Diagramm bearbeiten"><pre><code class="language-mermaid"></code></pre></div><span class="lv-hinweis-knopf" aria-hidden="true">${icon('pen', 16)} Bearbeiten</span>`
      el.querySelector('code').textContent = b.code
      belebe(el, { base: view.state.facet(WERK).base }).then(() => view.requestMeasure())
      const auf = async () => { const alt = holeBlock(view, el); const neu = await view.state.facet(WERK).frage({ titel: 'Diagramm', felder: [{ name: 't', label: 'Mermaid', wert: alt.code, mehr: true, mono: true, info: 'Zum Beispiel: flowchart LR, dann A[Start] --> B[Ziel]' }], vorschau: diagrammVorschau }); ersetze(view, el, neu ? neu.t : null, t => '```mermaid\n' + t.replace(/^```.*$/gm, '') + '\n```') }
      el.oeffne = auf; el.firstChild.onclick = auf; tasten(el, view, { enter: auf })
    }
  },
  bild: {
    bau (el, b, view) {
      el.innerHTML = `<div class="lv-leiste" role="toolbar" aria-label="Bild">${knopf('', 'text', 'data-b="groesse" class="lv-nur-handy" aria-expanded="false"', 'Größe')}<span class="lv-gruppe" role="group" aria-label="Größe">${[['klein', 'Klein'], ['mittel', 'Mittel'], ['', 'Volle Breite']].map(([v, l]) => `<button type="button" data-g="${v}">${l}</button>`).join('')}</span><i></i>${knopf('', 'eye', 'data-b="alt"', '<span class="lv-breit">Bild </span>beschreiben')}${knopf('', 'image', 'data-b="neu"', 'Ersetzen')}${knopf('', 'trash', 'data-b="weg"', '<span class="sr-only-breit">Löschen</span>')}</div><div class="lv-rahmen" tabindex="0" data-fokus role="group"><img></div>`
      const img = el.querySelector('img'); img.onload = () => view.requestMeasure(); img.onerror = () => { el.classList.add('lv-bildfehler'); view.requestMeasure() }
      this.neu(el, b, view); tasten(el, view)
      const rahmen = el.querySelector('.lv-rahmen'); rahmen.addEventListener('mousedown', e => { e.preventDefault(); rahmen.focus({ preventScroll: true }) })
      const leiste = el.querySelector('.lv-leiste'); leiste.addEventListener('mousedown', e => e.preventDefault())
      leiste.addEventListener('click', async e => {
        const k = e.target.closest('button'); const x = k && holeBlock(view, el); if (!x) return
        const zurueck = () => rahmen.focus({ preventScroll: true })
        if (k.dataset.g !== undefined) { view.dispatch({ changes: { from: x.u0, to: x.u1, insert: x.src.replace(/#(klein|mittel)$/, '') + (k.dataset.g ? `#${k.dataset.g}` : '') }, userEvent: 'input' }); zurueck() }
        if (k.dataset.b === 'groesse') { const auf = el.classList.toggle('lv-groesse-auf'); k.setAttribute('aria-expanded', String(auf)) }
        if (k.dataset.b === 'weg') entferne(view, x)
        if (k.dataset.b === 'neu') view.state.facet(WERK).bildErsetzen(url => { const y = holeBlock(view, el); if (y) view.dispatch({ changes: { from: y.u0, to: y.u1, insert: url + (y.gross ? `#${y.gross}` : '') }, userEvent: 'input' }) })
        if (k.dataset.b === 'alt') {
          const r = await view.state.facet(WERK).frage({ titel: 'Bild beschreiben', felder: [{ name: 't', label: 'Beschreibung', wert: x.alt === 'Bild' ? '' : x.alt, info: 'Für alle, die das Bild nicht sehen. Zum Beispiel: Vier Schichten im Filter, oben Wasser, unten Aktivkohle.' }] })
          const y = r && holeBlock(view, el)
          if (y) view.dispatch({ changes: { from: y.a, to: y.b, insert: r.t.replace(/\s+/g, ' ').trim().replace(/[[\]\\]/g, '\\$&') || 'Bild' }, userEvent: 'input' })
          zurueck()
        }
      })
    },
    neu (el, b, view) {
      const img = el.querySelector('img'); const src = sicher(b.src, view)
      if (img.getAttribute('src') !== src) { el.classList.remove('lv-bildfehler'); img.src = src }
      img.alt = b.alt; img.className = b.gross ? `bild-${b.gross}` : ''
      el.querySelector('.lv-rahmen').setAttribute('aria-label', `Bild: ${b.alt || 'ohne Beschreibung'}`)
      for (const k of el.querySelectorAll('[data-g]')) k.setAttribute('aria-pressed', String(k.dataset.g === b.gross))
    }
  },
  tabelle: { bau: baueTabelle, neu: (el, b, view) => el.zeichne(b) }
}
function diagrammVorschau (ziel, w, base) { ziel.innerHTML = '<pre><code class="language-mermaid"></code></pre>'; ziel.querySelector('code').textContent = w.t; return belebe(ziel, { base }) }
const formelFrage = async (view, tex, block) => {
  const r = await view.state.facet(WERK).frage({ titel: 'Formel', felder: [{ name: 't', label: 'LaTeX', wert: tex, mehr: block, mono: true, info: 'Zum Beispiel: \\frac{a}{b}, x^2, \\sqrt{x}' }], vorschau: (z, w, base) => { z.innerHTML = `<p class="md-formel${block ? ' md-block' : ''}"><code></code></p>`; z.querySelector('code').textContent = w.t; return belebe(z, { base }) } })
  return r ? r.t.trim().replace(/\n\s*\n/g, '\n').replace(/\$/g, '') : null
}
function ersetze (view, el, neu, huelle) {
  const b = holeBlock(view, el)
  if (b && neu !== null) { if (neu.trim()) view.dispatch({ changes: { from: b.from, to: b.to, insert: huelle(neu.trim()) }, userEvent: 'input' }); else { entferne(view, b); return } }
  requestAnimationFrame(() => { const x = view.state.field(live, false)?.bloecke.find(y => b && y.from === b.from); if (x) fokus(view, x) })
}

function baueTabelle (el, b, view) {
  el.innerHTML = `<div class="lv-leiste" role="toolbar" aria-label="Tabelle">${knopf('Zeile darunter einfügen', 'plus', 'data-t="zeile" title="Zeile darunter einfügen"', 'Zeile')}${knopf('Spalte rechts einfügen', 'plus', 'data-t="spalte" title="Spalte rechts einfügen"', 'Spalte')}<i></i><details class="dropdown"><summary class="btn ghost">${icon('quote', 18)}<span>Ausrichten</span>${icon('chev', 16)}</summary><div class="dropdown-menu mzeilen"><button type="button" data-a="l">Links</button><button type="button" data-a="m">Mitte</button><button type="button" data-a="r">Rechts</button></div></details><details class="dropdown"><summary class="btn ghost" aria-label="Löschen" title="Löschen">${icon('trash', 18)}</summary><div class="dropdown-menu mzeilen"><button type="button" data-t="zeile-weg">Zeile löschen</button><button type="button" data-t="spalte-weg">Spalte löschen</button><button type="button" data-t="weg" class="danger-text">Tabelle löschen</button></div></details></div><div class="lv-roll"><table></table></div>`
  const tab = el.querySelector('table'); const leiste = el.querySelector('.lv-leiste')
  let ort = [0, 0]
  const lies = () => { const x = holeBlock(view, el); return x ? T.lies(view.state.doc.toString(), x.from) : null }
  const text = () => view.state.doc.toString()
  const mach = (changes, ev = 'input.format') => { if (changes.length) view.dispatch({ changes, userEvent: ev }) }
  // Beim Schreiben spiegelt die Anzeige den Rohtext (unsichtbar): So wächst die Zelle mit und nichts springt
  const spiegel = ta => { const an = ta.previousSibling; an.textContent = ta.value + '\u200b'; delete an.dataset.w; view.requestMeasure() }
  const td = (r, c) => tab.rows[r]?.cells[c]
  el.zeichne = x => {
    const t = T.lies(x.text, 0); if (!t) return false
    const kopf = t.rows[0].cells.map(z => T.zellText(x.text.slice(z.from, z.to)).replace(/[*_~`]/g, ''))
    while (tab.rows.length > t.rows.length) tab.deleteRow(-1)
    t.rows.forEach((row, r) => {
      const tr = tab.rows[r] || tab.insertRow()
      while (tr.cells.length > t.spalten) tr.deleteCell(-1)
      while (tr.cells.length < t.spalten) { const z = document.createElement(r ? 'td' : 'th'); if (!r) z.scope = 'col'; z.innerHTML = '<div class="lv-zt" aria-hidden="true"></div><textarea rows="1" spellcheck="true" autocapitalize="sentences"></textarea>'; tr.append(z) }
      for (let c = 0; c < t.spalten; c++) {
        const z = tr.cells[c]; const q = row.cells[c]; const w = q ? T.zellText(x.text.slice(q.from, q.to)) : ''
        const ta = z.lastChild; const an = z.firstChild
        z.dataset.richtung = t.richtung[c] || ''
        ta.setAttribute('aria-label', r ? `${kopf[c] || `Spalte ${c + 1}`}, Zeile ${r}` : `Spaltenkopf ${c + 1}`)
        const offen = ta.getRootNode().activeElement === ta
        if (!offen && an.dataset.w !== w) {
          an.dataset.w = w
          an.innerHTML = clean(inlineHtml(w.replace(/\|/g, '&#124;'))) || '&#8203;'
          if (an.querySelector('.md-formel')) belebe(an, { base: view.state.facet(WERK).base }).then(() => view.requestMeasure())
        }
        if (offen ? T.zellText(T.maske(ta.value)) !== w.trim() : ta.value !== w) { const p = [ta.selectionStart, ta.selectionEnd]; ta.value = w; if (offen) { ta.setSelectionRange(...p); spiegel(ta) } }
      }
    })
  }
  el.zelle = (r, c, alles) => { const ta = td(r, c)?.lastChild; if (!ta) return; ta.focus({ preventScroll: true }); if (alles) ta.select(); else ta.setSelectionRange(ta.value.length, ta.value.length); td(r, c).scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
  el.zeichne(b)
  const wo = ta => [ta.closest('tr').rowIndex, ta.parentElement.cellIndex]
  tab.addEventListener('focusin', e => { if (e.target.matches('textarea')) { ort = wo(e.target); spiegel(e.target); leiste.querySelector('[data-t="zeile-weg"]').disabled = ort[0] === 0; const t = lies(); if (t) leiste.querySelector('[data-t="spalte-weg"]').disabled = t.spalten < 2; for (const k of leiste.querySelectorAll('[data-a]')) k.setAttribute('aria-pressed', String((t?.richtung[ort[1]] || 'l') === k.dataset.a)) } })
  tab.addEventListener('focusout', e => { if (e.target.matches('textarea')) setTimeout(() => { const x = holeBlock(view, el); if (x && el.isConnected) { el.zeichne(x); view.requestMeasure() } }, 0) })
  // Klick auf den angezeigten Text öffnet die Zelle
  tab.addEventListener('mousedown', e => { const z = e.target.closest('td, th'); if (z && !e.target.matches('textarea')) { e.preventDefault(); el.zelle(z.parentElement.rowIndex, z.cellIndex) } })
  tab.addEventListener('input', e => { const t = lies(); if (!t) return; const [r, c] = wo(e.target); if (e.isComposing) { spiegel(e.target); return } if (e.target.value.includes('\n')) { const p = e.target.selectionStart; e.target.value = e.target.value.replace(/\r?\n/g, ' '); e.target.setSelectionRange(p, p) } spiegel(e.target); mach(T.setzeZelle(text(), t, r, c, e.target.value)) })
  tab.addEventListener('compositionend', e => { const t = lies(); if (t) mach(T.setzeZelle(text(), t, ...wo(e.target), e.target.value)) })
  tab.addEventListener('keydown', e => {
    const ta = e.target; if (!ta.matches('textarea') || e.isComposing) return
    const [r, c] = wo(ta); const t = lies(); if (!t) return
    const mod = e.metaKey || e.ctrlKey; const w = view.state.facet(WERK)
    const geh = () => { e.preventDefault(); e.stopPropagation() }
    const raus = dir => { geh(); const x = holeBlock(view, el); if (x) verlasse(view, x, dir) }
    if (mod && e.key.toLowerCase() === 'z') { geh(); e.shiftKey ? w.redo() : w.undo(); return }
    if (mod && e.key.toLowerCase() === 'y') { geh(); w.redo(); return }
    if (mod && /^[bie]$/i.test(e.key)) { geh(); const m = { b: '**', i: '*', e: '`' }[e.key.toLowerCase()]; huelle(ta, m); return }
    if (mod || e.altKey) return
    if (e.key === 'Tab') {
      const n = r * t.spalten + c + (e.shiftKey ? -1 : 1)
      if (n < 0) return raus(-1)
      geh(); if (n >= t.rows.length * t.spalten) mach(T.neueZeile(text(), t, r))
      el.zelle(Math.floor(n / t.spalten), n % t.spalten, true)
    } else if (e.key === 'Enter') { geh(); if (r === t.rows.length - 1) mach(T.neueZeile(text(), t, r)); el.zelle(r + 1, c) } else if (e.key === 'Escape') raus(1); else if (e.key === 'ArrowUp' && !ta.value.slice(0, ta.selectionStart).includes('\n') && ersteZeile(ta)) { if (r) { geh(); el.zelle(r - 1, c) } else raus(-1) } else if (e.key === 'ArrowDown' && letzteZeile(ta)) { if (r < t.rows.length - 1) { geh(); el.zelle(r + 1, c) } else raus(1) } else if (e.key === 'ArrowLeft' && ta.selectionEnd === 0) { if (c || r) { geh(); el.zelle(c ? r : r - 1, c ? c - 1 : t.spalten - 1) } else raus(-1) } else if (e.key === 'ArrowRight' && ta.selectionStart === ta.value.length) { if (c < t.spalten - 1 || r < t.rows.length - 1) { geh(); const z = c < t.spalten - 1 ? [r, c + 1] : [r + 1, 0]; el.zelle(...z); td(...z).lastChild.setSelectionRange(0, 0) } else raus(1) }
  })
  const huelle = (ta, m) => { const [a, z] = [ta.selectionStart, ta.selectionEnd]; const v = ta.value; const an = v.slice(a - m.length, a) === m && v.slice(z, z + m.length) === m; if (an) ta.setRangeText(v.slice(a, z), a - m.length, z + m.length, 'select'); else { ta.setRangeText(m + v.slice(a, z) + m, a, z, 'select'); ta.setSelectionRange(a + m.length, z + m.length) } ta.dispatchEvent(new Event('input', { bubbles: true })) }
  el.stil = art => { const ta = td(...ort)?.lastChild; const m = { bold: '**', italic: '*', strike: '~~', code: '`' }[art]; if (ta && m && ta.getRootNode().activeElement === ta) { huelle(ta, m); return true } return false }
  leiste.addEventListener('mousedown', e => { if (!e.target.closest('summary')) e.preventDefault() })
  leiste.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); el.zelle(...ort) } })
  leiste.addEventListener('click', e => {
    const k = e.target.closest('button'); if (!k) return
    const t = lies(); if (!t) return
    k.closest('details')?.removeAttribute('open')
    const [r, c] = ort; const s = text()
    if (k.dataset.a) mach(T.richteAus(s, t, c, k.dataset.a))
    const f = { zeile: () => { mach(T.neueZeile(s, t, r)); el.zelle(r + 1, c) }, spalte: () => { mach(T.neueSpalte(s, t, c)); el.zelle(r, c + 1) }, 'zeile-weg': () => { mach(T.loescheZeile(s, t, r), 'delete.format'); el.zelle(Math.min(r, t.rows.length - 2), c) }, 'spalte-weg': () => { mach(T.loescheSpalte(s, t, c), 'delete.format'); el.zelle(r, Math.max(0, c - 1)) }, weg: () => entferne(view, holeBlock(view, el)) }[k.dataset.t]
    if (f) f(); else el.zelle(r, c)
  })
}
const messe = (ta, bis) => { const l = parseFloat(getComputedStyle(ta).lineHeight) || 22; const d = ta.cloneNode(); d.style.cssText = `position:absolute;visibility:hidden;height:0;width:${ta.clientWidth}px`; d.value = bis; ta.parentElement.append(d); const n = Math.round(d.scrollHeight / l); d.remove(); return n }
const ersteZeile = ta => ta.scrollHeight < 60 || messe(ta, ta.value.slice(0, ta.selectionStart)) <= 1
const letzteZeile = ta => ta.scrollHeight < 60 || messe(ta, ta.value.slice(0, ta.selectionEnd)) >= messe(ta, ta.value)

// ---------- Schreiben ----------
// Stil ohne Auswahl: gilt für das nächste Zeichen. { marken: ['**'], pos, weiter } (weiter: an das Fett davor anschließen)
const setOffen = StateEffect.define()
export const offen = StateField.define({
  create: () => null,
  update (v, tr) { for (const e of tr.effects) if (e.is(setOffen)) return e.value; return v && !tr.docChanged && (!tr.selection || tr.state.selection.main.head === v.pos) ? v : null }
})
const ART_MARKE = { bold: '**', italic: '*', strike: '~~' }

export const umgebendeStile = state => umgebend(baum(state), state.selection.main.head).map(k => ({ StrongEmphasis: 'bold', Emphasis: 'italic', Strikethrough: 'strike', InlineCode: 'code' }[k.name]))
export const stilKnopf = art => view => {
  const { state } = view; const s = state.selection.main
  const el = view.contentDOM.querySelector('.lv-tabelle:focus-within'); if (el) return el.stil(art)
  if (!s.empty) {
    const r = stilUmschalten(state.doc.toString(), baum(state), s.from, s.to, art)
    if (r) view.dispatch({ changes: r.changes, selection: { anchor: r.anchor, head: r.head }, scrollIntoView: true, userEvent: 'input.format' })
    return true
  }
  const m = ART_MARKE[art]; const o = state.field(offen)
  if (o) { const l = o.weiter ? [] : o.marken; const n = l.includes(m) ? l.filter(x => x !== m) : [...l, m]; view.dispatch({ effects: setOffen.of(n.length ? { marken: n, pos: s.head, weiter: false } : null) }); return true }
  const text = state.doc.toString()
  const wort = p => /[\p{L}\p{N}]/u.test(text[p] || '')
  const um = umgebend(baum(state), s.head).find(k => k.name === { bold: 'StrongEmphasis', italic: 'Emphasis', strike: 'Strikethrough' }[art])
  if (um && um.b0 === s.head) { view.dispatch({ selection: { anchor: um.b1 } }); return true } // am Ende: normal weiterschreiben
  if (wort(s.head - 1) && wort(s.head)) {
    let a = s.head; let b = s.head; while (wort(a - 1)) a--; while (wort(b)) b++
    const r = stilUmschalten(text, baum(state), a, b, art)
    if (r) view.dispatch({ changes: r.changes, selection: { anchor: r.anchor + s.head - a }, userEvent: 'input.format' })
    return true
  }
  view.dispatch({ effects: setOffen.of({ marken: [m], pos: s.head, weiter: false }) })
  return true
}
const umkehr = m => m === '***' ? '***' : [...m.matchAll(/\*+|~~|_+|`+/g)].map(x => x[0]).reverse().join('')

const schreibfilter = EditorState.transactionFilter.of(tr => {
  if (!tr.docChanged) return tr.selection ? auswahl(tr) : tr
  if (!(tr.isUserEvent('input') || tr.isUserEvent('delete')) || tr.isUserEvent('input.format') || tr.isUserEvent('delete.format') || tr.isUserEvent('input.task')) return tr
  const s = tr.startState; const v = s.field(live, false); if (!v) return tr
  const neu = tr.newDoc.toString(); const kopf = tr.newSelection.main.head
  const mehr = []; let eff = null; let ziel = null
  let eins = null; let n = 0; tr.changes.iterChanges((a, b, c, d, ins) => { n++; eins = { a, b, c, d, ins: ins.toString() } })
  const o = s.field(offen)
  if (n === 1 && eins.a === eins.b && tr.isUserEvent('input.type') && o && eins.a === o.pos) {
    // Zeichen mit vorgewähltem Stil
    if (!eins.ins.trim()) return [tr, { effects: setOffen.of({ ...o, pos: eins.d }), sequential: true }]
    if (o.weiter) {
      const m = o.marken[0]; const vor = neu.slice(0, eins.c); const ws = /\s*$/.exec(vor)[0].length; const x = vor.length - ws - m.length
      if (vor.slice(x, x + m.length) === m) { mehr.push({ from: x, to: x + m.length }, { from: eins.d, insert: m }); ziel = eins.d - m.length }
    } else { const m = o.marken.join(''); mehr.push({ from: eins.c, insert: m }, { from: eins.d, insert: umkehr(m) }); ziel = eins.d + m.length }
    if (mehr.length) return [tr, { changes: mehr, selection: { anchor: ziel }, sequential: true }]
  }
  // Text auf einer Leerzeile direkt unter einem Absatz: ein neuer Absatz, keine Fortsetzung
  if (n === 1 && eins.a === eins.b && eins.ins.trim() && !eins.ins.startsWith('\n')) {
    const l = s.doc.lineAt(eins.a); const da = l.number > 1 ? s.doc.line(l.number - 1).text : ''
    if (!l.text.trim() && da.trim() && !/\\$/.test(da) && !v.zaeune.some(z => l.from >= z.from && l.from <= z.to) && !/^\s*>/.test(l.text) && !/^\s*(\||\$\$)/.test(da)) mehr.push({ from: tr.newDoc.lineAt(eins.c).from, insert: '\n' })
  }
  // Bausteine bleiben eigene Absätze
  for (const b of [...v.bloecke, ...v.zaeune]) {
    if (b.geschlossen === false) continue
    const x = tr.changes.mapPos(b.from, 1); const y = tr.changes.mapPos(b.to, -1)
    if (y <= x) continue
    if (tr.changes.touchesRange(b.to, b.to)) { const r = /^[ \t]*(\n?)([ \t]*\n)?/.exec(neu.slice(y, y + 200)); if (y < neu.length && neu.slice(y).trim() && !(r[1] && (r[2] || !neu.slice(y + r[0].length).split('\n')[0].trim()))) mehr.push({ from: y, insert: r[1] ? '\n' : '\n\n' }) }
    if (tr.changes.touchesRange(b.from, b.from) && x > 0 && neu.slice(0, x).trim()) { const vor = neu.slice(0, x); if (!/\n[ \t]*\n$/.test(vor)) mehr.push({ from: x, insert: vor.endsWith('\n') ? '\n' : '\n\n' }) }
  }
  try {
    const r = ausgleich(v.tree, tr.changes, neu, kopf)
    if (r) {
      mehr.push(...r.changes)
      if (r.offen) eff = r.offen
    }
    if (!mehr.length) return tr
    const cs = s.update({ changes: tr.changes }).state.changes(mehr)
    // am Leerzeichen: Schreibmarke steht dahinter, außerhalb der Markierung
    const pos = cs.mapPos(kopf, 1)
    const allein = tr.newSelection.main.empty
    return [tr, { changes: mehr, ...(allein ? { selection: { anchor: pos } } : {}), ...(eff ? { effects: setOffen.of({ ...eff, pos }) } : {}), sequential: true }]
  } catch (e) { console.warn('Markierungen nicht ausgeglichen', e); return tr }
})

// Die Schreibmarke steht nie vor einem ausgeblendeten Zeilenanfang („# “, „- “) und nie in einem Abstand
function auswahl (tr) {
  const sel = tr.newSelection.main
  if (!sel.empty || tr.newSelection.ranges.length > 1) return tr
  const v = tr.startState.field(live, false); if (!v) return tr
  const doc = tr.startState.doc; const l = doc.lineAt(sel.head); const p = v.praefix.get(l.from); const alt = tr.startState.selection.main.head
  let ziel = null
  if (p !== undefined && sel.head < p) {
    ziel = p
    if (alt === p && tr.startState.selection.main.empty) { const a = v.atome.filter(x => x.to === l.from && x.from < x.to).sort((x, y) => x.from - y.from)[0]; ziel = a ? a.from : l.from ? l.from - 1 : p }
  }
  return ziel === null || ziel === sel.head ? tr : [tr, { selection: { anchor: ziel } }]
}

const imCode = (state, pos) => state.field(live).zaeune.find(z => pos >= z.innen && pos <= z.ende)
const ZITAT = /^[ \t]*(?:>[ \t]?)+/

function neueZeile (view) {
  if (completionStatus(view.state) === 'active' && acceptCompletion(view)) return true
  // schneller getippt, als das Menü aufgeht
  if (completionStatus(view.state) === 'pending' && view.state.facet(WERK).slash?.(view)) return true
  const { state } = view; const s = state.selection.main; const v = state.field(live)
  if (!s.empty) { view.dispatch({ changes: { from: s.from, to: s.to }, selection: { anchor: s.from }, userEvent: 'delete.selection' }); return neueZeile(view) }
  const zaun = v.zaeune.find(z => s.head >= z.from && s.head <= z.to)
  if (zaun) {
    // zweimal Enter am Ende verlässt den Codeblock
    if (zaun.geschlossen && s.head === zaun.ende && state.doc.lineAt(s.head).length === 0 && s.head > zaun.innen) { view.dispatch({ changes: { from: s.head - 1, to: s.head }, userEvent: 'delete' }); const z = view.state.field(live).zaeune.find(x => x.from === zaun.from); verlasse(view, z, 1, true); return true }
    return false
  }
  const text = state.doc.toString(); const l = state.doc.lineAt(s.head)
  const leer = endList(text, s.head, s.head)
  if (leer) {
    // Zitat verlassen: auch die leere Zitatzeile davor verschwindet
    let from = leer.from; if (/^\s*>/.test(l.text)) { const d = l.number > 1 && state.doc.line(l.number - 1); if (d && /^\s*>\s*$/.test(d.text)) from = d.from }
    const insert = from < leer.from ? '\n' : leer.insert
    view.dispatch({ changes: { from, to: leer.to, insert }, selection: { anchor: from + insert.length + (from < leer.from ? 0 : leer.anchor - leer.from - leer.insert.length) }, scrollIntoView: true, userEvent: 'input' }); return true
  }
  // Offene Markierungen schließen und in der neuen Zeile wieder öffnen
  let kopf = s.head; const um = umgebend(v.tree, kopf)
  for (const k of um.slice().reverse()) if (k.b0 === kopf) kopf = k.b1
  for (const k of um) if (k.a1 === kopf) kopf = k.a0
  const mitte = umgebend(v.tree, kopf, false)
  const auf = mitte.map(k => text.slice(k.a0, k.a1)).join(''); const zu = mitte.slice().reverse().map(k => text.slice(k.b0, k.b1)).join('')
  const vor = /[ \t]*$/.exec(text.slice(l.from, kopf))[0].length; const nach = /^[ \t]*/.exec(text.slice(kopf, l.to))[0].length
  const start = v.praefix.get(l.from) ?? l.from
  const liste = /^([ \t]*(?:>[ \t]?)*[ \t]*)([-*+]|\d+[.)])[ \t]+/.test(l.text) || (/^[ \t]/.test(l.text) && start > l.from)
  if (liste) {
    if (auf) view.dispatch({ changes: { from: kopf, insert: zu + auf }, selection: { anchor: kopf + zu.length }, userEvent: 'input.format' }); else if (kopf !== s.head) view.dispatch({ selection: { anchor: kopf } })
    return insertNewlineContinueMarkup(view) || (view.dispatch(view.state.update(view.state.replaceSelection('\n'), { userEvent: 'input' })), true)
  }
  const send = (from, to, insert, anchor) => view.dispatch({ changes: { from, to, insert }, selection: { anchor }, scrollIntoView: true, userEvent: 'input.format' })
  const q = ZITAT.exec(l.text)
  if (q) {
    const titel = /^\s*>\s?\[!/.test(l.text)
    const z = q[0].trimEnd(); const ein = titel ? `\n${z} ` : `\n${z}\n${z} `
    const w = Math.max(kopf - vor, start)
    send(w, kopf + nach, zu + ein + auf, w + zu.length + ein.length + auf.length); return true
  }
  if (s.head <= start && l.length) { send(l.from, l.from, '\n\n', start + 2); return true } // am Anfang: Absatz darüber
  const w = Math.max(kopf - vor, start)
  const ein = !l.text.trim() ? '\n' : '\n\n'
  // steht danach schon ein Abstand, bleibt er
  send(w, kopf + nach, zu + ein + auf, w + zu.length + ein.length + auf.length)
  return true
}
function umbruch (view) {
  const { state } = view; const s = state.selection.main; const l = state.doc.lineAt(s.head)
  if (state.field(live).zaeune.some(z => s.head >= z.from && s.head <= z.to)) return false
  if (/^\s{0,3}#{1,6}\s/.test(l.text) || !l.text.trim()) return neueZeile(view)
  const q = ZITAT.exec(l.text); const m = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]+/.exec(l.text)
  const insert = '\\\n' + (q ? q[0] : m ? ' '.repeat(m[0].length) : /^[ \t]*/.exec(l.text)[0])
  view.dispatch({ changes: { from: s.from, to: s.to, insert }, selection: { anchor: s.from + insert.length }, scrollIntoView: true, userEvent: 'input.format' })
  return true
}

const vorBlock = (v, pos) => { const a = v.atome.filter(x => x.to === pos && x.from < x.to).sort((x, y) => x.from - y.from)[0]; const p = a && !v.bloecke.some(b => b.from === a.from) ? a.from : pos - 1; return { block: v.bloecke.find(b => b.to === p), zaun: v.zaeune.find(z => z.to === p), p } }
// über unsichtbare Zeichen im Satz hinweg, dann wie gewohnt löschen
const ueber = (view, dir) => {
  const { state } = view; let p = state.selection.main.head
  const v = state.field(live)
  for (let ok = true; ok;) { ok = false; for (const n of zeichenUm(v.tree, p)) if (dir < 0 ? n[1] === p : n[0] === p) { p = dir < 0 ? n[0] : n[1]; ok = true; break } }
  if (p !== state.selection.main.head) view.dispatch({ selection: { anchor: p } })
}
function zeichenUm (tree, pos) {
  const out = []
  tree.iterate({ from: Math.max(0, pos - 1), to: pos + 1, enter: n => { if (/^(StrongEmphasis|Emphasis|Strikethrough|InlineCode)$/.test(n.name)) { const m = marken(n.node); if (m) out.push([m.a0, m.a1], [m.b0, m.b1]) } else if (n.name === 'Link') { const lm = n.node.getChildren('LinkMark'); if (n.node.getChild('URL') && lm.length > 2) out.push([n.from, lm[0].to], [lm[1].from, n.to]) } } })
  return out.filter(([a, b]) => b > a)
}
const zurueck = weiter => view => {
  const { state } = view; const s = state.selection.main; const v = state.field(live)
  if (!s.empty || state.selection.ranges.length > 1) return false
  const l = state.doc.lineAt(s.head); const start = v.praefix.get(l.from) ?? l.from
  if (v.zaeune.some(z => s.head > z.innen && s.head <= z.ende)) return false
  const z0 = v.zaeune.find(z => s.head === z.innen)
  if (z0) { if (z0.ende === z0.innen) entferne(view, z0); return true }
  if (s.head <= start) {
    const text = state.doc.toString(); const prae = l.text.slice(0, start - l.from)
    const davor = l.number > 1 && state.doc.line(l.number - 1).text.trim() ? '\n' : ''; const danach = l.number < state.doc.lines && /^\s*\d+[.)]\s/.test(state.doc.line(l.number + 1).text) && /[-*+\d]/.test(prae) ? '\n' : ''
    const li = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]/.exec(prae)
    if (li) {
      if (li[1]) { const r = indentList(text, s.head, s.head, -1); if (r) { view.dispatch({ changes: { from: r.from, to: r.to, insert: r.insert }, selection: { anchor: r.anchor }, userEvent: 'input.format' }); return true } }
      view.dispatch({ changes: [{ from: l.from, to: start, insert: davor }, { from: l.to, insert: danach }], selection: { anchor: l.from + davor.length }, userEvent: 'delete.format' }); return true
    }
    if (/^\s*#/.test(prae)) { view.dispatch({ changes: { from: l.from, to: start, insert: davor }, selection: { anchor: l.from + davor.length }, userEvent: 'delete.format' }); return true }
    if (/^\s*>/.test(prae)) {
      const hm = /^\s*>\s?\[![^\]]*\][ \t]*/.exec(l.text)
      const ch = []; if (hm) ch.push({ from: l.from + ZITAT.exec(l.text)[0].length, to: l.from + hm[0].length }); else for (let i = l.number; i <= state.doc.lines; i++) { const x = state.doc.line(i); const m = /^\s*>[ \t]?/.exec(x.text); if (!m || (i > l.number && !x.text.slice(m[0].length).trim())) break; ch.push({ from: x.from, to: x.from + m[0].length, insert: i === l.number && davor && !/^\s*>\s*$/.test(state.doc.line(l.number - 1).text) ? '\n' : '' }) }
      const cs = state.changes(ch); view.dispatch({ changes: cs, selection: { anchor: cs.mapPos(start, 1) }, userEvent: 'delete.format' }); return true
    }
    if (l.from > 0) {
      const { block, zaun } = vorBlock(v, l.from)
      if (block || zaun) {
        // leerer Absatz dazwischen verschwindet
        if (!l.text.trim() && l.number < state.doc.lines) view.dispatch({ changes: { from: l.from, to: l.to + 1 }, userEvent: 'delete' }); else if (!l.text.trim()) view.dispatch({ changes: { from: (block || zaun).to, to: l.to }, userEvent: 'delete' })
        const nv = view.state.field(live)
        if (block) { const b = nv.bloecke.find(b => b.from === block.from); if (b) fokus(view, b, -1) } else { const z = nv.zaeune.find(z => z.from === zaun.from); view.dispatch({ selection: { anchor: z.ende } }) }
        return true
      }
    }
    return false
  }
  ueber(view, -1)
  return weiter(view)
}
const vorwaerts = view => {
  const { state } = view; const s = state.selection.main; const v = state.field(live)
  if (!s.empty || v.zaeune.some(z => s.head >= z.innen && s.head < z.ende)) return false
  const l = state.doc.lineAt(s.head)
  ueber(view, 1); const p = view.state.selection.main.head
  if (p < l.to || l.to >= state.doc.length) return deleteCharForward(view)
  let n = l.number + 1; while (n < state.doc.lines && !state.doc.line(n).text.trim()) n++
  const z = state.doc.line(n); const b = v.bloecke.find(b => b.from === z.from)
  if (b) { if (!l.text.trim()) view.dispatch({ changes: { from: l.from, to: z.from }, userEvent: 'delete' }); const x = view.state.field(live).bloecke.find(x => x.text === b.text && x.from <= b.from); if (x) fokus(view, x, 1); return true }
  if (v.zaeune.some(x => x.from === z.from)) return true
  view.dispatch({ changes: { from: p, to: v.praefix.get(z.from) ?? z.from }, userEvent: 'delete.forward' })
  return true
}
const endeRaus = view => { // Pfeil nach unten am Ende eines Codeblocks ganz unten
  if (completionStatus(view.state) === 'active') return false
  const s = view.state.selection.main; const z = view.state.field(live).zaeune.find(z => s.head >= z.innen && s.head <= z.ende)
  if (!z?.geschlossen || !s.empty || view.state.sliceDoc(z.to).trim() || view.state.doc.lineAt(s.head).to < z.ende) return false
  verlasse(view, z, 1); return true
}

// ---------- Links ----------
const linkAn = state => { const s = state.selection.main; return s.empty ? state.field(live).links.find(l => s.head >= l.a && s.head <= l.b) : null }
const oeffneUrl = u => { if (/^(https?|mailto):/i.test(u)) window.open(u, '_blank', 'noopener') }
const adresse = u => { const t = u.trim(); return !t ? '' : /^[a-z][a-z0-9+.-]*:|^[/#]/i.test(t) ? t : /^[^\s@/]+@[^\s@/]+$/.test(t) ? `mailto:${t}` : `https://${t}` }
export async function linkFrage (view) {
  const { state } = view; const s = state.selection.main; const l = linkAn(state)?.art === 'link' ? linkAn(state) : null
  const sel = state.sliceDoc(s.from, s.to).replace(/\s*\n\s*/g, ' '); const istUrl = /^https?:\/\/\S+$/.test(sel)
  const r = await state.facet(WERK).frage({ titel: l ? 'Link ändern' : 'Link einfügen', felder: [{ name: 't', label: 'Text', wert: l ? state.sliceDoc(l.a, l.b) : istUrl ? '' : sel }, { name: 'u', label: 'Adresse', wert: l ? l.url : istUrl ? sel : '', platz: 'https://', fokus: true }] })
  view.focus(); if (!r) return
  const u = adresse(r.u).replace(/\s/g, '%20').replace(/[()]/g, c => (c === '(' ? '%28' : '%29')); if (!u) { if (l) loeseLink(view, l); return }
  const neu = `[${r.t.trim() || u.replace(/^https?:\/\//, '')}](${u})`
  // Der Text kann sich inzwischen geändert haben
  const jetzt = l ? view.state.field(live).links.find(x => x.url === l.url && Math.abs(x.from - l.from) < 2000) : view.state.selection.main
  if (jetzt) view.dispatch({ changes: { from: jetzt.from, to: jetzt.to, insert: neu }, selection: { anchor: jetzt.from + neu.length }, userEvent: 'input.format', scrollIntoView: true })
}
const loeseLink = (view, l) => view.dispatch({ changes: [{ from: l.from, to: l.a }, { from: l.b, to: l.to }], userEvent: 'input.format' })
const linkTipp = StateField.define({
  create: () => null,
  update (v, tr) { const l = tr.state.field(live, false) && linkAn(tr.state); return !l ? null : v && v.l.url === l.url && v.pos === l.a ? { ...v, l } : { pos: l.a, above: false, l, create: view => {
    const dom = document.createElement('div'); dom.className = 'lv-linktipp'
    dom.innerHTML = `<span></span>${knopf('', 'globe', 'data-l="auf"', 'Öffnen')}${l.art === 'link' ? knopf('Link ändern', 'pen', 'data-l="aendern"') + knopf('Link entfernen', 'x', 'data-l="weg"') : ''}`
    dom.firstChild.textContent = l.url
    dom.onmousedown = e => e.preventDefault()
    dom.onclick = e => { const k = e.target.closest('button')?.dataset.l; const x = linkAn(view.state); if (!x) return; if (k === 'auf') oeffneUrl(x.url); if (k === 'aendern') linkFrage(view); if (k === 'weg') { loeseLink(view, x); view.focus() } }
    return { dom }
  } } },
  provide: f => showTooltip.from(f)
})

// ---------- Zusammenbau ----------
const stil = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.strong, fontWeight: '600' }, { tag: tags.emphasis, fontStyle: 'italic' }, { tag: tags.strikethrough, textDecoration: 'line-through' }
]))
const kopieren = (e, view) => {
  const s = view.state.selection.main; if (s.empty || !e.clipboardData) return false
  const md = view.state.sliceDoc(s.from, s.to)
  e.clipboardData.setData('text/plain', md)
  e.clipboardData.setData('text/html', `<div data-collabhub-md="${encodeURIComponent(md)}">${clean(mdToHtml(md))}</div>`)
  e.preventDefault()
  if (e.type === 'cut') view.dispatch({ changes: { from: s.from, to: s.to }, selection: { anchor: s.from }, userEvent: 'delete.cut', scrollIntoView: true })
  return true
}
export const liveErweiterung = werk => [
  WERK.of(werk), live, offen, schreibfilter, stil, linkTipp,
  EditorView.editorAttributes.of({ class: 'lv' }),
  Prec.highest(keymap.of([
    { key: 'Enter', run: neueZeile, shift: umbruch }, { key: 'Mod-Enter', run: v => { const s = v.state.selection.main; const z = imCode(v.state, s.head); if (!z?.geschlossen) return false; verlasse(v, z, 1, true); return true } },
    { key: 'Backspace', run: zurueck(deleteCharBackward), shift: zurueck(deleteCharBackward) }, { key: 'Mod-Backspace', mac: 'Alt-Backspace', run: zurueck(deleteGroupBackward) }, { mac: 'Mod-Backspace', run: zurueck(deleteLineBoundaryBackward) },
    { key: 'Delete', run: vorwaerts }, { key: 'ArrowDown', run: endeRaus }
  ])),
  EditorView.domEventHandlers({
    copy: kopieren, cut: kopieren,
    mousedown (e, view) {
      // Klick unter den letzten Baustein: dort weiterschreiben
      const v = view.state.field(live); const b = v.bloecke[v.bloecke.length - 1] || v.zaeune[v.zaeune.length - 1]
      const z = v.zaeune[v.zaeune.length - 1]; const l = !b ? null : z && z.to > b.to ? z : b
      if (l && !view.state.sliceDoc(l.to).trim() && e.clientY > view.coordsAtPos(l.to, -1)?.bottom + 6 && !e.target.closest('.lv-block')) { e.preventDefault(); verlasse(view, l, 1); return true }
      const a = (e.metaKey || e.ctrlKey) && view.posAtCoords({ x: e.clientX, y: e.clientY })
      if (a) { const x = v.links.find(l => a >= l.a && a <= l.b); if (x) { e.preventDefault(); oeffneUrl(x.url); return true } }
      return false
    }
  }),
  // Kommt die Schreibmarke an einen Baustein, übernimmt er
  EditorView.updateListener.of(u => {
    if (!u.selectionSet || !u.view.hasFocus) return
    const s = u.state.selection.main; const v = u.state.field(live)
    const b = v.bloecke.find(b => s.from >= b.from && s.to <= b.to && !(s.from === b.from && s.to === b.to && !s.empty)); if (!b) return
    const alt = u.startState.selection.main.head
    setTimeout(() => {
      const x = u.view.state.field(live, false)?.bloecke.find(y => y.from === b.from); if (!x || !u.view.hasFocus) return
      fokus(u.view, x, u.docChanged || alt <= s.head ? 1 : -1, s.empty ? null : s.from)
      if (!s.empty && u.docChanged) domVon(u.view, x)?.oeffne?.()
    }, 0)
  })
]
