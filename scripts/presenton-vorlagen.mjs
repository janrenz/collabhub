// Übernimmt Vorlagen aus Presenton (Apache 2.0) ins Deutsche: Beispieltexte und Diagrammbeschriftungen aus
// presenton-vorlagen.de.json, Zahlen in deutscher Schreibweise, Schriften nach presenton/fonts.json. Mehrfach ausführbar.
// Neue Vorlage: nach presenton/<id>/ kopieren, in presenton/index.json eintragen, dann
//   node scripts/presenton-vorlagen.mjs <id>
// Fehlt eine Übersetzung, nennt das Skript den Text und endet mit Fehler.
import fs from 'node:fs'

const ALLE = ['general', 'modern', 'executive', 'momentum', 'verdant', 'editorial', 'swift', 'standard', 'dynamic']
const { texte, diagramme, nur } = JSON.parse(fs.readFileSync(new URL('./presenton-vorlagen.de.json', import.meta.url), 'utf8'))
const familien = JSON.parse(fs.readFileSync(new URL('../presenton/fonts.json', import.meta.url), 'utf8')).families
const deutsch = new Set([texte, diagramme, ...Object.values(nur)].flatMap(o => Object.values(o)))
const hat = (o, k) => !!o && Object.hasOwn(o, k)
// Schriften, die CollabHub nicht ausliefert
const ersatz = { modern: { Inter: 'Montserrat' } }
let fehler = false
const melde = (id, was, x) => { fehler = true; console.error(`${id}: ${was}: ${JSON.stringify(x)}`) }

/** „$9.99“ -> „9,99 €“, „10,200“ -> „10.200“, „17.8%“ -> „17,8 %“ (nur wenn der ganze Text eine Zahl ist) */
export function zahl (s) {
  const m = /^([+-]?)(\$?)(\d[\d.,]*)(%?)$/.exec(s)
  if (!m) return s
  const n = m[3].replace(/,(?=\d{3}(\D|$))/g, '\0').replace(/\.(?=\d{1,2}$)/, ',').replaceAll('\0', '.')
  return m[1] + n + (m[2] ? '\u00a0€' : '') + (m[4] ? '\u00a0%' : '')
}

function uebersetze (o, id, schriften) {
  if (Array.isArray(o)) return o.forEach(v => uebersetze(v, id, schriften))
  if (!o || typeof o !== 'object') return
  if (typeof o.family === 'string') { o.family = ersatz[id]?.[o.family] ?? o.family; schriften.add(o.family) }
  if (typeof o.text === 'string') {
    if (hat(nur[id], o.text)) o.text = nur[id][o.text]
    else if (hat(texte, o.text)) o.text = texte[o.text]
    else if (/\p{L}{2}/u.test(o.text) && !deutsch.has(o.text)) melde(id, 'ohne Übersetzung', o.text)
    else o.text = zahl(o.text)
  }
  const d = s => hat(diagramme, s) ? diagramme[s] : s
  if (o.type === 'chart') {
    for (const k of ['title', 'x_axis_title', 'y_axis_title']) if (k in o) o[k] = d(o[k])
    if (Array.isArray(o.categories)) o.categories = o.categories.map(d)
    for (const s of o.series || []) if (s && 'name' in s) s.name = d(s.name)
  }
  if (typeof o.heading === 'string') { o.heading = d(o.heading); if (typeof o.description === 'string') o.description = zahl(o.description) }
  for (const v of Object.values(o)) uebersetze(v, id, schriften)
}

function vorlage (id) {
  const datei = new URL(`../presenton/${id}/template.json`, import.meta.url)
  const t = JSON.parse(fs.readFileSync(datei, 'utf8'))
  const schriften = new Set()
  uebersetze(t.layouts, id, schriften)
  uebersetze(t.merged_components, id, schriften)
  // Vorschaubild braucht CollabHub nicht: die Auswahl zeichnet die Titelfolie selbst
  if (t.thumbnail && !fs.existsSync(new URL(t.thumbnail, datei))) delete t.thumbnail
  // Der Editor lädt genau die Schriften, die hier stehen; die Dateien dazu nennt fonts.json. Eigene Dateien der Vorlage entfallen.
  const da = url => /^https:/.test(url) || fs.existsSync(new URL(url, datei))
  for (const f of schriften) if (f !== 'Arial') t.fonts[f] ??= '_shared/fonts'
  for (const f in t.fonts) if (!da(t.fonts[f])) t.fonts[f] = '_shared/fonts'
  const text = t.theme.fonts.textFont
  if (!hat(familien, text.name)) text.name = Object.keys(t.fonts)[0]
  if (!da(text.url)) text.url = '_shared/fonts'
  for (const f of [...Object.keys(t.fonts), text.name]) if (!hat(familien, f)) melde(id, 'Schrift fehlt in fonts.json', f)
  fs.writeFileSync(datei, JSON.stringify(t, null, 2) + '\n')
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  for (const id of process.argv.length > 2 ? process.argv.slice(2) : ALLE) vorlage(id)
  if (fehler) process.exitCode = 1
}
