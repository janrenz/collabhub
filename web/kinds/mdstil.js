// Fett, kursiv, durchgestrichen im fertigen Text. Statt Zeichen zu verschieben, wird jeder Absatz als
// „Zeichen mit Stil“ gelesen, der Stil der Auswahl geändert und der Absatz neu geschrieben. So entstehen nie
// halbe oder überkreuzte Markierungen. Dazu: Reparatur nach dem Tippen, Löschen und Einfügen.
const BIT = { bold: 1, italic: 2, strike: 4 }
const MARKE = { 1: '**', 2: '*', 4: '~~' }
const NODE = { StrongEmphasis: 1, Emphasis: 2, Strikethrough: 4 }
const EINHEIT = /^(Paragraph|Task|ATXHeading\d|SetextHeading\d)$/
const FEST = /^(InlineCode|Image|Link|Autolink|URL|Formel|HTMLTag|Entity)$/
export const INLINE = /^(StrongEmphasis|Emphasis|Strikethrough|InlineCode)$/

// erste und letzte Markierung eines Knotens
export function marken (n) {
  const a = n.firstChild; const b = n.lastChild
  return a && b && a.from !== b.from && /Mark$/.test(a.name) && /Mark$/.test(b.name) ? { a0: a.from, a1: a.to, b0: b.from, b1: b.to } : null
}

function einheiten (tree, from, to) {
  const out = []
  tree.iterate({
    from, to, enter: n => {
      if (/Code|Table|HTMLBlock/.test(n.name) && n.name !== 'InlineCode') return false
      if (!EINHEIT.test(n.name)) return
      let a = n.from; let b = n.to
      const k = n.node
      if (n.name === 'Task') a = (k.firstChild?.to ?? a) + 1
      if (/^ATX/.test(n.name)) { const m = k.getChildren('HeaderMark'); a = m[0].to; if (m[1]) b = m[1].from }
      if (/^Setext/.test(n.name)) b = k.getChild('HeaderMark')?.from ?? b
      if (a < b) out.push({ a, b, node: k })
      return false
    }
  })
  return out
}
function lesen (text, u) {
  const n = u.b - u.a
  const stil = new Uint8Array(n); const weg = new Uint8Array(n); const fest = []
  u.node.cursor().iterate(x => {
    if (x.name === 'QuoteMark') { for (let i = Math.max(0, x.from - u.a); i < Math.min(n, x.to - u.a); i++) stil[i] |= 8 }
    const bit = NODE[x.name]
    const m = bit && marken(x.node)
    if (m) {
      for (let i = m.a1; i < m.b0; i++) stil[i - u.a] |= bit
      for (const [p, q] of [[m.a0, m.a1], [m.b0, m.b1]]) for (let i = p; i < q; i++) weg[i - u.a] = 1
    }
    if (FEST.test(x.name) && x.from >= u.a) { fest.push([x.from - u.a, x.to - u.a]); if (x.name !== 'Link') return false }
  })
  return { stil, weg, fest }
}
// Stil → Markdown. ziel: Positionen (im alten Absatz), deren neue Stelle gebraucht wird
function schreiben (t, stil, weg, ziel) {
  const z = []
  for (let i = 0; i < t.length; i++) if (!weg[i]) z.push([t[i], stil[i] & 7, i, /\s/.test(t[i]) || (stil[i] & 8)])
  // Leerraum bekommt nur, was davor und danach gilt: Markierungen liegen nie am Leerzeichen
  for (let i = 0; i < z.length;) {
    if (!z[i][3]) { i++; continue }
    let j = i; while (j < z.length && z[j][3]) j++
    const f = i && j < z.length ? z[i - 1][1] & z[j][1] : 0
    for (; i < j; i++) z[i][1] = f
  }
  let out = ''; const stapel = []; const neu = new Map()
  const bis = (i, bit) => { while (i < z.length && z[i][1] & bit) i++; return i }
  // Kursiv neben Fett: „_“ statt „*“, sonst verschmelzen die Sterne. Mitten im Wort wirkt „_“ aber nicht
  const wort = i => z[i] && /[\p{L}\p{N}]/u.test(z[i][0])
  const marke = (i, b, offen) => {
    const e = Math.min(bis(i, b), ...offen.map(([x]) => bis(i, x)))
    return b === 2 && !wort(i - 1) && !wort(e) && z.slice(Math.max(0, i - 1), e + 1).some(x => x[1] & 1) ? '_' : MARKE[b]
  }
  for (let i = 0; i <= z.length; i++) {
    const f = i < z.length ? z[i][1] : 0
    while (stapel.some(([b]) => !(f & b))) out += stapel.pop()[1]
    // am Leerzeichen geht nichts auf, erst am nächsten Zeichen
    if (i < z.length && !z[i][3]) for (const b of [1, 2, 4].filter(b => f & b && !stapel.some(([x]) => x === b)).sort((x, y) => bis(i, y) - bis(i, x) || x - y)) { const m = marke(i, b, stapel); out += m; stapel.push([b, m]) }
    if (i < z.length) { neu.set(z[i][2], out.length); out += z[i][0] }
  }
  return { out, stellen: ziel.map(p => neu.get(p)) }
}

// Auswahl [from, to] fett usw. an- oder ausschalten → { changes, anchor, head } oder null
export function stilUmschalten (text, tree, from, to, art) {
  const bit = BIT[art]
  const us = einheiten(tree, from, to).map(u => {
    const l = lesen(text, u)
    let a = Math.max(from, u.a) - u.a; let b = Math.min(to, u.b) - u.a
    for (let nochmal = true; nochmal;) { nochmal = false; for (const [p, q] of l.fest) if (a < q && b > p && (p < a || q > b)) { a = Math.min(a, p); b = Math.max(b, q); nochmal = true } }
    const drin = []
    for (let i = a; i < b; i++) if (!l.weg[i] && !(l.stil[i] & 8) && !/\s/.test(text[u.a + i])) drin.push(i)
    return { ...u, ...l, a0: a, b0: b, drin }
  }).filter(u => u.drin.length)
  if (!us.length) return null
  const an = us.every(u => u.drin.every(i => u.stil[i] & bit))
  let anchor = null; let head = null; let versatz = 0
  const changes = us.map(u => {
    const alt = text.slice(u.a, u.b)
    for (let i = u.a0; i < u.b0; i++) if (an) u.stil[i] &= ~bit; else u.stil[i] |= bit
    // Links als Ganzes: innen und außen derselbe Stil
    for (const [p, q] of u.fest) { let f = 0; for (let i = p; i < q; i++) f |= u.stil[i] & 7; if (an && p < u.b0 && q > u.a0) f &= ~bit; for (let i = p; i < q; i++) u.stil[i] = f | (u.stil[i] & 8) }
    const { out, stellen } = schreiben(alt, u.stil, u.weg, [u.drin[0], u.drin[u.drin.length - 1]])
    if (anchor === null) anchor = u.a + versatz + stellen[0]
    head = u.a + versatz + stellen[1] + 1
    versatz += out.length - alt.length
    return { from: u.a, to: u.b, insert: out }
  })
  return { changes, anchor, head }
}

// Welche Markierungen umschließen pos? Von außen nach innen; Ränder zählen mit
export function umgebend (tree, pos, rand = true) {
  const out = []; const da = new Set()
  for (const seite of [-1, 1]) {
    for (let n = tree.resolveInner(pos, seite); n; n = n.parent) {
      if (!INLINE.test(n.name) || da.has(n.from + n.name)) continue
      const m = marken(n)
      if (m && (rand ? m.a1 <= pos && pos <= m.b0 : m.a1 < pos && pos < m.b0)) { da.add(n.from + n.name); out.push({ ...m, name: n.name, from: n.from }) }
    }
  }
  return out.sort((x, y) => x.a0 - y.a0 || y.b1 - x.b1)
}

// Nach einer Eingabe: Haben Markierungen ihren Partner verloren, stehen sie um nichts oder an einem Leerzeichen?
// tree/changes gehören zum Stand davor, text ist der neue. → { changes, offen } bezogen auf text, oder null
export function ausgleich (tree, changes, text, head) {
  const out = []; let offen = null
  const knoten = new Map()
  changes.iterChangedRanges((a, b) => tree.iterate({
    from: Math.max(0, a - 1), to: b + 1, enter: n => { if (INLINE.test(n.name)) { const m = marken(n.node); if (m) knoten.set(n.from + n.name, { ...m, node: n.node, code: n.name === 'InlineCode' }) } }
  }))
  const karte = (p, q) => { const x = changes.mapPos(p, 1); const y = changes.mapPos(q, -1); return y - x === q - p ? [x, y] : null }
  const liste = [...knoten.values()]
  for (const k of liste) { k.A = karte(k.a0, k.a1); k.B = karte(k.b0, k.b1); if (k.A && k.B && k.A[1] > k.B[0]) k.A = k.B = null }
  for (const k of liste) {
    if (!k.A && !k.B) continue
    if (k.A && k.B) {
      const innen = text.slice(k.A[1], k.B[0])
      if (!innen.trim()) {
        out.push({ from: k.A[0], to: k.A[1] }, { from: k.B[0], to: k.B[1] })
        if (head >= k.A[1] && head <= k.B[0]) offen = { marken: [...(offen?.marken || []), text.slice(k.A[0], k.A[1])], weiter: false }
        continue
      }
      if (k.code) continue
      if (/\n[ \t]*\n/.test(innen)) {
        const o = text.slice(k.A[0], k.A[1])
        if (/\n[ \t]*\n[ \t]*(#{1,6} |[-*+] |\d+[.)] |>|\||```|\$\$)/.test(innen)) out.push({ from: k.A[0], to: k.A[1] }, { from: k.B[0], to: k.B[1] })
        else for (const m of innen.matchAll(/[ \t]*\n[ \t]*\n\s*/g)) { const p = k.A[1] + m.index; out.push({ from: p, insert: o }, { from: p + m[0].length, insert: o }) }
        continue
      }
      const v = /^\s*/.exec(innen)[0].length; const h = /\s*$/.exec(innen)[0].length
      if (h) {
        // alle Markierungen, die hier zusammen schließen, wandern vor das Leerzeichen
        let ende = k.B[1]; for (let p = k; (p = liste.find(x => x.B && x !== k && x.B[0] === ende));) ende = p.B[1]
        const lauf = text.slice(k.B[0], ende)
        out.push({ from: k.B[0] - h, insert: lauf }, { from: k.B[0], to: ende })
        if (head === k.B[0]) offen = { marken: [lauf], weiter: true }
      }
      if (v) {
        let an = k.A[0]; for (let p = k; (p = liste.find(x => x.A && x !== k && x.A[1] === an));) an = p.A[0]
        out.push({ from: an, to: k.A[1] }, { from: k.A[1] + v, insert: text.slice(an, k.A[1]) })
      }
    } else {
      // nur ein Ende übrig: Der Rest behält sein Format, ein leerer Rest verliert es
      const [p, q] = k.A ? [k.A[1], changes.mapPos(k.b0, 1)] : [changes.mapPos(k.a1, -1), k.B[0]]
      const [x, y] = k.A || k.B; const m = text.slice(x, y); const innen = text.slice(p, q)
      if (!innen.trim() || /\n[ \t]*\n/.test(innen)) out.push({ from: x, to: y })
      else if (k.A) out.push({ from: q - /\s*$/.exec(innen)[0].length, insert: m })
      else out.push({ from: p + /^\s*/.exec(innen)[0].length, insert: m })
    }
  }
  return out.length ? { changes: out, offen } : null
}
