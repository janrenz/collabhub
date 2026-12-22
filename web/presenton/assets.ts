// Vorlagen, Bilder und Schriften aus dem Vorlagen-Repo laden. In Buzz geht alles über bridge.fetchBytes
// (Host-Anfrage), weil die App-CSP fetch und Schriften von fremden Adressen blockiert.
import { bridge } from "./shims/bridge";

// Buzz arbeitet Host-Byte-Anfragen app-weit nacheinander ab und lässt höchstens 16 wartende zu; jede weitere
// scheitert sofort mit „Byte operation queue is full“ (buzz-app src-tauri/src/host_files.rs, byte_admission).
// Eine Vorlage braucht oft mehr Dateien (Schriften, Logos, Bilder) → wir reihen selbst ein und wiederholen bei Stau.
const MAX_PARALLEL = 2;
let running = 0;
const waiting: (() => void)[] = [];
async function limited<T>(job: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((ok) => waiting.push(ok));
  running++;
  try { return await job(); } finally { running--; waiting.shift()?.(); }
}
const busy = (e: unknown) => /queue is full|timed out in admission/i.test(String((e as any)?.message ?? e));
async function hostBytes(url: string): Promise<Uint8Array> {
  for (let attempt = 0; ; attempt++) {
    try { return await limited(() => bridge.fetchBytes!(url)); }
    catch (e) { if (!busy(e) || attempt >= 4) throw e; await new Promise((ok) => setTimeout(ok, 300 * 2 ** attempt)); }
  }
}

const bytesCache = new Map<string, Promise<Uint8Array>>();
export function getBytes(url: string): Promise<Uint8Array> {
  let p = bytesCache.get(url);
  if (!p) {
    p = (bridge.fetchBytes ? hostBytes(url) : fetch(url).then(async (r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return new Uint8Array(await r.arrayBuffer()); }));
    p.catch(() => bytesCache.delete(url));
    bytesCache.set(url, p);
  }
  return p;
}
export const getText = async (url: string) => new TextDecoder().decode(await getBytes(url));
export const getJson = async (url: string) => JSON.parse(await getText(url));

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
const blobUrls = new Map<string, Promise<string>>();
/** Asset-Adresse aus dem Vorlagen-Repo als blob:-URL (img-src blob: ist erlaubt, kein CORS-Tainting). */
export function assetBlobUrl(url: string): Promise<string> {
  let p = blobUrls.get(url);
  if (!p) {
    const ext = url.split(/[?#]/)[0].split(".").pop()?.toLowerCase() ?? "";
    p = getBytes(url).then((b) => URL.createObjectURL(new Blob([b as BlobPart], { type: MIME[ext] ?? "application/octet-stream" })));
    p.catch(() => blobUrls.delete(url)); // Fehlschlag nicht merken, beim nächsten Rendern neu versuchen
    blobUrls.set(url, p);
  }
  return p;
}
/** Relay-Medium (Buzz-Adresse aus session.media) als blob:-URL: buzz-media antwortet mit CORS für das App-Fenster,
 *  so bleibt die Leinwand für Vorschau und Export sauber. */
const mediaUrls = new Map<string, Promise<string>>();
export function mediaBlobUrl(src: string): Promise<string> {
  let p = mediaUrls.get(src);
  if (!p) {
    p = fetch(src).then(async (r) => {
      if (!r.ok) throw new Error(`${r.status} ${src}`);
      return URL.createObjectURL(await r.blob());
    });
    p.catch(() => mediaUrls.delete(src));
    mediaUrls.set(src, p);
  }
  return p;
}
/** Hochgeladenes Bild auf demselben CollabHub, erreichbar über die Host-Brücke */
export const isOwnMedia = (url: string) => !!bridge.fetchBytes && !!bridge.assetBase && url.startsWith(new URL("/media/", bridge.assetBase).href);
export const isRepoAsset = (url: string) => !!bridge.assetBase && url.startsWith(bridge.assetBase + "/");

export type TemplateInfo = { id: string; name: string };
export type Template = { id: string; name?: string; layouts: any[]; fonts?: Record<string, string>; theme?: any };
const templates = new Map<string, Promise<Template>>();
export const listTemplates = async (): Promise<TemplateInfo[]> => (await getJson(`${bridge.assetBase}/index.json`)).templates ?? [];
export function loadTemplate(id: string): Promise<Template> {
  if (!/^[a-z0-9][a-z0-9_-]{0,40}$/.test(id)) return Promise.reject(new Error("Ungültige Vorlage: " + id));
  let p = templates.get(id);
  if (!p) {
    p = getJson(`${bridge.assetBase}/${id}/template.json`);
    p.catch(() => templates.delete(id));
    templates.set(id, p);
  }
  // Schriften bei jedem Aufruf nachziehen: bereits geladene werden übersprungen, gescheiterte erneut versucht.
  return p.then(async (t) => { await loadFonts(Object.keys(t.fonts ?? {})); return t; });
}

let fontIndex: Promise<Record<string, { file: string; weight: string; style: string }[]>> | null = null;
const fonts = () => fontIndex ??= getJson(`${bridge.assetBase}/fonts.json`).then((j) => j.families ?? {}).catch(() => { fontIndex = null; return {}; });
/** Liefert CollabHub diese Schriftdatei aus? Presentons Liste nennt mehr Stärken, als wir mitgeben. */
export async function hatSchrift(url: string): Promise<boolean> {
  const alle = Object.values(await fonts()).flat();
  return !alle.length || alle.some((f) => decodeURI(url) === `${bridge.assetBase}/${f.file}`);
}
const loadedFaces = new Set<string>();
/** Schriften per FontFace(ArrayBuffer) registrieren – unterliegt nicht font-src. */
export async function loadFonts(families: string[]) {
  const idx = await fonts();
  const jobs: Promise<unknown>[] = [];
  for (const fam of new Set(families)) {
    const list = idx[fam] ?? [];
    for (const f of list) {
      // Nur eine Stärke pro Stil (auch doppelte Dateien): für alle Stärken eintragen (sonst künstliches Fett in WebKit, siehe shims/fonts.ts).
      const weight = new Set(list.filter((x) => (x.style || "normal") === (f.style || "normal")).map((x) => x.weight)).size === 1 ? "1 1000" : f.weight;
      const key = `${fam}|${f.file}`;
      if (loadedFaces.has(key)) continue;
      loadedFaces.add(key);
      jobs.push(getBytes(`${bridge.assetBase}/${encodeURI(f.file)}`).then(async (b) => {
        const face = new FontFace(fam, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, { weight, style: f.style });
        await face.load();
        (document.fonts as any).add(face);
      }).catch(() => loadedFaces.delete(key)));
    }
  }
  await Promise.all(jobs);
}
