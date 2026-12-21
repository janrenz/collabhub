// esbuild-Einstellungen für Presentons Editor-Code (vendor/, Apache 2.0) mit eigenen Shims (shims/).
// Übernommen aus dem Buzz-Plugin „Folien“ (presenton.build.mjs).
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const vendor = path.join(here, "vendor");
const shims = path.join(here, "shims");
const SHIM = {
  "@/utils/mixpanel": "mixpanel.ts",
  "@/utils/analytics": "analytics.ts",
  "@/utils/api": "api.ts",
  "@/app/(presentation-generator)/services/api/images": "images.ts",
  "@/app/(presentation-generator)/services/api/presentation-generation": "presentation-generation.ts",
  "next/image": "next-image.tsx",
  "next-intl": "next-intl.ts",
  "@/components/slide-editor/surface/exportAssets": "export-assets.ts",
  "@/lib/chart-browser": "chart-browser.ts",
};
// Kleine Eingriffe in vendor-Dateien beim Bauen (die Kopie bleibt unverändert). [Datei, gesucht, ersetzt]
const PATCHES = [
  // Schatten-DOM (Buzz-Plugin): event.target ist dort der Schatten-Wirt, jeder Klick gälte als „außerhalb“ und
  // verwürfe die Textänderung. Der eigentliche Ursprung steht in composedPath()[0].
  ["components/slide-editor/text/TiptapInlineTextEditor.tsx", "    const handlePointerDown = (event: PointerEvent) => {\n      const target = event.target;",
    "    const handlePointerDown = (event: PointerEvent) => {\n      const target = event.composedPath?.()[0] ?? event.target;"],
  ["components/slide-editor/surface/TemplateV2KonvaSlide.tsx", "      const targetNode = event.target instanceof Node ? event.target : null;\n      const target = event.target instanceof Element ? event.target : null;",
    "      const __origin = event.composedPath?.()[0] ?? event.target;\n      const targetNode = __origin instanceof Node ? __origin : null;\n      const target = __origin instanceof Element ? __origin : null;"],
  // Schriften: /vendor/fonts/… liegt im Vorlagen-Repo unter _shared/fonts/…
  ["components/slide-editor/text/local-fonts.ts", "function fontSource(sourceUrl: string) {",
    "import { resolveFontUrl as __presFont } from \"" + path.join(shims, "api.ts") + "\";\nfunction fontSource(sourceUrl: string) {\n  sourceUrl = __presFont(sourceUrl);"],
  // Schriften nicht per @font-face-URL (CSP der App blockiert das), sondern als FontFace aus Bytes der Host-Anfrage.
  ["components/slide-editor/text/local-fonts.ts", "function ensureFontOptionLoaded(fontOption: LocalFontOption) {\n  if (typeof document === \"undefined\") return null;",
    "import { presLoadFontOption as __presLoadFont } from \"" + path.join(shims, "fonts.ts") + "\";\nfunction ensureFontOptionLoaded(fontOption: LocalFontOption) {\n  if (typeof document === \"undefined\") return null;\n  return __presLoadFont(fontOption);"],
];
// Overlays in einen Container mit Klasse .pres-engine statt direkt in document.body.
const PORTAL_IMPORT = `import { presPortalRoot as __presPortal } from ${JSON.stringify(path.join(shims, "portal.ts"))};\n`;
const PORTAL_FILES = /(TextToolbar|FloatingToolbar|LayoutToolbar|MultiSelectionToolbar|ChartEditorContent|InfographicEditorContent|dropdown-menu|IconsEditor|ImagePickerModal)\.tsx$/;
function portalPatch(text) {
  let out = text.replace(/(createPortal\([\s\S]{0,4000}?,\s*)document\.body(\s*,?\s*\))/g, "$1__presPortal()$2");
  out = out.replace(/<(DropdownMenuPrimitive|DialogPrimitive)\.Portal>/g, "<$1.Portal container={__presPortal()}>");
  return out === text ? text : PORTAL_IMPORT + out;
}
import { readFile } from "node:fs/promises";
export const presentonPlugin = {
  name: "presenton",
  setup(b) {
    b.onResolve({ filter: /^(@\/|next\/image$|next-intl$)/ }, async (a) => {
      if (SHIM[a.path]) return { path: path.join(shims, SHIM[a.path]) };
      if (a.path.startsWith("@/")) return b.resolve("./" + a.path.slice(2), { resolveDir: vendor, kind: a.kind });
      return undefined;
    });
    b.onResolve({ filter: /^@presenton-real\// }, (a) => b.resolve("./" + a.path.slice("@presenton-real/".length), { resolveDir: vendor, kind: a.kind }));
    b.onLoad({ filter: /web[\\/]presenton[\\/]vendor[\\/].*\.tsx?$/ }, async (a) => {
      const rel = path.relative(vendor, a.path);
      const mine = PATCHES.filter(([f]) => f === rel);
      const portal = PORTAL_FILES.test(rel);
      if (!mine.length && !portal) return undefined;
      let text = await readFile(a.path, "utf8");
      if (portal) {
        const patched = portalPatch(text);
        if (patched === text) throw new Error(`Portal-Patch passt nicht mehr: ${rel}`);
        text = patched;
      }
      for (const [, from, to] of mine) {
        if (!text.includes(from)) throw new Error(`Patch passt nicht mehr: ${rel}: ${from}`);
        text = text.replace(from, to);
      }
      return { contents: text, loader: a.path.endsWith("x") ? "tsx" : "ts", resolveDir: path.dirname(a.path) };
    });
    // CSS-Module (z. B. switch.module.css): Klassen präfixen und als <style> einhängen, denn nur plugin.js wird geladen.
    b.onLoad({ filter: /\.module\.css$/ }, async (a) => {
      const css = await readFile(a.path, "utf8");
      const prefix = "pres-" + path.basename(a.path, ".module.css") + "-";
      const names = [...new Set([...css.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]))];
      const out = css.replace(/\.([A-Za-z_][\w-]*)/g, (_m, n) => "." + prefix + n);
      const map = Object.fromEntries(names.map((n) => [n, prefix + n]));
      return { loader: "js", contents: `const css=${JSON.stringify(out)};if(typeof document!=="undefined"&&!document.querySelector('style[data-pres-css="${prefix}"]')){const s=document.createElement("style");s.dataset.presCss=${JSON.stringify(prefix)};s.textContent=css;document.head.appendChild(s);}export default ${JSON.stringify(map)};` };
    });
    b.onResolve({ filter: /^mixpanel-browser$/ }, () => ({ path: path.join(shims, "mixpanel.ts") }));
  },
};
export const presentonOptions = {
  loader: { ".css": "text", ".svg": "dataurl", ".png": "dataurl", ".tsx": "tsx", ".ts": "ts" },
  jsx: "automatic",
  conditions: ["production"],
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_FAST_API": '""', "process.env": "{}" },
  nodePaths: [path.join(here, "../../node_modules")],
  plugins: [presentonPlugin],
};
