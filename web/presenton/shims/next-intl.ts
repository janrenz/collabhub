// Ersatz für next-intl: deutsche Texte aus Presentons messages/de.json.
import de from "../vendor/messages/de.json";
function get(obj: any, path: string): unknown { return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj); }
export function useTranslations(ns?: string) {
  return (key: string, values?: Record<string, unknown>) => {
    const v = get(de, ns ? `${ns}.${key}` : key);
    const s = typeof v === "string" ? v : key;
    return values ? s.replace(/\{(\w+)\}/g, (_m, k) => String(values[k] ?? "")) : s;
  };
}
export function useLocale() { return "de"; }
