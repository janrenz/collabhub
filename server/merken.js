// Start-Seite: was eine Person zuletzt geöffnet hat (Assets und Projekte) und was sie mit dem Stern markiert hat.
// Nur IDs und Zeitpunkte, je Person; wird beim Löschen des Kontos mit entfernt (loeschen.deletePerson).
import { db, save } from './store.js'

export const MAX_RECENT = 24
export const MAX_FAVORITEN = 500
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

// Favoriten (Stern): Assets und Projekte gemischt, neueste zuerst. Früher gab es nur angeheftete Projekte (pins, nur IDs):
// Solange eine Person noch nichts umgeschaltet hat, gelten sie als ihre Favoriten.
export const favoriten = personId => {
  const f = own(box('favoriten'), personId)
  return f ? [...f] : (own(box('pins'), personId) || []).map(id => ({ t: 'p', id }))
}
export const istFavorit = (personId, t, id) => favoriten(personId).some(e => e.t === t && e.id === id)
// Setzt den Zustand (an) oder schaltet um (ohne an); liefert den neuen Zustand.
// Ist die Grenze erreicht, bleibt alles, wie es ist, und es gibt einen Fehler: Kein Favorit fällt still heraus.
export function setzeFavorit (personId, t, id, an, at = Date.now()) {
  const list = favoriten(personId)
  const war = list.some(e => e.t === t && e.id === id)
  const soll = an ?? !war
  if (soll === war) return war
  const s = db()
  // Endgültig Gelöschtes zählt nicht mit; was nur im Papierkorb liegt, bleibt gemerkt
  const da = list.filter(e => Object.hasOwn((e.t === 'p' ? s.projects : s.docs) || {}, e.id) && !(e.t === t && e.id === id))
  if (soll && da.length >= MAX_FAVORITEN) throw new Error(`Mehr als ${MAX_FAVORITEN} Favoriten gehen nicht. Entferne zuerst einen anderen.`)
  box('favoriten')[personId] = soll ? [{ t, id, at }, ...da] : da
  delete box('pins')[personId]
  save()
  return soll
}
export function forget (personId) {
  for (const k of ['recent', 'pins', 'favoriten']) delete box(k)[personId]
}
