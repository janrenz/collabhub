// Gliederung → Foliensatz: macht aus einer Markdown-Gliederung Folien mit passenden Layouts.
// Überschriften werden Folien, der Text darunter der Inhalt. Ohne Überschriften wird jeder
// Listenpunkt der obersten Ebene eine Folie, seine Unterpunkte der Inhalt.
import { MAX_ITEMS } from './slidedata.js'

const MAX_SLIDES = 80
const MAX_BULLETS = 7 // mehr Punkte passen nicht gut auf eine Folie: dann aufteilen

const isBullet = l => /^\s*([-*+]|\d+[.)])\s+/.test(l)
const unbullet = l => l.replace(/^\s*([-*+]|\d+[.)])\s+/, '')
const indentOf = l => l.match(/^\s*/)[0].replace(/\t/g, '  ').length
const trimBlock = lines => {
  const a = [...lines]
  while (a.length && !a[0].trim()) a.shift()
  while (a.length && !a[a.length - 1].trim()) a.pop()
  return a
}

// Notizen: Zeilen ab „Notiz:“/„Notizen:“/„Sprechernotiz:“ gehören in die Referentennotizen
function splitNotes (lines) {
  const i = lines.findIndex(l => /^\s*(Sprecher)?notiz(en)?\s*:/i.test(l))
  if (i < 0) return { lines, notes: '' }
  const notes = [lines[i].replace(/^\s*(Sprecher)?notiz(en)?\s*:\s*/i, ''), ...lines.slice(i + 1)].join('\n').trim()
  return { lines: lines.slice(0, i), notes }
}

const NUMBER = /^[~≈+−-]?\s*[\d.,]+\s*(%|‰|€|\$|°|x|×|k|K|Mio\.?|Mrd\.?|Tsd\.?)?$/
const IMAGE = /^!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)$/

// Wählt das Layout für eine Folie mit Titel und Inhaltszeilen
export function guessLayout (title, lines) {
  const body = trimBlock(lines)
  const text = body.join('\n')
  const filled = body.filter(l => l.trim())
  const bullets = filled.filter(isBullet)
  const allBullets = filled.length > 0 && bullets.length === filled.length
  const top = bullets.filter(l => indentOf(l) === Math.min(...bullets.map(indentOf)))

  if (!filled.length) return { layout: 'section', title, body: '' }
  // Bild: eine Zeile ![Alt](https://…), Rest ist Bildunterschrift/Text
  const img = filled.find(l => IMAGE.test(l.trim()))
  if (img) return { layout: 'image', title, image: img.trim().match(IMAGE)[2], body: body.filter(l => l !== img).join('\n').trim() }
  // Tabelle
  if (filled.length >= 2 && filled.every(l => l.trim().startsWith('|')) && /^\s*\|?\s*:?-{3,}/.test(filled[1])) return { layout: 'table', title, body: text }
  // Zitat: nur >-Zeilen
  if (filled.every(l => /^\s*>/.test(l))) return { layout: 'quote', title, body: filled.map(l => l.replace(/^\s*>\s?/, '')).join('\n') }
  // Große Zahl: Titel ist eine Zahl („87 %“, „3,5 Mio.“)
  if (NUMBER.test(String(title).trim()) && filled.length <= 3) return { layout: 'number', title, body: text }
  // Zwei Spalten: Inhalt durch eine Zeile „---“ oder „|||“ geteilt
  const sep = body.findIndex(l => /^\s*(-{3,}|\|{3})\s*$/.test(l))
  if (sep > 0) return { layout: 'two', title, body: trimBlock(body.slice(0, sep)).join('\n'), body2: trimBlock(body.slice(sep + 1)).join('\n') }
  if (allBullets && top.length === bullets.length) {
    const items = top.map(unbullet)
    // Diagramm: jede Zeile „Bezeichnung: Zahl“
    if (items.length >= 2 && items.length <= 12 && items.every(t => /^[^:]{1,40}:\s*[-+]?[\d.,]+\s*%?$/.test(t))) return { layout: 'chart', title, body: items.join('\n'), chart: 'bar' }
    // Zeitstrahl: jede Zeile beginnt mit Jahr/Datum/Schritt und Doppelpunkt
    if (items.length >= 2 && items.length <= MAX_ITEMS.timeline && items.every(t => /^(\d{1,2}\.\s?\d{1,2}\.(\d{2,4})?|\d{4}|Q[1-4](\s\d{4})?|(Schritt|Phase|Woche|Tag|Stufe)\s*\d+|\d{1,2}:\d{2})\s*[:–-]\s*\S/i.test(t))) return { layout: 'timeline', title, body: items.map(t => `- ${t}`).join('\n') }
    // Karten: jede Zeile beginnt mit **Fett**
    if (items.length >= 2 && items.length <= MAX_ITEMS.cards && items.every(t => /^\*\*[^*]+\*\*/.test(t))) return { layout: 'cards', title, body: items.map(t => `- ${t}`).join('\n') }
  }
  return { layout: 'text', title, body: text }
}

// Zu lange Aufzählungen auf mehrere Folien verteilen („(Forts.)“)
function splitLong (s) {
  if (s.layout !== 'text') return [s]
  const lines = s.body.split('\n')
  const tops = lines.map((l, i) => (isBullet(l) && indentOf(l) === 0 ? i : -1)).filter(i => i >= 0)
  if (tops.length <= MAX_BULLETS || tops.length !== lines.filter(l => isBullet(l) && indentOf(l) === 0).length || !isBullet(lines[0])) return [s]
  const out = []
  for (let k = 0; k < tops.length; k += MAX_BULLETS) {
    const from = tops[k]; const to = tops[k + MAX_BULLETS] ?? lines.length
    out.push({ ...s, title: k ? `${s.title} (Forts.)` : s.title, body: lines.slice(from, to).join('\n').trim(), notes: k ? '' : s.notes })
  }
  return out
}

const finish = s => ({ layout: s.layout, title: s.title || '', body: s.body || '', body2: s.body2 || '', image: s.image || '', notes: s.notes || '', ...(s.chart ? { chart: s.chart } : {}) })

export function outlineToSlides (md) {
  const src = String(md || '').replace(/\r\n?/g, '\n')
  const lines = src.split('\n')
  const heads = []
  let fence = false
  lines.forEach((l, i) => {
    if (/^\s*```/.test(l)) fence = !fence
    const m = !fence && l.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (m) heads.push({ i, level: m[1].length, text: m[2].trim() })
  })
  const slides = []
  if (heads.length) {
    const top = Math.min(...heads.map(h => h.level))
    const topCount = heads.filter(h => h.level === top).length
    const deeper = heads.some(h => h.level > top)
    // Text vor der ersten Überschrift: Untertitel der Titelfolie
    const pre = trimBlock(lines.slice(0, heads[0].i))
    heads.forEach((h, k) => {
      const { lines: body, notes } = splitNotes(lines.slice(h.i + 1, heads[k + 1]?.i ?? lines.length))
      const isTitle = k === 0 && h.level === top && topCount === 1 && deeper
      if (isTitle) { slides.push({ layout: 'title', title: h.text, body: trimBlock([...pre, ...body]).join('\n'), notes }); return }
      if (h.level === top && deeper && !trimBlock(body).length) { slides.push({ layout: 'section', title: h.text, notes }); return }
      for (const s of splitLong({ ...guessLayout(h.text, body), notes })) slides.push(s)
    })
  } else {
    // Reine Aufzählung: Punkte der obersten Ebene werden Folien
    const filled = lines.filter(l => l.trim())
    if (!filled.length) return []
    const bullets = filled.filter(isBullet)
    if (!bullets.length) {
      // Absätze: erster wird Titelfolie, jeder weitere eine Textfolie mit erster Zeile als Titel
      const paras = src.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
      paras.forEach((p, k) => {
        const [first, ...rest] = p.split('\n')
        slides.push(k ? guessLayout(first.trim(), rest) : { layout: 'title', title: first.trim(), body: rest.join('\n').trim() })
      })
    } else {
      const base = Math.min(...bullets.map(indentOf))
      let cur = null
      const intro = []
      for (const l of lines) {
        if (isBullet(l) && indentOf(l) === base) {
          if (cur) slides.push(cur)
          cur = { title: unbullet(l).trim(), lines: [] }
        } else if (cur) cur.lines.push(l)
        else if (l.trim()) intro.push(l)
      }
      if (cur) slides.push(cur)
      // Unterpunkte eine Ebene nach links rücken
      for (let k = 0; k < slides.length; k++) {
        const s = slides[k]
        const sub = s.lines.filter(l => l.trim())
        const shift = sub.length ? Math.min(...sub.map(indentOf)) : 0
        const { lines: body, notes } = splitNotes(s.lines.map(l => l.slice(Math.min(shift, indentOf(l)))))
        slides[k] = { ...guessLayout(s.title, body), notes }
      }
      if (intro.length) slides.unshift({ layout: 'title', title: intro[0].trim().replace(/^#+\s*/, ''), body: intro.slice(1).join('\n').trim() })
      // Folien ohne Inhalt sind hier Stichpunkte, keine Kapitel
      for (const s of slides) if (s.layout === 'section') s.layout = 'text'
    }
  }
  return slides.slice(0, MAX_SLIDES).map(finish)
}
