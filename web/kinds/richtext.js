// Text direkt auf der Folie bearbeiten wie in PowerPoint (contenteditable), gespeichert wird Markdown.
// Fett/Kursiv/Unterstrichen/Durchgestrichen, Listen (auch per „- “ oder „1. “ am Zeilenanfang), Einrücken mit Tab,
// Links. Einfügen kommt als reiner Text an (keine fremden Stile aus Word oder Webseiten).
import { htmlToMd, inlineMd } from '../../shared/htmlmd.js'

const exec = (cmd, val) => { try { return document.execCommand(cmd, false, val) } catch { return false } }

// Befehle für die Formatierleiste (nur bei laufender Bearbeitung)
export const RICH = {
  bold: () => exec('bold'),
  italic: () => exec('italic'),
  underline: () => exec('underline'),
  strike: () => exec('strikeThrough'),
  bullet: () => exec('insertUnorderedList'),
  number: () => exec('insertOrderedList'),
  indent: () => exec('indent'),
  outdent: () => exec('outdent'),
  link: () => {
    const sel = getSelection()
    const url = prompt('Adresse des Links (https://…)', 'https://')
    if (!url || !/^(https?:\/\/|mailto:)/i.test(url.trim())) return false
    if (sel && sel.isCollapsed) { exec('insertText', url.trim()); return true }
    return exec('createLink', url.trim())
  },
  clear: () => exec('removeFormat')
}
// Ist ein Format an der Schreibmarke aktiv? (für den gedrückten Zustand der Knöpfe)
export function richState () {
  const q = c => { try { return document.queryCommandState(c) } catch { return false } }
  return { bold: q('bold'), italic: q('italic'), underline: q('underline'), strike: q('strikeThrough'), bullet: q('insertUnorderedList'), number: q('insertOrderedList') }
}

// Feld bearbeitbar machen. onChange(markdown) bei jeder Änderung (gebündelt), onEnd() beim Verlassen.
// inline: nur eine Zeile (Titel), Enter beendet.
export function makeRich (el, { inline = false, onChange, onEnd, onKey }) {
  el.contentEditable = 'true'
  el.spellcheck = true
  el.setAttribute('role', 'textbox')
  if (!inline) el.setAttribute('aria-multiline', 'true')
  if (!inline && !el.textContent.trim()) el.innerHTML = '<p><br></p>'
  const ser = () => inline ? inlineMd(el).replace(/\s*\n\s*/g, ' ').trim() : htmlToMd(el)
  let t = null
  const flush = () => { clearTimeout(t); t = null; onChange(ser()) }
  const onInput = () => { clearTimeout(t); t = setTimeout(flush, 200) }
  const onKeydown = e => {
    if (onKey && onKey(e)) return
    const mod = (e.metaKey || e.ctrlKey) && !e.altKey
    if (e.key === 'Escape') { e.preventDefault(); el.blur(); return }
    if (inline && e.key === 'Enter') { e.preventDefault(); el.blur(); return }
    if (mod && !e.shiftKey) {
      const k = { b: 'bold', i: 'italic', u: 'underline', k: 'link' }[e.key.toLowerCase()]
      if (k) { e.preventDefault(); RICH[k](); onInput(); return }
    }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'x') { e.preventDefault(); RICH.strike(); onInput(); return }
    if (!inline && e.key === 'Tab') {
      // In Listen einrücken (wie in PowerPoint), sonst Fokus nicht verlieren
      e.preventDefault(); (e.shiftKey ? RICH.outdent : RICH.indent)(); onInput(); return
    }
    // Autoformat: „- “, „* “ oder „1. “ am Anfang eines Absatzes wird eine Liste
    if (!inline && e.key === ' ') {
      const sel = getSelection(); const n = sel?.anchorNode
      if (sel?.isCollapsed && n?.nodeType === 3 && !n.parentElement?.closest('li')) {
        const before = n.textContent.slice(0, sel.anchorOffset)
        const isFirst = !n.previousSibling
        const kind = isFirst && (/^[-*•]$/.test(before) ? 'bullet' : /^1[.)]$/.test(before) ? 'number' : null)
        if (kind) {
          // Zeichen über die Auswahl löschen (nicht am Textknoten vorbei), sonst verliert WebKit die Schreibmarke
          e.preventDefault()
          const r = document.createRange(); r.setStart(n, 0); r.setEnd(n, sel.anchorOffset)
          sel.removeAllRanges(); sel.addRange(r)
          exec('delete')
          RICH[kind](); onInput()
        }
      }
    }
  }
  const onPaste = e => {
    const text = e.clipboardData?.getData('text/plain')
    if (text == null) return
    e.preventDefault()
    exec('insertText', inline ? text.replace(/\s*\n\s*/g, ' ') : text)
  }
  const onDrop = e => { if (e.dataTransfer?.files?.length) e.preventDefault() } // Dateien gehören auf die Folie, nicht in den Text
  const end = () => {
    if (t) flush(); else onChange(ser())
    el.removeEventListener('input', onInput); el.removeEventListener('keydown', onKeydown); el.removeEventListener('paste', onPaste); el.removeEventListener('blur', end); el.removeEventListener('drop', onDrop)
    el.removeAttribute('contenteditable'); el.removeAttribute('role'); el.removeAttribute('aria-multiline')
    onEnd && onEnd()
  }
  el.addEventListener('input', onInput)
  el.addEventListener('keydown', onKeydown)
  el.addEventListener('paste', onPaste)
  el.addEventListener('drop', onDrop)
  el.addEventListener('blur', end)
  el.focus()
  return { flush: () => { if (t) flush() }, end: () => el.blur() }
}

// Schreibmarke ans Ende oder alles markieren
export function caretEnd (el, selectAll = false) {
  const r = document.createRange(); r.selectNodeContents(el); if (!selectAll) r.collapse(false)
  const s = getSelection(); s.removeAllRanges(); s.addRange(r)
}

// Markdown-Tabelle aus einer bearbeitbaren HTML-Tabelle
export function tableToMd (table) {
  const rows = [...table.querySelectorAll('tr')].map(tr => [...tr.children].map(c => inlineMd(c).replace(/\s*\n\s*/g, ' ').trim())) // | maskiert schon inlineMd (escInline)
  if (!rows.length) return ''
  const cols = Math.max(...rows.map(r => r.length))
  const line = r => `| ${Array.from({ length: cols }, (_, i) => r[i] || ' ').join(' | ')} |`
  return [line(rows[0]), `| ${Array(cols).fill('---').join(' | ')} |`, ...rows.slice(1).map(line)].join('\n')
}
