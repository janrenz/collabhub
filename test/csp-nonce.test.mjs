// CSP: Nonce nur für eigene Skripte, form-action begrenzt (#78)
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, session } from './helpers.mjs'
import { NONCE, withNonce, formTarget } from '../server/csp.js'

test('withNonce ersetzt nur die Marke: eingeschleuste Skripte bekommen kein Nonce', () => {
  const html = `<!doctype html><p><script>alert(1)</script><script src="//evil.example/x.js"></script></p><script nonce="${NONCE}">eigen()</script>`
  const out = withNonce(html, 'abc123')
  assert.equal(out, '<!doctype html><p><script>alert(1)</script><script src="//evil.example/x.js"></script></p><script nonce="abc123">eigen()</script>')
  assert.equal(withNonce('{"html":"<script>"}', 'abc123'), '{"html":"<script>"}')
  assert.deepEqual(withNonce({ a: 1 }, 'x'), { a: 1 })
})

test('formTarget: Herkunft der redirect_uri oder ihr Schema', () => {
  assert.equal(formTarget('http://localhost:7777/cb?x=1'), 'http://localhost:7777')
  assert.equal(formTarget('https://claude.ai/api/mcp/auth_callback'), 'https://claude.ai')
  assert.equal(formTarget('cursor://anysphere.cursor-mcp/oauth/callback'), 'cursor:')
  assert.equal(formTarget('kein ziel'), '')
  assert.equal(formTarget(undefined), '')
})

let srv, me
before(async () => { srv = await startServer(); me = await session(srv) })
after(() => srv?.stop())

test('Alle Seiten: Inline-Skripte tragen das Nonce der Anfrage, die Marke verlässt den Server nicht', async () => {
  const pid = (await me.form('/projekte', { title: 'CSP-Projekt' })).headers.get('location').split('/').pop()
  const text = await me.create('text', 'CSP-Text'); const sheet = await me.create('sheet', 'CSP-Tabelle')
  await me.form(`/d/${text}/settings`, { delete: '1' })
  let inline = 0
  for (const p of ['/', '/assets', '/assets?ansicht=liste', '/suche?q=CSP', '/projekte', `/p/${pid}`, `/p/${pid}/mitglieder`, `/p/${pid}/einstellungen`, `/p/${pid}/skills`, '/agenten', '/protokoll', '/personen', '/papierkorb', '/skills', '/los', '/los?schritt=3', '/neu', '/hilfe', '/einrichten', '/sicherheit', `/d/${sheet}`, '/login']) {
    const r = await me.req(p)
    assert.ok(r.status < 400, `${p} ${r.status}`)
    const csp = r.headers.get('content-security-policy')
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1]
    assert.ok(nonce, p)
    assert.match(csp, /form-action 'self'(;|$)/, p)
    const html = await r.text()
    assert.ok(!/\$\{NONCE\}|nonce="marke-/.test(html), `${p}: Marke im HTML`)
    for (const tag of [...html.matchAll(/<script\b[^>]*>/gi)].map(m => m[0])) {
      if (/\ssrc=|type="application\/json"/.test(tag)) continue
      inline++
      assert.ok(tag.includes(`nonce="${nonce}"`), `${p}: ${tag}`)
    }
  }
  assert.ok(inline > 10)
})

test('OAuth-Zustimmung erlaubt als Formularziel zusätzlich nur die redirect_uri des Clients', async () => {
  const redirect = 'http://localhost:7777/cb'
  const client = await (await fetch(srv.base + '/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'CSP-Test', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }) })).json()
  const q = new URLSearchParams({ client_id: client.client_id, response_type: 'code', redirect_uri: redirect, code_challenge: 'x'.repeat(43), code_challenge_method: 'S256', state: 's1' })
  const loc = (await fetch(`${srv.base}/authorize?${q}`, { redirect: 'manual' })).headers.get('location')
  assert.match(loc, /\/oauth\/consent\?req=/)
  const r = await me.req(new URL(loc).pathname + new URL(loc).search)
  assert.equal(r.status, 200)
  assert.match(r.headers.get('content-security-policy'), /form-action 'self' http:\/\/localhost:7777(;|$)/)
  assert.equal((await me.req('/oauth/consent?req=__proto__')).status, 400)
})
