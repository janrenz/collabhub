// Nach clean(): Formeln und Diagramme zeichnen. Bis dahin (und wenn das Nachladen scheitert) steht der Quelltext da.
const merker = new Map() // Quelltext → Ergebnis, damit beim Tippen nichts flackert
let laden = null
const merke = (k, v) => { if (merker.size > 300) merker.delete(merker.keys().next().value); merker.set(k, v); return v }

export async function belebe (root, { base = location.origin, dunkel = matchMedia('(prefers-color-scheme: dark)').matches } = {}) {
  const formeln = [...root.querySelectorAll('.md-formel')]
  const bilder = [...root.querySelectorAll('pre > code.language-mermaid')]
  if (!formeln.length && !bilder.length) return
  const setzeFormel = (el, r) => { if (r.html) el.innerHTML = r.html; else { el.classList.add('md-fehler'); el.title = `Formel nicht lesbar: ${r.fehler}` } }
  const setzeBild = (el, r) => {
    const pre = el.parentElement
    if (!pre) return
    if (r.src) {
      const img = document.createElement('img')
      img.src = r.src; img.width = r.w; img.height = r.h; img.alt = r.titel || `Diagramm. Quelltext: ${el.textContent.trim().slice(0, 400)}`
      const f = document.createElement('p'); f.className = 'md-diagramm'; f.append(img); pre.replaceWith(f)
    } else {
      const p = document.createElement('p'); p.className = 'md-fehler small'; p.textContent = `Diagramm nicht lesbar: ${r.fehler}`; pre.after(p)
    }
  }
  const offen = []
  const nimm = (el, key, setze, mach) => { const da = merker.get(key); if (da) setze(el, da); else offen.push(async m => { const r = await mach(m); setze(el, merke(key, r)) }) }
  for (const el of formeln) { const tex = el.textContent; const block = el.classList.contains('md-block'); nimm(el, `f${block}${tex}`, setzeFormel, m => m.formelHtml(tex, block)) }
  for (const el of bilder) { const code = el.textContent; nimm(el, `d${dunkel}${code}`, setzeBild, m => m.diagramm(code, dunkel).catch(e => ({ fehler: String(e.message || e).split('\n')[0].slice(0, 200) }))) }
  if (!offen.length) return
  let m
  try { m = await (laden ||= import(/* @vite-ignore */ `${base}/static/md/extras.js`)) } catch (e) { laden = null; console.warn('Formeln und Diagramme nicht geladen', e); return }
  for (const f of offen) await f(m)
}
