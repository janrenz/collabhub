// Stift (z. B. Apple Pencil) auf dem Whiteboard. Excalidraw erkennt den Stift, wertet den Druck aus und schaltet
// seinen Stiftmodus ein (Finger zeichnen dann nicht mehr). Hier kommt dazu:
// 1. Der erste Stiftkontakt zeichnet sofort, auch wenn noch das Auswahlwerkzeug aktiv ist.
// 2. Im Stiftmodus verschiebt ein Finger die Fläche. Zwei Finger behandelt weiter Excalidraw.
const SCHWELLE = 10 // px, bis ein Finger als Schieben gilt
const RUHE_MS = 400 // so lange nach dem Stift gelten Berührungen als Handballen
const BALLEN = 60 // px, größere Auflageflächen sind kein Finger
const EIGENE = ['selection', 'lasso', 'text', 'image', 'hand'] // hier nutzt Excalidraw den Finger selbst

// el: Element oberhalb von Excalidraw, damit die Werkzeugwahl vor Excalidraws eigenem pointerdown greift
// sofort: Reacts flushSync. Im Schatten-DOM (Buzz-Plugin) käme der Werkzeugwechsel sonst erst nach dem ersten Strich an.
export function bindeStift (el, xapi, sofort) {
  let begruesst = false
  let stiftUnten = false
  let stiftZuletzt = -Infinity
  const finger = new Set() // pointerId
  let schiebt = null // { id, x, y, los }

  const aufFlaeche = e => e.target instanceof HTMLCanvasElement
  el.addEventListener('pointerdown', e => {
    if (!aufFlaeche(e)) return
    if (e.pointerType === 'pen') {
      stiftUnten = true; stiftZuletzt = e.timeStamp; schiebt = null
      const s = xapi.getAppState()
      if (!begruesst && !s.viewModeEnabled && s.activeTool.type === 'selection' && !Object.keys(s.selectedElementIds).length) sofort(() => xapi.setActiveTool({ type: 'freedraw' }))
      begruesst = true
      return
    }
    if (e.pointerType !== 'touch') return
    finger.add(e.pointerId)
    const s = xapi.getAppState()
    const ballen = stiftUnten || e.timeStamp - stiftZuletzt < RUHE_MS || Math.max(e.width, e.height) > BALLEN
    schiebt = finger.size === 1 && !ballen && s.penMode && !s.viewModeEnabled && !EIGENE.includes(s.activeTool.type) ? { id: e.pointerId, x: e.clientX, y: e.clientY, los: false } : null
  }, true)
  window.addEventListener('pointermove', e => {
    if (!schiebt || e.pointerId !== schiebt.id) return
    const dx = e.clientX - schiebt.x; const dy = e.clientY - schiebt.y
    if (!schiebt.los && Math.hypot(dx, dy) < SCHWELLE) return
    Object.assign(schiebt, { x: e.clientX, y: e.clientY, los: true })
    const { scrollX, scrollY, zoom } = xapi.getAppState()
    xapi.updateScene({ appState: { scrollX: scrollX + dx / zoom.value, scrollY: scrollY + dy / zoom.value } })
  })
  const ende = e => {
    if (e.pointerType === 'pen') { stiftUnten = false; stiftZuletzt = e.timeStamp }
    finger.delete(e.pointerId)
    if (schiebt?.id === e.pointerId) schiebt = null
  }
  window.addEventListener('pointerup', ende, true)
  window.addEventListener('pointercancel', ende, true)
}
