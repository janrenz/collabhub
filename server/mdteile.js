// Überschriften und Abschnitte in Markdown (Werkzeuge replace_section, insert; Gliederung beim Lesen).
export function headings (md) {
  const out = []
  let pos = 0
  let fence = false
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    const m = !fence && /^(#{1,6})\s+(.*)$/.exec(line)
    if (m) out.push({ level: m[1].length, text: m[2].trim(), start: pos, end: pos + line.length })
    pos += line.length + 1
  }
  return out
}
export function findSection (md, heading) {
  const hs = headings(md)
  const want = heading.replace(/^#+\s*/, '').trim().toLowerCase()
  const i = hs.findIndex(h => h.text.toLowerCase() === want)
  if (i < 0) return null
  const h = hs[i]
  const next = hs.slice(i + 1).find(n => n.level <= h.level)
  return { heading: h, bodyStart: Math.min(h.end + 1, md.length), end: next ? next.start : md.length }
}
