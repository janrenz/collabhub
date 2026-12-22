// Leseansicht einer Präsentation (Art „presenton“): öffentlicher Link und frühere Fassungen. Keine Live-Verbindung.
// Jede Folie wird mit Presentons Darstellung zu einem Bild, erst wenn sie in die Nähe des Sichtbereichs kommt.
import { slideTexts } from '../../shared/presenton/model.js'
import { klasseText } from '../../shared/klassifizierung.js'
import { jubilaeumAn } from '../../shared/presenton/jubilaeum.js'

const RATIO = 1.5 // 1920 × 1080, reicht auch zum Präsentieren
const alt = (s, i, klasse) => [`Folie ${i + 1}`, slideTexts(s.ui).join('. '), klasseText(klasse)].filter(Boolean).join(': ')

export async function zeigePraesentation (root, data, { alles = false } = {}) {
  const list = (Array.isArray(data.slides) ? data.slides : []).filter(s => alles || !s.hidden)
  if (!list.length) { root.innerHTML = '<p class="muted">Keine Folien.</p>'; return { anzahl: 0 } }
  root.replaceChildren(...list.map((s, i) => {
    const d = document.createElement('div')
    d.className = 'pub-folie'; d.dataset.i = i
    d.innerHTML = '<p class="muted small">Folie wird geladen …</p>'
    return d
  }))
  const eng = await import(`${location.origin}/static/presenton-engine/engine.js`)
  eng.bridge.assetBase = `${location.origin}/static/presenton`
  eng.bridge.template = data.template
  const vorlage = await eng.loadTemplate(data.template).catch(() => ({ fonts: {} })) // gelöschte eigene Vorlage: Folien tragen ihren Inhalt selbst

  const bilder = new Map() // Foliennummer -> Promise mit data:-URL
  let kette = Promise.resolve() // nacheinander zeichnen; was gerade gebraucht wird, kommt zuerst
  const offen = []
  const naechste = async () => {
    const job = offen.shift(); if (!job) return
    const s = list[job.i]
    try {
      job.ok((await eng.captureSlide({ layout: s.ui, template: data.template, fonts: vorlage.fonts, external: true, klasse: data.klasse, jubilaeum: jubilaeumAn(data.jubilaeum), slideId: `lesen-${job.i}`, index: 0 }, { pixelRatio: RATIO, type: 'image/jpeg' })).image)
    } catch (e) { bilder.delete(job.i); job.fehler(e) }
  }
  const bild = (i, sofort = false) => {
    if (bilder.has(i)) {
      const k = sofort ? offen.findIndex(j => j.i === i) : -1
      if (k > 0) offen.unshift(...offen.splice(k, 1))
      return bilder.get(i)
    }
    const p = new Promise((ok, fehler) => { offen[sofort ? 'unshift' : 'push']({ i, ok, fehler }) })
    bilder.set(i, p)
    kette = kette.then(naechste)
    return p
  }
  const beschreibung = i => alt(list[i], i, data.klasse)
  const fuelle = async el => {
    const i = Number(el.dataset.i)
    try {
      const img = new Image()
      img.alt = beschreibung(i)
      img.src = await bild(i)
      el.replaceChildren(img)
    } catch { el.innerHTML = '<p class="warn small">Diese Folie lässt sich nicht anzeigen.</p>' }
  }
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); fuelle(e.target) } }, { rootMargin: '600px' })
  for (const el of root.children) io.observe(el)
  return { anzahl: list.length, bild, beschreibung }
}
