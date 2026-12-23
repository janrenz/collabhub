// Farben des Whiteboards im Dunkelmodus. Excalidraw legt sonst einen CSS-Filter über die ganze Zeichenfläche
// (invert 93 %, Farbton 180°), der gelbe Zettel braun macht. Hier rechnen wir jede Farbe beim Zeichnen genauso um,
// nur Zettel (customData.sticky) behalten ihre Farbe. Im Dokument stehen immer die hellen Farben.
// Eingehängt wird das beim Bauen (web/board-patch.mjs), app.css schaltet den Filter der Zeichenfläche ab.
const klemm = v => Math.max(0, Math.min(255, v))
const hex2 = v => Math.round(klemm(v)).toString(16).padStart(2, '0')
const ZETTEL_GELB = '#ffec99' // shared/boardmodel.js STICKY

function zerlege (c) {
  if (/^#[0-9a-f]{6}$/i.test(c)) return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).concat(1)
  const m = /^rgba?\(([^)]+)\)$/.exec(c)
  return m ? m[1].split(/[\s,/]+/).filter(Boolean).map(Number).concat(1).slice(0, 4) : null
}
const schreibe = ([r, g, b, a]) => a < 1 ? `rgba(${Math.round(klemm(r))}, ${Math.round(klemm(g))}, ${Math.round(klemm(b))}, ${a})` : `#${hex2(r)}${hex2(g)}${hex2(b)}`

// Wie der CSS-Filter invert(93%) hue-rotate(180deg)
export function dunkel (c) {
  const z = zerlege(c); if (!z) return c
  const [r, g, b] = z.slice(0, 3).map(v => 237.15 - 0.86 * v)
  return schreibe([-0.574 * r + 1.43 * g + 0.144 * b, 0.426 * r + 0.43 * g + 0.144 * b, 0.426 * r + 1.43 * g - 0.856 * b, z[3]])
}
// Zettel: etwas gedämpft, damit sie auf dunklem Grund nicht blenden
export function zettel (c) {
  if (c.toLowerCase() === ZETTEL_GELB) return '#e9cf6e'
  const z = zerlege(c); return z ? schreibe([z[0] * 0.9, z[1] * 0.9, z[2] * 0.9, z[3]]) : c
}
export const istZettel = e => !!e?.customData?.sticky && !e.isDeleted && !!e.backgroundColor && e.backgroundColor !== 'transparent'

const regel = Symbol('farben')
const proto = globalThis.CanvasRenderingContext2D?.prototype
const merke = new Map()
// ctx: Zeichenkontext eines Elements (element, elemente gesetzt) oder der ganzen Fläche
export function farben (ctx, theme, element, elemente) {
  const an = theme === 'dark' && !ctx.canvas.classList.contains('interactive')
  ctx[regel] = !an ? null
    : istZettel(element) ? zettel
      : element?.type === 'text' && istZettel(elemente?.get(element.containerId)) ? c => c
        : dunkel
  if (an && !Object.hasOwn(ctx, 'fillStyle')) {
    for (const name of ['fillStyle', 'strokeStyle']) {
      const { get, set } = Object.getOwnPropertyDescriptor(proto, name)
      Object.defineProperty(ctx, name, {
        configurable: true,
        get () { return get.call(this) },
        set (v) {
          set.call(this, v)
          const f = this[regel]; const c = f && get.call(this) // vom Browser vereinheitlicht: #rrggbb oder rgba(…)
          if (typeof c !== 'string') return
          if (f !== dunkel) return set.call(this, f(c))
          if (!merke.has(c)) { if (merke.size > 500) merke.clear(); merke.set(c, dunkel(c)) }
          set.call(this, merke.get(c))
        }
      })
    }
  }
  return ctx
}
globalThis.__boardFarben = farben
