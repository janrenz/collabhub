// Bündel für das neue Whiteboard (dist/tafel): vendor/whiteboard mit unserem Adapter
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const req = createRequire(import.meta.url)
const pfad = f => new URL(f, import.meta.url).pathname
// „datei?url“ (Vite) als Datei ausliefern und ihre Adresse zurückgeben
const alsUrl = { name: 'url', setup (b) {
  b.onResolve({ filter: /\?url$/ }, a => ({ path: req.resolve(a.path.slice(0, -4)), namespace: 'url' }))
  b.onLoad({ filter: /.*/, namespace: 'url' }, a => {
    const name = path.basename(a.path); fs.mkdirSync('dist/tafel/a', { recursive: true }); fs.copyFileSync(a.path, `dist/tafel/a/${name}`)
    return { contents: `export default new URL(${JSON.stringify('/static/tafel/a/' + name)}, location.origin).href`, loader: 'js' }
  })
} }
// Verbindung zu Puter durch unseren Adapter ersetzen (Dateien selbst bleiben wie im Original)
const adapter = { name: 'adapter', setup (b) {
  b.onResolve({ filter: /collaboration\/api\.js$|^\.\/api\.js$/ }, a => a.importer.includes('/vendor/whiteboard/src/') ? { path: pfad('./netz.js') } : null)
} }
const einstellungen = { entryPoints: { engine: pfad('./engine.js') }, bundle: true, minify: true, format: 'esm', outdir: 'dist/tafel', define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/static/tafel/"' }, target: 'es2022', logLevel: 'error' }
/** Dieselbe Oberfläche am Stück, ohne eigene Adressen und ohne Schriften, für Programme, die sie selbst mitbringen (Buzz-Plugin).
 *  Schriften und PDF-Leser kommen über die Brücke (hub.schriften, hub.pdf).
 *  @returns {Promise<{js: string, css: string, html: string, pdf: string, lizenzen: string}>} */
export async function tafelBuendel () {
  let pdf = ''
  const amStueck = { name: 'am-stueck', setup (b) {
    b.onResolve({ filter: /\?url$/ }, a => { pdf = req.resolve(a.path.slice(0, -4)); return { path: 'pdf', namespace: 'hub-pdf' } })
    b.onLoad({ filter: /.*/, namespace: 'hub-pdf' }, () => ({ contents: 'export default window.frameElement.hub.pdf', loader: 'js' }))
    b.onResolve({ filter: /\/svg-fonts\.js$/ }, () => ({ path: 'schriften', namespace: 'hub-schriften' }))
    b.onLoad({ filter: /.*/, namespace: 'hub-schriften' }, () => ({ contents: 'export const fontFiles = async f => new Map(await window.frameElement.hub.schriften?.([...f]) || [])', loader: 'js' }))
  } }
  const r = await build({ ...einstellungen, absWorkingDir: pfad('../../').replace(/\/$/, ''), plugins: [amStueck, adapter], write: false, loader: { '.woff2': 'empty', '.woff': 'empty' }, legalComments: 'external' })
  const teil = e => r.outputFiles.find(f => f.path.endsWith(e))?.text || ''
  const css = teil('engine.css').replace(/@font-face\s*\{[^}]*\}/g, '').replace(/\/\*# source.*?\*\//g, '')
  return { js: teil('engine.js'), css: `${css}\n${fs.readFileSync(pfad('./hub.css'), 'utf8')}`, html: /<body>(.*?)<script/s.exec(fs.readFileSync(pfad('./index.html'), 'utf8'))[1].trim(), pdf: fs.readFileSync(pdf, 'utf8'), lizenzen: teil('.LEGAL.txt') }
}
export async function baueTafel () {
  fs.rmSync('dist/tafel', { recursive: true, force: true })
  await build({ ...einstellungen, plugins: [alsUrl, adapter], splitting: true, chunkNames: 'c/[name]-[hash]', assetNames: 'a/[name]-[hash]', loader: { '.woff2': 'file', '.woff': 'file' }, legalComments: 'linked' })
  for (const f of ['index.html', 'hub.css']) fs.copyFileSync(pfad(`./${f}`), `dist/tafel/${f}`)
  // Dieselben Schriften für die Leseansicht (CSS) und als TTF zum Zeichnen auf dem Server (plugins/tafel/bild.js)
  const { decompress } = await import('wawoff2')
  fs.rmSync('dist/tafel-ttf', { recursive: true, force: true }); fs.mkdirSync('dist/tafel-ttf', { recursive: true })
  const NAMEN = { 'dm-sans': 'DM Sans', 'noto-sans': 'Noto Sans', 'eb-garamond': 'EB Garamond', 'roboto-mono': 'Roboto Mono', caveat: 'Caveat' }
  const regeln = []
  for (const f of fs.readdirSync('dist/tafel/a').sort()) {
    const m = /^(.+)-latin-(400|600)-(normal|italic)-[A-Z0-9]+\.woff2$/.exec(f)
    if (!m || !NAMEN[m[1]]) continue
    fs.writeFileSync(`dist/tafel-ttf/${m[1]}-${m[2]}-${m[3]}.ttf`, Buffer.from(await decompress(fs.readFileSync(`dist/tafel/a/${f}`))))
    regeln.push(`@font-face{font-family:"${NAMEN[m[1]]}";font-weight:${m[2]};font-style:${m[3]};font-display:swap;src:url(a/${f}) format("woff2")}`)
  }
  fs.writeFileSync('dist/tafel/schriften.css', regeln.join('\n'))
  fs.copyFileSync('vendor/whiteboard/LICENSE', 'dist/tafel/LICENSE')
}
