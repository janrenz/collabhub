// Ersatz-Hülle für Presentons exportAssets: Bildpfade der Vorlagen auf das Vorlagen-Repo umbiegen
// und die Icon-Umfärbung (/api/update-svg) im Browser statt auf dem Next.js-Server erledigen.
export * from "@presenton-real/components/slide-editor/surface/exportAssets";
import { loadKonvaImage as realLoad } from "@presenton-real/components/slide-editor/surface/exportAssets";
import {
  normalizeStrokeLinecap, normalizeStrokeLinejoin, normalizeSvgColor, normalizeSvgNumberish, transformSvgMarkup,
} from "@/lib/svg-color";
import { resolveBackendAssetUrl } from "./api";
import { assetBlobUrl, getText, isOwnMedia, isRepoAsset, mediaBlobUrl } from "../assets";
import { bridge } from "./bridge";

const svgCache = new Map<string, Promise<string | null>>();
async function recolor(route: string): Promise<string | null> {
  const q = new URL(route, "https://x.invalid").searchParams;
  const src = resolveBackendAssetUrl(q.get("url") ?? "");
  if (!src) return null;
  try {
    const svg = await getText(src);
    if (!/<svg\b/i.test(svg) || svg.length > 5 * 1024 * 1024) return null;
    const out = transformSvgMarkup(svg, {
      color: normalizeSvgColor(q.get("color")), stroke: normalizeSvgColor(q.get("stroke")), fill: normalizeSvgColor(q.get("fill")),
      strokeWidth: normalizeSvgNumberish(q.get("strokeWidth") ?? q.get("stroke-width")),
      opacity: normalizeSvgNumberish(q.get("opacity")),
      strokeOpacity: normalizeSvgNumberish(q.get("strokeOpacity") ?? q.get("stroke-opacity")),
      fillOpacity: normalizeSvgNumberish(q.get("fillOpacity") ?? q.get("fill-opacity")),
      strokeLinecap: normalizeStrokeLinecap(q.get("strokeLinecap") ?? q.get("stroke-linecap")),
      strokeLinejoin: normalizeStrokeLinejoin(q.get("strokeLinejoin") ?? q.get("stroke-linejoin")),
    } as any);
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(out);
  } catch {
    return null;
  }
}

export async function loadKonvaImage(src: string): Promise<HTMLImageElement | null> {
  const s = String(src ?? "");
  const route = s.match(/^(?:[a-z]+:\/\/[^/]+)?(\/api\/update-svg\?.*)$/i);
  if (route) {
    let p = svgCache.get(route[1]);
    if (!p) { p = recolor(route[1]); svgCache.set(route[1], p); }
    const url = await p;
    return url ? realLoad(url) : null;
  }
  // Markierung aus editor.tsx (markImages): #pres-blocked = fremdes Bild ohne Erlaubnis, #pres-ch=<kanal> = Relay-Bild.
  const at = s.indexOf("#pres-");
  const mark = at >= 0 ? s.slice(at + 5) : "";
  if (mark === "blocked") return null;
  const channel = mark.startsWith("ch=") ? decodeURIComponent(mark.slice(3)) : undefined;
  const plain = at >= 0 ? s.slice(0, at) : s;
  // Schon aufgelöste Vorlagen-Adressen (liegen selbst unter /static/presenton) nicht noch einmal auflösen
  const url = isRepoAsset(plain) ? plain : resolveBackendAssetUrl(plain.replace(/^[a-z]+:\/\/[^/]+(?=\/static\/)/i, ""));
  if (!url) return null;
  if (isRepoAsset(url)) {
    try { return realLoad(await assetBlobUrl(url)); } catch { return null; }
  }
  // Hochgeladene Bilder: in Einbettungen ggf. über eine eigene Anzeige-Adresse (bridge.media) laden.
  const media = bridge.media?.(url, channel);
  if (media && media !== url) {
    if (/^(blob|data):/.test(media)) return realLoad(media);
    try { return realLoad(await mediaBlobUrl(media)); } catch { return realLoad(media); }
  }
  // Ohne eigene Anzeige-Adresse, aber mit Host-Brücke (Buzz-Plugin): Bytes über den Host holen. Direkt geladen wäre das
  // Bild fremder Herkunft, und die Leinwand ließe sich für Miniaturen, Präsentieren und Export nicht mehr auslesen.
  if (isOwnMedia(url)) {
    try { return realLoad(await assetBlobUrl(url)); } catch { return null; }
  }
  return realLoad(url);
}
