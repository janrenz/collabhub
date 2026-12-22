// Neue Elemente (Text, Bild, Formen) in eine Presenton-Folie einfügen.
// Presentons Editor selbst kann nur Vorhandenes bearbeiten (Einfügen läuft dort über den KI-Chat). Eine Folie ist
// { id, components: [{ id, position, elements: [...] }] } in 1280×720-Pixeln; ein neues Element wird eine eigene
// Komponente am Ende (= oben auf der Folie), damit es frei verschiebbar ist und keine Vorlagen-Gruppe verändert.
export const SLIDE_W = 1280, SLIDE_H = 720;

const DEFAULT_COLORS = { primary: "#1F6FEB", primary_text: "#111827", stroke: "#D0D7DE" };

/** Farben und Schrift einer Vorlage (template.json → theme), mit Ersatzwerten. */
export function themeOf(template) {
  const c = template?.theme?.colors ?? {};
  const font = template?.theme?.fonts?.textFont?.name || Object.keys(template?.fonts ?? {})[0] || "Inter";
  return {
    primary: c.primary || DEFAULT_COLORS.primary,
    text: c.primary_text || DEFAULT_COLORS.primary_text,
    stroke: c.stroke || DEFAULT_COLORS.stroke,
    font,
  };
}

const rect = (w, h) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];

/** Element-JSON für eine Art. size: gewünschte Größe (Bilder: Seitenverhältnis des Bilds). */
export function makeElement(kind, theme, opts = {}) {
  switch (kind) {
    case "text": {
      const font = { size: 28, family: theme.font, color: theme.text, bold: false, italic: false, line_height: 1.2 };
      return { type: "text", name: "text", decorative: false, position: { x: 0, y: 0 }, size: { width: 480, height: 80 },
        font, alignment: { horizontal: "left", vertical: "top" }, runs: [{ text: opts.text || "Neuer Text", font: { ...font } }] };
    }
    case "image": {
      const { width, height } = fitInto(opts.width, opts.height, 640, 400);
      return { type: "image", name: "image", decorative: false, position: { x: 0, y: 0 }, size: { width, height },
        rotation: 0, data: opts.url, fit: "cover", is_icon: false };
    }
    case "rect":
      return { type: "vector", name: "rectangle", shape: "polygon", closed: true, points: rect(240, 160), fill: { color: theme.primary } };
    case "round":
      return { type: "vector", name: "rounded", shape: "polygon", closed: true, points: rect(240, 160),
        fill: { color: theme.primary }, corner_radii: [12, 12, 12, 12] };
    case "ellipse":
      return { type: "vector", name: "ellipse", shape: "ellipse", closed: true, points: rect(180, 180), fill: { color: theme.primary } };
    case "line":
      return { type: "vector", name: "line", shape: "polygon", closed: false, points: [{ x: 0, y: 0 }, { x: 240, y: 0 }],
        stroke: { color: theme.text, width: 4, line_cap: "round" } };
    case "arrow":
      return { type: "vector", name: "arrow", shape: "polygon", closed: false, points: [{ x: 0, y: 0 }, { x: 240, y: 0 }],
        stroke: { color: theme.text, width: 4, line_cap: "round" }, end_marker: "arrow" };
    default:
      throw new Error("Unbekannte Element-Art: " + kind);
  }
}

/** Breite/Höhe so verkleinern, dass sie in maxW×maxH passen (Seitenverhältnis bleibt). */
export function fitInto(w, h, maxW, maxH) {
  if (!(w > 0) || !(h > 0)) return { width: maxW, height: maxH };
  const k = Math.min(1, maxW / w, maxH / h);
  return { width: Math.round(w * k), height: Math.round(h * k) };
}

function bounds(el) {
  if (el.size) return { w: el.size.width, h: el.size.height };
  const xs = (el.points ?? []).map((p) => p.x), ys = (el.points ?? []).map((p) => p.y);
  return { w: Math.max(0, ...xs) - Math.min(0, ...xs), h: Math.max(0, ...ys) - Math.min(0, ...ys) };
}

const usedIds = (ui) => new Set((ui?.components ?? []).map((c) => c?.id));

/** Neue Folien-JSON mit eingefügtem Element; die alte bleibt unverändert. Ohne Kollision: jede weitere
 *  Einfügung rückt 24 px weiter, damit Elemente nicht exakt übereinander liegen. */
export function insertElement(ui, element, rand = Math.random) {
  const base = ui && typeof ui === "object" ? ui : { id: "blank", components: [] };
  const components = Array.isArray(base.components) ? base.components : [];
  const ids = usedIds(base);
  let id;
  do id = `user_${element.name || element.type}_${Math.floor(rand() * 36 ** 6).toString(36)}`; while (ids.has(id));
  const { w, h } = bounds(element);
  const n = components.filter((c) => String(c?.id).startsWith("user_")).length % 8;
  const x = Math.max(0, Math.round((SLIDE_W - w) / 2) + n * 24);
  const y = Math.max(0, Math.round((SLIDE_H - h) / 2) + n * 24);
  const component = { id, position: { x: Math.min(x, SLIDE_W - Math.min(w, SLIDE_W)), y: Math.min(y, SLIDE_H - Math.min(h, SLIDE_H)) }, elements: [element] };
  return { ...base, components: [...components, component] };
}
