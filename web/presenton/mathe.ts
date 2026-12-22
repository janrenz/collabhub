// LaTeX -> SVG nur aus Pfaden (MathJax). Presenton zeichnet Formeln über <foreignObject>; das sperrt in Safari und in
// Buzz (WebKit) die Zeichenfläche: Miniatur, Präsentieren und Export der ganzen Folie wären leer.
import { mathjax } from "mathjax-full/js/mathjax.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import "mathjax-full/js/input/tex/ams/AmsConfiguration.js";
import "mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js";
import "mathjax-full/js/input/tex/noundefined/NoUndefinedConfiguration.js";

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const doc = mathjax.document("", { InputJax: new TeX({ packages: ["base", "ams", "newcommand", "noundefined"], maxBuffer: 8 * 1024 }), OutputJax: new SVG({ fontCache: "none" }) });
const EX = 0.442; // Höhe von x in MathJax’ Schrift, in em

/** SVG-Markup und Größe in Pixeln für die Schriftgröße */
export function formelSvg(latex: string, farbe: string, groesse: number, abgesetzt: boolean): { svg: string; width: number; height: number } {
  const knoten = adaptor.firstChild(doc.convert(latex, { display: abgesetzt }) as any) as any;
  const px = (n: string) => parseFloat(adaptor.getAttribute(knoten, n) || "0") * EX * groesse;
  const width = Math.max(1, px("width")), height = Math.max(1, px("height"));
  adaptor.setAttribute(knoten, "width", String(Math.ceil(width * 3)));
  adaptor.setAttribute(knoten, "height", String(Math.ceil(height * 3)));
  adaptor.setAttribute(knoten, "color", /^#?[0-9a-f]{3,8}$/i.test(farbe) ? "#" + farbe.replace("#", "") : farbe);
  return { svg: adaptor.outerHTML(knoten), width, height };
}
