// Presenton-Foliensätze (Art „presenton“): Modell, gemeinsam für Server (MCP) und Browser.
// Ein Foliensatz = Vorlage (pmeta.template) + Folien (pslides: {id, layout, ui, notes}).
// ui ist das Presenton-Layout (Template V2: {id, components:[{id, elements:[…]}]}) mit dem Inhalt der Folie.
// Übernommen aus dem Buzz-Plugin „Folien“ (deck-store.js).

export const TEMPLATE_ID = /^[a-z0-9][a-z0-9_-]{0,40}$/
export const DEFAULT_TEMPLATE = 'general'
export const MAX_SLIDES = 200
export const newSlideId = () => (globalThis.crypto?.randomUUID?.() || Math.random().toString(16).slice(2) + '00000000').replace(/-/g, '').slice(0, 8)

// Beschreibungen der Vorlage braucht die Folie nicht; sie kosten nur Platz.
export function stripLayout (x) {
  if (Array.isArray(x)) return x.map(stripLayout)
  if (x && typeof x === 'object') {
    const out = {}
    // defineProperty statt Zuweisung: Schlüssel wie __proto__ bleiben normale Daten (keine Prototyp-Verschmutzung)
    for (const [k, v] of Object.entries(x)) if (k !== 'description') Object.defineProperty(out, k, { value: stripLayout(v), enumerable: true, writable: true, configurable: true })
    return out
  }
  return x
}
// Angaben, die diese Version nicht kennt (aus einer neueren oder einem Plugin), bleiben erhalten statt still zu verschwinden
const FOLIE = ['id', 'layout', 'ui', 'notes', 'hidden']
const mehrVon = (o, bekannt) => {
  const out = {}
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!bekannt.includes(k) && v !== undefined && v !== null && !['__proto__', 'constructor', 'prototype'].includes(k)) out[k] = v
  return out
}
export function cleanSlide (s) {
  const ui = s?.ui && typeof s.ui === 'object' && !Array.isArray(s.ui) ? stripLayout(s.ui) : { components: [] }
  return {
    ...mehrVon(s, FOLIE),
    id: typeof s?.id === 'string' && /^[\w-]{1,40}$/.test(s.id) ? s.id : newSlideId(),
    layout: typeof s?.layout === 'string' && s.layout ? s.layout.slice(0, 80) : String(ui.id ?? 'frei').slice(0, 80),
    ui,
    ...(s?.hidden ? { hidden: true } : {}),
    ...(s?.notes ? { notes: String(s.notes).slice(0, 8000) } : {})
  }
}
export function cleanDeck (d) {
  const slides = (Array.isArray(d?.slides) ? d.slides : []).slice(0, MAX_SLIDES).map(cleanSlide)
  const seen = new Set()
  for (const s of slides) { while (seen.has(s.id)) s.id = newSlideId(); seen.add(s.id) }
  return { ...mehrVon(d, ['template', 'slides']), template: TEMPLATE_ID.test(d?.template ?? '') ? d.template : DEFAULT_TEMPLATE, slides }
}
/** Neue Folie aus einem Vorlagen-Layout. */
export const slideFromLayout = layout => { const { name, ...ui } = layout || {}; return cleanSlide({ layout: layout?.id, ui }) } // name ist nur die Beschriftung der Auswahl

// Alle Texte einer Folie (für Suche, Versionen, Vorschau): Texte der Elemente in Reihenfolge
export function slideTexts (ui) {
  const out = []
  const walk = e => {
    if (!e || typeof e !== 'object') return
    if (Array.isArray(e)) { e.forEach(walk); return }
    const runs = r => (Array.isArray(r) ? r.map(x => (typeof x?.text === 'string' ? x.text : '')).join('') : '')
    if (e.type === 'text') out.push(typeof e.text === 'string' ? e.text : runs(e.runs))
    if (e.type === 'text-list' && Array.isArray(e.items)) for (const it of e.items) out.push(typeof it === 'string' ? it : Array.isArray(it) ? runs(it) : runs(it?.runs))
    for (const k of ['components', 'elements', 'children']) if (Array.isArray(e[k])) walk(e[k])
    walk(e.child) // Behälter: sonst fehlt ihr Text in Suche und Vorschau
  }
  walk(ui?.components || [])
  return out.map(t => String(t).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)
}
export function deckText (slides) {
  return (slides || []).map((s, i) => `Folie ${i + 1}: ${[...slideTexts(s.ui), s.notes].filter(Boolean).join(' – ')}`).join(' · ')
}
