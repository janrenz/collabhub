// Start-Seite: was eine Person zuletzt geöffnet hat (Assets und Projekte) und welche Projekte sie angeheftet hat.
// Nur IDs und Zeitpunkte, je Person; wird beim Löschen des Kontos mit entfernt (loeschen.deletePerson).
import { db, save } from './store.js'

export const MAX_RECENT = 24
export const MAX_PINS = 50
const box = key => { const s = db(); if (!s[key] || typeof s[key] !== 'object') s[key] = {}; return s[key] }
const own = (m, k) => Object.hasOwn(m, k) ? m[k] : undefined

// Besuch merken: t = 'd' (Asset) oder 'p' (Projekt). Neuester zuerst, ohne Doppelte.
export function visit (personId, t, id, at = Date.now()) {
  if (!personId || typeof id !== 'string' || (t !== 'd' && t !== 'p')) return
  const r = box('recent')
  const list = (own(r, personId) || []).filter(e => !(e.t === t && e.id === id))
  list.unshift({ t, id, at })
  r[personId] = list.slice(0, MAX_RECENT)
  save()
}
export const recent = personId => [...(own(box('recent'), personId) || [])]

export const pins = personId => [...(own(box('pins'), personId) || [])]
export const isPinned = (personId, pid) => pins(personId).includes(pid)
// Anheften umschalten; liefert den neuen Zustand
export function togglePin (personId, pid) {
  const p = box('pins')
  const list = own(p, personId) || []
  const on = !list.includes(pid)
  p[personId] = on ? [pid, ...list].slice(0, MAX_PINS) : list.filter(x => x !== pid)
  save()
  return on
}
export function forget (personId) {
  delete box('recent')[personId]
  delete box('pins')[personId]
}
