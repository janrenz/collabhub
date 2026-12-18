// Semantic Versioning: package.json, Changelog und Anzeige passen zusammen
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { CHANGELOG } from '../server/changelog.js'
import { APP_VERSION, SEMVER, cmpVersion } from '../server/version.js'
import { releaseNotes } from '../scripts/release-notes.mjs'

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

test('Version in package.json ist SemVer und wird angezeigt', () => {
  assert.match(pkg.version, SEMVER)
  assert.equal(APP_VERSION, pkg.version)
  const lock = JSON.parse(fs.readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'))
  assert.equal(lock.version, pkg.version, 'package-lock.json mitziehen (npm version …)')
})

test('Changelog: neueste Version = package.json, Versionen absteigend, ab der ersten Version durchgehend', () => {
  const first = CHANGELOG.findIndex(e => e.version)
  assert.equal(first, 0, 'Der neueste Eintrag braucht eine version')
  assert.equal(CHANGELOG[0].version, pkg.version, 'Neuester Changelog-Eintrag gehört zur Version in package.json')
  const last = CHANGELOG.findLastIndex(e => e.version)
  for (const [i, e] of CHANGELOG.slice(0, last + 1).entries()) {
    assert.ok(e.version, `Eintrag ${i} („${e.titel}“) ohne version`)
    assert.match(e.version, SEMVER, e.titel)
    if (i) assert.ok(cmpVersion(CHANGELOG[i - 1].version, e.version) >= 0, `Reihenfolge: ${CHANGELOG[i - 1].version} vor ${e.version}`)
  }
})

test('Release-Text enthält alle Einträge der Version', () => {
  const notes = releaseNotes(pkg.version)
  for (const e of CHANGELOG.filter(x => x.version === pkg.version)) assert.ok(notes.includes(`### ${e.titel}`), e.titel)
  assert.equal(releaseNotes('99.0.0'), '')
  assert.ok(cmpVersion('1.10.0', '1.9.3') > 0)
  assert.ok(cmpVersion('0.9.0', '0.9.0') === 0)
})
