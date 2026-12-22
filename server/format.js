// Formate der Arten (docs/FORMATE.md): jede Art zählt ihr gespeichertes Format (plugin.format, Standard 1) und
// bringt Schritte mit, die Älteres umstellen: umstellen: { 2: { raum (room), text (text) } } führt von 1 nach 2.
// raum ändert das Live-Dokument, text einen Stand aus sichern (Fassungen, Hub-Dateien). Beide sind optional.
import fs from 'node:fs'

export const NEU = 'neuer'
export const formatVon = p => p?.format || 1

export function braucht (p, von) {
  const out = []
  for (let n = (von || 1) + 1; n <= formatVon(p); n++) out.push(p.umstellen?.[n] || {})
  return out
}
export const aktuellerText = (p, text, von) => braucht(p, von).reduce((t, s) => s.text ? s.text(t) : t, text)

// Erst daneben schreiben, dann umbenennen: ein Absturz mitten im Schreiben lässt den alten Stand heil
export function schreibeSicher (file, data) {
  const tmp = `${file}.tmp`
  const fd = fs.openSync(tmp, 'w')
  try { fs.writeFileSync(fd, data); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  fs.renameSync(tmp, file)
}
