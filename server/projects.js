// Projekte: mehrere Dokumente (Assets) gehören zusammen. Jedes Dokument liegt in höchstens einem Projekt
// (meta.project). Mitglieder des Projekts erben die Rechte an allen Dokumenten darin (docs.canAccess).
// Das Projekt selbst verwaltet nur die besitzende Person (Titel, Mitglieder, Kanal, Löschen);
// Mitglieder dürfen darin anlegen und eigene Dokumente hinzufügen oder herausnehmen.
import { db, save, newId, now, person, principalOf, humans } from './store.js'
import * as docs from './docs.js'

export const MAX_TITLE = 200
export const MAX_DESC = 2000
export const MAX_MEMBERS = 500

const all = () => db().projects || (db().projects = {})
export const get = id => (typeof id === 'string' && Object.hasOwn(all(), id) ? all()[id] : undefined)
export const canSee = (actor, pr) => docs.projectMember(principalOf(actor), pr)
export const isOwner = (actor, pr) => !!pr && principalOf(actor)?.id === pr.owner
export const list = actor => Object.values(all()).filter(pr => canSee(actor, pr)).sort((a, b) => b.updated - a.updated)
export const listTrash = actor => Object.values(all()).filter(pr => pr.trashed && isOwner(actor, pr)).sort((a, b) => b.trashed.at - a.trashed.at)

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const cleanDesc = s => String(s ?? '').replace(/\r\n/g, '\n').trim().slice(0, MAX_DESC)

export function create (actor, { title, description = '', team = false } = {}) {
  const owner = principalOf(actor)
  if (!owner) throw new Error('Keine Berechtigung')
  const id = newId()
  all()[id] = { id, title: clean(title, MAX_TITLE) || 'Neues Projekt', description: cleanDesc(description), owner: owner.id, members: [], team: !!team, items: [], created: now(), updated: now() }
  save()
  return all()[id]
}

// Geänderte Felder übernehmen (nur besitzende Person, prüft der Aufrufer)
export function update (pr, { title, description, team } = {}) {
  if (title !== undefined) pr.title = clean(title, MAX_TITLE) || pr.title
  if (description !== undefined) pr.description = cleanDesc(description)
  if (team !== undefined) pr.team = !!team
  pr.updated = now()
  save()
  return pr
}

// Mitglieder: nur Menschen (Agenten handeln über ihre Person), ohne die besitzende Person
export function setMembers (pr, ids) {
  const ok = [...new Set(ids)].filter(id => { const p = person(id); return p && p.kind === 'human' && id !== pr.owner }).slice(0, MAX_MEMBERS)
  const changed = JSON.stringify([...ok].sort()) !== JSON.stringify([...(pr.members || [])].sort())
  if (changed) { pr.members = ok; pr.updated = now(); save() }
  return changed
}
export const addMember = (pr, id) => setMembers(pr, [...(pr.members || []), id])
export const removeMember = (pr, id) => setMembers(pr, (pr.members || []).filter(m => m !== id))

// Dokumente des Projekts in Reihenfolge (items), danach weitere (z. B. nach Wiederherstellen), die actor sehen darf
export function items (actor, pr) {
  const inside = Object.values(db().docs).filter(m => m.project === pr.id && !m.trashed)
  const pos = new Map((pr.items || []).map((id, i) => [id, i]))
  return inside.filter(m => docs.canAccess(actor, m))
    .sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9) || b.updated - a.updated)
}

// Dokument in ein Projekt legen (pid) oder herausnehmen (null).
// Erlaubt, wenn actor das Dokument besitzt und (beim Hineinlegen) Mitglied des Zielprojekts ist,
// oder beim Herausnehmen die besitzende Person des Projekts ist.
export function canMove (actor, meta, pr) {
  if (!meta || meta.trashed) return false
  if (pr) return docs.isOwner(actor, meta) && canSee(actor, pr)
  const cur = get(meta.project)
  return docs.isOwner(actor, meta) || (!!cur && isOwner(actor, cur))
}
// Rechte-Vorschau: welche Menschen ein Dokument öffnen können, wenn es im Projekt pr liegt (null = ohne Projekt).
// Agenten haben die Rechte ihrer Person und zählen deshalb nicht extra.
export function peopleWithAccess (meta, pr) {
  const live = pr && !pr.trashed ? pr : null
  const everyone = meta.team || live?.team
  const ids = new Set(everyone ? humans().filter(p => !p.blocked).map(p => p.id) : [])
  ids.add(meta.owner)
  for (const e of meta.editors || []) ids.add(e)
  if (live) { ids.add(live.owner); for (const m of live.members || []) ids.add(m) }
  return { ids, everyone: !!everyone }
}
// Was sich beim Verschieben von meta nach pr ändert: wer Zugriff bekommt, wer ihn verliert
export function accessDiff (meta, pr) {
  const before = peopleWithAccess(meta, get(meta.project))
  const after = peopleWithAccess(meta, pr)
  const name = id => person(id)?.name || 'Unbekannt'
  const gain = [...after.ids].filter(id => !before.ids.has(id) && person(id)?.kind === 'human').map(name).sort((a, b) => a.localeCompare(b, 'de'))
  const lose = [...before.ids].filter(id => !after.ids.has(id) && person(id)?.kind === 'human').map(name).sort((a, b) => a.localeCompare(b, 'de'))
  return { gain, lose, everyoneGain: after.everyone && !before.everyone, everyoneLose: before.everyone && !after.everyone }
}
// Skills verknüpfen (Regeln in skills.js: nur Besitzer:in des Projekts, nur eigene oder fürs Team geteilte Skills)
export function linkSkill (actor, pr, meta) {
  if (!isOwner(actor, pr)) throw new Error('Nur die Besitzer:in des Projekts kann Skills verknüpfen.')
  if (!meta || meta.trashed || docs.kindOf(meta) !== 'skill' || !docs.canAccess(actor, meta)) throw new Error('Skill nicht gefunden.')
  if (!(meta.owner === pr.owner || meta.team)) throw new Error('Verknüpfen lassen sich nur eigene Skills und solche, die für alle im Team geteilt sind.')
  const list = pr.skills || []
  if (list.includes(meta.id)) return pr
  if (list.length >= MAX_SKILLS) throw new Error(`Höchstens ${MAX_SKILLS} Skills je Projekt.`)
  pr.skills = [...list, meta.id]; pr.updated = now(); save()
  return pr
}
export function unlinkSkill (pr, id) {
  if (!(pr.skills || []).includes(id)) return pr
  pr.skills = pr.skills.filter(x => x !== id); pr.updated = now(); save()
  return pr
}
export const MAX_SKILLS = 50
export const diffEmpty = d => !d.gain.length && !d.lose.length

export function move (meta, pr) {
  const old = get(meta.project)
  if (old) { old.items = (old.items || []).filter(id => id !== meta.id); old.updated = now() }
  if (pr) {
    meta.project = pr.id
    pr.items = [...(pr.items || []).filter(id => id !== meta.id), meta.id]
    pr.updated = now()
  } else delete meta.project
  save()
}

// Reihenfolge: Dokument um delta Plätze verschieben (unter den sichtbaren Dokumenten)
export function reorder (actor, pr, docId, delta) {
  const ids = items(actor, pr).map(m => m.id)
  const i = ids.indexOf(docId)
  const j = i + delta
  if (i < 0 || j < 0 || j >= ids.length) return false
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  // Unsichtbare Einträge (fremde, nicht geteilte) behalten ihre Plätze am Ende
  pr.items = [...ids, ...(pr.items || []).filter(id => !ids.includes(id))]
  save()
  return true
}

// Reihenfolge durch Ziehen: Dokument vor ein anderes stellen (before leer = ans Ende)
export function place (actor, pr, docId, before) {
  const ids = items(actor, pr).map(m => m.id)
  if (!ids.includes(docId) || docId === before || (before && !ids.includes(before))) return false
  const rest = ids.filter(id => id !== docId)
  rest.splice(before ? rest.indexOf(before) : rest.length, 0, docId)
  pr.items = [...rest, ...(pr.items || []).filter(id => !ids.includes(id))]
  save()
  return true
}

// Papierkorb: Projekt unsichtbar, vererbt keine Rechte mehr; Dokumente bleiben unangetastet
export function trash (actor, pr) {
  if (pr.trashed) return false
  pr.trashed = { at: now(), by: principalOf(actor)?.id || '' }
  save()
  return true
}
export function restore (pr) {
  if (!pr.trashed) return false
  delete pr.trashed
  pr.updated = now()
  save()
  return true
}
// Endgültig: nur der Projekteintrag verschwindet; die Dokumente bleiben als lose Dokumente ihrer Besitzer:innen
export function remove (pr) {
  for (const m of Object.values(db().docs)) if (m.project === pr.id) delete m.project
  delete all()[pr.id]
  save()
}

// Buzz-Kanal 1:1: höchstens ein (nicht gelöschtes) Projekt je Kanal
export const byChannel = c => Object.values(all()).find(pr => !pr.trashed && pr.buzz && pr.buzz.relay === c.relay && pr.buzz.channel === c.channel)

// Wen die besitzende Person als Mitglied vorschlagen kann
export const candidates = pr => humans().filter(p => p.id !== pr.owner && !p.blocked && !(pr.members || []).includes(p.id))

// Kurzform für Listen (Web, MCP, Buzz)
export const summary = (actor, pr) => {
  const its = items(actor, pr)
  return {
    id: pr.id, title: pr.title, description: pr.description, owner: person(pr.owner)?.name || '',
    members: (pr.members || []).map(id => person(id)?.name).filter(Boolean), team: !!pr.team,
    count: its.length, kinds: [...new Set(its.map(m => docs.kindOf(m)))], updated: pr.updated,
    buzz: pr.buzz ? { relay: pr.buzz.relay, channel: pr.buzz.channel } : null
  }
}
