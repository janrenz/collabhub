// Whiteboard (Excalidraw) in das neue Whiteboard übertragen: beim Import einer .excalidraw-Datei und beim Kopieren.
import crypto from 'node:crypto'
import { item, PEN_POINTS } from '../../vendor/whiteboard/src/model.js'
import { updateConnectors, inferParents } from '../../vendor/whiteboard/src/scene.js'
import { orderedElements } from '../../shared/boardmodel.js'
import { localMedia } from '../../server/media.js'
import { FARBEN, pruefeForm } from './modell.js'

const hex = (c, sonst) => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c || ''); return m ? '#' + (m[1].length === 3 ? [...m[1]].map(z => z + z).join('') : m[1]).toLowerCase() : sonst }
const KAPPEN = { arrow: 'arrow', triangle: 'triangle', triangle_outline: 'triangle-open', dot: 'circle', circle: 'circle', circle_outline: 'circle-open', bar: 'bar', diamond: 'diamond', diamond_outline: 'diamond-open', crowfoot_many: 'crowfoot', crowfoot_one: 'bar', crowfoot_one_or_many: 'crowfoot' }
const ART = { solid: 'solid', dashed: 'dashed', dotted: 'dotted' }
const drehung = a => { const g = ((a || 0) * 180 / Math.PI + 180) % 360; return Math.round(((g < 0 ? g + 360 : g) - 180) * 100) / 100 }

/** @returns {{ items: object[], dateien: object, verloren: string[] }} */
export function ausExcalidraw (byId, files = {}) {
  const els = orderedElements(byId); const da = new Map(els.map(e => [e.id, e])); const verloren = new Map(); const dateien = {}; const items = []
  const text = new Map(); for (const e of els) if (e.type === 'text' && da.has(e.containerId)) text.set(e.containerId, e)
  const fehlt = w => verloren.set(w, (verloren.get(w) || 0) + 1)
  const gruppen = new Map(); const gruppe = e => { const g = e.groupIds?.at(-1); if (!g) return {}; if (!gruppen.has(g)) gruppen.set(g, crypto.randomUUID()); return { groupId: gruppen.get(g) } }
  for (const e of els) {
    if (e.type === 'text' && da.has(e.containerId)) continue
    const b = text.get(e.id); const w = Math.max(1, e.width || 1); const h = Math.max(1, e.height || 1)
    const grund = { id: e.id, ...gruppe(e), ...(e.locked ? { locked: true } : {}), ...(drehung(e.angle) && !['arrow', 'line', 'frame'].includes(e.type) ? { rotation: drehung(e.angle) } : {}) }
    const schrift = t => t ? { text: String(t.originalText || t.text || '').slice(0, 20000), fontSize: Math.max(8, Math.min(100, Math.round(t.fontSize || 20))), ...(t.fontFamily === 3 || t.fontFamily === 8 ? { fontFamily: 'roboto-mono' } : t.fontFamily === 1 || t.fontFamily === 5 ? { fontFamily: 'caveat' } : {}), ...(hex(t.strokeColor) && !/^#1e1e1e$/i.test(t.strokeColor) ? { textColor: hex(t.strokeColor) } : {}), textAlign: ['left', 'center', 'right'].includes(t.textAlign) ? t.textAlign : 'left' } : {}
    if ((e.opacity ?? 100) < 100) fehlt('Durchsichtigkeit')
    if (['rectangle', 'diamond', 'ellipse'].includes(e.type)) {
      const zettel = !!e.customData?.sticky
      const fuell = e.backgroundColor === 'transparent' ? '#ffffff' : hex(e.backgroundColor, '#ffffff')
      items.push(item(zettel ? 'note' : e.type === 'ellipse' ? 'ellipse' : 'rect', e.x, e.y, { ...grund, w, h, color: zettel && fuell === '#ffffff' ? FARBEN.gelb : fuell, ...schrift(b), ...(b ? { textValign: 'middle', autoFontSize: true } : { autoFontSize: zettel }), ...(e.type === 'diamond' ? { shape: 'diamond' } : {}), ...(!zettel && e.strokeStyle && e.strokeStyle !== 'solid' ? { lineStyle: ART[e.strokeStyle] || 'solid' } : {}) }))
    } else if (e.type === 'text') items.push(item('text', e.x, e.y, { ...grund, w: Math.ceil(w) + 8, h, color: '#ffffff', autoHeight: true, ...schrift(e) }))
    else if (e.type === 'arrow' || e.type === 'line') {
      const p = Array.isArray(e.points) && e.points.length > 1 ? e.points : [[0, 0], [w, h]]
      const offen = p.length === 2 || e.startBinding?.elementId || e.endBinding?.elementId
      if (offen) {
        const [a, z] = [p[0], p.at(-1)]; const kappe = k => k ? KAPPEN[k] || 'arrow' : 'none'
        const bindung = x => { const q = da.get(x?.elementId); return q && ['rectangle', 'diamond', 'ellipse', 'image', 'text'].includes(q.type) && !q.containerId ? q.id : undefined }
        const s = bindung(e.startBinding); const t = bindung(e.endBinding)
        items.push(item('arrow', e.x + a[0], e.y + a[1], { ...grund, w: z[0] - a[0], h: z[1] - a[1], color: hex(e.strokeColor, '#30342f'), startCap: kappe(e.startArrowhead), endCap: kappe(e.endArrowhead), lineStyle: ART[e.strokeStyle] || 'solid', lineWidth: Math.max(1, Math.min(12, e.strokeWidth || 2)), lineType: e.elbowed ? 'elbow' : p.length > 2 && e.roundness ? 'curved' : 'straight', ...(s ? { startId: s } : {}), ...(t && t !== s ? { endId: t } : {}), ...(b ? { text: b.text, fontSize: Math.max(8, Math.min(100, Math.round(b.fontSize || 16))) } : {}) }))
        if (p.length > 2 && !e.elbowed) fehlt('Zwischenpunkte von Pfeilen')
      } else { strich(e, p); if (e.backgroundColor && e.backgroundColor !== 'transparent') fehlt('Füllung freier Linienzüge') }
    } else if (e.type === 'freedraw') strich(e, (e.points || []).map((q, n) => e.simulatePressure === false && Number.isFinite(e.pressures?.[n]) ? [q[0], q[1], Math.round(Math.max(0, Math.min(1, e.pressures[n])) * 100) / 100] : [q[0], q[1]]))
    else if (e.type === 'image') {
      const m = localMedia(files[e.fileId]?.url)
      if (!m || m.type === 'image/gif') { fehlt(m ? 'GIF-Bilder' : 'Bilder ohne Datei'); continue }
      const kopf = `data:${m.type};base64,`; const summe = crypto.createHash('sha256').update(kopf + m.data.toString('base64')).digest('hex')
      dateien[summe] = { url: files[e.fileId].url, kopf }
      items.push(item('image', e.x, e.y, { ...grund, w, h, src: 'asset:' + summe }))
      if (e.crop) fehlt('Bildzuschnitte')
    } else if (e.type === 'frame' || e.type === 'magicframe') items.push(item('frame', e.x, e.y, { ...grund, w, h, text: e.name || 'Rahmen', color: '#ffffff' }))
    else if (e.type === 'embeddable' && /^https?:/i.test(e.link || '')) items.push(item('link', e.x, e.y, { ...grund, w, h, url: e.link, text: e.link, color: '#ffffff' }))
    else fehlt(`Elemente vom Typ „${e.type}“`)
    const letzt = items.at(-1)
    if (letzt?.id === e.id && e.link && !letzt.url && /^https?:/i.test(e.link)) letzt.objectLink = { url: e.link }
  }
  function strich (e, punkte) {
    let p = punkte.filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1])); if (!p.length) return
    if (p.length > PEN_POINTS) p = p.slice(0, PEN_POINTS)
    const x0 = Math.min(...p.map(q => q[0])); const y0 = Math.min(...p.map(q => q[1]))
    items.push(item('pen', e.x + x0, e.y + y0, { id: e.id, ...gruppe(e), w: Math.max(...p.map(q => q[0])) - x0, h: Math.max(...p.map(q => q[1])) - y0, color: hex(e.strokeColor, '#30342f'), points: p.map(q => [q[0] - x0, q[1] - y0, ...q.slice(2)]) }))
  }
  // Rahmen liegen im neuen Whiteboard unter ihrem Inhalt
  items.sort((p, q) => (q.type === 'frame') - (p.type === 'frame'))
  inferParents(items, null, { includeLocked: true }); updateConnectors(items)
  const b = { version: 1, title: '', items }
  try { pruefeForm(b) } catch (e) { // Ein unerwarteter Wert soll nicht das ganze Whiteboard verhindern: nur das betroffene Objekt weglassen
    b.items = items.filter(i => { try { pruefeForm({ version: 1, title: '', items: [{ ...i, parentId: undefined, startId: undefined, endId: undefined }] }); return true } catch { fehlt('Ungültige Elemente'); return false } })
    updateConnectors(b.items); for (const i of b.items) if (i.parentId && !b.items.some(k => k.id === i.parentId)) delete i.parentId
  }
  return { items: b.items, dateien, verloren: [...verloren].map(([w, n]) => `${w} (${n})`) }
}
