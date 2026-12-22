// Dialog „Eigene Vorlagen“: PowerPoint-Datei hochladen, Farben, Schriften, Logo und Hintergrund prüfen, speichern, verwalten.
// host wie in presenton-einfuegen.js, dazu
//   vorlagen: { liste() → { vorlagen, papierkorb }, lesen(datei) → Design, anlegen({ name, design }), aendern(id, was, name) }
//   vorschau(img, layoutId, design): eine Folie im neuen Design zeichnen
//   aktiv() → id der Vorlage dieser Präsentation
import { dialog } from './presenton-einfuegen.js'
import { icon } from '../../shared/icons.js'
import { FARBEN, SCHRIFTEN, normalisiere } from '../../shared/presenton/eigen.js'

const ZEIGE = [['titel', 'Titelfolie'], ['punkte_mit_zahl', 'Inhalt'], ['vier_felder_dunkel', 'Farbige Folie'], ['nabe', 'Schaubild']]
const MAX_MB = 40

/** Liefert { id } (diese Vorlage verwenden) oder null; geaendert(): Liste hat sich geändert */
export function oeffneVorlagen (host, geaendert) {
  return new Promise(resolve => {
    const { esc } = host
    const { dlg, zu } = dialog(host, 'Eigene Vorlagen', '<div data-ort></div>')
    dlg.classList.add('pres-vorlagen')
    const ort = dlg.querySelector('[data-ort]')
    let wahl = null
    dlg.addEventListener('close', () => { dlg.remove(); resolve(wahl) })
    const nimm = id => { wahl = { id }; zu() }

    // ---------- Übersicht ----------
    async function uebersicht (meldung = '') {
      ort.innerHTML = `<div class="pres-vl-kopf"><label class="btn primary"><input type="file" class="sr-only" accept=".pptx,.potx" data-datei>${icon('import', 18)}<span>PowerPoint-Datei wählen</span></label>
          <p class="muted small">CollabHub übernimmt Farben, Schriften, Logo und Hintergrund aus dem Folienmaster. Die Folienlayouts kommen von CollabHub.</p></div>
        <p class="small" role="status" data-status>${esc(meldung)}</p><div data-liste></div>
        <p class="muted small">Nur du siehst deine Vorlagen in der Auswahl. Wer eine Präsentation damit öffnet, sieht sie im richtigen Design.</p>`
      const status = ort.querySelector('[data-status]')
      const feld = ort.querySelector('[data-datei]')
      feld.addEventListener('change', async () => {
        const datei = feld.files?.[0]; if (!datei) return
        feld.value = ''
        if (!/\.(pptx|potx)$/i.test(datei.name)) { status.textContent = 'Bitte eine Datei mit der Endung .pptx oder .potx wählen. Ältere .ppt-Dateien in PowerPoint neu speichern.'; return }
        if (datei.size > MAX_MB * 1048576) { status.textContent = `Die Datei ist größer als ${MAX_MB} MB. Für die Vorlage reicht eine Kopie ohne Folien.`; return }
        status.textContent = `„${datei.name}“ wird gelesen …`; feld.disabled = true
        try { const g = await host.vorlagen.lesen(datei); if (dlg.isConnected) pruefen(g) } catch (e) { status.textContent = e.message; feld.disabled = false }
      })
      const el = ort.querySelector('[data-liste]')
      let r
      try { r = await host.vorlagen.liste() } catch (e) { status.textContent = e.message; return }
      if (!el.isConnected) return
      const zeile = (v, weg) => `<li data-id="${esc(v.id)}"><span class="pres-vl-name">${esc(v.name)}${!weg && host.aktiv() === v.id ? ' <span class="muted small">in dieser Präsentation</span>' : ''}</span>${weg
        ? '<button type="button" class="btn small" data-was="zurueck">Wiederherstellen</button>'
        : `${host.aktiv() === v.id ? '' : '<button type="button" class="btn small" data-was="nimm">Verwenden</button>'}<button type="button" class="btn small ghost" data-was="name">Umbenennen</button><button type="button" class="ibtn" data-was="weg" title="In den Papierkorb" aria-label="${esc(v.name)} in den Papierkorb legen">${icon('trash', 18)}</button>`}</li>`
      el.innerHTML = (r.vorlagen.length ? `<ul class="pres-vl">${r.vorlagen.map(v => zeile(v)).join('')}</ul>` : '<p class="muted">Du hast noch keine eigene Vorlage.</p>') +
        (r.papierkorb.length ? `<details class="pres-vl-weg"><summary>Papierkorb (${r.papierkorb.length})</summary><ul class="pres-vl">${r.papierkorb.map(v => zeile(v, true)).join('')}</ul></details>` : '')
      el.onclick = async e => {
        const b = e.target.closest('[data-was]'); if (!b) return
        const li = b.closest('li'); const v = [...r.vorlagen, ...r.papierkorb].find(x => x.id === li.dataset.id); const was = b.dataset.was
        if (was === 'nimm') return nimm(v.id)
        if (was === 'name') {
          li.innerHTML = `<form><input type="text" maxlength="60" required aria-label="Name der Vorlage" value="${esc(v.name)}"><button class="btn small primary">Speichern</button></form>`
          li.querySelector('input').select()
          li.querySelector('form').onsubmit = async ev => { ev.preventDefault(); await tu(v, 'name', li.querySelector('input').value) }
          return
        }
        b.disabled = true
        await tu(v, was)
      }
      async function tu (v, was, name) {
        try {
          await host.vorlagen.aendern(v.id, was, name)
          geaendert()
          await uebersicht(was === 'weg' ? `„${v.name}“ liegt im Papierkorb. Präsentationen damit bleiben unverändert.` : was === 'zurueck' ? `„${v.name}“ ist wieder da.` : 'Name gespeichert.')
          ort.querySelector('[data-datei]').focus()
        } catch (e) { status.textContent = e.message }
      }
    }

    // ---------- Prüfen und anpassen ----------
    function pruefen (g) {
      let d = normalisiere(g.design)
      const logos = g.gefunden.logos || []
      const schrift = (k, titel) => `<label>${titel}<select data-schrift="${k}">${Object.keys(SCHRIFTEN).map(s => `<option${s === d.schrift[k] ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`
      ort.innerHTML = `<form class="pres-vl-form"><div class="pres-vl-bilder" role="group" aria-label="Vorschau">${ZEIGE.map(([id, n]) => `<figure><span class="pres-layimg"><img alt="Vorschau: ${n}" data-l="${id}" hidden></span><figcaption class="small muted">${n}</figcaption></figure>`).join('')}</div>
        <div class="pres-vl-felder">
          <label>Name<input type="text" name="name" maxlength="60" required value="${esc(g.name)}"></label>
          <fieldset><legend>Farben</legend><div class="pres-vl-farben">${FARBEN.map(([k, n]) => `<label><input type="color" data-farbe="${k}" value="${d.farben[k].toLowerCase()}" list="pres-vl-gefunden"><span>${n}</span></label>`).join('')}</div>
            <datalist id="pres-vl-gefunden">${g.gefunden.farben.map(f => `<option value="${esc(f.toLowerCase())}"></option>`).join('')}</datalist></fieldset>
          <fieldset class="pres-vl-schrift"><legend>Schriften</legend>${schrift('titel', 'Überschriften')}${schrift('text', 'Text')}</fieldset>
          ${logos.length ? `<fieldset><legend>Logo</legend><div class="pres-vl-logos">${logos.map((l, i) => `<label title="Logo ${i + 1}"><input type="radio" name="logo" value="${i}" class="sr-only"${i ? '' : ' checked'} aria-label="Logo ${i + 1}"><img alt="" src="${esc(l.url)}"></label>`).join('')}<label><input type="radio" name="logo" value="" class="sr-only"><span>Keins</span></label></div></fieldset>` : ''}
          ${d.titelbild ? '<label class="pres-vl-an"><input type="checkbox" name="titelbild" checked> Bild auf der Titelfolie</label>' : ''}
          ${d.hintergrundbild ? '<label class="pres-vl-an"><input type="checkbox" name="hintergrundbild" checked> Hintergrundbild auf den Folien</label>' : ''}
          ${g.hinweise.length ? `<ul class="muted small">${g.hinweise.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
        </div>
        <div class="row pres-vl-fuss"><p class="small" role="status" data-status></p><span class="spacer"></span><button type="button" class="btn" data-zurueck>Zurück</button><button class="btn primary">Speichern und verwenden</button></div></form>`
      const form = ort.querySelector('form')
      const zeichne = () => { for (const img of ort.querySelectorAll('[data-l]')) host.vorschau(img, img.dataset.l, d) }
      let warte = 0
      form.addEventListener('input', e => {
        if (e.target.name === 'name') return
        const farben = { ...d.farben }
        for (const i of form.querySelectorAll('[data-farbe]')) farben[i.dataset.farbe] = i.value
        const l = logos.length ? form.elements.logo.value : ''
        const an = k => (form.elements[k]?.checked ? g.design[k] : null)
        d = normalisiere({ farben, schrift: Object.fromEntries([...form.querySelectorAll('[data-schrift]')].map(s => [s.dataset.schrift, s.value])), logo: l === '' ? null : logos[Number(l)], titelbild: an('titelbild'), hintergrundbild: an('hintergrundbild') })
        clearTimeout(warte); warte = setTimeout(zeichne, 250)
      })
      form.querySelector('[data-zurueck]').onclick = () => uebersicht()
      form.onsubmit = async e => {
        e.preventDefault()
        const b = form.querySelector('.primary'); b.disabled = true
        try { const v = await host.vorlagen.anlegen({ name: form.elements.name.value, design: d }); geaendert(); nimm(v.id) } catch (err) { form.querySelector('[data-status]').textContent = err.message; b.disabled = false }
      }
      zeichne()
      form.elements.name.focus()
    }

    dlg.showModal()
    uebersicht()
  })
}
