// Presentons Leisten und Dialoge sind deutsch: jede Übersetzung passt noch, nichts Sichtbares bleibt englisch.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { DATEIEN, TEXTE, GLEICH, deutsch } from '../web/presenton/deutsch.mjs'

const quelle = f => fs.readFileSync(new URL(`../web/presenton/vendor/${f}`, import.meta.url), 'utf8')

test('jede Übersetzung kommt im Editor vor', () => {
  const genutzt = new Set()
  for (const f of DATEIEN) deutsch(f, quelle(f), genutzt) // wirft, wenn eine Vorlage nicht mehr passt
  assert.deepEqual(Object.keys(TEXTE).filter(k => !genutzt.has(k)), [])
})

test('keine englischen Beschriftungen übrig', () => {
  const deutsche = new Set(Object.values(TEXTE).concat('Füllen', 'Eintrag', 'Zeile', 'Einträge', 'Eintrag hinzufügen', 'Eintrag löschen'))
  const rest = []
  for (const f of DATEIEN) {
    const t = deutsch(f, quelle(f))
    const funde = [...t.matchAll(/(?:aria-label|ariaLabel|title|label|placeholder|description)\s*[=:]\s*\{?\s*"([^"\n]+)"/g), ...t.matchAll(/(?<!=)>\s*([A-Z][A-Za-z][A-Za-z ,.'&/-]*?)\s*(?:<\/|\{)/g)].map(m => m[1])
    for (const x of funde) if (!deutsche.has(x) && !GLEICH.has(x) && /[A-Za-z]{2}/.test(x)) rest.push(`${f}: ${x}`)
  }
  assert.deepEqual(rest, [])
})

test('Tastennamen in Vergleichen bleiben', () => {
  const t = deutsch('components/slide-editor/surface/TemplateV2KonvaSlide.tsx', 'if (event.key !== "Delete" && event.key === "Delete") return "Upload failed"')
  assert.equal(t, 'if (event.key !== "Delete" && event.key === "Delete") return "Hochladen fehlgeschlagen"')
})
