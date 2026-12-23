// App-Zeichen (Tab-Symbol und Symbole der installierten App). form: 'rund' (mit Ecken) oder 'voll' (randlos; das
// Betriebssystem schneidet selbst zu, deshalb sitzt das Zeichen kleiner in der sicheren Mitte)
export const appIcon = (form = 'rund') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32"${form === 'voll' ? '' : ' rx="8"'} fill="#7ddcbc"/><path${form === 'voll' ? ' transform="translate(3.2 3.2) scale(.8)"' : ''} d="M9 11h14M9 16h14M9 21h9" stroke="#191919" stroke-width="2.5" stroke-linecap="round"/></svg>`
// Datei in dist/icons, Kantenlänge, Form (build.mjs zeichnet sie)
export const APP_ICONS = [['app-192.png', 192, 'rund'], ['app-512.png', 512, 'rund'], ['app-voll-512.png', 512, 'voll'], ['apple-180.png', 180, 'voll']]
