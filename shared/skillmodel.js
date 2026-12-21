// Grenzen: Vorlagen wie ein PowerPoint-Master (7–8 MB) müssen passen.
// Skills (Agent-Skills-Format): ein Ordner mit SKILL.md (YAML-Kopf name + description, danach die Anleitung)
// und weiteren Dateien (references/, scripts/, assets/). Hier: Kopf lesen, prüfen, Pfade und Inhalte begrenzen.
// Läuft im Browser und auf dem Server (keine Node-Module).
import YAML from 'yaml'

export const MAX_FILES = 200
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_TOTAL_BYTES = 16 * 1024 * 1024
export const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const RESERVED = ['anthropic', 'claude']
const SCRIPT_RE = /\.(sh|bash|zsh|py|js|mjs|cjs|ts|rb|pl|ps1|bat|cmd|exe|bin)$/i

// Starter für neue Skills
export const starterSkill = (title = 'Neuer Skill') => {
  const name = slug(title) || 'neuer-skill'
  return `---\nname: ${name}\ndescription: Beschreibe in einem Satz, was der Skill tut und wann ein Agent ihn nutzen soll.\n---\n\n# ${title}\n\n## Wann nutzen\n\n- …\n\n## Vorgehen\n\n1. …\n`
}
export const slug = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .split(/[^a-z0-9]+/).filter(Boolean).join('-').slice(0, 64).split('-').filter(Boolean).join('-')

// YAML-Kopf zwischen --- und ---; Fehler werden zurückgegeben, nicht geworfen
export function parseSkill (md) {
  const src = String(md || '').replace(/^\uFEFF/, '')
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src)
  if (!m) return { data: {}, body: src, error: 'Der YAML-Kopf fehlt (zwischen --- und --- am Anfang).' }
  let data
  try { data = YAML.parse(m[1]) } catch (e) { return { data: {}, body: src.slice(m[0].length), error: `Der YAML-Kopf ist ungültig: ${String(e.message).split('\n')[0]}` } }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { data: {}, body: src.slice(m[0].length), error: 'Der YAML-Kopf muss Felder enthalten (name, description).' }
  return { data, body: src.slice(m[0].length), error: '' }
}

// Dateipfad im Skill: relativ, ohne .., ohne versteckte Systemdateien, nicht SKILL.md selbst
export function checkPath (p) {
  const s = String(p || '').trim().replace(/\\/g, '/').replace(/^\.\/+/, '')
  if (!s) throw new Error('Dateiname fehlt.')
  if (s.length > 200) throw new Error('Dateiname ist zu lang (höchstens 200 Zeichen).')
  if (s.startsWith('/') || s.split('/').some(x => x === '..' || x === '.' || x === '')) throw new Error(`Ungültiger Pfad „${s}“ (relativ, ohne ..).`)
  if (!/^[\p{L}\p{N} ._()+@-]+(\/[\p{L}\p{N} ._()+@-]+)*$/u.test(s)) throw new Error(`Ungültige Zeichen im Pfad „${s}“.`)
  if (s === 'SKILL.md') throw new Error('SKILL.md ist der Haupttext des Skills, keine eigene Datei.')
  if (s.split('/').some(x => x === '__proto__' || x === 'constructor' || x === 'prototype')) throw new Error(`Ungültiger Pfad „${s}“.`)
  return s
}

// Dateiinhalt: Text als Zeichenkette, Binärdateien als { base64, type }
export const isBinary = v => !!v && typeof v === 'object' && typeof v.base64 === 'string'
export const fileBytes = v => isBinary(v) ? Math.floor(v.base64.length * 3 / 4) : new TextEncoder().encode(String(v ?? '')).length
export const isScript = p => SCRIPT_RE.test(p) || /^scripts\//.test(p)

// Prüfliste: [{ id, level: 'fehler'|'warnung'|'hinweis', text }]
export function checkSkill (md, files = {}) {
  const out = []
  const add = (id, level, text) => out.push({ id, level, text })
  const { data, body, error } = parseSkill(md)
  if (error) add('kopf', 'fehler', error)
  const name = data.name
  if (!error) {
    if (!name) add('name', 'fehler', 'Im Kopf fehlt „name“.')
    else if (typeof name !== 'string' || !NAME_RE.test(name) || name.length > 64) add('name', 'fehler', '„name“: nur Kleinbuchstaben, Ziffern und Bindestriche, höchstens 64 Zeichen (z. B. protokoll-schreiben).')
    else if (RESERVED.some(r => name.includes(r))) add('name', 'fehler', `„name“ darf ${RESERVED.join(' oder ')} nicht enthalten.`)
    const d = data.description
    if (!d) add('description', 'fehler', 'Im Kopf fehlt „description“: daran erkennt ein Agent, wann er den Skill nutzt.')
    else if (typeof d !== 'string') add('description', 'fehler', '„description“ muss Text sein.')
    else {
      if (d.length > 1024) add('description', 'fehler', `„description“ ist zu lang (${d.length} von höchstens 1024 Zeichen).`)
      if (/<[a-z/][^>]*>/i.test(d)) add('description', 'fehler', '„description“ darf keine XML-/HTML-Tags enthalten.')
      if (d.length < 40) add('description', 'warnung', '„description“ ist sehr kurz. Sag, was der Skill tut und wann er gebraucht wird.')
    }
  }
  const lines = body.split('\n').length
  if (lines > 500) add('laenge', 'warnung', `SKILL.md hat ${lines} Zeilen. Besser unter 500 bleiben und Details in references/ auslagern.`)
  if (!body.trim()) add('inhalt', 'warnung', 'Unter dem Kopf steht noch keine Anleitung.')
  // Verweise auf Dateien im Skill, die es nicht gibt
  const paths = new Set(Object.keys(files))
  const refs = new Set()
  for (const m of String(md || '').matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)|`((?:references|scripts|assets)\/[^`\s]+)`/g)) {
    const r = (m[1] || m[2] || '').replace(/^\.\//, '')
    if (!r || /^[a-z]+:/i.test(r) || r.startsWith('/')) continue
    refs.add(r)
  }
  for (const r of refs) if (!paths.has(r) && ![...paths].some(p => p.startsWith(r.replace(/\/$/, '') + '/'))) add(`verweis:${r}`, 'warnung', `Verweis auf „${r}“, die Datei gibt es im Skill nicht.`)
  // Geheimnisse (Schlüssel, Tokens) haben in Skills nichts zu suchen
  const all = [['SKILL.md', md], ...Object.entries(files).filter(([, v]) => !isBinary(v))]
  for (const [p, txt] of all) {
    const hit = findSecret(String(txt || ''))
    if (hit) add(`geheimnis:${p}`, 'fehler', `${p}: sieht aus wie ein Geheimnis (${hit}). Schlüssel nie in Skills ablegen.`)
  }
  const scripts = [...paths].filter(isScript)
  if (scripts.length) add('skripte', 'hinweis', `Enthält ${scripts.length === 1 ? 'ein Skript' : `${scripts.length} Skripte`} (${scripts.slice(0, 4).join(', ')}${scripts.length > 4 ? ', …' : ''}). Agenten führen sie auf ihrem Rechner aus: vor der Freigabe genau lesen.`)
  let total = new TextEncoder().encode(String(md || '')).length
  for (const v of Object.values(files)) total += fileBytes(v)
  if (total > MAX_TOTAL_BYTES) add('groesse', 'fehler', `Der Skill ist zu groß (${Math.round(total / 1e6)} MB, höchstens ${MAX_TOTAL_BYTES / 1e6} MB).`)
  return out
}

const SECRETS = [
  ['privater Schlüssel', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ['Anthropic-Schlüssel', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['OpenAI-Schlüssel', /\bsk-(?:proj-)?[A-Za-z0-9]{32,}/],
  ['GitHub-Token', /\b(?:ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{20,}/],
  ['Slack-Token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ['AWS-Schlüssel', /\bAKIA[0-9A-Z]{16}\b/],
  ['Google-API-Schlüssel', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['CollabHub-Schlüssel', /\b(?:wk|nt)_[A-Za-z0-9_-]{24,}/],
  ['Passwort/Token im Klartext', /\b(?:api[_-]?key|secret|token|passwor[dt])\b\s*[:=]\s*["']?[A-Za-z0-9_\-/+]{20,}/i]
]
export function findSecret (txt) {
  for (const [label, re] of SECRETS) if (re.test(txt)) return label
  return ''
}

// Kurzbeschreibung für Listen
export function skillInfo (md) {
  const { data } = parseSkill(md)
  return { name: typeof data.name === 'string' ? data.name : '', description: typeof data.description === 'string' ? data.description : '' }
}

// Prüfstatus aus der gespeicherten Freigabe und der Prüfsumme des aktuellen Inhalts
// review: { hash, owner: {id,name,at}?, admin: {id,name,at}? }; approved: { hash, at } der zuletzt geprüften Fassung
export function reviewStatus (review, approved, hash) {
  const r = review && review.hash === hash ? review : null
  if (r?.owner && r?.admin) return { status: 'geprueft', label: 'Geprüft', text: `Geprüft von ${r.owner.name} und ${r.admin.name}.` }
  const parts = r ? [r.owner && `${r.owner.name} (Besitzer:in)`, r.admin && `${r.admin.name} (Admin)`].filter(Boolean) : []
  const older = approved && approved.hash !== hash
  return {
    status: 'ungeprueft',
    label: 'Ungeprüft',
    text: (older ? 'Seit der letzten Prüfung geändert. ' : '') + (parts.length ? `Freigegeben von ${parts.join(', ')}; es fehlt ${r.owner ? 'ein Admin' : 'die Besitzer:in'}.` : 'Noch nicht freigegeben. Geprüft ist ein Skill, wenn Besitzer:in und ein Admin dieselbe Fassung freigeben.'),
    olderApproved: !!older
  }
}
