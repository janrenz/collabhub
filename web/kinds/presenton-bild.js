// Dialog „Bild“: vom Gerät hochladen oder bei MUNDO suchen (server/mundo.js). Auch zum Ersetzen eines Bilds.
// host wie in presenton-einfuegen.js, dazu mundo: { suche(q, seite), vorschau(id) -> Adresse } oder null
import { dialog } from './presenton-einfuegen.js'
import { icon } from '../../shared/icons.js'

export const BILDARTEN = 'image/png,image/jpeg,image/gif,image/webp'

/** Liefert { datei } (vom Gerät), { mundo: id, titel } oder null */
export function waehleBild (host, titel = 'Bild einfügen') {
  return new Promise(resolve => {
    const { dlg, zu } = dialog(host, titel, `<div class="pres-bildquelle"><label class="btn"><input type="file" class="sr-only" accept="${BILDARTEN}" data-datei>${icon('import', 18)}<span>Vom Gerät hochladen</span></label></div>
      ${host.mundo ? `<form class="pres-mundo" role="search"><label class="pres-iconsuche">${icon('search', 18)}<span class="sr-only">Bilder bei MUNDO suchen</span><input type="search" placeholder="Bilder bei MUNDO suchen, z. B. Vulkan" autocomplete="off" maxlength="120"></label><button class="btn primary">Suchen</button></form>
      <p class="muted small" role="status" data-treffer>MUNDO ist die freie Mediathek der Länder. Der Bildnachweis kommt mit auf die Folie.</p>
      <div data-inhalt><div class="pres-bilder"></div><button type="button" class="btn" data-mehr hidden>Mehr Bilder</button></div>` : ''}`)
    let wahl = null
    const nimm = w => { wahl = w; zu() }
    dlg.addEventListener('close', () => { dlg.remove(); resolve(wahl) })
    dlg.querySelector('[data-datei]').addEventListener('change', e => { const datei = e.target.files?.[0]; if (datei) nimm({ datei }) })
    dlg.showModal()
    if (!host.mundo) return
    const form = dlg.querySelector('form'); const feld = form.querySelector('input'); const raster = dlg.querySelector('.pres-bilder')
    const meldung = dlg.querySelector('[data-treffer]'); const mehr = dlg.querySelector('[data-mehr]')
    let q = ''; let seite = 0; let lauf = 0
    const lade = async () => {
      const ich = ++lauf
      mehr.hidden = true
      meldung.textContent = 'Suche läuft …'
      try {
        const r = await host.mundo.suche(q, seite)
        if (ich !== lauf) return // inzwischen neue Suche
        raster.insertAdjacentHTML('beforeend', r.bilder.map(b => `<button type="button" data-id="${host.esc(b.id)}" data-titel="${host.esc(b.titel)}"><span class="pres-bildimg"><img alt="" loading="lazy"></span><span class="pres-bildtitel">${host.esc(b.titel)}</span><span class="muted">${host.esc([b.lizenz, b.urheber].filter(Boolean).join(' · '))}</span></button>`).join(''))
        for (const b of raster.querySelectorAll('button:not([data-da])')) { b.dataset.da = ''; Promise.resolve(host.mundo.vorschau(b.dataset.id)).then(u => { const i = b.querySelector('img'); i.onerror = () => i.remove(); i.src = u }).catch(() => {}) }
        const n = raster.children.length
        meldung.textContent = n ? `${n} ${n === 1 ? 'Bild' : 'Bilder'} von MUNDO. Die Lizenz steht unter jedem Bild; NC heißt: nicht kommerziell.` : 'Nichts gefunden. Versuch es mit einem anderen Wort.'
        mehr.hidden = !r.weiter
      } catch (e) { if (ich === lauf) meldung.textContent = e.message }
    }
    form.addEventListener('submit', e => { e.preventDefault(); q = feld.value.trim(); if (!q) return; seite = 0; raster.replaceChildren(); lade() })
    mehr.onclick = () => { seite++; lade() }
    raster.onclick = e => { const b = e.target.closest('[data-id]'); if (b) nimm({ mundo: b.dataset.id, titel: b.dataset.titel }) }
    feld.focus()
  })
}
