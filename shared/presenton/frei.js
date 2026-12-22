// Freier Modus der Präsentation: leere Folien je Vorlage, „Layout auflösen“ und freie Elemente für Agenten.
// Reine Funktionen für Server und Browser. Frei platzierte Teile sind eigene Komponenten mit einer id ab „user_“;
// Teile aus einem aufgelösten Layout beginnen mit „user_aus_“, die Folie trägt dann ui.frei.
import { SLIDE_W, SLIDE_H, makeElement } from './insert.js'

export const LEER = 'leer'
export const NUR_TITEL = 'nur_titel'
export const istFreiesLayout = l => l?.id === LEER || l?.id === NUR_TITEL
export const istEigen = c => String(c?.id ?? '').startsWith('user_')
export const istAufgeloest = c => String(c?.id ?? '').startsWith('user_aus_')

// ---------- Leere Folie und „Nur Titel“ ----------
// Woher der Hintergrund und der Titel kommen: Layout der Vorlage, seine Teile, Titel als [Teil, Nummer des Elements]
const QUELLE = {
  dynamic: ['center_title_cards_4771', ['full_bleed_background'], ['top_center_header', 0]],
  editorial: ['title_with_numbered_list_in_two_columns', ['background_layer'], ['header_area', 0]],
  executive: ['large_title_list_footer_2424', ['decorative_background'], ['header_title', 0]],
  fwu: ['inhalt', ['fwu_rahmen', 'kopf_und_fuss'], ['inhalt', 0]],
  general: ['table_of_contents', ['background_canvas'], ['centered_title_block', 0]],
  modern: ['title_list_of_cards_with_alternating_image', ['plain_background', 'bottom_accent_line'], ['header_title_area', 0]],
  momentum: ['title_table_with_accents_1720', [], ['title_intro_block', 0]],
  petrol: ['drei_zeilen', ['rahmen', 'seite'], ['inhalt', 1]],
  standard: ['center_title_cards_2395', ['plain_canvas'], ['top_title_block', 1]],
  swift: ['title_index_grid_6248', ['canvas_background', 'footer_rule_area'], ['header_area', 0]],
  verdant: ['title_with_circular_chart_collection_3159', ['background_surface', 'corner_flourish'], ['primary_title', 0]]
}
const kopie = v => JSON.parse(JSON.stringify(v))

/** Vorlage mit den beiden freien Layouts am Ende (neues Objekt). Unbekannte Vorlagen bleiben, wie sie sind. */
export function mitFreien (t) {
  const q = QUELLE[t?.id]
  const von = q && t.layouts?.find(l => l?.id === q[0])
  if (!von || t.layouts.some(istFreiesLayout)) return t
  const teil = id => von.components.find(c => c?.id === id)
  const { components, id, name, description, ...rest } = von
  const grund = q[1].map(teil).filter(Boolean)
  const kopf = teil(q[2][0]); const el = kopf?.elements?.[q[2][1]]
  const leer = { ...kopie(rest), id: LEER, name: 'Leere Folie', description: 'Leere Folie: nur der Hintergrund der Vorlage. Alles darauf wird frei platziert (elemente).', components: kopie(grund) }
  const frei = [leer]
  if (el) {
    const titel = { ...kopie(el), name: 'titel', decorative: false }
    const f = titel.runs?.[0]
    titel.runs = [{ ...(f || {}), text: 'Titel' }]; delete titel.text
    frei.push({ ...kopie(leer), id: NUR_TITEL, name: 'Nur Titel', description: 'Nur Titel: Hintergrund und Titel der Vorlage. Alles andere wird frei platziert (elemente).', components: [...kopie(grund), { ...(kopf.position ? { position: { ...kopf.position } } : {}), id: 'titel', elements: [titel] }] })
  }
  return { ...t, layouts: [...t.layouts, ...frei] }
}

// ---------- Hintergrund ----------
// Hintergründe, Zierlinien und die Kopf- und Fußzeilen über die ganze Folie liegen fest: sie lassen sich ansehen und umfärben,
// aber nicht aus Versehen verschieben, und beim Auflösen und bei „Alles auswählen“ bleiben sie außen vor.
const FEST = new Set(Object.values(QUELLE).flatMap(q => q[1]))
const RAND = 14
const hatInhalt = e => !!e && typeof e === 'object' && (Array.isArray(e) ? e.some(hatInhalt) : ['text', 'text-list', 'chart', 'table', 'infographic'].includes(e.type) || hatInhalt(e.children) || hatInhalt(e.elements) || hatInhalt(e.child))
/** box: Lage der Komponente auf der Folie {x, y, width, height} */
export function istFest (c, box) {
  if (!c || istEigen(c)) return false
  if (FEST.has(c.id)) return true
  return !!box && box.x <= RAND && box.y <= RAND && box.x + box.width >= SLIDE_W - RAND && box.y + box.height >= SLIDE_H - RAND && !hatInhalt(c.elements)
}

// ---------- Layout auflösen ----------
/** Behälter, der selbst etwas zeichnet (Karte mit Fläche, Rahmen oder Schatten)? */
const hatFlaeche = e => ['container', 'flex', 'grid', 'group', 'list-view', 'grid-view'].includes(e?.type) && !!(e.fill || e.stroke)
// Beschnittene Bilder und durchscheinende, gespiegelte oder gedrehte Behälter blieben einzeln nicht gleich: als Ganzes lassen
const alsGanzes = e => {
  if (!e || !['container', 'flex', 'grid', 'group', 'list-view', 'grid-view'].includes(e.type)) return false
  if ((e.opacity ?? 1) !== 1 || e.flip_h || e.flipH || e.flip_v || e.flipV) return true
  return e.type === 'container' && ['image', 'vector'].includes((e.child || e.children?.[0] || e.elements?.[0])?.type)
}
const huelle = (e, box) => { const { child, children, elements, ...rest } = kopie(e); return { ...rest, type: 'container', size: rest.size ?? { width: box.width, height: box.height } } }

/** Alle Gruppen einer Folie in einzelne Teile zerlegen, Aussehen und Reihenfolge bleiben.
 *  dep: { loesen(ui, index) → {ui}|null, kannLoesen(component), box(component), box0(component) = Rahmen ab dem
 *  Nullpunkt der Komponente, elementBox(element) } aus Presentons Editor.
 *  Ergebnis: neues ui oder null, wenn es nichts aufzulösen gibt. */
export function aufloesen (ui, dep) {
  const ids = new Set((ui.components || []).map(c => c?.id))
  const neueId = von => { let i = 1; let id; const b = String(von || 'teil').replace(/^user_(aus_)?/, '').replace(/(_part_\d+)+$/, '').slice(0, 60); do id = `user_aus_${b}_${i++}`; while (ids.has(id)); ids.add(id); return id }
  let anders = false
  // Presentons Editor passt Texte in ihre eigentliche Größe ein und bricht sie spätestens am Rand der Gruppe um. Nach dem
  // Lösen kennt er nur noch das einzelne Teil: Größe und Umbruchbreite deshalb mitgeben.
  const textMass = (c, els, x, i, breite) => {
    const e = x.elements?.[0]
    if (!e || !['text', 'text-list'].includes(e.type) || x.rotation || c.rotation) return x
    const eltern = els.length === 1 ? els[0] : null
    const o = (eltern ? (eltern.children || eltern.elements || [eltern.child]).filter(k => k && typeof k === 'object') : els)[i]
    const position = { ...x.position }; const size = { ...e.size }
    if (o?.size && (!eltern || eltern.type === 'group')) {
      const v = dep.elementBox(o)
      position.x += (o.position?.x ?? 0) - v.x; position.y += (o.position?.y ?? 0) - v.y
      Object.assign(size, o.size)
    }
    const lokal = position.x - (c.position?.x ?? 0) - (eltern ? dep.elementBox(eltern).x : 0)
    if (breite - lokal > 1 && size.width > breite - lokal) size.width = breite - lokal
    return { ...x, position, elements: [{ ...e, size }] }
  }
  const zerlege = (c, tiefe, breite) => {
    const els = (c.elements || []).filter(e => e && typeof e === 'object')
    if (tiefe > 12 || (els.length === 1 && alsGanzes(els[0])) || !dep.kannLoesen(c)) return [c]
    const r = dep.loesen({ components: [c] }, 0)
    if (!r?.ui?.components?.length) return [c]
    const teile = r.ui.components.flatMap((x, i) => zerlege(textMass(c, els, x, i, breite), tiefe + 1, breite))
    if (els.length === 1 && hatFlaeche(els[0])) teile.unshift({ ...c, elements: [huelle(els[0], dep.elementBox(els[0]))] })
    return teile
  }
  const components = (ui.components || []).flatMap(c => {
    if (!c || istFest(c, dep.box(c)) || istEigen(c)) return [c]
    anders = true
    return zerlege(c, 0, dep.box0(c).width).map(x => ({ ...x, id: neueId(c.id) }))
  })
  return anders ? { ...ui, frei: true, components } : null
}

// ---------- Freie Elemente für Agenten ----------
const ARTEN = { text: 'text', bild: 'image', rechteck: 'rect', abgerundet: 'round', ellipse: 'ellipse', linie: 'line', pfeil: 'arrow' }
export const ELEMENT_ARTEN = Object.keys(ARTEN)
export const MAX_ELEMENTE = 100
const FARBE = /^#[0-9a-f]{6}$/i
const BILD = /^(https:\/\/|http:\/\/localhost[:/]|\/?static\/|\/media\/)/
const WAAGERECHT = { links: 'left', mitte: 'center', rechts: 'right' }
const SENKRECHT = { oben: 'top', mitte: 'middle', unten: 'bottom' }
const rueck = (o, v) => Object.keys(o).find(k => o[k] === v)
const zahl = (v, min, max, name) => {
  const n = Number(v)
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${name} ${v} außerhalb ${min}…${max}`)
  return Math.round(n * 100) / 100
}
const farbe = (v, name) => { if (!FARBE.test(v)) throw new Error(`${name} ${JSON.stringify(v)}: Farbe als #RRGGBB angeben`); return v }
const punkte = e => { const xs = e.points.map(p => p.x); const ys = e.points.map(p => p.y); const x = Math.min(...xs); const y = Math.min(...ys); return { x, y, b: Math.max(...xs) - x, h: Math.max(...ys) - y } }

function artVon (e) {
  if (e?.type === 'text') return 'text'
  if (e?.type === 'image') return 'bild'
  if (e?.type !== 'vector' || !e.points?.length) return null
  if (e.shape === 'ellipse') return 'ellipse'
  if (e.closed === false) return e.end_marker === 'arrow' ? 'pfeil' : e.points.length === 2 ? 'linie' : null
  return e.points.length === 4 ? (e.corner_radii?.some(r => r > 0) ? 'abgerundet' : 'rechteck') : null
}
// Angaben auf ein Element anwenden (neues und vorhandenes); s = Angabe des Agenten
function setze (c, s, art) {
  const e = c.elements[0]
  const linie = art === 'linie' || art === 'pfeil'
  if (s.b !== undefined || s.h !== undefined) {
    const alt = e.size ? { b: e.size.width, h: e.size.height } : punkte(e)
    // Linien dürfen nach oben oder links zeigen, ihre Länge darf in einer Richtung 0 sein
    const min = linie ? -SLIDE_W * 2 : 1
    const b = s.b === undefined ? alt.b : zahl(s.b, min, SLIDE_W * 2, 'b'); const h = s.h === undefined ? alt.h : zahl(s.h, min, SLIDE_W * 2, 'h')
    if (e.size) e.size = { width: Math.abs(b), height: Math.abs(h) }
    if (linie) {
      if (!b && !h) throw new Error('b und h dürfen nicht beide 0 sein')
      e.points = [{ x: 0, y: 0 }, { x: b, y: h }]
    } else if (e.points) e.points = [{ x: 0, y: 0 }, { x: b, y: 0 }, { x: b, y: h }, { x: 0, y: h }]
  }
  c.position = { x: s.x === undefined ? c.position?.x ?? 0 : zahl(s.x, -SLIDE_W, SLIDE_W * 2, 'x'), y: s.y === undefined ? c.position?.y ?? 0 : zahl(s.y, -SLIDE_W, SLIDE_W * 2, 'y') }
  if (s.drehung !== undefined) { const d = zahl(s.drehung, -360, 360, 'drehung'); if (d) c.rotation = d; else delete c.rotation }
  if (art === 'text') {
    const font = { ...(e.font || {}), ...(e.runs?.[0]?.font || {}) }
    if (s.groesse !== undefined) font.size = zahl(s.groesse, 6, 400, 'groesse')
    if (s.farbe !== undefined) font.color = farbe(s.farbe, 'farbe')
    if (s.fett !== undefined) font.bold = !!s.fett
    if (s.kursiv !== undefined) font.italic = !!s.kursiv
    const text = s.text !== undefined ? String(s.text) : (e.runs || []).map(r => r?.text ?? '').join('')
    const neu = ['text', 'groesse', 'farbe', 'fett', 'kursiv'].some(k => s[k] !== undefined)
    if (neu) { e.font = font; e.runs = [{ text, font: { ...font } }] }
    if (s.ausrichtung !== undefined) e.alignment = { ...(e.alignment || {}), horizontal: WAAGERECHT[s.ausrichtung] }
    if (s.senkrecht !== undefined) e.alignment = { ...(e.alignment || {}), vertical: SENKRECHT[s.senkrecht] }
  } else if (art === 'bild') {
    if (s.url !== undefined) { if (!BILD.test(s.url)) throw new Error('url: Bildadresse https://… oder /media/… (mundo_bild) angeben'); e.data = s.url }
    if (s.text !== undefined) e.prompt = String(s.text) // Beschreibung
  } else {
    if (s.farbe !== undefined) { if (linie) e.stroke = { ...(e.stroke || {}), color: farbe(s.farbe, 'farbe') }; else e.fill = { color: farbe(s.farbe, 'farbe') } }
    if (!linie && s.rand !== undefined) e.stroke = { width: 2, ...(e.stroke || {}), color: farbe(s.rand, 'rand') }
    if (s.randbreite !== undefined) { const w = zahl(s.randbreite, 0, 60, 'randbreite'); if (w) e.stroke = { color: '#111827', ...(e.stroke || {}), width: w }; else if (!linie) delete e.stroke }
  }
}

/** elemente anwenden: ohne id neu (oben auf der Folie), mit id ändern, mit id und weg löschen. Ergebnis: neues ui. */
export function setzeElemente (ui, liste, theme, rand = Math.random) {
  if (!Array.isArray(liste)) throw new Error('elemente: Liste erwartet')
  const components = kopie(ui?.components || [])
  liste.forEach((s, i) => {
    try {
      if (s?.id !== undefined) {
        const at = components.findIndex(c => c?.id === s.id && istEigen(c))
        if (at < 0) throw new Error(`id ${s.id} gibt es auf dieser Folie nicht als freies Element`)
        if (s.weg) { components.splice(at, 1); return }
        const c = components[at]
        const art = c.elements?.length === 1 ? artVon(c.elements[0]) : null
        if (!art) { // Diagramm, Tabelle, Gruppe …: nur verschieben
          if (Object.keys(s).some(k => !['id', 'x', 'y'].includes(k))) throw new Error('dieses Element lässt sich hier nur verschieben (x, y) oder löschen')
        }
        if (s.art && art && s.art !== art) throw new Error(`art lässt sich nicht ändern (ist ${art})`)
        setze(c, s, art)
        return
      }
      const art = s?.art
      if (!ARTEN[art]) throw new Error(`art ${JSON.stringify(art)}: erlaubt sind ${ELEMENT_ARTEN.join(', ')}`)
      if (art === 'text' && !String(s.text ?? '').trim()) throw new Error('text fehlt')
      if (art === 'bild' && !s.url) throw new Error('url fehlt')
      const el = makeElement(ARTEN[art], theme, { text: s.text, url: s.url })
      const g = el.size ? { b: el.size.width, h: el.size.height } : punkte(el)
      let id; do id = `user_${art}_${Math.floor(rand() * 36 ** 6).toString(36)}`; while (components.some(c => c?.id === id))
      const c = { id, position: { x: Math.round((SLIDE_W - (s.b ?? g.b)) / 2), y: Math.round((SLIDE_H - (s.h ?? g.h)) / 2) }, elements: [el] }
      setze(c, s, art)
      components.push(c)
    } catch (e) { throw new Error(`elemente[${i}]: ${e.message}`) }
  })
  if (components.filter(istEigen).length > MAX_ELEMENTE) throw new Error(`höchstens ${MAX_ELEMENTE} freie Elemente je Folie`)
  return { ...ui, components }
}

/** Freie Elemente einer Folie in der Form, in der setzeElemente sie annimmt. */
export function leseElemente (ui) {
  return (ui?.components || []).filter(istEigen).map(c => {
    const e = c.elements?.length === 1 ? c.elements[0] : null
    const art = artVon(e)
    const p = { x: Math.round((c.position?.x ?? 0) * 10) / 10, y: Math.round((c.position?.y ?? 0) * 10) / 10 }
    if (!art) return { id: c.id, art: e?.type === 'vector' ? 'form' : e?.type || 'gruppe', ...p }
    const g = e.size ? { b: e.size.width, h: e.size.height } : art === 'linie' || art === 'pfeil' ? { b: e.points[1].x - e.points[0].x, h: e.points[1].y - e.points[0].y } : punkte(e)
    const aus = { id: c.id, art, ...p, b: Math.round(g.b * 10) / 10, h: Math.round(g.h * 10) / 10 }
    if (c.rotation) aus.drehung = c.rotation
    if (art === 'text') {
      const f = e.runs?.[0]?.font || e.font || {}
      Object.assign(aus, { text: (e.runs || []).map(r => r?.text ?? '').join(''), ...(f.size ? { groesse: f.size } : {}), ...(f.color ? { farbe: f.color } : {}), ...(f.bold ? { fett: true } : {}), ...(f.italic ? { kursiv: true } : {}) })
      const w = rueck(WAAGERECHT, e.alignment?.horizontal); if (w && w !== 'links') aus.ausrichtung = w
      const v = rueck(SENKRECHT, e.alignment?.vertical); if (v && v !== 'oben') aus.senkrecht = v
    } else if (art === 'bild') aus.url = e.data
    else {
      const linie = art === 'linie' || art === 'pfeil'
      if ((linie ? e.stroke : e.fill)?.color) aus.farbe = (linie ? e.stroke : e.fill).color
      if (!linie && e.stroke?.color) aus.rand = e.stroke.color
      if (e.stroke?.width) aus.randbreite = e.stroke.width
    }
    return aus
  })
}
