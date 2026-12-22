// Eigener React-Baum für Presentons Folien-Editor (Konva).
// Quelle des Editors: vendor/ (Presenton, Apache 2.0). Hier nur das Einhängen.
import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "@/store/store";
import { TemplateV2KonvaSlide } from "@/components/slide-editor/surface/TemplateV2KonvaSlide";
import { bridge } from "./shims/bridge";
import { datumEinsetzen, datumZuruecknehmen } from "../../shared/datum.js";
import { einsetzen, zuruecknehmen } from "../../shared/presenton/automatik.js";
import { fwuSchrift } from "../../shared/fwuschrift.js";
import { jubilaeumWeg, jubilaeumZurueck } from "../../shared/presenton/jubilaeum.js";
import css from "./editor.generated.css";

export { bridge };
export const SLIDE_W = 1280, SLIDE_H = 720;

// Stil einmal je Wurzel (Dokument oder Schatten-Baum der Einbettung), solange Folien eingehängt sind
const styles = new Map<Node, { el: HTMLStyleElement; refs: number }>();
function addStyle(container: HTMLElement): Node {
  const r = container.getRootNode();
  const root: Node = r instanceof ShadowRoot ? r : document.head;
  const cur = styles.get(root);
  if (cur) { cur.refs++; return root; }
  const el = document.createElement("style");
  el.dataset.plugin = "presenton";
  el.textContent = css;
  root.appendChild(el);
  styles.set(root, { el, refs: 1 });
  return root;
}
function removeStyle(root: Node) {
  const cur = styles.get(root);
  if (cur && --cur.refs === 0) { cur.el.remove(); styles.delete(root); }
}

export type SlideProps = {
  layout: unknown;
  edit: boolean;
  scale: number;
  slideId: string;
  index: number;
  fonts?: unknown;
  /** Vorlage der Folie. Ihre /static/-Pfade werden pro Folie aufgelöst, nicht über das globale bridge.template:
   *  Mehrere Folien verschiedener Vorlagen (Vorlagen-Kacheln, Sammlung) rendern gleichzeitig, React rendert asynchron,
   *  und sonst gewinnt die zuletzt gesetzte Vorlage – Bilder kommen aus der falschen Vorlage oder fehlen. */
  template?: string;
  /** Speicher-Kanal des Decks: Buzz räumt zwischengespeicherte Relay-Bilder, wenn der Zugriff endet (wie Docs). */
  channel?: string;
  /** Bilder fremder Websites laden (sonst Platzhalter, wie Docs „Show images“). */
  external?: boolean;
  /** false blendet „75 Jahre FWU“ aus (Vorlage FWU); in der Folie bleibt es gespeichert. */
  jubilaeum?: boolean;
  automatik?: unknown; // Nummern, Kapitel und Verzeichnis dieser Folie (shared/presenton/automatik.js)
  onChange?: (layout: unknown) => void;
};

// /static/x und static/x (ohne icons/, images/: die liegen in _shared) → absolute Adresse der Vorlage.
const OWN_STATIC = /^\/?static\/(?!icons\/|images\/)(.+)$/;
function mapStrings(v: unknown, f: (s: string) => string): unknown {
  if (typeof v === "string") return f(v);
  if (Array.isArray(v)) return v.map((x) => mapStrings(x, f));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, mapStrings(x, f)]));
  return v;
}
// Bild-Adressen markieren wir pro Folie mit einem Fragment, das der Bild-Lader (shims/export-assets.ts) liest und
// das beim Zurückgeben (onChange) wieder entfernt wird. Nur Felder, in denen Presenton Bild-Adressen führt.
const URL_KEYS = new Set(["data", "url", "src", "source"]);
const RELAY_MEDIA = /^https:\/\/[^/#?]+\/media\/[0-9a-f]{64}(?:\.[a-z0-9]{1,8})?$/;
export const MARK = "#pres-";
function mapUrls(v: unknown, f: (s: string) => string, key?: string): unknown {
  if (typeof v === "string") return key && URL_KEYS.has(key) ? f(v) : v;
  if (Array.isArray(v)) return v.map((x) => mapUrls(x, f, key));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, mapUrls(x, f, k)]));
  return v;
}
/** Bild einer fremden Website (nicht Relay-Ablage, nicht Vorlagen-Repo)? */
export const isExternalImage = (s: string) =>
  /^https?:\/\//i.test(s) && !RELAY_MEDIA.test(s) && !(bridge.assetBase && s.startsWith(bridge.assetBase + "/"));
/** Enthält ein Foliensatz Bilder fremder Websites? */
export function hasExternalImages(slides: { ui?: unknown }[]): boolean {
  let found = false;
  for (const sl of slides ?? []) mapUrls(sl?.ui, (s) => { if (isExternalImage(s)) found = true; return s; });
  return found;
}
export function markImages(layout: unknown, o: { channel?: string; external?: boolean }): unknown {
  return mapUrls(layout, (s) => {
    if (RELAY_MEDIA.test(s)) return o.channel ? `${s}${MARK}ch=${encodeURIComponent(o.channel)}` : s;
    if (isExternalImage(s) && !o.external) return `${s}${MARK}blocked`;
    return s;
  });
}
export function unmarkImages(layout: unknown): unknown {
  return mapUrls(layout, (s) => { const i = s.indexOf(MARK); return i >= 0 ? s.slice(0, i) : s; });
}
export function resolveTemplatePaths(layout: unknown, template?: string): unknown {
  if (!template || !bridge.assetBase) return layout;
  const base = `${bridge.assetBase}/${template}/static/`;
  return mapStrings(layout, (s) => { const m = s.match(OWN_STATIC); return m ? base + m[1] : s; });
}
export function unresolveTemplatePaths(layout: unknown, template?: string): unknown {
  if (!template || !bridge.assetBase) return layout;
  const base = `${bridge.assetBase}/${template}/static/`;
  return mapStrings(layout, (s) => (s.startsWith(base) ? "/static/" + s.slice(base.length) : s));
}

function Slide(p: SlideProps) {
  return (
    <div className="pres-engine" style={{ width: SLIDE_W * p.scale, height: SLIDE_H * p.scale, position: "relative", overflow: "visible" }}>
      <div style={{ width: SLIDE_W, height: SLIDE_H, position: "relative", transform: `scale(${p.scale})`, transformOrigin: "top left" }}>
      <TemplateV2KonvaSlide
        layout={p.layout as any}
        isEditMode={p.edit}
        slideId={p.slideId}
        slideIndex={p.index}
        fonts={p.fonts}
        displayScale={p.scale}
        onLayoutChange={p.onChange as any}
      />
      </div>
    </div>
  );
}

/** Hängt eine Folie in container ein. update() rendert neu, destroy() räumt auf. */
export function mountSlide(container: HTMLElement, props: SlideProps) {
  const styleRoot = addStyle(container);
  const root = createRoot(container);
  const render = (p: SlideProps) => {
    const layout = markImages(resolveTemplatePaths(datumEinsetzen(einsetzen(fwuSchrift(p.jubilaeum === false ? jubilaeumWeg(p.layout) : p.layout, p.template), p.automatik)), p.template), p);
    const onChange = p.onChange && ((l: unknown) => {
      const ui = datumZuruecknehmen(zuruecknehmen(unresolveTemplatePaths(unmarkImages(l), p.template)));
      p.onChange?.(p.jubilaeum === false ? jubilaeumZurueck(ui, p.layout) : ui);
    });
    root.render(<Provider store={store}><Slide {...p} layout={layout} onChange={onChange} /></Provider>);
  };
  render(props);
  return {
    update(next: SlideProps) { render(next); },
    destroy() { root.unmount(); removeStyle(styleRoot); },
  };
}
