// Text (Markdown) → Word (.docx): echte Formatvorlagen, Listen, Tabellen, Fußnoten, Kontrollkästchen und Bilder.
// Bilder kommen nur aus den eigenen Medien (kein Abruf fremder Adressen), andere bleiben als Link stehen.
import katex from 'katex'
import { Math as Formel, MathRun, MathFraction, MathSuperScript, MathSubScript, MathSubSuperScript, MathRadical, AlignmentType, BorderStyle, CheckBox, Document, ExternalHyperlink, FootnoteReferenceRun, HeadingLevel, ImageRun, LevelFormat, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from 'docx'
import { tokensOf, fussnotenOf, kapitelOf, bildGroesse } from '../shared/markdown.js'
import { localMedia } from './media.js'
import { alsPng } from './boardrender.js'

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', ndash: '–', mdash: '—', hellip: '…', euro: '€', bdquo: '„', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', copy: '©', times: '×', rarr: '→', larr: '←', middot: '·', deg: '°', sect: '§', shy: '\u00ad' }
// Zeichen, die in XML nicht vorkommen dürfen, fallen weg (sonst öffnet Word die Datei nicht)
const klar = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '') // eslint-disable-line no-control-regex
const text = s => klar(String(s ?? '').replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|\w{2,8});/gi, (m, e) => {
  if (e[0] !== '#') return NAMED[e] ?? m
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ''
}))

// Bildmaße aus dem Dateikopf
export function bildMass (b) {
  if (b[0] === 0x89) return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (b.toString('ascii', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)]
  if (b.toString('ascii', 0, 4) === 'RIFF') {
    const f = b.toString('ascii', 12, 16)
    if (f === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
    if (f === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >>> 14) & 0x3fff)] }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  }
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue }
    const m = b[i + 1]
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
    if (m === 0xff || (m >= 0xd0 && m <= 0xd9)) { i += m === 0xff ? 1 : 2; continue }
    i += 2 + b.readUInt16BE(i + 2)
  }
  return null
}

const BREITE = 600 // nutzbare Breite einer A4-Seite in Pixeln (96 dpi)
async function bild (t) {
  const alt = text(t.text) || 'Bild'
  const ersatz = () => /^https?:\/\//i.test(t.href || '') ? new ExternalHyperlink({ link: t.href, children: [new TextRun({ text: `[Bild: ${alt}]`, style: 'Hyperlink' })] }) : new TextRun({ text: `[Bild: ${alt}]` })
  const m = localMedia(String(t.href || '').replace(/#(klein|mittel)$/, ''))
  if (!m) return ersatz()
  try {
    const [w, h] = bildMass(m.data)
    if (!(w > 0 && h > 0)) return ersatz()
    const s = Math.min(1, BREITE * ({ klein: 0.35, mittel: 0.65 }[bildGroesse(t.href)] || 1) / w, 800 / h)
    const webp = m.type === 'image/webp'
    if (webp && w * h > 40e6) return ersatz() // Umwandeln bräuchte zu viel Speicher
    const data = webp ? await alsPng(m.data, m.type, w, h) : m.data
    return new ImageRun({ type: webp ? 'png' : { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' }[m.type], data, transformation: { width: Math.round(w * s), height: Math.round(h * s) }, altText: { name: alt, title: alt, description: alt } })
  } catch { return ersatz() }
}

const LINIE = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' }
const TIEFE = 6
const EIN = 360
const stufen = (format, zeichen, start) => Array.from({ length: TIEFE }, (_, level) => ({ level, format, text: zeichen(level), start: level ? 1 : start, alignment: AlignmentType.START, style: { paragraph: { indent: { left: EIN * (level + 1), hanging: EIN } } } }))

// Nur der Text aus HTML; wiederholt, bis nichts mehr übrig ist (verschachtelte Reste wie <<b>script>)
const ohneTags = html => {
  let s = html.replace(/<br\s*\/?>/gi, ' ')
  for (let alt = ''; alt !== s;) { alt = s; s = s.replace(/<!--[\s\S]*?-->|<[^>]+>/g, '') }
  return s
}

// LaTeX → echte Word-Formel, über das MathML von KaTeX. Was Word so nicht kennt (z. B. Matrizen), bleibt LaTeX-Text.
export function wordFormel (tex) {
  try {
    const alles = katex.renderToString(tex, { output: 'mathml', throwOnError: true, trust: false, strict: 'ignore', maxExpand: 300 })
    const xml = alles.slice(alles.indexOf('<math'), alles.indexOf('</math>') + 7)
    const stapel = [{ name: 'root', kinder: [] }]
    for (const m of xml.matchAll(/<(\/?)([a-z]+)([^>]*)>|([^<]+)/g)) {
      const oben = stapel[stapel.length - 1]
      if (m[4] !== undefined) oben.kinder.push(m[4]); else if (m[1]) stapel.pop(); else { const n = { name: m[2], attr: m[3], kinder: [] }; oben.kinder.push(n); if (!m[3].endsWith('/')) stapel.push(n) }
    }
    const inhalt = n => n.kinder.map(k => typeof k === 'string' ? k : inhalt(k)).join('')
    const alle = l => l.filter(k => typeof k !== 'string').flatMap(bau)
    const bau = n => {
      const k = n.kinder.filter(x => typeof x !== 'string'); const g = i => k[i] ? bau(k[i]) : []
      switch (n.name) {
        case 'annotation': return []
        case 'mi': case 'mo': case 'mn': case 'mtext': { const s = text(inhalt(n)).replace(/[\u2061-\u2064]/g, ''); return s ? [new MathRun(s)] : [] }
        case 'mspace': return [new MathRun(' ')]
        case 'mfrac': return [new MathFraction({ numerator: g(0), denominator: g(1) })]
        case 'msup': case 'mover': return [new MathSuperScript({ children: g(0), superScript: g(1) })]
        case 'msub': case 'munder': return [new MathSubScript({ children: g(0), subScript: g(1) })]
        case 'msubsup': case 'munderover': return [new MathSubSuperScript({ children: g(0), subScript: g(1), superScript: g(2) })]
        case 'msqrt': return [new MathRadical({ children: alle(n.kinder) })]
        case 'mroot': return [new MathRadical({ children: g(0), degree: g(1) })]
        case 'math': case 'semantics': case 'mrow': case 'mstyle': case 'root': case 'span': case 'mpadded': return alle(n.kinder)
        default: throw new Error(n.name)
      }
    }
    // Akzente wie \vec oder \bar wären als Hochstellung falsch
    if (/accent="true"|<mtable|<menclose/.test(xml)) throw new Error('nicht darstellbar')
    return new Formel({ children: alle(stapel[0].kinder) })
  } catch { return new TextRun({ text: klar(tex), font: 'Consolas' }) }
}

export async function toDocx (md, title) {
  const tokens = tokensOf(md)
  const noten = fussnotenOf(tokens)
  const nummer = new Map(); const footnotes = {}
  const starts = new Set([1]); let instanz = 0

  // Zeilen-Inhalt: f = laufendes Format
  async function inline (list, f = {}) {
    const out = []
    const auf = { ...f } // <u>, <sub>, <sup> als HTML im Text
    for (const t of list || []) {
      const g = { ...f, ...auf }
      switch (t.type) {
        case 'strong': out.push(...await inline(t.tokens, { ...g, bold: true })); break
        case 'em': out.push(...await inline(t.tokens, { ...g, italics: true })); break
        case 'del': out.push(...await inline(t.tokens, { ...g, strike: true })); break
        case 'codespan': out.push(new TextRun({ ...g, text: klar(t.text), font: 'Consolas', shading: { type: ShadingType.CLEAR, fill: 'F2F2F2' } })); break
        case 'br': out.push(new TextRun({ break: 1 })); break
        case 'image': out.push(await bild(t)); break
        case 'checkbox': out.push(new CheckBox({ checked: !!t.checked, checkedState: { value: '2612', font: 'MS Gothic' }, uncheckedState: { value: '2610', font: 'MS Gothic' } }), new TextRun({ text: ' ' })); break
        case 'link': {
          const kinder = await inline(t.tokens, { ...g, style: 'Hyperlink' })
          if (/^(https?:|mailto:)/i.test(t.href || '')) out.push(new ExternalHyperlink({ link: klar(t.href), children: kinder })); else out.push(...kinder)
          break
        }
        case 'formel': out.push(wordFormel(t.text)); break
        case 'fussnote': {
          if (!noten.has(t.id)) { out.push(new TextRun({ ...g, text: text(t.raw) })); break }
          // Word kann eine Fußnote nur einmal verankern; weitere Verweise bekommen dieselbe Nummer hochgestellt.
          // In Fußnoten selbst erlaubt Word keine Fußnoten.
          const da = nummer.get(t.id)
          if (da || f.inNote) { out.push(new TextRun({ ...g, text: String(da || t.id), superScript: true })); break }
          const n = nummer.size + 1
          nummer.set(t.id, n)
          footnotes[n] = { children: (await bloecke(noten.get(t.id), { note: true })).filter(p => p instanceof Paragraph) }
          if (!footnotes[n].children.length) footnotes[n].children.push(new Paragraph({}))
          out.push(new FootnoteReferenceRun(n))
          break
        }
        case 'html': {
          const m = /^<(\/?)(u|sub|sup|br|b|strong|i|em|s|del)\b[^>]*>/i.exec(t.raw)
          if (!m) break
          const n = m[2].toLowerCase()
          if (n === 'br') { out.push(new TextRun({ break: 1 })); break }
          const [k, v] = { u: ['underline', {}], sub: ['subScript', true], sup: ['superScript', true], b: ['bold', true], strong: ['bold', true], i: ['italics', true], em: ['italics', true], s: ['strike', true], del: ['strike', true] }[n]
          if (m[1]) delete auf[k]; else auf[k] = v
          break
        }
        default:
          if (t.tokens?.length) out.push(...await inline(t.tokens, g))
          else { const { inNote, ...r } = g; out.push(new TextRun({ ...r, text: text(t.text ?? t.raw).replace(/\n/g, ' ') })) }
      }
    }
    return out
  }

  async function bloecke (list, o = {}) {
    const out = []
    const abs = o.absatz || {}
    const f = o.note ? { inNote: true } : {}
    for (const t of list || []) {
      switch (t.type) {
        case 'heading': out.push(new Paragraph({ ...abs, heading: HeadingLevel[`HEADING_${Math.min(6, t.depth)}`], children: await inline(t.tokens, f) })); break
        case 'paragraph': case 'text': out.push(new Paragraph({ ...abs, children: await inline(t.tokens || [t], f) })); break
        case 'code': t.text.split('\n').forEach((l, i, a) => out.push(new Paragraph({ ...abs, style: 'Codeblock', spacing: { before: i ? 0 : 80, after: i === a.length - 1 ? 160 : 0 }, children: [new TextRun(klar(l))] }))); break
        case 'hr': out.push(new Paragraph({ border: { bottom: { ...LINIE, space: 1 } }, children: [] })); break
        case 'formelBlock': out.push(new Paragraph({ ...abs, alignment: AlignmentType.CENTER, children: [wordFormel(t.text)] })); break
        case 'hinweis': {
          const farbe = { hinweis: '2F6FBF', tipp: '1A7F4B', wichtig: '7A4FBF', achtung: '9A6700', vorsicht: 'C0362C' }[t.art]
          const stil = { ...abs, style: 'Hinweis', border: { left: { style: BorderStyle.SINGLE, size: 18, color: farbe, space: 10 } } }
          out.push(new Paragraph({ ...stil, keepNext: true, children: [new TextRun({ text: klar(t.titel), bold: true, color: farbe })] }), ...await bloecke(t.tokens, { ...o, absatz: stil }))
          break
        }
        case 'inhalt': for (const k of kapitelOf(tokens).filter(k => k.depth <= 3)) out.push(new Paragraph({ ...abs, indent: { left: EIN * (k.depth - 1) }, spacing: { after: 40 }, children: [new TextRun(klar(k.text))] })); break
        case 'blockquote': out.push(...await bloecke(t.tokens, { ...o, absatz: { ...abs, style: 'Zitatblock' } })); break
        case 'list': out.push(...await liste(t, o)); break
        case 'table': out.push(await tabelle(t, f), new Paragraph({ spacing: { after: 80 }, children: [] })); break
        case 'html': { const r = text(ohneTags(t.text)).trim(); if (r) out.push(new Paragraph({ ...abs, children: [new TextRun(r.replace(/\s+/g, ' '))] })); break }
        default: break // Leerraum, Link-Definitionen, Fußnotentexte
      }
    }
    return out
  }

  async function liste (t, o) {
    const out = []
    const level = Math.min(TIEFE - 1, o.level ?? 0)
    const start = t.ordered ? Math.min(32767, Math.max(0, Number(t.start) || 0)) : 0
    const zahl = !level && t.ordered ? start : 1
    if (t.ordered) starts.add(zahl)
    const numbering = t.ordered ? { reference: `zahlen-${zahl}`, level, instance: ++instanz } : { reference: 'punkte', level }
    for (const item of t.items) {
      const rest = [...item.tokens]
      // Text und Kontrollkästchen am Anfang gehören in die Zeile mit dem Punkt
      const kopf = []
      while (rest.length && ['text', 'paragraph', 'checkbox'].includes(rest[0].type)) { const x = rest.shift(); kopf.push(x); if (x.type !== 'checkbox') break }
      const kinder = kopf.flatMap(x => x.type === 'checkbox' ? [x] : x.tokens || [x])
      out.push(new Paragraph({ ...(item.task ? { indent: { left: EIN * (level + 1), hanging: EIN } } : { numbering }), spacing: { after: 60 }, children: await inline(kinder, o.note ? { inNote: true } : {}) }))
      out.push(...await bloecke(rest, { ...o, level: level + 1, absatz: { indent: { left: EIN * (level + 1) } } }))
    }
    return out
  }

  async function tabelle (t, f) {
    const al = i => ({ center: AlignmentType.CENTER, right: AlignmentType.RIGHT })[t.align[i]] || AlignmentType.LEFT
    const zelle = async (c, i, kopf) => new TableCell({ margins: { top: 60, bottom: 60, left: 100, right: 100 }, ...(kopf ? { shading: { type: ShadingType.CLEAR, fill: 'F2F2F2' } } : {}), children: [new Paragraph({ alignment: al(i), spacing: { after: 0 }, children: await inline(c.tokens, { ...f, ...(kopf ? { bold: true } : {}) }) })] })
    const zeile = async (cells, kopf) => { const out = []; for (let i = 0; i < cells.length; i++) out.push(await zelle(cells[i], i, kopf)); return new TableRow({ tableHeader: kopf, cantSplit: true, children: out }) }
    const rows = [await zeile(t.header, true)]
    for (const r of t.rows) rows.push(await zeile(r, false))
    return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: LINIE, bottom: LINIE, left: LINIE, right: LINIE, insideHorizontal: LINIE, insideVertical: LINIE }, rows })
  }

  const children = await bloecke(tokens)
  const h = (size, before) => ({ run: { size, bold: true, color: '1F2328', font: 'Calibri' }, paragraph: { keepNext: true, spacing: { before, after: 120 } } })
  const doc = new Document({
    title: klar(title), creator: 'CollabHub', lastModifiedBy: 'CollabHub',
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 22, language: { value: 'de-DE' } }, paragraph: { spacing: { after: 140, line: 276 } } },
        heading1: h(36, 320), heading2: h(28, 280), heading3: h(24, 240), heading4: h(22, 200), heading5: h(22, 200), heading6: h(22, 200)
      },
      paragraphStyles: [
        { id: 'Codeblock', name: 'Codeblock', basedOn: 'Normal', run: { font: 'Consolas', size: 19 }, paragraph: { spacing: { line: 250 } } },
        { id: 'Hinweis', name: 'Hinweis', basedOn: 'Normal', paragraph: { indent: { left: 240 } } },
        { id: 'Zitatblock', name: 'Zitatblock', basedOn: 'Normal', run: { color: '57606A' }, paragraph: { indent: { left: 360 } } }
      ]
    },
    numbering: { config: [
      { reference: 'punkte', levels: stufen(LevelFormat.BULLET, l => ['•', '◦', '▪'][l % 3]) },
      ...[...starts].map(s => ({ reference: `zahlen-${s}`, levels: stufen(LevelFormat.DECIMAL, l => `%${l + 1}.`, s) }))
    ] },
    footnotes,
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1417, right: 1417, bottom: 1134, left: 1417 } } }, children: children.length ? children : [new Paragraph({})] }]
  })
  return Packer.toBuffer(doc)
}
