// Präsentation (Presenton): Änderungen für Agenten (MCP) als reine Funktionen.
// Übernommen aus dem Buzz-Plugin „Folien“ (agent-v2.js): Layout aus der Vorlage, Inhalt einsetzen und prüfen,
// Layout wechseln mit relayout, Vorlage wechseln.
import { contentSchema, readContent, applyContent, checkContent } from './content.js'
import { relayout } from './relayout.js'
import { cleanSlide, slideFromLayout, newSlideId, MAX_SLIDES } from './model.js'
import { LEER, istEigen, istFreiesLayout, leseElemente, setzeElemente } from './frei.js'
import { themeOf } from './insert.js'

export const ICON_DATA = /^\/?static\/icons\/([a-z]+)\/([a-z0-9-]+\.svg)$/

export function layoutOf (t, id) {
  const l = (t?.layouts || []).find(x => x?.id === id)
  if (!l) throw new Error(`Layout ${id} gibt es in der Vorlage ${t?.id ?? ''} nicht. Mögliche: ${(t?.layouts || []).map(x => x.id).join(', ')}`)
  return l
}

/** Kurzbeschreibung der Felder, z. B. {"title": "Text ≤40", "cards": "2–4 × {heading: Text ≤20, icon: Icon}"}. */
export function shape (s) {
  if (s.type === 'string') return 'Text' + (s.maxLength ? ` ≤${s.maxLength}` : '')
  if (s.type === 'array') {
    const n = s.minItems !== undefined || s.maxItems !== undefined ? `${s.minItems ?? 1}–${s.maxItems ?? '?'} × ` : 'Liste × '
    const inner = shape(s.items ?? {})
    return n + (typeof inner === 'string' ? inner : JSON.stringify(inner).replace(/"/g, ''))
  }
  if (s.type === 'object' && s.properties?.icon) return 'Icon'
  if (s.type === 'object' && s.properties?.url) return 'Bild'
  if (s.type === 'object' && s.properties?.series) return 'Diagramm {categories, series:[{name, values}]}'
  if (s.type === 'object') return Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, shape(v)]))
  return s.type ?? '?'
}

export const templateInfo = t => ({ vorlage: t.id, name: t.name, layouts: t.layouts.map(l => ({ id: l.id, beschreibung: l.description, felder: shape(contentSchema(l)) })) })
export function layoutInfo (t, id) {
  const l = layoutOf(t, id)
  const ui = slideFromLayout(l).ui
  return { vorlage: t.id, layout: l.id, beschreibung: l.description, schema: contentSchema(ui), beispiel: readContent(ui) }
}
const ohneEigene = ui => (Array.isArray(ui?.components) ? { ...ui, components: ui.components.filter(c => !istEigen(c)) } : ui)
// Freie Elemente stehen in elemente, nicht noch einmal in content
export const slideOut = (s, i) => ({ nr: i + 1, id: s.id, layout: s.layout, ...(s.ui?.frei ? { aufgeloest: true } : {}), content: readContent(ohneEigene(s.ui)), ...(s.ui?.components?.some(istEigen) ? { elemente: leseElemente(s.ui) } : {}), ...(s.notes ? { notes: s.notes } : {}), ...(s.hidden ? { hidden: true } : {}) })

// Eingaben → Folie: Layout aus der Vorlage, Inhalt einsetzen, prüfen.
export function build (t, spec, base) {
  const switching = !!spec.layout && (!base || spec.layout !== base.layout)
  const to = switching ? layoutOf(t, spec.layout) : null
  const moved = switching && base ? relayout(base, t.layouts.find(x => x?.id === base.layout), to, { notes: false }) : null
  const slide = moved ? moved.slide : switching ? slideFromLayout(to) : cleanSlide(base)
  if (base?.id) slide.id = base.id
  if (base?.notes && switching) slide.notes = base.notes
  if (base?.hidden) slide.hidden = true
  const warnings = []
  if (moved?.dropped.length && spec.content === undefined) warnings.push(`Layoutwechsel: nicht untergebracht: ${moved.dropped.map(x => JSON.stringify(x)).join(', ')} – mit content verteilen oder in notes übernehmen`)
  if (spec.content !== undefined) {
    const schema = contentSchema(slide.ui)
    const { errors, warnings: w } = checkContent(schema, spec.content)
    if (errors.length) throw new Error(`Inhalt passt nicht zum Layout ${slide.layout}:\n- ${errors.slice(0, 12).join('\n- ')}\nFelder: ${JSON.stringify(shape(schema))}`)
    warnings.push(...w)
    slide.ui = applyContent(slide.ui, spec.content)
  }
  if (spec.elemente !== undefined) slide.ui = setzeElemente(slide.ui, spec.elemente, themeOf(t))
  if (typeof spec.notes === 'string') { if (spec.notes.trim()) slide.notes = spec.notes.slice(0, 8000); else delete slide.notes }
  if (typeof spec.hidden === 'boolean') { if (spec.hidden) slide.hidden = true; else delete slide.hidden }
  return { slide, warnings }
}

// Neue Folien aus Angaben [{layout, content, notes}]
export function buildSlides (t, specs) {
  const warnings = []; const slides = []
  specs.forEach((spec, i) => {
    if (!spec?.layout) throw new Error(`Folie ${i + 1}: layout fehlt`)
    try { const r = build(t, spec); r.slide.id = newSlideId(); slides.push(r.slide); warnings.push(...r.warnings.map(w => `Folie ${i + 1}: ${w}`)) } catch (e) { throw new Error(`Folie ${i + 1}: ${e?.message ?? e}`) }
  })
  return { slides, warnings }
}

// ops nacheinander auf eine Kopie der Folien; Fehler → nichts ändert sich (Aufrufer übernimmt nur bei Erfolg).
// Folien werden über nr (ab 1) oder id angesprochen.
export function applyOps (t, input, ops) {
  const slides = input.map(s => cleanSlide(s))
  const warnings = []
  ops.forEach((o, n) => {
    const where = `ops[${n}] ${o.op}`
    const pos = (key, max) => {
      if (key === 'nr' && typeof o.id === 'string' && o.id) { const i = slides.findIndex(s => s.id === o.id); if (i < 0) throw new Error(`${where}: Folie ${o.id} nicht gefunden`); return i }
      const v = Number(o[key])
      if (!Number.isInteger(v) || v < 1 || v > max + 1) throw new Error(`${where}: ${key} ${o[key] ?? '(fehlt)'} außerhalb 1…${max + 1}`)
      return v - 1
    }
    const run = f => { try { return f() } catch (e) { throw new Error(`${where}: ${e?.message ?? e}`) } }
    if (o.op === 'set') { const i = pos('nr', slides.length - 1); const r = run(() => build(t, o, slides[i])); slides[i] = r.slide; warnings.push(...r.warnings.map(w => `Folie ${i + 1}: ${w}`)) } else if (o.op === 'insert') {
      const i = o.nr === undefined ? slides.length : pos('nr', slides.length)
      if (!o.layout) throw new Error(`${where}: layout fehlt`)
      if (slides.length >= MAX_SLIDES) throw new Error(`${where}: höchstens ${MAX_SLIDES} Folien`)
      const r = run(() => build(t, o)); r.slide.id = newSlideId(); slides.splice(i, 0, r.slide); warnings.push(...r.warnings.map(w => `Folie ${i + 1}: ${w}`))
    } else if (o.op === 'delete') slides.splice(pos('nr', slides.length - 1), 1)
    else if (o.op === 'move') { const f = pos('nr', slides.length - 1); const to = pos('to', slides.length - 1); const [x] = slides.splice(f, 1); slides.splice(to, 0, x) } else throw new Error(`${where}: unbekannte Operation`)
  })
  if (!slides.length) throw new Error('Eine Präsentation braucht mindestens eine Folie.')
  return { slides, warnings }
}

// Vorlage wechseln: jede Folie auf das gleichnamige Layout der neuen Vorlage, sonst auf das Layout,
// bei dem am wenigsten Inhalt übrig bleibt. Übriges kommt in die Notizen.
export function switchTemplate (from, to, input) {
  const warnings = []
  const slides = input.map((s, i) => {
    const old = (from?.layouts || []).find(l => l?.id === s.layout)
    // Aufgelöste Folien bleiben frei, sonst nur gestaltete Layouts probieren
    const same = to.layouts.find(l => l?.id === (s.ui?.frei ? LEER : s.layout))
    let best = null
    for (const l of same ? [same] : to.layouts.filter(x => !istFreiesLayout(x))) {
      const r = relayout(s, old, l, { notes: true })
      if (!best || r.dropped.length < best.dropped.length) best = r
      if (!r.dropped.length) break
    }
    if (best.dropped.length) warnings.push(`Folie ${i + 1}: ${best.dropped.length} Texte in die Notizen verschoben`)
    if (s.hidden) best.slide.hidden = true
    return best.slide
  })
  return { slides, warnings }
}

// Icon-Pfade, die eine Folie verwendet (ohne Platzhalter), z. B. "_shared/icons/bold/rocket-bold.svg"
export function iconPaths (slides) {
  const paths = new Set()
  const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v.type === 'image' && typeof v.data === 'string' && ICON_DATA.test(v.data) && !/placeholder\.svg$/.test(v.data)) paths.add(v.data.replace(/^\//, '')); Object.values(v).forEach(walk) } }
  walk(slides.map(s => s.ui))
  return [...paths]
}
export const iconName = p => (ICON_DATA.exec('/' + p.replace(/^\//, ''))?.[2] || p).replace(/(-(thin|light|bold|fill|duotone))?\.svg$/, '')
