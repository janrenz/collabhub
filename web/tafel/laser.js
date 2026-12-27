// Laserpointer: eine Spur zum Zeigen, die nach kurzer Zeit verblasst. Alle sehen sie, gespeichert wird nichts.
import { hub } from './netz.js'

const DAUER = 1100 // ms, bis ein Punkt verschwunden ist
const TAKT = 50 // ms zwischen zwei Sendungen
const SYMBOL = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="18" r="2.5"/><path d="M8.5 15.5 13 11M16 3v3M21 8h-3M19.5 4.5l-2 2M10.5 4.5l1.8 1.8M19.5 13.5l-1.8-1.8"/></svg>'

/** sicht(): { x, y, z } der Fläche (Verschiebung und Zoom) */
export function laser (sicht) {
  const wrap = document.querySelector('.canvas-wrap'); const flaeche = wrap?.querySelector('#canvas'); const leiste = wrap?.querySelector('.left-rail .tools')
  if (!leiste) return
  const c = document.createElement('canvas'); c.className = 'laser-flaeche'; c.setAttribute('aria-hidden', 'true'); flaeche.after(c)
  const knopf = document.createElement('button'); knopf.type = 'button'; knopf.className = 'icon-btn'; knopf.dataset.laser = ''; knopf.innerHTML = SYMBOL
  knopf.setAttribute('aria-label', 'Laserpointer (K)'); knopf.title = 'Laserpointer (K)'; knopf.setAttribute('aria-pressed', 'false')
  leiste.querySelector('.tool-divider')?.before(knopf)
  const farbe = hub.ich.farbe || '#e03131'
  const eigene = []; const fremde = new Map() // Sitzung -> { n, farbe, punkte: [x, y, Zeit] }
  let an = false; let unten = null; let bild = 0; let zeit = 0; let n = 0; let neu = []

  const zeichne = () => {
    bild = 0
    const jetzt = performance.now(); const r = flaeche.getBoundingClientRect(); const k = devicePixelRatio || 1
    if (c.width !== Math.round(r.width * k) || c.height !== Math.round(r.height * k)) { c.width = Math.round(r.width * k); c.height = Math.round(r.height * k) }
    const g = c.getContext('2d'); const v = sicht()
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(k * v.z, 0, 0, k * v.z, k * v.x, k * v.y); g.lineCap = 'round'
    let lebt = false
    for (const { punkte, farbe: f } of [{ punkte: eigene, farbe }, ...fremde.values()]) {
      while (punkte.length && jetzt - punkte[0][2] > DAUER) punkte.shift()
      if (!punkte.length) continue
      lebt = true; g.strokeStyle = f; g.shadowColor = f; g.shadowBlur = 8 * k
      punkte.forEach((p, i) => {
        const q = punkte[i - 1]; const rest = Math.max(0, 1 - (jetzt - p[2]) / DAUER)
        g.globalAlpha = rest; g.lineWidth = (1.5 + 4 * rest) / v.z
        g.beginPath(); if (q && !p[3]) g.moveTo(q[0], q[1]); else g.moveTo(p[0], p[1]); g.lineTo(p[0], p[1]); g.stroke()
      })
      g.globalAlpha = 1
    }
    if (lebt) bild = requestAnimationFrame(zeichne)
  }
  const weiter = () => { bild ||= requestAnimationFrame(zeichne) }
  const sende = () => { zeit = 0; if (!neu.length) return; hub.setze('tlaser', { n: ++n, punkte: neu.splice(0).slice(-40) }) }
  const punkt = (e, anfang) => {
    const r = flaeche.getBoundingClientRect(); const v = sicht()
    for (const z of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const p = [Math.round((z.clientX - r.left - v.x) / v.z * 10) / 10, Math.round((z.clientY - r.top - v.y) / v.z * 10) / 10]
      eigene.push([...p, performance.now(), anfang]); neu.push(anfang ? [...p, 1] : p); anfang = 0
    }
    zeit ||= setTimeout(sende, TAKT); weiter()
  }
  const setze = wert => { an = wert; knopf.setAttribute('aria-pressed', String(an)); wrap.classList.toggle('mit-laser', an); if (!an) unten = null }
  knopf.onclick = () => setze(!an)
  c.addEventListener('pointerdown', e => { if (e.button) return; unten = e.pointerId; c.setPointerCapture(e.pointerId); punkt(e, 1); e.preventDefault() })
  c.addEventListener('pointermove', e => { if (e.pointerId === unten) punkt(e, 0) })
  for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { unten = null })
  // Verschieben und Zoomen mit Rad oder Trackpad geht weiter
  c.addEventListener('wheel', e => { e.preventDefault(); flaeche.dispatchEvent(new WheelEvent('wheel', e)); weiter() }, { passive: false })
  document.addEventListener('click', e => { if (an && e.target.closest?.('[data-action^="tool-"]')) setze(false) }, true)
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable="true"], dialog')) return
    if (e.key.toLowerCase() === 'k' && !e.shiftKey) { setze(!an); e.preventDefault(); e.stopPropagation() } else if (an && (e.key === 'Escape' || /^[a-z]$/i.test(e.key))) { setze(false); if (e.key === 'Escape') e.stopPropagation() }
  }, true)
  hub.beiPraesenz(() => {
    for (const l of hub.laser()) {
      const da = fremde.get(l.sitzung)
      if (!Number.isSafeInteger(l.n) || !Array.isArray(l.punkte) || da?.n === l.n) continue
      const s = da || { farbe: /^#[0-9a-f]{6}$/i.test(l.farbe) ? l.farbe : '#e03131', punkte: [] }
      // Der letzte Stand von vor dem eigenen Öffnen ist alt und wird nur gemerkt
      if (da || performance.now() - start > 1500) { const t = performance.now(); l.punkte.slice(0, 40).filter(p => Array.isArray(p) && p.every(Number.isFinite)).forEach((p, i, a) => s.punkte.push([p[0], p[1], t - TAKT + TAKT * (i + 1) / a.length, p[2]])); weiter() }
      s.n = l.n; fremde.set(l.sitzung, s)
    }
  })
  const start = performance.now()
}
