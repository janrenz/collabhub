// Protokoll: jede ändernde Aktion von Agenten und Apps (wer, für wen, was, wo). Nur anhängen, nie ändern.
// Vorbild Cloudflare OS: Nachvollziehbarkeit, welche Agenten in wessen Namen gehandelt haben.
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, person, principalOf } from './store.js'

const FILE = path.join(DATA_DIR, 'audit.jsonl')
const MAX = 5 * 1024 * 1024
let cache = null

function load () {
  if (cache) return cache
  try { cache = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) } catch { cache = [] }
  return cache
}

export function log (actor, { tool, doc, via = 'mcp', ok = true, note, who }) {
  const p = principalOf(actor)
  const e = { at: Date.now(), actor: actor.id, kind: actor.kind, who: who || (actor.kind === 'agent' ? 'agent' : 'human'), for: p?.id, tool, doc, via, ok, ...(note ? { note: String(note).slice(0, 200) } : {}) }
  load().push(e)
  try {
    if (fs.existsSync(FILE) && fs.statSync(FILE).size > MAX) { fs.renameSync(FILE, FILE + '.1'); cache = [e] }
    fs.appendFileSync(FILE, JSON.stringify(e) + '\n')
  } catch (err) { console.error('audit', err.message) }
}

// Einträge für eine Person (als Handelnde oder Auftraggeberin) bzw. ein Dokument, neueste zuerst
export function recent ({ forPerson, forPeople, doc, limit = 50 } = {}) {
  const out = []
  const all = load()
  for (let i = all.length - 1; i >= 0 && out.length < limit; i--) {
    const e = all[i]
    if (forPerson && e.for !== forPerson && e.actor !== forPerson) continue
    if (forPeople && !forPeople.has(e.for) && !forPeople.has(e.actor)) continue
    if (doc && e.doc !== doc) continue
    out.push({ who: e.kind === 'agent' ? 'agent' : 'human', ...e, actorName: person(e.actor)?.name || '?', forName: person(e.for)?.name || '' })
  }
  return out
}

// Löschkonzept: Einträge älter als AUDIT_TAGE (Standard 365) entfernen, auch aus der rotierten Datei.
export const AUDIT_TAGE = Math.max(30, Number(process.env.AUDIT_TAGE) || 365)
export function prune (cutoff = Date.now() - AUDIT_TAGE * 86400000) {
  const before = load().length
  cache = load().filter(e => e.at >= cutoff)
  try {
    fs.writeFileSync(FILE, cache.map(e => JSON.stringify(e)).join('\n') + (cache.length ? '\n' : ''))
    const old = FILE + '.1'
    if (fs.existsSync(old)) {
      const keep = fs.readFileSync(old, 'utf8').split('\n').filter(Boolean).filter(l => { try { return JSON.parse(l).at >= cutoff } catch { return false } })
      if (keep.length) fs.writeFileSync(old, keep.join('\n') + '\n'); else fs.rmSync(old, { force: true })
    }
  } catch (err) { console.error('audit prune', err.message) }
  return before - cache.length
}
