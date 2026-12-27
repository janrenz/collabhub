import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'

const SKRIPT = path.resolve(import.meta.dirname, '../scripts/whiteboard-abgleich.mjs')
const zeilen = (...a) => a.join('\n') + '\n'

test('Abgleich mit dem Original: übernehmen, mischen, entfernen, Konflikt melden', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'abgleich-test-')); t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const repo = path.join(tmp, 'original'); const wb = path.join(repo, 'src/whiteboard/src'); const unser = path.join(tmp, 'unser')
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim()
  const schreib = (o, f, s) => { fs.mkdirSync(o, { recursive: true }); fs.writeFileSync(path.join(o, f), s) }
  fs.mkdirSync(repo); git('init', '-q')
  const basis = zeilen('a', 'b', 'c', 'd', 'e', 'f', 'g')
  for (const f of ['frei.js', 'gemischt.js', 'streit.js', 'weg.js']) schreib(wb, f, basis)
  git('add', '.'); git('commit', '-qm', 'alt'); const alt = git('rev-parse', 'HEAD')
  fs.cpSync(path.join(repo, 'src/whiteboard'), unser, { recursive: true }); fs.writeFileSync(path.join(unser, 'STAND'), alt + '\n')
  schreib(path.join(unser, 'src'), 'gemischt.js', basis.replace('a', 'UNSER')); schreib(path.join(unser, 'src'), 'streit.js', basis.replace('d', 'UNSER'))
  schreib(wb, 'frei.js', basis + 'neu\n'); schreib(wb, 'gemischt.js', basis.replace('g', 'DEREN')); schreib(wb, 'streit.js', basis.replace('d', 'DEREN')); schreib(wb, 'dazu.js', 'x\n')
  fs.rmSync(path.join(wb, 'weg.js')); schreib(path.join(repo, 'src/neueapp'), 'x', 'x')
  git('add', '-A'); git('commit', '-qm', 'Neue Funktion'); const neu = git('rev-parse', 'HEAD')

  const lauf = (...a) => spawnSync(process.execPath, [SKRIPT, '--quelle', repo, '--ordner', unser, ...a], { encoding: 'utf8' })
  const lies = f => fs.readFileSync(path.join(unser, f), 'utf8')
  const vorschau = lauf()
  assert.equal(vorschau.status, 2, vorschau.stderr); assert.match(vorschau.stdout, /Neue Funktion/); assert.match(vorschau.stdout, /neueapp/)
  assert.equal(lies('src/frei.js'), basis, 'Vorschau ändert nichts'); assert.equal(lies('STAND').trim(), alt)

  assert.equal(lauf('--uebernehmen').status, 2)
  assert.equal(lies('src/frei.js'), basis + 'neu\n'); assert.equal(lies('src/dazu.js'), 'x\n')
  assert.equal(lies('src/gemischt.js'), basis.replace('a', 'UNSER').replace('g', 'DEREN'))
  assert.match(lies('src/streit.js'), /<<<<<<< CollabHub\nUNSER\n=======\nDEREN\n>>>>>>> neues Original/)
  assert.equal(fs.existsSync(path.join(unser, 'src/weg.js')), false); assert.equal(lies('STAND').trim(), neu)
  const danach = lauf(); assert.equal(danach.status, 0); assert.match(danach.stdout, /Nichts Neues/)
})
