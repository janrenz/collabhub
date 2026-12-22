// Eigene Präsentationsvorlagen (aus PowerPoint-Dateien), je Person. In der Auswahl sieht sie nur, wem sie gehört.
// Gespeichert wird das Design; die Vorlage mit allen Layouts entsteht daraus (shared/presenton/eigen.js).
// Die Vorlage selbst liegt unter einer nicht erratbaren Adresse, wie Bilder unter /media: So zeichnen auch
// Mitbearbeitende, Einbettungen und öffentliche Links eine Präsentation richtig. Ihr Name steht dort nicht.
import crypto from 'node:crypto'
import { db, save, now, principalOf } from './store.js'
import { localMedia } from './media.js'
import { loadTemplate, setzeEigene } from './presenton.js'
import { BASIS, istEigeneVorlage, normalisiere, vorlageAus } from '../shared/presenton/eigen.js'

export const MAX_JE_PERSON = 50
const alle = () => (db().vorlagen ||= {}) // id -> { id, owner, name, design, created, trashed? }
const cache = new Map()
const besitzer = who => principalOf(who)?.id || null
const nameAus = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Eigene Vorlage'
const kurz = v => ({ id: v.id, name: v.name, ...(v.trashed ? { geloescht: v.trashed.at } : {}) })

/** Eigene Vorlagen, neueste zuerst; papierkorb: die gelöschten */
export function liste (who, papierkorb = false) {
  const o = besitzer(who); if (!o) return []
  return Object.values(alle()).filter(v => v.owner === o && !!v.trashed === papierkorb).sort((a, b) => b.created - a.created).map(kurz)
}
/** Eigene Vorlage dieser Person oder null */
export function eigene (who, id) {
  const v = istEigeneVorlage(id) && Object.hasOwn(alle(), id) ? alle()[id] : null
  return v && v.owner && v.owner === besitzer(who) ? v : null
}
export const pruefeDesign = d => normalisiere(d, u => !!localMedia(u))
export function anlegen (who, { name, design }) {
  const o = besitzer(who); if (!o) throw new Error('Nicht angemeldet.')
  if (liste(who).length >= MAX_JE_PERSON) throw new Error(`Mehr als ${MAX_JE_PERSON} eigene Vorlagen gehen nicht. Bitte zuerst eine löschen.`)
  const id = 'eigen-' + crypto.randomBytes(16).toString('hex')
  alle()[id] = { id, owner: o, name: nameAus(name), design: pruefeDesign(design), created: now() }
  save()
  return kurz(alle()[id])
}
export function umbenennen (who, id, name) { const v = eigene(who, id); if (!v) return null; v.name = nameAus(name); save(); return kurz(v) }
/** In den Papierkorb und zurück. Präsentationen mit dieser Vorlage bleiben, wie sie sind. */
export function loeschen (who, id) { const v = eigene(who, id); if (!v) return null; v.trashed ||= { at: now() }; save(); return kurz(v) }
export function zurueck (who, id) { const v = eigene(who, id); if (!v) return null; delete v.trashed; save(); return kurz(v) }

/** Fertige Vorlage zu einer id (ohne Namen und Besitz) oder null */
export function vorlage (id) {
  if (!istEigeneVorlage(id) || !Object.hasOwn(alle(), id)) return null
  if (!cache.has(id)) {
    if (cache.size > 100) cache.clear()
    cache.set(id, vorlageAus(loadTemplate(BASIS), alle()[id].design, { id }))
  }
  return cache.get(id)
}
setzeEigene(vorlage)

// ---------- Löschkonzept (server/loeschen.js) ----------
/** Konto gelöscht: Name und Besitz weg. Das Design bleibt nur, solange eine Präsentation anderer es noch braucht */
export function vergiss (personId) {
  for (const v of Object.values(alle())) if (v.owner === personId) { v.owner = null; v.name = ''; v.trashed ||= { at: 0 } }
}
/** Gelöschte Vorlagen nach der Frist entfernen, wenn kein Dokument sie mehr nutzt. benutzt: Set der ids */
export function raeumeAuf (cutoff, benutzt) {
  let n = 0
  for (const v of Object.values(alle())) if (v.trashed && v.trashed.at < cutoff && !benutzt.has(v.id)) { delete alle()[v.id]; cache.delete(v.id); n++ }
  if (n) save()
  return n
}
export const medien = () => JSON.stringify(Object.values(alle()).map(v => v.design))
