// Favoriten umschalten, ohne die Seite neu zu laden (Markup: shared/stern.js). Teil des Bündels suche.js, das im Rahmen
// und in den Editoren läuft. Der Server schickt die Listen der Seitenleiste gleich mit.
import { HINWEIS } from '../shared/stern.js'

const formen = fav => [...document.querySelectorAll('form[data-fav]')].filter(f => f.dataset.fav === fav)
const zeige = (fav, an) => {
  for (const f of formen(fav)) {
    f.elements.an.value = an ? '0' : '1'
    const b = f.querySelector('.stern'); const t = f.querySelector('[data-fav-text]')
    if (t) t.textContent = HINWEIS(an)
    if (!b) continue
    b.classList.toggle('on', an); b.classList.add('eben') // „eben“: bleibt ohne Mauszeiger sichtbar, falls es ein Fehlklick war
    b.setAttribute('aria-pressed', String(an)); b.title = HINWEIS(an)
  }
}
// Start und Projekte ordnen nach Favoriten: Inhalt nachladen, Aufgeklapptes und Fokus behalten
async function ordne (fav) {
  const haupt = document.querySelector('main[data-favseite]')
  if (!haupt) return
  const r = await fetch(location.href)
  if (!r.ok) return
  const neu = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('main[data-favseite]')
  if (!neu) return
  const offen = !!haupt.querySelector('.fav-alle[open]'); const fokus = haupt.contains(document.activeElement)
  haupt.innerHTML = neu.innerHTML
  const d = haupt.querySelector('.fav-alle'); if (d) d.open = offen
  if (!fokus) return
  const [t, id] = fav.split(':')
  const ziele = [...formen(fav).map(f => f.querySelector('.stern')), ...haupt.querySelectorAll(`a[href="/${t}/${CSS.escape(id)}"]`)]
  ziele.find(e => e?.checkVisibility?.() ?? e?.offsetParent)?.focus()
}
const laufend = new Set()
document.addEventListener('submit', async e => {
  const f = e.target
  if (!f.matches?.('form[data-fav]')) return
  e.preventDefault()
  const fav = f.dataset.fav
  if (laufend.has(fav)) return
  laufend.add(fav)
  const an = f.elements.an.value === '1'
  const menu = f.closest('details.amenu')
  if (menu) { menu.open = false; menu.querySelector('summary').focus() }
  zeige(fav, an)
  const leiste = document.querySelector('.sbar-proj')
  try {
    const r = await fetch(f.action, { method: 'POST', headers: { accept: 'application/json' }, body: new URLSearchParams({ an: an ? '1' : '0', cur: leiste?.dataset.cur || '' }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || 'Das ließ sich nicht speichern. Bitte versuche es noch einmal.')
    if (leiste) {
      const offen = !!leiste.querySelector('.fav-alle[open]')
      leiste.innerHTML = j.leiste
      const d = leiste.querySelector('.fav-alle'); if (d && offen) d.open = true
    }
    await ordne(fav).catch(() => {})
  } catch (x) {
    zeige(fav, !an)
    alert(x instanceof TypeError ? 'Keine Verbindung. Der Favorit ist nicht gespeichert.' : x.message)
  } finally { laufend.delete(fav) }
})
