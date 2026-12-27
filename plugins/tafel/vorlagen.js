// Vorlagen des Whiteboards auf Deutsch (Texte in web/tafel/vorlagen.json, vom Original kommen Englisch und Französisch)
import { TEMPLATE_CATALOG, fromTemplate } from '../../vendor/whiteboard/src/templates.js'

export const vorlagenListe = () => TEMPLATE_CATALOG
export const vorlage = id => TEMPLATE_CATALOG.some(t => t.id === id) ? fromTemplate(id, 'de') : null
