// Ersatz für Presentons LatexRunNode: gleiche Eigenschaften, Bild aus reinen SVG-Pfaden (siehe ../mathe.ts).
import { useEffect, useState } from "react";
import { Image as KonvaImage, Text } from "react-konva";
import { normalizeMathLatex } from "@/lib/math";

type Props = { color: string; displayMode?: boolean; fontSize: number; height: number; interactive: boolean; latex: string; width: number; x: number; y: number };
type Bild = { image: HTMLImageElement; width: number; height: number };
const fertig = new Map<string, Promise<Bild | null>>();
function zeichne(latex: string, farbe: string, groesse: number, abgesetzt: boolean) {
  const key = JSON.stringify([latex, farbe, groesse, abgesetzt]);
  let p = fertig.get(key);
  if (!p) {
    if (fertig.size > 300) fertig.clear();
    p = import("../mathe").then(async ({ formelSvg }) => {
      const { svg, width, height } = formelSvg(latex, farbe, groesse, abgesetzt);
      const image = new Image();
      image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await image.decode();
      return { image, width, height };
    }).catch(() => null);
    fertig.set(key, p);
  }
  return p;
}
export function LatexRunNode({ color, displayMode = false, fontSize, height, interactive, latex, width, x, y }: Props) {
  const text = normalizeMathLatex(latex);
  const [bild, setBild] = useState<Bild | null>(null);
  useEffect(() => {
    let da = true;
    if (text) void zeichne(text, color, fontSize, displayMode).then((b) => { if (da) setBild(b); });
    else setBild(null);
    return () => { da = false; };
  }, [text, color, fontSize, displayMode]);
  if (!bild) return <Text x={x} y={y} width={width} height={height} text={text} fill={color} fontFamily="Arial, Helvetica, sans-serif" fontSize={Math.max(8, Math.min(fontSize, 24))} fontStyle="italic" verticalAlign="middle" wrap="none" listening={interactive} />;
  const k = Math.min(1, width / bild.width, height / bild.height); // passt immer ins Feld
  return <KonvaImage image={bild.image} x={x} y={y + (height - bild.height * k) / 2} width={bild.width * k} height={bild.height * k} listening={interactive} />;
}
