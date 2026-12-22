// CSP-Nonce nur für eigene Skripte (#78). Vorlagen schreiben <script nonce="${NONCE}">; die Marke ist je Prozess
// zufällig und verlässt den Server nie: Beim Ausliefern wird sie durch das Nonce der Anfrage ersetzt. Ein <script>,
// das auf anderem Weg in eine Seite gerät (z. B. unescapter Nutzerinhalt), bekommt kein Nonce und läuft nicht.
import crypto from 'node:crypto'

export const NONCE = `marke-${crypto.randomBytes(18).toString('hex')}`
export const withNonce = (body, nonce) => (typeof body === 'string' && /^\s*<!doctype html/i.test(body) ? body.replaceAll(`nonce="${NONCE}"`, `nonce="${nonce}"`) : body)

// Ziel für form-action auf der OAuth-Zustimmung: Nach dem Absenden leitet der Server zum Client weiter, und
// Chromium prüft form-action auch für dieses Ziel. Erlaubt wird genau die Herkunft (oder das Schema) der redirect_uri.
export function formTarget (redirectUri) {
  try {
    const u = new URL(String(redirectUri))
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.origin
    return /^[a-z][a-z0-9+.-]*:$/.test(u.protocol) ? u.protocol : ''
  } catch { return '' }
}
