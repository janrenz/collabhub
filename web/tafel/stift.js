// Stift auf dem Whiteboard: Druck macht den Strich dicker, der Handballen stört nicht.
// Ein Punkt einer Zeichnung ist [x, y] oder [x, y, druck] (0 bis 1); ohne Druck ist der Strich 3 px breit.
const GRUND = 3
const RUHE_MS = 400 // so lange nach dem Stift gelten Berührungen als Handballen
const BALLEN = 60 // px, größere Auflageflächen sind kein Finger

export const druck = e => e?.pointerType === 'pen' && e.pressure > 0 ? Math.round(Math.min(1, e.pressure) * 100) / 100 : undefined
export const ballen = (e, stiftZuletzt) => e.timeStamp - stiftZuletzt < RUHE_MS || Math.max(e.width || 0, e.height || 0) > BALLEN
// Alle Zwischenpunkte, die der Browser zu einem Ereignis zusammengefasst hat
export const zwischen = e => { const l = e?.pointerType === 'pen' ? e.getCoalescedEvents?.() : null; return l?.length ? l : [e] }
export const gueltig = p => Array.isArray(p) && (p.length === 2 || (p.length === 3 && p[2] >= 0 && p[2] <= 1)) && p.every(n => Number.isFinite(n) && Math.abs(n) <= 1e6)
const breite = p => p?.[2] === undefined ? GRUND : Math.round(GRUND * (0.3 + 1.4 * p[2]) * 4) / 4
/** Radius des Punkts, wenn nur einmal getippt wurde */
export const tupfer = points => breite(points[0]) / 2

/** Zerlegt einen Strich in Stücke gleicher Breite: [{ breite, punkte }]; Stücke schließen aneinander an */
export function stuecke (points) {
  const out = []
  for (let n = 1; n < points.length; n++) {
    const a = points[n - 1]; const b = points[n]
    const w = a[2] === undefined && b[2] === undefined ? GRUND : Math.round((breite(a) + breite(b)) * 2) / 4
    const s = out.at(-1)
    if (s?.breite === w) s.punkte.push(b); else out.push({ breite: w, punkte: [a, b] })
  }
  return out
}
