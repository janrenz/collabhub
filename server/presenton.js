// Presenton-Vorlagen (Art „presenton“) vom Datenträger: Liste, Vorlage mit Layouts, Startfolie.
// Dateien liegen in presenton/ (aus janrenz/buzz-folien-vorlagen) und werden unter /static/presenton ausgeliefert.
import fs from 'node:fs'
import path from 'node:path'
import { TEMPLATE_ID, DEFAULT_TEMPLATE, slideFromLayout, cleanDeck } from '../shared/presenton/model.js'
import { mitFreien } from '../shared/presenton/frei.js'
import { iconPaths, iconName } from '../shared/presenton/ops.js'
import { istEigeneVorlage } from '../shared/presenton/eigen.js'

const DIR = new URL('../presenton', import.meta.url).pathname
const cache = new Map()
// Eigene Vorlagen einzelner Personen liefert server/vorlagen.js
let eigeneVorlage = () => null
export const setzeEigene = f => { eigeneVorlage = f }

export function listTemplates () {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8'))
    return (Array.isArray(j.templates) ? j.templates : []).filter(t => TEMPLATE_ID.test(t?.id || '')).map(t => ({ id: t.id, name: String(t.name || t.id) }))
  } catch { return [] }
}
export const hasTemplate = id => istEigeneVorlage(id) ? !!eigeneVorlage(id) : TEMPLATE_ID.test(String(id || '')) && listTemplates().some(t => t.id === id)

// Vorlage mit Layouts (oder null); ohne Beschreibungen der Layouts nicht kürzen: die Agenten brauchen sie
export function loadTemplate (id) {
  if (istEigeneVorlage(id)) return eigeneVorlage(id)
  // Pfad nur aus der eigenen Liste (index.json), nie aus der Eingabe
  const known = TEMPLATE_ID.test(String(id || '')) ? listTemplates().find(x => x.id === id) : null
  if (!known) return null
  if (cache.has(known.id)) return cache.get(known.id)
  let t = null
  try {
    t = JSON.parse(fs.readFileSync(path.join(DIR, known.id, 'template.json'), 'utf8'))
    if (!Array.isArray(t?.layouts)) t = null
    else { t.id = known.id; t = mitFreien(t) }
  } catch { t = null }
  cache.set(known.id, t)
  return t
}

// Inhalt eines neuen Foliensatzes: erste Folie der Vorlage (Titelfolie)
export function starterDeck (template = DEFAULT_TEMPLATE) {
  const id = hasTemplate(template) ? template : DEFAULT_TEMPLATE
  const t = loadTemplate(id)
  return cleanDeck({ template: id, slides: t?.layouts?.length ? [slideFromLayout(t.layouts[0])] : [] })
}

// Icons, die es in den Vorlagen nicht gibt (sonst zeigt die Folie leere Kästen)
export function missingIcons (slides) {
  return iconPaths(slides).filter(p => {
    const rel = path.normalize(path.join('_shared', p.replace(/^\/?static\//, '')))
    return !rel.startsWith('_shared' + path.sep) || !fs.existsSync(path.join(DIR, rel))
  }).map(iconName)
}
