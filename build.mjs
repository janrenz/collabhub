import { build } from 'esbuild'
import fs from 'node:fs'
fs.mkdirSync('dist', { recursive: true })
await build({ entryPoints: { editor: 'web/editor.js', view: 'web/view.js', share: 'web/share.js' }, bundle: true, minify: true, format: 'esm', outdir: 'dist', target: 'es2020', logLevel: 'warning' })
// Whiteboard: Excalidraw + React als eigenes Bündel, nur für diese Art nachgeladen (Sprachen und Extras als Teilstücke)
fs.rmSync('dist/board', { recursive: true, force: true })
// Build-Patch (Vendor-Code bleibt unverändert): Excalidraw hängt an jede Schrift eine Ersatzquelle auf esm.sh an.
// Die CSP sperrt fremde Quellen, deshalb zeigt die Ersatzquelle auf dieselben selbst ausgelieferten Schriften.
const noCdn = {
  name: 'excalidraw-ohne-cdn',
  setup (b) {
    b.onLoad({ filter: /@excalidraw[\\/]excalidraw[\\/]dist[\\/]prod[\\/].*\.js$/ }, async args => {
      let src = await fs.promises.readFile(args.path, 'utf8')
      const re = /"ASSETS_FALLBACK_URL",`https:\/\/esm\.sh\/[^;]*?\/dist\/prod\/`\)/
      if (src.includes('ASSETS_FALLBACK_URL",`https://esm.sh/')) {
        if (!re.test(src)) throw new Error('Excalidraw: Ersatzquelle für Schriften nicht gefunden, Build-Patch in build.mjs anpassen')
        src = src.replace(re, '"ASSETS_FALLBACK_URL",(typeof window!=="undefined"&&window.EXCALIDRAW_ASSET_PATH)||(location.origin+"/static/board/"))')
      }
      return { contents: src, loader: 'js' }
    })
  }
}
await build({ plugins: [noCdn], entryPoints: { engine: 'web/board-engine.jsx' }, bundle: true, minify: true, splitting: true, format: 'esm', outdir: 'dist/board', chunkNames: 'c/[name]-[hash]', assetNames: 'a/[name]-[hash]', loader: { '.woff2': 'file' }, target: 'es2020', conditions: ['production'], define: { 'process.env.NODE_ENV': '"production"', 'process.env.IS_PREACT': '"false"' }, logLevel: 'error', legalComments: 'linked' })
// Schriften selbst ausliefern (die CSP sperrt fremde Quellen); Xiaolai (CJK, 12 MB) bleibt weg
const fontSrc = 'node_modules/@excalidraw/excalidraw/dist/prod/fonts'
for (const f of fs.readdirSync(fontSrc)) if (f !== 'Xiaolai') fs.cpSync(`${fontSrc}/${f}`, `dist/board/fonts/${f}`, { recursive: true })
// Dieselben Schriften als TTF für das Vorschaubild auf dem Server (resvg liest kein WOFF2), siehe server/boardrender.js
{
  const { decompress } = await import('wawoff2')
  fs.rmSync('dist/render-fonts', { recursive: true, force: true }); fs.mkdirSync('dist/render-fonts', { recursive: true })
  for (const fam of fs.readdirSync(fontSrc)) {
    if (fam === 'Xiaolai' || !fs.statSync(`${fontSrc}/${fam}`).isDirectory()) continue
    for (const f of fs.readdirSync(`${fontSrc}/${fam}`)) if (f.endsWith('.woff2')) fs.writeFileSync(`dist/render-fonts/${f.replace(/\.woff2$/, '.ttf')}`, Buffer.from(await decompress(fs.readFileSync(`${fontSrc}/${fam}/${f}`))))
  }
}
// Presenton-Foliensätze: React + Presentons Konva-Editor als eigenes Bündel (dist/presenton-engine), nur für diese Art nachgeladen;
// /static/presenton selbst sind die Vorlagen (server/index.js)
fs.rmSync('dist/presenton-engine', { recursive: true, force: true })
{
  const { presentonOptions } = await import('./web/presenton/build-options.mjs')
  await build({ ...presentonOptions, entryPoints: { engine: 'web/presenton/engine.tsx' }, bundle: true, minify: true, splitting: true, format: 'esm', outdir: 'dist/presenton-engine', chunkNames: 'c/[name]-[hash]', target: 'es2020', logLevel: 'error', legalComments: 'linked' })
}
// Formeln und Diagramme in Texten: nur geladen, wenn ein Text sie enthält (web/mdbelebt.js)
fs.rmSync('dist/md', { recursive: true, force: true })
await build({ entryPoints: { extras: 'web/mdextras.js' }, bundle: true, minify: true, splitting: true, format: 'esm', outdir: 'dist/md', chunkNames: 'c/[name]-[hash]', target: 'es2022', logLevel: 'error', legalComments: 'linked' })
fs.copyFileSync('web/app.css', 'dist/app.css')
fs.cpSync('web/fonts', 'dist/fonts', { recursive: true })
fs.copyFileSync('web/cli.mjs', 'dist/cli.mjs')
// Symbole der installierten App (server/pwa.js)
{
  const { initWasm, Resvg } = await import('@resvg/resvg-wasm')
  const { APP_ICONS, appIcon } = await import('./shared/appicon.js')
  await initWasm(fs.readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm'))
  fs.mkdirSync('dist/icons', { recursive: true })
  for (const [datei, n, form] of APP_ICONS) fs.writeFileSync(`dist/icons/${datei}`, new Resvg(appIcon(form), { fitTo: { mode: 'width', value: n } }).render().asPng())
}
fs.cpSync('web/neu', 'dist/neu', { recursive: true })
console.log('gebaut: dist/editor.js, dist/view.js, dist/app.css')
