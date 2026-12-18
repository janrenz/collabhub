// Gemeinsame, strengere DOMPurify-Einstellung für Markdown-Vorschauen (Sicherheits-Audit #11):
// kein <style> (Seiten-Umgestaltung), keine Formulare/Knöpfe (Phishing), keine style-Attribute.
// Checkboxen aus Aufgabenlisten bleiben, aber nur deaktiviert.
import DOMPurify from 'dompurify'

let textInputs = false // nur für eigene Eingabefelder (Lückentext), die wir selbst erzeugen und deren Text escaped ist
DOMPurify.addHook('uponSanitizeElement', (node, data) => {
  if (data.tagName === 'input' && !(textInputs && node.classList?.contains('lu-gapin'))) {
    if ((node.getAttribute('type') || '').toLowerCase() !== 'checkbox') node.remove()
    else node.setAttribute('disabled', '')
  }
})
DOMPurify.addHook('afterSanitizeAttributes', node => {
  // Links aus Inhalten öffnen nie mit Zugriff auf dieses Fenster
  if (node.tagName === 'A' && node.getAttribute('target') === '_blank') node.setAttribute('rel', 'noopener noreferrer')
})
const CONFIG = {
  FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'option', 'dialog', 'iframe', 'object', 'embed', 'svg', 'math'],
  FORBID_ATTR: ['style', 'formaction', 'action'],
  ALLOW_DATA_ATTR: false
}
export function clean (html, { addAttr = [], gapInputs = false } = {}) {
  textInputs = gapInputs
  try { return DOMPurify.sanitize(html, addAttr.length ? { ...CONFIG, ADD_ATTR: addAttr } : CONFIG) } finally { textInputs = false }
}
