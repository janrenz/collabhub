// esbuild-Einstellungen für Presentons Editor-Code (vendor/, Apache 2.0) mit eigenen Shims (shims/).
// Übernommen aus dem Buzz-Plugin „Folien“ (presenton.build.mjs).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DATEIEN, deutsch } from "./deutsch.mjs";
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
  "@/components/slide-editor/images/IconsEditor": "icons-editor.tsx",
  "@/components/slide-editor/images/ImagePickerModal": "image-picker.tsx",
  "@/components/slide-editor/math/LatexRunNode": "latex-run-node.tsx",
};
const FOLIE = "components/slide-editor/surface/TemplateV2KonvaSlide.tsx";
const KNOTEN = "components/slide-editor/surface/nodes.tsx";
const LOESEN = "components/slide-editor/model/template-v2-ungroup.ts";
// Kleine Eingriffe in vendor-Dateien beim Bauen (die Kopie bleibt unverändert). [Datei, gesucht, ersetzt]
const PATCHES = [
  // Schatten-DOM (Buzz-Plugin): event.target ist dort der Schatten-Wirt, jeder Klick gälte als „außerhalb“ und
  // verwürfe die Textänderung. Der eigentliche Ursprung steht in composedPath()[0].
  ["components/slide-editor/text/TiptapInlineTextEditor.tsx", "    const handlePointerDown = (event: PointerEvent) => {\n      const target = event.target;",
    "    const handlePointerDown = (event: PointerEvent) => {\n      const target = event.composedPath?.()[0] ?? event.target;"],
  ["components/slide-editor/surface/TemplateV2KonvaSlide.tsx", "      const targetNode = event.target instanceof Node ? event.target : null;\n      const target = event.target instanceof Element ? event.target : null;",
    "      const __origin = event.composedPath?.()[0] ?? event.target;\n      const targetNode = __origin instanceof Node ? __origin : null;\n      const target = __origin instanceof Element ? __origin : null;"],
  // Formeln zeichnet Presenton als HTML über der Leinwand: In Miniatur, Präsentieren und Export fehlten sie. Unser LatexRunNode malt sie auf die Leinwand.
  ["components/slide-editor/text/html-text-attrs.ts", "  return runs.some((run) => readString(asRecord(run)?.type) === \"latex\");", "  return false;"],
  // Icon-Vorschau im Infografik-Dialog: ohne Presentons Server einfärben
  ["components/slide-editor/infographics/InfographicEditorContent.tsx", "  const baseUrl =\n    typeof window === \"undefined\" ? \"http://localhost\" : window.location.href;\n  const previewUrl = buildSvgUpdateUrl(",
    "  return <__IconVorschau url={url} color={color} />;\n  const baseUrl = window.location.href;\n  const previewUrl = buildSvgUpdateUrl("],
  ["components/slide-editor/infographics/InfographicEditorContent.tsx", "import ", "import { IconVorschau as __IconVorschau } from \"" + path.join(shims, "icon-vorschau.tsx") + "\";\nimport "],
  // Schriften: /vendor/fonts/… liegt im Vorlagen-Repo unter _shared/fonts/…
  ["components/slide-editor/text/local-fonts.ts", "function fontSource(sourceUrl: string) {",
    "import { resolveFontUrl as __presFont } from \"" + path.join(shims, "api.ts") + "\";\nfunction fontSource(sourceUrl: string) {\n  sourceUrl = __presFont(sourceUrl);"],
  // Schriften nicht per @font-face-URL (CSP der App blockiert das), sondern als FontFace aus Bytes der Host-Anfrage.
  ["components/slide-editor/text/local-fonts.ts", "function ensureFontOptionLoaded(fontOption: LocalFontOption) {\n  if (typeof document === \"undefined\") return null;",
    "import { presLoadFontOption as __presLoadFont } from \"" + path.join(shims, "fonts.ts") + "\";\nfunction ensureFontOptionLoaded(fontOption: LocalFontOption) {\n  if (typeof document === \"undefined\") return null;\n  return __presLoadFont(fontOption);"],
  // Freier Modus (shims/frei.ts): Ausrichten, Pfeiltasten, Alles auswählen, Layout auflösen, fester Hintergrund
  [FOLIE, "import type Konva from \"konva\";", "import { ohneFeste as __ohneFeste, useFrei as __useFrei } from \"" + path.join(shims, "frei.ts") + "\";\nimport type Konva from \"konva\";"],
  [FOLIE, "  const targetComponentActions =\n    useMemo<", "  const __frei = __useFrei({ an: isEditMode, aktiv: isSurfaceActive, tippt: isEditableTarget, uiRef: currentUiRef, auswahl: selection, setze: commitUi, waehle: select, leere: clearEditorUiState, dupliziere: duplicateSelection });\n  const targetComponentActions =\n    useMemo<"],
  [FOLIE, "    (nextSelection: Selection, options?: SelectOptions) => {\n", "    (nextSelection: Selection, options?: SelectOptions) => {\n      if (__ohneFeste(currentUiRef.current, nextSelection, options)) return;\n"],
  [FOLIE, "              selectedKey={selectedKey}\n              selectedKeys={selectedKeys}\n", "              selectedKey={__frei.fest ? null : selectedKey}\n              selectedKeys={__frei.fest ? [] : selectedKeys}\n"],
  // Gruppe lösen: Formen in Zeilen und Spalten rückten auf den ersten Platz, weil ihre Punkte um die Lage im Raster verschoben wurden
  [LOESEN, "translatePointArray(cloned.points, -sourceBox.x, -sourceBox.y)", "translatePointArray(cloned.points, -__formRahmen(cloned).x, -__formRahmen(cloned).y)"],
  [LOESEN, "type RawRecord", "import { formRahmen as __formRahmen } from \"" + path.join(shims, "frei.ts") + "\";\ntype RawRecord"],
  ["components/slide-editor/shortcuts/editorShortcuts.ts", "return \"Ctrl\";", "return \"Strg\";"],
  [KNOTEN, "import ", "import { fest as __fest, volleFlaeche as __volleFlaeche } from \"" + path.join(shims, "frei.ts") + "\";\nimport "],
  [KNOTEN, "      draggable={isEditMode}\n", "      draggable={isEditMode && !__fest(component)}\n"],
  [KNOTEN, "    isEditMode && isSelected && isVector && !editing && !showVectorPointHandles;", "    isEditMode && isSelected && isVector && !editing && !showVectorPointHandles && !__volleFlaeche(box);"],
  [KNOTEN, "            isSingleVectorElementComponent &&\n            elementIndex === 0\n", "            isSingleVectorElementComponent && !__fest(component) &&\n            elementIndex === 0\n"],
];
// Overlays in einen Container mit Klasse .pres-engine statt direkt in document.body.
const PORTAL_IMPORT = `import { presPortalRoot as __presPortal } from ${JSON.stringify(path.join(shims, "portal.ts"))};\n`;
const PORTAL_FILES = /(TextToolbar|FloatingToolbar|LayoutToolbar|MultiSelectionToolbar|ChartEditorContent|InfographicEditorContent|dropdown-menu)\.tsx$/;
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
      const rel = path.relative(vendor, a.path).split(path.sep).join("/");
      const mine = PATCHES.filter(([f]) => f === rel);
      const portal = PORTAL_FILES.test(rel);
      if (!mine.length && !portal && !DATEIEN.includes(rel)) return undefined;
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
      text = deutsch(rel, text);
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
