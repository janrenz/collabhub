# Presenton-Vorlagen (Art „Präsentation“)

Vorlagen und Assets für die Art „Präsentation“ (presenton). CollabHub liefert sie unter `/static/presenton/` aus; der Editor
im Browser, das Buzz-Plugin „Folien“ und die MCP-Werkzeuge `presenton_*` nutzen sie. Quelle: https://github.com/janrenz/buzz-folien-vorlagen.

| Ordner | Inhalt |
|---|---|
| `<vorlage>/template.json` | Layouts, Theme und Schriften (Presenton Template V2) |
| `<vorlage>/static/` | Bilder der Vorlage |
| `_shared/icons/` | Icons (eine Stärke: bold) und Platzhalter |
| `_shared/images/` | Platzhalterbilder |
| `_shared/fonts/` | Schriften der Vorlagen |

Vorlagen: `general`, `modern`, `executive`, `fwu`, `petrol`.

`fwu/template.json` wird mit `python3 scripts/fwu.py` erzeugt (FWU-Corporate-Design nach dem Master aus
[FWU-DE/claude-skills](https://github.com/FWU-DE/claude-skills), `fwu-design`): Rethink Sans, Nummern in JetBrains Mono, Orange #FE7235, Peach,
gepunktetes Raster, 21 Layouts. Das Skript liegt in diesem Repository. Kapitelnummer, Kapiteltext, Foliennummer und Inhaltsverzeichnis
füllt `shared/presenton/automatik.js` beim Anzeigen; Platzhalter dort und im Skript müssen gleich bleiben (Test). Logo und 75-Jahre-Zeichen in `fwu/static/` sind Marken des FWU.

`petrol/template.json` wird mit `python3 scripts/petrol.py` erzeugt: ruhiges Hochschul-Design mit Source Sans 3, Dunkelpetrol,
Teal und Mint, Überzeile in Versalien, 14 Layouts. Die Vorlage enthält kein Logo: Das Bildfeld `logo` oben rechts
bekommt je Foliensatz die Adresse des eigenen Logos (sonst bleibt es leer).

## Herkunft und Lizenz

Vorlagen, Icons und Platzhalter stammen aus [Presenton](https://github.com/presenton/presenton) (Apache 2.0,
siehe `LICENSE-presenton` und `NOTICE-presenton`), Commit d4b7a80. Die Schriften (auch Rethink Sans und JetBrains Mono) stehen unter der SIL Open Font
License ihrer Autor:innen.
