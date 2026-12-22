// Verbindung zwischen Presentons Editor-Code und dem Buzz-Plugin. Das Plugin setzt die Werte beim Einhängen.
export const bridge: {
  /** Lädt eine Datei in die Ablage und gibt die https-Adresse zurück. */
  upload: ((file: File) => Promise<string>) | null;
  /** Basis-Adresse der Vorlagen (öffentliches Repo), z. B. https://raw.githubusercontent.com/<user>/<repo>/main */
  assetBase: string;
  /** Vorlage des gerade gerenderten Decks, für /static/…-Pfade. */
  template: string;
  /** Icon-Suche öffnen; liefert /static/icons/… oder null. */
  pickIcon: ((current: string) => Promise<string | null>) | null;
  /** Bild wählen (hochladen oder MUNDO); liefert Adresse und Titel oder null. */
  pickImage: (() => Promise<{ url: string; titel?: string } | null>) | null;
  notify: (msg: string) => void;
  /** Lädt Bytes einer Asset-Adresse (in Buzz: ctx.host.requestBytes, weil connect-src/font-src sonst blockieren). */
  fetchBytes: ((url: string) => Promise<Uint8Array>) | null;
  /** Anzeige-Adresse für Relay-Medien (in Buzz: session.media, wie Docs). Relay-Bilder brauchen eine Anmeldung,
   *  die nur Buzz' buzz-media-Protokoll mitschickt; die nackte https-Adresse liefert 401 → graues Feld. */
  media: ((url: string, channel?: string) => string | undefined) | null;
} = { upload: null, pickIcon: null, pickImage: null, assetBase: "", template: "", notify: () => {}, fetchBytes: null, media: null };
