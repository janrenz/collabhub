// Dialoge der Präsentation: Element einfügen (Tabelle, Diagramm, Infografik, Formel, Icon) und Icon tauschen.
// host: { eng, work, esc, zeigen(img, folie), folie(element) -> Vorschaufolie, farben() } aus web/kinds/presenton.js
import { GRUPPEN } from '../../shared/presenton/einfuegen.js'
import { sucheIcons, iconPfad, iconAus } from '../../shared/presenton/iconsuche.js'
import { icon } from '../../shared/icons.js'

const REITER = [...GRUPPEN.map(g => [g.id, g.name]), ['icon', 'Icon']]
const SYMBOL = { tabelle: 'sheet', diagramm: 'chart', infografik: 'diagramm', formel: 'formel', icon: 'sparkle' }

let icons = null // Name -> Stichwörter
async function iconListe (eng) { return (icons ||= (await eng.getJson(`${eng.bridge.assetBase}/_shared/icons/index.json`)).icons || {}) }
const iconName = n => n.replace(/-/g, ' ')

export function dialog (host, titel, inhalt) {
  const dlg = document.createElement('dialog')
  dlg.className = 'outline-dlg pres-dlg pres-einf'
  dlg.setAttribute('aria-label', titel)
  dlg.innerHTML = `<div class="pres-einf-kopf"><h2>${titel}</h2><button type="button" class="ibtn" data-zu title="Schließen" aria-label="Schließen">${icon('x')}</button></div>${inhalt}`
  host.work.append(dlg)
  const zu = () => { if (dlg.isConnected) { dlg.close(); dlg.remove() } }
  dlg.querySelector('[data-zu]').onclick = zu
  dlg.addEventListener('click', e => { if (e.target === dlg) zu() })
  // Tasten gehören dem Dialog: Entf, ⌘Z oder Pfeile dürfen dahinter keine Folie ändern
  dlg.addEventListener('keydown', e => e.stopPropagation())
  return { dlg, zu }
}

// Suchfeld und Raster der Icons in el; nimm(name) bei Klick
async function iconAuswahl (host, el, nimm, gewaehlt = '') {
  el.innerHTML = `<label class="pres-iconsuche">${icon('search', 18)}<span class="sr-only">Icon suchen</span><input type="search" placeholder="Icon suchen, z. B. Schule, Idee, Rakete" autocomplete="off"></label>
    <p class="muted small" role="status" data-treffer></p><div class="pres-icons" role="group" aria-label="Icons"></div>`
  const feld = el.querySelector('input'); const raster = el.querySelector('.pres-icons'); const meldung = el.querySelector('[data-treffer]')
  let alle
  try { alle = await iconListe(host.eng) } catch { meldung.textContent = 'Die Icons ließen sich nicht laden.'; return }
  const zeig = () => {
    const q = feld.value.trim()
    const namen = sucheIcons(alle, q)
    meldung.textContent = !q ? 'Beliebte Icons' : namen.length ? `${namen.length === 120 ? 'Die ersten 120' : namen.length} Treffer` : 'Nichts gefunden. Versuch es mit einem anderen Wort.'
    raster.innerHTML = namen.map(n => `<button type="button" data-icon="${n}" title="${iconName(n)}" aria-label="${iconName(n)}"${n === gewaehlt ? ' aria-pressed="true"' : ''}><img alt="" width="32" height="32"></button>`).join('')
    for (const b of raster.children) {
      const url = `${host.eng.bridge.assetBase}/_shared/icons/bold/${b.dataset.icon}-bold.svg`
      // Im Buzz-Plugin sind fremde Bildadressen gesperrt, dort über die Bytes
      if (host.eng.bridge.fetchBytes) host.eng.assetBlobUrl(url).then(u => { b.firstChild.src = u }).catch(() => {})
      else b.firstChild.src = url
    }
  }
  let warte = 0
  feld.addEventListener('input', () => { clearTimeout(warte); warte = setTimeout(zeig, 120) })
  raster.onclick = e => { const b = e.target.closest('[data-icon]'); if (b) nimm(b.dataset.icon) }
  zeig()
  return feld
}

/** Icon wählen; liefert den Pfad (/static/icons/…) oder null */
export function waehleIcon (host, aktuell = '') {
  return new Promise(resolve => {
    const { dlg, zu } = dialog(host, 'Icon wählen', '<div data-inhalt></div>')
    let wahl = null
    dlg.addEventListener('close', () => { dlg.remove(); resolve(wahl) })
    dlg.showModal()
    iconAuswahl(host, dlg.querySelector('[data-inhalt]'), n => { wahl = iconPfad(n); zu() }, iconAus(aktuell)).then(f => f?.focus())
  })
}

let zuletzt = 'tabelle'
/** Dialog „Einfügen“; nimm(element) bekommt das fertige Element */
export async function oeffneEinfuegen (host, nimm) {
  const { dlg, zu } = dialog(host, 'Einfügen', `<div class="pres-reiter" role="tablist" aria-label="Was einfügen?">${REITER.map(([id, name]) => `<button type="button" role="tab" id="einf-${id}" data-g="${id}" aria-controls="einf-inhalt">${icon(SYMBOL[id], 18)}<span>${name}</span></button>`).join('')}</div>
    <div id="einf-inhalt" role="tabpanel" tabindex="-1"></div>`)
  const inhalt = dlg.querySelector('#einf-inhalt')
  const reiter = [...dlg.querySelectorAll('[role=tab]')]
  dlg.addEventListener('close', () => dlg.remove())
  dlg.showModal()
  const bereit = Promise.all([host.farben(), host.eng.loadInsert()])
  const fertig = el => { zu(); nimm(el) }
  const zeig = async g => {
    zuletzt = g
    for (const r of reiter) { const an = r.dataset.g === g; r.setAttribute('aria-selected', String(an)); r.tabIndex = an ? 0 : -1 }
    inhalt.setAttribute('aria-labelledby', `einf-${g}`)
    const [farben, { baueElement }] = await bereit
    if (zuletzt !== g) return // inzwischen anderer Reiter
    if (g === 'icon') {
      await iconAuswahl(host, inhalt, n => fertig({ type: 'image', name: 'icon', decorative: true, position: { x: 0, y: 0 }, size: { width: 120, height: 120 }, rotation: 0, data: iconPfad(n), fit: 'contain', is_icon: true, icon_type: 'bold', color: farben.primary }))
      return
    }
    const arten = GRUPPEN.find(x => x.id === g).arten
    inhalt.innerHTML = `<div class="pres-gal">${arten.map(a => `<button type="button" class="pres-lay" data-a="${a.id}"><span class="pres-layimg"><img alt="" hidden></span><span>${host.esc(a.name)}</span></button>`).join('')}</div>`
    for (const b of inhalt.querySelectorAll('.pres-lay')) {
      b.onclick = () => fertig(baueElement(g, b.dataset.a, farben))
      try { host.zeigen(b.querySelector('img'), host.folie(baueElement(g, b.dataset.a, farben), `einf-${g}-${b.dataset.a}`)) } catch (e) { console.warn('Vorschau', b.dataset.a, e) }
    }
  }
  reiter.forEach((r, n) => {
    r.onclick = () => zeig(r.dataset.g)
    r.onkeydown = e => {
      const ziel = { ArrowRight: n + 1, ArrowLeft: n - 1, Home: 0, End: reiter.length - 1 }[e.key]
      if (ziel === undefined) return
      e.preventDefault()
      const z = reiter[(ziel + reiter.length) % reiter.length]; zeig(z.dataset.g); z.focus()
    }
  })
  reiter.find(r => r.dataset.g === zuletzt).focus()
  try { await zeig(zuletzt) } catch (e) { zu(); throw e }
}
