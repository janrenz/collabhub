// Folie unsichtbar rendern und für den Export abgreifen: Bild der Folie und (für PowerPoint) die Texte
// als Zeilen mit Lage und Schrift. Presentons Konva-Oberfläche setzt Texte selbst Zeile für Zeile;
// wir lesen die fertigen Konva-Text-Knoten, statt das Layout (Flex, Grid, Gruppen) nachzurechnen.
import Konva from "konva";
import { klasseText, stufeOf, platzPresenton, tonAus, MARKE, FELD } from "../../shared/klassifizierung.js";
import { mountSlide, SLIDE_W, SLIDE_H, type SlideProps } from "./editor";

export type Run = { text: string; font: string; size: number; bold: boolean; italic: boolean; underline: boolean; color: string; alpha: number };
export type Line = { x: number; y: number; w: number; h: number; runs: Run[] };
export type TextBox = { x: number; y: number; w: number; h: number; rotation: number; lines: Line[]; align?: string; valign?: string; wrap: boolean };
export type Capture = { image: string; texts: TextBox[] };

const HTML_TEXT_WIDTH_ATTR = "presentonHtmlTextWidth";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function findStage(container: HTMLElement): Konva.Stage | null {
  return (Konva.stages as Konva.Stage[]).find((s) => container.contains(s.container())) ?? null;
}

/** Farbe (#rgb, #rrggbb, rgb(), rgba()) → Hex ohne # und Deckkraft 0..1. */
export function parseColor(c: unknown): { hex: string; alpha: number } {
  const s = String(c ?? "").trim();
  let m = s.match(/^#?([0-9a-f]{3})$/i);
  if (m) return { hex: m[1].split("").map((x) => x + x).join("").toUpperCase(), alpha: 1 };
  m = s.match(/^#?([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (m) return { hex: m[1].toUpperCase(), alpha: m[2] ? parseInt(m[2], 16) / 255 : 1 };
  m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i);
  if (m) {
    const hex = [m[1], m[2], m[3]].map((v) => Math.max(0, Math.min(255, Math.round(+v))).toString(16).padStart(2, "0")).join("").toUpperCase();
    const a = m[4] == null ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4];
    return { hex, alpha: Number.isFinite(a) ? a : 1 };
  }
  return { hex: "000000", alpha: 1 };
}

function runOf(t: Konva.Text, scale: number): Run {
  const style = String(t.fontStyle() ?? "");
  const { hex, alpha } = parseColor(t.fill());
  return {
    text: t.text(),
    font: String(t.fontFamily() ?? "").split(",")[0].replace(/["']/g, "").trim() || "Arial",
    size: t.fontSize() * scale,
    bold: /bold|[6-9]00/.test(style),
    italic: /italic/.test(style),
    underline: /underline/.test(String(t.textDecoration() ?? "")),
    color: hex,
    alpha: alpha * t.getAbsoluteOpacity(),
  };
}
const sameStyle = (a: Run, b: Run) => a.font === b.font && Math.abs(a.size - b.size) < 0.01 && a.bold === b.bold && a.italic === b.italic && a.underline === b.underline && a.color === b.color;

/** Konva-Texte einer Folie zu Textfeldern zusammenfassen: ein Feld pro Textelement, Zeilen wie gerendert. */
export function collectTexts(stage: Konva.Stage): TextBox[] {
  const nodes = (stage.find("Text") as Konva.Text[]).filter((t) => t.isVisible() && t.getAbsoluteOpacity() > 0 && t.text() !== "");
  const out: TextBox[] = [];
  const groups = new Map<number, { owner: Konva.Node; items: Konva.Text[] }>();
  for (const t of nodes) {
    const scale = t.getAbsoluteScale().y;
    // Eigenständig umbrechende Texte (Tabellenzellen, Diagrammbeschriftungen) bleiben eigene Felder.
    if (t.wrap() !== "none" && t.getAttr("width") != null) {
      const r = t.getClientRect({ relativeTo: stage, skipShadow: true, skipStroke: true });
      const run = runOf(t, scale);
      out.push({ x: r.x, y: r.y, w: r.width, h: r.height, rotation: t.getAbsoluteRotation(), wrap: true,
        align: t.align(), valign: t.verticalAlign(), lines: [{ x: r.x, y: r.y, w: r.width, h: r.height, runs: [run] }] });
      continue;
    }
    const owner = t.findAncestor((n: Konva.Node) => n.getAttr(HTML_TEXT_WIDTH_ATTR) != null) ?? t.getParent() ?? stage;
    const g = groups.get(owner._id) ?? { owner, items: [] };
    g.items.push(t);
    groups.set(owner._id, g);
  }
  for (const { owner, items } of groups.values()) {
    const segs = items.map((t) => ({ t, r: t.getClientRect({ relativeTo: stage, skipShadow: true, skipStroke: true }), run: runOf(t, t.getAbsoluteScale().y) }))
      .sort((a, b) => a.r.y + a.r.height / 2 - (b.r.y + b.r.height / 2) || a.r.x - b.r.x);
    const lines: Line[] = [];
    for (const s of segs) {
      const mid = s.r.y + s.r.height / 2;
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y + last.h / 2 - mid) < Math.max(2, s.run.size * 0.4)) {
        const x2 = Math.max(last.x + last.w, s.r.x + s.r.width);
        last.x = Math.min(last.x, s.r.x); last.w = x2 - last.x;
        const y2 = Math.max(last.y + last.h, s.r.y + s.r.height);
        last.y = Math.min(last.y, s.r.y); last.h = y2 - last.y;
        last.runs.push(s.run);
      } else lines.push({ x: s.r.x, y: s.r.y, w: s.r.width, h: s.r.height, runs: [s.run] });
    }
    for (const l of lines) {
      // Reihenfolge innerhalb der Zeile nach x; gleiche Formatierung zusammenlegen.
      const merged: Run[] = [];
      for (const r of l.runs) { const p = merged[merged.length - 1]; if (p && sameStyle(p, r)) p.text += r.text; else merged.push({ ...r }); }
      l.runs = merged;
    }
    if (!lines.length) continue;
    // Feldbreite vom Element (Gruppe mit Breite), Höhe von den Zeilen.
    const ow = Number(owner.getAttr("width")) || 0;
    const box = owner !== stage && ow > 0 ? owner.getClientRect({ relativeTo: stage, skipShadow: true, skipStroke: true }) : null;
    const tr = owner !== stage && ow > 0 ? owner.getAbsoluteTransform().copy() : null;
    let x = Math.min(...lines.map((l) => l.x)), w = Math.max(...lines.map((l) => l.x + l.w)) - x;
    if (tr && box) {
      const p0 = tr.point({ x: 0, y: 0 }), p1 = tr.point({ x: ow, y: 0 });
      const ex = Math.min(p0.x, p1.x), ew = Math.abs(p1.x - p0.x);
      if (ew >= w - 1 && ex <= x + 1) { x = ex; w = ew; }
    }
    const y = Math.min(...lines.map((l) => l.y)), h = Math.max(...lines.map((l) => l.y + l.h)) - y;
    out.push({ x, y, w, h, rotation: owner === stage ? 0 : owner.getAbsoluteRotation(), wrap: false, lines });
  }
  return out;
}

const heller = (r: number, g: number, b: number) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
type Ton = { farbe: string; feld: boolean };
const NORMAL: Ton = { farbe: MARKE.farbe, feld: false };
/** Dunkle oder helle Marke oder weißes Feld? Entscheidet nach dem gemalten Hintergrund an ihrem Platz; null, solange dort nichts gemalt ist. */
function tonVon(stage: Konva.Stage, { x, y }: { x: number; y: number }): Ton | null {
  const h = MARKE.wort + MARKE.zeile, w = MARKE.breite, k = stage.width() / SLIDE_W;
  let px: Uint8ClampedArray;
  try {
    const c = stage.toCanvas({ x: x * k, y: y * k, width: w * k, height: h * k, pixelRatio: 0.5 / k });
    px = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  } catch { return NORMAL; }
  const l: number[] = [];
  let bemalt = 0;
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / 255;
    if (a > 0.5) bemalt++;
    l.push(heller(px[i] * a + 255 * (1 - a), px[i + 1] * a + 255 * (1 - a), px[i + 2] * a + 255 * (1 - a)));
  }
  if (!bemalt) return null;
  // ungünstigste Stelle; nur vereinzelte Pixel (Kantenglättung) zählen nicht
  l.sort((a, b) => a - b);
  return tonAus(l[Math.floor(l.length * 0.01)], l[Math.ceil(l.length * 0.99) - 1]);
}
/** Für den Editor: Ton der Marke auf der sichtbaren Folie in diesem Element. */
export function markeTon(el: HTMLElement, platz: { x: number; y: number }): Ton | null {
  const stage = findStage(el);
  return stage && stage.width() ? tonVon(stage, platz) : null;
}

/** Häufigste Farbe der sichtbaren Folie in diesem Element (Grund für lesbare Farben neuer Elemente). */
export function grundfarbe(el: HTMLElement): string {
  const stage = findStage(el);
  try {
    const c = stage!.toCanvas({ pixelRatio: 64 / stage!.width() });
    const px = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    const zahl = new Map<number, number[]>();
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128) continue; // nichts gemalt: weiß
      const k = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
      const e = zahl.get(k) ?? [0, px[i], px[i + 1], px[i + 2]];
      e[0]++; zahl.set(k, e);
    }
    const [, ...rgb] = [...zahl.values()].sort((a, b) => b[0] - a[0])[0];
    return "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
  } catch { return "#ffffff"; }
}

/** Klassifizierung als eigene Konva-Ebene: steckt damit im Bild (PDF, Miniatur) und das Wort ist in PowerPoint bearbeitbarer Text. */
function addMarke(stage: Konva.Stage, klasse: string | undefined, platz: { x: number; y: number }) {
  const text = klasseText(klasse);
  if (!text) return;
  const { farbe, feld } = tonVon(stage, platz) ?? NORMAL;
  const { quadrat: q, luecke, strich: s } = MARKE;
  const layer = new Konva.Layer();
  const t = new Konva.Text({ text, x: platz.x, fontSize: MARKE.schrift, fontStyle: "bold", fontFamily: "Rethink Sans, Arial, sans-serif", fill: farbe, wrap: "none" });
  t.y(platz.y + MARKE.wort + (MARKE.zeile - t.height()) / 2);
  // Gruppe statt Ebene als Elternteil: collectTexts nähme sonst die Breite der ganzen Ebene als Textfeld (Text links am Rand)
  const g = new Konva.Group();
  layer.add(g);
  if (feld) g.add(new Konva.Rect({ x: platz.x - FELD.x, y: platz.y - FELD.y, width: t.width() + 2 * FELD.x, height: MARKE.wort + MARKE.zeile + 2 * FELD.y, fill: MARKE.hell }));
  for (let i = 0; i < 4; i++) {
    const x = platz.x + i * (q + luecke);
    g.add(i < stufeOf(klasse)
      ? new Konva.Rect({ x, y: platz.y, width: q, height: q, fill: farbe })
      : new Konva.Rect({ x: x + s / 2, y: platz.y + s / 2, width: q - s, height: q - s, stroke: farbe, strokeWidth: s }));
  }
  g.add(t);
  stage.add(layer);
}

async function settle(stage: Konva.Stage, budget = 4000) {
  const t0 = Date.now();
  let prev = "";
  let same = 0;
  while (Date.now() - t0 < budget) {
    await wait(150);
    stage.batchDraw();
    let sig = "";
    try { sig = `${stage.find("Shape").length}:${stage.toDataURL({ pixelRatio: 0.1 }).length}`; } catch { sig = String(Date.now()); }
    if (sig === prev) { if (++same >= 2) return; } else same = 0;
    prev = sig;
  }
}

/**
 * Rendert eine Folie unsichtbar und gibt ein Bild zurück.
 * texts: true → Texte werden ausgeblendet ins Bild gerendert und als Textfelder geliefert (PowerPoint),
 * sonst steckt der Text im Bild (PDF).
 */
export async function captureSlide(props: Omit<SlideProps, "edit" | "scale" | "onChange"> & { klasse?: string }, opts: { texts?: boolean; textlage?: boolean; pixelRatio?: number; type?: "image/png" | "image/jpeg" } = {}): Promise<Capture> {
  if (JSON.stringify(props.layout ?? "").includes('"latex"')) await import("./mathe").catch(() => {}); // sonst zeigt die erste Aufnahme den Quelltext
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;left:-${SLIDE_W * 4}px;top:0;width:${SLIDE_W}px;height:${SLIDE_H}px;pointer-events:none;contain:strict`;
  document.body.appendChild(host);
  const handle = mountSlide(host, { ...props, edit: false, scale: 1 });
  try {
    try { await document.fonts?.ready; } catch { /* egal */ }
    let stage: Konva.Stage | null = null;
    for (let i = 0; i < 100 && !stage; i++) { await wait(30); stage = findStage(host); }
    if (!stage) throw new Error("Folie ließ sich nicht rendern.");
    await settle(stage);
    addMarke(stage, props.klasse, platzPresenton(props.template, (props.layout as { id?: string } | null)?.id));
    const pixelRatio = opts.pixelRatio ?? 2;
    const type = opts.type ?? "image/png";
    // textlage: Text im Bild und zusätzlich mit Lage (PDF-Dienst legt ihn unsichtbar darunter)
    if (!opts.texts) return { image: stage.toDataURL({ pixelRatio, mimeType: type, quality: 0.9 }), texts: opts.textlage ? collectTexts(stage) : [] };
    const texts = collectTexts(stage);
    const hidden = (stage.find("Text") as Konva.Text[]).filter((t) => t.visible());
    hidden.forEach((t) => t.visible(false));
    stage.draw();
    const image = stage.toDataURL({ pixelRatio, mimeType: type, quality: 0.9 });
    hidden.forEach((t) => t.visible(true));
    return { image, texts };
  } finally {
    handle.destroy();
    host.remove();
  }
}
