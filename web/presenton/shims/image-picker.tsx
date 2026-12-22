// Ersatz für Presentons Bild-Dialog (englisch, braucht dessen Server): öffnet den eigenen (web/kinds/presenton-bild.js)
// über bridge.pickImage. Ohne pickImage bleibt der Wechsel ohne Wirkung.
import { useEffect, useRef } from "react";
import { bridge } from "./bridge";
type Props = { open: boolean; currentImage?: string; initialPrompt?: string; targetSize?: unknown; onClose: () => void; onSelect: (url: string, prompt?: string) => void };
export function ImagePickerModal(props: Props) {
  const p = useRef(props); p.current = props;
  const offen = useRef(false);
  useEffect(() => {
    if (!props.open || offen.current) return;
    offen.current = true;
    void Promise.resolve(bridge.pickImage?.() ?? null).catch(() => null).then((r) => {
      offen.current = false;
      if (r) p.current.onSelect(r.url, r.titel);
      p.current.onClose();
    });
  }, [props.open]);
  return null;
}
