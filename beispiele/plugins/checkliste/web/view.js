// Oberfläche der Checkliste. mount(ctx) baut den Editor, lesen(root, data) die Leseansicht.
const STIL = `.cl { max-width: 640px; margin: 24px auto; padding: 0 16px; } .cl ul { list-style: none; margin: 0 0 16px; padding: 0; }
.cl li { display: flex; align-items: center; gap: 10px; min-height: 44px; } .cl li label { display: flex; flex-direction: row; flex: 1; gap: 10px; align-items: center; min-width: 0; overflow-wrap: anywhere; }
.cl input[type=checkbox] { width: 20px; height: 20px; flex: none; } .cl .fertig { text-decoration: line-through; } .cl form { display: flex; gap: 8px; } .cl form input { flex: 1; min-width: 0; }`
const stil = el => { const s = document.createElement('style'); s.textContent = STIL; el.append(s) }
const sortiert = liste => [...liste].sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1))

function zeile (p, { umschalten, entfernen }) {
  const li = document.createElement('li'); const label = document.createElement('label')
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: p.fertig, disabled: !umschalten })
  const text = Object.assign(document.createElement('span'), { textContent: p.text, className: p.fertig ? 'fertig' : '' })
  box.dataset.id = p.id
  if (umschalten) box.onchange = () => umschalten(p.id)
  label.append(box, text); li.append(label)
  if (entfernen) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn ghost small', textContent: 'Entfernen' })
    b.setAttribute('aria-label', `„${p.text}“ entfernen`)
    b.onclick = () => entfernen(p.id)
    li.append(b)
  }
  return li
}

export function mount (ctx) {
  const map = ctx.conn.ydoc.getMap('checkliste') // live mit allen anderen, ganz ohne eigenes Netzwerk
  const el = document.createElement('div'); el.className = 'cl'; stil(el)
  const ul = document.createElement('ul')
  const form = document.createElement('form')
  const feld = Object.assign(document.createElement('input'), { placeholder: 'Neuer Punkt', maxLength: 500 })
  feld.setAttribute('aria-label', 'Neuer Punkt')
  form.append(feld, Object.assign(document.createElement('button'), { className: 'btn primary', textContent: 'Hinzufügen' }))
  el.append(ul, form); ctx.work.replaceChildren(el)

  const liste = () => sortiert(Object.entries(map.toJSON()).map(([id, p]) => ({ id, ...p })))
  const zeichne = () => {
    const fokus = document.activeElement?.dataset?.id
    ul.replaceChildren(...liste().map(p => zeile(p, { umschalten: id => map.set(id, { ...map.get(id), fertig: !map.get(id).fertig }), entfernen: id => map.delete(id) })))
    if (fokus) ul.querySelector(`[data-id="${CSS.escape(fokus)}"]`)?.focus()
  }
  form.onsubmit = e => {
    e.preventDefault()
    const text = feld.value.trim(); if (!text) return
    map.set(Math.random().toString(36).slice(2, 10), { text, fertig: false, pos: Math.max(-1, ...liste().map(p => p.pos)) + 1 })
    feld.value = ''
  }
  map.observe(zeichne); zeichne()
}

export function lesen (root, { punkte = [] }) {
  const el = document.createElement('div'); el.className = 'cl'; stil(el)
  const ul = document.createElement('ul'); ul.append(...sortiert(punkte).map(p => zeile(p, {})))
  el.append(ul); root.replaceChildren(el)
}
