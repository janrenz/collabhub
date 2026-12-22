// Icon in seiner Farbe für den Infografik-Dialog. Presenton lässt es von seinem Server einfärben, hier genügt eine Maske.
import { useEffect, useState } from "react";
import { assetBlobUrl } from "../assets";
import { resolveBackendAssetUrl } from "./api";
export function IconVorschau({ url, color }: { url: string; color: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let da = true;
    const ziel = resolveBackendAssetUrl(url);
    if (ziel) assetBlobUrl(ziel).then((u) => { if (da) setSrc(u); }).catch(() => {});
    return () => { da = false; };
  }, [url]);
  const maske = src ? `url("${src}") center / contain no-repeat` : undefined;
  return <span aria-hidden="true" className="size-7" style={{ display: "block", mask: maske, WebkitMask: maske, backgroundColor: src ? (color.startsWith("#") ? color : `#${color}`) : "transparent" }} />;
}
