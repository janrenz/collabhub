// Ersatz für Presentons Icon-Dialog (englisch, braucht dessen Server): öffnet die eigene Icon-Suche
// (web/kinds/presenton-einfuegen.js) über bridge.pickIcon.
import { useEffect, useRef } from "react";
import { bridge } from "./bridge";
type Props = { icon_prompt?: string[] | null; currentIconUrl?: string; onClose?: () => void; onIconChange?: (url: string, query?: string) => void };
export default function IconsEditor(props: Props) {
  const p = useRef(props); p.current = props;
  const offen = useRef(false);
  useEffect(() => {
    if (offen.current) return;
    offen.current = true;
    void Promise.resolve(bridge.pickIcon?.(p.current.currentIconUrl ?? "") ?? null).then((url) => {
      if (url) p.current.onIconChange?.(url);
      p.current.onClose?.();
    });
  }, []);
  return null;
}
