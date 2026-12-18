// Release-Text für eine Version aus dem Changelog (server/changelog.js), für GitHub-Releases.
// Aufruf: node scripts/release-notes.mjs [version]  (ohne Angabe: Version aus package.json)
import fs from 'node:fs'
import { CHANGELOG } from '../server/changelog.js'

export function releaseNotes (version) {
  const entries = CHANGELOG.filter(e => e.version === version)
  const ART = { neu: 'Neu', besser: 'Besser', behoben: 'Behoben' }
  return entries.map(e => `### ${e.titel}\n\n${e.punkte.map(([a, t]) => `- **${ART[a] || a}:** ${t}`).join('\n')}`).join('\n\n')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const v = process.argv[2] || JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
  const out = releaseNotes(v)
  if (!out) { console.error(`Kein Changelog-Eintrag für ${v}`); process.exit(1) }
  console.log(out)
}
