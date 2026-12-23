// esbuild-Plugin: hängt web/board-farben.js in Excalidraws Zeichenroutinen ein (Vendor-Code bleibt unverändert).
// Gebraucht von build.mjs und vom Buzz-Plugin „Whiteboards“. Passt eine Stelle nach einem Update nicht mehr, bricht der Bau ab.
import fs from 'node:fs'

const STELLEN = [
  // generateElementCanvas(element, elementsMap, zoom, renderConfig, appState): eigene Leinwand je Element
  [/(=\((\w+),(\w+),\w+,\w+,(\w+)\)=>\{let (\w+)=document\.createElement\("canvas"\),\w+=)(\5\.getContext\("2d"\)),/, '$1globalThis.__boardFarben($6,$4.theme,$2,$3),'],
  // bootstrapCanvas: ganze Fläche; beim Export bleibt Excalidraws Weg
  [/(\{canvas:\w+,scale:\w+,normalizedWidth:\w+,normalizedHeight:\w+,theme:(\w+),isExporting:(\w+),viewBackgroundColor:\w+\}\)=>\{let (\w+)=\w+\.getContext\("2d"\);return )(\4\.setTransform)/, '$1globalThis.__boardFarben($4,$3?"light":$2),$5'],
  // Bilder: der Gegenfilter entfällt, weil über der Fläche kein Filter mehr liegt
  [/\w+\(\w+,\w+,\w+\)&&\(\w+\.filter=(?!"none")\w+\)(,\w+\(\w+,\w+,\w+,\w+,\w+\),\w+\.restore\(\))/, 'void 0$1']
]
// auch: weitere Ersetzung am selben Quelltext, esbuild ruft je Datei nur ein onLoad auf
export const boardFarben = (auch = s => s) => ({
  name: 'excalidraw-farben',
  setup (b) {
    const treffer = STELLEN.map(() => 0)
    b.onStart(() => { treffer.fill(0) })
    b.onLoad({ filter: /@excalidraw[\\/]excalidraw[\\/]dist[\\/]prod[\\/][^\\/]*\.js$/ }, async args => {
      let src = await fs.promises.readFile(args.path, 'utf8')
      STELLEN.forEach(([re, neu], i) => { src = src.replace(re, (...a) => { treffer[i]++; return neu.replace(/\$(\d)/g, (_, n) => a[n]) }) })
      return { contents: auch(src), loader: 'js' }
    })
    b.onEnd(r => { if (!r.errors.length && treffer.some(n => n !== 1)) throw new Error(`Excalidraw: Zeichenroutinen nicht gefunden (${treffer}), web/board-patch.mjs anpassen`) })
  }
})
