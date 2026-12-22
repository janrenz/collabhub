// Bildabruf für den Export: Verbindung geht genau zu der geprüften Adresse, der Name wird nicht ein zweites Mal aufgelöst (#77)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { publicAddress, pinnedGet, publicGet } from '../server/guard.js'

test('publicAddress: nur öffentliche Adressen', async () => {
  for (const h of ['127.0.0.1', 'localhost', '[::1]', '10.0.0.1', '169.254.169.254', '::ffff:10.0.0.1']) assert.equal(await publicAddress(h), null, h)
  assert.deepEqual(await publicAddress('1.1.1.1'), { address: '1.1.1.1', family: 4 })
})

test('publicGet: kein http, keine Zugangsdaten, keine internen Hosts', async () => {
  for (const u of ['http://example.org/a.png', 'https://user:pw@example.org/a.png', 'https://127.0.0.1/a.png', 'https://localhost/a.png', 'https://[::1]/a.png', 'keine adresse']) assert.equal(await publicGet(u), null, u)
})

test('pinnedGet verbindet zur übergebenen Adresse, ohne den Namen aufzulösen; keine Weiterleitungen, Größe begrenzt', async () => {
  const seen = []
  const srv = http.createServer((req, res) => {
    seen.push(req.headers.host)
    if (req.url === '/weiter') return res.writeHead(302, { location: 'http://127.0.0.1:1/intern' }).end()
    if (req.url === '/gross') return res.writeHead(200, { 'content-type': 'image/png' }).end(Buffer.alloc(5000))
    res.writeHead(200, { 'content-type': 'image/png; charset=binary' }).end('bild')
  })
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve))
  const port = srv.address().port
  const addr = { address: '127.0.0.1', family: 4 }
  try {
    // Den Namen gibt es nicht: käme es zu einer zweiten Namensauflösung, schlüge der Abruf fehl
    const r = await pinnedGet(`http://rebinding.invalid:${port}/a.png`, addr)
    assert.equal(r.status, 200); assert.equal(r.type, 'image/png'); assert.equal(r.body.toString(), 'bild')
    assert.equal(seen[0], `rebinding.invalid:${port}`)
    assert.equal((await pinnedGet(`http://rebinding.invalid:${port}/weiter`, addr)).status, 302, 'Weiterleitung wird nicht verfolgt')
    assert.equal(await pinnedGet(`http://rebinding.invalid:${port}/gross`, addr, { maxBytes: 1000 }), null)
  } finally { srv.close() }
})
