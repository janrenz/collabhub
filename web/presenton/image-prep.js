// Bilder vor dem Hochladen bereinigen: Pixel über ein Canvas neu kodieren (dreht Handyfotos richtig,
// verkleinert große Fotos) und danach die Metadaten (EXIF, XMP, ICC, Textblöcke …) entfernen, die der
// Encoder selbst wieder hineinschreibt. So verraten hochgeladene Fotos keinen Aufnahmeort.
// Übernommen aus dem Buzz-Plugin „Folien“.

const MAX_SIDE = 2560; // Folien sind 1280×720, doppelte Auflösung reicht.

const malformed = () => new Error("Das Bild ist beschädigt.");

// PNG: kritische Blöcke plus die Darstellungsblöcke, die der Relay zulässt.
const PNG_KEEP = new Set(["cHRM", "gAMA", "sBIT", "sRGB", "bKGD", "hIST", "tRNS", "sPLT", "acTL", "fcTL", "fdAT"]);

/** Entfernt alle Metadaten-Blöcke aus einem PNG (Uint8Array → Uint8Array). */
export function cleanPng(bytes) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 8 || sig.some((b, i) => bytes[i] !== b)) throw malformed();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [bytes.subarray(0, 8)];
  let i = 8;
  while (i < bytes.length) {
    if (i + 12 > bytes.length) throw malformed();
    const len = view.getUint32(i);
    const end = i + 12 + len;
    if (end > bytes.length) throw malformed();
    const kind = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    const critical = (bytes[i + 4] & 0x20) === 0;
    if (critical || PNG_KEEP.has(kind)) parts.push(bytes.subarray(i, end));
    i = end;
    if (kind === "IEND") return concat(parts);
  }
  throw malformed();
}

/** Entfernt APP- und Kommentar-Segmente aus einem JPEG, außer kanonischem JFIF/Adobe. */
export function cleanJpeg(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw malformed();
  const parts = [bytes.subarray(0, 2)];
  let i = 2;
  let scan = false;
  while (i < bytes.length) {
    const start = i;
    if (scan) {
      // Bilddaten unverändert übernehmen (gestopfte FF00 und Restart-Marker gehören dazu).
      while (i < bytes.length) {
        if (bytes[i] !== 0xff) { i++; continue; }
        const m = bytes[i + 1];
        if (m === 0 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        break;
      }
      parts.push(bytes.subarray(start, i));
      scan = false;
      continue;
    }
    if (bytes[i++] !== 0xff) throw malformed();
    while (bytes[i] === 0xff) i++;
    const marker = bytes[i++];
    if (marker === 0xd9) { parts.push(new Uint8Array([0xff, 0xd9])); return concat(parts); }
    if (marker === undefined || marker === 0 || marker === 0xd8) throw malformed();
    if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) { parts.push(bytes.subarray(start, i)); continue; }
    if (i + 2 > bytes.length) throw malformed();
    const len = (bytes[i] << 8) | bytes[i + 1];
    const end = i + len;
    if (len < 2 || end > bytes.length) throw malformed();
    const payload = bytes.subarray(i + 2, end);
    const id = (s) => [...s].every((c, k) => payload[k] === c.charCodeAt(0));
    const canonical =
      (marker === 0xe0 && payload.length >= 14 && id("JFIF\0") && payload.length === 14 + 3 * payload[12] * payload[13]) ||
      (marker === 0xee && payload.length === 12 && id("Adobe"));
    const meta = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (canonical || !meta) parts.push(bytes.subarray(start, end));
    i = end;
    scan = marker === 0xda;
  }
  throw malformed();
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Zielgröße: längste Seite höchstens MAX_SIDE, Seitenverhältnis bleibt. */
export function fitSize(width, height, max = MAX_SIDE) {
  const s = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) };
}

async function decode(file) {
  if (typeof createImageBitmap === "function" && file.type !== "image/svg+xml") {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* unten per <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

/**
 * Bereitet ein gewähltes Bild zum Hochladen auf: neu kodiert, höchstens 2560 px,
 * ohne Metadaten. Fotos (JPEG) bleiben JPEG, alles andere wird PNG (GIFs verlieren
 * dabei die Animation, SVGs werden gerastert).
 * Liefert { file, width, height }.
 */
export async function prepareImage(file) {
  const img = await decode(file);
  try {
    const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
    if (!w0 || !h0) throw malformed();
    const { width, height } = fitSize(w0, h0);
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    try {
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Bildbearbeitung ist hier nicht verfügbar.");
      const jpeg = file.type === "image/jpeg";
      if (jpeg) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height); }
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);
      const type = jpeg ? "image/jpeg" : "image/png";
      const blob = await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("Bild konnte nicht umgewandelt werden."))), type, 0.9));
      const raw = new Uint8Array(await blob.arrayBuffer());
      const clean = blob.type === "image/jpeg" ? cleanJpeg(raw) : cleanPng(raw);
      const base = (file.name || "bild").replace(/\.[^.]+$/, "") || "bild";
      const out = new File([clean], `${base}.${blob.type === "image/jpeg" ? "jpg" : "png"}`, { type: blob.type });
      return { file: out, width, height };
    } finally { canvas.width = 0; canvas.height = 0; }
  } finally { img.close?.(); }
}
