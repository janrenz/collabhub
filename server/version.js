// Versionsnummer nach Semantic Versioning (docs/VERSIONIERUNG.md). Quelle ist package.json.
import fs from 'node:fs'

export const APP_VERSION = (() => { try { return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version } catch { return '0.0.0' } })()
// Git-Commit des Deploys (Coolify gibt SOURCE_COMMIT mit); lokal leer
export const COMMIT = /^[0-9a-f]{7,40}$/i.test(process.env.SOURCE_COMMIT || '') ? process.env.SOURCE_COMMIT.slice(0, 7) : ''
export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/
// Vergleich zweier Versionen (ohne Vorabversionen-Feinheiten): negativ, 0, positiv
export const cmpVersion = (a, b) => { const x = String(a).split(/[.-]/).map(Number); const y = String(b).split(/[.-]/).map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0 }
