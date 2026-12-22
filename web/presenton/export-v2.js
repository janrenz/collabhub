// Export der Presenton-Foliensätze (v2): PowerPoint mit bearbeitbaren Texten über einem Folienbild, PDF als Bilder.
// Jede Folie wird unsichtbar mit derselben Konva-Oberfläche gerendert wie im Editor (presenton/capture).
import { angaben } from "../../shared/presenton/automatik.js";
import PptxGenJS from "pptxgenjs";
import { captureSlide } from "./capture";
import { bridge, SLIDE_W, SLIDE_H } from "./editor";
import { loadTemplate } from "./assets";
import { pptxDatumsfelder } from "../../shared/datum.js";

const IN = 96; // 1280 px = 13,333 in (LAYOUT_WIDE)
const inch = (px) => Math.round((px / IN) * 1000) / 1000;
const pt = (px) => Math.round(px * 0.75 * 10) / 10; // 1 px auf 1280er Folie = 0,75 pt auf 960 pt

/** Ausrichtung einer Zeile im Feld ablesen. */
export function lineAlign(box, line) {
  const left = line.x - box.x, right = box.x + box.w - (line.x + line.w);
  if (left > 3 && Math.abs(left - right) < 3) return "center";
  if (left > 3 && right < 3) return "right";
  return "left";
}

/** Textfeld aus capture → pptxgenjs addText(runs, options). */
export function pptxText(box) {
  const runs = [];
  box.lines.forEach((l, i) => {
    const align = box.wrap ? box.align || "left" : lineAlign(box, l);
    l.runs.forEach((r, k) => {
      const o = { fontFace: r.font, fontSize: pt(r.size), bold: r.bold, italic: r.italic, color: r.color, align };
      if (r.underline) o.underline = { style: "sng" };
      if (r.alpha < 0.99) o.transparency = Math.round((1 - r.alpha) * 100);
      if (k === l.runs.length - 1 && i < box.lines.length - 1) o.breakLine = true;
      runs.push({ text: r.text, options: o });
    });
  });
  const pitch = box.lines.length > 1 ? (box.lines[box.lines.length - 1].y - box.lines[0].y) / (box.lines.length - 1) : 0;
  const options = {
    x: inch(box.x), y: inch(box.y), w: inch(Math.max(box.w, 4)), h: inch(Math.max(box.h, 4)),
    margin: 0, wrap: !!box.wrap, fit: "none", valign: box.wrap ? ({ middle: "middle", bottom: "bottom" }[box.valign] ?? "top") : "top",
  };
  if (pitch > 0) options.lineSpacing = pt(pitch);
  if (box.rotation) options.rotate = Math.round(box.rotation);
  return { runs, options };
}

async function prepare(deck) {
  const template = deck.template;
  const tpl = await loadTemplate(template).catch(() => ({ fonts: {} }));
  bridge.template = template;
  return { template, fonts: tpl?.fonts };
}

/** PowerPoint-Datei (Blob). onProgress(k, n) nach jeder Folie. */
export async function deckToPptxV2(title, deck, onProgress = () => {}) {
  const { template, fonts } = await prepare(deck);
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = title || "Folien";
  pptx.company = "CollabHub";
  const slides = deck.slides ?? [];
  const auto = angaben(slides, deck.template);
  for (let k = 0; k < slides.length; k++) {
    const s = slides[k];
    const cap = await captureSlide({ layout: s.ui, template, fonts, slideId: `export-${s.id}`, index: k, klasse: deck.klasse, jubilaeum: deck.jubilaeum, automatik: auto.get(s.id) }, { texts: true, pixelRatio: 2 });
    const slide = pptx.addSlide();
    slide.addImage({ data: cap.image, x: 0, y: 0, w: inch(SLIDE_W), h: inch(SLIDE_H) });
    for (const box of cap.texts) { const t = pptxText(box); slide.addText(t.runs, t.options); }
    if (s.notes) slide.addNotes(String(s.notes));
    onProgress(k + 1, slides.length);
  }
  // automatisches Datum als PowerPoint-Datumsfeld
  const bytes = pptxDatumsfelder(await pptx.write({ outputType: "uint8array" }));
  return new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}

// ---------- PDF ----------
const enc = new TextEncoder();
function b64bytes(dataUrl) {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
// PDF-Text (Info-Wörterbuch) als UTF-16BE-Hex, damit Umlaute stimmen.
function pdfString(s) {
  let hex = "FEFF";
  for (const ch of String(s)) { const c = ch.codePointAt(0); if (c > 0xffff) continue; hex += c.toString(16).padStart(4, "0").toUpperCase(); }
  return `<${hex}>`;
}

/** Minimales PDF: eine Seite (960×540 pt) pro JPEG. pages: [{ jpeg: Uint8Array, w, h }] */
export function pdfFromJpegs(pages, title = "") {
  const W = 960, H = 540;
  const chunks = [];
  let length = 0;
  const offsets = [];
  const push = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; chunks.push(b); length += b.length; };
  const obj = (n, body) => { offsets[n] = length; push(`${n} 0 obj\n`); body(); push("\nendobj\n"); };
  push("%PDF-1.4\n%\xC2\xB5\xC2\xB6\n");
  const n = pages.length;
  // 1 Katalog, 2 Seitenbaum, 3 Info, dann je Seite: Seite, Inhalt, Bild.
  const pageId = (i) => 4 + i * 3;
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] >>`));
  obj(3, () => push(`<< /Title ${pdfString(title)} /Producer ${pdfString("CollabHub")} >>`));
  pages.forEach((p, i) => {
    const id = pageId(i);
    obj(id, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im${i} ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`));
    const content = `q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;
    obj(id + 1, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(id + 2, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
      push(p.jpeg);
      push("\nendstream");
    });
  });
  const xref = length;
  const total = 4 + n * 3;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) x += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: "application/pdf" });
}

/** PDF-Datei (Blob), eine Seite pro Folie. */
export async function deckToPdf(title, deck, onProgress = () => {}) {
  const { template, fonts } = await prepare(deck);
  const slides = deck.slides ?? [];
  const auto = angaben(slides, deck.template);
  const pages = [];
  for (let k = 0; k < slides.length; k++) {
    const s = slides[k];
    const cap = await captureSlide({ layout: s.ui, template, fonts, slideId: `export-${s.id}`, index: k, klasse: deck.klasse, jubilaeum: deck.jubilaeum, automatik: auto.get(s.id) }, { pixelRatio: 2, type: "image/jpeg" });
    pages.push({ jpeg: b64bytes(cap.image), w: SLIDE_W * 2, h: SLIDE_H * 2 });
    onProgress(k + 1, slides.length);
  }
  return pdfFromJpegs(pages, title);
}

export const safeName = (t) => (String(t || "Folien").replace(/[^\w\- äöüÄÖÜß]/g, "_").trim() || "Folien");
/** Meldung nach dem Herunterladen (Browser legen Dateien meist im Ordner „Downloads“ ab). */
export const savedNote = (kind, name) =>
  `${kind === "pdf" ? "PDF" : "PowerPoint"} im Ordner „Downloads“ gespeichert: ${name}`;
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
