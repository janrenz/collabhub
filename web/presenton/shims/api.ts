// Ersatz für Presentons utils/api: kein Backend; Asset-Pfade zeigen auf die Vorlagen unter /static/presenton.
import { bridge } from "./bridge";
export const BACKEND_CONNECTION_ERROR_MESSAGE = "Kein Presenton-Server vorhanden.";
export class BackendConnectionError extends Error {}
export function isBackendConnectionError(e: unknown): boolean { return e instanceof BackendConnectionError; }
export async function getApiErrorMessage(_r: unknown, fallback = "Fehler"): Promise<string> { return fallback; }
export function getFastAPIUrl(): string { return ""; }
export function getApiUrl(path: string): string { return path; }
export async function assertBackendReachable(): Promise<void> { throw new BackendConnectionError(BACKEND_CONNECTION_ERROR_MESSAGE); }
export function buildAbsoluteApiRequestUrl(path: string): string { return path; }
export function resolveBackendAssetUrl(path?: string): string {
  const p = (path ?? "").trim();
  if (!p) return "";
  if (/^(data:|blob:|https?:)/i.test(p)) return p;
  if (!bridge.assetBase) return "";
  // Vorlagen-Bilder: /static/… liegt im Repo unter <vorlage>/static/…
  if (/^\/?static\/icons\//.test(p)) return `${bridge.assetBase}/_shared/${p.replace(/^\/?static\//, "")}`;
  if (/^\/?static\/images\//.test(p)) return `${bridge.assetBase}/_shared/${p.replace(/^\/?static\//, "")}`;
  const m = p.match(/^\/?static\/(.*)$/);
  if (m && bridge.template) return `${bridge.assetBase}/${bridge.template}/static/${m[1]}`;
  if (/^\/?(images|fonts|icons)\//.test(p)) return `${bridge.assetBase}/_shared/${p.replace(/^\//, "")}`;
  return "";
}
export type BackendAssetLike = { file_url?: string | null; path?: string | null; url?: string | null };
export function getBackendAssetSource(a: BackendAssetLike | string | null | undefined): string {
  if (typeof a === "string") return a;
  return (a?.file_url || a?.path || a?.url || "").trim();
}
export function resolveBackendAssetSource(a: BackendAssetLike | string | null | undefined): string { return resolveBackendAssetUrl(getBackendAssetSource(a)); }
export const normalizeBackendAssetUrls = <T,>(input: T): T => input;

/** Schrift-Dateien der Presenton-Bibliothek (/vendor/fonts/…) liegen im Vorlagen-Repo unter _shared/fonts/…. */
export function resolveFontUrl(url: string): string {
  const m = String(url ?? "").match(/^\/vendor\/fonts\/(.*)$/);
  return m && bridge.assetBase ? `${bridge.assetBase}/_shared/fonts/${m[1]}` : url;
}
