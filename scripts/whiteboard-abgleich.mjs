// Gleicht vendor/whiteboard mit dem Original ab (https://github.com/HeyPuter/everything, src/whiteboard).
//   node scripts/whiteboard-abgleich.mjs                zeigt, was es Neues gibt (ändert nichts)
//   node scripts/whiteboard-abgleich.mjs --uebernehmen  mischt es ein: altes Original, neues Original, unsere Fassung
//   --stand <commit>  statt des neuesten Stands; --quelle <adresse oder Ordner>  statt GitHub;  --ordner <Ordner>  statt vendor/whiteboard
// vendor/whiteboard/STAND nennt den Commit, von dem unsere Fassung ausgeht.
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

const WURZEL = path.resolve(import.meta.dirname, '..')
const DORT = 'src/whiteboard'
const TEILE = ['src', 'LICENSE', 'THIRD_PARTY_NOTICES.md']
const { values: opt } = parseArgs({ options: { uebernehmen: { type: 'boolean' }, stand: { type: 'string' }, quelle: { type: 'string', default: 'https://github.com/HeyPuter/everything.git' }, ordner: { type: 'string' } } })
const HIER = opt.ordner ? path.resolve(opt.ordner) : path.join(WURZEL, 'vendor/whiteboard')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'whiteboard-abgleich-'))
const klon = path.join(tmp, 'klon')
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] }).trim()
const imKlon = (...a) => git('-C', klon, ...a)
const holen = (commit, name) => {
  const ziel = path.join(tmp, name); fs.mkdirSync(ziel)
  const da = TEILE.map(t => `${DORT}/${t}`).filter(t => imKlon('ls-tree', '--name-only', commit, t))
  git('-C', klon, `--work-tree=${ziel}`, 'checkout', commit, '--', ...da)
  return path.join(ziel, DORT)
}
const dateien = (ordner) => new Set(TEILE.flatMap(t => {
  const p = path.join(ordner, t)
  if (!fs.existsSync(p)) return []
  return fs.statSync(p).isFile() ? [t] : fs.readdirSync(p, { recursive: true, withFileTypes: true }).filter(d => d.isFile()).map(d => path.relative(ordner, path.join(d.parentPath, d.name)))
}))
const lies = (ordner, f) => { try { return fs.readFileSync(path.join(ordner, f)) } catch { return null } }
const gleich = (a, b) => a === b || (!!a && !!b && a.equals(b))

function abgleich () {
  const alt = fs.readFileSync(path.join(HIER, 'STAND'), 'utf8').trim()
  // Nur die Verlaufsdaten; Dateiinhalte holt git erst, wenn sie gebraucht werden
  git('clone', '--quiet', '--filter=blob:none', '--no-checkout', opt.quelle, klon)
  const neu = imKlon('rev-parse', `${opt.stand || 'HEAD'}^{commit}`)
  if (neu === alt) { console.log(`Nichts Neues: ${alt.slice(0, 10)} ist der neueste Stand.`); return }

  const verlauf = imKlon('log', '--date=short', '--format=%h %ad %s', `${alt}..${neu}`, '--', DORT)
  console.log(`Whiteboard ${alt.slice(0, 10)} → ${neu.slice(0, 10)}, ${verlauf ? verlauf.split('\n').length : 0} Commits:\n${verlauf || '(keine Änderung am Whiteboard)'}\n`)
  const apps = c => new Set(imKlon('ls-tree', '-d', '--name-only', c, 'src/').split('\n'))
  const vorher = apps(alt); const neueApps = [...apps(neu)].filter(a => !vorher.has(a))
  if (neueApps.length) console.log(`Neue Ordner im Original: ${neueApps.join(', ')}\n`)

  const a = holen(alt, 'alt'); const n = holen(neu, 'neu')
  const zaehler = { uebernommen: [], gemischt: [], konflikt: [], entfernt: [] }
  for (const f of [...new Set([...dateien(a), ...dateien(n)])].sort()) {
    const [va, vn, vu] = [lies(a, f), lies(n, f), lies(HIER, f)]
    if (gleich(va, vn) || gleich(vu, vn)) continue
    const ziel = path.join(HIER, f)
    if (gleich(vu, va)) { // von uns nicht verändert
      zaehler[vn ? 'uebernommen' : 'entfernt'].push(f)
      if (opt.uebernehmen) { if (vn) { fs.mkdirSync(path.dirname(ziel), { recursive: true }); fs.writeFileSync(ziel, vn) } else fs.rmSync(ziel) }
      continue
    }
    if (!va || !vn || !vu) { zaehler.konflikt.push(`${f} (auf einer Seite gelöscht oder neu angelegt)`); continue }
    const r = spawnSync('git', ['merge-file', '-p', '-L', 'CollabHub', '-L', 'altes Original', '-L', 'neues Original', ziel, path.join(a, f), path.join(n, f)], { maxBuffer: 1 << 28 })
    if (r.error || r.status === null || r.status > 127) throw r.error || new Error(`git merge-file ${f}: ${r.stderr}`)
    zaehler[r.status ? 'konflikt' : 'gemischt'].push(r.status ? `${f} (${r.status} Stellen)` : f)
    if (opt.uebernehmen) fs.writeFileSync(ziel, r.stdout)
  }
  const zeige = (titel, l) => l.length && console.log(`${titel} (${l.length}):\n  ${l.join('\n  ')}`)
  zeige('Direkt übernehmbar', zaehler.uebernommen)
  zeige('Im Original entfernt', zaehler.entfernt)
  zeige('Mit unseren Änderungen gemischt', zaehler.gemischt)
  zeige('Von Hand zu klären', zaehler.konflikt)
  const pakete = c => { try { return JSON.parse(imKlon('show', `${c}:${DORT}/package.json`)) } catch { return {} } }
  const [pa, pn] = [pakete(alt), pakete(neu)].map(p => ({ ...p.dependencies, ...p.devDependencies }))
  const andere = Object.keys({ ...pa, ...pn }).filter(k => pa[k] !== pn[k])
  if (andere.length) console.log(`Abhängigkeiten geändert: ${andere.map(k => `${k} ${pa[k] || 'neu'} → ${pn[k] || 'entfällt'}`).join(', ')}`)
  if (opt.uebernehmen) {
    fs.writeFileSync(path.join(HIER, 'STAND'), neu + '\n')
    console.log('\nEingemischt, STAND aktualisiert. Danach: Konflikte klären, UPSTREAM.md anpassen, bauen und testen.')
  } else console.log('\nNur Vorschau. Mit --uebernehmen einmischen.')
  if (zaehler.konflikt.length) process.exitCode = 2
}

try { abgleich() } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
