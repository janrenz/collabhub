// Elemente zum Einfügen: Form von Presenton (vendor, unverändert), Inhalt und Farben aus shared/presenton/einfuegen.js.
import {
  createChartInsertElements, createInfographicInsertElements, createTableInsertElements, createTextInsertElements,
} from "@/components/slide-editor/insert/insert-elements";
import { fitInfographicElementToData } from "@/components/slide-editor/infographics/infographic-sizing";
import { artVon, diagrammDaten } from "../../shared/presenton/einfuegen.js";

const NULL = { x: 0, y: 0 };
export function baueElement(gruppe: string, id: string, farben: any): any {
  const art: any = artVon(gruppe, id);
  if (!art) throw new Error("Unbekanntes Element: " + id);
  if (gruppe === "formel") return { ...createTextInsertElements(id, farben)[0], position: NULL };
  if (gruppe === "tabelle") {
    const el: any = createTableInsertElements(id, farben)[0];
    const zelle = (vorlage: any, text: string) => ({ ...vorlage, runs: [{ ...vorlage.runs[0], text }] });
    return { ...el, position: NULL, columns: art.spalten.map((t: string) => zelle(el.columns[0], t)), rows: art.zeilen.map((z: string[]) => z.map((t) => zelle(el.rows[0][0], t))) };
  }
  if (gruppe === "diagramm") {
    const el: any = createChartInsertElements(id, farben)[0];
    const d = diagrammDaten(id), farbe = (n: number) => el.colors[n % el.colors.length];
    return { ...el, position: NULL, title: d.titel, text_color: farben.background_text, axis_color: farben.achse, grid_color: farben.stroke, categories: d.kategorien, series: d.reihen,
      data: d.kategorien.map((label: string, n: number) => ({ label, value: d.reihen[0].values[n], color: farbe(n) })) };
  }
  const el: any = createInfographicInsertElements(id, farben)[0];
  if (!art.daten) return { ...el, position: NULL };
  // Icons der Vorlage behalten, Texte ersetzen
  const icons = (el.data.items ?? []).map((x: any) => x?.icon).filter(Boolean);
  const daten = { ...el.data, ...art.daten };
  if (icons.length) daten.items = daten.items.map((x: any, n: number) => ({ icon: icons[n % icons.length], ...x }));
  return { ...fitInfographicElementToData({ ...el, data: daten }), position: NULL };
}
