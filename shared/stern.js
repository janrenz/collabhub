// Stern für Favoriten (design/favoriten-v6): derselbe Umschalter in den Listen, auf Karten und im Editor-Kopf.
// Ein echtes Formular, geht also auch ohne JavaScript; web/stern.js schaltet ohne Neuladen um.
// f: { t: 'd' (Asset) oder 'p' (Projekt), id, title, an }
import { icon } from './icons.js'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const HINWEIS = an => an ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'
const kopf = (f, cls) => `<form method="post" action="/${f.t === 'p' ? 'p' : 'd'}/${esc(f.id)}/favorit" class="${cls}" data-fav="${f.t === 'p' ? 'p' : 'd'}:${esc(f.id)}"><input type="hidden" name="an" value="${f.an ? 0 : 1}">`
export const stern = f => `${kopf(f, 'stern-f')}<button class="ibtn rund stern${f.an ? ' on' : ''}" aria-pressed="${f.an ? 'true' : 'false'}" aria-label="Favorit: ${esc(f.title)}" title="${HINWEIS(f.an)}">${icon('star')}</button></form>`
export const sternZeile = f => `${kopf(f, 'stern-z')}<button>${icon('star', 18)}<span data-fav-text>${HINWEIS(f.an)}</span></button></form>`
