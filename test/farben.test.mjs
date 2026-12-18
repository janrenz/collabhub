import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const lum = h => {
  const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

test('Avatarfarben: weiße Initialen mit mindestens 4,5:1 Kontrast', async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-farben-'))
  const { COLORS } = await import('../server/store.js')
  for (const c of COLORS) assert.ok(1.05 / (lum(c) + 0.05) >= 4.5, `${c} zu hell`)
})
