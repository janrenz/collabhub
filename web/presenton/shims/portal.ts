// Gemeinsamer Container für Presentons Overlays (Werkzeugleisten, Menüs, Dialoge), damit der
// auf .pres-engine begrenzte Tailwind-Stil auch für Portale gilt.
let root: HTMLElement | null = null;
// Im Schatten-DOM (Buzz-Plugin) gehören Overlays in den Schatten-Baum, sonst fehlt der Stil.
let portalHost: HTMLElement | ShadowRoot | null = null;
export function setPortalHost(h: HTMLElement | ShadowRoot | null) { if (h !== portalHost) { portalHost = h; root?.remove(); root = null; } }
export function presPortalRoot(): HTMLElement {
  if (root && root.isConnected) return root;
  root = document.createElement("div");
  root.className = "pres-engine";
  root.dataset.plugin = "presenton";
  root.style.cssText = "position:absolute;top:0;left:0;width:0;height:0;z-index:2147483000";
  (portalHost ?? document.body).appendChild(root);
  return root;
}
