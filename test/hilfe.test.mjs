// Hilfe: jede Art und jedes Buzz-Plugin hat eine Seite, öffentlich lesbar, ohne tote Links und Bilder
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer } from './helpers.mjs'
import { ARTEN } from '../shared/titel.js'

let srv, start
const hole = p => fetch(srv.base + p, { redirect: 'manual' })
before(async () => { srv = await startServer(); start = await (await hole('/hilfe')).text() })
after(() => srv?.stop())
const seiten = () => [...new Set([...start.matchAll(/href="(\/hilfe\/[a-z-]+)"/g)].map(m => m[1]))]

test('Übersicht: Module vor dem Einbinden, Anleitungen je Programm bleiben', () => {
  const pos = ['id="module"', 'id="gemeinsam"', 'id="plugins"', 'id="einbinden"', 'id="claude"', 'id="werkzeuge"'].map(x => start.indexOf(x))
  assert.ok(pos.every(x => x > 0)); assert.deepEqual(pos, [...pos].sort((a, b) => a - b))
  assert.ok(seiten().length >= 19)
})

test('Jede Art führt aus dem „…“-Menü (/hilfe/<art>) zu ihrer Seite', async () => {
  for (const [art, name] of Object.entries(ARTEN)) {
    const r = await fetch(`${srv.base}/hilfe/${art}`)
    assert.ok(seiten().includes(new URL(r.url).pathname), art)
    assert.ok((await r.text()).includes(`<h1>${name}</h1>`), art)
  }
  const weg = await hole('/hilfe/gibtesnicht')
  assert.equal(weg.status, 302); assert.equal(weg.headers.get('location'), '/hilfe')
})

test('Alle Seiten: ohne Anmeldung, Titel, Schritte, Bilder mit Beschreibung, keine toten Verweise', async () => {
  for (const p of seiten()) {
    const r = await hole(p); assert.equal(r.status, 200, p)
    const html = await r.text()
    assert.equal(html.match(/<h1/g).length, 1, p)
    assert.ok(html.includes('So fängst du an'), p)
    assert.ok(!/\*\*|undefined/.test(html.slice(html.indexOf('<main'), html.indexOf('</main>'))), p)
    assert.ok(!/\buds\b/i.test(html), `markenneutral: ${p}`)
    for (const [, src, alt] of html.matchAll(/<img src="([^"]+)" alt="([^"]*)"/g)) { assert.ok(alt.length > 20, `${p}: alt`); assert.equal((await hole(src)).status, 200, src) }
    for (const [, src] of html.matchAll(/srcset="([^"]+)"/g)) assert.equal((await hole(src)).status, 200, src)
    for (const [, h] of html.matchAll(/href="(\/hilfe[^"]*)"/g)) {
      const [pfad, anker] = h.split('#')
      assert.equal((await hole(pfad)).status, 200, h)
      if (anker) assert.ok(start.includes(`id="${anker}"`), h)
    }
  }
})
