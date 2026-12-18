// Abgeschottete Umgebung für Apps (Browser und Server).
// Kein Datenabfluss: kein fetch/WebSocket, Bilder/Medien nur eingebettet, von den Bibliotheks-CDNs oder
// hochgeladen (/media dieses Servers). Externe Bilder wären sonst ein Kanal nach außen (new Image().src=…?daten).
export const CDNS = 'https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com'
export const cspFor = media => "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' " + CDNS + '; ' +
  "style-src 'unsafe-inline' " + CDNS + ' https://fonts.googleapis.com; ' +
  `img-src data: blob: ${CDNS} ${media}; font-src data: ${CDNS} https://fonts.gstatic.com; media-src data: blob: ${media}; ` +
  "connect-src 'none'; worker-src blob:; frame-src 'none'; form-action 'none'; base-uri 'none'"
// Rechte des iframes (Attribut sandbox und CSP-Direktive sandbox); ohne allow-same-origin: eigener, leerer Ursprung
export const SANDBOX_FLAGS = 'allow-scripts allow-forms allow-modals allow-downloads'

// Startseite der Sandbox (GET /sandbox): nimmt genau einmal den App-Code vom einbettenden Fenster entgegen
// und schreibt ihn ins Dokument. Die strengen Regeln kommen als HTTP-Kopfzeilen und gelten danach weiter.
export const LOADER_HTML = '<!doctype html><meta charset="utf-8"><title>App</title><script>' +
  "addEventListener('message',function f(e){var d=e.data;if(e.source!==parent||!d||d.wk!==1||typeof d.code!=='string')return;" +
  'removeEventListener("message",f);document.open();document.write(d.code);document.close()})' +
  '</script>'
