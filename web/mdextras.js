// Formeln (KaTeX → MathML) und Diagramme (Mermaid) in fertigem Markdown. Eigenes Bündel dist/md, nur nachgeladen,
// wenn ein Text so etwas enthält (web/mdbelebt.js). Eingaben kommen aus Dokumenten: beides wird als fremd behandelt.
import katex from 'katex'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// MathML braucht keine Schriften und kein CSS, Screenreader lesen es vor. trust: false sperrt \href, \includegraphics usw.
export function formelHtml (tex, block) {
  try { return { html: katex.renderToString(tex, { output: 'mathml', displayMode: block, throwOnError: true, trust: false, strict: 'ignore', maxExpand: 300, maxSize: 50 }) } } catch (e) { return { fehler: String(e.message || '').replace(/^KaTeX parse error: /, '') } }
}

let nr = 0
let reihe = Promise.resolve() // Mermaid zeichnet eins nach dem anderen
// Das SVG kommt als <img>: Darin laufen keine Skripte, und es lädt nichts nach
export function diagramm (code, dunkel) {
  const job = reihe.then(async () => {
    if (code.length > 20_000) throw new Error('Das Diagramm ist zu groß.')
    const { default: mermaid } = await import('mermaid')
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dunkel ? 'dark' : 'neutral', htmlLabels: false, flowchart: { htmlLabels: false }, fontFamily: 'Arial, Helvetica, sans-serif', maxTextSize: 20_000, maxEdges: 300, suppressErrorRendering: true })
    const { svg } = await mermaid.render(`mmd-${++nr}`, code)
    const doc = new DOMParser().parseFromString(svg, 'text/html').querySelector('svg')
    const [, , w, h] = (doc.getAttribute('viewBox') || '0 0 600 400').split(/[\s,]+/).map(Number)
    doc.setAttribute('width', w); doc.setAttribute('height', h); doc.style.maxWidth = ''
    return { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(doc))}`, w: Math.round(w), h: Math.round(h), titel: doc.querySelector('title')?.textContent || '' }
  })
  reihe = job.catch(() => {})
  return job
}
export { esc }
