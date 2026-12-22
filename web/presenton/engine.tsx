// Einstieg des Presenton-Bündels (dist/presenton-engine/engine.js): React + Presentons Konva-Editor, Export,
// Vorlagen. web/kinds/presenton.js lädt es erst, wenn ein Presenton-Foliensatz geöffnet wird.
export { mountSlide, bridge, SLIDE_W, SLIDE_H } from "./editor";
export { captureSlide, markeTon, grundfarbe } from "./capture";
export { listTemplates, loadTemplate, loadFonts, assetBlobUrl, getJson } from "./assets";
// Export (pptxgenjs) als eigenes Teilstück, erst beim Herunterladen
export const loadExport = () => import("./export-v2.js");
export { prepareImage } from "./image-prep.js";
export { setPortalHost } from "./shims/portal";
export { loeseLayout } from "./shims/frei";
// Tabellen, Diagramme, Infografiken und Formeln zum Einfügen, erst beim Öffnen des Dialogs
export const loadInsert = () => import("./insert");
