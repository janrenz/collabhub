// Moderationsregeln des neuen Whiteboards auf dem Server: Wer nur mitmacht, kann gesperrte, verdeckte oder fremde Inhalte
// auch dann nicht ändern, wenn die Oberfläche umgangen wird. Geprüft wird jede Änderung, bevor sie ins Dokument kommt.
import * as Y from 'yjs'
import { SharedDocument } from '../../vendor/whiteboard/src/collaboration/document.js'
import { validateWorkshopWrites, validateWorkshopChanges, workshopSettings, contributions } from '../../vendor/whiteboard/src/facilitation/model.js'
import { validateCommentChanges } from '../../vendor/whiteboard/src/comments.js'
import { oversized } from '../../vendor/whiteboard/src/model.js'
import { pruefeForm } from './modell.js'

const MEDIA = /\/media\/[a-f0-9]{40}\.(png|jpe?g|webp|bin)$/
const KOPF = /^data:[a-z0-9.+/-]+(;[a-z0-9=.+-]+)*;base64,$/i
export const GESPERRT = 4409
const DEUTSCH = {
  'Only the owner or a facilitator can run workshop activities.': 'Das darf nur die Moderation.',
  'The facilitator locked this board.': 'Die Moderation hat das Whiteboard gesperrt.',
  'The facilitator froze this board.': 'Die Moderation hat das Whiteboard eingefroren.',
  'While the board is locked, you can only add sticky notes.': 'Das Whiteboard ist gesperrt: Du kannst nur Haftnotizen hinzufügen.',
  'While the board is locked, you can only change your own sticky notes.': 'Das Whiteboard ist gesperrt: Du kannst nur deine eigenen Haftnotizen ändern.',
  'Only a facilitator can unlock or change this object.': 'Dieses Objekt hat die Moderation festgesetzt.',
  'The facilitator controls part of this selection.': 'Einen Teil davon steuert gerade die Moderation.',
  'Private notes can only be changed by their author until they are revealed.': 'Verdeckte Notizen kann nur ändern, wer sie geschrieben hat.',
  'This session is closed.': 'Die Abstimmung ist beendet.',
  'You can only change your own votes.': 'Du kannst nur deine eigenen Stimmen ändern.'
}
const deutsch = m => DEUTSCH[m] || 'Diese Änderung ist nicht erlaubt.'

/** owner und facilitator moderieren; ohne die Einstellung „alle moderieren“ sind Mitarbeitende editor */
export const rolle = (meta, person) => person?.id === meta?.owner ? 'owner' : meta?.moderation === 'alle' ? 'facilitator' : 'editor'
export const moderiert = r => r === 'owner' || r === 'facilitator'

const wartet = s => (s.pendingStructs?.update.length || 0) + (s.pendingDs?.length || 0)
const spiegel = new WeakMap() // Raum -> { s: SharedDocument, sicht }
function spiegelVon (room) {
  let p = spiegel.get(room)
  if (p) return p
  p = { s: new SharedDocument(Y.encodeStateAsUpdate(room.doc)), sicht: null, eigene: false }
  p.weg = () => { room.doc.off('update', p.mit); p.s.destroy(); spiegel.delete(room) }
  p.mit = u => { if (!p.eigene) { p.s.apply(u); p.sicht = null } }
  room.doc.on('update', p.mit)
  spiegel.set(room, p)
  return p
}
export const DATEI = (k, v) => /^[a-f0-9]{64}$/.test(k) && !!v && Object.keys(v).sort().join() === 'kopf,url' && MEDIA.test(v.url) && KOPF.test(v.kopf)
function dateienOk (vorher, nachher) {
  for (const [k, v] of Object.entries(vorher)) if (JSON.stringify(nachher[k]) !== JSON.stringify(v)) return false
  for (const [k, v] of Object.entries(nachher)) if (!Object.hasOwn(vorher, k) && !DATEI(k, v)) return false
  return true
}
/** @returns {string|null} Grund der Ablehnung; null: Änderung darf ins Dokument */
export function pruefeAenderung ({ room, update, person, meta }) {
  if (update.length <= 2) return null
  const r = rolle(meta, person)
  const p = spiegelVon(room)
  if (moderiert(r)) return null // wer moderiert, darf alles; der Spiegel folgt über das Dokument
  const { s } = p; const vorher = p.sicht || s.snapshot('tafel'); const dateien = s.doc.getMap('tdateien').toJSON(); const offen = wartet(s.doc.store)
  const grenzen = { ...s.counts(), ...oversized(vorher) }
  try {
    const teile = s.applyTracked(update)
    if (wartet(s.doc.store) > offen) throw new Error('unvollständig')
    const nachher = s.snapshot('tafel', false)
    if (!dateienOk(dateien, s.doc.getMap('tdateien').toJSON())) throw new Error('Datei')
    pruefeForm(nachher, grenzen)
    const nutzer = { uuid: person.id, username: person.name }
    validateCommentChanges(vorher.comments, nachher.comments, nutzer, Date.now())
    validateWorkshopWrites(teile.workshop, r, nutzer, nachher.workshop)
    validateWorkshopChanges(vorher, nachher, nutzer, r, Date.now(), teile)
    p.sicht = nachher
    p.eigene = true
    return null
  } catch (e) { p.weg(); return deutsch(e.message) }
}
// Nach der Prüfung landet dieselbe Änderung im Dokument; der Spiegel hat sie schon
export const uebernommen = room => { const p = spiegel.get(room); if (p) p.eigene = false }

/** Änderung eines Agenten: Er darf, was die Person darf, für die er arbeitet */
export function pruefeAgent (vorher, nachher, meta, person) {
  const r = rolle(meta, person); if (moderiert(r)) return
  try { validateWorkshopChanges(vorher, nachher, { uuid: person.id, username: person.name }, r, Date.now()) } catch (e) { throw new Error(deutsch(e.message)) }
}
/** Ersetzen des ganzen Inhalts (Version zurückholen) ist bei laufender Sperre oder verdeckter Runde Sache der Moderation */
export function pruefeErsatz ({ board, meta, person }) {
  if (moderiert(rolle(meta, person))) return
  const e = workshopSettings(board)
  if ((e.lock && e.lock !== 'open') || e.private || e.stage || e.hide?.length || e.protect?.length) throw new Error('Das Whiteboard ist von der Moderation gesperrt. Eine frühere Version kann gerade nur die Moderation zurückholen.')
}
/** Verdeckte Notizen einer laufenden Runde: Agenten, Suche und Export sehen, dass es sie gibt, aber nicht ihren Text */
export function verdeckt (b) {
  const runde = workshopSettings(b).private
  if (!runde) return b
  const ids = new Set(contributions(b).filter(c => c.round === runde).map(c => c.id))
  return { ...b, items: b.items.map(i => ids.has(i.id) ? { ...i, text: '(noch verdeckt)', textRuns: undefined, textBlocks: undefined, alt: undefined } : i) }
}
