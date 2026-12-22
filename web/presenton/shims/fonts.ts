// Schriften für Presentons Editor ohne @font-face-URLs: Buzz' CSP (font-src fällt auf default-src 'self' zurück)
// blockiert fremde und blob:-Adressen. Wir laden die Datei über die Host-Anfrage (getBytes) und registrieren
// sie als FontFace(ArrayBuffer); das unterliegt nicht font-src. Ersetzt per Build-Patch ensureFontOptionLoaded.
import { getBytes, hatSchrift } from "../assets";
import { resolveFontUrl } from "./api";

type Face = { sourceUrl: string; style?: string; weight?: string | number };
type Option = { family: string; aliases?: string[]; sourceUrl?: string; italicSourceUrl?: string; faces?: Face[] };

const loaded = new Map<string, Promise<void>>();

function facesOf(o: Option): Face[] {
  if (o.faces?.length) return o.faces;
  const out: Face[] = [];
  if (o.sourceUrl) out.push({ sourceUrl: o.sourceUrl, style: "normal", weight: "100 900" });
  if (o.italicSourceUrl) out.push({ sourceUrl: o.italicSourceUrl, style: "italic", weight: "100 900" });
  return out;
}

export function presLoadFontOption(o: Option): Promise<void> | null {
  if (typeof document === "undefined" || !document.fonts || typeof FontFace === "undefined") return null;
  const families = [...new Set([o.family, ...(o.aliases ?? [])])];
  const jobs: Promise<void>[] = [];
  const faces = facesOf(o);
  for (const face of faces) {
    // Gibt es pro Stil nur eine Stärke, gilt die Datei für alle Stärken. Sonst erfindet WebKit (Buzz auf dem Mac) im Canvas
    // ein künstliches Fett (breiter, Text bricht um), wo Chromium die Datei unverändert nimmt.
    const weight = new Set(faces.filter((f) => (f.style ?? "normal") === (face.style ?? "normal")).map((f) => String(f.weight ?? "400"))).size === 1 ? "1 1000" : String(face.weight ?? "400");
    const url = resolveFontUrl(face.sourceUrl);
    if (!/^https?:\/\//.test(url)) continue;
    for (const family of families) {
      const key = `${family}|${url}|${face.style ?? "normal"}|${weight}`;
      let p = loaded.get(key);
      if (!p) {
        p = hatSchrift(url).then(async (da) => {
          if (!da) return;
          const b = await getBytes(url);
          const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
          const ff = new FontFace(family, buf, { style: String(face.style ?? "normal"), weight });
          await ff.load();
          document.fonts.add(ff);
        }).catch(() => { loaded.delete(key); });
        loaded.set(key, p);
      }
      jobs.push(p);
    }
  }
  return jobs.length ? Promise.all(jobs).then(() => undefined) : null;
}
