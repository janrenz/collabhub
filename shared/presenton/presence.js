// Wer ist auf welcher Folie, und wer bearbeitet sie gerade? Rein (ohne Browser), Tests in test/presenton-anwesenheit.test.mjs.
// Grundlage ist die flüchtige Awareness (nichts davon landet im Dokument): state.focus = { slide, edit? }.
// edit: true heißt „ändert gerade“. Nur das sperrt eine Folie für andere, bloßes Ansehen nie.
import { cleanSlide } from './model.js'

export const EDIT_IDLE = 90_000 // so lange nach der letzten Änderung gilt eine Folie noch als in Bearbeitung

// Andere Menschen und Agenten mit ihrer Folie. Eigene weitere Fenster zählen nicht (gleiche Personen-ID).
// Dieselbe Person mit zwei Fenstern auf einer Folie erscheint einmal; Bearbeiten gewinnt.
export function peersOf (states, selfClient, selfId) {
  const out = new Map()
  for (const [client, s] of states) {
    if (client === selfClient || !s?.user || typeof s.focus?.slide !== 'string') continue
    if (selfId && s.user.id === selfId) continue
    const agent = s.user.kind === 'agent'
    const p = { who: String(s.user.id || `${s.user.name}|${s.user.kind || ''}`), name: String(s.user.name || 'Jemand').slice(0, 80), color: /^#[0-9a-f]{3,8}$/i.test(s.user.color || '') ? s.user.color : '#64748b', kind: agent ? 'agent' : 'human', ...(agent && s.user.for ? { for: String(s.user.for).slice(0, 80) } : {}), slide: s.focus.slide, edit: !agent && s.focus.edit === true }
    const key = `${p.who}|${p.slide}`
    if (!out.has(key) || (p.edit && !out.get(key).edit)) out.set(key, p)
  }
  return [...out.values()]
}

// Wer sperrt diese Folie für mich? mine: Folie, die ich selbst gerade bearbeite; allowed: „Trotzdem bearbeiten“.
export function lockOf (peers, slide, { mine = null, allowed = new Set() } = {}) {
  if (!slide || mine === slide || allowed.has(slide)) return null
  return peers.find(p => p.slide === slide && p.edit) || null
}

const same = (a, b) => JSON.stringify(cleanSlide(a)) === JSON.stringify(cleanSlide(b))

// Erste gesperrte Folie, die eine Änderung der ganzen Liste treffen würde (Inhalt anders oder gelöscht). Umsortieren ist frei.
export function lockedChange (before, after, isLocked) {
  const next = new Map(after.map(s => [s.id, s]))
  return before.find(s => isLocked(s.id) && (!next.has(s.id) || !same(s, next.get(s.id)))) || null
}

// Rückgängig setzt die ganze Liste auf einen früheren Stand: gesperrte Folien behalten dabei ihren jetzigen Inhalt.
export function keepLocked (now, target, isLocked) {
  const locked = new Map(now.filter(s => isLocked(s.id)).map(s => [s.id, s]))
  const out = target.map(s => locked.get(s.id) || s)
  now.forEach((s, i) => { if (locked.has(s.id) && !out.some(x => x.id === s.id)) out.splice(Math.min(i, out.length), 0, s) })
  return out
}
