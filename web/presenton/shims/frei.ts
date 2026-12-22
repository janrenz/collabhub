// Freier Modus im Folien-Editor: Ausrichten, Verteilen, Pfeiltasten, Alles auswählen, Duplizieren, Layout auflösen und
// ein Hintergrund, der sich nicht aus Versehen verschiebt. Hängt sich per PATCHES (build-options.mjs) in
// TemplateV2KonvaSlide und nodes ein; die Leiste (web/kinds/presenton.js) spricht über Fenster-Ereignisse.
import { useEffect, useRef } from "react";
import { canUngroupTemplateV2Component, ungroupTemplateV2ComponentInUi } from "@/components/slide-editor/model/template-v2-ungroup";
import { childArrayInfo, componentBox, elementBox, isVectorType, layoutChildren, translateVectorElement } from "@/components/slide-editor/model/model";
import { aufloesen, istFest } from "../../../shared/presenton/frei.js";

type Rec = Record<string, any>;
type Box = { x: number; y: number; width: number; height: number };
type Auswahl = { kind: "component"; componentIndex: number } | { kind: "multi-component"; componentIndexes: number[] } | { kind: "element"; componentIndex: number; elementPath: number[] } | null;
const B = 1280, H = 720, RAND = 14;

/** Lage der sichtbaren Teile auf der Folie; componentBox beginnt immer am Nullpunkt der Komponente. */
function lage(c: Rec): Box {
  const px = c.position?.x ?? 0, py = c.position?.y ?? 0;
  const boxen = ((c.elements ?? []) as Rec[]).filter((e) => e && typeof e === "object").map((e) => elementBox(e as any) as Box);
  if (!boxen.length) return componentBox(c as any) as Box;
  const x = Math.min(...boxen.map((b) => b.x)), y = Math.min(...boxen.map((b) => b.y));
  const b = { x: px + x, y: py + y, width: Math.max(...boxen.map((q) => q.x + q.width)) - x, height: Math.max(...boxen.map((q) => q.y + q.height)) - y };
  const grad = Number(c.rotation) || 0;
  if (!grad) return b;
  // Gedreht wird um die Mitte von componentBox; gebraucht wird der aufrechte Rahmen darum
  const g = componentBox(c as any) as Box, mx = g.x + g.width / 2, my = g.y + g.height / 2;
  const w = (grad * Math.PI) / 180, cos = Math.cos(w), sin = Math.sin(w);
  const ecken = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([ex, ey]) => [mx + (ex - mx) * cos - (ey - my) * sin, my + (ex - mx) * sin + (ey - my) * cos]);
  const xs = ecken.map((e) => e[0]), ys = ecken.map((e) => e[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}
/** Rahmen einer Form nach ihren eigenen Punkten (für das Lösen von Gruppen, siehe PATCHES). */
export const formRahmen = (e: Rec): Box => elementBox(e as any) as Box;
export const fest = (c: Rec): boolean => istFest(c, lage(c));
export const volleFlaeche = (b: Box): boolean => b.x <= RAND && b.y <= RAND && b.x + b.width >= B - RAND && b.y + b.height >= H - RAND;

/** Layout auflösen: jedes Teil wird frei verschiebbar, die Folie sieht gleich aus. null = schon alles frei. */
export function loeseLayout(ui: Rec): Rec | null {
  const dep = { childArrayInfo, componentBox, elementBox, layoutChildren } as any;
  return aufloesen(ui, {
    kannLoesen: (c: Rec) => canUngroupTemplateV2Component(c),
    loesen: (u: Rec, i: number) => ungroupTemplateV2ComponentInUi(u, i, dep),
    box: (c: Rec) => lage(c),
    box0: (c: Rec) => componentBox(c as any),
    elementBox: (e: Rec) => elementBox(e as any),
  });
}

export function useFrei(p: {
  an: boolean;
  aktiv: () => boolean;
  tippt: (t: EventTarget | null) => boolean;
  uiRef: { current: Rec };
  auswahl: Auswahl;
  setze: (ui: any) => void;
  waehle: (a: any) => void;
  leere: () => void;
  dupliziere: () => void;
}): { fest: boolean } {
  const jetzt = useRef(p);
  jetzt.current = p;
  const teile = (ui: Rec) => (Array.isArray(ui?.components) ? (ui.components as Rec[]) : []);
  const nummern = (a: Auswahl): number[] => (!a ? [] : a.kind === "multi-component" ? a.componentIndexes : a.componentIndex >= 0 ? [a.componentIndex] : []);
  const beweglich = () => nummern(jetzt.current.auswahl).filter((i) => { const c = teile(jetzt.current.uiRef.current)[i]; return c && !fest(c); });

  const verschiebe = (um: Map<number, { x: number; y: number }>) => {
    const { uiRef, setze } = jetzt.current;
    if (![...um.values()].some((d) => Math.abs(d.x) > 0.01 || Math.abs(d.y) > 0.01)) return;
    setze({ ...uiRef.current, components: teile(uiRef.current).map((c, i) => { const d = um.get(i); return d ? { ...c, position: { x: (c.position?.x ?? 0) + d.x, y: (c.position?.y ?? 0) + d.y } } : c; }) });
  };
  const schubse = (x: number, y: number) => {
    const { auswahl: a, uiRef, setze } = jetzt.current;
    const c = a?.kind === "element" ? teile(uiRef.current)[a.componentIndex] : null;
    // Ein Element in einer Gruppe: nur dieses Element, wenn es seinen Platz selbst bestimmt
    if (a?.kind === "element" && c && a.elementPath.length === 1 && (c.elements?.length ?? 0) > 1) {
      const elements = c.elements.map((e: Rec, i: number) => (i !== a.elementPath[0] ? e : isVectorType(e.type) ? translateVectorElement(e as any, { x, y }) : { ...e, position: { x: (e.position?.x ?? 0) + x, y: (e.position?.y ?? 0) + y } }));
      setze({ ...uiRef.current, components: teile(uiRef.current).map((k, i) => (i === a.componentIndex ? { ...k, elements } : k)) });
      return;
    }
    verschiebe(new Map(beweglich().map((i) => [i, { x, y }])));
  };
  const richte = (wie: string) => {
    const boxen = beweglich().map((i) => ({ i, b: lage(teile(jetzt.current.uiRef.current)[i]) }));
    if (!boxen.length) return 0;
    if (wie === "waagerecht" || wie === "senkrecht") {
      if (boxen.length < 3) return 0;
      const [k, g] = wie === "waagerecht" ? (["x", "width"] as const) : (["y", "height"] as const);
      boxen.sort((a, b) => a.b[k] + a.b[g] / 2 - (b.b[k] + b.b[g] / 2));
      const von = boxen[0].b[k], bis = Math.max(...boxen.map((q) => q.b[k] + q.b[g]));
      const luecke = (bis - von - boxen.reduce((n, q) => n + q.b[g], 0)) / (boxen.length - 1);
      let at = von;
      const um = new Map<number, { x: number; y: number }>();
      for (const q of boxen) { const d = at - q.b[k]; um.set(q.i, k === "x" ? { x: d, y: 0 } : { x: 0, y: d }); at += q.b[g] + luecke; }
      verschiebe(um);
      return boxen.length;
    }
    // Ein Teil richtet sich an der Folie aus, mehrere aneinander
    const r = boxen.length === 1 ? { x: 0, y: 0, x2: B, y2: H } : { x: Math.min(...boxen.map((q) => q.b.x)), y: Math.min(...boxen.map((q) => q.b.y)), x2: Math.max(...boxen.map((q) => q.b.x + q.b.width)), y2: Math.max(...boxen.map((q) => q.b.y + q.b.height)) };
    verschiebe(new Map(boxen.map(({ i, b }) => [i, {
      x: wie === "links" ? r.x - b.x : wie === "mitte" ? (r.x + r.x2) / 2 - (b.x + b.width / 2) : wie === "rechts" ? r.x2 - (b.x + b.width) : 0,
      y: wie === "oben" ? r.y - b.y : wie === "hoehe" ? (r.y + r.y2) / 2 - (b.y + b.height / 2) : wie === "unten" ? r.y2 - (b.y + b.height) : 0,
    }])));
    return boxen.length;
  };
  const alles = () => {
    const { uiRef, waehle } = jetzt.current;
    const n = teile(uiRef.current).flatMap((c, i) => (fest(c) ? [] : [i]));
    waehle(!n.length ? null : n.length === 1 ? { kind: "component", componentIndex: n[0] } : { kind: "multi-component", componentIndexes: n });
    return n.length;
  };
  const letztes = () => { // gerade Eingefügtes auswählen, damit es sich gleich verschieben lässt
    const i = teile(jetzt.current.uiRef.current).length - 1;
    if (i < 0) return 0;
    jetzt.current.waehle({ kind: "component", componentIndex: i });
    return 1;
  };
  const loese = () => {
    const { uiRef, setze, leere } = jetzt.current;
    const ui = loeseLayout(uiRef.current);
    if (!ui) return 0;
    leere();
    setze(ui);
    return teile(ui).filter((c) => !fest(c)).length;
  };

  useEffect(() => {
    if (!p.an) return;
    const befehl = (e: Event) => {
      const d = (e as CustomEvent).detail as { aktion: string; ergebnis?: number };
      if (!d || d.ergebnis !== undefined) return;
      d.ergebnis = d.aktion === "aufloesen" ? loese() : d.aktion === "alles" ? alles() : d.aktion === "letztes" ? letztes() : richte(d.aktion);
    };
    const taste = (e: KeyboardEvent) => {
      const { aktiv, tippt, auswahl, waehle, dupliziere } = jetzt.current;
      if (e.defaultPrevented || e.isComposing || !aktiv() || tippt(e.composedPath()[0] ?? e.target)) return;
      // Die Folie hat keinen eigenen Fokus: nur Tasten nehmen, die nirgends sonst ankommen
      const wo = e.composedPath()[0];
      if (wo instanceof Element && wo !== document.body && !wo.closest(".pres-stage")) return;
      const mod = (e.metaKey || e.ctrlKey) && !e.altKey;
      const nimm = () => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
      if (mod && !e.shiftKey && e.key.toLowerCase() === "a") { nimm(); alles(); return; }
      if (!auswahl) return;
      if (mod && !e.shiftKey && e.key.toLowerCase() === "d") { nimm(); if (beweglich().length) dupliziere(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const weg = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
      if (weg) { nimm(); const s = e.shiftKey ? 10 : 1; schubse(weg[0] * s, weg[1] * s); return; }
      if (e.key === "Escape") { nimm(); waehle(null); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && auswahl.kind !== "element" && !beweglich().length) nimm(); // Hintergrund bleibt
    };
    window.addEventListener("presenton:frei", befehl);
    document.addEventListener("keydown", taste, true);
    return () => { window.removeEventListener("presenton:frei", befehl); document.removeEventListener("keydown", taste, true); };
  }, [p.an]);

  const n = nummern(p.auswahl);
  const anzahl = n.length;
  const los = p.an ? beweglich().length : 0;
  useEffect(() => {
    if (!p.an) return;
    window.dispatchEvent(new CustomEvent("presenton:frei-auswahl", { detail: { anzahl, beweglich: los } }));
  }, [p.an, anzahl, los]);
  // Nur der Editor meldet sich ab, nicht die unsichtbaren Folien für Miniaturen und Export
  useEffect(() => (p.an ? () => { window.dispatchEvent(new CustomEvent("presenton:frei-auswahl", { detail: { anzahl: 0, beweglich: 0 } })); } : undefined), [p.an]);
  return { fest: anzahl > 0 && !los && p.auswahl?.kind !== "element" };
}
/** Umschalt+Klick nimmt den Hintergrund nicht mit in die Auswahl. */
export function ohneFeste(ui: Rec, naechste: any, options?: { additive?: boolean }): boolean {
  const c = options?.additive && naechste?.kind === "component" ? ui?.components?.[naechste.componentIndex] : null;
  return !!c && fest(c);
}
