// Wartende (#79): Meldet das Buzz-Plugin eines Mitglieds ohne Besitzrecht neue Kanalmitglieder, bekommen sie
// keinen Zugriff, sondern warten am Dokument bzw. Projekt, bis die Besitzer:in bestätigt oder ablehnt.
// Der Server kann die gemeldete Liste nicht prüfen; Zugriff vergibt deshalb nur, wer das Dokument oder Projekt besitzt.
// h ist ein Dokument (meta) oder ein Projekt: h.waiting = [{ id, by, at }], h.declined = [Personen-IDs].
import { person, now } from './store.js'

export const MAX_WAITING = 200
const MAX_DECLINED = 500
const list = h => (Array.isArray(h?.waiting) ? h.waiting : [])
const declined = h => (Array.isArray(h?.declined) ? h.declined : [])
const human = id => { const p = typeof id === 'string' ? person(id) : null; return p && p.kind === 'human' ? p : null }

// Personen vormerken; abgelehnte und schon wartende bleiben außen vor. Rückgabe: wie viele neu warten
export function propose (h, ids, by) {
  const have = new Set(list(h).map(w => w.id)); const no = new Set(declined(h))
  const neu = [...new Set(ids)].filter(id => human(id) && !have.has(id) && !no.has(id)).slice(0, Math.max(0, MAX_WAITING - have.size))
  if (neu.length) h.waiting = [...list(h), ...neu.map(id => ({ id, by: by || '', at: now() }))]
  return neu.length
}
// Eintrag herausnehmen (bestätigt oder von Hand hinzugefügt); null, wenn die Person nicht wartet
export function take (h, id) {
  const hit = list(h).find(w => w.id === id) || null
  if (hit) h.waiting = list(h).filter(w => w.id !== id)
  if (declined(h).includes(id)) h.declined = declined(h).filter(x => x !== id)
  tidy(h)
  return hit
}
// Ablehnen: nicht noch einmal vormerken, bis die Besitzer:in selbst abgleicht oder die Person von Hand hinzufügt
export function decline (h, id) {
  const hit = list(h).some(w => w.id === id)
  if (!hit) return false
  h.waiting = list(h).filter(w => w.id !== id)
  h.declined = [...declined(h).filter(x => x !== id), id].slice(-MAX_DECLINED)
  tidy(h)
  return true
}
// Die Besitzer:in hat abgeglichen: ihre Liste gilt, nichts wartet mehr
export function clear (h) { const had = list(h).length > 0 || declined(h).length > 0; delete h.waiting; delete h.declined; return had }
function tidy (h) { if (!list(h).length) delete h.waiting; if (!declined(h).length) delete h.declined }

// Für die Oberfläche (nur Besitzer:in): Menschen, die es noch gibt und die nicht gesperrt sind
export const view = h => list(h).map(w => { const p = human(w.id); return p && !p.blocked ? { id: p.id, name: p.name, color: p.color, kind: p.kind, by: person(w.by)?.name || '', at: w.at } : null }).filter(Boolean)

// Konto gelöscht: Person aus allen Wartelisten entfernen
export function forget (h, ids) {
  if (list(h).some(w => ids.has(w.id))) h.waiting = list(h).filter(w => !ids.has(w.id))
  if (declined(h).some(x => ids.has(x))) h.declined = declined(h).filter(x => !ids.has(x))
  tidy(h)
}
