// Plugin-Register: Jede Art von Asset (Text, Tabelle, Whiteboard …) ist ein Plugin (docs/PLUGINS.md).
// Eingebaute liegen in plugins/<id>/plugin.js und sind an, bis ein Admin sie ausschaltet. Eigene kommen aus
// PLUGINS_DIR/<id>/plugin.js (Code der betreibenden Person, läuft im Server) und sind aus, bis ein Admin sie einschaltet.
// Ausgeschaltet heißt: nichts Neues dieser Art, keine Werkzeuge für Agenten. Vorhandenes bleibt lesbar und bearbeitbar.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { db, save } from './store.js'
import { ergaenzeArt } from '../shared/arten.js'

export const API = 1 // steigt nur bei Änderungen, die bestehende Plugins brechen
const register = new Map()
const probleme = [] // eigene Plugins, die sich nicht laden ließen: { id, fehler }

// Platzhalter für Assets, deren Plugin fehlt: Daten bleiben unangetastet, bis es wieder da ist
export const FEHLT = 'fehlt'
const fehlt = {
  id: FEHLT, rang: 999, name: 'Nicht verfügbar', plural: 'Nicht verfügbar', zeichen: '?', symbol: 'info', kurz: 'Das Plugin fehlt', eingebaut: true,
  hilfe: 'Das Plugin für diese Art ist auf diesem Server nicht installiert.',
  suchtext: () => '', lesen: () => ({}), vorschau: () => '',
  sichern () { throw new Error('Das Plugin für diese Art ist nicht installiert.') },
  laden () { throw new Error('Das Plugin für diese Art ist nicht installiert.') }
}

export const gibt = id => typeof id === 'string' && register.has(id)
export const plugin = id => register.get(id) || fehlt
export const alle = () => [...register.values()].sort((a, b) => a.rang - b.rang || a.name.localeCompare(b.name, 'de'))
export const an = id => { const p = register.get(id); return !!p && (!!p.fest || (db().plugins?.[id] ?? !!p.eingebaut)) }
// Abgelöste Arten (abgeloest: ID der Nachfolgerin): Vorhandenes bleibt voll nutzbar, auch für Agenten, Neues entsteht in der
// Nachfolgerin. Ein Admin kann Neues wieder erlauben; dann steht die Art ausdrücklich auf „an“.
export const nurBestand = id => { const p = register.get(id); return !!p?.abgeloest && an(p.abgeloest) && db().plugins?.[id] !== true }
export const neuErlaubt = id => an(id) && !nurBestand(id)
export const neuHinweis = id => an(id) && nurBestand(id) ? `„${plugin(id).name}“ ist durch „${plugin(plugin(id).abgeloest).name}“ abgelöst. Vorhandenes lässt sich weiter bearbeiten, Neues bitte als „${plugin(plugin(id).abgeloest).name}“ anlegen.` : ausHinweis(id)
export const aktive = () => alle().filter(p => an(p.id))
export const inUebersicht = p => p.inUebersicht !== false
export const fehlerListe = () => probleme
export function schalte (id, ein) {
  const p = register.get(id)
  if (!p) throw new Error('Dieses Plugin gibt es nicht.')
  if (p.fest && !ein) throw new Error(`„${p.name}“ lässt sich nicht ausschalten.`)
  db().plugins = { ...(db().plugins || {}), [p.id]: !!ein }
  save()
}
export const ausHinweis = id => id === FEHLT ? 'Das Plugin für diese Art ist auf diesem Server nicht installiert. Die Daten bleiben erhalten.' : `„${plugin(id).name}“ ist auf diesem Server ausgeschaltet. Vorhandenes lässt sich weiter öffnen, Neues nicht anlegen.`
// Öffentlicher Link und Ansicht früherer Fassungen: nur mit Leseansicht
export const oeffentlich = id => typeof plugin(id).oeffentlich === 'function'
export const mitFassung = id => typeof plugin(id).fassung === 'function'
// Was der Browser über ein eigenes Plugin wissen muss (eingebaute kennt das Bündel)
export const fuerBrowser = id => { const p = plugin(id); return p.eingebaut ? null : { id: p.id, name: p.name, symbol: p.symbol, zeichen: p.zeichen, web: p.web, praesentiert: !!p.praesentiert, fassung: mitFassung(id) } }
// Importformate der eingeschalteten Arten
export const importe = () => aktive().filter(p => neuErlaubt(p.id)).flatMap(p => (p.importe || []).map(i => ({ ...i, art: p })))

const ID = /^[a-z][a-z0-9]{1,29}$/
const HAKEN = ['starter', 'suchtext', 'sichern', 'laden', 'lesen', 'oeffentlich', 'fassung', 'vorschau', 'editorCfg', 'werkzeuge', 'nachSchreiben', 'kommentarAnker', 'zusatz', 'zusatzLaden']
export function pruefe (p, ordner) {
  if (!p || typeof p !== 'object') throw new Error('plugin.js liefert kein Plugin (export default).')
  if (!ID.test(p.id || '') || p.id === FEHLT) throw new Error('id fehlt oder ist ungültig (Kleinbuchstaben und Ziffern, 2 bis 30 Zeichen).')
  if (ordner && p.id !== ordner) throw new Error(`id „${p.id}“ muss wie der Ordner heißen („${ordner}“).`)
  if (register.has(p.id)) throw new Error(`Eine Art „${p.id}“ gibt es schon.`)
  if (typeof p.name !== 'string' || !p.name.trim()) throw new Error('name fehlt.')
  for (const h of HAKEN) if (p[h] !== undefined && typeof p[h] !== 'function') throw new Error(`${h} muss eine Funktion sein.`)
  if (!p.textInhalt && !(p.sichern && p.laden)) throw new Error('sichern und laden fehlen (oder textInhalt angeben).')
  if (p.format !== undefined && !(Number.isInteger(p.format) && p.format >= 1)) throw new Error('format muss eine ganze Zahl ab 1 sein.')
  for (const [n, s] of Object.entries(p.umstellen || {})) if (!(Number(n) >= 2 && Number(n) <= (p.format || 1)) || [s?.raum, s?.text].some(f => f !== undefined && typeof f !== 'function')) throw new Error('umstellen braucht je Format ab 2 die Funktionen raum und/oder text, höchstens bis format.')
  for (const i of p.importe || []) if (!Array.isArray(i.endungen) || typeof i.lesen !== 'function') throw new Error('importe braucht endungen und lesen.')
}
export function registriere (roh, { eingebaut = false, ordner = '', web = '', dir = '' } = {}) {
  pruefe(roh, ordner)
  const p = { rang: eingebaut ? 0 : 500, plural: roh.name, zeichen: '⧉', symbol: 'file', kurz: '', hilfe: '', dateiname: roh.id, ...roh, eingebaut, web, dir }
  if (!eingebaut) p.fest = false
  register.set(p.id, p)
  ergaenzeArt(p)
  return p
}

const ordnerIn = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(e => (e.isDirectory() || e.isSymbolicLink()) && fs.existsSync(path.join(dir, e.name, 'plugin.js'))).map(e => e.name).sort()
// Beim Start, vor der ersten Anfrage. hub: was eigene Plugins vom Server bekommen (sie importieren nichts aus dem Kern).
export async function lade (hub = {}) {
  const innen = new URL('../plugins/', import.meta.url)
  for (const o of ordnerIn(fileURLToPath(innen))) registriere((await import(new URL(`${o}/plugin.js`, innen))).default, { eingebaut: true, ordner: o })
  const aussen = process.env.PLUGINS_DIR
  if (!aussen) return
  let liste = []
  try { liste = ordnerIn(path.resolve(aussen)) } catch (e) { probleme.push({ id: aussen, fehler: `PLUGINS_DIR lässt sich nicht lesen (${e.code || e.message}).` }) }
  for (const o of liste) {
    // Ein kaputtes Plugin hält den Server nicht auf; Admins sehen den Fehler unter /plugins
    try {
      const dir = path.resolve(aussen, o)
      const m = (await import(pathToFileURL(path.join(dir, 'plugin.js')))).default
      const p = typeof m === 'function' ? await m({ api: API, ...hub }) : m
      if (p?.api !== API) throw new Error(`Braucht api: ${API} (dieser Server), angegeben ist ${p?.api ?? 'nichts'}.`)
      const js = path.join(dir, 'web', 'view.js')
      if (!fs.existsSync(js)) throw new Error('web/view.js fehlt.')
      registriere(p, { ordner: o, dir: path.join(dir, 'web'), web: `/plugins/${o}/view.js?v=${Math.round(fs.statSync(js).mtimeMs)}` })
    } catch (e) { probleme.push({ id: o, fehler: e.message }); console.error(`Plugin ${o} nicht geladen:`, e.message) }
  }
}
